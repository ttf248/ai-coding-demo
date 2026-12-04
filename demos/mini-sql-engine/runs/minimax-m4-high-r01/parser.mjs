// 手写递归下降语法分析器：记号流 -> AST。
import { tokenize, SqlError } from "./lexer.mjs";

const COMPARISONS = new Set(["=", "!=", "<>", "<", "<=", ">", ">="]);

export function parse(sql) {
  const tokens = tokenize(sql);
  let pos = 0;

  const peek = (k = 0) => tokens[Math.min(pos + k, tokens.length - 1)];
  const isKw = (kw, k = 0) => peek(k).type === "keyword" && peek(k).upper === kw;
  const isPunct = (value, k = 0) => peek(k).type === "punct" && peek(k).value === value;
  const next = () => tokens[pos++];
  const describe = (t) =>
    t.type === "eof" ? "输入结尾" : t.type === "string" ? `字符串 '${t.value}'` : `"${t.value}"`;
  const fail = (t, message) => {
    throw new SqlError(`语法错误：${message}，实际为 ${describe(t)}`, t.line, t.column);
  };
  const expectKw = (kw) => {
    const t = peek();
    if (!isKw(kw)) fail(t, `此处应为 ${kw}`);
    return next();
  };
  const expectPunct = (value) => {
    const t = peek();
    if (!isPunct(value)) fail(t, `此处应为 "${value}"`);
    return next();
  };
  const matchPunct = (value) => {
    if (isPunct(value)) {
      next();
      return true;
    }
    return false;
  };
  const matchKw = (kw) => {
    if (isKw(kw)) {
      next();
      return true;
    }
    return false;
  };

  // ---- 表达式（优先级由低到高：OR < AND < NOT < 比较 < 加减 < 乘除 < 一元 < 原子）
  function parseExpr() {
    return parseOr();
  }
  function parseOr() {
    let left = parseAnd();
    while (isKw("OR")) {
      const op = next().upper;
      left = { type: "or", op, left, right: parseAnd() };
    }
    return left;
  }
  function parseAnd() {
    let left = parseNot();
    while (isKw("AND")) {
      const op = next().upper;
      left = { type: "and", op, left, right: parseNot() };
    }
    return left;
  }
  function parseNot() {
    if (isKw("NOT")) {
      next();
      return { type: "not", expr: parseNot() };
    }
    return parseComparison();
  }
  function parseComparison() {
    const left = parseAdditive();
    const t = peek();
    if (isKw("IS")) {
      next();
      const negated = matchKw("NOT");
      expectKw("NULL");
      return { type: "isNull", expr: left, negated };
    }
    const negated = isKw("NOT") && (isKw("IN", 1) || isKw("LIKE", 1));
    if (negated) next();
    if (isKw("IN")) {
      next();
      expectPunct("(");
      const list = [];
      if (!isPunct(")")) {
        do {
          list.push(parseExpr());
        } while (matchPunct(","));
      }
      expectPunct(")");
      return { type: "in", expr: left, list, negated };
    }
    if (isKw("LIKE")) {
      next();
      return { type: "like", expr: left, pattern: parseAdditive(), negated };
    }
    if (negated) fail(t, "NOT 之后应为 IN 或 LIKE");
    if (t.type === "punct" && COMPARISONS.has(t.value)) {
      next();
      return { type: "compare", op: t.value, left, right: parseAdditive() };
    }
    return left;
  }
  function parseAdditive() {
    let left = parseMultiplicative();
    while (isPunct("+") || isPunct("-")) {
      const op = next().value;
      left = { type: "binary", op, left, right: parseMultiplicative() };
    }
    return left;
  }
  function parseMultiplicative() {
    let left = parseUnary();
    while (isPunct("*") || isPunct("/")) {
      const op = next().value;
      left = { type: "binary", op, left, right: parseUnary() };
    }
    return left;
  }
  function parseUnary() {
    if (isPunct("-")) {
      next();
      return { type: "unary", op: "-", expr: parseUnary() };
    }
    if (isPunct("+")) {
      next();
      return parseUnary();
    }
    return parsePrimary();
  }
  function parsePrimary() {
    const t = peek();
    if (t.type === "number" || t.type === "string") {
      next();
      return { type: "literal", value: t.value };
    }
    if (isKw("NULL")) {
      next();
      return { type: "literal", value: null };
    }
    if (isKw("TRUE") || isKw("FALSE")) {
      next();
      return { type: "literal", value: t.upper === "TRUE" };
    }
    if (isPunct("(")) {
      next();
      const expr = parseExpr();
      expectPunct(")");
      return expr;
    }
    if (t.type === "ident") {
      next();
      if (isPunct("(")) {
        next();
        let star = false;
        const args = [];
        if (isPunct("*")) {
          next();
          star = true;
        } else if (!isPunct(")")) {
          do {
            args.push(parseExpr());
          } while (matchPunct(","));
        }
        expectPunct(")");
        return { type: "call", name: t.upper, args, star, line: t.line, column: t.column };
      }
      if (isPunct(".")) {
        next();
        const c = peek();
        if (c.type !== "ident" && c.type !== "keyword") fail(c, "此处应为列名");
        next();
        return { type: "column", table: t.value, name: c.value, line: t.line, column: t.column };
      }
      return { type: "column", table: null, name: t.value, line: t.line, column: t.column };
    }
    fail(t, "此处应为表达式");
  }

  // ---- 语句
  function parseTableRef() {
    const t = peek();
    if (t.type !== "ident") fail(t, "此处应为表名");
    next();
    let alias = null;
    if (matchKw("AS")) {
      const a = peek();
      if (a.type !== "ident") fail(a, "此处应为表别名");
      alias = next().value;
    } else if (peek().type === "ident") {
      alias = next().value;
    }
    return { table: t.value, alias, line: t.line, column: t.column };
  }
  function parseNonNegativeInt() {
    const t = peek();
    if (t.type !== "number" || !Number.isInteger(t.value) || t.value < 0) {
      fail(t, "此处应为非负整数");
    }
    return next().value;
  }
  function parseSelectItem() {
    if (isPunct("*")) {
      next();
      return { star: true, table: null };
    }
    if (peek().type === "ident" && isPunct(".", 1) && isPunct("*", 2)) {
      const t = next();
      next();
      next();
      return { star: true, table: t.value };
    }
    const expr = parseExpr();
    let alias = null;
    if (matchKw("AS")) {
      const a = peek();
      if (a.type !== "ident" && a.type !== "string") fail(a, "此处应为列别名");
      alias = next().value;
    } else if (peek().type === "ident") {
      alias = next().value;
    }
    return { star: false, expr, alias };
  }

  function parseSelect() {
    expectKw("SELECT");
    const distinct = matchKw("DISTINCT");
    matchKw("ALL");
    const items = [];
    do {
      items.push(parseSelectItem());
    } while (matchPunct(","));

    if (!isKw("FROM")) fail(peek(), "此处应为 FROM");
    next();
    const from = parseTableRef();
    const joins = [];
    for (;;) {
      if (matchPunct(",")) {
        joins.push({ type: "CROSS", ...parseTableRef(), on: null });
      } else if (isKw("INNER") || isKw("JOIN") || isKw("CROSS")) {
        next();
        expectKw("JOIN");
        const ref = parseTableRef();
        // INNER / CROSS JOIN 省略 ON 时视为笛卡尔积
        let on = null;
        if (matchKw("ON")) on = parseExpr();
        joins.push({ type: "INNER", ...ref, on });
      } else if (isKw("LEFT")) {
        next();
        matchKw("OUTER");
        expectKw("JOIN");
        const ref = parseTableRef();
        expectKw("ON");
        joins.push({ type: "LEFT", ...ref, on: parseExpr() });
      } else if (isKw("RIGHT") || isKw("FULL")) {
        fail(peek(), "不支持 RIGHT / FULL JOIN");
      } else {
        break;
      }
    }

    let where = null;
    if (matchKw("WHERE")) where = parseExpr();

    const groupBy = [];
    if (matchKw("GROUP")) {
      expectKw("BY");
      do {
        groupBy.push(parseExpr());
      } while (matchPunct(","));
    }
    let having = null;
    if (matchKw("HAVING")) having = parseExpr();

    const orderBy = [];
    if (matchKw("ORDER")) {
      expectKw("BY");
      do {
        const expr = parseExpr();
        let desc = false;
        if (matchKw("DESC")) desc = true;
        else matchKw("ASC");
        orderBy.push({ expr, desc });
      } while (matchPunct(","));
    }

    let limit = null;
    let offset = null;
    if (matchKw("LIMIT")) {
      limit = parseNonNegativeInt();
      if (matchPunct(",")) {
        offset = limit;
        limit = parseNonNegativeInt();
      }
    }
    if (matchKw("OFFSET")) offset = parseNonNegativeInt();

    matchPunct(";");
    const end = peek();
    if (end.type !== "eof") fail(end, "此处应为语句结尾");

    return { type: "select", distinct, items, from, joins, where, groupBy, having, orderBy, limit, offset };
  }

  return parseSelect();
}
