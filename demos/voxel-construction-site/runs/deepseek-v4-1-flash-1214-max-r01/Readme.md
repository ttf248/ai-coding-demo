# 体素微缩建筑工地

## 原始提示词

见 [完整原始输入](prompt.md)。共用任务正文版本：[voxel-construction-site / v1](../../prompts/v1/prompt.md)。

## 运行方式

直接用浏览器打开 [index.html](index.html) 或通过静态服务器访问；页面通过 CDN 加载 Three.js r160，需要网络连接，其余几何体、材质与 Canvas 贴图全部由代码生成。

## 运行与复盘

- 模型 / 档位 / 日期：DeepSeek-V4.1-Flash-1214（用户提供模型名称） / max / 2026-12-15。
- 执行方式：当前会话直接执行；未委派子代理；未查看其他分支、远程或其他工作目录的历史实现。
- 验证结果：使用无头 Chromium 验证：Three.js r160 模块加载成功且无控制台错误；全景/主工地/新场景视角切换正常；点击桌面前方实体旋钮可通过射线检测同步修改设备速度与昼夜循环状态；空格与按钮均可切换暴雨状态、雨滴粒子与地面湿润、灯光增强可见；夜间板房窗户与灯光发光；390px 视口无页面水平溢出。
- 实现复盘：主工地包含基坑（真实下凹地面）、两台挖掘机、两台塔吊、两辆循环渣土车（装载/卸料与车斗倾翻）、混凝土搅拌车、装载机、钢筋棚、材料堆场、在建高层框架与脚手架、板房办公区、渣土堆、围挡大门与警示标识；新场景为同桌面上的滨水灯塔码头沙盘。围挡、脚手架、钢筋、砖堆、砂石、渣土、工人部件等使用 InstancedMesh；尘土、雨滴、灯光光晕使用自定义 GLSL Shader。设备与镜头运动均限定在沙盘与桌面边界内。生成后未进行人工修改。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`voxel-construction-site--deepseek-v4-1-flash-1214-max-r01`
- 模型：DeepSeek-V4.1-Flash-1214；推理档位：max
- 类型：single-html；预览：static；网络：required
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=voxel-construction-site)
- 输入记录：完整记录用户请求与 demos/voxel-construction-site/prompts/v1/prompt.md 任务正文原文；模型名称 DeepSeek-V4.1-Flash-1214 与 max 档位由用户提供。
- 工具：Claude Code v2.1.346。当前会话直接执行；模型名称 DeepSeek-V4.1-Flash-1214 与 max 档位由用户指定；未委派子代理，未查看其他分支、远程或其他工作目录的历史实现。运行环境：Windows 11、Node.js v22.16.0。 归档来源：F:\dev\ai-coding-demo-test（experiment/deepseek-v4-1-flash-1214-max，基于 cccaa39a）；供应商、工具版本、费用、Token 与批次耗时由用户提供。
- 运行方式：浏览器直接打开本目录入口；CDN/外部素材需要联网。
- 费用记录：Deepseek 批次合计 3.88 CNY（10 个案例；原始消耗 23.1 M token，换算比例未记录；批次 deepseek-v4-1-flash-1214-max-claude-code-2026-12-15；未记录单案例费用）
- [体素微缩建筑工地](../../../../demos/voxel-construction-site/runs/deepseek-v4-1-flash-1214-max-r01/index.html)

### 部署适配记录

- 维护者为 index.html 接入公共访问统计引用。
- 维护者补采桌面、手机及交互状态截图，逐图复核并写入 v3 评分。
- 维护者按 v4 评分标准（40/15/15/15/15 权重与状态上限）逐帧复核全部历史及补拍截图并更新封面与评分（2026-12-15）。
<!-- archive:end -->
