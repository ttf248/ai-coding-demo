import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { loadCatalog, read } from "../scripts/lib.mjs";
const data = loadCatalog(),
  ctx = {};
for (const name of ["core", "topic-records", "topic-board"])
  vm.runInNewContext(read("assets/" + name + ".js"), ctx);
const { ArchiveTopicBoard: B, ArchiveTopicRecords: R, ArchiveUI: U } = ctx;
const topic = data.topics.find((t) => t.id === "bluebook"),
  promptId = "v2";
const run = (
  id,
  total,
  date = "2026-01-02",
  modelId = "a",
  effort = "max",
) => ({
  id,
  runId: id,
  modelId,
  topicId: topic.id,
  promptId,
  effort,
  date,
  score: {
    total,
    status: total === null ? "insufficient" : "rated",
    rubricVersion: 4,
  },
});
const a = run("r01", 91),
  b = run("r02", 91),
  c = run("r03", 91, "2025-12-25"),
  d = run("r04", null, "2026-01-03");
const board = (runs, options = {}) =>
  B.buildBoard(data, topic, runs, { promptId, ...options });
test("best picks highest metric, breaking ties by date then id", () => {
  assert.equal(B.pickRepresentative(data, topic, [c, b, a]), a);
  const top = run("top", 92);
  assert.equal(B.pickRepresentative(data, topic, [a, top]), top);
});
test("best never prefers an unrated attempt", () =>
  assert.equal(B.pickRepresentative(data, topic, [d, a]), a));
test("all-unrated falls back to latest without ranking", () => {
  const row = board([d, run("old", null)]).unrated[0];
  assert.equal(row.representative, d);
  assert.equal(row.section, "unrated");
  assert.equal(row.rank, null);
});
test("latest reuses recent ordering", () => {
  const runs = [a, c, b];
  assert.equal(
    B.pickRepresentative(data, topic, runs, "latest"),
    [...runs].sort(R.recent)[0],
  );
});
test("effort with no match is uncovered", () => {
  const row = board([a], { pick: "effort", effort: "high" }).uncovered[0];
  assert.equal(row.metric.value, null);
  assert.equal(row.representative, null);
});
test("competition ranking and ties", () => {
  const rows = [94, 91, 91, 90].map((value) => ({ metric: { value } }));
  B.assignRanks(rows);
  assert.deepEqual(
    rows.map((r) => r.rank),
    [1, 2, 2, 4],
  );
  assert.deepEqual(
    rows.map((r) => r.tied),
    [false, true, true, false],
  );
});
test("releasePhase checks precision, dates and inclusive boundaries", () => {
  const phase = (date, releaseDate = "2026-01-01", id = "test") =>
    B.releasePhase({ id, ordering: { releaseDate } }, { date });
  for (const day of ["01", "15", "16"]) {
    const p = phase("2026-01-" + day);
    assert.equal(p.kind, day === "16" ? "settled" : "launch");
    assert.equal(p.days, Number(day) - 1);
  }
  for (const [reason, ...args] of [
    ["before-release", "2025-12-31"],
    ["run-precision", "2026-01"],
    ["release-precision", a.date, "2026-01"],
    ["unknown-model", a.date, null, "unknown"],
    ["no-release-date", a.date, null],
  ]) {
    const p = phase(...args);
    assert.equal(p.kind, "unknown");
    assert.equal(p.reason, reason);
  }
});
test("effort cells preserve custom efforts before default and unknown", () => {
  const expected = [
    "max",
    "xhigh",
    "high",
    "medium",
    "low",
    "other",
    "default",
    "unknown",
  ];
  const result = board(expected.map((effort) => ({ ...a, effort })).reverse());
  assert.deepEqual(
    Array.from(result.ranked[0].efforts, (c) => c.effort),
    expected,
  );
});
test("spread requires two rated attempts", () => {
  const metrics = [a, d].map((r) => B.metricOf(data, topic, r));
  assert.equal(B.spreadOf(metrics), null);
  assert.deepEqual(
    { ...B.spreadOf([...metrics, { value: 84 }]) },
    { count: 2, min: 84, max: 91, median: 87.5 },
  );
});
test("old rubric is excluded even when a filter hides current rows", () => {
  const old = run("old", 98, a.date, "older");
  old.score.rubricVersion = 2;
  const result = board([a, old], { query: "older" });
  assert.equal(result.unrated[0].metric.state, "legacy");
  assert.equal(result.ranked.length, 0);
});
test("mergeLineage combines only explicit coexisting snapshots", () => {
  const models = ["a", "b", "a-1", "a-2", "unknown"].map((id, i) => ({
    id,
    lineage: i < 2 || i === 4 ? { id: "line", order: 5 - i } : null,
  }));
  const runs = models.map((m) => run(m.id, 89, a.date, m.id));
  const build = (rs) =>
    B.buildBoard({ models }, topic, rs, { promptId, mergeLineage: true });
  const rows = build(runs).ranked;
  assert.equal(rows.length, 4);
  assert.deepEqual(Array.from(rows.find((r) => r.lineage).modelIds), [
    "b",
    "a",
  ]);
  assert.equal(build([runs[0]]).ranked[0].lineage, null);
});
test("every run appears exactly once in every prompt board under all policies", () => {
  for (const p of data.prompts) {
    const t = data.topics.find((t) => t.id === p.topicId);
    const runs = data.runs.filter(
      (r) => r.topicId === t.id && r.promptId === p.id,
    );
    for (const pick of ["best", "latest", "effort"]) {
      const result = B.buildBoard(data, t, runs, {
        promptId: p.id,
        pick,
        effort: "max",
      });
      const rows = [...result.ranked, ...result.unrated, ...result.uncovered];
      assert.equal(result.runCount, runs.length);
      assert.deepEqual(
        rows.flatMap((r) => Array.from(r.attempts, (a) => a.run.id)).sort(),
        runs.map((r) => r.id).sort(),
      );
    }
  }
});
test("best order matches compareRunsBySort and home topContenders", () => {
  for (const t of data.topics) {
    const all = data.runs.filter((r) => r.topicId === t.id);
    for (const id of new Set(all.map((r) => r.promptId))) {
      const expected = new Map();
      for (const r of all
        .filter((r) => r.promptId === id)
        .sort((a, b) => U.compareRunsBySort(data, a, b, "score"))) {
        if (!expected.has(r.modelId) && B.metricOf(data, t, r).value !== null)
          expected.set(r.modelId, r.id);
      }
      const rows = B.buildBoard(data, t, all, { promptId: id }).ranked;
      assert.deepEqual(
        Array.from(rows, (r) => r.representative.id),
        [...expected.values()],
      );
      if (id === B.defaultPromptId(data, t, all))
        assert.deepEqual(B.topContenders(data, t), rows.slice(0, 3));
    }
  }
});
test("engineering metrics and hybrid units", () => {
  for (const id of ["ticket-ledger-api", "scheduler-debug-refactor"]) {
    const t = data.topics.find((t) => t.id === id);
    const result = B.buildBoard(data, t, data.runs, { promptId: "v1" });
    assert.equal(result.metricKind, "passRate");
    for (const r of result.ranked)
      assert.equal(r.metric.value, r.representative.engineeringReport.passRate);
  }
  const er = { passRate: 95 };
  assert.equal(
    B.buildBoard(
      data,
      { ...topic, evaluationTrack: "hybrid" },
      [a, { ...d, engineeringReport: er }],
      { promptId },
    ).metricKind,
    "mixed",
  );
});
test("default prompt uses count then natural order and last prompt as fallback", () => {
  assert.equal(B.defaultPromptId(data, topic, data.runs), "v2");
  assert.equal(
    B.defaultPromptId(data, topic, [a, { ...b, promptId: "v10" }]),
    "v10",
  );
  assert.equal(B.defaultPromptId(data, topic, [a]), "v2");
  assert.equal(B.defaultPromptId(data, topic, []), "v2");
});
test("provider slots and score thresholds", () => {
  assert.equal(U.providerSlot(null), -1);
  assert.equal(U.providerSlot("OpenAI"), U.providerSlot("OpenAI"));
  assert.deepEqual(
    [92, 88, 82, 75, 74, null].map((v) => U.scoreTone(v, "rated")),
    ["top", "high", "mid", "low", "poor", "none"],
  );
  assert.match(
    U.scoreChip({ value: 90, kind: "passRate", state: "rated" }),
    /90%/,
  );
});

test("historical suite remains readable but cannot outrank a current report", () => {
  const topic = data.topics.find((t) => t.id === "scheduler-debug-refactor");
  const archived = data.runs.find(
    (r) => r.topicId === topic.id && r.suiteVersion === 1,
  );
  assert.equal(archived.legacySuite, true);
  assert.equal(archived.engineeringReport.passRate, 90);
  assert.equal(U.engineeringRate(archived), null);
  const current = {
    ...archived,
    id: "current",
    suiteVersion: 2,
    legacySuite: false,
    engineeringReport: { passRate: 70 },
  };
  const board = B.buildBoard(data, topic, [archived, current], {
    promptId: archived.promptId,
  });
  assert.equal(board.ranked[0].representative.id, "current");
  assert.equal(board.ranked[0].spread, null);
  assert.equal(B.metricOf(data, topic, archived).state, "legacy-suite");
});
