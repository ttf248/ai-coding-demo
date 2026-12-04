# MiniMax M4 · 增量目录同步与三路冲突合并 CLI

## 原始提示词

见 [完整原始输入](prompt.md)。

## 运行与复盘

### 运行方式

- 命令：`node cli.mjs sync --left <dir> --right <dir> --state <state-file> [--dry-run] [--json] [--conflict keep-left|keep-right|both|fail] [--ignore <pattern>]`
- 自带测试：`node --test tests/*.test.mjs`（11 项，全部通过）。
- 主题黑盒套件：`npm run eval:demo -- dir-sync-cli--minimax-m4-max-r01`（9/9 通过）。

### 结构

| 文件 | 职责 |
| --- | --- |
| `cli.mjs` | 参数解析与校验、输出、退出码 |
| `src/scan.mjs` | 递归扫描与流式 SHA-256 |
| `src/ignore.mjs` | 忽略模式编译 |
| `src/plan.mjs` | 三路合并计划（纯计算，不触碰文件系统） |
| `src/apply.mjs` | 执行计划并原子写入基线 |
| `src/state.mjs` | 基线清单读写 |

### 实现要点

- **三路基线**：每个路径结合左 / 右 / 基线三方状态分类。单侧新增或修改单向复制；一侧删除且另一侧与基线一致时传播删除；两侧改成相同内容只更新基线；两侧不同修改、一侧修改另一侧删除、两侧新建不同内容为冲突。
- **计划与执行分离**：`--dry-run` 与真实执行共用同一份计划，dry-run 不触碰两侧目录，也不创建或修改基线。
- **冲突策略**：
  - `fail`：冲突文件原样保留，其余无冲突变更照常同步，基线保留冲突条目的旧值（下次运行得到同样的冲突），退出码 `2`。
  - `keep-left` / `keep-right`：胜出方覆盖或删除对方文件，含"胜出方已删除"的场景。
  - `both`：双方都存在时，左侧版本保留主文件名，右侧版本另存为 `name.conflict-right.ext`（被占用时追加序号），两侧目录同步后完全一致；一侧修改另一侧删除时，把仍存在的版本补回被删除的一侧。
- **幂等**：同步后两侧内容与基线一致，再次运行 `copied: 0, deleted: 0, conflicts: 0`。
- **安全写入**：复制先写目标目录内的临时文件再 `rename`；基线清单同样原子替换并自动创建父目录；基线损坏时报错退出，不会当作首次同步覆盖用户文件。
- **忽略规则**：`--ignore` 可重复；`*` 不跨越 `/`，`**` 可跨越；不含 `/` 的模式匹配任意一级文件名或目录名（含目录则整棵剪枝），含 `/` 的模式匹配完整相对路径，以 `/` 结尾只匹配目录。
- **边界**：只同步普通文件，符号链接等特殊条目跳过并告警；不删除目录；Unicode 文件名与任意二进制字节按字节无损复制。

### 约定

- `stats.conflicts` 统计本次检测到的冲突数（含已按策略解决的），`conflicts` 数组中每项带 `resolution` 字段；再次运行时两者均为 0。
- `--dry-run` 下若 `fail` 策略存在未解决冲突，同样以 `2` 退出，便于脚本预判。
- 退出码：`0` 成功，`2` 存在未解决冲突，`1` 参数非法 / 缺失必填选项 / 目录不存在 / 运行期错误。

### 复盘

- 开发中由自带测试发现并修正的问题：`both` 策略的冲突副本动作最初把"目标路径"同时当成"源路径"，导致复制时找不到源文件；复制动作随后增加可选的 `source` 字段。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`dir-sync-cli--minimax-m4-max-r01`
- 模型：MiniMax-M4；推理档位：max
- 类型：cli；预览：report；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=dir-sync-cli)
- 输入记录：完整输入 = 用户批量指令 + 任务正文 v1（助手从 demos/dir-sync-cli/prompts/v1/prompt.md 原文读取，未改动）；无图片、附件或多轮追加输入。
- 工具：Claude Code v2.1.329。用户指定在当前会话直接执行，未使用独立克隆或子代理；模型名称与档位由用户口述提供（MiniMax-M4 / max）。验证环境：Windows 11、Node.js v22.16.0、Playwright Chromium（无头）。主题黑盒套件由 npm run eval:demo 在本机运行（Node.js v22.16.0，win32）。 归档来源为 model-test-base 工作区中基于 cccaa39a 的未提交实验；接入供应商与工具版本据用户提供。
- 运行方式：非纯前端工程产物，按主题测试套件在本地运行验证；静态预览入口展示自动化验证报告。
- 费用记录：MiniMax 批次合计 金额未记录（10 个案例；原始消耗 68 M token，换算比例未记录；批次 minimax-m4-max-claude-code-2026-12-04；未记录单案例费用）
- [工程验证报告](../../../../demos/dir-sync-cli/runs/minimax-m4-max-r01/report.html)

### 部署适配记录

- 维护者为工程报告接入公共统计，去掉 HTML 空行的行尾缩进，并登记源黑盒实测证据。
<!-- archive:end -->
