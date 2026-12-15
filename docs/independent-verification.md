# 工程套件版本与独立验收

## 两个阶段

生成模型在独立的 model-test-base 克隆里只运行公开套件。保存首次产物和实际输入后，在 main 导入草稿或选取已登记的实验，用独立命令复测。主仓库的验收代码是可读的，目录分离不能保证保密，也不隔离操作系统权限。仅运行已审阅、可在本机执行的源码。

公开报告由 `npm.cmd run eval:demo -- <run-id> --write-run` 生成，只能写当前套件下的草稿。已入库的报告、HTML、截图和分数保留原样。独立验收不写入 run、不触发评分和发布，不合并到公开通过率中。

## 快速复测

在主仓库根目录使用 Node.js 22+、`npm ci` 安装的依赖和本地 Playwright Chromium。浏览器缺失时执行 `npx playwright install chromium`。每次导出使用新的空目录。以下命令在 Windows PowerShell 中显式使用 npm.cmd，避免 npm.ps1 吞掉带双横线的参数。其他系统使用 npm。

```powershell
npm.cmd run verify:demo -- ticket-ledger-api--gpt-astra-6-3-xhigh-r01 mini-sql-engine--gpt-astra-6-3-xhigh-r01 --out-dir .cache/check-01
npm.cmd run verify:demo -- circuit-lab--minimax-m4-max-r01 fantasy-map-generator--minimax-m4-max-r01 fluid-simulation--minimax-m4-max-r01 --out-dir .cache/check-02
node --test tests/acceptance.test.mjs
```

可传多个明确的 run ID，仅支持下表七个主题的 v1 正文。未传 `--out-dir` 只打印结果。用 `node scripts/acceptance/verify.mjs <run-id> --json` 获取 JSON 数组。命令成功退出为 0，有断言失败为 1，完成的报告含运行异常为 2。命令参数或环境错误可能在报告生成之前中止。每条报告记录任务、输入、被测目录或入口、公开套件及独立套件指纹、环境、逐项耗时和失败原因。文件名采用实验 ID，拒绝覆盖。目录指纹包含 run 目录内的元数据，调度器只取 workspace，浏览器取单 HTML 文本。

| 主题 | 独立验收范围 |
|---|---|
| 票务服务 | 同键并发预占与确认、确认后回放初始预占响应、非法 TTL、强制终止后跨 TTL 恢复、混合数量争抢与逐笔金额 |
| SQL 引擎 | 空结果下未知列定位、含 NULL 的 IN 与 NOT、空集聚合、连续外连接、分组排序分页 |
| 目录同步 | 同名副本保护、both 二次执行、删除与修改冲突、首次 dry-run、双侧相同修改后删除 |
| 调度器 | 新就绪任务的优先级、重试成功后汇合、超时后尚在执行的任务仍占并发名额、多依赖失败传播 |
| 电路 | 串联电阻从 100 Ω 改为 400 Ω 后由 40 mA 变为 20 mA、并联总电流和支路、断开开关、手机触摸切换预设 |
| 地图 | 重复种子 A→B→A 的导出像素一致性、升高画笔改变导出的 PNG、手机生成 |
| 流体 | 实际拖动注入和清空、暂停稳定与继续演化、非空 PNG 下载、手机暂停和清空操作 |

票务回放按任务中“相同的 holdId 与结果”检查原始响应字段，显式 null 按非正整数拒绝。强制终止发生在请求已应答后，未验证写盘中断、断电、多实例或长期负载。目录同步的冲突副本不得覆盖无关的已有文件。每个工程用例使用新的临时副本，SQL 和调度器另起限时进程。故障校准见 [替换样本](../tests/fixtures/engineering-faults.json) 和 [测试](../tests/acceptance.test.mjs)，从固定正对照复制到临时目录后注入单一缺陷，原始实验保持不变。正对照仅代表所列场景。

## 浏览器适配

以 file:// 打开默认入口，阻止联网和正式统计。桌面 1440×900，移动端 390×844，DPR 1。只通过真实控件、触摸、鼠标、可见文本、下载及画布像素检查。画面临时取样在内存中完成，不生成评分帧。SwiftShader 的像素变化不能证明物理方程正确或真实设备性能。移动端检查页面宽度和所列触控路径，不代表全部触控功能通过。

不同模型的控件命名可能不同。默认选择器和检查逻辑见 [browser.mjs](../scripts/acceptance/browser.mjs)。可用单条命令覆盖其中部分定位器，例如将下列内容保存到 `.cache/map-controls.json`。

```json
{ "canvas": "#map", "seed": "#seed", "generate": "#generate", "raise": "button:has-text(\"升高\")", "export": "#save" }
```

```powershell
npm.cmd run verify:demo -- fantasy-map-generator--gpt-astra-6-3-xhigh-r01 --profile .cache/map-controls.json
```

配置只接受既有键和选择器，不能改写期望值。控件缺失、选择器不唯一、WebGL 上下文丢失等记为异常，需先核对定位和环境。电路默认使用表格电流列、R1、R2 和 E1 或 V1 标识，完全不同的交互结构需要另加适配。地图验证同环境内导出像素，若图中含时间水印等动态内容应人工核对。流体按缩放后 RGB 平均绝对差取样，有限等待后判断变化，不能用不同 GPU 的结果比较性能。

## 版本与历史证据

公开套件按 [版本登记](../catalog/engineering-suites.json) 的最高版本执行，包含运行脚本、用例和种子工程。调度器 v1 的泄漏探针会误计框架的 3 秒看门狗，v2 通过独立计时器引用修复。历史 v1 报告可查，旧版通过率不参与当前排行榜、首页前三或矩阵领先判断。下列命令分别复现历史与当前行为。

```powershell
npm.cmd run eval:demo -- scheduler-debug-refactor--gpt-astra-6-3-xhigh-r01 --suite-version 1 --out-dir .cache/public-v1
npm.cmd run eval:demo -- scheduler-debug-refactor--gpt-astra-6-3-xhigh-r01 --out-dir .cache/public-v2
```

升级公开套件前先把原 harness 完整复制到同主题的 harness-history/vN，随后在 harness 更新版本和代码。使用 `scripts/lib.mjs` 的 `treeHash` 计算新目录指纹，向版本登记追加映射，并同步生成基线。校验会核对存档版本目录、报告所属实验、逐项定义、实测结果与摘要。不要用新版结果覆盖旧报告。

独立套件单独由 [acceptance-suite.json](../catalog/acceptance-suite.json) 登记整个 scripts/acceptance 树的版本和指纹。升级时保留旧代码和独立报告，另增版本。独立验收、校准样本、历史实现和结果均不复制到生成分支。
