# 高并发票务预订与幂等账本服务

## 原始提示词

见 [完整原始输入](prompt.md)。共用任务正文版本：[ticket-ledger-api / v1](../../prompts/v1/prompt.md)。

## 运行方式

直接运行 `node server.mjs --port 8080 --data-dir ./data`，看到 `READY http://127.0.0.1:8080` 后即可访问 `/health`、`/events`、`/holds`、`/ledger`。黑盒验证：`npm run eval:demo -- ticket-ledger-api--deepseek-v4-1-flash-1214-max-r01`。

## 运行与复盘

- 模型 / 档位 / 日期：DeepSeek-V4.1-Flash-1214（用户提供模型名称） / max / 2026-12-15。
- 执行方式：当前会话直接执行；未委派子代理；未查看其他分支、远程或其他工作目录的历史实现。
- 验证结果：本地黑盒测试套件 10/10 全部通过（100%）：健康检查与参数校验、预占-确认-账本守恒、30 路并发防超卖、幂等重放与冲突、TTL 超时回收、主动释放、confirm/release 并发互斥、重启持久化恢复、账本总额守恒。
- 实现复盘：实现只使用 Node.js 22+ 标准库（`node:http`、`node:fs`、`node:crypto`），库存与流水由持有状态实时推导，所有请求在单线程内同步完成关键状态变更并通过临时文件 + `renameSync` 原子落盘。生成后未进行人工修改。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`ticket-ledger-api--deepseek-v4-1-flash-1214-max-r01`
- 模型：DeepSeek-V4.1-Flash-1214；推理档位：max
- 类型：backend；预览：report；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=ticket-ledger-api)
- 输入记录：完整记录用户请求与 demos/ticket-ledger-api/prompts/v1/prompt.md 任务正文原文；模型名称 DeepSeek-V4.1-Flash-1214 与 max 档位由用户提供。
- 工具：Claude Code v2.1.346。当前会话直接执行；模型名称 DeepSeek-V4.1-Flash-1214 与 max 档位由用户指定；未委派子代理，未查看其他分支、远程或其他工作目录的历史实现。运行环境：Windows 11、Node.js v22.16.0。 归档来源：F:\dev\ai-coding-demo-test（experiment/deepseek-v4-1-flash-1214-max，基于 cccaa39a）；供应商、工具版本、费用、Token 与批次耗时由用户提供。
- 运行方式：非纯前端工程产物，按主题测试套件在本地运行验证；静态预览入口展示自动化验证报告。
- 费用记录：Deepseek 批次合计 3.88 CNY（10 个案例；原始消耗 23.1 M token，换算比例未记录；批次 deepseek-v4-1-flash-1214-max-claude-code-2026-12-15；未记录单案例费用）
- [工程验证报告](../../../../demos/ticket-ledger-api/runs/deepseek-v4-1-flash-1214-max-r01/report.html)

### 部署适配记录

- 维护者为工程报告接入公共访问统计，清理 HTML 空行空白，并登记源黑盒实测证据。
- 维护者按 v4 评分规则同步无可用预览/工程评测记录的规则版本与校验指纹（2026-12-15）。
<!-- archive:end -->
