// DAG validation and deterministic ready-task ordering.
export function validateGraph(tasks) {
  if (!Array.isArray(tasks) || tasks.length === 0) {
    throw new Error("tasks must be a non-empty array");
  }
  const byId = new Map();
  for (const task of tasks) {
    if (!task || typeof task !== "object" || typeof task.id !== "string" || !task.id.trim()) {
      throw new Error("Each task must have a non-empty string id");
    }
    if (typeof task.run !== "function") {
      throw new Error(`Task "${task.id}" must provide a run function`);
    }
    if (task.deps !== undefined && !Array.isArray(task.deps)) {
      throw new Error(`Task "${task.id}" deps must be an array`);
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

  // 0 = unvisited, 1 = visiting (active recursion stack), 2 = done.
  const color = new Map();
  const visit = (id, trail) => {
    const state = color.get(id) || 0;
    if (state === 2) return;
    if (state === 1) {
      const cycle = [...trail.slice(trail.indexOf(id)), id].join(" -> ");
      throw new Error(`Cycle detected in task graph: ${cycle}`);
    }
    color.set(id, 1);
    trail.push(id);
    for (const dep of byId.get(id).deps || []) {
      visit(dep, trail);
    }
    trail.pop();
    color.set(id, 2);
  };
  for (const task of tasks) visit(task.id, []);
  return byId;
}

export function pickNextReady(readyTasks) {
  if (!Array.isArray(readyTasks) || readyTasks.length === 0) return null;
  let best = readyTasks[0];
  for (let i = 1; i < readyTasks.length; i++) {
    const candidate = readyTasks[i];
    const candPriority = Number.isFinite(candidate.priority) ? candidate.priority : 0;
    const bestPriority = Number.isFinite(best.priority) ? best.priority : 0;
    if (
      candPriority > bestPriority ||
      (candPriority === bestPriority &&
        String(candidate.id) < String(best.id))
    ) {
      best = candidate;
    }
  }
  return best;
}
