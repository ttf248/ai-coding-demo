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

# 迷你关系型 SQL 查询引擎 · 任务正文 v1

使用纯 Node.js 22+（ESM，禁止引入任何第三方 SQL 或解析器 npm 包，禁止调用 `node:sqlite` 等内置 SQL 引擎代执行）从零实现一个内存关系型 SQL 查询引擎（包含手写词法分析器、递归下降语法分析器 AST 与查询执行器）。

## 交付入口

1. **模块入口 `index.mjs`**
   - 导出函数 `executeSQL(sql, tables)`：
     - `sql`：字符串形式的 SQL 查询语句（支持末尾可选分号 `;`、关键字大小写不敏感、`--` 单行注释）。
     - `tables`：键值对象，如 `{ users: [{ id: 1, name: "Alice" }], orders: [...] }`。
     - 返回 `{ columns: string[], rows: Record<string, any>[] }`（每行按结果列键组织，`columns` 保持 SELECT 投影顺序）。
2. **命令行入口 `cli.mjs`**
   - 支持：`node cli.mjs --data <json-file> --sql "<query>"`
   - 成功时向 stdout 输出合法 JSON `{ "columns": [...], "rows": [...] }` 并以退出码 `0` 结束；语法或语义错误时向 stderr 输出包含行列号的错误说明并以非零退出码结束。

## 必须支持的 SQL 子集

1. **SELECT 投影**：`*`、单列、表限定列 `t.col`、算术表达式（`+` `-` `*` `/` 与括号优先级）、`AS` 别名、`SELECT DISTINCT`。
2. **FROM 与连接**：单表、表别名（`FROM orders o` 或 `FROM orders AS o`）、`INNER JOIN` 与 `LEFT JOIN ... ON <expr>`（支持连续多表 JOIN；`LEFT JOIN` 未匹配右表列值为 `null`）。
3. **WHERE 过滤与三值逻辑**：
   - 比较运算符：`=`、`!=`、`<>`、`<`、`<=`、`>`、`>=`
   - 逻辑运算符：`NOT` > `AND` > `OR` 及括号分组
   - 特殊谓词：`IS NULL`、`IS NOT NULL`、`IN (...)`、`LIKE`（`%` 匹配任意长度字符、`_` 匹配单字符）
   - 字符串字面量支持单引号及双单引号转义（`'O''Brien'`）
   - **NULL 语义**：与 `NULL` 做 `=`/`!=`/`<` 等普通比较结果均为未知（在 WHERE 中不匹配，严禁把 `null = null` 判为 true）。
4. **GROUP BY 与聚合**：
   - 聚合函数：`COUNT(*)`、`COUNT(expr)`（忽略 `null`）、`SUM(expr)`、`AVG(expr)`、`MIN(expr)`、`MAX(expr)`。
   - 支持全表无 `GROUP BY` 聚合，以及 `GROUP BY col1, col2` + `HAVING <expr>` 过滤。
5. **ORDER BY / LIMIT / OFFSET**：
   - 支持多键排序（`ASC` / `DESC`，默认 `ASC`），支持按 SELECT 别名或表达式排序，以及 `LIMIT n`、`OFFSET m`。
6. **精确错误报告**：
   - 遇到非法语法、未闭合字符串、缺失表或未知列时，抛出带 `line`（1-based）与 `column`（1-based）属性及清晰消息的 `Error`，不得静默返回空结果或陷入死循环。

怎么不是在当前目录执行案例，而是自己新建了目录，是上的 git 改动，改坏了规则吗
