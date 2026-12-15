import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route(/google-analytics|googletagmanager/, (route) =>
    route.abort(),
  );
});

test("batch iteration mode compares two and three cohorts, deltas, and multi-batch screenshots", async ({
  page,
}) => {
  // 从实时对比工作区直达批次迭代对比模式。
  await page.goto("compare.html");
  const batchEntry = page.locator(".workspace-batch-link");
  await expect(batchEntry).toBeVisible();
  await batchEntry.click();
  await expect(page).toHaveURL(/matrix\.html\?mode=batch/);

  // 默认自动选中 DeepSeek 最新两代对比，展示全部 16 个案例及得分涨跌 Δ。
  await expect(page.locator("#cross-title")).toContainText("测试批次 × 全部案例");
  await expect(page.locator(".cross-summary-card")).toHaveCount(2);
  const allTopicCount = await page.evaluate(() => window.ARCHIVE.topics.length);
  await expect(page.locator(".cross-topic-row")).toHaveCount(allTopicCount);

  const bluebookRow = page.locator('[data-cross-topic="bluebook"]');
  await expect(bluebookRow).toContainText("83/100");
  await expect(bluebookRow).toContainText("89/100");
  await expect(bluebookRow).toContainText("+6");

  // 切换“DeepSeek-V4.1-Flash 最新三次迭代”快捷方案并开启五维分差。
  await page
    .locator('[data-cross-preset="lineage-3-deepseek-v4-1-flash"]')
    .click();
  await expect(page.locator(".cross-summary-card")).toHaveCount(3);
  await page.locator("#matrix-show-dims").check();
  await expect(bluebookRow.locator(".batch-dim-strip").first()).toBeVisible();
  await expect(page).toHaveURL(/dims=1/);

  // 刷新页面完整恢复三批对比状态与五维开关。
  await page.reload();
  await expect(page.locator(".cross-summary-card")).toHaveCount(3);
  await expect(page.locator("#matrix-show-dims")).toBeChecked();

  // 同时包含 OpenAI 最新两批 / 最新三次迭代快捷方案。
  await expect(
    page.locator('[data-cross-preset="provider-2-openai"]'),
  ).toBeVisible();
  await expect(
    page.locator('[data-cross-preset="provider-3-openai"]'),
  ).toBeVisible();

  // 打开某案例的多批预览图对比弹窗，支持同步切帧与切换上下案例。
  await bluebookRow.locator(".batch-preview-btn").click();
  const dialog = page.locator("#batch-preview-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(".batch-preview-col")).toHaveCount(3);
  await expect(dialog.locator(".batch-preview-dims")).toHaveCount(3);
  await dialog.locator('[data-sync-frame="mobile-initial"]').click();
  await expect(
    dialog.locator('[data-sync-frame="mobile-initial"]'),
  ).toHaveAttribute("aria-pressed", "true");
  await dialog.locator("#batch-preview-next").click();
  await expect(page.locator("#batch-preview-title")).not.toContainText("小蓝书");
  await dialog.locator("#batch-preview-close").click();
  await expect(dialog).toBeHidden();

  // 390px 手机端卡片布局与对比弹窗均不产生页面横向溢出。
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".cross-cell-model-label").first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});
