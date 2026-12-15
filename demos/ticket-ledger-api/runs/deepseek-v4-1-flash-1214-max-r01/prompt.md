# 实验原始输入

- 主题：ticket-ledger-api
- 提示词版本：v1
- 模型：DeepSeek-V4.1-Flash-1214（用户提供模型名称）
- 推理档位：max
- 日期：2026-12-15
- 运行方式：当前会话直接执行；未委派子代理；未查看其他分支、远程或其他工作目录的历史实现。

## 用户请求原文

所有的案例 demo 全部都做一遍，模型名称 DeepSeek-V4.1-Flash-1214  档位 max， 用当前会话就好了，模型名称我已经告诉你。

## 任务正文原文（demos/ticket-ledger-api/prompts/v1/prompt.md）

# 高并发票务预订与幂等账本服务 · 任务正文 v1

使用 Node.js 22+ 标准库（`node:http`、`node:fs`、`node:crypto`、`node:sqlite` 等，不依赖外部数据库或 Docker；如需第三方 npm 包须提交独立 `package-lock.json`，但推荐使用零外部依赖的纯 Node.js 实现）构建一个票务库存预占（Hold）、确认出票与不可变收入账本的 HTTP REST 后端服务。

## 启动方式

入口文件为 `server.mjs`，支持命令行参数启动：

```bash
node server.mjs --port <port> --data-dir <dir>
```

服务启动就绪后，向标准输出打印一行包含监听地址或端口的就绪信息（例如 `READY http://127.0.0.1:<port>`），并在收到 `SIGINT` / `SIGTERM` 时优雅关闭并确保已提交状态落盘。所有持久化数据必须保存在 `--data-dir` 指定目录下。

## 接口与状态机契约

所有请求和响应均使用 `application/json; charset=utf-8`。参数非法返回 `400`，资源不存在返回 `404`，业务冲突（库存不足、状态非法、幂等键载荷冲突等）返回 `409`，均需返回 `{ "error": "..." }` 结构。

1. **`GET /health`**
   - 返回 `200` 及 `{ "ok": true }`。
2. **`POST /events`**
   - 请求体：`{ "id": "evt-1", "name": "音乐会", "totalSeats": 100, "priceCents": 15000 }`
   - 校验：`id` 非空字符串且唯一（重复返回 `409`），`name` 非空，`totalSeats` 为正整数，`priceCents` 为非负整数。
   - 返回 `201`，包含 `id`、`name`、`totalSeats`、`priceCents`、`availableSeats`、`heldSeats`、`confirmedSeats`。
3. **`GET /events/:id`**
   - 返回 `200` 及最新实时库存统计（统计前须先回收已过期预占），字段满足 `availableSeats + heldSeats + confirmedSeats === totalSeats`。
4. **`POST /holds`**
   - 请求头必须携带非空 `Idempotency-Key`（缺失返回 `400`）。
   - 请求体：`{ "eventId": "evt-1", "userId": "u1", "quantity": 2, "ttlMs": 5000 }`（`quantity` 为正整数，`ttlMs` 为正整数，默认 30000）。
   - 原子扣减可用库存并创建状态为 `HELD` 的预占单，返回 `201`：`{ "holdId", "eventId", "userId", "quantity", "status": "HELD", "expiresAt" }`。
   - **高并发防超卖**：多个并发请求同时竞争最后余票时，严禁出现 `availableSeats < 0` 或总预占+已确认数超过 `totalSeats`。
   - **幂等性**：同一 `Idempotency-Key` 携带相同业务载荷重复提交时，返回相同的 `holdId` 与结果且绝不重复扣减库存；同一 `Idempotency-Key` 携带不同载荷时，返回 `409`。
5. **`POST /holds/:id/confirm`**
   - 请求头携带 `Idempotency-Key`（建议支持，缺失时按 holdId 本身幂等）。
   - 若预占单处于有效 `HELD` 状态且未过期，原子转换为 `CONFIRMED`，写入一条不可变账本流水（`amountCents = quantity * priceCents`），返回 `200` 及更新后的预占单（含 `status: "CONFIRMED"`、`ledgerEntryId`）。
   - 若已确认且重复确认，幂等返回 `200` 且绝不重复入账。
   - 若预占单已过期或已释放，返回 `409`，不扣款不入账。
6. **`POST /holds/:id/release`**
   - 若预占单处于未过期 `HELD` 状态，原子转换为 `RELEASED` 并立即归还库存，返回 `200`。
   - 若已确认，返回 `409`；若已释放或已过期，可幂等返回 `200` 或 `409`，但绝不能导致库存多加或超过 `totalSeats`。
   - **确认与释放并发竞态**：同一预占单同时收到 `confirm` 与 `release` 时，仅允许其中一方胜出，库存与账本必须严格自洽。
7. **`GET /ledger?eventId=<id>`**
   - 返回 `200`：`{ "eventId", "entries": [...], "totalRevenueCents": <number> }`。
   - 账本守恒：`totalRevenueCents` 必须严格等于 `entries` 中所有 `amountCents` 之和，且等于该场次 `confirmedSeats * priceCents`。

## 持久化与崩溃恢复

使用 `--data-dir` 持久化事件、预占单、幂等记录与账本流水（写入需保证原子性，避免半写损坏）。当服务进程被终止并带着相同的 `--data-dir` 重启后，已创建的场次、已确认订单、未过期的有效预占、幂等键记录与账本金额必须完整恢复且保持一致。
