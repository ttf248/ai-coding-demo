# 增量目录同步与三路冲突合并 CLI

## 本地运行

在实验目录执行下面的命令，`./left` 与 `./right` 是已有的两个独立目录。预演输出计划和冲突，去掉 `--dry-run` 即可执行。

```sh
node cli.mjs sync --left ./left --right ./right --state ./sync-state.json --dry-run --json
```

工具以流式 SHA-256 比较双方文件与基线。`--conflict fail` 遇到冲突时以 2 退出，保留本批文件与基线。`keep-left` 或 `keep-right` 会传播所选侧的修改或删除。`both` 遇到双方修改时保留左侧原名，把右侧版本另存到两端。遇到删除与修改时保留删除状态，并把尚存的字节另存到两端。`--ignore` 可重复指定。

同步使用状态文件旁的 `.lock` 防止同一状态文件被同时写入。进程若被强制终止，核实锁文件里的 PID 已退出后，可清除残留锁并重跑。

## 首轮结果

基线 v1 黑盒用例通过 **9/9**，包括单侧删除传播、冲突副本、预演、Unicode 路径与二进制字节保真。补测覆盖了删除与修改相遇时的四种策略，以及无变化重跑后状态文件修改时间保持一致。[逐项报告](report.html) · [原始测量 JSON](verification-report.json)

在仓库根目录复测可运行 `node scripts/eval-demo.mjs dir-sync-cli--gpt-6-2-astra-max-fast-r01`。[本轮输入](prompt.md)

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`dir-sync-cli--gpt-6-2-astra-max-fast-r01`
- 模型：GPT-6.2-Astra；推理档位：max-fast
- 类型：cli；预览：report；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=dir-sync-cli)
- 输入记录：依次保存用户提供的仓库规则及环境、批次请求原文和本主题 v1 正文。四项共用当前会话，工具往返和其他主题的执行上下文未逐条存档。末尾保留实施前关于执行目录的追加用户消息。
- 工具：Codex 0.172.0。用户指定 GPT-6.2-Astra、max fast。四项在同一 Codex 会话中直接执行。基线 cccaa39a，Windows、Node.js v22.16.0。脚手架来自本轮临时克隆，源码实现和首次黑盒测试均在用户当前测试目录内完成。
- 运行方式：非纯前端工程产物，按主题测试套件在本地运行验证；静态预览入口展示自动化验证报告。
- 费用记录：OpenAI 批次合计 金额未记录（4 个案例；批次 gpt-6-2-astra-max-fast-codex-2026-12-01；未记录单案例费用）
- [工程验证报告](../../../../demos/dir-sync-cli/runs/gpt-6-2-astra-max-fast-r01/report.html)

### 部署适配记录

- 静态报告模板在 style 标签前的空行产生两个行末空格，入库时清除此缩进。原始测量保存在 verification-report.json。
- 从模型测试分支提交 c32fd6b0 迁入原始输入、源码和首次黑盒实测报告。入库时在工程报告 HTML 增加对公共统计脚本的 defer 引用。
- 维护者按 v4 评分规则同步无可用预览/工程评测记录的规则版本与校验指纹（2026-12-15）。
<!-- archive:end -->
