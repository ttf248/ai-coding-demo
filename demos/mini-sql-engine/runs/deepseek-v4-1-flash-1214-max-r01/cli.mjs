import fs from "node:fs";
import { executeSQL } from "./index.mjs";

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--data" || arg === "--sql") {
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${arg}`);
      args[arg.slice(2)] = argv[++i];
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  if (!args.data || args.sql === undefined) {
    throw new Error('Usage: node cli.mjs --data <json-file> --sql "<query>"');
  }
  return args;
}

try {
  const { data, sql } = parseArgs(process.argv.slice(2));
  const tables = JSON.parse(fs.readFileSync(data, "utf8"));
  const result = executeSQL(sql, tables);
  process.stdout.write(JSON.stringify(result) + "\n");
  process.exitCode = 0;
} catch (err) {
  const location =
    err && Number.isInteger(err.line)
      ? `line ${err.line}, column ${err.column}: `
      : "";
  process.stderr.write(`Error: ${location}${err?.message || String(err)}\n`);
  process.exitCode = 1;
}
