// Strict concurrency limiter.
//
// 不变量：任何时刻 running <= maxConcurrency。
// 槽位采用“交接”而不是“释放后重新竞争”：任务结束时如果还有等待者，
// 直接把槽位移交给队首等待者（不经过 running-- 再 running++），
// 因此即使新的调用者在同一轮微任务中插入，也无法抢占已承诺的槽位。
export class ConcurrencyQueue {
  constructor(maxConcurrency = 2) {
    if (!Number.isInteger(maxConcurrency) || maxConcurrency < 1) {
      throw new Error("maxConcurrency must be a positive integer");
    }
    this.maxConcurrency = maxConcurrency;
    this.running = 0;
    this.waiters = [];
  }

  get pending() {
    return this.waiters.length;
  }

  async run(fn) {
    if (this.waiters.length === 0 && this.running < this.maxConcurrency) {
      this.running += 1;
    } else {
      await new Promise((resolve) => this.waiters.push(resolve));
    }
    try {
      return await fn();
    } finally {
      const next = this.waiters.shift();
      if (next) {
        next(); // 槽位直接交接，running 保持不变
      } else {
        this.running -= 1;
      }
    }
  }
}
