import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { read } from "../scripts/lib.mjs";
const sandbox = { URLSearchParams };
for (const name of ["core", "topic-records", "topic-state"])
  vm.runInNewContext(read("assets/" + name + ".js"), sandbox);
const S = sandbox.ArchiveTopicState;
const run = {
  topicId: "bluebook",
  id: "one",
  promptId: "v2",
  modelId: "a",
  effort: "max",
};
const ctx = {
  topic: { id: "bluebook" },
  prompts: [{ id: "v1" }, { id: "v2" }],
  runs: [run, { ...run, id: "two", promptId: "v1" }],
  models: [{ id: "a" }],
  efforts: ["max"],
  providers: ["OpenAI"],
  defaultPromptId: "v2",
};
const parse = (s = "", hash = "") =>
  S.parseTopicState("?id=bluebook" + s, hash, ctx);
const serialize = (s) => S.serializeTopicState(s, ctx);
test("defaults are not serialized", () =>
  assert.equal(serialize(parse()), "?id=bluebook"));
test("round trip keeps every non-default field in order", () => {
  const key = sandbox.ArchiveTopicRecords.conditionKey(run);
  const state = {
    ...parse(),
    promptId: "all",
    view: "gallery",
    pick: "effort",
    effort: "max",
    provider: "OpenAI",
    query: "x & y",
    sort: "model",
    mergeLineage: true,
    drawerModel: "a",
    openHistory: [key],
    galleryAll: true,
  };
  const url = serialize(state);
  assert.deepEqual(structuredClone(S.parseTopicState(url, "", ctx)), state);
  assert.equal(
    [...new URLSearchParams(url).keys()].join(","),
    "id,prompt,view,pick,effort,provider,q,sort,lineage,model,history,all",
  );
});
test("legacy models and first open key select the right version and model", () => {
  const s = parse('&view=models&open=["bluebook","v1","a"]&open=bad');
  assert.equal(s.view, "board");
  assert.equal(s.drawerModel, "a");
  assert.equal(s.promptId, "v1");
  assert.equal(s.legacy, true);
  assert.equal(S.modelFromLegacyOpenKey("bad"), "");
});
test("matrix maps to board", () =>
  assert.equal(serialize(parse("&view=matrix")), "?id=bluebook"));
test("bare effort selects effort policy", () =>
  assert.equal(
    serialize(parse("&effort=max")),
    "?id=bluebook&pick=effort&effort=max",
  ));
test("invalid options fall back", () => {
  const s = parse("&view=x&sort=x&prompt=x&provider=x&pick=x&model=missing");
  assert.equal(s.legacy, true);
  assert.equal(serialize(s), "?id=bluebook");
});
test("run anchor switches prompt and opens drawer", () => {
  const s = parse("", "#run-two");
  assert.equal(s.promptId, "v1");
  assert.equal(s.drawerModel, "a");
  assert.equal(s.anchorRun, "two");
});
test("malformed hash is ignored", () =>
  assert.equal(parse("", "#run-%E0%A4%A").anchorRun, ""));
