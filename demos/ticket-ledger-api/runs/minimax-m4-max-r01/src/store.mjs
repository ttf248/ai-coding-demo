import fs from "node:fs";
import path from "node:path";

const SNAPSHOT_FILE = "snapshot.json";
const JOURNAL_FILE = "journal.log";
const FSYNC_DELAY_MS = 25;

/**
 * 持久化：快照 + 追加式日志。
 *
 * - journal.log：每次状态变更追加一行 JSON（一次 writeSync，一次完整记录）。
 *   进程被杀时最后一行可能只写了一半，恢复时按"未以换行结尾即丢弃"处理，
 *   因此不会出现半条记录被应用的情况。
 * - snapshot.json：完整状态，用 临时文件 + fsync + rename 原子替换。
 *   每条日志带递增序号，快照记录已应用到的序号；重放时跳过序号不大于快照的记录，
 *   所以"写完快照、尚未清空日志"时崩溃也不会重复或回退状态。
 *
 * 单次请求的写入立即进入操作系统缓冲区（writeSync），进程级崩溃不会丢数据；
 * fsync 采用 25ms 合并提交，优雅关闭时强制落盘。
 */
export class Store {
  constructor(directory) {
    this.directory = path.resolve(directory);
    this.snapshotPath = path.join(this.directory, SNAPSHOT_FILE);
    this.journalPath = path.join(this.directory, JOURNAL_FILE);
    this.fd = null;
    this.recordsSinceSnapshot = 0;
    this.fsyncTimer = null;
    this.dirty = false;
  }

  /**
   * 打开数据目录并恢复状态。
   * @param {() => object} createState
   * @param {(state: object, data: object) => void} restore
   * @param {(state: object, record: object) => void} apply
   */
  open(createState, restore, apply) {
    fs.mkdirSync(this.directory, { recursive: true });
    const state = createState();

    if (fs.existsSync(this.snapshotPath)) {
      try {
        restore(state, JSON.parse(fs.readFileSync(this.snapshotPath, "utf8")));
      } catch (error) {
        // 快照由原子 rename 写入，正常不会损坏；万一损坏，保留现场并退回日志重放。
        const backup = `${this.snapshotPath}.corrupt-${Date.now()}`;
        fs.copyFileSync(this.snapshotPath, backup);
        console.error(`Warning: unreadable snapshot (${error.message}); kept as ${backup}`);
      }
    }

    if (fs.existsSync(this.journalPath)) {
      const text = fs.readFileSync(this.journalPath, "utf8");
      const lines = text.split("\n");
      // 以换行结尾时最后一段是空串；否则最后一段是未写完的半条记录，直接丢弃。
      const complete = lines.length - 1;
      for (let index = 0; index < complete; index++) {
        const line = lines[index];
        if (line.length === 0) continue;
        let record;
        try {
          record = JSON.parse(line);
        } catch {
          console.error(`Warning: ignoring journal from line ${index + 1} (unparseable record)`);
          break;
        }
        if (record.seq <= state.seq) continue;
        try {
          apply(state, record);
        } catch (error) {
          console.error(`Warning: ignoring journal from line ${index + 1} (${error.message})`);
          break;
        }
      }
    }

    this.fd = fs.openSync(this.journalPath, "a");
    return state;
  }

  /** 追加一条记录。失败时抛出异常，调用方不得修改内存状态。 */
  append(record) {
    fs.writeSync(this.fd, `${JSON.stringify(record)}\n`);
    this.recordsSinceSnapshot++;
    this.dirty = true;
    if (!this.fsyncTimer) {
      this.fsyncTimer = setTimeout(() => {
        this.fsyncTimer = null;
        this.flush();
      }, FSYNC_DELAY_MS);
      this.fsyncTimer.unref();
    }
  }

  shouldCompact(limit = 5000) {
    return this.recordsSinceSnapshot >= limit;
  }

  flush() {
    if (this.fsyncTimer) {
      clearTimeout(this.fsyncTimer);
      this.fsyncTimer = null;
    }
    if (this.fd !== null && this.dirty) {
      fs.fsyncSync(this.fd);
      this.dirty = false;
    }
  }

  /** 原子写入完整快照并清空日志。 */
  writeSnapshot(data) {
    const temporary = `${this.snapshotPath}.tmp`;
    const fd = fs.openSync(temporary, "w");
    try {
      fs.writeFileSync(fd, JSON.stringify(data));
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(temporary, this.snapshotPath);

    // 清空日志：关闭追加句柄，用空文件原子替换后重新打开。
    // 不在追加句柄上做 ftruncate —— Windows 的追加句柄没有截断权限（EPERM）。
    // 若在替换前崩溃，旧日志重放时会被快照序号过滤掉，结果不变。
    this.flush();
    if (this.fd !== null) {
      fs.closeSync(this.fd);
      this.fd = null;
    }
    const emptyJournal = `${this.journalPath}.tmp`;
    fs.writeFileSync(emptyJournal, "");
    fs.renameSync(emptyJournal, this.journalPath);
    this.fd = fs.openSync(this.journalPath, "a");
    this.recordsSinceSnapshot = 0;
    this.dirty = false;
  }

  close() {
    this.flush();
    if (this.fd !== null) {
      fs.closeSync(this.fd);
      this.fd = null;
    }
  }
}
