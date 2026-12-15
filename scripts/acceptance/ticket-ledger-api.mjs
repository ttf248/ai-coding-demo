import assert from "node:assert/strict";
import { once } from "node:events";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

export const cases = {
  "parallel-replay": async ({ hold, confirm, inventory, ledger }) => {
    const holds = await Promise.all(
      Array.from({ length: 12 }, () => hold("same", 3)),
    );
    const id = holds[0].holdId;
    assert.ok(id);
    assert.ok(
      holds.every(
        (h) =>
          h.holdId === id &&
          h.status === "HELD" &&
          h.expiresAt === holds[0].expiresAt,
      ),
    );
    await inventory(7, 3, 0);
    const issued = await Promise.all(
      Array.from({ length: 12 }, () => confirm(id)),
    );
    const entry = issued[0].ledgerEntryId;
    assert.ok(
      entry &&
        issued.every(
          (h) => h.ledgerEntryId === entry && h.status === "CONFIRMED",
        ),
    );
    await inventory(7, 0, 3);
    await ledger([645]);
  },
  "replay-after-confirm": async ({ hold, confirm, inventory, ledger }) => {
    const first = await hold("original", 2);
    await confirm(first.holdId);
    const replay = await hold("original", 2);
    for (const key of [
      "holdId",
      "eventId",
      "quantity",
      "status",
      "userId",
      "expiresAt",
    ]) {
      assert.ok(first[key] != null, key);
      assert.equal(
        replay[key],
        first[key],
        "replayed " + key + " differs from original response",
      );
    }
    await inventory(8, 0, 2);
    await ledger([430]);
  },
  "invalid-ttl": async ({ hold, inventory }) => {
    for (const ttl of [null, 0, -1, 1.5, "2000"]) {
      const body = await hold("invalid-" + String(ttl), 1, ttl, [400]);
      assert.equal(typeof body.error, "string");
    }
    await inventory(10, 0, 0);
  },
  "crash-recovery": async ({ hold, confirm, inventory, ledger, restart }) => {
    const done = await hold("done", 2),
      issued = await confirm(done.holdId);
    assert.ok(issued.ledgerEntryId);
    const live = await hold("live", 3),
      expiring = await hold("short", 5, 1000);
    await restart(1150);
    await inventory(5, 3, 2);
    assert.equal((await hold("live", 3)).holdId, live.holdId);
    await confirm(expiring.holdId, [409]);
    assert.equal(
      (await confirm(done.holdId)).ledgerEntryId,
      issued.ledgerEntryId,
    );
    await confirm(live.holdId);
    await inventory(5, 0, 5);
    await ledger([430, 645]);
  },
  "mixed-quantities": async ({ hold, confirm, inventory, ledger }) => {
    const results = await Promise.all(
      [4, 3, 2, 2, 3, 1, 1, 1].map(async (q, i) => {
        const h = await hold("sale-" + i, q, 60000, [201, 409]);
        if (h.error) return 0;
        assert.ok(h.holdId);
        await confirm(h.holdId);
        return q;
      }),
    );
    assert.equal(
      results.reduce((a, b) => a + b, 0),
      10,
    );
    await inventory(0, 0, 10);
    await ledger(results.filter(Boolean).map((q) => 215 * q));
  },
};
export async function run(dir, id) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ticket-check-"));
  let child, origin;
  async function request(route, body, key, status = [200]) {
    const res = await fetch(origin + route, {
      signal: AbortSignal.timeout(3000),
      method: body ? "POST" : "GET",
      body: JSON.stringify(body),
      headers: {
        "Content-Type": "application/json",
        ...(key ? { "Idempotency-Key": key } : {}),
      },
    });
    const value = await res.json();
    assert.ok(
      status.includes(res.status),
      route + " got " + res.status + " expected " + status.join("/"),
    );
    if (res.status >= 400) assert.equal(typeof value.error, "string");
    return value;
  }
  async function start() {
    const socket = net.createServer();
    socket.listen(0, "127.0.0.1");
    await once(socket, "listening");
    const { port } = socket.address();
    await new Promise((resolve) => socket.close(resolve));
    origin = "http://127.0.0.1:" + port;
    child = spawn(
      process.execPath,
      [
        path.join(dir, "server.mjs"),
        "--port",
        String(port),
        "--data-dir",
        root,
      ],
      { cwd: dir, stdio: "ignore", windowsHide: true },
    );
    await once(child, "spawn");
    const deadline = Date.now() + 7000;
    while (
      Date.now() < deadline &&
      child.exitCode === null &&
      child.signalCode === null
    ) {
      try {
        if ((await request("/health")).ok === true) return;
      } catch {}
      await sleep(60);
    }
    throw Error("Server failed to start or /health did not return ok");
  }
  async function stop() {
    if (!child?.pid || child.exitCode !== null || child.signalCode !== null)
      return;
    const exit = once(child, "exit");
    child.kill("SIGKILL");
    await exit;
  }
  try {
    await start();
    await request(
      "/events",
      { id: "show", name: "Concert", totalSeats: 10, priceCents: 215 },
      null,
      [201],
    );
    await cases[id]({
      restart: async (ms) => {
        await stop();
        await sleep(ms);
        await start();
      },
      hold: (key, quantity, ttlMs = 60000, status = [200, 201]) =>
        request(
          "/holds",
          { eventId: "show", userId: key, quantity, ttlMs },
          key,
          status,
        ),
      confirm: (holdId, status) =>
        request(
          "/holds/" + encodeURIComponent(holdId) + "/confirm",
          {},
          null,
          status,
        ),
      inventory: async (...expected) => {
        const e = await request("/events/show");
        assert.deepEqual(
          [e.availableSeats, e.heldSeats, e.confirmedSeats],
          expected,
        );
      },
      ledger: async (amounts) => {
        const l = await request("/ledger?eventId=show");
        assert.deepEqual(
          l.entries.map((e) => e.amountCents).sort(),
          amounts.sort(),
        );
        assert.equal(
          l.totalRevenueCents,
          amounts.reduce((a, b) => a + b, 0),
        );
      },
    });
  } finally {
    await stop();
    fs.rmSync(root, { recursive: true, force: true });
  }
}
