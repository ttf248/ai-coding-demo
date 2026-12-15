# MiniMax M4 · 迷你关系型 SQL 查询引擎

## 原始提示词

见 [完整原始输入](prompt.md)。

## 运行与复盘

### 运行方式

- 模块入口：`import { executeSQL } from "./index.mjs"`，返回 `{ columns, rows }`。
- 命令行：`node cli.mjs --data <json-file> --sql "<query>"`；成功向 stdout 输出 JSON 并以 `0` 退出，语法或语义错误向 stderr 输出带行列号的说明并以非零码退出。
- 自带测试：`node --test tests/*.test.mjs`（9 项，全部通过）。
- 主题黑盒套件：`npm run eval:demo -- mini-sql-engine--minimax-m4-max-r01`（10/10 通过）。

### 结构

| 文件 | 职责 |
| --- | --- |
| `src/lexer.mjs` | 手写词法分析器：记号携带 1-based 行列号与原文偏移；支持 `--`、`/* */` 注释、字符串 `''` 转义、数值与标识符 |
| `src/parser.mjs` | 递归下降语法分析器，输出 AST；优先级 NOT > 比较 > AND > OR 由递归层级保证 |
| `src/executor.mjs` | 列绑定与语义校验、连接、分组聚合、排序分页、三值逻辑求值 |
| `src/errors.mjs` | 带 `line` / `column` 属性的 `SQLError` |

### 实现要点

- **三值 NULL 语义**：普通比较、`IN`、`LIKE`、`BETWEEN` 遇到 NULL 得到未知；`AND` / `OR` / `NOT` 按 SQL 真值表短路求值；WHERE / HAVING / ON 只保留结果为真的行。
- **错误定位**：语法错误指向出错的记号，未闭合字符串指向起始引号，未知表 / 未知列 / 歧义列指向该标识符；绑定阶段先于执行，因此 `WHERE 1 = 0` 之类的空结果不会掩盖未知列。
- **分组与聚合**：分组键带类型标记（`1` 与 `"1"` 不同组）；无 GROUP BY 的整表聚合在零行时仍输出一行；HAVING 与 ORDER BY 可引用聚合、SELECT 别名或投影位置。
- **连接**：等值条件走哈希连接（`O(n+m)`），其余条件退回嵌套循环；哈希键不比 `=` 的等价关系更细，候选行再用完整 ON 条件复核，结果与嵌套循环一致。
- **零行表**：无法从数据推断列结构，其中引用的列按 NULL 处理。
- **排序**：稳定排序；ASC 时 NULL 在前、DESC 时 NULL 在后，可用 `NULLS FIRST / LAST` 覆盖。

### 超出任务正文的扩展

`RIGHT` / `FULL OUTER JOIN`、`CROSS JOIN`、`BETWEEN`、`||` 字符串拼接、`LIMIT offset, count`、双引号标识符、块注释，以及 `ABS` / `ROUND` / `UPPER` / `LOWER` / `LENGTH` / `COALESCE` / `IFNULL` 标量函数。未支持的语法（子查询、未知函数等）一律抛出带行列号的错误，不会静默返回空结果。

### 复盘

- 开发中由自带测试发现并修正的问题：LIMIT 偏移与数量的顺序写反；`IN (SELECT ...)` 未给出"不支持子查询"的明确报错；零行表上聚合时列引用被误判为未知列。
- 没有任何第三方解析库或内置 SQL 引擎参与执行。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`mini-sql-engine--minimax-m4-max-r01`
- 模型：MiniMax-M4；推理档位：max
- 类型：library；预览：report；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=mini-sql-engine)
- 输入记录：完整输入 = 用户批量指令 + 任务正文 v1（助手从 demos/mini-sql-engine/prompts/v1/prompt.md 原文读取，未改动）；无图片、附件或多轮追加输入。
- 工具：Claude Code v2.1.329。用户指定在当前会话直接执行，未使用独立克隆或子代理；模型名称与档位由用户口述提供（MiniMax-M4 / max）。验证环境：Windows 11、Node.js v22.16.0、Playwright Chromium（无头）。主题黑盒套件由 npm run eval:demo 在本机运行（Node.js v22.16.0，win32）。 归档来源为 model-test-base 工作区中基于 cccaa39a 的未提交实验；接入供应商与工具版本据用户提供。
- 运行方式：非纯前端工程产物，按主题测试套件在本地运行验证；静态预览入口展示自动化验证报告。
- 费用记录：MiniMax 批次合计 金额未记录（10 个案例；原始消耗 68 M token，换算比例未记录；批次 minimax-m4-max-claude-code-2026-12-04；未记录单案例费用）
- [工程验证报告](../../../../demos/mini-sql-engine/runs/minimax-m4-max-r01/report.html)

### 部署适配记录

- 维护者为工程报告接入公共统计，去掉 HTML 空行的行尾缩进，并登记源黑盒实测证据。
- 维护者按 v4 评分规则同步无可用预览/工程评测记录的规则版本与校验指纹（2026-12-15）。
<!-- archive:end -->
