import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readJSON, resolveLocal, loadCatalog } from "../scripts/lib.mjs";
import { engineering, suites } from "../scripts/acceptance/engineering.mjs";
import { runEngineeringEvaluation } from "../scripts/eval-demo.mjs";
import { checkReport, publicSuite } from "../scripts/engineering-suites.mjs";

// Frozen, publicly archived positive controls for these scenarios only.
// A mutation is applied only to a disposable copy and must cause the intended failure.
const catalog = loadCatalog();
const control = (topic) =>
  catalog.runs.find((r) => r.id === topic + "--gpt-astra-6-3-xhigh-r01");
const faults = readJSON("tests/fixtures/engineering-faults.json");
test("every independent engineering suite has a calibration pair", () => {
  assert.deepEqual(
    faults.map((f) => f.topic).sort(),
    Object.keys(suites).sort(),
  );
});
function copy(t, topic) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "calibrate-"));
  t.after(() =>
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }),
  );
  fs.cpSync(
    resolveLocal(
      control(topic).directory +
        (topic === "scheduler-debug-refactor" ? "/workspace" : ""),
    ),
    dir,
    { recursive: true },
  );
  return dir;
}
for (const { id, topic, file, before, after } of faults) {
  test(topic + " passes control and detects " + id, async (t) => {
    const dir = copy(t, topic);
    const good = await engineering(topic, dir);
    assert.deepEqual(
      good.filter((c) => c.status !== "passed"),
      [],
    );
    const target = path.join(dir, file);
    const src = fs.readFileSync(target, "utf8");
    assert.equal(
      src.split(before).length,
      2,
      "mutation must have exactly one site",
    );
    fs.writeFileSync(target, src.replace(before, after));
    const [bad] = await engineering(topic, dir, [id]);
    assert.equal(bad.status, "failed", JSON.stringify(bad));
  });
}
test("scheduler guard is excluded in v2 while a real leak still fails", async (t) => {
  const topic = catalog.topics.find((t) => t.id === "scheduler-debug-refactor");
  let dir = copy(t, topic.id);
  const evaluate = async (version) => {
    const report = await runEngineeringEvaluation({
      topic,
      targetDir: dir,
      version,
    });
    assert.equal(report.suiteVersion, version);
    return report.cases.find((c) => c.id === "timeout-status-and-cleanup");
  };
  assert.match((await evaluate(1)).message, /leaked 1/);
  assert.equal((await evaluate(2)).status, "passed");
  // A new module URL prevents reuse of cached ESM dependencies.
  dir = copy(t, topic.id);
  const file = path.join(dir, "src/scheduler.mjs");
  fs.writeFileSync(
    file,
    fs.readFileSync(file, "utf8").replaceAll("clearTimeout(timer);", ""),
  );
  assert.match((await evaluate(2)).message, /leaked 1/);
});
test("registered historical reports are bound to exact suite and case results", () => {
  const run = control("scheduler-debug-refactor");
  const topic = catalog.topics.find((t) => t.id === run.topicId);
  const report = readJSON(run.engineeringReport.file);
  const historical = publicSuite(topic, 1);
  checkReport(run, report, historical);
  assert.throws(() => checkReport(run, report, publicSuite(topic)));
  assert.throws(() => publicSuite(topic, 300));
  report.cases[0].status = "failed";
  assert.throws(() => checkReport(run, report, historical));
});
