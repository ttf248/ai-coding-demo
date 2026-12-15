# MiniMax M4 · 高并发票务预订与幂等账本服务

## 原始提示词

见 [完整原始输入](prompt.md)。

## 运行与复盘

### 运行方式

- 启动：`node server.mjs --port <port> --data-dir <dir>`（可选 `--host`，默认 `127.0.0.1`），就绪后打印 `READY http://127.0.0.1:<port>`。
- 自带测试：`node --test tests/*.test.mjs`（7 项，全部通过；会真实拉起服务并覆盖并发、过期、强杀重启）。
- 主题黑盒套件：`npm run eval:demo -- ticket-ledger-api--minimax-m4-max-r01`（10/10 通过）。

### 结构

| 文件 | 职责 |
| --- | --- |
| `server.mjs` | 参数解析、路由、JSON 读写、优雅关闭 |
| `src/service.mjs` | 业务逻辑：场次、预占、确认、释放、账本、过期回收 |
| `src/store.mjs` | 持久化：追加式日志 + 原子快照 |
| `src/state.mjs` | 内存状态与日志记录的折叠规则（实时请求与恢复共用） |

### 实现要点

- **防超卖与竞态**：所有业务方法同步执行，"校验 → 写日志 → 改内存"不会被其他请求打断；并发请求被严格串行化。确认与释放对同一预占单互斥，只有先到的一方生效。
- **幂等**：`POST /holds` 以 `Idempotency-Key` 记录规范化载荷（`eventId` / `userId` / `quantity` / `ttlMs`，省略 `ttlMs` 与显式 `30000` 等价），相同载荷重放首次响应，不同载荷返回 `409`。确认按预占单幂等，带键时额外校验键与预占单的对应关系。失败的请求不占用幂等键。
- **超时回收**：每次读写前先回收已到期预占；用"最早到期时间"做门闩，没有到期预占时为 `O(1)`。
- **持久化与崩溃恢复**：每次变更追加一行 JSON 日志（单次 `writeSync`）；恢复时丢弃未以换行结尾的半条记录。快照用 临时文件 + `fsync` + `rename` 原子替换，并记录已应用的日志序号，重放时跳过旧记录。启动与优雅关闭时压缩日志。
- **优雅关闭**：`SIGINT` / `SIGTERM` 时停止接收新连接，等待在途请求结束后压缩快照并以 `0` 退出。

### 约定

- `expiresAt` 为 ISO 8601 字符串，另附 `expiresAtMs` 毫秒时间戳；预占到期判断以 `expiresAtMs` 为准。
- 过期预占的 `release` 返回 `409`，已释放预占的重复 `release` 幂等返回 `200`；两者都不会多还库存。
- 超时按"不可重试"处理，预占到期后不会因迟到的请求被重新激活。

### 复盘

- 开发中由自带测试发现并修正的问题：Windows 上对追加句柄执行 `ftruncate` 会得到 `EPERM`，改为关闭句柄后用空文件原子替换日志。
- Windows 上 `child.kill('SIGTERM')` 会直接强制终止进程，信号无法送达处理器，因此该平台无法从外部验证优雅关闭路径；持久化不依赖它，强杀后状态仍完整恢复。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`ticket-ledger-api--minimax-m4-max-r01`
- 模型：MiniMax-M4；推理档位：max
- 类型：backend；预览：report；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=ticket-ledger-api)
- 输入记录：完整输入 = 用户批量指令 + 任务正文 v1（助手从 demos/ticket-ledger-api/prompts/v1/prompt.md 原文读取，未改动）；无图片、附件或多轮追加输入。
- 工具：Claude Code v2.1.329。用户指定在当前会话直接执行，未使用独立克隆或子代理；模型名称与档位由用户口述提供（MiniMax-M4 / max）。验证环境：Windows 11、Node.js v22.16.0、Playwright Chromium（无头）。主题黑盒套件由 npm run eval:demo 在本机运行（Node.js v22.16.0，win32）。 归档来源为 model-test-base 工作区中基于 cccaa39a 的未提交实验；接入供应商与工具版本据用户提供。
- 运行方式：非纯前端工程产物，按主题测试套件在本地运行验证；静态预览入口展示自动化验证报告。
- 费用记录：MiniMax 批次合计 金额未记录（10 个案例；原始消耗 68 M token，换算比例未记录；批次 minimax-m4-max-claude-code-2026-12-04；未记录单案例费用）
- [工程验证报告](../../../../demos/ticket-ledger-api/runs/minimax-m4-max-r01/report.html)

### 部署适配记录

- 维护者为工程报告接入公共统计，去掉 HTML 空行的行尾缩进，并登记源黑盒实测证据。
- 维护者按 v4 评分规则同步无可用预览/工程评测记录的规则版本与校验指纹（2026-12-15）。
<!-- archive:end -->
