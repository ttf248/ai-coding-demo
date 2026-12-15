# 高并发票务预订与幂等账本服务 · MiniMax-M4 high

## 原始提示词

见 [完整原始输入](prompt.md)（与主题任务正文 `prompts/v1` 原文一致）。

## 批量指令

> 所有的案例 demo 全部都做一遍，模型名称 MiniMax-M4 档位 high， 用当前会话就好了，模型名称我已经告诉你。

本轮按 `npm run topics:active` 列出的参与主题逐个执行；未委派子代理。

## 运行方式

```bash
node server.mjs --port 8080 --data-dir ./data
```

就绪后标准输出打印 `READY http://127.0.0.1:<port>`；`SIGINT` / `SIGTERM` 时优雅关闭并落盘。

## 实现要点

- **并发模型**：所有状态变更在事件循环同一 tick 内同步完成（校验 → 改内存 → 追加日志），不存在“检查后写入”的竞态窗口，30 路并发争抢最后 10 张票不会超卖。
- **持久化**：`--data-dir/journal.log` 为带 SHA-256 校验和的追加式日志，每条记录一次 `write + fsync`；重启时重放，校验失败或半写的尾部记录会被丢弃并截断，避免半写损坏。
- **幂等**：`POST /holds` 以 `Idempotency-Key` + 规范化载荷指纹记录首次响应，相同载荷重放返回相同 `holdId` 与结果，不同载荷返回 409。`POST /holds/:id/confirm` 携带幂等键时按键重放；不带键时按 `holdId` 本身幂等，已确认的预占单重复确认不会重复入账。
- **状态机**：`HELD → CONFIRMED | RELEASED | EXPIRED`，过期回收在每个请求入口和 200ms 定时器中执行；confirm 与 release 同步互斥，只有一方胜出。
- **账本**：确认时写入不可变流水，`amountCents = quantity * priceCents`；`GET /ledger` 的 `totalRevenueCents` 由流水求和得到。

## 约定说明

- `expiresAt` 为 ISO 8601 字符串。
- 重放幂等键时返回首次响应快照（首次为 201），即使该预占单之后已确认或过期；当前状态可通过 `GET /events/:id` 的统计查看。
- `GET /ledger` 缺少 `eventId` 返回 400，场次不存在返回 404。
- 幂等键在 confirm 上用于其他预占单时返回 409。

## 验证记录

`npm run eval:demo -- ticket-ledger-api--minimax-m4-high-r01 --write-run`：10/10 通过，明细见 [verification-report.json](verification-report.json) 与 [report.html](report.html)。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`ticket-ledger-api--minimax-m4-high-r01`
- 模型：MiniMax-M4；推理档位：high
- 类型：backend；预览：report；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=ticket-ledger-api)
- 输入记录：prompt.md 为 demos/ticket-ledger-api/prompts/v1/prompt.md 任务正文原文，未改写；本轮由批量指令触发，任务正文从主题 prompts 目录读取后原样执行。 批量指令原文保存在 Readme.md；同一会话中的其他上下文和工具往返未在本条输入文件留存。
- 工具：Claude Code v2.1.329。模型 MiniMax-M4（用户指定名称），档位 high；在 model-test-base 基线的当前会话中直接执行，未委派子代理。批量指令原文记录在 Readme.md。 来源为 model-test-base 工作区中基于 cccaa39a 的未提交实验；工具版本与接入供应商据用户提供。
- 运行方式：非纯前端工程产物，按主题测试套件在本地运行验证；静态预览入口展示自动化验证报告。
- 费用记录：MiniMax 批次合计 金额未记录（10 个案例；原始消耗 33 M token，换算比例未记录；批次 minimax-m4-high-claude-code-2026-12-04；未记录单案例费用）
- [工程验证报告](../../../../demos/ticket-ledger-api/runs/minimax-m4-high-r01/report.html)

### 部署适配记录

- 维护者为工程报告接入公共统计；原始黑盒实测 JSON 保留。
- 归档时清理 HTML 空行缩进。
- 维护者按 v4 评分规则同步无可用预览/工程评测记录的规则版本与校验指纹（2026-12-15）。
<!-- archive:end -->
