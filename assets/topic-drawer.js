(function (global) {
  "use strict";
  const U = global.ArchiveUI,
    B = global.ArchiveTopicBoard,
    R = global.ArchiveTopicRecords,
    e = U.escape;
  const reasons = {
    "unknown-model": "模型未记录",
    "no-release-date": "发布日期未登记",
    "release-precision": "发布日期仅精确到月",
    "run-precision": "实验日期精度不足",
    "before-release": "早于官方发布日",
  };
  const day = (s) =>
    /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s));
  const percent = (x) => 100 * x + "%";
  function timelineModel(row, model) {
    const valid = row.attempts.filter((a) => day(a.run.date));
    if (valid.length < 2) return null;
    const release = day(model?.ordering?.releaseDate)
      ? model.ordering.releaseDate
      : null;
    const launchBand = release
      ? [
          release,
          new Date(Date.parse(release) + B.LAUNCH_WINDOW_DAYS * 86400000)
            .toISOString()
            .slice(0, 10),
        ]
      : null;
    const dates = [
      ...valid.map((a) => a.run.date),
      ...(launchBand || []),
    ].sort();
    const start = dates[0],
      end = dates.at(-1);
    const points = valid.map(({ run, metric, representative }) => ({
      runId: run.id,
      date: run.date,
      x: position(start, end, run.date),
      tone: U.scoreTone(metric.value, metric.state),
      representative,
      effort: run.effort,
      metric,
    }));
    return {
      start,
      end,
      release,
      launchBand,
      points,
      skipped: row.attempts.length - valid.length,
    };
  }
  function position(start, end, date) {
    return start === end
      ? 0.5
      : (Date.parse(date) - Date.parse(start)) /
          (Date.parse(end) - Date.parse(start));
  }
  const value = (m) =>
    m?.value == null ? "—" : m.value + (m.kind === "passRate" ? "%" : "");
  function timeline(row, model) {
    const line = timelineModel(row, model);
    const skipped = row.attempts.filter((a) => !day(a.run.date)).length;
    const note = skipped
      ? `<small>${skipped} 条日期精度不足未绘制</small>`
      : "";
    if (!line) return note;
    const { start, end, release, launchBand, points } = line;
    const x = (d) => position(start, end, d);
    const band = release
      ? `<span class="timeline-band" title="发布后 0–14 天" style="left:${percent(x(release))};width:${percent(x(launchBand[1]) - x(release))}"></span><span class="timeline-release" style="left:${percent(x(release))}">发布 ${release.slice(5)}</span>`
      : "";
    return `<h3>时间轴${row.lineage ? " · " + e(model.lineage.stage) : ""}</h3><div class="timeline">${band}${points
      .map((p) => {
        const label = `${p.date} · ${p.effort} · ${value(p.metric)}${p.metric.kind === "score" ? " 分" : ""}`;
        return `<a href="#run-${e(p.runId)}" class="timeline-point" data-tone="${p.tone}" data-rep="${p.representative}" title="${e(label)}" aria-label="${e(label)}" style="left:${percent(p.x)}"></a>`;
      })
      .join(
        "",
      )}<div class="timeline-dates"><span>${start}</span><span>${end}</span></div></div>${note}`;
  }
  function attemptCard({ run, phase, metric, representative }, ctx) {
    const href = U.previewURL(run);
    const phaseText =
      phase.kind === "launch"
        ? `首发 ${phase.days} 天`
        : phase.kind === "settled"
          ? `发布后 ${phase.days} 天`
          : phase.reason === "before-release"
            ? reasons[phase.reason]
            : "";
    return `<article class="attempt-card" data-attempt="${e(run.id)}" id="run-${e(run.id)}" data-run-card="${e(run.id)}" data-rep="${representative}" title="${e(reasons[phase.reason])}">
 ${ctx.thumbnail(run, "160px")}
 <div>${U.scoreChip(metric)} <b>${e(run.runId.split("-").at(-1))}</b> ${representative ? "代表" : ""}</div>
 <time>${e(run.date || "日期未记录")}</time> ${phaseText ? `<span class="phase ${phase.kind}">${phaseText}</span>` : ""}
 ${U.executionModeBadge(run)}
 <div class="attempt-actions">${href ? `<a target="_blank" rel="noopener" href="${e(href)}">预览 ↗</a>` : "无预览"}
 ${U.screenshotURL(run) ? `<a href="${e(U.captureURL(run))}">截图 (${U.captureCount(run)})</a>` : ""}
 <a href="${e(U.documentURL(run))}">记录</a>${ctx.compareButton(run)}</div></article>`;
  }
  function pair(a, b, label) {
    if (
      !a ||
      !b ||
      a.id === b.id ||
      a.topicId !== b.topicId ||
      a.promptId !== b.promptId
    )
      return "";
    const params = new URLSearchParams({
      group: a.topicId + "/" + a.promptId,
      left: a.id,
      right: b.id,
    });
    return `<a class="drawer-pair" href="compare.html?${e(params)}">${e(label)} →</a>`;
  }
  function drawerMarkup(row, ctx) {
    const { data, topic } = ctx;
    const runs = row.attempts.map((a) => a.run),
      points = new Map(row.attempts.map((a) => [a.run.id, a]));
    const best = B.pickRepresentative(data, topic, runs);
    const spread = row.spread;
    const stats = [
      ["最佳", value(points.get(best.id).metric)],
      ["最新", value(row.attempts[0].metric)],
      ["范围", spread ? spread.min + "–" + spread.max : "—"],
      [
        "已评分",
        row.attempts.filter((a) => a.metric.value !== null).length +
          "/" +
          runs.length,
      ],
    ];
    const release = row.model.ordering?.releaseDate;
    const models = data.models
      .filter(
        (m) => row.model.lineage && m.lineage?.id === row.model.lineage.id,
      )
      .sort((a, b) => a.lineage.order - b.lineage.order);
    const groups = R.group(data, runs).flatMap((group) => group.conditions);
    const timelines = row.lineage
      ? models
          .map((model) =>
            timeline(
              {
                ...row,
                attempts: row.attempts.filter(
                  (a) => a.run.modelId === model.id,
                ),
              },
              model,
            ),
          )
          .join("")
      : timeline(row, row.model);
    const cells = row.efforts.filter((c) => c.best);
    return `<header class="drawer-header"><button type="button" data-dismiss aria-label="关闭抽屉">×</button>
 <h2 id="model-drawer-title" tabindex="-1">${U.providerChip(row.provider, row.lineage?.label || row.model.label)}</h2>
 ${e(row.provider || "厂商未记录")} · ${release ? `发布 ${e(release)}${day(release) ? "" : "（仅精确到月）"}` : reasons["no-release-date"]} · ${e(row.promptId)} 内 ${runs.length} 次尝试</header>
 <div class="drawer-stats">${stats.map(([label, n]) => `<div>${label}<strong>${n}</strong></div>`).join("")}</div>
 ${timelines}
 ${groups
   .map(({ key, runs, latest }) => {
     const cards = (items) =>
       `<div class="attempt-grid">${items.map((r) => attemptCard(points.get(r.id), ctx)).join("")}</div>`;
     const opened =
       ctx.state.openHistory.includes(key) ||
       runs.slice(3).some((r) => r.id === ctx.state.anchorRun);
     return `<section class="drawer-group" data-effort="${e(latest.effort)}">
 <h3>${e([row.lineage && models.find((m) => m.id === latest.modelId).lineage.stage, U.effortLabel(latest.effort), R.toolLabel(data, latest), U.executionModeText(latest)].filter(Boolean).join(" · "))} ${pair(runs[0], runs[1], "比较最近两次")}</h3>
 ${cards(runs.slice(0, 3))}
 ${runs.length > 3 ? `<details data-history="${e(key)}" ${opened ? "open" : ""}><summary>查看更早尝试 · ${runs.length - 3}</summary>${cards(runs.slice(3))}</details>` : ""}
 </section>`;
   })
   .join("")}
 ${
   models.length
     ? `<h3>同系快照</h3><div class="drawer-links">${models
         .map((model) => {
           const same = ctx.runs.filter(
             (r) => r.modelId === model.id && r.promptId === row.promptId,
           );
           const top = B.pickRepresentative(data, topic, same);
           return `<button data-snapshot="${e(model.id)}" ${top ? "" : "disabled"}>${e(model.lineage.stage)} · ${top ? "最佳 " + value(B.metricOf(data, topic, top)) : "未测试"}</button>`;
         })
         .join("")}</div>`
     : ""
 }
 <h3>快捷对比</h3><div class="drawer-links">${pair(best, runs[0], "最佳 vs 最新")}${cells
   .slice(1)
   .map((c) => pair(cells[0].best, c.best, cells[0].effort + " vs " + c.effort))
   .join(
     "",
   )}${ctx.leader && !row.modelIds.includes(ctx.leader.modelId) ? pair(row.representative || best, ctx.leader, "与第 1 名") : ""}</div>
 <details class="drawer-cost"><summary>运行成本与环境</summary>${runs.map((run) => `<div><a href="${e(U.documentURL(run))}">${e(U.runSummary(data, run))}</a> · ${e(R.toolLabel(data, run))} · ${e(run.billing?.provider || "供应商未记录")} · ${e(U.completenessLabel(run.input?.completeness))}<p>${e(ctx.billingSummary(run))} · ${ctx.durationMarkup(run)}</p></div>`).join("")}</details>
 <p>仅同一版本、同一规则下参考。工具、档位、执行模式、人工修改和上下文可能不同，预览独立操作，不代表公平性能评测。</p>`;
  }
  const dialog = () => document.getElementById("model-drawer");
  let trigger;
  function open(
    row,
    ctx,
    { focusEffort = "", highlightRunId = "", invoker = null } = {},
  ) {
    const el = dialog();
    if (!el.open) trigger = invoker;
    el.innerHTML = drawerMarkup(row, ctx);
    el.oncancel = (event) => {
      event.preventDefault();
      ctx.onClose();
    };
    el.onclick = (event) => {
      const target = event.target,
        rect = el.getBoundingClientRect();
      if (
        target.closest("[data-dismiss]") ||
        (target === el &&
          (event.clientX < rect.left ||
            event.clientY < rect.top ||
            event.clientX > rect.right ||
            event.clientY > rect.bottom))
      )
        ctx.onClose();
      const snapshot = target.closest("[data-snapshot]");
      if (snapshot) ctx.onSnapshot(snapshot.dataset.snapshot);
      const link = target.closest(".timeline-point");
      if (link) {
        event.preventDefault();
        ctx.onAnchor(link.hash.slice(5));
      }
    };
    el.querySelectorAll("details[data-history]").forEach(
      (item) =>
        (item.ontoggle = () => {
          if (item.isConnected) ctx.onHistory(item.dataset.history, item.open);
        }),
    );
    if (!el.open) el.showModal();
    el.scrollTop = 0;
    el.querySelector("h2").focus({ preventScroll: true });
    const target = highlightRunId
      ? el.querySelector("#run-" + CSS.escape(highlightRunId))
      : focusEffort
        ? el.querySelector('[data-effort="' + CSS.escape(focusEffort) + '"]')
        : null;
    if (target) {
      target.classList.add("highlight");
      target.scrollIntoView({ block: "center" });
    }
  }
  function close({ restoreFocus = true } = {}) {
    if (!isOpen()) return;
    dialog().close();
    dialog()
      .querySelectorAll("[data-attempt]")
      .forEach((el) => el.removeAttribute("id"));
    if (restoreFocus) trigger?.focus({ preventScroll: true });
    trigger = null;
  }
  function isOpen() {
    return dialog().open;
  }
  global.ArchiveTopicDrawer = {
    open,
    close,
    isOpen,
    drawerMarkup,
    timelineModel,
  };
})(typeof window !== "undefined" ? window : globalThis);
