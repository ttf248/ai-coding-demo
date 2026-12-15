import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { loadCatalog, ROOT } from "../scripts/lib.mjs";
import { publicSuite } from "../scripts/engineering-suites.mjs";

const topic = loadCatalog().topics.find(
  (t) => t.id === "scheduler-debug-refactor",
);

test("published suite snapshots and the current release have different identities", () => {
  const current = publicSuite(topic);
  assert.equal(current.suite.version, 2);
  const old = publicSuite(topic, 1);
  assert.notEqual(current.hash, old.hash);
  assert.notEqual(current.runner, old.runner);
  assert.throws(() => publicSuite(topic, 0), /Unknown suite/);
});

test("replay exports cannot overwrite existing evidence", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "suite-replay-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "report.html");
  fs.writeFileSync(file, "preserved");
  const result = spawnSync(
    process.execPath,
    [
      "scripts/eval-demo.mjs",
      "--topic",
      topic.id,
      "--target",
      dir,
      "--suite-version",
      "1",
      "--out-dir",
      dir,
    ],
    { cwd: ROOT, encoding: "utf8", windowsHide: true, timeout: 30000 },
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Refusing to overwrite/);
  assert.equal(fs.readFileSync(file, "utf8"), "preserved");
  assert.equal(
    fs.existsSync(path.join(dir, "verification-report.json")),
    false,
  );
});
