import { compareReady } from "./dag.mjs";

export class ConcurrencyQueue {
  constructor(maxConcurrency = 2) {
    if (!Number.isInteger(maxConcurrency) || maxConcurrency < 1) {
      throw new RangeError("maxConcurrency must be a positive integer");
    }
    this.maxConcurrency = maxConcurrency;
    this.running = 0;
    this.waiters = [];
    this.scheduled = false;
  }

  acquire(task) {
    return new Promise(resolve => {
      this.waiters.push({ task, resolve });
      this.wake();
    });
  }

  wake() {
    if (this.scheduled || this.running >= this.maxConcurrency || !this.waiters.length) return;
    this.scheduled = true;
    queueMicrotask(() => {
      this.scheduled = false;
      this.waiters.sort((a, b) => compareReady(b.task, a.task));
      while (this.running < this.maxConcurrency && this.waiters.length) {
        const { resolve } = this.waiters.pop();
        this.running++;
        resolve(() => {
          this.running--;
          this.wake();
        });
      }
    });
  }

  async run(fn) {
    const release = await this.acquire({ id: "" });
    try {
      return await fn();
    } finally {
      release();
    }
  }
}
