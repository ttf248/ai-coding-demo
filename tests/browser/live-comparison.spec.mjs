import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page, baseURL }) => {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === new URL(baseURL).origin
      ? route.continue()
      : route.abort(),
  );
});

const a = "circuit-lab--gpt-6-1-sol-max-r01";
const b = "circuit-lab--gpt-6-2-sol-max-r01";

test("cover opens one live work and carries the displayed model into a comparison", async ({
  page,
}) => {
  await page.goto("./");
  const card = page.locator('.topic-card[data-item="circuit-lab"]');
  const anchor = await card
    .locator(".cover-preview")
    .getAttribute("data-preview");
  await expect(page.locator("iframe")).toHaveCount(0);
  await card.locator("[data-live]").click();
  await expect(page.locator("#preview-stage iframe")).toHaveAttribute(
    "src",
    await card.locator(".preview-link").getAttribute("href"),
  );
  await expect(page.locator("#preview-compare")).toHaveAttribute(
    "href",
    await card.locator(".cover-live a").getAttribute("href"),
  );
  await page.locator("#preview-compare").click();
  await expect(page.locator("#run-left")).toHaveValue(anchor);
  await expect(page.locator(".compare-panel iframe")).toHaveCount(2);
  await expect(page.locator('[data-live-mode="cross"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("topic pair respects task version and series, switches B without restarting A", async ({
  page,
}) => {
  await page.goto("topic.html?id=bluebook&prompt=v1");
  await expect(page.locator(".topic-live")).toBeVisible();
  expect(
    await page
      .locator(".topic-live option")
      .evaluateAll((options) =>
        options.every((o) => o.textContent.endsWith("v1")),
      ),
  ).toBe(true);
  await page.goto("topic.html?id=circuit-lab&model=gpt-6-1-sol");
  await page.locator("#live-left").selectOption(a);
  await page.locator('[data-live-mode="series"]').click();
  const candidates = await page
    .locator("#live-right option")
    .evaluateAll((options) => options.map((o) => o.value));
  expect(candidates).toContain(b);
  expect(
    candidates.every(
      (id) =>
        id.startsWith("circuit-lab--gpt-") && !id.includes("--gpt-6-1-sol-"),
    ),
  ).toBe(true);
  await page.locator("#live-right").selectOption(b);
  await page.reload();
  await expect(page.locator("#live-left")).toHaveValue(a);
  await expect(page.locator("#live-right")).toHaveValue(b);
  await page.locator("#live-start").click();
  await expect(page.locator("#run-left")).toHaveValue(a);
  await expect(page.locator("#run-right")).toHaveValue(b);
  const frame = page.locator("#panel-left iframe");
  await expect(frame.contentFrame().locator("body")).not.toBeEmpty();
  await expect(
    page.frameLocator("#panel-right iframe").locator("body"),
  ).not.toBeEmpty();
  const original = await frame.evaluateHandle((el) => el.contentDocument);
  const initialHeight = (await frame.boundingBox()).height;
  await page.locator("#live-expand").click();
  await expect
    .poll(async () => (await frame.boundingBox()).height)
    .toBeGreaterThan(initialHeight);
  await page.locator("#live-next").click();
  await expect(page.locator("#run-right")).not.toHaveValue(b);
  await page.locator('[data-live-mode="model"]').click();
  await expect(page.locator("#run-right")).toHaveValue(/--gpt-6-1-sol-(?!max)/);
  expect(
    await frame.evaluate((el, doc) => el.contentDocument === doc, original),
  ).toBe(true);
  const selected = await page.locator("#run-right").inputValue();
  await page.reload();
  await expect(page.locator("#live-candidate")).toHaveValue(selected);
  await expect(page.locator('[data-live-mode="model"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.goBack();
  await expect(page.locator('[data-live-mode="series"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("mobile B shortcuts show just the new side and reports stay outside live pairing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("topic.html?id=dir-sync-cli");
  await expect(page.locator(".topic-run-row").first()).toBeVisible();
  await expect(page.locator(".topic-live")).toBeHidden();
  await page.goto("compare.html?left=" + a + "&right=" + b);
  await page.locator('[data-live-mode="cross"]').click();
  await expect(page.locator("#panel-right iframe")).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(1);
  await expect(page.locator("#run-left")).toHaveValue(a);
  await expect(page.locator("#run-right")).not.toHaveValue(/--gpt-/);
  await page.locator("#live-expand").click();
  await expect
    .poll(
      async () =>
        (await page.locator("#panel-right iframe").boundingBox()).height,
    )
    .toBeGreaterThan(600);
  await page.locator('[data-mobile="left"]').click();
  await expect(page.locator("#panel-left iframe")).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});
