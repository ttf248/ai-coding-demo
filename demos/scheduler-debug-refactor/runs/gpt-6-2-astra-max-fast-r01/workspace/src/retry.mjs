import { setTimeout as sleep } from "node:timers/promises";

const timerLimit = 2 ** 31 - 1;

export function computeDelay(attempt, retry = {}) {
  const base = retry.baseDelayMs ?? 10;
  const cap = Math.min(retry.maxDelayMs ?? timerLimit, timerLimit);
  if (base === 0) return 0;
  return Math.min(cap, base * 2 ** attempt);
}

export async function runWithRetry(fn, retry = {}) {
  const maxRetries = retry.maxRetries ?? 0;
  if (!Number.isSafeInteger(maxRetries) || maxRetries < 0) throw new RangeError("invalid maxRetries");
  for (const value of [retry.baseDelayMs, retry.maxDelayMs]) {
    if (value !== undefined && (!Number.isFinite(value) || value < 0)) throw new RangeError("invalid retry delay");
  }
  for (let attempts = 1; ; attempts++) {
    try {
      return { value: await fn(attempts), attempts };
    } catch (cause) {
      if (cause?.retryable === false || attempts > maxRetries) {
        const error = new Error(cause?.message ?? String(cause), { cause });
        error.attempts = attempts;
        throw error;
      }
      await sleep(computeDelay(attempts - 1, retry));
    }
  }
}
