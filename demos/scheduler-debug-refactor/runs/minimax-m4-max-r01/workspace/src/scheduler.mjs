import { validateGraph, buildDependents, pickNextReady } from "./dag.mjs";
import { ConcurrencyQueue } from "./queue.mjs";
import { runWithRetry, TimeoutError } from "./retry.mjs";

/**
 * 单次尝试的超时保护。
 *
 * - 超时以 TimeoutError 立即结束（不可重试），并通过 AbortSignal 通知协作式任务。
 * - 无论成功、失败还是超时，finally 都会清理定时器，不留悬空句柄。
 * - 超时后底层任务若稍后拒绝，由 noop catch 兜住，不会变成 unhandledRejection。
 */
async function runWithTimeout(task, ctx) {
  if (!task.timeoutMs) return task.run(ctx);

  const controller = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new TimeoutError(`Task "${task.id}" timed out after ${task.timeoutMs}ms`));
    }, task.timeoutMs);
  });

  const work = Promise.resolve(task.run({ ...ctx, signal: controller.signal }));
  work.catch(() => {});

  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 创建调度器。
 *
 * @param {{ maxConcurrency?: number, store?: { save: Function } }} options
 */
export function createScheduler({ maxConcurrency = 2, store = null } = {}) {
  if (!Number.isInteger(maxConcurrency) || maxConcurrency < 1) {
    throw new Error("maxConcurrency must be a positive integer");
  }

  return {
    /**
     * 执行整个任务图。
     * @param {Array<object>} tasks
     * @param {{ runId?: string }} options
     * @returns {Promise<{ runId: string, status: string, tasks: Record<string, object> }>}
     */
    async run(tasks, { runId = "run-default" } = {}) {
      validateGraph(tasks);
      const dependents = buildDependents(tasks);
      const queue = new ConcurrencyQueue(maxConcurrency);

      const state = new Map(tasks.map((task) => [task.id, { status: "pending", attempts: 0 }]));
      const values = new Map(); // 成功任务的返回值，供下游 ctx.results 读取
      let unsettled = tasks.length; // 仍处于 pending / running 的任务数
      let active = 0; // 已启动但尚未结算（settle）的任务数
      let finish;
      const finished = new Promise((resolve) => {
        finish = resolve;
      });

      const isReady = (task) =>
        (task.deps ?? []).every((dep) => state.get(dep).status === "succeeded");

      /** 任务最终失败后，把它所有直接与间接下游标记为 skipped，并记录根因任务。 */
      const skipDownstream = (rootId, reason) => {
        const frontier = [...(dependents.get(rootId) ?? [])];
        while (frontier.length > 0) {
          const id = frontier.shift();
          if (state.get(id).status !== "pending") continue;
          state.set(id, {
            status: "skipped",
            attempts: 0,
            skippedBy: rootId,
            error: `Skipped because dependency "${rootId}" ${reason}`,
          });
          unsettled -= 1;
          frontier.push(...(dependents.get(id) ?? []));
        }
      };

      const settle = (task, outcome) => {
        active -= 1;
        state.set(task.id, outcome);
        if (outcome.status === "succeeded") {
          values.set(task.id, outcome.value);
        } else {
          skipDownstream(task.id, outcome.status === "timed_out" ? "timed out" : "failed");
        }
        unsettled -= 1;
        if (unsettled === 0) {
          finish();
          return;
        }
        pump();
      };

      /** 执行单个任务（含重试与超时），总是 resolve 为结果对象，不向外抛错。 */
      const executeTask = async (task) => {
        const ctx = {
          runId,
          taskId: task.id,
          results: Object.fromEntries((task.deps ?? []).map((dep) => [dep, values.get(dep)])),
        };
        const invoke = (attempt) => runWithTimeout(task, { ...ctx, attempt });
        try {
          const { value, attempts } = await runWithRetry(invoke, task.retry);
          return { status: "succeeded", attempts, value };
        } catch (caught) {
          const error = caught instanceof Error ? caught : new Error(String(caught));
          return {
            status: error.timedOut ? "timed_out" : "failed",
            attempts: error.attempts ?? 1,
            error: error.message,
          };
        }
      };

      /**
       * 把空闲槽位填满。每次都重新按优先级挑"当前就绪"的任务，
       * 因此后来就绪的高优先级任务不会被早先排队的低优先级任务挡住。
       * task.run 在槽位计数增加之后的同步代码里被调用，上限不会被突破。
       */
      function pump() {
        while (queue.available > 0) {
          const ready = tasks.filter((task) => state.get(task.id).status === "pending" && isReady(task));
          const next = pickNextReady(ready);
          if (!next) break;
          state.set(next.id, { status: "running", attempts: 0 });
          active += 1;
          queue.run(() => executeTask(next)).then(
            (outcome) => settle(next, outcome),
            (error) =>
              settle(next, { status: "failed", attempts: 1, error: error?.message ?? String(error) }),
          );
        }

        // 防御：校验通过的无环图不会走到这里。万一出现"没有任务在跑、也没有任务可启动"
        // 却仍有未决任务，不能让 run() 永远挂起。
        // 注意必须用 active（已启动未结算）而不是 queue.running：任务执行完、槽位已释放，
        // 但它的结算回调可能还在微任务队列里排队，此时 queue.running 已经是 0。
        if (active === 0 && unsettled > 0) {
          for (const task of tasks) {
            if (state.get(task.id).status !== "pending") continue;
            state.set(task.id, {
              status: "skipped",
              attempts: 0,
              error: "Skipped because its dependencies never completed",
            });
            unsettled -= 1;
          }
          finish();
        }
      }

      pump();
      await finished;

      const tasksResult = Object.fromEntries(state);
      const hasFailure = Object.values(tasksResult).some(
        (task) => task.status === "failed" || task.status === "timed_out",
      );
      const summary = {
        runId,
        status: hasFailure ? "failed" : "succeeded",
        tasks: tasksResult,
      };
      if (store) store.save(runId, summary);
      return summary;
    },
  };
}
