export function buildGraph(tasks) {
  if (!Array.isArray(tasks) || !tasks.length) throw new Error("tasks must be a non-empty array");
  const byId = new Map();
  const children = new Map();
  const remaining = new Map();
  for (const task of tasks) {
    if (typeof task?.id !== "string" || !task.id) throw new Error("expected a non-empty task id");
    if (byId.has(task.id)) throw new Error("duplicate task id: " + task.id);
    byId.set(task.id, task);
    children.set(task.id, []);
  }
  for (const task of tasks) {
    if (task.deps !== undefined && !Array.isArray(task.deps)) throw new Error("invalid deps for " + task.id);
    const deps = new Set(task.deps);
    remaining.set(task.id, deps.size);
    for (const dep of deps) {
      if (!byId.has(dep)) throw new Error("unknown dependency " + dep + " of " + task.id);
      children.get(dep).push(task.id);
    }
  }

  const indegree = new Map(remaining);
  const roots = tasks.filter(t => !indegree.get(t.id)).map(t => t.id);
  for (let i = 0; i < roots.length; i++) {
    for (const id of children.get(roots[i])) {
      const n = indegree.get(id) - 1;
      indegree.set(id, n);
      if (!n) roots.push(id);
    }
  }
  if (roots.length !== tasks.length) {
    const blocked = tasks.filter(t => indegree.get(t.id)).map(t => t.id);
    throw new Error("cycle in dependency graph; blocked tasks: " + blocked.join(", "));
  }
  return { byId, children, remaining };
}

export function validateGraph(tasks) {
  return buildGraph(tasks).byId;
}

export function compareReady(a, b) {
  return (b.priority ?? 0) - (a.priority ?? 0) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export function pickNextReady(tasks) {
  return tasks.reduce((best, task) => !best || compareReady(task, best) < 0 ? task : best, null);
}
