import { test, expect } from "@playwright/test";
import vm from "node:vm";
import { read, loadCatalog } from "../../scripts/lib.mjs";

const ctx = {},
  data = loadCatalog();
for (const name of ["core", "topic-records", "topic-board"])
  vm.runInNewContext(read("assets/" + name + ".js"), ctx);
const topic = data.topics.find((t) => t.id === "bluebook"),
  runs = data.runs.filter((r) => r.topicId === topic.id);
const board = (opts) =>
  ctx.ArchiveTopicBoard.buildBoard(data, topic, runs, {
    promptId: "v2",
    ...opts,
  });
const base = "topic.html?id=bluebook";
test("board defaults to the largest version and competition ranks", async ({
  page,
}) => {
  const b = board();
  await page.goto(base);
  await expect(page.locator('[data-topic-view="board"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("#topic-prompt")).toHaveValue("v2");
  const rows = page.locator(".board-row");
  await expect(rows).toHaveCount(b.ranked.length + b.unrated.length);
  await expect(rows.first()).toHaveAttribute(
    "data-model",
    b.ranked[0].model.id,
  );
  await expect(page.locator('[data-section="ranked"] .board-rank')).toHaveText(
    Array.from(b.ranked, (r) => (r.tied ? "=" : "") + r.rank),
  );
  await expect(page.locator("#pricing-context")).toBeHidden();
  const ratio = await page.evaluate(() => {
    const l = (name) => {
      const h = getComputedStyle(document.documentElement).getPropertyValue(
        name,
      );
      return h
        .match(/[\da-f]{2}/gi)
        .reduce(
          (s, t, i) =>
            s +
            [0.2126, 0.7152, 0.0722][i] *
              ((parseInt(t, 16) / 255 + 0.055) / 1.055) ** 2.4,
          0.05,
        );
    };
    return l("--surface-2") / l("--ink-3");
  });
  expect(ratio).toBeGreaterThanOrEqual(4.5);
});
test("provider, latest, effort coverage, sort and reset", async ({ page }) => {
  await page.goto(base);
  const chip = page.locator('[data-provider-pill="OpenAI"]');
  await chip.click();
  await expect(page).toHaveURL(/provider=OpenAI/);
  await expect(
    page.locator('.board-row:not([data-provider="OpenAI"])'),
  ).toHaveCount(0);
  await chip.click();
  await page.locator('[data-pick="latest"]').click();
  await expect(page).toHaveURL(/pick=latest/);
  await page.reload();
  const expected = board({ pick: "latest" });
  await expect(page.locator(".board-row").first()).toBeVisible();
  expect(
    await page
      .locator('[data-section="ranked"] tr')
      .evaluateAll((rows) => rows.map((r) => r.dataset.runCard)),
  ).toEqual(Array.from(expected.ranked, (r) => r.representative.id));
  await page.locator("#pick-effort").selectOption("max");
  const n = board({ pick: "effort", effort: "max" }).uncovered.length;
  await expect(page.locator("[data-uncovered]")).toContainText(n + " 个模型");
  const missing = page.locator('[data-section="uncovered"] .board-row');
  await expect(missing).toHaveCount(n);
  await expect(missing.first()).toBeHidden();
  await page.locator("[data-uncovered]").click();
  await expect(missing.first()).toBeVisible();
  await page.locator("#topic-sort").selectOption("model");
  await expect(page.locator(".board-rank.serial").first()).toHaveText("1");
  await expect(page.locator("#topic-count")).toContainText("序号不代表名次");
  await page.locator("#topic-search").fill("no-results-zzz");
  await expect(page.locator(".topic-empty")).toContainText(
    "没有符合条件的模型",
  );
  await page.locator("[data-reset-filters]").click();
  await expect(page.locator(".board-row").first()).toBeVisible();
  await expect(page).toHaveURL(/\?id=bluebook$/);
});
test("effort opens visible group, anchor opens older prompt", async ({
  page,
}) => {
  await page.goto(base);
  await page
    .locator('[data-model="gpt-6-1-sol"] [data-effort="medium"]')
    .click();
  await expect(
    page.locator('.drawer-group[data-effort="medium"] h3'),
  ).toBeInViewport();
  const run = runs.find((r) => r.promptId === "v1");
  await page.goto(base + "#run-" + run.id);
  await expect(page.locator("#topic-prompt")).toHaveValue("v1");
  await expect(page.locator("#model-drawer #run-" + run.id)).toHaveClass(
    /highlight/,
  );
});
test("390px mobile cards, scrolling providers, filter sheet and search", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base);
  await expect(page.locator(".board-row").first()).toHaveCSS("display", "grid");
  expect(
    await page
      .locator(".providers")
      .evaluate((el) => el.scrollWidth > el.clientWidth),
  ).toBe(true);
  await page.locator("[data-filters]").click();
  await page.locator("#pick-effort").selectOption("max");
  await page.locator("#filter-sheet form button").click();
  await page.locator("[data-search]").click();
  await expect(page.locator("#topic-search")).toBeFocused();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
test("tray warns across versions and opens the exact pair", async ({
  page,
}) => {
  await page.goto(base + "&prompt=all");
  const ids = [];
  for (const v of ["v2", "v1"]) {
    const b = page.locator(`[data-prompt="${v}"] [data-compare]`).first();
    ids.push(await b.getAttribute("data-compare"));
    await b.click();
  }
  await expect(page.locator(".selection-warning")).toContainText(
    "含不同任务版本，仅能并排查看，不比较评分",
  );
  await page.locator(".selection-item [data-remove]").last().click();
  const second = page.locator('[data-prompt="v2"] [data-compare]').nth(1);
  ids[1] = await second.getAttribute("data-compare");
  await second.click();
  await page.getByRole("link", { name: "开始对比 2/4" }).click();
  await expect(page.locator("#run-left")).toHaveValue(ids[0]);
  await expect(page.locator("#run-right")).toHaveValue(ids[1]);
});
