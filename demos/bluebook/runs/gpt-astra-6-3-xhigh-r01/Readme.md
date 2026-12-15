# 小蓝书 · 瀑布流社区

[批量请求与本题输入](prompt.md) · v2

模型名 gpt-astra-6.3 与档位 xhigh 由用户指定，未独立核验。Windows / Node.js 22.16.0，同一会话直接执行，未委派子代理。基线 cccaa39a。

## 运行

在当前实验目录运行以下命令。

```sh
npm ci && npm run dev
```

在仓库根目录执行 `npm run build:demo -- bluebook--gpt-astra-6-3-xhigh-r01` 可重建静态预览。按图片高宽比估算列高，每次分配至较短列。20 条首屏后通过交叉观察器追加。可搜索、筛选、下拉刷新、点开详情、点赞及选择照片发布。

## 复盘与边界

使用本地模拟数据，刷新浏览器后新笔记和点赞清空。图片及头像来自 [Unsplash 清单](photos.md)。首次构建缺少 prop-types，已显式补齐依赖并重新构建。

在 Playwright Chromium 的 390 × 844 触摸视口检查HTTP 构建预览，未见页面横向溢出。已验证首屏 20 条，搜索、点赞、详情、滚动加载 40 条。未覆盖真机和其他浏览器。

## 源工作区浏览器验收

Windows / Playwright Chromium / SwiftShader / 390 × 844 触摸视口。

- HTTP 构建预览无页面横向溢出（源工作区记录：通过）
- 首屏 20 条，搜索、点赞、详情、滚动加载 40 条（源工作区记录：通过）

未覆盖真机、其他浏览器及持续性能测试。

<!-- archive:start -->
## 当前归档信息（自动生成）

- 实验 ID：`bluebook--gpt-astra-6-3-xhigh-r01`
- 模型：GPT-6.3 Astra；推理档位：xhigh
- 类型：app；预览：build；网络：offline
- [完整原始输入快照](prompt.md) · [主题与其他版本](../../../../topic.html?id=bluebook)
- 输入记录：首段为用户批量指令，空行后为本次从仓库读取的任务原文。共用会话上下文与工具输出未逐条存档。
- 工具：Codex v0.177.3。模型名 gpt-astra-6.3 与档位 xhigh 由用户指定，未独立核验。Windows / Node.js 22.16.0，同一会话直接执行，未委派子代理。基线 cccaa39a。 归档来源：experiment/gpt-astra-6-3-xhigh 的 5c9e85a0；供应商、工具版本与批次用量由用户提供。
- 运行方式：在本目录 npm ci 后 npm run dev；Pages 使用根目录 previews 中已提交的构建产物。
- 费用记录：OpenAI 批次合计 金额未记录（10 个案例；原始消耗 9.49 M token，换算比例未记录；批次 gpt-astra-6-3-xhigh-codex-2026-12-12；未记录单案例费用）
- [发现](../../../../previews/bluebook/gpt-astra-6-3-xhigh-r01/index.html)

### 部署适配记录

- 首次预览构建有未解析的 prop-types 引用。保留首次构建复现后，显式添加依赖并重建。
- 维护者为已登记网页入口接入公共访问统计。使用原 lockfile 重建 Pages 预览。
- 维护者补采实际桌面、手机及相关操作状态，逐图复核并记录 v3 截图评分。
- 维护者按 v4 评分标准（40/15/15/15/15 权重与状态上限）逐帧复核全部历史及补拍截图并更新封面与评分（2026-12-15）。
<!-- archive:end -->
