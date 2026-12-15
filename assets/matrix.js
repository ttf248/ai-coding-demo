(function () {
  "use strict";
  const data = window.ARCHIVE,
    U = window.ArchiveUI,
    B = window.ArchiveBatchCompare,
    e = U.escape;
  const $ = (id) => document.getElementById(id);

  const activeTopicIds = new Set(
    data.topics.filter((t) => !U.isTopicArchived(t)).map((t) => t.id),
  );
  const models = [...data.models]
    .filter((m) => data.runs.some((r) => r.modelId === m.id))
    .sort(U.compareModels);
  const modelMap = new Map(models.map((m) => [m.id, m]));

  const cohorts = B ? B.buildCohorts(data) : [];
  const cohortMap = new Map(cohorts.map((c) => [c.id, c]));
  const batchPresets = B ? B.buildIterationPresets(data, cohorts) : [];

  function activeCoverageCount(modelId) {
    return new Set(
      data.runs
        .filter((r) => r.modelId === modelId && activeTopicIds.has(r.topicId))
        .map((r) => r.topicId),
    ).size;
  }

  // 默认自动选出覆盖最多活跃案例的 4 个不同厂商最新旗舰模型。
  function defaultModels() {
    const ranked = [...models].sort((a, b) => {
      const covA = activeCoverageCount(a.id);
      const covB = activeCoverageCount(b.id);
      const fullA = covA >= 6 ? 1 : 0;
      const fullB = covB >= 6 ? 1 : 0;
      return (
        fullB - fullA ||
        (b.ordering?.releaseDate || "").localeCompare(
          a.ordering?.releaseDate || "",
        ) ||
        covB - covA ||
        U.compareModels(a, b)
      );
    });
    const picked = [];
    const seenProviders = new Set();
    for (const m of ranked) {
      const prov = m.provider || "unknown";
      if (!seenProviders.has(prov) && activeCoverageCount(m.id) > 0) {
        picked.push(m.id);
        seenProviders.add(prov);
      }
      if (picked.length === 4) break;
    }
    for (const m of ranked) {
      if (!picked.includes(m.id)) picked.push(m.id);
      if (picked.length === 4) break;
    }
    return picked;
  }

  function defaultBatchIds() {
    if (batchPresets.length) return [...batchPresets[0].batches];
    return cohorts.slice(0, 2).map((c) => c.id);
  }

  function buildModelPresets() {
    const presets = [
      { id: "flagships", label: "各厂最新旗舰 (4)", models: defaultModels() },
    ];
    const byProvider = new Map();
    for (const m of models) {
      if (!m.provider || activeCoverageCount(m.id) < 3) continue;
      if (!byProvider.has(m.provider)) byProvider.set(m.provider, []);
      byProvider.get(m.provider).push(m);
    }
    const entries = [...byProvider.entries()]
      .filter(([, list]) => list.length >= 2)
      .sort(
        (a, b) =>
          b[1].length - a[1].length || U.compareModels(a[1][0], b[1][0]),
      );
    for (const [provider, list] of entries) {
      presets.push({
        id: "provider-" + provider.toLowerCase(),
        label: provider + " 代际演进",
        models: list.slice(0, 4).map((m) => m.id),
      });
    }
    return presets;
  }

  const modelPresets = buildModelPresets();

  function parseState(search) {
    const p = new URLSearchParams(search);
    const mode =
      p.get("mode") === "batch" || (p.has("batches") && p.get("mode") !== "model")
        ? "batch"
        : "model";
    const rawModels = (p.get("models") || "")
      .split(",")
      .map((s) => s.trim())
      .filter((id) => modelMap.has(id));
    const uniqueModels = [...new Set(rawModels)].slice(0, 4);
    const slots = uniqueModels.length >= 2 ? uniqueModels : defaultModels();

    const rawBatches = (p.get("batches") || "")
      .split(",")
      .map((s) => s.trim())
      .filter((id) => cohortMap.has(id));
    const uniqueBatches = [...new Set(rawBatches)].slice(0, 4);
    const batches =
      uniqueBatches.length >= 2 ? uniqueBatches : defaultBatchIds();

    const defaultTesting = mode === "batch" ? "all" : "active";
    return {
      mode,
      slots: [slots[0] || "", slots[1] || "", slots[2] || "", slots[3] || ""],
      batches: [
        batches[0] || "",
        batches[1] || "",
        batches[2] || "",
        batches[3] || "",
      ],
      testing: ["active", "all", "archived"].includes(p.get("testing"))
        ? p.get("testing")
        : defaultTesting,
      track: ["", "visual", "engineering"].includes(p.get("track"))
        ? p.get("track")
        : "",
      common: p.get("common") === "1",
      dims: p.get("dims") === "1",
    };
  }

  let state = parseState(location.search);
  let lastBatchComparison = null;
  let dimsRequested = false;
  let previewState = {
    topicId: "",
    globalFrameId: "",
    perSlotFrame: {},
    zoomed: false,
    loading: false,
    loadError: "",
  };

  function selectedModelIds() {
    const out = [];
    for (const id of state.slots) {
      if (id && modelMap.has(id) && !out.includes(id)) out.push(id);
    }
    return out;
  }

  function selectedBatchIds() {
    const out = [];
    for (const id of state.batches) {
      if (id && cohortMap.has(id) && !out.includes(id)) out.push(id);
    }
    return out;
  }

  function updateURL(replace = false) {
    const p = new URLSearchParams();
    if (state.mode === "batch") {
      p.set("mode", "batch");
      const chosen = selectedBatchIds();
      if (chosen.length) p.set("batches", chosen.join(","));
      if (state.testing !== "all") p.set("testing", state.testing);
      if (state.dims) p.set("dims", "1");
    } else {
      const chosen = selectedModelIds();
      if (chosen.length) p.set("models", chosen.join(","));
      if (state.testing !== "active") p.set("testing", state.testing);
    }
    if (state.track) p.set("track", state.track);
    if (state.common) p.set("common", "1");
    const qs = p.toString();
    history[replace ? "replaceState" : "pushState"](
      null,
      "",
      qs ? "?" + qs : location.pathname,
    );
  }

  function populateModelPickers() {
    const labels = ["模型 A", "模型 B", "模型 C（可选）", "模型 D（可选）"];
    document.querySelectorAll("[data-slot-label]").forEach((el) => {
      el.textContent = labels[Number(el.dataset.slotLabel)] || "";
    });
    const options = U.groupedOptions(
      models,
      (m) => m.provider || "厂商未记录",
      (m) =>
        '<option value="' +
        e(m.id) +
        '">' +
        e(m.label + "（覆盖 " + activeCoverageCount(m.id) + " 活跃案例）") +
        "</option>",
    );
    for (let i = 0; i < 4; i++) {
      const sel = $("matrix-m" + i);
      sel.innerHTML =
        (i >= 2 ? '<option value="">（留空）</option>' : "") + options;
      sel.value = state.slots[i] || "";
    }
  }

  function populateBatchPickers() {
    const labels = [
      "批次 A（基线）",
      "批次 B（对比）",
      "批次 C（可选）",
      "批次 D（可选）",
    ];
    document.querySelectorAll("[data-slot-label]").forEach((el) => {
      el.textContent = labels[Number(el.dataset.slotLabel)] || "";
    });
    const options = U.groupedOptions(
      cohorts,
      (c) => c.provider || "厂商未记录",
      (c) => '<option value="' + e(c.id) + '">' + e(c.label) + "</option>",
    );
    for (let i = 0; i < 4; i++) {
      const sel = $("matrix-m" + i);
      sel.innerHTML =
        (i >= 2 ? '<option value="">（留空）</option>' : "") + options;
      sel.value = state.batches[i] || "";
    }
  }

  function renderPresets() {
    if (state.mode === "batch") {
      const chosenKey = selectedBatchIds().join(",");
      $("cross-presets").innerHTML =
        '<span class="cross-presets-label">迭代快捷方案</span>' +
        batchPresets
          .map(
            (preset) =>
              '<button type="button" data-cross-preset="' +
              e(preset.id) +
              '" aria-pressed="' +
              String(preset.batches.join(",") === chosenKey) +
              '">' +
              e(preset.label) +
              "</button>",
          )
          .join("");
      return;
    }
    const chosenKey = selectedModelIds().join(",");
    $("cross-presets").innerHTML =
      '<span class="cross-presets-label">快捷组合</span>' +
      modelPresets
        .map(
          (preset) =>
            '<button type="button" data-cross-preset="' +
            e(preset.id) +
            '" aria-pressed="' +
            String(preset.models.join(",") === chosenKey) +
            '">' +
            e(preset.label) +
            "</button>",
        )
        .join("");
  }

  function topicPromptFor(topic) {
    const topicPrompts = data.prompts.filter((p) => p.topicId === topic.id);
    return topicPrompts.at(-1)?.id || "";
  }

  function bestRunFor(topic, promptId, modelId) {
    const samePrompt = data.runs
      .filter(
        (r) =>
          r.topicId === topic.id &&
          r.modelId === modelId &&
          (!promptId || r.promptId === promptId),
      )
      .sort(U.compareRunScores);
    if (samePrompt.length) return { run: samePrompt[0], count: samePrompt.length };
    const fallback = data.runs
      .filter((r) => r.topicId === topic.id && r.modelId === modelId)
      .sort(U.compareRunScores);
    return fallback.length
      ? { run: fallback[0], count: fallback.length, otherPrompt: true }
      : null;
  }

  function metricFor(run, isEngineering) {
    if (!run) return null;
    if (isEngineering) return U.engineeringRate(run);
    return U.scoreValue(run);
  }

  function deltaBadgeHTML(cell, slotIndex, isEngineering) {
    if (slotIndex === 0) {
      return '<span class="batch-delta is-base">基线</span>';
    }
    if (cell.crossPrompt) {
      return '<span class="batch-delta is-cross" title="提示词版本与基线 A 不同，不直接计算分差">跨版</span>';
    }
    if (cell.delta === null || cell.delta === undefined) return "";
    const tone =
      cell.delta > 0 ? "is-up" : cell.delta < 0 ? "is-down" : "is-flat";
    const text =
      cell.delta === 0
        ? "持平"
        : B.formatDelta(cell.delta, isEngineering);
    return `<span class="batch-delta ${tone}" aria-label="相对基线 A 差值 ${e(text)}">${e(text)}</span>`;
  }

  function captureStateBadge(run) {
    const status = run.score?.status;
    if (status === "insufficient") return "证据不足";
    if (status === "unavailable") return "无预览";
    const cs = run.score?.captureState;
    if (cs === "result") return "结果态";
    if (cs === "partial") return "部分态";
    if (cs === "initial") return "初态上限";
    if (cs === "blocked") return "受阻";
    return "";
  }

  function cellImageURL(run) {
    const cover = U.screenshotCoverVariants(run);
    return (
      (cover.length
        ? U.screenshotCoverURL(run, 240)
        : U.screenshotThumbnailURL(run, 240)) || U.screenshotURL(run)
    );
  }

  function renderModelCell(entry, model, slotIndex, isEngineering, isLeader) {
    const mobileHeader = `<div class="cross-cell-model-label"><span class="cross-slot-tag">${"ABCD"[slotIndex]}</span><strong>${e(model.label)}</strong></div>`;
    if (!entry) {
      return `<td class="cross-model-cell cross-cell-empty">${mobileHeader}<span class="cross-empty-dash">未测试</span></td>`;
    }
    const { run, count, otherPrompt } = entry;
    const href = U.previewURL(run);
    const image = cellImageURL(run);
    const scoreVal = U.scoreValue(run);
    const er = run.engineeringReport;
    const scoreBadge =
      scoreVal !== null
        ? `<span class="cross-score${isLeader ? " is-leader" : ""}">${scoreVal}/100</span>`
        : er
          ? `<span class="cross-score${isLeader ? " is-leader" : ""}">${run.legacySuite ? "历史 v"+run.suiteVersion+" · " : ""}${er.passed}/${er.total} · ${er.passRate}%</span>`
          : '<span class="cross-score cross-score-muted">未评分</span>';
    const media = image
      ? href
        ? `<a class="cross-thumb" href="${e(href)}" target="_blank" rel="noopener" aria-label="打开 ${e(U.runSummary(data, run))} 实时预览"><img loading="lazy" decoding="async" src="${e(image)}" alt="${e(run.title)} 实际截图"><span class="cross-thumb-cta" aria-hidden="true">实时预览 ↗</span></a>`
        : `<a class="cross-thumb" href="${e(U.captureURL(run))}"><img loading="lazy" decoding="async" src="${e(image)}" alt="${e(run.title)} 实际截图"></a>`
      : er
        ? `<a class="cross-eng-box ${er.passed === er.total ? "eng-tone-pass" : "eng-tone-warn"}" href="${e(href || U.documentURL(run))}" target="_blank" rel="noopener"><strong>${er.passed}/${er.total}</strong>${U.engineeringCaseStrip(run)}</a>`
        : '<div class="cross-thumb-none">无截图</div>';
    return `<td class="cross-model-cell${isLeader ? " cross-cell-leader" : ""}" data-cell-model="${e(run.modelId)}" data-cell-run="${e(run.id)}">
      ${mobileHeader}
      <div class="cross-cell-card">
        ${media}
        <div class="cross-cell-meta">
          ${scoreBadge}
          <span class="cross-cell-effort">${e(U.effortLabel(run.effort))}${count > 1 ? ` · 共 ${count} 条` : ""}</span>
        </div>
        ${otherPrompt ? `<span class="cross-prompt-note">提示词 ${e(run.promptId)}</span>` : ""}
        <div class="cross-cell-links">
          ${href ? `<a class="cross-cell-live" href="${e(href)}" target="_blank" rel="noopener">${isEngineering ? "验证报告 ↗" : "实时预览 ↗"}</a>` : '<span class="cross-empty-dash">无预览</span>'}
          <a href="${e(U.documentURL(run))}">记录</a>
        </div>
      </div>
    </td>`;
  }

  function renderBatchCell(row, cell, cohort, slotIndex, isLeader) {
    const mobileHeader = `<div class="cross-cell-model-label"><span class="cross-slot-tag">${"ABCD"[slotIndex]}</span><strong>${e(cohort.shortLabel)}</strong></div>`;
    if (!cell) {
      const archivedNote = U.isTopicArchived(row.topic) ? "本批未测（已归档）" : "本批未测";
      return `<td class="cross-model-cell cross-cell-empty">${mobileHeader}<span class="cross-empty-dash">${archivedNote}</span></td>`;
    }
    const { run, count, dimDeltas } = cell;
    const href = U.previewURL(run);
    const image = cellImageURL(run);
    const scoreVal = U.scoreValue(run);
    const er = run.engineeringReport;
    const stateLabel = captureStateBadge(run);
    const scoreBadge =
      scoreVal !== null
        ? `<span class="cross-score${isLeader ? " is-leader" : ""}">${scoreVal}/100</span>`
        : er
          ? `<span class="cross-score${isLeader ? " is-leader" : ""}">${run.legacySuite ? "历史 v"+run.suiteVersion+" · " : ""}${er.passed}/${er.total} · ${er.passRate}%</span>`
          : `<span class="cross-score cross-score-muted">${e(stateLabel || "未评分")}</span>`;

    const media = image
      ? `<button type="button" class="cross-thumb cross-thumb-button" data-batch-preview="${e(row.topic.id)}" aria-label="对比 ${e(row.topic.title)} 各批预览图"><img loading="lazy" decoding="async" src="${e(image)}" alt="${e(run.title)} 实际截图"><span class="cross-thumb-cta" aria-hidden="true">大图对比</span></button>`
      : er
        ? `<a class="cross-eng-box ${er.passed === er.total ? "eng-tone-pass" : "eng-tone-warn"}" href="${e(href || U.documentURL(run))}" target="_blank" rel="noopener"><strong>${er.passed}/${er.total}</strong>${U.engineeringCaseStrip(run)}</a>`
        : '<div class="cross-thumb-none">无截图</div>';

    let dimsHTML = "";
    if (state.dims && !row.isEngineering && run.score?.dimensions) {
      dimsHTML =
        '<div class="batch-dim-strip">' +
        B.DIMENSION_LABELS.map(([key, shortName, maxVal]) => {
          const val = run.score.dimensions[key];
          if (typeof val !== "number") return "";
          const d = dimDeltas && typeof dimDeltas[key] === "number" ? dimDeltas[key] : null;
          const dText = d === null || d === 0 ? "" : (d > 0 ? `+${d}` : String(d));
          const dClass = d > 0 ? "is-up" : d < 0 ? "is-down" : "";
          return `<span class="batch-dim-item">${shortName} <strong>${val}</strong>/${maxVal}${dText ? ` <em class="${dClass}">${dText}</em>` : ""}</span>`;
        }).join("") +
        "</div>";
    }

    return `<td class="cross-model-cell${isLeader ? " cross-cell-leader" : ""}" data-cell-model="${e(run.modelId)}" data-cell-run="${e(run.id)}">
      ${mobileHeader}
      <div class="cross-cell-card">
        ${media}
        <div class="cross-cell-meta">
          <div class="batch-score-pair">${scoreBadge}${deltaBadgeHTML(cell, slotIndex, row.isEngineering)}</div>
          <span class="cross-cell-effort">${e(stateLabel ? `${stateLabel} · ` : "")}${e(run.date || "")}${count > 1 ? ` · 共 ${count} 条` : ""}</span>
        </div>
        ${dimsHTML}
        <div class="cross-cell-links">
          ${href ? `<a class="cross-cell-live" href="${e(href)}" target="_blank" rel="noopener">${row.isEngineering ? "验证报告 ↗" : "实时预览 ↗"}</a>` : '<span class="cross-empty-dash">无预览</span>'}
          <a href="${e(U.documentURL(run))}">记录</a>
        </div>
      </div>
    </td>`;
  }

  function renderHeaderCopy() {
    document.querySelectorAll("[data-matrix-mode]").forEach((btn) => {
      btn.setAttribute(
        "aria-pressed",
        String(btn.dataset.matrixMode === state.mode),
      );
    });
    const isBatch = state.mode === "batch";
    $("cross-eyebrow").textContent = isBatch
      ? "批次迭代对比 · 全案例评分与预览图对照"
      : "横向能力矩阵 · 按案例并排观察";
    $("cross-title").textContent = isBatch
      ? "测试批次 × 全部案例"
      : "自选模型 × 全部案例";
    $("cross-desc").textContent = isBatch
      ? "直接选择 2 至 4 批实验记录（默认以 A 为基线），横向对比全案例得分涨跌 Δ、五维分项、批次消耗与预览截图，并支持点击开启多批大图对照。"
      : "任选 2 至 4 个模型，逐案例对比实际产出并一键进入双栏/四宫格实时对比。每行仅在同一任务版本内比较，不跨任务计算总分。";
    $("matrix-common-label").textContent = isBatch
      ? "仅看至少 2 批共同覆盖的案例"
      : "仅看至少 2 个已选模型共同覆盖的案例";
    $("matrix-dims-wrap").hidden = !isBatch;
    $("matrix-swap-batches").hidden = !isBatch;
  }

  function renderBatchMode() {
    populateBatchPickers();
    renderPresets();
    const chosenIds = selectedBatchIds();
    const selectedCohorts = chosenIds.map((id) => cohortMap.get(id)).filter(Boolean);
    const result = B.compareBatches(data, selectedCohorts, state);
    lastBatchComparison = result;

    $("cross-status").textContent =
      `已选 ${selectedCohorts.length} 批实验 · 显示 ${result.rows.length} 个案例`;

    $("cross-summary").innerHTML = result.summaries
      .map((item) => {
        const { cohort, colIdx } = item;
        const slotRole = colIdx === 0 ? "A · 基线" : colIdx === 1 ? "B · 对比" : "ABCD"[colIdx];
        const avgLine =
          item.commonVisualAvg !== null
            ? `<span>共同视觉均分（${item.commonVisualCount} 题） <strong>${item.commonVisualAvg}</strong>${
                item.commonVisualDelta !== null
                  ? ` <em class="batch-delta ${item.commonVisualDelta > 0 ? "is-up" : item.commonVisualDelta < 0 ? "is-down" : "is-flat"}">${item.commonVisualDelta > 0 ? "+" : ""}${item.commonVisualDelta}</em>`
                  : ""
              }</span>`
            : "";
        const engLine =
          item.commonEngAvg !== null
            ? `<span>共同工程均率（${item.commonEngCount} 题） <strong>${item.commonEngAvg}%</strong>${
                item.commonEngDelta !== null
                  ? ` <em class="batch-delta ${item.commonEngDelta > 0 ? "is-up" : item.commonEngDelta < 0 ? "is-down" : "is-flat"}">${item.commonEngDelta > 0 ? "+" : ""}${item.commonEngDelta}%</em>`
                  : ""
              }</span>`
            : "";
        const wtlLine =
          colIdx > 0 && item.wins + item.ties + item.losses > 0
            ? `<span>较基线 A <strong class="batch-wtl-win">胜 ${item.wins}</strong> · 平 ${item.ties} · <strong class="batch-wtl-loss">负 ${item.losses}</strong></span>`
            : "";
        return `<div class="cross-summary-card">
          <div class="cross-summary-head">
            <span class="cross-slot-tag">${"ABCD"[colIdx]}</span>
            <strong><a href="model.html?id=${e(cohort.modelId)}">${e(cohort.shortLabel)}</a></strong>
            <span class="cross-summary-provider">${e(slotRole)}</span>
          </div>
          <div class="cross-summary-meta">${e(cohort.dateRange)} · ${e(cohort.costText)}</div>
          <div class="cross-summary-stats">
            <span>覆盖 <strong>${item.covered}/${item.totalVisible}</strong> 案例</span>
            ${avgLine}
            ${engLine}
            ${wtlLine}
          </div>
        </div>`;
      })
      .join("");

    if (!result.rows.length) {
      $("cross-matrix").innerHTML =
        '<div class="cross-empty"><h2>当前筛选范围没有匹配案例</h2><p>可以取消“仅看共同覆盖”或切换案例测试状态与轨道。</p></div>';
      return;
    }

    $("cross-matrix").innerHTML =
      '<div class="cross-table-scroll" tabindex="0" aria-label="批次迭代全案例对比表"><table class="cross-matrix-table"><thead><tr><th scope="col" class="cross-topic-col">案例 / 评分与预览对照</th>' +
      selectedCohorts
        .map((c, idx) => {
          const role = idx === 0 ? "基线 A" : idx === 1 ? "对比 B" : "ABCD"[idx];
          return `<th scope="col"><span class="cross-slot-tag">${"ABCD"[idx]}</span> ${e(c.shortLabel)}<small>${e(role)} · ${e(c.date)} · ${e(c.costText)}</small></th>`;
        })
        .join("") +
      "</tr></thead><tbody>" +
      result.rows
        .map((row) => {
          const previewBtn =
            !row.isEngineering && row.snapshotCount >= 1
              ? `<button type="button" class="button primary cross-row-compare batch-preview-btn" data-batch-preview="${e(row.topic.id)}">对比预览图 (${row.snapshotCount})</button>`
              : "";
          const liveLink = row.liveCompareHref
            ? `<a class="cross-row-topic-link" href="${e(row.liveCompareHref)}">${row.liveCount > 2 ? `四宫格实时对比 (${row.liveCount}) →` : "实时对比 →"}</a>`
            : row.snapshotCompareHref
              ? `<a class="cross-row-topic-link" href="${e(row.snapshotCompareHref)}">截图工作区 →</a>`
              : `<a class="cross-row-topic-link" href="topic.html?id=${e(row.topic.id)}">查看案例 →</a>`;
          return `<tr class="cross-topic-row" data-cross-topic="${e(row.topic.id)}">
            <th scope="row" class="cross-topic-cell">
              <div class="cross-topic-head">
                <a class="cross-topic-title" href="topic.html?id=${e(row.topic.id)}">${e(row.topic.title)}</a>
                <div class="cross-topic-badges">
                  ${U.complexityBadge(row.topic)}
                  ${U.evaluationTrackBadge(row.topic)}
                  ${U.isTopicArchived(row.topic) ? '<span class="cross-prompt-pill">已归档</span>' : ""}
                  ${row.comparablePrompt ? `<span class="cross-prompt-pill">${e(row.comparablePrompt)}</span>` : ""}
                </div>
              </div>
              <p class="cross-topic-desc">${e(row.topic.description)}</p>
              <div class="batch-row-actions">
                ${previewBtn}
                ${liveLink}
              </div>
            </th>
            ${row.cells
              .map((cell, idx) => {
                const isLeader =
                  Boolean(cell) &&
                  row.hasSpread &&
                  row.bestVal !== null &&
                  cell.metric === row.bestVal;
                return renderBatchCell(
                  row,
                  cell,
                  selectedCohorts[idx],
                  idx,
                  isLeader,
                );
              })
              .join("")}
          </tr>`;
        })
        .join("") +
      "</tbody></table></div>";
  }

  function renderModelMode() {
    populateModelPickers();
    renderPresets();
    const chosen = selectedModelIds();
    const visibleTopics = data.topics
      .filter((t) => {
        if (state.testing === "active" && U.isTopicArchived(t)) return false;
        if (state.testing === "archived" && !U.isTopicArchived(t)) return false;
        if (state.track === "visual" && t.evaluationTrack === "engineering")
          return false;
        if (
          state.track === "engineering" &&
          t.evaluationTrack !== "engineering"
        )
          return false;
        return true;
      })
      .sort((a, b) => U.compareTopics(a, b, data.runs, "complexity"));

    const rows = visibleTopics
      .map((topic) => {
        const promptId = topicPromptFor(topic);
        const isEngineering = topic.evaluationTrack === "engineering";
        const entries = chosen.map((mid) => bestRunFor(topic, promptId, mid));
        const coveredCount = entries.filter(Boolean).length;
        const comparableScores = entries
          .map((entry) =>
            entry && !entry.otherPrompt
              ? metricFor(entry.run, isEngineering)
              : null,
          )
          .filter((v) => v !== null);
        const bestVal =
          comparableScores.length >= 2 ? Math.max(...comparableScores) : null;
        const liveRuns = entries
          .filter(
            (entry) =>
              entry &&
              !entry.otherPrompt &&
              U.liveEligible(data, entry.run),
          )
          .map((entry) => entry.run);
        let compareHref = "";
        if (liveRuns.length >= 2) {
          const qp = new URLSearchParams();
          ["left", "right", "third", "fourth"].forEach((slot, idx) => {
            if (liveRuns[idx]) qp.set(slot, liveRuns[idx].id);
          });
          if (liveRuns.length > 2) qp.set("layout", "quad");
          compareHref = "compare.html?" + qp.toString();
        }
        return {
          topic,
          promptId,
          isEngineering,
          entries,
          coveredCount,
          bestVal,
          compareHref,
          liveCount: liveRuns.length,
        };
      })
      .filter((row) => !state.common || row.coveredCount >= 2);

    $("cross-status").textContent =
      `已选 ${chosen.length} 个模型 · 显示 ${rows.length} 个案例`;

    $("cross-summary").innerHTML = chosen
      .map((mid, colIndex) => {
        const model = modelMap.get(mid);
        const covered = rows.filter((r) => Boolean(r.entries[colIndex])).length;
        const leads = rows.filter((r) => {
          const entry = r.entries[colIndex];
          if (!entry || entry.otherPrompt || r.bestVal === null) return false;
          return metricFor(entry.run, r.isEngineering) === r.bestVal;
        }).length;
        return `<div class="cross-summary-card">
          <div class="cross-summary-head">
            <span class="cross-slot-tag">${"ABCD"[colIndex]}</span>
            <strong><a href="model.html?id=${e(model.id)}">${e(model.label)}</a></strong>
            <span class="cross-summary-provider">${e(model.provider || "未知厂商")}</span>
          </div>
          <div class="cross-summary-stats">
            <span>覆盖 <strong>${covered}/${rows.length}</strong> 案例</span>
            <span>同题领先 <strong>${leads}</strong> 项</span>
          </div>
        </div>`;
      })
      .join("");

    if (!rows.length) {
      $("cross-matrix").innerHTML =
        '<div class="cross-empty"><h2>当前筛选范围没有匹配案例</h2><p>可以关闭“仅看共同覆盖”或切换案例测试状态与轨道。</p></div>';
      return;
    }

    $("cross-matrix").innerHTML =
      '<div class="cross-table-scroll" tabindex="0" aria-label="跨案例模型横向对比表"><table class="cross-matrix-table"><thead><tr><th scope="col" class="cross-topic-col">案例 / 一键实时对比</th>' +
      chosen
        .map((mid, idx) => {
          const model = modelMap.get(mid);
          return `<th scope="col"><span class="cross-slot-tag">${"ABCD"[idx]}</span> ${e(model.label)}<small>${e(model.provider || "未知厂商")}</small></th>`;
        })
        .join("") +
      "</tr></thead><tbody>" +
      rows
        .map((row) => {
          const compareBtn = row.compareHref
            ? `<a class="button primary cross-row-compare" href="${e(row.compareHref)}">${row.liveCount > 2 ? `四宫格对比 (${row.liveCount}) →` : "双栏实时对比 →"}</a>`
            : `<a class="cross-row-topic-link" href="topic.html?id=${e(row.topic.id)}">查看本案例 →</a>`;
          return `<tr class="cross-topic-row" data-cross-topic="${e(row.topic.id)}">
            <th scope="row" class="cross-topic-cell">
              <div class="cross-topic-head">
                <a class="cross-topic-title" href="topic.html?id=${e(row.topic.id)}">${e(row.topic.title)}</a>
                <div class="cross-topic-badges">
                  ${U.complexityBadge(row.topic)}
                  ${U.evaluationTrackBadge(row.topic)}
                  ${row.promptId ? `<span class="cross-prompt-pill">${e(row.promptId)}</span>` : ""}
                </div>
              </div>
              <p class="cross-topic-desc">${e(row.topic.description)}</p>
              ${compareBtn}
            </th>
            ${row.entries
              .map((entry, idx) => {
                const val =
                  entry && !entry.otherPrompt
                    ? metricFor(entry.run, row.isEngineering)
                    : null;
                const isLeader =
                  row.bestVal !== null && val !== null && val === row.bestVal;
                return renderModelCell(
                  entry,
                  modelMap.get(chosen[idx]),
                  idx,
                  row.isEngineering,
                  isLeader,
                );
              })
              .join("")}
          </tr>`;
        })
        .join("") +
      "</tbody></table></div>";
  }

  function render() {
    renderHeaderCopy();
    document.querySelectorAll("[data-cross-testing]").forEach((btn) => {
      btn.setAttribute(
        "aria-pressed",
        String(btn.dataset.crossTesting === state.testing),
      );
    });
    document.querySelectorAll("[data-cross-track]").forEach((btn) => {
      btn.setAttribute(
        "aria-pressed",
        String(btn.dataset.crossTrack === state.track),
      );
    });
    $("matrix-common-only").checked = state.common;
    $("matrix-show-dims").checked = state.dims;

    if (state.mode === "batch" && B) {
      renderBatchMode();
      if (state.dims && !dimsRequested) {
        const missing = lastBatchComparison.rows
          .filter((r) => !r.isEngineering)
          .flatMap((r) => r.cells.filter(Boolean).map((c) => c.run))
          .filter((r) => !r.detailsLoaded);
        if (missing.length) {
          dimsRequested = true;
          U.ensureDetails(data, missing)
            .then(() => {
              if (state.mode === "batch" && state.dims) renderBatchMode();
            })
            .catch(() => {});
        }
      }
    } else {
      renderModelMode();
    }
  }

  function renderPreviewDialog() {
    const dialog = $("batch-preview-dialog");
    if (!dialog || !lastBatchComparison) return;
    const rows = lastBatchComparison.rows.filter(
      (r) => !r.isEngineering && r.snapshotCount >= 1,
    );
    const idx = rows.findIndex((r) => r.topic.id === previewState.topicId);
    const row = idx >= 0 ? rows[idx] : rows[0];
    if (!row) return;
    previewState.topicId = row.topic.id;

    const chosenIds = selectedBatchIds();
    const selectedCohorts = chosenIds.map((id) => cohortMap.get(id)).filter(Boolean);
    $("batch-preview-title").textContent = row.topic.title;
    $("batch-preview-meta").textContent =
      `预览图与评分对比 · 第 ${Math.max(idx, 0) + 1} / ${rows.length} 案例`;
    $("batch-preview-prev").disabled = idx <= 0;
    $("batch-preview-next").disabled = idx < 0 || idx >= rows.length - 1;

    // 汇总本行各批次已采集的共有帧 ID，支持一键全列同步切换桌面首屏 / 结果态 / 手机首屏。
    const frameCounts = new Map();
    for (const cell of row.cells) {
      if (!cell) continue;
      const seen = new Set();
      for (const frame of U.captureFrames(cell.run)) {
        if (frame.id === "selected-cover" || seen.has(frame.id)) continue;
        seen.add(frame.id);
        frameCounts.set(frame.id, (frameCounts.get(frame.id) || 0) + 1);
      }
    }
    const commonFrames = [...frameCounts.entries()]
      .filter(([, cnt]) => cnt >= 1)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([fid]) => fid);

    $("batch-preview-toolbar").innerHTML =
      '<div class="segments" role="group" aria-label="同步切换全部批次截图帧">' +
      `<button type="button" data-sync-frame="" aria-pressed="${String(!previewState.globalFrameId)}">各自封面</button>` +
      commonFrames
        .map(
          (fid) =>
            `<button type="button" data-sync-frame="${e(fid)}" aria-pressed="${String(previewState.globalFrameId === fid)}">${e(U.captureFrameLabel({ id: fid }, null))}</button>`,
        )
        .join("") +
      "</div>" +
      `<div class="batch-preview-tools-right">` +
      `<button type="button" id="batch-preview-zoom" aria-pressed="${String(previewState.zoomed)}">${previewState.zoomed ? "适应窗口" : "放大原图"}</button>` +
      (row.liveCompareHref
        ? `<a class="button primary" href="${e(row.liveCompareHref)}">进入实时对比 →</a>`
        : "") +
      `</div>`;

    $("batch-preview-status").textContent = previewState.loading
      ? "正在加载全部采样帧与五维评审细则…"
      : previewState.loadError
        ? previewState.loadError
        : "点击任意列下拉框可单独查看补拍或交互态截图；右侧直接显示相对基线 A 的得分变化。";

    const grid = $("batch-preview-grid");
    grid.dataset.cols = String(Math.min(4, Math.max(2, selectedCohorts.length)));
    grid.innerHTML = selectedCohorts
      .map((cohort, colIdx) => {
        const cell = row.cells[colIdx];
        const role = colIdx === 0 ? "A · 基线" : colIdx === 1 ? "B · 对比" : "ABCD"[colIdx];
        if (!cell) {
          return `<article class="batch-preview-col batch-preview-col-empty">
            <header><strong><span class="cross-slot-tag">${"ABCD"[colIdx]}</span> ${e(cohort.shortLabel)}</strong><span>${e(role)}</span></header>
            <p class="cross-empty-dash">该批次未覆盖此案例。</p>
          </article>`;
        }
        const run = cell.run;
        const frames = U.captureFrames(run);
        const preferredFrame =
          previewState.perSlotFrame[colIdx] ||
          previewState.globalFrameId ||
          "";
        const activeFrame =
          frames.find((f) => f.id === preferredFrame) ||
          frames.find((f) => f.file === U.screenshotURL(run)) ||
          frames[0] ||
          null;
        const imgSrc = activeFrame?.file || U.screenshotURL(run);
        const scoreVal = U.scoreValue(run);
        const stateText = captureStateBadge(run);
        const dims = run.score?.dimensions;
        const obs = run.score?.observations;
        const frameSelect =
          frames.length > 1
            ? `<label class="batch-frame-picker">截图帧<select data-preview-slot="${colIdx}">` +
              frames
                .map(
                  (f) =>
                    `<option value="${e(f.id)}"${activeFrame && f.id === activeFrame.id ? " selected" : ""}>${e(U.captureFrameLabel(f, run))}${f.width && f.height ? ` (${f.width}×${f.height})` : ""}</option>`,
                )
                .join("") +
              "</select></label>"
            : "";

        return `<article class="batch-preview-col">
          <header>
            <div class="batch-preview-col-title">
              <span class="cross-slot-tag">${"ABCD"[colIdx]}</span>
              <strong>${e(cohort.shortLabel)}</strong>
              <span class="cross-cell-effort">${e(cohort.date)}</span>
            </div>
            <div class="batch-score-pair">
              <span class="cross-score">${scoreVal !== null ? `${scoreVal}/100` : e(stateText || "未评分")}</span>
              ${deltaBadgeHTML(cell, colIdx, false)}
              ${stateText ? `<span class="cross-prompt-pill">${e(stateText)}</span>` : ""}
            </div>
          </header>
          ${frameSelect}
          <div class="batch-preview-stage${previewState.zoomed ? " is-zoomed" : ""}">
            ${imgSrc ? `<img src="${e(imgSrc)}" alt="${e(run.title)} ${e(cohort.shortLabel)} 截图" />` : '<div class="cross-thumb-none">无截图证据</div>'}
          </div>
          ${
            dims
              ? `<ul class="batch-preview-dims">${B.DIMENSION_LABELS.map(([key, shortName, maxVal]) => {
                  const val = dims[key];
                  const d = cell.dimDeltas && typeof cell.dimDeltas[key] === "number" ? cell.dimDeltas[key] : null;
                  const dText = d === null || d === 0 ? "" : d > 0 ? `+${d}` : String(d);
                  const dClass = d > 0 ? "is-up" : d < 0 ? "is-down" : "";
                  return `<li><span>${shortName}</span><strong>${val ?? "-"}/${maxVal}</strong>${dText ? `<em class="${dClass}">${dText}</em>` : ""}</li>`;
                }).join("")}</ul>`
              : ""
          }
          ${obs?.taskCoverage ? `<p class="batch-preview-obs">${e(obs.taskCoverage)}</p>` : ""}
          <div class="cross-cell-links">
            ${imgSrc ? `<a href="${e(imgSrc)}" target="_blank" rel="noopener">打开原图 ↗</a>` : ""}
            ${U.previewURL(run) ? `<a class="cross-cell-live" href="${e(U.previewURL(run))}" target="_blank" rel="noopener">实时预览 ↗</a>` : ""}
            <a href="${e(U.captureURL(run))}">全部截图集</a>
            <a href="${e(U.documentURL(run))}">详细记录</a>
          </div>
        </article>`;
      })
      .join("");
  }

  async function openPreviewDialog(topicId) {
    if (!lastBatchComparison) return;
    const row = lastBatchComparison.rows.find((r) => r.topic.id === topicId);
    if (!row) return;
    previewState = {
      topicId,
      globalFrameId: "",
      perSlotFrame: {},
      zoomed: false,
      loading: true,
      loadError: "",
    };
    const dialog = $("batch-preview-dialog");
    renderPreviewDialog();
    if (!dialog.open) dialog.showModal();
    const rowRuns = row.cells.filter(Boolean).map((c) => c.run);
    try {
      await U.ensureDetails(data, rowRuns);
      previewState.loading = false;
    } catch {
      previewState.loading = false;
      previewState.loadError =
        "离线文件协议下仅展示已选封面图；通过 HTTP 服务浏览可加载全部多帧截图与五维评审观察。";
    }
    if (dialog.open && previewState.topicId === topicId) {
      renderPreviewDialog();
    }
  }

  $("cross-pickers").addEventListener("change", (event) => {
    const slot = event.target.dataset.matrixSlot;
    if (slot === undefined) return;
    if (state.mode === "batch") {
      state.batches[Number(slot)] = event.target.value;
    } else {
      state.slots[Number(slot)] = event.target.value;
    }
    updateURL();
    render();
  });

  $("cross-presets").addEventListener("click", (event) => {
    const btn = event.target.closest("[data-cross-preset]");
    if (!btn) return;
    if (state.mode === "batch") {
      const preset = batchPresets.find((p) => p.id === btn.dataset.crossPreset);
      if (!preset) return;
      state.batches = [
        preset.batches[0] || "",
        preset.batches[1] || "",
        preset.batches[2] || "",
        preset.batches[3] || "",
      ];
    } else {
      const preset = modelPresets.find((p) => p.id === btn.dataset.crossPreset);
      if (!preset) return;
      state.slots = [
        preset.models[0] || "",
        preset.models[1] || "",
        preset.models[2] || "",
        preset.models[3] || "",
      ];
    }
    updateURL();
    render();
  });

  document.addEventListener("click", (event) => {
    const modeBtn = event.target.closest("[data-matrix-mode]");
    if (modeBtn) {
      const nextMode = modeBtn.dataset.matrixMode;
      if (nextMode !== state.mode) {
        state.mode = nextMode;
        state.testing = nextMode === "batch" ? "all" : "active";
        updateURL();
        render();
      }
      return;
    }
    const testingBtn = event.target.closest("[data-cross-testing]");
    if (testingBtn) {
      state.testing = testingBtn.dataset.crossTesting;
      updateURL();
      render();
      return;
    }
    const trackBtn = event.target.closest("[data-cross-track]");
    if (trackBtn) {
      state.track = trackBtn.dataset.crossTrack;
      updateURL();
      render();
      return;
    }
    const previewBtn = event.target.closest("[data-batch-preview]");
    if (previewBtn) {
      openPreviewDialog(previewBtn.dataset.batchPreview);
      return;
    }
    const syncFrameBtn = event.target.closest("[data-sync-frame]");
    if (syncFrameBtn) {
      previewState.globalFrameId = syncFrameBtn.dataset.syncFrame || "";
      previewState.perSlotFrame = {};
      renderPreviewDialog();
      return;
    }
    if (event.target.id === "batch-preview-zoom") {
      previewState.zoomed = !previewState.zoomed;
      renderPreviewDialog();
    }
  });

  $("matrix-common-only").addEventListener("change", (event) => {
    state.common = event.target.checked;
    updateURL();
    render();
  });

  $("matrix-show-dims").addEventListener("change", (event) => {
    state.dims = event.target.checked;
    if (state.dims) dimsRequested = false;
    updateURL();
    render();
  });

  $("matrix-swap-batches").addEventListener("click", () => {
    if (state.mode !== "batch") return;
    [state.batches[0], state.batches[1]] = [state.batches[1], state.batches[0]];
    updateURL();
    render();
  });

  $("batch-preview-close").addEventListener("click", () => {
    $("batch-preview-dialog").close();
  });

  $("batch-preview-prev").addEventListener("click", () => {
    if (!lastBatchComparison) return;
    const rows = lastBatchComparison.rows.filter(
      (r) => !r.isEngineering && r.snapshotCount >= 1,
    );
    const idx = rows.findIndex((r) => r.topic.id === previewState.topicId);
    if (idx > 0) openPreviewDialog(rows[idx - 1].topic.id);
  });

  $("batch-preview-next").addEventListener("click", () => {
    if (!lastBatchComparison) return;
    const rows = lastBatchComparison.rows.filter(
      (r) => !r.isEngineering && r.snapshotCount >= 1,
    );
    const idx = rows.findIndex((r) => r.topic.id === previewState.topicId);
    if (idx >= 0 && idx < rows.length - 1) {
      openPreviewDialog(rows[idx + 1].topic.id);
    }
  });

  $("batch-preview-grid").addEventListener("change", (event) => {
    const slot = event.target.dataset.previewSlot;
    if (slot === undefined) return;
    previewState.perSlotFrame[Number(slot)] = event.target.value;
    renderPreviewDialog();
  });

  $("cross-share").addEventListener("click", async () => {
    const btn = $("cross-share");
    const url = location.href;
    try {
      await navigator.clipboard.writeText(url);
      btn.textContent = "已复制链接 ✓";
    } catch {
      btn.textContent = "请从地址栏复制";
    }
    setTimeout(() => {
      btn.textContent = "复制分享链接";
    }, 1800);
  });

  window.addEventListener("popstate", () => {
    state = parseState(location.search);
    render();
  });

  render();
  U.initNavMore();
})();
