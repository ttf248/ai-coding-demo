# 体素微缩建筑工地

[批量请求与本题输入](prompt.md) · v1

模型名 gpt-astra-6.3 与档位 xhigh 由用户指定，未独立核验。Windows / Node.js 22.16.0，同一会话直接执行，未委派子代理。基线 cccaa39a。

## 运行

可直接打开 [index.html](index.html)，也可使用仓库静态服务器。

拖动环视、滚轮缩放，桌面三个旋钮从左到右控制速度、昼夜和尘土。空格切换暴雨。选择桥梁工程替换高层施工区。批量实例绘制静态和活动方块，挖臂用两段逆运动学，车辆按时间窗接土和卸料。

## 复盘与边界

依照原文指定的 Three.js r160 CDN 加载引擎，模型与特效均由代码生成。机械按各自轨迹和范围约束，未逐帧证明任意姿态无穿插。雨天使用湿地高光近似反射，未验证稳定 60 FPS。

在 Playwright Chromium 的 390 × 844 触摸视口检查file:// 直接打开和 HTTP 静态预览，未见页面横向溢出。已验证渲染、双场景、空格切换暴雨和速度切换。未覆盖真机和其他浏览器。

## 源工作区浏览器验收

Windows / Playwright Chromium / SwiftShader / 390 × 844 触摸视口。

- file:// 直接打开和 HTTP 静态预览无页面横向溢出（源工作区记录：通过）
- 渲染、双场景、空格切换暴雨和速度切换（源工作区记录：通过）

未覆盖真机、其他浏览器及持续性能测试。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`voxel-construction-site--gpt-astra-6-3-xhigh-r01`
- 模型：GPT-6.3 Astra；推理档位：xhigh
- 类型：single-html；预览：static；网络：required
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=voxel-construction-site)
- 输入记录：首段为用户批量指令，空行后为本次从仓库读取的任务原文。共用会话上下文与工具输出未逐条存档。
- 工具：Codex v0.177.3。模型名 gpt-astra-6.3 与档位 xhigh 由用户指定，未独立核验。Windows / Node.js 22.16.0，同一会话直接执行，未委派子代理。基线 cccaa39a。 归档来源：experiment/gpt-astra-6-3-xhigh 的 5c9e85a0；供应商、工具版本与批次用量由用户提供。
- 运行方式：浏览器直接打开本目录入口；CDN/外部素材需要联网。
- 费用记录：OpenAI 批次合计 金额未记录（10 个案例；原始消耗 9.49 M token，换算比例未记录；批次 gpt-astra-6-3-xhigh-codex-2026-12-12；未记录单案例费用）
- [主页面](../../../../demos/voxel-construction-site/runs/gpt-astra-6-3-xhigh-r01/index.html)

### 部署适配记录

- 预览后收窄起重臂回转范围，调整挖斗、推板和搅拌筒间距，并添加铲斗装土与下落过程。
- 维护者为已登记网页入口接入公共访问统计。
- 维护者补采实际桌面、手机及相关操作状态，逐图复核并记录 v3 截图评分。
<!-- archive:end -->
