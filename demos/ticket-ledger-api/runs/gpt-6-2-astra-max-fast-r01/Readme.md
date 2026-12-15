# 高并发票务预订与幂等账本服务

## 本地运行

在本实验目录使用 Node.js 22.16.0 启动。服务只监听本机，启动行会给出实际端口。

```sh
node server.mjs --port 3000 --data-dir ./data
```

通过 `POST /events` 建立场次，携带 `Idempotency-Key` 向 `POST /holds` 预占，再调用对应预占单的 `confirm` 或 `release` 接口。`GET /events/:id` 给出当前库存，`GET /ledger?eventId=...` 给出该场次账本。`expiresAt` 使用 Unix 毫秒时间戳。

## 首轮结果

基线 v1 黑盒用例通过 **10/10**。其中 30 个并发请求争抢 10 张票，确认与释放同时到达时只允许一个状态转换成功。使用 SQLite 写事务一起提交订单状态和账本，流水的预占单 ID 有唯一约束。[逐项报告](report.html) · [原始测量 JSON](verification-report.json)

另在当前目录验证了强制结束服务后用原数据目录重启。两个预占单分别保持已确认和有效预占状态，重放预占获得原响应，重放确认只保留一条流水。原套件在当前目录复跑同样通过 10/10。

在仓库根目录复测可运行 `node scripts/eval-demo.mjs ticket-ledger-api--gpt-6-2-astra-max-fast-r01`。[本轮输入](prompt.md)

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`ticket-ledger-api--gpt-6-2-astra-max-fast-r01`
- 模型：GPT-6.2-Astra；推理档位：max-fast
- 类型：backend；预览：report；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=ticket-ledger-api)
- 输入记录：依次保存用户提供的仓库规则及环境、批次请求原文和本主题 v1 正文。四项共用当前会话，工具往返和其他主题的执行上下文未逐条存档。
- 工具：Codex 0.172.0。用户指定 GPT-6.2-Astra、max fast。四项在同一 Codex 会话中直接执行。基线 cccaa39a，Windows、Node.js v22.16.0。首次实测在临时基线克隆中完成，原样复制源码和报告到当前仓库后复跑。
- 运行方式：非纯前端工程产物，按主题测试套件在本地运行验证；静态预览入口展示自动化验证报告。
- 费用记录：OpenAI 批次合计 金额未记录（4 个案例；批次 gpt-6-2-astra-max-fast-codex-2026-12-01；未记录单案例费用）
- [工程验证报告](../../../../demos/ticket-ledger-api/runs/gpt-6-2-astra-max-fast-r01/report.html)

### 部署适配记录

- 静态报告模板在 style 标签前的空行产生两个行末空格，入库时清除此缩进。原始测量保存在 verification-report.json。
- 从模型测试分支提交 c32fd6b0 迁入原始输入、源码和首次黑盒实测报告。入库时在工程报告 HTML 增加对公共统计脚本的 defer 引用。
- 维护者按 v4 评分规则同步无可用预览/工程评测记录的规则版本与校验指纹（2026-12-15）。
<!-- archive:end -->
