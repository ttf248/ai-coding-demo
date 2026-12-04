#!/usr/bin/env node
// 命令行入口：node cli.mjs --data <json-file> --sql "<query>"
import fs from "node:fs";
import { parseArgs } from "node:util";
import { executeSQL } from "./index.mjs";

let values;
try {
  ({ values } = parseArgs({
    options: {
      data: { type: "string" },
      sql: { type: "string" },
    },
  }));
} catch (err) {
  console.error(`参数错误：${err.message}`);
  process.exit(1);
}
if (!values.data || !values.sql) {
  console.error('用法：node cli.mjs --data <json-file> --sql "<query>"');
  process.exit(1);
}

let tables;
try {
  const parsed = JSON.parse(fs.readFileSync(values.data, "utf8"));
  // 支持 { "tables": {...} } 与直接以表名为键两种数据文件结构
  tables = parsed && typeof parsed === "object" && parsed.tables && typeof parsed.tables === "object"
    ? parsed.tables
    : parsed;
} catch (err) {
  console.error(`无法读取数据文件 ${values.data}：${err.message}`);
  process.exit(1);
}

try {
  const result = executeSQL(values.sql, tables);
  process.stdout.write(`${JSON.stringify(result)}\n`);
} catch (err) {
  const location = Number.isInteger(err.line) ? `（第 ${err.line} 行，第 ${err.column} 列）` : "";
  console.error(`SQL 错误：${err.message}${location}`);
  process.exit(1);
}
