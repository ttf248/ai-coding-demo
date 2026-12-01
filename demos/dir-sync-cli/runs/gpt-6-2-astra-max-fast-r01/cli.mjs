import { lstat, mkdir, open, realpath, unlink } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { makePlan } from "./plan.mjs";
import { apply, checkDestinations, inside, loadBaseline, makeIgnore, saveBaseline, scan } from "./filesystem.mjs";

const usage = "node cli.mjs sync --left <dir> --right <dir> --state <file> [--dry-run] [--json] [--conflict fail|both|keep-left|keep-right] [--ignore <pattern>]";
function options() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      left: { type: "string" }, right: { type: "string" }, state: { type: "string" },
      "dry-run": { type: "boolean" }, json: { type: "boolean" },
      conflict: { type: "string", default: "fail" }, ignore: { type: "string", multiple: true, default: [] },
    },
  });
  if (positionals.length !== 1 || positionals[0] !== "sync" ||
      !values.left || !values.right || !values.state ||
      !["fail", "both", "keep-left", "keep-right"].includes(values.conflict)) throw new Error(usage);
  return values;
}

async function sync(args) {
  const roots = { left: await realpath(args.left), right: await realpath(args.right) };
  for (const root of Object.values(roots)) {
    if (!(await lstat(root)).isDirectory()) throw new Error("expected directory: " + root);
  }
  if (inside(roots.left, roots.right) || inside(roots.right, roots.left)) {
    throw new Error("left and right directories must be distinct and disjoint");
  }

  const state = path.resolve(args.state), lockPath = state + ".lock";
  const excluded = new Set();
  for (const root of Object.values(roots)) {
    for (const file of [state, lockPath]) {
      if (inside(file, root)) throw new Error("state file cannot contain a sync root");
      if (inside(root, file)) excluded.add(path.relative(root, file).split(path.sep).join("/"));
    }
  }
  const ignored = makeIgnore(args.ignore, excluded);
  let lock;
  try {
    if (!args["dry-run"]) {
      await mkdir(path.dirname(state), { recursive: true });
      lock = await open(lockPath, "wx");
      await lock.writeFile(String(process.pid) + "\n");
    }
    const baseline = await loadBaseline(state);
    const [left, right] = await Promise.all([scan(roots.left, ignored), scan(roots.right, ignored)]);
    const plan = makePlan({ left, right, baseline: baseline ?? new Map(), policy: args.conflict, ignored });
    const blocked = args.conflict === "fail" && plan.conflicts.length > 0;
    checkDestinations(plan.actions, {left, right});
    const actions = blocked && !args["dry-run"] ? [] : plan.actions;
    if (!args["dry-run"] && !blocked) {
      for (const action of actions) await apply(action, roots);
      if (!baseline || baseline.size !== plan.next.size || [...plan.next].some(([k,v]) => baseline.get(k) !== v)) {
        await saveBaseline(state, plan.next);
      }
    }
    const stats = { copied: actions.filter(a => a.type === "copy").length,
      deleted: actions.filter(a => a.type === "delete").length, conflicts: plan.conflicts.length, unchanged: plan.unchanged };
    const summary = { actions: actions.map(({hash, previous, ...action}) => action), conflicts: plan.conflicts, stats };
    if (args.json) console.log(JSON.stringify(summary));
    else {
      for (const a of actions) console.log(a.type, a.to + "/" + a.path);
      for (const c of plan.conflicts) console.log("conflict", c.path, "(" + c.strategy + ")");
      console.log(`copied=${stats.copied} deleted=${stats.deleted} conflicts=${stats.conflicts} unchanged=${stats.unchanged}`);
    }
    return blocked ? 2 : 0;
  } finally {
    if (lock) {
      try { await lock.close(); } finally { await unlink(lockPath); }
    }
  }
}

try {
  process.exitCode = await sync(options());
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
