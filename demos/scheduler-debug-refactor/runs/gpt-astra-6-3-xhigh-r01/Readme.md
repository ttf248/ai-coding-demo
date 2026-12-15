# 多模块任务调度器缺陷排查与重构

[批量请求与本题输入](prompt.md) · v1

模型名 gpt-astra-6.3 与档位 xhigh 由用户指定，未独立核验。Windows / Node.js 22.16.0，同一会话直接执行，未委派子代理。基线 cccaa39a。

## 运行

在当前实验目录运行以下命令。

```sh
node --test workspace/tests/*.test.mjs
```

从脚手架复制的 workspace 起步，保留三个公共导出。以入度和就绪队列管理 DAG，失败后传播 skipped。超时立即通知调用方并触发 AbortSignal，实际执行结束后才让出并发位。不可取消且永不结束的任务仍会占用该位置。快照使用受限标识符和同目录原子替换。

## 复盘与边界

原始套件 timeout-status-and-cleanup 报告 1 个长定时器。该用例先替换全局 setTimeout，再由外层 withTimeout 安排 3000ms 看门狗，断言时看门狗仍在等待。对照实验仅在内存中把外层看门狗改为 node:timers.setTimeout，10 项全部通过。原套件与评分未修改。独立测试覆盖计时器清理、延迟退出的并发约束和种子冒烟测试，3 项通过。

仓库原始黑盒套件通过 9 / 10 项。见[工程报告](report.html)和[原始数据](verification-report.json)。可在仓库根目录执行 `npm run eval:demo -- scheduler-debug-refactor--gpt-astra-6-3-xhigh-r01` 复查。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`scheduler-debug-refactor--gpt-astra-6-3-xhigh-r01`
- 模型：GPT-6.3 Astra；推理档位：xhigh
- 类型：refactor；预览：report；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=scheduler-debug-refactor)
- 输入记录：首段为用户批量指令，空行后为本次从仓库读取的任务原文。共用会话上下文与工具输出未逐条存档。
- 工具：Codex v0.177.3。模型名 gpt-astra-6.3 与档位 xhigh 由用户指定，未独立核验。Windows / Node.js 22.16.0，同一会话直接执行，未委派子代理。基线 cccaa39a。 归档来源：experiment/gpt-astra-6-3-xhigh 的 5c9e85a0；供应商、工具版本与批次用量由用户提供。
- 运行方式：非纯前端工程产物，按主题测试套件在本地运行验证；静态预览入口展示自动化验证报告。
- 费用记录：OpenAI 批次合计 金额未记录（10 个案例；原始消耗 9.49 M token，换算比例未记录；批次 gpt-astra-6-3-xhigh-codex-2026-12-12；未记录单案例费用）
- [工程验证报告](../../../../demos/scheduler-debug-refactor/runs/gpt-astra-6-3-xhigh-r01/report.html)

### 部署适配记录

- 源自主题 harness/starter 副本。修复图校验、调度、重试、超时和快照。首次测试后分离超时通知与并发位释放，增加两项回归测试。
- 维护者为工程报告接入公共访问统计，清理 HTML 空行缩进。
- 维护者按 v4 评分规则同步无可用预览/工程评测记录的规则版本与校验指纹（2026-12-15）。
<!-- archive:end -->
