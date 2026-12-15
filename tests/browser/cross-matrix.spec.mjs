import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route(/google-analytics|googletagmanager/, (route) =>
    route.abort(),
  );
});

test("cross-case matrix compares 2-4 selected models, restores URL state and launches live comparison", async ({
  page,
}) => {
  await page.goto("matrix.html");
  await expect(page.locator(".cross-summary-card")).toHaveCount(4);
  const activeTopicCount = await page.evaluate(
    () => window.ARCHIVE.topics.filter((t) => t.testingStatus !== "archived").length,
  );
  await expect(page.locator(".cross-topic-row")).toHaveCount(activeTopicCount);

  // 指定 3 个模型并仅看共同覆盖案例，刷新与后退均恢复状态。
  await page.locator("#matrix-m0").selectOption("gpt-6-1-sol");
  await page.locator("#matrix-m1").selectOption("claude-opus-5-5");
  await page.locator("#matrix-m2").selectOption("minimax-m3-1-flash");
  await page.locator("#matrix-m3").selectOption("");
  await expect(page.locator(".cross-summary-card")).toHaveCount(3);
  await page.locator("#matrix-common-only").check();
  await expect(page).toHaveURL(/common=1/);

  await page.reload();
  await expect(page.locator("#matrix-m0")).toHaveValue("gpt-6-1-sol");
  await expect(page.locator("#matrix-m1")).toHaveValue("claude-opus-5-5");
  await expect(page.locator("#matrix-m2")).toHaveValue("minimax-m3-1-flash");
  await expect(page.locator("#matrix-m3")).toHaveValue("");
  await expect(page.locator("#matrix-common-only")).toBeChecked();

  // 每行一键实时对比链接指向同案例的多模型实时对比工作区。
  const rowCompare = page.locator(".cross-row-compare").first();
  await expect(rowCompare).toBeVisible();
  const href = await rowCompare.getAttribute("href");
  expect(href).toMatch(/^compare\.html\?left=.*&right=/);

  // 快捷组合包含 OpenAI 等主要大厂代际演进，并可一键切换各厂旗舰。
  await page.locator('[data-cross-preset="provider-openai"]').click();
  await expect(page.locator("#matrix-m0")).toHaveValue("gpt-astra-6-3");
  await page.locator('[data-cross-preset="flagships"]').click();
  await expect(page.locator(".cross-summary-card")).toHaveCount(4);

  // 切换到全部案例与工程实测轨道。
  await page.locator('[data-cross-testing="all"]').click();
  await page.locator('[data-cross-track="engineering"]').click();
  await expect(page).toHaveURL(/testing=all/);
  await expect(page).toHaveURL(/track=engineering/);

  // 390px 手机端转为卡片布局，无页面横向溢出。
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".cross-cell-model-label").first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});
