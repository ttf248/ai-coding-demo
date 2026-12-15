# 测试案例清单（model-test-base 基线）

本分支登记主题与任务正文，保留归档主题的历史套件，**不包含历史实验实现或预览**。每轮批量模型测试前，始终以 `npm run topics:active` 输出为准，跳过所有 `testingStatus: "archived"` 的主题。

## 2026-12-15 已归档的后端题面

| 主题 ID | 任务正文 | 入口 | 状态 |
| --- | --- | --- | --- |
| `payment-relay` | [双通道支付中继与故障对账](../demos/payment-relay/prompts/v1/prompt.md) | `server.mjs` | 已归档，不再参与后续模型测试 |
| `resumable-upload` | [多实例断点续传与分片合并](../demos/resumable-upload/prompts/v1/prompt.md) | `server.mjs` | 已归档，不再参与后续模型测试 |

维护者于 2026-12-15 决定停止后续后端模型测试，并已在主仓库和本基线同步归档。保留题面及登记信息作为历史；本仓库不包含这两题的参考实现和验收套件，主仓库保留原有材料。后续批量测试通过 `npm run topics:active` 排除已归档主题。

## 2026-12 归档与扩充变更

### 已归档的前端与全栈主题

| 主题 ID | 标题 | 归档日期 | 归档原因 |
| --- | --- | --- | --- |
| `stock-watching` | 自选股实战 | 2026-10-05 | 历史全栈样例，不再参与后续模型测试 |
| `life-diary` | 生活情绪日记 | 2026-12-01 | 与 `youtube-ui`、`meditation` 同属单文件 Tailwind 移动端 UI 原型（r=0.84–0.87），前沿已饱和 |
| `meditation` | 冥想 iOS App | 2026-12-01 | 与 `life-diary`、`youtube-ui` 高度重复（r=0.81–0.87），前沿已饱和 |
| `pathfinding-lab` | 寻路算法实验室 | 2026-12-01 | 前沿均分 93.7、极差仅 8 分，区分度已饱和 |
| `pixel-flow` | Pixel Flow | 2026-12-01 | 依赖真实摄像头视频流与 MediaPipe 手势，无头浏览器验收结构性不可测 |
| `neo-gothic-tower-city` | 新哥特式塔楼城市 | 2026-12-01 | 与 `voxel-construction-site` 相关性 r=0.85，且原提示词约束松散导致高比例证据不足 |

### 2026-12-15 因原公开套件区分度有限而归档的四个工程主题

以下主题均配备 **Node.js 22+ 零外部服务依赖** 的本地黑盒测试套件（`demos/{topic}/harness/`），仅在明确要求复测归档题时使用 `npm run eval:demo -- <run-id> --write-run` 生成 `verification-report.json` 与 `report.html`：

| 主题 ID | 标题 | 分类 / 复杂度 | 任务正文 | 套件与入口要求 |
| --- | --- | --- | --- | --- |
| `ticket-ledger-api` | 高并发票务预订与幂等账本服务 | `backend` / 5 | [v1](../demos/ticket-ledger-api/prompts/v1/prompt.md) | [suite.json](../demos/ticket-ledger-api/harness/suite.json) · `server.mjs`（支持 `--port` 与 `--data-dir`） |
| `scheduler-debug-refactor` | 多模块任务调度器缺陷排查与重构 | `debug-refactor` / 5 | [v1](../demos/scheduler-debug-refactor/prompts/v1/prompt.md) | [suite.json](../demos/scheduler-debug-refactor/harness/suite.json) · `harness/starter/`（`new:demo` 自动复制到 `workspace/`） |
| `mini-sql-engine` | 迷你关系型 SQL 查询引擎 | `systems` / 5 | [v1](../demos/mini-sql-engine/prompts/v1/prompt.md) | [suite.json](../demos/mini-sql-engine/harness/suite.json) · `index.mjs`（导出 `executeSQL`）与 `cli.mjs` |
| `dir-sync-cli` | 增量目录同步与三路冲突合并 CLI | `cli` / 4 | [v1](../demos/dir-sync-cli/prompts/v1/prompt.md) | [suite.json](../demos/dir-sync-cli/harness/suite.json) · `cli.mjs`（`sync --left --right --state`） |

### 继续参与测试的前端与交互主题（6 个）

| 主题 ID | 标题 | 分类 | 任务正文 | 运行要求 |
| --- | --- | --- | --- | --- |
| `fluid-simulation` | 彩色流体实验台 | `frontend` | [v1](../demos/fluid-simulation/prompts/v1/prompt.md) | 单文件静态 HTML，无后端、无 CDN（WebGL 流体求解） |
| `voxel-construction-site` | 体素微缩建筑工地 | `frontend` | [v1](../demos/voxel-construction-site/prompts/v1/prompt.md) | 单文件 HTML（Three.js r160 复杂 3D 沙盘） |
| `circuit-lab` | 简化电路实验台 | `frontend` | [v1](../demos/circuit-lab/prompts/v1/prompt.md) | 单文件静态 HTML，无后端、无 CDN（直流求解） |
| `fantasy-map-generator` | 奇幻地图生成器 | `frontend` | [v1](../demos/fantasy-map-generator/prompts/v1/prompt.md) | 单文件静态 HTML，无后端、无 CDN（程序地形与水系） |
| `bluebook` | 小蓝书 · 瀑布流社区 | `frontend` | [v1](../demos/bluebook/prompts/v1/prompt.md) · [v2](../demos/bluebook/prompts/v2/prompt.md) | React 18 + TS + Tailwind + Zustand 构建型前端 |
| `youtube-ui` | YouTube UI 模块 | `prototype` | [v1](../demos/youtube-ui/prompts/v1/prompt.md) | 移动端模块化 UI/UX 原型（唯一保留原型代表） |

---

## 同步约束

两个本地仓库（`ai-coding-demo` 主仓库与 `ai-coding-demo-test` 基线仓库）同步主题状态与任务正文。新后端题的参考答案和验收套件仅保存在主仓库。各自执行 `npm run generate` 与 `npm run validate`，不整体合并历史或覆盖测试基线的专用说明。
