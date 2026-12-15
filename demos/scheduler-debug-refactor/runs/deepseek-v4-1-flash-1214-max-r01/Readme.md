# 多模块任务调度器缺陷排查与重构

## 原始提示词

见 [完整原始输入](prompt.md)。共用任务正文版本：[scheduler-debug-refactor / v1](../../prompts/v1/prompt.md)。

## 运行方式

种子仓库已由 `new:demo` 复制到 [workspace](workspace/src/index.mjs)。运行 `cd workspace && npm test` 执行原始冒烟测试；黑盒验证：`npm run eval:demo -- scheduler-debug-refactor--deepseek-v4-1-flash-1214-max-r01`。

## 运行与复盘

- 模型 / 档位 / 日期：DeepSeek-V4.1-Flash-1214（用户提供模型名称） / max / 2026-12-15。
- 执行方式：当前会话直接执行；未委派子代理；未查看其他分支、远程或其他工作目录的历史实现。
- 验证结果：黑盒测试套件 9/10 通过（90%）。`timeout-status-and-cleanup` 失败提示 “Fast task leaked 1 long-lived timeout handle(s)”。已独立复现确认：该用例的 `leaked` 集合把测试包装器 `withTimeout` 自身的 3000ms 定时器也统计在内（在 `withTimeout(fn(), 3000)` 调用前 `fn()` 已替换 `globalThis.setTimeout`）；不经过该包装器单独运行调度器时 `leaked === 0`，成功任务的超时定时器均在 `.finally` 中清理。其余 9 项（线性与菱形 DAG、环路/未知依赖/重复 ID、优先级排序、严格并发上限、重试次数与退避封顶、retryable=false、失败传播防死锁、路径穿越与原子快照）全部通过。
- 实现复盘：修复了 `dag.mjs` 的递归栈环检测与未知依赖/重复 ID 校验、`scheduler.mjs` 的优先级调度与失败下游跳过、`retry.mjs` 的重试次数/退避封顶/retryable=false 处理、`queue.mjs` 的并发竞态以及 `store.mjs` 的 runId 校验与临时文件原子重命名；公开导出接口保持不变。生成后未进行人工修改。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`scheduler-debug-refactor--deepseek-v4-1-flash-1214-max-r01`
- 模型：DeepSeek-V4.1-Flash-1214；推理档位：max
- 类型：refactor；预览：report；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=scheduler-debug-refactor)
- 输入记录：完整记录用户请求与 demos/scheduler-debug-refactor/prompts/v1/prompt.md 任务正文原文；模型名称 DeepSeek-V4.1-Flash-1214 与 max 档位由用户提供。
- 工具：Claude Code v2.1.346。当前会话直接执行；模型名称 DeepSeek-V4.1-Flash-1214 与 max 档位由用户指定；未委派子代理，未查看其他分支、远程或其他工作目录的历史实现。运行环境：Windows 11、Node.js v22.16.0。 归档来源：F:\dev\ai-coding-demo-test（experiment/deepseek-v4-1-flash-1214-max，基于 cccaa39a）；供应商、工具版本、费用、Token 与批次耗时由用户提供。
- 运行方式：非纯前端工程产物，按主题测试套件在本地运行验证；静态预览入口展示自动化验证报告。
- 费用记录：Deepseek 批次合计 3.88 CNY（10 个案例；原始消耗 23.1 M token，换算比例未记录；批次 deepseek-v4-1-flash-1214-max-claude-code-2026-12-15；未记录单案例费用）
- [工程验证报告](../../../../demos/scheduler-debug-refactor/runs/deepseek-v4-1-flash-1214-max-r01/report.html)

### 部署适配记录

- 基于 new:demo 自动复制的 harness/starter 种子仓库完成缺陷修复与结构整理；公开导出 validateGraph / createScheduler / SnapshotStore 保持不变，未引入外部依赖。
- 维护者为工程报告接入公共访问统计，清理 HTML 空行空白，并登记源黑盒实测证据。
- 维护者按 v4 评分规则同步无可用预览/工程评测记录的规则版本与校验指纹（2026-12-15）。
<!-- archive:end -->
