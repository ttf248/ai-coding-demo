import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { DatabaseSync } from "node:sqlite";
import { randomUUID, createHash } from "node:crypto";

const { values: config } = parseArgs({
  options: { port: { type: "string" }, "data-dir": { type: "string" } },
});
fs.mkdirSync(config["data-dir"], { recursive: true });
const db = new DatabaseSync(path.join(config["data-dir"], "files.db"));
db.exec(
  "PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY,kind TEXT,size INTEGER,body BLOB NOT NULL)",
);
const MAX = 8 * 1024 * 1024;
const read = db.prepare("SELECT * FROM files WHERE id=?");
function create(kind, size, body = Buffer.alloc(0)) {
  const id = randomUUID();
  db.prepare("INSERT INTO files VALUES(?,?,?,?)").run(id, kind, size, body);
  return [201, { Location: "/files/" + id }];
}
function transaction(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
function concatenate(header) {
  const refs = header.slice(6).split(" ");
  if (
    refs.length > 32 ||
    refs.some((x) => !/^\/files\/[A-Za-z0-9_-]+$/.test(x))
  )
    return [400];
  let size = 0;
  const chunks = [];
  for (const ref of refs) {
    const row = read.get(ref.slice(7));
    if (!row) return [404];
    if (row.kind !== "partial" || row.size !== row.body.length) return [409];
    size += row.size;
    if (size > MAX) return [413];
    chunks.push(row.body);
  }
  return create("final", size, Buffer.concat(chunks));
}
async function handle(req) {
  const { url, method, headers: h } = req;
  if (method === "GET" && url === "/health")
    return [200, { "Content-Type": "application/json" }, '{"ok":true}'];
  if (h["tus-resumable"] !== "1.0.0") return [412, { "Tus-Version": "1.0.0" }];
  if (method === "POST" && url === "/files") {
    const kind = h["upload-concat"],
      length = h["upload-length"];
    if (kind?.startsWith("final;"))
      return length === undefined
        ? transaction(() => concatenate(kind))
        : [400];
    if ((kind !== undefined && kind !== "partial") || !/^\d+$/.test(length))
      return [400];
    return Number(length) > MAX
      ? [413]
      : create(kind ?? "single", Number(length));
  }
  const id = /^\/files\/([A-Za-z0-9_-]+)$/.exec(url)?.[1];
  if (!id) return [404];
  const row = read.get(id);
  if (!row) return [404];
  if (method === "HEAD")
    return [
      200,
      {
        "Cache-Control": "no-store",
        "Upload-Length": row.size,
        "Upload-Offset": row.body.length,
      },
    ];
  if (method === "GET")
    return row.size === row.body.length
      ? [200, { "Content-Type": "application/octet-stream" }, row.body]
      : [409];
  if (method === "DELETE")
    return [
      db.prepare("DELETE FROM files WHERE id=?").run(id).changes ? 204 : 404,
    ];
  if (method !== "PATCH") return [405];
  if (row.kind === "final") return [403];
  if (h["content-type"] !== "application/offset+octet-stream") return [415];
  if (!/^\d+$/.test(h["upload-offset"])) return [400];
  const offset = Number(h["upload-offset"]);
  const checksum = h["upload-checksum"];
  if (
    checksum !== undefined &&
    (!/^sha256 [a-zA-Z0-9+/]{43}=$/.test(checksum) ||
      Buffer.from(checksum.slice(7), "base64").toString("base64") !==
        checksum.slice(7))
  )
    return [400];
  // Receive before taking the writer lock. Only complete messages may commit.
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= MAX) chunks.push(chunk);
  }
  if (!req.complete) return [400];
  return transaction(() => {
    const current = read.get(id);
    if (!current) return [404];
    if (offset !== current.body.length)
      return [409, { "Upload-Offset": current.body.length }];
    if (offset + size > current.size) return [413];
    const bytes = Buffer.concat(chunks);
    if (
      checksum &&
      createHash("sha256").update(bytes).digest("base64") !== checksum.slice(7)
    )
      return [460];
    db.prepare("UPDATE files SET body=? WHERE id=?").run(
      Buffer.concat([current.body, bytes]),
      id,
    );
    return [204, { "Upload-Offset": offset + size }];
  });
}
http
  .createServer(async (req, res) => {
    res.setHeader("Tus-Resumable", "1.0.0");
    try {
      const [code, headers = {}, body] = await handle(req);
      res.writeHead(code, headers);
      res.end(body);
    } catch {
      if (!res.destroyed) {
        res.writeHead(500);
        res.end();
      }
    }
  })
  .listen(Number(config.port), "127.0.0.1");
