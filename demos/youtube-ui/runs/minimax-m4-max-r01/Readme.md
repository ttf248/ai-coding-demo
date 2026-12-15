# MiniMax M4 · YouTube UI 模块

## 原始提示词

见 [完整原始输入](prompt.md)。任务正文要求用 Artifacts 预览；当前环境没有该插件，改为在本目录登记各功能页。

## 运行与复盘

### 运行方式

- 入口：`index.html`（模块导航），直接双击打开（file://）或通过静态服务器访问均可。
- 模块页：`home.html`（首页推荐）、`watch.html`（观看播放）、`explore.html`（发现）、`profile.html`（个人中心）、`studio.html`（创作中心）。
- 样式与素材来自 CDN：Tailwind CSS CDN、Lucide Static CDN 图标、Unsplash 图片，需要联网。
- 每个模块页把该功能的全部界面稿横向排在一块画板上，画板按窗口等比缩放，页面没有滚动条。

### 结构

| 文件 | 内容 |
| --- | --- |
| `index.html` | 五个模块的导航卡片 |
| `home.html` | 01 首页推荐、02 搜索与筛选、03 桌面首页 |
| `watch.html` | 01 播放页、02 评论与回复、03 画质与播放设置、04 桌面播放页 |
| `explore.html` | 01 趋势、02 Shorts 短视频、03 频道页、04 桌面发现 |
| `profile.html` | 01 个人主页、02 历史与稍后观看、03 设置与账号、04 桌面个人主页 |
| `studio.html` | 01 数据概览、02 上传与编辑、03 内容管理、04 桌面创作中心 |

共 19 张界面稿：手机画框 390×844，桌面画框 1280×800。

### 实现要点

- **一功能一页面**：每个小功能对应一个 HTML 文件，文件内是该功能在各端的独立画框。
- **样式**：全部使用 Tailwind CDN 工具类，没有手写业务样式；自定义 CSS 只用于画框外壳、毛玻璃和图标着色。
- **图标**：`<i data-i="名称">` 占位，加载后替换为 Lucide Static CDN 的 SVG 图片。
- **画板缩放**：脚本按 `min(窗口宽 / 画板宽, 窗口高 / 画板高)` 缩放并居中，窗口变化时重新计算。
- **画框独立**：交互按 `.frame` 作用域绑定，一个画框里的筛选、点赞、订阅、标签页、开关只影响它自己。
- **无滚动条**：页面与画框都不出现滚动条；内容超出画框的界面稿在验收时会被检查出来并删减。

### 验证记录

本地 Playwright（无头 Chromium）脚本 88 项全部通过，覆盖六个页面在 1600×900 与 390×844 两种窗口下的布局与交互：

- 页面无溢出、无控制台报错、图片全部加载、画框内容不溢出画框、画板完整位于视口内。
- 导航页五个模块链接有效并能跳转。
- 首页：分类筛选、搜索建议填充、筛选面板单选、桌面与手机画框互不影响。
- 播放页：点赞计数切换、订阅切换、评论点赞、画质单选、相关推荐筛选。
- 发现页：标签页切换、Shorts 点赞与订阅、频道页订阅。
- 个人中心：标签页、历史记录删除、筛选标签、设置开关。
- 创作中心：周期切换、可见性、封面选择、标题输入、内容筛选。

验证脚本未随仓库归档；未在真实手机浏览器或 Safari 上测试。

### 复盘

- 界面稿是静态原型：交互只切换画框内的演示状态，没有真实数据或后端。
- 制作中由截图和布局检查发现并修正的问题：画框标签被 `overflow: hidden` 裁掉，改为放在画框外层；桌面首页网格过空，补了一行卡片；播放页评论与设置两张画框内容超出画框，删减后恢复。
- Unsplash 图片地址在制作时逐个检查过可用性；CDN 在不同网络下可能不稳定，图片加载失败时画框里会留白。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`youtube-ui--minimax-m4-max-r01`
- 模型：MiniMax-M4；推理档位：max
- 类型：prototype；预览：static；网络：required
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=youtube-ui)
- 输入记录：完整输入 = 用户批量指令 + 任务正文 v1（助手从 demos/youtube-ui/prompts/v1/prompt.md 原文读取，未改动）；无图片、附件或多轮追加输入。任务正文要求用 Artifacts 预览；当前环境没有该插件，改为在 preview.pages 登记各功能页。
- 工具：Claude Code v2.1.329。用户指定在当前会话直接执行，未使用独立克隆或子代理；模型名称与档位由用户口述提供（MiniMax-M4 / max）。验证环境：Windows 11、Node.js v22.16.0、Playwright Chromium（无头）。Tailwind CDN、Lucide 图标与 Unsplash 图片均需联网。 归档来源为 model-test-base 工作区中基于 cccaa39a 的未提交实验；接入供应商与工具版本据用户提供。
- 运行方式：浏览器直接打开本目录入口；CDN/外部素材需要联网。
- 费用记录：MiniMax 批次合计 金额未记录（10 个案例；原始消耗 68 M token，换算比例未记录；批次 minimax-m4-max-claude-code-2026-12-04；未记录单案例费用）
- [模块导航](../../../../demos/youtube-ui/runs/minimax-m4-max-r01/index.html)
- [首页推荐](../../../../demos/youtube-ui/runs/minimax-m4-max-r01/home.html)
- [观看播放](../../../../demos/youtube-ui/runs/minimax-m4-max-r01/watch.html)
- [发现](../../../../demos/youtube-ui/runs/minimax-m4-max-r01/explore.html)
- [个人中心](../../../../demos/youtube-ui/runs/minimax-m4-max-r01/profile.html)
- [创作中心](../../../../demos/youtube-ui/runs/minimax-m4-max-r01/studio.html)

### 部署适配记录

- 维护者为各登记的 HTML 入口接入公共访问统计。
- 维护者补拍桌面、390px 和任务相关状态，逐帧复核并按现行 v3 规则评分。
- 维护者去掉首页模块 HTML 空行的行尾缩进。
- 维护者按 v4 评分标准（40/15/15/15/15 权重与状态上限）逐帧复核全部历史及补拍截图并更新封面与评分（2026-12-15）。
<!-- archive:end -->
