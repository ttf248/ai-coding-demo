// Retry helper with exponential backoff, capped delay and non-retryable errors.

/**
 * 第 attempt 次重试（0-based）前的等待时间：base * 2^attempt，并受 maxDelayMs 封顶。
 */
export function computeDelay(attempt, retry = {}) {
  const base = retry.baseDelayMs ?? 10;
  const raw = base * Math.pow(2, attempt);
  const cap = retry.maxDelayMs;
  if (Number.isFinite(cap) && cap >= 0) return Math.min(raw, cap);
  return raw;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * 执行 fn(attempt)，最多 1 + maxRetries 次。
 * - 错误标记 retryable === false 时立即终止。
 * - 耗尽后抛出携带 attempts 属性的 Error（保留原始错误对象）。
 */
export async function runWithRetry(fn, retry = {}) {
  const maxRetries = Number.isInteger(retry.maxRetries) && retry.maxRetries > 0
    ? retry.maxRetries
    : 0;
  let attempts = 0;
  for (;;) {
    attempts += 1;
    try {
      const value = await fn(attempts);
      return { value, attempts };
    } catch (err) {
      const exhausted = attempts > maxRetries;
      if (exhausted || err?.retryable === false) {
        const wrapped = err instanceof Error ? err : new Error(String(err));
        wrapped.attempts = attempts;
        throw wrapped;
      }
      await sleep(computeDelay(attempts - 1, retry));
    }
  }
}
