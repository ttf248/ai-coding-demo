import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createScheduler, validateGraph, SnapshotStore } from "../src/index.mjs";

const tick = () => new Promise((resolve) => setImmediate(resolve));

test("diamond DAG is valid and joins both upstream results", async () => {
  const res = await createScheduler({ maxConcurrency: 2 }).run([
    { id: "root", run: async () => 2 },
    { id: "left", deps: ["root"], run: async ({ results: r }) => r.root * 3 },
    { id: "right", deps: ["root"], run: async ({ results: r }) => r.root * 5 },
    { id: "join", deps: ["left", "right"], run: async ({ results: r }) => r.left + r.right },
  ]);
  assert.equal(res.status, "succeeded");
  assert.equal(res.tasks.join.value, 16);
});

test("real cycles, duplicate ids and unknown deps throw", () => {
  assert.throws(() =>
    validateGraph([
      { id: "a", deps: ["b"], run: async () => 1 },
      { id: "b", deps: ["a"], run: async () => 2 },
    ]),
  );
  assert.throws(() => validateGraph([{ id: "self", deps: ["self"], run: async () => 1 }]));
  assert.throws(() => validateGraph([{ id: "a", deps: ["missing"], run: async () => 1 }]));
  assert.throws(() =>
    validateGraph([
      { id: "dup", run: async () => 1 },
      { id: "dup", run: async () => 2 },
    ]),
  );
});

test("priority then id ordering with a single slot", async () => {
  const order = [];
  const res = await createScheduler({ maxConcurrency: 1 }).run([
    { id: "low", priority: 1, run: async () => order.push("low") },
    { id: "high-b", priority: 10, run: async () => order.push("high-b") },
    { id: "high-a", priority: 10, run: async () => order.push("high-a") },
    { id: "mid", priority: 5, run: async () => order.push("mid") },
  ]);
  assert.equal(res.status, "succeeded");
  assert.deepEqual(order, ["high-a", "high-b", "mid", "low"]);
});

test("concurrency never exceeds maxConcurrency under burst", async () => {
  let active = 0;
  let peak = 0;
  const tasks = Array.from({ length: 24 }, (_, i) => ({
    id: `t-${String(i).padStart(2, "0")}`,
    run: async () => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5));
      active -= 1;
      return i;
    },
  }));
  const res = await createScheduler({ maxConcurrency: 3 }).run(tasks);
  assert.equal(res.status, "succeeded");
  assert.equal(peak, 3);
});

test("retry count, backoff cap and non-retryable errors", async () => {
  let flaky = 0;
  let fatal = 0;
  const started = Date.now();
  const res = await createScheduler({ maxConcurrency: 2 }).run([
    {
      id: "flaky",
      retry: { maxRetries: 2, baseDelayMs: 40, maxDelayMs: 50 },
      run: async () => {
        flaky += 1;
        throw new Error("transient");
      },
    },
    {
      id: "fatal",
      retry: { maxRetries: 4, baseDelayMs: 20, maxDelayMs: 30 },
      run: async () => {
        fatal += 1;
        const err = new Error("bad request");
        err.retryable = false;
        throw err;
      },
    },
  ]);
  assert.equal(res.status, "failed");
  assert.equal(flaky, 3);
  assert.equal(fatal, 1);
  assert.equal(res.tasks.flaky.attempts, 3);
  assert.equal(res.tasks.fatal.attempts, 1);
  // 40 + 50 = 90ms 的退避上限，远小于不封顶时的 40 + 80 = 120ms 以上
  assert.ok(Date.now() - started < 400);
});

test("upstream failure skips downstream without deadlock", async () => {
  const res = await createScheduler({ maxConcurrency: 2 }).run([
    { id: "upstream", run: async () => { throw new Error("boom"); } },
    { id: "child", deps: ["upstream"], run: async () => "never" },
    { id: "grandchild", deps: ["child"], run: async () => "never" },
    { id: "independent", run: async () => "ok" },
  ]);
  assert.equal(res.status, "failed");
  assert.equal(res.tasks.upstream.status, "failed");
  assert.equal(res.tasks.upstream.error, "boom");
  assert.equal(res.tasks.child.status, "skipped");
  assert.equal(res.tasks.child.skippedBy, "upstream");
  assert.equal(res.tasks.grandchild.status, "skipped");
  assert.equal(res.tasks.grandchild.skippedBy, "child");
  assert.equal(res.tasks.independent.status, "succeeded");
});

test("timeout marks timed_out and no long timer survives the run", async () => {
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  const live = new Set();
  globalThis.setTimeout = (...args) => {
    const handle = originalSetTimeout(...args);
    if (args[1] >= 1000) live.add(handle);
    return handle;
  };
  globalThis.clearTimeout = (handle) => {
    live.delete(handle);
    return originalClearTimeout(handle);
  };
  let res;
  try {
    res = await createScheduler({ maxConcurrency: 2 }).run([
      { id: "fast", timeoutMs: 5000, run: async () => "quick" },
      {
        id: "slow",
        timeoutMs: 60,
        run: async () => {
          await new Promise((r) => originalSetTimeout(r, 300));
          return "late";
        },
      },
      { id: "after-slow", deps: ["slow"], run: async () => "never" },
    ]);
    await tick();
    assert.equal(res.tasks.fast.status, "succeeded");
    assert.equal(res.tasks.slow.status, "timed_out");
    assert.equal(res.tasks["after-slow"].status, "skipped");
    assert.equal(live.size, 0, `leaked ${live.size} long-lived timer handle(s)`);
  } finally {
    for (const handle of live) originalClearTimeout(handle);
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  }
});

test("snapshot store rejects traversal and writes atomically", () => {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), "sched-store-"));
  try {
    const store = new SnapshotStore(path.join(parent, "deep", "snapshots"));
    assert.throws(() => store.save("../escape", { bad: true }));
    assert.throws(() => store.save("sub/dir", { bad: true }));
    assert.throws(() => store.save("a\\b", { bad: true }));
    assert.throws(() => store.load("../escape"));
    assert.equal(fs.existsSync(path.join(parent, "escape.json")), false);

    store.save("safe-run_1", { ok: true, n: 1 });
    store.save("safe-run_1", { ok: true, n: 2 });
    assert.deepEqual(store.load("safe-run_1"), { ok: true, n: 2 });
    // 原子替换后不残留临时文件
    assert.deepEqual(
      fs.readdirSync(path.join(parent, "deep", "snapshots")),
      ["safe-run_1.json"],
    );
  } finally {
    fs.rmSync(parent, { recursive: true, force: true });
  }
});
