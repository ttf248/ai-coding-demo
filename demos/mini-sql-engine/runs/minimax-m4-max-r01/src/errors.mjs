/**
 * 带源码位置的 SQL 错误。line / column 均为 1-based。
 */
export class SQLError extends Error {
  constructor(reason, line, column) {
    super(`${reason} (line ${line}, column ${column})`);
    this.name = "SQLError";
    this.reason = reason;
    this.line = line;
    this.column = column;
  }
}
