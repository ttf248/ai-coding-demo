#!/usr/bin/env node
import fs from "node:fs";
import { parseArgs } from "node:util";
import { executeSQL, SQLError } from "./index.mjs";

const USAGE = 'Usage: node cli.mjs --data <json-file> --sql "<query>"';

function fail(message, code = 1) {
  console.error(`Error: ${message}`);
  process.exit(code);
}

let values;
try {
  ({ values } = parseArgs({
    options: {
      data: { type: "string" },
      sql: { type: "string" },
      help: { type: "boolean", short: "h" },
    },
  }));
} catch (error) {
  console.error(`Error: ${error.message}`);
  console.error(USAGE);
  process.exit(1);
}

if (values.help) {
  console.log(USAGE);
  process.exit(0);
}
if (!values.data || values.sql === undefined) {
  console.error("Error: both --data and --sql are required");
  console.error(USAGE);
  process.exit(1);
}

let tables;
try {
  tables = JSON.parse(fs.readFileSync(values.data, "utf8"));
} catch (error) {
  fail(`cannot read data file '${values.data}': ${error.message}`);
}

try {
  const result = executeSQL(values.sql, tables);
  process.stdout.write(`${JSON.stringify(result)}\n`);
} catch (error) {
  if (error instanceof SQLError) {
    const lines = values.sql.split("\n");
    const source = lines[error.line - 1] ?? "";
    const caret = `${" ".repeat(Math.max(0, error.column - 1))}^`;
    console.error(`SQL error at line ${error.line}, column ${error.column}: ${error.reason}`);
    console.error(`  ${source}`);
    console.error(`  ${caret}`);
    process.exit(1);
  }
  fail(error.message);
}
