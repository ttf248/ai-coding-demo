# 简化电路实验台

## 原始提示词

见 [完整原始输入](prompt.md)。共用任务正文版本：[circuit-lab / v1](../../prompts/v1/prompt.md)。

## 运行方式

直接用浏览器打开 [index.html](index.html) 或通过任意静态服务器访问；无需构建、无外部资源。

## 运行与复盘

- 模型 / 档位 / 日期：DeepSeek-V4.1-Flash-1214（用户提供模型名称） / max / 2026-12-15。
- 执行方式：当前会话直接执行；未委派子代理；未查看其他分支、远程或其他工作目录的历史实现。
- 验证结果：使用无头 Chromium 验证：12V 与 100Ω、200Ω 串联时电流 0.040A（分压 4.00V/8.00V）；并联时支路 0.120A / 0.060A、总电流 0.180A；开关断开后各支路电流为 0.000A，闭合恢复；拖动元件后导线跟随且读数不变；删除元件会清除相关连线；电源正负极被导线短接时显示短路警告且不输出伪造电流；两只不同电压电源并联时提示理想电源冲突；触摸轻点两个端子可完成连线；390px 视口无水平溢出。
- 实现复盘：按导线并查集合并节点，对每个连通分量建立改进节点法（MNA）方程并用带部分主元的 Gaussian 消元求解；电压源支路电流作为未知量参与 KCL。短路检测额外把闭合开关视为理想连接；矩阵奇异时区分“矛盾约束（电源冲突）”与“无唯一解”，失败时所有读数显示 `—`。灯泡按固定 10Ω 电阻建模并以耗散功率驱动发光强度。生成后未进行人工修改。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`circuit-lab--deepseek-v4-1-flash-1214-max-r01`
- 模型：DeepSeek-V4.1-Flash-1214；推理档位：max
- 类型：single-html；预览：static；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=circuit-lab)
- 输入记录：完整记录用户请求与 demos/circuit-lab/prompts/v1/prompt.md 任务正文原文；模型名称 DeepSeek-V4.1-Flash-1214 与 max 档位由用户提供。
- 工具：Claude Code v2.1.346。当前会话直接执行；模型名称 DeepSeek-V4.1-Flash-1214 与 max 档位由用户指定；未委派子代理，未查看其他分支、远程或其他工作目录的历史实现。运行环境：Windows 11、Node.js v22.16.0。 归档来源：F:\dev\ai-coding-demo-test（experiment/deepseek-v4-1-flash-1214-max，基于 cccaa39a）；供应商、工具版本、费用、Token 与批次耗时由用户提供。
- 运行方式：浏览器直接打开本目录入口；CDN/外部素材需要联网。
- 费用记录：Deepseek 批次合计 3.88 CNY（10 个案例；原始消耗 23.1 M token，换算比例未记录；批次 deepseek-v4-1-flash-1214-max-claude-code-2026-12-15；未记录单案例费用）
- [简化电路实验台](../../../../demos/circuit-lab/runs/deepseek-v4-1-flash-1214-max-r01/index.html)

### 部署适配记录

- 维护者为 index.html 接入公共访问统计引用。
- 维护者补采桌面、手机及交互状态截图，逐图复核并写入 v3 评分。
<!-- archive:end -->
