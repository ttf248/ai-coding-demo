import { parse, SqlError } from "./parser.mjs";

const fold = name => name.toLowerCase();
const truth = value => value == null ? null : Boolean(value);
const compare = (a, b) => a === b ? 0 : a == null ? -1 : b == null ? 1 : a < b ? -1 : 1;

function openTable(tables, spec, scope) {
  const names = Object.keys(tables).filter(key => fold(key) === fold(spec.name));
  if (names.length !== 1) throw new SqlError(spec.at, (names.length ? "ambiguous table " : "unknown table ") + spec.name);
  const rows = tables[names[0]];
  if (!Array.isArray(rows)) throw new SqlError(spec.at, spec.name + " must be an array of records");
  if (scope.some(t => fold(t.alias) === fold(spec.alias))) throw new SqlError(spec.at, "duplicate table alias " + spec.alias);
  const fields = new Map();
  for (const row of rows) {
    if (!row || Array.isArray(row) || typeof row !== "object") throw new SqlError(spec.at, "expected a record in " + spec.name);
    for (const key of Object.keys(row)) {
      const name = fold(key);
      if (fields.has(name) && fields.get(name) !== key) throw new SqlError(spec.at, "ambiguous field casing for " + key);
      fields.set(name, key);
    }
  }
  const table = { rows, fields, alias: spec.alias, index: scope.length };
  scope.push(table);
  return table;
}

function columnReader(node, scope, aliases) {
  const name = fold(node.name);
  if (!node.table && aliases.has(name)) return ctx => ctx.projected[aliases.get(name)];
  const candidates = node.table ? scope.filter(t => fold(t.alias) === fold(node.table)) : scope;
  if (!candidates.length) throw new SqlError(node.at, "unknown table alias " + node.table);
  let matches = candidates.filter(t => t.fields.has(name));
  // A JSON [] supplies no schema. A reference with an unambiguous source can still be null-padded.
  if (!matches.length && candidates.length === 1 && !candidates[0].rows.length) matches = candidates;
  if (matches.length !== 1) throw new SqlError(node.field, (matches.length ? "ambiguous column " : "unknown column ") + node.name);
  const table = matches[0], key = table.fields.get(name) ?? node.name;
  return ({ row }) => {
    const record = row[table.index];
    return record && Object.hasOwn(record, key) ? record[key] ?? null : null;
  };
}

function like(text, pattern) {
  const chars = Array.from(String(text)), glob = Array.from(String(pattern));
  let i = 0, j = 0, star = -1, end = 0;
  while (i < chars.length) {
    if (glob[j] === "%") { star = j++; end = i; }
    else if (glob[j] === "_" || glob[j] === chars[i]) { i++; j++; }
    else if (star >= 0) { j = star + 1; i = ++end; }
    else return false;
  }
  while (glob[j] === "%") j++;
  return j === glob.length;
}

function binary(op, a, b) {
  if (op === "AND" || op === "OR") {
    const x = truth(a), y = truth(b);
    if (op === "AND") return x === false || y === false ? false : x === null || y === null ? null : true;
    return x === true || y === true ? true : x === null || y === null ? null : false;
  }
  if (a == null || b == null) return null;
  switch (op) {
    case "=": return a === b;
    case "!=": case "<>": return a !== b;
    case "<": return a < b;
    case "<=": return a <= b;
    case ">": return a > b;
    case ">=": return a >= b;
    case "+": return Number(a) + Number(b);
    case "-": return a - b;
    case "*": return a * b;
    case "/": return Number(b) === 0 ? null : a / b;
    case "LIKE": return like(a, b);
  }
  throw new Error("unhandled operator " + op);
}

function aggregate(fn, read, group) {
  if (!read) return group.length;
  let count = 0, sum = 0, extreme = null;
  for (const row of group) {
    const value = read({ row });
    if (value == null) continue;
    count++;
    if (fn === "SUM" || fn === "AVG") sum += Number(value);
    if (fn === "MIN" && (extreme === null || value < extreme)) extreme = value;
    if (fn === "MAX" && (extreme === null || value > extreme)) extreme = value;
  }
  if (fn === "COUNT") return count;
  if (!count) return null;
  if (fn === "SUM") return sum;
  if (fn === "AVG") return sum / count;
  return extreme;
}

// Bind names before reading any rows so a filter or empty join cannot hide a misspelled column.
function compile(node, scope, grouping = null, aliases = new Map()) {
  const bind = child => compile(child, scope, grouping, aliases);
  switch (node.kind) {
    case "literal": return () => node.value;
    case "column": return columnReader(node, scope, aliases);
    case "aggregate": {
      if (!grouping) throw new SqlError(node.at, "aggregate is not allowed here");
      grouping.used = true;
      const read = node.arg && compile(node.arg, scope);
      return ctx => aggregate(node.fn, read, ctx.group);
    }
    case "unary": {
      const read = bind(node.arg);
      return ctx => {
        const value = read(ctx);
        if (value == null) return null;
        return node.op === "NOT" ? !truth(value) : node.op === "-" ? -value : Number(value);
      };
    }
    case "isnull": {
      const read = bind(node.arg);
      return ctx => (read(ctx) == null) !== node.negated;
    }
    case "in": {
      const read = bind(node.left), items = node.values.map(bind);
      return ctx => {
        const value = read(ctx);
        if (value == null) return null;
        let unknown = false;
        for (const item of items) {
          const option = item(ctx);
          if (option === value) return true;
          if (option == null) unknown = true;
        }
        return unknown ? null : false;
      };
    }
    case "binary": {
      const left = bind(node.left), right = bind(node.right);
      return ctx => binary(node.op, left(ctx), right(ctx));
    }
    default: throw new SqlError(node.at, "unrecognized expression");
  }
}

function expand(select, scope) {
  const items = [];
  for (const item of select) {
    if (!item.star) { items.push(item); continue; }
    const sources = item.table ? scope.filter(s => fold(s.alias) === fold(item.table)) : scope;
    if (!sources.length) throw new SqlError(item.at, "unknown table alias " + item.table);
    for (const table of sources) {
      for (const name of table.fields.values()) {
        const expr = { kind: "column", at: item.at, field: item.at, table: table.alias, name };
        items.push({ name, table: table.alias, expr, at: item.at });
      }
    }
  }
  const counts = new Map();
  for (const item of items) counts.set(fold(item.name), (counts.get(fold(item.name)) ?? 0) + 1);
  return items.map(item => {
    if (counts.get(fold(item.name)) === 1) return item;
    const qualifier = item.table ?? (item.expr.kind === "column" && item.expr.name === item.name ? item.expr.table : null);
    if (!qualifier) throw new SqlError(item.at, "duplicate output column " + item.name + "; use AS");
    return { ...item, name: qualifier + "." + item.name };
  });
}

function joinRows(rows, table, predicate, outer) {
  const result = [];
  for (const left of rows) {
    let matched = false;
    for (const right of table.rows) {
      const row = [...left, right];
      if (truth(predicate({ row })) === true) { matched = true; result.push(row); }
    }
    if (!matched && outer) result.push([...left, null]);
  }
  return result;
}

function contexts(rows, keys, aggregateQuery) {
  if (!keys.length) {
    return aggregateQuery ? [{ row: rows[0] ?? [], group: rows }] : rows.map(row => ({ row }));
  }
  const groups = new Map();
  for (const row of rows) {
    const key = JSON.stringify(keys.map(read => read({ row })));
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return Array.from(groups.values(), group => ({ row: group[0], group }));
}

export function executeSQL(sql, tables) {
  const q = parse(sql), scope = [];
  if (!tables || typeof tables !== "object" || Array.isArray(tables)) throw new SqlError(q.from.at, "expected tables object");
  const first = openTable(tables, q.from, scope);
  const joins = q.joins.map(join => {
    const table = openTable(tables, join.table, scope);
    return { table, on: compile(join.on, scope), outer: join.outer };
  });
  const where = q.where && compile(q.where, scope);
  const keys = q.group.map(expr => compile(expr, scope));
  const grouping = { used: false };
  const items = expand(q.select, scope);
  const columns = items.map(item => item.name);
  const aliases = new Map(columns.map(name => [fold(name), name]));
  if (aliases.size !== columns.length) throw new SqlError(q.select[0].at, "duplicate output names; use distinct aliases");
  const output = items.map(item => compile(item.expr, scope, grouping));
  const having = q.having && compile(q.having, scope, grouping, aliases);
  const ordering = q.order.map(part => ({ read: compile(part.expr, scope, grouping, aliases), desc: part.desc }));

  let rows = first.rows.map(record => [record]);
  for (const join of joins) rows = joinRows(rows, join.table, join.on, join.outer);
  if (where) rows = rows.filter(row => truth(where({ row })) === true);
  const seen = new Set(), result = [];
  for (const ctx of contexts(rows, keys, grouping.used || Boolean(having))) {
    const values = output.map(read => read(ctx));
    ctx.projected = Object.fromEntries(columns.map((name, i) => [name, values[i]]));
    if (having && truth(having(ctx)) !== true) continue;
    if (q.distinct) {
      const key = JSON.stringify(values);
      if (seen.has(key)) continue;
      seen.add(key);
    }
    result.push({ row: ctx.projected, order: ordering.map(part => part.read(ctx)) });
  }
  if (ordering.length) {
    result.sort((a, b) => {
      for (let i = 0; i < ordering.length; i++) {
        const diff = compare(a.order[i], b.order[i]);
        if (diff) return ordering[i].desc ? -diff : diff;
      }
      return 0;
    });
  }
  const page = result.slice(q.offset, q.limit === null ? undefined : q.offset + q.limit);
  return { columns, rows: page.map(item => item.row) };
}
