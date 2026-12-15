# 增量目录同步与三路冲突合并 CLI · MiniMax-M4 high

## 原始提示词

见 [完整原始输入](prompt.md)（与主题任务正文 `prompts/v1` 原文一致）。

## 批量指令

> 所有的案例 demo 全部都做一遍，模型名称 MiniMax-M4 档位 high， 用当前会话就好了，模型名称我已经告诉你。

本轮按 `npm run topics:active` 列出的参与主题逐个执行；未委派子代理。

## 运行方式

```bash
node cli.mjs sync --left <dir> --right <dir> --state <state-file> \
  [--dry-run] [--json] [--conflict keep-left|keep-right|both|fail] [--ignore <pattern>]...
```

退出码：`0` 成功；`2` 存在未解决冲突（`--conflict fail`）；`1` 参数非法、缺必填选项或目录不存在。

## 实现要点

- **基线清单**：state 文件按相对路径记录 `{ left, right }` 两个 SHA-256 摘要（`null` 表示该侧当时不存在）。普通条目两侧相同；`--conflict both` 解决过的冲突保留两侧各自摘要，因此重复执行保持幂等，而双方再次变化时冲突会被重新发现。
- **三路判定**：分别比较每侧与基线。首次同步只存在于一侧的文件复制到另一侧；之后单侧新增/修改传播到另一侧，单侧删除（另一侧与基线一致）传播删除；两侧改成相同内容只更新基线。
- **冲突策略**：
  - `fail`：不动冲突文件，报告冲突并以 2 退出，冲突条目的基线保持原样。
  - `keep-left` / `keep-right`：以胜出侧为准覆盖或删除另一侧，更新基线。
  - `both`：双方原始字节都保留——把一侧的冲突文件以 `name.conflict-<side>.ext` 写到另一侧（已存在且内容不同则加序号），基线如实记录副本只存在于接收侧。
- **Dry-run**：只计算并输出计划，不修改两侧目录，也不创建或修改 state 文件；state 仅在内容变化时以临时文件 + `rename` 原子写入。
- **哈希**：逐文件流式读取计算 SHA-256，不把整个文件读入内存；二进制与 Unicode 文件名按字节无损复制。
- **忽略规则**：`--ignore` 可重复；模式按 `*`（任意长度）与 `?`（单字符）匹配完整相对路径、文件名或任一上级目录名。
- **安全边界**：符号链接等非常规文件跳过并给出警告；一侧为文件、另一侧为目录时只报告冲突，不做破坏性处理；删除文件后顺带清理变空的父目录（不越过根目录）。

## 验证记录

`npm run eval:demo -- dir-sync-cli--minimax-m4-high-r01 --write-run`：9/9 通过，明细见 [verification-report.json](verification-report.json) 与 [report.html](report.html)。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`dir-sync-cli--minimax-m4-high-r01`
- 模型：MiniMax-M4；推理档位：high
- 类型：cli；预览：report；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=dir-sync-cli)
- 输入记录：prompt.md 为 demos/dir-sync-cli/prompts/v1/prompt.md 任务正文原文，未改写；本轮由批量指令触发，任务正文从主题 prompts 目录读取后原样执行。 批量指令原文保存在 Readme.md；同一会话中的其他上下文和工具往返未在本条输入文件留存。
- 工具：Claude Code v2.1.329。模型 MiniMax-M4（用户指定名称），档位 high；在 model-test-base 基线的当前会话中直接执行，未委派子代理。批量指令原文记录在 Readme.md。 来源为 model-test-base 工作区中基于 cccaa39a 的未提交实验；工具版本与接入供应商据用户提供。
- 运行方式：非纯前端工程产物，按主题测试套件在本地运行验证；静态预览入口展示自动化验证报告。
- 费用记录：MiniMax 批次合计 金额未记录（10 个案例；原始消耗 33 M token，换算比例未记录；批次 minimax-m4-high-claude-code-2026-12-04；未记录单案例费用）
- [工程验证报告](../../../../demos/dir-sync-cli/runs/minimax-m4-high-r01/report.html)

### 部署适配记录

- 维护者为工程报告接入公共统计；原始黑盒实测 JSON 保留。
- 归档时清理 HTML 空行缩进。
- 维护者按 v4 评分规则同步无可用预览/工程评测记录的规则版本与校验指纹（2026-12-15）。
<!-- archive:end -->
