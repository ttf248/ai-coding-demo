# 奇幻地图生成器

## 原始提示词

见 [完整原始输入](prompt.md)。共用任务正文版本：[fantasy-map-generator / v1](../../prompts/v1/prompt.md)。

## 运行方式

直接用浏览器打开 [index.html](index.html) 或通过任意静态服务器访问；无需构建、无外部资源。

## 运行与复盘

- 模型 / 档位 / 日期：DeepSeek-V4.1-Flash-1214（用户提供模型名称） / max / 2026-12-15。
- 执行方式：当前会话直接执行；未委派子代理；未查看其他分支、远程或其他工作目录的历史实现。
- 验证结果：使用无头 Chromium 验证：同一种子与参数重生成 canvas 像素完全一致，切换种子后画面不同，恢复种子再次一致；升高/降低画笔确实改变地形像素并在缩放后命中正确世界坐标；海平面滑块实时重分类海岸与河流；城镇标签开关生效；导出 PNG 触发下载且包含完整当前地图；390px 视口无水平溢出。
- 实现复盘：使用确定性整数哈希与分形 value noise 生成岛屿高程与湿度，同一参数完全可复现；河流采用 D8 最陡下降汇流累积（严格单调下降至海洋或洼地湖泊），不攀越山峰；画笔修改高程后重算分类、汇流与海岸墨线并重绘离屏地图。生成后未进行人工修改。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`fantasy-map-generator--deepseek-v4-1-flash-1214-max-r01`
- 模型：DeepSeek-V4.1-Flash-1214；推理档位：max
- 类型：single-html；预览：static；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=fantasy-map-generator)
- 输入记录：完整记录用户请求与 demos/fantasy-map-generator/prompts/v1/prompt.md 任务正文原文；模型名称 DeepSeek-V4.1-Flash-1214 与 max 档位由用户提供。
- 工具：Claude Code v2.1.346。当前会话直接执行；模型名称 DeepSeek-V4.1-Flash-1214 与 max 档位由用户指定；未委派子代理，未查看其他分支、远程或其他工作目录的历史实现。运行环境：Windows 11、Node.js v22.16.0。 归档来源：F:\dev\ai-coding-demo-test（experiment/deepseek-v4-1-flash-1214-max，基于 cccaa39a）；供应商、工具版本、费用、Token 与批次耗时由用户提供。
- 运行方式：浏览器直接打开本目录入口；CDN/外部素材需要联网。
- 费用记录：Deepseek 批次合计 3.88 CNY（10 个案例；原始消耗 23.1 M token，换算比例未记录；批次 deepseek-v4-1-flash-1214-max-claude-code-2026-12-15；未记录单案例费用）
- [奇幻地图生成器](../../../../demos/fantasy-map-generator/runs/deepseek-v4-1-flash-1214-max-r01/index.html)

### 部署适配记录

- 维护者为 index.html 接入公共访问统计引用。
- 维护者补采桌面、手机及交互状态截图，逐图复核并写入 v3 评分。
- 维护者按 v4 评分标准（40/15/15/15/15 权重与状态上限）逐帧复核全部历史及补拍截图并更新封面与评分（2026-12-15）。
<!-- archive:end -->
