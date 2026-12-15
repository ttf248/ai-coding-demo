// Mini relational SQL engine: hand-written lexer, recursive-descent parser,
// AST, and in-memory evaluator (ESM, zero dependencies).

export class SqlError extends Error {
  constructor(message, line, column) {
    super(`SQL error at line ${line}, column ${column}: ${message}`);
    this.name = "SqlError";
    this.line = line;
    this.column = column;
  }
}

const KEYWORDS = new Set([
  "SELECT", "DISTINCT", "FROM", "WHERE", "AS", "INNER", "LEFT", "RIGHT",
  "FULL", "OUTER", "JOIN", "ON", "GROUP", "BY", "HAVING", "ORDER", "ASC",
  "DESC", "LIMIT", "OFFSET", "AND", "OR", "NOT", "IS", "NULL", "IN",
  "LIKE", "TRUE", "FALSE",
]);
const AGGREGATES = new Set(["COUNT", "SUM", "AVG", "MIN", "MAX"]);

function isIdentStart(ch) {
  return /[A-Za-z_$\u0080-￿]/.test(ch);
}
function isIdentPart(ch) {
  return /[A-Za-z0-9_$\u0080-￿]/.test(ch);
}

function tokenize(sql) {
  const tokens = [];
  let i = 0;
  let line = 1;
  let column = 1;
  const len = sql.length;
  const advance = (count = 1) => {
    for (let k = 0; k < count && i < len; k++) {
      if (sql[i] === "\n") {
        line += 1;
        column = 1;
      } else {
        column += 1;
      }
      i += 1;
    }
  };
  while (i < len) {
    const ch = sql[i];
    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
      advance();
      continue;
    }
    if (ch === "-" && sql[i + 1] === "-") {
      while (i < len && sql[i] !== "\n") advance();
      continue;
    }
    const loc = { line, column };
    if (ch === "'") {
      advance();
      let value = "";
      let closed = false;
      while (i < len) {
        if (sql[i] === "'") {
          if (sql[i + 1] === "'") {
            value += "'";
            advance(2);
          } else {
            advance();
            closed = true;
            break;
          }
        } else {
          value += sql[i];
          advance();
        }
      }
      if (!closed) throw new SqlError("Unterminated string literal", loc.line, loc.column);
      tokens.push({ type: "string", value, ...loc });
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(sql[i + 1] || ""))) {
      let raw = "";
      while (i < len && /[0-9]/.test(sql[i])) {
        raw += sql[i];
        advance();
      }
      if (sql[i] === "." && /[0-9]/.test(sql[i + 1] || "")) {
        raw += ".";
        advance();
        while (i < len && /[0-9]/.test(sql[i])) {
          raw += sql[i];
          advance();
        }
      }
      tokens.push({ type: "number", value: Number(raw), raw, ...loc });
      continue;
    }
    if (isIdentStart(ch)) {
      let value = "";
      while (i < len && isIdentPart(sql[i])) {
        value += sql[i];
        advance();
      }
      tokens.push({ type: "word", value, upper: value.toUpperCase(), ...loc });
      continue;
    }
    const two = sql.slice(i, i + 2);
    if (["!=", "<>", "<=", ">="].includes(two)) {
      tokens.push({ type: "symbol", value: two, ...loc });
      advance(2);
      continue;
    }
    if ("=<>+-*/(),.;".includes(ch)) {
      tokens.push({ type: "symbol", value: ch, ...loc });
      advance();
      continue;
    }
    throw new SqlError(`Unexpected character "${ch}"`, loc.line, loc.column);
  }
  tokens.push({ type: "eof", value: "", line, column });
  return tokens;
}

class Parser {
  constructor(tokens) {
    this.tokens = tokens;
    this.pos = 0;
  }
  peek(offset = 0) {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)];
  }
  next() {
    return this.tokens[this.pos++];
  }
  isKw(kw, offset = 0) {
    const t = this.peek(offset);
    return t.type === "word" && t.upper === kw;
  }
  matchKw(kw) {
    if (this.isKw(kw)) {
      this.pos++;
      return true;
    }
    return false;
  }
  expectKw(kw) {
    if (!this.matchKw(kw)) {
      const t = this.peek();
      throw new SqlError(`Expected keyword ${kw} but found "${t.value || "end of input"}"`, t.line, t.column);
    }
  }
  expectSymbol(sym) {
    const t = this.peek();
    if (t.type !== "symbol" || t.value !== sym) {
      throw new SqlError(`Expected "${sym}" but found "${t.value || "end of input"}"`, t.line, t.column);
    }
    this.pos++;
    return t;
  }
  matchSymbol(sym) {
    const t = this.peek();
    if (t.type === "symbol" && t.value === sym) {
      this.pos++;
      return true;
    }
    return false;
  }
  expectIdent(context = "identifier") {
    const t = this.peek();
    if (t.type !== "word") {
      throw new SqlError(`Expected ${context} but found "${t.value || "end of input"}"`, t.line, t.column);
    }
    this.pos++;
    return t;
  }

  parseQuery() {
    this.expectKw("SELECT");
    const distinct = this.matchKw("DISTINCT");
    const items = this.parseSelectList();
    this.expectKw("FROM");
    const from = this.parseTableRef();
    const joins = [];
    while (true) {
      let type = null;
      if (this.matchKw("INNER")) {
        this.expectKw("JOIN");
        type = "inner";
      } else if (this.matchKw("LEFT")) {
        this.matchKw("OUTER");
        this.expectKw("JOIN");
        type = "left";
      } else if (this.matchKw("JOIN")) {
        type = "inner";
      } else {
        break;
      }
      const table = this.parseTableRef();
      this.expectKw("ON");
      const on = this.parseExpr();
      joins.push({ type, table, on });
    }
    const where = this.matchKw("WHERE") ? this.parseExpr() : null;
    let groupBy = [];
    if (this.matchKw("GROUP")) {
      this.expectKw("BY");
      groupBy = this.parseExprList();
    }
    const having = this.matchKw("HAVING") ? this.parseExpr() : null;
    const orderBy = [];
    if (this.matchKw("ORDER")) {
      this.expectKw("BY");
      do {
        const expr = this.parseExpr();
        let direction = "ASC";
        if (this.matchKw("ASC")) direction = "ASC";
        else if (this.matchKw("DESC")) direction = "DESC";
        orderBy.push({ expr, direction });
      } while (this.matchSymbol(","));
    }
    let limit = null;
    let offset = null;
    if (this.matchKw("LIMIT")) limit = this.parseNonNegativeInt("LIMIT");
    if (this.matchKw("OFFSET")) offset = this.parseNonNegativeInt("OFFSET");
    this.matchSymbol(";");
    const t = this.peek();
    if (t.type !== "eof") {
      throw new SqlError(`Unexpected token "${t.value}"`, t.line, t.column);
    }
    return { kind: "select", distinct, items, from, joins, where, groupBy, having, orderBy, limit, offset };
  }

  parseNonNegativeInt(clause) {
    const t = this.peek();
    if (t.type !== "number" || !Number.isInteger(t.value) || t.value < 0) {
      throw new SqlError(`${clause} expects a non-negative integer`, t.line, t.column);
    }
    this.pos++;
    return t.value;
  }

  parseTableRef() {
    const nameTok = this.peek();
    if (nameTok.type !== "word" || KEYWORDS.has(nameTok.upper)) {
      throw new SqlError(`Expected table name but found "${nameTok.value || "end of input"}"`, nameTok.line, nameTok.column);
    }
    this.pos++;
    let alias = nameTok.value;
    if (this.matchKw("AS")) {
      alias = this.expectIdent("table alias").value;
    } else {
      const t = this.peek();
      if (t.type === "word" && !KEYWORDS.has(t.upper)) {
        alias = t.value;
        this.pos++;
      }
    }
    return {
      name: nameTok.value,
      alias,
      loc: { line: nameTok.line, column: nameTok.column },
    };
  }

  parseSelectList() {
    const items = [];
    do {
      items.push(this.parseSelectItem());
    } while (this.matchSymbol(","));
    return items;
  }

  parseSelectItem() {
    if (this.matchSymbol("*")) {
      return { star: true, loc: { ...this.tokens[this.pos - 1] } };
    }
    const expr = this.parseExpr();
    let alias = null;
    if (this.matchKw("AS")) {
      alias = this.expectIdent("column alias").value;
    } else {
      const t = this.peek();
      if (t.type === "word" && !KEYWORDS.has(t.upper)) {
        alias = t.value;
        this.pos++;
      }
    }
    return { star: false, expr, alias };
  }

  parseExprList() {
    const list = [this.parseExpr()];
    while (this.matchSymbol(",")) list.push(this.parseExpr());
    return list;
  }

  parseExpr() {
    return this.parseOr();
  }
  parseOr() {
    let left = this.parseAnd();
    while (this.matchKw("OR")) {
      const right = this.parseAnd();
      left = { kind: "binary", op: "OR", left, right, loc: left.loc };
    }
    return left;
  }
  parseAnd() {
    let left = this.parseNot();
    while (this.matchKw("AND")) {
      const right = this.parseNot();
      left = { kind: "binary", op: "AND", left, right, loc: left.loc };
    }
    return left;
  }
  parseNot() {
    if (this.isKw("NOT")) {
      const tok = this.next();
      const expr = this.parseNot();
      return { kind: "unary", op: "NOT", expr, loc: { line: tok.line, column: tok.column } };
    }
    return this.parseComparison();
  }
  parseComparison() {
    let left = this.parseAdditive();
    if (this.matchKw("IS")) {
      const negated = this.matchKw("NOT");
      this.expectKw("NULL");
      return { kind: "isNull", negated, expr: left, loc: left.loc };
    }
    if (this.isKw("NOT") && (this.isKw("IN", 1) || this.isKw("LIKE", 1))) {
      this.next();
      if (this.matchKw("IN")) return this.parseIn(left, true);
      this.expectKw("LIKE");
      const right = this.parseAdditive();
      return { kind: "like", negated: true, left, right, loc: left.loc };
    }
    if (this.matchKw("IN")) return this.parseIn(left, false);
    if (this.matchKw("LIKE")) {
      const right = this.parseAdditive();
      return { kind: "like", negated: false, left, right, loc: left.loc };
    }
    const t = this.peek();
    if (t.type === "symbol" && ["=", "!=", "<>", "<", "<=", ">", ">="].includes(t.value)) {
      this.pos++;
      const right = this.parseAdditive();
      return {
        kind: "binary",
        op: t.value === "<>" ? "!=" : t.value,
        left,
        right,
        loc: left.loc,
      };
    }
    return left;
  }
  parseIn(left, negated) {
    this.expectSymbol("(");
    const list = this.parseExprList();
    this.expectSymbol(")");
    return { kind: "in", negated, left, list, loc: left.loc };
  }
  parseAdditive() {
    let left = this.parseMultiplicative();
    while (true) {
      const t = this.peek();
      if (t.type === "symbol" && (t.value === "+" || t.value === "-")) {
        this.pos++;
        const right = this.parseMultiplicative();
        left = { kind: "binary", op: t.value, left, right, loc: left.loc };
      } else break;
    }
    return left;
  }
  parseMultiplicative() {
    let left = this.parseUnary();
    while (true) {
      const t = this.peek();
      if (t.type === "symbol" && (t.value === "*" || t.value === "/")) {
        this.pos++;
        const right = this.parseUnary();
        left = { kind: "binary", op: t.value, left, right, loc: left.loc };
      } else break;
    }
    return left;
  }
  parseUnary() {
    const t = this.peek();
    if (t.type === "symbol" && (t.value === "-" || t.value === "+")) {
      this.pos++;
      const expr = this.parseUnary();
      return { kind: "unary", op: t.value === "-" ? "NEG" : "POS", expr, loc: { line: t.line, column: t.column } };
    }
    return this.parsePrimary();
  }
  parsePrimary() {
    const t = this.peek();
    if (t.type === "symbol" && t.value === "(") {
      this.pos++;
      const expr = this.parseExpr();
      this.expectSymbol(")");
      return expr;
    }
    if (t.type === "number") {
      this.pos++;
      return { kind: "literal", value: t.value, loc: { line: t.line, column: t.column } };
    }
    if (t.type === "string") {
      this.pos++;
      return { kind: "literal", value: t.value, loc: { line: t.line, column: t.column } };
    }
    if (t.type === "word") {
      if (t.upper === "NULL") {
        this.pos++;
        return { kind: "literal", value: null, loc: { line: t.line, column: t.column } };
      }
      if (t.upper === "TRUE" || t.upper === "FALSE") {
        this.pos++;
        return { kind: "literal", value: t.upper === "TRUE", loc: { line: t.line, column: t.column } };
      }
      if (KEYWORDS.has(t.upper)) {
        throw new SqlError(`Unexpected keyword ${t.upper}`, t.line, t.column);
      }
      this.pos++;
      const next = this.peek();
      if (next.type === "symbol" && next.value === "(") {
        this.pos++;
        let star = false;
        let args = [];
        if (this.matchSymbol("*")) {
          star = true;
        } else if (!(this.peek().type === "symbol" && this.peek().value === ")")) {
          args = this.parseExprList();
        }
        this.expectSymbol(")");
        return {
          kind: "call",
          name: t.value,
          upper: t.upper,
          star,
          args,
          loc: { line: t.line, column: t.column },
        };
      }
      if (next.type === "symbol" && next.value === ".") {
        this.pos++;
        const col = this.expectIdent("column name");
        return {
          kind: "column",
          table: t.value,
          name: col.value,
          loc: { line: t.line, column: t.column },
        };
      }
      return {
        kind: "column",
        table: null,
        name: t.value,
        loc: { line: t.line, column: t.column },
      };
    }
    throw new SqlError(`Unexpected token "${t.value || "end of input"}"`, t.line, t.column);
  }
}

function hasAggregate(node) {
  if (!node || typeof node !== "object") return false;
  if (node.kind === "call" && AGGREGATES.has(node.upper)) return true;
  if (node.kind === "call") return node.args.some(hasAggregate);
  if (node.kind === "binary" || node.kind === "like")
    return hasAggregate(node.left) || hasAggregate(node.right);
  if (node.kind === "unary" || node.kind === "isNull") return hasAggregate(node.expr);
  if (node.kind === "in") return hasAggregate(node.left) || node.list.some(hasAggregate);
  return false;
}

function formatExpr(node) {
  if (!node) return "";
  switch (node.kind) {
    case "literal":
      return typeof node.value === "string" ? `'${node.value.replaceAll("'", "''")}'` : String(node.value);
    case "column":
      return node.table ? `${node.table}.${node.name}` : node.name;
    case "call":
      return `${node.name}(${node.star ? "*" : node.args.map(formatExpr).join(", ")})`;
    case "unary":
      return node.op === "NOT" ? `NOT ${formatExpr(node.expr)}` : `${node.op === "NEG" ? "-" : "+"}${formatExpr(node.expr)}`;
    case "isNull":
      return `${formatExpr(node.expr)} IS ${node.negated ? "NOT " : ""}NULL`;
    case "in":
      return `${formatExpr(node.left)} ${node.negated ? "NOT " : ""}IN (${node.list.map(formatExpr).join(", ")})`;
    case "like":
      return `${formatExpr(node.left)} ${node.negated ? "NOT " : ""}LIKE ${formatExpr(node.right)}`;
    case "binary":
      return `${formatExpr(node.left)} ${node.op} ${formatExpr(node.right)}`;
    default:
      return "";
  }
}

const isNullish = (v) => v === null || v === undefined;
const truthy = (v) => v === true;
function triple(v) {
  if (isNullish(v)) return null;
  return Boolean(v);
}
function findKey(obj, name) {
  if (!obj) return null;
  if (Object.prototype.hasOwnProperty.call(obj, name)) return name;
  const lower = name.toLowerCase();
  for (const k of Object.keys(obj)) {
    if (k.toLowerCase() === lower) return k;
  }
  return null;
}
function findColumn(columns, name) {
  const lower = name.toLowerCase();
  return columns.find((c) => c.toLowerCase() === lower) || null;
}
function getColValue(row, columnName) {
  if (!row) return null;
  const key = findKey(row, columnName);
  if (key === null) return null;
  const v = row[key];
  return v === undefined ? null : v;
}

function makeError(message, loc) {
  return new SqlError(message, loc?.line || 1, loc?.column || 1);
}

function resolveColumn(env, tableName, colName, loc) {
  if (tableName) {
    const source = env.sources.find(
      (s) => s.alias.toLowerCase() === tableName.toLowerCase(),
    );
    if (!source) throw makeError(`Unknown table or alias "${tableName}"`, loc);
    if (!findColumn(source.columns, colName))
      throw makeError(`Unknown column "${tableName}.${colName}"`, loc);
    return getColValue(source.row, colName);
  }
  for (const source of env.sources) {
    if (findColumn(source.columns, colName)) return getColValue(source.row, colName);
  }
  throw makeError(`Unknown column "${colName}"`, loc);
}

function sqlLike(value, pattern) {
  let regex = "^";
  for (const ch of String(pattern)) {
    if (ch === "%") regex += "[\\s\\S]*";
    else if (ch === "_") regex += "[\\s\\S]";
    else regex += ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  regex += "$";
  return new RegExp(regex, "u").test(String(value));
}

function compareValues(a, b) {
  if (a === b) return 0;
  if (typeof a === "number" && typeof b === "number") return a < b ? -1 : a > b ? 1 : 0;
  const sa = String(a);
  const sb = String(b);
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}

function evalAggregate(node, env) {
  if (!env.groupRows) throw makeError(`Aggregate ${node.upper} is not allowed in this context`, node.loc);
  const rows = env.groupRows;
  if (node.star) {
    if (node.upper !== "COUNT") throw makeError(`${node.upper}(*) is not supported`, node.loc);
    return rows.length;
  }
  if (node.args.length !== 1) throw makeError(`${node.upper} expects one argument`, node.loc);
  const expr = node.args[0];
  const values = [];
  for (const rowEnv of rows) {
    const v = evalExpr(expr, rowEnv);
    if (!isNullish(v)) values.push(v);
  }
  switch (node.upper) {
    case "COUNT":
      return values.length;
    case "SUM": {
      if (values.length === 0) return null;
      return values.reduce((sum, v) => sum + Number(v), 0);
    }
    case "AVG": {
      if (values.length === 0) return null;
      return values.reduce((sum, v) => sum + Number(v), 0) / values.length;
    }
    case "MIN": {
      if (values.length === 0) return null;
      return values.reduce((m, v) => (compareValues(v, m) < 0 ? v : m));
    }
    case "MAX": {
      if (values.length === 0) return null;
      return values.reduce((m, v) => (compareValues(v, m) > 0 ? v : m));
    }
    default:
      throw makeError(`Unknown aggregate function "${node.name}"`, node.loc);
  }
}

function evalExpr(node, env) {
  switch (node.kind) {
    case "literal":
      return node.value;
    case "column":
      return resolveColumn(env, node.table, node.name, node.loc);
    case "call": {
      if (AGGREGATES.has(node.upper)) return evalAggregate(node, env);
      throw makeError(`Unknown function "${node.name}"`, node.loc);
    }
    case "unary": {
      const v = evalExpr(node.expr, env);
      if (isNullish(v)) return null;
      if (node.op === "NOT") return !truthy(v);
      if (node.op === "NEG") return -v;
      return +v;
    }
    case "isNull": {
      const v = evalExpr(node.expr, env);
      const result = isNullish(v);
      return node.negated ? !result : result;
    }
    case "in": {
      const left = evalExpr(node.left, env);
      if (isNullish(left)) return null;
      let sawNull = false;
      let matched = false;
      for (const item of node.list) {
        const v = evalExpr(item, env);
        if (isNullish(v)) {
          sawNull = true;
        } else if (left === v) {
          matched = true;
          break;
        }
      }
      let result;
      if (matched) result = true;
      else if (sawNull) result = null;
      else result = false;
      if (node.negated && result !== null) result = !result;
      return result;
    }
    case "like": {
      const left = evalExpr(node.left, env);
      const right = evalExpr(node.right, env);
      if (isNullish(left) || isNullish(right)) return null;
      const result = sqlLike(left, right);
      return node.negated ? !result : result;
    }
    case "binary": {
      if (node.op === "AND") {
        const a = triple(evalExpr(node.left, env));
        const b = triple(evalExpr(node.right, env));
        if (a === false || b === false) return false;
        if (a === null || b === null) return null;
        return true;
      }
      if (node.op === "OR") {
        const a = triple(evalExpr(node.left, env));
        const b = triple(evalExpr(node.right, env));
        if (a === true || b === true) return true;
        if (a === null || b === null) return null;
        return false;
      }
      const a = evalExpr(node.left, env);
      const b = evalExpr(node.right, env);
      if (isNullish(a) || isNullish(b)) return null;
      switch (node.op) {
        case "+":
          return a + b;
        case "-":
          return a - b;
        case "*":
          return a * b;
        case "/":
          return b === 0 ? null : a / b;
        case "=":
          return a === b;
        case "!=":
          return a !== b;
        case "<":
          return a < b;
        case "<=":
          return a <= b;
        case ">":
          return a > b;
        case ">=":
          return a >= b;
        default:
          throw makeError(`Unsupported operator ${node.op}`, node.loc);
      }
    }
    default:
      throw makeError(`Cannot evaluate expression kind "${node.kind}"`, node.loc);
  }
}

function stableKey(values) {
  return JSON.stringify(
    values.map((v) => {
      if (isNullish(v)) return ["n"];
      if (typeof v === "number" && Number.isNaN(v)) return ["nan"];
      return [typeof v, v];
    }),
  );
}

function resolveTable(tables, name, loc) {
  const key = Object.keys(tables).find(
    (k) => k.toLowerCase() === name.toLowerCase(),
  );
  if (!key || !Array.isArray(tables[key])) {
    throw makeError(`Unknown table "${name}"`, loc);
  }
  const rows = tables[key];
  const columns = [];
  const seen = new Set();
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    for (const col of Object.keys(row)) {
      if (!seen.has(col)) {
        seen.add(col);
        columns.push(col);
      }
    }
  }
  return { rows, columns, alias: name };
}

export function executeSQL(sql, tables = {}) {
  if (typeof sql !== "string") throw new SqlError("SQL must be a string", 1, 1);
  const tokens = tokenize(sql);
  const query = new Parser(tokens).parseQuery();

  const base = resolveTable(tables, query.from.name, query.from.loc);
  const sourceSpecs = [
    { alias: query.from.alias, columns: base.columns },
  ];
  let rowEnvs = base.rows.map((row) => ({
    sources: [{ alias: query.from.alias, columns: base.columns, row }],
  }));

  for (const join of query.joins) {
    const right = resolveTable(tables, join.table.name, join.table.loc);
    const rightAlias = join.table.alias;
    sourceSpecs.push({ alias: rightAlias, columns: right.columns });
    const nextEnvs = [];
    for (const env of rowEnvs) {
      let matched = false;
      for (const rightRow of right.rows) {
        const combined = {
          sources: [
            ...env.sources,
            { alias: rightAlias, columns: right.columns, row: rightRow },
          ],
        };
        if (truthy(evalExpr(join.on, combined))) {
          nextEnvs.push(combined);
          matched = true;
        }
      }
      if (!matched && join.type === "left") {
        nextEnvs.push({
          sources: [
            ...env.sources,
            { alias: rightAlias, columns: right.columns, row: null },
          ],
        });
      }
    }
    rowEnvs = nextEnvs;
  }

  if (query.where) {
    rowEnvs = rowEnvs.filter((env) => truthy(evalExpr(query.where, env)));
  }

  // Expand SELECT items (including *) into concrete output column descriptions.
  const outputSpecs = [];
  for (const item of query.items) {
    if (item.star) {
      for (const source of sourceSpecs) {
        for (const col of source.columns) {
          outputSpecs.push({ key: col, star: true, sourceAlias: source.alias, column: col });
        }
      }
    } else {
      const key =
        item.alias ||
        (item.expr.kind === "column" ? item.expr.name : formatExpr(item.expr));
      outputSpecs.push({ key, star: false, expr: item.expr });
    }
  }
  const columns = outputSpecs.map((s) => s.key);

  const groupedMode =
    query.groupBy.length > 0 ||
    query.items.some((i) => !i.star && hasAggregate(i.expr)) ||
    hasAggregate(query.having) ||
    query.orderBy.some((o) => hasAggregate(o.expr));

  const emptyEnv = {
    sources: sourceSpecs.map((s) => ({
      alias: s.alias,
      columns: s.columns,
      row: null,
    })),
  };

  let contexts;
  if (query.groupBy.length > 0) {
    const map = new Map();
    for (const env of rowEnvs) {
      const keyValues = query.groupBy.map((expr) => evalExpr(expr, env));
      const key = stableKey(keyValues);
      if (!map.has(key)) map.set(key, { env, rows: [] });
      map.get(key).rows.push(env);
    }
    contexts = [...map.values()];
  } else if (groupedMode) {
    contexts = [{ env: rowEnvs[0] || emptyEnv, rows: rowEnvs }];
  } else {
    contexts = rowEnvs.map((env) => ({ env, rows: null }));
  }

  const entries = [];
  for (const ctx of contexts) {
    const evalEnv = ctx.rows ? { ...ctx.env, groupRows: ctx.rows } : ctx.env;
    if (query.having && !truthy(evalExpr(query.having, evalEnv))) continue;
    const projected = {};
    for (const spec of outputSpecs) {
      if (spec.star) {
        const source = evalEnv.sources.find((s) => s.alias === spec.sourceAlias);
        projected[spec.key] = getColValue(source?.row, spec.column);
        if (Object.prototype.hasOwnProperty.call(projected, spec.key) && spec.star) {
          // Keys from multiple tables can collide; keep the first non-undefined
          // value only when it existed already.
        }
      } else {
        projected[spec.key] = evalExpr(spec.expr, evalEnv);
      }
    }
    entries.push({ projected, env: evalEnv });
  }

  let finalEntries = entries;
  if (query.distinct) {
    const seen = new Set();
    finalEntries = [];
    for (const entry of entries) {
      const key = stableKey(columns.map((c) => entry.projected[c]));
      if (!seen.has(key)) {
        seen.add(key);
        finalEntries.push(entry);
      }
    }
  }

  if (query.orderBy.length > 0) {
    const keyFor = (entry, spec) => {
      if (spec.expr.kind === "column" && !spec.expr.table) {
        const projectedKey = findKey(entry.projected, spec.expr.name);
        if (projectedKey !== null) return entry.projected[projectedKey];
      }
      return evalExpr(spec.expr, entry.env);
    };
    finalEntries.sort((a, b) => {
      for (const spec of query.orderBy) {
        const av = keyFor(a, spec);
        const bv = keyFor(b, spec);
        const an = isNullish(av);
        const bn = isNullish(bv);
        let cmp;
        if (an && bn) cmp = 0;
        else if (an) cmp = 1;
        else if (bn) cmp = -1;
        else cmp = compareValues(av, bv);
        if (cmp !== 0) return spec.direction === "DESC" ? -cmp : cmp;
      }
      return 0;
    });
  }

  const offset = query.offset ?? 0;
  const limited =
    query.limit === null
      ? finalEntries.slice(offset)
      : finalEntries.slice(offset, offset + query.limit);

  return { columns, rows: limited.map((e) => e.projected) };
}
