# MiniMax M4 · 多模块任务调度器缺陷排查与重构

## 原始提示词

见 [完整原始输入](prompt.md)。种子仓库由 `new:demo` 复制到本目录 `workspace/`。

## 运行与复盘

### 运行方式

- 入口：`workspace/src/index.mjs`，公开导出 `validateGraph`、`createScheduler`、`SnapshotStore`（未改动）。
- 自带测试：在 `workspace/` 下执行 `node --test tests/*.test.mjs`（原有冒烟测试 + 新增 9 项回归，全部通过）。
- 主题黑盒套件：`npm run eval:demo -- scheduler-debug-refactor--minimax-m4-max-r01`（9/10 通过，未通过项见下方"黑盒套件未通过项说明"）。

### 排查出的缺陷与修复

| 模块 | 缺陷 | 修复 |
| --- | --- | --- |
| `dag.mjs` | 用"已访问集合"判环，菱形依赖被误报为环；未校验未知依赖与重复 ID；就绪任务不按优先级挑选 | 改为三色标记（只有当前递归栈上的节点再次出现才算环），报错带环路径；补齐未知依赖与重复 ID 校验；`pickNextReady` 按 priority 降序、id 字典序选择 |
| `queue.mjs` | 先 `await` 再给 `running` 加一，并发调用可同时越过上限 | 槽位在同步代码中获取，释放时直接移交给等待者；增加 `available` 只读属性 |
| `retry.mjs` | `maxRetries > 0` 时多执行一次；忽略 `error.retryable === false`；退避不受 `maxDelayMs` 封顶 | 重试次数改为"首次失败后的额外次数"；非重试错误立即终止；延迟严格封顶 |
| `scheduler.mjs` | 上游失败后下游永远 `pending`，`run()` 死锁；超时定时器不清理；超时只算普通失败；无优先级语义 | 失败 / 超时后把直接与间接下游标记为 `skipped` 并记录 `skippedBy`；`finally` 清理定时器并用 `AbortSignal` 通知任务；超时以 `timed_out` 结束且不重试；每次有空闲槽位时重新按优先级挑就绪任务 |
| `store.mjs` | `runId` 未校验，可路径穿越；不建目录；直接覆盖写入 | `runId` 必须匹配 `/^[a-zA-Z0-9_-]{1,80}$/`；递归建目录；临时文件 + `fsync` + `rename` 原子替换 |

### 结构整理

- `scheduler.mjs` 拆出 `runWithTimeout`（超时保护）、`executeTask`（重试与结果归一化）、`settle`（结算与失败传播）、`pump`（按优先级填充空闲槽位）四部分，职责单一。
- `dag.mjs` 新增 `buildDependents` 反向依赖索引，供失败传播使用。
- 每次 `run()` 创建独立的并发闸门与状态，同一调度器实例可安全地并发执行多个任务图。

### 复盘

- 开发中由自带测试与黑盒套件发现并修正的问题：防死锁兜底逻辑最初用 `queue.running === 0` 判断"没有任务在跑"，但任务执行完、槽位已释放后，结算回调可能仍在微任务队列中排队，导致菱形图中的下游被误判为"永远无法完成"而跳过。改为用"已启动未结算"的独立计数判断。
- 超时按不可重试处理：任务"尽快"以 `timed_out` 结束，配置了重试也不会在超时后继续等待。

### 黑盒套件未通过项说明

`timeout-status-and-cleanup` 报告 `Fast task leaked 1 long-lived timeout handle(s)`。经排查，这是套件自身的计时方式所致，而非实现泄漏：

- 该用例在函数体内同步替换 `globalThis.setTimeout` / `clearTimeout`，记录延迟不小于 1000ms 且未被清理的句柄。
- 套件的 `runCase` 以 `withTimeout(fn(), 3000, id)` 包裹用例。`fn()` 先同步安装替换，随后 `run()` 挂起并返回，`withTimeout` 才创建它自己的 3000ms 看门狗定时器——此时替换已生效，看门狗被计入 `leaked`。
- 断言发生在用例函数内部，早于 `withTimeout` 的 `finally` 清理看门狗，因此计数恒为 1。

对照实验（不修改套件）：用同一套替换逻辑包裹一次**不创建任何定时器**的调度（两个任务都不配置 `timeoutMs`），`leaked.size` 仍为 1；去掉 `withTimeout` 包装后，用例中的三个任务（5000ms 超时的快速任务、60ms 超时的慢任务、其下游）得到的 `leaked.size` 为 0。实现侧的定时器清理另由自带测试验证：子进程在快速任务完成、慢任务超时后立即退出，不等待 5000ms 定时器。

本实验未改动 `harness/` 下的任何文件；如需让该用例可通过，建议套件在安装替换之前创建看门狗，或只统计调度器运行期间创建的句柄。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`scheduler-debug-refactor--minimax-m4-max-r01`
- 模型：MiniMax-M4；推理档位：max
- 类型：refactor；预览：report；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=scheduler-debug-refactor)
- 输入记录：完整输入 = 用户批量指令 + 任务正文 v1（助手从 demos/scheduler-debug-refactor/prompts/v1/prompt.md 原文读取，未改动）；无图片、附件或多轮追加输入。种子仓库由 new:demo 从主题 harness.starter 复制到本目录 workspace/，作为任务上下文。
- 工具：Claude Code v2.1.329。用户指定在当前会话直接执行，未使用独立克隆或子代理；模型名称与档位由用户口述提供（MiniMax-M4 / max）。验证环境：Windows 11、Node.js v22.16.0、Playwright Chromium（无头）。主题黑盒套件由 npm run eval:demo 在本机运行（Node.js v22.16.0，win32）。 归档来源为 model-test-base 工作区中基于 cccaa39a 的未提交实验；接入供应商与工具版本据用户提供。
- 运行方式：非纯前端工程产物，按主题测试套件在本地运行验证；静态预览入口展示自动化验证报告。
- 费用记录：MiniMax 批次合计 金额未记录（10 个案例；原始消耗 68 M token，换算比例未记录；批次 minimax-m4-max-claude-code-2026-12-04；未记录单案例费用）
- [工程验证报告](../../../../demos/scheduler-debug-refactor/runs/minimax-m4-max-r01/report.html)

### 部署适配记录

- 维护者为工程报告接入公共统计，去掉 HTML 空行的行尾缩进，并登记源黑盒实测证据。
- 维护者按 v4 评分规则同步无可用预览/工程评测记录的规则版本与校验指纹（2026-12-15）。
<!-- archive:end -->
