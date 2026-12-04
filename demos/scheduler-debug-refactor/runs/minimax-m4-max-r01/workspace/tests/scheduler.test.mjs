import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createScheduler, validateGraph, SnapshotStore } from "../src/index.mjs";
import { computeDelay } from "../src/retry.mjs";

const noop = async () => undefined;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function runNode(source) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--input-type=module", "-e", source], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("error", reject);
    child.on("exit", (code) => resolve({ code, stdout, stderr }));
  });
}

test("图校验：菱形合法，环路、未知依赖与重复 ID 报错", () => {
  const diamond = [
    { id: "A", run: noop },
    { id: "B", deps: ["A"], run: noop },
    { id: "C", deps: ["A"], run: noop },
    { id: "D", deps: ["B", "C"], run: noop },
  ];
  const byId = validateGraph(diamond);
  assert.ok(byId instanceof Map);
  assert.equal(byId.size, 4);
  assert.equal(byId.get("D"), diamond[3]);

  assert.throws(() => validateGraph([{ id: "A", deps: ["A"], run: noop }]), /Cycle detected.*A -> A/);
  assert.throws(
    () =>
      validateGraph([
        { id: "A", deps: ["C"], run: noop },
        { id: "B", deps: ["A"], run: noop },
        { id: "C", deps: ["B"], run: noop },
      ]),
    /Cycle detected/,
  );
  assert.throws(() => validateGraph([{ id: "A", deps: ["ghost"], run: noop }]), /unknown task "ghost"/);
  assert.throws(
    () =>
      validateGraph([
        { id: "A", run: noop },
        { id: "A", run: noop },
      ]),
    /Duplicate task id "A"/,
  );
  assert.throws(() => validateGraph([]), /non-empty array/);
  assert.throws(() => createScheduler({ maxConcurrency: 0 }), /positive integer/);
});

test("优先级调度：高优先级先执行，同优先级按 id 字典序", async () => {
  const started = [];
  const track = (id) => async () => {
    started.push(id);
  };
  const scheduler = createScheduler({ maxConcurrency: 1 });
  const result = await scheduler.run([
    { id: "c", priority: 1, run: track("c") },
    { id: "b", priority: 5, run: track("b") },
    { id: "a", priority: 5, run: track("a") },
    { id: "d", run: track("d") },
  ]);
  assert.equal(result.status, "succeeded");
  assert.deepEqual(started, ["a", "b", "c", "d"]);

  // 任务运行期间才就绪的高优先级任务，应在下一个空闲槽位优先启动
  const order = [];
  const gate = {};
  const wait = new Promise((resolve) => (gate.release = resolve));
  const running = createScheduler({ maxConcurrency: 1 }).run([
    { id: "low", run: async () => (order.push("low"), wait) },
    { id: "high", deps: ["low"], priority: 10, run: async () => order.push("high") },
    { id: "mid", deps: ["low"], priority: 1, run: async () => order.push("mid") },
  ]);
  await sleep(20);
  assert.deepEqual(order, ["low"]);
  gate.release();
  const second = await running;
  assert.deepEqual(order, ["low", "high", "mid"]);
  assert.equal(second.status, "succeeded");
});

test("严格并发上限：同步、微任务与高并发就绪都不突破", async () => {
  for (const maxConcurrency of [1, 2, 3, 5]) {
    let active = 0;
    let peak = 0;
    const make = (id) => ({
      id,
      run: async () => {
        active += 1;
        peak = Math.max(peak, active);
        if (id % 3 === 0) await Promise.resolve();
        else if (id % 3 === 1) await sleep(2);
        active -= 1;
        return id;
      },
    });
    const tasks = Array.from({ length: 60 }, (_, index) => make(`t${String(index).padStart(2, "0")}`));
    const result = await createScheduler({ maxConcurrency }).run(tasks);
    assert.equal(result.status, "succeeded");
    assert.ok(peak <= maxConcurrency, `peak ${peak} exceeds ${maxConcurrency}`);
    assert.equal(Object.keys(result.tasks).length, 60);
  }

  let syncActive = 0;
  let syncPeak = 0;
  const syncTasks = Array.from({ length: 20 }, (_, index) => ({
    id: `s${index}`,
    run: () => {
      syncActive += 1;
      syncPeak = Math.max(syncPeak, syncActive);
      syncActive -= 1;
      return index;
    },
  }));
  const syncResult = await createScheduler({ maxConcurrency: 2 }).run(syncTasks);
  assert.equal(syncResult.status, "succeeded");
  assert.equal(syncPeak, 1);
});

test("重试：次数、非重试错误与退避封顶", async () => {
  let attempts = 0;
  const flaky = {
    id: "flaky",
    retry: { maxRetries: 2, baseDelayMs: 1 },
    run: async () => {
      attempts += 1;
      if (attempts < 3) throw new Error(`boom ${attempts}`);
      return "ok";
    },
  };
  const succeeded = await createScheduler().run([flaky]);
  assert.equal(succeeded.status, "succeeded");
  assert.equal(succeeded.tasks.flaky.attempts, 3);
  assert.equal(succeeded.tasks.flaky.value, "ok");

  attempts = 0;
  const failing = await createScheduler().run([
    {
      id: "always",
      retry: { maxRetries: 2, baseDelayMs: 1 },
      run: async () => {
        attempts += 1;
        throw new Error("nope");
      },
    },
  ]);
  assert.equal(failing.status, "failed");
  assert.equal(failing.tasks.always.status, "failed");
  assert.equal(failing.tasks.always.attempts, 3);
  assert.equal(attempts, 3);

  attempts = 0;
  const fatal = await createScheduler().run([
    {
      id: "fatal",
      retry: { maxRetries: 5, baseDelayMs: 1 },
      run: async () => {
        attempts += 1;
        throw Object.assign(new Error("fatal"), { retryable: false });
      },
    },
  ]);
  assert.equal(fatal.tasks.fatal.status, "failed");
  assert.equal(fatal.tasks.fatal.attempts, 1);

  // 不配置重试时只执行一次
  attempts = 0;
  const once = await createScheduler().run([
    {
      id: "once",
      run: async () => {
        attempts += 1;
        throw new Error("x");
      },
    },
  ]);
  assert.equal(once.tasks.once.attempts, 1);

  assert.equal(computeDelay(0, { baseDelayMs: 10 }), 10);
  assert.equal(computeDelay(3, { baseDelayMs: 10 }), 80);
  assert.equal(computeDelay(30, { baseDelayMs: 10, maxDelayMs: 50 }), 50);
  assert.equal(computeDelay(0, { baseDelayMs: 10, maxDelayMs: 5 }), 5);

  const started = Date.now();
  const capped = await createScheduler().run([
    {
      id: "capped",
      retry: { maxRetries: 4, baseDelayMs: 40, maxDelayMs: 30 },
      run: async () => {
        throw new Error("x");
      },
    },
  ]);
  const elapsed = Date.now() - started;
  assert.equal(capped.tasks.capped.attempts, 5);
  assert.ok(elapsed < 4 * 40 + 200, `backoff should be capped, took ${elapsed}ms`);
});

test("失败传播：下游标记 skipped，互不依赖的分支继续执行", async () => {
  const result = await createScheduler({ maxConcurrency: 2 }).run([
    { id: "A", run: async () => "a" },
    {
      id: "B",
      deps: ["A"],
      retry: { maxRetries: 1, baseDelayMs: 1 },
      run: async () => {
        throw new Error("B failed");
      },
    },
    { id: "C", deps: ["B"], run: async () => "c" },
    { id: "D", deps: ["C"], run: async () => "d" },
    { id: "E", deps: ["A"], run: async () => "e" },
    { id: "F", run: async () => "f" },
  ]);
  assert.equal(result.status, "failed");
  assert.deepEqual(result.tasks.A, { status: "succeeded", attempts: 1, value: "a" });
  assert.equal(result.tasks.B.status, "failed");
  assert.equal(result.tasks.B.attempts, 2);
  assert.equal(result.tasks.B.error, "B failed");
  assert.equal(result.tasks.C.status, "skipped");
  assert.equal(result.tasks.C.skippedBy, "B");
  assert.equal(result.tasks.D.status, "skipped");
  assert.equal(result.tasks.D.skippedBy, "B");
  assert.equal(result.tasks.E.status, "succeeded");
  assert.equal(result.tasks.F.status, "succeeded");
});

test("超时：尽快以 timed_out 结束并跳过下游", async () => {
  const started = Date.now();
  const result = await createScheduler({ maxConcurrency: 2 }).run([
    { id: "hang", timeoutMs: 40, retry: { maxRetries: 3, baseDelayMs: 1 }, run: () => new Promise(() => {}) },
    { id: "after", deps: ["hang"], run: async () => "never" },
    { id: "ok", timeoutMs: 1000, run: async () => "fine" },
  ]);
  const elapsed = Date.now() - started;
  assert.equal(result.status, "failed");
  assert.equal(result.tasks.hang.status, "timed_out");
  assert.equal(result.tasks.hang.attempts, 1);
  assert.equal(result.tasks.after.status, "skipped");
  assert.equal(result.tasks.after.skippedBy, "hang");
  assert.equal(result.tasks.ok.status, "succeeded");
  assert.ok(elapsed < 1000, `timeout should end quickly, took ${elapsed}ms`);
});

test("定时器清理：正常完成与超时后子进程都能立即退出", async () => {
  const entry = JSON.stringify(new URL("../src/index.mjs", import.meta.url).href);
  const source = `
    import { createScheduler } from ${entry};
    const result = await createScheduler().run([
      { id: "fast", timeoutMs: 60000, run: async () => 1 },
      { id: "next", deps: ["fast"], timeoutMs: 30, run: () => new Promise(() => {}) },
    ]);
    console.log(result.status, result.tasks.fast.status, result.tasks.next.status);
  `;
  const started = Date.now();
  const { code, stdout, stderr } = await runNode(source);
  assert.equal(code, 0, stderr);
  assert.equal(stdout.trim(), "failed succeeded timed_out");
  assert.ok(Date.now() - started < 10_000, "child process should exit without waiting for timers");
});

test("快照存储：runId 校验、递归建目录与原子写入", () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "sched-store-"));
  try {
    const store = new SnapshotStore(path.join(base, "nested", "runs"));
    const target = store.save("run-1", { runId: "run-1", status: "succeeded", tasks: {} });
    assert.deepEqual(store.load("run-1"), { runId: "run-1", status: "succeeded", tasks: {} });
    assert.ok(fs.existsSync(target));

    // 覆盖写入后仍是完整 JSON，且不残留临时文件
    store.save("run-1", { runId: "run-1", status: "failed", tasks: { a: { status: "failed" } } });
    assert.equal(store.load("run-1").status, "failed");
    assert.deepEqual(
      fs.readdirSync(path.join(base, "nested", "runs")).filter((name) => name.endsWith(".tmp")),
      [],
    );

    for (const bad of ["../escape", "..", "a/b", "a\\b", "", "x".repeat(81), "a.b", "a b", null, undefined, 42]) {
      assert.throws(() => store.save(bad, {}), /Invalid runId/, `save should reject ${String(bad)}`);
      assert.throws(() => store.load(bad), /Invalid runId/, `load should reject ${String(bad)}`);
    }
    assert.equal(fs.existsSync(path.join(base, "escape.json")), false);
    assert.equal(fs.existsSync(path.join(path.dirname(base), "escape.json")), false);
    assert.throws(() => store.load("missing"), /ENOENT/);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test("调度结果写入快照存储", async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "sched-snapshot-"));
  try {
    const store = new SnapshotStore(base);
    const scheduler = createScheduler({ maxConcurrency: 2, store });
    const result = await scheduler.run(
      [
        { id: "fetch", run: async () => 21 },
        { id: "double", deps: ["fetch"], run: async ({ results }) => results.fetch * 2 },
      ],
      { runId: "snap-1" },
    );
    assert.deepEqual(store.load("snap-1"), result);
    assert.equal(result.tasks.double.value, 42);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});
