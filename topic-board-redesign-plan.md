# 主题页「模型对比」重构与站点视觉重设计 · 技术落地方案

> 状态：已确认关键决策（仅产出/更新本文件，未修改任何源码、数据或生成产物）
> 编写日期：2026-12-15
> 已确认项：
> 1. 主题页默认显示记录数最多的任务版本（如 `v2`），`prompt=all` 可切回全部版本。
> 2. 启用同系快照合并能力，并在 `catalog/models.json` 为已确认的两组登记 `lineage`（`deepseek-v4-1-flash-0731` / `-1017`；`minimax-m3-1-flash-preview` / `minimax-m3-1-flash`）。
> 3. 首发期窗口定为官方发布后 14 天内（`0 ≤ days ≤ 14`），仅双方日期精确到日时计算。
> 适用仓库：`F:\dev\ai-coding-demo`（GitHub Pages 分支直发，静态站点）
> 约束来源：[AGENTS.md](AGENTS.md)、[docs/maintenance.md](docs/maintenance.md)、[docs/case-scoring.md](docs/case-scoring.md)

---

## 0. 目标、非目标与硬约束

### 0.1 目标

1. **主题页（单个案例的测试记录页）回归「对比不同模型」这一核心任务**：一屏内回答「同一任务版本下，哪个模型做得最好、各档位表现如何、重跑是否稳定」。
2. **收敛视图与筛选**：现有 5 个视图（作品画廊 / 明细表 / 按模型 / 档位覆盖 / 任务正文）+ 3 层筛选（工具栏、筛选行、厂商胶囊）+ 去重开关 + 页顶费用说明，合并为 **4 个视图 + 1 行筛选**，默认视图为「排行榜」。
3. **把「多轮、多档位、首发期 / 稳定期、同系快照」变成可读的维度**，而不是堆成更多卡片或表格行。
4. **全站视觉重设计**：新的设计令牌（配色、字号、间距、圆角、阴影）、统一头部导航、首页卡片与主题页布局。

### 0.2 非目标

- 不改评分规则（v3）、不重评、不改任何 `run.json`、`prompt.md`、截图 PNG 或采集清单。
- 不改发布方式（GitHub Pages 分支直发、CNB 同步、Vercel 人工部署全部保持）。
- 不新增统计事件名（沿用 `assets/analytics.js` 白名单中的事件）。
- 本期不上线暗色模式（只预留令牌命名，见 §7.1.6）。
- 不做跨任务总榜；排名只在**同一主题、同一任务版本**内成立。

### 0.3 必须遵守的仓库规则（落地时逐条自查）

| 规则 | 本方案中的落实方式 |
| --- | --- |
| 主题页默认按截图评分排序；模型代际排序仅 `sort=model` 时使用 | 排行榜默认按「代表记录」评分排序；`sort=model` / `sort=recent` 保留且写入 URL |
| 首页卡片、计数、对比候选均来自生成数据 | 排行榜 / 首页 Top3 全部由 `window.ARCHIVE` 与主题详情 JSON 计算，不手写 |
| 样式按页面归属；同一选择器不跨文件；CSS 重复闸门不增加 | 令牌与共享组件放 `site.css`，主题页专属放 `topic.css`，跨页微调放 `polish.css`；见 §8.3 |
| 改动渲染结果须更新 `tests/browser/style-baseline.spec.mjs` 钉子 | §10.3 列出需要新增 / 修改的钉子 |
| 新增或收紧规则须配一条自动检查 | 新增「样式只用令牌」闸门、`lineage` 字典校验、排行榜不丢记录不变量测试 |
| 共享字典维护在 catalog，不从目录或标题解析 | 同系快照关系通过 `catalog/models.json` 的显式 `lineage` 字段登记，不从 ID 字符串推断 |
| 未知信息不猜测 | 发布阶段只在「发布日期」与「实验日期」都精确到日时计算；否则显示「未知」并给出原因 |
| 对比边界：不暗示公平评测、同步相机 | 排行榜页脚与抽屉保留口径说明；跨版本选择时托盘给出警示 |

---

## 1. 现状诊断（基于仓库实际数据）

以 `bluebook` 为例（`demos/bluebook/runs/` 共 56 条记录、37 个模型 ID、2 个任务版本：v2 48 条、v1 8 条；全站模型字典 40 个）：

| 现象 | 实例 | 带来的问题 |
| --- | --- | --- |
| 同模型多轮 | `minimax-m3-1-flash-preview` max 档有 r01–r05，横跨 v1 / v2，分数 82 / 85 / 84 / 69 / 69 | 画廊里一个卡片背后藏着 5 条，明细表里占 5 行，读者看不出「哪条代表它」 |
| 同模型多档位 | `gpt-6-1-sol` 有 max / medium / xhigh×2 | 「按模型」与「档位覆盖」两个视图各回答一半问题，需来回切换 |
| 同系不同快照 | `deepseek-v4-1-flash-0731` 与 `-1017`；`minimax-m3-1-flash-preview` 与 `minimax-m3-1-flash` | 目前是两个毫无关联的模型行，无法回答「新快照是否更好」 |
| 首发期 vs 稳定期 | `gpt-6-astra` max r01（2026-10-16）与 r02（2026-10-22）；发布日 2026-09-03 | 没有「距发布天数」这一维度，读者要自己查 |
| 页顶信息过载 | `topic.js` 顶部依次渲染：实时对比启动器、工具栏、任务上下文、费用口径长说明、搜索 / 模型 / 更多筛选、厂商胶囊、去重开关 | 首屏看不到任何作品或排名 |
| 视图职责重叠 | gallery（去重画廊 + 卡内下拉切档位）、models（七列表格 + 历史折叠）、matrix（模型×档位格子）、list（台账） | 同一事实三种呈现；`assets/topic.js` 达 1357 行、`assets/topic.css` 约 36 KB |

结论：问题不在数据，而在**缺少「每个模型选一条代表记录」这一层业务抽象**，以及把「档位 / 轮次 / 时间」当作平铺记录而不是模型的附属维度。

---

## 2. 业务重新梳理

### 2.1 概念模型

```mermaid
erDiagram
    TOPIC ||--o{ TASK_VERSION : "prompts/vN"
    TASK_VERSION ||--o{ CONTENDER : "同一正文下参与的模型"
    CONTENDER ||--o{ CONDITION : "档位 + 工具 + 执行模式"
    CONDITION ||--o{ ATTEMPT : "rNN（一次 run）"
    MODEL ||--o{ CONTENDER : "modelId"
    LINEAGE |o--o{ MODEL : "可选：同系快照（显式登记）"
    ATTEMPT }o--|| SCORE : "v3 截图评分 / 工程通过率"
```

| 概念 | 对应数据 | 说明 |
| --- | --- | --- |
| 主题 Topic | `demos/{topic}/topic.json` | 不变 |
| 任务版本 TaskVersion | `run.promptId`（`prompts/vN`） | **排名的最小可比单位**，评分只在同版本内可比 |
| 参赛者 Contender | `(topicId, promptId, modelId)` | 排行榜的「一行」；合并快照时为 `(topicId, promptId, lineage.id)` |
| 条件 Condition | `ArchiveTopicRecords.conditionKey`（档位、工具、执行模式） | 复用现有分组键，不新造 |
| 尝试 Attempt | 单条 run | 不变 |
| 代表记录 Representative | 派生 | 按「代表策略」从 Contender 的尝试中选出 1 条，用于排名、缩略图、对比勾选 |
| 发布阶段 ReleasePhase | 派生：`run.date − model.ordering.releaseDate` | 仅双方精确到日时计算；`launch`（0–14 天）/ `settled`（>14 天）/ `unknown` |
| 同系快照 Lineage | 新增可选字段 `catalog/models.json[].lineage` | 维护者显式登记；未登记即自成一系 |

### 2.2 读者的三类问题 → 界面落点

| 问题 | 对比维度 | 界面落点 |
| --- | --- | --- |
| Q1 同一任务谁做得最好？ | 跨模型，同版本 | **排行榜**：每模型一行，按代表记录评分排序 |
| Q2 思考档位影响多大？ | 同模型，跨档位 | 排行榜行内**档位格**（列对齐，跨行可比），点击进入抽屉对应档位 |
| Q3 重跑稳定吗 / 首发与两周后有变化吗 / 新快照更好吗？ | 同模型同档位跨轮次；跨时间；跨快照 | **模型抽屉**：条件×尝试网格、时间轴（发布日标记 + 14 天首发带）、同系快照区、快捷对比链接 |

### 2.3 代表记录策略（Pick Policy）

| 策略 `pick` | 选择规则 | 默认 |
| --- | --- | --- |
| `best` | 有数值指标的尝试中取最高；并列按实验日期降序、实验 ID 升序（与现行评分并列规则一致） | ✅ |
| `latest` | 取实验日期最新；日期并列按轮次降序、ID 升序（复用 `topic-records.js` 的 `recent`） | |
| `effort` | 只在 `effort=<档位>` 的尝试中取 `best`；该模型无此档位 → 进入「该档位未测试」分区 | |

规则：
- 指标为空（`insufficient` / `unavailable` / 无工程报告）的尝试**永不**在 `best` 下压过有指标的尝试；若某模型全部无指标，则代表记录取 `latest`，行进入「未评分」分区。
- 评分规则版本不一致时（同版本内出现 `rubricVersion` 不等于该版本最大值的代表记录），该行进入「未评分」分区并标注「旧规则」，不参与排名。
- 工程轨道主题（`evaluationTrack: "engineering"`，如 `ticket-ledger-api`）指标为 `engineeringReport.passRate`（%），口径与现有 `U.compareRunsBySort(..., "score")` 保持一致（实现时以该函数为准，测试断言二者一致，见 §10.1）。

### 2.4 排名规则

- 排名范围：当前 `promptId` 内、经厂商 / 搜索过滤后的「已评分」行。
- 排序键：`sort=score`（默认）代表记录指标降序 → 日期降序 → ID 升序；`sort=model` 用 `U.compareModels`；`sort=recent` 代表记录日期降序。
- 名次：**竞赛式排名**（1, 2, 2, 4），并列显示 `=2`；仅 `sort=score` 时显示名次，其余排序显示序号灰字并加提示「当前非评分排序，序号不代表名次」。
- 分区顺序：已评分 → 未评分（含旧规则）→ 该档位未测试（仅 `pick=effort`，默认折叠）。

---

## 3. 信息架构与 URL

### 3.1 全站导航（所有页面头部统一）

| 位置 | 项目 | 链接 |
| --- | --- | --- |
| 主导航 | 案例 | `index.html#projects` |
| 主导航 | 对比 | `compare.html` |
| 主导航 | 跨案例矩阵 | `matrix.html` |
| 更多 ▾ | 已归档主题 / 技术索引 / 模型概览 / 收藏与更新 | 维持现有地址 |

当前页高亮：`aria-current="page"`（由各页 HTML 静态写入，不靠 JS 推断）。

### 3.2 主题页视图（4 个）

| `view` | 名称 | 职责 | 备注 |
| --- | --- | --- | --- |
| `board` | 排行榜 | Q1 + Q2 主战场，默认视图 | 新 |
| `gallery` | 作品墙 | 大图浏览代表作；`all=1` 显示全部尝试 | 精简，去掉卡内档位下拉 |
| `list` | 全部记录 | 台账（费用、耗时、输入完整度），费用口径说明移到此视图顶部 | 保留现有表格列 |
| `prompt` | 任务正文 | 阅读各版本正文 | 保留 |

### 3.3 URL 参数契约（主题页）

| 参数 | 取值 | 默认（默认值不写入 URL） | 说明 |
| --- | --- | --- | --- |
| `id` | 主题 ID | 必填 | 无效 → 现有「未找到这个主题」空态 |
| `prompt` | 任务版本 ID / `all` | 「默认版本」：记录数最多的版本，并列取版本号自然序最大 | `all` 时按版本分区，每区独立排名 |
| `view` | `board` `gallery` `list` `prompt` | `board` | |
| `pick` | `best` `latest` `effort` | `best` | |
| `effort` | 档位 | 无 | 仅 `pick=effort` 时有效 |
| `provider` | 厂商 ID | 全部 | 单选，与现有胶囊一致 |
| `q` | 字符串 | 空 | 搜索 |
| `sort` | `score` `model` `recent` | `score` | |
| `lineage` | `merge` | 不合并 | 合并同系快照 |
| `model` | 模型 ID | 无 | **抽屉打开的模型**（合并模式下为该系任一成员 ID） |
| `all` | `1` | 无 | 作品墙显示全部尝试 |
| `#run-{id}` | 实验 ID | 无 | 切到该 run 所在版本、打开其模型抽屉并高亮该尝试 |

### 3.4 旧链接兼容（必须实现，并有浏览器测试）

| 旧 URL | 映射为 |
| --- | --- |
| `view=models` | `view=board`；若带 `model` 则打开该抽屉 |
| `view=models&open=<key>`（可多个） | `view=board`；取第一个 `open` 键解析出的 `modelId` 打开抽屉 |
| `history=<conditionKey>` | 抽屉内该条件的「更早尝试」默认展开 |
| `view=matrix` | `view=board`（档位格已承担矩阵职责） |
| 仅 `effort=x`（无 `pick`） | `pick=effort&effort=x` |
| 旧 `model=x` 作为筛选器 | 解释为抽屉打开 `x`（不再过滤行，排行榜保持完整，便于对照） |
| `prompt` 缺省 | 默认版本（**行为变化**：旧版缺省为「全部版本」，需在 `docs/maintenance.md` 记录） |

兼容映射后用 `history.replaceState` 写回规范化 URL，避免分享出旧参数。

---

## 4. 核心数据结构

### 4.1 字典新增字段：`catalog/models.json[].lineage`（可选）

```jsonc
{
  "id": "deepseek-v4-1-flash-1017",
  "label": "DeepSeek-V4.1-Flash-1017",
  "provider": "Deepseek",
  // ...既有字段不变
  "lineage": {
    "id": "deepseek-v4-1-flash",        // 同系标识，小写 kebab-case
    "label": "DeepSeek-V4.1-Flash",     // 合并展示名
    "stage": "1017",                    // 本快照在系内的短标签，系内唯一
    "order": 2                          // 系内先后（正整数，越大越新），系内唯一
  }
}
```

`catalog/schema.json` 新增 `$defs.modelLineage`（与第 4 行附近的 `$defs.modelOrdering` 并列）：

```json
"modelLineage": {
  "type": "object",
  "additionalProperties": false,
  "required": ["id", "label", "stage", "order"],
  "properties": {
    "id": { "type": "string", "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$" },
    "label": { "type": "string", "minLength": 1 },
    "stage": { "type": "string", "minLength": 1, "maxLength": 24 },
    "order": { "type": "integer", "minimum": 1 }
  }
}
```

登记原则（写入 `docs/maintenance.md`）：
- 只有维护者确认「同一产品线的不同快照 / 预览→正式」才登记；**不从 ID 字符串推断**。
- 已确认首批登记分组（其余模型仍需维护者逐组确认后再写入，不从 ID 字符串自动推断）：
  - `deepseek-v4-1-flash`（`DeepSeek-V4.1-Flash`）：`deepseek-v4-1-flash-0731`（`stage: "0731"`, `order: 1`）、`deepseek-v4-1-flash-1017`（`stage: "1017"`, `order: 2`）
  - `minimax-m3-1-flash`（`MiniMax M3.1 Flash`）：`minimax-m3-1-flash-preview`（`stage: "Preview"`, `order: 1`）、`minimax-m3-1-flash`（`stage: "正式版"`, `order: 2`）
- `unknown` 模型禁止登记；同系成员 `provider` 必须一致；`stage`、`order` 系内唯一；系内至少 2 个成员。

### 4.2 浏览器端派生结构（JSDoc，位于 `assets/topic-board.js`）

```js
/** @typedef {"best"|"latest"|"effort"} PickPolicy */
/** @typedef {"score"|"model"|"recent"} BoardSort */

/**
 * @typedef {Object} Metric
 * @property {number|null} value   // 截图总分 0–100，或工程通过率 0–100；无则 null
 * @property {"score"|"passRate"|null} kind
 * @property {number|null} task    // v3 taskCoverage（0–40），仅 kind=score
 * @property {number|null} visual  // value - task，仅 kind=score
 * @property {"rated"|"insufficient"|"unavailable"|"pending"|"legacy"|"none"} state
 * @property {number|null} rubricVersion
 */

/**
 * @typedef {Object} ReleasePhase
 * @property {"launch"|"settled"|"unknown"} kind
 * @property {number|null} days     // run.date - releaseDate，自然日
 * @property {null|"no-release-date"|"release-precision"|"run-precision"|"before-release"|"unknown-model"} reason
 */

/**
 * @typedef {Object} EffortCell
 * @property {string} effort         // 原始档位值，如 "max" / "default" / "unknown"
 * @property {number} attempts       // 该档位尝试数（当前版本内）
 * @property {Run|null} best         // 该档位最佳尝试（有指标优先）
 * @property {Metric|null} metric
 * @property {"rated"|"unrated"|"empty"} state
 * @property {boolean} isRepresentative
 */

/**
 * @typedef {Object} AttemptPoint
 * @property {Run} run
 * @property {Metric} metric
 * @property {ReleasePhase} phase
 * @property {boolean} representative
 */

/**
 * @typedef {Object} BoardRow
 * @property {string} key            // JSON.stringify([topicId, promptId, modelId | "line:"+lineageId])
 * @property {string} promptId
 * @property {string[]} modelIds     // 合并快照时 >1，按 lineage.order 升序
 * @property {Model} model           // 合并时为代表记录所属模型
 * @property {Lineage|null} lineage
 * @property {string|null} provider
 * @property {Run} representative
 * @property {Metric} metric
 * @property {number|null} rank      // 竞赛式名次；未评分分区为 null
 * @property {boolean} tied
 * @property {EffortCell[]} efforts  // 与 BoardResult.efforts 等长、同序
 * @property {AttemptPoint[]} attempts // 日期降序
 * @property {{min:number,max:number,median:number,count:number}|null} spread // 仅有指标尝试，count>=2 才非 null
 * @property {Set<ReleasePhase["kind"]>} phases
 * @property {"ranked"|"unrated"|"uncovered"} section
 */

/**
 * @typedef {Object} BoardResult
 * @property {string} promptId
 * @property {string[]} efforts      // 当前版本出现过的档位，按 U.effortOrder，非标准档位追加在后
 * @property {BoardRow[]} ranked
 * @property {BoardRow[]} unrated
 * @property {BoardRow[]} uncovered
 * @property {number} runCount       // 进入本结果的 run 数，用于不变量校验
 * @property {"score"|"passRate"|"mixed"} metricKind
 */
```

### 4.3 主题页状态（`assets/topic-state.js`）

```js
/**
 * @typedef {Object} TopicState
 * @property {string} topicId
 * @property {string} promptId        // 具体版本或 "all"
 * @property {"board"|"gallery"|"list"|"prompt"} view
 * @property {PickPolicy} pick
 * @property {string} effort          // pick!=="effort" 时为 ""
 * @property {string} provider
 * @property {string} query
 * @property {BoardSort} sort
 * @property {boolean} mergeLineage
 * @property {string} drawerModel     // "" 表示抽屉关闭
 * @property {string[]} openHistory   // conditionKey 列表
 * @property {boolean} galleryAll
 * @property {string} anchorRun       // 来自 #run-，"" 表示无
 * @property {boolean} legacy         // 解析时是否发生了旧参数映射（用于 replaceState）
 */
```

不新增 `run.json` 字段；生成器 `scripts/site-output.mjs` 的 `browserOutputs` 已通过 `...catalog` 把 `models` 全量带入 `assets/generated/catalog.js`，`lineage` 会自动进入浏览器数据，无需改生成逻辑。

---

## 5. 接口签名

### 5.1 `assets/topic-board.js`（新建，纯函数，UMD 风格同 `topic-records.js`，挂到 `global.ArchiveTopicBoard`）

```js
const LAUNCH_WINDOW_DAYS = 14;

/** 指标提取；不读 DOM。 */
function metricOf(data, topic, run): Metric

/** 默认任务版本：记录数最多，并列取版本号自然序最大；无记录返回 prompts 最后一个或 "" */
function defaultPromptId(data, topic, runs): string

/** 发布阶段；仅 YYYY-MM-DD 精度参与计算 */
function releasePhase(model, run, windowDays = LAUNCH_WINDOW_DAYS): ReleasePhase

/** 从一组尝试选代表记录；policy=effort 且无该档位时返回 null */
function pickRepresentative(data, topic, attempts, policy, effort = ""): Run | null

/** 档位格（与 efforts 列同序） */
function effortCells(data, topic, attempts, efforts, representative): EffortCell[]

/** 有指标尝试的分布；count < 2 返回 null */
function spreadOf(metrics: Metric[]): {min, max, median, count} | null

/** 竞赛式名次，原地写 row.rank / row.tied */
function assignRanks(rows: BoardRow[]): void

/**
 * 主入口。runs 须已按当前主题过滤（topic.js 里的 U.filterRuns 结果）。
 * options.promptId 必须是具体版本；"all" 由调用方按版本循环调用。
 */
function buildBoard(data, topic, runs, {
  promptId,            // string
  pick = "best",       // PickPolicy
  effort = "",         // string
  provider = "",       // string
  query = "",          // string
  sort = "score",      // BoardSort
  mergeLineage = false // boolean
}): BoardResult

/** 首页用：返回默认版本的前 n 个已评分行（只用摘要数据，不需要详情 JSON） */
function topContenders(data, topic, n = 3): BoardRow[]

global.ArchiveTopicBoard = {
  LAUNCH_WINDOW_DAYS, metricOf, defaultPromptId, releasePhase,
  pickRepresentative, effortCells, spreadOf, assignRanks, buildBoard, topContenders,
};
```

依赖：`ArchiveUI.scoreValue`、`compareModels`、`compareEfforts`、`effortOrder`、`modelProviderId`、`modelLabel`、`executionModeText`；`ArchiveTopicRecords.conditionKey`、`toolLabel`。

### 5.2 `assets/topic-state.js`（新建，挂到 `global.ArchiveTopicState`）

```js
/** ctx: { topic, prompts, runs, models, efforts, providers, defaultPromptId } */
function parseTopicState(search: string, hash: string, ctx): TopicState
/** 只输出非默认值；参数顺序固定：id,prompt,view,pick,effort,provider,q,sort,lineage,model,history*,all */
function serializeTopicState(state: TopicState, ctx): string   // 返回 "?id=...&..."
/** 旧 open 键（JSON 数组字符串）→ modelId；解析失败返回 "" */
function modelFromLegacyOpenKey(key: string): string
```

### 5.3 `assets/topic-drawer.js`（新建，挂到 `global.ArchiveTopicDrawer`）

```js
/** 渲染并 showModal；invoker 用于关闭后归还焦点 */
function open(row: BoardRow, ctx: DrawerContext, { focusEffort = "", highlightRunId = "", invoker = null }): void
function close({ restoreFocus = true }): void
function isOpen(): boolean
/** 仅生成 HTML，供单测与 topic.js 复用 */
function drawerMarkup(row: BoardRow, ctx: DrawerContext): string
function timelineModel(row: BoardRow, model: Model): {
  start: string, end: string,            // YYYY-MM-DD
  release: string | null,
  launchBand: [string, string] | null,
  points: Array<{ runId: string, date: string, x: number /*0..1*/, tone: string }>,
  skipped: number                        // 日期精度不足未绘制的尝试数
} | null                                  // 可绘制尝试 < 2 时为 null

/** @typedef {{ data, topic, liveLinks: Map<string,string>, onCompareToggle: Function, onClose: Function }} DrawerContext */
```

### 5.4 `assets/core.js`（修改，追加导出到 `global.ArchiveUI`）

```js
/** 厂商 → 调色槽 0..7；null/空 → -1（中性色）。FNV-1a 32 位哈希 mod 8，结果稳定 */
function providerSlot(provider: string | null): number
/** 指标 → 色阶名；与 §7.1.3 阈值一致 */
function scoreTone(value: number | null, state: string): "top"|"high"|"mid"|"low"|"poor"|"none"
/** 厂商色点 + 名称（颜色不作为唯一信息载体） */
function providerChip(provider: string | null, label?: string): string
/** 分值徽标：<span class="score-chip" data-tone="...">90</span> */
function scoreChip(metric: { value, kind, state }): string
```

### 5.5 `scripts/model-lineage.mjs`（新建）

```js
/** 返回错误信息数组；空数组表示通过 */
export function validateModelLineage(models: Model[]): string[]
// 检查：字段完整（交由 schema）、id 不为 unknown、同系 provider 一致、
// stage/order 系内唯一、每系 >= 2 成员、lineage.id 不与任何模型 id 冲突
```

`scripts/validate.mjs` 调用它并把错误并入现有错误汇总。

### 5.6 `scripts/css-structure.mjs`（修改）

```js
export const CSS_BASELINE = { acrossFiles: 0, repeated: 0, rawColors: <落地时测得的值，只降不升> };
/** 统计 :root 及 [data-theme] 块之外出现的十六进制 / rgb() / hsl() 颜色字面量 */
export function rawColorReport(files: Array<{ file: string, text: string }>): { total: number, byFile: Record<string, number> }
```

当前各文件十六进制颜色计数（2026-12-15 实测）：`site.css 44`、`home.css 29`、`topic.css 23`、`polish.css 14`、`guide.css 10`、`compare.css 7`、`matrix.css 3`、`document.css 2`、`model.css 1`、`topic-lifecycle.css 1`。目标：`topic.css`、`home.css`、`site.css`（:root 外）、`polish.css` 归零；`rawColors` 基线设为重构后实测值并在 `validate` 中只允许下降。

---

## 6. 边界条件处理

| # | 场景 | 处理 |
| --- | --- | --- |
| B1 | 主题无任何 run | 排行榜区显示现有空态（含工程轨道 `new:demo` / `eval:demo` 提示），隐藏筛选行与版本切换 |
| B2 | 仅 1 个任务版本 | 隐藏版本切换控件，`prompt` 参数不写入 |
| B3 | `prompt` 参数无效 | 回落默认版本，`legacy=true` 触发 replaceState |
| B4 | `prompt=all` | 每个版本一节，节内独立排名；节标题显示「v2 · M 条 · N 模型」；版本按版本号自然序降序 |
| B5 | 模型全部尝试无指标 | 行进 `unrated` 分区，代表记录取 `latest`，评分列显示「证据不足」/「无截图」状态标签 |
| B6 | 代表记录 `rubricVersion` 低于版本内最大值 | 进 `unrated`，标签「旧规则 v2」；不计名次 |
| B7 | 指标并列 | 竞赛式名次，显示 `=N`；行内顺序按日期降序、ID 升序 |
| B8 | `pick=effort` 且模型无该档位 | 进 `uncovered`（默认折叠，标题「该档位未测试 · N 个模型」）；不显示为 0 分 |
| B9 | 档位为 `default` / `unknown` / 非标准值（如 `ultra`） | 列按 `U.effortOrder` 排列，非标准值追加其后，`default`、`unknown` 最后；不映射为任何强度 |
| B10 | 档位列 > 6 | 表格容器内横向滚动，排名 + 模型两列 `position: sticky`；右侧渐隐阴影提示可滚动 |
| B11 | `modelId === "unknown"` | 行名「未记录 / 多轮混合」，中性厂商色，禁止参与快照合并，不计算发布阶段（`reason: "unknown-model"`） |
| B12 | 模型 `releaseDate` 为 null 或 `YYYY-MM` | 发布阶段 `unknown`，抽屉时间轴不画发布标记，显示「发布日期未登记 / 仅精确到月」 |
| B13 | run `date` 为 `YYYY` / `YYYY-MM` / null | 发布阶段 `unknown`（`run-precision`）；时间轴不绘制该点，底部注明「N 条日期精度不足未绘制」 |
| B14 | 实验日期早于发布日期 | `unknown` + `before-release`，徽标文案「早于官方发布日」，不归入首发期 |
| B15 | `days` 恰为 14 | 归入 `launch`（区间闭合 `0 ≤ days ≤ 14`）；15 起为 `settled` |
| B16 | 合并快照开启但当前版本内该系只出现 1 个成员 | 不合并，行照常；开关仅在至少一系有 ≥2 个成员同时出现时显示 |
| B17 | `#run-{id}` 指向其他版本 | 切换到该 run 的 `promptId`，打开其模型抽屉，滚动并高亮（2 s 背景淡出） |
| B18 | `#run-{id}` 不存在或解码失败 | 忽略，不报错（沿用现有 `anchorRun` try/catch） |
| B19 | `model` 参数指向当前版本不存在的模型 | 抽屉不打开，参数从 URL 移除 |
| B20 | 搜索 / 厂商过滤后为空 | 空态「没有符合条件的模型」+「清除筛选」按钮；版本切换仍可用 |
| B21 | 无截图 | 缩略图位显示「暂无截图」文字块（不使用占位图冒充）；工程轨道显示通过数块（复用 `U.engineeringCaseStrip`） |
| B22 | 无预览入口（历史 `kind: none`） | 缩略图链接回落截图集；无截图时不可点击，操作列显示「无预览」 |
| B23 | 对比托盘选择了不同任务版本的 run | 托盘显示警示「含不同任务版本，仅能并排查看，不比较评分」，仍允许进入对比页（对比页已有关系标注） |
| B24 | `sessionStorage` 不可用 | 沿用 `U.setupSelection` 现有降级 |
| B25 | 主题详情 JSON 加载失败 | 沿用现有错误态与「重试」 |
| B26 | 归档主题（`testingStatus: archived`） | 页头显示「已停止后续测试」徽标与原因（复用 `topic-lifecycle.js`），排行榜照常可用 |
| B27 | 390px 宽 | 行改为卡片布局，页面无水平溢出；档位格换行为胶囊 |
| B28 | `prefers-reduced-motion: reduce` | 关闭抽屉滑入、高亮淡出动画，改为即时切换 |
| B29 | 工程 / 视觉混合（`hybrid`） | `metricOf` 优先截图评分，缺失再用通过率；`BoardResult.metricKind = "mixed"` 时评分列表头显示「评分 / 通过率」并在单元格标单位 |

---

## 7. 界面设计

### 7.1 设计令牌（`assets/site.css` `:root`）

#### 7.1.1 基础色

| 令牌 | 值 | 用途 |
| --- | --- | --- |
| `--bg` | `#F6F6F3` | 页面底色（暖灰纸色，替代 `#f6f7f9`） |
| `--surface` | `#FFFFFF` | 卡片、表格、抽屉 |
| `--surface-2` | `#F0F0EC` | 行悬停、表头、轨道底 |
| `--surface-3` | `#E7E7E2` | 按下态、骨架屏 |
| `--ink` | `#15171C` | 主文字（对 `--bg` 对比度 ≈ 17:1） |
| `--ink-2` | `#464B55` | 次级文字（≈ 8.6:1） |
| `--ink-3` | `#6B717C` | 辅助说明、占位（≈ 4.8:1，满足 AA 正文） |
| `--line` | `#E2E2DC` | 分隔线 |
| `--line-strong` | `#C9C9C2` | 输入框边框、虚线空格 |
| `--accent` | `#4338CA` | 主操作、选中、链接（对白 ≈ 7.9:1） |
| `--accent-hover` | `#3730A3` | 主操作悬停 |
| `--accent-soft` | `#EEF0FF` | 选中底、首发期色带 |
| `--on-accent` | `#FFFFFF` | |
| `--focus` | `#D9480F` | 焦点环（与强调色区分） |
| `--success` / `--success-soft` | `#137A4F` / `#E3F5EC` | |
| `--warning` / `--warning-soft` | `#8A5A00` / `#FFF4DB` | 证据不足、旧规则 |
| `--danger` / `--danger-soft` | `#B42318` / `#FDECEA` | |
| `--tray-bg` | `#15171C` | 对比托盘深色底 |

**迁移别名**（同一 `:root` 内，过渡期保留，落地最后一阶段删除；`--ink` 同名直接沿用新值）：`--muted: var(--ink-3)`、`--paper: var(--bg)`、`--white: var(--surface)`、`--surface-muted: var(--surface-2)`、`--radius: var(--r-lg)`。

#### 7.1.2 厂商色槽（只用于 8 px 色点与细边，不承载文字）

| 槽 | 值 | 槽 | 值 |
| --- | --- | --- | --- |
| `--provider-0` | `#4C6EF5` | `--provider-4` | `#1098AD` |
| `--provider-1` | `#12B886` | `--provider-5` | `#D6336C` |
| `--provider-2` | `#F76707` | `--provider-6` | `#74B816` |
| `--provider-3` | `#AE3EC9` | `--provider-7` | `#F59F00` |
| `--provider-none` | `#98A2B3` | | |

厂商 → 槽由 `U.providerSlot` 哈希决定，**旁边总有厂商文字**，碰撞可接受。

#### 7.1.3 评分色阶（底 / 字，数字始终显示）

| tone | 区间 | `--tone-*-bg` | `--tone-*-fg` |
| --- | --- | --- | --- |
| `top` | ≥ 92 | `#DDF4EA` | `#0B6B4F` |
| `high` | 88–91 | `#E8F6EE` | `#1F7A45` |
| `mid` | 82–87 | `#F2F5E1` | `#566512` |
| `low` | 75–81 | `#FDF1DC` | `#8A5A00` |
| `poor` | < 75 | `#FBE4E0` | `#A33A26` |
| `none` | 无指标 | `transparent` + 1px dashed `--line-strong` | `--ink-3` |

色阶为固定 100 分制阈值（工程通过率同阈值），图例常驻排行榜表头上方。

#### 7.1.4 字体、字号、间距、圆角、阴影、动效

```css
--font-sans: Inter, "HarmonyOS Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
--font-mono: "JetBrains Mono", "Cascadia Mono", ui-monospace, Consolas, monospace; /* 均为本地字体，不引入网络字体，保持离线 */
--fs-12: 12px; --fs-13: 13px; --fs-14: 14px; --fs-16: 16px; --fs-18: 18px; --fs-22: 22px; --fs-28: 28px; --fs-36: 36px;
--lh-tight: 1.25; --lh-body: 1.55;
--s-1: 4px; --s-2: 8px; --s-3: 12px; --s-4: 16px; --s-5: 20px; --s-6: 24px; --s-7: 32px; --s-8: 48px;
--r-xs: 4px; --r-sm: 6px; --r-md: 10px; --r-lg: 14px; --r-pill: 999px;   /* 原 --radius 22px 收敛为 14px */
--shadow-1: 0 1px 2px rgb(21 23 28 / 6%);
--shadow-2: 0 8px 24px rgb(21 23 28 / 10%);
--shadow-3: 0 24px 64px rgb(21 23 28 / 18%);
--ease: cubic-bezier(.2, .7, .2, 1); --dur-1: 120ms; --dur-2: 200ms; --dur-3: 280ms;
--header-h: 56px; --toolbar-h: 52px; --container: 1280px;
```

正文 14px / 1.55；所有分数、日期、计数 `font-variant-numeric: tabular-nums`。

#### 7.1.5 基础控件

| 控件 | 规格 |
| --- | --- |
| 按钮（默认） | 高 36px、`padding: 0 14px`、`border: 1px solid var(--line-strong)`、`border-radius: var(--r-sm)`、`--surface` 底、13px/600；悬停 `--surface-2`；按下 `--surface-3` |
| 主按钮 `.primary` | `--accent` 底、白字、无边框；悬停 `--accent-hover` |
| 文字按钮 `.link-button` | 无边框无底、`--accent` 字、悬停下划线 |
| 分段控件 `.segments` | 容器 `--surface-2` 底、2px 内边距、`--r-md`；项高 32px，选中项 `--surface` 底 + `--shadow-1` + `--ink` 字（**不再用强调色实心**，降低视觉噪音） |
| 胶囊 `.chip` | 高 28px、`--r-pill`、1px `--line`、12px；`aria-pressed="true"` 时 `--ink` 底白字 |
| 输入 / 选择 | 高 36px、`--r-sm`、1px `--line-strong`；聚焦 `border-color: var(--accent)` + 焦点环 |
| 焦点环 | `outline: 2px solid var(--focus); outline-offset: 2px`（原 3px/3px） |

#### 7.1.6 暗色预留

本期只定义命名规范：所有颜色只经令牌引用（由 §5.6 闸门保证），后续在 `[data-theme="dark"]` 中覆盖同名令牌即可，不在本期交付。

### 7.2 全站头部与页脚

- 头部：`position: sticky; top: 0; height: var(--header-h)`；`--surface` 底 + 底边 1px `--line`；`z-index: 40`。
- 品牌：24×24 `--ink` 方块、`--r-xs`、内含白色「AI」11px/700；右侧文字「Coding Demo」15px/650 `--ink`。
- 导航项：13px/500 `--ink-2`，项间距 20px；悬停 `--ink`；当前页 `--ink` + 底部 2px `--accent` 指示条（`::after`，距底 0）。
- 「更多」菜单：`<details>`，面板 `--surface`、`--r-md`、`--shadow-2`、宽 200px、项高 36px。
- 移动端（< 700px）：只显示品牌 + 「对比」+「更多」，其余项进入「更多」。
- 页脚：`--bg` 底，顶边 1px `--line`，12px `--ink-3`，内容不变。
- `<meta name="theme-color">` 统一改为 `#F6F6F3`。

### 7.3 首页（`index.html` / `assets/home.js` / `assets/home.css`）

保留全部既有功能（筛选、搜索、快速选择、预览弹窗、推荐对比、继续浏览），调整呈现：

1. **Hero**：两栏（≥ 1000px）。左：eyebrow 12px `--ink-3`「AI CODING / 实验档案」，h1 `--fs-36`/700/字距 -0.02em「AI 编码实验室」，副标题 14px `--ink-2`，按钮组「打开推荐对比」(primary) +「跨案例矩阵」。右：统计卡 `--surface`、`--r-lg`、1px `--line`，4 格（案例 / 模型 / 实验 / 截图），数字 28px/650 tabular，标签 12px `--ink-3`，格间 1px 竖分隔。移动端上下堆叠，统计 2×2。
2. **主题卡片**（主题聚合视图）：
   - 网格：≥ 1100px 3 列、≥ 700px 2 列、其余 1 列；间距 20px。
   - 卡片：`--surface`、1px `--line`、`--r-lg`、`overflow: hidden`；悬停 `--shadow-2` + 边框 `--line-strong`（`transition: var(--dur-2) var(--ease)`）。
   - 封面 16:10，取默认版本第 1 名代表记录截图（与主题页一致），左上角复杂度徽标 `L3`。
   - 主体：标题 16px/650；元信息 12px `--ink-3`「N 模型 · M 次实验 · 最近 MM-DD」。
   - **领先 Top 3**：3 行，每行高 32px：名次 12px/700 `--ink-3` 宽 20px → 厂商色点 8px → 模型名 13px 单行省略 → 右侧 `score-chip`。每行链接 `topic.html?id=…#run-{代表记录}`。数据来自 `ArchiveTopicBoard.topContenders(data, topic, 3)`，替代 `home.js` 中 `podiumRuns` 的独立排序逻辑，保证首页与主题页名次一致。
   - 卡片底：文字按钮「进入排行 →」链接 `topic.html?id=…`。
3. 实验记录视图（按 run 聚合）仅换令牌，不改结构。

### 7.4 主题页（核心）

#### 7.4.1 桌面布局（≥ 1024px）

```text
┌─ 头部 56px ──────────────────────────────────────────────────────────────┐
│ ■AI Coding Demo     案例  对比  跨案例矩阵  更多▾                           │
├──────────────────────────────────────────────────────────────────────────┤
│ 案例 / 小蓝书 · 瀑布流社区                               [阅读任务正文]      │
│ 小蓝书 · 瀑布流社区                                       (已停止测试徽标)  │
│ L3 多流程交互 · N 个模型 · M 次实验（v2）· 最近 YYYY-MM-DD                  │
├─ 粘性工具栏 52px（top: 56px）─────────────────────────────────────────────┤
│ [ v2 · M | v1 · K ]   [ 排行榜 | 作品墙 | 全部记录 | 任务正文 ]   🔍 搜索模型 │
├─ 筛选行 ─────────────────────────────────────────────────────────────────┤
│ (全部 M)(OpenAI a)(Anthropic b)(Google c)…   代表：[最佳|最新|档位▾]  排序▾ ☐合并同系快照 │
├─ 图例 ───────────────────────────────────────────────────────────────────┤
│ ■≥92 ■88–91 ■82–87 ■75–81 ■<75   ┆ — 未测试   ? 证据不足     评分为截图人工复核，仅同版本可比 │
├─ 排行榜 ─────────────────────────────────────────────────────────────────┤
│  #   模型                 代表作      评分              max xhigh high med low dflt  尝试      │
│  1   ● Claude Opus 5.5    [120×75]   94 ███████▊ 38+56  [94]  ·    ·    ·   ·   ·   1 ●     ☐ › │
│      Anthropic · max · 第1轮                                                                   │
│ =2   ● GPT-6.1 Terra      [img]      91 ███████▍        [91] 91    ·    ·   ·   ·   2 ●●    ☐ › │
│ …                                                                                              │
│  ── 未评分 · 1 ────────────────────────────────────────────────────────────                    │
│  –   ● LongCat 2.5 …      [img]      证据不足           ·    ·    ·    ·   ·  ?    1 ○     ☐ › │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
                     ┌─ 对比托盘（底部居中，≥1 条时出现）─────────────────────┐
                     │ ● Opus 5.5 max ✕  ● GPT-6.1 Terra max ✕   [开始对比 2/4] │
                     └──────────────────────────────────────────────────────────┘
```

> 线框中的模型、分数与计数仅为示意，实际值全部由生成数据计算。

#### 7.4.2 页头

- 面包屑 12px `--ink-3`，「案例」链接 `index.html#projects`。
- h1 `--fs-28`/700/`--lh-tight`，最多 2 行。
- 元信息行 13px `--ink-2`，复杂度徽标为 `.chip`（悬停 `title` 显示 `complexity.reason`）；计数随当前版本变化。
- 右侧「阅读任务正文」：默认按钮，点击等同切到 `view=prompt` 并锁定当前版本。
- 下边距 20px；取消原页顶「实时对比启动器」与「费用口径」长说明（前者职责由排行榜勾选 + 抽屉快捷对比承担，后者移入「全部记录」视图顶部，默认折叠）。

#### 7.4.3 粘性工具栏 `.topic-toolbar`

- `position: sticky; top: var(--header-h); z-index: 30; height: var(--toolbar-h)`；`background: rgb(246 246 243 / 92%)`（以 `color-mix(in srgb, var(--bg) 92%, transparent)` 实现，保持令牌化）+ `backdrop-filter: blur(8px)`；底边 1px `--line`。
- 左：版本分段控件（版本 ≤ 4 个；> 4 个改为 `<select>`），项文案「v2 · 48」（版本号 · 该版本记录数）。
- 中：视图分段控件。
- 右：搜索框宽 240px，前置放大镜图标（内联 SVG，lucide `search`，已在 devDependencies，构建期不需要，直接内联 path）。
- 滚动超过页头后，工具栏左侧淡入 14px/650 主题名（`IntersectionObserver` 观察 h1）。

#### 7.4.4 筛选行 `.board-filters`

- 高 44px，`display: flex; gap: 12px; flex-wrap: wrap`。
- 厂商胶囊：「全部 N」+ 每厂商「● 名称 N」，计数为当前版本 run 数；单选，再次点击已选项回到「全部」。
- 代表策略分段：「最佳 / 最新 / 档位▾」；选「档位」弹出档位下拉（只列当前版本出现过的档位），选定后分段文案变为「档位：max」。
- 排序 `<select>`：评分（同版本内）/ 模型代际·能力·发布日期 / 实验日期从新到旧。工程轨道文案「工程通过率（同版本内）」。
- 「合并同系快照」复选框：仅在满足 B16 时显示。
- 「清除筛选」文字按钮：状态全为默认时 `disabled`。
- 仅在 `view=board|gallery` 显示；`list` 视图显示其原有筛选；`prompt` 视图隐藏。

#### 7.4.5 排行榜表 `.board`

语义：`<table class="board-table">`，`<caption class="sr-only">小蓝书 · v2 · 按最佳记录评分排名</caption>`；分区用独立 `<tbody data-section="ranked|unrated|uncovered">`，分区标题为 `<tr class="board-section"><th colspan>`。

| 列 | 宽度 | 内容与样式 |
| --- | --- | --- |
| 名次 | 56px | 28×28 圆，13px/700 tabular。第 1–3 名 `--ink` 实心白字；其余 1px `--line-strong` 描边、`--ink-2` 字；并列前缀 `=`；未评分显示 `–` |
| 模型 | minmax(220px, 1.4fr) | 首行：厂商色点 8px + `<button class="board-model">` 模型名 14px/650（无边框，悬停下划线，点击开抽屉）；合并快照时追加 `.chip` 显示代表记录 `stage`。次行 12px `--ink-3`：「厂商 · 档位 · 第 N 轮 · 日期」；若 `phases` 同时含 launch 与 settled，追加徽标「首发+后测」 |
| 代表作 | 132px | 120×75 缩略图，`--r-sm`、1px `--line`、`object-fit: cover; object-position: top`；`srcset` 用 240w 变体，`sizes="120px"`；链接实时预览（新标签），无预览回落截图集（B22） |
| 评分 | 200px | 左：数值 20px/700 tabular，`color: var(--tone-*-fg)`；右：堆叠条 120×8px、`--r-pill`、轨道 `--surface-2`，任务段 `--accent`、视觉段 `color-mix(in srgb, var(--accent) 45%, white)`；条下 11px `--ink-3`「任务 38 · 视觉 52」。工程轨道：单段条 + 「12/14 通过」。无指标：`warning` 小标签「证据不足」/「无截图」/「旧规则 v2」 |
| 档位格 ×E | 每列 56px | `<button class="effort-cell" data-tone>`，40×32、`--r-sm`、13px/650 tabular，底 / 字取色阶；`state=empty` 显示 `·`、1px dashed `--line-strong`、不可点击（`disabled`，`aria-label="max：未测试"`）；`unrated` 显示 `?`；是代表记录时 2px `--ink` 内描边；多次尝试时右上角 6px 角标点。表头档位名 12px `--ink-3`，显示 `U.effortLabel` 短形（如「max」，`title` 为中文说明） |
| 尝试 | 120px | 「N 次」13px + 尝试点列：每次尝试一个 8px 圆点（色阶色，按日期从旧到新），代表记录点外圈 2px `--ink`；有 `spread` 时第二行 11px `--ink-3`「79–87」 |
| 操作 | 88px | 对比复选按钮（`<button data-compare aria-pressed>`，28×28，选中 `--accent` 底 + 白色对勾）+ `›` 图标按钮（打开抽屉，`aria-label="查看 {模型} 全部尝试"`） |

行样式：高 ≥ 72px；底边 1px `--line`；悬停 `--surface-2`；抽屉打开对应行 `--accent-soft` 底 + 左侧 3px `--accent` 条；`#run-` 高亮行 2s 由 `--warning-soft` 淡出到透明。

表头：`position: sticky; top: calc(var(--header-h) + var(--toolbar-h))`，`--surface-2` 底，12px/600 `--ink-3`，高 36px。

表格容器：`overflow-x: auto`；名次 + 模型两列 `position: sticky; left: 0/56px; background: inherit`；容器右侧 `::after` 24px 渐隐（`linear-gradient(to left, var(--surface), transparent)`），滚动到底时移除（`scroll` 事件切换 `data-scroll-end`）。

页脚说明 12px `--ink-3`：「评分为截图人工复核分（v3，满分 100），仅在同一任务版本内可比；不代表公平性能评测。档位顺序为本站浏览顺序，不是跨模型强弱排名。」

#### 7.4.6 移动端（< 700px）

- 工具栏：版本切换折叠为 `<select>`（宽 96px）；视图分段控件改为横向滚动胶囊；搜索变为图标按钮，点击展开整行输入框。
- 筛选行：厂商胶囊横向滚动（`overflow-x: auto; scroll-snap-type: x proximity`），其余（代表策略、排序、合并）收进「筛选 ▾」底部弹层。
- 排行榜改为卡片列表（同一 DOM，CSS 用 `display: grid` 重排单元格，表头 `sr-only`）：

```text
┌──────────────────────────────────────┐
│ (1) ● Claude Opus 5.5          94    │
│     Anthropic · max · 第1轮  ███████▊ │
│ [96×60]  max 94  high ·  medium ·    │  ← 档位格变为胶囊并换行，空档位隐藏，仅保留有记录的档位
│ 1 次 ●                        ☐   ›  │
└──────────────────────────────────────┘
```

- 卡片：`--surface`、`--r-md`、1px `--line`、内边距 12px、间距 8px；缩略图 `sizes="96px"`。
- 390px 下页面不得水平溢出（浏览器测试断言 `document.documentElement.scrollWidth <= 390`）。

#### 7.4.7 模型抽屉 `#model-drawer`（`<dialog>`）

桌面：右侧面板 `width: min(560px, 44vw)`，`height: 100dvh`，`--surface`，左边 1px `--line` + `--shadow-3`；`::backdrop` `rgb(21 23 28 / 28%)`；进入 `transform: translateX(24px) → 0` + `opacity`，`var(--dur-3) var(--ease)`。
移动：底部弹层 `height: 92dvh`，顶部 `--r-lg` 圆角，顶部 36×4 拖拽指示条（仅视觉，关闭靠按钮 / 返回键）。

```text
┌──────────────────────────────── ✕ ┐
│ ● Claude Opus 5.5        Anthropic │  h2 20px/700
│ 发布 YYYY-MM-DD · v2 内 3 次尝试    │  13px --ink-2（示意，取 ordering.releaseDate）
│ ┌最佳 94┐┌最新 91┐┌范围 88–94┐┌已评分 3/3┐ │  4 个统计块，各 --surface-2 底
├────────────────────────────────────┤
│ 时间轴                               │
│ ──┆▒▒▒▒▒▒▒▒┆────●────●──────●──      │  发布日虚线 + 14 天首发带(--accent-soft)
│   发布 MM-DD      MM-DD MM-DD  MM-DD │
│ 1 条日期精度不足未绘制                 │
├────────────────────────────────────┤
│ max · Codex · 标准执行                │  条件标题 13px/650 + 「比较最近两次 →」
│ ┌──────┐ ┌──────┐                    │
│ │ img  │ │ img  │  尝试卡 160px 宽   │
│ │ 94 r02│ │ 91 r01│                   │
│ │MM-DD 发布后N天 │                     │
│ │预览 截图 记录 ☐│                     │
│ └──────┘ └──────┘                    │
│ ▸ 查看更早尝试 · 2                    │
│ xhigh · …                            │
├────────────────────────────────────┤
│ 同系快照（合并或已登记 lineage 时）    │
│ 0731 · 最佳 84   1017 · 最佳 90  →切换 │
├────────────────────────────────────┤
│ 快捷对比                              │
│ [最佳 vs 最新] [max vs xhigh] [与第 1 名] │
├────────────────────────────────────┤
│ ▸ 运行成本与环境（费用、耗时、工具）     │  默认折叠，复用现有 billingSummary/durationMarkup
└────────────────────────────────────┘
```

- 条件分组复用 `ArchiveTopicRecords.group()` 的 `conditions`（档位 → 工具 → 执行模式排序），每组默认显示最近 3 次，其余折叠（与现行「最近三条」一致），展开状态写入 `history` 参数。
- 尝试卡：160px 宽，缩略图 160×100（`sizes="160px"`，240w 变体），分值 `score-chip`，`rNN`、日期、发布阶段徽标（`launch`：`--accent-soft` 底「首发 N 天」；`settled`：`--surface-2` 底「发布后 N 天」；`unknown`：不显示，`title` 写原因），执行模式徽标（复用 `U.executionModeBadge`），操作「预览 ↗ / 截图 (N) / 记录 / 对比☐」。
- 抽屉中的图片仅在抽屉打开时插入 DOM（`loading="lazy"`），关闭后保留 DOM 缓存，切换模型时替换。
- 快捷对比链接全部生成 `compare.html?group={topic}/{prompt}&left=…&right=…`，仅当两条 run 同 `promptId` 时生成；「与第 1 名」在本行即第 1 名时隐藏。
- 时间轴：纯 CSS（绝对定位 + 百分比 `left`），高 56px；轴线 1px `--line-strong`；发布标记 1px dashed `--ink-2` + 11px 标签；首发带 `--accent-soft`；点 10px 色阶色，代表记录外圈 2px `--ink`；点为 `<a href="#run-…">`，`aria-label="2026-10-22 · max · 92 分"`。

#### 7.4.8 作品墙（`view=gallery`）

- 网格：≥ 1280px 4 列、≥ 1000px 3 列、≥ 700px 2 列、其余 1 列；间距 16px。
- 卡片：封面 16:10（沿用竖图封面变体），左上名次徽标，主体：模型名 + 厂商色点、`score-chip`、「档位 · 第 N 轮 · 日期」、按钮「实时预览 ↗」+ 对比☐ +「N 次尝试 ›」（打开抽屉）。
- 移除卡内档位下拉与「每模型仅展最佳 1 条」开关；去重规则直接使用排行榜代表记录（与当前 `pick` 一致）。`all=1` 时显示当前版本全部尝试，卡片底部标注「第 N 轮」。
- 图片 `sizes` 依据上方断点重算：`(max-width: 700px) calc(100vw - 32px), (max-width: 1000px) calc(50vw - 28px), (max-width: 1280px) calc(33vw - 24px), 296px`，并更新 style-baseline 中对应钉子。

#### 7.4.9 全部记录（`view=list`）

- 保留现有台账表格列（`作品 / 模型 / 档位 / 实验日期 / 截图评分 / 费用记录 / 执行耗时 / …`），只换令牌。
- 原页顶 `#pricing-context` 移到本视图顶部，默认折叠。

#### 7.4.10 对比托盘

- 复用 `U.setupSelection`、`#compare-tray`、`#replace-dialog` 现有逻辑与 DOM ID（避免改动 `core.js` 选择逻辑）。
- 样式：`position: fixed; bottom: 16px; left: 50%; transform: translateX(-50%)`；`max-width: 720px`；`--tray-bg` 底、白字、`--r-lg`、`--shadow-3`；选项胶囊 `rgb(255 255 255 / 10%)` 底 + 厂商色点 + 名称 + 档位 + ✕；主按钮「开始对比 n/4」（n < 2 时 `disabled`）；B23 警示为 `--warning-soft` 底小条。
- 移动：贴底全宽，`bottom: 0`，圆角仅顶部，`padding-bottom: env(safe-area-inset-bottom)`；页面主体追加等高底部留白，避免遮挡最后一行。

#### 7.4.11 交互逻辑汇总

| 触发 | 行为 | URL | 焦点 / 播报 |
| --- | --- | --- | --- |
| 切换版本 | 重算排行榜；关闭抽屉；保留厂商 / 搜索 / 策略 / 排序 | `replaceState` | `#topic-count`（`role=status`）播报「v1 · 5 个模型」 |
| 切换视图 | 显示对应区块；抽屉关闭 | `replaceState` | 焦点留在分段控件 |
| 厂商胶囊 / 排序 / 策略 / 合并 | 重算并重排 | `replaceState` | 播报「按最新一次重新排序 · N 个模型」 |
| 搜索输入 | 150ms 防抖；匹配模型名、模型 ID、厂商、档位、工具、执行模式 | `replaceState` | 结果数播报；`archive_search` 只记长度与结果数 |
| 点模型名 / `›` | 打开抽屉 | `pushState`（`model=`），返回键关闭 | 焦点到抽屉 h2（`tabindex="-1"`）；关闭归还到触发按钮 |
| 点档位格 | 打开抽屉并滚动到该档位条件组，组标题闪烁高亮 | `pushState` | 同上 |
| 抽屉 ✕ / Esc / 点遮罩 | 关闭；若由本页 `pushState` 打开则 `history.back()`，否则 `replaceState` 去掉 `model` | — | 归还焦点 |
| `popstate` | 重新 `parseTopicState` 并渲染（打开 / 关闭抽屉） | — | — |
| 对比☐ | 加入 / 移出托盘；满 4 条时打开替换对话框（现有） | 不写主题 URL | `archive_pick`（现有事件） |
| 缩略图 / 「预览 ↗」 | 新标签打开实时预览 | — | `archive_preview_open`（现有事件） |
| 「开始对比」 | 跳转 `compare.html` 并带入所选 run | — | `archive_compare_start` 由对比页按现有规则记录 |
| `#run-` 进入 | 见 B17 | 规范化后 `replaceState` | 滚动到尝试卡 |

键盘：表格内所有可交互元素为原生 `button` / `a`，Tab 顺序为 名次 → 模型 → 缩略图 → 档位格（左到右）→ 对比 → `›`；抽屉 `showModal()` 自带焦点约束。

### 7.5 对比页、矩阵页、模型概览、收藏页、截图集、404

- 只做令牌接入与头部统一，不改交互：替换 `compare.css`、`matrix.css`、`model.css`、`library.css`、`screenshots.css` 中的颜色字面量为令牌；按钮、分段、胶囊改用 §7.1.5 共享样式。
- 对比页侧栏中的模型名前加厂商色点（`U.providerChip`），评分改用 `U.scoreChip`。
- 生成阅读页（`scripts/site-output.mjs` 第 561 行附近的 HTML 模板）同步新头部结构与 `theme-color`；`assets/document.css` 接入令牌。

### 7.6 可访问性

- 颜色从不单独承载信息：分值始终有数字；厂商色点旁始终有名称；空档位用 `·` + `aria-label`。
- 所有文字对比度 ≥ 4.5:1（`--ink-3` on `--surface-2` 实测需 ≥ 4.5，落地时用浏览器测试脚本计算校验，见 §10.2）。
- 触控目标 ≥ 28×28（档位格 40×32，移动端操作按钮 44×44）。
- 动效遵守 `prefers-reduced-motion`。

---

## 8. 文件清单（精确路径）

### 8.1 新建

| 路径 | 作用 |
| --- | --- |
| `assets/topic-board.js` | 排行榜纯逻辑（§5.1） |
| `assets/topic-state.js` | 主题页 URL 状态解析 / 序列化与旧链接映射（§5.2） |
| `assets/topic-drawer.js` | 模型抽屉渲染与开关（§5.3） |
| `scripts/model-lineage.mjs` | `lineage` 字典校验（§5.5） |
| `tests/topic-board.test.mjs` | 排行榜单元测试 |
| `tests/topic-state.test.mjs` | URL 状态单元测试 |
| `tests/model-lineage.test.mjs` | 快照字典校验单元测试 |
| `tests/browser/topic-board.spec.mjs` | 排行榜浏览器回归 |
| `tests/browser/topic-drawer.spec.mjs` | 抽屉浏览器回归 |

### 8.2 修改

| 路径 | 改动 |
| --- | --- |
| `catalog/schema.json` | 新增 `$defs.modelLineage` |
| `catalog/models.json` | 为已确认的两组模型添加 `lineage`（§4.1） |
| `scripts/validate.mjs` | 调用 `validateModelLineage`；调用 `rawColorReport` 并对比 `CSS_BASELINE.rawColors` |
| `scripts/css-structure.mjs` | 新增 `rawColorReport` 与 `rawColors` 基线 |
| `scripts/site-output.mjs` | 阅读页 HTML 模板头部与 `theme-color`（约第 561 行） |
| `assets/core.js` | 新增并导出 `providerSlot`、`scoreTone`、`providerChip`、`scoreChip` |
| `assets/topic-records.js` | 额外导出 `recent`（供 `topic-board.js` 复用，避免第二套日期排序） |
| `assets/topic.js` | 重写为控制器：状态 → `buildBoard` → 渲染四视图；删除 `modelsMarkup`、`modelRecord`、`entries`、矩阵渲染、页顶实时启动器、`gallerySelection`、去重开关逻辑 |
| `assets/topic.css` | 重写：工具栏、筛选行、排行榜、抽屉、作品墙；删除 `.topic-model-group`、`.model-records-table`、`.matrix-*`、`.topic-live`、`.gallery-variant-*`、`.topic-dedupe-toggle` 等失效规则 |
| `assets/topic-lifecycle.js`、`assets/topic-lifecycle.css` | 归档徽标挂载点改到新页头；颜色改令牌 |
| `topic.html` | 引入 `topic-state.js`、`topic-board.js`、`topic-drawer.js`（`defer`，顺序：catalog → core → notebook → evidence → topic-records → topic-state → topic-board → topic-drawer → topic → topic-lifecycle → analytics）；新增 `<dialog id="model-drawer" aria-labelledby="model-drawer-title">`；新头部；`theme-color` |
| `assets/site.css` | §7.1 令牌、迁移别名、头部、按钮 / 分段 / 胶囊、`score-chip`、`provider-dot`、托盘新样式 |
| `assets/polish.css` | 跨页微调改用令牌；删除与新共享组件冲突的规则 |
| `index.html` | 新头部、Hero 结构、引入 `assets/topic-records.js` 与 `assets/topic-board.js`、`theme-color` |
| `assets/home.js` | 主题卡片改为 Top 3（`topContenders`），移除 `podiumRuns` 独立排序；链接改向排行榜 |
| `assets/home.css` | Hero、卡片、Top 3 样式；颜色改令牌 |
| `compare.html`、`assets/compare.css`、`assets/compare.js` | 新头部；令牌；侧栏厂商色点与 `scoreChip`（`compare.js` 仅改两处渲染调用） |
| `matrix.html`、`assets/matrix.css` | 新头部；令牌 |
| `model.html`、`assets/model.css` | 新头部；令牌 |
| `library.html`、`assets/library.css` | 新头部；令牌 |
| `screenshots.html`、`assets/screenshots.css` | 新头部；令牌 |
| `404.html` | 新头部；`theme-color` |
| `assets/document.css` | 阅读页令牌 |
| `tests/css-structure.test.mjs` | 增加 `rawColorReport` 用例 |
| `tests/browser/style-baseline.spec.mjs` | 按 §10.3 更新 / 新增钉子 |
| `tests/browser/topic-models.spec.mjs` | 改为断言旧 `view=models` / `open` / `history` 链接映射到抽屉 |
| `tests/browser/topic-list.spec.mjs` | `view=list` 保持；补充费用口径已移入本视图 |
| `tests/browser/flow.spec.mjs`、`browsing-clarity.spec.mjs`、`model-provider-filter.spec.mjs`、`model-ordering.spec.mjs`、`topic-lifecycle.spec.mjs`、`ui-refinements.spec.mjs`、`live-comparison.spec.mjs`、`home-directory.spec.mjs`、`archive.spec.mjs`、`mobile-browsing-flow.spec.mjs`、`site-quality.spec.mjs`、`analytics.spec.mjs`、`evidence-summary.spec.mjs`、`capture-browsing.spec.mjs`、`related-selection.spec.mjs`、`scoring-v3.spec.mjs` | 均含 `topic.html` / 旧视图选择器引用（已 grep 确认），逐个把 `.gallery-card`、`[data-topic-view="models"]`、`#topic-provider-bar`、`#topic-dedupe` 等选择器迁移到新 DOM；行为断言保持 |
| `docs/maintenance.md` | 重写「主题页浏览」；「模型展示与对比排序」增加 `lineage` 登记规则；「生成的站点资料」无变化 |
| `docs/archive-workspace.md` | 更新主题页与首页卡片描述 |
| `AGENTS.md` | 「首页与文档」增补两条：①主题页默认视图为排行榜、代表记录策略与默认版本规则；②站点样式颜色只能经 `site.css` 令牌引用（`validate` 闸门） |
| `assets/generated/**` | 由 `npm run generate` 重新生成（`catalog.js` 含 `lineage`、阅读页新头部），不手改 |

### 8.3 样式归属检查表

| 选择器族 | 唯一归属文件 |
| --- | --- |
| `:root` 令牌、`.site-header`、`.brand`、按钮 / `.segments` / `.chip`、`.score-chip`、`.provider-dot`、`.tray` | `assets/site.css` |
| `.board*`、`.effort-cell`、`.topic-toolbar`、`.board-filters`、`#model-drawer`、`.drawer-*`、`.attempt-card`、`.timeline*`、`.topic-gallery*` | `assets/topic.css` |
| `.topic-archive-*` | `assets/topic-lifecycle.css` |
| `.hero*`、`.topic-card*`、`.top-contenders*` | `assets/home.css` |
| 跨页排版微调（链接下划线、`tabular-nums` 工具类等） | `assets/polish.css` |

不得新增页面样式文件（避免违反 AGENTS「页面专属规则只放该页的样式表」）。

### 8.4 不修改（显式声明）

`demos/**`、`previews/**`、`catalog/screenshot-captures/**`、`catalog/score-reviews/**`、`catalog/scoring-rubric.json`、`catalog/batches.json`、`assets/analytics.js`、`scripts/generate.mjs`、`scripts/capture-*.mjs`、`scripts/demo-sync.mjs`、`scripts/new-demo.mjs`、`.cnb.yml`、GitHub Pages 设置。

---

## 9. 实施阶段与提交切分

| 阶段 | 内容 | 产出提交（Conventional Commits，中文） | 退出条件 |
| --- | --- | --- | --- |
| P0 | 令牌、迁移别名、全站头部 / 页脚、基础控件；`rawColorReport` 闸门（先以当前值为基线） | `style(site): 引入设计令牌并统一全站头部` | 全部现有测试通过；style-baseline 钉子按新外观更新 |
| P1 | `topic-board.js`、`topic-state.js`、`model-lineage.mjs`、schema、`core.js` 辅助函数 + 单元测试 | `feat(topic): 新增排行榜派生逻辑与主题页状态解析` | `npm test` 全绿，含不变量测试 |
| P2 | 主题页重写：排行榜、筛选行、抽屉、作品墙收敛、全部记录、旧链接映射；`topic.css` 重写 | `feat(topic): 主题页改为模型排行榜并以抽屉承载档位与重跑` | 新增浏览器测试 + 迁移后的旧测试全绿；390px 无溢出 |
| P3 | 首页 Hero 与主题卡片 Top 3 | `feat(home): 主题卡片展示同版本领先模型` | `home-directory.spec.mjs` 等通过 |
| P4 | 对比 / 矩阵 / 模型 / 收藏 / 截图集 / 404 / 阅读页令牌接入；`rawColors` 基线下调 | `style(site): 其余页面接入设计令牌` | `validate` 通过且 `rawColors` 下降 |
| P5 | 为已确认的两组模型登记 `lineage`；文档更新；删除迁移别名 | `docs: 更新主题页浏览与模型快照登记规则` / `chore(catalog): 登记已确认的同系快照` | 全量提交前检查通过 |

每个阶段独立可发布（GitHub Pages 提交即上线），P2 前旧主题页保持可用。

---

## 10. 测试方案

### 10.1 单元测试（`node --test`，用 `vm.runInNewContext` 加载浏览器脚本，沿用 `tests/topic-records.test.mjs` 方式）

`tests/topic-board.test.mjs`

| 用例 | 断言 |
| --- | --- |
| `pickRepresentative best picks highest metric and breaks ties by date then id` | 构造 3 条同分 / 不同日期 run，结果确定 |
| `best never prefers an unrated attempt over a rated one` | `insufficient` 的较新 run 不被选中 |
| `all-unrated contender falls back to latest and lands in unrated section` | `section === "unrated"`，`rank === null` |
| `latest policy reuses topic-records recent ordering` | 与 `ArchiveTopicRecords.recent` 排序一致 |
| `effort policy without matching effort moves row to uncovered` | 不出现 0 分 |
| `assignRanks uses competition ranking` | `[94, 91, 91, 90] → [1, 2, 2, 4]`，`tied` 正确 |
| `releasePhase boundaries` | 0 天 / 14 天 → `launch`；15 天 → `settled`；−1 天 → `before-release`；`YYYY-MM` 任一侧 → `unknown` 且 reason 正确；`unknown` 模型 → `unknown-model` |
| `effortCells follow site effort order and keep non-standard efforts` | 顺序 `max, xhigh, high, medium, low, <非标准>, default, unknown` |
| `spreadOf requires two rated attempts` | 单条返回 null；中位数偶数取平均 |
| `rubric version mismatch is excluded from ranking` | 构造 v2 / v3 混合 |
| `mergeLineage groups explicit lineage only` | 未登记 `lineage` 的相似 ID 不合并；`unknown` 不合并 |
| **不变量** `every run of every topic appears exactly once per prompt board` | 遍历 `loadCatalog()` 全部主题 × 版本 × 三种 pick：`ranked+unrated+uncovered` 的 `attempts` 合计 = 该版本 run 数，无重复 |
| **一致性** `best board order matches compareRunsBySort score order` | 每版本：各模型最佳 run 按 `U.compareRunsBySort(..., "score")` 排序结果 = `ranked` 行顺序 |
| `engineering topics rank by passRate` | `ticket-ledger-api`、`scheduler-debug-refactor` 的 `metricKind === "passRate"` |
| `defaultPromptId picks the most populated version` | `bluebook → "v2"`；单版本主题返回唯一版本 |
| `topContenders returns at most n ranked rows from default prompt` | 与 `buildBoard(...).ranked.slice(0, n)` 相同 |

`tests/topic-state.test.mjs`

| 用例 | 断言 |
| --- | --- |
| `defaults are not serialized` | 默认状态序列化为 `?id=bluebook` |
| `round trip keeps every non-default field` | parse(serialize(s)) 深等 |
| `legacy view=models and open keys open the drawer` | `drawerModel` 正确、`view === "board"`、`legacy === true` |
| `legacy view=matrix maps to board` | |
| `bare effort maps to pick=effort` | |
| `invalid values fall back` | 非法 `view` / `pick` / `sort` / `prompt` / `provider` 回落默认 |
| `anchor run switches prompt` | `#run-` 指向 v1 run 时 `promptId === "v1"` |
| `malformed hash is ignored` | `#run-%E0%A4%A` 不抛错 |

`tests/model-lineage.test.mjs`

| 用例 | 断言 |
| --- | --- |
| `current catalog passes` | `validateModelLineage(models) → []` |
| `rejects unknown model lineage` / `mixed providers` / `duplicate stage` / `duplicate order` / `single-member lineage` / `lineage id colliding with model id` | 分别返回对应错误 |

`tests/css-structure.test.mjs`（追加）

| 用例 | 断言 |
| --- | --- |
| `raw colors inside :root are ignored` | |
| `raw colors outside :root are counted per file` | 含 hex、`rgb()`、`hsl()` |
| `current site does not exceed rawColors baseline` | |

### 10.2 浏览器测试（Playwright，自动覆盖 `root` 与 `pages-subpath` 两个项目）

`tests/browser/topic-board.spec.mjs`

1. `topic.html?id=bluebook` 默认 `view=board`、版本 `v2`；行数 = `buildBoard` 计算的 `ranked + unrated` 行数（在测试内用 `loadCatalog` + vm 计算期望值）。
2. 第 1 行模型 = 期望第 1 名；并列行显示 `=N`。
3. 厂商胶囊：点击 `OpenAI` 后所有行厂商为 OpenAI，URL 含 `provider=OpenAI`；再次点击恢复。
4. 代表策略切换「最新」后行顺序与期望一致；URL 含 `pick=latest`；刷新后保持。
5. 选择「档位：max」后无 max 记录的模型位于折叠分区，计数正确。
6. 点击档位格打开抽屉并滚动到该档位组（断言组在视口内）。
7. `sort=model` 时名次列显示序号灰字与提示。
8. 搜索无结果显示空态，「清除筛选」恢复。
9. 旧链接：`view=models`、`view=matrix`、`effort=max`、`open=…` 各自被规范化（断言最终 `location.search`）。
10. `#run-{v1 某 run}` 切到 v1 并打开抽屉、高亮该尝试卡。
11. 390×844：行为卡片布局、`scrollWidth ≤ 390`、厂商胶囊可横向滚动。
12. 对比：勾选 2 行 → 托盘出现「开始对比 2/4」→ 点击进入 `compare.html` 且两侧为所选 run。
13. 跨版本选择（`prompt=all`）托盘出现警示条。
14. 对比度：在页面内计算 `--ink-3` 文字对其背景的对比度 ≥ 4.5。

`tests/browser/topic-drawer.spec.mjs`

1. 点击模型名打开 `dialog[open]`，焦点在 `#model-drawer-title`；URL 含 `model=`。
2. Esc 关闭，焦点回到触发按钮；URL 去掉 `model`。
3. 打开后浏览器「返回」关闭抽屉且停留在主题页。
4. 尝试卡数量 = 该模型当前版本 run 数；「查看更早尝试」展开后 URL 含 `history=`。
5. 抽屉打开前不请求其内缩略图（监听 `request`，断言无对应 webp 请求）。
6. 有日精度发布日期的模型显示发布标记与首发带；`releaseDate` 为 null 的模型不显示并有说明文案。
7. 快捷对比链接两侧 `promptId` 相同（解析 href 并查 catalog）。
8. 移动端抽屉为底部弹层（`getBoundingClientRect().top > 0` 且高度 ≈ 92dvh）。
9. `prefers-reduced-motion: reduce`（`page.emulateMedia`）下抽屉无 `transition-duration`。

### 10.3 计算样式钉子（`tests/browser/style-baseline.spec.mjs`）

- `PAGES` 新增：`topicBoard: "topic.html?id=bluebook"`、`topicDrawer: "topic.html?id=bluebook&model=claude-opus-5-5"`。
- 新增钉子（1440 与 390 两档）：
  - `.site-header`：`height: 56px`、`background-color: rgb(255, 255, 255)`
  - `body`：`background-color: rgb(246, 246, 243)`、`color: rgb(21, 23, 28)`
  - `.topic-toolbar`：`position: sticky`、`top: 56px`、`height: 52px`
  - `.board-table thead th`：`font-size: 12px`、`height: 36px`
  - `.board-rank`：`width: 28px`、`height: 28px`
  - `.board-thumb img`：`width: 120px`、`height: 75px`（390 档 `96px` / `60px`），并核对 `sizes` 与实际宽度一致（AGENTS 提交前检查第 9 条）
  - `.effort-cell`：`width: 40px`、`height: 32px`、`border-radius: 6px`
  - `.score-bar`：`width: 120px`、`height: 8px`
  - `#model-drawer`：1440 档 `width: 560px`；390 档 `height` ≈ `0.92 × 844`
  - `.tray`：`border-radius: 14px`、`background-color: rgb(21, 23, 28)`
- 已有 `home@1440` / `home@390` / `topic` / `topicGallery` 等钉子按新外观更新；提交信息逐条写明外观变化。

### 10.4 命令（PowerShell / bash 通用）

```sh
# 单元测试（新增文件可单独跑）
node --test tests/topic-board.test.mjs tests/topic-state.test.mjs tests/model-lineage.test.mjs tests/css-structure.test.mjs
npm test

# 语法检查
node --check assets/home.js
node --check assets/topic.js
node --check assets/topic-board.js
node --check assets/topic-state.js
node --check assets/topic-drawer.js
node --check assets/core.js

# 生成与校验
npm run generate
npm run validate
git diff --check

# 浏览器回归（首次需 npx playwright install chromium）
npx playwright test tests/browser/topic-board.spec.mjs tests/browser/topic-drawer.spec.mjs
npx playwright test tests/browser/style-baseline.spec.mjs
npx playwright test tests/browser/topic-models.spec.mjs tests/browser/topic-list.spec.mjs tests/browser/home-directory.spec.mjs
npm run test:browser

# 生成器幂等（第二次 generate 后无差异）
npm run generate
git status --porcelain assets/generated
```

---

## 11. 验收清单

### 11.1 自动化（全部必须通过）

- [ ] `npm run generate` 后 `npm run validate` 通过（含 `lineage` 校验、CSS 重复闸门 `acrossFiles: 0 / repeated: 0`、`rawColors` 不高于基线）。
- [ ] `npm test` 全绿，含 §10.1 不变量与一致性测试。
- [ ] `npm run test:browser` 在 `root` 与 `pages-subpath` 两个项目全绿。
- [ ] `node --check` 覆盖所有新增 / 修改的浏览器脚本。
- [ ] `git diff --check` 无输出；`assets/generated`、`previews` 未被忽略；无 `node_modules`、`dist`、`test-results` 误提交。

### 11.2 人工（`npm run preview` → `http://127.0.0.1:4173/`）

| 检查 | 地址 |
| --- | --- |
| 排行榜默认态 | `/topic.html?id=bluebook` |
| 多轮模型抽屉（5 次尝试、跨版本） | `/topic.html?id=bluebook&model=minimax-m3-1-flash-preview` |
| 多档位模型 | `/topic.html?id=bluebook&model=gpt-6-1-sol` |
| 首发 / 后测徽标 | `/topic.html?id=bluebook&model=gpt-6-astra` |
| 档位策略 | `/topic.html?id=voxel-construction-site&pick=effort&effort=xhigh` |
| 工程轨道 | `/topic.html?id=ticket-ledger-api` |
| 归档主题 | `npm run topic:status -- list --all` 中任一 archived 主题 |
| 旧链接 | `/topic.html?id=circuit-lab&view=models`、`&view=matrix` |
| 首页 Top 3 与主题页名次一致 | `/index.html` → 任一主题卡片 |
| 对比流程 | 排行榜勾选 2 条 → 对比页两侧正确 |
| 390px 无水平溢出 | DevTools 390×844，以上各页 |
| Pages 子路径 | `SITE_BASE=/ai-coding-demo/` 启动 `node scripts/serve.mjs --read-only` 后访问同样地址 |
| 统计 | DevTools 网络面板拦截 `googletagmanager.com`，页面功能不受影响，每页仅初始化一次 |

---

## 12. 风险与回滚

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| 默认版本从「全部」改为「记录最多版本」 | 旧分享链接（无 `prompt`）看到的范围变小 | 版本切换控件常驻并显示计数；文档记录行为变化；`prompt=all` 可恢复旧范围 |
| 移除「按模型」「档位覆盖」视图 | 习惯用户找不到 | 旧 URL 自动映射；抽屉 + 档位格完整覆盖其信息（测试断言尝试数一致） |
| 色阶阈值被误读为能力评级 | 违背对比边界 | 图例与页脚常驻口径说明；不跨任务汇总 |
| 厂商哈希色碰撞 | 两厂商同色 | 色点旁始终有文字；不以颜色区分逻辑 |
| `lineage` 登记有误 | 错误合并 | 默认不合并；仅维护者确认后登记；`validate` 校验 provider 一致与唯一性 |
| 大量测试选择器迁移 | P2 工作量 | 新 DOM 保留 `data-run-card`、`data-compare`、`#run-{id}`、`#topic-count`、`[data-topic-view]` 等稳定钩子，减少改动面 |
| 样式钉子大面积变化 | 评审难 | 按阶段分提交，每次提交信息列出钉子变化 |

回滚：每阶段为独立提交，`git revert <commit>` 即恢复；数据层（`lineage`）为可选字段，回滚前端不影响生成与校验。
