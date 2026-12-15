# 增量目录同步与三路冲突合并 CLI

## 原始提示词

见 [完整原始输入](prompt.md)。共用任务正文版本：[dir-sync-cli / v1](../../prompts/v1/prompt.md)。

## 运行方式

入口 [cli.mjs](cli.mjs)：`node cli.mjs sync --left <dir> --right <dir> --state <state-file> [--dry-run] [--json] [--conflict keep-left|keep-right|both|fail] [--ignore <pattern>]`。黑盒验证：`npm run eval:demo -- dir-sync-cli--deepseek-v4-1-flash-1214-max-r01`。

## 运行与复盘

- 模型 / 档位 / 日期：DeepSeek-V4.1-Flash-1214（用户提供模型名称） / max / 2026-12-15。
- 执行方式：当前会话直接执行；未委派子代理；未查看其他分支、远程或其他工作目录的历史实现。
- 验证结果：本地黑盒测试套件 9/9 全部通过（100%）：首次双向同步、单侧新增/修改传播、三路删除传播、幂等重跑、dry-run 零副作用、冲突 fail 退出码 2、conflict both 保留双方字节与 keep-left 覆盖、忽略规则、64KB 随机二进制与中文路径保真、非法参数退出码 1。
- 实现复盘：采用“先规划、后执行”的结构：扫描阶段以流式 SHA-256 计算两侧摘要并结合基线清单生成操作计划；`--dry-run` 与 `--conflict fail` 均不会修改目录或状态文件；状态文件写入前按排序键生成稳定 JSON 并用临时文件原子替换。生成后未进行人工修改。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`dir-sync-cli--deepseek-v4-1-flash-1214-max-r01`
- 模型：DeepSeek-V4.1-Flash-1214；推理档位：max
- 类型：cli；预览：report；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=dir-sync-cli)
- 输入记录：完整记录用户请求与 demos/dir-sync-cli/prompts/v1/prompt.md 任务正文原文；模型名称 DeepSeek-V4.1-Flash-1214 与 max 档位由用户提供。
- 工具：Claude Code v2.1.346。当前会话直接执行；模型名称 DeepSeek-V4.1-Flash-1214 与 max 档位由用户指定；未委派子代理，未查看其他分支、远程或其他工作目录的历史实现。运行环境：Windows 11、Node.js v22.16.0。 归档来源：F:\dev\ai-coding-demo-test（experiment/deepseek-v4-1-flash-1214-max，基于 cccaa39a）；供应商、工具版本、费用、Token 与批次耗时由用户提供。
- 运行方式：非纯前端工程产物，按主题测试套件在本地运行验证；静态预览入口展示自动化验证报告。
- 费用记录：Deepseek 批次合计 3.88 CNY（10 个案例；原始消耗 23.1 M token，换算比例未记录；批次 deepseek-v4-1-flash-1214-max-claude-code-2026-12-15；未记录单案例费用）
- [工程验证报告](../../../../demos/dir-sync-cli/runs/deepseek-v4-1-flash-1214-max-r01/report.html)

### 部署适配记录

- 维护者为工程报告接入公共访问统计，清理 HTML 空行空白，并登记源黑盒实测证据。
- 维护者按 v4 评分规则同步无可用预览/工程评测记录的规则版本与校验指纹（2026-12-15）。
<!-- archive:end -->
