/**
 * 三路合并计划。
 *
 * 对每个相对路径，结合 左 / 右 / 基线 三方状态得出：
 * - 同步动作（copy / delete），按执行顺序排列；
 * - 冲突列表（附带处理结果）；
 * - 同步完成后应写入基线的清单；
 * - 统计信息。
 *
 * 这里只做纯计算，不触碰文件系统，因此 --dry-run 与真实执行共用同一份计划。
 */

const comparePaths = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * @param {object} input
 * @param {Map<string, { sha256: string, size: number }>} input.left
 * @param {Map<string, { sha256: string, size: number }>} input.right
 * @param {Map<string, { sha256: string }>|null} input.baseline
 * @param {"fail"|"keep-left"|"keep-right"|"both"} input.conflictPolicy
 */
export function createPlan({ left, right, baseline, conflictPolicy }) {
  const actions = [];
  const conflicts = [];
  const nextBaseline = new Map();
  const stats = { copied: 0, deleted: 0, conflicts: 0, unchanged: 0 };

  const taken = new Set([...left.keys(), ...right.keys(), ...(baseline?.keys() ?? [])]);

  /**
   * 记录一次复制。source 缺省等于 path（普通同步）；冲突副本的源是对方的原始文件。
   */
  const copy = (path, from, to, reason, entry, source = path) => {
    actions.push(source === path ? { type: "copy", path, from, to, reason } : { type: "copy", path, from, to, source, reason });
    stats.copied++;
    return entry;
  };
  const remove = (relative, side, reason) => {
    actions.push({ type: "delete", path: relative, side, reason });
    stats.deleted++;
  };

  /** 为冲突方找一个尚未被占用的副本名：name.conflict-right.ext、name.conflict-right-2.ext … */
  const conflictCopyPath = (relative, label) => {
    const slash = relative.lastIndexOf("/");
    const directory = slash >= 0 ? relative.slice(0, slash + 1) : "";
    const basename = slash >= 0 ? relative.slice(slash + 1) : relative;
    const dot = basename.lastIndexOf(".");
    const stem = dot > 0 ? basename.slice(0, dot) : basename;
    const extension = dot > 0 ? basename.slice(dot) : "";
    for (let index = 1; ; index++) {
      const candidate = `${directory}${stem}.conflict-${label}${index === 1 ? "" : `-${index}`}${extension}`;
      if (!taken.has(candidate)) {
        taken.add(candidate);
        return candidate;
      }
    }
  };

  const addConflict = (relative, type, leftEntry, rightEntry) => {
    const resolution = conflictPolicy === "fail" ? "unresolved" : conflictPolicy;
    conflicts.push({
      path: relative,
      type,
      left: leftEntry ? { sha256: leftEntry.sha256, size: leftEntry.size } : null,
      right: rightEntry ? { sha256: rightEntry.sha256, size: rightEntry.size } : null,
      resolution,
    });

    if (conflictPolicy === "fail") {
      // 不触碰双方文件；保留旧基线条目（若有），使下次运行得到同样的冲突分类。
      if (baseline?.has(relative)) nextBaseline.set(relative, baseline.get(relative));
      return;
    }

    if (conflictPolicy === "keep-left" || conflictPolicy === "keep-right") {
      const winner = conflictPolicy === "keep-left" ? "left" : "right";
      const loser = winner === "left" ? "right" : "left";
      const winnerEntry = winner === "left" ? leftEntry : rightEntry;
      if (winnerEntry) {
        nextBaseline.set(relative, copy(relative, winner, loser, "conflict-resolution", winnerEntry));
      } else {
        remove(relative, loser, "conflict-resolution");
      }
      return;
    }

    // both：保留双方版本，并让两侧目录在同步后完全一致（再次运行即为无操作）。
    if (leftEntry && rightEntry) {
      // 先把右侧原始版本存为冲突副本（两侧各一份），再让左侧版本占据主文件名。
      const copyPath = conflictCopyPath(relative, "right");
      copy(copyPath, "right", "left", "conflict-copy", rightEntry, relative);
      copy(copyPath, "right", "right", "conflict-copy", rightEntry, relative);
      nextBaseline.set(copyPath, rightEntry);
      nextBaseline.set(relative, copy(relative, "left", "right", "conflict-resolution", leftEntry));
    } else {
      // 一侧修改、另一侧删除：把仍存在的版本补到被删除的一侧。
      const entry = leftEntry ?? rightEntry;
      const from = leftEntry ? "left" : "right";
      const to = from === "left" ? "right" : "left";
      nextBaseline.set(relative, copy(relative, from, to, "conflict-resolution", entry));
    }
  };

  const allPaths = new Set([...left.keys(), ...right.keys(), ...(baseline?.keys() ?? [])]);
  for (const relative of [...allPaths].sort(comparePaths)) {
    const leftEntry = left.get(relative) ?? null;
    const rightEntry = right.get(relative) ?? null;
    const baseHash = baseline?.get(relative)?.sha256 ?? null;

    if (leftEntry && rightEntry) {
      if (leftEntry.sha256 === rightEntry.sha256) {
        // 内容一致：已同步（首次同步或两侧改成相同内容时只需更新基线）。
        stats.unchanged++;
        nextBaseline.set(relative, leftEntry);
      } else if (baseHash === leftEntry.sha256) {
        nextBaseline.set(relative, copy(relative, "right", "left", "modified-on-right", rightEntry));
      } else if (baseHash === rightEntry.sha256) {
        nextBaseline.set(relative, copy(relative, "left", "right", "modified-on-left", leftEntry));
      } else {
        addConflict(relative, baseHash === null ? "create-create" : "modify-modify", leftEntry, rightEntry);
      }
    } else if (leftEntry) {
      if (baseHash === null) {
        nextBaseline.set(relative, copy(relative, "left", "right", "new-on-left", leftEntry));
      } else if (baseHash === leftEntry.sha256) {
        // 右侧删除且左侧未改：把删除传播到左侧。
        remove(relative, "left", "deleted-on-right");
      } else {
        addConflict(relative, "modify-delete", leftEntry, null);
      }
    } else if (rightEntry) {
      if (baseHash === null) {
        nextBaseline.set(relative, copy(relative, "right", "left", "new-on-right", rightEntry));
      } else if (baseHash === rightEntry.sha256) {
        remove(relative, "right", "deleted-on-left");
      } else {
        addConflict(relative, "delete-modify", null, rightEntry);
      }
    } else {
      // 两侧都已删除：只需从基线移除。
      stats.unchanged++;
    }
  }

  stats.conflicts = conflicts.length;
  return { actions, conflicts, nextBaseline, stats };
}
