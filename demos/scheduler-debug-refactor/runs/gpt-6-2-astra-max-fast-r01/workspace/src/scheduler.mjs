import { buildGraph } from "./dag.mjs";
import { ConcurrencyQueue } from "./queue.mjs";
import { runWithRetry } from "./retry.mjs";

class TaskTimeout extends Error {
  retryable = false;
}

export function createScheduler({ maxConcurrency = 2, store = null } = {}) {
  const queue = new ConcurrencyQueue(maxConcurrency);

  return {
    async run(tasks, { runId = "run-default" } = {}) {
      const { byId, children, remaining } = buildGraph(tasks);
      const state = Object.fromEntries(tasks.map(t => [t.id, { status: "pending", attempts: 0 }]));
      const done = Promise.withResolvers();
      let unfinished = tasks.length;
      let failed = false;

      function finish(id, result) {
        const updates = [[id, result]];
        while (updates.length) {
          const [parent, outcome] = updates.pop();
          if (state[parent].status === "skipped") continue;
          state[parent] = outcome;
          unfinished--;
          for (const child of children.get(parent)) {
            if (state[child].status !== "pending") continue;
            if (outcome.status !== "succeeded") {
              updates.push([child, { status: "skipped", attempts: 0, skippedBy: outcome.skippedBy ?? parent }]);
              continue;
            }
            const n = remaining.get(child) - 1;
            remaining.set(child, n);
            if (!n) schedule(byId.get(child));
          }
        }
        if (!unfinished) done.resolve();
      }

      async function execute(task) {
        const release = await queue.acquire(task);
        state[task.id].status = "running";
        const results = Object.fromEntries((task.deps ?? []).map(id => [id, state[id].value]));
        let unfinishedCall;
        async function attempt(number) {
          const controller = new AbortController();
          const work = Promise.resolve().then(() => task.run({
            taskId: task.id, runId, results, attempt: number, signal: controller.signal,
          }));
          if (!task.timeoutMs) return work;
          let timer;
          const deadline = new Promise((_, reject) => {
            timer = setTimeout(() => {
              unfinishedCall = work;
              const error = new TaskTimeout("Task " + task.id + " timed out");
              reject(error);
              controller.abort(error);
            }, task.timeoutMs);
          });
          try {
            return await Promise.race([work, deadline]);
          } finally {
            clearTimeout(timer);
          }
        }

        let outcome;
        try {
          const { value, attempts } = await runWithRetry(attempt, task.retry);
          outcome = { status: "succeeded", attempts, value };
        } catch (error) {
          failed = true;
          outcome = {
            status: error.cause instanceof TaskTimeout ? "timed_out" : "failed",
            attempts: error.attempts ?? 0, error: error.message,
          };
        }
        try {
          finish(task.id, outcome);
        } finally {
          // An abort signal is cooperative. Keep counting a timed-out call until it really exits.
          if (unfinishedCall) unfinishedCall.then(release, release);
          else release();
        }
      }

      function schedule(task) {
        state[task.id].status = "queued";
        execute(task).catch(done.reject);
      }

      for (const task of tasks) if (!remaining.get(task.id)) schedule(task);
      await done.promise;
      const summary = { runId, status: failed ? "failed" : "succeeded", tasks: state };
      if (store) await store.save(runId, summary);
      return summary;
    },
  };
}
