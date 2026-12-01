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

# 增量目录同步与三路冲突合并 CLI · 任务正文 v1

使用纯 Node.js 22+ 标准库（ESM，不引入第三方 npm 包）实现一个双向增量目录同步与三路冲突处理命令行工具，入口文件为 `cli.mjs`。

## 命令格式

```bash
node cli.mjs sync --left <dir> --right <dir> --state <state-file> [--dry-run] [--json] [--conflict keep-left|keep-right|both|fail] [--ignore <pattern>]
```

说明：
- `--ignore` 可重复传入多次（例如 `--ignore "*.tmp" --ignore "node_modules"`），支持基础通配符 `*` 及目录名匹配。
- `--conflict` 默认为 `fail`。
- `--json` 时向 stdout 输出结构化 JSON 摘要：`{ "actions": [...], "conflicts": [...], "stats": { "copied": n, "deleted": n, "conflicts": n, "unchanged": n } }`。

## 核心同步语义（三路基线）

工具必须使用 `--state <state-file>` 持久化上次同步后的基线清单（记录各相对路径的 SHA-256 摘要，推荐使用流式读取计算哈希，避免大文件一次性撑爆内存）。

1. **首次同步（基线不存在）**
   - 仅一侧存在的文件复制到另一侧；两侧均存在且内容完全一致则视为已同步；两侧均存在但内容不同视为冲突，按 `--conflict` 策略处理。
   - 同步完成后写入基线状态文件（自动创建所需父目录）。
2. **增量单侧变更传播**
   - 相比基线，仅一侧新增或修改的文件应同步到另一侧。
   - **单侧删除传播**：相比基线，若一侧删除了某文件且另一侧文件内容与基线一致（未修改），则应将该删除传播到另一侧（不能误将其当成另一侧“新增”而拷回）。
   - 两侧各自改成完全相同的内容时，不构成冲突，仅更新基线。
3. **冲突处理策略（双侧不同修改，或一侧修改另一侧删除）**
   - `fail`：不破坏双方冲突文件，向结果报告记录冲突并以退出码 `2` 退出。
   - `keep-left`：以左侧状态为准覆盖/同步到右侧（含左侧删除场景），更新基线并退出 `0`。
   - `keep-right`：以右侧状态为准覆盖/同步到左侧，更新基线并退出 `0`。
   - `both`：保留双方版本（为冲突方生成清晰命名的冲突副本，例如 `name.conflict-right.ext` 或同级冲突副本，确保双方原始字节均完整保留），退出 `0`。
4. **Dry-run 与幂等性**
   - `--dry-run` 仅计算并输出计划执行的操作与冲突，严禁修改 `--left`、`--right` 目录内的任何文件，也不得创建或修改 `--state` 文件。
   - 同步完成后立即再次执行相同命令，必须为幂等无操作（`copied: 0, deleted: 0, conflicts: 0`）。
5. **边界与退出码**
   - 正确处理嵌套子目录、Unicode 文件名（如中文）与任意二进制字节文件（按字节无损同步）。
   - 退出码规范：`0` 成功；`2` 存在未解决冲突（`--conflict fail`）；`1` 命令行参数非法、缺失必填选项或目标目录不存在。

怎么不是在当前目录执行案例，而是自己新建了目录，是上的 git 改动，改坏了规则吗
