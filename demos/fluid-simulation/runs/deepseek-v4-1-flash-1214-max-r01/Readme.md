# 彩色流体实验台

## 原始提示词

见 [完整原始输入](prompt.md)。共用任务正文版本：[fluid-simulation / v1](../../prompts/v1/prompt.md)。

## 运行方式

直接用浏览器打开 [index.html](index.html) 或通过任意静态服务器访问即可；无需构建、无外部资源。需要浏览器支持 WebGL 与可线性过滤的半浮点/浮点纹理渲染。

## 运行与复盘

- 模型 / 档位 / 日期：DeepSeek-V4.1-Flash-1214（用户提供模型名称） / max / 2026-12-15。
- 执行方式：当前会话直接执行；未委派子代理；未查看其他分支、远程或其他工作目录的历史实现。
- 验证结果：使用无头 Chromium 验证：WebGL2 路径 RGBA16F 初始化成功；拖拽后亮色像素与画面持续演化；暂停后多帧截图完全一致、继续后恢复演化；清空后回到背景色；改变注入力度/消散/压力迭代/分辨率实时生效并重建网格；截图触发 PNG 下载；不支持 WebGL 时显示明确错误页而非空白；390px 视口无水平溢出。
- 实现复盘：使用全屏着色器管线实现速度平流、散度、Jacobi 压力迭代、梯度投影与染料平流，速度与染料使用双缓冲纹理；分辨率变化时保留染料并把旧 FBO/纹理全部 `delete`，页面隐藏时释放全部 GPU 资源。生成后未进行人工修改。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`fluid-simulation--deepseek-v4-1-flash-1214-max-r01`
- 模型：DeepSeek-V4.1-Flash-1214；推理档位：max
- 类型：single-html；预览：static；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=fluid-simulation)
- 输入记录：完整记录用户请求与 demos/fluid-simulation/prompts/v1/prompt.md 任务正文原文；模型名称 DeepSeek-V4.1-Flash-1214 与 max 档位由用户提供。
- 工具：Claude Code v2.1.346。当前会话直接执行；模型名称 DeepSeek-V4.1-Flash-1214 与 max 档位由用户指定；未委派子代理，未查看其他分支、远程或其他工作目录的历史实现。运行环境：Windows 11、Node.js v22.16.0。 归档来源：F:\dev\ai-coding-demo-test（experiment/deepseek-v4-1-flash-1214-max，基于 cccaa39a）；供应商、工具版本、费用、Token 与批次耗时由用户提供。
- 运行方式：浏览器直接打开本目录入口；CDN/外部素材需要联网。
- 费用记录：Deepseek 批次合计 3.88 CNY（10 个案例；原始消耗 23.1 M token，换算比例未记录；批次 deepseek-v4-1-flash-1214-max-claude-code-2026-12-15；未记录单案例费用）
- [彩色流体实验台](../../../../demos/fluid-simulation/runs/deepseek-v4-1-flash-1214-max-r01/index.html)

### 部署适配记录

- 维护者为 index.html 接入公共访问统计引用。
- 维护者补采桌面、手机及交互状态截图，逐图复核并写入 v3 评分。
- 维护者按 v4 评分标准（40/15/15/15/15 权重与状态上限）逐帧复核全部历史及补拍截图并更新封面与评分（2026-12-15）。
<!-- archive:end -->
