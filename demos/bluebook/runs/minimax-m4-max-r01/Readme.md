# MiniMax M4 · 小蓝书瀑布流社区

## 原始提示词

见 [完整原始输入](prompt.md)。主题有 v1、v2 两个版本，本轮使用版本号最大的 v2。

## 运行与复盘

### 运行方式

- 本目录：`npm ci` 后 `npm run dev` 启动开发服务器；`npm run build` 先做 `tsc --noEmit` 类型检查再输出到 `dist/`。
- 站点预览：`previews/bluebook/minimax-m4-max-r01/index.html`（由 `npm run build:demo -- bluebook--minimax-m4-max-r01` 生成并提交）。构建产物使用相对 base，通过 HTTP 访问；ES 模块不能从 file:// 直接加载。
- 预览不依赖外网：封面与头像都是本地生成的 SVG data URI。

### 结构

| 路径 | 职责 |
| --- | --- |
| `src/App.tsx` | 列表页与详情页切换，进入详情回到顶部，返回时恢复滚动位置 |
| `src/store/useFeedStore.ts` | Zustand 状态：数据池、已加载条数、搜索词、分类、点赞、加载 / 刷新 / 发布 |
| `src/data/mock.ts` | 75 条 mock 笔记（10 个分类），按种子洗牌；正文、评论、作者与地点 |
| `src/data/cover.ts` | 十种风格的 SVG 封面生成、圆形文字头像、默认图、故意损坏的图片地址 |
| `src/components/SearchBar.tsx` | logo、搜索框、发布按钮 |
| `src/components/TagStrip.tsx` | 分类条 |
| `src/components/Waterfall.tsx` | 按视口分列、把卡片放进最矮的一列 |
| `src/components/Card.tsx` | 卡片：图片、两行标题、24px 头像与昵称、点赞数 |
| `src/components/LazyImage.tsx` | react-lazyload 懒加载、占位比例、失败回退默认图 |
| `src/components/LikeButton.tsx` | 点赞按钮与红心动画 |
| `src/components/PullToRefresh.tsx` | 触摸下拉刷新 |
| `src/components/Feed.tsx` | 列表页：骨架屏、瀑布流、滚动加载、到底提示、空结果 |
| `src/components/Detail.tsx` | 详情页：封面、作者、关注、正文、评论、点赞 |
| `src/components/Compose.tsx` | 发布弹窗 |

### 实现要点

- **瀑布流**：按视口宽度分列（移动端 2、平板 ≥768px 3、桌面 ≥1024px 4），卡片高度由图片比例和标题行数估算后放进当前最矮的一列，不需要读取 DOM。容器宽度量出来之前不渲染卡片，否则懒加载组件会在 0 宽度的临时布局里判断可见性，视口内的图片要等到下一次滚动才加载。
- **数据加载**：首次 20 条，之后滚动到底部每次 10 条；用 `IntersectionObserver` 观察底部哨兵（提前 400px），条数变化后重新观察，内容不足一屏时也能连续加载。
- **搜索与分类**：分类只按标签筛选；搜索词可以命中标题、作者、标签或地点。切换分类或搜索词时列表整体渐入。
- **下拉刷新**：页面在顶部时向下拖动，超过 70px 松手触发；带阻尼，刷新中显示提示条。只监听触摸事件，并关闭浏览器自带的下拉刷新。
- **图片失败**：前 20 条里固定放两张解码失败的图片，触发 `error` 后换成默认图。
- **点赞动画**：每次点击都重新挂载红心节点，动画随之重播；列表页与详情页共用同一份点赞状态。
- **样式**：主色 `#fe2c55`、背景 `#f5f5f5`、白色 8px 圆角卡片；标题两行截断；底部留出安全区内边距。

### 验证记录

本地 Playwright（无头 Chromium）脚本 36 项全部通过，覆盖 1280×800、768×1024 与 390×844 触控三种视口：

- 首次加载显示骨架屏并加载 20 条；桌面 4 列、平板 3 列、手机 2 列；三种视口都无水平溢出、无控制台报错。
- 卡片结构：图片、两行标题、24px 圆形头像、点赞数；图片高度多样（7 种高度）。
- 懒加载：视口外图片未挂载，视口内图片全部挂载。
- 滚动到底部每次加载 10 条并显示 loading；75 条全部加载后提示“没有更多了”。
- 两张损坏图片显示默认图。
- 点赞：计数变化、红心放大缩小动画、再次点击恢复。
- hover 上浮与阴影加深；按压缩小。
- 点击卡片进入详情页（渐入）、返回后恢复滚动位置。
- 搜索过滤、无结果提示、分类筛选。
- 发布弹窗：新建笔记出现在瀑布流首位。
- 下拉刷新：短拉不刷新，长拉释放后刷新并替换内容。

验证脚本未随仓库归档；下拉刷新通过 Chromium 的触摸输入模拟验证，未在真实手机浏览器上测试。

### 复盘

- 依赖：react-lazyload 的 `lib/index.js` 引用了 `prop-types`，但它既没有声明为依赖，也没有声明为 peer 依赖。最初构建把它当作外部模块，产物顶部留下 `import … from "prop-types"`，页面无法加载；把 `prop-types` 固定为直接依赖后解决。
- 版本：React 固定在 18.3.1（任务正文要求 React 18）；Vite 7.3.8、TypeScript 5.9.3、Tailwind CSS 3.4.19、Zustand 5.1.0、react-lazyload 3.2.1，全部写死版本并提交独立 lockfile。
- mock 图片：任务正文只要求“mock 数据，包含不同高度的图片”。实现用本地生成的 SVG 封面而不是外网图片，预览因此可以离线打开；代价是封面是抽象插画，不是照片。
- 超出任务正文的扩展：分类条、详情页的评论与关注、发布弹窗。任务正文没有要求这些，它们用于让“发布按钮”和“页面切换”有实际内容。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`bluebook--minimax-m4-max-r01`
- 模型：MiniMax-M4；推理档位：max
- 类型：app；预览：build；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=bluebook)
- 输入记录：完整输入 = 用户批量指令 + 任务正文 v2（助手从 demos/bluebook/prompts/v2/prompt.md 原文读取，未改动）；无图片、附件或多轮追加输入。主题有 v1、v2 两个版本，按规则使用版本号最大的 v2。
- 工具：Claude Code v2.1.329。用户指定在当前会话直接执行，未使用独立克隆或子代理；模型名称与档位由用户口述提供（MiniMax-M4 / max）。验证环境：Windows 11、Node.js v22.16.0、Playwright Chromium（无头）。构建产物由 npm run build:demo 生成并复制到 previews；封面与头像为本地生成的 SVG data URI，预览可离线打开。 归档来源为 model-test-base 工作区中基于 cccaa39a 的未提交实验；接入供应商与工具版本据用户提供。
- 运行方式：在本目录 npm ci 后 npm run dev；Pages 使用根目录 previews 中已提交的构建产物。
- 费用记录：MiniMax 批次合计 金额未记录（10 个案例；原始消耗 68 M token，换算比例未记录；批次 minimax-m4-max-claude-code-2026-12-04；未记录单案例费用）
- [主页面](../../../../previews/bluebook/minimax-m4-max-r01/index.html)

### 部署适配记录

- 维护者为源码入口接入公共统计，构建时适配预览目录的相对路径并重建 Pages 预览。
- 维护者补拍桌面、390px 和任务相关状态，逐帧复核并按现行 v3 规则评分。
- 维护者按 v4 评分标准（40/15/15/15/15 权重与状态上限）逐帧复核全部历史及补拍截图并更新封面与评分（2026-12-15）。
<!-- archive:end -->
