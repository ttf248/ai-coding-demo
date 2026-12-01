export class SqlError extends Error {
  constructor(token, message) {
    super(`line ${token.line}, column ${token.column}: ${message}`);
    this.line = token.line;
    this.column = token.column;
  }
}

const keywords = new Set(("SELECT DISTINCT AS FROM INNER LEFT OUTER JOIN ON WHERE GROUP BY HAVING " +
  "ORDER ASC DESC LIMIT OFFSET AND OR NOT IS NULL IN LIKE TRUE FALSE").split(" "));
const aggregates = new Set(["COUNT", "SUM", "AVG", "MIN", "MAX"]);

function tokenize(sql) {
  const tokens = [];
  let offset = 0, line = 1, column = 1;
  function consume(text) {
    offset += text.length;
    const lines = text.split(/\r\n|[\r\n]/);
    if (lines.length === 1) column += text.length;
    else {
      line += lines.length - 1;
      column = lines.at(-1).length + 1;
    }
  }
  const pattern = /\s+|--[^\r\n]*|'(?:[^']|'')*'|"(?:[^"]|"")*"|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|[\p{L}_][\p{L}\p{N}_]*|<>|!=|<=|>=|[(),.;*+/<=>-]/uy;
  while (offset < sql.length) {
    const at = { start: offset, line, column };
    pattern.lastIndex = offset;
    const match = pattern.exec(sql);
    if (!match) {
      if (sql[offset] === "'" || sql[offset] === '"') throw new SqlError(at, "unterminated quoted literal or identifier");
      throw new SqlError(at, "unexpected character " + sql[offset]);
    }
    const [raw] = match;
    consume(raw);
    if (/^\s|^--/.test(raw)) continue;
    const upper = raw.toUpperCase();
    let kind = upper, value = raw;
    if (raw.startsWith("'")) { kind = "string"; value = raw.slice(1, -1).replaceAll("''", "'"); }
    else if (raw.startsWith('"')) { kind = "id"; value = raw.slice(1, -1).replaceAll('""', '"'); }
    else if (/^(?:\d|\.\d)/.test(raw)) { kind = "number"; value = Number(raw); }
    else if (/^[\p{L}_]/u.test(raw) && !keywords.has(upper)) kind = "id";
    tokens.push({ ...at, end: offset, kind, value });
  }
  tokens.push({ kind: "EOF", value: "end of query", start: offset, end: offset, line, column });
  return tokens;
}

export function parse(sql) {
  if (typeof sql !== "string") throw new SqlError({ line: 1, column: 1 }, "expected SQL text");
  const tokens = tokenize(sql);
  let pos = 0;
  const peek = () => tokens[pos];
  function take(kind) {
    if (peek().kind === kind) return tokens[pos++];
  }
  function expect(kind) {
    const token = take(kind);
    if (!token) throw new SqlError(peek(), `expected ${kind}, found ${peek().value}`);
    return token;
  }
  function list(read) {
    const items = [read()];
    while (take(",")) items.push(read());
    return items;
  }

  function atom() {
    const at = peek();
    if (take("(")) { const node = expression(); expect(")"); return node; }
    if (take("NULL")) return { kind: "literal", at, value: null };
    if (take("TRUE") || take("FALSE")) return { kind: "literal", at, value: at.kind === "TRUE" };
    if (take("number") || take("string")) return { kind: "literal", at, value: at.value };
    const name = expect("id").value;
    if (take("(")) {
      const fn = name.toUpperCase();
      if (!aggregates.has(fn)) throw new SqlError(at, "unknown aggregate " + name);
      const arg = take("*") ? null : expression();
      if (!arg && fn !== "COUNT") throw new SqlError(at, "only COUNT accepts *");
      expect(")");
      return { kind: "aggregate", at, fn, arg };
    }
    if (take(".")) {
      const field = expect("id");
      return { kind: "column", at, table: name, name: field.value, field };
    }
    return { kind: "column", at, table: null, name, field: at };
  }

  function unary() {
    const at = peek();
    if (take("+") || take("-")) return { kind: "unary", at, op: at.kind, arg: unary() };
    return atom();
  }
  function chain(operand, ops) {
    let left = operand();
    while (ops.includes(peek().kind)) {
      const at = tokens[pos++];
      left = { kind: "binary", at, op: at.kind, left, right: operand() };
    }
    return left;
  }
  const product = () => chain(unary, ["*", "/"]);
  const sum = () => chain(product, ["+", "-"]);

  function predicate() {
    let left = sum();
    const at = peek();
    if (take("IS")) {
      const negated = !!take("NOT");
      expect("NULL");
      return { kind: "isnull", at, arg: left, negated };
    }
    const negated = !!take("NOT");
    if (take("IN")) {
      expect("(");
      const values = list(expression);
      expect(")");
      left = { kind: "in", at, left, values };
    } else if (take("LIKE")) {
      left = { kind: "binary", at, op: "LIKE", left, right: sum() };
    } else {
      if (negated) throw new SqlError(peek(), "expected IN or LIKE after NOT");
      if (["=", "!=", "<>", "<", "<=", ">", ">="].includes(at.kind)) {
        pos++;
        left = { kind: "binary", at, op: at.kind, left, right: sum() };
      }
    }
    return negated ? { kind: "unary", at, op: "NOT", arg: left } : left;
  }
  function not() {
    const at = take("NOT");
    return at ? { kind: "unary", at, op: "NOT", arg: not() } : predicate();
  }
  const and = () => chain(not, ["AND"]);
  const expression = () => chain(and, ["OR"]);

  function projection() {
    const at = peek();
    if (take("*")) return { star: true, at, table: null };
    if (at.kind === "id" && tokens[pos + 1]?.kind === "." && tokens[pos + 2]?.kind === "*") {
      pos += 3;
      return { star: true, at, table: at.value };
    }
    const expr = expression();
    const spelling = sql.slice(at.start, tokens[pos - 1].end);
    const alias = take("AS") ? expect("id").value : null;
    return { expr, at, name: alias ?? (expr.kind === "column" ? expr.name : spelling) };
  }

  function source() {
    const at = expect("id");
    const alias = take("AS") ? expect("id") : take("id");
    return { at, name: at.value, alias: alias?.value ?? at.value };
  }

  function count(kind) {
    if (!take(kind)) return null;
    const n = expect("number");
    if (!Number.isSafeInteger(n.value) || n.value < 0) throw new SqlError(n, kind + " expects a non-negative integer");
    return n.value;
  }

  expect("SELECT");
  const distinct = !!take("DISTINCT");
  const select = list(projection);
  expect("FROM");
  const from = source(), joins = [];
  while (["JOIN", "INNER", "LEFT"].includes(peek().kind)) {
    const outer = !!take("LEFT");
    if (outer) take("OUTER");
    else take("INNER");
    expect("JOIN");
    const table = source();
    expect("ON");
    joins.push({ table, outer, on: expression() });
  }
  const where = take("WHERE") ? expression() : null;
  let group = [];
  if (take("GROUP")) { expect("BY"); group = list(expression); }
  const having = take("HAVING") ? expression() : null;
  let order = [];
  if (take("ORDER")) {
    expect("BY");
    order = list(() => {
      const expr = expression();
      const desc = !!take("DESC");
      if (!desc) take("ASC");
      return { expr, desc };
    });
  }
  const limit = count("LIMIT"), offset = count("OFFSET") ?? 0;
  take(";");
  expect("EOF");
  return { select, distinct, from, joins, where, group, having, order, limit, offset };
}
