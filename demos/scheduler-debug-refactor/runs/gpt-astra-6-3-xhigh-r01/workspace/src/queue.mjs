import { compare } from "./dag.mjs";
export class ConcurrencyQueue {
  constructor(maxConcurrency = 2) {
    if (!Number.isSafeInteger(maxConcurrency) || maxConcurrency < 1)
      throw Error("Invalid maxConcurrency");
    this.maxConcurrency = maxConcurrency;
    this.running = 0;
    this.waiters = [];
  }
  async run(fn, task = { id: "" }) {
    if (this.running < this.maxConcurrency) this.running++;
    else await new Promise((resolve) => this.waiters.push({ task, resolve }));
    try {
      return await fn();
    } finally {
      // Transfer the reserved slot before waking its next owner.
      if (!this.waiters.length) this.running--;
      else
        this.waiters
          .sort((a, b) => compare(a.task, b.task))
          .shift()
          .resolve();
    }
  }
}
