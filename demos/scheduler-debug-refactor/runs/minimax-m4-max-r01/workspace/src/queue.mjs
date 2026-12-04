/**
 * 严格并发闸门。
 *
 * 关键点：槽位在同步代码里获取（先 running += 1，再做任何 await），
 * 因此无论调用方如何交错微任务，同时执行的 fn 数量都不会超过 maxConcurrency。
 * 释放时若有人在等待，直接把槽位移交给等待者，running 不变。
 */
export class ConcurrencyQueue {
  constructor(maxConcurrency = 2) {
    if (!Number.isInteger(maxConcurrency) || maxConcurrency < 1) {
      throw new Error("maxConcurrency must be a positive integer");
    }
    this.maxConcurrency = maxConcurrency;
    this.running = 0;
    this.waiters = [];
  }

  /** 当前可用槽位数。 */
  get available() {
    return this.maxConcurrency - this.running;
  }

  /**
   * 在不超过并发上限的前提下执行 fn，并原样返回其结果。
   * @template T
   * @param {() => Promise<T>|T} fn
   * @returns {Promise<T>}
   */
  async run(fn) {
    if (this.running < this.maxConcurrency) {
      this.running += 1;
    } else {
      await new Promise((resolve) => this.waiters.push(resolve));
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
