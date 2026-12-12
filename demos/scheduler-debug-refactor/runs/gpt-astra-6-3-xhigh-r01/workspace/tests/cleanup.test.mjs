import { test } from "node:test";
import assert from "node:assert/strict";
import { createScheduler } from "../src/index.mjs";
import { setTimeout as sleep } from "node:timers/promises";
test("both success and timeout clear their own timers", async () => {
  const set = globalThis.setTimeout,
    clear = globalThis.clearTimeout,
    live = new Set();
  globalThis.setTimeout = (...args) => {
    const handle = set(...args);
    live.add(handle);
    return handle;
  };
  globalThis.clearTimeout = (handle) => {
    live.delete(handle);
    clear(handle);
  };
  try {
    const { tasks } = await createScheduler().run([
      { id: "fast", timeoutMs: 5000, run: async () => 1 },
      { id: "slow", timeoutMs: 10, run: () => sleep(50) },
      { id: "after", deps: ["slow"], run: async () => 1 },
    ]);
    assert.equal(tasks.fast.status, "succeeded");
    assert.equal(tasks.slow.status, "timed_out");
    assert.equal(tasks.after.status, "skipped");
    assert.equal(live.size, 0);
  } finally {
    globalThis.setTimeout = set;
    globalThis.clearTimeout = clear;
    for (const h of live) clear(h);
  }
});
test("a late task still owns the slot until its work stops", async () => {
  let busy = false;
  const { tasks } = await createScheduler({ maxConcurrency: 1 }).run([
    {
      id: "a",
      timeoutMs: 5,
      run: async () => {
        busy = true;
        await sleep(30);
        busy = false;
      },
    },
    { id: "b", run: async () => busy },
  ]);
  assert.equal(tasks.b.value, false);
});
