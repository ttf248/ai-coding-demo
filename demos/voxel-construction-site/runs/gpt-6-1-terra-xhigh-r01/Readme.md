# 体素建筑工地沙盘

## 原始提示词

见 [输入记录](prompt.md)。

## 运行与复盘

打开 index.html，需要联网加载 Three.js r160。拖动环视、滚轮缩放，空格切换暴雨；按钮或桌面旋钮调整状态。已有工地区域、机械简化动画、昼夜和粒子。装卸采用简化的循环状态与载荷示意，尚未实现真实土方交接、完整工人动作、地面雨水反射、灯光光晕 shader 和全面碰撞约束；60 FPS 未经性能验证，不能视为完整满足原任务。浏览器检查了场景启动、暴雨开关与移动宽度。此实验与其他案例共用会话，存在上下文交叉。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`voxel-construction-site--gpt-6-1-terra-xhigh-r01`
- 模型：GPT-6.1 Terra；推理档位：xhigh
- 类型：single-html；预览：static；网络：required
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=voxel-construction-site)
- 输入记录：记录用户批量指令和读取的任务正文；同一会话还包含仓库维护规则与其他主题上下文。
- 工具：Codex。用户提供模型 gpt-6-1-terra、档位 xhigh；在当前会话顺序执行批量主题，非隔离单题会话。
- 运行方式：浏览器直接打开本目录入口；CDN/外部素材需要联网。
- 费用记录：OpenAI 批次合计 金额未记录（11 个案例；批次 gpt-6-1-terra-xhigh-codex-pro-2026-10-26；未记录单案例费用）
- [主页面](../../../../demos/voxel-construction-site/runs/gpt-6-1-terra-xhigh-r01/index.html)

### 部署适配记录

- 从 F:/dev/ai-coding-demo-test 的 model-test-base 工作区迁入未提交测试产物；该工作区当时 HEAD 为 452ac588。维护者补充公共访问统计脚本及截图采集，原始输入保持不变。
- 2026-10-27：按用户明确授权由 Codex 对已列明全部采集帧进行 AI 视觉复核，填写 v3 二十项评分和观察；评分不代表人工复核或完整功能验收。
- 2026-10-27：应用户要求重新逐图进行AI视觉复核，按v3八项任务和十二项视觉检查独立评分；原始输入、实现与全部采集证据不变。旧分、新分、逐项观察及规则快照见 catalog/score-reviews/2026-10-27-gpt-6-1-terra-xhigh-reassessment.json。
- 维护者按 v4 评分标准（40/15/15/15/15 权重与状态上限）逐帧复核全部历史及补拍截图并更新封面与评分（2026-12-15）。
<!-- archive:end -->
