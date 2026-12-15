// Strict concurrency queue. A finished slot is handed directly to the next
// waiter so no microtask gap can let extra callers exceed maxConcurrency.
export class ConcurrencyQueue {
  constructor(maxConcurrency = 2) {
    if (!Number.isInteger(maxConcurrency) || maxConcurrency < 1) {
      throw new Error("maxConcurrency must be a positive integer");
    }
    this.maxConcurrency = maxConcurrency;
    this.running = 0;
    this.waiters = [];
  }

  async run(fn) {
    if (this.running >= this.maxConcurrency) {
      await new Promise((resolve) => this.waiters.push(resolve));
    } else {
      this.running += 1;
    }
    try {
      return await fn();
    } finally {
      const next = this.waiters.shift();
      if (next) next();
      else this.running -= 1;
    }
  }
}
