export function error({ line, column }, message) {
  throw Object.assign(
    Error(message + " at line " + line + ", column " + column),
    { line, column },
  );
}
function lex(sql) {
  const tokens = [];
  let line = 1,
    column = 1,
    offset = 0;
  const token =
    /\s+|--[^\r\n]*|'(?:''|[^'])*'|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|[\p{L}_][\p{L}\p{N}_$]*|<>|!=|>=|<=|[(),.;+*/=<>-]/uy;
  while (offset < sql.length) {
    token.lastIndex = offset;
    const match = token.exec(sql);
    if (!match)
      error(
        { line, column },
        sql[offset] === "'"
          ? "Unterminated string"
          : "Unexpected character " + sql[offset],
      );
    const raw = match[0];
    if (!/^(?:\s|--)/.test(raw)) {
      const kind = raw.startsWith("'")
        ? "string"
        : /^[\d.]/.test(raw) && raw !== "."
          ? "number"
          : /^[\p{L}_]/u.test(raw)
            ? "word"
            : "symbol";
      tokens.push({
        raw,
        kind,
        key: raw.toUpperCase(),
        line,
        column,
        start: offset,
      });
    }
    for (const c of raw.replace(/\r\n?/g, "\n")) {
      if (c === "\n") {
        line++;
        column = 1;
      } else column++;
    }
    offset += raw.length;
  }
  tokens.push({ line, column, raw: "end of query", key: "", start: offset });
  return tokens;
}
const clauses = new Set(
  "SELECT DISTINCT FROM AS INNER LEFT OUTER JOIN ON GROUP ORDER BY AND OR NOT WHERE HAVING LIMIT OFFSET ASC DESC IS LIKE IN".split(
    " ",
  ),
);
const levels = [
  ["OR"],
  ["AND"],
  ["=", "!=", "<>", "<", ">", "<=", ">=", "IS", "IN", "LIKE"],
  ["+", "-"],
  ["*", "/"],
];
export function parse(sql) {
  const tokens = lex(sql);
  let i = 0;
  const peek = () => tokens[i],
    next = () => tokens[i++],
    eat = (k) => peek().key === k && next();
  function need(k) {
    return eat(k) || error(peek(), "Expected " + k + ", got " + peek().raw);
  }
  const isName = () => peek().kind === "word" && !clauses.has(peek().key);
  function name() {
    return isName() ? next() : error(peek(), "Expected identifier");
  }
  function list(read) {
    const items = [read()];
    while (eat(",")) items.push(read());
    return items;
  }
  function primary() {
    const t = peek();
    if (eat("(")) {
      const value = expr();
      need(")");
      return value;
    }
    if (eat("+") || eat("-"))
      return { t, op: "unary" + t.key, args: [primary()] };
    if (
      t.kind === "string" ||
      t.kind === "number" ||
      ["NULL", "TRUE", "FALSE"].includes(t.key)
    ) {
      next();
      return {
        t,
        op: "literal",
        value:
          t.kind === "number"
            ? Number(t.raw)
            : t.kind === "string"
              ? t.raw.slice(1, -1).replaceAll("''", "'")
              : t.key === "NULL"
                ? null
                : t.key === "TRUE",
      };
    }
    name();
    if (eat("(")) {
      if (!["COUNT", "SUM", "AVG", "MIN", "MAX"].includes(t.key))
        error(t, "Unknown aggregate " + t.raw);
      const args = t.key === "COUNT" && eat("*") ? [] : [expr()];
      need(")");
      return { t, op: "aggregate", args };
    }
    const col = eat(".") ? eat("*") || name() : t;
    return {
      op: col.key === "*" ? "wild" : "col",
      t: col,
      source: col === t ? null : t,
    };
  }
  function expr(level = 0) {
    if (level === levels.length) return primary();
    const t = peek();
    if (level === 2 && eat("NOT")) return { t, op: "NOT", args: [expr(2)] };
    let left = expr(level + 1);
    while (
      levels[level].includes(peek().key) ||
      (level === 2 &&
        peek().key === "NOT" &&
        ["LIKE", "IN"].includes(tokens[i + 1]?.key))
    ) {
      const negate = eat("NOT"),
        opToken = next(),
        op = opToken.key;
      const args = [left];
      let invert = negate;
      if (op === "IS") {
        invert = eat("NOT");
        need("NULL");
      } else if (op === "IN") {
        need("(");
        args.push(...list(() => expr()));
        need(")");
      } else args.push(expr(level + 1));
      left = { t: opToken, op, args };
      if (invert) left = { t: invert, op: "NOT", args: [left] };
    }
    return left;
  }
  function table() {
    const t = name();
    const alias = eat("AS") || isName() ? name() : t;
    return { t, alias };
  }
  function number() {
    const t = peek();
    if (!/^\d+$/.test(t.raw) || !Number.isSafeInteger(+t.raw))
      error(t, "Expected nonnegative integer");
    return +next().raw;
  }
  need("SELECT");
  const distinct = !!eat("DISTINCT");
  const select = list(() => {
    const t = peek();
    const node = eat("*") ? { t, op: "wild" } : expr();
    const end = tokens[i - 1];
    const label = sql.slice(t.start, end.start + end.raw.length);
    const alias = eat("AS") ? name() : null;
    return {
      node,
      label: alias?.raw ?? (node.op === "col" ? node.t.raw : label),
    };
  });
  need("FROM");
  const sources = [table()];
  while (["LEFT", "INNER", "JOIN"].includes(peek().key)) {
    const left = !!eat("LEFT");
    if (left) eat("OUTER");
    else eat("INNER");
    need("JOIN");
    const s = table();
    need("ON");
    sources.push({ ...s, left, on: expr() });
  }
  const where = eat("WHERE") && expr();
  const group = eat("GROUP") && need("BY") ? list(() => expr()) : [];
  const having = eat("HAVING") && expr();
  const order =
    eat("ORDER") && need("BY")
      ? list(() => {
          const node = expr(),
            desc = !!eat("DESC");
          if (!desc) eat("ASC");
          return { node, desc };
        })
      : [];
  const limit = eat("LIMIT") ? number() : Infinity;
  const offset = eat("OFFSET") ? number() : 0;
  eat(";");
  if (peek().key) error(peek(), "Unexpected token " + peek().raw);
  return {
    select,
    sources,
    distinct,
    where,
    group,
    having,
    order,
    limit,
    offset,
  };
}
