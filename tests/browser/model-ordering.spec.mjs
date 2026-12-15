import { test, expect } from "@playwright/test";
import { loadCatalog } from "../../scripts/lib.mjs";

const data = loadCatalog();
const expected = {
  OpenAI: [
    "gpt-astra-6-3",
    "gpt-6-2-astra",
    "gpt-6-astra",
    "gpt-6-2-sol",
    "gpt-6-1-sol",
    "gpt-6-sol",
    "gpt-6-luna",
    "gpt-6-1-terra",
    "gpt-5-6-sol",
    "gpt-5-6-luna",
    "gpt-6",
  ],
  Anthropic: [
    "claude-opus-5-5",
    "claude-sonnet-5-5",
    "claude-haiku-5-5",
    "claude-haiku-45",
    "claude-4-0",
  ],
  "Alibaba Cloud": ["qwen4-max-preview", "qwen3-8-max", "qwen3-8-flash"],
  MiniMax: [
    "minimax-m4",
    "minimax-m3-1-flash",
    "minimax-m3",
    "minimax-m2-1",
    "minimax-m2",
    "minimax-m3-1-flash-preview",
  ],
  Deepseek: [
    "deepseek-v4-1-flash-1214",
    "deepseek-v4-1-flash-1017",
    "deepseek-v4-pro-0813",
    "deepseek-v4-1-flash-0731",
  ],
};
const optionIds = (page, selector, ids) =>
  page
    .locator(`${selector} option`)
    .evaluateAll(
      (options, ids) =>
        options.map((option) => option.value).filter((id) => ids.includes(id)),
      ids,
    );

test.beforeEach(async ({ page }) => {
  await page.route(
    /https:\/\/[^/]*google(tagmanager|analytics)\.com\//,
    (route) => route.abort(),
  );
});

test("model filters and all topic record views use generations and same-generation capability", async ({
  page,
}) => {
  await page.goto("./");
  for (const ids of Object.values(expected))
    expect(await optionIds(page, "#model", ids)).toEqual(ids);
  await page.goto("topic.html?id=bluebook&prompt=v2&view=list&sort=model");
  for (const [provider, ids] of Object.entries(expected)) {
    const registered = new Set(
      data.runs
        .filter((run) => run.topicId === "bluebook")
        .map((run) => run.modelId),
    );
    expect(await optionIds(page, "#topic-model", ids)).toEqual(
      ids.filter((id) => registered.has(id)),
    );
    await page.locator("#topic-model").selectOption({ label: provider });
    const matching = new Set(
      data.runs
        .filter((run) => run.topicId === "bluebook" && run.promptId === "v2")
        .map((run) => run.modelId),
    );
    const wanted = ids.filter((id) => matching.has(id));
    await page.locator('[data-topic-view="list"]').click();
    const rows = await page
      .locator(".topic-run-row")
      .evaluateAll((rows) => rows.map((row) => row.id.slice(4)));
    expect([
      ...new Set(
        rows.map((id) => data.runs.find((run) => run.id === id).modelId),
      ),
    ]).toEqual(wanted);
    await page.locator('[data-topic-view="board"]').click();
    expect(
      await page
        .locator(".board-row")
        .evaluateAll((rows) => rows.map((r) => r.dataset.model)),
    ).toEqual(wanted);
    await page.locator('[data-topic-view="gallery"]').click();
    const idsOnWall = await page
      .locator(".gallery-card")
      .evaluateAll((nodes) => nodes.map((n) => n.dataset.runCard));
    expect(
      idsOnWall.map((id) => data.runs.find((r) => r.id === id).modelId),
    ).toEqual(wanted);
    await page.locator('[data-topic-view="list"]').click();
    await page.reload();
    await expect(page.locator("#topic-model")).toHaveValue(
      "provider:" + provider,
    );
  }
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});

test("official evidence review is available as a static local reader", async ({
  page,
}) => {
  await page.goto("assets/generated/readers/docs/model-ordering.html");
  await expect(page.locator("h1")).toHaveText("模型排序与官方资料核对表");
  await expect(page.locator(".document-content")).toContainText(
    "DeepSeek-V4.1-Flash-0731",
  );
  await expect(
    page
      .locator('a[href="https://developers.openai.com/api/docs/changelog"]')
      .first(),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});
