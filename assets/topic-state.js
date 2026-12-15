(function (global) {
  "use strict";
  /**
   * @typedef {Object} TopicState
   * @property {string} topicId
   * @property {string} promptId        // 具体版本或 "all"
   * @property {"board"|"gallery"|"list"|"prompt"} view
   * @property {PickPolicy} pick
   * @property {string} effort          // pick!=="effort" 时为 ""
   * @property {string} provider
   * @property {string} query
   * @property {BoardSort} sort
   * @property {boolean} mergeLineage
   * @property {string} drawerModel     // "" 表示抽屉关闭
   * @property {string[]} openHistory   // conditionKey 列表
   * @property {boolean} galleryAll
   * @property {string} anchorRun       // 来自 #run-，"" 表示无
   * @property {boolean} legacy         // 解析时是否发生了旧参数映射（用于 replaceState）
   */
  function modelFromLegacyOpenKey(key) {
    try {
      const a = JSON.parse(key);
      return Array.isArray(a) &&
        a.length === 3 &&
        a.every((x) => typeof x === "string")
        ? a[2]
        : "";
    } catch {
      return "";
    }
  }
  function parseTopicState(search, hash, ctx) {
    const p = new URLSearchParams(search);
    const ids = ctx.prompts.map((item) => item.id ?? item);
    const option = (name, items, fallback = "") =>
      items.includes(p.get(name)) ? p.get(name) : fallback;
    const effort = option("effort", ctx.efforts);
    let promptId = option(
      "prompt",
      ids.length > 1 ? [...ids, "all"] : ids,
      ctx.defaultPromptId,
    );
    let pick = option(
      "pick",
      ["best", "latest", "effort"],
      !p.has("pick") && effort ? "effort" : "best",
    );
    if (!effort && pick === "effort") pick = "best";
    let anchor;
    if (hash?.startsWith("#run-")) {
      try {
        const id = decodeURIComponent(hash.slice(5));
        anchor = ctx.runs.find((r) => r.id === id);
      } catch {
        /* Ignore malformed bookmarks. */
      }
    }
    const keys = p.getAll("history");
    const oldKey = p.get("open");
    let drawerModel =
      anchor?.modelId || p.get("model") || modelFromLegacyOpenKey(oldKey);
    if (anchor) promptId = anchor.promptId;
    else if (
      !p.has("prompt") &&
      oldKey &&
      modelFromLegacyOpenKey(oldKey) === drawerModel
    ) {
      const [topic, version] = JSON.parse(oldKey);
      if (topic === ctx.topic.id && ids.includes(version)) promptId = version;
    }
    const available = ctx.runs.filter(
      (r) => promptId === "all" || r.promptId === promptId,
    );
    if (!available.some((r) => r.modelId === drawerModel)) drawerModel = "";
    const validKeys = new Set(
      available.map((r) => global.ArchiveTopicRecords?.conditionKey(r)),
    );
    const s = {
      topicId: ctx.topic.id,
      promptId,
      view: option("view", ["board", "gallery", "list", "prompt"], "board"),
      pick,
      effort: pick === "effort" ? effort : "",
      provider: option("provider", ctx.providers),
      query: p.get("q") || "",
      sort: option("sort", ["score", "model", "recent"], "score"),
      mergeLineage: p.get("lineage") === "merge",
      drawerModel,
      openHistory: drawerModel
        ? [...new Set(keys.filter((k) => validKeys.has(k)))]
        : [],
      galleryAll: p.get("all") === "1",
      anchorRun: anchor?.id || "",
      legacy: false,
    };
    s.legacy = serializeTopicState(s, ctx) !== "?" + p.toString();
    return s;
  }
  function serializeTopicState(s, ctx) {
    const p = new URLSearchParams({ id: s.topicId });
    if (ctx.prompts.length > 1 && s.promptId !== ctx.defaultPromptId)
      p.set("prompt", s.promptId);
    if (s.view !== "board") p.set("view", s.view);
    if (s.pick !== "best") p.set("pick", s.pick);
    if (s.pick === "effort" && s.effort) p.set("effort", s.effort);
    if (s.provider) p.set("provider", s.provider);
    if (s.query) p.set("q", s.query);
    if (s.sort !== "score") p.set("sort", s.sort);
    if (s.mergeLineage) p.set("lineage", "merge");
    if (s.drawerModel) {
      p.set("model", s.drawerModel);
      for (const key of s.openHistory) p.append("history", key);
    }
    if (s.galleryAll) p.set("all", "1");
    return "?" + p;
  }
  global.ArchiveTopicState = {
    parseTopicState,
    serializeTopicState,
    modelFromLegacyOpenKey,
  };
})(typeof window !== "undefined" ? window : globalThis);
