import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { executeSQL } from "./index.mjs";

try {
  const { values } = parseArgs({ options: { data: { type: "string" }, sql: { type: "string" } } });
  if (!values.data || values.sql === undefined) throw new Error('usage: node cli.mjs --data <file> --sql "<query>"');
  const tables = JSON.parse((await readFile(values.data, "utf8")).replace(/^\uFEFF/, ""));
  console.log(JSON.stringify(executeSQL(values.sql, tables)));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
