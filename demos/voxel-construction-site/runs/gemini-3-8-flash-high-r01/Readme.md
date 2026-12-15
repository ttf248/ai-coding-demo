# 体素微缩建筑工地沙盘

## 原始提示词

见 [完整原始输入](prompt.md)。

## 运行与复盘

单文件网页实现，入口为 [index.html](index.html)。通过静态 HTTP 托管或浏览器直接打开。

核心实现：
1. **实木桌面与微缩沙盘载体**：构建深色实木桌面、蓝图图纸散落、钢卷尺、安全帽与金属水平仪等桌面微缩静物。
2. **作业机械与运动管线**：
   - 塔吊回转大臂并实时收放吊运缆绳料斗；
   - 体素挖掘机摆动底盘与挖斗往复挖掘；
   - 渣土卡车沿道路闭环行驶并承载土方；
   - 脚手架与大量体素工人采用 `InstancedMesh` 实例化批渲染保障 60FPS。
3. **环境系统与交互体系**：
   - 四套昼夜循环（黎明、正午、黄昏、午夜）配合工地夜间探照灯；
   - 空格键随时触发暴雨模拟，包含雨滴粒子与地面潮湿高光反射；
   - 支持双沙盘一键切换（地表基坑大楼 vs 地下盾构与隧道工程）。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`voxel-construction-site--gemini-3-8-flash-high-r01`
- 模型：Gemini 3.8 Flash；推理档位：high
- 类型：single-html；预览：static；网络：required
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=voxel-construction-site)
- 输入记录：使用当前模型执行 v1 任务正文。
- 工具：Copilot SDK in VS Code。当前会话直接执行生成与验证。
- 运行方式：浏览器直接打开本目录入口；CDN/外部素材需要联网。
- 费用记录：GitHub Copilot 批次合计 $2.37 USD（11 个案例；原始消耗 414 GitHub Copilot credits，换算比例 40 USD / 7000 GitHub Copilot credits；批次 github-copilot-gemini-3-8-flash-high-2026-10-09；未记录单案例费用）
- [体素工地沙盘](../../../../demos/voxel-construction-site/runs/gemini-3-8-flash-high-r01/index.html)

### 部署适配记录

- 来源：模型测试分支 `experiment/gemini-3.8-flash`，提交 `7fea10d`。迁入时原始输入与实现未改写；迁入后通过本地 HTTP 打开入口并补拍实际运行截图 `screenshot.png`。
- 维护者于 2026-10-22 按 v3 对本轮桌面、手机及补充状态逐图重评并绑定 captures 证据；旧截图和 v2 评分见 catalog/score-reviews/2026-10-21-v3-source.json。未重跑模型或改写实验源码，截图不证明完整功能、算法、手势或性能。
- 维护者按 v4 评分标准（40/15/15/15/15 权重与状态上限）逐帧复核全部历史及补拍截图并更新封面与评分（2026-12-15）。
<!-- archive:end -->
