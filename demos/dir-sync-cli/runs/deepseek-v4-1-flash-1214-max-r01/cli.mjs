import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

class CliError extends Error {}

function parseArgs(argv) {
  if (argv[0] !== "sync") {
    throw new CliError('Usage: node cli.mjs sync --left <dir> --right <dir> --state <state-file> [options]');
  }
  const opts = {
    left: null,
    right: null,
    state: null,
    dryRun: false,
    json: false,
    conflict: "fail",
    ignore: [],
  };
  for (let i = 1; i < argv.length; i++) {
    let arg = argv[i];
    let inlineValue = null;
    const eq = arg.indexOf("=");
    if (arg.startsWith("--") && eq > 2) {
      inlineValue = arg.slice(eq + 1);
      arg = arg.slice(0, eq);
    }
    const takeValue = () => {
      if (inlineValue !== null) return inlineValue;
      if (i + 1 >= argv.length) throw new CliError(`Missing value for ${arg}`);
      return argv[++i];
    };
    switch (arg) {
      case "--left":
        opts.left = takeValue();
        break;
      case "--right":
        opts.right = takeValue();
        break;
      case "--state":
        opts.state = takeValue();
        break;
      case "--dry-run":
        if (inlineValue !== null) throw new CliError("--dry-run does not take a value");
        opts.dryRun = true;
        break;
      case "--json":
        if (inlineValue !== null) throw new CliError("--json does not take a value");
        opts.json = true;
        break;
      case "--conflict":
        opts.conflict = takeValue();
        break;
      case "--ignore":
        opts.ignore.push(takeValue());
        break;
      default:
        throw new CliError(`Unknown option: ${arg}`);
    }
  }
  if (!opts.left || !opts.right || !opts.state) {
    throw new CliError("Missing required --left, --right or --state option");
  }
  if (!["fail", "keep-left", "keep-right", "both"].includes(opts.conflict)) {
    throw new CliError(`Invalid --conflict policy: ${opts.conflict}`);
  }
  const checkDir = (dir, label) => {
    let st;
    try {
      st = fs.statSync(dir);
    } catch {
      throw new CliError(`${label} directory does not exist: ${dir}`);
    }
    if (!st.isDirectory()) throw new CliError(`${label} is not a directory: ${dir}`);
  };
  checkDir(opts.left, "left");
  checkDir(opts.right, "right");
  return opts;
}

function globSegmentToRegex(pattern) {
  let re = "^";
  for (const ch of pattern) {
    if (ch === "*") re += ".*";
    else if (ch === "?") re += ".";
    else re += ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(re + "$");
}

function globPathToRegex(pattern) {
  let re = "^";
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === "*") {
      if (pattern[i + 1] === "*") {
        re += ".*";
        i++;
      } else {
        re += "[^/]*";
      }
    } else if (ch === "?") re += "[^/]";
    else re += ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(re + "$");
}

function makeIgnoreMatcher(patterns) {
  const rules = patterns.map((raw) => {
    const pattern = raw.replaceAll("\\", "/").replace(/^\.\//, "").replace(/\/+$/, "");
    if (pattern.includes("/")) return { kind: "path", re: globPathToRegex(pattern) };
    return { kind: "segment", re: globSegmentToRegex(pattern) };
  });
  return (rel) => {
    const segments = rel.split("/");
    for (const rule of rules) {
      if (rule.kind === "path") {
        if (rule.re.test(rel)) return true;
      } else if (segments.some((seg) => rule.re.test(seg))) {
        return true;
      }
    }
    return false;
  };
}

function listRelativeFiles(rootDir, ignored) {
  const out = [];
  const walk = (dir, relPrefix) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      if (ignored(rel)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full, rel);
      else if (entry.isFile()) out.push(rel);
    }
  };
  walk(rootDir, "");
  return out;
}

function hashFile(file) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(file);
    stream.on("error", reject);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
  });
}

async function scanDir(rootDir, ignored) {
  const files = listRelativeFiles(rootDir, ignored);
  const map = {};
  for (const rel of files) {
    map[rel] = await hashFile(path.join(rootDir, ...rel.split("/")));
  }
  return map;
}

function loadState(stateFile) {
  if (!fs.existsSync(stateFile)) return { files: {} };
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(stateFile, "utf8"));
  } catch (err) {
    throw new CliError(`Invalid state file: ${err.message}`);
  }
  if (!parsed || typeof parsed !== "object" || typeof parsed.files !== "object" || parsed.files === null) {
    throw new CliError("Invalid state file format");
  }
  return { files: { ...parsed.files } };
}

function writeState(stateFile, filesMap) {
  const sorted = Object.fromEntries(
    Object.keys(filesMap)
      .sort()
      .map((k) => [k, filesMap[k]]),
  );
  const content = JSON.stringify({ schemaVersion: 1, files: sorted }, null, 2) + "\n";
  if (fs.existsSync(stateFile)) {
    try {
      if (fs.readFileSync(stateFile, "utf8") === content) return;
    } catch {}
  }
  fs.mkdirSync(path.dirname(path.resolve(stateFile)), { recursive: true });
  const tmp = `${stateFile}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  fs.writeFileSync(tmp, content, "utf8");
  fs.renameSync(tmp, stateFile);
}

function conflictCopyRel(rel, side) {
  const ext = path.posix.extname(rel);
  const base = ext ? rel.slice(0, -ext.length) : rel;
  return `${base}.conflict-${side}${ext}`;
}

function fullPath(rootDir, rel) {
  return path.join(rootDir, ...rel.split("/"));
}

function copyTo(opts, action) {
  const sourceRoot = action.from === "left" ? opts.left : opts.right;
  const targetRoot = action.to === "left" ? opts.left : opts.right;
  const source = fullPath(sourceRoot, action.fromPath || action.path);
  const target = fullPath(targetRoot, action.path);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
}

function deleteFile(opts, action) {
  const root = action.side === "left" ? opts.left : opts.right;
  const target = fullPath(root, action.path);
  try {
    fs.unlinkSync(target);
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
  }
}

function applyActions(opts, actions) {
  for (const action of actions) {
    if (action.type === "copy") copyTo(opts, action);
    else if (action.type === "delete") deleteFile(opts, action);
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const ignored = makeIgnoreMatcher(opts.ignore);
  const statePath = path.resolve(opts.state);
  const leftFiles = await scanDir(opts.left, ignored);
  const rightFiles = await scanDir(opts.right, ignored);
  const baseline = loadState(statePath).files;

  const allPaths = new Set([
    ...Object.keys(leftFiles),
    ...Object.keys(rightFiles),
    ...Object.keys(baseline),
  ]);

  const actions = [];
  const conflicts = [];
  const stats = { copied: 0, deleted: 0, conflicts: 0, unchanged: 0 };
  const plannedConflictPaths = new Map();

  for (const rel of [...allPaths].sort()) {
    if (ignored(rel)) continue;
    const L = Object.prototype.hasOwnProperty.call(leftFiles, rel) ? leftFiles[rel] : null;
    const R = Object.prototype.hasOwnProperty.call(rightFiles, rel) ? rightFiles[rel] : null;
    const B = Object.prototype.hasOwnProperty.call(baseline, rel) ? baseline[rel] : null;

    if (L === R) {
      if (L !== null) stats.unchanged += 1;
      continue;
    }

    const planCopy = (from, fromPath = rel, to, targetPath = rel) => {
      actions.push({ type: "copy", from, fromPath, to, path: targetPath });
      stats.copied += 1;
    };
    const planDelete = (side) => {
      actions.push({ type: "delete", side, path: rel });
      stats.deleted += 1;
    };
    const recordConflict = (type) => {
      stats.conflicts += 1;
      const entry = { path: rel, type, policy: opts.conflict };
      conflicts.push(entry);
      plannedConflictPaths.set(rel, type);
    };

    // First sync (no baseline entry) or newly seen path.
    if (B === null) {
      if (L !== null && R === null) {
        planCopy("left", rel, "right");
      } else if (R !== null && L === null) {
        planCopy("right", rel, "left");
      } else {
        // Both exist with different content.
        resolveConflict("both-modified");
      }
      continue;
    }

    if (L === null && R === null) {
      // Deleted on both sides: just drop from baseline.
      continue;
    }

    if (L === null && R !== null) {
      if (R === B) {
        planDelete("right");
      } else {
        resolveConflict("modify-delete");
      }
      continue;
    }
    if (R === null && L !== null) {
      if (L === B) {
        planDelete("left");
      } else {
        resolveConflict("modify-delete");
      }
      continue;
    }

    // Both sides exist and differ.
    if (L === B) {
      planCopy("right", rel, "left");
    } else if (R === B) {
      planCopy("left", rel, "right");
    } else {
      resolveConflict("both-modified");
    }

    function resolveConflict(type) {
      if (opts.conflict === "fail") {
        recordConflict(type);
        return;
      }
      recordConflict(type);
      if (opts.conflict === "keep-left") {
        if (L !== null) planCopy("left", rel, "right");
        else if (R !== null) planDelete("right");
        return;
      }
      if (opts.conflict === "keep-right") {
        if (R !== null) planCopy("right", rel, "left");
        else if (L !== null) planDelete("left");
        return;
      }
      // both: preserve both original byte streams.
      if (L !== null && R !== null) {
        const conflictRel = conflictCopyRel(rel, "right");
        planCopy("right", rel, "left", conflictRel);
        planCopy("right", rel, "right", conflictRel);
        planCopy("left", rel, "right", rel);
      } else if (L !== null) {
        // Left exists, right deleted: keep the existing bytes on both sides.
        planCopy("left", rel, "right", rel);
      } else {
        // Right exists, left deleted: keep the existing bytes on both sides.
        planCopy("right", rel, "left", rel);
      }
    }
  }

  const unresolved = opts.conflict === "fail" && conflicts.length > 0;
  const publicActions = actions.map((a) =>
    a.type === "copy"
      ? {
          action: "copy",
          path: a.path,
          from: a.from,
          to: a.to,
          ...(a.fromPath !== a.path ? { fromPath: a.fromPath } : {}),
        }
      : { action: "delete", path: a.path, side: a.side },
  );

  if (opts.dryRun) {
    // Planning only: never mutate directories or state.
  } else if (unresolved) {
    // Leave both sides and the state manifest untouched on conflict failure.
  } else {
    applyActions(opts, actions);
    const finalLeft = await scanDir(opts.left, ignored);
    const finalRight = await scanDir(opts.right, ignored);
    const finalMap = { ...finalLeft };
    for (const [rel, hash] of Object.entries(finalRight)) {
      if (!(rel in finalMap)) finalMap[rel] = hash;
    }
    writeState(statePath, finalMap);
  }

  const summary = {
    actions: publicActions,
    conflicts,
    stats,
  };
  if (opts.json) {
    process.stdout.write(JSON.stringify(summary) + "\n");
  } else {
    console.log(
      `Sync ${opts.dryRun ? "(dry-run) " : ""}completed: copied=${stats.copied} deleted=${stats.deleted} conflicts=${stats.conflicts} unchanged=${stats.unchanged}`,
    );
    for (const c of conflicts) console.log(`Conflict [${c.type}]: ${c.path}`);
  }
  process.exitCode = unresolved ? 2 : 0;
}

main().catch((err) => {
  process.stderr.write(`Error: ${err?.message || String(err)}\n`);
  process.exitCode = err instanceof CliError ? 1 : 1;
});
