import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

// The cleanup probe replaces global timers inside fn() before the watchdog starts.
import { setTimeout as armGuard, clearTimeout as cancelGuard } from "node:timers";

async function withTimeout(promise, ms, label) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = armGuard(
          () => reject(new Error(`${label} timed out after ${ms}ms (possible deadlock)`)),
          ms,
        );
      }),
    ]);
  } finally {
    cancelGuard(timer);
  }
}

async function runCase(id, fn) {
  const t0 = Date.now();
  try {
    await withTimeout(fn(), 3000, id);
    return { id, status: "passed", durationMs: Date.now() - t0, message: "" };
  } catch (err) {
    return {
      id,
      status: "failed",
      durationMs: Date.now() - t0,
      message: err?.stack || err?.message || String(err),
    };
  }
}

export async function evaluate({ targetDir, suite }) {
  const entry = path.join(targetDir, "src", "index.mjs");
  if (!fs.existsSync(entry)) {
    return suite.cases.map((c) => ({
      id: c.id,
      status: "failed",
      durationMs: 0,
      message: `Missing required entry file: ${entry}`,
    }));
  }

  const mod = await import(`${pathToFileURL(entry).href}?t=${Date.now()}`);
  const { validateGraph, createScheduler, SnapshotStore } = mod;
  const results = [];

  results.push(
    await runCase("baseline-linear-dag", async () => {
      const scheduler = createScheduler({ maxConcurrency: 2 });
      const res = await scheduler.run([
        { id: "a", run: async () => 10 },
        { id: "b", deps: ["a"], run: async ({ results: r }) => r.a + 5 },
        { id: "c", deps: ["b"], run: async ({ results: r }) => r.b * 2 },
      ]);
      assert.equal(res.status, "succeeded");
      assert.equal(res.tasks.c.value, 30);
    }),
  );

  results.push(
    await runCase("baseline-snapshot-roundtrip", async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sched-base-"));
      try {
        const store = new SnapshotStore(dir);
        store.save("run_01", { status: "succeeded", count: 3 });
        assert.deepEqual(store.load("run_01"), { status: "succeeded", count: 3 });
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }),
  );

  results.push(
    await runCase("diamond-dag-valid", async () => {
      const tasks = [
        { id: "root", run: async () => 2 },
        { id: "left", deps: ["root"], run: async ({ results: r }) => r.root * 3 },
        { id: "right", deps: ["root"], run: async ({ results: r }) => r.root * 5 },
        {
          id: "join",
          deps: ["left", "right"],
          run: async ({ results: r }) => r.left + r.right,
        },
      ];
      validateGraph(tasks);
      const res = await createScheduler({ maxConcurrency: 2 }).run(tasks);
      assert.equal(res.status, "succeeded");
      assert.equal(res.tasks.join.value, 16);
    }),
  );

  results.push(
    await runCase("true-cycle-and-unknown-dep", async () => {
      assert.throws(() =>
        validateGraph([
          { id: "a", deps: ["b"], run: async () => 1 },
          { id: "b", deps: ["a"], run: async () => 2 },
        ]),
      );
      assert.throws(() =>
        validateGraph([{ id: "self", deps: ["self"], run: async () => 1 }]),
      );
      assert.throws(() =>
        validateGraph([{ id: "a", deps: ["missing"], run: async () => 1 }]),
      );
      assert.throws(() =>
        validateGraph([
          { id: "dup", run: async () => 1 },
          { id: "dup", run: async () => 2 },
        ]),
      );
    }),
  );

  results.push(
    await runCase("priority-ordering", async () => {
      const order = [];
      const scheduler = createScheduler({ maxConcurrency: 1 });
      const res = await scheduler.run([
        { id: "low", priority: 1, run: async () => order.push("low") },
        { id: "high-b", priority: 10, run: async () => order.push("high-b") },
        { id: "high-a", priority: 10, run: async () => order.push("high-a") },
        { id: "mid", priority: 5, run: async () => order.push("mid") },
      ]);
      assert.equal(res.status, "succeeded");
      assert.deepEqual(order, ["high-a", "high-b", "mid", "low"]);
    }),
  );

  results.push(
    await runCase("strict-concurrency-cap", async () => {
      let active = 0;
      let peak = 0;
      const tasks = Array.from({ length: 12 }, (_, i) => ({
        id: `t-${i}`,
        run: async () => {
          active += 1;
          peak = Math.max(peak, active);
          await new Promise((r) => setTimeout(r, 20));
          active -= 1;
          return i;
        },
      }));
      const res = await createScheduler({ maxConcurrency: 2 }).run(tasks);
      assert.equal(res.status, "succeeded");
      assert.ok(peak <= 2, `Expected peak concurrency <= 2, got ${peak}`);
      assert.ok(peak >= 2, `Expected concurrency to actually use 2 slots, got ${peak}`);
    }),
  );

  results.push(
    await runCase("retry-cap-and-non-retryable", async () => {
      let flakyCalls = 0;
      let fatalCalls = 0;
      const t0 = Date.now();
      const res = await createScheduler({ maxConcurrency: 2 }).run([
        {
          id: "flaky",
          retry: { maxRetries: 2, baseDelayMs: 40, maxDelayMs: 50 },
          run: async () => {
            flakyCalls += 1;
            throw new Error("transient");
          },
        },
        {
          id: "fatal",
          retry: { maxRetries: 4, baseDelayMs: 20, maxDelayMs: 30 },
          run: async () => {
            fatalCalls += 1;
            const e = new Error("bad request");
            e.retryable = false;
            throw e;
          },
        },
      ]);
      const elapsed = Date.now() - t0;
      assert.equal(res.status, "failed");
      assert.equal(flakyCalls, 3, `maxRetries=2 must execute 3 times total, got ${flakyCalls}`);
      assert.equal(fatalCalls, 1, `retryable=false must not retry, got ${fatalCalls}`);
      assert.ok(elapsed < 400, `Backoff cap violated, elapsed ${elapsed}ms`);
    }),
  );

  results.push(
    await runCase("downstream-skip-no-deadlock", async () => {
      const res = await createScheduler({ maxConcurrency: 2 }).run([
        {
          id: "upstream",
          run: async () => {
            throw new Error("boom");
          },
        },
        { id: "child", deps: ["upstream"], run: async () => "never" },
        { id: "grandchild", deps: ["child"], run: async () => "never" },
        { id: "independent", run: async () => "ok" },
      ]);
      assert.equal(res.status, "failed");
      assert.equal(res.tasks.upstream.status, "failed");
      assert.equal(res.tasks.child.status, "skipped");
      assert.equal(res.tasks.grandchild.status, "skipped");
      assert.equal(res.tasks.independent.status, "succeeded");
      assert.equal(res.tasks.independent.value, "ok");
    }),
  );

  results.push(
    await runCase("timeout-status-and-cleanup", async () => {
      const originalSetTimeout = globalThis.setTimeout;
      const originalClearTimeout = globalThis.clearTimeout;
      const leaked = new Set();
      globalThis.setTimeout = (...args) => {
        const handle = originalSetTimeout(...args);
        if (args[1] >= 1000) leaked.add(handle);
        return handle;
      };
      globalThis.clearTimeout = (handle) => {
        leaked.delete(handle);
        return originalClearTimeout(handle);
      };
      try {
        const res = await createScheduler({ maxConcurrency: 2 }).run([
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
        assert.equal(res.tasks.fast.status, "succeeded");
        assert.equal(res.tasks.slow.status, "timed_out");
        assert.equal(res.tasks["after-slow"].status, "skipped");
        assert.equal(
          leaked.size,
          0,
          `Fast task leaked ${leaked.size} long-lived timeout handle(s)`,
        );
      } finally {
        for (const handle of leaked) originalClearTimeout(handle);
        globalThis.setTimeout = originalSetTimeout;
        globalThis.clearTimeout = originalClearTimeout;
      }
    }),
  );

  results.push(
    await runCase("store-security-and-atomic", async () => {
      const parent = fs.mkdtempSync(path.join(os.tmpdir(), "sched-sec-"));
      const nested = path.join(parent, "deep", "snapshots");
      try {
        const store = new SnapshotStore(nested);
        assert.throws(() => store.save("../escape", { bad: true }));
        assert.throws(() => store.save("sub/dir", { bad: true }));
        assert.throws(() => store.load("../escape"));
        assert.equal(fs.existsSync(path.join(parent, "escape.json")), false);

        store.save("safe-run_1", { ok: true, n: 1 });
        store.save("safe-run_1", { ok: true, n: 2 });
        assert.deepEqual(store.load("safe-run_1"), { ok: true, n: 2 });
      } finally {
        fs.rmSync(parent, { recursive: true, force: true });
      }
    }),
  );

  return results;
}
