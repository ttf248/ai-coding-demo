import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

export const cases = {
  "newly-ready": async (create) => {
    const order = [];
    const task = (id, priority, deps = []) => ({
      id,
      priority,
      deps,
      run: async () => order.push(id),
    });
    const result = await create({ maxConcurrency: 1 }).run([
      task("root", 9),
      task("waiting", 1),
      task("b", 7, ["root"]),
      task("a", 7, ["root"]),
    ]);
    assert.equal(result.status, "succeeded");
    assert.deepEqual(order, ["root", "a", "b", "waiting"]);
  },
  "retry-join": async (create) => {
    let calls = 0;
    const result = await create({ maxConcurrency: 2 }).run([
      {
        id: "left",
        retry: { maxRetries: 2, baseDelayMs: 1, maxDelayMs: 2 },
        run: async () => {
          if (++calls < 3) throw Error("again");
          return 17;
        },
      },
      { id: "right", run: async () => 25 },
      {
        id: "join",
        deps: ["left", "right"],
        run: async ({ results }) => results.left + results.right,
      },
    ]);
    assert.equal(result.status, "succeeded");
    assert.equal(result.tasks.left.attempts, 3);
    assert.equal(result.tasks.join.value, 42);
    assert.equal(result.tasks.join.attempts, 1);
  },
  "timeout-slot": async (create) => {
    let active = 0,
      peak = 0;
    const task = (id, ms, extra = {}) => ({
      id,
      ...extra,
      run: async () => {
        peak = Math.max(++active, peak);
        try {
          await sleep(ms);
          return id;
        } finally {
          active--;
        }
      },
    });
    const result = await create({ maxConcurrency: 1 }).run([
      task("slow", 180, { timeoutMs: 35, priority: 10 }),
      task("next", 1),
      task("child", 1, { deps: ["slow"] }),
    ]);
    assert.equal(result.tasks.slow.status, "timed_out");
    assert.equal(result.tasks.child.status, "skipped");
    assert.equal(result.tasks.next.status, "succeeded");
    assert.equal(
      peak,
      1,
      "timed-out run still executing when next task started",
    );
  },
  "fan-in-failure": async (create) => {
    let blockedCalls = 0;
    const result = await create({ maxConcurrency: 2 }).run([
      {
        id: "bad",
        run: async () => {
          throw Error("failed");
        },
      },
      {
        id: "ok",
        run: async () => {
          await sleep(20);
          return 7;
        },
      },
      { id: "join", deps: ["ok", "bad"], run: async () => blockedCalls++ },
      { id: "leaf", deps: ["join"], run: async () => blockedCalls++ },
      { id: "other", deps: ["ok"], run: async () => 9 },
    ]);
    assert.equal(result.status, "failed");
    assert.equal(result.tasks.other.value, 9);
    for (const id of ["join", "leaf"]) {
      assert.equal(result.tasks[id].status, "skipped");
      assert.ok(
        result.tasks[id].skippedBy || result.tasks[id].error,
        "missing upstream error",
      );
    }
    assert.equal(blockedCalls, 0);
  },
};
export async function run(dir, id) {
  const { createScheduler } = await import(
    pathToFileURL(path.join(dir, "src/index.mjs"))
  );
  await cases[id](createScheduler);
}
