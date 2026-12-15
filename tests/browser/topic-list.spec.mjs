import { test, expect } from "@playwright/test";
import { loadCatalog } from "../../scripts/lib.mjs";

const data = loadCatalog();
const runs = data.runs.filter((run) => run.topicId === "circuit-lab");

test("topic opens the complete compact list with recorded batch durations", async ({
  page,
}) => {
  await page.goto("topic.html?id=circuit-lab&view=list");
  await expect(page.locator('[data-topic-view="list"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator(".topic-run-row")).toHaveCount(runs.length);
  await expect(page.locator(".topic-run-row").first()).toBeVisible();
  const auditedRun = runs.find(
    (run) => run.input.executionModeNote === "自我审查十轮",
  );
  expect(auditedRun).toBeTruthy();
  await expect(
    page.locator(`#run-${auditedRun.id} .topic-run-input .execution-mode-chip`),
  ).toHaveText("自我审查十轮");
  await expect(page.locator(".topic-runs-table thead th")).toHaveText([
    "作品",
    "模型 / 档位",
    "实验日期",
    "截图评分",
    "费用记录",
    "执行耗时",
    "操作",
  ]);
  const table = page.locator(".topic-table-scroll");
  expect(
    await table.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
  const first = await page.locator(".topic-run-row").first().boundingBox();
  const eighth = await page.locator(".topic-run-row").nth(7).boundingBox();
  expect(eighth.y + eighth.height - first.y).toBeLessThan(1200);
  await expect(page.locator("iframe")).toHaveCount(0);

  // 118px 的记录缩略图使用 240w 变体，不拉取 960w。
  const art = page.locator(".topic-run-art img").first();
  await expect(art).toHaveAttribute("srcset", /240w.*480w.*960w/);
  await expect(art).toHaveAttribute(
    "sizes",
    "(max-width: 700px) 88px, (min-width: 1288px) 118px, calc(11vw - 23.5px)",
  );
  expect(await art.evaluate((image) => image.currentSrc)).toMatch(
    /-240\.webp$/,
  );
  const artBox = await art.boundingBox();
  expect(artBox.width).toBeLessThanOrEqual(120);
  expect(artBox.height).toBeLessThanOrEqual(100);

  for (const run of runs.filter((run) => run.billing?.duration)) {
    const row = page.locator("#run-" + run.id);
    await expect(row.locator(".topic-run-duration")).toContainText(
      run.billing.duration.text,
    );
    await expect(row.locator(".topic-run-duration small")).toHaveText(
      `批次耗时 · ${run.billing.caseCount} 案例`,
    );
    await expect(row.locator(".topic-run-tool")).not.toBeEmpty();
    await expect(row.locator(".topic-run-input > span")).toHaveText(
      {
        recorded: "原始输入已记录",
        partial: "输入留存不完整",
        unknown: "未记录",
      }[run.input.completeness],
    );
  }
  const unknown = runs.find((run) => !run.billing?.duration);
  await expect(
    page.locator("#run-" + unknown.id + " .topic-run-duration"),
  ).toHaveText("耗时未记录");
  await page.locator("#topic-model").selectOption("qwen3-8-max");
  const row = page.locator(".topic-run-row");
  await expect(row).toHaveCount(1);
  await expect(row.locator(".topic-run-duration")).toContainText("2h 50m 7s");
  await expect(row.locator(".topic-run-billing")).toContainText("91.81 CNY");
  await page.reload();
  await expect(row).toHaveCount(1);
  await expect(page.locator('[data-topic-view="list"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator('[data-topic-view="models"]').click();
  await expect(page.locator(".model-record-duration strong")).toHaveText(
    "2h 50m 7s",
  );
  await expect(page.locator(".model-record-duration small")).toHaveText(
    `批次耗时 · ${runs.find((run) => run.modelId === "qwen3-8-max").billing.caseCount} 案例`,
  );
  await page.goBack();
  await expect(page.locator("#topic-list")).toBeVisible();
});

test("experiment dates stay visible with their recorded precision on desktop and mobile", async ({
  page,
}) => {
  const dates = ["2026-10-23", "2026-10", "2026", null];
  let sampleIds;
  await page.route(
    "**/assets/generated/topics/voxel-construction-site.json",
    async (route) => {
      const response = await route.fetch();
      const details = await response.json();
      sampleIds = details.runs.slice(0, dates.length).map((run, i) => {
        run.date = dates[i];
        return run.id;
      });
      await route.fulfill({ json: details });
    },
  );
  await page.goto("topic.html?id=voxel-construction-site&view=list");
  await expect(page.locator(".topic-run-date").first()).toBeVisible();
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [i, id] of sampleIds.entries()) {
      const date = page.locator(`#run-${id} .topic-run-date`);
      await expect(date).toHaveCount(1);
      await expect(date).toBeVisible();
      await expect(date).toHaveText(dates[i] || "日期未记录");
      if (dates[i])
        await expect(date.locator("time")).toHaveAttribute(
          "datetime",
          dates[i],
        );
      else await expect(date.locator("time")).not.toHaveAttribute("datetime");
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  }
});

test("390px list keeps works compact and expands recorded facts without page overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("topic.html?id=circuit-lab&view=list");
  const firstAction = await page
    .locator(".topic-row-actions")
    .first()
    .boundingBox();
  expect(firstAction.y + firstAction.height).toBeLessThanOrEqual(844);
  // 首屏控件收紧后，第一条记录整条出现在首屏内。
  const firstRow = await page.locator(".topic-run-row").first().boundingBox();
  expect(firstRow.y).toBeLessThan(520);
  expect(firstRow.y + firstRow.height).toBeLessThanOrEqual(844);
  expect(firstRow.height).toBeLessThan(270);
  await expect(page.locator(".topic-run-billing").first()).toBeHidden();
  await page.goto(
    "topic.html?id=circuit-lab&view=list&model=deepseek-v4-pro-0813&effort=high",
  );
  const row = page.locator(".topic-run-row");
  await expect(row).toHaveCount(1);
  await expect(row.locator(".run-context")).not.toHaveAttribute("open", "");
  await row.locator(".run-context > summary").click();
  for (const selector of [
    ".topic-run-model-maker",
    ".topic-run-provider",
    ".topic-run-tool",
    ".topic-run-effort",
    ".topic-run-round",
    ".topic-run-date",
    ".topic-run-billing",
    ".topic-run-duration",
    ".topic-run-input",
    ".topic-row-actions",
  ])
    await expect(row.locator(selector)).toBeVisible();
  await expect(row.locator(".topic-run-duration")).toContainText("31m 55s");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await row.locator(".billing-summary summary").click();
  await expect(row.locator(".billing-summary p")).toContainText(
    "批次耗时 31m 55s",
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await row.locator("[data-compare]").click();
  await expect(page.locator("#compare-tray")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.screenshot({
    path: "test-results/topic-list-mobile-" + test.info().project.name + ".png",
    fullPage: true,
  });
});
test("screenshot ranking restores from URL and expands real evidence", async ({
  page,
}) => {
  const expected = [...runs]
    .filter((r) => r.score.status === "rated")
    .sort((a, b) => b.score.total - a.score.total)[0];
  await page.goto("topic.html?id=circuit-lab&view=list");
  await expect(page.locator("#topic-sort")).toHaveValue("score");
  expect(new URL(page.url()).searchParams.has("sort")).toBe(false);
  const first = page.locator(".topic-run-row").first();
  await expect(first.locator(".score-details > summary")).toContainText(
    `${expected.score.total}/100`,
  );
  await page.goto("topic.html?id=circuit-lab&view=list&sort=score");
  await expect(first.locator(".score-details > summary")).toContainText(
    `${expected.score.total}/100`,
  );
  await first.locator(".score-details > summary").click();
  await expect(first.locator("meter")).toHaveCount(5);
  await expect(first.locator(".score-evidence")).toContainText("规则 v3");
  await page.reload();
  await expect(page.locator("#topic-sort")).toHaveValue("score");
});

test("default ranking orders every rated record by screenshot score", async ({
  page,
}) => {
  await page.goto("topic.html?id=circuit-lab&view=list");
  const scored = await page
    .locator(".topic-run-score .score-chip")
    .allTextContents();
  const totals = scored
    .map((text) => Number(text.match(/(\d+)/)?.[1]))
    .filter((value) => Number.isInteger(value));
  expect(totals).toEqual([...totals].sort((a, b) => b - a));
  const rows = await page
    .locator(".topic-run-row")
    .evaluateAll((nodes) => nodes.map((node) => node.id.slice(4)));
  const expected = [...runs]
    .sort(
      (a, b) =>
        (b.score?.total ?? -1) - (a.score?.total ?? -1) ||
        (b.date || "").localeCompare(a.date || "") ||
        a.id.localeCompare(b.id, "en"),
    )
    .map((run) => run.id);
  expect(rows).toEqual(expected);
});

test("topic prioritizes live preview over screenshot preview on thumbnails and actions", async ({
  page,
}) => {
  const voxelRuns = data.runs.filter(
    (run) => run.topicId === "voxel-construction-site",
  );
  const topVoxel = [...voxelRuns].sort(
    (a, b) =>
      (b.score?.total ?? -1) - (a.score?.total ?? -1) ||
      (b.date || "").localeCompare(a.date || "") ||
      a.id.localeCompare(b.id, "en"),
  )[0];
  const expectedPreviewHref =
    topVoxel.preview.pages.find((p) => p.id === topVoxel.preview.defaultPage)
      ?.href || topVoxel.preview.pages[0]?.href;

  await page.goto("topic.html?id=voxel-construction-site&view=list");
  const row = page.locator("#run-" + topVoxel.id);
  const thumbLink = row.locator(".topic-run-art a");
  await expect(thumbLink).toHaveClass(/topic-art-preview/);
  await expect(thumbLink).toHaveAttribute("href", expectedPreviewHref);
  await expect(thumbLink).toHaveAttribute("target", "_blank");
  await expect(row.locator(".topic-live-badge")).toHaveText("▶ 实时");

  const primaryBtn = row.locator(".topic-row-actions .topic-preview-link");
  await expect(primaryBtn).toHaveText("实时预览 ↗");
  await expect(primaryBtn).toHaveAttribute("href", expectedPreviewHref);
  await expect(primaryBtn).toHaveAttribute("target", "_blank");
  const btnStyle = await primaryBtn.evaluate((el) => ({
    bg: getComputedStyle(el).backgroundColor,
    color: getComputedStyle(el).color,
  }));
  expect(btnStyle.bg).toBe("rgb(238, 240, 255)");
  expect(btnStyle.color).toBe("rgb(67, 56, 202)");

  const shotLink = row.locator(".topic-row-actions .topic-capture-link");
  await expect(shotLink).toHaveAttribute(
    "href",
    "screenshots.html?run=" + topVoxel.id,
  );
  await expect(shotLink).toHaveCSS("color", "rgb(102, 108, 119)");

  // 精简列按钮可在桌面端一键隐藏费用与耗时列。
  await page.locator("[data-toggle-costs]").first().click();
  await expect(row.locator(".topic-run-billing")).toBeHidden();
  await expect(row.locator(".topic-run-duration")).toBeHidden();
  await page.locator("[data-toggle-costs]").first().click();
  await expect(row.locator(".topic-run-billing")).toBeVisible();

  // 390px 手机端主操作保持可见且不引起整页水平溢出。
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(primaryBtn).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );

  // 按模型与档位覆盖视图也突出实时预览并把截图排在次要位置。
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.locator('[data-topic-view="models"]').click();
  await page.locator(".model-group-toggle").first().click();
  await expect(page.locator(".model-preview.primary").first()).toContainText(
    "实时预览 ↗",
  );
  await page.locator('[data-topic-view="matrix"]').click();
  await page.locator(".matrix-desktop details summary").first().click();
  const matrixLinks = page
    .locator(".matrix-desktop details[open] .card-actions > *")
    .first();
  await expect(matrixLinks).toHaveClass(/matrix-preview-link/);
});

test("topic defaults to gallery showcase with model deduplication, provider pills and quick matchups", async ({
  page,
}) => {
  const voxelRuns = data.runs.filter(
    (run) => run.topicId === "voxel-construction-site",
  );
  const distinctModels = new Set(voxelRuns.map((run) => run.modelId)).size;
  await page.goto("topic.html?id=voxel-construction-site");
  await expect(page.locator('[data-topic-view="gallery"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("#topic-dedupe")).toBeChecked();
  await expect(page.locator(".gallery-card")).toHaveCount(distinctModels);
  await expect(page.locator(".live-shortcut-pill")).toHaveCount(2);

  // 点击厂商胶囊筛选，与下拉框及 URL 保持同步。
  await page.locator('[data-provider-pill="OpenAI"]').click();
  await expect(page.locator("#topic-model")).toHaveValue("provider:OpenAI");
  const openaiModels = new Set(
    voxelRuns
      .filter(
        (r) =>
          data.models.find((m) => m.id === r.modelId)?.provider === "OpenAI",
      )
      .map((r) => r.modelId),
  ).size;
  await expect(page.locator(".gallery-card")).toHaveCount(openaiModels);

  // 多档位模型可在卡片内原地切换档位，不离开画廊。
  const multiSelect = page.locator(".gallery-variant-select").first();
  const options = await multiSelect
    .locator("option")
    .evaluateAll((nodes) => nodes.map((n) => n.value));
  expect(options.length).toBeGreaterThan(1);
  await multiSelect.selectOption(options[1]);
  await expect(page.locator(`#run-${options[1]}`)).toBeVisible();

  // 取消每模型仅展最佳后展开该厂商全部记录并写入 URL。
  await page.locator('[data-provider-pill=""]').click();
  await page.locator("#topic-dedupe").uncheck();
  await expect(page.locator(".gallery-card")).toHaveCount(voxelRuns.length);
  await page.reload();
  await expect(page.locator("#topic-dedupe")).not.toBeChecked();
  await expect(page.locator(".gallery-card")).toHaveCount(voxelRuns.length);

  // 390px 手机端画廊无水平溢出。
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});
