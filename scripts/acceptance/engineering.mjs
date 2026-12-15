import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as sql from "./mini-sql-engine.mjs";
import * as scheduler from "./scheduler-debug-refactor.mjs";
import * as sync from "./dir-sync-cli.mjs";
import * as ticket from "./ticket-ledger-api.mjs";

export const suites = {
  "mini-sql-engine": sql,
  "scheduler-debug-refactor": scheduler,
  "dir-sync-cli": sync,
  "ticket-ledger-api": ticket,
};
const self = fileURLToPath(import.meta.url);

// Library code can block the event loop. Use a process deadline and a result
// channel separate from the candidate's console output.
if (process.argv[1] === self && process.argv[2] === "--worker") {
  const [, , , topic, dir, id] = process.argv;
  try {
    await suites[topic].run(dir, id);
    fs.writeFileSync(3, JSON.stringify({ status: "passed" }));
  } catch (err) {
    fs.writeFileSync(
      3,
      JSON.stringify({ status: "failed", message: err.message }),
    );
  }
}
function isolated(topic, dir, id) {
  const child = spawnSync(
    process.execPath,
    [self, "--worker", topic, dir, id],
    {
      cwd: dir,
      stdio: ["ignore", "ignore", "pipe", "pipe"],
      windowsHide: true,
      encoding: "utf8",
      timeout: 6000,
      killSignal: "SIGKILL",
    },
  );
  if (child.error) throw child.error;
  if (child.status !== 0 || !child.output[3])
    throw Error(child.stderr || "No result from candidate process");
  return JSON.parse(child.output[3]);
}
export async function engineering(
  topic,
  source,
  ids = Object.keys(suites[topic].cases),
) {
  const results = [];
  for (const id of ids) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "acceptance-"));
    const start = Date.now();
    let result;
    try {
      fs.cpSync(source, dir, {
        recursive: true,
        filter: (file) =>
          ![
            ".git",
            "captures",
            "report.html",
            "verification-report.json",
          ].includes(path.basename(file)),
      });
      if (["mini-sql-engine", "scheduler-debug-refactor"].includes(topic))
        result = isolated(topic, dir, id);
      else {
        await suites[topic].run(dir, id);
        result = { status: "passed" };
      }
    } catch (err) {
      result = {
        status: err.code === "ERR_ASSERTION" ? "failed" : "error",
        message: err.message,
      };
    } finally {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
    }
    results.push({ id, ...result, durationMs: Date.now() - start });
  }
  return results;
}
