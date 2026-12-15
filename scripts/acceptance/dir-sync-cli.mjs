import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";

function snapshot(root) {
  return Object.fromEntries(
    fs
      .readdirSync(root, { recursive: true })
      .sort()
      .map((rel) => {
        const file = path.join(root, rel);
        return [
          rel,
          fs.statSync(file).isDirectory() ? null : fs.readFileSync(file, "hex"),
        ];
      }),
  );
}
const put = (dir, value, name = "z.txt") =>
  fs.writeFileSync(path.join(dir, name), value);
const read = (dir, name = "z.txt") =>
  fs.readFileSync(path.join(dir, name), "utf8");
function diverge({ left, right, sync }) {
  put(left, "base");
  put(left, "original", "z.conflict-right.txt");
  sync();
  put(left, "left");
  put(right, "right");
  sync("both");
}
export const cases = {
  "copy-collision": (ctx) => {
    diverge(ctx);
    const contents = new Set();
    for (const d of [ctx.left, ctx.right]) {
      assert.equal(
        read(d, "z.conflict-right.txt"),
        "original",
        "existing file overwritten",
      );
      for (const hex of Object.values(snapshot(d)))
        if (hex !== null) contents.add(Buffer.from(hex, "hex").toString());
    }
    assert.ok(contents.has("left") && contents.has("right"));
  },
  "both-repeat": (ctx) => {
    diverge(ctx);
    const before = [snapshot(ctx.left), snapshot(ctx.right)];
    const { stats } = ctx.sync("both");
    assert.deepEqual([stats.copied, stats.deleted, stats.conflicts], [0, 0, 0]);
    assert.deepEqual([snapshot(ctx.left), snapshot(ctx.right)], before);
  },
  "delete-modify": ({ left, right, sync }) => {
    put(left, "base");
    put(left, "base", "x.txt");
    sync();
    fs.unlinkSync(path.join(left, "x.txt"));
    fs.unlinkSync(path.join(right, "z.txt"));
    put(right, "new", "x.txt");
    put(left, "edited");
    const result = sync("keep-right");
    assert.equal(result.stats.conflicts, 2);
    for (const d of [left, right]) {
      assert.equal(read(d, "x.txt"), "new");
      assert.equal(fs.existsSync(path.join(d, "z.txt")), false);
    }
  },
  "dry-run-first": ({ left, right, sync, root }) => {
    put(left, "a");
    put(right, "b", "b.txt");
    const before = snapshot(root);
    const plan = sync("fail", "--dry-run");
    assert.deepEqual(snapshot(root), before);
    assert.equal(plan.stats.copied, 2);
    assert.ok(plan.actions.length >= 2);
  },
  "equal-edits": ({ left, right, sync }) => {
    put(left, "base");
    sync();
    put(left, "new");
    put(right, "new");
    assert.equal(sync().stats.conflicts, 0);
    fs.unlinkSync(path.join(right, "z.txt"));
    sync();
    assert.equal(fs.existsSync(path.join(left, "z.txt")), false);
  },
};
export async function run(dir, id) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sync-check-"));
  try {
    const left = path.join(root, "left"),
      right = path.join(root, "right");
    fs.mkdirSync(left);
    fs.mkdirSync(right);
    const sync = (policy = "fail", ...args) => {
      const res = spawnSync(
        process.execPath,
        [
          path.join(dir, "cli.mjs"),
          "sync",
          "--left",
          left,
          "--right",
          right,
          "--state",
          path.join(root, "state.json"),
          "--json",
          "--conflict",
          policy,
          ...args,
        ],
        {
          cwd: root,
          windowsHide: true,
          timeout: 5000,
          killSignal: "SIGKILL",
          encoding: "utf8",
        },
      );
      if (res.error) throw res.error;
      assert.equal(res.status, 0, res.stderr || res.stdout);
      return JSON.parse(res.stdout);
    };
    await cases[id]({ left, right, sync, root });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}
