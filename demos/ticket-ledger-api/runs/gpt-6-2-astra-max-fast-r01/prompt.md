# AGENTS.md instructions for F:\dev\ai-coding-demo-test

<INSTRUCTIONS>
# 项目说明与维护规则

本仓库记录 AI 提示词、模型实验及产物，观察编码能力变化。主题、任务正文、实验记录分别归档，未知历史信息不得猜测。详细命令与数据示例见 [维护指南](docs/maintenance.md)。

## 发布约束

- 保持现有 GitHub Pages 分支自动发布、域名与 CNB → GitHub 同步；提交到 GitHub 即自动更新。
- 未经用户明确要求，不得改为 Actions 部署、修改 Pages 发布源或引入独立 deploy 步骤。
- 仓库根目录必须是可直接静态托管的完整站点。首页、主题页、对比页、assets/generated 与 previews 都必须提交。
- 需要独立服务的项目继续由维护者人工部署到 Vercel。除非明确授权，不修改外部部署设置；目录迁移后的 Root Directory 调整必须同步记录在 [Vercel 对照表](docs/vercel-root-directories.md)，并保留 GitHub Pages 提交即发布逻辑。

## 目录与数据

1. 新增前查询已有主题、提示词及模型，避免重复登记。
2. 统一放入 `demos/{topic}/runs/{model-slug}-{effort}-rNN/`，小写 kebab-case。实验 ID 为 `{topic}--{run}`，不会因显示标题变化而改变。
3. 每条实验必须包含 run.json、prompt.md 和 Readme.md。保留完整输入、模型、档位、日期、类型、运行方式及复盘。缺失信息用 unknown/null，不补造。
4. 共用任务正文放在主题 prompts 下，按版本归档。相同正文可关联不同原始输入；完整输入指纹只统一 BOM 与换行，不删改内容。
5. 历史输入及产物不得覆盖；模型重跑、任务变更和追加迭代新增记录，记录来源和人工修改。新增提示词版本不覆盖旧版。
6. 单文件入口统一 index.html，保留浏览器直接打开能力；多页面显式登记入口。不能将依赖 CDN 的文件标为离线。
7. 按 catalog/schema.json 维护元数据。共享模型、分类和技术主题分别维护 catalog 字典，不将目录结构或标题解析作为数据来源。
8. 主题的 `testingStatus: archived` 表示停止后续模型重跑，历史输入、源码与预览继续保留。执行“全部案例”等批量实验前，通过 `npm run topics:active` 获取参与主题；不得遍历全部目录重跑已归档主题。用户明确指定归档主题的一次性实验时，可用 `new:demo --allow-archived` 并记录例外；恢复常规测试用 `topic:status restore`，保留原因和状态历史。归档不免除本站目录、链接与历史预览的完整性检查。

## 不同产物的要求

- 静态 HTML：直接登记本目录入口，检查 file:// 和 HTTP。
- 构建型纯前端：独立 lockfile，通过 build:demo 生成 previews，源码与预览产物同步提交。不能将包含 TSX 源码的 HTML 当成 Pages 预览。
- 全栈或独立部署：保留源码及运行说明；只有已知可用外部地址才登记 external，不制造静态预览。
- 仅提示词：标记无预览，保留输入及来源。
- 不为归档统一升级历史项目依赖或重写 demo。必要部署修复必须在 changes 中登记。

## 首页与文档

- 首页卡片、筛选、统计、主题版本和对比候选均从生成数据读取，禁止手写卡片或人工维护项目计数。
- assets/generated/catalog.js、主题 Readme、根 README 的 catalog 区块和实验 README 的 archive 区块由 generate 维护，禁止手改。
- 根 README 的开发时间线和实验复盘为人工内容，生成器不得覆盖。
- 新技术主题在 docs/{slug}/ 保留 Readme.md 与可运行示例，同时登记 catalog/guides.json。
- CLAUDE.md 只引用本文件，不复制第二套规则。

## 提交前检查

1. 若修改构建型实验源码或构建配置，先 `npm run build:demo -- <id>`；文档修改不要求重建。
2. 执行 `npm run generate`、`npm run validate`、`npm test`、`node --check index.js` 和 `git diff --check`。
3. 首页或对比交互变更执行 `npm run test:browser`，覆盖目录计数、筛选、搜索、排序、视图和加载更多；同输入、异输入、无预览、分享恢复、移动端与子路径。
4. 用本地静态服务器检查新增入口、原始输入和首页生成的链接；390px 移动端无页面水平溢出。单 HTML 额外验证直接打开。
5. 目录迁移核对完整性、旧目录消失及有效链接更新。迁移清单和原始历史输入中的旧路径作为证据保留，不做机械替换。
6. 确保 previews 和 assets/generated 不被忽略；无 node_modules、缓存或中间 dist 误提交。干净检出无需构建即可预览站点。

## 对比边界

区分原始输入一致、任务正文一致、同主题不同输入、跨主题及信息不足。注明工具、档位、人工修改和上下文缺失。默认独立操作，不暗示同步相机或公平性能评测。外部不可嵌入时保留独立打开；双开 3D 提供单侧卸载，手机只加载当前侧。

## model-test-base 测试分支

- 本分支有意不包含历史实验，任务正文在 demos/{topic}/prompts 下；不要从远程、其他分支或其他工作目录获取旧实现。
- 每轮从此基线创建独立克隆，并使用新会话。基线不是操作系统权限沙箱，不得宣称文件访问被强制隔离。
- 测试前确认模型、档位和提示词版本，未知信息不推测。默认直接执行；只有用户明确要求时才委派子代理，并记录实际执行模型。
- 完整保存实际输入、生成产物、追加修复及人工修改，按现有 runs 结构新增记录。
- 不将 main 的历史合并到测试目录，不整体合并本分支回 main。结果导入见 docs/model-test-workflow.md。
- 本分支无实验时，站点目录为空是预期行为；测试用例不依赖任何历史模型结果。技术主题示例作为共用文档保留，非测试答案。

</INSTRUCTIONS><environment_context>
  <cwd>F:\dev\ai-coding-demo-test</cwd>
  <shell>powershell</shell>
  <current_date>2026-12-01</current_date>
  <timezone>Asia/Shanghai</timezone>
  <filesystem><workspace_roots><root>F:\dev\ai-coding-demo-test</root></workspace_roots><permission_profile type="disabled"><file_system type="unrestricted" /></permission_profile></filesystem>
</environment_context>

分析 git 提交历史个，刚新增了四个案例，做下测试，模型名称 GPT-6.2-Astra  档位 max fast， 用当前会话就好了，模型名称我已经告诉你。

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
