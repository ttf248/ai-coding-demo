# 实验原始输入

- 主题：mini-sql-engine
- 提示词版本：v1
- 模型：DeepSeek-V4.1-Flash-1214（用户提供模型名称）
- 推理档位：max
- 日期：2026-12-15
- 运行方式：当前会话直接执行；未委派子代理；未查看其他分支、远程或其他工作目录的历史实现。

## 用户请求原文

所有的案例 demo 全部都做一遍，模型名称 DeepSeek-V4.1-Flash-1214  档位 max， 用当前会话就好了，模型名称我已经告诉你。

## 任务正文原文（demos/mini-sql-engine/prompts/v1/prompt.md）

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
