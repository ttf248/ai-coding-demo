(function (global) {
  "use strict";
  function metric(name, params = {}) {
    if (global.ArchiveAnalytics) global.ArchiveAnalytics.track(name, params);
    else (global.archiveMetricQueue ||= []).push({ name, params });
  }
  const escape = (value) =>
    String(value ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  // 目录数据的查表缓存：过滤与分面计数会反复按 id 查主题、模型与工具。
  const indexCache = new WeakMap();
  function dataIndex(data) {
    let index = indexCache.get(data);
    if (!index) {
      const byId = (list) =>
        new Map((list || []).map((item) => [item.id, item]));
      index = {
        runs: byId(data.runs),
        topics: byId(data.topics),
        models: byId(data.models),
        tools: byId(data.tools),
        categories: byId(data.categories),
      };
      indexCache.set(data, index);
    }
    return index;
  }
  const modelLabel = (data, run) =>
    dataIndex(data).models.get(run.modelId)?.label || "未记录";
  const modelProviderId = (data, run) =>
    dataIndex(data).models.get(run.modelId)?.provider || "unknown";
  const modelProvider = (data, run) =>
    dataIndex(data).models.get(run.modelId)?.provider || "未记录 / 多轮混合";
  const executionModeLabel = (mode) =>
    ({
      "design-enhanced": "自主设计授权",
      strict: "按原任务执行",
      unknown: "执行模式未记录",
    })[mode] || "执行模式未记录";
  const executionMode = (run) => run?.input?.executionMode || "unknown";
  const executionModeText = (run) => {
    const label = executionModeLabel(executionMode(run));
    const note = run?.input?.executionModeNote?.trim();
    return note || label;
  };
  const executionModeBadge = (run, className = "execution-mode-chip") =>
    executionMode(run) === "unknown" && !run?.input?.executionModeNote
      ? ""
      : '<span class="' +
        escape(className) +
        '" title="' +
        escape(run.input.authorization || executionModeText(run)) +
        '">' +
        escape(executionModeText(run)) +
        "</span>";
  const isTopicArchived = (topic) => topic?.testingStatus === "archived";
  function compareModels(x, y) {
    const providerOrder =
      Number(!x?.provider) - Number(!y?.provider) ||
      (x?.provider || "").localeCompare(y?.provider || "", "en");
    if (providerOrder) return providerOrder;
    const xDate = x?.ordering?.releaseDate || "";
    const yDate = y?.ordering?.releaseDate || "";
    const unresolvedOrder = Number(!xDate) - Number(!yDate);
    if (unresolvedOrder) return unresolvedOrder;
    // Generations are explicitly registered; minor product revisions can share one.
    const xGeneration = x?.ordering?.generation || [];
    const yGeneration = y?.ordering?.generation || [];
    for (let i = 0; i < Math.max(xGeneration.length, yGeneration.length); i++) {
      const order = (yGeneration[i] || 0) - (xGeneration[i] || 0);
      if (order) return order;
    }
    // Capability priorities apply within a provider and generation, never globally.
    const capabilityOrder =
      (y?.ordering?.capabilityRank ?? -1) - (x?.ordering?.capabilityRank ?? -1);
    if (xDate && capabilityOrder) return capabilityOrder;
    const dateOrder = yDate.localeCompare(xDate);
    if (dateOrder) return dateOrder;
    // Unresolved records retain a deterministic fallback without inventing dates.
    for (
      let i = 0;
      i < Math.max(x?.version?.length || 0, y?.version?.length || 0);
      i++
    ) {
      const order = (y?.version?.[i] || 0) - (x?.version?.[i] || 0);
      if (order) return order;
    }
    return (
      (x?.variant || "").localeCompare(y?.variant || "", "en") ||
      (x?.id || "").localeCompare(y?.id || "", "en")
    );
  }
  const effortLabel = (effort) =>
    ({
      default: "default（默认）",
      low: "low（低）",
      medium: "medium（中）",
      high: "high（高）",
      xhigh: "xhigh（超高）",
      max: "max（最大）",
      ultra: "ultra（极高）",
      unknown: "档位未记录",
    })[effort] || effort;
  // Explicit levels first; default and nonstandard labels have no inferred strength.
  const effortOrder = Object.freeze([
    "max",
    "xhigh",
    "high",
    "medium",
    "low",
    "ultra",
    "default",
    "unknown",
  ]);
  function compareEfforts(a, b) {
    const rank = (value) => {
      const index = effortOrder.indexOf(value);
      return index < 0 ? effortOrder.indexOf("ultra") : index;
    };
    return rank(a) - rank(b) || String(a).localeCompare(String(b), "en");
  }
  function groupedOptions(items, groupFor, optionFor) {
    let previous = null;
    let html = "";
    for (const item of items) {
      const group = groupFor(item);
      if (group !== previous) {
        if (previous !== null) html += "</optgroup>";
        html += '<optgroup label="' + escape(group) + '">';
        previous = group;
      }
      html += optionFor(item);
    }
    return html + (previous !== null ? "</optgroup>" : "");
  }
  function modelFilterOptions(models) {
    const groups = new Map();
    for (const model of [...models].sort(compareModels)) {
      const provider = model.provider || "";
      if (!groups.has(provider)) groups.set(provider, []);
      groups.get(provider).push(model);
    }
    return [...groups]
      .map(
        ([provider, items]) =>
          (provider
            ? '<option value="provider:' +
              escape(provider) +
              '" data-provider="' +
              escape(provider) +
              '">' +
              escape(provider) +
              "</option>"
            : "") +
          items
            .map(
              (model) =>
                '<option value="' +
                escape(model.id) +
                '" data-label="' +
                escape(model.label) +
                '"' +
                (provider ? " data-indent>　" : ">") +
                escape(model.label) +
                "</option>",
            )
            .join(""),
      )
      .join("");
  }
  function compareModelRuns(data, a, b) {
    const order = compareModels(
      data.models.find((m) => m.id === a.modelId),
      data.models.find((m) => m.id === b.modelId),
    );
    if (order) return order;
    const round = (r) => Number((r.runId || r.id).match(/r(\d+)$/)?.[1] || 0);
    return (
      compareEfforts(a.effort, b.effort) ||
      (b.date || "").localeCompare(a.date || "") ||
      round(b) - round(a) ||
      a.id.localeCompare(b.id, "en", { numeric: true })
    );
  }
  const promptFor = (data, run) =>
    data.prompts.find(
      (p) => p.topicId === run.topicId && p.id === run.promptId,
    );
  const completenessLabel = (value) =>
    ({
      recorded: "原始输入已记录",
      partial: "输入留存不完整",
      unknown: "未记录",
    })[value] || "未记录";
  const hasRecordedInput = (run) =>
    !!run &&
    (typeof run.raw === "string" ? !!run.raw.trim() : !!run.hasRaw) &&
    run.input.completeness !== "unknown";
  const documentURL = (run) => run?.reader || run?.document;
  const captureURL = (run, frameId = "") =>
    "screenshots.html?run=" +
    encodeURIComponent(run.id) +
    (frameId ? "&frame=" + encodeURIComponent(frameId) : "");
  function captureFrames(run) {
    if (!run) return [];
    const frames = (run.scoreEvidence?.frames || []).filter(
      (frame) =>
        typeof frame.id === "string" &&
        typeof frame.file === "string" &&
        frame.file.startsWith(run.directory + "/") &&
        /^demos\/[a-z0-9/.-]+\.png$/.test(frame.file) &&
        !frame.file.includes(".."),
    );
    if (frames.length) return frames;
    const file = screenshotURL(run);
    return file
      ? [
          {
            id: "selected-cover",
            file,
            width: run.screenshotInfo?.width,
            height: run.screenshotInfo?.height,
          },
        ]
      : [];
  }
  const captureCount = (run) => run?.captureCount ?? captureFrames(run).length;
  const captureDevice = (frame) =>
    !frame.viewport?.width
      ? "unknown"
      : frame.viewport.width <= 700
        ? "mobile"
        : "desktop";
  function captureFrameLabel(frame, run) {
    const page = run?.preview?.pages?.find((page) => page.id === frame.pageId);
    if (frame.id.startsWith("page-") && page?.label) return page.label;
    const names = {
      "selected-cover": "已选封面",
      "desktop-initial": "桌面首屏",
      "mobile-initial": "手机首屏",
      "desktop-result": "操作结果",
      "desktop-full": "完整页面",
      "desktop-bottom": "页面底部",
      "desktop-scrolled-full": "滚动加载后的完整页面",
      "desktop-scrolled-top": "滚动后返回顶部",
      "desktop-scrolled-lower": "滚动后的下部页面",
      "desktop-settled": "等待后的桌面",
      "mobile-settled": "等待后的手机",
      "desktop-second-scene": "第二场景",
      "desktop-completed": "完成后的结果",
      "desktop-delayed-upload": "等待后上传图片",
      "desktop-restored-confirmed": "还原操作后",
      "desktop-restored-sample": "样例还原后",
    };
    return (
      names[frame.id] ||
      frame.id
        .replaceAll("desktop-horizontal-", "横向页面 ")
        .replace(/^page-/, "登记页面 ")
    );
  }
  const screenshotVariants = (run) => run?.screenshotInfo?.variants || [];
  // 选不小于目标宽度的最小变体；没有合适变体时退回最小的一个。
  const screenshotVariantFor = (run, targetWidth) => {
    const variants = screenshotVariants(run);
    if (!variants.length) return null;
    const sorted = [...variants].sort((a, b) => a.width - b.width);
    return sorted.find((variant) => variant.width >= targetWidth) || sorted[0];
  };
  const screenshotThumbnailURL = (run, targetWidth) =>
    (targetWidth
      ? screenshotVariantFor(run, targetWidth)?.path
      : screenshotVariants(run).at(-1)?.path) || screenshotURL(run);
  // 缩略图的 srcset：按变体宽度声明，浏览器结合 sizes 自行挑选。
  const screenshotSrcset = (run) => {
    const variants = [...screenshotVariants(run)].sort(
      (a, b) => a.width - b.width,
    );
    if (!variants.length) return "";
    return (
      ' srcset="' +
      variants
        .map((variant) => `${variant.path} ${variant.width}w`)
        .join(", ") +
      '"'
    );
  };
  // 竖版整页截图的派生封面（16:10 顶部裁剪），原始截图仍然是完整长图。
  const screenshotCoverVariants = (run) => run?.screenshotInfo?.cover || [];
  const screenshotCoverURL = (run, targetWidth) => {
    const covers = [...screenshotCoverVariants(run)].sort(
      (a, b) => a.width - b.width,
    );
    if (!covers.length) return null;
    return (covers.find((cover) => cover.width >= targetWidth) || covers[0])
      .path;
  };
  const screenshotCoverSrcset = (run) => {
    const covers = [...screenshotCoverVariants(run)].sort(
      (a, b) => a.width - b.width,
    );
    if (!covers.length) return "";
    return (
      ' srcset="' +
      covers.map((cover) => `${cover.path} ${cover.width}w`).join(", ") +
      '"'
    );
  };
  const requests = new Map();
  function fetchJSON(href) {
    if (!requests.has(href))
      requests.set(
        href,
        fetch(href)
          .then((response) => {
            if (!response.ok)
              throw Error("数据文件不可用：HTTP " + response.status);
            return response.json();
          })
          .catch((error) => {
            requests.delete(href);
            throw error;
          }),
      );
    return requests.get(href);
  }
  async function ensureDetails(data, runs, { individual = false } = {}) {
    await Promise.all(
      [
        ...new Set(
          runs
            .filter((run) => run && !run.detailsLoaded)
            .map((run) =>
              individual
                ? `assets/generated/records/${encodeURIComponent(run.id)}.json`
                : run.detailsHref,
            )
            .filter(Boolean),
        ),
      ].map(async (href) => {
        const details = await fetchJSON(href);
        for (const item of details.runs) {
          const run = dataIndex(data).runs.get(item.id);
          if (run && !run.detailsLoaded) {
            Object.assign(run, item);
            const definition =
              details.scoringRubric?.tasks?.[run.topicId + "/" + run.promptId];
            if (definition)
              run.scoreCriteria = {
                taskChecks: definition.checks,
                visualChecks: details.scoringRubric.visualChecks,
              };
            if (run.billing?.type === "batch")
              run.billing = {
                ...data.batches.find(
                  (batch) => batch.batchId === run.billing.batchId,
                ),
                ...run.billing,
              };
            run.detailsLoaded = true;
          }
        }
      }),
    );
  }
  async function ensureTexts(data, runs, includeRaw = true) {
    await Promise.all(
      runs.filter(Boolean).flatMap((run) => {
        const prompt = promptFor(data, run);
        return [
          includeRaw && typeof run.raw !== "string" && run.rawHref
            ? fetchJSON(run.rawHref).then((raw) => {
                run.raw = raw;
              })
            : null,
          prompt && typeof prompt.text !== "string" && prompt.textHref
            ? fetchJSON(prompt.textHref).then((text) => {
                prompt.text = text;
              })
            : null,
        ].filter(Boolean);
      }),
    );
  }
  const toolLabel = (data, run) =>
    dataIndex(data).tools.get(run.environment?.toolId)?.label || "工具未记录";
  function relation(data, a, b) {
    if (!a || !b) return "请选择两个实验";
    if (a.topicId !== b.topicId) return "跨主题对比";
    if (
      !hasRecordedInput(a) ||
      !hasRecordedInput(b) ||
      a.input.completeness === "unknown" ||
      b.input.completeness === "unknown"
    )
      return "输入信息不足";
    if (a.rawHash === b.rawHash) return "已记录的原始输入一致";
    if (promptFor(data, a)?.hash === promptFor(data, b)?.hash) {
      const modeA = executionMode(a),
        modeB = executionMode(b);
      if (modeA !== modeB && (modeA !== "unknown" || modeB !== "unknown"))
        return (
          "任务正文一致 · 执行模式不同（A：" +
          executionModeText(a) +
          "；B：" +
          executionModeText(b) +
          "）"
        );
      return "任务正文一致 · 原始输入不同";
    }
    return "同主题 · 不同输入";
  }
  function compareComplexity(a, b) {
    return (b?.complexity?.level || 0) - (a?.complexity?.level || 0);
  }
  const scoreValue = (run) =>
    Number.isInteger(run?.score)
      ? run.score
      : run?.score?.status === "rated" && Number.isInteger(run.score.total)
        ? run.score.total
        : null;
  function evaluationTrackBadge(topic) {
    if (topic?.evaluationTrack === "engineering")
      return '<span class="pill" title="非纯前端工程自动化评测轨道，使用本地黑盒测试套件与验证报告">工程测试</span>';
    if (topic?.evaluationTrack === "hybrid")
      return '<span class="pill" title="同时使用黑盒自动化测试与浏览器视觉复核">双轨评测</span>';
    return "";
  }
  function engineeringSummary(run) {
    const er = run?.engineeringReport;
    if (!er) return "";
    return `测试 ${er.passed}/${er.total} (${er.passRate}%)`;
  }
  function scoreBadge(run) {
    const total = scoreValue(run);
    if (total !== null)
      return (
        '<span class="score-chip" title="截图评分 ' +
        total +
        "/100 · 规则 v" +
        (run.score?.rubricVersion || 1) +
        ({
          result: " · 结果态",
          initial: " · 初始态",
          partial: " · 局部展示",
          blocked: " · 环境阻塞",
        }[run.score?.captureState] || "") +
        escape(run.score?.evidence ? " · " + run.score.evidence : "") +
        '">评分 ' +
        total +
        "</span>"
      );
    if (run?.engineeringReport) {
      const er = run.engineeringReport;
      return (
        '<span class="score-chip" title="' +
        escape(
          `工程黑盒测试：${er.passed}/${er.total} 通过（${er.passRate}%）· ${er.runtime} · ${er.durationMs}ms`,
        ) +
        '">' +
        escape(engineeringSummary(run)) +
        "</span>"
      );
    }
    if (run?.score?.status === "insufficient")
      return (
        '<span class="score-chip score-unavailable" title="' +
        escape(
          run.score.evidence || "截图没有充分展示主体成果，补齐证据后评分。",
        ) +
        '">证据不足</span>'
      );
    if (!run?.score || run.score.status === "unavailable")
      return (
        '<span class="score-chip score-unavailable" title="' +
        escape(
          run.score?.evidence ||
            "没有真实运行截图，因此未评分并排除在排序之外。",
        ) +
        '">无截图评分</span>'
      );
    return '<span class="score-chip score-pending">待评分</span>';
  }
  function compareRunScores(a, b) {
    const rank = (run) =>
      scoreValue(run) ??
      (typeof run?.engineeringReport?.passRate === "number"
        ? run.engineeringReport.passRate
        : -1);
    return (
      rank(b) - rank(a) ||
      (b.date || "").localeCompare(a.date || "") ||
      a.id.localeCompare(b.id, "en")
    );
  }
  // Score ranking is an independent order: it never falls back to model ordering.
  function compareRunsBySort(data, a, b, sort) {
    if (sort === "score") return compareRunScores(a, b);
    if (sort === "recent")
      return (
        (b.date || "").localeCompare(a.date || "") ||
        compareModelRuns(data, a, b)
      );
    return compareModelRuns(data, a, b);
  }
  function bestScoredRun(runs) {
    return [...runs]
      .filter((run) => scoreValue(run) !== null)
      .sort(compareRunScores)[0];
  }
  function complexityBadge(topic) {
    if (!topic?.complexity) return "";
    return (
      '<span class="pill" title="' +
      escape(topic.complexity.reason) +
      '">复杂度 ' +
      topic.complexity.level +
      "/5</span>"
    );
  }
  function engineeringCaseStrip(run) {
    const er = run?.engineeringReport;
    if (!er) return "";
    const cases =
      Array.isArray(er.cases) && er.cases.length
        ? er.cases.map((c) => ({
            label: `${c.g || c.group || ""} · ${c.l || c.label || c.id || ""}`,
            ok: c.s === 1 || c.status === "passed",
          }))
        : Array.from({ length: er.total }, (_, i) => ({
            label: `用例 ${i + 1}`,
            ok: i < er.passed,
          }));
    return (
      '<div class="eng-case-strip" role="img" aria-label="黑盒测试通过 ' +
      er.passed +
      "/" +
      er.total +
      '">' +
      cases
        .map(
          (c) =>
            '<span class="eng-cell ' +
            (c.ok ? "eng-pass" : "eng-fail") +
            '" title="' +
            escape(c.label + "：" + (c.ok ? "通过" : "未通过")) +
            '"></span>',
        )
        .join("") +
      "</div>"
    );
  }
  function engineeringFailedLabels(run) {
    const cases = run?.engineeringReport?.cases;
    if (!Array.isArray(cases)) return [];
    return cases
      .filter((c) => !(c.s === 1 || c.status === "passed"))
      .map((c) => c.g || c.group || c.l || c.label || c.id)
      .filter(Boolean);
  }
  function engineeringGroupSummary(run, limit = 4) {
    const cases = run?.engineeringReport?.cases;
    if (!Array.isArray(cases)) return [];
    const seen = new Set();
    const groups = [];
    for (const c of cases) {
      const g = c.g || c.group;
      if (!g || seen.has(g)) continue;
      seen.add(g);
      groups.push(g);
      if (groups.length >= limit) break;
    }
    return groups;
  }
  function compareTopics(a, b, runs, sort) {
    if (sort === "title")
      return (
        a.title.localeCompare(b.title, "zh-CN") || a.id.localeCompare(b.id)
      );
    const latest = (topic) =>
      runs
        .filter((r) => r.topicId === topic.id)
        .reduce((date, r) => ((r.date || "") > date ? r.date : date), "");
    const topScore = (topic) =>
      runs
        .filter((r) => r.topicId === topic.id)
        .reduce(
          (score, r) =>
            Math.max(
              score,
              scoreValue(r) ??
                (typeof r.engineeringReport?.passRate === "number"
                  ? r.engineeringReport.passRate
                  : -1),
            ),
          -1,
        );
    const trackOrder =
      sort === "complexity"
        ? Number(a?.evaluationTrack === "engineering") -
          Number(b?.evaluationTrack === "engineering")
        : 0;
    return (
      trackOrder ||
      (sort === "score" ? topScore(b) - topScore(a) : 0) ||
      (sort === "complexity" ? compareComplexity(a, b) : 0) ||
      latest(b).localeCompare(latest(a)) ||
      a.id.localeCompare(b.id)
    );
  }
  function filterRuns(data, state) {
    const query = (state.q || "").trim().toLocaleLowerCase();
    const index = dataIndex(data);
    const filtered = data.runs
      .filter((r) => {
        const t = index.topics.get(r.topicId);
        return (
          (!state.testing ||
            state.testing === "all" ||
            (state.testing === "archived") === isTopicArchived(t)) &&
          (!state.track ||
            (state.track === "engineering") ===
              (t.evaluationTrack === "engineering")) &&
          (!state.category || t.category === state.category) &&
          (!state.provider || modelProviderId(data, r) === state.provider) &&
          (!state.model || r.modelId === state.model) &&
          (!state.tool ||
            (r.environment?.toolId || "unknown") === state.tool) &&
          (!state.type || r.type === state.type) &&
          (!state.prompt || `${r.topicId}/${r.promptId}` === state.prompt) &&
          (!state.screenshot || Boolean(screenshotURL(r))) &&
          (!state.preview ||
            (state.preview === "yes") === (r.preview.kind !== "none")) &&
          (!query ||
            [
              t.title,
              r.title,
              r.description,
              modelProvider(data, r),
              modelLabel(data, r),
              toolLabel(data, r),
              r.effort,
              ...r.tags,
              ...r.stack,
            ]
              .join(" ")
              .toLocaleLowerCase()
              .includes(query))
        );
      })
      .sort((a, b) =>
        state.sort === "title"
          ? a.title.localeCompare(b.title, "zh-CN") || a.id.localeCompare(b.id)
          : state.sort === "score"
            ? compareRunScores(a, b)
            : (state.sort === "complexity"
                ? compareComplexity(
                    index.topics.get(a.topicId),
                    index.topics.get(b.topicId),
                  )
                : 0) ||
              (b.date || "").localeCompare(a.date || "") ||
              a.id.localeCompare(b.id),
      );
    if (!state.comparable) return filtered;
    const groups = new Map();
    for (const run of filtered) {
      const key = promptFor(data, run)?.hash;
      if (!key || run.modelId === "unknown") continue;
      if (!groups.has(key)) groups.set(key, new Set());
      groups.get(key).add(run.modelId);
    }
    return filtered.filter(
      (run) => (groups.get(promptFor(data, run)?.hash)?.size || 0) >= 2,
    );
  }
  function diff(a, b) {
    const tokenize = (s) =>
      s.match(/\s+|[\p{Script=Han}]|[\p{L}\p{N}_]+|[^\s]/gu) || [];
    const x = tokenize(a),
      y = tokenize(b);
    if (x.length * y.length > 1000000) {
      let start = 0,
        end = 0;
      while (start < a.length && start < b.length && a[start] === b[start])
        start++;
      while (
        end < a.length - start &&
        end < b.length - start &&
        a[a.length - 1 - end] === b[b.length - 1 - end]
      )
        end++;
      return {
        left:
          escape(a.slice(0, start)) +
          "<del>" +
          escape(a.slice(start, a.length - end)) +
          "</del>" +
          escape(a.slice(a.length - end)),
        right:
          escape(b.slice(0, start)) +
          "<ins>" +
          escape(b.slice(start, b.length - end)) +
          "</ins>" +
          escape(b.slice(b.length - end)),
      };
    }
    const rows = Array.from(
      { length: x.length + 1 },
      () => new Uint32Array(y.length + 1),
    );
    for (let i = x.length - 1; i >= 0; i--)
      for (let j = y.length - 1; j >= 0; j--)
        rows[i][j] =
          x[i] === y[j]
            ? 1 + rows[i + 1][j + 1]
            : Math.max(rows[i + 1][j], rows[i][j + 1]);
    let i = 0,
      j = 0,
      left = "",
      right = "";
    while (i < x.length || j < y.length) {
      if (i < x.length && j < y.length && x[i] === y[j]) {
        left += escape(x[i]);
        right += escape(y[j]);
        i++;
        j++;
      } else if (
        i < x.length &&
        (j === y.length || rows[i + 1][j] >= rows[i][j + 1])
      )
        left += "<del>" + escape(x[i++]) + "</del>";
      else right += "<ins>" + escape(y[j++]) + "</ins>";
    }
    return { left, right };
  }
  function previewURL(run, pageId) {
    if (!run) return null;
    if (run.preview.kind === "external")
      return /^https:\/\//.test(run.preview.externalUrl || "")
        ? run.preview.externalUrl
        : null;
    return (
      run.preview.pages.find(
        (p) => p.id === (pageId || run.preview.defaultPage),
      )?.href || null
    );
  }
  // 仅为同一任务版本的可操作作品配对。报告与未登记系列仍可手动选择。
  const liveModes = { cross: "跨系列", series: "同系列", model: "同型号" };
  const seriesFor = (data, run) =>
    dataIndex(data).models.get(run?.modelId)?.series;
  function liveEligible(data, run) {
    return Boolean(
      run?.status === "ready" &&
      run.preview.embed &&
      ["static", "build", "external"].includes(run.preview.kind) &&
      previewURL(run) &&
      seriesFor(data, run) &&
      promptFor(data, run)?.hash,
    );
  }
  function liveChoices(data, anchor, excluded = []) {
    const groups = { cross: [], series: [], model: [] };
    if (!liveEligible(data, anchor)) return groups;
    for (const run of data.runs) {
      if (
        run.topicId !== anchor.topicId ||
        run.promptId !== anchor.promptId ||
        run.id === anchor.id ||
        excluded.includes(run.id) ||
        !liveEligible(data, run)
      )
        continue;
      const mode =
        run.modelId === anchor.modelId
          ? "model"
          : seriesFor(data, run) === seriesFor(data, anchor)
            ? "series"
            : "cross";
      groups[mode].push(run);
    }
    for (const runs of Object.values(groups))
      runs.sort((a, b) => compareModelRuns(data, a, b));
    return groups;
  }
  // 优先保留已记录的相同输入与档位。同型号优先看不同档位。
  function livePartner(anchor, runs) {
    const priority = (run) =>
      Number(
        hasRecordedInput(anchor) &&
          hasRecordedInput(run) &&
          Boolean(anchor.rawHash) &&
          anchor.rawHash === run.rawHash,
      ) *
        2 +
      Number(
        anchor.effort !== "unknown" &&
          run.effort !== "unknown" &&
          (anchor.modelId === run.modelId
            ? anchor.effort !== run.effort
            : anchor.effort === run.effort),
      );
    return runs.reduce(
      (best, run) => (!best || priority(run) > priority(best) ? run : best),
      null,
    );
  }
  function liveURL(data, anchor, partner) {
    if (!partner) {
      const groups = liveChoices(data, anchor);
      const runs = Object.values(groups).find((items) => items.length);
      if (!runs) return "";
      partner = livePartner(anchor, runs);
    }
    return (
      "compare.html?" +
      new URLSearchParams({
        left: anchor.id,
        right: partner.id,
        tab: "preview",
      })
    );
  }
  function liveOptions(data, runs) {
    return groupedOptions(
      runs,
      (r) => modelProvider(data, r),
      (r) =>
        `<option value="${escape(r.id)}">${escape(modelLabel(data, r) + " · " + (r.effort === "unknown" ? "档位未记录" : r.effort) + " · " + roundLabel(r) + " · " + r.promptId)}</option>`,
    );
  }
  function liveModeButtons() {
    return Object.entries(liveModes)
      .map(
        ([mode, label]) =>
          `<button data-live-mode="${mode}" aria-pressed="false">${label}</button>`,
      )
      .join("");
  }
  function showLiveModes(container, groups, active, series) {
    for (const button of container.querySelectorAll("[data-live-mode]")) {
      const mode = button.dataset.liveMode;
      const count = groups[mode].length;
      button.disabled = !count;
      button.setAttribute("aria-pressed", String(mode === active));
      button.title =
        {
          cross: "其他系列",
          series: series + " 系列的其他型号",
          model: "同型号的其他档位或轮次",
        }[mode] +
        " · " +
        count +
        " 条可预览实验";
    }
  }
  function screenshotURL(run) {
    return run?.screenshot ? `${run.directory}/${run.screenshot}` : null;
  }
  function screenshotFigure(data, run, className) {
    const src = screenshotURL(run);
    if (!src) return "";
    const topic = data.topics.find((item) => item.id === run.topicId);
    const label = runSummary(data, run);
    return (
      '<figure class="' +
      escape(className) +
      '" data-screenshot-run="' +
      escape(run.id) +
      '"><a href="' +
      escape(src) +
      '" target="_blank" rel="noopener" aria-label="打开截图：' +
      escape(topic.title + " · " + label) +
      '"><img src="' +
      escape(src) +
      '" alt="' +
      escape(topic.title + " · " + label + " 实际运行截图") +
      '" loading="lazy" decoding="async" width="1440" height="1050"></a><figcaption>实际截图 · ' +
      escape(label) +
      "</figcaption></figure>"
    );
  }
  const roundLabel = (run) => {
    const match = run.runId.match(/r(\d+)$/);
    return match ? "第 " + Number(match[1]) + " 轮" : "轮次未记录";
  };
  const runSummary = (data, run) =>
    modelLabel(data, run) +
    " · " +
    effortLabel(run.effort) +
    " · " +
    roundLabel(run);
  function setupSelection(data) {
    let selected = [];
    try {
      const stored = JSON.parse(
        sessionStorage.getItem("archive-selection") || "[]",
      );
      if (Array.isArray(stored))
        selected = [...new Set(stored)]
          .filter((id) => data.runs.some((r) => r.id === id))
          .slice(0, 4);
    } catch {}
    const tray = document.getElementById("compare-tray"),
      dialog = document.getElementById("replace-dialog");
    let pending = null;
    let selectionExpanded = false;
    const resizeSelection = () => {
      document.body.style.setProperty(
        "--selection-height",
        tray.hidden
          ? "0px"
          : `${Math.ceil(tray.getBoundingClientRect().height)}px`,
      );
    };
    new ResizeObserver(resizeSelection).observe(tray);
    function save() {
      try {
        sessionStorage.setItem("archive-selection", JSON.stringify(selected));
      } catch {}
      render();
    }
    function render() {
      tray.hidden = !selected.length;
      tray.dataset.count = String(selected.length);
      if (!selected.length) selectionExpanded = false;
      tray.dataset.expanded = String(selectionExpanded);
      document.body.classList.toggle("has-selection", !!selected.length);
      const params = new URLSearchParams();
      selected.forEach((id, i) =>
        params.set(["left", "right", "third", "fourth"][i], id),
      );
      if (selected.length > 2) params.set("layout", "quad");
      const chosen = selected.map((id) =>
        data.runs.find((run) => run.id === id),
      );
      const mixed =
        new Set(chosen.map((run) => run.topicId + "/" + run.promptId)).size > 1;
      tray.innerHTML =
        '<div class="selection-content"><div class="selection-header"><strong>已选 ' +
        selected.length +
        '/4</strong><button class="selection-toggle" data-selection-toggle aria-controls="selection-details" aria-expanded="' +
        selectionExpanded +
        '">' +
        (selectionExpanded ? "收起" : "展开") +
        '</button><div class="actions">' +
        (selected.length >= 2
          ? '<a class="button primary" href="compare.html?' +
            escape(params.toString()) +
            '">开始对比 ' +
            selected.length +
            "/4</a>"
          : '<button class="primary" disabled>开始对比 1/4</button><button data-find-related="' +
            escape(selected[0]) +
            '">选择同任务实验 →</button>') +
        "</div></div>" +
        (mixed
          ? '<div class="selection-warning">含不同任务版本，仅能并排查看，不比较评分</div>'
          : "") +
        '<div id="selection-details" class="selection-details"><div class="selection-tools"><span role="status">' +
        (selected.length < 2
          ? "再选一个实验开始对比"
          : "以 A 为比较基准，可选择最多四个实验") +
        '</span><button data-clear>清空</button></div><div class="selection-items">' +
        selected
          .map((id, i) => {
            const run = data.runs.find((r) => r.id === id);
            const topic = data.topics.find((t) => t.id === run.topicId);
            return (
              '<div class="selection-item"><div><strong>' +
              providerChip(
                modelProviderId(data, run) === "unknown"
                  ? null
                  : modelProviderId(data, run),
                "",
              ) +
              "ABCD"[i] +
              " · " +
              escape(modelLabel(data, run) + " · " + effortLabel(run.effort)) +
              "</strong><small>" +
              escape(topic.title) +
              " · 提示词 " +
              escape(run.promptId) +
              " · " +
              escape(roundLabel(run)) +
              '</small></div><button data-remove="' +
              escape(id) +
              '" aria-label="移除 ' +
              escape(runSummary(data, run)) +
              '">×</button></div>'
            );
          })
          .join("") +
        "</div></div></div>";
      document.querySelectorAll("[data-compare]").forEach((b) => {
        const on = selected.includes(b.dataset.compare);
        b.setAttribute("aria-pressed", String(on));
        b.textContent = b.classList.contains("compare-check")
          ? on
            ? "✓"
            : ""
          : on
            ? "移出对比"
            : b.dataset.compareLabel || "加入对比";
      });
      const base = data.runs.find((run) => run.id === selected[0]);
      document.querySelectorAll("[data-relation-run]").forEach((node) => {
        const run = data.runs.find(
          (run) => run.id === node.dataset.relationRun,
        );
        node.hidden = !base || !run;
        node.textContent =
          !base || !run
            ? ""
            : run.id === base.id
              ? "当前比较基准"
              : "与已选基准：" + relation(data, base, run);
      });
    }
    document.addEventListener("click", (event) => {
      if (event.target.closest("[data-selection-toggle]")) {
        selectionExpanded = !selectionExpanded;
        render();
        tray
          .querySelector("[data-selection-toggle]")
          .focus({ preventScroll: true });
        return;
      }
      const related = event.target.closest("[data-find-related]");
      if (related) {
        const run = data.runs.find((r) => r.id === related.dataset.findRelated);
        if (!run) return;
        const request = new CustomEvent("archive-find-related", {
          detail: { runId: run.id },
          cancelable: true,
        });
        if (document.dispatchEvent(request)) {
          location.href =
            "topic.html?" +
            new URLSearchParams({
              id: run.topicId,
              prompt: run.promptId,
              view: "list",
            });
        }
      }
      const b = event.target.closest("[data-compare]");
      if (b) {
        const id = b.dataset.compare;
        if (!data.runs.some((r) => r.id === id)) return;
        if (selected.includes(id)) selected = selected.filter((v) => v !== id);
        else if (selected.length < 4) selected.push(id);
        else {
          pending = id;
          dialog.querySelector(".replacement-slots").innerHTML = selected
            .map(
              (id, i) =>
                '<button data-slot="' +
                i +
                '">替换 ' +
                "ABCD"[i] +
                "：" +
                escape(
                  runSummary(
                    data,
                    data.runs.find((r) => r.id === id),
                  ),
                ) +
                "</button>",
            )
            .join("");
          dialog.showModal();
          return;
        }
        save();
      }
      const remove = event.target.closest("[data-remove]");
      if (remove) {
        selected = selected.filter((id) => id !== remove.dataset.remove);
        save();
      }
      if (event.target.closest("[data-clear]")) {
        selected = [];
        save();
      }
      const slot = event.target.closest("[data-slot]");
      if (slot && pending) {
        selected[Number(slot.dataset.slot)] = pending;
        pending = null;
        dialog.close();
        save();
      }
      if (event.target.closest("[data-cancel]")) {
        pending = null;
        dialog.close();
      }
    });
    dialog.addEventListener("close", () => {
      pending = null;
    });
    render();
    return render;
  }
  // 实验卡片：调用方通过选项包指定图区、徽章与附加内容，页面不再对标记做字符串替换。
  function runCard(data, r, options = {}) {
    const {
      figure,
      badges = "",
      tagsBadge = executionModeBadge(r),
      articleAttributes = "",
      previewLinkClass = "",
      topicTitle = "",
      footer = "",
    } = options;
    const href = previewURL(r);
    const topic = data.topics.find((t) => t.id === r.topicId);
    const pill =
      '<span class="pill">' +
      escape(
        (isTopicArchived(topic) ? "已归档 · " : "") +
          (r.preview.kind === "none" ? "档案" : "可预览"),
      ) +
      "</span>";
    return (
      '<article class="card run-card"' +
      (articleAttributes ? " " + articleAttributes : "") +
      ">" +
      (figure !== undefined
        ? figure
        : screenshotFigure(data, r, "run-card-screenshot")) +
      '<div class="run-body"><div class="card-top"><span class="eyebrow">' +
      escape(r.type) +
      " / " +
      escape(r.date || "未记录") +
      "</span>" +
      (badges ? '<div class="card-badges">' + badges + pill + "</div>" : pill) +
      "</div><h3>" +
      escape(r.title) +
      "</h3>" +
      (topicTitle
        ? '<small class="run-topic">' + escape(topicTitle) + "</small>"
        : "") +
      "<p>" +
      escape(r.description) +
      '</p><div class="tags"><span>' +
      escape(modelLabel(data, r)) +
      "</span><span>" +
      escape(effortLabel(r.effort)) +
      "</span><span>提示词 " +
      escape(r.promptId) +
      "</span>" +
      tagsBadge +
      '</div><div class="card-actions">' +
      (href
        ? "<a" +
          (previewLinkClass
            ? ' class="' + escape(previewLinkClass) + '"'
            : "") +
          ' href="' +
          escape(href) +
          '" target="_blank" rel="noopener">打开预览 ↗</a>'
        : "") +
      '<a href="' +
      escape(documentURL(r)) +
      '">记录</a><button data-compare="' +
      escape(r.id) +
      '" aria-pressed="false">加入对比</button></div>' +
      footer +
      "</div></article>"
    );
  }
  // Scores describe the recorded screenshot, never unobserved functionality.
  function scoreDetails(run, criteria = run?.scoreCriteria) {
    const s = run?.score;
    const total = scoreValue(run);
    if (total === null && run?.engineeringReport) {
      const er = run.engineeringReport;
      const failed = engineeringFailedLabels(run);
      const href = previewURL(run);
      const casesList =
        Array.isArray(er.cases) && er.cases.length
          ? '<ul class="score-check-list">' +
            er.cases
              .map((c) => {
                const ok = c.s === 1 || c.status === "passed";
                return (
                  "<li><span>" +
                  escape(
                    (c.group || c.g || "") +
                      " · " +
                      (c.label || c.l || c.id || ""),
                  ) +
                  '</span><strong class="' +
                  (ok ? "eng-status-pass" : "eng-status-fail") +
                  '">' +
                  (ok ? "通过" : "未通过") +
                  (typeof c.durationMs === "number"
                    ? " · " + c.durationMs + "ms"
                    : "") +
                  "</strong></li>"
                );
              })
              .join("") +
            "</ul>"
          : "";
      return (
        '<details class="score-details"><summary>工程实测 · ' +
        er.passed +
        "/" +
        er.total +
        "（" +
        er.passRate +
        '%）<span class="score-split">' +
        escape(
          er.durationMs +
            " ms · " +
            (failed.length
              ? "未通过：" + failed.join("、")
              : "黑盒套件全部通过"),
        ) +
        '</span></summary><div class="score-evidence">' +
        engineeringCaseStrip(run) +
        '<p class="score-context">运行环境：' +
        escape(er.runtime) +
        " · 耗时 " +
        er.durationMs +
        " ms</p>" +
        casesList +
        (global.ArchiveEvidence
          ? global.ArchiveEvidence.verification(run)
          : "") +
        '<p class="score-links">' +
        (href
          ? '<a class="score-capture-link" href="' +
            escape(href) +
            '" target="_blank" rel="noopener">打开完整验证报告 ↗</a>'
          : "") +
        (er.file
          ? ' · <a class="score-capture-link" href="' +
            escape(er.file) +
            '" target="_blank" rel="noopener">查看原始 JSON</a>'
          : "") +
        "</p></div></details>"
      );
    }
    const status = {
      insufficient: "证据不足",
      unavailable: "无截图",
      pending: "待评分",
    };
    const capture = {
      result: "结果态",
      initial: "初始态",
      partial: "局部展示",
      blocked: "环境阻塞",
      undemonstrated: "主体未展示",
    };
    const dimensions =
      s?.rubricVersion === 3
        ? [
            ["taskCoverage", "任务可见覆盖", 40],
            ["composition", "构图与层级", 20],
            ["readability", "可读性", 15],
            ["interactionClarity", "操作表达", 10],
            ["craft", "视觉精修", 15],
          ]
        : [
            ["taskCoverage", "任务可见覆盖", 40],
            ["composition", "构图与层级", 15],
            ["readability", "可读性", 15],
            ["interactionClarity", "操作表达", 15],
            ["craft", "视觉精修", 15],
          ];
    const groups = s?.observations
      ? dimensions
          .map(([key, label]) => {
            const checks =
              key === "taskCoverage"
                ? (criteria?.taskChecks || []).map((check) => [
                    check.id,
                    check.label,
                    check.description,
                  ])
                : criteria?.visualChecks?.[key] || [];
            const points =
              key === "taskCoverage" ? s.taskChecks : s.visualChecks;
            return (
              '<section class="score-review-group"><h4>' +
              label +
              "</h4>" +
              (s.status === "rated"
                ? '<ul class="score-check-list">' +
                  checks
                    .map(
                      ([id, name, description]) =>
                        "<li><span" +
                        (description
                          ? ' title="' + escape(description) + '"'
                          : "") +
                        ">" +
                        escape(name) +
                        "</span><strong>" +
                        escape(points?.[id] ?? "未记录") +
                        "/5</strong></li>",
                    )
                    .join("") +
                  "</ul>"
                : "") +
              "<p>" +
              escape(s.observations[key]) +
              "</p></section>"
            );
          })
          .join("")
      : "";
    const confidence = { high: "高", medium: "中", low: "低" }[s?.confidence];
    const manifest = /^catalog\/screenshot-captures\/[a-z0-9/-]+\.json$/.test(
      s?.captureManifest || "",
    )
      ? '<a class="score-capture-link" href="' +
        escape(s.captureManifest) +
        '" target="_blank" rel="noopener">查看采集环境与操作记录</a>'
      : "";
    const frames = run?.scoreEvidence?.frames || [];
    const gallery = frames.length
      ? '<details class="score-captures"><summary>查看已复核的 ' +
        frames.length +
        " 张截图</summary><ul>" +
        frames
          .filter(
            (frame) =>
              /^demos\/[a-z0-9/.-]+\.png$/.test(frame.file) &&
              !frame.file.includes(".."),
          )
          .map(
            (frame) =>
              '<li><a class="score-frame-link" href="' +
              escape(frame.file) +
              '" target="_blank" rel="noopener">' +
              escape(captureFrameLabel(frame, run)) +
              " · " +
              frame.width +
              " × " +
              frame.height +
              "</a></li>",
          )
          .join("") +
        "</ul></details>"
      : "";
    return (
      '<details class="score-details"><summary>截图评分 · ' +
      (total === null ? status[s?.status] || "待评分" : total + "/100") +
      (global.ArchiveEvidence && total !== null
        ? '<span class="score-split">' +
          escape(global.ArchiveEvidence.splitScore(run)) +
          "</span>"
        : "") +
      '</summary><div class="score-evidence">' +
      (global.ArchiveEvidence ? global.ArchiveEvidence.verification(run) : "") +
      '<p class="score-context">规则 v' +
      escape(s?.rubricVersion || "未记录") +
      " · " +
      escape(capture[s?.captureState] || "取景未记录") +
      (confidence ? " · 证据置信度：" + confidence : "") +
      (s?.reviewedFrames?.length
        ? " · 已复核 " + s.reviewedFrames.length + " 张"
        : "") +
      "</p>" +
      (total !== null && s?.dimensions
        ? '<div class="score-dimensions">' +
          dimensions
            .map(
              ([key, label, max]) =>
                '<div class="score-dimension"><span>' +
                label +
                '</span><meter min="0" max="' +
                max +
                '" value="' +
                s.dimensions[key] +
                '" aria-label="' +
                label +
                '"></meter><span>' +
                s.dimensions[key] +
                "/" +
                max +
                "</span></div>",
            )
            .join("") +
          "</div>"
        : "") +
      (s?.status !== "rated" || !groups
        ? "<p>" + escape(s?.evidence || "暂无足够的截图评分依据。") + "</p>"
        : "") +
      groups +
      (s?.limitations?.length
        ? '<div class="score-limitations"><strong>证据限制</strong><ul>' +
          s.limitations
            .map((note) => "<li>" + escape(note) + "</li>")
            .join("") +
          "</ul></div>"
        : "") +
      manifest +
      gallery +
      (s?.ceiling < 100 && total !== null
        ? "<p>" +
          (s?.captureState === "blocked" ? "环境阻塞上限：" : "取景状态上限：") +
          s.ceiling +
          " 分；维度独立评分。</p>"
        : "") +
      "<small>仅评价截图可见成果；同任务、同规则下参考，不能证明功能或性能。</small></div></details>"
    );
  }
  function initNavMore() {
    const menu = document.querySelector(".nav-more");
    if (!menu) return;
    document.addEventListener("click", (event) => {
      if (!menu.contains(event.target) || event.target.closest("a"))
        menu.open = false;
    });
    menu.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        menu.open = false;
        menu.querySelector("summary").focus();
      }
    });
  }
  function providerSlot(provider) {
    if (!provider) return -1;
    let hash = 0x811c9dc5;
    for (let i = 0; i < provider.length; i++)
      hash = Math.imul(hash ^ provider.charCodeAt(i), 0x01000193);
    return hash & 7;
  }
  function scoreTone(value, state) {
    if (!Number.isFinite(value) || (state && state !== "rated")) return "none";
    return value >= 92
      ? "top"
      : value >= 88
        ? "high"
        : value >= 82
          ? "mid"
          : value >= 75
            ? "low"
            : "poor";
  }
  function providerChip(provider, label = provider || "未记录 / 多轮混合") {
    const slot = providerSlot(provider);
    return (
      '<i aria-hidden="true" class="provider-dot" style="--provider-color:var(--provider-' +
      (slot < 0 ? "none" : slot) +
      ')"></i>' +
      escape(label)
    );
  }
  function scoreChip({ value, kind, state }) {
    const tone = scoreTone(value, state);
    return (
      '<span class="score-chip" data-tone="' +
      tone +
      '">' +
      (tone === "none"
        ? state === "insufficient"
          ? "证据不足"
          : state === "legacy"
            ? "旧规则"
            : "未评分"
        : value + (kind === "passRate" ? "%" : "")) +
      "</span>"
    );
  }
  global.ArchiveUI = {
    providerSlot,
    scoreTone,
    providerChip,
    scoreChip,
    initNavMore,
    scoreDetails,
    metric,
    completenessLabel,
    hasRecordedInput,
    documentURL,
    captureURL,
    captureFrames,
    captureCount,
    captureDevice,
    captureFrameLabel,
    screenshotVariants,
    screenshotVariantFor,
    screenshotSrcset,
    screenshotCoverVariants,
    screenshotCoverURL,
    screenshotCoverSrcset,
    screenshotThumbnailURL,
    ensureDetails,
    ensureTexts,
    toolLabel,
    escape,
    modelLabel,
    modelProviderId,
    modelProvider,
    executionMode,
    executionModeLabel,
    executionModeText,
    executionModeBadge,
    isTopicArchived,
    compareModelRuns,
    compareModels,
    effortLabel,
    effortOrder,
    compareEfforts,
    groupedOptions,
    modelFilterOptions,
    promptFor,
    relation,
    compareComplexity,
    evaluationTrackBadge,
    engineeringSummary,
    engineeringCaseStrip,
    engineeringFailedLabels,
    engineeringGroupSummary,
    scoreValue,
    scoreBadge,
    compareRunScores,
    compareRunsBySort,
    bestScoredRun,
    compareTopics,
    complexityBadge,
    filterRuns,
    diff,
    liveEligible,
    liveChoices,
    livePartner,
    liveURL,
    liveOptions,
    liveModeButtons,
    showLiveModes,
    seriesFor,
    previewURL,
    screenshotURL,
    screenshotFigure,
    setupSelection,
    roundLabel,
    runSummary,
    runCard,
  };
})(typeof window !== "undefined" ? window : globalThis);
