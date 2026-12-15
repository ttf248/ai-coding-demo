import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import Ajv from "ajv";
import { loadCatalog, readJSON, resolveLocal, harnessHash } from "../scripts/lib.mjs";
import { runEngineeringEvaluation } from "../scripts/eval-demo.mjs";

const catalog = loadCatalog();
const schema = readJSON("catalog/schema.json");
const ajv = new Ajv({ allErrors: true });
const validateTopic = ajv.compile({ ...schema, $ref: "#/$defs/topic" });

test("archived topics are excluded from active list", () => {
  const archivedIds = [
    "stock-watching",
    "dir-sync-cli",
    "mini-sql-engine",
    "scheduler-debug-refactor",
    "ticket-ledger-api",
    "payment-relay",
    "resumable-upload",
    "life-diary",
    "meditation",
    "pathfinding-lab",
    "pixel-flow",
    "neo-gothic-tower-city",
  ];
  for (const id of archivedIds) {
    const topic = catalog.topics.find((t) => t.id === id);
    assert.ok(topic, `Missing topic ${id}`);
    assert.equal(topic.testingStatus, "archived", `${id} should be archived`);
    assert.ok(topic.testingHistory?.length > 0, `${id} needs archive history`);
  }
  const activeIds = catalog.topics
    .filter((t) => t.testingStatus !== "archived")
    .map((t) => t.id)
    .sort();
  assert.deepEqual(activeIds, [
    "bluebook",
    "circuit-lab",
    "fantasy-map-generator",
    "fluid-simulation",
    "voxel-construction-site",
    "youtube-ui",
  ]);
});

test("archived main-only topics retain prompts without answers in this baseline", () => {
  for (const id of ["payment-relay", "resumable-upload"]) {
    const topic = catalog.topics.find((t) => t.id === id);
    assert.ok(topic, `Missing topic ${id}`);
    assert.equal(topic.testingStatus, "archived");
    assert.equal(topic.evaluationLocation, "main");
    assert.ok(!topic.harness);
    assert.ok(
      fs.existsSync(resolveLocal(`demos/${id}/prompts/v1/prompt.md`)),
    );
    assert.ok(
      !fs.existsSync(resolveLocal(`demos/${id}/reference/server.mjs`)),
    );
    assert.ok(!fs.existsSync(resolveLocal(`demos/${id}/harness/run.mjs`)));
  }
});

test("local engineering topics provide valid harnesses and schema enforces harness requirement", () => {
  const engTopics = catalog.topics.filter(
    (t) => t.evaluationTrack === "engineering",
  );
  assert.equal(engTopics.length, 6);
  for (const topic of engTopics) {
    if (topic.evaluationLocation === "main") continue;
    assert.equal(topic.testingStatus, "archived");
    assert.ok(fs.existsSync(resolveLocal(topic.harness.suite)));
    assert.ok(fs.existsSync(resolveLocal(topic.harness.runner)));
    assert.match(harnessHash(topic), /^[a-f0-9]{64}$/);
  }
  assert.equal(
    validateTopic({
      schemaVersion: 1,
      id: "invalid-eng",
      title: "Invalid",
      description: "Missing harness",
      category: "backend",
      tags: [],
      evaluationTrack: "engineering",
    }),
    false,
  );
});

test("scheduler-debug-refactor starter passes 2 baselines and fails 8 planted bugs", async () => {
  const topic = catalog.topics.find((t) => t.id === "scheduler-debug-refactor");
  const report = await runEngineeringEvaluation({
    topic,
    targetDir: resolveLocal(topic.harness.starter),
  });
  assert.equal(report.total, 10);
  assert.equal(report.passed, 2);
});
