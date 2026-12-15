# YouTube UI 模块 · MiniMax-M4 high

## 原始提示词

见 [完整原始输入](prompt.md)（与主题任务正文 `prompts/v1` 原文一致）。

## 批量指令

> 所有的案例 demo 全部都做一遍，模型名称 MiniMax-M4 档位 high， 用当前会话就好了，模型名称我已经告诉你。

本轮按 `npm run topics:active` 列出的参与主题逐个执行；未委派子代理。

## 对交互式提示词的处理

任务正文描述的是“每完成一个小功能就输出一个 HTML，并询问用户是否继续”的多轮流程。本轮为批量执行，做法如下：

- **APP 需求**：按主题确定为 YouTube 的五个模块——首页、播放、发现、个人中心、创作中心。
- **一个功能一个 HTML**：五个模块各一个文件（`index.html` 首页、`watch.html`、`explore.html`、`profile.html`、`studio.html`），每个文件包含该模块的 3 个页面，横向排列在各自的手机 mockup 边框内。
- **“是否继续”**：批量执行中不逐轮等待确认，五个模块一次完成；每个文件顶部都有模块切换导航。
- **Artifacts 插件**：当前环境没有该插件，改为直接输出可打开的 HTML 文件。
- **“模拟产品经理”**：每个文件右上角“需求与信息架构”按钮可展开该模块的目标用户、核心需求、信息架构与关键交互。

## 页面清单

| 文件 | 模块 | 页面 |
| --- | --- | --- |
| `index.html` | 首页 | 信息流、搜索、通知 |
| `watch.html` | 播放 | 播放页、评论、接下来播放 |
| `explore.html` | 发现 | 主题、趋势、直播 |
| `profile.html` | 个人中心 | 我的主页、观看记录、设置 |
| `studio.html` | 创作中心 | 概览、上传、数据分析 |

## 实现要点

- **Tailwind CSS CDN**：`https://cdn.tailwindcss.com`，主色 `#ff0033`，深色玻璃拟态风格（`.glass` / `.glass-nav` 使用 `backdrop-filter`）。
- **图标**：全部使用 Lucide Static CDN（`https://unpkg.com/lucide-static@latest/icons/*.svg`），以 CSS `mask-image` 方式引入，颜色跟随文字颜色；没有手写图标路径。
- **图片**：全部使用 Unsplash（`images.unsplash.com`），已逐个确认地址可访问。
- **不出现滚动条**：页面本身不滚动；所有滚动容器（含每个 mockup 内部）都隐藏滚动条；宽度不足时 mockup 横向滑动（`scroll-snap`）或用左右按钮翻屏。
- **独立与自适应**：每个页面在自己的 mockup 边框内独立滚动；窗口较矮时整体等比缩放。
- **交互**（原生 JS，按 `data-*` 属性绑定）：分类筛选、搜索建议填入、通知与内容标签切换、点赞计数、订阅状态、评论发布、设置开关、数据分析时间范围切换、缩略图选择、标题实时预览与发布提示、需求与信息架构面板、模块跳转。

## 验证记录

对五个文件（HTTP 静态服务，1360×820 视口）使用 Playwright 执行 49 项检查，全部通过：

- 每个文件：整页无横向/纵向溢出；3 个 mockup 横向排列；Tailwind 样式生效；Lucide 图标遮罩地址正确；可见的 Unsplash 图片全部加载成功；五个模块导航链接齐全。
- 交互：分类筛选、搜索建议、通知标签、需求与信息架构面板、点赞、订阅、评论发布、分类提示、主页标签、设置开关、时间范围切换、标题预览、发布提示、缩略图选择、模块跳转均生效。
- 390px 竖屏：整页不溢出，mockup 保持 320px 宽并可横向滑动；全程无失败请求、无页面错误。

**依赖网络**：Tailwind CDN、Lucide CDN 与 Unsplash 图片都需要联网，`preview.network` 登记为 `required`。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`youtube-ui--minimax-m4-high-r01`
- 模型：MiniMax-M4；推理档位：high
- 类型：prototype；预览：static；网络：required
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=youtube-ui)
- 输入记录：prompt.md 为 demos/youtube-ui/prompts/v1/prompt.md 任务正文原文，未改写。任务正文中的【APP 需求】由主题确定为 YouTube 的五个模块；批量执行未逐模块等待“是否继续”的确认，五个模块一次完成（详见 Readme.md）。 批量指令原文保存在 Readme.md；同一会话中的其他上下文和工具往返未在本条输入文件留存。
- 工具：Claude Code v2.1.329。模型 MiniMax-M4（用户指定名称），档位 high；在 model-test-base 基线的当前会话中直接执行，未委派子代理。批量指令原文记录在 Readme.md。 来源为 model-test-base 工作区中基于 cccaa39a 的未提交实验；工具版本与接入供应商据用户提供。
- 运行方式：浏览器直接打开本目录入口；CDN/外部素材需要联网。
- 费用记录：MiniMax 批次合计 金额未记录（10 个案例；原始消耗 33 M token，换算比例未记录；批次 minimax-m4-high-claude-code-2026-12-04；未记录单案例费用）
- [首页](../../../../demos/youtube-ui/runs/minimax-m4-high-r01/index.html)
- [播放](../../../../demos/youtube-ui/runs/minimax-m4-high-r01/watch.html)
- [发现](../../../../demos/youtube-ui/runs/minimax-m4-high-r01/explore.html)
- [个人中心](../../../../demos/youtube-ui/runs/minimax-m4-high-r01/profile.html)
- [创作中心](../../../../demos/youtube-ui/runs/minimax-m4-high-r01/studio.html)

### 部署适配记录

- 维护者为已登记的 HTML 入口接入公共统计。
- 维护者实拍桌面、390px 与任务相关的补充状态，Codex 按现行 v3 规则逐帧视觉复核。
- 归档时清理 HTML 空行缩进。
- 维护者按 v4 评分标准（40/15/15/15/15 权重与状态上限）逐帧复核全部历史及补拍截图并更新封面与评分（2026-12-15）。
<!-- archive:end -->
