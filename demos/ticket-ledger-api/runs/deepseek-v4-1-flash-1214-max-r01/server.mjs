import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    port: { type: "string" },
    "data-dir": { type: "string" },
  },
});
const port = Number(values.port ?? 0);
const dataDir = path.resolve(values["data-dir"] ?? "data");
if (!Number.isInteger(port) || port <= 0) {
  console.error("Missing or invalid --port");
  process.exit(1);
}

fs.mkdirSync(dataDir, { recursive: true });
const stateFile = path.join(dataDir, "state.json");

function loadState() {
  const empty = { events: {}, holds: {}, ledger: [], idempotency: {} };
  if (!fs.existsSync(stateFile)) return empty;
  try {
    const parsed = JSON.parse(fs.readFileSync(stateFile, "utf8"));
    return {
      events: parsed.events || {},
      holds: parsed.holds || {},
      ledger: Array.isArray(parsed.ledger) ? parsed.ledger : [],
      idempotency: parsed.idempotency || {},
    };
  } catch (err) {
    console.error("Failed to read persisted state:", err.message);
    process.exit(1);
  }
}

const state = loadState();

function persist() {
  const tmp = path.join(
    dataDir,
    `.state.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`,
  );
  const fd = fs.openSync(tmp, "w");
  try {
    fs.writeFileSync(fd, JSON.stringify(state), "utf8");
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, stateFile);
}

function reclaimExpired(now = Date.now()) {
  let changed = false;
  for (const hold of Object.values(state.holds)) {
    if (hold.status === "HELD" && Date.parse(hold.expiresAt) <= now) {
      hold.status = "EXPIRED";
      changed = true;
    }
  }
  if (changed) persist();
  return changed;
}

function eventStats(eventId, now = Date.now()) {
  reclaimExpired(now);
  const event = state.events[eventId];
  if (!event) return null;
  let heldSeats = 0;
  let confirmedSeats = 0;
  for (const hold of Object.values(state.holds)) {
    if (hold.eventId !== eventId) continue;
    if (hold.status === "HELD" && Date.parse(hold.expiresAt) > now)
      heldSeats += hold.quantity;
    else if (hold.status === "CONFIRMED") confirmedSeats += hold.quantity;
  }
  return {
    ...event,
    availableSeats: event.totalSeats - heldSeats - confirmedSeats,
    heldSeats,
    confirmedSeats,
  };
}

function hashPayload(obj) {
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(obj))
    .digest("hex");
}

function send(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
  });
  res.end(body);
}

function error(res, status, message) {
  send(res, status, { error: message });
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1024 * 1024) throw Object.assign(new Error("Body too large"), { status: 400 });
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8").trim();
  if (!text) return {};
  try {
    const value = JSON.parse(text);
    if (value === null || typeof value !== "object" || Array.isArray(value))
      throw new Error("JSON body must be an object");
    return value;
  } catch {
    throw Object.assign(new Error("Invalid JSON body"), { status: 400 });
  }
}

const isNonEmptyString = (v) => typeof v === "string" && v.trim().length > 0;
const isPositiveInt = (v) => Number.isInteger(v) && v > 0;
const isNonNegativeInt = (v) => Number.isInteger(v) && v >= 0;

async function handle(req, res) {
  const url = new URL(req.url, "http://localhost");
  const pathname = url.pathname;
  const method = req.method || "GET";

  if (method === "GET" && pathname === "/health") {
    return send(res, 200, { ok: true });
  }

  if (method === "POST" && pathname === "/events") {
    const body = await readJson(req);
    const { id, name, totalSeats, priceCents } = body;
    if (
      !isNonEmptyString(id) ||
      !isNonEmptyString(name) ||
      !isPositiveInt(totalSeats) ||
      !isNonNegativeInt(priceCents)
    )
      return error(res, 400, "Invalid event fields");
    if (state.events[id])
      return error(res, 409, "Event already exists");
    state.events[id] = { id, name, totalSeats, priceCents };
    persist();
    return send(res, 201, eventStats(id));
  }

  const eventMatch = pathname.match(/^\/events\/([^/]+)$/);
  if (method === "GET" && eventMatch) {
    const id = decodeURIComponent(eventMatch[1]);
    const stats = eventStats(id);
    if (!stats) return error(res, 404, "Event not found");
    return send(res, 200, stats);
  }

  if (method === "POST" && pathname === "/holds") {
    const key = req.headers["idempotency-key"];
    if (!isNonEmptyString(key))
      return error(res, 400, "Idempotency-Key header is required");
    const body = await readJson(req);
    const { eventId, userId, quantity } = body;
    const ttlMs = body.ttlMs === undefined ? 30000 : body.ttlMs;
    if (
      !isNonEmptyString(eventId) ||
      !isNonEmptyString(userId) ||
      !isPositiveInt(quantity) ||
      !isPositiveInt(ttlMs)
    )
      return error(res, 400, "Invalid hold fields");

    const payload = { eventId, userId, quantity, ttlMs };
    const fingerprint = hashPayload(payload);
    const existing = state.idempotency[`hold:${key}`];
    if (existing) {
      if (existing.fingerprint !== fingerprint)
        return error(res, 409, "Idempotency-Key reused with a different payload");
      return send(res, 201, existing.response);
    }

    const stats = eventStats(eventId);
    if (!stats) return error(res, 404, "Event not found");
    if (stats.availableSeats < quantity)
      return error(res, 409, "Insufficient available seats");

    const holdId = `hold_${crypto.randomUUID()}`;
    const now = Date.now();
    const hold = {
      holdId,
      eventId,
      userId,
      quantity,
      status: "HELD",
      expiresAt: new Date(now + ttlMs).toISOString(),
    };
    state.holds[holdId] = hold;
    state.idempotency[`hold:${key}`] = {
      fingerprint,
      response: hold,
    };
    persist();
    return send(res, 201, hold);
  }

  const actionMatch = pathname.match(/^\/holds\/([^/]+)\/(confirm|release)$/);
  if (method === "POST" && actionMatch) {
    const holdId = decodeURIComponent(actionMatch[1]);
    const action = actionMatch[2];
    const body = await readJson(req).catch(() => ({}));
    if (typeof body !== "object" || body === null || Array.isArray(body))
      return error(res, 400, "Invalid request body");
    const idemHeader = req.headers["idempotency-key"];
    const idemKey = isNonEmptyString(idemHeader) ? idemHeader : holdId;

    const hold = state.holds[holdId];
    if (!hold) return error(res, 404, "Hold not found");
    const now = Date.now();

    if (action === "confirm") {
      const existing = state.idempotency[`confirm:${idemKey}`];
      if (existing) {
        if (existing.holdId !== holdId)
          return error(res, 409, "Idempotency-Key reused with a different hold");
        const stored = state.holds[existing.holdId];
        if (stored.status === "CONFIRMED")
          return send(res, 200, {
            ...stored,
            ledgerEntryId: existing.ledgerEntryId,
          });
      }

      if (hold.status === "CONFIRMED") {
        const entry = state.ledger.find((e) => e.holdId === holdId);
        state.idempotency[`confirm:${idemKey}`] = {
          holdId,
          ledgerEntryId: entry?.entryId ?? hold.ledgerEntryId,
        };
        persist();
        return send(res, 200, {
          ...hold,
          ledgerEntryId: entry?.entryId ?? hold.ledgerEntryId,
        });
      }
      if (hold.status === "HELD" && Date.parse(hold.expiresAt) <= now) {
        hold.status = "EXPIRED";
        persist();
      }
      if (hold.status !== "HELD")
        return error(res, 409, `Hold cannot be confirmed in status ${hold.status}`);

      const event = state.events[hold.eventId];
      if (!event) return error(res, 404, "Event not found");
      const entry = {
        entryId: `ledger_${crypto.randomUUID()}`,
        holdId,
        eventId: hold.eventId,
        userId: hold.userId,
        quantity: hold.quantity,
        amountCents: hold.quantity * event.priceCents,
        createdAt: new Date(now).toISOString(),
      };
      state.ledger.push(entry);
      hold.status = "CONFIRMED";
      hold.confirmedAt = new Date(now).toISOString();
      hold.ledgerEntryId = entry.entryId;
      state.idempotency[`confirm:${idemKey}`] = {
        holdId,
        ledgerEntryId: entry.entryId,
      };
      persist();
      return send(res, 200, hold);
    }

    // release
    if (hold.status === "HELD" && Date.parse(hold.expiresAt) <= now) {
      hold.status = "EXPIRED";
      persist();
    }
    if (hold.status === "HELD") {
      hold.status = "RELEASED";
      hold.releasedAt = new Date(now).toISOString();
      persist();
      return send(res, 200, hold);
    }
    if (hold.status === "RELEASED" || hold.status === "EXPIRED")
      return send(res, 200, hold);
    return error(res, 409, `Hold cannot be released in status ${hold.status}`);
  }

  if (method === "GET" && pathname === "/ledger") {
    const eventId = url.searchParams.get("eventId");
    if (!isNonEmptyString(eventId))
      return error(res, 400, "eventId query parameter is required");
    reclaimExpired();
    if (!state.events[eventId])
      return error(res, 404, "Event not found");
    const entries = state.ledger.filter((e) => e.eventId === eventId);
    const totalRevenueCents = entries.reduce((sum, e) => sum + e.amountCents, 0);
    return send(res, 200, { eventId, entries, totalRevenueCents });
  }

  return error(res, 404, "Not found");
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((err) => {
    const status = Number.isInteger(err?.status) ? err.status : 500;
    if (status === 500) console.error(err);
    if (!res.headersSent) error(res, status, err?.message || "Internal error");
    else res.end();
  });
});

let closing = false;
function shutdown() {
  if (closing) return;
  closing = true;
  try {
    persist();
  } catch (err) {
    console.error("Failed to persist on shutdown:", err.message);
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1000).unref();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

server.listen(port, "127.0.0.1", () => {
  const address = server.address();
  console.log(`READY http://127.0.0.1:${address.port}`);
});
