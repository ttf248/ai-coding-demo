import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SERVER = fileURLToPath(new URL("../server.mjs", import.meta.url));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function startServer(dataDir) {
  const child = spawn(process.execPath, [SERVER, "--port", "0", "--data-dir", dataDir], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stderr.on("data", (chunk) => {
    log += chunk;
  });
  const baseUrl = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`server did not start: ${log}`)), 10_000);
    child.stdout.on("data", (chunk) => {
      log += chunk;
      const match = log.match(/READY (http:\/\/\S+)/);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`server exited early with code ${code}: ${log}`));
    });
  });
  return { child, baseUrl };
}

async function stopServer(child, signal = "SIGTERM") {
  if (child.exitCode !== null || child.signalCode !== null) return child.exitCode;
  const exited = new Promise((resolve) => child.once("exit", (code) => resolve(code)));
  child.kill(signal);
  return Promise.race([exited, sleep(5000).then(() => (child.kill("SIGKILL"), exited))]);
}

async function request(baseUrl, method, urlPath, { body, headers = {} } = {}) {
  const response = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...headers,
    },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* 非 JSON 响应由断言报告 */
  }
  return { status: response.status, contentType: response.headers.get("content-type"), body: json };
}

async function withServer(run) {
  const dataDir = mkdtempSync(path.join(os.tmpdir(), "ticket-ledger-"));
  const server = await startServer(dataDir);
  try {
    await run({ ...server, dataDir });
  } finally {
    await stopServer(server.child, "SIGKILL");
    rmSync(dataDir, { recursive: true, force: true });
  }
}

const createEvent = (baseUrl, id, totalSeats = 10, priceCents = 15000) =>
  request(baseUrl, "POST", "/events", { body: { id, name: "音乐会", totalSeats, priceCents } });

const hold = (baseUrl, key, body) => request(baseUrl, "POST", "/holds", { body, headers: { "Idempotency-Key": key } });

async function assertConsistent(baseUrl, eventId, totalSeats, priceCents) {
  const event = await request(baseUrl, "GET", `/events/${eventId}`);
  const ledger = await request(baseUrl, "GET", `/ledger?eventId=${eventId}`);
  assert.equal(event.status, 200);
  assert.equal(
    event.body.availableSeats + event.body.heldSeats + event.body.confirmedSeats,
    totalSeats,
    "seat conservation",
  );
  assert.ok(event.body.availableSeats >= 0 && event.body.heldSeats >= 0 && event.body.confirmedSeats >= 0);
  assert.equal(ledger.status, 200);
  const sum = ledger.body.entries.reduce((total, entry) => total + entry.amountCents, 0);
  assert.equal(ledger.body.totalRevenueCents, sum, "ledger total equals entry sum");
  assert.equal(ledger.body.totalRevenueCents, event.body.confirmedSeats * priceCents, "revenue equals confirmed seats");
  return { event: event.body, ledger: ledger.body };
}

test("健康检查、场次创建与参数校验", async () => {
  await withServer(async ({ baseUrl }) => {
    const health = await request(baseUrl, "GET", "/health");
    assert.equal(health.status, 200);
    assert.deepEqual(health.body, { ok: true });
    assert.match(health.contentType, /application\/json/);

    const created = await createEvent(baseUrl, "evt-1", 100, 15000);
    assert.equal(created.status, 201);
    assert.deepEqual(created.body, {
      id: "evt-1",
      name: "音乐会",
      totalSeats: 100,
      priceCents: 15000,
      availableSeats: 100,
      heldSeats: 0,
      confirmedSeats: 0,
      createdAt: created.body.createdAt,
    });

    assert.equal((await createEvent(baseUrl, "evt-1")).status, 409);
    for (const bad of [
      { id: "", name: "x", totalSeats: 1, priceCents: 0 },
      { id: "e2", name: "", totalSeats: 1, priceCents: 0 },
      { id: "e2", name: "x", totalSeats: 0, priceCents: 0 },
      { id: "e2", name: "x", totalSeats: 1.5, priceCents: 0 },
      { id: "e2", name: "x", totalSeats: 1, priceCents: -1 },
      { id: "e2", name: "x", totalSeats: "1", priceCents: 0 },
    ]) {
      const response = await request(baseUrl, "POST", "/events", { body: bad });
      assert.equal(response.status, 400, JSON.stringify(bad));
      assert.equal(typeof response.body.error, "string");
    }
    assert.equal((await request(baseUrl, "POST", "/events", { body: "{not json" })).status, 400);
    assert.equal((await request(baseUrl, "GET", "/events/evt-1")).status, 200);
    assert.equal((await request(baseUrl, "GET", "/events/nope")).status, 404);
    assert.equal((await request(baseUrl, "GET", "/unknown")).status, 404);
  });
});

test("预占、幂等重放与载荷冲突", async () => {
  await withServer(async ({ baseUrl }) => {
    await createEvent(baseUrl, "evt-1", 10, 1000);

    const missingKey = await request(baseUrl, "POST", "/holds", { body: { eventId: "evt-1", userId: "u1", quantity: 1 } });
    assert.equal(missingKey.status, 400);

    const first = await hold(baseUrl, "k1", { eventId: "evt-1", userId: "u1", quantity: 2, ttlMs: 5000 });
    assert.equal(first.status, 201);
    assert.equal(first.body.status, "HELD");
    assert.equal(first.body.quantity, 2);
    assert.ok(first.body.holdId);
    assert.ok(first.body.expiresAt);

    // 相同键 + 相同载荷（含省略 ttlMs 与显式默认值）→ 相同结果，不重复扣减
    const replay = await hold(baseUrl, "k1", { eventId: "evt-1", userId: "u1", quantity: 2, ttlMs: 5000 });
    assert.equal(replay.status, 201);
    assert.deepEqual(replay.body, first.body);
    const replayDefault = await hold(baseUrl, "k2", { eventId: "evt-1", userId: "u2", quantity: 1 });
    const replayDefaultAgain = await hold(baseUrl, "k2", { eventId: "evt-1", userId: "u2", quantity: 1, ttlMs: 30000 });
    assert.deepEqual(replayDefaultAgain.body, replayDefault.body);

    // 相同键 + 不同载荷 → 409
    assert.equal((await hold(baseUrl, "k1", { eventId: "evt-1", userId: "u1", quantity: 3, ttlMs: 5000 })).status, 409);
    assert.equal((await hold(baseUrl, "k1", { eventId: "evt-1", userId: "u9", quantity: 2, ttlMs: 5000 })).status, 409);

    for (const bad of [
      { eventId: "evt-1", userId: "u1", quantity: 0 },
      { eventId: "evt-1", userId: "u1", quantity: 1.5 },
      { eventId: "evt-1", userId: "", quantity: 1 },
      { eventId: "evt-1", userId: "u1", quantity: 1, ttlMs: 0 },
      { eventId: "evt-1", userId: "u1", quantity: 1, ttlMs: -5 },
    ]) {
      assert.equal((await hold(baseUrl, `bad-${JSON.stringify(bad)}`, bad)).status, 400, JSON.stringify(bad));
    }
    assert.equal((await hold(baseUrl, "k3", { eventId: "nope", userId: "u1", quantity: 1 })).status, 404);

    const { event } = await assertConsistent(baseUrl, "evt-1", 10, 1000);
    assert.equal(event.availableSeats, 7);
    assert.equal(event.heldSeats, 3);
  });
});

test("高并发争抢余票不超卖", async () => {
  await withServer(async ({ baseUrl }) => {
    await createEvent(baseUrl, "evt-1", 50, 1000);
    const attempts = Array.from({ length: 200 }, (_, index) =>
      hold(baseUrl, `key-${index}`, { eventId: "evt-1", userId: `u${index}`, quantity: 1 }),
    );
    const results = await Promise.all(attempts);
    const created = results.filter((result) => result.status === 201);
    const rejected = results.filter((result) => result.status === 409);
    assert.equal(created.length, 50);
    assert.equal(rejected.length, 150);
    assert.equal(new Set(created.map((result) => result.body.holdId)).size, 50);

    const { event } = await assertConsistent(baseUrl, "evt-1", 50, 1000);
    assert.equal(event.availableSeats, 0);
    assert.equal(event.heldSeats, 50);

    // 同一幂等键并发重放：只扣一次库存
    await createEvent(baseUrl, "evt-2", 5, 1000);
    const sameKey = await Promise.all(
      Array.from({ length: 30 }, () => hold(baseUrl, "same", { eventId: "evt-2", userId: "u1", quantity: 2 })),
    );
    assert.ok(sameKey.every((result) => result.status === 201));
    assert.equal(new Set(sameKey.map((result) => result.body.holdId)).size, 1);
    const second = await assertConsistent(baseUrl, "evt-2", 5, 1000);
    assert.equal(second.event.availableSeats, 3);
    assert.equal(second.event.heldSeats, 2);
  });
});

test("确认、重复确认、释放与账本守恒", async () => {
  await withServer(async ({ baseUrl }) => {
    await createEvent(baseUrl, "evt-1", 10, 15000);
    const created = await hold(baseUrl, "k1", { eventId: "evt-1", userId: "u1", quantity: 2 });
    const holdId = created.body.holdId;

    const confirmed = await request(baseUrl, "POST", `/holds/${holdId}/confirm`, {
      headers: { "Idempotency-Key": "c1" },
    });
    assert.equal(confirmed.status, 200);
    assert.equal(confirmed.body.status, "CONFIRMED");
    assert.ok(confirmed.body.ledgerEntryId);

    // 重复确认（同一键、无键、换键）均幂等，不重复入账
    for (const headers of [{ "Idempotency-Key": "c1" }, {}, { "Idempotency-Key": "c2" }]) {
      const again = await request(baseUrl, "POST", `/holds/${holdId}/confirm`, { headers });
      assert.equal(again.status, 200);
      assert.equal(again.body.ledgerEntryId, confirmed.body.ledgerEntryId);
    }
    // 已确认的预占不能释放
    assert.equal((await request(baseUrl, "POST", `/holds/${holdId}/release`)).status, 409);
    // 确认键不能用于另一张预占单
    const other = await hold(baseUrl, "k2", { eventId: "evt-1", userId: "u2", quantity: 1 });
    assert.equal(
      (await request(baseUrl, "POST", `/holds/${other.body.holdId}/confirm`, { headers: { "Idempotency-Key": "c1" } }))
        .status,
      409,
    );

    // 释放后库存立即归还；重复释放幂等
    const released = await request(baseUrl, "POST", `/holds/${other.body.holdId}/release`);
    assert.equal(released.status, 200);
    assert.equal(released.body.status, "RELEASED");
    const releasedAgain = await request(baseUrl, "POST", `/holds/${other.body.holdId}/release`);
    assert.ok([200, 409].includes(releasedAgain.status));
    // 已释放的预占不能确认
    assert.equal((await request(baseUrl, "POST", `/holds/${other.body.holdId}/confirm`)).status, 409);

    assert.equal((await request(baseUrl, "POST", "/holds/hold_999/confirm")).status, 404);
    assert.equal((await request(baseUrl, "POST", "/holds/hold_999/release")).status, 404);
    assert.equal((await request(baseUrl, "GET", "/ledger")).status, 400);
    assert.equal((await request(baseUrl, "GET", "/ledger?eventId=nope")).status, 404);

    const { event, ledger } = await assertConsistent(baseUrl, "evt-1", 10, 15000);
    assert.equal(event.availableSeats, 8);
    assert.equal(event.heldSeats, 0);
    assert.equal(event.confirmedSeats, 2);
    assert.equal(ledger.entries.length, 1);
    assert.equal(ledger.entries[0].amountCents, 30000);
    assert.equal(ledger.totalRevenueCents, 30000);
  });
});

test("确认与释放并发：仅一方胜出", async () => {
  await withServer(async ({ baseUrl }) => {
    const rounds = 40;
    // 每轮占一个座位；确认胜出的座位永久售出，因此场次容量与轮数一致。
    await createEvent(baseUrl, "evt-1", rounds, 1000);
    for (let round = 0; round < rounds; round++) {
      const created = await hold(baseUrl, `k${round}`, { eventId: "evt-1", userId: "u1", quantity: 1 });
      assert.equal(created.status, 201, `round ${round}`);
      const holdId = created.body.holdId;
      const [confirm, release] = await Promise.all([
        request(baseUrl, "POST", `/holds/${holdId}/confirm`),
        request(baseUrl, "POST", `/holds/${holdId}/release`),
      ]);
      const statuses = [confirm.status, release.status].sort();
      assert.deepEqual(statuses, [200, 409], `round ${round}`);
      const winner = confirm.status === 200 ? confirm.body : release.body;
      assert.ok(["CONFIRMED", "RELEASED"].includes(winner.status));
    }
    const { event, ledger } = await assertConsistent(baseUrl, "evt-1", rounds, 1000);
    const expectedConfirmed = ledger.entries.length;
    assert.equal(event.confirmedSeats, expectedConfirmed);
    assert.equal(event.heldSeats, 0);
    assert.equal(event.availableSeats, rounds - expectedConfirmed);
  });
});

test("预占超时回收", async () => {
  await withServer(async ({ baseUrl }) => {
    await createEvent(baseUrl, "evt-1", 10, 1000);
    const short = await hold(baseUrl, "short", { eventId: "evt-1", userId: "u1", quantity: 3, ttlMs: 120 });
    const long = await hold(baseUrl, "long", { eventId: "evt-1", userId: "u2", quantity: 2, ttlMs: 10_000 });
    assert.equal((await request(baseUrl, "GET", "/events/evt-1")).body.availableSeats, 5);

    await sleep(220);
    const event = await request(baseUrl, "GET", "/events/evt-1");
    assert.equal(event.body.availableSeats, 8);
    assert.equal(event.body.heldSeats, 2);

    // 已过期的预占不能确认或释放，也不会入账
    assert.equal((await request(baseUrl, "POST", `/holds/${short.body.holdId}/confirm`)).status, 409);
    const lateRelease = await request(baseUrl, "POST", `/holds/${short.body.holdId}/release`);
    assert.ok([200, 409].includes(lateRelease.status));
    assert.equal((await request(baseUrl, "POST", `/holds/${long.body.holdId}/confirm`)).status, 200);

    const { event: final } = await assertConsistent(baseUrl, "evt-1", 10, 1000);
    assert.equal(final.availableSeats, 8);
    assert.equal(final.confirmedSeats, 2);
  });
});

test("崩溃恢复：强杀后重启状态一致，优雅关闭正常退出", async () => {
  const dataDir = mkdtempSync(path.join(os.tmpdir(), "ticket-ledger-"));
  try {
    let server = await startServer(dataDir);
    let baseUrl = server.baseUrl;
    await createEvent(baseUrl, "evt-1", 20, 1500);
    const confirmedHold = await hold(baseUrl, "k1", { eventId: "evt-1", userId: "u1", quantity: 3, ttlMs: 60_000 });
    await request(baseUrl, "POST", `/holds/${confirmedHold.body.holdId}/confirm`, { headers: { "Idempotency-Key": "c1" } });
    const liveHold = await hold(baseUrl, "k2", { eventId: "evt-1", userId: "u2", quantity: 4, ttlMs: 60_000 });
    const expiredHold = await hold(baseUrl, "k3", { eventId: "evt-1", userId: "u3", quantity: 2, ttlMs: 50 });
    await sleep(120);
    await request(baseUrl, "GET", "/events/evt-1");

    // 强杀（无机会执行任何清理）
    await stopServer(server.child, "SIGKILL");

    server = await startServer(dataDir);
    baseUrl = server.baseUrl;
    const { event, ledger } = await assertConsistent(baseUrl, "evt-1", 20, 1500);
    assert.equal(event.confirmedSeats, 3);
    assert.equal(event.heldSeats, 4);
    assert.equal(event.availableSeats, 13);
    assert.equal(ledger.totalRevenueCents, 4500);

    // 幂等键在重启后仍然有效
    const replay = await hold(baseUrl, "k1", { eventId: "evt-1", userId: "u1", quantity: 3, ttlMs: 60_000 });
    assert.equal(replay.status, 201);
    assert.equal(replay.body.holdId, confirmedHold.body.holdId);
    const replayConfirm = await request(baseUrl, "POST", `/holds/${confirmedHold.body.holdId}/confirm`, {
      headers: { "Idempotency-Key": "c1" },
    });
    assert.equal(replayConfirm.status, 200);
    assert.equal((await request(baseUrl, "GET", "/ledger?eventId=evt-1")).body.entries.length, 1);
    // 过期预占在重启后仍为不可确认
    assert.equal((await request(baseUrl, "POST", `/holds/${expiredHold.body.holdId}/confirm`)).status, 409);
    // 未过期的预占可以继续确认
    assert.equal((await request(baseUrl, "POST", `/holds/${liveHold.body.holdId}/confirm`)).status, 200);

    // 优雅关闭：退出码 0，再次重启后数据仍在。
    // Windows 上 child.kill() 直接强制终止进程（信号无法送达处理器），此时没有退出码；
    // 持久化不依赖优雅关闭，日志已包含全部已提交状态。
    const exitCode = await stopServer(server.child, "SIGTERM");
    if (process.platform !== "win32") assert.equal(exitCode, 0);
    server = await startServer(dataDir);
    baseUrl = server.baseUrl;
    const after = await assertConsistent(baseUrl, "evt-1", 20, 1500);
    assert.equal(after.event.confirmedSeats, 7);
    assert.equal(after.ledger.totalRevenueCents, 10500);
    await stopServer(server.child, "SIGKILL");
  } finally {
    rmSync(dataDir, { recursive: true, force: true });
  }
});
