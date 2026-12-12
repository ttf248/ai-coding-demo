import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { executeSQL } from "./index.mjs";
try {
  const {
    values: { sql, data },
  } = parseArgs({
    options: { sql: { type: "string" }, data: { type: "string" } },
  });
  if (!data || !sql) throw Error("Usage: --data FILE --sql QUERY");
  console.log(
    JSON.stringify(executeSQL(sql, JSON.parse(readFileSync(data, "utf8")))),
  );
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
