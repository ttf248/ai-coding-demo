import { validateGraph, pickNextReady } from "./dag.mjs";
import { ConcurrencyQueue } from "./queue.mjs";
import { runWithRetry } from "./retry.mjs";

export function createScheduler({ maxConcurrency = 2, store = null } = {}) {
  return {
    async run(tasks, { runId = "run-default" } = {}) {
      const byId = validateGraph(tasks);
      const queue = new ConcurrencyQueue(maxConcurrency);
      const state = Object.fromEntries(
        tasks.map((t) => [t.id, { status: "pending", attempts: 0 }]),
      );
      const completed = new Set();

      const executeTask = async (task) => {
        state[task.id].status = "running";
        const ctx = {
          runId,
          taskId: task.id,
          results: Object.fromEntries(
            (task.deps || []).map((dep) => [dep, state[dep]?.value]),
          ),
        };
        const invoke = () => {
          if (!task.timeoutMs) return task.run(ctx);
          // Bug: timer is never cleared on success and error does not mark timed_out
          return Promise.race([
            task.run(ctx),
            new Promise((_, reject) =>
              setTimeout(() => reject(new Error("Task timed out")), task.timeoutMs),
            ),
          ]);
        };
        try {
          const { value, attempts } = await runWithRetry(invoke, task.retry);
          state[task.id] = { status: "succeeded", attempts, value };
          completed.add(task.id);
        } catch (err) {
          state[task.id] = {
            status: "failed",
            attempts: err.attempts || 1,
            error: err.message,
          };
          // Bug: downstream tasks depending on this failed task are never skipped,
          // causing the scheduling loop to deadlock!
        }
      };

      const inFlight = new Set();
      await new Promise((resolve) => {
        const tick = () => {
          const remaining = tasks.filter(
            (t) => state[t.id].status === "pending",
          );
          if (remaining.length === 0 && inFlight.size === 0) {
            resolve();
            return;
          }
          const ready = remaining.filter((t) =>
            (t.deps || []).every((dep) => completed.has(dep)),
          );
          while (ready.length > 0) {
            const next = pickNextReady(ready);
            if (!next) break;
            ready.splice(ready.indexOf(next), 1);
            state[next.id].status = "queued";
            const p = queue
              .run(() => executeTask(next))
              .finally(() => {
                inFlight.delete(p);
                tick();
              });
            inFlight.add(p);
          }
        };
        tick();
      });

      const hasFailure = Object.values(state).some(
        (s) => s.status === "failed" || s.status === "timed_out",
      );
      const summary = {
        runId,
        status: hasFailure ? "failed" : "succeeded",
        tasks: state,
      };
      if (store) store.save(runId, summary);
      return summary;
    },
  };
}
