const MAX_TIMEOUT_DELAY_MS = 2_147_483_647; // setTimeout 的上限

/** 任务超时错误。超时视为不可重试：任务必须尽快以 timed_out 结束。 */
export class TimeoutError extends Error {
  constructor(message) {
    super(message);
    this.name = "TimeoutError";
    this.timedOut = true;
    this.retryable = false;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const toError = (value) => (value instanceof Error ? value : new Error(String(value)));

/**
 * 第 attempt 次失败后的退避延迟：baseDelayMs * 2^attempt，并严格受 maxDelayMs 封顶。
 * @param {number} attempt 0 表示首次失败后的第一次重试
 * @param {{ baseDelayMs?: number, maxDelayMs?: number }} retry
 * @returns {number} 毫秒
 */
export function computeDelay(attempt, retry = {}) {
  const base = retry.baseDelayMs ?? 10;
  const exponent = Math.max(0, attempt);
  let delay = base * Math.pow(2, exponent);
  if (Number.isFinite(retry.maxDelayMs)) delay = Math.min(delay, Math.max(0, retry.maxDelayMs));
  return Math.min(delay, MAX_TIMEOUT_DELAY_MS);
}

/**
 * 带重试地执行 fn。
 *
 * - maxRetries 是首次失败后允许的额外重试次数：maxRetries = 2 时最多执行 3 次。
 * - 错误标记 retryable === false 时立即终止，不再重试。
 * - 抛出前在错误对象上记录 attempts（实际执行次数）。
 *
 * @param {(attempt: number) => Promise<any>} fn
 * @param {{ maxRetries?: number, baseDelayMs?: number, maxDelayMs?: number }} retry
 * @returns {Promise<{ value: any, attempts: number }>}
 */
export async function runWithRetry(fn, retry = {}) {
  const maxRetries = Number.isInteger(retry.maxRetries) && retry.maxRetries > 0 ? retry.maxRetries : 0;
  let attempts = 0;
  let lastError;

  for (;;) {
    attempts += 1;
    try {
      const value = await fn(attempts);
      return { value, attempts };
    } catch (caught) {
      lastError = toError(caught);
      const canRetry = attempts <= maxRetries && caught?.retryable !== false;
      if (!canRetry) break;
      await sleep(computeDelay(attempts - 1, retry));
    }
  }

  lastError.attempts = attempts;
  throw lastError;
}
