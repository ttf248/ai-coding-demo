# YouTube UI 模块

## 原始输入

见 [本轮完整输入记录](prompt.md)；关联任务正文为 v1。

## 运行与复盘

首页、播放、发现、个人中心和创作中心五个模块，共十五屏。

直接打开 [index.html](index.html)，也可通过静态服务器访问。

原任务正文未给出具体 APP 需求；按仓库主题说明中的 YouTube 模块执行。未发现所述 Artifacts 插件，使用浏览器预览；视频、账号和统计均为示例。

本轮在 Codex 当前会话中直接执行。模型与档位按用户提供的信息登记，运行时未提供独立模型版本核验。首次产物见 `first-output/`，验收修复见元数据 changes。

## 本轮验证

五个模块页面分别检查 HTTP、直接打开、三屏内容和 390px 页面宽度；本环境未提供任务所述 Artifacts 插件，使用本地浏览器可视化预览。

仓库目录校验、单元测试及根路径/子路径浏览器回归见本轮执行结果；需要联网的素材、图形库或模型按上面的运行说明加载。

## main 导入说明

上文验证与修复说明来自源测试分支。本次迁入保留首次产物与完整输入；供应商 OpenAI，工具 Codex，max 档位。本批 11 案例合计消耗 Pro 周额度 1%，耗时 18m 23s，不拆分为单案例；货币费用与 Token 明细未提供。迁入后补拍真实截图，并沿用用户授权的 AI 逐图视觉复核方式按 v3 评分，不能据截图确认全部功能或性能。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`youtube-ui--gpt-6-1-terra-max-r01`
- 模型：GPT-6.1 Terra；推理档位：max
- 类型：prototype；预览：static；网络：required
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=youtube-ui)
- 输入记录：保存用户本轮指令、用户提供的仓库规则与实际读取的任务正文；当前会话中的其他运行上下文未完整序列化。
- 工具：Codex。模型和档位按用户提供的 gpt-6-1-terra / max 记录；本会话未提供可独立核验运行模型版本的接口。直接执行，未委派子代理。
- 运行方式：浏览器直接打开本目录入口；CDN/外部素材需要联网。
- 费用记录：OpenAI 批次合计 1 %（Pro 周额度）（11 个案例；批次 gpt-6-1-terra-max-codex-pro-2026-10-27；未记录单案例费用）
- [主页面](../../../../demos/youtube-ui/runs/gpt-6-1-terra-max-r01/index.html)
- [首页](../../../../demos/youtube-ui/runs/gpt-6-1-terra-max-r01/home.html)
- [播放](../../../../demos/youtube-ui/runs/gpt-6-1-terra-max-r01/playback.html)
- [发现](../../../../demos/youtube-ui/runs/gpt-6-1-terra-max-r01/discover.html)
- [个人中心](../../../../demos/youtube-ui/runs/gpt-6-1-terra-max-r01/profile.html)
- [创作中心](../../../../demos/youtube-ui/runs/gpt-6-1-terra-max-r01/creator.html)

### 部署适配记录

- 首次生成产物保存在 first-output/；后续验收修复记录在此。
- 修复 Lucide 深色界面图标对比度。
- 2026-10-27：从 F:/dev/ai-coding-demo-test 的 experiment/gpt-6-1-terra-max-20261027 分支提交 7f3b0099b4a0066d0545c1a10386f0716ad688af 迁入。保留完整输入、first-output 首次产物及源分支修复说明，不整体合并测试分支。
- 2026-10-27：维护者为可维护的网页入口添加 defer 公共统计引用；first-output 历史产物和原始输入保持不变。
- 2026-10-27：维护者采集桌面、390px及任务相关实际状态，沿用用户明确授权完成全部8帧的AI逐图视觉复核；按v3二十项独立给分。首次评分、逐项观察及规则快照见 catalog/score-reviews/2026-10-27-gpt-6-1-terra-max.json。
- 2026-10-27：维护者将源说明中无法静态移植的 first-output 目录链接改为路径文字；首次产物文件保持逐字节一致。
- 维护者按 v4 评分标准（40/15/15/15/15 权重与状态上限）逐帧复核全部历史及补拍截图并更新封面与评分（2026-12-15）。
<!-- archive:end -->
