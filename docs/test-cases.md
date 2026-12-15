# 测试案例清单与演进记录

本文件记录测试主题的扩充、评估轨道与归档调整。执行批量模型实验前，始终以 `npm run topics:active` 输出为准，不得遍历已归档主题。

## 2026-12-15 套件版本与独立验收

调度器公开套件 v2 修复了将框架计时器误判为任务泄漏的问题。v1 报告保留，退出当前套件排名。四个工程主题和三个视觉实验台可在主仓库使用 `npm run verify:demo` 追加功能验收。范围、校准、命令和证据边界见[独立验收指南](independent-verification.md)。

## 2026-12 非纯前端工程案例扩充与低效案例归档

### 归档的主题（停止后续重跑，保留历史记录与对比）

基于跨模型相关性与前沿档位得分分布分析，以下 5 个主题于 2026-12-01 归档：

- `life-diary`、`meditation`：与 `youtube-ui` 同属单文件 Tailwind 移动端 UI 原型（r=0.81–0.87），且前沿模型趋于饱和；保留 `youtube-ui` 作为唯一 UI/UX 原型代表。
- `pathfinding-lab`：前沿模型均分 93.7、极差仅 8 分，区分度已饱和，且与 `fantasy-map-generator` 高度相关（r=0.79）。
- `pixel-flow`：核心需求依赖真实摄像头视频流与 MediaPipe 手势追踪，在无头浏览器与静态归档验收中结构性不可测。
- `neo-gothic-tower-city`：与 `voxel-construction-site` 同属 Three.js 3D 城建场景（r=0.85），且原提示词约束松散导致高比例证据不足。

### 新增的非纯前端工程测试主题（`evaluationTrack: "engineering"`）

以下 4 个主题全部采用 **Node.js 22+ 零外部服务依赖** 的本地黑盒自动化测试套件（位于各主题 `harness/` 目录），通过 `npm run eval:demo -- <run-id> --write-run` 生成可审计的 `verification-report.json` 与可静态嵌入对比页的 `report.html`：

| 主题 | 分类 / 复杂度 | 任务正文 | 自动化套件与入口 | 考察重点 |
|---|---|---|---|---|
| 高并发票务预订与幂等账本服务 (`ticket-ledger-api`) | `backend` / 5 | [v1](../demos/ticket-ledger-api/prompts/v1/prompt.md) | [suite.json](../demos/ticket-ledger-api/harness/suite.json) · `server.mjs` | REST 契约、30 路并发防超卖、`Idempotency-Key` 幂等与冲突、TTL 回收、重启持久化与账本守恒 |
| 多模块任务调度器缺陷排查与重构 (`scheduler-debug-refactor`) | `debug-refactor` / 5 | [v1](../demos/scheduler-debug-refactor/prompts/v1/prompt.md) | [suite.json](../demos/scheduler-debug-refactor/harness/suite.json) · `starter/` -> `workspace/src/index.mjs` | 存量多模块仓库排查：菱形 DAG 误报、并发上限竞态、重试退避封顶、故障下游防死锁、超时清理与防路径穿越原子存储 |
| 迷你关系型 SQL 查询引擎 (`mini-sql-engine`) | `systems` / 5 | [v1](../demos/mini-sql-engine/prompts/v1/prompt.md) | [suite.json](../demos/mini-sql-engine/harness/suite.json) · `index.mjs` & `cli.mjs` | 零第三方解析库手写词法/语法 AST、三值 NULL 语义、INNER/LEFT JOIN、GROUP BY/HAVING、排序分页与行列报错定位 |
| 增量目录同步与三路冲突合并 CLI (`dir-sync-cli`) | `cli` / 4 | [v1](../demos/dir-sync-cli/prompts/v1/prompt.md) | [suite.json](../demos/dir-sync-cli/harness/suite.json) · `cli.mjs` | 三路基线增量同步与删除传播、冲突策略（`fail`/`both`/`keep-left`/`keep-right`）、`--dry-run`、忽略规则与二进制/Unicode 保真 |

### 工程轨道实验执行流程

1. 使用 `npm run new:demo -- --topic <topic-id> --title "..." --model <model-id> --effort <effort> --type <backend|cli|library|refactor> --prompt v1` 创建草稿；若主题配置了 `harness.starter`，脚手架会自动复制到 `workspace/`。
2. 填入完整原始输入与模型实现产物。
3. 运行 `npm run eval:demo -- <run-id> --write-run`，自动执行黑盒测试套件、生成 `verification-report.json` 与带公共统计脚本的 `report.html`，并写入 `verification` 与 `engineeringReport`。
4. 运行 `npm run demo:sync -- <run-id>` 与 `--finalize`，再执行 `npm run generate`、`npm run validate` 与测试套件后提交。

---

## 2026-10 静态前端实验室清单（历史记录）

此前由用户确认排除网格音乐编曲器和 CSS 形状设计工具，加入以下四个静态单文件案例（其中 `pathfinding-lab` 已于 2026-12-01 归档，其余三个继续参与测试）：

| 主题 | 任务正文 | 参考 | 当前状态 |
|---|---|---|---|
| 奇幻地图生成器 | [v1](../demos/fantasy-map-generator/prompts/v1/prompt.md) | [在线参考](https://www.redblobgames.com/maps/mapgen4/) | 参与测试 |
| 寻路算法实验室 | [v1](../demos/pathfinding-lab/prompts/v1/prompt.md) | [在线参考](https://www.redblobgames.com/pathfinding/a-star/) | 已归档（2026-12-01） |
| 彩色流体实验台 | [v1](../demos/fluid-simulation/prompts/v1/prompt.md) | [在线参考](https://paveldogreat.github.io/WebGL-Fluid-Simulation/) | 参与测试 |
| 简化电路实验台 | [v1](../demos/circuit-lab/prompts/v1/prompt.md) | [在线参考](https://www.falstad.com/circuit/) | 参与测试 |
