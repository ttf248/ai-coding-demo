// Retry helper with capped exponential backoff and retryable=false support.
export function computeDelay(attempt, retry = {}) {
  const base = Number.isFinite(retry.baseDelayMs) ? Math.max(0, retry.baseDelayMs) : 10;
  const raw = base * Math.pow(2, Math.max(0, attempt));
  const cap = retry.maxDelayMs;
  if (Number.isFinite(cap)) return Math.min(raw, Math.max(0, cap));
  return raw;
}

export async function runWithRetry(fn, retry = {}) {
  const maxRetries = Number.isInteger(retry.maxRetries)
    ? Math.max(0, retry.maxRetries)
    : 0;
  let attempts = 0;
  let lastError;
  while (attempts <= maxRetries) {
    attempts += 1;
    try {
      const value = await fn(attempts);
      return { value, attempts };
    } catch (err) {
      lastError = err;
      if (err && err.retryable === false) break;
      if (attempts > maxRetries) break;
      const delay = computeDelay(attempts - 1, retry);
      if (delay > 0) {
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }
  const wrapped =
    lastError instanceof Error ? lastError : new Error(String(lastError));
  wrapped.attempts = attempts;
  throw wrapped;
}
