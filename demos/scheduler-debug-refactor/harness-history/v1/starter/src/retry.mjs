// Retry helper (contains intentional backoff cap & non-retryable bugs)
export function computeDelay(attempt, retry = {}) {
  const base = retry.baseDelayMs ?? 10;
  // Bug: ignores retry.maxDelayMs cap
  return base * Math.pow(2, attempt);
}

export async function runWithRetry(fn, retry = {}) {
  const maxRetries = retry.maxRetries ?? 0;
  let attempts = 0;
  let lastError;
  // Bug: runs maxRetries + 2 times when maxRetries > 0 and ignores error.retryable === false
  while (attempts <= maxRetries + (maxRetries > 0 ? 1 : 0)) {
    attempts += 1;
    try {
      const value = await fn(attempts);
      return { value, attempts };
    } catch (err) {
      lastError = err;
      if (attempts > maxRetries + (maxRetries > 0 ? 1 : 0)) break;
      const delay = computeDelay(attempts - 1, retry);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  const wrapped = lastError instanceof Error ? lastError : new Error(String(lastError));
  wrapped.attempts = attempts;
  throw wrapped;
}
