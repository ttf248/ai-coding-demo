import { edges, validateGraph, compare } from "./dag.mjs";
import { ConcurrencyQueue } from "./queue.mjs";
import { runWithRetry } from "./retry.mjs";
class Timeout extends Error {
  retryable = false;
}
function invoke(queue, task, ctx) {
  const result = Promise.withResolvers();
  // Notify the DAG of a timeout immediately. Only release the slot when run actually settles.
  queue
    .run(async () => {
      const controller = new AbortController();
      let timer;
      try {
        if (task.timeoutMs)
          timer = setTimeout(() => {
            const err = new Timeout("Task timed out: " + task.id);
            clearTimeout(timer);
            result.reject(err);
            controller.abort(err);
          }, task.timeoutMs);
        result.resolve(await task.run({ ...ctx, signal: controller.signal }));
      } catch (e) {
        result.reject(e);
      } finally {
        clearTimeout(timer);
      }
    }, task)
    .catch(result.reject);
  return result.promise;
}
export function createScheduler({ maxConcurrency = 2, store = null } = {}) {
  const queue = new ConcurrencyQueue(maxConcurrency);
  return {
    async run(tasks, { runId = "run-default" } = {}) {
      const byId = validateGraph(tasks),
        { children, degree } = edges(byId);
      const state = Object.fromEntries(
        tasks.map((t) => [t.id, { status: "pending", attempts: 0 }]),
      );
      const ready = tasks.filter((t) => degree.get(t.id) === 0),
        running = new Set();
      let failed = false;
      async function execute(task) {
        const { id, deps = [] } = task;
        state[id].status = "running";
        const results = Object.fromEntries(
          deps.map((d) => [d, state[d].value]),
        );
        try {
          const out = await runWithRetry(
            (attempt) =>
              invoke(queue, task, { runId, taskId: id, results, attempt }),
            task.retry,
          );
          state[id] = { status: "succeeded", ...out };
          for (const child of children.get(id)) {
            degree.set(child, degree.get(child) - 1);
            if (!degree.get(child)) ready.push(byId.get(child));
          }
        } catch (e) {
          failed = true;
          state[id] = {
            status: e.cause instanceof Timeout ? "timed_out" : "failed",
            attempts: e.attempts ?? 0,
            error: e.message,
          };
          const blocked = [id];
          for (const parent of blocked)
            for (const child of children.get(parent)) {
              if (state[child].status !== "pending") continue;
              state[child] = {
                status: "skipped",
                attempts: 0,
                skippedBy: id,
                error: "Dependency failed: " + id,
              };
              blocked.push(child);
            }
        }
      }
      while (ready.length || running.size) {
        ready.sort(compare);
        while (ready.length && running.size < maxConcurrency) {
          const task = ready.shift();
          const work = execute(task).finally(() => running.delete(work));
          running.add(work);
        }
        await Promise.race(running);
      }
      const summary = {
        runId,
        status: failed ? "failed" : "succeeded",
        tasks: state,
      };
      if (store) await store.save(runId, summary);
      return summary;
    },
  };
}
