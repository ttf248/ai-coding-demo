import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const CLI = fileURLToPath(new URL("../cli.mjs", import.meta.url));

async function run(args) {
  try {
    const { stdout, stderr } = await execFileAsync(process.execPath, [CLI, ...args], { encoding: "utf8" });
    return { code: 0, stdout, stderr };
  } catch (error) {
    return { code: error.code, stdout: error.stdout ?? "", stderr: error.stderr ?? "" };
  }
}

function makeWorkspace() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dir-sync-"));
  const left = path.join(root, "left");
  const right = path.join(root, "right");
  fs.mkdirSync(left);
  fs.mkdirSync(right);
  const state = path.join(root, "state", "baseline.json");
  const write = (side, relative, content) => {
    const target = path.join(side, ...relative.split("/"));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  };
  const read = (side, relative) => fs.readFileSync(path.join(side, ...relative.split("/")));
  const exists = (side, relative) => fs.existsSync(path.join(side, ...relative.split("/")));
  const sync = async (...extra) => {
    const result = await run(["sync", "--left", left, "--right", right, "--state", state, "--json", ...extra]);
    return { ...result, json: result.stdout ? JSON.parse(result.stdout) : null };
  };
  return {
    root,
    left,
    right,
    state,
    write,
    read,
    exists,
    sync,
    cleanup: () => fs.rmSync(root, { recursive: true, force: true }),
  };
}

const NOOP = { copied: 0, deleted: 0, conflicts: 0 };

test("首次同步：单侧文件互拷、相同文件视为已同步、写入基线并可幂等重跑", async () => {
  const ws = makeWorkspace();
  try {
    const binary = Buffer.from(Array.from({ length: 256 }, (_, index) => index));
    ws.write(ws.left, "a.txt", "A");
    ws.write(ws.left, "nested/deep/x.bin", binary);
    ws.write(ws.left, "文档/说明.txt", "中文内容");
    ws.write(ws.right, "a.txt", "A");
    ws.write(ws.right, "b.txt", "B");

    const first = await ws.sync();
    assert.equal(first.code, 0, first.stderr);
    assert.deepEqual(first.json.stats, { copied: 3, deleted: 0, conflicts: 0, unchanged: 1 });
    assert.equal(ws.read(ws.right, "nested/deep/x.bin").equals(binary), true);
    assert.equal(ws.read(ws.right, "文档/说明.txt").toString("utf8"), "中文内容");
    assert.equal(ws.read(ws.left, "b.txt").toString("utf8"), "B");
    assert.ok(fs.existsSync(ws.state));

    const second = await ws.sync();
    assert.equal(second.code, 0);
    assert.deepEqual(second.json.stats, { ...NOOP, unchanged: 4 });
    assert.deepEqual(second.json.actions, []);
    assert.deepEqual(second.json.conflicts, []);
  } finally {
    ws.cleanup();
  }
});

test("增量：单侧修改与单侧删除传播，不会把删除当成新增拷回", async () => {
  const ws = makeWorkspace();
  try {
    ws.write(ws.left, "a.txt", "A");
    ws.write(ws.left, "b.txt", "B");
    ws.write(ws.right, "c.txt", "C");
    await ws.sync();

    ws.write(ws.left, "a.txt", "A2");
    fs.rmSync(path.join(ws.right, "b.txt"));
    ws.write(ws.right, "new/d.txt", "D");

    const result = await ws.sync();
    assert.equal(result.code, 0, result.stderr);
    assert.deepEqual(result.json.stats, { copied: 2, deleted: 1, conflicts: 0, unchanged: 1 });
    assert.equal(ws.read(ws.right, "a.txt").toString("utf8"), "A2");
    assert.equal(ws.exists(ws.left, "b.txt"), false, "deletion must propagate to the left side");
    assert.equal(ws.read(ws.left, "new/d.txt").toString("utf8"), "D");

    const again = await ws.sync();
    assert.deepEqual(again.json.stats, { ...NOOP, unchanged: 3 });
  } finally {
    ws.cleanup();
  }
});

test("两侧改成完全相同的内容：不构成冲突，仅更新基线", async () => {
  const ws = makeWorkspace();
  try {
    ws.write(ws.left, "a.txt", "A");
    await ws.sync();
    ws.write(ws.left, "a.txt", "same");
    ws.write(ws.right, "a.txt", "same");

    const result = await ws.sync();
    assert.equal(result.code, 0);
    assert.deepEqual(result.json.stats, { ...NOOP, unchanged: 1 });
    assert.deepEqual(result.json.conflicts, []);
    const again = await ws.sync();
    assert.deepEqual(again.json.stats, { ...NOOP, unchanged: 1 });
  } finally {
    ws.cleanup();
  }
});

test("冲突 fail：不破坏冲突文件、其余变更照常同步、退出码 2", async () => {
  const ws = makeWorkspace();
  try {
    ws.write(ws.left, "a.txt", "A");
    ws.write(ws.left, "b.txt", "B");
    await ws.sync();
    ws.write(ws.left, "a.txt", "LEFT");
    ws.write(ws.right, "a.txt", "RIGHT");
    ws.write(ws.left, "b.txt", "B2");

    const result = await ws.sync();
    assert.equal(result.code, 2);
    assert.equal(result.json.conflicts.length, 1);
    assert.equal(result.json.conflicts[0].path, "a.txt");
    assert.equal(result.json.conflicts[0].type, "modify-modify");
    assert.equal(result.json.conflicts[0].resolution, "unresolved");
    assert.deepEqual(result.json.stats, { copied: 1, deleted: 0, conflicts: 1, unchanged: 0 });
    assert.equal(ws.read(ws.left, "a.txt").toString("utf8"), "LEFT");
    assert.equal(ws.read(ws.right, "a.txt").toString("utf8"), "RIGHT");
    assert.equal(ws.read(ws.right, "b.txt").toString("utf8"), "B2", "non-conflicting change is still synced");

    const again = await ws.sync();
    assert.equal(again.code, 2);
    assert.equal(again.json.conflicts.length, 1);
    assert.deepEqual(again.json.stats, { ...NOOP, conflicts: 1, unchanged: 1 });
  } finally {
    ws.cleanup();
  }
});

test("冲突 keep-left / keep-right：以胜出方覆盖并更新基线，退出码 0", async () => {
  const ws = makeWorkspace();
  try {
    ws.write(ws.left, "a.txt", "A");
    ws.write(ws.left, "b.txt", "B");
    await ws.sync();

    ws.write(ws.left, "a.txt", "LEFT");
    ws.write(ws.right, "a.txt", "RIGHT");
    const keepLeft = await ws.sync("--conflict", "keep-left");
    assert.equal(keepLeft.code, 0, keepLeft.stderr);
    assert.equal(ws.read(ws.right, "a.txt").toString("utf8"), "LEFT");
    assert.equal(keepLeft.json.conflicts[0].resolution, "keep-left");
    assert.deepEqual((await ws.sync()).json.stats, { ...NOOP, unchanged: 2 });

    ws.write(ws.left, "b.txt", "LEFT-B");
    ws.write(ws.right, "b.txt", "RIGHT-B");
    const keepRight = await ws.sync("--conflict", "keep-right");
    assert.equal(keepRight.code, 0);
    assert.equal(ws.read(ws.left, "b.txt").toString("utf8"), "RIGHT-B");
    assert.deepEqual((await ws.sync()).json.stats, { ...NOOP, unchanged: 2 });
  } finally {
    ws.cleanup();
  }
});

test("冲突 both：双方原始字节都保留，两侧一致且可幂等重跑", async () => {
  const ws = makeWorkspace();
  try {
    const leftBytes = Buffer.from([0, 1, 2, 255, 10, 13]);
    const rightBytes = Buffer.from([9, 8, 7, 0, 0, 0]);
    ws.write(ws.left, "dir/notes.txt", "L");
    ws.write(ws.left, "data.bin", leftBytes);
    await ws.sync();
    ws.write(ws.left, "dir/notes.txt", "LEFT");
    ws.write(ws.right, "dir/notes.txt", "RIGHT");
    ws.write(ws.left, "data.bin", Buffer.from([1, 1, 1]));
    ws.write(ws.right, "data.bin", rightBytes);

    const result = await ws.sync("--conflict", "both");
    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.json.stats.conflicts, 2);
    for (const side of [ws.left, ws.right]) {
      assert.equal(ws.read(side, "dir/notes.txt").toString("utf8"), "LEFT");
      assert.equal(ws.read(side, "dir/notes.conflict-right.txt").toString("utf8"), "RIGHT");
      assert.equal(ws.read(side, "data.bin").equals(Buffer.from([1, 1, 1])), true);
      assert.equal(ws.read(side, "data.conflict-right.bin").equals(rightBytes), true);
    }
    const again = await ws.sync("--conflict", "both");
    assert.equal(again.code, 0);
    assert.deepEqual(again.json.stats, { ...NOOP, unchanged: 4 });
  } finally {
    ws.cleanup();
  }
});

test("修改/删除冲突：fail、keep-left、keep-right、both", async () => {
  const ws = makeWorkspace();
  try {
    ws.write(ws.left, "c.txt", "C");
    ws.write(ws.left, "d.txt", "D");
    await ws.sync();

    // 左侧修改、右侧删除
    ws.write(ws.left, "c.txt", "C2");
    fs.rmSync(path.join(ws.right, "c.txt"));
    const failed = await ws.sync();
    assert.equal(failed.code, 2);
    assert.equal(failed.json.conflicts[0].type, "modify-delete");
    assert.equal(ws.read(ws.left, "c.txt").toString("utf8"), "C2");
    assert.equal(ws.exists(ws.right, "c.txt"), false);

    const keepLeft = await ws.sync("--conflict", "keep-left");
    assert.equal(keepLeft.code, 0);
    assert.equal(ws.read(ws.right, "c.txt").toString("utf8"), "C2");
    assert.deepEqual((await ws.sync()).json.stats, { ...NOOP, unchanged: 2 });

    // 左侧删除、右侧修改
    fs.rmSync(path.join(ws.left, "d.txt"));
    ws.write(ws.right, "d.txt", "D2");
    const keepRight = await ws.sync("--conflict", "keep-right");
    assert.equal(keepRight.code, 0);
    assert.equal(ws.read(ws.left, "d.txt").toString("utf8"), "D2");

    // 再次制造修改/删除冲突，用 both 补回被删除的一侧
    ws.write(ws.left, "d.txt", "D3");
    fs.rmSync(path.join(ws.right, "d.txt"));
    const both = await ws.sync("--conflict", "both");
    assert.equal(both.code, 0);
    assert.equal(ws.read(ws.right, "d.txt").toString("utf8"), "D3");
    assert.deepEqual((await ws.sync()).json.stats, { ...NOOP, unchanged: 2 });
  } finally {
    ws.cleanup();
  }
});

test("dry-run：只输出计划，不改目录也不创建或修改基线", async () => {
  const ws = makeWorkspace();
  try {
    ws.write(ws.left, "a.txt", "A");
    ws.write(ws.right, "b.txt", "B");

    const planned = await ws.sync("--dry-run");
    assert.equal(planned.code, 0);
    assert.equal(planned.json.actions.length, 2);
    assert.deepEqual(planned.json.stats, { copied: 2, deleted: 0, conflicts: 0, unchanged: 0 });
    assert.equal(ws.exists(ws.right, "a.txt"), false);
    assert.equal(ws.exists(ws.left, "b.txt"), false);
    assert.equal(fs.existsSync(ws.state), false, "dry-run must not create the state file");

    await ws.sync();
    ws.write(ws.left, "a.txt", "LEFT");
    ws.write(ws.right, "a.txt", "RIGHT");
    const before = fs.readFileSync(ws.state);
    const conflictPlan = await ws.sync("--dry-run");
    assert.equal(conflictPlan.code, 2);
    assert.equal(conflictPlan.json.conflicts.length, 1);
    assert.equal(ws.read(ws.left, "a.txt").toString("utf8"), "LEFT");
    assert.equal(ws.read(ws.right, "a.txt").toString("utf8"), "RIGHT");
    assert.equal(fs.readFileSync(ws.state).equals(before), true, "dry-run must not modify the state file");
  } finally {
    ws.cleanup();
  }
});

test("忽略规则：通配符、目录名与路径模式", async () => {
  const ws = makeWorkspace();
  try {
    ws.write(ws.left, "keep.txt", "keep");
    ws.write(ws.left, "scratch.tmp", "tmp");
    ws.write(ws.left, "node_modules/pkg/index.js", "nm");
    ws.write(ws.left, "build/out.js", "out");
    ws.write(ws.left, "build/keep.txt", "b");
    ws.write(ws.left, "src/gen/a.js", "gen");
    ws.write(ws.left, "src/main.js", "main");

    const result = await ws.sync(
      "--ignore",
      "*.tmp",
      "--ignore",
      "node_modules",
      "--ignore",
      "build/*",
      "--ignore",
      "src/gen",
    );
    assert.equal(result.code, 0, result.stderr);
    assert.deepEqual(result.json.stats, { copied: 2, deleted: 0, conflicts: 0, unchanged: 0 });
    assert.equal(ws.exists(ws.right, "keep.txt"), true);
    assert.equal(ws.exists(ws.right, "src/main.js"), true);
    for (const ignored of ["scratch.tmp", "node_modules/pkg/index.js", "build/out.js", "build/keep.txt", "src/gen/a.js"]) {
      assert.equal(ws.exists(ws.right, ignored), false, `${ignored} should be ignored`);
    }
  } finally {
    ws.cleanup();
  }
});

test("Unicode 文件名与任意二进制字节无损同步", async () => {
  const ws = makeWorkspace();
  try {
    const bytes = Buffer.from(Array.from({ length: 4096 }, (_, index) => (index * 31) % 256));
    const names = ["数据/报表 2026.csv", "emoji-😀.bin", "空 格.txt", "áccent.txt"];
    for (const name of names) ws.write(ws.left, name, bytes);
    const result = await ws.sync();
    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.json.stats.copied, names.length);
    for (const name of names) {
      assert.equal(ws.read(ws.right, name).equals(bytes), true, `${name} must be byte-identical`);
    }
  } finally {
    ws.cleanup();
  }
});

test("参数错误与不存在的目录：退出码 1", async () => {
  const ws = makeWorkspace();
  try {
    const cases = [
      [],
      ["sync", "--left", ws.left, "--right", ws.right],
      ["sync", "--left", ws.left, "--right", ws.right, "--state", ws.state, "--conflict", "nope"],
      ["sync", "--left", path.join(ws.root, "missing"), "--right", ws.right, "--state", ws.state],
      ["sync", "--left", ws.left, "--right", ws.right, "--state", ws.state, "--bogus"],
      ["status", "--left", ws.left, "--right", ws.right, "--state", ws.state],
    ];
    for (const args of cases) {
      const result = await run(args);
      assert.equal(result.code, 1, `expected exit 1 for: ${args.join(" ")}`);
      assert.match(result.stderr, /Error:/);
      assert.equal(result.stdout, "");
    }
    assert.equal(fs.existsSync(ws.state), false);
  } finally {
    ws.cleanup();
  }
});
