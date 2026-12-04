import { SQLError } from "./errors.mjs";

/**
 * 保留字集合。COUNT / SUM / AVG / MIN / MAX 等函数名不是保留字，
 * 只有在后面紧跟 "(" 时才按函数处理，因此仍可作为普通列名使用。
 */
export const KEYWORDS = new Set([
  "SELECT",
  "ALL",
  "DISTINCT",
  "FROM",
  "WHERE",
  "GROUP",
  "BY",
  "HAVING",
  "ORDER",
  "LIMIT",
  "OFFSET",
  "JOIN",
  "INNER",
  "LEFT",
  "RIGHT",
  "FULL",
  "CROSS",
  "OUTER",
  "ON",
  "AS",
  "AND",
  "OR",
  "NOT",
  "IS",
  "NULL",
  "IN",
  "LIKE",
  "BETWEEN",
  "ASC",
  "DESC",
  "NULLS",
  "TRUE",
  "FALSE",
]);

const IDENT_START = /[A-Za-z_-￿]/;
const IDENT_PART = /[A-Za-z0-9_$-￿]/;
const isDigit = (ch) => ch !== undefined && ch >= "0" && ch <= "9";

// 长的运算符必须排在前面，保证 "<=" 不会被拆成 "<" 和 "="。
const OPERATORS = [
  "<=",
  ">=",
  "<>",
  "!=",
  "||",
  "=",
  "<",
  ">",
  "+",
  "-",
  "*",
  "/",
  "%",
  "(",
  ")",
  ",",
  ";",
  ".",
];

/**
 * 把 SQL 文本切分为记号流。每个记号携带 1-based 行列号与原文偏移，
 * 供语法分析器报错定位以及还原表达式文本。
 *
 * @param {string} sql
 * @returns {Array<object>}
 */
export function tokenize(sql) {
  const tokens = [];
  const length = sql.length;
  let index = 0;
  let line = 1;
  let column = 1;

  const advance = (count = 1) => {
    for (let k = 0; k < count && index < length; k++) {
      if (sql[index] === "\n") {
        line++;
        column = 1;
      } else {
        column++;
      }
      index++;
    }
  };

  while (index < length) {
    const ch = sql[index];

    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n" || ch === "\f" || ch === "\v") {
      advance();
      continue;
    }

    // -- 单行注释
    if (ch === "-" && sql[index + 1] === "-") {
      while (index < length && sql[index] !== "\n") advance();
      continue;
    }

    // /* 块注释 */
    if (ch === "/" && sql[index + 1] === "*") {
      const startLine = line;
      const startColumn = column;
      advance(2);
      let closed = false;
      while (index < length) {
        if (sql[index] === "*" && sql[index + 1] === "/") {
          advance(2);
          closed = true;
          break;
        }
        advance();
      }
      if (!closed) throw new SQLError("Unterminated block comment", startLine, startColumn);
      continue;
    }

    const start = index;
    const startLine = line;
    const startColumn = column;

    // 字符串字面量（单引号，'' 转义）与带引号的标识符（双引号）
    if (ch === "'" || ch === '"') {
      const quote = ch;
      advance();
      let value = "";
      let closed = false;
      while (index < length) {
        const current = sql[index];
        if (current === quote) {
          if (sql[index + 1] === quote) {
            value += quote;
            advance(2);
          } else {
            advance();
            closed = true;
            break;
          }
        } else {
          value += current;
          advance();
        }
      }
      if (!closed) {
        throw new SQLError(
          quote === "'" ? "Unterminated string literal" : "Unterminated quoted identifier",
          startLine,
          startColumn,
        );
      }
      const raw = sql.slice(start, index);
      tokens.push(
        quote === "'"
          ? { type: "string", value, raw, line: startLine, column: startColumn, start, end: index }
          : {
              type: "identifier",
              value,
              upper: value.toUpperCase(),
              quoted: true,
              raw,
              line: startLine,
              column: startColumn,
              start,
              end: index,
            },
      );
      continue;
    }

    // 数字字面量：123、1.5、.5、1e10、2.5E-3
    if (isDigit(ch) || (ch === "." && isDigit(sql[index + 1]))) {
      let text = "";
      while (isDigit(sql[index])) {
        text += sql[index];
        advance();
      }
      if (sql[index] === ".") {
        text += ".";
        advance();
        while (isDigit(sql[index])) {
          text += sql[index];
          advance();
        }
      }
      if (sql[index] === "e" || sql[index] === "E") {
        const sign = sql[index + 1];
        const hasExponent = isDigit(sign) || ((sign === "+" || sign === "-") && isDigit(sql[index + 2]));
        if (hasExponent) {
          text += sql[index] + sign;
          advance(2);
          while (isDigit(sql[index])) {
            text += sql[index];
            advance();
          }
        }
      }
      if (index < length && IDENT_PART.test(sql[index])) {
        throw new SQLError(`Invalid numeric literal '${text}${sql[index]}'`, startLine, startColumn);
      }
      tokens.push({
        type: "number",
        value: Number(text),
        raw: text,
        line: startLine,
        column: startColumn,
        start,
        end: index,
      });
      continue;
    }

    // 标识符或关键字
    if (IDENT_START.test(ch)) {
      let text = "";
      while (index < length && IDENT_PART.test(sql[index])) {
        text += sql[index];
        advance();
      }
      const upper = text.toUpperCase();
      tokens.push({
        type: KEYWORDS.has(upper) ? "keyword" : "identifier",
        value: text,
        upper,
        raw: text,
        line: startLine,
        column: startColumn,
        start,
        end: index,
      });
      continue;
    }

    const operator = OPERATORS.find((candidate) => sql.startsWith(candidate, index));
    if (operator) {
      advance(operator.length);
      tokens.push({
        type: "operator",
        value: operator,
        raw: operator,
        line: startLine,
        column: startColumn,
        start,
        end: index,
      });
      continue;
    }

    throw new SQLError(`Unexpected character '${ch}'`, startLine, startColumn);
  }

  tokens.push({ type: "eof", value: "", upper: "", raw: "", line, column, start: index, end: index });
  return tokens;
}
