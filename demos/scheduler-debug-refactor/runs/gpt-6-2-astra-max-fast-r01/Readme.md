# 多模块任务调度器缺陷排查与重构

## 本地运行

在 `workspace/` 运行 `node --test tests/smoke.test.mjs`。调用方可从 `workspace/src/index.mjs` 导入 `validateGraph`、`createScheduler` 和 `SnapshotStore`。种子版本来自基线 `cccaa39a`，本轮的修改在 `workspace/src/`。

图校验按入度识别环路。所有就绪任务共享按优先级和 ID 排序的并发许可，依赖失败向下游传播。超时会通过 `ctx.signal` 通知任务退出。若任务忽略信号，调度器仍会计入这个调用，直至它实际结束。占满许可且永久忽略取消的任务会阻塞尚未启动的独立任务。

## 首轮结果

基线 v1 黑盒用例通过 **9/10**，种子仓库自带的冒烟测试通过 **1/1**。在用户当前目录复跑得到相同的黑盒分数。唯一失败项为 `timeout-status-and-cleanup`。[逐项报告](report.html) · [原始测量 JSON](verification-report.json)

对原套件追踪定时器创建和清理的调用栈，记录到两个长句柄。任务的 5000 ms 定时器由 `scheduler.mjs` 的 `finally` 在断言前清理。外层 `runCase` 在用例安装全局计数器后创建了自己的 3000 ms 看门狗，用例读取计数时它仍在运行。随后测试框架才清理该句柄。[套件源码](../../harness/run.mjs) · [调度器源码](workspace/src/scheduler.mjs)

脱离套件看门狗复核时，快速任务成功，慢任务超时，下游任务跳过。任务的 5000 ms 和 15 ms 定时器均已清理，剩余数为 0。原始报告保留首次实测的 9/10。

在仓库根目录复测可运行 `node scripts/eval-demo.mjs scheduler-debug-refactor--gpt-6-2-astra-max-fast-r01`。[本轮输入](prompt.md)

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`scheduler-debug-refactor--gpt-6-2-astra-max-fast-r01`
- 模型：GPT-6.2-Astra；推理档位：max-fast
- 类型：refactor；预览：report；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=scheduler-debug-refactor)
- 输入记录：依次保存用户提供的仓库规则及环境、批次请求原文和本主题 v1 正文。四项共用当前会话，工具往返和其他主题的执行上下文未逐条存档。
- 工具：Codex 0.172.0。用户指定 GPT-6.2-Astra、max fast。四项在同一 Codex 会话中直接执行。基线 cccaa39a，Windows、Node.js v22.16.0。首次实测在临时基线克隆中完成，原样复制源码和报告到当前仓库后复跑。
- 运行方式：非纯前端工程产物，按主题测试套件在本地运行验证；静态预览入口展示自动化验证报告。
- 费用记录：OpenAI 批次合计 金额未记录（4 个案例；批次 gpt-6-2-astra-max-fast-codex-2026-12-01；未记录单案例费用）
- [工程验证报告](../../../../demos/scheduler-debug-refactor/runs/gpt-6-2-astra-max-fast-r01/report.html)

### 部署适配记录

- 从基线自带的 harness/starter 复制到 workspace 后修复；种子来源为 cccaa39a。
- 静态报告模板在 style 标签前的空行产生两个行末空格，入库时清除此缩进。原始测量保存在 verification-report.json。
- 从模型测试分支提交 c32fd6b0 迁入原始输入、源码和首次黑盒实测报告。入库时在工程报告 HTML 增加对公共统计脚本的 defer 引用。
- 维护者按 v4 评分规则同步无可用预览/工程评测记录的规则版本与校验指纹（2026-12-15）。
<!-- archive:end -->
