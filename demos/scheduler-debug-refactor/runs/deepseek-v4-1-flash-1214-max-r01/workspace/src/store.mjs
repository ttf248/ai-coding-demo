import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const SAFE_RUN_ID = /^[a-zA-Z0-9_-]{1,80}$/;

function resolveSafe(baseDir, runId) {
  if (typeof runId !== "string" || !SAFE_RUN_ID.test(runId)) {
    throw new Error(`Invalid runId: ${String(runId)}`);
  }
  const root = path.resolve(baseDir);
  const target = path.resolve(root, `${runId}.json`);
  if (path.dirname(target) !== root) {
    throw new Error(`Invalid runId: ${runId}`);
  }
  return target;
}

export class SnapshotStore {
  constructor(baseDir) {
    this.baseDir = path.resolve(baseDir);
  }

  save(runId, snapshot) {
    const target = resolveSafe(this.baseDir, runId);
    fs.mkdirSync(this.baseDir, { recursive: true });
    const temp = path.join(
      this.baseDir,
      `.${runId}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`,
    );
    try {
      fs.writeFileSync(temp, JSON.stringify(snapshot, null, 2), "utf8");
      fs.renameSync(temp, target);
    } catch (err) {
      try {
        fs.rmSync(temp, { force: true });
      } catch {}
      throw err;
    }
    return target;
  }

  load(runId) {
    const target = resolveSafe(this.baseDir, runId);
    return JSON.parse(fs.readFileSync(target, "utf8"));
  }
}
