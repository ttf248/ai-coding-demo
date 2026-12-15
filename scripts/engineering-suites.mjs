import assert from "node:assert/strict";
import { hash, read, readJSON, treeHash } from "./lib.mjs";

const registry = readJSON("catalog/engineering-suites.json");

// The public runner, fixtures and starter are one immutable version.
export function publicSuite(topic, version = null) {
  const versions = registry[topic.id];
  assert.ok(versions, "Unregistered suite: " + topic.id);
  const current = Math.max(...Object.keys(versions).map(Number));
  const id = version ?? current;
  assert.ok(
    Number.isInteger(id) && id > 0 && versions[id],
    "Unknown suite version: " + id,
  );
  const root = "demos/" + topic.id + "/";
  const dir = root + (id === current ? "harness" : "harness-history/v" + id);
  if (id === current) {
    assert.equal(topic.harness.runner, dir + "/run.mjs");
    assert.equal(topic.harness.suite, dir + "/suite.json");
    if (topic.harness.starter)
      assert.equal(topic.harness.starter, dir + "/starter");
  }
  const suite = readJSON(dir + "/suite.json");
  if (suite.support) {
    assert.match(suite.support.file, /^scripts\/dual-service-v[1-9]\d*\.mjs$/);
    assert.equal(hash(read(suite.support.file)),suite.support.hash,"Backend harness support changed");
  }
  assert.equal(suite.topicId, topic.id);
  assert.equal(suite.version, id);
  assert.equal(new Set(suite.cases.map((c) => c.id)).size, suite.cases.length);
  assert.equal(
    treeHash(dir),
    versions[id],
    topic.id +
      " v" +
      id +
      " suite changed. Preserve the old version and register a new one.",
  );
  return { suite, hash: versions[id], runner: dir + "/run.mjs" };
}

export function checkReport(run, report, { suite, hash }) {
  assert.equal(report.topicId, run.topicId);
  assert.equal(report.runId, run.id);
  assert.equal(report.suiteVersion, suite.version);
  assert.equal(report.suiteHash, hash);
  assert.equal(report.total, suite.cases.length);
  assert.deepEqual(
    report.cases.map(({ id, label, group }) => ({ id, label, group })),
    suite.cases.map(({ id, label, group }) => ({ id, label, group })),
  );
  for (const c of report.cases)
    assert.ok(["passed", "failed", "error"].includes(c.status));
  assert.equal(
    report.passed,
    report.cases.filter((c) => c.status === "passed").length,
  );
  assert.equal(
    report.passRate,
    Math.round((report.passed / report.total) * 1000) / 10,
  );
  const { file, ...summary } = run.engineeringReport;
  assert.equal(file, run.directory + "/verification-report.json");
  assert.deepEqual(
    run.verification.checks,
    report.cases.map((c) => ({
      label: c.group + " · " + c.label,
      status: c.status === "passed" ? "passed" : "failed",
      evidence: file,
    })),
  );
  for (const [key, value] of Object.entries(summary))
    assert.equal(report[key], value, key);
}

export function checkEngineering(catalog, check) {
  const suites = new Map();
  for (const id of Object.keys(registry))
    check(
      catalog.topics.some((t) => t.id === id && t.harness),
      "Missing registered engineering topic: " + id,
    );
  for (const topic of catalog.topics.filter((t) => t.harness)) {
    try {
      for (const version of Object.keys(registry[topic.id] ?? {}))
        suites.set(
          registry[topic.id][version],
          publicSuite(topic, Number(version)),
        );
      assert.ok(registry[topic.id], "Unregistered suite");
    } catch (err) {
      check(false, topic.id + ": " + err.message);
    }
  }
  for (const run of catalog.runs) {
    if (!run.engineeringReport) continue;
    try {
      const entry = suites.get(run.engineeringReport.suiteHash);
      assert.equal(
        entry?.suite.topicId,
        run.topicId,
        "Unknown suite fingerprint",
      );
      checkReport(run, readJSON(run.engineeringReport.file), entry);
    } catch (err) {
      check(false, run.id + ": " + err.message);
    }
  }
}
