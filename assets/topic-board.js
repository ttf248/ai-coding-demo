(function (global) {
  "use strict";
  /** @typedef {"best"|"latest"|"effort"} PickPolicy */
  /** @typedef {"score"|"model"|"recent"} BoardSort */

  /**
   * @typedef {Object} Metric
   * @property {number|null} value   // 截图总分 0–100，或工程通过率 0–100；无则 null
   * @property {"score"|"passRate"|null} kind
   * @property {number|null} task    // v3 taskCoverage（0–40），仅 kind=score
   * @property {number|null} visual  // value - task，仅 kind=score
   * @property {"rated"|"insufficient"|"unavailable"|"pending"|"legacy"|"none"} state
   * @property {number|null} rubricVersion
   */

  /**
   * @typedef {Object} ReleasePhase
   * @property {"launch"|"settled"|"unknown"} kind
   * @property {number|null} days     // run.date - releaseDate，自然日
   * @property {null|"no-release-date"|"release-precision"|"run-precision"|"before-release"|"unknown-model"} reason
   */

  /**
   * @typedef {Object} EffortCell
   * @property {string} effort         // 原始档位值，如 "max" / "default" / "unknown"
   * @property {number} attempts       // 该档位尝试数（当前版本内）
   * @property {Run|null} best         // 该档位最佳尝试（有指标优先）
   * @property {Metric|null} metric
   * @property {"rated"|"unrated"|"empty"} state
   * @property {boolean} isRepresentative
   */

  /**
   * @typedef {Object} AttemptPoint
   * @property {Run} run
   * @property {Metric} metric
   * @property {ReleasePhase} phase
   * @property {boolean} representative
   */

  /**
   * @typedef {Object} BoardRow
   * @property {string} key            // JSON.stringify([topicId, promptId, modelId | "line:"+lineageId])
   * @property {string} promptId
   * @property {string[]} modelIds     // 合并快照时 >1，按 lineage.order 升序
   * @property {Model} model           // 合并时为代表记录所属模型
   * @property {Lineage|null} lineage
   * @property {string|null} provider
   * @property {Run|null} representative
   * @property {Metric} metric
   * @property {number|null} rank      // 竞赛式名次；未评分分区为 null
   * @property {boolean} tied
   * @property {EffortCell[]} efforts  // 与 BoardResult.efforts 等长、同序
   * @property {AttemptPoint[]} attempts // 日期降序
   * @property {{min:number,max:number,median:number,count:number}|null} spread // 仅有指标尝试，count>=2 才非 null
   * @property {Set<ReleasePhase["kind"]>} phases
   * @property {"ranked"|"unrated"|"uncovered"} section
   */

  /**
   * @typedef {Object} BoardResult
   * @property {string} promptId
   * @property {string[]} efforts      // 当前版本出现过的档位，按 U.effortOrder，非标准档位追加在后
   * @property {BoardRow[]} ranked
   * @property {BoardRow[]} unrated
   * @property {BoardRow[]} uncovered
   * @property {number} runCount       // 进入本结果的 run 数，用于不变量校验
   * @property {"score"|"passRate"|"mixed"} metricKind
   */
  const U = global.ArchiveUI,
    R = global.ArchiveTopicRecords;
  const LAUNCH_WINDOW_DAYS = 14;
  function metricOf(data, topic, run) {
    const score =
      topic.evaluationTrack === "engineering" ? null : U.scoreValue(run);
    const rate = U.engineeringRate(run);
    const value = score ?? (Number.isFinite(rate) ? rate : null);
    const kind = score !== null ? "score" : value !== null ? "passRate" : null;
    const task =
      kind === "score" ? (run.score?.dimensions?.taskCoverage ?? null) : null;
    return {
      value,
      kind,
      task,
      visual: task === null ? null : value - task,
      state: run?.legacySuite
        ? "legacy-suite"
        : kind
          ? "rated"
          : run?.score?.status || "none",
      rubricVersion: kind === "score" ? (run.score?.rubricVersion ?? 1) : null,
    };
  }
  function defaultPromptId(data, topic, runs) {
    const counts = new Map();
    for (const run of runs)
      if (run.topicId === topic.id)
        counts.set(run.promptId, (counts.get(run.promptId) || 0) + 1);
    return (
      [...counts.keys()].sort(
        (a, b) =>
          counts.get(b) - counts.get(a) ||
          b.localeCompare(a, "en", { numeric: true }),
      )[0] ??
      data.prompts?.filter((p) => p.topicId === topic.id).at(-1)?.id ??
      ""
    );
  }
  function releasePhase(model, run, windowDays = LAUNCH_WINDOW_DAYS) {
    const unknown = (reason) => ({ kind: "unknown", days: null, reason });
    if (!model || model.id === "unknown") return unknown("unknown-model");
    const date = model.ordering?.releaseDate;
    if (!date) return unknown("no-release-date");
    const precise = (s) =>
      /^\d{4}-\d\d-\d\d$/.test(s) &&
      Number.isFinite(Date.parse(s)) &&
      new Date(s).toISOString().startsWith(s);
    if (!precise(date)) return unknown("release-precision");
    if (!precise(run.date)) return unknown("run-precision");
    const days = (Date.parse(run.date) - Date.parse(date)) / 86400000;
    return days < 0
      ? unknown("before-release")
      : { kind: days <= windowDays ? "launch" : "settled", days, reason: null };
  }
  function compareScore(data, topic, a, b) {
    if (topic.evaluationTrack !== "engineering")
      return U.compareRunsBySort(data, a, b, "score");
    return (
      (U.engineeringRate(b) ?? -1) - (U.engineeringRate(a) ?? -1) ||
      (b.date || "").localeCompare(a.date || "") ||
      a.id.localeCompare(b.id, "en")
    );
  }
  function pickRepresentative(
    data,
    topic,
    attempts,
    policy = "best",
    effort = "",
  ) {
    const pool = attempts.filter(
      (r) => policy !== "effort" || r.effort === effort,
    );
    if (
      policy === "latest" ||
      !pool.some((r) => metricOf(data, topic, r).value !== null)
    )
      return pool.sort(R.recent)[0] ?? null;
    return pool.sort((a, b) => compareScore(data, topic, a, b))[0];
  }
  function effortCells(data, topic, attempts, efforts, representative) {
    return efforts.map((effort) => {
      const group = attempts.filter((r) => r.effort === effort);
      const best = pickRepresentative(data, topic, group);
      const metric = best ? metricOf(data, topic, best) : null;
      return {
        effort,
        attempts: group.length,
        best,
        metric,
        state: !best ? "empty" : metric.value === null ? "unrated" : "rated",
        isRepresentative: representative?.effort === effort,
      };
    });
  }
  function spreadOf(metrics) {
    const values = metrics
      .map((m) => m.value)
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
    const count = values.length;
    if (count < 2) return null;
    return {
      min: values[0],
      max: values.at(-1),
      median:
        (values[Math.floor((count - 1) / 2)] + values[Math.floor(count / 2)]) /
        2,
      count,
    };
  }
  function assignRanks(rows) {
    let rank = 0;
    rows.forEach((row, i) => {
      if (rows[i - 1]?.metric.value !== row.metric.value) rank = i + 1;
      row.rank = rank;
      row.tied =
        i + 1 !== rank || rows[i + 1]?.metric.value === row.metric.value;
    });
  }
  function buildBoard(
    data,
    topic,
    runs,
    {
      promptId,
      pick = "best",
      effort = "",
      provider = "",
      query = "",
      sort = "score",
      mergeLineage = false,
    },
  ) {
    const version = runs.filter(
      (r) => r.topicId === topic.id && r.promptId === promptId,
    );
    const efforts = [...new Set(version.map((r) => r.effort))].sort(
      U.compareEfforts,
    );
    const models = new Map(data.models.map((m) => [m.id, m]));
    const maxVersion = Math.max(
      0,
      ...version.map((r) => metricOf(data, topic, r).rubricVersion || 0),
    );
    const groups = new Map();
    const term = query.trim().toLowerCase();
    const kinds = new Set();
    let runCount = 0;
    for (const run of version) {
      if (provider && U.modelProviderId(data, run) !== provider) continue;
      const model = models.get(run.modelId);
      const lineage =
        mergeLineage && run.modelId !== "unknown" && model?.lineage;
      if (
        term &&
        ![
          U.modelLabel(data, run),
          run.modelId,
          model?.provider,
          run.effort,
          U.effortLabel(run.effort),
          R.toolLabel(data, run),
          run.environment?.toolId,
          U.executionMode(run),
          U.executionModeText(run),
          lineage?.label,
        ]
          .join(" ")
          .toLowerCase()
          .includes(term)
      )
        continue;
      const key = lineage ? "line:" + lineage.id : run.modelId;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(run);
      runCount++;
    }
    const ranked = [],
      unrated = [],
      uncovered = [];
    for (const [id, group] of groups) {
      group.sort(R.recent);
      const modelIds = [...new Set(group.map((r) => r.modelId))].sort(
        (a, b) => models.get(a).lineage.order - models.get(b).lineage.order,
      );
      const representative = pickRepresentative(
        data,
        topic,
        group,
        pick,
        effort,
      );
      const model = models.get((representative || group[0]).modelId);
      const lineage = modelIds.length > 1 ? model.lineage : null;
      const attempts = group.map((run) => {
        const metric = metricOf(data, topic, run);
        if (metric.kind) kinds.add(metric.kind);
        return {
          run,
          metric,
          phase: releasePhase(models.get(run.modelId), run),
          representative: run === representative,
        };
      });
      const metric = metricOf(data, topic, representative);
      if (metric.kind === "score" && metric.rubricVersion < maxVersion) {
        metric.state = "legacy";
        metric.value = null;
      }
      const section = !representative
        ? "uncovered"
        : metric.value === null
          ? "unrated"
          : "ranked";
      const row = {
        key: JSON.stringify([topic.id, promptId, lineage ? id : modelIds[0]]),
        promptId,
        modelIds,
        model,
        lineage,
        provider: model?.provider ?? null,
        representative,
        metric,
        rank: null,
        tied: false,
        efforts: effortCells(data, topic, group, efforts, representative),
        attempts,
        spread: spreadOf(attempts.map((a) => a.metric)),
        phases: new Set(attempts.map((a) => a.phase.kind)),
        section,
      };
      ({ ranked, unrated, uncovered })[section].push(row);
    }
    const first = (row) => row.representative || row.attempts[0].run;
    for (const rows of [ranked, unrated, uncovered])
      rows.sort((a, b) =>
        sort === "model"
          ? U.compareModels(a.model, b.model)
          : sort === "recent" || rows !== ranked
            ? R.recent(first(a), first(b))
            : compareScore(data, topic, first(a), first(b)),
      );
    if (sort === "score") assignRanks(ranked);
    const metricKind =
      kinds.size > 1
        ? "mixed"
        : kinds.has("passRate") || topic.evaluationTrack === "engineering"
          ? "passRate"
          : "score";
    return {
      promptId,
      efforts,
      ranked,
      unrated,
      uncovered,
      runCount,
      metricKind,
    };
  }
  function topContenders(data, topic, n = 3) {
    const runs = data.runs.filter((r) => r.topicId === topic.id);
    return buildBoard(data, topic, runs, {
      promptId: defaultPromptId(data, topic, runs),
    }).ranked.slice(0, n);
  }
  global.ArchiveTopicBoard = {
    LAUNCH_WINDOW_DAYS,
    metricOf,
    defaultPromptId,
    releasePhase,
    pickRepresentative,
    effortCells,
    spreadOf,
    assignRanks,
    buildBoard,
    topContenders,
  };
})(typeof window !== "undefined" ? window : globalThis);
