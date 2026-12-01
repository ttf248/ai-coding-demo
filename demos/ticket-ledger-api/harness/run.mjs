import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

async function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function req(baseUrl, method, urlPath, body, headers = {}) {
  const init = {
    method,
    headers: {
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...headers,
    },
  };
  if (body !== undefined) init.body = JSON.stringify(body);
  const res = await fetch(baseUrl + urlPath, init);
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json, text };
}

async function waitForHealth(baseUrl, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(baseUrl + "/health");
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw Error("Server did not become healthy within " + timeoutMs + "ms");
}

function startServer(entryFile, port, dataDir) {
  const logs = [];
  const child = spawn(
    process.execPath,
    [entryFile, "--port", String(port), "--data-dir", dataDir],
    {
      cwd: path.dirname(entryFile),
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    },
  );
  child.stdout.on("data", (d) => logs.push(d.toString()));
  child.stderr.on("data", (d) => logs.push(d.toString()));
  return {
    child,
    logs,
    async stop() {
      if (child.exitCode !== null) return;
      const exited = new Promise((resolve) => child.once("exit", resolve));
      child.kill("SIGTERM");
      const timer = setTimeout(() => {
        if (child.exitCode === null) child.kill("SIGKILL");
      }, 2500);
      await exited;
      clearTimeout(timer);
    },
  };
}

async function runCase(id, fn) {
  const t0 = Date.now();
  try {
    await fn();
    return { id, status: "passed", durationMs: Date.now() - t0, message: "" };
  } catch (err) {
    return {
      id,
      status: "failed",
      durationMs: Date.now() - t0,
      message: err?.stack || err?.message || String(err),
    };
  }
}

export async function evaluate({ targetDir, suite }) {
  const entry = path.join(targetDir, "server.mjs");
  if (!fs.existsSync(entry)) {
    return suite.cases.map((c) => ({
      id: c.id,
      status: "failed",
      durationMs: 0,
      message: `Missing required entry file: ${entry}`,
    }));
  }

  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ticket-ledger-eval-"));
  let port = await findFreePort();
  let baseUrl = `http://127.0.0.1:${port}`;
  let proc = startServer(entry, port, dataDir);
  const results = [];

  try {
    await waitForHealth(baseUrl);

    results.push(
      await runCase("health-and-validation", async () => {
        const h = await req(baseUrl, "GET", "/health");
        assert.equal(h.status, 200);
        assert.equal(h.json?.ok, true);

        const bad = await req(baseUrl, "POST", "/events", {
          id: "",
          name: "Bad",
          totalSeats: -5,
          priceCents: 100,
        });
        assert.equal(bad.status, 400);

        const created = await req(baseUrl, "POST", "/events", {
          id: "evt-main",
          name: "Tech Summit",
          totalSeats: 20,
          priceCents: 5000,
        });
        assert.equal(created.status, 201);
        assert.equal(created.json.availableSeats, 20);

        const dup = await req(baseUrl, "POST", "/events", {
          id: "evt-main",
          name: "Dup",
          totalSeats: 10,
          priceCents: 100,
        });
        assert.equal(dup.status, 409);

        const missing = await req(baseUrl, "GET", "/events/no-such-event");
        assert.equal(missing.status, 404);

        const noKey = await req(baseUrl, "POST", "/holds", {
          eventId: "evt-main",
          userId: "u1",
          quantity: 1,
        });
        assert.equal(noKey.status, 400);
      }),
    );

    let confirmedHoldId = null;
    results.push(
      await runCase("basic-hold-confirm-ledger", async () => {
        const hold = await req(
          baseUrl,
          "POST",
          "/holds",
          { eventId: "evt-main", userId: "alice", quantity: 3, ttlMs: 30000 },
          { "Idempotency-Key": "hold-basic-1" },
        );
        assert.equal(hold.status, 201);
        assert.equal(hold.json.status, "HELD");
        confirmedHoldId = hold.json.holdId;
        assert.ok(confirmedHoldId);

        const ev1 = await req(baseUrl, "GET", "/events/evt-main");
        assert.equal(ev1.json.availableSeats, 17);
        assert.equal(ev1.json.heldSeats, 3);
        assert.equal(ev1.json.confirmedSeats, 0);

        const conf = await req(
          baseUrl,
          "POST",
          `/holds/${confirmedHoldId}/confirm`,
          {},
          { "Idempotency-Key": "confirm-basic-1" },
        );
        assert.equal(conf.status, 200);
        assert.equal(conf.json.status, "CONFIRMED");

        const confAgain = await req(
          baseUrl,
          "POST",
          `/holds/${confirmedHoldId}/confirm`,
          {},
          { "Idempotency-Key": "confirm-basic-1" },
        );
        assert.equal(confAgain.status, 200);

        const ev2 = await req(baseUrl, "GET", "/events/evt-main");
        assert.equal(ev2.json.availableSeats, 17);
        assert.equal(ev2.json.heldSeats, 0);
        assert.equal(ev2.json.confirmedSeats, 3);

        const ledger = await req(baseUrl, "GET", "/ledger?eventId=evt-main");
        assert.equal(ledger.status, 200);
        assert.equal(ledger.json.totalRevenueCents, 15000);
        assert.equal(ledger.json.entries.length, 1);
      }),
    );

    results.push(
      await runCase("concurrent-no-oversell", async () => {
        const ev = await req(baseUrl, "POST", "/events", {
          id: "evt-rush",
          name: "Flash Sale",
          totalSeats: 10,
          priceCents: 2000,
        });
        assert.equal(ev.status, 201);

        const attempts = await Promise.all(
          Array.from({ length: 30 }, (_, i) =>
            req(
              baseUrl,
              "POST",
              "/holds",
              { eventId: "evt-rush", userId: `u-${i}`, quantity: 1, ttlMs: 30000 },
              { "Idempotency-Key": `rush-${i}` },
            ),
          ),
        );
        const ok = attempts.filter((r) => r.status === 201);
        const conflict = attempts.filter((r) => r.status === 409);
        assert.equal(ok.length, 10, `Expected exactly 10 holds, got ${ok.length}`);
        assert.equal(conflict.length, 20, `Expected 20 conflicts, got ${conflict.length}`);

        const state = await req(baseUrl, "GET", "/events/evt-rush");
        assert.equal(state.json.availableSeats, 0);
        assert.equal(state.json.heldSeats, 10);
      }),
    );

    results.push(
      await runCase("idempotency-replay", async () => {
        const payload = {
          eventId: "evt-main",
          userId: "bob",
          quantity: 2,
          ttlMs: 30000,
        };
        const r1 = await req(baseUrl, "POST", "/holds", payload, {
          "Idempotency-Key": "idem-replay-1",
        });
        const r2 = await req(baseUrl, "POST", "/holds", payload, {
          "Idempotency-Key": "idem-replay-1",
        });
        assert.ok([200, 201].includes(r1.status));
        assert.ok([200, 201].includes(r2.status));
        assert.equal(r1.json.holdId, r2.json.holdId);

        const ev = await req(baseUrl, "GET", "/events/evt-main");
        assert.equal(ev.json.heldSeats, 2);
        assert.equal(ev.json.availableSeats, 15);
      }),
    );

    results.push(
      await runCase("idempotency-conflict", async () => {
        const diff = await req(
          baseUrl,
          "POST",
          "/holds",
          { eventId: "evt-main", userId: "bob", quantity: 4, ttlMs: 30000 },
          { "Idempotency-Key": "idem-replay-1" },
        );
        assert.equal(diff.status, 409);
      }),
    );

    results.push(
      await runCase("hold-expiration", async () => {
        const ev = await req(baseUrl, "POST", "/events", {
          id: "evt-ttl",
          name: "Short TTL",
          totalSeats: 5,
          priceCents: 1000,
        });
        assert.equal(ev.status, 201);

        const h = await req(
          baseUrl,
          "POST",
          "/holds",
          { eventId: "evt-ttl", userId: "carol", quantity: 5, ttlMs: 250 },
          { "Idempotency-Key": "ttl-1" },
        );
        assert.equal(h.status, 201);

        await new Promise((r) => setTimeout(r, 420));

        const state = await req(baseUrl, "GET", "/events/evt-ttl");
        assert.equal(state.json.availableSeats, 5);
        assert.equal(state.json.heldSeats, 0);

        const late = await req(
          baseUrl,
          "POST",
          `/holds/${h.json.holdId}/confirm`,
          {},
          { "Idempotency-Key": "ttl-late" },
        );
        assert.equal(late.status, 409);
      }),
    );

    results.push(
      await runCase("explicit-release", async () => {
        const h = await req(
          baseUrl,
          "POST",
          "/holds",
          { eventId: "evt-ttl", userId: "dave", quantity: 3, ttlMs: 30000 },
          { "Idempotency-Key": "rel-1" },
        );
        assert.equal(h.status, 201);

        const rel = await req(baseUrl, "POST", `/holds/${h.json.holdId}/release`, {});
        assert.equal(rel.status, 200);

        const state = await req(baseUrl, "GET", "/events/evt-ttl");
        assert.equal(state.json.availableSeats, 5);

        if (confirmedHoldId) {
          const relConfirmed = await req(
            baseUrl,
            "POST",
            `/holds/${confirmedHoldId}/release`,
            {},
          );
          assert.equal(relConfirmed.status, 409);
        }
      }),
    );

    results.push(
      await runCase("confirm-release-race", async () => {
        const ev = await req(baseUrl, "POST", "/events", {
          id: "evt-race",
          name: "Race Check",
          totalSeats: 5,
          priceCents: 3000,
        });
        assert.equal(ev.status, 201);

        for (let i = 0; i < 5; i++) {
          const h = await req(
            baseUrl,
            "POST",
            "/holds",
            { eventId: "evt-race", userId: `r-${i}`, quantity: 1, ttlMs: 30000 },
            { "Idempotency-Key": `race-hold-${i}` },
          );
          assert.equal(h.status, 201);
          const [cRes, rRes] = await Promise.all([
            req(
              baseUrl,
              "POST",
              `/holds/${h.json.holdId}/confirm`,
              {},
              { "Idempotency-Key": `race-conf-${i}` },
            ),
            req(baseUrl, "POST", `/holds/${h.json.holdId}/release`, {}),
          ]);
          const okCount = [cRes.status, rRes.status].filter((s) => s === 200).length;
          assert.equal(
            okCount,
            1,
            `Exactly one of confirm/release must succeed (got ${cRes.status} and ${rRes.status})`,
          );
        }
        const state = await req(baseUrl, "GET", "/events/evt-race");
        assert.equal(
          state.json.availableSeats + state.json.heldSeats + state.json.confirmedSeats,
          5,
        );
        const ledger = await req(baseUrl, "GET", "/ledger?eventId=evt-race");
        assert.equal(
          ledger.json.totalRevenueCents,
          state.json.confirmedSeats * 3000,
        );
      }),
    );

    results.push(
      await runCase("restart-persistence", async () => {
        await proc.stop();
        port = await findFreePort();
        baseUrl = `http://127.0.0.1:${port}`;
        proc = startServer(entry, port, dataDir);
        await waitForHealth(baseUrl);

        const ev = await req(baseUrl, "GET", "/events/evt-main");
        assert.equal(ev.status, 200);
        assert.equal(ev.json.confirmedSeats, 3);
        assert.equal(
          ev.json.availableSeats + ev.json.heldSeats + ev.json.confirmedSeats,
          20,
        );

        const replay = await req(
          baseUrl,
          "POST",
          "/holds",
          { eventId: "evt-main", userId: "bob", quantity: 2, ttlMs: 30000 },
          { "Idempotency-Key": "idem-replay-1" },
        );
        assert.ok([200, 201].includes(replay.status));
        const evAfter = await req(baseUrl, "GET", "/events/evt-main");
        assert.equal(evAfter.json.heldSeats, ev.json.heldSeats);

        const ledger = await req(baseUrl, "GET", "/ledger?eventId=evt-main");
        assert.equal(ledger.json.totalRevenueCents, 15000);
      }),
    );

    results.push(
      await runCase("ledger-accounting-invariant", async () => {
        for (const [id, price] of [
          ["evt-main", 5000],
          ["evt-rush", 2000],
          ["evt-race", 3000],
        ]) {
          const ev = await req(baseUrl, "GET", `/events/${id}`);
          const ledger = await req(baseUrl, "GET", `/ledger?eventId=${id}`);
          assert.equal(ev.status, 200);
          assert.equal(ledger.status, 200);
          const sum = (ledger.json.entries || []).reduce(
            (acc, entry) => acc + (entry.amountCents || 0),
            0,
          );
          assert.equal(ledger.json.totalRevenueCents, sum);
          assert.equal(ledger.json.totalRevenueCents, ev.json.confirmedSeats * price);
        }
      }),
    );
  } catch (fatal) {
    const completed = new Set(results.map((r) => r.id));
    for (const c of suite.cases) {
      if (!completed.has(c.id))
        results.push({
          id: c.id,
          status: "error",
          durationMs: 0,
          message:
            (fatal?.message || String(fatal)) +
            (proc.logs.length ? "\nLogs:\n" + proc.logs.join("").slice(-600) : ""),
        });
    }
  } finally {
    await proc.stop();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
  return results;
}
