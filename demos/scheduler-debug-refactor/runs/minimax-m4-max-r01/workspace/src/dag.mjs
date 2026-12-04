/**
 * DAG 校验、依赖关系索引与就绪任务选择。
 */

const WHITE = 0; // 未访问
const GRAY = 1; // 位于当前递归栈上
const BLACK = 2; // 已完成且不在栈上

/**
 * 校验任务图并返回 id -> task 映射。
 *
 * 校验内容：任务数组非空、任务 ID 不重复、依赖必须存在、图必须是 DAG。
 * 环路检测使用三色标记：只有"当前递归栈上"的节点再次出现才算环，
 * 因此菱形依赖（A -> B、A -> C、B -> D、C -> D）不会被误判。
 *
 * @param {Array<object>} tasks
 * @returns {Map<string, object>}
 */
export function validateGraph(tasks) {
  if (!Array.isArray(tasks) || tasks.length === 0) {
    throw new Error("tasks must be a non-empty array");
  }

  const byId = new Map();
  for (const task of tasks) {
    if (!task || typeof task !== "object") {
      throw new Error("Each task must be an object");
    }
    if (byId.has(task.id)) {
      throw new Error(`Duplicate task id "${task.id}"`);
    }
    byId.set(task.id, task);
  }

  for (const task of tasks) {
    const deps = task.deps ?? [];
    if (!Array.isArray(deps)) {
      throw new Error(`Task "${task.id}" deps must be an array`);
    }
    for (const dep of deps) {
      if (!byId.has(dep)) {
        throw new Error(`Task "${task.id}" depends on unknown task "${dep}"`);
      }
    }
  }

  const color = new Map(tasks.map((task) => [task.id, WHITE]));
  const stack = [];
  const visit = (id) => {
    const state = color.get(id);
    if (state === GRAY) {
      const start = stack.indexOf(id);
      throw new Error(`Cycle detected: ${[...stack.slice(start), id].join(" -> ")}`);
    }
    if (state === BLACK) return;
    color.set(id, GRAY);
    stack.push(id);
    for (const dep of byId.get(id).deps ?? []) visit(dep);
    stack.pop();
    color.set(id, BLACK);
  };
  for (const task of tasks) visit(task.id);

  return byId;
}

/**
 * 反向依赖索引：任务 ID -> 直接依赖它的任务 ID 列表。
 * @param {Array<object>} tasks
 * @returns {Map<string, string[]>}
 */
export function buildDependents(tasks) {
  const dependents = new Map(tasks.map((task) => [task.id, []]));
  for (const task of tasks) {
    for (const dep of task.deps ?? []) {
      dependents.get(dep).push(task.id);
    }
  }
  return dependents;
}

/**
 * 从同时就绪的任务中选出下一个：priority 数值高者优先，同优先级按 id 字典序。
 * @param {Array<object>} readyTasks
 * @returns {object|null}
 */
export function pickNextReady(readyTasks) {
  let best = null;
  let bestPriority = -Infinity;
  for (const task of readyTasks) {
    const priority = task.priority ?? 0;
    if (best === null || priority > bestPriority || (priority === bestPriority && task.id < best.id)) {
      best = task;
      bestPriority = priority;
    }
  }
  return best;
}
