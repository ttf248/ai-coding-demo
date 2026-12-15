import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import {
  loadCatalog,
  resolveLocal,
  treeHash,
  hash,
  readJSON,
} from "../lib.mjs";
import { engineering, suites } from "./engineering.mjs";
import { browserChecks, browserTopics } from "./browser.mjs";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    "out-dir": { type: "string" },
    profile: { type: "string" },
    json: { type: "boolean" },
  },
});
if (!positionals.length)
  throw Error(
    "npm run verify:demo -- <run-id> [...] [--profile controls.json] [--out-dir <new-dir>] [--json]",
  );
const catalog = loadCatalog();
if (new Set(positionals).size !== positionals.length)
  throw Error("Duplicate run ID");
const runs = positionals.map((id) => {
  const run = catalog.runs.find((r) => r.id === id);
  if (
    !run ||
    (!Object.hasOwn(suites, run.topicId) &&
      !browserTopics.includes(run.topicId))
  )
    throw Error("Unknown or unsupported run: " + id);
  if (run.promptId !== "v1")
    throw Error("Only v1 task contracts supported: " + id);
  return run;
});
if (
  values.profile &&
  (runs.length !== 1 || !browserTopics.includes(runs[0].topicId))
)
  throw Error("Profile requires a single browser run");
const profile = values.profile
  ? JSON.parse(fs.readFileSync(values.profile, "utf8"))
  : {};
const suiteHash = treeHash("scripts/acceptance");
const definition = readJSON("catalog/acceptance-suite.json");
if (suiteHash !== definition.hash)
  throw Error(
    "Independent suite changed, register the new version before running it.",
  );
const dir = values["out-dir"];
if (dir) {
  fs.mkdirSync(dir, { recursive: true });
  if (fs.readdirSync(dir).length) throw Error("Use a fresh output directory");
}
const reports = [];
for (const run of runs) {
  const { topicId, directory } = run;
  const isUI = browserTopics.includes(topicId);
  const entry = isUI
    ? run.preview.pages.find((p) => p.id === run.preview.defaultPage)?.href
    : null;
  const target =
    topicId === "scheduler-debug-refactor"
      ? directory + "/workspace"
      : directory;
  const report = {
    schemaVersion: 1,
    kind: "independent",
    suiteVersion: definition.version,
    suiteHash,
    topicId,
    runId: run.id,
    promptId: run.promptId,
    promptHash: catalog.prompts.find(
      (p) => p.topicId === topicId && p.id === run.promptId,
    ).hash,
    inputHash: run.rawHash,
    targetHash: isUI
      ? hash(fs.readFileSync(resolveLocal(entry), "utf8"))
      : treeHash(target),
    publicSuiteHash: run.engineeringReport?.suiteHash ?? null,
    executedAt: new Date().toISOString(),
    runtime: process.version + " " + process.platform,
    ...(isUI
      ? await browserChecks(topicId, resolveLocal(entry), profile)
      : { cases: await engineering(topicId, resolveLocal(target)) }),
  };
  report.total = report.cases.length;
  for (const status of ["passed", "failed", "error"])
    report[status] = report.cases.filter((c) => c.status === status).length;
  if (dir)
    fs.writeFileSync(
      path.join(dir, run.id + ".json"),
      JSON.stringify(report, null, 2) + "\n",
      { flag: "wx" },
    );
  if (!values.json) {
    console.log(
      run.id,
      report.passed + "/" + report.total,
      "passed,",
      report.failed,
      "failed,",
      report.error,
      "errors",
    );
    for (const c of report.cases)
      if (c.status !== "passed") console.log(" ", c.status, c.id, c.message);
  }
  reports.push(report);
  process.exitCode = Math.max(
    process.exitCode || 0,
    report.error ? 2 : report.failed ? 1 : 0,
  );
}
if (values.json) console.log(JSON.stringify(reports, null, 2));
