#!/usr/bin/env node
// 双向增量目录同步与三路冲突处理 CLI（零依赖，Node.js 22+ ESM）
//
// 用法：
//   node cli.mjs sync --left <dir> --right <dir> --state <state-file>
//                     [--dry-run] [--json] [--conflict keep-left|keep-right|both|fail]
//                     [--ignore <pattern>]...
//
// 基线清单（state 文件）按相对路径记录 { left, right } 两个 SHA-256 摘要（null 表示
// 当时该侧不存在）。普通条目两侧摘要相同；--conflict both 解决过的冲突会保留两侧
// 各自摘要，因此重复执行保持幂等，而冲突在双方再次变化时仍会被重新发现。

import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { parseArgs } from "node:util";

const CONFLICT_POLICIES = new Set(["keep-left", "keep-right", "both", "fail"]);
const STATE_VERSION = 1;

const USAGE =
  '用法：node cli.mjs sync --left <dir> --right <dir> --state <state-file> ' +
  "[--dry-run] [--json] [--conflict keep-left|keep-right|both|fail] [--ignore <pattern>]...";

class UsageError extends Error {}

// ---------------------------------------------------------------- 参数

function parseCli(argv) {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      strict: true,
      options: {
        left: { type: "string" },
        right: { type: "string" },
        state: { type: "string" },
        "dry-run": { type: "boolean", default: false },
        json: { type: "boolean", default: false },
        conflict: { type: "string", default: "fail" },
        ignore: { type: "string", multiple: true },
      },
    });
  } catch (err) {
    throw new UsageError(`${err.message}\n${USAGE}`);
  }
  const { values, positionals } = parsed;
  if (positionals.length !== 1 || positionals[0] !== "sync") {
    throw new UsageError(`缺少或未知的子命令（仅支持 sync）\n${USAGE}`);
  }
  for (const name of ["left", "right", "state"]) {
    if (!values[name]) throw new UsageError(`缺少必填选项 --${name}\n${USAGE}`);
  }
  if (!CONFLICT_POLICIES.has(values.conflict)) {
    throw new UsageError(`--conflict 取值非法：${values.conflict}\n${USAGE}`);
  }
  const left = path.resolve(values.left);
  const right = path.resolve(values.right);
  for (const [label, dir] of [["--left", left], ["--right", right]]) {
    let stat;
    try {
      stat = fs.statSync(dir);
    } catch {
      throw new UsageError(`${label} 目录不存在：${dir}`);
    }
    if (!stat.isDirectory()) throw new UsageError(`${label} 不是目录：${dir}`);
  }
  if (left === right) throw new UsageError("--left 与 --right 不能是同一个目录");
  return {
    left,
    right,
    state: path.resolve(values.state),
    dryRun: values["dry-run"],
    json: values.json,
    conflict: values.conflict,
    ignore: values.ignore || [],
  };
}

// ---------------------------------------------------------------- 忽略规则

function globToRegExp(pattern) {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, "[^]*")
    .replace(/\?/g, "[^]");
  return new RegExp(`^${escaped}$`);
}

function makeIgnoreFilter(patterns) {
  const regexps = patterns.map(globToRegExp);
  return (rel) => {
    if (regexps.length === 0) return false;
    const segments = rel.split("/");
    const base = segments[segments.length - 1];
    return regexps.some(
      (re) => re.test(rel) || re.test(base) || segments.slice(0, -1).some((seg) => re.test(seg)),
    );
  };
}

// ---------------------------------------------------------------- 扫描与哈希

async function scan(root, isIgnored, warnings) {
  const files = new Map();
  const dirs = new Set();
  const walk = async (relDir) => {
    const abs = relDir ? path.join(root, relDir) : root;
    const entries = await fsp.readdir(abs, { withFileTypes: true });
    for (const entry of entries) {
      const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
      if (isIgnored(rel)) continue;
      if (entry.isDirectory()) {
        dirs.add(rel);
        await walk(rel);
      } else if (entry.isFile()) {
        files.set(rel, await hashFile(path.join(root, rel)));
      } else {
        warnings.push(`跳过非常规文件：${rel}`);
      }
    }
  };
  await walk("");
  return { files, dirs };
}

// 流式计算 SHA-256，避免大文件一次性读入内存
async function hashFile(file) {
  const hash = crypto.createHash("sha256");
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}

// ---------------------------------------------------------------- 基线

function loadState(stateFile) {
  if (!fs.existsSync(stateFile)) return new Map();
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(stateFile, "utf8"));
  } catch (err) {
    throw new UsageError(`基线文件无法解析：${stateFile}（${err.message}）`);
  }
  if (!raw || typeof raw !== "object" || typeof raw.entries !== "object") {
    throw new UsageError(`基线文件格式不正确：${stateFile}`);
  }
  const entries = new Map();
  for (const [rel, value] of Object.entries(raw.entries)) {
    if (typeof value === "string") entries.set(rel, { left: value, right: value });
    else if (value && typeof value === "object") {
      entries.set(rel, {
        left: typeof value.left === "string" ? value.left : null,
        right: typeof value.right === "string" ? value.right : null,
      });
    }
  }
  return entries;
}

function serializeState(entries) {
  const sorted = [...entries.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const obj = {};
  for (const [rel, value] of sorted) obj[rel] = { left: value.left, right: value.right };
  return `${JSON.stringify({ version: STATE_VERSION, entries: obj }, null, 2)}\n`;
}

function writeStateAtomic(stateFile, text) {
  fs.mkdirSync(path.dirname(stateFile), { recursive: true });
  const tmp = `${stateFile}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  try {
    fs.writeFileSync(tmp, text, "utf8");
    fs.renameSync(tmp, stateFile);
  } catch (err) {
    fs.rmSync(tmp, { force: true });
    throw err;
  }
}

// ---------------------------------------------------------------- 三路判定

function classify(base, L, R) {
  const lExists = L !== null;
  const rExists = R !== null;
  if (!base) {
    if (lExists && !rExists) return { kind: "copy", from: "left" };
    if (!lExists && rExists) return { kind: "copy", from: "right" };
    if (lExists && rExists) {
      return L === R ? { kind: "same" } : { kind: "conflict", reason: "两侧内容不同" };
    }
    return { kind: "none" };
  }
  const lChanged = lExists ? L !== base.left : base.left !== null;
  const rChanged = rExists ? R !== base.right : base.right !== null;
  if (!lChanged && !rChanged) return { kind: "unchanged" };
  if (lChanged && !rChanged) {
    return lExists ? { kind: "copy", from: "left" } : { kind: "delete", side: "right" };
  }
  if (!lChanged && rChanged) {
    return rExists ? { kind: "copy", from: "right" } : { kind: "delete", side: "left" };
  }
  if (lExists && rExists && L === R) return { kind: "same" };
  if (!lExists && !rExists) return { kind: "both-deleted" };
  return {
    kind: "conflict",
    reason: lExists && rExists ? "两侧均已修改" : lExists ? "左侧修改、右侧删除" : "左侧删除、右侧修改",
  };
}

// ---------------------------------------------------------------- 文件操作

function pruneEmptyDirs(root, rel) {
  let dir = path.dirname(rel);
  while (dir && dir !== ".") {
    const abs = path.join(root, dir);
    try {
      if (fs.readdirSync(abs).length > 0) break;
      fs.rmdirSync(abs);
    } catch {
      break;
    }
    dir = path.dirname(dir);
  }
}

function copyFile(srcRoot, destRoot, rel, srcRel = rel) {
  const src = path.join(srcRoot, srcRel);
  const dest = path.join(destRoot, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

function deleteFile(root, rel) {
  fs.rmSync(path.join(root, rel), { force: false });
  pruneEmptyDirs(root, rel);
}

// 冲突副本名：stem.conflict-<side>.ext；已存在且内容不同则追加序号
function conflictCopyName(rel, side, taken) {
  const dir = path.posix.dirname(rel);
  const base = path.posix.basename(rel);
  const dot = base.lastIndexOf(".");
  const stem = dot > 0 ? base.slice(0, dot) : base;
  const ext = dot > 0 ? base.slice(dot) : "";
  let candidate = `${stem}.conflict-${side}${ext}`;
  let n = 2;
  while (taken.has(candidate)) {
    candidate = `${stem}.conflict-${side}-${n}${ext}`;
    n += 1;
  }
  return dir === "." ? candidate : `${dir}/${candidate}`;
}

// ---------------------------------------------------------------- 主流程

async function runSync(options) {
  const { left, right, state, dryRun, conflict, ignore } = options;
  const isIgnored = makeIgnoreFilter(ignore);
  const warnings = [];
  const baseline = loadState(state);
  const [leftScan, rightScan] = await Promise.all([
    scan(left, isIgnored, warnings),
    scan(right, isIgnored, warnings),
  ]);

  const allPaths = new Set([
    ...leftScan.files.keys(),
    ...rightScan.files.keys(),
    ...baseline.keys(),
  ]);
  // 基线中已被忽略规则覆盖的路径直接丢弃
  for (const rel of [...allPaths]) if (isIgnored(rel)) allPaths.delete(rel);

  const actions = [];
  const conflicts = [];
  const next = new Map();
  const stats = { copied: 0, deleted: 0, conflicts: 0, unchanged: 0 };
  // 执行阶段新增的冲突副本路径，用于避免重名
  const planned = new Set();

  const roots = { left, right };
  const apply = (fn) => {
    if (!dryRun) fn();
  };

  for (const rel of [...allPaths].sort()) {
    const L = leftScan.files.has(rel) ? leftScan.files.get(rel) : null;
    const R = rightScan.files.has(rel) ? rightScan.files.get(rel) : null;
    const base = baseline.get(rel);

    const typeMismatch =
      (L !== null && rightScan.dirs.has(rel)) || (R !== null && leftScan.dirs.has(rel));
    const decision = typeMismatch
      ? { kind: "conflict", reason: "一侧为文件、另一侧为目录" }
      : classify(base, L, R);

    switch (decision.kind) {
      case "none":
        break;
      case "unchanged":
        stats.unchanged += 1;
        next.set(rel, base);
        break;
      case "same":
        stats.unchanged += 1;
        next.set(rel, { left: L, right: R });
        break;
      case "both-deleted":
        actions.push({ action: "baseline", path: rel, detail: "两侧均已删除，移除基线" });
        break;
      case "copy": {
        const from = decision.from;
        const to = from === "left" ? "right" : "left";
        const hash = from === "left" ? L : R;
        apply(() => copyFile(roots[from], roots[to], rel));
        actions.push({ action: "copy", path: rel, from, to });
        stats.copied += 1;
        next.set(rel, { left: hash, right: hash });
        break;
      }
      case "delete": {
        const side = decision.side;
        apply(() => deleteFile(roots[side], rel));
        actions.push({ action: "delete", path: rel, side });
        stats.deleted += 1;
        break; // 不写入新基线
      }
      case "conflict": {
        stats.conflicts += 1;
        const entry = { path: rel, reason: decision.reason, policy: conflict };
        if (decision.reason === "一侧为文件、另一侧为目录") {
          // 类型冲突不做任何破坏性处理，任何策略下都只报告
          entry.resolution = "reported";
          conflicts.push(entry);
          if (base) next.set(rel, base);
          break;
        }
        if (conflict === "fail") {
          entry.resolution = "unresolved";
          conflicts.push(entry);
          if (base) next.set(rel, base);
        } else if (conflict === "keep-left" || conflict === "keep-right") {
          const winner = conflict === "keep-left" ? "left" : "right";
          const loser = winner === "left" ? "right" : "left";
          const winnerHash = winner === "left" ? L : R;
          if (winnerHash !== null) {
            apply(() => copyFile(roots[winner], roots[loser], rel));
            actions.push({ action: "copy", path: rel, from: winner, to: loser, conflict: true });
            stats.copied += 1;
          } else {
            apply(() => deleteFile(roots[loser], rel));
            actions.push({ action: "delete", path: rel, side: loser, conflict: true });
            stats.deleted += 1;
          }
          entry.resolution = conflict;
          conflicts.push(entry);
          next.set(rel, { left: winnerHash, right: winnerHash });
        } else {
          // both：双方原始字节都保留，缺失的一侧补写对方的冲突副本
          const copies = [];
          // 把 sourceSide 上冲突文件的原始字节，以冲突副本名写到另一侧
          const addCopy = (sourceSide, hash) => {
            const name = conflictCopyName(rel, sourceSide, planned);
            planned.add(name);
            const targetSide = sourceSide === "left" ? "right" : "left";
            apply(() => copyFile(roots[sourceSide], roots[targetSide], name, rel));
            actions.push({ action: "copy", path: name, from: sourceSide, to: targetSide, conflict: true });
            stats.copied += 1;
            copies.push({ name, hash, targetSide });
          };
          if (L !== null && R !== null) {
            addCopy("right", R);
            addCopy("left", L);
          } else if (L !== null) {
            addCopy("left", L);
          } else {
            addCopy("right", R);
          }
          entry.resolution = "both";
          entry.copies = copies.map((c) => c.name);
          conflicts.push(entry);
          next.set(rel, { left: L, right: R });
          // 冲突副本只存在于接收侧；基线如实记录，下一次同步不会把它再传播回去
          for (const c of copies) {
            next.set(c.name, {
              left: c.targetSide === "left" ? c.hash : null,
              right: c.targetSide === "right" ? c.hash : null,
            });
          }
        }
        break;
      }
      default:
        throw new Error(`未知决策 ${decision.kind}`);
    }
  }

  // 未变化的既有冲突副本等基线条目保持不变（上面已逐条写入 next）
  const serialized = serializeState(next);
  let stateWritten = false;
  if (!dryRun) {
    const previous = fs.existsSync(state) ? fs.readFileSync(state, "utf8") : null;
    if (previous !== serialized) {
      writeStateAtomic(state, serialized);
      stateWritten = true;
    }
  }

  const unresolved = conflicts.some((c) => c.resolution === "unresolved" || c.resolution === "reported");
  return {
    actions,
    conflicts,
    stats,
    dryRun,
    stateWritten,
    warnings,
    exitCode: unresolved ? 2 : 0,
  };
}

function printText(result) {
  for (const a of result.actions) {
    if (a.action === "copy") {
      console.log(`${a.conflict ? "冲突副本" : "复制"} ${a.from} -> ${a.to}: ${a.path}`);
    } else if (a.action === "delete") {
      console.log(`删除 ${a.side}: ${a.path}`);
    } else {
      console.log(`基线: ${a.path}（${a.detail}）`);
    }
  }
  for (const c of result.conflicts) {
    console.log(`冲突: ${c.path}（${c.reason}，策略 ${c.policy}，结果 ${c.resolution}）`);
  }
  for (const w of result.warnings) console.log(`警告: ${w}`);
  if (result.dryRun) console.log("（dry-run：未修改任何文件）");
  const s = result.stats;
  console.log(`统计: copied=${s.copied} deleted=${s.deleted} conflicts=${s.conflicts} unchanged=${s.unchanged}`);
}

async function main() {
  let options;
  try {
    options = parseCli(process.argv.slice(2));
  } catch (err) {
    if (err instanceof UsageError) {
      console.error(err.message);
      process.exit(1);
    }
    throw err;
  }
  const result = await runSync(options);
  if (options.json) {
    process.stdout.write(
      `${JSON.stringify({ actions: result.actions, conflicts: result.conflicts, stats: result.stats })}\n`,
    );
  } else {
    printText(result);
  }
  process.exit(result.exitCode);
}

main().catch((err) => {
  console.error(`运行失败：${err.message}`);
  process.exit(1);
});
