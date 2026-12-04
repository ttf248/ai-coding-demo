import { applyRecord, createEmptyState, restoreSnapshot, serializeState } from "./state.mjs";

const DEFAULT_TTL_MS = 30_000;

const ok = (status, body) => ({ status, body });
const fail = (status, message) => ({ status, body: { error: message } });

const isNonEmptyString = (value) => typeof value === "string" && value.trim().length > 0;
const isPositiveInteger = (value) => Number.isInteger(value) && value > 0;
const isNonNegativeInteger = (value) => Number.isInteger(value) && value >= 0;
const isPlainObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

const samePayload = (a, b) =>
  a.eventId === b.eventId && a.userId === b.userId && a.quantity === b.quantity && a.ttlMs === b.ttlMs;

/**
 * 票务库存与账本业务逻辑。
 *
 * 所有方法都是同步的：Node.js 单线程执行，同一个请求的"校验 → 改状态 → 写日志"
 * 不会被其他请求打断，因此并发请求被严格串行化，不存在超卖或确认/释放竞态窗口。
 * 状态变更遵循"先写日志、再改内存"：写日志失败时内存状态保持不变。
 */
export class TicketService {
  constructor(store) {
    this.store = store;
    this.state = createEmptyState();
    this.nextExpiryAt = Infinity; // 最早的未过期预占到期时间，用于 O(1) 判断是否需要回收
  }

  load() {
    this.state = this.store.open(createEmptyState, restoreSnapshot, applyRecord);
    this.recomputeNextExpiry();
    // 启动即做一次快照，把重放过的日志压缩掉。
    this.store.writeSnapshot(serializeState(this.state));
  }

  /* ---------- 内部 ---------- */

  /** 当前完整状态的可序列化快照（供优雅关闭时压缩日志）。 */
  serialize() {
    return serializeState(this.state);
  }

  commit(record) {
    record.seq = this.state.seq + 1;
    record.c = { ...this.state.counters };
    this.store.append(record);
    applyRecord(this.state, record);
    if (this.store.shouldCompact()) this.store.writeSnapshot(serializeState(this.state));
  }

  recomputeNextExpiry() {
    let next = Infinity;
    for (const hold of this.state.holds.values()) {
      if (hold.status === "HELD" && hold.expiresAtMs < next) next = hold.expiresAtMs;
    }
    this.nextExpiryAt = next;
  }

  /** 回收所有已到期预占，把库存归还到场次。 */
  expireHolds(now) {
    if (now < this.nextExpiryAt) return;
    const expired = [];
    const touched = new Map();
    for (const hold of this.state.holds.values()) {
      if (hold.status !== "HELD" || hold.expiresAtMs > now) continue;
      expired.push({ ...hold, status: "EXPIRED", expiredAt: new Date(now).toISOString() });
      const event = touched.get(hold.eventId) ?? { ...this.state.events.get(hold.eventId) };
      event.heldSeats -= hold.quantity;
      event.availableSeats += hold.quantity;
      touched.set(hold.eventId, event);
    }
    if (expired.length > 0) {
      this.commit({ t: "expire", holds: expired, events: [...touched.values()] });
    }
    this.recomputeNextExpiry();
  }

  /* ---------- 场次 ---------- */

  health() {
    return ok(200, { ok: true });
  }

  createEvent(body) {
    if (!isPlainObject(body)) return fail(400, "Request body must be a JSON object");
    const { id, name, totalSeats, priceCents } = body;
    if (!isNonEmptyString(id)) return fail(400, "id must be a non-empty string");
    if (!isNonEmptyString(name)) return fail(400, "name must be a non-empty string");
    if (!isPositiveInteger(totalSeats)) return fail(400, "totalSeats must be a positive integer");
    if (!isNonNegativeInteger(priceCents)) return fail(400, "priceCents must be a non-negative integer");
    if (this.state.events.has(id)) return fail(409, `Event '${id}' already exists`);

    const event = {
      id,
      name,
      totalSeats,
      priceCents,
      availableSeats: totalSeats,
      heldSeats: 0,
      confirmedSeats: 0,
      createdAt: new Date().toISOString(),
    };
    this.commit({ t: "event", event });
    return ok(201, event);
  }

  getEvent(id) {
    this.expireHolds(Date.now());
    const event = this.state.events.get(id);
    if (!event) return fail(404, `Event '${id}' not found`);
    return ok(200, event);
  }

  /* ---------- 预占 ---------- */

  createHold(body, key) {
    if (!isNonEmptyString(key)) return fail(400, "Idempotency-Key header is required");
    if (!isPlainObject(body)) return fail(400, "Request body must be a JSON object");

    const { eventId, userId, quantity } = body;
    const ttlMs = body.ttlMs === undefined || body.ttlMs === null ? DEFAULT_TTL_MS : body.ttlMs;
    if (!isNonEmptyString(eventId)) return fail(400, "eventId must be a non-empty string");
    if (!isNonEmptyString(userId)) return fail(400, "userId must be a non-empty string");
    if (!isPositiveInteger(quantity)) return fail(400, "quantity must be a positive integer");
    if (!isPositiveInteger(ttlMs)) return fail(400, "ttlMs must be a positive integer");

    const payload = { eventId, userId, quantity, ttlMs };
    const existing = this.state.idempotency.get(`hold:${key}`);
    if (existing) {
      if (!samePayload(existing.payload, payload)) {
        return fail(409, "Idempotency-Key was already used with a different request payload");
      }
      // 重放：返回首次响应，绝不重复扣减库存。
      return ok(existing.status, existing.body);
    }

    const now = Date.now();
    this.expireHolds(now);
    const event = this.state.events.get(eventId);
    if (!event) return fail(404, `Event '${eventId}' not found`);
    if (event.availableSeats < quantity) {
      return fail(409, `Not enough seats: requested ${quantity}, available ${event.availableSeats}`);
    }

    const holdId = `hold_${++this.state.counters.hold}`;
    const expiresAtMs = now + ttlMs;
    const hold = {
      holdId,
      eventId,
      userId,
      quantity,
      status: "HELD",
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(expiresAtMs).toISOString(),
      expiresAtMs,
    };
    const nextEvent = {
      ...event,
      availableSeats: event.availableSeats - quantity,
      heldSeats: event.heldSeats + quantity,
    };
    const idem = {
      key,
      scope: "hold",
      payload,
      holdId,
      status: 201,
      body: hold,
      createdAt: hold.createdAt,
    };
    this.commit({ t: "hold", hold, event: nextEvent, idem });
    this.nextExpiryAt = Math.min(this.nextExpiryAt, expiresAtMs);
    return ok(201, hold);
  }

  /* ---------- 确认 ---------- */

  confirmHold(holdId, key) {
    if (!this.state.holds.has(holdId)) return fail(404, `Hold '${holdId}' not found`);

    const now = Date.now();
    this.expireHolds(now);
    const hold = this.state.holds.get(holdId);

    const idemKey = isNonEmptyString(key) ? `confirm:${key}` : null;
    let idem = null;
    if (idemKey) {
      idem = this.state.idempotency.get(idemKey) ?? null;
      if (idem && idem.holdId !== holdId) {
        return fail(409, "Idempotency-Key was already used for a different hold");
      }
    }

    if (hold.status === "CONFIRMED") {
      // 重复确认：幂等返回，绝不重复入账。
      if (idemKey && !idem) {
        this.commit({
          t: "idem",
          idem: { key, scope: "confirm", holdId, createdAt: new Date(now).toISOString() },
        });
      }
      return ok(200, hold);
    }
    if (hold.status !== "HELD") {
      return fail(409, `Hold is ${hold.status.toLowerCase()} and cannot be confirmed`);
    }

    const event = this.state.events.get(hold.eventId);
    const ledgerEntryId = `led_${++this.state.counters.ledger}`;
    const confirmedAt = new Date(now).toISOString();
    const entry = {
      ledgerEntryId,
      eventId: event.id,
      holdId,
      userId: hold.userId,
      quantity: hold.quantity,
      amountCents: hold.quantity * event.priceCents,
      createdAt: confirmedAt,
    };
    const nextHold = { ...hold, status: "CONFIRMED", confirmedAt, ledgerEntryId };
    const nextEvent = {
      ...event,
      heldSeats: event.heldSeats - hold.quantity,
      confirmedSeats: event.confirmedSeats + hold.quantity,
    };
    const record = { t: "confirm", hold: nextHold, event: nextEvent, entry };
    if (idemKey) {
      record.idem = { key, scope: "confirm", holdId, createdAt: confirmedAt };
    }
    this.commit(record);
    return ok(200, nextHold);
  }

  /* ---------- 释放 ---------- */

  releaseHold(holdId) {
    if (!this.state.holds.has(holdId)) return fail(404, `Hold '${holdId}' not found`);

    const now = Date.now();
    this.expireHolds(now);
    const hold = this.state.holds.get(holdId);

    if (hold.status === "RELEASED") return ok(200, hold); // 重复释放：幂等，不再归还库存
    if (hold.status !== "HELD") {
      return fail(409, `Hold is ${hold.status.toLowerCase()} and cannot be released`);
    }

    const event = this.state.events.get(hold.eventId);
    const nextHold = { ...hold, status: "RELEASED", releasedAt: new Date(now).toISOString() };
    const nextEvent = {
      ...event,
      availableSeats: event.availableSeats + hold.quantity,
      heldSeats: event.heldSeats - hold.quantity,
    };
    this.commit({ t: "release", hold: nextHold, event: nextEvent });
    return ok(200, nextHold);
  }

  /* ---------- 账本 ---------- */

  getLedger(eventId) {
    if (!isNonEmptyString(eventId)) return fail(400, "eventId query parameter is required");
    this.expireHolds(Date.now());
    if (!this.state.events.has(eventId)) return fail(404, `Event '${eventId}' not found`);

    const entries = [];
    let totalRevenueCents = 0;
    for (const entry of this.state.ledger.values()) {
      if (entry.eventId !== eventId) continue;
      entries.push(entry);
      totalRevenueCents += entry.amountCents;
    }
    return ok(200, { eventId, entries, totalRevenueCents });
  }
}
