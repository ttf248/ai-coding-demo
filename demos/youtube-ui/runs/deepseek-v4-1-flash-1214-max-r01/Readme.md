# YouTube UI 模块

## 原始提示词

见 [完整原始输入](prompt.md)。共用任务正文版本：[youtube-ui / v1](../../prompts/v1/prompt.md)。

## 运行方式

直接用浏览器打开 [index.html](index.html) 或通过静态服务器访问；Tailwind CSS CDN、Lucide Static CDN 与 Unsplash 图片需要联网。

## 运行与复盘

- 模型 / 档位 / 日期：DeepSeek-V4.1-Flash-1214（用户提供模型名称） / max / 2026-12-15。
- 执行方式：当前会话直接执行；未委派子代理；未查看其他分支、远程或其他工作目录的历史实现。
- 验证结果：使用无头 Chromium 验证：5 个模块标签切换正常，每模块横向排列 2 个手机 mockup 界面；所有 CDN 图标与 Unsplash 图片加载成功、无控制台错误；390px 视口无页面水平溢出；桌面与移动端外层面板可读且界面内部不出现滚动条。
- 实现复盘：原提示词要求每个功能单独输出 HTML 并在输出后询问是否继续；为符合本仓库单入口静态预览与一次完整运行的要求，将首页、播放、发现、个人中心、创作中心 5 个模块的全部 10 个界面整合进单个 `index.html`，通过顶部模块导航与“继续查看”按钮切换，保持每个页面在独立 mockup 边框内横向排列。图标全部使用 Lucide Static CDN 的 `<img>`，未手写 SVG 图标路径。生成后未进行人工修改。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`youtube-ui--deepseek-v4-1-flash-1214-max-r01`
- 模型：DeepSeek-V4.1-Flash-1214；推理档位：max
- 类型：prototype；预览：static；网络：required
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=youtube-ui)
- 输入记录：完整记录用户请求与 demos/youtube-ui/prompts/v1/prompt.md 任务正文原文；模型名称 DeepSeek-V4.1-Flash-1214 与 max 档位由用户提供。
- 工具：Claude Code v2.1.346。当前会话直接执行；模型名称 DeepSeek-V4.1-Flash-1214 与 max 档位由用户指定；未委派子代理，未查看其他分支、远程或其他工作目录的历史实现。运行环境：Windows 11、Node.js v22.16.0。 归档来源：F:\dev\ai-coding-demo-test（experiment/deepseek-v4-1-flash-1214-max，基于 cccaa39a）；供应商、工具版本、费用、Token 与批次耗时由用户提供。
- 运行方式：浏览器直接打开本目录入口；CDN/外部素材需要联网。
- 费用记录：Deepseek 批次合计 3.88 CNY（10 个案例；原始消耗 23.1 M token，换算比例未记录；批次 deepseek-v4-1-flash-1214-max-claude-code-2026-12-15；未记录单案例费用）
- [YouTube UI 模块原型](../../../../demos/youtube-ui/runs/deepseek-v4-1-flash-1214-max-r01/index.html)

### 部署适配记录

- 维护者为 index.html 接入公共访问统计引用。
- 维护者补采桌面、手机及交互状态截图，逐图复核并写入 v3 评分。
- 维护者按 v4 评分标准（40/15/15/15/15 权重与状态上限）逐帧复核全部历史及补拍截图并更新封面与评分（2026-12-15）。
<!-- archive:end -->
