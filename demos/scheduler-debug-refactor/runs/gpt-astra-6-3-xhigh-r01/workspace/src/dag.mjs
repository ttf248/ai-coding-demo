export function validateGraph(tasks) {
  if (!Array.isArray(tasks) || !tasks.length)
    throw Error("tasks must be a non-empty array");
  const byId = new Map();
  for (const task of tasks) {
    if (typeof task.id !== "string" || !task.id) throw Error("Invalid task id");
    if (byId.has(task.id)) throw Error("Duplicate task id: " + task.id);
    if (!Array.isArray(task.deps ?? []))
      throw Error("Invalid deps: " + task.id);
    byId.set(task.id, task);
  }
  const { children, degree } = edges(byId);
  const roots = tasks.filter((t) => !degree.get(t.id));
  // Append to the same frontier while iterating, avoiding recursion on long chains.
  for (const { id } of roots)
    for (const child of children.get(id)) {
      const n = degree.get(child) - 1;
      degree.set(child, n);
      if (!n) roots.push(byId.get(child));
    }
  if (roots.length !== tasks.length)
    throw Error(
      "Cycle detected, blocked tasks: " +
        tasks
          .filter((t) => degree.get(t.id))
          .map((t) => t.id)
          .join(", "),
    );
  return byId;
}
export function edges(tasks) {
  const children = new Map(),
    degree = new Map();
  for (const id of tasks.keys()) children.set(id, []);
  for (const { id, deps = [] } of tasks.values()) {
    degree.set(id, deps.length);
    for (const dep of deps) {
      if (!children.has(dep))
        throw Error("Unknown dependency " + dep + " for " + id);
      children.get(dep).push(id);
    }
  }
  return { children, degree };
}
export function compare(a, b) {
  return (
    (b.priority ?? 0) - (a.priority ?? 0) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}
export function pickNextReady(tasks) {
  return tasks.toSorted(compare)[0] ?? null;
}
