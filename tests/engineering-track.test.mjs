import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import Ajv from "ajv";
import { loadCatalog, readJSON, resolveLocal, harnessHash } from "../scripts/lib.mjs";
import {
  renderReportHtml,
  runEngineeringEvaluation,
} from "../scripts/eval-demo.mjs";

const catalog = loadCatalog();
const schema = readJSON("catalog/schema.json");
const ajv = new Ajv({ allErrors: true });
const validateTopic = ajv.compile({ ...schema, $ref: "#/$defs/topic" });
const validateRun = ajv.compile({ ...schema, $ref: "#/$defs/run" });

test("engineering topics require a valid harness in schema and on disk", () => {
  const engineeringTopics = catalog.topics.filter(
    (t) => t.evaluationTrack === "engineering",
  );
  assert.ok(engineeringTopics.length >= 4);
  for (const topic of engineeringTopics) {
    assert.ok(topic.harness, `${topic.id} missing harness`);
    assert.ok(
      fs.existsSync(resolveLocal(topic.harness.suite)),
      `${topic.id} missing suite`,
    );
    assert.ok(
      fs.existsSync(resolveLocal(topic.harness.runner)),
      `${topic.id} missing runner`,
    );
    const suite = readJSON(topic.harness.suite);
    assert.equal(suite.topicId, topic.id);
    assert.ok(suite.cases.length >= 8);
    assert.match(harnessHash(topic), /^[a-f0-9]{64}$/);
  }
  const broken = {
    schemaVersion: 1,
    id: "broken-eng",
    title: "Broken",
    description: "No harness",
    category: "backend",
    tags: [],
    evaluationTrack: "engineering",
  };
  assert.equal(validateTopic(broken), false);
});

test("scheduler-debug-refactor starter passes baselines and fails all 8 planted bugs", async () => {
  const topic = catalog.topics.find((t) => t.id === "scheduler-debug-refactor");
  assert.ok(topic);
  const report = await runEngineeringEvaluation({
    topic,
    targetDir: resolveLocal(topic.harness.starter),
  });
  assert.equal(report.total, 10);
  assert.equal(report.passed, 2);
  const byId = Object.fromEntries(report.cases.map((c) => [c.id, c.status]));
  assert.equal(byId["baseline-linear-dag"], "passed");
  assert.equal(byId["baseline-snapshot-roundtrip"], "passed");
  for (const bugId of [
    "diamond-dag-valid",
    "true-cycle-and-unknown-dep",
    "priority-ordering",
    "strict-concurrency-cap",
    "retry-cap-and-non-retryable",
    "downstream-skip-no-deadlock",
    "timeout-status-and-cleanup",
    "store-security-and-atomic",
  ]) {
    assert.equal(byId[bugId], "failed", `Expected starter to fail ${bugId}`);
  }
});

test("generated static engineering report HTML includes analytics, truthful notice and escapes output", () => {
  const topic = catalog.topics.find((t) => t.id === "mini-sql-engine");
  const html = renderReportHtml({
    topic,
    run: { id: "mini-sql-engine--demo-r01", title: "Demo <SQL>" },
    report: {
      suiteVersion: 1,
      suiteHash: "a".repeat(64),
      executedAt: "2026-12-01T00:00:00.000Z",
      runtime: "Node.js v22",
      passed: 8,
      total: 10,
      passRate: 80,
      durationMs: 42,
      cases: [
        {
          id: "c1",
          group: "基础",
          label: "case <1>",
          status: "passed",
          durationMs: 5,
          message: "",
        },
      ],
    },
    sourceFiles: ["index.mjs", "cli.mjs"],
  });
  assert.match(html, /assets\/analytics\.js/);
  assert.doesNotMatch(html, /googletagmanager\.com|G-8E54P1HX3G/);
  assert.match(html, /工程自动化验证报告/);
  assert.match(html, /Demo &lt;SQL&gt;/);
  assert.match(html, /80%/);
});

test("run schema accepts report preview and engineeringReport metadata", () => {
  const sample = readJSON(`${catalog.runs[0].directory}/run.json`);
  const engRun = {
    ...sample,
    type: "backend",
    preview: {
      kind: "report",
      pages: [{ id: "report", label: "工程验证报告", path: "report.html" }],
      defaultPage: "report",
      network: "offline",
      embed: true,
      externalUrl: null,
    },
    build: null,
    engineeringReport: {
      file: `${catalog.runs[0].directory}/verification-report.json`,
      suiteHash: "b".repeat(64),
      passed: 10,
      total: 10,
      passRate: 100,
      durationMs: 320,
      executedAt: "2026-12-01T00:00:00.000Z",
      runtime: "Node.js v22",
    },
  };
  assert.equal(validateRun(engRun), true, ajv.errorsText(validateRun.errors));
});
