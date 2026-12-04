import { SQLError } from "./errors.mjs";
import { tokenize } from "./lexer.mjs";

const COMPARISON_OPERATORS = new Set(["=", "!=", "<>", "<", "<=", ">", ">="]);
const AGGREGATE_NAMES = new Set(["COUNT", "SUM", "AVG", "MIN", "MAX"]);
const SCALAR_NAMES = new Set(["ABS", "ROUND", "UPPER", "LOWER", "LENGTH", "COALESCE", "IFNULL"]);

/**
 * 递归下降语法分析器。输入记号流，输出查询 AST。
 *
 * AST 节点类型：
 * - literal   { value, token }
 * - column    { qualifier|null, name, token }
 * - unary     { op: '-' | '+' | 'NOT', arg }
 * - binary    { op, left, right }        op ∈ AND OR + - * / % || = != < <= > >=
 * - is        { arg, negated, value }   IS [NOT] NULL | TRUE | FALSE
 * - in        { arg, negated, list }
 * - like      { arg, negated, pattern }
 * - between   { arg, negated, low, high }
 * - func      { name, args, star, distinct, token }
 */
class Parser {
  constructor(sql) {
    this.sql = sql;
    this.tokens = tokenize(sql);
    this.position = 0;
  }

  /* ---------- 记号辅助 ---------- */

  peek(offset = 0) {
    return this.tokens[Math.min(this.position + offset, this.tokens.length - 1)];
  }

  next() {
    const token = this.tokens[this.position];
    if (token.type !== "eof") this.position++;
    return token;
  }

  isKeyword(word, offset = 0) {
    const token = this.peek(offset);
    return token.type === "keyword" && token.upper === word;
  }

  isOperator(operator, offset = 0) {
    const token = this.peek(offset);
    return token.type === "operator" && token.value === operator;
  }

  acceptKeyword(word) {
    return this.isKeyword(word) ? this.next() : null;
  }

  acceptOperator(operator) {
    return this.isOperator(operator) ? this.next() : null;
  }

  expectKeyword(word) {
    const token = this.acceptKeyword(word);
    if (!token) this.fail(`Expected ${word} but found ${this.describe(this.peek())}`);
    return token;
  }

  expectOperator(operator) {
    const token = this.acceptOperator(operator);
    if (!token) this.fail(`Expected '${operator}' but found ${this.describe(this.peek())}`);
    return token;
  }

  describe(token) {
    return token.type === "eof" ? "end of input" : `'${token.raw}'`;
  }

  fail(message, token = this.peek()) {
    throw new SQLError(message, token.line, token.column);
  }

  /* ---------- 语句 ---------- */

  parseQuery() {
    const select = this.parseSelect();

    let from = null;
    if (this.acceptKeyword("FROM")) from = this.parseFrom();

    let where = null;
    if (this.acceptKeyword("WHERE")) where = this.parseExpression();

    let groupBy = [];
    if (this.acceptKeyword("GROUP")) {
      this.expectKeyword("BY");
      do {
        groupBy.push(this.parseExpression());
      } while (this.acceptOperator(","));
    }

    let having = null;
    if (this.acceptKeyword("HAVING")) having = this.parseExpression();

    let orderBy = [];
    if (this.acceptKeyword("ORDER")) {
      this.expectKeyword("BY");
      do {
        orderBy.push(this.parseOrderItem());
      } while (this.acceptOperator(","));
    }

    let limit = null;
    let offset = null;
    for (;;) {
      if (this.isKeyword("LIMIT")) {
        if (limit !== null) this.fail("Duplicate LIMIT clause");
        this.next();
        limit = this.parseNonNegativeInteger("LIMIT");
        // MySQL 风格的 LIMIT offset, count：第一个数字是偏移量。
        if (this.acceptOperator(",")) {
          if (offset !== null) this.fail("Duplicate OFFSET clause");
          offset = limit;
          limit = this.parseNonNegativeInteger("LIMIT");
        }
      } else if (this.isKeyword("OFFSET")) {
        if (offset !== null) this.fail("Duplicate OFFSET clause");
        this.next();
        offset = this.parseNonNegativeInteger("OFFSET");
      } else {
        break;
      }
    }

    this.acceptOperator(";");
    if (this.peek().type !== "eof") {
      this.fail(`Unexpected ${this.describe(this.peek())} after end of query`);
    }

    return { select, from, where, groupBy, having, orderBy, limit, offset };
  }

  parseSelect() {
    this.expectKeyword("SELECT");
    const distinct = Boolean(this.acceptKeyword("DISTINCT"));
    this.acceptKeyword("ALL");
    const items = [];
    do {
      items.push(this.parseSelectItem());
    } while (this.acceptOperator(","));
    return { distinct, items };
  }

  parseSelectItem() {
    const start = this.peek();
    if (this.isOperator("*")) {
      this.next();
      return { star: true, qualifier: null, expr: null, alias: null, token: start };
    }
    // t.*
    if (this.peek().type === "identifier" && this.isOperator(".", 1) && this.isOperator("*", 2)) {
      const qualifier = this.next();
      this.next();
      this.next();
      return { star: true, qualifier: qualifier.value, expr: null, alias: null, token: qualifier };
    }
    const expr = this.parseExpression();
    let alias = null;
    if (this.acceptKeyword("AS")) {
      alias = this.parseAliasName();
    } else if (this.peek().type === "identifier") {
      alias = this.next().value;
    }
    return { star: false, qualifier: null, expr, alias };
  }

  parseAliasName() {
    const token = this.peek();
    if (token.type === "identifier") {
      this.next();
      return token.value;
    }
    if (token.type === "string") {
      this.next();
      return token.value;
    }
    this.fail(`Expected alias but found ${this.describe(token)}`, token);
  }

  parseFrom() {
    const base = this.parseTableReference();
    const joins = [];
    for (;;) {
      if (this.acceptOperator(",")) {
        joins.push({ type: "CROSS", table: this.parseTableReference(), on: null });
        continue;
      }
      let type = null;
      if (this.isKeyword("JOIN")) {
        this.next();
        type = "INNER";
      } else if (this.isKeyword("INNER")) {
        this.next();
        this.expectKeyword("JOIN");
        type = "INNER";
      } else if (this.isKeyword("LEFT")) {
        this.next();
        this.acceptKeyword("OUTER");
        this.expectKeyword("JOIN");
        type = "LEFT";
      } else if (this.isKeyword("RIGHT")) {
        this.next();
        this.acceptKeyword("OUTER");
        this.expectKeyword("JOIN");
        type = "RIGHT";
      } else if (this.isKeyword("FULL")) {
        this.next();
        this.acceptKeyword("OUTER");
        this.expectKeyword("JOIN");
        type = "FULL";
      } else if (this.isKeyword("CROSS")) {
        this.next();
        this.expectKeyword("JOIN");
        type = "CROSS";
      } else {
        break;
      }
      const table = this.parseTableReference();
      let on = null;
      if (this.acceptKeyword("ON")) {
        on = this.parseExpression();
      } else if (type !== "CROSS") {
        this.fail(`Expected ON after ${type} JOIN but found ${this.describe(this.peek())}`);
      }
      joins.push({ type, table, on });
    }
    return { base, joins };
  }

  parseTableReference() {
    const token = this.peek();
    if (token.type !== "identifier") {
      this.fail(`Expected table name but found ${this.describe(token)}`, token);
    }
    this.next();
    if (this.isOperator("(")) this.fail("Subqueries are not supported", this.peek());
    if (this.isOperator(".")) this.fail("Schema-qualified table names are not supported", this.peek());

    let alias = null;
    if (this.acceptKeyword("AS")) {
      alias = this.parseAliasName();
    } else if (this.peek().type === "identifier") {
      alias = this.next().value;
    }
    return { name: token.value, alias, token };
  }

  parseOrderItem() {
    const expr = this.parseExpression();
    let descending = false;
    if (this.acceptKeyword("DESC")) descending = true;
    else this.acceptKeyword("ASC");

    let nullsFirst = null;
    if (this.acceptKeyword("NULLS")) {
      const token = this.peek();
      if (token.type === "identifier" && token.upper === "FIRST") {
        this.next();
        nullsFirst = true;
      } else if (token.type === "identifier" && token.upper === "LAST") {
        this.next();
        nullsFirst = false;
      } else {
        this.fail(`Expected FIRST or LAST after NULLS but found ${this.describe(token)}`, token);
      }
    }
    return { expr, descending, nullsFirst };
  }

  parseNonNegativeInteger(clause) {
    const token = this.peek();
    if (token.type !== "number" || !Number.isInteger(token.value) || token.value < 0) {
      this.fail(`${clause} expects a non-negative integer but found ${this.describe(token)}`, token);
    }
    this.next();
    return token.value;
  }

  /* ---------- 表达式（优先级由低到高） ---------- */

  parseExpression() {
    const start = this.peek().start;
    const node = this.parseOr();
    node.span = [start, this.tokens[this.position - 1].end];
    return node;
  }

  parseOr() {
    return this.parseBinaryChain(this.parseAnd, (token) => (this.isKeywordToken(token, "OR") ? "OR" : null));
  }

  parseAnd() {
    return this.parseBinaryChain(this.parseNot, (token) => (this.isKeywordToken(token, "AND") ? "AND" : null));
  }

  isKeywordToken(token, word) {
    return token.type === "keyword" && token.upper === word;
  }

  parseBinaryChain(parseOperand, matchOperator) {
    let left = parseOperand.call(this);
    for (;;) {
      const operator = matchOperator(this.peek());
      if (!operator) return left;
      this.next();
      const right = parseOperand.call(this);
      left = { type: "binary", op: operator, left, right };
    }
  }

  // NOT 的优先级低于比较运算：NOT a = b 等价于 NOT (a = b)
  parseNot() {
    if (this.isKeyword("NOT")) {
      this.next();
      return { type: "unary", op: "NOT", arg: this.parseNot() };
    }
    return this.parseComparison();
  }

  parseComparison() {
    const left = this.parseAdditive();
    const token = this.peek();

    if (token.type === "operator" && COMPARISON_OPERATORS.has(token.value)) {
      this.next();
      const right = this.parseAdditive();
      return { type: "binary", op: token.value === "<>" ? "!=" : token.value, left, right };
    }

    let negated = false;
    let word = token.type === "keyword" ? token.upper : null;
    if (word === "NOT") {
      const following = this.peek(1);
      if (following.type === "keyword" && ["IN", "LIKE", "BETWEEN"].includes(following.upper)) {
        negated = true;
        this.next();
        word = following.upper;
      } else {
        return left;
      }
    }

    if (word === "IS") {
      this.next();
      if (this.acceptKeyword("NOT")) negated = true;
      if (this.acceptKeyword("NULL")) return { type: "is", arg: left, negated, value: null };
      if (this.acceptKeyword("TRUE")) return { type: "is", arg: left, negated, value: true };
      if (this.acceptKeyword("FALSE")) return { type: "is", arg: left, negated, value: false };
      this.fail(`Expected NULL, TRUE or FALSE after IS but found ${this.describe(this.peek())}`);
    }

    if (word === "IN") {
      this.next();
      this.expectOperator("(");
      if (this.isKeyword("SELECT")) this.fail("Subqueries are not supported", this.peek());
      if (this.isOperator(")")) this.fail("IN list must not be empty");
      const list = [];
      do {
        list.push(this.parseExpression());
      } while (this.acceptOperator(","));
      this.expectOperator(")");
      return { type: "in", arg: left, negated, list };
    }

    if (word === "LIKE") {
      this.next();
      const pattern = this.parseAdditive();
      return { type: "like", arg: left, negated, pattern };
    }

    if (word === "BETWEEN") {
      this.next();
      const low = this.parseAdditive();
      this.expectKeyword("AND");
      const high = this.parseAdditive();
      return { type: "between", arg: left, negated, low, high };
    }

    return left;
  }

  parseAdditive() {
    return this.parseBinaryChain(this.parseMultiplicative, (token) =>
      token.type === "operator" && ["+", "-", "||"].includes(token.value) ? token.value : null,
    );
  }

  parseMultiplicative() {
    return this.parseBinaryChain(this.parseUnary, (token) =>
      token.type === "operator" && ["*", "/", "%"].includes(token.value) ? token.value : null,
    );
  }

  parseUnary() {
    const token = this.peek();
    if (token.type === "operator" && (token.value === "-" || token.value === "+")) {
      this.next();
      return { type: "unary", op: token.value, arg: this.parseUnary() };
    }
    return this.parsePrimary();
  }

  parsePrimary() {
    const token = this.peek();

    if (token.type === "number" || token.type === "string") {
      this.next();
      return { type: "literal", value: token.value, token };
    }

    if (token.type === "keyword") {
      if (token.upper === "NULL") {
        this.next();
        return { type: "literal", value: null, token };
      }
      if (token.upper === "TRUE") {
        this.next();
        return { type: "literal", value: true, token };
      }
      if (token.upper === "FALSE") {
        this.next();
        return { type: "literal", value: false, token };
      }
    }

    if (this.isOperator("(")) {
      this.next();
      if (this.isKeyword("SELECT")) this.fail("Subqueries are not supported", this.peek());
      const expr = this.parseExpression();
      this.expectOperator(")");
      return expr;
    }

    if (token.type === "identifier") {
      this.next();
      if (this.isOperator("(")) return this.parseFunctionCall(token);
      if (this.isOperator(".")) {
        this.next();
        const column = this.peek();
        if (column.type !== "identifier" && column.type !== "keyword") {
          this.fail(`Expected column name after '.' but found ${this.describe(column)}`, column);
        }
        this.next();
        return { type: "column", qualifier: token.value, name: column.value, token: column };
      }
      return { type: "column", qualifier: null, name: token.value, token };
    }

    this.fail(`Unexpected ${this.describe(token)}`, token);
  }

  parseFunctionCall(nameToken) {
    this.expectOperator("(");
    const name = nameToken.upper;
    const isAggregate = AGGREGATE_NAMES.has(name);
    const isScalar = SCALAR_NAMES.has(name);
    if (!isAggregate && !isScalar) {
      this.fail(`Unsupported function '${nameToken.value}'`, nameToken);
    }

    let distinct = false;
    let star = false;
    const args = [];
    if (this.isOperator("*")) {
      this.next();
      star = true;
    } else if (!this.isOperator(")")) {
      distinct = Boolean(this.acceptKeyword("DISTINCT"));
      do {
        args.push(this.parseExpression());
      } while (this.acceptOperator(","));
    }
    this.expectOperator(")");

    if (star && name !== "COUNT") this.fail(`${name}(*) is not supported`, nameToken);
    if (distinct && !isAggregate) this.fail("DISTINCT is only supported inside aggregate functions", nameToken);
    if (isAggregate && !star && args.length !== 1) {
      this.fail(`${name}() expects exactly one argument but found ${args.length}`, nameToken);
    }
    if (isScalar && (star || args.length === 0)) {
      this.fail(`${name}() expects at least one argument`, nameToken);
    }
    return { type: "func", name, args, star, distinct, token: nameToken };
  }
}

/**
 * @param {string} sql
 * @returns {object} 查询 AST
 */
export function parse(sql) {
  return new Parser(sql).parseQuery();
}

export { AGGREGATE_NAMES };
