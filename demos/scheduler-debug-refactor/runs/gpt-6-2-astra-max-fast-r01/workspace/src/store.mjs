import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

export class SnapshotStore {
  constructor(baseDir) {
    this.baseDir = path.resolve(baseDir);
  }

  pathFor(runId) {
    if (typeof runId !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(runId)) {
      throw new Error("invalid runId");
    }
    return path.join(this.baseDir, runId + ".json");
  }

  save(runId, snapshot) {
    const target = this.pathFor(runId);
    const json = JSON.stringify(snapshot, null, 2);
    fs.mkdirSync(this.baseDir, { recursive: true });
    const tmp = path.join(this.baseDir, randomUUID() + ".tmp");
    try {
      fs.writeFileSync(tmp, json, { flag: "wx", flush: true });
      fs.renameSync(tmp, target);
    } finally {
      fs.rmSync(tmp, { force: true });
    }
    return target;
  }

  load(runId) {
    return JSON.parse(fs.readFileSync(this.pathFor(runId), "utf8"));
  }
}
