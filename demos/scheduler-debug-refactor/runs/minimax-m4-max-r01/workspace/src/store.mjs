import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

/** runId 只允许字母、数字、下划线与连字符，长度 1-80，杜绝路径穿越。 */
const SAFE_RUN_ID = /^[a-zA-Z0-9_-]{1,80}$/;

/**
 * 运行快照存储。
 *
 * - runId 先校验再拼接路径，"../" 或任何路径分隔符都会被拒绝。
 * - 目标目录不存在时递归创建。
 * - 写入采用 临时文件 + fsync + rename 原子替换：进程在任意时刻中断，
 *   目标文件要么是旧的完整 JSON，要么是新的完整 JSON，不会出现半截内容。
 */
export class SnapshotStore {
  constructor(baseDir) {
    this.baseDir = baseDir;
  }

  resolve(runId) {
    if (typeof runId !== "string" || !SAFE_RUN_ID.test(runId)) {
      throw new Error(
        `Invalid runId ${JSON.stringify(runId)}: only letters, digits, "_" and "-" (1-80 chars) are allowed`,
      );
    }
    return path.join(this.baseDir, `${runId}.json`);
  }

  save(runId, snapshot) {
    const target = this.resolve(runId);
    fs.mkdirSync(this.baseDir, { recursive: true });

    const temporary = path.join(this.baseDir, `${runId}.${process.pid}.${randomUUID()}.tmp`);
    try {
      const fd = fs.openSync(temporary, "w");
      try {
        fs.writeFileSync(fd, JSON.stringify(snapshot, null, 2), "utf8");
        fs.fsyncSync(fd);
      } finally {
        fs.closeSync(fd);
      }
      fs.renameSync(temporary, target);
    } catch (error) {
      fs.rmSync(temporary, { force: true });
      throw error;
    }
    return target;
  }

  load(runId) {
    const target = this.resolve(runId);
    return JSON.parse(fs.readFileSync(target, "utf8"));
  }
}
