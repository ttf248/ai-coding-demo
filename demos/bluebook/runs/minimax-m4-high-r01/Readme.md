# 小蓝书 · 瀑布流社区 · MiniMax-M4 high

## 原始提示词

见 [完整原始输入](prompt.md)（与主题任务正文 `prompts/v2` 原文一致）。

## 批量指令

> 所有的案例 demo 全部都做一遍，模型名称 MiniMax-M4 档位 high， 用当前会话就好了，模型名称我已经告诉你。

本轮按 `npm run topics:active` 列出的参与主题逐个执行；未委派子代理。Bluebook 有 v1、v2 两个提示词版本，按维护规则未指定版本时使用版本号最大的 **v2**，v1 未在本轮执行。

## 运行方式

```bash
npm ci
npm run dev      # 本地开发
npm run build    # 产物输出到 dist/，已通过 npm run build:demo 同步到 previews/
```

构建产物使用相对路径（`base: ./`），需要通过 HTTP 静态托管访问（浏览器禁止 file:// 加载 ES 模块）。

## 目录结构

| 路径 | 说明 |
| --- | --- |
| `src/main.tsx`、`src/App.tsx` | 入口与页面骨架（搜索栏、下拉刷新、瀑布流、加载更多、详情与发布面板） |
| `src/store/useFeedStore.ts` | Zustand 状态：笔记列表、搜索词、加载 / 刷新状态、点赞、详情与发布 |
| `src/mock/notes.ts` | 本地 mock 数据：确定性生成 96 条笔记，图片为 `public/images` 下的 SVG |
| `src/components/SearchHeader.tsx` | 顶部搜索栏：logo、搜索框（带图标与占位文案）、发布按钮 |
| `src/components/Masonry.tsx` | 瀑布流：按视口宽度 2 / 3 / 4 列，卡片依次放入最矮的一列 |
| `src/components/NoteCard.tsx` | 卡片：懒加载图片、两行标题、文字头像与昵称、点赞按钮与动画 |
| `src/components/LazyImage.tsx` | 图片加载占位与失败回退默认图 |
| `src/components/PullToRefresh.tsx` | 触摸下拉刷新 |
| `src/components/NoteDetail.tsx`、`PublishModal.tsx` | 详情页与发布面板（渐入过渡） |
| `public/images/` | 24 张不同宽高比的 SVG 示例图与默认图，全部由代码生成 |

## 实现要点

- **瀑布流**：列数按视口宽度切换（<640px 两列，≥640px 三列，≥1024px 四列）；卡片按图片宽高比预留高度，追加数据时已有卡片不重新排位。
- **懒加载**：`react-lazyload` 包裹图片（提前 320px 触发），配合原生 `loading="lazy"`。
- **数据加载**：首次 20 条；底部哨兵进入视口时自动加载下一页；模拟 450ms 延迟并显示加载动画。
- **搜索**：输入停顿 300ms 后按标题或昵称过滤，重新加载首批；无结果时显示空状态。
- **交互**：点赞后红心放大再缩小并更新计数；卡片悬停上浮、阴影加深，点击有按压效果；详情页与发布面板渐入；下拉刷新重新加载首批数据。
- **样式**：主色 `#fe2c55`，背景 `#f5f5f5`，白色卡片圆角 8px。
- **依赖说明**：`react-lazyload` 3.2.1 未声明 `prop-types` 依赖但源码中引用了它，因此在本项目中显式加入 `prop-types`。

## 验证记录

对 `previews/bluebook/minimax-m4-high-r01/`（HTTP 静态服务）使用 Playwright 执行 23 项检查，全部通过：

- 首屏 20 条；桌面 4 列、平板 3 列、移动端 2 列；卡片图片加载成功、标题最多两行、文字头像、点赞按钮。
- 点赞计数 +1 且红心带动画类；滚动到底部加载到 40 条；搜索命中 4 条、无结果空状态、清空后恢复。
- 详情页渐入并可关闭；图片触发 error 事件后回退到默认图；发布面板新增的笔记排在首位。
- 390px 视口无水平溢出；触摸下拉出现“松开立即刷新”提示并完成刷新；全程无外部网络请求、无页面错误。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`bluebook--minimax-m4-high-r01`
- 模型：MiniMax-M4；推理档位：high
- 类型：app；预览：build；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=bluebook)
- 输入记录：prompt.md 为 demos/bluebook/prompts/v2/prompt.md 任务正文原文，未改写；按维护规则未指定版本时使用版本号最大的 v2（v1 未在本轮执行）。 批量指令原文保存在 Readme.md；同一会话中的其他上下文和工具往返未在本条输入文件留存。
- 工具：Claude Code v2.1.329。模型 MiniMax-M4（用户指定名称），档位 high；在 model-test-base 基线的当前会话中直接执行，未委派子代理。批量指令原文记录在 Readme.md。 来源为 model-test-base 工作区中基于 cccaa39a 的未提交实验；工具版本与接入供应商据用户提供。
- 运行方式：在本目录 npm ci 后 npm run dev；Pages 使用根目录 previews 中已提交的构建产物。
- 费用记录：MiniMax 批次合计 金额未记录（10 个案例；原始消耗 33 M token，换算比例未记录；批次 minimax-m4-high-claude-code-2026-12-04；未记录单案例费用）
- [主页面](../../../../previews/bluebook/minimax-m4-high-r01/index.html)

### 部署适配记录

- 维护者为 HTML 入口接入公共统计，并在构建时调整相对路径；重新生成 Pages 预览。
- 维护者实拍桌面、390px 与任务相关的补充状态，Codex 按现行 v3 规则逐帧视觉复核。
- 维护者按 v4 评分标准（40/15/15/15/15 权重与状态上限）逐帧复核全部历史及补拍截图并更新封面与评分（2026-12-15）。
<!-- archive:end -->
