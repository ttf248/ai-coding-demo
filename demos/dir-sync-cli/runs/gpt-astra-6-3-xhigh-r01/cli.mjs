import { parseArgs } from "node:util";
import { createReadStream } from "node:fs";
import * as fs from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";

const fail = (message) => {
  throw Error(message);
};
const str = { type: "string" };
const boolean = { type: "boolean" };
async function digest(file) {
  const h = createHash("sha256");
  for await (const chunk of createReadStream(file)) h.update(chunk);
  return h.digest("hex");
}
function inside(dir, file) {
  const rel = path.relative(dir, file);
  return (
    rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel)
  );
}
async function main() {
  const { values: o, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      left: str,
      right: str,
      state: str,
      json: boolean,
      "dry-run": boolean,
      conflict: { ...str, default: "fail" },
      ignore: { ...str, multiple: true, default: [] },
    },
  });
  if (
    positionals.length !== 1 ||
    positionals[0] !== "sync" ||
    !o.left ||
    !o.right ||
    !o.state ||
    !["fail", "keep-left", "keep-right", "both"].includes(o.conflict)
  )
    fail(
      "Usage: sync --left DIR --right DIR --state FILE [--json] [--dry-run] [--conflict fail|both|keep-left|keep-right] [--ignore GLOB]",
    );
  const left = await fs.realpath(o.left),
    right = await fs.realpath(o.right),
    state = path.resolve(o.state);
  if (inside(left, right) || inside(right, left))
    fail("Roots must be disjoint");
  const patterns = o.ignore.map(
    (p) =>
      new RegExp(
        "^" +
          p
            .replaceAll("\\", "/")
            .replace(/\/$/, "")
            .split("*")
            .map((s) => s.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&"))
            .join(".*") +
          "$",
      ),
  );
  const ignored = (p) =>
    p
      .split("/")
      .some((s, i, a) =>
        patterns.some(
          (re) => re.test(s) || re.test(a.slice(0, i + 1).join("/")),
        ),
      ) || [left, right].some((root) => path.resolve(root, p) === state);
  let base = {};
  try {
    base = JSON.parse(await fs.readFile(state, "utf8")).files;
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  if (!base || Array.isArray(base) || typeof base !== "object")
    fail("Invalid state");
  const all = new Set();
  for (const [p, h] of Object.entries(base)) {
    if (
      p.split("/").some((s) => !s || s === ".." || s === ".") ||
      /[\\:\0]/.test(p) ||
      !/^[0-9a-f]{64}$/.test(h)
    )
      fail("Invalid state entry");
    if (!ignored(p)) all.add(p);
  }
  const occupied = new Set();
  async function scan(root) {
    const map = new Map();
    async function walk(dir) {
      for (const entry of await fs.readdir(path.join(root, dir), {
        withFileTypes: true,
      })) {
        const p = dir + entry.name;
        occupied.add(p.toLowerCase());
        if (ignored(p)) continue;
        if (entry.isDirectory()) await walk(p + "/");
        else if (entry.isFile()) {
          all.add(p);
          map.set(p, await digest(path.join(root, p)));
        } else fail("Unsupported special file: " + p);
      }
    }
    await walk("");
    return map;
  }
  const L = await scan(left),
    R = await scan(right);
  const stats = { copied: 0, deleted: 0, conflicts: 0, unchanged: 0 };
  const actions = [],
    conflicts = [],
    next = new Map(Object.entries(base));
  function plan(p, side, h, dest = p) {
    const to = side === "left" ? "right" : "left";
    if (h === undefined) {
      actions.push({ type: "delete", path: dest, to });
      next.delete(dest);
      stats.deleted++;
    } else {
      actions.push({ type: "copy", path: p, from: side, to, dest });
      next.set(dest, h);
      stats.copied++;
    }
  }
  for (const p of [...all].sort()) {
    const a = L.get(p),
      b = R.get(p),
      old = next.get(p);
    if (a === b) {
      if (a === undefined) next.delete(p);
      else {
        next.set(p, a);
        stats.unchanged++;
      }
    } else if (a === old) plan(p, "right", b);
    else if (b === old) plan(p, "left", a);
    else {
      conflicts.push({
        path: p,
        left: a ?? null,
        right: b ?? null,
        strategy: o.conflict,
      });
      stats.conflicts++;
      if (o.conflict === "fail") continue;
      if (o.conflict === "both" && a && b) {
        const ext = path.posix.extname(p);
        let copy,
          i = 0;
        do {
          copy =
            p.slice(0, p.length - ext.length) +
            ".conflict-right" +
            (i ? "-" + i : "") +
            ext;
          i++;
        } while (occupied.has(copy.toLowerCase()) || all.has(copy));
        occupied.add(copy.toLowerCase());
        // Save the losing bytes on both sides before replacing the right original.
        plan(p, "right", b, copy);
        actions.push({
          type: "copy",
          path: p,
          from: "right",
          to: "right",
          dest: copy,
        });
        stats.copied++;
      }
      if (o.conflict === "keep-right" || (o.conflict === "both" && !a))
        plan(p, "right", b);
      else plan(p, "left", a);
    }
  }
  if (conflicts.length && o.conflict === "fail") process.exitCode = 2;
  else if (!o["dry-run"]) {
    const roots = { left, right };
    async function replace(file, write) {
      const dir = path.dirname(file);
      await fs.mkdir(dir, { recursive: true });
      const tmp = path.join(dir, ".sync-" + randomUUID());
      try {
        await write(tmp);
        await fs.rename(tmp, file);
      } finally {
        await fs.rm(tmp, { force: true });
      }
    }
    for (const action of actions) {
      const file = path.join(roots[action.to], action.dest ?? action.path);
      if (action.type === "delete") await fs.unlink(file);
      else
        await replace(file, async (tmp) => {
          await fs.copyFile(path.join(roots[action.from], action.path), tmp);
          if ((await digest(tmp)) !== next.get(action.dest))
            fail("Source changed: " + action.path);
        });
    }
    const data = JSON.stringify(
      { version: 1, files: Object.fromEntries(next) },
      null,
      2,
    );
    await replace(state, (tmp) =>
      fs.writeFile(tmp, data, { flag: "wx", flush: true }),
    );
  }
  console.log(
    o.json
      ? JSON.stringify({ actions, conflicts, stats })
      : [
          ...actions.map(
            (a) => a.type + " " + (a.dest ?? a.path) + " → " + a.to,
          ),
          ...conflicts.map((c) => "conflict " + c.path),
          JSON.stringify(stats),
        ].join("\n"),
  );
}
main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
