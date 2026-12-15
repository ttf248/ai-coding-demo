# 迷你关系型 SQL 查询引擎 · MiniMax-M4 high

## 原始提示词

见 [完整原始输入](prompt.md)（与主题任务正文 `prompts/v1` 原文一致）。

## 批量指令

> 所有的案例 demo 全部都做一遍，模型名称 MiniMax-M4 档位 high， 用当前会话就好了，模型名称我已经告诉你。

本轮按 `npm run topics:active` 列出的参与主题逐个执行；未委派子代理。

## 运行方式

```bash
# 模块入口
import { executeSQL } from "./index.mjs";
executeSQL("SELECT id, name FROM users WHERE id = 1", { users: [{ id: 1, name: "Alice" }] });

# 命令行入口
node cli.mjs --data <json-file> --sql "SELECT name FROM departments ORDER BY id ASC LIMIT 2"
```

命令行成功时向 stdout 输出 `{ "columns": [...], "rows": [...] }` 并以 0 退出；错误时向 stderr 输出带行列号的说明并以 1 退出。

## 文件结构

| 文件 | 职责 |
| --- | --- |
| `lexer.mjs` | 词法分析：关键字、标识符、数字、单引号字符串（`''` 转义）、双引号标识符、运算符、`--` 注释；每个记号带 1-based 行列号 |
| `parser.mjs` | 递归下降语法分析：SELECT 列表、FROM/JOIN、WHERE、GROUP BY、HAVING、ORDER BY、LIMIT/OFFSET；优先级 OR < AND < NOT < 比较 < 加减 < 乘除 < 一元 |
| `executor.mjs` | 列引用绑定、嵌套循环 JOIN、WHERE 三值过滤、分组聚合、投影、排序、DISTINCT、分页 |
| `index.mjs` | 导出 `executeSQL`（以及 `parse`、`tokenize`、`SqlError`） |
| `cli.mjs` | `--data` / `--sql` 命令行入口 |

## 语义约定

- **三值逻辑**：与 `NULL` 的普通比较结果为 unknown，在 WHERE / HAVING / JOIN ON 中不匹配；`AND` / `OR` / `NOT` 按 Kleene 逻辑求值；`IS [NOT] NULL`、`IN`、`LIKE` 正确处理 NULL。
- **比较**：数字与数字、字符串与字符串按各自类型比较；类型不同则不相等，排序时数字在前。
- **聚合**：`COUNT(*)` 计行数，`COUNT(expr)` 忽略 NULL；`SUM` / `AVG` 忽略 NULL 与非数字值，无可用值时返回 `null`；`MIN` / `MAX` 忽略 NULL。
- **分组**：无 `GROUP BY` 但含聚合时整表视为一组（空表也返回一行，`COUNT(*)` 为 0）；分组键中 `NULL` 归为同一组。
- **ORDER BY**：优先按 SELECT 别名或输出列名取值，否则按原表达式求值；`NULL` 视为最小值；多键稳定排序。
- **除以零**返回 `null`。
- **错误**：语法错误、未闭合字符串、未知表、未知列、列名不明确、不支持的函数均抛出带 `line` / `column` 属性的 `SqlError`；列绑定在执行前完成，因此即使结果为空也会报告未知列。
- 额外支持：`FROM a, b` 笛卡尔积、`LEFT OUTER JOIN`、`LIMIT offset, count`、双引号标识符。

## 验证记录

`npm run eval:demo -- mini-sql-engine--minimax-m4-high-r01 --write-run`：10/10 通过，明细见 [verification-report.json](verification-report.json) 与 [report.html](report.html)。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`mini-sql-engine--minimax-m4-high-r01`
- 模型：MiniMax-M4；推理档位：high
- 类型：library；预览：report；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=mini-sql-engine)
- 输入记录：prompt.md 为 demos/mini-sql-engine/prompts/v1/prompt.md 任务正文原文，未改写；本轮由批量指令触发，任务正文从主题 prompts 目录读取后原样执行。 批量指令原文保存在 Readme.md；同一会话中的其他上下文和工具往返未在本条输入文件留存。
- 工具：Claude Code v2.1.329。模型 MiniMax-M4（用户指定名称），档位 high；在 model-test-base 基线的当前会话中直接执行，未委派子代理。批量指令原文记录在 Readme.md。 来源为 model-test-base 工作区中基于 cccaa39a 的未提交实验；工具版本与接入供应商据用户提供。
- 运行方式：非纯前端工程产物，按主题测试套件在本地运行验证；静态预览入口展示自动化验证报告。
- 费用记录：MiniMax 批次合计 金额未记录（10 个案例；原始消耗 33 M token，换算比例未记录；批次 minimax-m4-high-claude-code-2026-12-04；未记录单案例费用）
- [工程验证报告](../../../../demos/mini-sql-engine/runs/minimax-m4-high-r01/report.html)

### 部署适配记录

- 维护者为工程报告接入公共统计；原始黑盒实测 JSON 保留。
- 归档时清理 HTML 空行缩进。
- 维护者按 v4 评分规则同步无可用预览/工程评测记录的规则版本与校验指纹（2026-12-15）。
<!-- archive:end -->
