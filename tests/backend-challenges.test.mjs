import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { readJSON, resolveLocal } from "../scripts/lib.mjs";
import { runEngineeringEvaluation } from "../scripts/eval-demo.mjs";
import * as support from "../scripts/dual-service-v1.mjs";

const faults = [
  ["payment-relay", "lost", "let next = channel;", 'let next = "fallback";'],
  ["resumable-upload", "race", "if (offset !== current.body.length)", "if (false)"],
];

for (const [id, caseId, before, after] of faults) {
  const topic = readJSON(`demos/${id}/topic.json`);
  const entry = resolveLocal(topic.harness.reference);
  test(`${id} reference passes its registered suite with two real processes`, async () => {
    const report = await runEngineeringEvaluation({
      topic,
      targetDir: path.dirname(entry),
    });
    assert.equal(report.total, 11);
    assert.deepEqual(report.cases.filter((c) => c.status !== "passed"), []);
  });

  test(`${id} rejects a defective implementation in ${caseId}`, async (t) => {
    const targetDir = fs.mkdtempSync(path.join(os.tmpdir(), "calibration-"));
    t.after(() => fs.rmSync(targetDir, { recursive: true, force: true }));
    const source = fs.readFileSync(entry, "utf8");
    assert.equal(source.split(before).length, 2);
    fs.writeFileSync(path.join(targetDir, "server.mjs"), source.replace(before, after));
    const suite = readJSON(topic.harness.suite);
    const runner = await import(pathToFileURL(resolveLocal(topic.harness.runner)).href);
    const results = await runner.evaluate({
      targetDir,
      support,
      suite: { ...suite, cases: suite.cases.filter((c) => c.id === caseId) },
    });
    assert.equal(results.length, 1);
    assert.equal(results[0].status, "failed", results[0].message);
    assert.doesNotMatch(results[0].message, /Condition not reached/);
  });
}
