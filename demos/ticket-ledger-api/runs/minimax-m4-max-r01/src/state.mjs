/**
 * 内存状态与日志记录的折叠规则。
 *
 * 实时请求与崩溃恢复共用同一个 applyRecord：请求处理时先把记录追加到日志，
 * 再用 applyRecord 修改内存；重启时按顺序重放日志。因此"已写入日志"与
 * "内存可见"永远描述同一组实体快照，不存在只改内存或只写日志的中间态。
 */

export function createEmptyState() {
  return {
    seq: 0, // 已应用的最后一条日志序号
    counters: { hold: 0, ledger: 0 },
    events: new Map(), // eventId -> event
    holds: new Map(), // holdId -> hold
    idempotency: new Map(), // `${scope}:${key}` -> record
    ledger: new Map(), // ledgerEntryId -> entry（Map 保持写入顺序）
  };
}

export function applyRecord(state, record) {
  if (record.seq > state.seq) state.seq = record.seq;
  if (record.c) state.counters = record.c;

  switch (record.t) {
    case "event":
      state.events.set(record.event.id, record.event);
      break;
    case "hold":
      state.holds.set(record.hold.holdId, record.hold);
      state.events.set(record.event.id, record.event);
      if (record.idem) state.idempotency.set(`${record.idem.scope}:${record.idem.key}`, record.idem);
      break;
    case "confirm":
      state.holds.set(record.hold.holdId, record.hold);
      state.events.set(record.event.id, record.event);
      state.ledger.set(record.entry.ledgerEntryId, record.entry);
      if (record.idem) state.idempotency.set(`${record.idem.scope}:${record.idem.key}`, record.idem);
      break;
    case "release":
      state.holds.set(record.hold.holdId, record.hold);
      state.events.set(record.event.id, record.event);
      break;
    case "expire":
      for (const hold of record.holds) state.holds.set(hold.holdId, hold);
      for (const event of record.events) state.events.set(event.id, event);
      break;
    case "idem":
      state.idempotency.set(`${record.idem.scope}:${record.idem.key}`, record.idem);
      break;
    default:
      throw new Error(`Unknown journal record type '${record.t}'`);
  }
}

export function restoreSnapshot(state, data) {
  if (!data || data.version !== 1) throw new Error("Unsupported snapshot format");
  state.seq = data.seq ?? 0;
  state.counters = data.counters ?? { hold: 0, ledger: 0 };
  state.events = new Map(data.events.map((event) => [event.id, event]));
  state.holds = new Map(data.holds.map((hold) => [hold.holdId, hold]));
  state.idempotency = new Map(data.idempotency.map((record) => [`${record.scope}:${record.key}`, record]));
  state.ledger = new Map(data.ledger.map((entry) => [entry.ledgerEntryId, entry]));
}

export function serializeState(state) {
  return {
    version: 1,
    seq: state.seq,
    counters: state.counters,
    events: [...state.events.values()],
    holds: [...state.holds.values()],
    idempotency: [...state.idempotency.values()],
    ledger: [...state.ledger.values()],
  };
}
