(function () {
  "use strict";
  const data = window.ARCHIVE,
    U = window.ArchiveUI,
    e = U.escape;
  const $ = (id) => document.getElementById(id);

  const activeTopicIds = new Set(
    data.topics.filter((t) => !U.isTopicArchived(t)).map((t) => t.id),
  );
  const models = [...data.models]
    .filter((m) => data.runs.some((r) => r.modelId === m.id))
    .sort(U.compareModels);
  const modelMap = new Map(models.map((m) => [m.id, m]));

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

  function buildPresets() {
    const presets = [{ id: "flagships", label: "各厂最新旗舰 (4)", models: defaultModels() }];
    const byProvider = new Map();
    for (const m of models) {
      if (!m.provider || activeCoverageCount(m.id) < 3) continue;
      if (!byProvider.has(m.provider)) byProvider.set(m.provider, []);
      byProvider.get(m.provider).push(m);
    }
    for (const [provider, list] of byProvider) {
      if (list.length >= 2) {
        presets.push({
          id: "provider-" + provider.toLowerCase(),
          label: provider + " 代际演进",
          models: list.slice(0, 4).map((m) => m.id),
        });
      }
    }
    return presets.slice(0, 6);
  }

  const presets = buildPresets();

  function parseState(search) {
    const p = new URLSearchParams(search);
    const rawModels = (p.get("models") || "")
      .split(",")
      .map((s) => s.trim())
      .filter((id) => modelMap.has(id));
    const unique = [...new Set(rawModels)].slice(0, 4);
    const slots = unique.length >= 2 ? unique : defaultModels();
    return {
      slots: [slots[0] || "", slots[1] || "", slots[2] || "", slots[3] || ""],
      testing: ["active", "all", "archived"].includes(p.get("testing"))
        ? p.get("testing")
        : "active",
      track: ["", "visual", "engineering"].includes(p.get("track"))
        ? p.get("track")
        : "",
      common: p.get("common") === "1",
    };
  }

  let state = parseState(location.search);

  function selectedModelIds() {
    const out = [];
    for (const id of state.slots) {
      if (id && modelMap.has(id) && !out.includes(id)) out.push(id);
    }
    return out;
  }

  function updateURL(replace = false) {
    const p = new URLSearchParams();
    const chosen = selectedModelIds();
    if (chosen.length) p.set("models", chosen.join(","));
    if (state.testing !== "active") p.set("testing", state.testing);
    if (state.track) p.set("track", state.track);
    if (state.common) p.set("common", "1");
    const qs = p.toString();
    history[replace ? "replaceState" : "pushState"](
      null,
      "",
      qs ? "?" + qs : location.pathname,
    );
  }

  function populatePickers() {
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

  function renderPresets() {
    const chosenKey = selectedModelIds().join(",");
    $("cross-presets").innerHTML =
      '<span class="cross-presets-label">快捷组合</span>' +
      presets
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
    if (isEngineering) return run.engineeringReport?.passRate ?? null;
    return U.scoreValue(run);
  }

  function renderCell(entry, model, slotIndex, isEngineering, isLeader) {
    const mobileHeader = `<div class="cross-cell-model-label"><span class="cross-slot-tag">${"ABCD"[slotIndex]}</span><strong>${e(model.label)}</strong></div>`;
    if (!entry) {
      return `<td class="cross-model-cell cross-cell-empty">${mobileHeader}<span class="cross-empty-dash">未测试</span></td>`;
    }
    const { run, count, otherPrompt } = entry;
    const href = U.previewURL(run);
    const cover = U.screenshotCoverVariants(run);
    const image =
      (cover.length
        ? U.screenshotCoverURL(run, 240)
        : U.screenshotThumbnailURL(run, 240)) || U.screenshotURL(run);
    const scoreVal = U.scoreValue(run);
    const er = run.engineeringReport;
    const scoreBadge =
      scoreVal !== null
        ? `<span class="cross-score${isLeader ? " is-leader" : ""}">${scoreVal}/100</span>`
        : er
          ? `<span class="cross-score${isLeader ? " is-leader" : ""}">${er.passed}/${er.total} · ${er.passRate}%</span>`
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

  function render() {
    populatePickers();
    renderPresets();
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

    // 统计所选模型在当前可见案例内的覆盖度与同题领先次数（不跨案例加总分数）。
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
                return renderCell(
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

  $("cross-pickers").addEventListener("change", (event) => {
    const slot = event.target.dataset.matrixSlot;
    if (slot === undefined) return;
    state.slots[Number(slot)] = event.target.value;
    updateURL();
    render();
  });

  $("cross-presets").addEventListener("click", (event) => {
    const btn = event.target.closest("[data-cross-preset]");
    if (!btn) return;
    const preset = presets.find((p) => p.id === btn.dataset.crossPreset);
    if (!preset) return;
    state.slots = [
      preset.models[0] || "",
      preset.models[1] || "",
      preset.models[2] || "",
      preset.models[3] || "",
    ];
    updateURL();
    render();
  });

  document.addEventListener("click", (event) => {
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
    }
  });

  $("matrix-common-only").addEventListener("change", (event) => {
    state.common = event.target.checked;
    updateURL();
    render();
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
