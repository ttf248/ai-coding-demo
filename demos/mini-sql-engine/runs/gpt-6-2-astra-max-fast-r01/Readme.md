# 迷你关系型 SQL 查询引擎

## 本地运行

在实验目录执行以下命令，可用主题附带的数据进行查询。

```sh
node cli.mjs --data ../../harness/fixtures/company.json --sql "SELECT COUNT(*) AS n FROM employees"
```

模块入口 `index.mjs` 导出 `executeSQL(sql, tables)`。词法与递归下降解析生成带行列位置的 AST，执行器先绑定列名，再按连接、过滤、聚合、排序和分页求值。输入 JSON 的列来自各行字段的并集。空数组缺少列定义，对能明确定位到该表的字段引用可补 `null`。

## 首轮结果

基线 v1 黑盒用例通过 **10/10**，涵盖 NULL 三值逻辑、左右表连接、聚合、语法定位及 CLI 退出码。补测验证了连续连接空右表、Unicode 通配、空结果集全表聚合，以及过滤条件中未知列的行列号。[逐项报告](report.html) · [原始测量 JSON](verification-report.json)

在仓库根目录复测可运行 `node scripts/eval-demo.mjs mini-sql-engine--gpt-6-2-astra-max-fast-r01`。[本轮输入](prompt.md)

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`mini-sql-engine--gpt-6-2-astra-max-fast-r01`
- 模型：GPT-6.2-Astra；推理档位：max-fast
- 类型：library；预览：report；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=mini-sql-engine)
- 输入记录：依次保存用户提供的仓库规则及环境、批次请求原文和本主题 v1 正文。四项共用当前会话，工具往返和其他主题的执行上下文未逐条存档。末尾保留实施前关于执行目录的追加用户消息。
- 工具：Codex 0.172.0。用户指定 GPT-6.2-Astra、max fast。四项在同一 Codex 会话中直接执行。基线 cccaa39a，Windows、Node.js v22.16.0。脚手架来自本轮临时克隆，源码实现和首次黑盒测试均在用户当前测试目录内完成。
- 运行方式：非纯前端工程产物，按主题测试套件在本地运行验证；静态预览入口展示自动化验证报告。
- 费用记录：OpenAI 批次合计 金额未记录（4 个案例；批次 gpt-6-2-astra-max-fast-codex-2026-12-01；未记录单案例费用）
- [工程验证报告](../../../../demos/mini-sql-engine/runs/gpt-6-2-astra-max-fast-r01/report.html)

### 部署适配记录

- 静态报告模板在 style 标签前的空行产生两个行末空格，入库时清除此缩进。原始测量保存在 verification-report.json。
- 从模型测试分支提交 c32fd6b0 迁入原始输入、源码和首次黑盒实测报告。入库时在工程报告 HTML 增加对公共统计脚本的 defer 引用。
- 维护者按 v4 评分规则同步无可用预览/工程评测记录的规则版本与校验指纹（2026-12-15）。
<!-- archive:end -->
