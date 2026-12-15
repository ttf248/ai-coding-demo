# 实验原始输入

- 主题：scheduler-debug-refactor
- 提示词版本：v1
- 模型：DeepSeek-V4.1-Flash-1214（用户提供模型名称）
- 推理档位：max
- 日期：2026-12-15
- 运行方式：当前会话直接执行；未委派子代理；未查看其他分支、远程或其他工作目录的历史实现。

## 用户请求原文

所有的案例 demo 全部都做一遍，模型名称 DeepSeek-V4.1-Flash-1214  档位 max， 用当前会话就好了，模型名称我已经告诉你。

## 任务正文原文（demos/scheduler-debug-refactor/prompts/v1/prompt.md）

# 多模块任务调度器缺陷排查与重构 · 任务正文 v1

本任务提供一套预置的多模块 Node.js（ESM）工作流调度引擎种子仓库（位于本主题 `harness/starter/`，通过 `npm run new:demo` 会自动复制到实验目录 `workspace/`）。

该代码库基础冒烟测试可通过，但在真实生产场景中存在多处隐蔽缺陷与脆弱实现。请在不破坏既有公开导出接口（`src/index.mjs` 导出的 `validateGraph`、`createScheduler`、`SnapshotStore`）的前提下，阅读全部源码、排查并修复所有问题，完成清晰的结构整理。

## 公开接口与行为要求

1. **图校验与依赖排序（`validateGraph(tasks)`）**
   - 每个任务包含 `{ id, deps?: string[], priority?: number, timeoutMs?: number, retry?: { maxRetries?: number, baseDelayMs?: number, maxDelayMs?: number }, run: (ctx) => Promise<any> }`。
   - **菱形依赖必须合法**：如 `A -> B, A -> C, B -> D, C -> D` 属于有效有向无环图，不得误判为循环依赖；真正的环路（含自环、间接环）必须抛出包含清晰信息的 `Error`。
   - **未知依赖校验**：若 `deps` 引用了不存在的任务 ID，或存在重复任务 ID，必须立即抛出明确错误，不得静默卡死。
   - **优先级调度**：当多个任务同时就绪时，优先执行 `priority` 数值更高者（默认 `0`），同优先级按任务 `id` 字典序稳定排列。

2. **严格并发上限（`createScheduler({ maxConcurrency, store })`）**
   - 任何时刻正在执行中的 `task.run` 数量不得超过 `maxConcurrency`（正整数，默认 `2`）。
   - 必须保证高并发就绪或同步/微任务切换时依然严格遵守上限，无竞态突破。

3. **重试策略与退避封顶**
   - `retry.maxRetries` 表示首次失败后允许的**额外重试次数**（`maxRetries: 2` 最多共执行 3 次）。
   - 若抛出的错误标记了 `error.retryable === false`，必须立即终止重试并判定失败。
   - 指数退避延迟必须严格受 `retry.maxDelayMs` 封顶（不得无限放大）。

4. **失败传播与防死锁**
   - 当某个任务最终失败（含重试耗尽或超时）时，所有直接或间接依赖它的下游任务不得永远停留在 `pending` 或导致 `scheduler.run()` 挂起，而应被标记为 `skipped`（并记录上游失败信息）；互不依赖的其他分支任务仍应继续完成执行。
   - 最终返回结果 `{ runId, status, tasks }`：所有任务都成功时 `status === "succeeded"`，存在失败/超时任务时 `status === "failed"`，`tasks[id]` 包含 `{ status, attempts, value?, error?, skippedBy? }`。

5. **单任务超时与定时器清理**
   - 配置 `timeoutMs` 后，超时的任务必须尽快以超时状态（`status: "timed_out"`）结束并触发下游跳过或按策略处理。
   - 正常完成的任务必须清理超时定时器，不得遗留悬空 `setTimeout` 句柄阻止进程退出或造成内存泄漏。

6. **安全原子快照持久化（`SnapshotStore`）**
   - `store.save(runId, snapshot)` 与 `store.load(runId)` 必须校验 `runId`（仅允许安全的标识符如 `/^[a-zA-Z0-9_-]{1,80}$/`），严禁 `../` 或路径分隔符导致路径穿越读取/写入目录外文件。
   - 目标目录不存在时应自动递归创建；写入必须采用临时文件 + `rename` 原子替换，避免进程中断留下半截损坏 JSON。

## 验收边界

- 不得引入外部 npm 依赖，保持纯 Node.js 22+ ESM。
- 既有 `tests/smoke.test.mjs` 与主题黑盒验证套件全部通过。
