#!/usr/bin/env node
// 高并发票务预订与幂等账本服务（零外部依赖，Node.js 22+）
// 启动：node server.mjs --port <port> --data-dir <dir>
//
// 并发模型：所有状态变更都在事件循环的同一 tick 内同步完成（先校验、再改内存、
// 再追加日志），因此不存在“检查后写入”的竞态窗口；磁盘持久化使用带校验和的
// 追加式日志（journal），每条记录一次 write + fsync，重启时重放。

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    port: { type: "string", default: "3000" },
    "data-dir": { type: "string", default: "data" },
  },
});
const port = Number(values.port);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  console.error("Invalid --port");
  process.exit(1);
}
const dataDir = path.resolve(values["data-dir"]);
fs.mkdirSync(dataDir, { recursive: true });
const journalPath = path.join(dataDir, "journal.log");

// ---------------------------------------------------------------- 状态

const events = new Map(); // id -> { id, name, totalSeats, priceCents, held, confirmed }
const holds = new Map(); // holdId -> hold
const holdKeys = new Map(); // Idempotency-Key -> { payloadHash, status, body }
const confirmKeys = new Map(); // Idempotency-Key -> { holdId, status, body }
const ledger = []; // 不可变流水

// ---------------------------------------------------------------- 日志

let journalFd = null;
let journalSeq = 0;

function checksum(text) {
  return crypto.createHash("sha256").update(text).digest("hex").slice(0, 16);
}

function replay() {
  if (!fs.existsSync(journalPath)) return;
  const raw = fs.readFileSync(journalPath, "utf8");
  let validBytes = 0;
  for (const line of raw.split("\n")) {
    const bytes = Buffer.byteLength(line, "utf8") + 1;
    if (!line.trim()) {
      if (validBytes + bytes <= Buffer.byteLength(raw, "utf8")) validBytes += bytes;
      continue;
    }
    const tab = line.lastIndexOf("\t");
    if (tab < 0) break; // 半写记录：丢弃
    const body = line.slice(0, tab);
    if (checksum(body) !== line.slice(tab + 1)) break;
    let rec;
    try {
      rec = JSON.parse(body);
    } catch {
      break;
    }
    apply(rec);
    validBytes += bytes;
  }
  // 截断可能存在的半写尾部，保证后续追加位置干净
  const size = fs.statSync(journalPath).size;
  if (validBytes < size) fs.truncateSync(journalPath, validBytes);
}

function append(rec) {
  rec.seq = ++journalSeq;
  const body = JSON.stringify(rec);
  fs.writeSync(journalFd, `${body}\t${checksum(body)}\n`);
  fs.fsyncSync(journalFd);
}

// 把已构造的记录同时写入内存与日志；写入失败时由调用方抛出 500。
function commit(rec) {
  append(rec);
  apply(rec);
}

function apply(rec) {
  switch (rec.t) {
    case "event":
      events.set(rec.event.id, { ...rec.event, held: 0, confirmed: 0 });
      break;
    case "hold": {
      const h = rec.hold;
      holds.set(h.holdId, { ...h });
      const e = events.get(h.eventId);
      e.held += h.quantity;
      holdKeys.set(rec.key, {
        payloadHash: rec.payloadHash,
        status: rec.status,
        body: rec.body,
      });
      break;
    }
    case "confirm": {
      const h = holds.get(rec.holdId);
      h.status = "CONFIRMED";
      h.ledgerEntryId = rec.entry.ledgerEntryId;
      h.confirmedAt = rec.entry.createdAt;
      const e = events.get(h.eventId);
      e.held -= h.quantity;
      e.confirmed += h.quantity;
      ledger.push({ ...rec.entry });
      if (rec.key) confirmKeys.set(rec.key, { holdId: rec.holdId, status: 200, body: rec.body });
      break;
    }
    case "release": {
      const h = holds.get(rec.holdId);
      h.status = "RELEASED";
      h.releasedAt = rec.at;
      events.get(h.eventId).held -= h.quantity;
      break;
    }
    case "expire": {
      const h = holds.get(rec.holdId);
      h.status = "EXPIRED";
      h.expiredAt = rec.at;
      events.get(h.eventId).held -= h.quantity;
      break;
    }
    default:
      throw new Error(`Unknown journal record type: ${rec.t}`);
  }
}

// ---------------------------------------------------------------- 业务

const now = () => Date.now();
const iso = (ms) => new Date(ms).toISOString();

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sweepExpired() {
  const t = now();
  for (const h of holds.values()) {
    if (h.status === "HELD" && h.expiresAtMs <= t) {
      commit({ t: "expire", holdId: h.holdId, at: iso(t) });
    }
  }
}

function eventView(e) {
  return {
    id: e.id,
    name: e.name,
    totalSeats: e.totalSeats,
    priceCents: e.priceCents,
    availableSeats: e.totalSeats - e.held - e.confirmed,
    heldSeats: e.held,
    confirmedSeats: e.confirmed,
  };
}

function holdView(h) {
  const view = {
    holdId: h.holdId,
    eventId: h.eventId,
    userId: h.userId,
    quantity: h.quantity,
    status: h.status,
    expiresAt: iso(h.expiresAtMs),
  };
  if (h.ledgerEntryId) view.ledgerEntryId = h.ledgerEntryId;
  return view;
}

const isNonEmptyString = (v) => typeof v === "string" && v.length > 0;
const isPositiveInt = (v) => Number.isInteger(v) && v > 0;
const isNonNegativeInt = (v) => Number.isInteger(v) && v >= 0;

function createEvent(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "请求体必须是 JSON 对象");
  }
  const { id, name, totalSeats, priceCents } = body;
  if (!isNonEmptyString(id)) throw new HttpError(400, "id 必须是非空字符串");
  if (!isNonEmptyString(name)) throw new HttpError(400, "name 必须是非空字符串");
  if (!isPositiveInt(totalSeats)) throw new HttpError(400, "totalSeats 必须是正整数");
  if (!isNonNegativeInt(priceCents)) throw new HttpError(400, "priceCents 必须是非负整数");
  if (events.has(id)) throw new HttpError(409, `场次 ${id} 已存在`);
  const event = { id, name, totalSeats, priceCents };
  commit({ t: "event", event });
  return [201, eventView(events.get(id))];
}

function getEvent(id) {
  const e = events.get(id);
  if (!e) throw new HttpError(404, `场次 ${id} 不存在`);
  return [200, eventView(e)];
}

function createHold(key, body) {
  if (!isNonEmptyString(key)) throw new HttpError(400, "必须携带非空 Idempotency-Key 请求头");
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "请求体必须是 JSON 对象");
  }
  const { eventId, userId, quantity } = body;
  const ttlMs = body.ttlMs === undefined ? 30000 : body.ttlMs;
  if (!isNonEmptyString(eventId)) throw new HttpError(400, "eventId 必须是非空字符串");
  if (!isNonEmptyString(userId)) throw new HttpError(400, "userId 必须是非空字符串");
  if (!isPositiveInt(quantity)) throw new HttpError(400, "quantity 必须是正整数");
  if (!isPositiveInt(ttlMs)) throw new HttpError(400, "ttlMs 必须是正整数");

  const payloadHash = crypto
    .createHash("sha256")
    .update(JSON.stringify({ eventId, userId, quantity, ttlMs }))
    .digest("hex");
  const prev = holdKeys.get(key);
  if (prev) {
    if (prev.payloadHash !== payloadHash) {
      throw new HttpError(409, `Idempotency-Key ${key} 已用于不同载荷`);
    }
    return [prev.status, prev.body];
  }
  const e = events.get(eventId);
  if (!e) throw new HttpError(404, `场次 ${eventId} 不存在`);
  const available = e.totalSeats - e.held - e.confirmed;
  if (quantity > available) {
    throw new HttpError(409, `库存不足：可用 ${available}，请求 ${quantity}`);
  }
  const t = now();
  const hold = {
    holdId: `hold_${crypto.randomUUID().replace(/-/g, "")}`,
    eventId,
    userId,
    quantity,
    status: "HELD",
    expiresAtMs: t + ttlMs,
    createdAt: iso(t),
  };
  const view = holdView(hold);
  commit({ t: "hold", key, payloadHash, status: 201, body: view, hold });
  return [201, view];
}

function confirmHold(holdId, key) {
  const h = holds.get(holdId);
  if (!h) throw new HttpError(404, `预占单 ${holdId} 不存在`);
  if (key) {
    const prev = confirmKeys.get(key);
    if (prev) {
      if (prev.holdId !== holdId) {
        throw new HttpError(409, `Idempotency-Key ${key} 已用于其他预占单`);
      }
      return [prev.status, prev.body];
    }
  }
  if (h.status === "CONFIRMED") {
    // 无幂等键的重复确认：按 holdId 本身幂等，不重复入账
    return [200, holdView(h)];
  }
  if (h.status !== "HELD") {
    throw new HttpError(409, `预占单状态为 ${h.status}，无法确认`);
  }
  const e = events.get(h.eventId);
  const t = now();
  const entry = {
    ledgerEntryId: `led_${crypto.randomUUID().replace(/-/g, "")}`,
    eventId: h.eventId,
    holdId: h.holdId,
    userId: h.userId,
    quantity: h.quantity,
    amountCents: h.quantity * e.priceCents,
    createdAt: iso(t),
  };
  const view = { ...holdView(h), status: "CONFIRMED", ledgerEntryId: entry.ledgerEntryId };
  commit({ t: "confirm", holdId, key: key || null, entry, body: view });
  return [200, view];
}

function releaseHold(holdId) {
  const h = holds.get(holdId);
  if (!h) throw new HttpError(404, `预占单 ${holdId} 不存在`);
  if (h.status === "CONFIRMED") throw new HttpError(409, "已确认的预占单不能释放");
  if (h.status !== "HELD") return [200, holdView(h)]; // 已释放或已过期：幂等
  commit({ t: "release", holdId, at: iso(now()) });
  return [200, holdView(h)];
}

function getLedger(eventId) {
  if (!isNonEmptyString(eventId)) throw new HttpError(400, "必须提供 eventId 查询参数");
  if (!events.has(eventId)) throw new HttpError(404, `场次 ${eventId} 不存在`);
  const entries = ledger.filter((x) => x.eventId === eventId);
  return [
    200,
    {
      eventId,
      entries,
      totalRevenueCents: entries.reduce((sum, x) => sum + x.amountCents, 0),
    },
  ];
}

// ---------------------------------------------------------------- HTTP

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 1_048_576) {
        reject(new HttpError(400, "请求体过大"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function send(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
    "Cache-Control": "no-store",
  });
  res.end(payload);
}

async function handle(req, res) {
  let status = 404;
  let body = { error: "未找到资源" };
  try {
    const url = new URL(req.url, "http://localhost");
    const p = url.pathname;
    const method = req.method;
    let raw = "";
    if (method === "POST") raw = await readBody(req);
    let parsed = null;
    if (raw.length) {
      try {
        parsed = JSON.parse(raw);
      } catch {
        throw new HttpError(400, "请求体不是合法 JSON");
      }
    }
    // 请求体读取完成后进入同步临界区：回收过期预占并处理业务
    sweepExpired();
    const segments = p.split("/").filter(Boolean).map(decodeURIComponent);
    const key = req.headers["idempotency-key"];
    if (method === "GET" && p === "/health") {
      [status, body] = [200, { ok: true }];
    } else if (method === "POST" && p === "/events") {
      [status, body] = createEvent(parsed);
    } else if (method === "GET" && segments[0] === "events" && segments.length === 2) {
      [status, body] = getEvent(segments[1]);
    } else if (method === "POST" && p === "/holds") {
      [status, body] = createHold(typeof key === "string" ? key : "", parsed);
    } else if (method === "POST" && segments[0] === "holds" && segments.length === 3) {
      const id = segments[1];
      if (segments[2] === "confirm") {
        [status, body] = confirmHold(id, typeof key === "string" && key ? key : null);
      } else if (segments[2] === "release") {
        [status, body] = releaseHold(id);
      }
    } else if (method === "GET" && p === "/ledger") {
      [status, body] = getLedger(url.searchParams.get("eventId"));
    }
  } catch (err) {
    if (err instanceof HttpError) {
      status = err.status;
      body = { error: err.message };
    } else {
      console.error(err);
      status = 500;
      body = { error: "内部错误" };
    }
  }
  send(res, status, body);
}

replay();
journalFd = fs.openSync(journalPath, "a");
const server = http.createServer((req, res) => {
  handle(req, res).catch((err) => {
    console.error(err);
    if (!res.headersSent) send(res, 500, { error: "内部错误" });
  });
});
const sweepTimer = setInterval(() => {
  try {
    sweepExpired();
  } catch (err) {
    console.error(err);
  }
}, 200);
sweepTimer.unref();

server.listen(port, "127.0.0.1", () => {
  const { port: actual } = server.address();
  console.log(`READY http://127.0.0.1:${actual}`);
});

let closing = false;
function shutdown() {
  if (closing) return;
  closing = true;
  clearInterval(sweepTimer);
  server.close(() => {
    try {
      fs.fsyncSync(journalFd);
      fs.closeSync(journalFd);
    } catch {
      /* 忽略关闭错误 */
    }
    process.exit(0);
  });
  // 兜底：连接迟迟不关闭时强制退出（状态已逐条 fsync）
  setTimeout(() => {
    try {
      fs.fsyncSync(journalFd);
      fs.closeSync(journalFd);
    } catch {
      /* 忽略 */
    }
    process.exit(0);
  }, 1000).unref();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
