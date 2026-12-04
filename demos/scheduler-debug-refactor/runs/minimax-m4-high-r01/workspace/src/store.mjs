import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const SAFE_RUN_ID = /^[a-zA-Z0-9_-]{1,80}$/;

/**
 * 快照存储：runId 白名单校验 + 临时文件 + rename 原子替换。
 */
export class SnapshotStore {
  constructor(baseDir) {
    if (typeof baseDir !== "string" || baseDir.length === 0) {
      throw new Error("SnapshotStore requires a base directory");
    }
    this.baseDir = baseDir;
  }

  #resolve(runId) {
    if (typeof runId !== "string" || !SAFE_RUN_ID.test(runId)) {
      throw new Error(
        `Invalid runId "${runId}": only [a-zA-Z0-9_-]{1,80} is allowed`,
      );
    }
    return path.join(this.baseDir, `${runId}.json`);
  }

  save(runId, snapshot) {
    const target = this.#resolve(runId);
    fs.mkdirSync(this.baseDir, { recursive: true });
    const tmp = `${target}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`;
    const data = JSON.stringify(snapshot, null, 2);
    let fd;
    try {
      fd = fs.openSync(tmp, "w");
      fs.writeFileSync(fd, data, "utf8");
      fs.fsyncSync(fd);
    } finally {
      if (fd !== undefined) fs.closeSync(fd);
    }
    try {
      fs.renameSync(tmp, target);
    } catch (err) {
      fs.rmSync(tmp, { force: true });
      throw err;
    }
    return target;
  }

  load(runId) {
    const target = this.#resolve(runId);
    return JSON.parse(fs.readFileSync(target, "utf8"));
  }
}
