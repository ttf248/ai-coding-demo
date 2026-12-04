// DAG validation and ordering helpers.

const COLORS = { WHITE: 0, GRAY: 1, BLACK: 2 };

/**
 * 校验任务图并返回 id -> task 映射。
 * - 重复 ID、未知依赖、真实环路（含自环）立即抛出 Error。
 * - 菱形依赖等合法 DAG 不会误报（使用三色标记，只在当前递归栈上判定回边）。
 */
export function validateGraph(tasks) {
  if (!Array.isArray(tasks) || tasks.length === 0) {
    throw new Error("tasks must be a non-empty array");
  }
  const byId = new Map();
  for (const task of tasks) {
    if (!task || typeof task.id !== "string" || task.id.length === 0) {
      throw new Error("Every task must have a non-empty string id");
    }
    if (byId.has(task.id)) {
      throw new Error(`Duplicate task id "${task.id}"`);
    }
    byId.set(task.id, task);
  }
  for (const task of tasks) {
    for (const dep of task.deps || []) {
      if (!byId.has(dep)) {
        throw new Error(`Task "${task.id}" depends on unknown task "${dep}"`);
      }
    }
  }

  const color = new Map();
  const stack = [];
  const visit = (id) => {
    const state = color.get(id) ?? COLORS.WHITE;
    if (state === COLORS.GRAY) {
      const start = stack.indexOf(id);
      const cycle = [...stack.slice(start), id].join(" -> ");
      throw new Error(`Cycle detected in task graph: ${cycle}`);
    }
    if (state === COLORS.BLACK) return;
    color.set(id, COLORS.GRAY);
    stack.push(id);
    for (const dep of byId.get(id).deps || []) visit(dep);
    stack.pop();
    color.set(id, COLORS.BLACK);
  };
  for (const task of tasks) visit(task.id);
  return byId;
}

/**
 * 从就绪集合中选出下一个任务：priority 数值高者优先，同优先级按 id 字典序。
 * 不修改传入的数组。
 */
export function pickNextReady(readyTasks) {
  let best = null;
  for (const task of readyTasks) {
    if (!best) {
      best = task;
      continue;
    }
    const p = task.priority ?? 0;
    const bp = best.priority ?? 0;
    if (p > bp || (p === bp && task.id < best.id)) best = task;
  }
  return best;
}
