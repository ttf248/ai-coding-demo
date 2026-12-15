import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { loadCatalog, read } from "../scripts/lib.mjs";

const data = loadCatalog();
const ctx = { URLSearchParams };
for (const name of ["core", "batch-compare"]) {
  vm.runInNewContext(read("assets/" + name + ".js"), ctx);
}
const { ArchiveBatchCompare: B } = ctx;

test("buildCohorts groups registered batches cleanly and preserves DeepSeek iterations", () => {
  const cohorts = B.buildCohorts(data);
  const formalIds = new Set(cohorts.filter((c) => c.kind === "batch").map((c) => c.id));
  for (const batch of data.batches) {
    assert.ok(formalIds.has(batch.batchId), `Missing batch ${batch.batchId}`);
  }
  const latestDs = cohorts.find(
    (c) => c.id === "deepseek-v4-1-flash-1214-max-claude-code-2026-12-15",
  );
  assert.ok(latestDs);
  assert.equal(latestDs.topicCount, 10);
  assert.match(latestDs.costText, /3\.88/);
});

test("buildIterationPresets derives latest two-generation and three-iteration DeepSeek presets", () => {
  const cohorts = B.buildCohorts(data);
  const presets = B.buildIterationPresets(data, cohorts);
  const twoGen = presets.find((p) => p.id === "lineage-2-deepseek-v4-1-flash");
  const threeIter = presets.find((p) => p.id === "lineage-3-deepseek-v4-1-flash");
  assert.ok(twoGen);
  assert.deepEqual([...twoGen.batches], [
    "deepseek-v4-1-flash-1017-max-2026-10-19",
    "deepseek-v4-1-flash-1214-max-claude-code-2026-12-15",
  ]);
  assert.ok(threeIter);
  assert.deepEqual([...threeIter.batches], [
    "deepseek-v4-1-flash-0731-max-2026-10-13",
    "deepseek-v4-1-flash-1017-max-2026-10-19",
    "deepseek-v4-1-flash-1214-max-claude-code-2026-12-15",
  ]);

  const openaiTwo = presets.find((p) => p.id === "provider-2-openai");
  const openaiThree = presets.find((p) => p.id === "provider-3-openai");
  assert.ok(openaiTwo);
  assert.deepEqual([...openaiTwo.batches], [
    "gpt-6-2-astra-max-codex-plus-2026-11-18",
    "gpt-astra-6-3-xhigh-codex-2026-12-12",
  ]);
  assert.ok(openaiThree);
  assert.equal(openaiThree.batches.length, 3);
});

test("compareBatches computes exact deltas on same-prompt shared topics and avoids cross-prompt subtraction", () => {
  const cohorts = B.buildCohorts(data);
  const c1017 = cohorts.find(
    (c) => c.id === "deepseek-v4-1-flash-1017-max-2026-10-19",
  );
  const c1214 = cohorts.find(
    (c) => c.id === "deepseek-v4-1-flash-1214-max-claude-code-2026-12-15",
  );

  const allCases = B.compareBatches(data, [c1017, c1214], {
    testing: "all",
    common: false,
  });
  assert.equal(allCases.rows.length, data.topics.length);
  assert.equal(allCases.commonVisualCount, 6);
  assert.equal(allCases.summaries[0].covered, 11);
  assert.equal(allCases.summaries[1].covered, 10);

  const bluebookRow = allCases.rows.find((r) => r.topic.id === "bluebook");
  assert.equal(bluebookRow.cells[0].metric, 83);
  assert.equal(bluebookRow.cells[1].metric, 89);
  assert.equal(bluebookRow.cells[1].delta, 6);
  assert.ok(bluebookRow.cells[1].dimDeltas);
  assert.match(bluebookRow.liveCompareHref, /^compare\.html\?left=bluebook--deepseek-v4-1-flash-1017-max-r01&right=bluebook--deepseek-v4-1-flash-1214-max-r01/);

  const commonOnly = B.compareBatches(data, [c1017, c1214], {
    testing: "all",
    common: true,
  });
  assert.equal(commonOnly.rows.length, 6);

  // 合成跨提示词版本场景，验证不会直接做跨版减法。
  const fakeCohortA = {
    ...c1017,
    byTopic: new Map([
      ["bluebook", [{ ...c1017.byTopic.get("bluebook")[0], promptId: "v1" }]],
    ]),
  };
  const cross = B.compareBatches(data, [fakeCohortA, c1214], {
    testing: "all",
    common: false,
  });
  const fakeRow = cross.rows.find((r) => r.topic.id === "bluebook");
  assert.equal(fakeRow.cells[1].crossPrompt, true);
  assert.equal(fakeRow.cells[1].delta, null);
  assert.equal(cross.commonVisualCount, 0);
});
