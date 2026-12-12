import { parse, error } from "./parser.mjs";
const key = (s) => s.toUpperCase();
function bind(q, tables) {
  const refs = new Map(),
    aliases = new Map();
  function source(t) {
    return refs.get(t.key) ?? error(t, "Unknown table " + t.raw);
  }
  function resolve(node, allowAgg = false, allowAlias = false) {
    if (!node) return;
    const { op, t } = node;
    if (op === "col") {
      if (!node.source && allowAlias && aliases.has(t.key)) {
        node.ref = aliases.get(t.key);
        return;
      }
      const sources = node.source ? [source(node.source)] : [...refs.values()];
      let found = sources.filter((s) => s.fields.has(t.key));
      if (!found.length) found = sources.filter((s) => !s.data.length);
      if (!found.length) error(t, "Unknown column " + t.raw);
      if (found.length > 1) error(t, "Ambiguous column " + t.raw);
      node.index = found[0].index;
      node.field = found[0].fields.get(t.key) ?? t.raw;
    }
    if (op === "wild") error(t, "Unexpected wildcard");
    if (op === "aggregate") {
      if (!allowAgg) error(t, "Aggregate is not allowed here");
      q.aggregate = true;
    }
    for (const a of node.args ?? [])
      resolve(
        a,
        allowAgg && op !== "aggregate",
        allowAlias && op !== "aggregate",
      );
  }
  for (const [index, s] of q.sources.entries()) {
    const table = Object.keys(tables).find((n) => key(n) === s.t.key);
    if (!table || !Array.isArray(tables[table]))
      error(s.t, "Unknown table " + s.t.raw);
    if (refs.has(s.alias.key)) error(s.alias, "Duplicate alias");
    s.data = tables[table];
    s.index = index;
    s.fields = new Map();
    for (const row of s.data)
      for (const field of Object.keys(row)) s.fields.set(key(field), field);
    refs.set(s.alias.key, s);
    resolve(s.on);
  }
  resolve(q.where);
  for (const node of q.group) resolve(node);
  q.select = q.select.flatMap((item) => {
    const { node } = item;
    if (node.op !== "wild") {
      resolve(node, true);
      return [item];
    }
    return (node.source ? [source(node.source)] : q.sources).flatMap((s) =>
      [...s.fields.values()].map((field) => ({
        node: { op: "col", index: s.index, field },
        label: field,
      })),
    );
  });
  const used = new Set();
  for (const item of q.select) {
    const original = item.label;
    if (used.has(item.label) && item.node.op === "col")
      item.label = q.sources[item.node.index].alias.raw + "." + original;
    let n = 2;
    while (used.has(item.label)) item.label = original + "_" + n++;
    used.add(item.label);
    aliases.set(key(item.label), item.node);
  }
  resolve(q.having, true, true);
  for (const { node } of q.order) resolve(node, true, true);
}
function aggregate({ t, args }, group) {
  let count = 0,
    sum = 0,
    min = null,
    max = null;
  for (const row of group) {
    const v = args.length ? value(args[0], row) : 1;
    if (v === null) continue;
    count++;
    sum += Number(v);
    if (min === null || v < min) min = v;
    if (max === null || v > max) max = v;
  }
  return {
    COUNT: count,
    MIN: min,
    MAX: max,
    SUM: count ? sum : null,
    AVG: count ? sum / count : null,
  }[t.key];
}
function value(node, row, group) {
  const { op, args } = node;
  if (node.ref) return value(node.ref, row, group);
  if (op === "literal") return node.value;
  if (op === "col") {
    const r = row[node.index];
    return r && Object.hasOwn(r, node.field) ? (r[node.field] ?? null) : null;
  }
  if (op === "aggregate") return aggregate(node, group);
  const values = args.map((a) => value(a, row, group));
  const [a, b] = values;
  if (op === "IS") return a === null;
  if (op === "AND" && values.some((v) => v !== null && !v)) return false;
  if (op === "OR" && values.some(Boolean)) return true;
  if (op === "IN" && a !== null && values.slice(1).includes(a)) return true;
  if (values.includes(null)) return null;
  switch (op) {
    case "AND":
      return true;
    case "OR":
    case "IN":
      return false;
    case "NOT":
      return !a;
    case "LIKE":
      return new RegExp(
        "^" +
          String(b)
            .replace(/[\\^$.*+?()[\]{}|]/g, "\\$&")
            .replaceAll("%", ".*")
            .replaceAll("_", ".") +
          "$",
        "su",
      ).test(String(a));
    case "=":
      return a === b;
    case "<>":
    case "!=":
      return a !== b;
    case "<":
      return a < b;
    case ">":
      return a > b;
    case "<=":
      return a <= b;
    case ">=":
      return a >= b;
    case "unary-":
      return -a;
    case "unary+":
      return +a;
    case "+":
      return +a + +b;
    case "-":
      return a - b;
    case "*":
      return a * b;
    case "/":
      return +b === 0 ? null : a / b;
  }
}
function join(sources) {
  let rows = sources[0].data.map((r) => [r]);
  for (const s of sources.slice(1)) {
    const next = [];
    for (const row of rows) {
      const before = next.length;
      for (const r of s.data) {
        const combined = [...row, r];
        if (value(s.on, combined)) next.push(combined);
      }
      if (s.left && next.length === before) next.push([...row, null]);
    }
    rows = next;
  }
  return rows;
}
export function executeSQL(sql, tables) {
  const q = parse(sql);
  bind(q, tables);
  const columns = q.select.map((s) => s.label);
  const rows = join(q.sources).filter((row) => !q.where || value(q.where, row));
  let groups;
  if (q.group.length) {
    const map = new Map();
    for (const row of rows) {
      const k = JSON.stringify(q.group.map((node) => value(node, row)));
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(row);
    }
    groups = map.values();
  } else groups = q.aggregate ? [rows] : rows.map((r) => [r]);
  const result = [],
    seen = new Set();
  for (const group of groups) {
    const read = (node) => value(node, group[0] ?? [], group);
    if (q.having && !read(q.having)) continue;
    const row = Object.fromEntries(
      q.select.map(({ label, node }) => [label, read(node)]),
    );
    if (q.distinct) {
      const k = JSON.stringify(row);
      if (seen.has(k)) continue;
      seen.add(k);
    }
    result.push({ row, sort: q.order.map((o) => read(o.node)) });
  }
  if (q.order.length)
    result.sort((x, y) => {
      for (const [i, { desc }] of q.order.entries()) {
        const a = x.sort[i],
          b = y.sort[i];
        if (a === b) continue;
        return (a === null || (b !== null && a < b) ? -1 : 1) * (desc ? -1 : 1);
      }
      return 0;
    });
  return {
    columns,
    rows: result.slice(q.offset, q.offset + q.limit).map((r) => r.row),
  };
}
