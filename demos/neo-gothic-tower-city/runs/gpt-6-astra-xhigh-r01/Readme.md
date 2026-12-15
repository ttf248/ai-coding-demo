# 新哥特式塔楼城市 · GPT 6 Astra xhigh

## 原始输入与执行条件

见 [完整输入快照](prompt.md)。任务正文采用 v1。用户指定模型 gpt-6-astra、档位 xhigh；在当前会话直接执行，没有委派子代理。11 个活跃案例共享会话上下文，不能视为隔离的独立同题测评。

## 运行

联网直接打开 index.html。拖动旋转、滚轮缩放；切换街巷模式后使用 WASD 或触摸方向键。

## 实现与复盘

Three.js r160 CDN；尺度为米，幻想城市以建筑比例构造，并非特定真实城市的测绘模型。包括程序化尖塔、窗格、尖拱、飞扶壁、海浪着色器与火焰粒子；街巷按建筑包围盒限制移动。

## 验证

已完成 HTTP、390px 无水平溢出及页面脚本检查；案例功能检查与实际数值见[本轮总报告](../../../../docs/model-tests/2026-10-08-gpt-6-astra-xhigh/Readme.md)和[验收结果](../../../../docs/model-tests/2026-10-08-gpt-6-astra-xhigh/verification.json)。首次代码保存在[首次产物 ZIP](../../../../docs/model-tests/2026-10-08-gpt-6-astra-xhigh/first-output/neo-gothic-tower-city.zip)，首次定稿前的修正见 run.json 的 changes。

## API 参考

[Three.js 官方文档](https://threejs.org/docs/)。仅查询库文档，没有读取历史实验实现。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`neo-gothic-tower-city--gpt-6-astra-xhigh-r01`
- 模型：GPT-6 Astra；推理档位：xhigh
- 类型：single-html；预览：static；网络：required
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=neo-gothic-tower-city)
- 输入记录：保留用户本轮原文、仓库规则快照及所选任务原文。当前会话顺序完成全部活跃主题，共享上下文；系统/开发者消息和全部工具输出未复制，不能视为独立同输入测评。
- 工具：Codex。Windows / PowerShell；用户指定模型 gpt-6-astra、档位 xhigh；按用户要求沿用当前会话和当前基线目录。单代理直接执行；未读取其他分支、远程或工作目录的历史实现。版本选择：数字最大的可用版本。
- 运行方式：浏览器直接打开本目录入口；CDN/外部素材需要联网。
- 费用记录：OpenAI · ChatGPT Plus 订阅；单案例货币金额未记录。据用户说明，OpenAI 模型通过 ChatGPT Plus 订阅测试；全部案例完成后，五小时额度未耗尽。未提供单案例费用金额。
- [主页面](../../../../demos/neo-gothic-tower-city/runs/gpt-6-astra-xhigh-r01/index.html)

### 部署适配记录

- 本轮从空白基线首次实现；没有人工修改。
- 首次定稿前检查：状态文本使用独立时间间隔更新，避免低帧率时长期保留初始化字样。 首次文件保存在 docs/model-tests/2026-10-08-gpt-6-astra-xhigh/first-output/neo-gothic-tower-city.zip；无新增用户提示或人工修改。
- 维护者于 2026-10-22 按 v3 对本轮桌面、手机及补充状态逐图重评并绑定 captures 证据；旧截图和 v2 评分见 catalog/score-reviews/2026-10-21-v3-source.json。未重跑模型或改写实验源码，截图不证明完整功能、算法、手势或性能。
- 维护者按 v4 评分标准（40/15/15/15/15 权重与状态上限）逐帧复核全部历史及补拍截图并更新封面与评分（2026-12-15）。
<!-- archive:end -->
