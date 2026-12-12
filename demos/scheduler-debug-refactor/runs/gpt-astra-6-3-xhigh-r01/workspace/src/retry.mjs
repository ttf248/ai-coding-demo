import { setTimeout as sleep } from "node:timers/promises";
export function computeDelay(attempt, retry = {}) {
  const base = retry.baseDelayMs ?? 10;
  return Math.max(
    0,
    Math.min(
      retry.maxDelayMs ?? 2147483647,
      2147483647,
      base ? base * 2 ** attempt : 0,
    ),
  );
}
export async function runWithRetry(fn, retry = {}) {
  const limit = retry.maxRetries ?? 0;
  if (!Number.isSafeInteger(limit) || limit < 0)
    throw Error("Invalid maxRetries");
  for (let attempts = 1; ; attempts++) {
    try {
      return { value: await fn(attempts), attempts };
    } catch (err) {
      if (err?.retryable === false || attempts > limit)
        throw Object.assign(
          new Error(err?.message ?? String(err), { cause: err }),
          { attempts },
        );
      await sleep(computeDelay(attempts - 1, retry));
    }
  }
}
