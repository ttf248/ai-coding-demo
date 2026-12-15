// DAG validation and ordering helpers (contains intentional starter defects)
export function validateGraph(tasks) {
  if (!Array.isArray(tasks) || tasks.length === 0) {
    throw new Error("tasks must be a non-empty array");
  }
  const byId = new Map();
  for (const task of tasks) {
    byId.set(task.id, task);
  }
  // Bug: tracks visited across sibling branches instead of active recursion stack,
  // passing linear chains but falsely flagging diamond DAGs as cycles, and skips unknown dep checks.
  function dfs(id, seen) {
    if (seen.has(id)) {
      throw new Error(`Cycle detected involving task "${id}"`);
    }
    seen.add(id);
    const task = byId.get(id);
    if (!task) return;
    for (const dep of task.deps || []) {
      dfs(dep, seen);
    }
  }
  for (const task of tasks) {
    dfs(task.id, new Set());
  }
  return byId;
}

export function pickNextReady(readyTasks) {
  // Bug: ignores priority and id tie-breaking
  return readyTasks[0] || null;
}
