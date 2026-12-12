import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { read } from "../scripts/lib.mjs";

const context = { URLSearchParams };
vm.runInNewContext(read("assets/core.js"), context);
const U = context.ArchiveUI;
const anchor = {
  id: "a",
  modelId: "m1",
  status: "ready",
  effort: "high",
  topicId: "topic",
  promptId: "v1",
  input: { completeness: "recorded" },
  hasRaw: true,
  rawHash: "alpha",
  preview: {
    kind: "static",
    embed: true,
    defaultPage: "page",
    pages: [{ id: "page", href: "index.html" }],
  },
};
const run = (id, modelId, fields = {}) => ({
  ...anchor,
  id,
  modelId,
  ...fields,
});
const data = {
  models: [
    { id: "m1", provider: "one", series: "alpha" },
    { id: "m2", provider: "one", series: "alpha" },
    { id: "m3", provider: "one", series: "beta" },
    { id: "unknown" },
  ],
  prompts: [
    { topicId: "topic", id: "v1", hash: "task" },
    { topicId: "topic", id: "v2", hash: "task" },
    { topicId: "other", id: "v1", hash: "task" },
  ],
  runs: [
    anchor,
    run("b", "m1", { effort: "low" }),
    run("c", "m2"),
    run("d", "m3"),
    run("e", "m2", { promptId: "v2" }),
    run("f", "m2", { topicId: "other" }),
    run("g", "m2", { preview: { ...anchor.preview, embed: false } }),
    run("h", "m2", { preview: { ...anchor.preview, kind: "report" } }),
    run("i", "unknown"),
    run("j", "m3", { status: "draft" }),
  ],
};

test("live comparisons use explicit series and the exact task version, excluding occupied slots", () => {
  const groups = U.liveChoices(data, anchor);
  for (const [mode, id] of Object.entries({
    cross: "d",
    series: "c",
    model: "b",
  }))
    assert.deepEqual(
      Array.from(groups[mode], (r) => r.id),
      [id],
    );
  assert.equal(U.liveChoices(data, anchor, ["c"]).series.length, 0);
  assert.equal(
    U.liveURL(data, anchor),
    "compare.html?left=a&right=d&tab=preview",
  );
  assert.equal(
    U.liveURL(
      data,
      data.runs.find((r) => r.id === "i"),
    ),
    "",
  );
  assert.equal(U.liveURL({ ...data, prompts: [] }, anchor), "");
});

test("same recorded input takes precedence, then matching effort across models or different effort within a model", () => {
  const sameInput = run("b", "m2", { effort: "low" });
  const sameEffort = run("c", "m2", { rawHash: "beta" });
  assert.equal(U.livePartner(anchor, [sameEffort, sameInput]), sameInput);
  assert.equal(
    U.livePartner({ ...anchor, hasRaw: false }, [sameInput, sameEffort]),
    sameEffort,
  );
  const differentEffort = run("d", "m1", { effort: "low" });
  assert.equal(
    U.livePartner(anchor, [run("e", "m1"), differentEffort]),
    differentEffort,
  );
});
