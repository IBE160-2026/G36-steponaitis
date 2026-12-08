import { randomUUID } from "node:crypto";

import { expect, type Locator, type Page, test } from "./support/test";

import {
  DEFAULT_FAST_RGB,
  DEFAULT_SLOW,
  DEFAULT_SLOW_RGB,
  expectSlowBin,
  printOffenders,
  rootSlow,
  TEAL,
  TEAL_RGB,
} from "./support/colours";
import { getJson, planVersion, postCommand } from "./support/plan-api";
import { createSamplePlan } from "./support/sample-plan";

// UJ-4 (FR-42, SM-7, Story 11.2): a Key colour kept in this browser. Slow-moving in the Teal
// preset is stored in `swp:colours` before the first load; the boot script in <head> sets it
// on <html> before first paint, and every wall, the Key swatch, the mini-walls and the crops draw
// slow bins in it, also after a reload. The ▼ glyph does not change, the plan version does not
// change, nothing about colours reaches the server, the print view has no trace of it, and an
// invalid stored value falls back to the default. Story 11.3 (second test) changes the colour from
// the Key's colour popover, where only the eight presets can be chosen: no colour picker and no
// colour code.

type WallMove = { recommendation_id: string | null; status: string };

/** The slow bins of the recommendation detail's crops: every one in `fill`, fast ones unchanged. */
async function expectCropSlowBins(main: Locator, fill: string, hex: string) {
  const crops = main.getByRole("region", { name: "Selected recommendation" }).locator("[data-crops]");
  await expect(crops.locator("[data-bin]").first()).toBeVisible();
  const drawn = await crops.evaluate((element) => ({
    token: getComputedStyle(element).getPropertyValue("--color-class-slow").trim(),
    bins: [...element.querySelectorAll("[data-bin]")].map((bin) => ({
      movementClass: bin.getAttribute("data-bin"),
      fill: getComputedStyle(bin.querySelector(":scope > rect")!).fill,
    })),
  }));
  expect(drawn.token.toUpperCase()).toBe(hex);
  expect(drawn.bins.length).toBeGreaterThan(0);
  for (const bin of drawn.bins.filter((entry) => entry.movementClass === "slow")) expect(bin.fill).toBe(fill);
  for (const bin of drawn.bins.filter((entry) => entry.movementClass === "fast")) expect(bin.fill).toBe(DEFAULT_FAST_RGB);
}

test("uj4 fr42 a stored Slow-moving colour paints every wall from first load, survives a reload and stays in the browser", async ({
  page,
  request,
}) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const planId = (await createSamplePlan(request, `Colours ${randomUUID().slice(0, 8)}`)).id;
  await postCommand(request, planId, { type: "set_best_mark", mark: { kind: "aisle", aisle: "A" } });
  await postCommand(request, planId, { type: "run" });
  let version = await planVersion(request, planId);

  // The served HTML carries the boot script in <head>.
  const html = await (await request.get(`/plans/${planId}/locations?aisle=A`)).text();
  const head = html.slice(0, html.indexOf("</head>"));
  expect(head).toContain('localStorage.getItem("swp:colours")');
  expect(head).toContain("--colour-");

  // Every request the browser sends from here on; none may carry the colour or its storage key.
  const sent: string[] = [];
  page.on("request", (req) => sent.push(`${req.method()} ${req.url()} ${req.postData() ?? ""}`));

  // Stored once, before the first load (a reload keeps what is stored, it does not store again).
  await page.addInitScript(
    ([key, value]) => {
      if (window.localStorage.getItem(key) === null) window.localStorage.setItem(key, value);
      // What the boot script set by the time <body> is parsed, before any app script runs.
      // The init script runs before <html> exists, so watch the document itself.
      const observer = new MutationObserver(() => {
        if (document.body === null) return;
        const slow = document.documentElement.style.getPropertyValue("--colour-slow");
        (window as unknown as { slowAtBody?: string }).slowAtBody = slow;
        observer.disconnect();
      });
      observer.observe(document, { childList: true, subtree: true });
    },
    ["swp:colours", JSON.stringify({ slow: TEAL })],
  );

  // The Locations wall: slow bins and the Key swatch in Teal, ▼ unchanged, fast unchanged.
  await page.goto(`/plans/${planId}/locations?aisle=A`);
  const main = page.getByRole("main");
  const picture = main.locator('[data-wall-panel="A"]');
  await expect(picture.locator("[data-cell]").first()).toBeVisible();
  expect(await rootSlow(page)).toBe(TEAL);
  expect(await page.evaluate(() => (window as unknown as { slowAtBody?: string }).slowAtBody)).toBe(TEAL);
  await expectSlowBin(picture, TEAL_RGB);
  await expect(picture.locator('[data-bin="fast"] > rect').first()).toHaveCSS("fill", DEFAULT_FAST_RGB);
  await expectSlowBin(main.locator('[data-key-swatch="slow"]'), TEAL_RGB);

  // A reload keeps it.
  await page.reload();
  await expect(picture.locator("[data-cell]").first()).toBeVisible();
  expect(await rootSlow(page)).toBe(TEAL);
  await expectSlowBin(picture, TEAL_RGB);
  await expectSlowBin(main.locator('[data-key-swatch="slow"]'), TEAL_RGB);

  // The whole-warehouse mini-walls.
  await main.getByRole("radiogroup", { name: "Locations view" }).getByRole("radio", { name: "Whole warehouse" }).click();
  await expect(main.locator("[data-aisle-card]")).toHaveCount(9);
  await expect(main.locator('[data-mini-cell="slow"] > rect').first()).toHaveCSS("fill", TEAL_RGB);

  // The wall crops in the recommendation detail: every slow bin in Teal, the rest unchanged.
  const wall = await getJson<{ moves: WallMove[] }>(request, `/api/plans/${planId}/wall?aisle=A`);
  const open = wall.moves.find((move) => move.status === "open" && move.recommendation_id !== null);
  expect(open, "an open recommendation touching aisle A").toBeDefined();
  await page.goto(`/plans/${planId}/recommendations?tab=open&rec=${encodeURIComponent(open!.recommendation_id!)}`);
  await expectCropSlowBins(main, TEAL_RGB, TEAL);

  // The print view (the applied moves) in print media: nothing visible is drawn in the stored colour.
  expect(await planVersion(request, planId)).toBe(version);
  const applied = await postCommand(request, planId, { type: "apply_all" });
  expect(applied.events[0]?.type).toBe("apply_all_done");
  version = applied.version;
  await page.goto(`/plans/${planId}/print`);
  await expect(main.locator("[data-move-line]").first()).toBeVisible();
  expect(await printOffenders(page, TEAL_RGB)).toEqual([]);

  // An invalid stored value is ignored: the default slow comes back.
  await page.evaluate(() => window.localStorage.setItem("swp:colours", JSON.stringify({ slow: "blue", fast: "#D8514" })));
  await page.goto(`/plans/${planId}/locations?aisle=A`);
  await expect(picture.locator("[data-cell]").first()).toBeVisible();
  expect(await rootSlow(page)).toBe("");
  await expectSlowBin(picture, DEFAULT_SLOW_RGB);
  await expect(picture.locator('[data-bin="fast"] > rect').first()).toHaveCSS("fill", DEFAULT_FAST_RGB);

  // The plan is untouched and nothing about colours went to the server.
  expect(await planVersion(request, planId)).toBe(version);
  expect(sent.length).toBeGreaterThan(0);
  expect(sent.filter((line) => /169D94|swp:colours|swp%3Acolours/i.test(line))).toEqual([]);
});

const ORANGE = "#D87015";
const ORANGE_RGB = "rgb(216, 112, 21)";
const CYAN = "#1795CC";

async function storedColours(page: Page): Promise<string | null> {
  return page.evaluate(() => window.localStorage.getItem("swp:colours"));
}

test("uj4 fr42 change Slow-moving to Teal from the Key, preview, Esc, Done, reload, reset and blocked storage retro93", async ({
  page,
  request,
}) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const planId = (await createSamplePlan(request, `Key colours ${randomUUID().slice(0, 8)}`)).id;
  await postCommand(request, planId, { type: "set_best_mark", mark: { kind: "aisle", aisle: "A" } });
  await postCommand(request, planId, { type: "run" });
  let version = await planVersion(request, planId);

  const sent: string[] = [];
  page.on("request", (req) => sent.push(`${req.method()} ${req.url()} ${req.postData() ?? ""}`));

  await page.goto(`/plans/${planId}/locations?aisle=A`);
  const main = page.getByRole("main");
  const picture = main.locator('[data-wall-panel="A"]');
  await expect(picture.locator("[data-cell]").first()).toBeVisible();
  expect(await storedColours(page)).toBeNull();

  // The Key entry opens a non-modal dialog above it, the default checked and focused; it offers
  // eight different colours by name and nothing else: no colour picker, no text field, no code.
  const entry = main.getByRole("button", { name: "Slow-moving, change colour" });
  await expect(entry).toHaveAttribute("aria-haspopup", "dialog");
  await expect(entry).toHaveAttribute("aria-expanded", "false");
  await entry.click();
  await expect(entry).toHaveAttribute("aria-expanded", "true");
  const dialog = page.getByRole("dialog", { name: "Slow-moving colour" });
  await expect(dialog).toBeVisible();
  const radios = dialog.getByRole("radiogroup", { name: "Slow-moving colours" }).getByRole("radio");
  await expect(radios).toHaveCount(8);
  const names = ["Default", "Orange", "Brown", "Lime", "Teal", "Cyan", "Magenta", "Pink"];
  for (const [i, name] of names.entries()) await expect(radios.nth(i)).toHaveAccessibleName(name);
  await expect(dialog.locator('input:not([type="radio"])')).toHaveCount(0);
  await expect(dialog).not.toContainText(/#[0-9A-F]{6}/i);
  await expect(dialog).not.toContainText("Other colour");
  const fallback = dialog.getByRole("radio", { name: "Default", exact: true });
  await expect(fallback).toBeChecked();
  await expect(fallback).toBeFocused();
  await expect(dialog.getByRole("status")).toHaveText("");
  await expect(dialog).not.toContainText("Colours can't be kept");
  const entryBox = await entry.boundingBox();
  const dialogBox = await dialog.boundingBox();
  expect(dialogBox!.y + dialogBox!.height).toBeLessThanOrEqual(entryBox!.y);

  // Done with nothing changed keeps nothing: no write, no announcement, focus back on the entry.
  const announcer = main.locator("[data-key-announcer]");
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toBeHidden();
  await expect(entry).toBeFocused();
  await expect(announcer).toHaveText("");
  expect(await storedColours(page)).toBeNull();

  // Space opens it again.
  await page.keyboard.press("Space");
  await expect(dialog).toBeVisible();
  await expect(fallback).toBeFocused();

  // ArrowRight moves to the next preset and previews it on the wall only.
  await page.keyboard.press("ArrowRight");
  const orange = dialog.getByRole("radio", { name: "Orange", exact: true });
  await expect(orange).toBeChecked();
  await expect(orange).toBeFocused();
  await expect.poll(() => rootSlow(page)).toBe(ORANGE);
  await expectSlowBin(picture, ORANGE_RGB);
  expect(await storedColours(page)).toBeNull();

  // Esc restores the colour from when it opened, stores nothing and returns focus to the entry.
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(entry).toBeFocused();
  expect(await rootSlow(page)).toBe(DEFAULT_SLOW);
  await expectSlowBin(picture, DEFAULT_SLOW_RGB);
  expect(await storedColours(page)).toBeNull();

  // A colour kept earlier that is none of the eight (and too dark for the wall): reopened with
  // Enter, no preset is checked, focus starts on the first one and the popover warns, without
  // showing the code. Picking Teal clears the warning; nothing is stored before Done.
  await page.evaluate(() => window.localStorage.setItem("swp:colours", JSON.stringify({ slow: "#222222" })));
  await page.reload();
  await expect(picture.locator("[data-cell]").first()).toBeVisible();
  expect(await rootSlow(page)).toBe("#222222");
  await entry.focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeVisible();
  await expect(fallback).toBeFocused();
  await expect(radios.and(page.locator('[aria-checked="true"]'))).toHaveCount(0);
  const status = dialog.getByRole("status");
  await expect(status).toContainText("Slow-moving on the wall: 1.2:1 (3:1 or more recommended)");
  await expect(status).toContainText("Slow-moving on an open slot: 1.1:1 (3:1 or more recommended)");
  const describedBy = (await dialog.getByRole("radiogroup").getAttribute("aria-describedby")) ?? "";
  expect(describedBy.split(" ")).toContain(await status.getAttribute("id"));
  await expect(dialog).not.toContainText("#222222");
  const teal = dialog.getByRole("radio", { name: "Teal", exact: true });
  await teal.click();
  await expect(teal).toBeChecked();
  await expect.poll(() => rootSlow(page)).toBe(TEAL);
  await expect(status).toHaveText("");
  expect(JSON.parse((await storedColours(page)) ?? "{}").slow).toBe("#222222");

  // Done keeps and stores it, announces the change and returns focus to the entry.
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toBeHidden();
  await expect(entry).toBeFocused();
  await expect(announcer).toHaveText("Slow-moving colour changed");
  expect(JSON.parse((await storedColours(page)) ?? "{}").slow).toBe(TEAL);
  await expectSlowBin(picture, TEAL_RGB);

  // After a reload: the wall, the Key swatch, the mini-walls and the crops draw Teal, ▼ unchanged.
  await page.reload();
  await expect(picture.locator("[data-cell]").first()).toBeVisible();
  expect(await rootSlow(page)).toBe(TEAL);
  await expectSlowBin(picture, TEAL_RGB);
  await expectSlowBin(main.locator('[data-key-swatch="slow"]'), TEAL_RGB);
  await main.getByRole("radiogroup", { name: "Locations view" }).getByRole("radio", { name: "Whole warehouse" }).click();
  await expect(main.locator("[data-aisle-card]")).toHaveCount(9);
  await expect(main.locator('[data-mini-cell="slow"] > rect').first()).toHaveCSS("fill", TEAL_RGB);
  const wall = await getJson<{ moves: WallMove[] }>(request, `/api/plans/${planId}/wall?aisle=A`);
  const open = wall.moves.find((move) => move.status === "open" && move.recommendation_id !== null);
  expect(open, "an open recommendation touching aisle A").toBeDefined();
  await page.goto(`/plans/${planId}/recommendations?tab=open&rec=${encodeURIComponent(open!.recommendation_id!)}`);
  await expectCropSlowBins(main, TEAL_RGB, TEAL);

  // The print preview has no trace of the colour.
  expect(await planVersion(request, planId)).toBe(version);
  const applied = await postCommand(request, planId, { type: "apply_all" });
  expect(applied.events[0]?.type).toBe("apply_all_done");
  version = applied.version;
  await page.goto(`/plans/${planId}/print`);
  await expect(main.locator("[data-move-line]").first()).toBeVisible();
  expect(await printOffenders(page, TEAL_RGB)).toEqual([]);

  // Reset this colour and Done bring the default back.
  await page.goto(`/plans/${planId}/locations?aisle=A`);
  await expect(picture.locator("[data-cell]").first()).toBeVisible();
  await entry.click();
  await expect(teal).toBeChecked();
  await dialog.getByRole("button", { name: "Reset this colour" }).click();
  await expect(fallback).toBeChecked();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toBeHidden();
  expect(JSON.parse((await storedColours(page)) ?? "{}").slow).toBe(DEFAULT_SLOW);
  await expectSlowBin(picture, DEFAULT_SLOW_RGB);

  // Best location: a kept colour carries a derived paper shade; Reset this colour restores both defaults.
  const best = main.getByRole("button", { name: "Best location, change colour" });
  const bestDialog = page.getByRole("dialog", { name: "Best location colour" });
  await best.click();
  await bestDialog.getByRole("radio", { name: "Orange", exact: true }).click();
  await bestDialog.getByRole("button", { name: "Done" }).click();
  await expect(bestDialog).toBeHidden();
  let kept = JSON.parse((await storedColours(page)) ?? "{}");
  expect(kept.best).toBe(ORANGE);
  expect(kept["best-on-light"]).not.toBe("#267A4B");
  await best.click();
  await bestDialog.getByRole("button", { name: "Reset this colour" }).click();
  await bestDialog.getByRole("button", { name: "Done" }).click();
  await expect(bestDialog).toBeHidden();
  kept = JSON.parse((await storedColours(page)) ?? "{}");
  expect(kept.best).toBe("#3DAE6B");
  expect(kept["best-on-light"]).toBe("#267A4B");
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue("--colour-best-on-light"))).toBe("#267A4B");

  // A click outside keeps the pick too: stored, announced, focus back on the entry.
  await entry.click();
  await dialog.getByRole("radio", { name: "Cyan", exact: true }).click();
  await expect.poll(() => rootSlow(page)).toBe(CYAN);
  await main.getByRole("heading", { level: 1, name: "Locations" }).click();
  await expect(dialog).toBeHidden();
  await expect(entry).toBeFocused();
  await expect(announcer).toHaveText("Slow-moving colour changed");
  expect(JSON.parse((await storedColours(page)) ?? "{}").slow).toBe(CYAN);

  // At 200% zoom (640 × 450) the popover stays inside the viewport.
  await page.setViewportSize({ width: 640, height: 450 });
  await entry.scrollIntoViewIfNeeded();
  await entry.click();
  await expect(dialog).toBeVisible();
  const zoomed = await dialog.boundingBox();
  expect(zoomed!.x).toBeGreaterThanOrEqual(0);
  expect(zoomed!.y).toBeGreaterThanOrEqual(0);
  expect(zoomed!.x + zoomed!.width).toBeLessThanOrEqual(640);
  expect(zoomed!.y + zoomed!.height).toBeLessThanOrEqual(450);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await page.setViewportSize({ width: 1440, height: 900 });

  // Storage that cannot be written: the change still applies, and the popover says it is not kept.
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Blocked", "QuotaExceededError");
    };
  });
  await page.reload();
  await expect(picture.locator("[data-cell]").first()).toBeVisible();
  await entry.click();
  await teal.click();
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toBeHidden();
  expect(await rootSlow(page)).toBe(TEAL);
  await expectSlowBin(picture, TEAL_RGB);
  expect(JSON.parse((await storedColours(page)) ?? "{}").slow).toBe(CYAN);

  // retro93: a second unsaved change (Fast-moving to Orange) does not lose the first. Slow-moving
  // opens on Teal, and Esc leaves the wall Teal rather than repainting the stored Cyan.
  const fastEntry = main.getByRole("button", { name: "Fast-moving, change colour" });
  const fastDialog = page.getByRole("dialog", { name: "Fast-moving colour" });
  await fastEntry.click();
  await fastDialog.getByRole("radio", { name: "Orange", exact: true }).click();
  await fastDialog.getByRole("button", { name: "Done" }).click();
  await expect(fastDialog).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue("--colour-fast"))).toBe(ORANGE);
  expect(await rootSlow(page)).toBe(TEAL);
  await entry.click();
  await expect(dialog).toContainText(
    "Colours can't be kept in this browser; changes last until you reload or close this page.",
  );
  await expect(teal).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  expect(await rootSlow(page)).toBe(TEAL);
  await expectSlowBin(picture, TEAL_RGB);
  expect(JSON.parse((await storedColours(page)) ?? "{}").slow).toBe(CYAN);

  // The plan is untouched and nothing about colours went to the server.
  expect(await planVersion(request, planId)).toBe(version);
  expect(sent.length).toBeGreaterThan(0);
  expect(sent.filter((line) => /169D94|D87015|1795CC|222222|swp:colours|swp%3Acolours/i.test(line))).toEqual([]);
});
