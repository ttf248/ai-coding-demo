// 手写词法分析器：把 SQL 文本切分为带行列号（1-based）的记号流。

export class SqlError extends Error {
  constructor(message, line, column) {
    super(`${message}（第 ${line} 行，第 ${column} 列）`);
    this.name = "SqlError";
    this.line = line;
    this.column = column;
  }
}

const KEYWORDS = new Set([
  "SELECT", "DISTINCT", "ALL", "FROM", "AS", "WHERE", "GROUP", "BY", "HAVING",
  "ORDER", "ASC", "DESC", "LIMIT", "OFFSET", "JOIN", "INNER", "LEFT", "RIGHT",
  "FULL", "OUTER", "CROSS", "ON", "AND", "OR", "NOT", "IN", "IS", "NULL",
  "LIKE", "TRUE", "FALSE",
]);

const PUNCT = new Set(["(", ")", ",", ".", ";", "+", "-", "*", "/", "=", "<", ">", "!"]);
const TWO_CHAR = new Set(["!=", "<>", "<=", ">="]);
const IDENT_START = /[A-Za-z_]/;
const IDENT_PART = /[A-Za-z0-9_$]/;
const NUMBER_RE = /^(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?/;

export function tokenize(sql) {
  const tokens = [];
  let i = 0;
  let line = 1;
  let column = 1;
  const advance = (n = 1) => {
    for (let k = 0; k < n && i < sql.length; k += 1) {
      if (sql[i] === "\n") {
        line += 1;
        column = 1;
      } else {
        column += 1;
      }
      i += 1;
    }
  };
  const push = (type, value, startLine, startColumn, upper = String(value).toUpperCase()) => {
    tokens.push({ type, value, upper, line: startLine, column: startColumn });
  };

  while (i < sql.length) {
    const ch = sql[i];
    const startLine = line;
    const startColumn = column;

    if (/\s/.test(ch)) {
      advance();
      continue;
    }
    // -- 单行注释
    if (ch === "-" && sql[i + 1] === "-") {
      while (i < sql.length && sql[i] !== "\n") advance();
      continue;
    }
    // 字符串字面量：单引号，双单引号转义
    if (ch === "'") {
      advance();
      let value = "";
      let closed = false;
      while (i < sql.length) {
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
      if (!closed) throw new SqlError("未闭合的字符串字面量", startLine, startColumn);
      push("string", value, startLine, startColumn);
      continue;
    }
    // 双引号标识符
    if (ch === '"') {
      advance();
      let value = "";
      let closed = false;
      while (i < sql.length) {
        if (sql[i] === '"') {
          if (sql[i + 1] === '"') {
            value += '"';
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
      if (!closed) throw new SqlError("未闭合的标识符", startLine, startColumn);
      push("ident", value, startLine, startColumn);
      continue;
    }
    const numberMatch = NUMBER_RE.exec(sql.slice(i));
    if (numberMatch && /[0-9]/.test(ch)) {
      advance(numberMatch[0].length);
      push("number", Number(numberMatch[0]), startLine, startColumn);
      continue;
    }
    if (IDENT_START.test(ch)) {
      let text = "";
      while (i < sql.length && IDENT_PART.test(sql[i])) {
        text += sql[i];
        advance();
      }
      const upper = text.toUpperCase();
      push(KEYWORDS.has(upper) ? "keyword" : "ident", text, startLine, startColumn, upper);
      continue;
    }
    const two = sql.slice(i, i + 2);
    if (TWO_CHAR.has(two)) {
      advance(2);
      push("punct", two, startLine, startColumn);
      continue;
    }
    if (PUNCT.has(ch)) {
      advance();
      push("punct", ch, startLine, startColumn);
      continue;
    }
    throw new SqlError(`无法识别的字符 "${ch}"`, startLine, startColumn);
  }
  tokens.push({ type: "eof", value: "", upper: "", line, column });
  return tokens;
}
