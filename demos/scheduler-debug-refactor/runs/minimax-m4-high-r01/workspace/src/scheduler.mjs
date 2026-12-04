import { validateGraph, pickNextReady } from "./dag.mjs";
import { ConcurrencyQueue } from "./queue.mjs";
import { runWithRetry } from "./retry.mjs";

const FAILED_STATES = new Set(["failed", "timed_out", "skipped"]);

export class TimeoutError extends Error {
  constructor(taskId, timeoutMs) {
    super(`Task "${taskId}" timed out after ${timeoutMs}ms`);
    this.name = "TimeoutError";
    this.code = "ETIMEDOUT";
    // 超时预算针对整个任务：超时后不再重试，直接进入 timed_out 终态。
    this.retryable = false;
  }
}

/**
 * 单次执行带超时。无论成功、失败还是超时都会清理定时器，不遗留悬空句柄。
 */
function withTimeout(fn, timeoutMs, taskId) {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return Promise.resolve().then(fn);
  }
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new TimeoutError(taskId, timeoutMs)), timeoutMs);
  });
  return Promise.race([Promise.resolve().then(fn), timeout]).finally(() => {
    clearTimeout(timer);
  });
}

export function createScheduler({ maxConcurrency = 2, store = null } = {}) {
  return {
    async run(tasks, { runId = "run-default" } = {}) {
      validateGraph(tasks);
      const queue = new ConcurrencyQueue(maxConcurrency);
      const state = new Map(
        tasks.map((t) => [t.id, { status: "pending", attempts: 0 }]),
      );
      const statusOf = (id) => state.get(id).status;
      const inFlight = new Set();
      let finish;
      const finished = new Promise((resolve) => {
        finish = resolve;
      });

      // 上游失败/超时/被跳过时，把所有直接与间接下游标记为 skipped。
      const propagateSkips = () => {
        let changed = true;
        while (changed) {
          changed = false;
          for (const task of tasks) {
            const entry = state.get(task.id);
            if (entry.status !== "pending") continue;
            const blocker = (task.deps || []).find((dep) =>
              FAILED_STATES.has(statusOf(dep)),
            );
            if (blocker) {
              entry.status = "skipped";
              entry.skippedBy = blocker;
              entry.error = `Skipped because upstream task "${blocker}" ended as ${statusOf(blocker)}`;
              changed = true;
            }
          }
        }
      };

      const executeTask = async (task) => {
        const entry = state.get(task.id);
        entry.status = "running";
        const ctx = {
          runId,
          taskId: task.id,
          results: Object.fromEntries(
            (task.deps || []).map((dep) => [dep, state.get(dep).value]),
          ),
        };
        const invoke = () =>
          withTimeout(() => task.run(ctx), task.timeoutMs, task.id);
        try {
          const { value, attempts } = await runWithRetry(invoke, task.retry);
          entry.status = "succeeded";
          entry.attempts = attempts;
          entry.value = value;
        } catch (err) {
          entry.status = err instanceof TimeoutError ? "timed_out" : "failed";
          entry.attempts = err?.attempts || 1;
          entry.error = err?.message ?? String(err);
        }
      };

      const tick = () => {
        propagateSkips();
        const pending = tasks.filter((t) => statusOf(t.id) === "pending");
        if (pending.length === 0 && inFlight.size === 0) {
          finish();
          return;
        }
        const ready = pending.filter((t) =>
          (t.deps || []).every((dep) => statusOf(dep) === "succeeded"),
        );
        // 严格按优先级顺序占用空闲槽位；槽位由 ConcurrencyQueue 兜底限流。
        while (ready.length > 0) {
          const free =
            queue.maxConcurrency - queue.running - queue.pending;
          if (free <= 0) break;
          const next = pickNextReady(ready);
          ready.splice(ready.indexOf(next), 1);
          state.get(next.id).status = "queued";
          const p = queue.run(() => executeTask(next)).finally(() => {
            inFlight.delete(p);
            tick();
          });
          inFlight.add(p);
        }
      };

      tick();
      await finished;

      const result = Object.fromEntries(state);
      const hasFailure = Object.values(result).some((s) =>
        FAILED_STATES.has(s.status),
      );
      const summary = {
        runId,
        status: hasFailure ? "failed" : "succeeded",
        tasks: result,
      };
      if (store) store.save(runId, summary);
      return summary;
    },
  };
}
