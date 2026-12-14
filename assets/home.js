(function () {
  "use strict";
  const data = window.ARCHIVE,
    U = window.ArchiveUI,
    $ = (id) => document.getElementById(id),
    e = U.escape;
  const state = window.ArchiveState.homeFromURL(location.search);
  function renderContinue() {
    const notebook = window.ArchiveNotebook;
    const latest = notebook.read().recent[0];
    $("continue-browsing").hidden = !latest;
    $("continue-browsing").innerHTML = latest
      ? `<a href="${e(notebook.href(latest))}">继续上次浏览：${e(notebook.label(latest))}</a><a href="library.html">全部收藏与记录 →</a>`
      : "";
  }
  renderContinue();
  addEventListener("archive-notebook-change", renderContinue);
  $("open-recommendations").addEventListener("click", () =>
    $("recommended-start").showModal(),
  );
  $("recommended-pairs").innerHTML =
    window.ArchiveDiscovery.recommendations(data)
      .map(
        (pair) =>
          `<article class="recommended-pair"><h3>${e(pair.title)}</h3><p>${e(data.topics.find((topic) => topic.id === pair.a.topicId).title)} · ${e(U.runSummary(data, pair.a))} / ${e(U.runSummary(data, pair.b))}</p><small>${e(U.relation(data, pair.a, pair.b))}；两条均有已评分截图，其他运行条件仍需核对。</small><a data-recommendation="${pair.kind}" href="${e(pair.href)}">实时对比 →</a></article>`,
      )
      .join("") || "<p>暂时没有满足证据要求的推荐组合，请从目录挑选。</p>";
  const mobileDisplay = matchMedia("(max-width: 700px)");
  const syncDisplayOptions = () => {
    $("display-options").open = !mobileDisplay.matches;
  };
  syncDisplayOptions();
  mobileDisplay.addEventListener("change", syncDisplayOptions);
  document.addEventListener("click", (event) => {
    if (mobileDisplay.matches && !event.target.closest("#display-options"))
      $("display-options").open = false;
  });
  document.addEventListener("keydown", (event) => {
    if (
      event.key === "Escape" &&
      mobileDisplay.matches &&
      $("display-options").open &&
      !document.querySelector("dialog[open]")
    ) {
      $("display-options").open = false;
      $("display-options").querySelector("summary").focus();
    }
  });

  // 排序默认值随分组变化：主题按复杂度，实验按截图评分（与主题页口径一致）。
  const defaultSort = () => (state.group === "runs" ? "score" : "complexity");
  const effectiveSort = () =>
    state.group === "topics" ? "complexity" : state.sort || defaultSort();
  let visible = 9;
  let restoredScroll = 0;
  let lastViewed = "";
  try {
    const saved = JSON.parse(
      sessionStorage.getItem("archive-home-return") || "null",
    );
    const navigation = performance.getEntriesByType("navigation")[0];
    if (saved?.url === location.href && navigation?.type === "back_forward") {
      visible = saved.visible;
      restoredScroll = saved.scroll;
      lastViewed = saved.lastItem || "";
    }
  } catch {}
  addEventListener("pagehide", () => {
    try {
      sessionStorage.setItem(
        "archive-home-return",
        JSON.stringify({
          url: location.href,
          visible,
          scroll: scrollY,
          lastItem: lastViewed,
        }),
      );
    } catch {}
  });
  $("project-grid").addEventListener("click", (event) => {
    if (event.target.closest("a, [data-preview]"))
      lastViewed =
        event.target.closest("[data-item]")?.dataset.item || lastViewed;
  });
  function markVisited() {
    document
      .querySelectorAll("[data-item]")
      .forEach((card) =>
        card.classList.toggle("last-visited", card.dataset.item === lastViewed),
      );
  }
  addEventListener("pageshow", markVisited);
  $("stats").innerHTML = [
    [data.topics.length, "实验主题"],
    [data.runs.length, "实验记录"],
    [data.runs.filter((r) => r.preview.kind !== "none").length, "可预览"],
  ]
    .map(
      ([n, label]) =>
        '<div role="listitem"><strong>' +
        n +
        "</strong><span>" +
        label +
        "</span></div>",
    )
    .join("");
  $("guide-count").textContent =
    data.guides.length + " 个技术主题 · 说明与可运行示例";
  const options = (id, items) =>
    $(id).insertAdjacentHTML(
      "beforeend",
      items
        .map(
          ([value, label]) =>
            '<option value="' + e(value) + '">' + e(label) + "</option>",
        )
        .join(""),
    );
  options(
    "category",
    data.categories.map((c) => [c.id, c.label]),
  );
  const providers = [
    ...new Set(data.models.map((model) => model.provider || "unknown")),
  ].sort((a, b) => {
    if (a === b) return 0;
    if (a === "unknown") return 1;
    if (b === "unknown") return -1;
    return a.localeCompare(b, "en");
  });
  options(
    "provider",
    providers.map((provider) => [
      provider,
      provider === "unknown" ? "未记录 / 多轮混合" : provider,
    ]),
  );
  $("model").insertAdjacentHTML("beforeend", U.modelFilterOptions(data.models));
  options(
    "type",
    [...new Set(data.runs.map((r) => r.type))].map((t) => [t, t]),
  );
  options("tool", [
    ...data.tools.map((tool) => [tool.id, tool.label]),
    ["unknown", "未记录工具"],
  ]);
  options(
    "prompt",
    data.prompts.map((p) => [
      p.topicId + "/" + p.id,
      data.topics.find((t) => t.id === p.topicId).title + " / " + p.id,
    ]),
  );
  const selection = U.setupSelection(data);
  const previewScopes = new Map();
  const cardSelectedRuns = new Map();
  let lastTopicRenderers = new Map();
  function podiumRuns(runs, activeRun, isEngineering) {
    const basePrompt = activeRun?.promptId;
    const pool = [...runs]
      .filter((r) =>
        isEngineering
          ? Boolean(r.engineeringReport)
          : Boolean(U.screenshotURL(r)) && (!basePrompt || r.promptId === basePrompt),
      )
      .sort(U.compareRunScores);
    const chosen = [];
    const seenProviders = new Set();
    const seenModels = new Set();
    for (const r of pool) {
      const prov = U.modelProviderId(data, r);
      if (!seenProviders.has(prov) && !seenModels.has(r.modelId)) {
        chosen.push(r);
        seenProviders.add(prov);
        seenModels.add(r.modelId);
      }
      if (chosen.length === 3) break;
    }
    if (chosen.length < 3) {
      for (const r of pool) {
        if (!seenModels.has(r.modelId)) {
          chosen.push(r);
          seenModels.add(r.modelId);
        }
        if (chosen.length === 3) break;
      }
    }
    return chosen.length >= 2 ? chosen : [];
  }
  // 封面实际显示宽度随视图变化，按视图声明 sizes，浏览器才不会多取大图。
  // 封面槽位宽度必须与实际渲染宽度一致：声明偏小会让浏览器取到过窄的变体。
  // 主题列表与实验账本是两套不同的槽位，不能共用一份声明。
  const COVER_SIZES = {
    compact:
      "(max-width: 700px) calc(100vw - 34px), (max-width: 1100px) 46vw, 400px",
    grid: "(max-width: 700px) calc(100vw - 34px), (max-width: 1100px) 46vw, 610px",
    list: "(max-width: 700px) 88px, 224px",
    ledger: "(max-width: 700px) 76px, (max-width: 1100px) 64px, 88px",
  };
  const coverSizes = () =>
    COVER_SIZES[
      state.group === "runs" && state.view === "list" ? "ledger" : state.view
    ] || COVER_SIZES.compact;
  function galleryFigure(run, className, source = U.screenshotURL(run)) {
    if (!source) return "";
    const live =
      className === "topic-cover" && run.preview.embed && U.previewURL(run);
    const compare = live ? U.liveURL(data, run) : "";
    const isShot = source === U.screenshotURL(run);
    // 竖版整页截图用派生的 16:10 顶部裁剪封面，原始长图仍可放大查看。
    const covers = isShot ? U.screenshotCoverVariants(run) : [];
    const variants = isShot && !covers.length ? U.screenshotVariants(run) : [];
    const thumbnail =
      (covers.length ? U.screenshotCoverURL(run, 240) : variants[0]?.path) ||
      source;
    const responsive = covers.length
      ? '"' + U.screenshotCoverSrcset(run) + ' sizes="' + e(coverSizes()) + '"'
      : variants.length
        ? '" srcset="' +
          e(
            variants
              .map((variant) => variant.path + " " + variant.width + "w")
              .join(", "),
          ) +
          '" sizes="' +
          e(coverSizes()) +
          '"'
        : "";
    const dims = covers.length
      ? covers[0]
      : {
          width: run.screenshotInfo?.width || 1440,
          height: run.screenshotInfo?.height || 1050,
        };
    return (
      '<figure class="' +
      className +
      '" data-screenshot-run="' +
      e(run.id) +
      '"><button class="cover-preview" data-preview="' +
      e(run.id) +
      '" aria-label="放大预览：' +
      e(run.title + " · " + U.runSummary(data, run)) +
      '"><img src="' +
      e(thumbnail) +
      responsive +
      '" data-original="' +
      e(source) +
      '" alt="' +
      e(run.title + " 实际运行截图") +
      '" loading="lazy" decoding="async"' +
      (covers.length ? ' class="cover-image"' : "") +
      ' width="' +
      dims.width +
      '" height="' +
      dims.height +
      '">' +
      '<span class="cover-hint" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/><path d="m8 8-5-5m13 5 5-5M8 16l-5 5m13-5 5 5"/></svg></span></button>' +
      (live
        ? `<div class="cover-live"><button data-preview="${e(run.id)}" data-live aria-haspopup="dialog">▶ 实时预览</button>${compare ? `<a href="${e(compare)}" title="以封面作品为 A，打开同任务的实时对比">模型对比 →</a>` : ""}</div>`
        : "") +
      '<div class="image-feedback"><span>截图加载中…</span><button data-retry-image hidden>重试</button></div>' +
      "<figcaption><span>" +
      (covers.length ? "实际截图 · 首屏" : "实际截图") +
      "</span><strong>" +
      e(
        U.modelLabel(data, run) +
          " · " +
          U.effortLabel(run.effort) +
          " · " +
          run.promptId,
      ) +
      "</strong></figcaption></figure>"
    );
  }
  function placeholder(title, topic = null) {
    const engineering = topic?.evaluationTrack === "engineering";
    const subtitle = engineering ? "工程黑盒测试套件 · 见验证报告" : "暂无截图";
    return (
      '<div class="topic-placeholder' +
      (engineering ? " engineering-placeholder" : "") +
      '"><span>' +
      e(title) +
      "</span><small>" +
      subtitle +
      "</small></div>"
    );
  }
  function formatDurationShort(ms) {
    if (typeof ms !== "number" || !Number.isFinite(ms)) return "";
    return ms >= 1000 ? (ms / 1000).toFixed(2) + "s" : ms + "ms";
  }
  function engineeringPanel(topic, run, compact = false) {
    const categoryLabel =
      data.categories.find((c) => c.id === topic?.category)?.label || "工程实测";
    const er = run?.engineeringReport;
    if (!er) {
      return (
        '<div class="engineering-panel eng-tone-idle' +
        (compact ? " engineering-panel-compact" : "") +
        '"><div class="eng-panel-head"><span class="eng-domain">' +
        e(categoryLabel) +
        '</span><span class="eng-runtime">' +
        e(topic?.harness?.runtime || "本地黑盒套件") +
        '</span></div><div class="eng-panel-main"><strong class="eng-ratio">待实测</strong><p class="eng-subnote">已配备零外部依赖黑盒测试套件，等待首轮模型运行。</p></div></div>'
      );
    }
    const allPass = er.passed === er.total;
    const tone = allPass ? "eng-tone-pass" : "eng-tone-warn";
    const failed = U.engineeringFailedLabels(run);
    const groups = U.engineeringGroupSummary(run, 4);
    const stack = (run.stack || []).slice(0, 3).join(" · ");
    return (
      '<div class="engineering-panel ' +
      tone +
      (compact ? " engineering-panel-compact" : "") +
      '"><div class="eng-panel-head"><span class="eng-domain">' +
      e(categoryLabel) +
      "</span>" +
      (stack ? '<span class="eng-stack">' + e(stack) + "</span>" : "") +
      '<span class="eng-duration">' +
      e(formatDurationShort(er.durationMs)) +
      '</span></div><div class="eng-panel-main"><div class="eng-score-block"><strong class="eng-ratio">' +
      er.passed +
      "/" +
      er.total +
      '</strong><span class="eng-rate">' +
      er.passRate +
      '%</span><span class="eng-state">' +
      (allPass ? "全部通过" : failed.length + " 项未通过") +
      '</span></div><div class="eng-matrix-block">' +
      U.engineeringCaseStrip(run) +
      '<div class="eng-case-note">' +
      (failed.length
        ? '<span class="eng-fail-note">未通过：' +
          e(failed.join("、")) +
          "</span>"
        : groups.length
          ? '<span class="eng-groups">' + e(groups.join(" · ")) + "</span>"
          : '<span class="eng-groups">黑盒验收套件已通过</span>') +
      "</div></div></div>" +
      (!compact
        ? '<button class="eng-panel-foot" data-preview="' +
          e(run.id) +
          '" aria-label="预览工程验证报告：' +
          e(topic.title + " · " + U.runSummary(data, run)) +
          '"><span>实测来源 · ' +
          e(
            U.modelLabel(data, run) +
              " · " +
              U.effortLabel(run.effort) +
              " · " +
              run.promptId,
          ) +
          "</span><em>预览报告 ⤢</em></button>"
        : "") +
      "</div>"
    );
  }
  function setupGalleryImages() {
    $("project-grid")
      .querySelectorAll("figure[data-screenshot-run]")
      .forEach((figure, index) => {
        const img = figure.querySelector("img");
        const feedback = figure.querySelector(".image-feedback");
        if (!img || !feedback) return;
        const retry = feedback.querySelector("button");
        const update = () => {
          const failed = img.complete && !img.naturalWidth;
          feedback.hidden = img.complete && !failed;
          feedback.querySelector("span").textContent = failed
            ? "截图加载失败"
            : "截图加载中…";
          // 只有加载失败才播报，正常路径不创建实时区域。
          if (failed) feedback.setAttribute("role", "alert");
          else feedback.removeAttribute("role");
          retry.hidden = !failed;
          figure.classList.toggle("image-failed", failed);
        };
        img.addEventListener("load", update);
        img.addEventListener("error", update);
        retry.addEventListener("click", () => {
          feedback.querySelector("span").textContent = "截图加载中…";
          feedback.removeAttribute("role");
          retry.hidden = true;
          figure.classList.remove("image-failed");
          const source = img.getAttribute("src");
          const srcset = img.getAttribute("srcset");
          img.removeAttribute("srcset");
          img.removeAttribute("src");
          img.setAttribute("src", source);
          if (srcset) img.setAttribute("srcset", srcset);
        });
        if (index < 2) {
          img.loading = "eager";
          img.fetchPriority = "high";
        }
        update();
      });
  }
  function render(reset = false) {
    const sort = effectiveSort();
    if (reset) visible = 9;
    const matched = U.filterRuns(data, { ...state, sort });
    previewScopes.clear();
    let items;
    let totalItems = matched.length;
    let topicSections = null;
    if (state.group === "runs")
      items = matched.slice(0, visible).map((r) => {
        const topic = data.topics.find((t) => t.id === r.topicId);
        previewScopes.set(r.id, { runs: [r], source: U.screenshotURL(r) });
        return U.runCard(data, r, {
          figure: r.screenshot
            ? galleryFigure(r, "run-card-screenshot")
            : r.engineeringReport
              ? engineeringPanel(topic, r, true)
              : placeholder(r.title, topic),
          badges:
            U.executionModeBadge(r) +
            U.scoreBadge(r).replace(">评分 ", ">截图评分 ") +
            U.complexityBadge(topic),
          tagsBadge: "",
          articleAttributes:
            'data-item="' + e(r.id) + '" data-topic="' + e(r.topicId) + '"',
          previewLinkClass: "preview-link",
          topicTitle: topic?.title || "",
          footer:
            '<div class="run-list-score">' +
            U.scoreBadge(r).replaceAll("score-chip", "list-score") +
            '</div><time class="run-list-date">' +
            e(r.date || "日期未记录") +
            "</time>",
        });
      });
    else {
      const topics = [...new Set(matched.map((r) => r.topicId))].map((id) =>
        data.topics.find((t) => t.id === id),
      );
      if (
        !state.provider &&
        !state.tool &&
        !state.model &&
        !state.type &&
        !state.prompt &&
        !state.preview &&
        !state.screenshot &&
        !state.comparable
      ) {
        topics.push(
          ...data.topics.filter(
            (t) =>
              !data.runs.some((r) => r.topicId === t.id) &&
              (state.testing === "all" ||
                U.isTopicArchived(t) === (state.testing === "archived")) &&
              (!state.track ||
                (state.track === "engineering") ===
                  (t.evaluationTrack === "engineering")) &&
              (!state.category || t.category === state.category) &&
              (!state.q ||
                [t.title, t.description, t.id]
                  .join(" ")
                  .toLowerCase()
                  .includes(state.q.toLowerCase())),
          ),
        );
      }
      topics.sort((a, b) => U.compareTopics(a, b, matched, sort));
      totalItems = topics.length;
      lastTopicRenderers = new Map();
      const renderTopicCard = (t) => {
        const runs = matched.filter((r) => r.topicId === t.id),
          all = data.runs.filter((r) => r.topicId === t.id),
          first = runs[0];
        const isEngineering = t.evaluationTrack === "engineering";
        const latest = [...runs].sort(
          (a, b) =>
            (b.date || "").localeCompare(a.date || "") ||
            U.compareModelRuns(data, a, b),
        )[0];
        const topRated = U.bestScoredRun(runs);
        const topEngineering = isEngineering
          ? [...runs]
              .filter((r) => r.engineeringReport)
              .sort(U.compareRunScores)[0]
          : null;
        const screenshotRun =
          U.bestScoredRun(runs.filter((r) => U.screenshotURL(r))) ||
          [...runs]
            .filter((r) => U.screenshotURL(r))
            .sort(U.compareRunScores)[0];
        const coverRun =
          t.thumbnail &&
          data.runs.find((r) => r.id === t.thumbnail.sourceRunId);
        const defaultDisplayed =
          screenshotRun ||
          (coverRun && runs.some((r) => r.id === coverRun.id)
            ? coverRun
            : null);
        const podium = podiumRuns(
          runs,
          defaultDisplayed || topEngineering || latest,
          isEngineering,
        );
        const pickedId = cardSelectedRuns.get(t.id);
        const pickedRun = pickedId && runs.find((r) => r.id === pickedId);
        const displayedRun =
          !isEngineering && pickedRun && U.screenshotURL(pickedRun)
            ? pickedRun
            : defaultDisplayed;
        const activeEngineering =
          isEngineering && pickedRun?.engineeringReport
            ? pickedRun
            : topEngineering;
        let previewRun =
          (activeEngineering && U.previewURL(activeEngineering)
            ? activeEngineering
            : null) ||
          (latest && U.previewURL(latest) ? latest : null) ||
          runs.find((r) => U.previewURL(r));
        const source =
          displayedRun && U.screenshotURL(displayedRun)
            ? U.screenshotURL(displayedRun)
            : displayedRun
              ? t.thumbnail?.path || null
              : null;
        const cover = displayedRun
          ? galleryFigure(displayedRun, "topic-cover", source)
          : "";
        // The direct entry and the cover must refer to the same experiment.
        if (displayedRun)
          previewRun = U.previewURL(displayedRun) ? displayedRun : null;
        const inspectRun =
          displayedRun || activeEngineering || previewRun || first;
        if (inspectRun) previewScopes.set(inspectRun.id, { runs, source });
        for (const pr of podium) {
          previewScopes.set(pr.id, {
            runs,
            source: U.screenshotURL(pr) || source,
          });
        }
        const summaryRun =
          displayedRun || activeEngineering || topRated || latest;
        const summaryLabel = displayedRun
          ? U.scoreValue(displayedRun) !== null
            ? "封面优先选用当前筛选内截图评分最高的实验；分数仅对应本次实验，不代表主题总分或模型排名。"
            : "封面使用当前筛选内的可用截图；该实验没有可用的数值评分。"
          : isEngineering && summaryRun?.engineeringReport
            ? "工程实测看板优先展示当前筛选内黑盒测试通过率最高的实验；结果对应本次套件实测。"
            : "当前筛选内暂无截图；可查看实验记录与输入。";
        const podiumCompare =
          podium.length >= 2 &&
          U.liveEligible(data, podium[0]) &&
          U.liveEligible(data, podium[1]) &&
          podium[0].promptId === podium[1].promptId
            ? U.liveURL(data, podium[0], podium[1])
            : "";
        const podiumMarkup = podium.length
          ? '<div class="topic-podium" aria-label="本案例头部跨厂模型"><div class="podium-head"><span>头部跨厂模型</span>' +
            (podiumCompare
              ? '<a class="podium-compare" href="' +
                e(podiumCompare) +
                '">对比 Top 2 →</a>'
              : "") +
            '</div><div class="podium-list">' +
            podium
              .map((pr, idx) => {
                const active = pr.id === (displayedRun || activeEngineering)?.id;
                const scoreVal = U.scoreValue(pr);
                const scoreLabel =
                  scoreVal !== null
                    ? String(scoreVal)
                    : pr.engineeringReport
                      ? pr.engineeringReport.passRate + "%"
                      : "—";
                return (
                  '<button class="podium-row" type="button" data-podium-topic="' +
                  e(t.id) +
                  '" data-podium-run="' +
                  e(pr.id) +
                  '" aria-pressed="' +
                  String(active) +
                  '" title="点击在卡片内切换预览：' +
                  e(U.runSummary(data, pr)) +
                  '"><span class="podium-rank">' +
                  (idx + 1) +
                  '</span><strong class="podium-model">' +
                  e(U.modelLabel(data, pr)) +
                  '</strong><span class="podium-provider">' +
                  e(U.modelProvider(data, pr)) +
                  '</span><span class="podium-score">' +
                  e(scoreLabel) +
                  "</span></button>"
                );
              })
              .join("") +
            "</div></div>"
          : "";
        lastTopicRenderers.set(t.id, () => renderTopicCard(t));

        return (
          '<article class="card topic-card' +
          (cover ? " has-cover" : "") +
          (isEngineering ? " engineering-card" : "") +
          '" data-item="' +
          e(t.id) +
          '">' +
          (cover ||
            (isEngineering
              ? engineeringPanel(t, activeEngineering || latest)
              : placeholder(t.title, t))) +
          '<div class="topic-body"><div class="card-top"><span class="eyebrow">' +
          (isEngineering ? "非前端工程" : "实验主题") +
          '</span><div class="card-badges">' +
          (U.isTopicArchived(t) ? '<span class="pill">已归档</span>' : "") +
          U.evaluationTrackBadge(t) +
          U.executionModeBadge(previewRun) +
          U.complexityBadge(t) +
          (displayedRun
            ? U.scoreBadge(displayedRun).replace(">评分 ", ">本次实验截图评分 ")
            : activeEngineering?.engineeringReport
              ? U.scoreBadge(activeEngineering)
              : latest?.engineeringReport
                ? U.scoreBadge(latest)
                : "") +
          '</div></div><h3><a href="topic.html?id=' +
          t.id +
          '">' +
          e(t.title) +
          "</a></h3><p>" +
          e(t.description) +
          "</p>" +
          podiumMarkup +
          '<div class="topic-metadata"><button class="topic-metrics" data-pick-topic="' +
          e(t.id) +
          '" aria-haspopup="dialog" title="快速挑选同主题实验">挑选模型 · ' +
          new Set(runs.map((r) => r.modelId)).size +
          " 个模型 · " +
          (runs.length !== all.length ? "匹配 " : "") +
          runs.length +
          " 条实验" +
          (runs.length !== all.length ? " / 共 " + all.length + " 个" : "") +
          ' ▾</button><details class="experiment-info"><summary>封面与实验信息</summary><p class="topic-secondary">' +
          e(data.categories.find((c) => c.id === t.category).label) +
          '</p><div class="latest-run"><span>' +
          e(summaryLabel) +
          "</span><strong>" +
          e(
            summaryRun
              ? U.modelLabel(data, summaryRun) +
                  " · " +
                  U.effortLabel(summaryRun.effort)
              : "尚无实验记录",
          ) +
          '</strong></div><details class="topic-models"><summary>全部模型</summary><div class="tags">' +
          [
            ...new Set(
              [...runs]
                .sort((a, b) => U.compareModelRuns(data, a, b))
                .map((r) => U.modelLabel(data, r)),
            ),
          ]
            .map((m) => "<span>" + e(m) + "</span>")
            .join("") +
          "</div></details>" +
          (previewRun
            ? '<p class="preview-source">预览来源 · ' +
              e(U.runSummary(data, previewRun)) +
              "</p>"
            : "") +
          '</details></div><div class="card-actions">' +
          (previewRun
            ? '<a class="preview-link" href="' +
              e(U.previewURL(previewRun)) +
              '" target="_blank" rel="noopener" aria-label="打开预览：' +
              e(t.title + " · " + U.runSummary(data, previewRun)) +
              '">' +
              (previewRun.preview.kind === "report"
                ? "验证报告 ↗"
                : "实时预览 ↗") +
              "</a>"
            : '<span class="no-preview">' +
              (isEngineering ? "待运行套件" : "仅档案") +
              "</span>") +
          '<a href="topic.html?id=' +
          t.id +
          '">查看实验 →</a>' +
          (inspectRun
            ? '<button data-compare="' +
              e(inspectRun.id) +
              '" title="' +
              e(U.runSummary(data, inspectRun) + " · " + inspectRun.promptId) +
              '" aria-pressed="false">加入对比</button>'
            : "") +
          "</div></div></article>"
        );
      };
      const visibleTopics = topics.slice(0, visible);
      const visualVisible = visibleTopics.filter(
        (t) => t.evaluationTrack !== "engineering",
      );
      const engVisible = visibleTopics.filter(
        (t) => t.evaluationTrack === "engineering",
      );
      const totalVisual = topics.filter(
        (t) => t.evaluationTrack !== "engineering",
      ).length;
      const totalEng = topics.filter(
        (t) => t.evaluationTrack === "engineering",
      ).length;
      if (engVisible.length) {
        topicSections = [];
        if (visualVisible.length) {
          topicSections.push(...visualVisible.map(renderTopicCard));
        }
        topicSections.push(
          '<div class="track-section-head" data-track-section="engineering"><div class="track-section-title"><strong>非前端工程基准</strong><span>' +
            totalEng +
            ' 个主题 · 后端 / 调试重构 / SQL 引擎 / CLI 黑盒自动化实测</span></div>' +
            (visualVisible.length
              ? '<button class="track-section-link" data-track-jump="engineering">只看工程 →</button>'
              : '<button class="track-section-link" data-track-jump="">查看全部轨道 →</button>') +
            "</div>",
          '<div class="engineering-track-grid">' +
            engVisible.map(renderTopicCard).join("") +
            "</div>",
        );
        items = topicSections;
      } else {
        items = visibleTopics.map(renderTopicCard);
      }
    }
    $("project-grid").className =
      "cards " +
      state.view +
      (state.group === "runs" && state.view === "list" ? " run-ledger" : "");
    let displayed = items;
    const ledger = state.group === "runs" && state.view === "list";
    if (ledger && state.runGrouping === "topic") {
      const groups = [
        ...new Set(matched.slice(0, visible).map((r) => r.topicId)),
      ];
      displayed = groups.flatMap((id) => [
        '<h3 class="run-group-title">' +
          e(data.topics.find((t) => t.id === id).title) +
          "</h3>",
        ...displayed.filter((html, i) => matched[i].topicId === id),
      ]);
    }
    $("project-grid").innerHTML =
      (ledger
        ? '<div class="run-list-heading" aria-hidden="true"><span>截图</span><span>作品 / 主题</span><span>模型 / 档位</span><span>截图评分</span><span>日期</span><span>操作</span></div>'
        : "") + displayed.join("");
    $("run-grouping-control").hidden = !ledger;
    $("run-grouping").checked = state.runGrouping === "topic";
    markVisited();
    setupGalleryImages();
    $("result-count").textContent =
      "当前范围：" +
      totalItems +
      " 个" +
      (state.group === "runs" ? "实验" : "主题") +
      " · " +
      matched.length +
      " 条匹配记录";
    $("range").textContent = totalItems
      ? "显示 " + Math.min(visible, totalItems) + " / " + totalItems
      : "";
    $("empty").hidden = !!totalItems;
    $("load-more").hidden = visible >= totalItems;
    document
      .querySelectorAll("[data-group]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.group === state.group)),
      );
    $("sort").closest("label").hidden = state.group !== "runs";
    $("sort").value = sort;
    $("sort-context").hidden = state.group !== "topics";
    document
      .querySelectorAll("[data-view]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.view === state.view)),
      );
    for (const key of [
      "q",
      "category",
      "provider",
      "tool",
      "model",
      "type",
      "prompt",
      "preview",
      "testing",
    ])
      $(key).value = state[key];
    $("sort").value = sort;
    $("sort-context").hidden = state.group !== "topics";
    if (!state.model && state.provider && state.provider !== "unknown")
      $("model").value = "provider:" + state.provider;
    $("preview-only").setAttribute(
      "aria-pressed",
      String(state.preview === "yes"),
    );
    document
      .querySelectorAll("[data-track]")
      .forEach((button) =>
        button.setAttribute(
          "aria-pressed",
          String(state.track === button.dataset.track),
        ),
      );
    document
      .querySelectorAll("[data-quick]")
      .forEach((button) =>
        button.setAttribute(
          "aria-pressed",
          String(state[button.dataset.quick] === "yes"),
        ),
      );
    const filterCount = [
      "provider",
      "tool",
      "type",
      "prompt",
      "preview",
    ].filter((key) => state[key]).length;
    $("filter-count").textContent = filterCount ? "· " + filterCount : "";
    const mobileCount = [
      "category",
      "model",
      "provider",
      "tool",
      "type",
      "prompt",
      "preview",
    ].filter((key) => state[key]).length;
    $("mobile-filter-toggle").textContent =
      "筛选" + (mobileCount ? " · " + mobileCount : "");
    $("active-filters").innerHTML = [
      "q",
      "category",
      "provider",
      "tool",
      "model",
      "type",
      "prompt",
      "preview",
      "testing",
      "track",
      "sort",
      "screenshot",
      "comparable",
    ]
      .filter(
        (key) =>
          state[key] &&
          !(key === "sort" && state[key] === defaultSort()) &&
          !(key === "testing" && state[key] === "active"),
      )
      .map((key) => {
        const label = ["screenshot", "comparable"].includes(key)
          ? { screenshot: "有截图", comparable: "多模型可对比" }[key]
          : key === "track"
            ? { visual: "轨道：视觉交互", engineering: "轨道：工程实测" }[
                state[key]
              ]
            : key === "q"
              ? "搜索：" + state[key]
              : key === "testing"
                ? { active: "参与测试", archived: "已归档", all: "全部案例" }[
                    state[key]
                  ]
                : $(key).selectedOptions?.[0]?.textContent.trim() || state[key];
        return (
          '<button data-remove-filter="' +
          key +
          '" aria-label="移除筛选 ' +
          e(label) +
          '">' +
          e(label) +
          " ×</button>"
        );
      })
      .join("");
    document.querySelectorAll("[data-testing]").forEach((link) => {
      const key = link.dataset.testing;
      const count = data.topics.filter(
        (t) => key === "all" || U.isTopicArchived(t) === (key === "archived"),
      ).length;
      link.textContent =
        { active: "参与测试", archived: "已归档", all: "全部案例" }[key] +
        " · " +
        count;
      if (key === state.testing) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    const search = new URLSearchParams();
    Object.entries(state).forEach(([k, v]) => {
      if (!v || k === "sort") return;
      search.set(k, v);
    });
    // 排序始终按当前口径写进地址：主题视图固定复杂度，实验视图记录实际选择。
    search.set("sort", effectiveSort());
    history.replaceState(null, "", "?" + search.toString() + location.hash);
    updateFacetCounts();
    selection();
  }
  function updateFacetCounts() {
    for (const key of [
      "category",
      "model",
      "provider",
      "tool",
      "type",
      "prompt",
      "preview",
    ]) {
      const candidates = U.filterRuns(data, {
        ...state,
        ...(key === "model" || key === "provider"
          ? { model: "", provider: "" }
          : { [key]: "" }),
      });
      for (const option of $(key).options) {
        option.dataset.label ||= option.textContent;
        const count = candidates.filter((run) => {
          if (!option.value) return true;
          if (key === "model" && option.dataset.provider)
            return U.modelProviderId(data, run) === option.dataset.provider;
          const topic = data.topics.find((topic) => topic.id === run.topicId);
          return (
            {
              category: topic.category,
              model: run.modelId,
              provider:
                data.models.find((model) => model.id === run.modelId)
                  ?.provider || "unknown",
              tool: run.environment.toolId || "unknown",
              type: run.type,
              prompt: run.topicId + "/" + run.promptId,
              preview: run.preview.kind === "none" ? "no" : "yes",
            }[key] === option.value
          );
        }).length;
        // 计数没变就不重写选项文字，避免每次输入都改动几十个节点。
        if (option.dataset.count === String(count)) continue;
        option.dataset.count = String(count);
        option.textContent =
          (option.hasAttribute("data-indent") ? "　" : "") +
          option.dataset.label +
          " · " +
          count +
          " 条实验";
      }
    }
  }
  let searchTimer = 0;
  [
    "q",
    "category",
    "provider",
    "tool",
    "model",
    "type",
    "prompt",
    "preview",
    "testing",
    "sort",
  ].forEach((key) =>
    $(key).addEventListener(key === "q" ? "input" : "change", (ev) => {
      state[key] = ev.target.value;
      if (key === "model") {
        const provider = ev.target.selectedOptions[0]?.dataset.provider;
        if (provider) {
          state.provider = provider;
          state.model = "";
        } else if (
          !state.model ||
          U.modelProviderId(data, { modelId: state.model }) !== state.provider
        ) {
          state.provider = "";
        }
      } else if (
        key === "provider" &&
        state.provider &&
        state.model &&
        U.modelProviderId(data, { modelId: state.model }) !== state.provider
      ) {
        state.model = "";
      }
      // 搜索输入加防抖：一次连打只渲染一次，其余控件仍然立即生效。
      if (key === "q") {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
          render(true);
          U.metric("archive_search", {
            query_length: state.q.length,
            result_count: U.filterRuns(data, state).length,
          });
        }, 150);
        return;
      }
      clearTimeout(searchTimer);
      render(true);
      U.metric("archive_filter", {
        field: key,
        result_count: U.filterRuns(data, state).length,
      });
    }),
  );
  document.querySelectorAll("[data-group]").forEach((b) =>
    b.addEventListener("click", () => {
      state.group = b.dataset.group;
      render(true);
    }),
  );
  document.querySelectorAll("[data-view]").forEach((b) =>
    b.addEventListener("click", () => {
      state.view = b.dataset.view;
      render();
    }),
  );
  document.querySelectorAll("[data-testing]").forEach((link) =>
    link.addEventListener("click", (event) => {
      event.preventDefault();
      state.testing = link.dataset.testing;
      render(true);
    }),
  );
  $("mobile-filter-toggle").addEventListener("click", () => {
    const expanded =
      $("mobile-filter-toggle").getAttribute("aria-expanded") !== "true";
    $("mobile-filter-toggle").setAttribute("aria-expanded", String(expanded));
    $("filter-layout").classList.toggle("filters-expanded", expanded);
  });
  $("load-more").addEventListener("click", () => {
    visible += 9;
    render();
  });
  $("run-grouping").addEventListener("change", (event) => {
    state.runGrouping = event.target.checked ? "topic" : "";
    render();
  });
  document.querySelectorAll("[data-track]").forEach((button) =>
    button.addEventListener("click", () => {
      const value = button.dataset.track;
      state.track = state.track === value ? "" : value;
      render(true);
    }),
  );
  $("project-grid").addEventListener("click", (event) => {
    const jump = event.target.closest("[data-track-jump]");
    if (!jump) return;
    state.track = jump.dataset.trackJump;
    render(true);
  });
  document.querySelectorAll("[data-quick]").forEach((button) =>
    button.addEventListener("click", () => {
      const key = button.dataset.quick;
      state[key] = state[key] ? "" : "yes";
      render(true);
    }),
  );
  $("preview-only").addEventListener("click", () => {
    state.preview = state.preview === "yes" ? "" : "yes";
    render(true);
  });
  document.querySelectorAll("[data-reset]").forEach((b) =>
    b.addEventListener("click", () => {
      Object.assign(state, {
        q: "",
        category: "",
        provider: "",
        tool: "",
        model: "",
        type: "",
        prompt: "",
        preview: "",
        screenshot: "",
        comparable: "",
        testing: "active",
        track: "",
        sort: "",
      });
      render(true);
    }),
  );
  $("active-filters").addEventListener("click", (event) => {
    const button = event.target.closest("[data-remove-filter]");
    if (!button) return;
    const key = button.dataset.removeFilter;
    state[key] = key === "testing" ? "active" : "";
    render(true);
  });
  $("advanced-filters").open = !!(
    state.provider ||
    state.tool ||
    state.category ||
    state.type ||
    state.prompt ||
    state.preview
  );
  const quickDialog = $("quick-picker");
  let quickRuns = [],
    quickVisible = 6,
    quickTrigger = null;
  function syncQuickURL() {
    const query = new URLSearchParams(location.search);
    for (const key of ["pick", "pickPrompt", "pickSort", "pickAnchor"]) {
      if (state.pick && state[key]) query.set(key, state[key]);
      else query.delete(key);
    }
    history.replaceState(null, "", "?" + query.toString() + location.hash);
  }
  function quickSelection() {
    let ids = [];
    try {
      ids = JSON.parse(sessionStorage.getItem("archive-selection") || "[]");
    } catch {}
    ids = Array.isArray(ids)
      ? [...new Set(ids)]
          .filter((id) => data.runs.some((r) => r.id === id))
          .slice(0, 4)
      : [];
    $("quick-selection").textContent = `已选 ${ids.length}/4 条实验`;
    $("quick-start").hidden = ids.length < 2;
    const query = new URLSearchParams();
    ids.forEach((id, i) =>
      query.set(["left", "right", "third", "fourth"][i], id),
    );
    if (ids.length > 2) query.set("layout", "quad");
    $("quick-start").href = "compare.html?" + query;
  }
  function renderQuick() {
    const runs = quickRuns.filter((r) => r.promptId === state.pickPrompt);
    const rules = [
      ...new Set(
        runs.map((r) => r.score?.rubricVersion).filter(Number.isInteger),
      ),
    ].sort((a, b) => b - a);
    const previousRule = $("quick-rule").value;
    $("quick-rule").innerHTML = rules
      .map((v) => `<option value="${v}">v${v}</option>`)
      .join("");
    if (rules.includes(Number(previousRule)))
      $("quick-rule").value = previousRule;
    $("quick-rule-control").hidden =
      state.pickSort !== "score" || rules.length < 2;
    const rule = Number($("quick-rule").value);
    const candidates = runs
      .filter(
        (r) =>
          state.pickSort !== "score" ||
          !rules.length ||
          r.score?.rubricVersion === rule,
      )
      .sort(
        state.pickSort === "score"
          ? U.compareRunScores
          : (a, b) =>
              (b.date || "").localeCompare(a.date || "") ||
              a.id.localeCompare(b.id),
      );
    $("quick-sort").value = state.pickSort;
    $("quick-prompt").value = state.pickPrompt;
    $("quick-scope").textContent =
      (state.pickAnchor
        ? "全部同任务实验 · 未应用首页筛选"
        : "当前首页筛选范围") +
      " · 同任务版本" +
      (state.pickSort === "score" && rules.length
        ? " · 评分规则 v" + rule
        : "") +
      "。截图评分只反映可见成果，输入与执行条件仍需核对。";
    $("quick-count").textContent =
      `${candidates.length} 条候选 · 显示 ${Math.min(quickVisible, candidates.length)} 条`;
    $("quick-candidates").innerHTML =
      candidates
        .slice(0, quickVisible)
        .map((run) => {
          const cover = U.screenshotCoverVariants(run),
            image =
              (cover.length
                ? U.screenshotCoverURL(run, 96)
                : U.screenshotThumbnailURL(run, 96)) || U.screenshotURL(run),
            srcset = cover.length
              ? U.screenshotCoverSrcset(run)
              : U.screenshotSrcset(run),
            info = cover.length ? cover[0] : run.screenshotInfo || {};
          return (
            '<article class="quick-candidate"><div class="quick-image">' +
            (image
              ? '<a href="' +
                e(U.screenshotURL(run)) +
                '" target="_blank" rel="noopener" aria-label="查看 ' +
                e(U.runSummary(data, run)) +
                ' 截图"><img src="' +
                e(image) +
                '"' +
                srcset +
                ' sizes="96px" width="' +
                (info.width || 1440) +
                '" height="' +
                (info.height || 1050) +
                '" alt="' +
                e(run.title) +
                ' 实际截图" loading="lazy" decoding="async"></a>'
              : run.engineeringReport
                ? '<span class="quick-eng-badge">' +
                  run.engineeringReport.passed +
                  "/" +
                  run.engineeringReport.total +
                  " · " +
                  run.engineeringReport.passRate +
                  "%</span>"
                : "<span>无截图</span>") +
            '</div><div class="quick-identity"><strong>' +
            e(U.modelLabel(data, run)) +
            "</strong><span>" +
            e(U.effortLabel(run.effort) + " · " + U.roundLabel(run)) +
            "</span><small>" +
            e(run.date || "日期未记录") +
            " · " +
            e(U.completenessLabel(run.input.completeness)) +
            "</small>" +
            U.executionModeBadge(run) +
            '</div><div class="quick-score">' +
            U.scoreBadge(run).replace(">评分 ", ">截图评分 ") +
            '</div><button data-compare="' +
            e(run.id) +
            '" aria-pressed="false">加入对比</button></article>'
          );
        })
        .join("") ||
      '<p class="empty">当前范围没有候选，请切换任务版本或清除首页筛选。</p>';
    $("quick-more").hidden = quickVisible >= candidates.length;
    $("quick-all").href =
      "topic.html?id=" +
      encodeURIComponent(state.pick) +
      "&prompt=" +
      encodeURIComponent(state.pickPrompt) +
      "&view=list";
    selection();
    quickSelection();
    syncQuickURL();
  }
  document.addEventListener("archive-find-related", (event) => {
    const run = data.runs.find((r) => r.id === event.detail.runId);
    if (!run) return;
    event.preventDefault();
    openQuick(run.topicId, run.promptId, run.id);
  });
  function openQuick(topicId, promptId = "", anchorId = "") {
    const topic = data.topics.find((t) => t.id === topicId);
    if (!topic) return;
    quickTrigger = document.activeElement;
    state.pick = topicId;
    state.pickAnchor = anchorId;
    quickRuns = (anchorId ? data.runs : U.filterRuns(data, state)).filter(
      (r) => r.topicId === topicId,
    );
    const prompts = data.prompts.filter(
      (p) =>
        p.topicId === topicId && quickRuns.some((r) => r.promptId === p.id),
    );
    state.pickPrompt = prompts.some((p) => p.id === promptId)
      ? promptId
      : prompts.at(-1)?.id || "";
    $("quick-prompt").innerHTML = prompts
      .map(
        (p) =>
          '<option value="' +
          e(p.id) +
          '">' +
          e(p.title + " · " + p.id) +
          "</option>",
      )
      .join("");
    $("quick-title").textContent = topic.title;
    quickVisible = 6;
    renderQuick();
    if (!quickDialog.open) quickDialog.showModal();
    $("quick-prompt").focus();
  }
  document.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-pick-topic]");
    if (trigger) openQuick(trigger.dataset.pickTopic);
    if (
      event.target.closest(
        "[data-compare], [data-remove], [data-clear], [data-slot]",
      )
    )
      requestAnimationFrame(quickSelection);
  });
  $("quick-close").addEventListener("click", () => quickDialog.close());
  quickDialog.addEventListener("close", () => {
    state.pick = state.pickPrompt = state.pickAnchor = "";
    syncQuickURL();
    quickTrigger?.focus();
  });
  $("quick-prompt").addEventListener("change", (event) => {
    state.pickPrompt = event.target.value;
    quickVisible = 6;
    renderQuick();
  });
  $("quick-sort").addEventListener("change", (event) => {
    state.pickSort = event.target.value;
    quickVisible = 6;
    renderQuick();
  });
  $("quick-rule").addEventListener("change", () => {
    quickVisible = 6;
    renderQuick();
  });
  $("quick-more").addEventListener("click", () => {
    quickVisible += 6;
    renderQuick();
  });
  const previewDialog = $("preview-dialog");
  let previewRuns = [],
    previewMode = "image",
    previewTrigger = null;
  let fallbackSource = null,
    fallbackRunId = null;
  function renderPreview() {
    $("save-preview").textContent = "收藏当前实验";
    $("notebook-status").hidden = true;
    const run = previewRuns.find(
      (item) => item.id === $("preview-version").value,
    );
    if (!run) return;
    const topic = data.topics.find((item) => item.id === run.topicId);
    const href = U.previewURL(run);
    const screenshot =
      U.screenshotURL(run) ||
      (run.id === fallbackRunId ? fallbackSource : null);
    $("preview-title").textContent = topic.title;
    $("preview-caption").textContent =
      U.runSummary(data, run) +
      " · " +
      (run.date || "日期未记录") +
      " · 提示词 " +
      run.promptId;
    $("preview-record").href =
      "topic.html?id=" +
      encodeURIComponent(run.topicId) +
      "&view=list#run-" +
      encodeURIComponent(run.id);
    const compare = U.liveURL(data, run);
    $("preview-compare").hidden = !compare;
    $("preview-compare").href = compare;
    $("preview-open").hidden = !href;
    if (href) $("preview-open").href = href;
    else $("preview-open").removeAttribute("href");
    $("preview-original").hidden = !screenshot || previewMode !== "image";
    $("preview-collection").hidden = !U.captureCount(run);
    $("preview-collection").href = U.captureURL(run);
    $("preview-collection").textContent =
      "查看全部 " + U.captureCount(run) + " 张截图";
    if (screenshot) $("preview-original").href = screenshot;
    else $("preview-original").removeAttribute("href");
    document.querySelectorAll("[data-preview-mode]").forEach((button) => {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.previewMode === previewMode),
      );
    });
    previewDialog.dataset.previewMode = previewMode;
    const stage = $("preview-stage");
    stage.replaceChildren();
    $("preview-status").textContent = "";
    if (previewMode === "image") {
      if (screenshot) {
        const img = document.createElement("img");
        img.alt =
          topic.title + " · " + U.runSummary(data, run) + " 实际运行截图";
        img.src = screenshot;
        img.addEventListener("error", () => {
          if (img.isConnected)
            $("preview-status").textContent =
              "截图加载失败，可查看原图或运行体验。";
        });
        stage.append(img);
        $("preview-status").textContent =
          "已记录的实际截图 · 点击运行体验可操作作品";
      } else
        stage.innerHTML =
          '<div class="preview-message"><h3>此版本暂无截图</h3><p>' +
          (href
            ? "可以切换到「运行体验」，或独立打开作品。"
            : "此实验仅保留档案，可查看实验记录与原始输入。") +
          "</p></div>";
      return;
    }
    if (!href || !run.preview.embed) {
      stage.innerHTML =
        '<div class="preview-message"><h3>' +
        (href ? "请独立打开此作品" : "此版本暂无在线预览") +
        "</h3><p>" +
        (href
          ? "此作品通过外部页面提供体验。"
          : "可查看实验记录中的源码、提示词与运行说明。") +
        "</p></div>";
      return;
    }
    const frame = document.createElement("iframe");
    frame.title = topic.title + " · " + U.runSummary(data, run);
    frame.setAttribute(
      "sandbox",
      "allow-scripts allow-same-origin allow-forms allow-pointer-lock allow-downloads allow-popups",
    );
    frame.setAttribute("allow", "fullscreen; autoplay; clipboard-write");
    frame.src = href;
    $("preview-status").textContent = "正在加载作品… 若未显示，可独立打开";
    frame.addEventListener("load", () => {
      if (frame.isConnected)
        $("preview-status").textContent =
          "可直接操作作品 · 切换版本或关闭将结束当前体验";
    });
    stage.append(frame);
  }
  $("project-grid").addEventListener("click", (event) => {
    const podiumBtn = event.target.closest("[data-podium-run]");
    if (podiumBtn) {
      const topicId = podiumBtn.dataset.podiumTopic;
      const runId = podiumBtn.dataset.podiumRun;
      const card = podiumBtn.closest(".topic-card");
      const rerender = lastTopicRenderers.get(topicId);
      if (!card || !rerender) return;
      cardSelectedRuns.set(topicId, runId);
      const wrap = document.createElement("div");
      wrap.innerHTML = rerender();
      const nextCard = wrap.firstElementChild;
      if (nextCard) {
        card.replaceWith(nextCard);
        markVisited();
        setupGalleryImages();
        selection();
        nextCard
          .querySelector(`[data-podium-run="${CSS.escape(runId)}"]`)
          ?.focus({ preventScroll: true });
      }
      return;
    }
    const trigger = event.target.closest("[data-preview]");
    if (!trigger) return;
    const scope = previewScopes.get(trigger.dataset.preview);
    if (!scope) return;
    previewTrigger = trigger;
    previewRuns = [...scope.runs].sort((a, b) =>
      U.compareModelRuns(data, a, b),
    );
    fallbackRunId = trigger.dataset.preview;
    fallbackSource = scope.source;
    const clickedRun = previewRuns.find(
      (item) => item.id === trigger.dataset.preview,
    );
    previewMode =
      trigger.hasAttribute("data-live") ||
      (clickedRun?.preview?.kind === "report" && !U.screenshotURL(clickedRun))
        ? "live"
        : "image";
    $("preview-version").innerHTML = U.groupedOptions(
      previewRuns,
      (run) => U.modelProvider(data, run),
      (run) =>
        '<option value="' +
        e(run.id) +
        '">' +
        e(
          U.runSummary(data, run) +
            " · " +
            run.promptId +
            " · " +
            (run.date || "日期未记录"),
        ) +
        "</option>",
    );
    $("preview-version").value = trigger.dataset.preview;
    renderPreview();
    previewDialog.showModal();
    document.body.classList.add("preview-open");
  });
  $("preview-version").addEventListener("change", renderPreview);
  document.querySelectorAll("[data-preview-mode]").forEach((button) =>
    button.addEventListener("click", () => {
      if (previewMode === button.dataset.previewMode) return;
      previewMode = button.dataset.previewMode;
      renderPreview();
    }),
  );
  $("preview-close").addEventListener("click", () => previewDialog.close());
  previewDialog.addEventListener("click", (event) => {
    if (event.target !== previewDialog) return;
    const rect = previewDialog.getBoundingClientRect();
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    )
      previewDialog.close();
  });
  previewDialog.addEventListener("close", () => {
    $("preview-stage").replaceChildren();
    document.body.classList.remove("preview-open");
    previewTrigger?.focus({ preventScroll: true });
  });
  function recent(mode = "experiment") {
    document
      .querySelectorAll("[data-recent]")
      .forEach((button) =>
        button.setAttribute(
          "aria-pressed",
          String(button.dataset.recent === mode),
        ),
      );
    const dateField = mode === "archive" ? "archivedAt" : "date";
    const recentRuns = U.filterRuns(data, { testing: "active" })
      .filter((run) => run[dateField])
      .sort((a, b) => b[dateField].localeCompare(a[dateField]));
    $("recent-list").innerHTML =
      recentRuns
        .slice(0, 5)
        .map(
          (r) =>
            '<a href="topic.html?id=' +
            e(r.topicId) +
            "&prompt=" +
            e(r.promptId) +
            "&view=list#run-" +
            e(r.id) +
            '"><span class="recent-topic">' +
            e(data.topics.find((t) => t.id === r.topicId).title) +
            '</span><span class="recent-meta"><strong class="recent-model">' +
            e(U.modelLabel(data, r)) +
            "</strong><span>" +
            e(U.effortLabel(r.effort)) +
            " · " +
            e(U.roundLabel(r)) +
            "</span>" +
            (U.executionMode(r) === "unknown" ? "" : U.executionModeBadge(r)) +
            '</span><time class="recent-date">' +
            e(r[dateField]) +
            "</time></a>",
        )
        .join("") ||
      '<p class="muted">归档日期尚未留存；新增记录可登记归档日期。</p>';
  }
  document
    .querySelectorAll("[data-recent]")
    .forEach((button) =>
      button.addEventListener("click", () => recent(button.dataset.recent)),
    );
  recent();
  function guides() {
    const q = $("guide-search").value.toLowerCase();
    const list = data.guides.filter((g) =>
      [g.title, g.type, g.search].join(" ").toLowerCase().includes(q),
    );
    $("guide-grid").innerHTML = list
      .map(
        (g) =>
          '<article class="guide"><span>' +
          e(g.type) +
          "</span><h3>" +
          e(g.title) +
          '</h3><a href="' +
          g.reader +
          '">说明</a> · <a href="' +
          g.example +
          '">运行示例 ↗</a><small>' +
          (g.network === "offline" ? "离线可用" : "外部素材需要联网") +
          "</small></article>",
      )
      .join("");
    $("guide-empty").hidden = !!list.length;
  }
  $("guide-search").addEventListener("input", guides);
  document
    .querySelector('nav a[href="#guides"]')
    .addEventListener("click", () => {
      $("guides").open = true;
    });
  U.initNavMore();
  if (location.hash === "#guides") $("guides").open = true;
  guides();
  render();
  if (state.pick) openQuick(state.pick, state.pickPrompt, state.pickAnchor);
  if (restoredScroll) requestAnimationFrame(() => scrollTo(0, restoredScroll));
})();
