import { createReadStream, createWriteStream } from "node:fs";
import { lstat, mkdir, readFile, readdir, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { pipeline } from "node:stream/promises";

export function inside(parent, child) {
  const rel = path.relative(parent, child);
  return rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel);
}

export function makeIgnore(patterns, excluded) {
  const rules = patterns.map(pattern => {
    const parts = pattern.replaceAll("\\", "/").replace(/\/+$/, "").split("*");
    const regex = parts.map(s => s.replace(/[.*+?^\x24{}()|[\]\\]/g, "\\$&")).join("[^/]*");
    return { full: pattern.includes("/") || pattern.includes("\\"), re: new RegExp("^" + regex + "$") };
  });
  return name => {
    let prefix = "";
    for (const part of name.split("/")) {
      prefix += (prefix ? "/" : "") + part;
      if (excluded.has(prefix) || rules.some(({full, re}) => re.test(full ? prefix : part))) return true;
    }
    return false;
  };
}

export async function digest(file) {
  const hash = createHash("sha256");
  for await (const bytes of createReadStream(file)) hash.update(bytes);
  return hash.digest("hex");
}

export async function scan(root, ignored) {
  const files = new Map(), directories = new Set(), special = new Set();
  async function visit(parent) {
    for (const entry of await readdir(path.join(root, parent), { withFileTypes: true })) {
      const name = parent ? parent + "/" + entry.name : entry.name;
      if (ignored(name)) continue;
      if (entry.isDirectory()) { directories.add(name); await visit(name); }
      else if (entry.isFile()) files.set(name, await digest(path.join(root, name)));
      else special.add(name);
    }
  }
  await visit("");
  return { files, directories, special };
}

function safeRelative(name) {
  return name && !path.isAbsolute(name) && !name.includes("\\") &&
    !name.includes("\0") && !/^[A-Za-z]:/.test(name) &&
    name.split("/").every(part => part && part !== "." && part !== "..");
}

export async function loadBaseline(filename) {
  let text;
  try {
    const stat = await lstat(filename);
    if (!stat.isFile()) throw new Error("expected a regular state file: " + filename);
    text = await readFile(filename, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
  const data = JSON.parse(text);
  if (data?.version !== 1 || !data.files || typeof data.files !== "object" || Array.isArray(data.files)) {
    throw new Error("invalid state manifest");
  }
  const entries = Object.entries(data.files);
  for (const [name, hash] of entries) {
    if (!safeRelative(name) || typeof hash !== "string" || !/^[a-f0-9]{64}$/.test(hash)) {
      throw new Error("invalid state entry: " + name);
    }
  }
  return new Map(entries);
}

export async function saveBaseline(filename, baseline) {
  const files = Object.fromEntries([...baseline.keys()].sort().map(key => [key, baseline.get(key)]));
  const tmp = path.join(path.dirname(filename), ".dir-sync-" + randomUUID() + ".tmp");
  try {
    await writeFile(tmp, JSON.stringify({ version: 1, files }, null, 2) + "\n", { flag: "wx", flush: true });
    await rename(tmp, filename);
  } finally {
    await removeTemp(tmp);
  }
}

async function removeTemp(tmp) {
  try { await unlink(tmp); } catch (error) { if (error.code !== "ENOENT") throw error; }
}

// Inspect each component. A directory link or a type change must never redirect a write.
async function fileAt(root, name, createParents = false) {
  if (!safeRelative(name)) throw new Error("invalid relative path: " + name);
  const parts = name.split("/");
  let parent = root;
  for (const part of parts.slice(0,-1)) {
    parent = path.join(parent, part);
    if (createParents) {
      try { await mkdir(parent); } catch (error) { if (error.code !== "EEXIST") throw error; }
    }
    if (!(await lstat(parent)).isDirectory()) throw new Error("expected a directory: " + parent);
  }
  return path.join(parent, parts.at(-1));
}

async function verify(file, expected) {
  let stat;
  try { stat = await lstat(file); } catch (error) {
    if (error.code === "ENOENT" && expected === null) return;
    throw error;
  }
  if (!stat.isFile() || expected === null || await digest(file) !== expected) {
    throw new Error("file changed since scan: " + file);
  }
}

export function checkDestinations(actions, trees) {
  for (const action of actions) {
    const tree = trees[action.to];
    if (tree.special.has(action.path) || tree.directories.has(action.path)) {
      throw new Error("destination is not a regular file: " + action.path);
    }
    for (let p = path.posix.dirname(action.path); p !== "."; p = path.posix.dirname(p)) {
      if (tree.files.has(p) || tree.special.has(p)) throw new Error("destination parent is not a directory: " + p);
    }
  }
}

export async function apply(action, roots) {
  const dest = await fileAt(roots[action.to], action.path, action.type === "copy");
  if (action.type === "delete") {
    await verify(dest, action.previous);
    await unlink(dest);
    return;
  }
  const source = await fileAt(roots[action.from], action.sourcePath);
  if (!(await lstat(source)).isFile()) throw new Error("source is not a regular file: " + source);
  const tmp = path.join(path.dirname(dest), ".dir-sync-" + randomUUID() + ".tmp");
  try {
    await pipeline(createReadStream(source), createWriteStream(tmp, { flags: "wx", flush: true }));
    if (await digest(tmp) !== action.hash) throw new Error("source changed during copy: " + source);
    await verify(dest, action.previous);
    await rename(tmp, dest);
  } finally {
    await removeTemp(tmp);
  }
}
