(async function () {
  "use strict";
  const data = window.ARCHIVE,
    U = window.ArchiveUI,
    R = window.ArchiveTopicRecords,
    e = U.escape;
  const root = document.getElementById("topic-content");
  const params = new URLSearchParams(location.search);
  const topic = data.topics.find((t) => t.id === params.get("id"));
  if (!topic) {
    root.innerHTML =
      '<h1>未找到这个主题</h1><p>目录已经更新，请返回首页重新选择。</p><a class="button" href="index.html">返回实验目录</a>';
    return;
  }
  try {
    await U.ensureDetails(
      data,
      data.runs.filter((run) => run.topicId === topic.id),
    );
  } catch (error) {
    root.innerHTML =
      "<h1>主题资料暂时无法加载</h1><p>" +
      e(error.message) +
      '</p><button onclick="location.reload()">重试</button><a href="index.html">返回目录</a>';
    return;
  }
  document.title = topic.title + " · AI Coding Demo";
  document
    .querySelector('meta[name="description"]')
    ?.setAttribute("content", topic.description);
  const runs = U.filterRuns(data, {}).filter((r) => r.topicId === topic.id);
  const prompts = data.prompts.filter((p) => p.topicId === topic.id);
  const models = data.models
    .filter((m) => runs.some((r) => r.modelId === m.id))
    .sort(U.compareModels);
  function billingSummary(run) {
    const billing = run.billing;
    if (!billing) return "费用未记录";
    const plan = billing.plan ? `${billing.plan} · ` : "";
    if (billing.type === "batch") {
      const amount =
        billing.amount == null
          ? "金额未记录"
          : billing.unit === "USD"
            ? `$${Number(billing.amount).toFixed(2)} USD`
            : `${billing.amount} ${billing.unit}`;
      const source =
        billing.sourceAmount != null
          ? `；原始消耗 ${billing.sourceAmount} ${billing.sourceUnit}`
          : "";
      return `批次总额：${amount}（${billing.caseCount == null ? "案例数未记录" : billing.caseCount + " 个案例"}${source}）`;
    }
    if (billing.type === "subscription")
      return `${plan}订阅额度（单案例金额未记录）`;
    if (billing.amount === 0) return `${plan}免费`;
    if (billing.amount != null) {
      const amount =
        billing.unit === "USD"
          ? `$${Number(billing.amount).toFixed(2)} USD`
          : `${billing.amount} ${billing.unit || ""}`.trim();
      return `${plan}单次费用：${amount}`;
    }
    return `${plan}费用口径未记录`;
  }
  function billingMarkup(run) {
    const note = run.billing?.note || "";
    const billing = run.billing;
    const provider = billing?.provider || "供应商未记录";
    return (
      '<details class="billing-summary"><summary>' +
      e(compactBilling(run)) +
      "</summary><p>" +
      e(billingSummary(run)) +
      "<br>" +
      e(R.durationSummary(run)) +
      "<br>模型厂商：" +
      e(U.modelProvider(data, run)) +
      "；接入/付费供应商：" +
      e(provider) +
      "。" +
      (note ? "<br>" + e(note) : "") +
      "</p></details>"
    );
  }
  function executionContext(run, mobile = false) {
    return `<details class="run-context"><summary>${mobile ? "费用与执行条件" : "执行条件"}</summary><dl>
      ${mobile ? `<dt>费用记录</dt><dd class="topic-run-billing" id="billing-${e(run.id)}">${billingMarkup(run)}${run.billing?.plan ? `<small class="topic-run-plan">${e(run.billing.plan)}</small>` : ""}</dd><dt>执行耗时</dt><dd class="topic-run-duration">${durationMarkup(run)}</dd>` : ""}
      <dt>模型厂商</dt><dd class="topic-run-model-maker">${e(U.modelProvider(data, run))}</dd>
      <dt>接入/付费供应商</dt><dd class="topic-run-provider">${e(run.billing?.provider || "未记录")}</dd>
      <dt>运行工具</dt><dd class="topic-run-tool">${e(toolLabel(run))}</dd>
      <dt>执行模式</dt><dd>${e(U.executionModeText(run))}</dd>
    </dl></details>`;
  }
  function compactBilling(run) {
    const b = run.billing;
    if (!b) return "费用未记录";
    if (b.type === "subscription") return "订阅额度";
    const amount =
      b.amount == null
        ? "金额未记录"
        : b.unit === "USD"
          ? "$" + Number(b.amount).toFixed(2)
          : `${b.amount} ${b.unit || ""}`.trim();
    if (b.type === "batch")
      return `批次总额 ${amount} · ${b.caseCount == null ? "案例数未记录" : b.caseCount + " 案例"}`;
    if (b.amount === 0) return "免费";
    return b.amount == null ? "费用未记录" : "单次 " + amount;
  }
  function toolLabel(run) {
    return R.toolLabel(data, run);
  }
  function durationMarkup(run) {
    const duration = run.billing?.duration;
    if (!duration) return '<span class="missing-record">耗时未记录</span>';
    const batch = run.billing.type === "batch";
    return (
      '<strong title="' +
      e(R.durationSummary(run)) +
      '">' +
      e(duration.text) +
      "</strong><small>" +
      (batch
        ? "批次耗时 · " +
          (run.billing.caseCount == null
            ? "案例数未记录"
            : run.billing.caseCount + " 案例")
        : "单次耗时") +
      "</small>"
    );
  }
  function previewActionLabel(run, compact = false) {
    if (run.preview.kind === "external") return "外部预览 ↗";
    if (run.preview.kind === "report") return "验证报告 ↗";
    return compact ? "▶ 实时" : "实时预览 ↗";
  }

  const B = window.ArchiveTopicBoard,
    S = window.ArchiveTopicState,
    D = window.ArchiveTopicDrawer;
  const $ = (id) => document.getElementById(id);
  const providers = [...new Set(models.map((m) => m.provider || "unknown"))];
  const efforts = [...new Set(runs.map((r) => r.effort))].sort(
    U.compareEfforts,
  );
  const ctx = {
    topic,
    prompts,
    runs,
    models,
    efforts,
    providers,
    defaultPromptId: B.defaultPromptId(data, topic, runs),
  };
  const parse = () => S.parseTopicState(location.search, location.hash, ctx);
  let state = parse(),
    compactLedger = false,
    results = [],
    generation = 0,
    searchTimer;
  const allRows = (result) => [
    ...result.ranked,
    ...result.unrated,
    ...result.uncovered,
  ];
  const sortText = (id = state.sort) =>
    ({
      score:
        topic.evaluationTrack === "engineering"
          ? "工程通过率（同版本内）"
          : "评分（同版本内）",
      model: "模型代际·能力·发布日期",
      recent: "实验日期从新到旧",
    })[id];
  const policyText = () =>
    ({ best: "最佳", latest: "最新一次", effort: "档位：" + state.effort })[
      state.pick
    ];
  const mobileFilters = matchMedia("(max-width: 700px)");
  const narrow = matchMedia("(max-width: 699px)");
  const versions = [...prompts].sort((a, b) =>
    b.id.localeCompare(a.id, "en", { numeric: true }),
  );
  const choices = [
    ...versions.map((p) => [
      p.id,
      `${p.id} · ${runs.filter((r) => r.promptId === p.id).length}`,
    ]),
    ["all", "全部版本"],
  ];
  const options = (items) =>
    items
      .map(([id, label]) => `<option value="${e(id)}">${e(label)}</option>`)
      .join("");
  const segments = (name, items) =>
    items
      .map(
        ([id, label]) => `<button data-${name}="${e(id)}">${e(label)}</button>`,
      )
      .join("");
  const sortControl = `<select id="topic-sort" aria-label="排序">${options(["score", "model", "recent"].map((id) => [id, sortText(id)]))}</select>`;
  const canSwitch = versions.length > 1 && runs.length;
  root.innerHTML = `<div class="page-heading"><button data-read-task>阅读任务正文</button><div class="breadcrumb"><span class="sr-only">实验主题</span><a href="index.html#projects">案例</a> / ${e(topic.title)}</div>
<h1>${e(topic.title)}</h1><div id="topic-context-title"></div><div id="topic-archive"></div></div>
<div class="topic-toolbar"><strong class="sticky-title">${e(topic.title)}</strong>
${canSwitch ? `<div class="segments version-options" ${versions.length > 4 ? "hidden" : ""}>${segments("version", choices)}</div><select id="topic-prompt" class="${versions.length <= 4 ? "version-mobile" : ""}" aria-label="任务版本">${options(choices)}</select>` : ""}
<div class="segments views" aria-label="主题内容">${segments("topic-view", [
    ["board", "排行榜"],
    ["gallery", "作品墙"],
    ["list", "全部记录"],
    ["prompt", "任务正文"],
  ])}</div>
<div class="topic-search"><button aria-label="搜索模型" aria-expanded="false" data-search><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg></button><input type="search" id="topic-search" aria-label="搜索模型、厂商、档位、工具或执行模式" placeholder="搜索模型" autocomplete="off"></div></div>
<div id="board-filters" class="board-filters"><div class="providers" role="group" aria-label="厂商"></div><button data-filters>筛选 ▾</button><div class="board-options">
<div class="segments">${segments("pick", [
    ["best", "最佳"],
    ["latest", "最新"],
  ])}<select id="pick-effort" aria-label="代表档位"></select></div>
${sortControl}<label id="merge-wrap"><input type="checkbox" id="merge-lineage"> 合并同系快照</label><button id="topic-reset" class="link-button">清除筛选</button></div></div>
<div class="topic-filters" id="topic-filters"><label>模型 / 厂商<select id="topic-model"><option value="">全部模型</option>${U.modelFilterOptions(models)}</select></label><label>推理档位<select id="topic-effort"><option value="">全部档位</option>${options(efforts.map((v) => [v, U.effortLabel(v)]))}</select></label></div>
<p id="topic-count" role="status"></p><section id="topic-board" class="board"></section>
<section id="topic-gallery" aria-label="作品墙"></section>
<section id="topic-list"><details class="pricing-context" id="pricing-context" aria-label="供应商与费用口径"><summary>费用口径 <span>厂商、接入供应商与计费说明</span></summary><h2>模型厂商、接入供应商与费用</h2><p>实验行分别标出模型厂商与实际接入/计费供应商。订阅展示套餐额度，API 按实际 token 和工具用量计费；批次金额不会拆算成单案例费用。</p><details><summary>公开价格示例（美元，查阅于 2026-10-14）</summary><div class="pricing-examples"><p><strong>OpenAI：</strong>ChatGPT Plus 为 $20/月，Codex 使用包含在计划额度内且受使用限制；GPT-6 Astra 标准 API 为输入 $10、输出 $50 / 百万 token。假设一次任务恰好使用 100 万输入 + 100 万输出 token，API 约 $60，是 Plus 月费的 3 倍。</p><p><strong>Anthropic：</strong>Claude Pro 为 $20/月，Max 5x / 20x 为 $100 / $200 每月；Claude Opus 5.5 标准 API 为输入 $4、输出 $20 / 百万 token。同样假设 100 万输入 + 100 万输出，API 约 $24，是 Pro 月费的 1.2 倍。</p><p>这些是不同产品的公开标价量级示例，不代表本项目任一案例的 token 用量或真实账单。订阅有额度与速率限制，和 API token 账单不是等价服务；第三方价格也由实际平台决定，不能套用统一加价倍数。例如 OpenCode 当前把 Nemotron 3 Ultra Free 列为免费模型。</p><ul><li><a href="https://help.openai.com/en/articles/6950777-what-is-chatgpt-plus" target="_blank" rel="noopener">ChatGPT Plus 月费与 API 单独计费</a> · <a href="https://openai.com/codex/" target="_blank" rel="noopener">OpenAI Codex 计划说明</a> · <a href="https://developers.openai.com/api/docs/models/gpt-6-astra" target="_blank" rel="noopener">GPT-6 Astra API 价格</a></li><li><a href="https://support.anthropic.com/en/articles/11049762-choosing-a-claude-ai-plan" target="_blank" rel="noopener">Claude 计划价格</a> · <a href="https://www.anthropic.com/claude/opus" target="_blank" rel="noopener">Opus 5.5 API 价格</a></li><li><a href="https://opencode.ai/v2/docs/console/models/" target="_blank" rel="noopener">OpenCode 模型及免费档位</a></li></ul></div></details></details><div class="topic-run-groups"></div></section>
<section id="topic-prompts" class="prompt-library"><h2>任务与版本</h2><div></div></section>`;
  const refreshSelection = U.setupSelection(data);
  const liveLinks = new Map(runs.map((r) => [r.id, U.liveURL(data, r)]));
  const boardOptions = root.querySelector(".board-options");
  const sheet = $("filter-sheet");
  const legend = `<div class="board-legend">${["≥92", "88–91", "82–87", "75–81", "<75"].map((v, i) => `<span data-tone="${["top", "high", "mid", "low", "poor"][i]}">${v}</span>`).join("")} · 未测试　? 证据不足　${topic.evaluationTrack === "engineering" ? "工程通过率" : "截图人工复核"}，仅同版本可比</div>`;
  const note = `<p class="board-note">${topic.evaluationTrack === "engineering" ? "工程榜仅纳入当前套件的实测报告，历史套件保留原始结果" : "评分为截图人工复核分（v3，满分 100）"}，仅在同一任务版本内可比，不代表公平性能评测。档位顺序为本站浏览顺序，不是跨模型强弱排名。工具、执行模式、重跑次数、人工修改与输入完整度请见记录。</p>`;
  const observer = new IntersectionObserver(
    ([entry]) =>
      root
        .querySelector(".topic-toolbar")
        .classList.toggle("stuck", entry.boundingClientRect.bottom < 56),
    { rootMargin: "-56px 0px 0px" },
  );
  observer.observe(root.querySelector("h1"));
  function syncURL(push = false, version) {
    const url =
      S.serializeTopicState(state, ctx) +
      (state.anchorRun ? "#run-" + encodeURIComponent(state.anchorRun) : "");
    history[push ? "pushState" : "replaceState"](
      push ? { drawer: true, version } : history.state,
      "",
      url,
    );
  }
  function update(change) {
    clearTimeout(searchTimer);
    Object.assign(
      state,
      { drawerModel: "", openHistory: [], anchorRun: "" },
      change,
    );
    syncURL();
    render();
  }
  function viewBoards(extra = {}) {
    return versions
      .filter((p) => state.promptId === "all" || p.id === state.promptId)
      .map((p) =>
        B.buildBoard(data, topic, runs, { ...state, promptId: p.id, ...extra }),
      );
  }
  function visibleRuns() {
    return runs.filter(
      (r) => state.promptId === "all" || state.promptId === r.promptId,
    );
  }
  function controls(scope) {
    const {
      view,
      promptId,
      sort,
      provider,
      pick,
      effort,
      query,
      mergeLineage,
    } = state;
    const list = view === "list",
      read = view === "prompt",
      filter = !read && !list && runs.length;
    const exact = models.find((m) => m.id === query);
    $("topic-filters").hidden = !list || !runs.length;
    $("board-filters").hidden = !filter;
    root.querySelector(".topic-search").hidden = read || !runs.length;
    for (const [name, current] of [
      ["topic-view", view],
      ["version", promptId],
      ["pick", pick],
    ])
      document
        .querySelectorAll(`[data-${name}]`)
        .forEach((btn) =>
          btn.setAttribute(
            "aria-pressed",
            btn.getAttribute("data-" + name) === current,
          ),
        );
    if (canSwitch) $("topic-prompt").value = promptId;
    $("topic-search").value = query;
    $("topic-model").value =
      exact?.id || (provider ? "provider:" + provider : "");
    $("topic-effort").value = effort;
    $("topic-sort").value = sort;
    const parent = list ? $("topic-filters") : boardOptions;
    if ($("topic-reset").parentNode !== parent) {
      parent.append($("topic-sort"), $("topic-reset"));
    }
    $("topic-reset").disabled =
      !query &&
      !provider &&
      pick === "best" &&
      sort === "score" &&
      !mergeLineage;
    const counts = new Map();
    for (const r of scope) {
      const id = U.modelProviderId(data, r);
      counts.set(id, (counts.get(id) || 0) + 1);
    }
    const bar = root.querySelector(".providers");
    const left = bar.scrollLeft;
    bar.innerHTML = [
      "",
      ...providers.filter((id) => counts.has(id) || id === provider),
    ]
      .map(
        (id) =>
          `<button class="chip" data-provider-pill="${e(id)}" aria-pressed="${provider === id}">${id ? U.providerChip(id === "unknown" ? null : id, id === "unknown" ? "未记录" : id) : "全部"} ${counts.get(id) ?? (id ? 0 : scope.length)}</button>`,
      )
      .join("");
    bar.scrollLeft = left;
    $("pick-effort").innerHTML = options([
      ["", "档位"],
      ...efforts
        .filter((v) => scope.some((r) => r.effort === v))
        .map((v) => [v, "档位：" + v]),
    ]);
    $("pick-effort").value = effort;
    $("pick-effort").setAttribute("aria-pressed", pick === "effort");
    $("merge-wrap").hidden = !scope.some((a) => {
      const lineage = models.find((m) => m.id === a.modelId)?.lineage;
      return (
        lineage &&
        scope.some(
          (b) =>
            a.promptId === b.promptId &&
            b.modelId !== a.modelId &&
            models.find((m) => m.id === b.modelId)?.lineage?.id === lineage.id,
        )
      );
    });
    $("merge-lineage").checked = mergeLineage;
    const last = scope
      .map((r) => r.date)
      .filter(Boolean)
      .sort()
      .at(-1);
    $("topic-context-title").innerHTML =
      `${topic.complexity ? `<span class="chip" title="${e(topic.complexity.reason)}">L${topic.complexity.level}</span> ` : ""}${new Set(scope.map((r) => r.modelId)).size} 个模型 · ${scope.length} 次实验（${promptId === "all" ? "全部版本" : e(promptId)}） · 最近 ${e(last || "日期未知")}`;
  }

  function thumbnail(run, sizes) {
    if (!run) return "—";
    const href = U.previewURL(run),
      src = U.screenshotURL(run);
    const cover = U.screenshotCoverVariants(run).length;
    const image = src
      ? `<img loading="lazy" decoding="async" alt="${e(U.modelLabel(data, run))} 实际截图" src="${e((cover ? U.screenshotCoverURL : U.screenshotThumbnailURL)(run, 240) || src)}"${cover ? U.screenshotCoverSrcset(run) : U.screenshotSrcset(run)} sizes="${sizes}">`
      : run.engineeringReport
        ? `<div class="engineering-block">${run.engineeringReport.passed}/${run.engineeringReport.total} 通过${U.engineeringCaseStrip(run)}</div>`
        : "暂无截图";
    return href || src
      ? `<a href="${e(href || U.captureURL(run))}" ${href ? 'target="_blank" rel="noopener"' : ""} aria-label="${e(U.runSummary(data, run))} ${href ? "实时预览" : "查看截图"}">${image}</a>`
      : image;
  }
  function compareButton(run) {
    return run
      ? `<button class="compare-check" data-compare="${e(run.id)}" aria-label="对比 ${e(U.runSummary(data, run))}" aria-pressed="false">☐</button>`
      : "";
  }
  function scoreMarkup(row) {
    const { representative: run, metric: m } = row;
    if (!run) return "未测试";
    if (m.state === "legacy-suite") return `<span class="board-warning">历史套件 v${run.suiteVersion}</span>`;
    if (m.value === null)
      return `<span class="board-warning">${m.state === "legacy" ? "旧规则 v" + m.rubricVersion : m.state === "insufficient" ? "证据不足" : topic.evaluationTrack === "engineering" ? "无报告" : "无截图"}</span>`;
    const rate = m.kind === "passRate";
    return `<div class="board-score" data-tone="${U.scoreTone(m.value, m.state)}"><strong>${m.value}${rate ? "%" : ""}</strong><div><div class="score-bar"><i style="width:${m.task ?? m.value}%"></i><i style="width:${m.visual ?? 0}%"></i></div><small>${rate ? `${run.engineeringReport.passed}/${run.engineeringReport.total} 通过` : m.task == null ? "截图评分" : `任务 ${m.task} · 视觉 ${m.visual}`}</small></div></div>`;
  }
  function rank(row, i) {
    return row.section !== "ranked"
      ? "–"
      : state.sort !== "score"
        ? i + 1
        : (row.tied ? "=" : "") + row.rank;
  }
  function effortButton(cell, model) {
    const { effort, state: status, metric: m } = cell;
    const empty = status === "empty";
    const value = empty
      ? "·"
      : status === "unrated"
        ? "?"
        : m.value + (m.kind === "passRate" ? "%" : "");
    return `<button class="effort-cell" data-open="${e(model.id)}" data-effort="${e(effort)}" data-tone="${U.scoreTone(m?.value, m?.state)}" data-rep="${cell.isRepresentative}" data-multiple="${cell.attempts > 1}" ${empty ? "disabled" : ""} title="${e(U.effortLabel(effort))} · ${cell.attempts} 次" aria-label="${e(effort)}：${empty ? "未测试" : value}">${value}</button>`;
  }
  function boardRow(row, i) {
    const { representative: r, model, spread, provider, attempts } = row;
    const label = e(row.lineage?.label || model.label);
    const secondary = e(
      [provider || "厂商未记录", r?.effort, r && U.roundLabel(r)]
        .filter(Boolean)
        .join(" · "),
    );
    const dots = attempts
      .slice()
      .reverse()
      .map(
        ({ metric, representative, run }) =>
          `<i data-tone="${U.scoreTone(metric.value, metric.state)}" data-rep="${representative}" title="${e(run.date)} · ${metric.value ?? "未评分"}"></i>`,
      )
      .join("");
    return `<tr class="board-row" data-anchor="${attempts.some((a) => a.run.id === state.anchorRun)}" data-key="${e(row.key)}" data-model="${e(model.id)}" data-provider="${e(provider)}" data-run-card="${e(r?.id)}">
 <td><span class="board-rank ${row.rank && row.rank <= 3 ? "podium" : ""} ${state.sort === "score" ? "" : "serial"}">${rank(row, i)}</span></td>
 <th scope="row"><button class="board-model" data-open="${e(model.id)}">${U.providerChip(provider, "")}${label}</button>${row.lineage ? `<span class="chip">${e(model.lineage.stage)}</span>` : ""}<small>${secondary}${r ? `<time> · ${e(r.date || "日期未记录")}</time>` : ""}</small>${row.phases.has("launch") && row.phases.has("settled") ? '<span class="phase launch">首发+后测</span>' : ""}</th>
 <td class="board-thumb">${thumbnail(r, "(max-width: 699px) 96px, 120px")}</td>
 <td class="board-result">${scoreMarkup(row)}</td>
 ${row.efforts.map((cell) => `<td class="effort-col">${effortButton(cell, model)}</td>`).join("")}
 <td class="board-attempts">${attempts.length} 次 <span>${dots}</span>${spread ? `<small>${spread.min}–${spread.max}</small>` : ""}</td>
 <td class="board-actions">${compareButton(r)}<button class="drawer-arrow" data-open="${e(model.id)}" aria-label="查看 ${label} 全部尝试">›</button>${r && r.preview.kind === "none" ? "<small>无预览</small>" : ""}</td></tr>`;
  }
  function boardTable(result) {
    const { promptId, efforts, metricKind } = result;
    const metric =
      metricKind === "mixed"
        ? "评分 / 通过率"
        : metricKind === "passRate"
          ? "通过率"
          : "评分";
    const sections = ["ranked", "unrated", "uncovered"]
      .map((name) => {
        const list = result[name],
          hidden = name === "uncovered";
        const heading = hidden
          ? `<button class="link-button" data-uncovered aria-expanded="false">该档位未测试 · ${list.length} 个模型 ▾</button>`
          : `未评分 · ${list.length}`;
        return `<tbody data-section="${name}">${list.length && name !== "ranked" ? `<tr class="board-section"><th colspan="${6 + efforts.length}">${heading}</th></tr>` : ""}${list.map(boardRow).join("")}</tbody>`;
      })
      .join("");
    return `<div class="board-shell"><div class="board-scroll"><table class="board-table"><caption class="sr-only">${e(topic.title)} · ${e(promptId)} · ${e(policyText())} · ${e(sortText())}</caption>
 <thead><tr><th>${state.sort === "score" ? "#" : "序号"}</th><th>模型</th><th>代表作</th><th>${metric}</th>${efforts.map((v) => `<th title="${e(U.effortLabel(v))}">${e(v)}</th>`).join("")}<th>尝试</th><th>操作</th></tr></thead>${sections}</table></div></div>`;
  }
  function gallery(result) {
    const rows = allRows(result);
    const entries = rows.flatMap((row) =>
      state.galleryAll
        ? row.attempts.map((a) => [row, a.run, a.metric])
        : row.representative
          ? [[row, row.representative, row.metric]]
          : [],
    );
    if (state.galleryAll)
      entries.sort((a, b) => U.compareRunsBySort(data, a[1], b[1], state.sort));
    return `<div class="topic-gallery-grid">${entries
      .map(([row, run, m]) => {
        const href = U.previewURL(run);
        return `<article class="gallery-card" data-key="${e(row.key)}" data-run-card="${e(run.id)}">
 <div class="gallery-media">${thumbnail(run, "(max-width: 700px) calc(100vw - 32px), (max-width: 1000px) calc(50vw - 28px), (max-width: 1280px) calc(33vw - 24px), 296px")}${row.rank && row.representative === run ? `<span class="board-rank podium">${rank(row)}</span>` : ""}</div>
 <div class="gallery-body"><h3>${U.providerChip(row.provider, U.modelLabel(data, run))} ${U.scoreChip(m)}</h3>
 <small>${e(row.provider || "未记录")} · ${e(run.effort)} · ${e(U.roundLabel(run))} · ${e(run.date || "日期未记录")}</small>
 ${U.executionModeBadge(run)}<span data-relation-run="${e(run.id)}" hidden></span>
 <div class="gallery-actions">${href ? `<a class="gallery-preview-btn button primary" href="${e(href)}" target="_blank" rel="noopener">${previewActionLabel(run)}</a>` : "无预览"}${compareButton(run)}<button class="link-button" data-open="${e(run.modelId)}">${row.attempts.length} 次尝试 ›</button></div></div></article>`;
      })
      .join("")}</div>`;
  }

  function listMarkup() {
    const { view, sort, provider, effort } = state,
      promptId = state.promptId === "all" ? "" : state.promptId;
    const modelId = models.some((m) => m.id === state.query) ? state.query : "",
      query = modelId ? "" : state.query;
    const matched = runs
      .filter(
        (r) =>
          (!promptId || r.promptId === promptId) &&
          (!modelId || r.modelId === modelId) &&
          (!provider || U.modelProviderId(data, r) === provider) &&
          (!effort || r.effort === effort) &&
          (!query ||
            [
              U.modelLabel(data, r),
              U.modelProvider(data, r),
              r.billing?.provider,
              r.billing?.plan,
              r.billing?.note,
              r.modelId,
              r.effort,
              U.effortLabel(r.effort),
              toolLabel(r),
              U.executionModeText(r),
              r.date,
              r.promptId,
              r.description,
              r.title,
              r.id,
            ]
              .join(" ")
              .toLowerCase()
              .includes(query.trim().toLowerCase())),
      )
      .sort((a, b) => U.compareRunsBySort(data, a, b, sort));

    $("topic-count").textContent =
      `${matched.length} / ${runs.length} 条实验 · ${new Set(matched.map((r) => r.modelId)).size} 个模型`;
    document.querySelector("#topic-list .topic-run-groups").innerHTML =
      view === "list"
        ? prompts
            .slice()
            .reverse()
            .filter((p) => matched.some((r) => r.promptId === p.id))
            .map((p) => {
              const items = matched.filter((r) => r.promptId === p.id);
              return (
                '<section class="topic-run-group"><header><div><span class="version-badge">' +
                e(p.id) +
                "</span><h2>" +
                e(p.title) +
                '</h2><span class="topic-group-count">' +
                items.length +
                ' 条实验</span></div><div class="topic-group-actions"><button class="list-compact-toggle" data-toggle-costs aria-pressed="' +
                String(compactLedger) +
                '">' +
                (compactLedger ? "显示费用与耗时" : "精简列") +
                '</button><a href="' +
                e(
                  items.map((run) => liveLinks.get(run.id)).find(Boolean) ||
                    "compare.html?group=" +
                      encodeURIComponent(topic.id + "/" + p.id),
                ) +
                '">比较此版本 →</a></div></header><div class="topic-table-scroll" tabindex="0" aria-label="实验记录表，包含作品、模型、实验日期、截图评分、费用与耗时"><table class="topic-runs-table' +
                (compactLedger ? " compact-ledger" : "") +
                '"><caption class="sr-only">' +
                e(p.title) +
                '的实验记录</caption><thead><tr><th scope="col">' +
                (topic.evaluationTrack === "engineering"
                  ? "实测概览"
                  : "作品") +
                '</th><th scope="col">模型 / 档位</th><th scope="col">实验日期</th><th scope="col">' +
                (topic.evaluationTrack === "engineering"
                  ? "工程验证"
                  : "截图评分") +
                '</th><th scope="col">费用记录</th><th scope="col">执行耗时</th><th scope="col">操作</th></tr></thead><tbody>' +
                items
                  .map((r) => {
                    const href = U.previewURL(r),
                      live = liveLinks.get(r.id),
                      cover = U.screenshotCoverVariants(r),
                      image =
                        (cover.length
                          ? U.screenshotCoverURL(r, 96)
                          : U.screenshotThumbnailURL(r, 118)) ||
                        U.screenshotURL(r),
                      srcset = cover.length
                        ? U.screenshotCoverSrcset(r)
                        : U.screenshotSrcset(r),
                      previewLabel = previewActionLabel(r),
                      captureCount = U.captureCount(r),
                      hasShot = Boolean(U.screenshotURL(r));
                    const artCell = image
                      ? href
                        ? `<a class="topic-art-preview" href="${e(href)}" target="_blank" rel="noopener" aria-label="打开 ${e(U.runSummary(data, r))} ${e(previewLabel)}"><img loading="lazy" decoding="async" src="${e(image)}"${srcset} sizes="(max-width: 700px) 88px, (min-width: 1288px) 118px, calc(11vw - 23.5px)" alt="${e(r.title)} 实际截图"><span class="topic-live-badge" aria-hidden="true">${e(previewActionLabel(r, true))}</span></a>`
                        : `<a class="topic-capture-link" href="${e(U.captureURL(r))}" aria-label="查看 ${e(U.runSummary(data, r))} 全部 ${captureCount} 张截图"><img loading="lazy" decoding="async" src="${e(image)}"${srcset} sizes="(max-width: 700px) 88px, (min-width: 1288px) 118px, calc(11vw - 23.5px)" alt="${e(r.title)} 实际截图"><span class="topic-capture-count">${captureCount} 张</span></a>`
                      : r.engineeringReport
                        ? `<a class="topic-engineering-tile ${r.engineeringReport.passed === r.engineeringReport.total ? "eng-tone-pass" : "eng-tone-warn"}" href="${e(href || U.documentURL(r))}" target="_blank" rel="noopener" aria-label="打开 ${e(U.runSummary(data, r))} 工程验证报告"><strong>${r.engineeringReport.passed}/${r.engineeringReport.total}</strong><span>${r.legacySuite ? "历史套件 v" + r.suiteVersion : r.engineeringReport.passRate + "%"}</span>${U.engineeringCaseStrip(r)}</a>`
                        : '<span class="missing-record">无截图</span>';
                    return `<tr class="topic-run-row" id="run-${e(r.id)}">
                    <td class="topic-run-art">${artCell}</td>
                    <th scope="row" class="topic-run-model">${e(U.modelLabel(data, r))}
                      <small class="topic-run-condition"><span class="topic-run-effort">${e(U.effortLabel(r.effort))}</span> · <span class="topic-run-round">${e(U.roundLabel(r))}</span></small>
                      <span class="topic-run-input"><span>${e(U.completenessLabel(r.input?.completeness))}</span><small>${U.executionModeBadge(r)}</small></span>
                      <span class="topic-selection-relation" data-relation-run="${e(r.id)}" hidden></span>
                      ${mobileFilters.matches ? "" : executionContext(r)}
                    </th>
                    <td class="topic-run-date" id="date-${e(r.id)}"><time${r.date ? ` datetime="${e(r.date)}"` : ""}>${e(r.date || "日期未记录")}</time></td>
                    <td class="topic-run-score">${U.scoreDetails(r)}</td>
                    ${
                      mobileFilters.matches
                        ? `<td class="topic-run-facts" colspan="2">${executionContext(r, true)}</td>`
                        : `<td class="topic-run-billing" id="billing-${e(r.id)}">${billingMarkup(r)}${r.billing?.plan ? `<small class="topic-run-plan">${e(r.billing.plan)}</small>` : ""}</td>
                    <td class="topic-run-duration">${durationMarkup(r)}</td>`
                    }
                    <td class="topic-run-actions"><div class="topic-row-actions">
                      ${href ? `<a class="topic-preview-link" href="${e(href)}" target="_blank" rel="noopener">${e(previewLabel)}</a>` : '<span class="missing-record">无预览</span>'}
                      ${live ? `<a class="row-live" href="${e(live)}" aria-label="以 ${e(U.runSummary(data, r))} 为基准实时对比">对比 →</a>` : ""}
                      <button data-compare="${e(r.id)}" aria-pressed="false">加入对比</button>
                      <span class="topic-row-secondary"><a class="topic-record-link" href="${e(U.documentURL(r))}">记录</a>${href && hasShot ? `<a class="topic-capture-link" href="${e(U.captureURL(r))}" aria-label="查看 ${e(U.runSummary(data, r))} 全部 ${captureCount} 张截图">截图 (${captureCount})</a>` : ""}</span>
                    </div></td></tr>`;
                  })
                  .join("") +
                "</tbody></table></div></section>"
              );
            })
            .join("") ||
          (runs.length
            ? '<div class="topic-empty"><h2>没有符合条件的实验</h2><p>试试其他模型、档位或搜索词，也可以清除筛选。</p><button data-reset-filters>清除筛选</button></div>'
            : `<div class="topic-empty"><h2>尚无模型实验记录</h2><p>${topic.harness ? `本主题为工程自动化测试轨道（${e(topic.harness.runtime)}），可使用 <code>npm run new:demo -- --topic ${e(topic.id)} ...</code> 创建实验并运行 <code>npm run eval:demo -- &lt;run-id&gt; --write-run</code> 生成验证报告。` : "该主题尚未登记模型实验，可先阅读上方任务正文。"}</p></div>`)
        : "";
  }
  function positionHeaders() {
    for (const scroll of root.querySelectorAll(".board-scroll.overflowing")) {
      const { top, height } = scroll.getBoundingClientRect();
      const offset = Math.max(0, Math.min(108 - top, height - 36));
      scroll.style.setProperty("--offset", offset + "px");
    }
  }
  const resizeBoards = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      target.classList.toggle(
        "overflowing",
        !narrow.matches && target.scrollWidth > target.clientWidth,
      );
      target.onscroll();
    }
    positionHeaders();
  });
  window.addEventListener("scroll", positionHeaders, { passive: true });
  async function render() {
    resizeBoards.disconnect();
    const token = ++generation,
      scope = visibleRuns(),
      { view } = state,
      promptId = state.promptId === "all" ? "" : state.promptId;
    controls(scope);
    for (const key of ["board", "gallery", "list", "prompt"]) {
      const section = $("topic-" + (key === "prompt" ? "prompts" : key));
      section.hidden = key !== view;
      if (key === "board" || key === "gallery") section.replaceChildren();
    }
    $("topic-list").querySelector(".topic-run-groups").replaceChildren();
    results = viewBoards();
    if (view === "list") listMarkup();
    else if (view === "prompt") {
      $("topic-count").textContent = "正在读取任务正文…";
      try {
        await Promise.all(prompts.filter((p) => !promptId || p.id === promptId).map(U.ensurePrompt));
      } catch {
        if (token === generation)
          $("topic-count").textContent =
            "任务正文加载失败，请再次点击任务正文重试。";
        return;
      }
      if (token !== generation) return;
      $("topic-count").textContent = results.length + " 个任务版本";
      document.querySelector("#topic-prompts > div").innerHTML =
        view === "prompt"
          ? prompts
              .filter((p) => !promptId || p.id === promptId)
              .map(
                (p) =>
                  (runs.length ? "<details><summary>" : "<details open><summary>") +
                  e(p.title + " · " + p.id) +
                  " · " +
                  runs.filter((r) => r.promptId === p.id).length +
                  " 条记录</summary><p>" +
                  e(p.extraction) +
                  "</p><pre>" +
                  e(p.text || "点击任务正文后加载内容。") +
                  '</pre><a href="' +
                  e(p.directory) +
                  '/prompt.md">原始文件 ↗</a>' +
                  (topic.harness?.reference ? ' · <a href="' + e(topic.harness.reference) + '">参考实现（非模型实验） ↗</a>' : "") +
                  (runs.some(r => r.promptId === p.id) ? ' · <a href="compare.html?group=' +
                  encodeURIComponent(topic.id + "/" + p.id) +
                  '">比较此提示词的全部实验 →</a>' : "") + "</details>",
              )
              .join("")
          : "";
    } else {
      const count = results.reduce((n, b) => n + allRows(b).length, 0);
      $("topic-count").textContent =
        `${state.promptId === "all" ? "全部版本" : state.promptId} · 按${policyText()} · ${count} 个模型${state.sort === "score" ? "" : " · 当前非评分排序，序号不代表名次"}`;
      const section = $("topic-" + view),
        wall = view === "gallery";
      section.innerHTML = !runs.length
        ? `<div class="topic-empty"><h2>尚无模型实验记录</h2><p>${topic.harness ? `本主题为工程自动化测试轨道（${e(topic.harness.runtime)}），可使用 <code>npm run new:demo -- --topic ${e(topic.id)} ...</code> 创建实验并运行 <code>npm run eval:demo -- &lt;run-id&gt; --write-run</code> 生成验证报告。` : "该主题尚未登记模型实验，可先阅读上方任务正文。"}</p></div>`
        : !count
          ? '<div class="topic-empty"><h2>没有符合条件的模型</h2><button data-reset-filters>清除筛选</button></div>'
          : (wall
              ? `<label class="gallery-all"><input id="gallery-all" type="checkbox" ${state.galleryAll ? "checked" : ""}> 显示全部尝试</label>`
              : legend) +
            results
              .map(
                (result) =>
                  `<div class="board-version" data-prompt="${e(result.promptId)}">${state.promptId === "all" ? `<h2>${e(result.promptId)} · ${result.runCount} 条 · ${allRows(result).length} 模型</h2>` : ""}${wall ? gallery(result) : boardTable(result)}</div>`,
              )
              .join("") +
            note;
      for (const scroll of section.querySelectorAll(".board-scroll")) {
        scroll.onscroll = () =>
          (scroll.parentNode.dataset.scrollEnd =
            scroll.scrollLeft + scroll.clientWidth >= scroll.scrollWidth - 1);
        resizeBoards.observe(scroll);
      }
    }
    refreshSelection();
    if (state.drawerModel) showDrawer();
  }
  function closeDrawer() {
    if (history.state?.drawer) {
      history.back();
      return;
    }
    Object.assign(state, { drawerModel: "", openHistory: [], anchorRun: "" });
    syncURL();
    hideDrawer();
  }
  function hideDrawer() {
    D.close();
    root.querySelectorAll("[data-list-id]").forEach((el) => {
      el.id = el.dataset.listId;
      delete el.dataset.listId;
    });
    root
      .querySelectorAll(".drawer-current")
      .forEach((el) => el.classList.remove("drawer-current"));
  }
  function showDrawer(invoker, focusEffort = "", version = "") {
    const prompt = version || history.state?.version;
    const boards = viewBoards({ query: "", provider: "" });
    const includes = (b) =>
      allRows(b).some((r) => r.modelIds.includes(state.drawerModel));
    const selected =
      boards.find((b) => b.promptId === prompt && includes(b)) ||
      boards.find(includes);
    if (!selected) {
      closeDrawer();
      return;
    }
    const row = allRows(selected).find((r) =>
      r.modelIds.includes(state.drawerModel),
    );
    root
      .querySelectorAll("[data-key]")
      .forEach((el) =>
        el.classList.toggle("drawer-current", el.dataset.key === row.key),
      );
    const leader = viewBoards({ sort: "score" }).find(
      (b) => b.promptId === row.promptId,
    )?.ranked[0]?.representative;
    root.querySelectorAll(".topic-run-row[id]").forEach((el) => {
      el.dataset.listId = el.id;
      el.removeAttribute("id");
    });
    D.open(
      row,
      {
        data,
        topic,
        runs,
        state,
        liveLinks,
        leader,
        thumbnail,
        compareButton,
        billingSummary,
        durationMarkup,
        onClose: closeDrawer,
        onHistory(key, open) {
          state.openHistory = state.openHistory.filter((k) => k !== key);
          if (open) state.openHistory.push(key);
          syncURL();
        },
        onSnapshot(id) {
          Object.assign(state, {
            drawerModel: id,
            mergeLineage: false,
            anchorRun: "",
            openHistory: [],
            promptId: row.promptId,
          });
          syncURL();
          render();
        },
        onAnchor(id) {
          const run = runs.find((r) => r.id === id);
          Object.assign(state, {
            anchorRun: id,
            drawerModel: run.modelId,
            promptId: run.promptId,
          });
          syncURL();
          render();
        },
      },
      { invoker, focusEffort, highlightRunId: state.anchorRun },
    );
    refreshSelection();
  }
  function restore() {
    const next = parse();
    const samePage =
      S.serializeTopicState({ ...state, drawerModel: "" }, ctx) ===
      S.serializeTopicState({ ...next, drawerModel: "" }, ctx);
    state = next;
    if (!state.drawerModel) hideDrawer();
    if (!samePage) render();
    else if (state.drawerModel) showDrawer();
    syncURL();
  }
  function onChange({ target: t }) {
    const v = t.value;
    switch (t.id) {
      case "topic-prompt":
        update({ promptId: v });
        break;
      case "topic-model":
        update({
          provider: t.selectedOptions[0].dataset.provider || "",
          query: t.selectedOptions[0].dataset.provider ? "" : v,
        });
        break;
      case "topic-sort":
        update({ sort: v });
        break;
      case "pick-effort":
      case "topic-effort":
        update({ pick: v ? "effort" : "best", effort: v });
        break;
      case "merge-lineage":
        update({ mergeLineage: t.checked });
        break;
      case "gallery-all":
        update({ galleryAll: t.checked });
        break;
    }
  }
  function onClick(event) {
    const b = event.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if (d.open) {
      const version = b.closest("[data-prompt]").dataset.prompt;
      state.drawerModel = d.open;
      syncURL(true, version);
      showDrawer(b, d.effort, version);
    } else if (d.version) update({ promptId: d.version });
    else if (d.topicView || b.hasAttribute("data-read-task"))
      update({ view: d.topicView || "prompt" });
    else if (d.providerPill !== undefined) {
      update({
        provider: state.provider === d.providerPill ? "" : d.providerPill,
      });
      root
        .querySelector(`[data-provider-pill="${CSS.escape(d.providerPill)}"]`)
        ?.focus({ preventScroll: true });
    } else if (d.pick) update({ pick: d.pick, effort: "" });
    else if (b.matches("#topic-reset,[data-reset-filters]"))
      update({
        query: "",
        provider: "",
        sort: "score",
        pick: "best",
        effort: "",
        mergeLineage: false,
      });
    else if (b.matches("[data-uncovered]"))
      b.setAttribute(
        "aria-expanded",
        b.getAttribute("aria-expanded") !== "true",
      );
    else if (b.matches("[data-toggle-costs]")) {
      compactLedger = !compactLedger;
      render();
    } else if (b.matches("[data-search]")) {
      const open = b.getAttribute("aria-expanded") !== "true";
      b.setAttribute("aria-expanded", open);
      if (open) $("topic-search").focus();
    } else if (b.matches("[data-filters]")) {
      sheet.prepend(boardOptions);
      sheet.showModal();
    }
  }
  sheet.onclose = () => $("board-filters").append(boardOptions);
  for (const el of [root, sheet]) {
    el.addEventListener("change", onChange);
    el.addEventListener("click", onClick);
  }
  $("topic-search").oninput = (event) => {
    clearTimeout(searchTimer);
    const query = event.target.value;
    searchTimer = setTimeout(() => {
      update({ query });
      U.metric("archive_search", {
        query_length: query.length,
        result_count: results.reduce((n, b) => n + b.runCount, 0),
      });
    }, 150);
  };
  mobileFilters.addEventListener("change", () => {
    if (state.view === "list") render();
  });
  narrow.addEventListener("change", () => sheet.close());
  window.addEventListener("popstate", restore);
  window.addEventListener("hashchange", restore);
  syncURL();
  await render();
  U.initNavMore();
  root.dispatchEvent(new Event("archive:topic-ready", { bubbles: true }));
})();
