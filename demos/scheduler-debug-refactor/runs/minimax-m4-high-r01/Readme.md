# 多模块任务调度器缺陷排查与重构 · MiniMax-M4 high

## 原始提示词

见 [完整原始输入](prompt.md)（与主题任务正文 `prompts/v1` 原文一致）。种子仓库由 `new:demo` 复制到 `workspace/`。

## 批量指令

> 所有的案例 demo 全部都做一遍，模型名称 MiniMax-M4 档位 high， 用当前会话就好了，模型名称我已经告诉你。

本轮按 `npm run topics:active` 列出的参与主题逐个执行；未委派子代理。

## 运行方式

```bash
cd workspace
npm test          # 既有冒烟测试 + 新增回归测试
```

## 排查与修复

| 模块 | 缺陷 | 修复 |
| --- | --- | --- |
| `dag.mjs` | 用跨分支的 `seen` 集合判环，菱形依赖被误判为循环；不校验未知依赖与重复 ID；就绪任务不按优先级 | 改为三色标记（只在当前递归栈判定回边），补充重复 ID / 未知依赖校验，错误信息包含环路径；`pickNextReady` 按 `priority` 降序、`id` 升序选择 |
| `queue.mjs` | `await` 之后才递增 `running`，并发调用者可同时越过上限 | 槽位“交接”而非“释放后竞争”：任务结束时把槽位直接交给队首等待者，`running` 不变 |
| `retry.mjs` | `maxRetries > 0` 时多执行一次；忽略 `retryable === false`；退避不封顶 | 最多执行 `1 + maxRetries` 次；`retryable === false` 立即终止；延迟受 `maxDelayMs` 封顶 |
| `scheduler.mjs` | 上游失败后下游永远 `pending`，`run()` 挂起；超时定时器不清理且超时只算普通失败 | 失败/超时后把直接与间接下游标记为 `skipped` 并记录 `skippedBy`；超时使用 `TimeoutError`，终态为 `timed_out`；`withTimeout` 在 `finally` 中清理定时器 |
| `store.mjs` | `runId` 未校验可路径穿越；不建目录；直接写入非原子 | `runId` 白名单 `/^[a-zA-Z0-9_-]{1,80}$/`；`mkdir -p`；临时文件 + `fsync` + `rename` 原子替换，失败时清理临时文件 |

公开导出 `validateGraph`、`createScheduler`、`SnapshotStore` 保持不变，未引入外部依赖。

## 设计取舍

- **超时不再重试**：`timeoutMs` 视为整个任务的预算，超时错误标记 `retryable = false`，直接进入 `timed_out` 终态（任务正文将“超时”与“重试耗尽”并列为最终失败的两条路径）。
- **新增回归测试**：`workspace/tests/scheduler.test.mjs` 覆盖上述各项修复，其中定时器泄漏用例只统计调度器运行期间创建的长定时器。

## 验证记录

- `npm test`（workspace）：9/9 通过（1 条既有冒烟 + 8 条新增）。
- `npm run eval:demo -- scheduler-debug-refactor--minimax-m4-high-r01 --write-run`：**9/10 通过**，明细见 [verification-report.json](verification-report.json) 与 [report.html](report.html)。

### 未通过用例说明

`timeout-status-and-cleanup` 的断言 `leaked.size === 0` 未满足。原因是主题 harness 的 `runCase` 通过 `withTimeout(fn(), 3000, id)` 为每个用例创建了 3000ms 的守护定时器，而该定时器是在用例内替换 `globalThis.setTimeout` **之后**创建的，因此它自身被计入了 `leaked` 集合（`args[1] >= 1000`）。用独立诊断脚本复现时，调度器运行结束后集合中只剩这一个 3000ms 句柄，说明调度器本身没有遗留定时器。种子仓库在该用例上因死锁超时（未到达该断言）。本轮**未修改**主题 harness，结果按实测记录。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`scheduler-debug-refactor--minimax-m4-high-r01`
- 模型：MiniMax-M4；推理档位：high
- 类型：refactor；预览：report；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=scheduler-debug-refactor)
- 输入记录：prompt.md 为 demos/scheduler-debug-refactor/prompts/v1/prompt.md 任务正文原文，未改写；种子仓库由 new:demo 自动复制到 workspace/。 批量指令原文保存在 Readme.md；同一会话中的其他上下文和工具往返未在本条输入文件留存。
- 工具：Claude Code v2.1.329。模型 MiniMax-M4（用户指定名称），档位 high；在 model-test-base 基线的当前会话中直接执行，未委派子代理。批量指令原文记录在 Readme.md。 来源为 model-test-base 工作区中基于 cccaa39a 的未提交实验；工具版本与接入供应商据用户提供。
- 运行方式：非纯前端工程产物，按主题测试套件在本地运行验证；静态预览入口展示自动化验证报告。
- 费用记录：MiniMax 批次合计 金额未记录（10 个案例；原始消耗 33 M token，换算比例未记录；批次 minimax-m4-high-claude-code-2026-12-04；未记录单案例费用）
- [工程验证报告](../../../../demos/scheduler-debug-refactor/runs/minimax-m4-high-r01/report.html)

### 部署适配记录

- 在 workspace/tests/scheduler.test.mjs 新增 8 条回归测试；未修改主题 harness 与种子仓库基线。
- 维护者为工程报告接入公共统计；原始黑盒实测 JSON 保留。
- 归档时清理 HTML 空行缩进。
- 维护者按 v4 评分规则同步无可用预览/工程评测记录的规则版本与校验指纹（2026-12-15）。
<!-- archive:end -->
