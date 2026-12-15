import { test, expect } from "@playwright/test";

// 计算样式钉子：样式表收敛后，页面渲染结果必须保持不变。
// 改动这些值等于改了页面外观，需要连带更新本文件并在提交信息里说明。
const PAGES = {
  home: "index.html?testing=all",
  topic: "topic.html?id=bluebook&view=list",
  topicGallery: "topic.html?id=voxel-construction-site&view=gallery",
  newBackend: "index.html?track=engineering",
  engineeringHistory: "topic.html?id=scheduler-debug-refactor",
  topicBoard: "topic.html?id=bluebook",
  topicDrawer: "topic.html?id=bluebook&model=claude-opus-5-5",
  model: "model.html?id=minimax-m3-1-flash",
  matrix: "matrix.html",
  library: "library.html",
  captures: "screenshots.html?run=circuit-lab--claude-opus-5-5-max-r01",
  snapshot:
    "compare.html?group=circuit-lab/v1&left=circuit-lab--claude-opus-5-5-max-r01&right=circuit-lab--gpt-6-1-sol-max-r01&tab=snapshot",
  compare:
    "compare.html?group=circuit-lab/v1&left=circuit-lab--claude-opus-5-5-max-r01&right=circuit-lab--gpt-6-1-sol-max-r01",
};

const BASELINE = {
  "newBackend@1440": { ".eng-subnote": { "font-size":"12px" } },
  "newBackend@390": { ".eng-subnote": { "font-size":"12px" } },
  "engineeringHistory@1440": { ".board-warning": { "font-size": "12px", padding:"3px 6px" } },
  "engineeringHistory@390": { ".board-warning": { "font-size": "12px", padding:"3px 6px" } },
  "home@1440": {
    "#open-recommendations": { padding: "0px 14px", "min-height": "36px" },
    ".hero h1": {
      "font-size": "36px",
      "line-height": "45px",
      "letter-spacing": "-0.72px",
    },
    ".stats strong": {
      "font-size": "28px",
      "font-weight": "650",
      "font-variant-numeric": "tabular-nums",
    },
    ".stats span": {
      "font-size": "12px",
    },
    ".section-title": {
      "align-items": "center",
      "justify-content": "space-between",
      gap: "12px",
      "margin-bottom": "20px",
    },
    ".section-title h2": {
      "font-size": "22px",
      margin: "0px",
    },
    ".primary-filters": {
      "grid-template-columns": "839px 140px 185px",
      padding: "0px 96px 0px 0px",
      gap: "10px",
    },
    ".secondary-filters": {
      "grid-template-columns":
        "246.391px 246.406px 246.391px 246.406px 246.391px",
      padding: "16px 0px 0px",
      gap: "12px",
    },
    ".filters": {
      padding: "0px 96px 0px 0px",
      gap: "10px",
    },
    ".card": {
      padding: "0px",
    },
    ".about": {
      padding: "26px 30px",
    },
    ".recent-list": {
      "grid-template-columns": "624px 624px",
      gap: "normal 32px",
    },
    ".recent-list a": {
      "grid-template-areas": '"topic date" "meta date"',
      gap: "2px 16px",
    },
    "nav a": { "font-size": "13px", padding: "0px" },
  },
  "home@390": {
    "#open-recommendations": { padding: "0px 14px", "min-height": "36px" },
    ".hero h1": {
      "font-size": "28px",
      "line-height": "35px",
      "letter-spacing": "-0.56px",
    },
    ".stats strong": {
      "font-size": "22px",
      "font-weight": "650",
      "font-variant-numeric": "tabular-nums",
    },
    ".stats span": {
      "font-size": "12px",
    },
    ".section-title": {
      "align-items": "flex-start",
      "justify-content": "space-between",
      gap: "12px",
      "margin-bottom": "20px",
    },
    ".section-title h2": {
      "font-size": "22px",
      margin: "0px",
    },
    ".primary-filters": {
      "grid-template-columns": "175px 175px",
      padding: "0px",
      gap: "8px",
    },
    ".secondary-filters": {
      "grid-template-columns": "repeat(2, minmax(0px, 1fr))",
      padding: "16px 0px 0px",
      gap: "12px",
    },
    ".filters": {
      padding: "0px",
      gap: "8px",
    },
    ".card": {
      padding: "0px",
    },
    ".about": {
      padding: "20px",
    },
    ".recent-list": {
      "grid-template-columns": "358px",
      gap: "normal 32px",
    },
    ".recent-list a": {
      "grid-template-areas": '"topic date" "meta date"',
      gap: "2px 12px",
    },
    "nav a": { "font-size": "13px", padding: "0px" },
  },
  "topic@1440": {
    ".topic-toolbar": { gap: "12px", height: "52px", top: "56px" },
    ".topic-filters": {
      gap: "10px",
      padding: "12px 0px",
    },
    ".topic-runs-table": {
      "table-layout": "fixed",
      "min-width": "0px",
      "font-size": "13px",
    },
    ".topic-run-duration": {
      "font-variant-numeric": "tabular-nums",
    },
    ".topic-run-input": {
      "font-size": "12px",
    },
    ".topic-run-row": {
      gap: "normal",
      padding: "0px",
    },
    ".page-heading h1": { "-webkit-line-clamp": "2" },
  },
  "topic@390": {
    ".topic-toolbar": { gap: "6px", height: "52px", top: "56px" },
    ".topic-filters": {
      gap: "6px",
      padding: "12px 0px",
    },
    ".topic-runs-table": {
      "table-layout": "fixed",
      "min-width": "0px",
      "font-size": "13px",
    },
    ".topic-run-duration": {
      "font-variant-numeric": "tabular-nums",
    },
    ".topic-run-input": {
      "font-size": "12px",
    },
    ".topic-run-row": {
      gap: "8px",
      padding: "12px",
    },
    ".page-heading h1": { "-webkit-line-clamp": "2" },
  },
  "compare@1440": {
    ".compare-controls": {
      "justify-content": "center",
      gap: "9px",
      padding: "0px",
      "align-items": "center",
    },
    ".compare-controls .segments": {
      padding: "2px",
      "border-radius": "10px",
      gap: "2px",
    },
    ".compare-controls .segments button": {
      padding: "5px 9px",
      "font-size": "12px",
    },
    ".panel-header": {
      padding: "6px 8px",
      gap: "6px",
    },
    ".workspace-bar": {
      padding: "2px",
      gap: "8px 20px",
    },
    ".compare-grid": {
      gap: "8px",
      "grid-template-columns": "708px 708px",
    },
  },
  "compare@390": {
    ".compare-controls": {
      "justify-content": "center",
      gap: "4px 8px",
      padding: "0px",
      "align-items": "center",
    },
    ".compare-controls .segments": {
      padding: "2px",
      "border-radius": "10px",
      gap: "2px",
    },
    ".compare-controls .segments button": {
      padding: "5px 7px",
      "font-size": "13px",
    },
    ".panel-header": {
      padding: "10px",
      gap: "8px",
    },
    ".workspace-bar": {
      padding: "0px 0px 6px",
      gap: "8px",
    },
    ".compare-grid": {
      gap: "8px",
      "grid-template-columns": "380px",
    },
  },
};

BASELINE["compare@1440"]["#pick-models"] = {
  "background-color": "rgb(255, 255, 255)",
};
BASELINE["compare@390"]["#pick-models"] = {
  "background-color": "rgb(255, 255, 255)",
};
BASELINE["compare@390"][".panel-identity"] = {
  position: "static",
  "font-size": "14px",
};
BASELINE["topic@390"][".run-context > summary"] = { "min-height": "44px" };

for (const width of [1440, 390]) {
  BASELINE["home@" + width][".site-header"] = {
    height: "56px",
    "background-color": "rgb(255, 255, 255)",
  };
  BASELINE["home@" + width].body = {
    "background-color": "rgb(246, 246, 243)",
    color: "rgb(21, 23, 28)",
  };
  BASELINE["home@" + width][".cover-live button"] = {
    "min-height": width === 1440 ? "36px" : "44px",
    "background-color": "rgb(67, 56, 202)",
  };
  BASELINE[`home@${width}`][".card-actions .preview-link"] = {
    "background-color": "rgb(238, 240, 255)",
    color: "rgb(67, 56, 202)",
    "font-weight": "600",
  };
  BASELINE["compare@" + width][".model-choice .provider-dot"] = {
    width: "8px",
    height: "8px",
  };
  BASELINE["compare@" + width][".model-choice .score-chip"] = {
    "font-size": "12px",
    "font-weight": "650",
  };
  BASELINE["home@" + width][".top-contender"] = { height: "32px" };
  BASELINE["home@" + width][".topic-card"] = { "border-radius": "14px" };
  BASELINE[`compare@${width}`]["#live-next"] = {
    "min-height": width === 1440 ? "32px" : "44px",
    "background-color": "rgb(67, 56, 202)",
  };
  BASELINE[`library@${width}`] = { "#update-kind": { "min-height": "44px" } };
  BASELINE[`compare@${width}`]["#save-comparison"] = {
    "min-height": width === 1440 ? "32px" : "44px",
  };
  BASELINE[`home@${width}`][".continue-browsing"] = {
    padding: "8px 0px",
    "font-size": "13px",
  };
  BASELINE[`model@${width}`] = {
    ".model-topic": { padding: "12px 16px", "border-radius": "12px" },
    "#overview-model": { "min-height": "44px" },
  };
  BASELINE[`matrix@${width}`] = {
    ".cross-controls": { padding: "14px 16px", "border-radius": "12px" },
    ".cross-pickers": {
      display: "grid",
    },
    ".cross-summary": {
      display: "grid",
    },
  };
  BASELINE[`topic@${width}`][".score-split"] = {
    display: "block",
    "font-size": "12px",
  };
  BASELINE[`topic@${width}`][".topic-art-preview"] = {
    "min-height": "44px",
    position: "relative",
  };
  BASELINE[`topic@${width}`][".topic-live-badge"] = {
    "font-size": width === 1440 ? "11px" : "10px",
    "background-color": "rgb(67, 56, 202)",
    color: "rgb(255, 255, 255)",
  };
  BASELINE[`topic@${width}`][".topic-preview-link"] = {
    "background-color": "rgb(238, 240, 255)",
    color: "rgb(67, 56, 202)",
    "font-weight": "600",
  };

  BASELINE[`topicBoard@${width}`] = {
    ".topic-toolbar": { position: "sticky", top: "56px", height: "52px" },
    ".board-table thead th": { "font-size": "12px", height: "36px" },
    ".board-rank": { width: "28px", height: "28px" },
    ".board-thumb img": {
      width: width === 1440 ? "120px" : "96px",
      height: width === 1440 ? "75px" : "60px",
    },
    ".effort-cell": { width: "40px", height: "32px", "border-radius": "6px" },
    ".score-bar": { width: "120px", height: "8px" },
    ".tray": {
      "background-color": "rgb(21, 23, 28)",
      "border-top-left-radius": "14px",
    },
  };
  BASELINE[`topicDrawer@${width}`] = {
    "#model-drawer":
      width === 1440 ? { width: "560px" } : { height: "776.469px" },
  };
  BASELINE[`topicGallery@${width}`] = {
    ".topic-gallery-grid": { display: "grid", gap: "16px" },
    ".gallery-preview-btn": {
      "background-color": "rgb(67, 56, 202)",
      color: "rgb(255, 255, 255)",
      "font-weight": "600",
    },
    ".providers": { display: "flex" },
  };
  BASELINE[`topic@${width}`][".topic-capture-link"] = {
    "min-height": width === 1440 ? "0px" : "44px",
    position: "static",
    color: "rgb(102, 108, 119)",
  };
  BASELINE[`captures@${width}`] = {
    ".captures-heading h1": { "font-size": width === 1440 ? "28px" : "22px" },
    ".captures-controls select": { "min-height": "44px" },
    ".captures-stage": {
      "overflow-x": "auto",
      "max-height": width === 1440 ? "702px" : "630px",
    },
  };
  BASELINE[`snapshot@${width}`] = {
    ".difference-summary": { padding: "16px", "margin-bottom": "16px" },
    ".snapshot-controls": { display: "flex", padding: "8px" },
    ".snapshot-controls select": { "min-height": "44px" },
  };
  BASELINE[`home@${width}`][".score-chip"] = {
    "font-size": "12px",
    "background-color": "rgb(246, 246, 243)",
    color: "rgb(21, 23, 28)",
  };
  BASELINE[`compare@${width}`]["#relation"] = {
    color: "rgb(138, 90, 0)",
    "background-color": "rgb(255, 244, 219)",
  };
}

// 新增排序说明继承结果区字号，不能压缩成难读的辅助标签。
BASELINE["home@1440"]["#sort-context"] = { "font-size": "13px" };
BASELINE["home@390"]["#display-options > summary"] = {
  display: "flex",
  "min-height": "44px",
};
BASELINE["home@390"][".compact-hero"] = { padding: "8px 0px" };
BASELINE["topic@1440"][".topic-run-model"] = { "font-size": "14px" };
BASELINE["topic@390"][".topic-run-model"] = { "font-size": "15px" };
// 实验日期独立成列，手机在模型信息下方始终显示，不需要展开执行条件。
BASELINE["topic@1440"][".topic-run-date"] = {
  display: "table-cell",
  "font-size": "12px",
  "white-space": "nowrap",
  "font-variant-numeric": "tabular-nums",
};
BASELINE["topic@390"][".topic-run-date"] = {
  display: "block",
  "font-size": "12px",
  "grid-column-start": "2",
  "grid-row-start": "1",
  "align-self": "end",
};
BASELINE["topic@390"][".topic-run-model"]["padding-bottom"] = "22px";
BASELINE["topic@390"][".topic-run-score .score-details > summary"] = {
  "min-height": "44px",
};
// v3 的逐项评分与证据入口保持阅读字号，手机点击区至少 44px。
for (const width of [1440, 390]) {
  BASELINE[`topic@${width}`][".score-check-list"] = {
    display: "grid",
    gap: "6px",
  };
  BASELINE[`topic@${width}`][".score-review-group h4"] = {
    "font-size": "13px",
  };
  BASELINE[`topic@${width}`][".score-frame-link"] = { "min-height": "44px" };
}
BASELINE["home@390"][".topic-metrics"] = { "min-height": "44px" };
BASELINE["home@390"][".experiment-info > summary"] = { "min-height": "44px" };
BASELINE["home@390"][".quick-filters button"] = {
  "min-height": "44px",
  "font-size": "12px",
};
BASELINE["topic@390"][".topic-run-facts"] = { "grid-row-start": "4" };
BASELINE["compare@390"][".compare-switcher"] = {
  position: "sticky",
  top: "56px",
};
BASELINE["compare@390"][".panel-header"]["grid-template-columns"] = "358px";

for (const [width, sizes] of [
  [1440, "desktop"],
  [390, "mobile"],
]) {
  test(`${sizes} computed styles stay pinned for every page`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const [name, url] of Object.entries(PAGES)) {
      if (name === "topicDrawer" && width === 390)
        await page.setViewportSize({ width, height: 844 });
      await page.goto(url, { waitUntil: "load" });
      await page.waitForTimeout(600);
      if (name === "home") {
        const img = page.locator(".topic-cover img").first();
        await expect(img).toHaveAttribute("sizes", /411px$/);
        const box = await img.boundingBox();
        expect(Math.round(box.width)).toBe(width === 390 ? 356 : 411);
        expect(box.width / box.height).toBeCloseTo(1.6, 1);
      }
      if (name === "topicBoard") {
        const img = page.locator(".board-thumb img").first();
        await expect(img).toHaveAttribute(
          "sizes",
          "(max-width: 699px) 96px, 120px",
        );
        await page.locator(".board-row [data-compare]").first().click();
      }
      if (name === "topicGallery") {
        const img = page.locator(".gallery-media img").first();
        await expect(img).toHaveAttribute(
          "sizes",
          "(max-width: 700px) calc(100vw - 32px), (max-width: 1000px) calc(50vw - 28px), (max-width: 1280px) calc(33vw - 24px), 296px",
        );
        expect(
          Math.abs(
            (await img.boundingBox()).width - (width === 390 ? 358 : 296),
          ),
        ).toBeLessThanOrEqual(2);
      }
      const expected = BASELINE[`${name}@${width}`];
      expect(expected, `missing baseline for ${name}@${width}`).toBeTruthy();
      const selectors = Object.fromEntries(
        Object.entries(expected).map(([selector, values]) => [
          selector,
          Object.keys(values),
        ]),
      );
      const actual = await page.evaluate((selectors) => {
        const result = {};
        for (const [selector, properties] of Object.entries(selectors)) {
          const element = document.querySelector(selector);
          if (!element) {
            result[selector] = null;
            continue;
          }
          const style = getComputedStyle(element);
          const values = {};
          for (const property of properties)
            values[property] = style.getPropertyValue(property);
          result[selector] = values;
        }
        return result;
      }, selectors);
      expect(actual, `${name}@${width} computed styles changed`).toEqual(
        expected,
      );
      if (name === "topicDrawer")
        await page.setViewportSize({ width, height: 900 });
      if (name === "topic" && width === 1440) {
        await page
          .locator(".topic-run-score .score-details > summary")
          .first()
          .click();
        const opened = await page
          .locator(".topic-runs-table")
          .first()
          .evaluate((table) => ({
            layout: getComputedStyle(table).tableLayout,
            scoreColumn: getComputedStyle(
              table.querySelector("thead th:nth-child(4)"),
            ).width,
            tableWidth: table.getBoundingClientRect().width,
          }));
        expect(opened.layout).toBe("fixed");
        expect(parseFloat(opened.scoreColumn) / opened.tableWidth).toBeCloseTo(
          0.42,
          2,
        );
      }
    }
  });
}
