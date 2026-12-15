# 彩色流体实验台

[批量请求与本题输入](prompt.md) · v1

模型名 gpt-astra-6.3 与档位 xhigh 由用户指定，未独立核验。Windows / Node.js 22.16.0，同一会话直接执行，未委派子代理。基线 cccaa39a。

## 运行

可直接打开 [index.html](index.html)，也可使用仓库静态服务器。

拖动注入染料和速度，选择色块或自定义颜色，用参数控制衰减和 Jacobi 迭代次数。半浮点双缓冲依次执行平流、涡量增强、散度、泊松压力迭代与投影。截图只导出画布。

## 复盘与边界

要求 WebGL 2 和 EXT_color_buffer_float。改变分辨率会释放纹理和帧缓冲并重新播种。模拟用于可视化，未校准物理单位。

在 Playwright Chromium 的 390 × 844 触摸视口检查file:// 直接打开和 HTTP 静态预览，未见页面横向溢出。已验证拖动、暂停、清空、分辨率、重置、PNG 下载、无 WebGL 提示。未覆盖真机和其他浏览器。

## 源工作区浏览器验收

Windows / Playwright Chromium / SwiftShader / 390 × 844 触摸视口。

- file:// 直接打开和 HTTP 静态预览无页面横向溢出（源工作区记录：通过）
- 拖动、暂停、清空、分辨率、重置、PNG 下载、无 WebGL 提示（源工作区记录：通过）

未覆盖真机、其他浏览器及持续性能测试。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`fluid-simulation--gpt-astra-6-3-xhigh-r01`
- 模型：GPT-6.3 Astra；推理档位：xhigh
- 类型：single-html；预览：static；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=fluid-simulation)
- 输入记录：首段为用户批量指令，空行后为本次从仓库读取的任务原文。共用会话上下文与工具输出未逐条存档。
- 工具：Codex v0.177.3。模型名 gpt-astra-6.3 与档位 xhigh 由用户指定，未独立核验。Windows / Node.js 22.16.0，同一会话直接执行，未委派子代理。基线 cccaa39a。 归档来源：experiment/gpt-astra-6-3-xhigh 的 5c9e85a0；供应商、工具版本与批次用量由用户提供。
- 运行方式：浏览器直接打开本目录入口；CDN/外部素材需要联网。
- 费用记录：OpenAI 批次合计 金额未记录（10 个案例；原始消耗 9.49 M token，换算比例未记录；批次 gpt-astra-6-3-xhigh-codex-2026-12-12；未记录单案例费用）
- [主页面](../../../../demos/fluid-simulation/runs/gpt-astra-6-3-xhigh-r01/index.html)

### 部署适配记录

- 维护者为已登记网页入口接入公共访问统计。
- 维护者补采实际桌面、手机及相关操作状态，逐图复核并记录 v3 截图评分。
- 维护者按 v4 评分标准（40/15/15/15/15 权重与状态上限）逐帧复核全部历史及补拍截图并更新封面与评分（2026-12-15）。
<!-- archive:end -->
