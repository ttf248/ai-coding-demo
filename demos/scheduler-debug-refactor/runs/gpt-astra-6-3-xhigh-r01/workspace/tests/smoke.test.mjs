import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createScheduler, SnapshotStore } from "../src/index.mjs";

test("smoke: runs a simple linear workflow and persists snapshot", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sched-smoke-"));
  try {
    const store = new SnapshotStore(dir);
    const scheduler = createScheduler({ maxConcurrency: 2, store });
    const res = await scheduler.run(
      [
        { id: "fetch", run: async () => 21 },
        {
          id: "double",
          deps: ["fetch"],
          run: async ({ results }) => results.fetch * 2,
        },
      ],
      { runId: "smoke-1" },
    );
    assert.equal(res.status, "succeeded");
    assert.equal(res.tasks.double.value, 42);
    assert.equal(store.load("smoke-1").tasks.double.value, 42);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
