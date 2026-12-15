# 迷你关系型 SQL 查询引擎

## 原始提示词

见 [完整原始输入](prompt.md)。共用任务正文版本：[mini-sql-engine / v1](../../prompts/v1/prompt.md)。

## 运行方式

模块入口 [index.mjs](index.mjs) 导出 `executeSQL(sql, tables)`；命令行入口 [cli.mjs](cli.mjs) 运行 `node cli.mjs --data <json-file> --sql "<query>"`。黑盒验证：`npm run eval:demo -- mini-sql-engine--deepseek-v4-1-flash-1214-max-r01`。

## 运行与复盘

- 模型 / 档位 / 日期：DeepSeek-V4.1-Flash-1214（用户提供模型名称） / max / 2026-12-15。
- 执行方式：当前会话直接执行；未委派子代理；未查看其他分支、远程或其他工作目录的历史实现。
- 验证结果：本地黑盒测试套件 10/10 全部通过（100%）：大小写/注释/算术/别名、AND/OR/NOT 优先级与 LIKE/IN/转义引号、NULL 三值逻辑与 COUNT 差异、INNER/LEFT JOIN、GROUP BY 聚合 HAVING、DISTINCT 排序分页、综合查询、行列定位语法错误及 CLI 正常/非零退出。
- 实现复盘：从零实现词法分析器、递归下降解析器、AST 与执行器，未使用任何第三方解析库或内置 SQL 引擎；语法与未知表/列错误均携带 1-based `line`/`column` 属性与清晰消息，三值 NULL 逻辑与聚合分组在求值阶段统一处理。生成后未进行人工修改。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`mini-sql-engine--deepseek-v4-1-flash-1214-max-r01`
- 模型：DeepSeek-V4.1-Flash-1214；推理档位：max
- 类型：library；预览：report；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=mini-sql-engine)
- 输入记录：完整记录用户请求与 demos/mini-sql-engine/prompts/v1/prompt.md 任务正文原文；模型名称 DeepSeek-V4.1-Flash-1214 与 max 档位由用户提供。
- 工具：Claude Code v2.1.346。当前会话直接执行；模型名称 DeepSeek-V4.1-Flash-1214 与 max 档位由用户指定；未委派子代理，未查看其他分支、远程或其他工作目录的历史实现。运行环境：Windows 11、Node.js v22.16.0。 归档来源：F:\dev\ai-coding-demo-test（experiment/deepseek-v4-1-flash-1214-max，基于 cccaa39a）；供应商、工具版本、费用、Token 与批次耗时由用户提供。
- 运行方式：非纯前端工程产物，按主题测试套件在本地运行验证；静态预览入口展示自动化验证报告。
- 费用记录：Deepseek 批次合计 3.88 CNY（10 个案例；原始消耗 23.1 M token，换算比例未记录；批次 deepseek-v4-1-flash-1214-max-claude-code-2026-12-15；未记录单案例费用）
- [工程验证报告](../../../../demos/mini-sql-engine/runs/deepseek-v4-1-flash-1214-max-r01/report.html)

### 部署适配记录

- 维护者为工程报告接入公共访问统计，清理 HTML 空行空白，并登记源黑盒实测证据。
- 维护者按 v4 评分规则同步无可用预览/工程评测记录的规则版本与校验指纹（2026-12-15）。
<!-- archive:end -->
