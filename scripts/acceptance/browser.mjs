import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import sharp from "sharp";

// A profile describes visible controls only. It cannot supply expected answers.
const controls = {
  "circuit-lab": {
    series: 'button:has-text("串联")',
    parallel: 'button:has-text("并联")',
    resistor: 'tr[data-comp]:has-text("R1"),#board g.part:has-text("R1")',
    resistance: "input[type=number]:visible",
    switch: 'tr[data-comp]:has-text("S1"),#board g.part:has-text("S1")',
    toggle: "[data-act=toggle]",
    rows: "tbody tr",
    currentCell: "td:nth-child(3)",
  },
  "fantasy-map-generator": {
    canvas: "canvas:visible",
    seed: "#seed",
    generate: "#generate",
    raise: 'button:has-text("升高")',
    export: "#save,#export",
  },
  "fluid-simulation": {
    canvas: "canvas:visible",
    pause: "#pause",
    clear: "#clear",
    export: "#shot,#capture",
  },
};
export const browserTopics = Object.keys(controls);
async function png(page, button) {
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 20000 }),
    button.click({ timeout: 15000 }),
  ]);
  const file = await download.path();
  const { data, info } = await sharp(file)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.equal((await sharp(file).metadata()).format, "png");
  assert.ok(info.width > 1 && info.height > 1);
  assert.ok(
    (await sharp(file).stats()).channels.slice(0, 3).some((c) => c.stdev > 1),
    "blank PNG",
  );
  return {
    width: info.width,
    height: info.height,
    digest: createHash("sha256").update(data).digest("hex"),
  };
}
async function drag(page, canvas) {
  await canvas.scrollIntoViewIfNeeded();
  const b = await canvas.boundingBox();
  assert.ok(b?.width > 10 && b.height > 10, "no visible drawing surface");
  const y = b.y + b.height * 0.52;
  await page.mouse.move(b.x + b.width * 0.36, y);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.65, y + 10, { steps: 12 });
  await page.mouse.up();
  await page.mouse.move(2, 2);
}
async function current(ui, component, expected) {
  const row = ui.rows.filter({ hasText: component });
  const value = await row.locator(ui.currentCell).innerText();
  const m = value.trim().match(/^([+-]?\d+(?:\.\d+)?)\s*(mA|A)?$/);
  assert.ok(m, "unrecognized current " + value);
  const amps = Math.abs(Number(m[1])) / (m[2] === "mA" ? 1000 : 1);
  assert.ok(
    Math.abs(amps - expected) < 0.0005,
    component + " expected " + expected + " A, saw " + value,
  );
  return amps;
}
const circuit = {
  parallel: async ({ ui }) => {
    await ui.parallel.click();
    return {
      total: await current(ui, /[EV]1/, 0.18),
      first: await current(ui, /R1/, 0.12),
      second: await current(ui, /R2/, 0.06),
    };
  },
  "edit-series": async ({ ui }) => {
    await ui.series.click();
    const before = await current(ui, /R1/, 0.04);
    await ui.resistor.click();
    await ui.resistance.fill("400");
    await ui.resistance.press("Tab");
    return { before, after: await current(ui, /R2/, 0.02) };
  },
  "switch-open": async ({ ui }) => {
    await ui.series.click();
    await current(ui, /R1/, 0.04);
    await ui.switch.click();
    if (await ui.toggle.isVisible()) await ui.toggle.click();
    return { open: await current(ui, /R1/, 0) };
  },
};
async function generate(page, ui, seed) {
  await ui.seed.fill(seed);
  await ui.generate.click();
  await page.waitForTimeout(350);
  return png(page, ui.export);
}
const map = {
  "seed-aba": async ({ page, ui }) => {
    const a = await generate(page, ui, "1732"),
      b = await generate(page, ui, "9381"),
      again = await generate(page, ui, "1732");
    assert.notEqual(
      a.digest,
      b.digest,
      "changing seed did not change the exported map",
    );
    assert.deepEqual(a, again, "same seed did not reproduce the exported map");
    return { a, b, again };
  },
  "brush-export": async ({ page, ui }) => {
    const before = await generate(page, ui, "1732");
    await ui.raise.click();
    await drag(page, ui.canvas);
    await page.waitForTimeout(400);
    const after = await png(page, ui.export);
    assert.notEqual(
      before.digest,
      after.digest,
      "brush did not affect exported map",
    );
    return { before, after };
  },
};
async function sample(canvas) {
  const bytes = await canvas.screenshot({ timeout: 6000 });
  return sharp(bytes).resize(128, 96).removeAlpha().raw().toBuffer();
}
function delta(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length;
}
async function waitForDelta(page, canvas, baseline, accept) {
  const deadline = Date.now() + 5500;
  let value;
  do {
    await page.waitForTimeout(200);
    value = delta(baseline, await sample(canvas));
    if (accept(value)) break;
  } while (Date.now() < deadline);
  return value;
}
const fluid = {
  "inject-clear": async ({ page, ui }) => {
    // Dismiss first-use overlays before sampling the cleared canvas.
    await ui.canvas.click();
    await ui.clear.click();
    await page.waitForTimeout(250);
    const empty = await sample(ui.canvas);
    await drag(page, ui.canvas);
    const injection = await waitForDelta(
      page,
      ui.canvas,
      empty,
      (v) => v > 0.1,
    );
    assert.ok(injection > 0.1, "drag produced no measurable dye: " + injection);
    await ui.clear.click();
    await page.waitForTimeout(250);
    const cleared = await waitForDelta(
      page,
      ui.canvas,
      empty,
      (v) => v < injection * 0.2,
    );
    assert.ok(cleared < injection * 0.2, "clear left residual dye: " + cleared);
    return { injection, cleared };
  },
  "pause-resume": async ({ page, ui }) => {
    await drag(page, ui.canvas);
    await ui.pause.click();
    await page.waitForTimeout(300);
    const a = await sample(ui.canvas);
    await page.waitForTimeout(400);
    const b = await sample(ui.canvas),
      paused = delta(a, b);
    assert.ok(paused < 0.05, "image changed while paused: " + paused);
    await ui.pause.click();
    await page.waitForTimeout(500);
    const resumed = await waitForDelta(page, ui.canvas, b, (v) => v > 0.1);
    assert.ok(resumed > 0.1, "no visible evolution on resume: " + resumed);
    return { paused, resumed };
  },
  png: async ({ page, ui }) => {
    await drag(page, ui.canvas);
    return png(page, ui.export);
  },
};
const checks = {
  "circuit-lab": circuit,
  "fantasy-map-generator": map,
  "fluid-simulation": fluid,
};
export async function browserChecks(topic, file, profile = {}) {
  const selectors = { ...controls[topic], ...profile };
  for (const [key, value] of Object.entries(profile)) {
    assert.ok(
      Object.hasOwn(controls[topic], key) && typeof value === "string" && value,
      "unknown or invalid control: " + key,
    );
  }
  const browser = await chromium.launch({
    args: [
      "--enable-unsafe-swiftshader",
      "--use-angle=swiftshader",
      "--disable-gpu-watchdog",
    ],
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
      : {}),
  });
  const results = [];
  try {
    const tests = {
      ...checks[topic],
      "mobile-390": async ({ page, ui }) => {
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        assert.ok(overflow <= 0, "mobile overflow: " + overflow);
        if (topic === "circuit-lab") {
          await ui.parallel.tap();
          await current(ui, /R1/, 0.12);
        } else if (topic === "fantasy-map-generator") {
          await ui.seed.fill("175");
          await ui.generate.tap();
          await ui.canvas.waitFor({ state: "visible" });
        } else {
          await ui.pause.tap();
          await ui.clear.tap();
          await ui.canvas.waitFor({ state: "visible" });
        }
        return { overflow };
      },
    };
    for (const [id, test] of Object.entries(tests)) {
      const mobile = id === "mobile-390";
      const page = await browser.newPage({
        viewport: mobile
          ? { width: 390, height: 844 }
          : { width: 1440, height: 900 },
        hasTouch: mobile,
        deviceScaleFactor: 1,
        serviceWorkers: "block",
      });
      page.setDefaultTimeout(8000);
      const errors = [];
      page.on("console", (message) => {
        if (/CONTEXT_LOST_WEBGL|WebGL context lost/i.test(message.text()))
          errors.push(message.text());
      });
      page.on("pageerror", (err) => errors.push(err.message));
      await page.route("**/*", (route) => {
        const url = new URL(route.request().url());
        return url.protocol === "file:" &&
          !url.pathname.endsWith("/analytics.js")
          ? route.continue()
          : route.abort();
      });
      const start = Date.now();
      let result;
      try {
        await page.goto(pathToFileURL(file).href, { timeout: 12000 });
        const ui = Object.fromEntries(
          Object.entries(selectors).map(([key, value]) => [
            key,
            key === "currentCell" ? value : page.locator(value),
          ]),
        );
        const observations = await test({ page, ui });
        if (errors.length) throw Error(errors.join("\n"));
        result = { status: "passed", observations };
      } catch (err) {
        result = {
          status:
            !errors.length && err.code === "ERR_ASSERTION" ? "failed" : "error",
          message: err.message.slice(0, 1200),
          errors,
        };
      } finally {
        await page.close();
      }
      results.push({ id, ...result, durationMs: Date.now() - start });
    }
    return {
      cases: results,
      browser: browser.version(),
      renderer: "SwiftShader",
      selectors,
    };
  } finally {
    await browser.close();
  }
}
