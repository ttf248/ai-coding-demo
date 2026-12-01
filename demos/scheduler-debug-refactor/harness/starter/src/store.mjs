import fs from "node:fs";
import path from "node:path";

// Snapshot store (contains intentional path traversal & non-atomic write bugs)
export class SnapshotStore {
  constructor(baseDir) {
    this.baseDir = baseDir;
  }

  save(runId, snapshot) {
    // Bug: no runId validation -> allows "../escape" traversal,
    // does not ensure baseDir exists, writes directly instead of atomic rename.
    const target = path.join(this.baseDir, `${runId}.json`);
    fs.writeFileSync(target, JSON.stringify(snapshot, null, 2), "utf8");
    return target;
  }

  load(runId) {
    const target = path.join(this.baseDir, `${runId}.json`);
    return JSON.parse(fs.readFileSync(target, "utf8"));
  }
}
