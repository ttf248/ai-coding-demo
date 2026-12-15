# 彩色流体实验台

## 原始提示词

见 [完整原始输入](prompt.md)。

## 运行与复盘

**入口**：[index.html](index.html)。单文件、纯离线，无 CDN 与构建步骤；需要浏览器支持 WebGL（优先 WebGL2 `RGBA16F`，回退 WebGL1 半浮点纹理扩展）。

**运行方式**：鼠标/触摸拖动注入染料与速度；可调节分辨率、耗散、涡量等参数；支持暂停、清空、重置与截图导出。

**实现要点**：FBO 双缓冲 + 一组片元着色器完成 clear、splat、advection、curl、vorticity、divergence、Jacobi pressure、gradient subtract、display；每帧按旋度→涡量→散度→压力迭代→梯度扣除→平流顺序推进；清空所有 FBO 使用 `gl.clear` 而非着色器采样，避免同时读写同一纹理的 feedback loop；uniform 查询用 Proxy 兜底，被编译器优化掉的 uniform 返回 `null` 不会触发 `gl.uniform*` 报错；初始化顺序固定为建程序→改尺寸→建 FBO→清空；页面卸载时释放 GPU 资源。

**验证记录**：内联脚本语法检查通过；确认产物中不残留对同一纹理的采样-渲染环路；WebGL 不可用时页面给出明确提示而非白屏。

**已知限制**：半浮点纹理不可用的设备会降级或停用；模拟分辨率受设备上限约束；数值格式为标准 Navier-Stokes 简化版，非物理精确解。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`fluid-simulation--hy4-default-r01`
- 模型：Hy4；推理档位：default
- 类型：single-html；预览：static；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=fluid-simulation)
- 输入记录：完整原始输入取自该主题 prompts 对应版本的任务正文原文，逐字复用；未追加归档要求、系统提示词或额外上下文，输入指纹与共用任务正文一致。 迁移核对：源目录仅保存任务正文快照，未保存发起批量测试的完整指令和会话上下文；不能确认完整输入与其他实验一致。
- 工具：WorkBuddy。用户指定模型名称 Hy4、档位 default，并明确要求使用当前会话直接执行、不委派子代理；本轮在 model-test-base 基线的当前工作区完成，未创建独立克隆。执行日期 2026-11-06。批量范围由 npm run topics:active 取得，testingStatus 为 archived 的 stock-watching 未参与；bluebook 按默认规则使用版本号最大的提示词 v2，其余主题使用 v1。
- 运行方式：浏览器直接打开本目录入口；CDN/外部素材需要联网。
- 费用记录：tencent 批次合计 0（11 个案例；批次 hy4-default-workbuddy-2026-11-06；未记录单案例费用）
- [彩色流体实验台](../../../../demos/fluid-simulation/runs/hy4-default-r01/index.html)

### 部署适配记录

- 按原文实现单文件离线页面，shader 与全部纹理资源由代码生成。
- 优先 WebGL2 + RGBA16F，回退 WebGL1 半浮点纹理；不支持所需纹理格式时显示明确提示而非空白页，重建 FBO 时释放旧 GPU 资源。
- 2026-11-06：从 F:/dev/ai-coding-demo-test 的 model-test-base 工作区未提交结果迁入，源基准提交 452ac588702d3bde24f048fcf47cc5ffa7abb602；保留 prompt.md 原始字节和模型源码，仅为入口添加公共统计引用。
- 2026-11-06：维护者补采真实桌面、手机及相关操作证据，按现行 v3 逐图完成 AI 视觉复核；评分仅评价可见证据，不代表完整功能或性能验收。
- 维护者按 v4 评分标准（40/15/15/15/15 权重与状态上限）逐帧复核全部历史及补拍截图并更新封面与评分（2026-12-15）。
<!-- archive:end -->

## 2026-11-06 迁移复核

来源：`F:/dev/ai-coding-demo-test` 的 `model-test-base` 工作区未提交产物，源基准提交 `452ac588702d3bde24f048fcf47cc5ffa7abb602`。上方实现说明和验证记录沿用源文件，仅代表源测试记录；本次额外验收以此节与 run.json 的证据为准。原始 prompt.md 保持字节不变，完整批量指令和会话上下文未保存，输入完整性记为 partial。

用户提供：Hy4 / default，供应商 tencent，工具 WorkBuddy，整批11例免费、耗时50m 56s；不分摊到单例。

本次已检查 HTTP、Pages 子路径、对比页 iframe、原始输入与截图链接、390px 视口；静态入口额外检查 file://。公共统计引用由维护者补加，测试拦截正式统计。

截图采用现行 v3 规则进行AI逐图视觉复核，主体证据不足，不计数值分。

- 证据不足，不给数值分；没有明确核心环境阻塞提示，不能据空画布判断环境失败。
- 保留两次拖动坐标协议错误的采集清单，以及最终正确鼠标拖动的D3D11证据。
- 390px下页面实测宽585px，保留模型原始布局缺陷，不为入库改写产物。
- 由Codex完成AI逐图视觉复核；输入仅保存任务正文，非完整会话上下文，评分不代表完整功能验收。
