import { publicSuite } from "./engineering-suites.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import {
  ROOT,
  readJSON,
  write,
  writeJSON,
  resolveLocal,
  loadCatalog,
  escape,
  files,
} from "./lib.mjs";
import {
  criteriaHash,
  rubricFingerprint,
  captureInventoryHash,
} from "./scoring.mjs";
import { evidenceSetHash } from "./scoring-v3.mjs";

export function renderReportHtml({
  topic,
  run,
  report,
  analyticsHref = "../../../../assets/analytics.js",
  sourceFiles = [],
}) {
  const title = run
    ? `${run.title} · 工程验证报告`
    : `${topic.title} · 工程验证报告`;
  const groups = [...new Set(report.cases.map((c) => c.group))];
  const groupSummary = groups
    .map((group) => {
      const items = report.cases.filter((c) => c.group === group);
      const passed = items.filter((c) => c.status === "passed").length;
      return `<div class="metric-card"><span>${escape(group)}</span><strong>${passed}/${items.length}</strong></div>`;
    })
    .join("");
  const rows = report.cases
    .map((c) => {
      const badgeClass =
        c.status === "passed"
          ? "status-pass"
          : c.status === "failed"
            ? "status-fail"
            : "status-error";
      const badgeLabel =
        c.status === "passed"
          ? "通过"
          : c.status === "failed"
            ? "未通过"
            : "异常";
      const detail = c.message
        ? `<details class="case-detail"><summary>诊断详情</summary><pre>${escape(c.message)}</pre></details>`
        : "";
      return `<tr><td data-label="用例"><div class="case-title">${escape(c.label)}</div><div class="case-meta"><code>${escape(c.id)}</code> · ${escape(c.group)}</div>${detail}</td><td data-label="结果"><span class="badge ${badgeClass}">${badgeLabel}</span></td><td data-label="耗时" class="num">${c.durationMs} ms</td></tr>`;
    })
    .join("");
  const fileList = sourceFiles.length
    ? `<section class="panel"><h2>归档源码清单（${sourceFiles.length} 个文件）</h2><ul class="file-list">${sourceFiles
        .slice(0, 80)
        .map((f) => `<li><code>${escape(f)}</code></li>`)
        .join(
          "",
        )}${sourceFiles.length > 80 ? `<li>… 其余 ${sourceFiles.length - 80} 个文件未展开</li>` : ""}</ul></section>`
    : "";
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escape(title)}</title>
  ${analyticsHref ? `<script src="${escape(analyticsHref)}" defer></script>` : ""}
  <style>
    :root { color-scheme: light; --bg:#f6f7f9; --surface:#fff; --ink:#182230; --muted:#5a6678; --line:#dfe4ec; --pass-bg:#e7f6ec; --pass:#146c38; --fail-bg:#fdecec; --fail:#b42318; --accent:#1d4ed8; }
    * { box-sizing: border-box; }
    body { margin: 0; font: 14px/1.6 system-ui, -apple-system, "Segoe UI", sans-serif; background: var(--bg); color: var(--ink); }
    main { max-width: 960px; margin: 0 auto; padding: 20px 16px 40px; display: grid; gap: 16px; }
    .notice { background: #eef4ff; border: 1px solid #c7d7fe; color: #1e3a8a; border-radius: 10px; padding: 12px 14px; font-size: 13px; }
    .panel { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 16px; }
    h1 { margin: 0 0 6px; font-size: 20px; line-height: 1.3; }
    h2 { margin: 0 0 12px; font-size: 15px; }
    .sub { margin: 0; color: var(--muted); font-size: 13px; }
    .summary-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-top: 14px; }
    .metric-card { background: var(--bg); border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; display: grid; gap: 2px; }
    .metric-card span { font-size: 12px; color: var(--muted); }
    .metric-card strong { font-size: 18px; font-variant-numeric: tabular-nums; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 10px 8px; border-top: 1px solid var(--line); vertical-align: top; }
    th { border-top: 0; color: var(--muted); font-weight: 600; font-size: 12px; }
    .num { font-variant-numeric: tabular-nums; white-space: nowrap; }
    .case-title { font-weight: 600; }
    .case-meta { font-size: 12px; color: var(--muted); margin-top: 2px; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 12px; font-weight: 600; white-space: nowrap; }
    .status-pass { background: var(--pass-bg); color: var(--pass); }
    .status-fail, .status-error { background: var(--fail-bg); color: var(--fail); }
    .case-detail { margin-top: 6px; }
    .case-detail summary { cursor: pointer; color: var(--accent); font-size: 12px; }
    .case-detail pre { margin: 6px 0 0; padding: 10px; background: #0f172a; color: #e2e8f0; border-radius: 8px; overflow-x: auto; font-size: 12px; line-height: 1.45; white-space: pre-wrap; word-break: break-word; }
    .meta-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 8px 16px; margin: 12px 0 0; padding: 0; list-style: none; font-size: 12px; color: var(--muted); }
    .file-list { margin: 0; padding-left: 18px; columns: 2 240px; font-size: 12px; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; word-break: break-all; }
    @media (max-width: 640px) {
      table, thead, tbody, tr, td { display: block; width: 100%; }
      thead { display: none; }
      tr { border-top: 1px solid var(--line); padding: 10px 0; }
      td { border-top: 0; padding: 4px 0; }
      td::before { content: attr(data-label) "："; font-weight: 600; color: var(--muted); }
      .file-list { columns: 1; }
    }
  </style>
</head>
<body>
  <main>
    <div class="notice" role="note">
      <strong>工程自动化验证报告</strong> · 本页面由本地黑盒测试套件实测生成，仅记录自动化用例结果与源码清单，不冒充在线可交互前端应用。
    </div>
    <section class="panel">
      <h1>${escape(title)}</h1>
      <p class="sub">${escape(topic.title)}（${escape(topic.id)}）· 套件版本 ${escape(report.suiteVersion || "1")}</p>
      <div class="summary-grid">
        <div class="metric-card"><span>通过率</span><strong>${report.passRate}%</strong></div>
        <div class="metric-card"><span>用例统计</span><strong>${report.passed} / ${report.total}</strong></div>
        <div class="metric-card"><span>执行总耗时</span><strong>${report.durationMs} ms</strong></div>
        ${groupSummary}
      </div>
      <ul class="meta-list">
        <li>运行环境：<code>${escape(report.runtime)}</code></li>
        <li>执行时间：<code>${escape(report.executedAt)}</code></li>
        <li>套件指纹：<code>${escape(report.suiteHash.slice(0, 16))}…</code></li>
        ${run ? `<li>实验 ID：<code>${escape(run.id)}</code></li>` : ""}
      </ul>
    </section>
    <section class="panel">
      <h2>黑盒测试明细</h2>
      <table>
        <thead><tr><th>测试项</th><th>状态</th><th>耗时</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </section>
    ${fileList}
  </main>
</body>
</html>
`;
}

export async function runEngineeringEvaluation({
  topic,
  targetDir,
  run = null,
  version = null,
}) {
  if (!topic?.harness)
    throw Error(`Topic ${topic?.id || "unknown"} has no harness configured.`);
  const { suite, hash, runner } = publicSuite(topic, version);
  const runnerPath = resolveLocal(runner);
  const mod = await import(pathToFileURL(runnerPath).href);
  if (typeof mod.evaluate !== "function")
    throw Error(
      `Harness runner must export async evaluate(): ${topic.harness.runner}`,
    );
  const startedAt = Date.now();
  const rawResults = await mod.evaluate({
    targetDir: path.resolve(targetDir),
    suite,
    rootDir: ROOT,
    support: suite.support ? await import(pathToFileURL(resolveLocal(suite.support.file)).href) : null,
  });
  const totalDuration = Math.max(0, Date.now() - startedAt);
  const byId = new Map(rawResults.map((item) => [item.id, item]));
  if (
    byId.size !== rawResults.length ||
    rawResults.some((item) => !suite.cases.some((c) => c.id === item.id))
  )
    throw Error("Suite runner returned duplicate or unknown cases");
  const cases = suite.cases.map((spec) => {
    const result = byId.get(spec.id);
    if (!result)
      return {
        id: spec.id,
        label: spec.label,
        group: spec.group,
        status: "error",
        durationMs: 0,
        message: "Harness did not return a result for this test case.",
      };
    return {
      id: spec.id,
      label: spec.label,
      group: spec.group,
      status: ["passed", "failed", "error"].includes(result.status)
        ? result.status
        : "error",
      durationMs: Math.max(0, Math.round(Number(result.durationMs) || 0)),
      message: result.message ? String(result.message) : "",
    };
  });
  const passed = cases.filter((c) => c.status === "passed").length;
  const total = cases.length;
  const passRate = Math.round((passed / total) * 1000) / 10;
  return {
    schemaVersion: 1,
    topicId: topic.id,
    runId: run?.id || null,
    suiteVersion: suite.version || 1,
    suiteHash: hash,
    executedAt: new Date().toISOString(),
    runtime: `Node.js ${process.version} (${process.platform})`,
    passed,
    total,
    passRate,
    durationMs: totalDuration,
    cases,
  };
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      topic: { type: "string" },
      target: { type: "string" },
      "suite-version": { type: "string" },
      "write-run": { type: "boolean" },
      "out-dir": { type: "string" },
      json: { type: "boolean" },
    },
  });
  const catalog = loadCatalog();
  const runId = positionals[0];
  let topic, run, targetDir;
  if (runId) {
    run = catalog.runs.find((item) => item.id === runId);
    if (!run) throw Error(`Unknown run: ${runId}`);
    topic = catalog.topics.find((item) => item.id === run.topicId);
    targetDir = resolveLocal(run.directory);
    if (
      fs.existsSync(path.join(targetDir, "workspace")) &&
      fs.statSync(path.join(targetDir, "workspace")).isDirectory()
    )
      targetDir = path.join(targetDir, "workspace");
  } else if (values.topic && values.target) {
    topic = catalog.topics.find((item) => item.id === values.topic);
    if (!topic) throw Error(`Unknown topic: ${values.topic}`);
    targetDir = path.isAbsolute(values.target)
      ? values.target
      : path.resolve(ROOT, values.target);
  } else {
    throw Error(
      "Usage: npm run eval:demo -- <run-id> [--write-run] | --topic <topic-id> --target <dir> [--suite-version <n>] [--out-dir <new-dir>] [--json]",
    );
  }

  const version =
    values["suite-version"] === undefined
      ? null
      : Number(values["suite-version"]);
  if (
    values["write-run"] &&
    (!run || run.status !== "draft" || version !== null || values["out-dir"])
  )
    throw Error(
      "Only draft runs using the current suite can be written. Use --out-dir for a new separate report.",
    );
  const report = await runEngineeringEvaluation({
    topic,
    targetDir,
    run,
    version,
  });

  if (run && values["write-run"]) {
    const reportJsonRel = `${run.directory}/verification-report.json`;
    const reportHtmlRel = `${run.directory}/report.html`;
    writeJSON(reportJsonRel, report);
    const sourceFiles = files(run.directory)
      .map((f) => f.slice(run.directory.length + 1))
      .filter(
        (f) =>
          ![
            "run.json",
            "Readme.md",
            "prompt.md",
            "report.html",
            "verification-report.json",
          ].includes(f),
      );
    write(
      reportHtmlRel,
      renderReportHtml({
        topic,
        run,
        report,
        analyticsHref: "../../../../assets/analytics.js",
        sourceFiles,
      }),
    );

    const today = report.executedAt.slice(0, 10);
    const batch = `${today}-engineering`;
    const captureRel = `catalog/screenshot-captures/${batch}/${run.id}.json`;
    const capturePayload = {
      schemaVersion: 1,
      runId: run.id,
      topicId: run.topicId,
      promptId: run.promptId,
      inputHash: run.rawHash,
      capturedAt: report.executedAt,
      status: "unavailable",
      reason:
        "非纯前端工程任务轨道，使用自动化黑盒测试套件与静态验证报告评估，不伪造前端界面截图。",
      environment: {
        browser: "none (engineering-harness)",
        deviceScaleFactor: 1,
        analytics: "blocked",
      },
      actions: [],
      failedRequests: [],
      errors: [],
      frames: [],
    };
    writeJSON(captureRel, capturePayload);

    const rubric = readJSON("catalog/scoring-rubric.json");
    const definition = rubric.tasks?.[`${run.topicId}/${run.promptId}`];
    const stored = readJSON(`${run.directory}/run.json`);
    stored.preview = {
      kind: "report",
      pages: [{ id: "report", label: "工程验证报告", path: "report.html" }],
      defaultPage: "report",
      network: "offline",
      embed: true,
      externalUrl: null,
    };
    stored.engineeringReport = {
      file: reportJsonRel,
      suiteHash: report.suiteHash,
      passed: report.passed,
      total: report.total,
      passRate: report.passRate,
      durationMs: report.durationMs,
      executedAt: report.executedAt,
      runtime: report.runtime,
    };
    stored.verification = {
      reviewedAt: today,
      environment: report.runtime,
      unverified:
        "仅覆盖当前主题黑盒测试套件中列出的自动化用例；未覆盖测试套件之外的长期线上负载或人工代码审计。",
      checks: report.cases.map((c) => ({
        label: `${c.group} · ${c.label}`,
        status: c.status === "passed" ? "passed" : "failed",
        evidence: reportJsonRel,
      })),
    };
    stored.score = {
      rubricVersion: 4,
      status: "unavailable",
      total: null,
      dimensions: null,
      taskChecks: null,
      visualChecks: null,
      captureState: null,
      ceiling: null,
      assessedAt: today,
      inputHash: run.rawHash,
      screenshotHash: null,
      criteriaHash: definition ? criteriaHash(definition) : null,
      rubricHash: rubricFingerprint(rubric),
      evidence:
        "本实验属于非纯前端工程自动化评测轨道，不包含前端界面截图，功能结论请见工程验证报告与 verification 明细。",
      observations: {
        taskCoverage: `工程黑盒套件实测通过 ${report.passed}/${report.total} 项（${report.passRate}%），详见 verification-report.json。`,
        composition: "非纯前端视觉产物，不适用界面构图维度评分。",
        readability: "非纯前端视觉产物，不适用界面可读性维度评分。",
        interactionClarity: "非纯前端视觉产物，不适用前端操作表达维度评分。",
        craft: "非纯前端视觉产物，视觉精修留空，以自动化测试与代码质量为准。",
      },
      confidence: "high",
      limitations: [
        "本记录为工程轨道案例，未采集前端视觉截图，不参与视觉截图总分排序。",
        "自动化结果仅反映当前测试套件版本与本地 Node.js 运行环境。",
      ],
      captureManifest: captureRel,
      evidenceSetHash: evidenceSetHash(capturePayload),
      captureInventoryHash: captureInventoryHash(run.id),
      reviewedFrames: [],
    };
    writeJSON(`${run.directory}/run.json`, stored);
    console.log(
      `Wrote ${reportJsonRel}, ${reportHtmlRel}, ${captureRel} and updated ${run.directory}/run.json.`,
    );
  } else if (values["out-dir"]) {
    const outDir = path.isAbsolute(values["out-dir"])
      ? values["out-dir"]
      : path.resolve(ROOT, values["out-dir"]);
    fs.mkdirSync(outDir, { recursive: true });
    if (
      ["verification-report.json", "report.html"].some((f) =>
        fs.existsSync(path.join(outDir, f)),
      )
    )
      throw Error("Refusing to overwrite a report. Choose a new --out-dir.");
    fs.writeFileSync(
      path.join(outDir, "verification-report.json"),
      JSON.stringify(report, null, 2) + "\n",
      { flag: "wx" },
    );
    fs.writeFileSync(
      path.join(outDir, "report.html"),
      renderReportHtml({ topic, run, report, analyticsHref: null }),
      { flag: "wx" },
    );
  }

  if (values.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(
      `[${topic.id} suite v${report.suiteVersion}] ${report.passed}/${report.total} passed (${report.passRate}%) in ${report.durationMs}ms`,
    );
    for (const c of report.cases) {
      const mark = c.status === "passed" ? "PASS" : "FAIL";
      console.log(
        `  [${mark}] ${c.id} (${c.group}) - ${c.label} (${c.durationMs}ms)${c.message ? `: ${c.message.split("\n")[0]}` : ""}`,
      );
    }
  }
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
) {
  main().catch((err) => {
    console.error(err.stack || err.message);
    process.exitCode = 1;
  });
}
