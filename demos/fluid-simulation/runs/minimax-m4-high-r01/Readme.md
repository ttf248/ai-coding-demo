# 彩色流体实验台 · MiniMax-M4 high

## 原始提示词

见 [完整原始输入](prompt.md)（与主题任务正文 `prompts/v1` 原文一致）。

## 批量指令

> 所有的案例 demo 全部都做一遍，模型名称 MiniMax-M4 档位 high， 用当前会话就好了，模型名称我已经告诉你。

本轮按 `npm run topics:active` 列出的参与主题逐个执行；未委派子代理。

## 运行方式

直接用浏览器打开 `index.html`（file:// 或 HTTP 静态托管均可），无外部依赖。需要 WebGL 与可渲染的半浮点纹理。

## 实现要点

- **求解流程**（每帧）：速度平流 → 旋度与涡度约束 → 散度 → Jacobi 压力迭代（上一帧压力乘 0.8 作初值）→ 速度投影 → 染料平流。速度场与压力场在“模拟分辨率”网格上求解，染料场使用 2 倍分辨率（上限 1024）。
- **格式兼容**：优先 WebGL2（`RGBA16F` + `EXT_color_buffer_float`），回退 WebGL1（`OES_texture_half_float` / `OES_texture_float`）。所有采样使用着色器内手写双线性插值，不依赖浮点纹理线性过滤扩展；创建帧缓冲后用 `checkFramebufferStatus` 验证确实可渲染。
- **交互**：鼠标或手指拖动时在指针位置注入染料和与拖动方向成正比的动量；注入速度按模拟网格尺寸归一化，切换分辨率后屏幕空间速度保持一致。
- **控件**：染料颜色（取色器、预设色板、自动换色）、注入力度、染料消散、压力迭代次数、涡度约束、模拟分辨率（64 / 128 / 256 / 512）、暂停 / 继续、清空、重置参数、PNG 截图。所有控件即时生效。
- **资源管理**：切换分辨率或窗口长宽比改变导致网格尺寸变化时，先删除旧纹理与帧缓冲再重建；设备像素比上限为 2。
- **异常处理**：不支持 WebGL 或所需纹理格式时显示明确提示并禁用控件，不出现空白页；上下文丢失时显示提示并等待恢复，恢复后重建全部 GPU 资源。
- **截图**：在同一任务内渲染后立即 `toBlob`，无需 `preserveDrawingBuffer`。

## 验证记录

使用 Playwright（headless Chromium + SwiftShader，file://）执行 15 项检查，全部通过：

- 画布有染料且随时间演化；向右拖动后染料质心向右移动。
- 暂停后画面哈希不再变化，继续后恢复演化；清空后染料总量为 0。
- 染料消散参数从 0 调到 4 后，相同注入的染料保留比例明显下降。
- 切换模拟分辨率后网格尺寸更新；重置参数恢复默认值；截图触发 PNG 下载。
- 改变窗口尺寸后模拟网格与画布长宽比保持一致；390px 视口无水平溢出。
- 屏蔽 WebGL 上下文创建时页面显示“不支持 WebGL”提示；无页面错误。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`fluid-simulation--minimax-m4-high-r01`
- 模型：MiniMax-M4；推理档位：high
- 类型：single-html；预览：static；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=fluid-simulation)
- 输入记录：prompt.md 为 demos/fluid-simulation/prompts/v1/prompt.md 任务正文原文，未改写；本轮由批量指令触发，任务正文从主题 prompts 目录读取后原样执行。 批量指令原文保存在 Readme.md；同一会话中的其他上下文和工具往返未在本条输入文件留存。
- 工具：Claude Code v2.1.329。模型 MiniMax-M4（用户指定名称），档位 high；在 model-test-base 基线的当前会话中直接执行，未委派子代理。批量指令原文记录在 Readme.md。 来源为 model-test-base 工作区中基于 cccaa39a 的未提交实验；工具版本与接入供应商据用户提供。
- 运行方式：浏览器直接打开本目录入口；CDN/外部素材需要联网。
- 费用记录：MiniMax 批次合计 金额未记录（10 个案例；原始消耗 33 M token，换算比例未记录；批次 minimax-m4-high-claude-code-2026-12-04；未记录单案例费用）
- [主页面](../../../../demos/fluid-simulation/runs/minimax-m4-high-r01/index.html)

### 部署适配记录

- 维护者为已登记的 HTML 入口接入公共统计。
- 维护者实拍桌面、390px 与任务相关的补充状态，Codex 按现行 v3 规则逐帧视觉复核。
<!-- archive:end -->
