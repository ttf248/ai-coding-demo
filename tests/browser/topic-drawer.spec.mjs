import { test, expect } from "@playwright/test";

const base = "topic.html?id=bluebook";
test("opening focuses title, Esc and back close and restore focus", async ({
  page,
}) => {
  await page.goto(base);
  const button = page.locator(".board-model").first(),
    dialog = page.locator("#model-drawer");
  await button.click();
  await expect(dialog).toBeVisible();
  await expect(page.locator("#model-drawer-title")).toBeFocused();
  await expect(page).toHaveURL(/model=/);
  await page.keyboard.press("Escape");
  await expect(button).toBeFocused();
  await expect(page).toHaveURL(/\?id=bluebook$/);
  await button.click();
  await page.goBack();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\?id=bluebook$/);
});
test("drawer loads only on demand, keeps all attempts and links only within a prompt", async ({
  page,
}) => {
  const requests = [];
  page.on("request", (req) => requests.push(req.url()));
  await page.goto(base);
  const button = page.locator('[data-model="gpt-6-1-sol"] .board-model');
  await expect(button).toBeVisible();
  await expect(page.locator("#model-drawer img")).toHaveCount(0);
  const runs = await page.evaluate(() =>
    window.ARCHIVE.runs.filter(
      (r) =>
        r.topicId === "bluebook" &&
        r.promptId === "v2" &&
        r.modelId === "gpt-6-1-sol",
    ),
  );
  const rep = await button.getAttribute("data-open");
  expect(rep).toBe("gpt-6-1-sol");
  const other = await page.evaluate(() =>
    window.ARCHIVE.runs
      .filter(
        (r) =>
          r.topicId === "bluebook" &&
          r.modelId === "gpt-6-1-sol" &&
          !document.querySelector(`[data-run-card="${r.id}"]`),
      )
      .map((r) => window.ArchiveUI.screenshotThumbnailURL(r, 240))
      .filter(Boolean),
  );
  expect(other.length).toBeGreaterThan(0);
  expect(requests.some((url) => other.some((path) => url.endsWith(path)))).toBe(
    false,
  );
  await button.click();
  await expect(page.locator(".attempt-card")).toHaveCount(runs.length);
  await expect(page.locator(".timeline-band")).toBeVisible();
  await expect(page.locator(".timeline-release")).toBeVisible();
  const links = await page.locator(".drawer-pair").evaluateAll((nodes) =>
    nodes.map((a) => {
      const p = new URL(a.href).searchParams;
      return ["left", "right"].map(
        (k) => window.ARCHIVE.runs.find((r) => r.id === p.get(k)).promptId,
      );
    }),
  );
  expect(links.length).toBeGreaterThan(0);
  for (const link of links) expect(link).toEqual(["v2", "v2"]);
  await page.goto(base + "&model=claude-4-0");
  await expect(page.locator(".drawer-header")).toContainText("发布日期未登记");
  await expect(page.locator(".timeline-release")).toHaveCount(0);
});
test("mobile bottom sheet respects reduced motion", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(base + "&model=gpt-6-1-sol");
  const el = page.locator("#model-drawer");
  await expect(el).toBeVisible();
  const box = await el.boundingBox();
  expect(box.y).toBeGreaterThan(0);
  expect(Math.abs(box.height - 844 * 0.92)).toBeLessThan(1);
  await expect(el).toHaveCSS("transition-duration", "0s");
  await expect(el).toHaveCSS("animation-name", "none");
});

test("confirmed snapshots merge per version and switch back to one model", async ({
  page,
}) => {
  await page.goto(base);
  const rows = page.locator(".board-row");
  const before = await rows.count();
  const expectedMerged = await page.evaluate(() => {
    const modelIds = new Set(
      window.ARCHIVE.runs
        .filter((r) => r.topicId === "bluebook" && r.promptId === "v2")
        .map((r) => r.modelId),
    );
    const keys = new Set(
      [...modelIds].map((id) => {
        const m = window.ARCHIVE.models.find((x) => x.id === id);
        return m?.lineage?.id ? `lineage:${m.lineage.id}` : `model:${id}`;
      }),
    );
    return keys.size;
  });
  expect(expectedMerged).toBeLessThan(before);
  await page.locator("#merge-lineage").check();
  await expect(rows).toHaveCount(expectedMerged);
  await expect(page).toHaveURL(/lineage=merge/);
  await page.reload();
  await expect(page.locator("#merge-lineage")).toBeChecked();
  await expect(
    page.getByRole("button", { name: "DeepSeek-V4.1-Flash", exact: true }),
  ).toHaveCount(1);
  await page
    .getByRole("button", { name: "MiniMax M3.1 Flash", exact: true })
    .click();
  const dialog = page.locator("#model-drawer");
  await expect(dialog.locator(".timeline")).toHaveCount(2);
  const ids = await page.evaluate(() =>
    window.ARCHIVE.runs
      .filter(
        (r) =>
          r.topicId === "bluebook" &&
          r.promptId === "v2" &&
          ["minimax-m3-1-flash-preview", "minimax-m3-1-flash"].includes(
            r.modelId,
          ),
      )
      .map((r) => r.id),
  );
  await expect(dialog.locator(".attempt-card")).toHaveCount(ids.length);
  for (const id of ids)
    await expect(dialog.locator("#run-" + id)).toHaveCount(1);
  const preview = "minimax-m3-1-flash-preview";
  await dialog.locator('[data-snapshot="' + preview + '"]').click();
  await expect(page.locator("#merge-lineage")).not.toBeChecked();
  await expect(page).toHaveURL(/model=minimax-m3-1-flash-preview/);
  await expect(dialog.locator(".timeline")).toHaveCount(1);
  await expect(dialog.locator(".attempt-card")).toHaveCount(
    ids.filter((id) => id.includes(preview)).length,
  );
  await expect(rows).toHaveCount(before);
});
