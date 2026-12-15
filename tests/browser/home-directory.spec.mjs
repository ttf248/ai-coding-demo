import { test, expect } from "@playwright/test";
import { loadCatalog } from "../../scripts/lib.mjs";
const data = loadCatalog();

test("insufficient screenshot evidence remains visible without a numeric score", async ({
  page,
}) => {
  const run = data.runs.find((item) => item.score.status === "insufficient");
  const topic = data.topics.find((item) => item.id === run.topicId);
  const query = new URLSearchParams({
    group: "runs",
    testing: "all",
    model: run.modelId,
    q: topic.title,
  });
  await page.goto("./?" + query);
  const screenshot = page.locator(`[data-screenshot-run="${run.id}"]`);
  const card = page.locator(".run-card").filter({ has: screenshot });
  await expect(card).toHaveCount(1);
  await expect(card.locator(".score-chip")).toHaveText("证据不足");
  await expect(card.locator(".score-chip")).toHaveAttribute(
    "title",
    run.score.evidence,
  );
  await expect(screenshot.locator("img")).toHaveAttribute(
    "data-original",
    `${run.directory}/${run.screenshot}`,
  );
  const selected = await page.evaluate((topicId) => {
    const candidates = window.ARCHIVE.runs.filter(
      (item) => item.topicId === topicId,
    );
    return window.ArchiveUI.bestScoredRun(candidates)?.score.status;
  }, topic.id);
  expect(selected).toBe("rated");
});

test("experiment list defaults to screenshot score and keeps actions on one line", async ({
  page,
}) => {
  await page.goto("./?group=runs&view=list&testing=all&track=visual");
  await expect(page.locator("#sort")).toHaveValue("score");
  // 默认按截图评分降序，与主题页口径一致。
  const scores = (
    await page.locator("#project-grid .run-list-score").allTextContents()
  )
    .map((text) => text.match(/^评分 (\d+)$/))
    .filter(Boolean)
    .map((match) => Number(match[1]));
  expect(scores.length).toBeGreaterThan(3);
  expect([...scores].sort((a, b) => b - a)).toEqual(scores);
  // 三个操作按钮在同一行（按垂直中心判断，避免按钮高度不同造成误判）。
  const centers = await page
    .locator("#project-grid .run-card:has(.run-card-screenshot)")
    .first()
    .locator(".card-actions :is(a, button)")
    .evaluateAll((nodes) =>
      nodes.map((n) => {
        const r = n.getBoundingClientRect();
        return Math.round(r.top + r.height / 2);
      }),
    );
  expect(centers.length).toBe(3);
  expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(8);
  // 列表头与实际列对应：缩略图单独成列，作品列带主题名。
  await expect(page.locator(".run-list-heading span").first()).toHaveText(
    "截图",
  );
  await expect(
    page.locator("#project-grid .run-card .run-topic").first(),
  ).not.toBeEmpty();
});
test("homepage exposes grouped semantics, a valid heading order and no chatty live regions", async ({
  page,
}) => {
  await page.goto("./");
  // 分组容器带可访问名称，aria-label 不再落在 role=generic 上。
  await expect(page.getByRole("list", { name: "实验统计" })).toHaveCount(1);
  await expect(page.getByRole("group", { name: "快捷筛选" })).toHaveCount(1);
  await expect(page.getByRole("group", { name: "目录视图" })).toHaveCount(1);
  // 标题层级不跳级。
  const levels = await page.evaluate(() =>
    [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].map((heading) =>
      Number(heading.tagName.slice(1)),
    ),
  );
  expect(levels[0]).toBe(1);
  for (let i = 1; i < levels.length; i += 1) {
    expect(levels[i] - levels[i - 1]).toBeLessThanOrEqual(1);
  }
  // 正常渲染不产生实时区域。
  await expect(page.locator('#project-grid [role="status"]')).toHaveCount(0);
  await expect(page.locator("#result-count")).toHaveAttribute("role", "status");
});
test("homepage covers pick the variant that matches the displayed size", async ({
  page,
}) => {
  // 两种主题网格在 1440px 下均为三列，封面约 411px 宽。
  await page.goto("./?view=compact");
  const compact = page.locator("#project-grid .topic-cover img").first();
  await expect(compact).toHaveAttribute("srcset", /240w.*480w.*960w/);
  await expect(compact).toHaveAttribute("sizes", /411px/);
  expect(await compact.evaluate((img) => img.currentSrc)).toMatch(
    /-480\.webp$/,
  );

  await page.goto("./?view=grid");
  const grid = page.locator("#project-grid .topic-cover img").first();
  await expect(grid).toHaveAttribute("sizes", /411px/);
  expect(await grid.evaluate((img) => img.currentSrc)).toMatch(/-480\.webp$/);

  await page.goto("./?group=runs&view=list&track=visual");
  const ledger = page.locator("#project-grid .run-card-screenshot img").first();
  await expect(ledger).toHaveAttribute("sizes", /88px/);
  // 新封面可能是竖图裁切，最小规格为 480w；横图仍从 240w 开始。
  const portrait = (await ledger.getAttribute("srcset")).includes("-cover-");
  await expect(ledger).toHaveAttribute(
    "srcset",
    portrait
      ? /-cover-v1-480\.webp 480w.*-cover-v1-960\.webp 960w/
      : /240w.*480w.*960w/,
  );
  expect(await ledger.evaluate((img) => img.currentSrc)).toMatch(
    portrait ? /-cover-v1-480\.webp$/ : /-240\.webp$/,
  );

  // 主题列表与实验账本是两套槽位：主题列表在桌面上铺到 224px，
  // 声明成账位的 88px 会让浏览器按更窄的宽度选图。
  await page.goto("./?view=list");
  const list = page.locator("#project-grid .topic-cover img").first();
  await expect(list).toHaveAttribute("sizes", /224px/);
  const listWidth = await list.evaluate(
    (img) => img.getBoundingClientRect().width,
  );
  expect(Math.round(listWidth)).toBe(224);
  expect(await list.evaluate((img) => img.currentSrc)).toMatch(/-240\.webp$/);
});
test("homepage covers use registered run screenshots and direct previews", async ({
  page,
}) => {
  await page.goto("./");
  await expect(page.locator("#guides")).not.toHaveAttribute("open");
  await expect(page.locator("#project-grid iframe")).toHaveCount(0);
  const topic = data.topics.find((t) => t.thumbnail);
  await page.locator("#q").fill(topic.title);
  const card = page.locator(".topic-card");
  await expect(card).toHaveCount(1);
  const source = await page.evaluate((topicId) => {
    const run = window.ArchiveTopicBoard.topContenders(
      window.ARCHIVE,
      window.ARCHIVE.topics.find((t) => t.id === topicId),
      3,
    )[0]?.representative;
    return {
      path: `${run.directory}/${run.screenshot}`,
      modelId: run.modelId,
      label: window.ArchiveUI.modelLabel(window.ARCHIVE, run),
    };
  }, topic.id);
  await expect(card.locator(".topic-cover img")).toHaveAttribute(
    "data-original",
    source.path,
  );
  expect(
    await card
      .locator(".topic-cover img")
      .evaluate((img) => img.complete && img.naturalWidth > 0),
  ).toBe(true);
  await expect(card.locator(".topic-cover figcaption")).toContainText(
    source.label,
  );
  await expect(card.locator(".latest-run")).toContainText(
    "封面优先选用当前筛选内默认任务版本的第 1 名",
  );
  const previewHref = await card.locator(".preview-link").getAttribute("href");
  expect(previewHref).toBeTruthy();
  const response = await page.request.get(previewHref);
  expect(response.ok()).toBe(true);
  const otherModel = data.models.find(
    (m) =>
      m.id !== source.modelId &&
      data.runs.some((r) => r.modelId === m.id && r.topicId === topic.id),
  );
  await openHomeControls(page);
  await page.locator("#model").selectOption(otherModel.id);
  const filteredScreenshot = await page.evaluate(
    ({ topicId, modelId }) =>
      window.ARCHIVE.runs
        .filter(
          (run) =>
            run.topicId === topicId &&
            run.modelId === modelId &&
            run.screenshot,
        )
        .sort(window.ArchiveUI.compareRunScores)[0],
    { topicId: topic.id, modelId: otherModel.id },
  );
  if (filteredScreenshot) {
    await expect(card.locator(".topic-cover img")).toHaveAttribute(
      "data-original",
      `${filteredScreenshot.directory}/${filteredScreenshot.screenshot}`,
    );
  } else {
    await expect(card.locator(".topic-cover")).toHaveCount(0);
    await expect(card.locator(".topic-placeholder")).toContainText("暂无截图");
  }
  await page.locator(".nav-more > summary").click();
  await page.locator("nav a[href='#guides']").click();
  await expect(page.locator("#guides")).toHaveAttribute("open", "");
  await expect(page.locator("#guide-search")).toBeVisible();
});

test("homepage sorts by task complexity and shows the highest-rated screenshot for visual topics", async ({
  page,
}) => {
  const activeTopics = data.topics.filter(
    (topic) =>
      topic.testingStatus !== "archived" &&
      data.runs.some((run) => run.topicId === topic.id),
  );
  const latestDate = (topicId) =>
    data.runs
      .filter((run) => run.topicId === topicId)
      .reduce((date, run) => ((run.date || "") > date ? run.date : date), "");
  const sortedTopics = [...activeTopics].sort(
    (a, b) =>
      Number(a.evaluationTrack === "engineering") -
        Number(b.evaluationTrack === "engineering") ||
      (b.complexity?.level || 0) - (a.complexity?.level || 0) ||
      latestDate(b.id).localeCompare(latestDate(a.id)) ||
      a.id.localeCompare(b.id),
  );
  const firstVisualTopic = sortedTopics.find((topic) =>
    data.runs.some(
      (run) => run.topicId === topic.id && run.score.status === "rated",
    ),
  );
  const top = data.runs
    .filter(
      (run) =>
        run.topicId === firstVisualTopic.id && run.score.status === "rated",
    )
    .sort(
      (a, b) =>
        b.score.total - a.score.total ||
        (b.date || "").localeCompare(a.date || "") ||
        a.id.localeCompare(b.id, "en"),
    )[0];
  await page.goto("./");
  const first = page.locator(".topic-card").first();
  await expect(page.locator("#sort")).toHaveValue("complexity");
  await expect(
    first.locator(`h3 a[href="topic.html?id=${sortedTopics[0].id}"]`),
  ).toHaveCount(1);
  const visualCard = page
    .locator(".topic-card:has([data-screenshot-run])")
    .first();
  await expect(visualCard.locator(".topic-cover")).toHaveAttribute(
    "data-screenshot-run",
    top.id,
  );
  await expect(visualCard.locator(".score-chip").first()).toHaveText(
    `本次实验截图评分 ${top.score.total}`,
  );
  await expect(visualCard.locator(".topic-cover img")).toHaveAttribute(
    "data-original",
    `${top.directory}/${top.screenshot}`,
  );
  const href =
    top.preview.kind === "external"
      ? top.preview.externalUrl
      : top.preview.pages?.find((page) => page.id === top.preview.defaultPage)
          ?.href || null;
  if (href) {
    await expect(visualCard.locator(".preview-link")).toHaveAttribute(
      "href",
      href,
    );
  } else {
    await expect(visualCard.locator(".preview-link")).toHaveCount(0);
  }
});

test("recent update cards keep text within their bounds on desktop and mobile", async ({
  page,
}) => {
  await page.goto("./");
  const textOverflows = await page
    .locator("#recent-list a")
    .evaluateAll((links) =>
      links.some((link) => {
        const bounds = link.getBoundingClientRect();
        return [...link.querySelectorAll("span, strong, small, time")].some(
          (element) => element.getBoundingClientRect().right > bounds.right + 1,
        );
      }),
    );
  expect(textOverflows).toBe(false);
  // 两列排布：每条记录不再横跨整个容器，日期紧贴条目右缘。
  const layout = await page.evaluate(() => {
    const list = document.querySelector("#recent-list");
    const items = [...list.querySelectorAll("a")];
    const first = items[0].getBoundingClientRect();
    const time = items[0].querySelector("time").getBoundingClientRect();
    return {
      columns: getComputedStyle(list).gridTemplateColumns.split(" ").length,
      count: items.length,
      itemWidth: Math.round(first.width),
      dateGap: Math.round(first.right - time.right),
    };
  });
  expect(layout.columns).toBe(2);
  expect(layout.count).toBe(5);
  expect(layout.itemWidth).toBeLessThan(700);
  expect(Math.abs(layout.dateGap)).toBeLessThan(24);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    await page.evaluate(
      () =>
        getComputedStyle(
          document.querySelector("#recent-list"),
        ).gridTemplateColumns.split(" ").length,
    ),
  ).toBe(1);
});

test("active topic grouping shows screenshots and engineering reports", async ({
  page,
}) => {
  const activeTopics = data.topics.filter(
    (topic) => topic.testingStatus !== "archived",
  );
  const topics = activeTopics.filter((topic) =>
    data.runs.some((run) => run.topicId === topic.id),
  );
  await page.goto("./?testing=active&sort=complexity&group=topics&view=grid");
  while (await page.locator("#load-more").isVisible())
    await page.locator("#load-more").click();
  await expect(page.locator(".topic-card")).toHaveCount(activeTopics.length);
  for (const topic of topics) {
    const card = page.locator(".topic-card").filter({
      has: page.locator(`h3 a[href="topic.html?id=${topic.id}"]`),
    });
    if (topic.evaluationTrack === "engineering") {
      await expect(card.locator(".topic-cover")).toHaveCount(0);
      await expect(card.locator(".preview-link")).toHaveAttribute(
        "href",
        new RegExp(`^demos/${topic.id}/runs/[^/]+/report\\.html$`),
      );
      continue;
    }
    const expected = await page.evaluate((topicId) => {
      const run = window.ArchiveTopicBoard.topContenders(
        window.ARCHIVE,
        window.ARCHIVE.topics.find((t) => t.id === topicId),
        3,
      )[0]?.representative;
      return run ? `${run.directory}/${run.screenshot}` : null;
    }, topic.id);
    expect(
      expected,
      `Missing registered screenshot for ${topic.id}`,
    ).toBeTruthy();
    await expect(card.locator(".topic-cover img")).toHaveAttribute(
      "data-original",
      expected,
    );
    await card.locator(".topic-cover img").scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        card
          .locator(".topic-cover img")
          .evaluate((img) => img.complete && img.naturalWidth > 0),
      )
      .toBe(true);
  }
});

test("run grouping shows registered screenshots on their own experiment cards", async ({
  page,
}) => {
  // 逐页加载并请求全部缩略图，耗时随目录增长。
  test.slow();
  const expected = data.runs.filter((run) => {
    const topic = data.topics.find((item) => item.id === run.topicId);
    return topic?.testingStatus !== "archived" && run.screenshot;
  });
  await page.goto("./?testing=active&sort=score&group=runs&view=grid");
  while (await page.locator("#load-more").isVisible())
    await page.locator("#load-more").click();
  await expect(page.locator(".run-card-screenshot")).toHaveCount(
    expected.length,
  );
  const urls = await page
    .locator(".run-card-screenshot img")
    .evaluateAll((images) => images.map((image) => image.getAttribute("src")));
  expect(new Set(urls).size).toBe(expected.length);
  const batchSize = 12;
  for (let index = 0; index < urls.length; index += batchSize) {
    await Promise.all(
      urls.slice(index, index + batchSize).map(async (url) => {
        const response = await page.request.get(url);
        const ok = response.ok();
        await response.dispose();
        expect(ok, url).toBe(true);
      }),
    );
  }
});
test("homepage grid and list keep preview controls within a mobile viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./?testing=active&sort=complexity&group=topics&view=grid");
  for (const view of ["grid", "list"]) {
    await openHomeControls(page);
    await page.locator('[data-view="' + view + '"]').click();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const card = page.locator(".topic-card").first();
    await expect(card.locator(".preview-link")).toBeVisible();
    await card.locator(".experiment-info > summary").click();
    await expect(card.locator(".latest-run strong")).not.toBeEmpty();
  }
  await page.reload();
  await expect(page.locator("#project-grid")).toHaveClass(/list/);
  await page.locator("#display-options > summary").click();
  await page.locator('[data-group="runs"]').click();
  await page.locator("#sort").selectOption("title");
  await page.reload();
  await expect(page.locator("#sort")).toHaveValue("title");
  await expect(page.locator("#advanced-filters")).not.toHaveAttribute("open");
});

test("homepage exposes archived topics and keeps its directory compact", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("./");
  await expect(page.locator("#project-grid")).not.toHaveClass(/list/);
  await expect(page.locator('[data-testing="archived"]')).toBeVisible();
  await expect(page.locator("#testing")).toBeHidden();
  const first = page.locator(".topic-card").first();
  await expect(first).toBeVisible();
  expect((await first.boundingBox()).y).toBeLessThan(500);
  await page.locator('[data-testing="archived"]').click();
  while (await page.locator("#load-more").isVisible()) await page.locator("#load-more").click();
  await expect(page.locator(".topic-card")).toHaveCount(
    data.topics.filter((t) => t.testingStatus === "archived").length,
  );
  await expect(
    page.locator('.topic-card h3 a[href="topic.html?id=stock-watching"]'),
  ).toBeVisible();
  await page.reload();
  await expect(page.locator('[data-testing="archived"]')).toHaveAttribute(
    "aria-current",
    "page",
  );
  await page.locator('[data-testing="all"]').click();
  while (await page.locator("#load-more").isVisible()) {
    await page.locator("#load-more").click();
  }
  await expect(page.locator(".topic-card")).toHaveCount(data.topics.length);
  await openHomeControls(page);
  await page.locator('[data-view="grid"]').click();
  await expect(page.locator("#project-grid")).not.toHaveClass(/list/);
  await openHomeControls(page);
  await page.locator('[data-view="list"]').click();
  while (await page.locator("#load-more").isVisible()) {
    await page.locator("#load-more").click();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page
    .locator('.topic-card h3 a[href="topic.html?id=stock-watching"]')
    .click();
  await expect(page).toHaveURL(/topic.html\?id=stock-watching/);
  expect(errors).toEqual([]);
});

async function openHomeControls(page) {
  const toggle = page.locator("#mobile-filter-toggle");
  if (
    (await toggle.isVisible()) &&
    (await toggle.getAttribute("aria-expanded")) === "false"
  )
    await toggle.click();
  if ((await page.locator("#advanced-filters").getAttribute("open")) === null)
    await page.locator("#advanced-filters > summary").click();
  if (
    (await page.locator("#display-options > summary").isVisible()) &&
    (await page.locator("#display-options").getAttribute("open")) === null
  ) {
    await page.locator("#display-options > summary").click();
  }
}

test("gallery prioritizes artwork and reveals metadata and navigation on demand", async ({
  page,
}) => {
  await page.goto("./?testing=active&sort=complexity&group=topics&view=grid");
  const first = page.locator(".topic-card").first();
  const visualCard = page
    .locator(".topic-card:has([data-screenshot-run])")
    .first();
  expect((await first.boundingBox()).y).toBeLessThan(480);
  await expect(page.locator("#provider")).toBeHidden();
  await expect(visualCard.locator(".latest-run")).toBeHidden();
  await expect(visualCard.locator(".topic-cover figcaption")).toBeVisible();
  await expect(visualCard.locator("figcaption")).toContainText("实际截图");
  await visualCard.locator(".experiment-info > summary").click();
  await expect(visualCard.locator(".preview-source")).toContainText("预览来源");
  await page.locator(".nav-more > summary").click();
  await expect(page.locator('nav a[href="#guides"]')).toBeVisible();
  await page.locator(".nav-more > summary").click();
  await page.setViewportSize({ width: 390, height: 844 });
  expect((await first.boundingBox()).y).toBeLessThan(520);
  await expect(page.locator('nav a[href="#guides"]')).toBeHidden();
  await page.locator(".nav-more > summary").click();
  await page.locator('nav a[href="#guides"]').click();
  await expect(page.locator("#guides")).toHaveAttribute("open", "");
  await expect(page.locator(".nav-more")).not.toHaveAttribute("open");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("portrait captures use a derived cover while the full capture stays reachable", async ({
  page,
}) => {
  await page.goto("./");
  const card = page.locator(".topic-card:has(img.cover-image)").first();
  await expect(card).toHaveCount(1);
  const cover = card.locator(".topic-cover img");
  await expect(cover).toHaveAttribute("src", /-cover-v1-\d+\.webp$/);
  await expect(card.locator(".topic-cover figcaption")).toContainText("首屏");
  // 原始长图仍然是封面点击后的目标。
  const original = await cover.getAttribute("data-original");
  expect(original).toMatch(/\.png$/);
  await card.locator(".cover-preview").click();
  await expect(page.locator("#preview-stage img")).toHaveAttribute(
    "src",
    original,
  );
  expect(
    await page
      .locator("#preview-stage img")
      .evaluate((img) => img.naturalHeight),
  ).toBeGreaterThan(1500);
});
test("cover preview keeps screenshot, selected version and direct entry aligned", async ({
  page,
}) => {
  await page.goto("./");
  const card = page.locator(".topic-card:has([data-screenshot-run])").first();
  const id = await card.locator("figure").getAttribute("data-screenshot-run");
  const src = await card.locator("figure img").getAttribute("data-original");
  const href = await card.locator(".preview-link").getAttribute("href");
  await card.locator(".cover-preview").click();
  await expect(page.locator("#preview-dialog")).toBeVisible();
  await expect(page.locator("#preview-version")).toHaveValue(id);
  const effort = await page.evaluate(
    (runId) =>
      window.ArchiveUI.effortLabel(
        window.ARCHIVE.runs.find((run) => run.id === runId).effort,
      ),
    id,
  );
  await expect(page.locator("#preview-caption")).toContainText(effort);
  await expect(page.locator("#preview-stage img")).toHaveAttribute("src", src);
  await expect(page.locator("#preview-open")).toHaveAttribute("href", href);
  await expect(page.locator("iframe")).toHaveCount(0);
  await page.locator('[data-preview-mode="live"]').click();
  await expect(page.locator("#preview-stage iframe")).toHaveAttribute(
    "src",
    href,
  );
  const next = data.runs.find(
    (run) =>
      run.topicId === id.split("--")[0] &&
      run.id !== id &&
      run.screenshot &&
      run.preview.embed,
  );
  await page.locator("#preview-version").selectOption(next.id);
  await expect(page.locator("#preview-stage iframe")).toHaveCount(1);
  await page.locator('[data-preview-mode="image"]').click();
  await expect(page.locator("iframe")).toHaveCount(0);
  await expect(page.locator("#preview-stage img")).toHaveAttribute(
    "src",
    `${next.directory}/${next.screenshot}`,
  );
  await page.locator('[data-preview-mode="live"]').click();
  await page.locator("#preview-close").click();
  await expect(page.locator("#preview-dialog")).not.toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);
  await expect(card.locator(".cover-preview")).toBeFocused();
  await card.locator(".cover-preview").press("Enter");
  await page.keyboard.press("Escape");
  await expect(page.locator("#preview-stage")).toBeEmpty();
});

test("quick controls and preview versions follow filters on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./?model=gpt-6-astra&testing=active");
  await page.locator("#mobile-filter-toggle").click();
  await page.locator("#advanced-filters > summary").click();
  await page.locator("#display-options > summary").click();
  await expect(page.locator('[data-view="list"]')).toBeVisible();
  await page.locator("#preview-only").click();
  await expect(page.locator("#preview-only")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.reload();
  await expect(page.locator("#preview-only")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator(".cover-preview").first().click();
  const ids = await page
    .locator("#preview-version option")
    .evaluateAll((options) => options.map((o) => o.value));
  expect(ids.length).toBeGreaterThan(0);
  expect(
    ids.every(
      (id) => data.runs.find((run) => run.id === id).modelId === "gpt-6-astra",
    ),
  ).toBe(true);
  const bounds = await page.locator("#preview-dialog").boundingBox();
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(390);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(844);
  expect(
    await page
      .locator("#preview-dialog")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await page.locator('[data-preview-mode="live"]').click();
  await expect(page.locator("iframe")).toHaveCount(1);
  await page.locator("#preview-close").click();
  await expect(page.locator("iframe")).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("preview distinguishes missing screenshots, archive records and external entries", async ({
  page,
}) => {
  await page.goto("./?testing=all");
  // Exercise each declared preview state without loading an external service.
  const mutatedId = await page.evaluate(() => {
    const run = window.ARCHIVE.runs.find(
      (r) => r.id === document.querySelector(".cover-preview").dataset.preview,
    );
    run.screenshot = null;
    run.preview = { kind: "none", pages: [], embed: false };
    return run.id;
  });
  await page.locator("#q").fill(" ");
  // 搜索输入有 150ms 防抖，等重渲染后封面换成同主题的另一条实验。
  await expect
    .poll(() =>
      page.locator(".cover-preview").first().getAttribute("data-preview"),
    )
    .not.toBe(mutatedId);
  await page.locator(".cover-preview").first().click();
  const id = await page.locator("#preview-version").inputValue();
  const unavailable = await page.evaluate(
    (current) =>
      window.ARCHIVE.runs.find(
        (r) =>
          r.topicId === current.split("--")[0] && r.preview.kind === "none",
      ).id,
    id,
  );
  await page.locator("#preview-version").selectOption(unavailable);
  await expect(page.locator("#preview-stage")).toContainText("暂无截图");
  await page.locator('[data-preview-mode="live"]').click();
  await expect(page.locator("#preview-stage")).toContainText("暂无在线预览");
  await expect(page.locator("#preview-open")).toBeHidden();
  await expect(page.locator("iframe")).toHaveCount(0);
  await page.evaluate((id) => {
    window.ARCHIVE.runs.find((r) => r.id === id).preview = {
      kind: "external",
      externalUrl: "https://example.com/",
      embed: false,
    };
  }, unavailable);
  await page.locator('[data-preview-mode="image"]').click();
  await page.locator('[data-preview-mode="live"]').click();
  await expect(page.locator("#preview-stage")).toContainText("请独立打开");
  await expect(page.locator("#preview-open")).toHaveAttribute(
    "href",
    "https://example.com/",
  );
  await expect(page.locator("iframe")).toHaveCount(0);
});

test("complexity is the home default across pagination, views and shared sorting", async ({
  page,
}) => {
  await page.goto("./");
  await expect(page.locator("#sort")).toHaveValue("complexity");
  const expected = await page.evaluate(() => {
    const d = window.ARCHIVE,
      U = window.ArchiveUI;
    const runs = U.filterRuns(d, { testing: "active" });
    return d.topics
      .filter((t) => !U.isTopicArchived(t))
      .sort((a, b) => U.compareTopics(a, b, runs, "complexity"))
      .map((t) => t.id);
  });
  const ids = () =>
    page
      .locator(".topic-card h3 a")
      .evaluateAll((links) =>
        links.map((a) => new URL(a.href).searchParams.get("id")),
      );
  expect(await ids()).toEqual(expected.slice(0, 9));
  while (await page.locator("#load-more").isVisible()) await page.locator("#load-more").click();
  expect(await ids()).toEqual(expected);
  await page.goto("./?sort=score&group=topics");
  await expect(page.locator("#sort")).toHaveValue("complexity");
  await expect(page.locator("#sort").locator("xpath=..")).toBeHidden();
  expect(new URL(page.url()).searchParams.get("sort")).toBe("complexity");
  expect(await ids()).toEqual(expected.slice(0, 9));
  await page.locator('[data-group="runs"]').click();
  await expect(page.locator("#sort").locator("xpath=..")).toBeVisible();
  await page.locator("#sort").selectOption("score");
  await expect(page.locator("#sort")).toHaveValue("score");
  await page.locator('[data-group="topics"]').click();
  await expect(page.locator("#sort")).toHaveValue("complexity");
  await expect(page.locator("#sort").locator("xpath=..")).toBeHidden();
  expect(new URL(page.url()).searchParams.get("sort")).toBe("complexity");
  await page.locator('[data-group="runs"]').click();
  await page.locator("#sort").selectOption("recent");
  await page.reload();
  await expect(page.locator("#sort")).toHaveValue("recent");
  await page.locator("#sort").selectOption("complexity");
  await page.locator('[data-group="runs"]').click();
  await expect(
    page
      .locator("#project-grid .pill")
      .filter({ hasText: "复杂度 5/5" })
      .first(),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("legacy latest links return to complexity sorting and card badges stay grouped", async ({
  page,
}) => {
  await page.goto(
    "./index.html?testing=active&sort=latest&group=topics&view=grid",
  );
  await expect(page.locator("#sort")).toHaveValue("complexity");
  const firstIds = await page
    .locator(".topic-card h3 a")
    .evaluateAll((links) =>
      links.slice(0, 2).map((a) => new URL(a.href).searchParams.get("id")),
    );
  const topTopics = await page.evaluate(() => {
    const d = window.ARCHIVE,
      U = window.ArchiveUI,
      runs = U.filterRuns(d, { testing: "active" });
    return d.topics
      .filter((topic) => !U.isTopicArchived(topic))
      .sort((a, b) => U.compareTopics(a, b, runs, "complexity"))
      .slice(0, 2)
      .map((topic) => topic.id)
      .sort();
  });
  expect(firstIds.sort()).toEqual(topTopics);
  expect(new URL(page.url()).searchParams.get("sort")).toBe("complexity");
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 960 });
    if (width === 390) await page.locator("#display-options > summary").click();
    for (const group of ["topics", "runs"]) {
      await page.locator('[data-group="' + group + '"]').click();
      await page.locator("#q").fill("自主设计版");
      if (group === "runs") {
        expect(
          await page.locator(".card-badges .execution-mode-chip").count(),
        ).toBeGreaterThan(0);
      } else {
        const level = page.locator(".topic-card .complexity-chip").first();
        await expect(level).toBeVisible();
        await expect(level).toHaveText(/^L[1-5]$/);
        await expect(level).toHaveAttribute("title", /复杂度/);
      }
      const aligned = await page
        .locator("#project-grid .card-top")
        .evaluateAll((rows) =>
          rows.every((row) => {
            const box = row.getBoundingClientRect(),
              tags = [...row.querySelectorAll(".card-badges > span")];
            return tags.every((tag) => {
              const r = tag.getBoundingClientRect();
              return (
                r.left >= box.left - 1 &&
                r.right <= box.right + 1 &&
                r.top >= box.top - 1 &&
                r.bottom <= box.bottom + 1
              );
            });
          }),
        );
      expect(aligned).toBe(true);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
  }
});
test("home distinguishes cumulative counts and selects the displayed screenshot experiment", async ({
  page,
}) => {
  await page.goto("./");
  await expect(page.locator(".overview-heading")).toHaveText("全站累计");
  await expect(page.locator("#stats > div")).toHaveCount(4);
  await expect(page.locator("#guide-count")).toContainText(
    `${data.guides.length} 个技术主题`,
  );
  const card = page.locator(".topic-card:has([data-screenshot-run])").first();
  await expect(card.locator("figcaption")).not.toContainText("评分");
  await expect(card.locator(".card-badges .score-chip")).toHaveCount(1);
  await expect(card.locator(".topic-metrics")).toContainText("条实验");
  const id = await card
    .locator(".topic-cover")
    .getAttribute("data-screenshot-run");
  await expect(card.locator("[data-compare]")).toHaveAttribute(
    "data-compare",
    id,
  );
  await card.locator("[data-compare]").click();
  await expect(page.locator("#compare-tray")).toContainText("1/4");
  await expect(card.locator("[data-compare]")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("dual-track homepage separates visual gallery and engineering benchmark cards with blueprint telemetry", async ({
  page,
}) => {
  await page.goto("./");
  await expect(
    page.locator('[data-track-section="engineering"]'),
  ).toBeVisible();
  await expect(
    page.locator(".topic-card").first().locator(".topic-cover img"),
  ).toBeVisible();
  await page.goto("./?testing=archived&track=engineering");
  const engCards = page.locator(".engineering-track-grid .engineering-card");
  expect(await engCards.count()).toBeGreaterThan(0);
  await expect(engCards.first().locator(".topic-placeholder")).toHaveCount(0);
  await expect(
    engCards.first().locator(".eng-case-strip .eng-cell").first(),
  ).toBeVisible();
  await engCards.first().locator(".eng-panel-foot").click();
  await expect(page.locator("#preview-dialog")).toBeVisible();
  await expect(page.locator("#preview-stage iframe")).toHaveCount(1);
  await page.locator("#preview-close").click();
  await page.goto("./");
  await page.locator('[data-track="engineering"]').click();
  await expect(page.locator('[data-track="engineering"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator(".topic-cover")).toHaveCount(0);
  await page.reload();
  await expect(page.locator('[data-track="engineering"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.goto("topic.html?id=scheduler-debug-refactor&view=list");
  await expect(page.locator(".topic-engineering-tile").first()).toBeVisible();
  await expect(page.locator(".topic-run-art .missing-record")).toHaveCount(0);
});

test("home Top 3 links match the default board and open the selected attempt", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto("./");
  const card = page.locator('.topic-card[data-item="voxel-construction-site"]');
  const rows = card.locator(".top-contender");
  await expect(rows).toHaveCount(3);
  const ids = await rows.evaluateAll((links) =>
    links.map((link) => link.hash.slice(5)),
  );
  expect(new Set(ids).size).toBe(3);
  await expect(card.locator("figure[data-screenshot-run]")).toHaveAttribute(
    "data-screenshot-run",
    ids[0],
  );
  await expect(card.locator("[data-compare]")).toHaveAttribute(
    "data-compare",
    ids[0],
  );
  expect(
    (await page.locator(".topic-card").first().boundingBox()).y,
  ).toBeLessThan(420);
  await rows.nth(1).click();
  await expect(page.locator("#model-drawer #run-" + ids[1])).toHaveClass(
    /highlight/,
  );
  const actual = await page
    .locator(".board-row")
    .evaluateAll((rows) => rows.slice(0, 3).map((row) => row.dataset.runCard));
  expect(actual).toEqual(ids);
});

test("backend tasks without submissions expose prompts and separate reference code", async ({
  page,
}) => {
  const ids = ["payment-relay", "resumable-upload"];
  if (data.runs.some((r) => ids.includes(r.topicId))) {
    const fixture = structuredClone(data);
    fixture.runs = fixture.runs.filter((r) => !ids.includes(r.topicId));
    await page.route("**/assets/generated/catalog.js", (route) =>
      route.fulfill({
        contentType: "text/javascript",
        body: "window.ARCHIVE=" + JSON.stringify(fixture) + ";",
      }),
    );
  }
  await page.goto("./?track=engineering");
  for (const id of ids) {
    const card = page.locator(`[data-item="${id}"]`);
    await expect(card).toBeVisible();
    const reference = await card.getByRole("link", { name: /参考实现/ }).getAttribute("href");
    expect(reference).toBe(`demos/${id}/reference/server.mjs`);
    const response = await page.request.get(reference);
    expect(response.ok()).toBe(true);
    await card.getByRole("link", { name: /阅读题目/ }).click();
    await expect(page.locator("#topic-prompts pre")).toContainText("node server.mjs");
    await expect(page.locator("#topic-prompts a[href*='reference/']")).toHaveAttribute("href", reference);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.goBack();
  }
});
