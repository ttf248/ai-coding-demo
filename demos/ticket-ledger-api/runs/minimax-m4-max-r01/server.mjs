#!/usr/bin/env node
import http from "node:http";
import { parseArgs } from "node:util";
import { Store } from "./src/store.mjs";
import { TicketService } from "./src/service.mjs";

const USAGE = "Usage: node server.mjs --port <port> --data-dir <dir> [--host <host>]";
const MAX_BODY_BYTES = 1024 * 1024;
const SHUTDOWN_TIMEOUT_MS = 3000;

function parseOptions() {
  try {
    return parseArgs({
      options: {
        port: { type: "string" },
        "data-dir": { type: "string" },
        host: { type: "string" },
        help: { type: "boolean", short: "h" },
      },
    }).values;
  } catch (error) {
    console.error(`Error: ${error.message}`);
    console.error(USAGE);
    process.exit(1);
  }
}

const options = parseOptions();
if (options.help) {
  console.log(USAGE);
  process.exit(0);
}
const port = options.port === undefined ? 3000 : Number(options.port);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  console.error(`Error: invalid --port '${options.port}'`);
  process.exit(1);
}
const dataDir = options["data-dir"] ?? "./data";
const host = options.host ?? "127.0.0.1";

const store = new Store(dataDir);
const service = new TicketService(store);
service.load();

function send(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
  });
  res.end(payload);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        req.destroy();
        reject(Object.assign(new Error("Request body too large"), { statusCode: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function route(req, res) {
  let url;
  let segments;
  try {
    url = new URL(req.url, "http://localhost");
    segments = url.pathname
      .split("/")
      .filter(Boolean)
      .map((segment) => decodeURIComponent(segment));
  } catch {
    send(res, 400, { error: "Malformed request URL" });
    return;
  }

  let body = null;
  if (req.method === "POST") {
    const text = await readBody(req);
    if (text.trim().length > 0) {
      try {
        body = JSON.parse(text);
      } catch {
        send(res, 400, { error: "Request body must be valid JSON" });
        return;
      }
    }
  }

  const key = typeof req.headers["idempotency-key"] === "string" ? req.headers["idempotency-key"].trim() : "";
  const method = req.method;
  let result;

  if (segments.length === 1 && segments[0] === "health") {
    result = method === "GET" ? service.health() : null;
  } else if (segments.length === 1 && segments[0] === "events") {
    result = method === "POST" ? service.createEvent(body) : null;
  } else if (segments.length === 2 && segments[0] === "events") {
    result = method === "GET" ? service.getEvent(segments[1]) : null;
  } else if (segments.length === 1 && segments[0] === "holds") {
    result = method === "POST" ? service.createHold(body, key) : null;
  } else if (segments.length === 3 && segments[0] === "holds" && segments[2] === "confirm") {
    result = method === "POST" ? service.confirmHold(segments[1], key) : null;
  } else if (segments.length === 3 && segments[0] === "holds" && segments[2] === "release") {
    result = method === "POST" ? service.releaseHold(segments[1]) : null;
  } else if (segments.length === 1 && segments[0] === "ledger") {
    result = method === "GET" ? service.getLedger(url.searchParams.get("eventId")) : null;
  }

  if (!result) {
    send(res, 404, { error: "Not found" });
    return;
  }
  send(res, result.status, result.body);
}

const server = http.createServer((req, res) => {
  route(req, res).catch((error) => {
    if (res.headersSent) {
      res.end();
      return;
    }
    if (error.statusCode === 413) {
      send(res, 413, { error: "Request body too large" });
      return;
    }
    console.error("Unhandled request error:", error);
    send(res, 500, { error: "Internal server error" });
  });
});

server.on("clientError", (error, socket) => {
  if (socket.writable) {
    socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Type: application/json\r\n\r\n{"error":"Malformed HTTP request"}');
  }
});

server.listen(port, host, () => {
  const address = server.address();
  console.log(`READY http://${host}:${address.port}`);
});

/* ---------- 优雅关闭 ---------- */

let shuttingDown = false;
function finish() {
  try {
    // 已提交状态此时已全部在日志中；落盘并压缩为快照后退出。
    store.writeSnapshot(service.serialize());
    store.close();
  } catch (error) {
    console.error("Failed to persist state on shutdown:", error);
    process.exit(1);
  }
  process.exit(0);
}

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received, shutting down`);
  const force = setTimeout(finish, SHUTDOWN_TIMEOUT_MS);
  force.unref();
  server.close(() => {
    clearTimeout(force);
    finish();
  });
  server.closeIdleConnections();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
