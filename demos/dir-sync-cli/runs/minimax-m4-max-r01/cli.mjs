#!/usr/bin/env node
import fs from "node:fs/promises";
import { parseArgs } from "node:util";
import { compileIgnore } from "./src/ignore.mjs";
import { scanDirectory } from "./src/scan.mjs";
import { loadBaseline } from "./src/state.mjs";
import { createPlan } from "./src/plan.mjs";
import { applyPlan } from "./src/apply.mjs";

const USAGE =
  "Usage: node cli.mjs sync --left <dir> --right <dir> --state <state-file> " +
  "[--dry-run] [--json] [--conflict keep-left|keep-right|both|fail] [--ignore <pattern>]";
const CONFLICT_POLICIES = ["keep-left", "keep-right", "both", "fail"];

class UsageError extends Error {}

function parseCommandLine(argv) {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        left: { type: "string" },
        right: { type: "string" },
        state: { type: "string" },
        "dry-run": { type: "boolean", default: false },
        json: { type: "boolean", default: false },
        conflict: { type: "string", default: "fail" },
        ignore: { type: "string", multiple: true },
        help: { type: "boolean", short: "h", default: false },
      },
    });
  } catch (error) {
    throw new UsageError(error.message);
  }

  const { values, positionals } = parsed;
  if (values.help) return { help: true };
  if (positionals.length !== 1 || positionals[0] !== "sync") {
    throw new UsageError("expected the 'sync' subcommand");
  }
  for (const option of ["left", "right", "state"]) {
    if (!values[option]) throw new UsageError(`missing required option --${option}`);
  }
  if (!CONFLICT_POLICIES.includes(values.conflict)) {
    throw new UsageError(`invalid --conflict '${values.conflict}' (expected ${CONFLICT_POLICIES.join("|")})`);
  }
  return {
    help: false,
    leftDir: values.left,
    rightDir: values.right,
    stateFile: values.state,
    dryRun: values["dry-run"],
    json: values.json,
    conflictPolicy: values.conflict,
    ignore: values.ignore ?? [],
  };
}

async function assertDirectory(label, directory) {
  let stat;
  try {
    stat = await fs.stat(directory);
  } catch {
    throw new UsageError(`${label} directory does not exist: ${directory}`);
  }
  if (!stat.isDirectory()) throw new UsageError(`${label} is not a directory: ${directory}`);
}

function printHuman(plan, { dryRun }) {
  const lines = [];
  if (dryRun) lines.push("Dry run: no files or state were modified.");
  lines.push(`Actions (${plan.actions.length}):`);
  for (const action of plan.actions) {
    if (action.type === "copy") {
      const source = action.source && action.source !== action.path ? `  [from ${action.source}]` : "";
      lines.push(`  copy    ${action.from} -> ${action.to}  ${action.path}  (${action.reason})${source}`);
    } else {
      lines.push(`  delete  ${action.side}  ${action.path}  (${action.reason})`);
    }
  }
  lines.push(`Conflicts (${plan.conflicts.length}):`);
  for (const conflict of plan.conflicts) {
    lines.push(`  ${conflict.type}  ${conflict.path}  [${conflict.resolution}]`);
  }
  const { copied, deleted, conflicts, unchanged } = plan.stats;
  lines.push(`Stats: copied=${copied} deleted=${deleted} conflicts=${conflicts} unchanged=${unchanged}`);
  console.log(lines.join("\n"));
}

async function main() {
  const command = parseCommandLine(process.argv.slice(2));
  if (command.help) {
    console.log(USAGE);
    return 0;
  }

  await assertDirectory("left", command.leftDir);
  await assertDirectory("right", command.rightDir);

  const isIgnored = compileIgnore(command.ignore);
  const warn = (message) => console.error(`Warning: ${message}`);
  const [baseline, left, right] = await Promise.all([
    loadBaseline(command.stateFile),
    scanDirectory(command.leftDir, isIgnored, { onWarning: warn }),
    scanDirectory(command.rightDir, isIgnored, { onWarning: warn }),
  ]);

  const plan = createPlan({ left, right, baseline, conflictPolicy: command.conflictPolicy });

  if (!command.dryRun) {
    await applyPlan(plan, {
      leftDir: command.leftDir,
      rightDir: command.rightDir,
      stateFile: command.stateFile,
    });
  }

  if (command.json) {
    console.log(JSON.stringify({ actions: plan.actions, conflicts: plan.conflicts, stats: plan.stats }, null, 2));
  } else {
    printHuman(plan, { dryRun: command.dryRun });
  }

  const unresolved = plan.conflicts.some((conflict) => conflict.resolution === "unresolved");
  return unresolved ? 2 : 0;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error) => {
    console.error(`Error: ${error.message}`);
    if (error instanceof UsageError) console.error(USAGE);
    process.exitCode = 1;
  });
