// Concurrency queue (contains intentional race condition)
export class ConcurrencyQueue {
  constructor(maxConcurrency = 2) {
    this.maxConcurrency = maxConcurrency;
    this.running = 0;
    this.waiters = [];
  }

  async run(fn) {
    if (this.running >= this.maxConcurrency) {
      await new Promise((resolve) => this.waiters.push(resolve));
    }
    // Bug: yielding before incrementing running allows concurrent callers
    // to slip past maxConcurrency simultaneously.
    await Promise.resolve();
    this.running += 1;
    try {
      return await fn();
    } finally {
      this.running -= 1;
      const next = this.waiters.shift();
      if (next) next();
    }
  }
}
