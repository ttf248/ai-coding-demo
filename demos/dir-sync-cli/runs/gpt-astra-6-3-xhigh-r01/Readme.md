# 增量目录同步与三路冲突合并 CLI

[批量请求与本题输入](prompt.md) · v1

模型名 gpt-astra-6.3 与档位 xhigh 由用户指定，未独立核验。Windows / Node.js 22.16.0，同一会话直接执行，未委派子代理。基线 cccaa39a。

## 运行

在当前实验目录运行以下命令。

```sh
node cli.mjs sync --left ./left --right ./right --state ./sync.json --dry-run --json
```

在两个已存在且互不包含的目录间按流式摘要做三路比较。去掉 --dry-run 才写入。重复 --ignore 排除目录名或通配符。冲突默认整批停止并返回 2，keep-left 和 keep-right 传播所选侧（含删除），both 在两侧保留两份不同内容，删除与修改冲突时保留修改。

## 复盘与边界

不跟随符号链接。按文件原子替换，整批不具备事务回滚。同步期间应避免其他进程写入两端。

仓库原始黑盒套件通过 9 / 9 项。见[工程报告](report.html)和[原始数据](verification-report.json)。可在仓库根目录执行 `npm run eval:demo -- dir-sync-cli--gpt-astra-6-3-xhigh-r01` 复查。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`dir-sync-cli--gpt-astra-6-3-xhigh-r01`
- 模型：GPT-6.3 Astra；推理档位：xhigh
- 类型：cli；预览：report；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=dir-sync-cli)
- 输入记录：首段为用户批量指令，空行后为本次从仓库读取的任务原文。共用会话上下文与工具输出未逐条存档。
- 工具：Codex v0.177.3。模型名 gpt-astra-6.3 与档位 xhigh 由用户指定，未独立核验。Windows / Node.js 22.16.0，同一会话直接执行，未委派子代理。基线 cccaa39a。 归档来源：experiment/gpt-astra-6-3-xhigh 的 5c9e85a0；供应商、工具版本与批次用量由用户提供。
- 运行方式：非纯前端工程产物，按主题测试套件在本地运行验证；静态预览入口展示自动化验证报告。
- 费用记录：OpenAI 批次合计 金额未记录（10 个案例；原始消耗 9.49 M token，换算比例未记录；批次 gpt-astra-6-3-xhigh-codex-2026-12-12；未记录单案例费用）
- [工程验证报告](../../../../demos/dir-sync-cli/runs/gpt-astra-6-3-xhigh-r01/report.html)

### 部署适配记录

- 维护者为工程报告接入公共访问统计，清理 HTML 空行缩进。
- 维护者按 v4 评分规则同步无可用预览/工程评测记录的规则版本与校验指纹（2026-12-15）。
<!-- archive:end -->
