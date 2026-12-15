import { test, expect } from "@playwright/test";
import { loadCatalog } from "../../scripts/lib.mjs";

const data = loadCatalog();
const voxel = data.runs.filter(
  (run) => run.topicId === "voxel-construction-site",
);
const historySource = voxel.find(
  (run) =>
    run.modelId === "gpt-6-astra" &&
    run.effort === "xhigh" &&
    run.environment.toolId === "codex",
);
const historyRun = {
  ...historySource,
  id: historySource.id.replace(/r\d+$/, "r99"),
  runId: historySource.runId.replace(/r\d+$/, "r99"),
  date: "2026-10-14",
};
const historyRuns = [
  historyRun,
  ...[98, 97].map((round, index) => ({
    ...historySource,
    id: historySource.id.replace(/r\d+$/, "r" + round),
    runId: historySource.runId.replace(/r\d+$/, "r" + round),
    date: "2026-10-" + (13 - index),
  })),
];

async function mockHistory(page) {
  // Add a long xhigh history independently of real reruns in other effort groups.
  for (const run of historyRuns)
    await page.route(`**/assets/generated/records/${run.id}.json`, (route) =>
      route.fulfill({ json: { runs: [run] } }),
    );
  await page.route("**/assets/generated/catalog.js", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body:
        "window.ARCHIVE=" +
        JSON.stringify({
          ...data,
          runs: [...data.runs, ...historyRuns],
        }).replace(/</g, "\\u003c") +
        ";",
    }),
  );
}

const base = "topic.html?id=voxel-construction-site";
test("legacy models, matrix and effort URLs are normalized", async ({
  page,
}) => {
  for (const [old, canonical] of [
    ["view=models", ""],
    ["view=matrix", ""],
    ["effort=max", "&pick=effort&effort=max"],
    ["view=models&model=gpt-6-1-sol", "&model=gpt-6-1-sol"],
  ]) {
    await page.goto(base + "&" + old);
    await expect(page.locator('[data-topic-view="board"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect
      .poll(() => new URL(page.url()).search)
      .toBe("?id=voxel-construction-site" + canonical);
    await expect(page.locator(".board-row")).toHaveCount(
      new Set(voxel.map((r) => r.modelId)).size,
    );
    if (canonical.includes("model"))
      await expect(page.locator("#model-drawer")).toBeVisible();
  }
});
test("legacy open and history keys restore a specific condition", async ({
  page,
}) => {
  await mockHistory(page);
  const r = historySource;
  const key = [r.topicId, r.promptId, r.modelId];
  const condition = JSON.stringify([
    ...key,
    r.effort,
    r.environment.toolId,
    r.input.executionMode || "unknown",
  ]);
  const p = new URLSearchParams({
    view: "models",
    open: JSON.stringify(key),
    history: condition,
  });
  p.append("open", JSON.stringify([r.topicId, r.promptId, "gpt-6-1-sol"]));
  await page.goto(base + "&" + p);
  await expect(page.locator("#model-drawer-title")).toContainText("Astra");
  await expect(page.locator("[data-history]").first()).toHaveAttribute(
    "open",
    "",
  );
  const params = new URL(page.url()).searchParams;
  expect(params.has("open")).toBe(false);
  expect(params.get("model")).toBe(r.modelId);
  expect(params.get("history")).toBe(condition);
});
test("history expands, persists and compares the exact two latest runs", async ({
  page,
}) => {
  await mockHistory(page);
  await page.goto(base + "&model=" + historySource.modelId);
  const group = page
    .locator('.drawer-group[data-effort="xhigh"]')
    .filter({ has: page.locator("[data-history]") })
    .first();
  await expect(group.locator(".attempt-card:visible")).toHaveCount(3);
  await group.locator("summary").click();
  await expect(page).toHaveURL(/history=/);
  await page.reload();
  await expect(group.locator("[data-history]")).toHaveAttribute("open", "");
  const ids = await group
    .locator(".attempt-card")
    .evaluateAll((cards) => cards.map((c) => c.dataset.runCard));
  expect(ids.length).toBeGreaterThan(3);
  const pair = new URL(
    await group.locator(".drawer-pair").getAttribute("href"),
    page.url(),
  ).searchParams;
  expect([pair.get("left"), pair.get("right")]).toEqual(ids.slice(0, 2));
  await group.locator("summary").click();
  await expect(page).not.toHaveURL(/history=/);
  await page.goto(base + "#run-" + ids.at(-1));
  await expect(page.locator("#run-" + ids.at(-1))).toBeInViewport();
});
test("short histories expose attempts, execution details, and direct reader links", async ({
  page,
}) => {
  await page.goto(base + "&model=gpt-6-1-sol");
  const drawer = page.locator("#model-drawer");
  await expect(drawer.locator(".attempt-card:visible")).toHaveCount(
    voxel.filter((r) => r.modelId === "gpt-6-1-sol").length,
  );
  await expect(drawer.locator("[data-history]")).toHaveCount(0);
  await drawer.locator(".drawer-cost summary").click();
  await expect(drawer.locator(".drawer-cost")).toContainText("ChatGPT Plus");
  await expect(drawer.locator(".drawer-cost")).toContainText("输入留存不完整");
  await drawer
    .locator('[data-effort="max"] .attempt-actions')
    .first()
    .getByText("记录")
    .click();
  await expect(page).toHaveURL(/gpt-6-1-sol-max-r01\/Readme.html/);
  await expect(page.locator("main")).toContainText("ChatGPT Plus");
  await page.goBack();
  await expect(drawer).toBeVisible();
});
