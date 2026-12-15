# 冥想 iOS App

## 原始提示词

见 [完整原始输入](prompt.md)，任务正文对应 `demos/meditation/prompts/v1/prompt.md`。

## 运行与复盘

- 入口：`index.html`，需联网加载 Tailwind CDN 与 Unsplash 图片。
- 实现：模拟真实用户使用冥想 App 的场景，以产品经理视角规划功能与页面，以设计师视角输出 UI/UX，全部页面汇总在同一 HTML 文件中。
- 页面：首页（连续打卡、每日推荐、睡眠/专注/呼吸/情绪分类）、睡眠课程列表、冥想播放器、呼吸练习、数据统计、个人中心，共 6 屏。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`meditation--deepseek-v4-pro-0813-high-r01`
- 模型：DeepSeek-V4-Pro-0813；推理档位：high
- 类型：prototype；预览：static；网络：required
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=meditation)
- 输入记录：完整原始输入与任务正文 v1 一致，未删改。
- 工具：Claude Code。命令行会话直接执行，未委派子代理；一次生成完整产物。
- 运行方式：浏览器直接打开本目录入口；CDN/外部素材需要联网。
- 费用记录：Deepseek 批次合计 4.81 CNY（11 个案例；批次 deepseek-v4-pro-0813-high-2026-10-13；未记录单案例费用）
- [完整原型](../../../../demos/meditation/runs/deepseek-v4-pro-0813-high-r01/index.html)

### 部署适配记录

- 迁移来源：F:/dev/ai-coding-demo-test/demos/meditation/runs/deepseek-v4-pro-0813-high-r01；保留原始 r01、完整输入快照与测试产物。
- 迁移验收：通过本地 HTTP 入口（Edge 桌面视口）补拍实际运行截图；10 个静态入口另通过 file:// 检查。
- 维护者于 2026-10-22 按 v3 对本轮桌面、手机及补充状态逐图重评并绑定 captures 证据；旧截图和 v2 评分见 catalog/score-reviews/2026-10-21-v3-source.json。未重跑模型或改写实验源码，截图不证明完整功能、算法、手势或性能。
- 维护者按 v4 评分标准（40/15/15/15/15 权重与状态上限）逐帧复核全部历史及补拍截图并更新封面与评分（2026-12-15）。
<!-- archive:end -->
