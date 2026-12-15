import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";

const { values: config } = parseArgs({
  options: Object.fromEntries(
    ["port", "data-dir", "primary", "fallback"].map((k) => [
      k,
      { type: "string" },
    ]),
  ),
});
fs.mkdirSync(config["data-dir"], { recursive: true });
const db = new DatabaseSync(path.join(config["data-dir"], "payments.db"));
db.exec(`PRAGMA busy_timeout=3000;
 CREATE TABLE IF NOT EXISTS payments(
 id TEXT PRIMARY KEY, amount INTEGER NOT NULL, channel TEXT NOT NULL DEFAULT 'primary',
 settled INTEGER DEFAULT 0, due INTEGER DEFAULT 0, owner TEXT, attempts INTEGER DEFAULT 0
 );
 CREATE INDEX IF NOT EXISTS queue ON payments(settled,due);`);
const get = db.prepare("SELECT * FROM payments WHERE id=?");
const insert = db.prepare(
  "INSERT OR IGNORE INTO payments(id,amount) VALUES(?,?)",
);
// Claim one order atomically. A crashed process leaves a bounded lease.
const claim = db.prepare(`UPDATE payments SET owner=?,due=?,attempts=attempts+1
 WHERE id=(SELECT id FROM payments WHERE settled=0 AND due<=? ORDER BY due,rowid LIMIT 1)
 RETURNING *`);
const finish = db.prepare(
  "UPDATE payments SET settled=1,owner=NULL WHERE id=? AND owner=?",
);
const retry = db.prepare(
  "UPDATE payments SET channel=?,due=?,owner=NULL WHERE id=? AND owner=?",
);
async function deliver(row) {
  const { id, amount, channel, owner } = row;
  let next = channel;
  try {
    const res = await fetch(config[channel] + "/charges", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(700),
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, amountCents: amount }),
    });
    const body = await res.json();
    if (res.status === 200 && body.id === id && body.amountCents === amount) {
      finish.run(id, owner);
      return;
    }
    if (res.status === 503 && body.accepted === false) next = "fallback";
  } catch {
    // An ambiguous result must be retried on the same idempotent processor.
  }
  const delay =
    next === channel
      ? Math.min(500, 40 * 2 ** Math.min(4, row.attempts - 1))
      : 0;
  retry.run(next, Date.now() + delay, id, owner);
}
let active = 0;
setInterval(() => {
  while (active < 8) {
    const now = Date.now();
    const row = claim.get(randomUUID(), now + 1500, now);
    if (!row) break;
    active++;
    deliver(row)
      .catch(console.error)
      .finally(() => active--);
  }
}, 30);

http
  .createServer(async (req, res) => {
    const send = (status, body) => {
      res.writeHead(status, {
        "content-type": "application/json; charset=utf-8",
      });
      res.end(JSON.stringify(body));
    };
    try {
      if (req.method === "GET" && req.url === "/health")
        return send(200, { ok: true });
      if (req.method === "POST" && req.url === "/payments") {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        let body;
        try {
          body = JSON.parse(Buffer.concat(chunks).toString());
        } catch {
          return send(400, { error: "invalid JSON" });
        }
        const { id, amountCents } = body ?? {};
        if (
          typeof id !== "string" ||
          !/^[a-zA-Z0-9_-]{1,64}$/.test(id) ||
          !Number.isInteger(amountCents) ||
          amountCents < 1 ||
          amountCents > 1e9
        )
          return send(400, { error: "invalid payment" });
        insert.run(id, amountCents);
        if (get.get(id).amount !== amountCents)
          return send(409, { error: "amount conflict" });
        return send(202, { id });
      }
      if (req.method === "GET" && req.url === "/summary") {
        const out = {
          primary: { count: 0, amountCents: 0 },
          fallback: { count: 0, amountCents: 0 },
          pending: 0,
        };
        for (const row of db
          .prepare(
            "SELECT channel,settled,count(*) AS n,sum(amount) AS cents FROM payments GROUP BY channel,settled",
          )
          .all()) {
          if (row.settled)
            out[row.channel] = { count: row.n, amountCents: row.cents };
          else out.pending += row.n;
        }
        return send(200, out);
      }
      if (req.method === "GET" && req.url.startsWith("/payments/")) {
        const row = get.get(req.url.slice(10));
        if (row)
          return send(200, {
            id: row.id,
            amountCents: row.amount,
            status: row.settled ? "settled" : "pending",
            processor: row.settled ? row.channel : null,
          });
      }
      send(404, { error: "unknown" });
    } catch {
      send(500, { error: "internal error" });
    }
  })
  .listen(Number(config.port), "127.0.0.1");
