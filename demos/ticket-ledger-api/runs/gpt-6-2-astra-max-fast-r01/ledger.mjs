import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";

export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function string(value, field) {
  if (typeof value !== "string" || !value.trim()) {
    throw new RequestError(400, field + " must be a non-empty string");
  }
  return value;
}

function integer(value, field, min) {
  if (!Number.isSafeInteger(value) || value < min) {
    throw new RequestError(400, field + " must be an integer >= " + min);
  }
  return value;
}

function required(record, name) {
  if (!record) throw new RequestError(404, name + " not found");
  return record;
}

function conflict(message) {
  throw new RequestError(409, message);
}

export function openLedger(filename) {
  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = FULL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, totalSeats INTEGER NOT NULL,
      priceCents INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS holds (
      holdId TEXT PRIMARY KEY, eventId TEXT NOT NULL REFERENCES events(id),
      userId TEXT NOT NULL, quantity INTEGER NOT NULL, ttlMs INTEGER NOT NULL,
      expiresAt INTEGER NOT NULL, requestKey TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL CHECK (status IN ('HELD','CONFIRMED','RELEASED','EXPIRED'))
    );
    CREATE INDEX IF NOT EXISTS inventory ON holds(eventId, status, expiresAt);
    CREATE TABLE IF NOT EXISTS ledger (
      ledgerEntryId TEXT PRIMARY KEY, eventId TEXT NOT NULL REFERENCES events(id),
      holdId TEXT NOT NULL UNIQUE REFERENCES holds(holdId), amountCents INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS revenue ON ledger(eventId);
    CREATE TABLE IF NOT EXISTS confirmations (
      requestKey TEXT PRIMARY KEY, holdId TEXT NOT NULL REFERENCES holds(holdId)
    );
  `);

  const statements = new Map();
  function query(sql) {
    if (!statements.has(sql)) statements.set(sql, db.prepare(sql));
    return statements.get(sql);
  }

  function transaction(operation) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = operation();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  function expire(eventId, now) {
    query("UPDATE holds SET status='EXPIRED' WHERE eventId=? AND status='HELD' AND expiresAt<=?")
      .run(eventId, now);
  }

  function inventory(id) {
    const event = required(query("SELECT * FROM events WHERE id=?").get(id), "event");
    const { heldSeats, confirmedSeats } = query(`
      SELECT coalesce(sum(quantity) FILTER (WHERE status='HELD'), 0) AS heldSeats,
             coalesce(sum(quantity) FILTER (WHERE status='CONFIRMED'), 0) AS confirmedSeats
      FROM holds WHERE eventId=? AND status IN ('HELD','CONFIRMED')
    `).get(id);
    return { ...event, heldSeats, confirmedSeats, availableSeats: event.totalSeats - heldSeats - confirmedSeats };
  }

  function viewHold(hold, status = hold.status) {
    const { holdId, eventId, userId, quantity, expiresAt } = hold;
    const result = { holdId, eventId, userId, quantity, expiresAt, status };
    if (status === "CONFIRMED") {
      result.ledgerEntryId = query("SELECT ledgerEntryId FROM ledger WHERE holdId=?").get(holdId).ledgerEntryId;
    }
    return result;
  }

  return {
    close: () => db.close(),

    createEvent(body) {
      const id = string(body.id, "id");
      const name = string(body.name, "name");
      const totalSeats = integer(body.totalSeats, "totalSeats", 1);
      const priceCents = integer(body.priceCents, "priceCents", 0);
      if (!Number.isSafeInteger(totalSeats * priceCents)) {
        throw new RequestError(400, "event revenue exceeds the exact JSON integer range");
      }
      return transaction(() => {
        if (query("SELECT 1 FROM events WHERE id=?").get(id)) conflict("event already exists");
        query("INSERT INTO events VALUES (?, ?, ?, ?)").run(id, name, totalSeats, priceCents);
        return inventory(id);
      });
    },

    getEvent(id) {
      return transaction(() => {
        expire(id, Date.now());
        return inventory(id);
      });
    },

    reserve(key, body) {
      string(key, "Idempotency-Key");
      const eventId = string(body.eventId, "eventId");
      const userId = string(body.userId, "userId");
      const quantity = integer(body.quantity, "quantity", 1);
      const ttlMs = integer(body.ttlMs === undefined ? 30000 : body.ttlMs, "ttlMs", 1);
      return transaction(() => {
        const prior = query("SELECT * FROM holds WHERE requestKey=?").get(key);
        if (prior) {
          if (prior.eventId !== eventId || prior.userId !== userId ||
              prior.quantity !== quantity || prior.ttlMs !== ttlMs) conflict("idempotency key payload differs");
          return viewHold(prior, "HELD");
        }
        const now = Date.now();
        const expiresAt = integer(now + ttlMs, "expiresAt", 1);
        expire(eventId, now);
        if (inventory(eventId).availableSeats < quantity) conflict("insufficient seats");
        const holdId = randomUUID();
        query(`INSERT INTO holds (holdId,eventId,userId,quantity,ttlMs,expiresAt,requestKey,status)
               VALUES (?,?,?,?,?,?,?,'HELD')`).run(holdId, eventId, userId, quantity, ttlMs, expiresAt, key);
        return viewHold({ holdId, eventId, userId, quantity, expiresAt }, "HELD");
      });
    },

    transition(id, action, key) {
      if (action === "confirm" && key !== undefined) string(key, "Idempotency-Key");
      return transaction(() => {
        const lookup = query("SELECT * FROM holds WHERE holdId=?");
        const hold = required(lookup.get(id), "hold");
        if (hold.status === "HELD" && hold.expiresAt <= Date.now()) {
          query("UPDATE holds SET status='EXPIRED' WHERE holdId=?").run(id);
          hold.status = "EXPIRED";
        }
        if (action === "release") {
          if (hold.status === "CONFIRMED") conflict("confirmed hold cannot be released");
          if (hold.status === "HELD") query("UPDATE holds SET status='RELEASED' WHERE holdId=?").run(id);
          return viewHold(lookup.get(id));
        }
        if (hold.status !== "HELD" && hold.status !== "CONFIRMED") conflict("hold is " + hold.status);
        if (key !== undefined) {
          const prior = query("SELECT holdId FROM confirmations WHERE requestKey=?").get(key);
          if (prior && prior.holdId !== id) conflict("confirmation key belongs to another hold");
          if (!prior) query("INSERT INTO confirmations VALUES (?,?)").run(key, id);
        }
        if (hold.status === "HELD") {
          query("UPDATE holds SET status='CONFIRMED' WHERE holdId=?").run(id);
          query(`INSERT INTO ledger (ledgerEntryId,eventId,holdId,amountCents)
                 SELECT ?, id, ?, priceCents * ? FROM events WHERE id=?`)
            .run(randomUUID(), id, hold.quantity, hold.eventId);
        }
        return viewHold(hold, "CONFIRMED");
      });
    },

    listEntries(id) {
      string(id, "eventId");
      return transaction(() => {
        required(query("SELECT 1 FROM events WHERE id=?").get(id), "event");
        const entries = query("SELECT * FROM ledger WHERE eventId=? ORDER BY rowid").all(id);
        return { eventId: id, entries, totalRevenueCents: entries.reduce((sum, item) => sum + item.amountCents, 0) };
      });
    },
  };
}
