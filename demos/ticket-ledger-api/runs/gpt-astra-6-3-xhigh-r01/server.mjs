import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
const {
  values: { port, "data-dir": dir },
} = parseArgs({
  options: { port: { type: "string" }, "data-dir": { type: "string" } },
});
if (!dir || !port || !Number.isInteger(+port) || +port < 0 || +port > 65535)
  throw Error("Expected --port PORT --data-dir DIR");
mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(join(dir, "tickets.sqlite"));
db.exec(`
 PRAGMA journal_mode=WAL;
 PRAGMA synchronous=FULL;
 PRAGMA busy_timeout=5000;
 PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,name TEXT NOT NULL,totalSeats INTEGER NOT NULL CHECK(totalSeats>0), priceCents INTEGER NOT NULL CHECK(priceCents>=0));
 CREATE TABLE IF NOT EXISTS holds(holdId TEXT PRIMARY KEY,eventId TEXT REFERENCES events(id),userId TEXT,quantity INTEGER CHECK(quantity>0),expiresAt INTEGER,status TEXT CHECK(status IN ('HELD','CONFIRMED','RELEASED','EXPIRED')));
 CREATE INDEX IF NOT EXISTS event_holds ON holds(eventId,status);
 CREATE INDEX IF NOT EXISTS expiry ON holds(expiresAt) WHERE status='HELD';
 CREATE TABLE IF NOT EXISTS ledger(ledgerEntryId TEXT PRIMARY KEY,eventId TEXT REFERENCES events(id),holdId TEXT UNIQUE REFERENCES holds(holdId),amountCents INTEGER,createdAt INTEGER);
 CREATE INDEX IF NOT EXISTS revenue ON ledger(eventId);
 CREATE TABLE IF NOT EXISTS requests(operation TEXT,key TEXT,payload TEXT,response TEXT,PRIMARY KEY(operation,key));
 CREATE TRIGGER IF NOT EXISTS ledger_update BEFORE UPDATE ON ledger BEGIN SELECT RAISE(ABORT,'immutable'); END;
 CREATE TRIGGER IF NOT EXISTS ledger_delete BEFORE DELETE ON ledger BEGIN SELECT RAISE(ABORT,'immutable'); END;
`);
const statements = new Map();
function sql(query) {
  if (!statements.has(query)) statements.set(query, db.prepare(query));
  return statements.get(query);
}
function check(ok, status = 400, message = "Invalid parameters") {
  if (!ok) throw Object.assign(Error(message), { status });
}
const text = (s) => typeof s === "string" && s.trim() && !s.includes("\0");
const positive = (n) => Number.isSafeInteger(n) && n > 0;
function inventory(id) {
  const event = sql("SELECT * FROM events WHERE id=?").get(id);
  check(event, 404, "Unknown event");
  const { heldSeats, confirmedSeats } = sql(
    `SELECT COALESCE(SUM(quantity) FILTER (WHERE status='HELD'),0) heldSeats,COALESCE(SUM(quantity) FILTER (WHERE status='CONFIRMED'),0) confirmedSeats FROM holds WHERE eventId=?`,
  ).get(id);
  return {
    ...event,
    heldSeats,
    confirmedSeats,
    availableSeats: event.totalSeats - heldSeats - confirmedSeats,
  };
}
function once(operation, key, data, create) {
  const payload = JSON.stringify(data);
  const prev = sql("SELECT * FROM requests WHERE operation=? AND key=?").get(
    operation,
    key,
  );
  if (prev) {
    check(prev.payload === payload, 409, "Idempotency key conflict");
    return JSON.parse(prev.response);
  }
  const result = create();
  sql("INSERT INTO requests VALUES(?,?,?,?)").run(
    operation,
    key,
    payload,
    JSON.stringify(result),
  );
  return result;
}
function route(method, url, key, body, now) {
  const path = url.pathname;
  if (method === "POST" && path === "/events") {
    const { id, name, totalSeats, priceCents } = body;
    check(
      text(id) &&
        text(name) &&
        positive(totalSeats) &&
        Number.isSafeInteger(priceCents) &&
        priceCents >= 0 &&
        Number.isSafeInteger(priceCents * totalSeats),
    );
    check(
      sql("INSERT OR IGNORE INTO events VALUES(?,?,?,?)").run(
        id,
        name,
        totalSeats,
        priceCents,
      ).changes,
      409,
      "Duplicate event",
    );
    return [201, inventory(id)];
  }
  const event = /^\/events\/([^/]+)$/.exec(path);
  if (method === "GET" && event)
    return [200, inventory(decodeURIComponent(event[1]))];
  if (method === "POST" && path === "/holds") {
    const { eventId, userId, quantity, ttlMs = 30000 } = body;
    check(
      text(key) &&
        text(eventId) &&
        text(userId) &&
        positive(quantity) &&
        positive(ttlMs) &&
        Number.isSafeInteger(now + ttlMs),
    );
    return once("hold", key, [eventId, userId, quantity, ttlMs], () => {
      check(
        inventory(eventId).availableSeats >= quantity,
        409,
        "Insufficient seats",
      );
      const holdId = randomUUID(),
        expiresAt = now + ttlMs,
        status = "HELD";
      sql("INSERT INTO holds VALUES(?,?,?,?,?,?)").run(
        holdId,
        eventId,
        userId,
        quantity,
        expiresAt,
        status,
      );
      return [201, { holdId, eventId, userId, quantity, status, expiresAt }];
    });
  }
  const match = /^\/holds\/([^/]+)\/(confirm|release)$/.exec(path);
  if (method === "POST" && match) {
    const [, holdId, action] = match;
    const hold = sql("SELECT * FROM holds WHERE holdId=?").get(holdId);
    check(hold, 404, "Unknown hold");
    const { eventId, quantity, status } = hold;
    if (action === "release") {
      check(
        status === "HELD" || status === "RELEASED",
        409,
        "Cannot release " + status,
      );
      sql("UPDATE holds SET status='RELEASED' WHERE holdId=?").run(holdId);
      return [200, { ...hold, status: "RELEASED" }];
    }
    if (key !== undefined) check(text(key));
    return once(
      "confirm",
      key === undefined ? "hold:" + holdId : "key:" + key,
      [holdId],
      () => {
        check(
          status === "HELD" || status === "CONFIRMED",
          409,
          "Cannot confirm " + status,
        );
        if (status === "HELD") {
          const amount = quantity * inventory(eventId).priceCents;
          sql("UPDATE holds SET status='CONFIRMED' WHERE holdId=?").run(holdId);
          sql("INSERT INTO ledger VALUES(?,?,?,?,?)").run(
            randomUUID(),
            eventId,
            holdId,
            amount,
            now,
          );
        }
        return [
          200,
          {
            ...hold,
            status: "CONFIRMED",
            ...sql("SELECT ledgerEntryId FROM ledger WHERE holdId=?").get(
              holdId,
            ),
          },
        ];
      },
    );
  }
  if (method === "GET" && path === "/ledger") {
    const eventId = url.searchParams.get("eventId");
    check(text(eventId));
    inventory(eventId);
    const entries = sql(
      "SELECT * FROM ledger WHERE eventId=? ORDER BY rowid",
    ).all(eventId);
    return [
      200,
      {
        eventId,
        entries,
        totalRevenueCents: entries.reduce((sum, e) => sum + e.amountCents, 0),
      },
    ];
  }
  check(false, 404, "Unknown route");
}
// Parse the request before acquiring a write lock. Never yield inside this transaction.
function transact(req, body) {
  const url = new URL(req.url, "http://localhost");
  if (req.method === "GET" && url.pathname === "/health")
    return [200, { ok: true }];
  db.exec("BEGIN IMMEDIATE");
  try {
    const now = Date.now();
    sql(
      "UPDATE holds SET status='EXPIRED' WHERE status='HELD' AND expiresAt<=?",
    ).run(now);
    const result = route(
      req.method,
      url,
      req.headers["idempotency-key"],
      body,
      now,
    );
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
const server = createServer(async (req, res) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      check(size <= 1048576);
      chunks.push(chunk);
    }
    const body = size ? JSON.parse(Buffer.concat(chunks).toString()) : {};
    check(body && typeof body === "object" && !Array.isArray(body));
    const [code, data] = transact(req, body);
    res.writeHead(code).end(JSON.stringify(data));
  } catch (e) {
    const code =
      e.status ??
      (e instanceof SyntaxError || e instanceof URIError ? 400 : 500);
    if (code === 500) console.error(e);
    res
      .writeHead(code)
      .end(
        JSON.stringify({ error: code === 500 ? "Internal error" : e.message }),
      );
  }
});
server.listen(+port, "127.0.0.1", () =>
  console.log("READY http://127.0.0.1:" + server.address().port),
);
let closing = false;
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    if (closing) return;
    closing = true;
    server.close(() => db.close());
  });
