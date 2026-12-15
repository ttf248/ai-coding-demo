(function (global) {
  "use strict";
  const U = global.ArchiveUI;

  const DIMENSION_LABELS = [
    ["taskCoverage", "任务", 40],
    ["composition", "构图", 15],
    ["readability", "可读", 15],
    ["interactionClarity", "操作", 15],
    ["craft", "精修", 15],
  ];

  function normalizeProvider(provider) {
    if (!provider) return "厂商未记录";
    if (/^deepseek$/i.test(provider)) return "DeepSeek";
    return provider;
  }

  function formatCostText(batch, tools) {
    const parts = [];
    if (batch?.provider) parts.push(batch.provider);
    if (batch?.amount != null) {
      if (batch.unit === "USD") {
        parts.push("$" + Number(batch.amount).toFixed(2));
      } else if (batch.unit === "CNY") {
        parts.push("¥" + Number(batch.amount).toFixed(2));
      } else {
        parts.push(String(batch.amount) + (batch.unit ? " " + batch.unit : ""));
      }
    }
    if (batch?.sourceAmount != null && batch?.sourceUnit && !/percent/i.test(batch.sourceUnit)) {
      parts.push(String(batch.sourceAmount) + " " + batch.sourceUnit);
    }
    if (batch?.duration?.text) {
      parts.push(batch.duration.text);
    }
    if (!parts.length && tools.length) parts.push(tools.join(" / "));
    return parts.join(" · ") || "整批消耗未单列";
  }

  function dateSummary(runs) {
    const dates = [...new Set(runs.map((r) => r.date).filter(Boolean))].sort();
    if (!dates.length) return { date: "", dateRange: "日期未记录" };
    const latest = dates[dates.length - 1];
    const range = dates.length > 1 ? dates[0] + " ~ " + latest : latest;
    return { date: latest, dateRange: range };
  }

  function pickMajority(values, fallback) {
    if (!values.length) return fallback;
    const counts = new Map();
    for (const v of values) counts.set(v, (counts.get(v) || 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }

  function buildCohortRecord({ id, kind, batch, runs, data, modelMap, activeTopicIds }) {
    const modelId = pickMajority(runs.map((r) => r.modelId).filter(Boolean), "unknown");
    const model = modelMap.get(modelId) || null;
    const effort = pickMajority(runs.map((r) => r.effort || "unknown"), "unknown");
    const tools = [...new Set(runs.map((r) => r.environment?.tool).filter(Boolean))];
    const provider = normalizeProvider(model?.provider || batch?.provider);
    const { date, dateRange } = dateSummary(runs);
    const byTopic = new Map();
    const sortedRuns = [...runs].sort(U.compareRunScores);
    for (const run of sortedRuns) {
      if (!byTopic.has(run.topicId)) byTopic.set(run.topicId, []);
      byTopic.get(run.topicId).push(run);
    }
    const topicIds = [...byTopic.keys()];
    const topicSet = new Set(topicIds);
    const activeCount = topicIds.filter((tid) => activeTopicIds.has(tid)).length;
    const visualCount = runs.filter(
      (r) => data.topics.find((t) => t.id === r.topicId)?.evaluationTrack !== "engineering",
    ).length;
    const engineeringCount = topicIds.length - new Set(
      runs
        .filter((r) => data.topics.find((t) => t.id === r.topicId)?.evaluationTrack !== "engineering")
        .map((r) => r.topicId),
    ).size;

    const modelLabel = model?.label || modelId;
    const effortLabel = U.effortLabel(effort);
    const shortLabel = `${modelLabel} (${effortLabel})`;
    const suffix = kind === "group" ? " · 归组" : "";
    const toolNote = tools.length ? ` · ${tools[0]}` : "";
    const label = `${modelLabel} · ${effortLabel} · ${byTopic.size} 案例 · ${date || "未知日期"}${toolNote}${suffix}`;

    return {
      id,
      kind,
      batch: batch || null,
      modelId,
      model,
      provider,
      effort,
      effortLabel,
      tools,
      date,
      dateRange,
      runCount: runs.length,
      topicCount: byTopic.size,
      activeCount,
      visualCount,
      engineeringCount,
      topicSet,
      byTopic,
      costText: batch ? formatCostText(batch, tools) : formatCostText(null, tools),
      shortLabel,
      label,
    };
  }

  function buildCohorts(data) {
    const modelMap = new Map(data.models.map((m) => [m.id, m]));
    const batchMap = new Map((data.batches || []).map((b) => [b.batchId, b]));
    const activeTopicIds = new Set(
      data.topics.filter((t) => !U.isTopicArchived(t)).map((t) => t.id),
    );
    const batchBuckets = new Map();
    const unbatchedBuckets = new Map();

    for (const run of data.runs) {
      const bid =
        (run.billing?.type === "batch" ? run.billing.batchId : null) ||
        run.batchId ||
        null;
      if (bid) {
        if (!batchBuckets.has(bid)) batchBuckets.set(bid, []);
        batchBuckets.get(bid).push(run);
      } else if (run.modelId && run.modelId !== "unknown") {
        const toolKey = run.environment?.toolId || run.environment?.tool || "unknown";
        const billType = run.billing?.type || "none";
        const key = `group:${run.modelId}--${run.effort || "unknown"}--${toolKey}--${billType}`;
        if (!unbatchedBuckets.has(key)) unbatchedBuckets.set(key, []);
        unbatchedBuckets.get(key).push(run);
      }
    }

    const cohorts = [];
    for (const [bid, runs] of batchBuckets) {
      cohorts.push(
        buildCohortRecord({
          id: bid,
          kind: "batch",
          batch: batchMap.get(bid) || runs.find((r) => r.billing)?.billing || null,
          runs,
          data,
          modelMap,
          activeTopicIds,
        }),
      );
    }
    for (const [gid, runs] of unbatchedBuckets) {
      const topicCount = new Set(runs.map((r) => r.topicId)).size;
      if (topicCount < 3) continue;
      cohorts.push(
        buildCohortRecord({
          id: gid,
          kind: "group",
          batch: null,
          runs,
          data,
          modelMap,
          activeTopicIds,
        }),
      );
    }

    cohorts.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === "batch" ? -1 : 1;
      const dateCmp = (b.date || "").localeCompare(a.date || "");
      if (dateCmp) return dateCmp;
      if (a.model && b.model) {
        const modelCmp = U.compareModels(a.model, b.model);
        if (modelCmp) return modelCmp;
      }
      return U.compareEfforts(a.effort, b.effort);
    });

    return cohorts;
  }

  function pickPreferredCohortForModel(modelCohorts, preferredEffort) {
    if (!modelCohorts.length) return null;
    if (preferredEffort) {
      const exact = modelCohorts.find((c) => c.effort === preferredEffort);
      if (exact) return exact;
    }
    return [...modelCohorts].sort(
      (a, b) =>
        (a.kind === "batch" ? 0 : 1) - (b.kind === "batch" ? 0 : 1) ||
        b.topicCount - a.topicCount ||
        U.compareEfforts(a.effort, b.effort) ||
        (b.date || "").localeCompare(a.date || ""),
    )[0];
  }

  // 生成「上一代 vs 新一代」与「最新三次迭代」等批次快捷方案，完全从目录派生。
  function buildIterationPresets(data, cohorts) {
    const modelMap = new Map(data.models.map((m) => [m.id, m]));
    const fullCohorts = cohorts.filter((c) => c.kind === "batch" && c.topicCount >= 8);
    const byProvider = new Map();
    for (const c of fullCohorts) {
      if (!byProvider.has(c.provider)) byProvider.set(c.provider, []);
      byProvider.get(c.provider).push(c);
    }

    const presets = [];
    const seenKeys = new Set();
    function pushPreset(id, label, items, priority = 0) {
      const ids = items.map((c) => c.id);
      if (ids.length < 2) return;
      const key = ids.join(",");
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      presets.push({ id, label, batches: ids, priority });
    }

    const effortSuffix = (items) => {
      const efforts = [...new Set(items.map((c) => c.effort).filter(Boolean))];
      return efforts.length === 1 && efforts[0] !== "unknown"
        ? ` (${efforts[0]})`
        : "";
    };

    // 1. 先按系列 lineage（如 DeepSeek-V4.1-Flash: 0731 -> 1017 -> 1214）生成两代与三次迭代。
    const byLineage = new Map();
    for (const c of fullCohorts) {
      const lineage = c.model?.lineage;
      if (!lineage?.id) continue;
      if (!byLineage.has(lineage.id)) {
        byLineage.set(lineage.id, { label: lineage.label || lineage.id, cohorts: [] });
      }
      byLineage.get(lineage.id).cohorts.push(c);
    }

    for (const [lineageId, group] of byLineage) {
      const byModel = new Map();
      for (const c of group.cohorts) {
        if (!byModel.has(c.modelId)) byModel.set(c.modelId, []);
        byModel.get(c.modelId).push(c);
      }
      const stages = [...byModel.entries()]
        .map(([modelId, list]) => ({ model: modelMap.get(modelId), list }))
        .filter((s) => s.model)
        .sort((a, b) => (a.model.lineage?.order || 0) - (b.model.lineage?.order || 0));
      if (stages.length < 2) continue;

      const latestCohort = pickPreferredCohortForModel(stages[stages.length - 1].list, null);
      const targetEffort = latestCohort.effort;
      const ordered = stages
        .map((s) => pickPreferredCohortForModel(s.list, targetEffort))
        .filter(Boolean);
      const isDeepSeek = /deepseek/i.test(lineageId);
      const twoGen = ordered.slice(-2);
      pushPreset(
        `lineage-2-${lineageId}`,
        `${group.label} 最新两代${effortSuffix(twoGen)}`,
        twoGen,
        isDeepSeek ? 100 : 40,
      );
      if (ordered.length >= 3) {
        pushPreset(
          `lineage-3-${lineageId}`,
          `${group.label} 最新三次迭代`,
          ordered.slice(-3),
          isDeepSeek ? 95 : 35,
        );
      }
    }

    // 2. 按厂商生成跨代迭代预设（包含 DeepSeek、OpenAI、MiniMax、Google、Anthropic 等）。
    for (const [provider, list] of byProvider) {
      const byModel = new Map();
      for (const c of list) {
        if (!byModel.has(c.modelId)) byModel.set(c.modelId, []);
        byModel.get(c.modelId).push(c);
      }
      const modelsChrono = [...byModel.entries()]
        .map(([mid, mlist]) => ({
          model: modelMap.get(mid),
          list: mlist,
          latestDate: mlist.map((x) => x.date).sort().at(-1) || "",
        }))
        .sort(
          (a, b) =>
            a.latestDate.localeCompare(b.latestDate) ||
            (a.model && b.model ? U.compareModels(b.model, a.model) : 0),
        );
      if (modelsChrono.length < 2) continue;
      const latestCohort = pickPreferredCohortForModel(modelsChrono.at(-1).list, null);
      const targetEffort = latestCohort.effort;
      const series = modelsChrono
        .map((m) => pickPreferredCohortForModel(m.list, targetEffort))
        .filter(Boolean);
      const isDeepSeek = /^deepseek$/i.test(provider);
      const isOpenAI = /^openai$/i.test(provider);
      const p2 = isDeepSeek ? 80 : isOpenAI ? 75 : 25 + Math.min(10, modelsChrono.length);
      const p3 = isDeepSeek ? 90 : isOpenAI ? 70 : 20 + Math.min(10, modelsChrono.length);
      const twoBatches = series.slice(-2);
      pushPreset(
        `provider-2-${provider.toLowerCase()}`,
        `${provider} 最新两批${effortSuffix(twoBatches)}`,
        twoBatches,
        p2,
      );
      if (series.length >= 3) {
        pushPreset(
          `provider-3-${provider.toLowerCase()}`,
          `${provider} 最新三次测试`,
          series.slice(-3),
          p3,
        );
      }
    }

    // 3. 各厂最新正式批次横向对比（4 批）。
    const latestPerProvider = [];
    const seenProv = new Set();
    for (const c of fullCohorts) {
      if (seenProv.has(c.provider)) continue;
      seenProv.add(c.provider);
      latestPerProvider.push(c);
      if (latestPerProvider.length === 4) break;
    }
    pushPreset("latest-flagship-batches", "各厂最新批次 (4)", latestPerProvider, 50);

    presets.sort((a, b) => b.priority - a.priority);
    return presets.slice(0, 10);
  }

  function runMetric(run, isEngineering) {
    if (!run) return null;
    if (isEngineering) return run.engineeringReport?.passRate ?? null;
    return U.scoreValue(run);
  }

  function computeDimDeltas(baseRun, targetRun) {
    if (!baseRun || !targetRun) return null;
    if (baseRun.promptId !== targetRun.promptId) return null;
    const baseDims = baseRun.score?.dimensions;
    const targetDims = targetRun.score?.dimensions;
    if (!baseDims || !targetDims) return null;
    const out = {};
    for (const [key] of DIMENSION_LABELS) {
      if (typeof baseDims[key] === "number" && typeof targetDims[key] === "number") {
        out[key] = targetDims[key] - baseDims[key];
      }
    }
    return out;
  }

  function formatDelta(delta, isEngineering) {
    if (delta === null || delta === undefined) return "";
    const prefix = delta > 0 ? "+" : "";
    return prefix + delta + (isEngineering ? "%" : "");
  }

  function compareBatches(data, selectedCohorts, filters = {}) {
    const testing = filters.testing || "all";
    const track = filters.track || "";
    const commonOnly = Boolean(filters.common);

    const visibleTopics = data.topics
      .filter((t) => {
        if (testing === "active" && U.isTopicArchived(t)) return false;
        if (testing === "archived" && !U.isTopicArchived(t)) return false;
        if (track === "visual" && t.evaluationTrack === "engineering") return false;
        if (track === "engineering" && t.evaluationTrack !== "engineering") return false;
        return true;
      })
      .sort((a, b) => U.compareTopics(a, b, data.runs, "complexity"));

    const rows = visibleTopics
      .map((topic) => {
        const isEngineering = topic.evaluationTrack === "engineering";
        const runs = selectedCohorts.map((c) => c.byTopic.get(topic.id) || []);
        const entries = runs.map((list) =>
          list.length ? { run: list[0], count: list.length } : null,
        );
        const coveredCount = entries.filter(Boolean).length;
        const baseEntry = entries[0] || null;
        const baseRun = baseEntry?.run || null;
        const basePromptId = baseRun?.promptId || null;
        const baseMetric = runMetric(baseRun, isEngineering);

        const cells = entries.map((entry, idx) => {
          if (!entry) return null;
          const run = entry.run;
          const metricVal = runMetric(run, isEngineering);
          const samePromptAsBase =
            Boolean(baseRun) && run.promptId === basePromptId;
          const delta =
            idx > 0 &&
            samePromptAsBase &&
            baseMetric !== null &&
            metricVal !== null
              ? metricVal - baseMetric
              : null;
          const dimDeltas =
            idx > 0 && !isEngineering ? computeDimDeltas(baseRun, run) : null;
          return {
            run,
            count: entry.count,
            metric: metricVal,
            crossPrompt: idx > 0 && Boolean(baseRun) && !samePromptAsBase,
            delta,
            dimDeltas,
          };
        });

        const promptGroups = new Map();
        for (const cell of cells) {
          if (!cell || cell.metric === null) continue;
          const pid = cell.run.promptId || "";
          if (!promptGroups.has(pid)) promptGroups.set(pid, []);
          promptGroups.get(pid).push(cell.metric);
        }
        let comparablePrompt = null;
        let bestVal = null;
        let hasSpread = false;
        if (promptGroups.size === 1) {
          const [pid, vals] = [...promptGroups.entries()][0];
          if (vals.length >= 2) {
            comparablePrompt = pid;
            bestVal = Math.max(...vals);
            hasSpread = new Set(vals).size > 1;
          }
        }

        const liveRuns = [];
        const snapshotRuns = [];
        const targetPrompt =
          comparablePrompt ||
          entries.find(Boolean)?.run.promptId ||
          data.prompts.filter((p) => p.topicId === topic.id).at(-1)?.id ||
          "";
        for (const entry of entries) {
          if (!entry) continue;
          const r = entry.run;
          if (r.promptId === targetPrompt) {
            if (U.liveEligible(data, r)) liveRuns.push(r);
            if (U.screenshotURL(r)) snapshotRuns.push(r);
          }
        }

        const buildCompareURL = (list, tab) => {
          if (list.length < 2) return "";
          const qp = new URLSearchParams();
          ["left", "right", "third", "fourth"].forEach((slot, idx) => {
            if (list[idx]) qp.set(slot, list[idx].id);
          });
          if (list.length > 2) qp.set("layout", "quad");
          if (tab) qp.set("tab", tab);
          return "compare.html?" + qp.toString();
        };

        return {
          topic,
          isEngineering,
          cells,
          coveredCount,
          bestVal,
          hasSpread,
          comparablePrompt,
          liveCompareHref: buildCompareURL(liveRuns, ""),
          liveCount: liveRuns.length,
          snapshotCompareHref: buildCompareURL(snapshotRuns, "snapshot"),
          snapshotCount: snapshotRuns.length,
        };
      })
      .filter((row) => !commonOnly || row.coveredCount >= 2);

    // 计算共同可比视觉/工程题均分（严格只取全部已选批均已覆盖、同提示词版本且有有效分数的题目）。
    const commonVisualRows = rows.filter(
      (r) =>
        !r.isEngineering &&
        r.cells.every((c) => c && c.metric !== null) &&
        new Set(r.cells.map((c) => c.run.promptId)).size === 1,
    );
    const commonEngRows = rows.filter(
      (r) =>
        r.isEngineering &&
        r.cells.every((c) => c && c.metric !== null) &&
        new Set(r.cells.map((c) => c.run.promptId)).size === 1,
    );

    const summaries = selectedCohorts.map((cohort, colIdx) => {
      const covered = rows.filter((r) => Boolean(r.cells[colIdx])).length;
      const ratedVisual = rows.filter(
        (r) => !r.isEngineering && r.cells[colIdx]?.metric !== null && r.cells[colIdx]?.metric !== undefined,
      );
      const ratedEng = rows.filter(
        (r) => r.isEngineering && r.cells[colIdx]?.metric !== null && r.cells[colIdx]?.metric !== undefined,
      );
      const commonVisualAvg = commonVisualRows.length
        ? Number(
            (
              commonVisualRows.reduce((s, r) => s + r.cells[colIdx].metric, 0) /
              commonVisualRows.length
            ).toFixed(1),
          )
        : null;
      const commonEngAvg = commonEngRows.length
        ? Number(
            (
              commonEngRows.reduce((s, r) => s + r.cells[colIdx].metric, 0) /
              commonEngRows.length
            ).toFixed(1),
          )
        : null;

      let wins = 0;
      let ties = 0;
      let losses = 0;
      if (colIdx > 0) {
        for (const r of rows) {
          const d = r.cells[colIdx]?.delta;
          if (d === null || d === undefined) continue;
          if (d > 0) wins += 1;
          else if (d < 0) losses += 1;
          else ties += 1;
        }
      }

      return {
        cohort,
        colIdx,
        covered,
        totalVisible: rows.length,
        ratedVisualCount: ratedVisual.length,
        ratedEngCount: ratedEng.length,
        commonVisualCount: commonVisualRows.length,
        commonVisualAvg,
        commonEngCount: commonEngRows.length,
        commonEngAvg,
        wins,
        ties,
        losses,
      };
    });

    const baseVisualAvg = summaries[0]?.commonVisualAvg ?? null;
    const baseEngAvg = summaries[0]?.commonEngAvg ?? null;
    for (const s of summaries) {
      s.commonVisualDelta =
        s.colIdx > 0 && baseVisualAvg !== null && s.commonVisualAvg !== null
          ? Number((s.commonVisualAvg - baseVisualAvg).toFixed(1))
          : null;
      s.commonEngDelta =
        s.colIdx > 0 && baseEngAvg !== null && s.commonEngAvg !== null
          ? Number((s.commonEngAvg - baseEngAvg).toFixed(1))
          : null;
    }

    return {
      rows,
      summaries,
      commonVisualCount: commonVisualRows.length,
      commonEngCount: commonEngRows.length,
    };
  }

  global.ArchiveBatchCompare = {
    DIMENSION_LABELS,
    buildCohorts,
    buildIterationPresets,
    compareBatches,
    formatDelta,
  };
})(typeof window !== "undefined" ? window : globalThis);
