import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
export class SnapshotStore {
  constructor(baseDir) {
    this.baseDir = baseDir;
  }
  target(runId) {
    if (typeof runId !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(runId))
      throw Error("Invalid runId");
    return path.join(this.baseDir, runId + ".json");
  }
  save(runId, snapshot) {
    const target = this.target(runId),
      temp = target + "." + randomUUID() + ".tmp";
    fs.mkdirSync(this.baseDir, { recursive: true });
    try {
      fs.writeFileSync(temp, JSON.stringify(snapshot, null, 2), {
        flag: "wx",
        flush: true,
      });
      fs.renameSync(temp, target);
    } finally {
      fs.rmSync(temp, { force: true });
    }
    return target;
  }
  load(runId) {
    return JSON.parse(fs.readFileSync(this.target(runId), "utf8"));
  }
}
