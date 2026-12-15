# 小蓝书 · 瀑布流社区

## 原始提示词

见 [完整原始输入](prompt.md)。共用任务正文版本：[bluebook / v2](../../prompts/v2/prompt.md)。

## 运行方式

在实验目录执行 `npm ci && npm run build` 构建到 `dist/`（构建时自动把 `images/` 复制到 `dist/images/`），或执行 `npm run dev` 本地开发。仓库级预览由 `npm run build:demo -- bluebook--deepseek-v4-1-flash-1214-max-r01` 生成到 `previews/bluebook/deepseek-v4-1-flash-1214-max-r01/`。项目简要文档见 [PROJECT_README.md](PROJECT_README.md)。

## 运行与复盘

- 模型 / 档位 / 日期：DeepSeek-V4.1-Flash-1214（用户提供模型名称） / max / 2026-12-15。
- 执行方式：当前会话直接执行；未委派子代理；未查看其他分支、远程或其他工作目录的历史实现。
- 验证结果：使用无头 Chromium 通过 HTTP 验证构建产物：初始 20 张卡片，滚动到底部加载中并追加到更多；搜索与分类切换生效且带渐入动画；点赞数字 +1 并播放红心放大动画；图片错误回退到本地默认图；点击卡片打开详情弹层、发布按钮可新增本地图片笔记；390/768/1280px 下分别为 2/3/4 列且无水平溢出；触摸下拉手势显示“松手刷新/正在刷新”并重置首屏；无外部图片请求与控制台错误。
- 实现复盘：本次用户未要求“全部提示词版本”，按工作流默认采用该主题最高版本 v2。技术栈按要求使用 React 18 + TypeScript + Tailwind CSS v3 + Zustand + react-lazyload + Vite；图片全部为 `images/` 下的本地 SVG mock 资源，编译时被 Vite 打包/复制且构建后离线可用；另补装 react-lazyload 实际引用但未声明的 `prop-types` 依赖。生成后未进行人工修改。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`bluebook--deepseek-v4-1-flash-1214-max-r01`
- 模型：DeepSeek-V4.1-Flash-1214；推理档位：max
- 类型：app；预览：build；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=bluebook)
- 输入记录：完整记录用户请求与 demos/bluebook/prompts/v2/prompt.md 任务正文原文；模型名称 DeepSeek-V4.1-Flash-1214 与 max 档位由用户提供。
- 工具：Claude Code v2.1.346。当前会话直接执行；模型名称 DeepSeek-V4.1-Flash-1214 与 max 档位由用户指定；未委派子代理，未查看其他分支、远程或其他工作目录的历史实现。运行环境：Windows 11、Node.js v22.16.0。 归档来源：F:\dev\ai-coding-demo-test（experiment/deepseek-v4-1-flash-1214-max，基于 cccaa39a）；供应商、工具版本、费用、Token 与批次耗时由用户提供。
- 运行方式：在本目录 npm ci 后 npm run dev；Pages 使用根目录 previews 中已提交的构建产物。
- 费用记录：Deepseek 批次合计 3.88 CNY（10 个案例；原始消耗 23.1 M token，换算比例未记录；批次 deepseek-v4-1-flash-1214-max-claude-code-2026-12-15；未记录单案例费用）
- [小蓝书 · 瀑布流社区](../../../../previews/bluebook/deepseek-v4-1-flash-1214-max-r01/index.html)

### 部署适配记录

- 维护者为 index.html 接入公共访问统计并在 vite.config.ts 适配 previews 构建路径，随后使用原 lockfile 重建预览。
- 维护者补采桌面、手机及交互状态截图，逐图复核并写入 v3 评分。
- 维护者按 v4 评分标准（40/15/15/15/15 权重与状态上限）逐帧复核全部历史及补拍截图并更新封面与评分（2026-12-15）。
<!-- archive:end -->
