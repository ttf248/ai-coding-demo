import { validateGraph } from "./dag.mjs";
import { runWithRetry } from "./retry.mjs";

function invokeWithTimeout(task, ctx) {
  const timeoutMs = task.timeoutMs;
  if (!timeoutMs) return Promise.resolve().then(() => task.run(ctx));
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error(
        `Task "${task.id}" timed out after ${timeoutMs}ms`,
      );
      error.code = "TASK_TIMEOUT";
      error.timedOut = true;
      reject(error);
    }, timeoutMs);
  });
  return Promise.race([
    Promise.resolve().then(() => task.run(ctx)),
    timeoutPromise,
  ]).finally(() => clearTimeout(timer));
}

export function createScheduler({ maxConcurrency = 2, store = null } = {}) {
  if (!Number.isInteger(maxConcurrency) || maxConcurrency < 1) {
    throw new Error("maxConcurrency must be a positive integer");
  }
  return {
    async run(tasks, { runId = "run-default" } = {}) {
      validateGraph(tasks);
      const state = Object.fromEntries(
        tasks.map((t) => [t.id, { status: "pending", attempts: 0 }]),
      );

      const executeTask = async (task) => {
        const ctx = {
          runId,
          taskId: task.id,
          results: Object.fromEntries(
            (task.deps || []).map((dep) => [dep, state[dep]?.value]),
          ),
        };
        try {
          const { value, attempts } = await runWithRetry(
            () => invokeWithTimeout(task, ctx),
            task.retry,
          );
          return { status: "succeeded", attempts, value };
        } catch (err) {
          const isTimeout =
            err?.timedOut === true || err?.code === "TASK_TIMEOUT";
          return {
            status: isTimeout ? "timed_out" : "failed",
            attempts: err?.attempts || 1,
            error: err?.message || String(err),
          };
        }
      };

      await new Promise((resolve) => {
        let running = 0;
        const schedule = () => {
          // Propagate failures transitively to downstream dependents.
          let changed = true;
          while (changed) {
            changed = false;
            for (const task of tasks) {
              if (state[task.id].status !== "pending") continue;
              const blockedBy = (task.deps || []).find((dep) =>
                ["failed", "timed_out", "skipped"].includes(
                  state[dep]?.status,
                ),
              );
              if (blockedBy) {
                state[task.id] = {
                  status: "skipped",
                  attempts: 0,
                  skippedBy: blockedBy,
                  error: `Skipped: upstream task "${blockedBy}" ${state[blockedBy].status}`,
                };
                changed = true;
              }
            }
          }

          while (running < maxConcurrency) {
            const ready = tasks.filter(
              (t) =>
                state[t.id].status === "pending" &&
                (t.deps || []).every(
                  (dep) => state[dep].status === "succeeded",
                ),
            );
            if (ready.length === 0) break;
            ready.sort((a, b) => {
              const pa = Number.isFinite(a.priority) ? a.priority : 0;
              const pb = Number.isFinite(b.priority) ? b.priority : 0;
              if (pb !== pa) return pb - pa;
              return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
            });
            const task = ready[0];
            state[task.id] = { status: "running", attempts: 0 };
            running += 1;
            executeTask(task)
              .then((result) => {
                state[task.id] = result;
              })
              .catch((err) => {
                state[task.id] = {
                  status: "failed",
                  attempts: err?.attempts || 1,
                  error: err?.message || String(err),
                };
              })
              .finally(() => {
                running -= 1;
                schedule();
              });
          }

          const allDone = tasks.every(
            (t) =>
              !["pending", "queued", "running"].includes(state[t.id].status),
          );
          if (allDone && running === 0) resolve();
        };
        schedule();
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
