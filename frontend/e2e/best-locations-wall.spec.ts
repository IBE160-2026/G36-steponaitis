import { randomUUID } from "node:crypto";

import { expect, type Locator, type Page, test, toasts } from "./support/test";

import { getJson, markLabels, planVersion, postCommand } from "./support/plan-api";
import { createSamplePlan } from "./support/sample-plan";

// UJ-1 step 4 (Story 10.7; FR-21, FR-29, FR-42, UX-DR14/47): the Best locations step opens as a
// marking wall. Hover previews the mark, a click or `Enter` sets or removes it, Level mode marks a
// whole level row, and the rails, frames, BEST tags and counts redraw from the server's wall view.
// In Single location mode a drag across cells marks or unmarks them as one change. The Marks panel
// does not list the marks (the saved marks are read from the API); its Reset resets the open aisle
// or every aisle after a confirm. Runs in Chromium, Firefox, Edge and WebKit.

type Wall = {
  version: number;
  aisle: string;
  locations: { location: { code: string; level: string; is_best: boolean } }[];
  rail_levels: string[];
  warehouse: { best: number; empty_best: number };
};
type Layout = { aisles: { aisle: string; runs: { levels: string[] }[] }[] };
type Summary = { import_id: string; best_locations: number; empty_best_locations: number };

const TOAST = "Best-location marks changed.";
const n = (value: number) => value.toLocaleString("en-US");

async function wallOf(page: Page, planId: string, aisle: string): Promise<Wall> {
  return getJson<Wall>(page.request, `/api/plans/${planId}/wall?aisle=${aisle}`);
}

async function levelsOf(page: Page, planId: string, aisle: string): Promise<string[]> {
  const summary = await getJson<Summary>(page.request, `/api/plans/${planId}`);
  const layout = await getJson<Layout>(page.request, `/api/imports/${summary.import_id}/layout`);
  const entry = layout.aisles.find((candidate) => candidate.aisle === aisle)!;
  return [...new Set(entry.runs.flatMap((run) => run.levels))].sort();
}

/** The counts line equals the server's wall view counts, which equal the plan summary's. */
async function expectCounts(main: Locator, page: Page, planId: string) {
  const wall = await wallOf(page, planId, "A");
  const summary = await getJson<Summary>(page.request, `/api/plans/${planId}`);
  expect([wall.warehouse.best, wall.warehouse.empty_best]).toEqual([
    summary.best_locations,
    summary.empty_best_locations,
  ]);
  await expect(main.getByTestId("best-counts")).toHaveText(
    `${n(wall.warehouse.best)} best · ${n(wall.warehouse.empty_best)} empty`,
  );
}

/** Waits for the confirmed change: the toast, and no command still saving. */
async function expectSaved(page: Page) {
  await expect(toasts(page).getByText(TOAST, { exact: true }).last()).toBeVisible();
  await expect(page.getByTestId("save-status")).toContainText("Saved automatically");
  await expect(page.getByRole("main").getByText("Saving the last change…")).toHaveCount(0);
}

async function railLevels(picture: Locator): Promise<string[]> {
  const values = await picture.locator("[data-rail]").evaluateAll((rails) =>
    rails.map((rail) => rail.getAttribute("data-rail") ?? ""),
  );
  return [...new Set(values)].sort();
}

test("uj1 edit best-location marks opens the marking wall on the same aisle", async ({ page, request }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const planId = (await createSamplePlan(request, `Wall marks ${randomUUID().slice(0, 8)}`)).id;

  await page.goto(`/plans/${planId}/locations?aisle=B`);
  const main = page.getByRole("main");
  await main.getByRole("link", { name: "Edit best-location marks" }).click();
  await expect(page).toHaveURL(new RegExp(`/plans/${planId}/best-locations\\?aisle=B$`));
  await expect(main.getByRole("heading", { name: "Best locations", level: 1 })).toBeVisible();
  await expect(main.getByRole("tab", { name: /^B/ })).toHaveAttribute("aria-selected", "true");
  await expect(main.getByRole("grid", { name: "Aisle B bin wall" })).toBeVisible();
  const modes = main.getByRole("radiogroup", { name: "Marking mode" });
  await expect(modes.getByRole("radio")).toHaveText(["Whole aisle", "Level", "Single location"]);
  await expect(main.getByRole("heading", { name: "Marks", level: 2 })).toBeVisible();
  await expect(main.getByTestId("best-counts")).toHaveText("0 best · 0 empty");
  await expect(main.getByRole("button", { name: "Open as list" })).toBeVisible();

  // Open as list keeps the aisle; Open as wall comes back to it. An unknown aisle opens the first.
  await main.getByRole("button", { name: "Open as list" }).click();
  await expect(page).toHaveURL(new RegExp(`/plans/${planId}/best-locations\\?aisle=B&mode=list$`));
  await expect(main.getByRole("combobox", { name: "Aisle" })).toHaveValue("B");
  await main.getByRole("button", { name: "Open as wall" }).click();
  await expect(page).toHaveURL(new RegExp(`/plans/${planId}/best-locations\\?aisle=B$`));
  await expect(main.getByRole("grid", { name: "Aisle B bin wall" })).toBeVisible();
  await page.goto(`/plans/${planId}/best-locations?aisle=ZZ`);
  await expect(main.getByRole("grid", { name: "Aisle A bin wall" })).toBeVisible();
});

test("uj1 step 4 marks aisle A and level 1 in all aisles on the wall, then a single location", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const planId = (await createSamplePlan(request, `Wall UJ-1 ${randomUUID().slice(0, 8)}`)).id;
  const levelsA = await levelsOf(page, planId, "A");

  await page.goto(`/plans/${planId}/best-locations?aisle=A`);
  const main = page.getByRole("main");
  const grid = main.getByRole("grid", { name: "Aisle A bin wall" });
  const picture = main.locator('[data-wall-panel="A"]');
  const preview = main.locator("[data-mark-preview]");
  await expect(grid).toBeVisible();
  await expect(preview).toHaveText("");

  // Whole aisle: hover previews, a click marks. No pinned dialog on the marking wall.
  const cell = grid.locator("[data-grid-cell]").first();
  await cell.hover();
  await expect(preview).toHaveText("Mark aisle A");
  await expect(page.locator("[data-tip-mark-preview]")).toHaveText("Mark aisle A");
  await cell.click();
  await expectSaved(page);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(preview).toHaveText("Unmark aisle A");
  await expect.poll(() => railLevels(picture)).toEqual(levelsA);
  await expect(main.getByRole("tab", { name: /^A/ }).locator("[data-best-tag]")).toHaveText("BEST");

  // Level, in all aisles: the level 1 button, by keyboard. The pointer leaves the wall and `Esc`
  // dismisses the focused cell's tooltip (WCAG 1.4.13), which sits above the run.
  await page.mouse.move(0, 0);
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-wall-tooltip]")).toHaveCount(0);
  const modes = main.getByRole("radiogroup", { name: "Marking mode" });
  await modes.getByRole("radio", { name: "Level", exact: true }).click();
  await main.getByRole("radiogroup", { name: "Level scope" }).getByRole("radio", { name: "in all aisles" }).click();
  const level1 = main.locator('[data-level-mark="1"]').first();
  await expect(level1).toHaveAccessibleName("Mark level 1 in all aisles");
  const box = await level1.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(38);
  await level1.focus();
  await expect(preview).toHaveText("Mark level 1 in all aisles");
  await page.keyboard.press("Enter");
  await expectSaved(page);
  await expect(level1).toHaveAccessibleName("Unmark level 1 in all aisles");

  // The marking mode is remembered: a reload opens in Level mode (the scope starts at "in this aisle").
  await page.reload();
  await expect(grid).toBeVisible();
  await expect(modes.getByRole("radio", { name: "Level", exact: true })).toHaveAttribute("aria-checked", "true");

  // A pointer click on a level row's label (no cell there) marks that level in aisle A; a second
  // click removes it.
  const level2 = main.locator('[data-level-mark="2"]').first();
  await expect(level2).toHaveAccessibleName("Mark level 2 in aisle A");
  const level2Box = await level2.boundingBox();
  await level2.click({ position: { x: 10, y: level2Box!.height / 2 } });
  await expectSaved(page);
  await expect(level2).toHaveAccessibleName("Unmark level 2 in aisle A");
  expect(await markLabels(request, planId)).toContain("Level 2 in aisle A");
  await level2.click({ position: { x: 10, y: level2Box!.height / 2 } });
  await expectSaved(page);
  await expect(level2).toHaveAccessibleName("Mark level 2 in aisle A");

  // The Marks panel has the counts and Reset, and no list of the marks.
  expect(await markLabels(request, planId)).toEqual(["Aisle A", "Level 1 in all aisles"]);
  await expect(main.getByRole("list", { name: "Best-location marks" })).toHaveCount(0);
  await expect(main.getByText("Level 1 in all aisles", { exact: true })).toHaveCount(0);
  await expect(main.getByRole("button", { name: "Reset", exact: true })).toBeVisible();
  await expectCounts(main, page, planId);

  // Tab B: a rail on L1 with its BEST tag, nothing else railed.
  await main.getByRole("tab", { name: /^B/ }).click();
  await expect(page).toHaveURL(new RegExp(`/plans/${planId}/best-locations\\?aisle=B$`));
  const pictureB = main.locator('[data-wall-panel="B"]');
  await expect.poll(() => railLevels(pictureB)).toEqual(["1"]);
  await expect(pictureB.locator('[data-level="1"] [data-best-tag="BEST"]').first()).toBeAttached();

  // Single location: Enter twice on one level-2 cell of B frames it ("BEST 1"), then clears it.
  await modes.getByRole("radio", { name: "Single location" }).click();
  const wallB = await wallOf(page, planId, "B");
  const target = wallB.locations.find((row) => row.location.level !== "1" && !row.location.is_best)!.location;
  const gridB = main.getByRole("grid", { name: "Aisle B bin wall" });
  const targetCell = gridB.locator(`[data-grid-cell="${target.code}"]`);
  await targetCell.focus();
  await expect(preview).toHaveText(`Mark ${target.code}`);
  await page.keyboard.press("Enter");
  await expectSaved(page);
  await expect(pictureB.locator(`[data-cell="${target.code}"]`)).toHaveAttribute("data-best", "frame");
  await expect(pictureB.locator(`[data-level="${target.level}"] [data-best-tag="BEST 1"]`).first()).toBeAttached();
  expect(await markLabels(request, planId)).toContain(`Location ${target.code}`);
  await expect(preview).toHaveText(`Unmark ${target.code}`);
  await page.keyboard.press("Enter");
  await expectSaved(page);
  await expect(pictureB.locator(`[data-cell="${target.code}"]`)).toHaveAttribute("data-best", "none");
  await expect(pictureB.locator('[data-best-tag="BEST 1"]')).toHaveCount(0);
  expect(await markLabels(request, planId)).toEqual(["Aisle A", "Level 1 in all aisles"]);
  await expectCounts(main, page, planId);
});

type Box = { x: number; y: number; width: number; height: number };

/** Every located cell of the grid with its box on the page, in DOM order. */
async function cellBoxes(grid: Locator): Promise<{ code: string; box: Box }[]> {
  return grid.locator("[data-grid-cell]").evaluateAll((cells) =>
    cells.map((cell) => {
      const { x, y, width, height } = cell.getBoundingClientRect();
      return { code: cell.getAttribute("data-grid-cell") ?? "", box: { x, y, width, height } };
    }),
  );
}

const centre = (box: Box) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

/** The codes of the cells a drag between the centres of `from` and `to` touches. */
function codesBetween(cells: { code: string; box: Box }[], from: Box, to: Box): string[] {
  const [a, b] = [centre(from), centre(to)];
  const [left, right, top, bottom] = [Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.y, b.y), Math.max(a.y, b.y)];
  return cells
    .filter(({ box }) => box.x <= right && box.x + box.width >= left && box.y <= bottom && box.y + box.height >= top)
    .map((cell) => cell.code);
}

/** Presses on `from`'s centre and drags to `to`'s centre in steps; the button stays down. */
async function dragTo(page: Page, from: Box, to: Box) {
  const [a, b] = [centre(from), centre(to)];
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 8 });
}

test("uj1 fr21 a drag in single location mode marks or unmarks every location it covers as one change", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const planId = (await createSamplePlan(request, `Wall drag ${randomUUID().slice(0, 8)}`)).id;
  const version = () => planVersion(request, planId);

  await page.goto(`/plans/${planId}/best-locations?aisle=A`);
  const main = page.getByRole("main");
  const grid = main.getByRole("grid", { name: "Aisle A bin wall" });
  const picture = main.locator('[data-wall-panel="A"]');
  const preview = main.locator("[data-mark-preview]");
  // The cells the wall frames as best through their own location mark.
  const framed = picture.locator('[data-cell][data-best="frame"]');
  const targets = page.locator("[data-range-target]");
  await expect(grid).toBeVisible();
  await expect(main.locator("[data-mark-range-hint]")).toHaveCount(0);
  await main.getByRole("radiogroup", { name: "Marking mode" }).getByRole("radio", { name: "Single location" }).click();
  await expect(main.locator("[data-mark-range-hint]")).toHaveText("Click a location, or drag across several.");

  // A block: from the first cell to one in a row below it and some columns to the right.
  const cells = await cellBoxes(grid);
  const start = cells[0]!;
  const below = cells.filter(({ box }) => box.y > start.box.y + 1 && box.x > start.box.x + 1);
  const nextRow = Math.min(...below.map(({ box }) => box.y));
  const end = below.filter(({ box }) => box.y === nextRow).sort((a, b) => a.box.x - b.box.x)[2]!;
  const block = codesBetween(cells, start.box, end.box);
  expect(block.length).toBeGreaterThanOrEqual(4);
  expect(block).toContain(start.code);
  expect(block).toContain(end.code);

  // Down and to the right: the preview counts the block, the release marks it as one version.
  const before = await version();
  await dragTo(page, start.box, end.box);
  await expect(preview).toHaveText(`Mark ${block.length} locations`);
  await expect(page.locator("[data-mark-range]")).toHaveAttribute("data-mark-range", "mark");
  await expect(page.locator("[data-range-box]")).toBeVisible();
  await expect(targets).toHaveCount(block.length);
  await expect(page.locator("[data-wall-tooltip]")).toHaveCount(0);
  await page.mouse.up();
  await expectSaved(page);
  await expect(targets).toHaveCount(0);
  await expect(framed).toHaveCount(block.length);
  expect((await markLabels(request, planId)).sort()).toEqual(block.map((code) => `Location ${code}`).sort());
  for (const code of block) {
    await expect(picture.locator(`[data-cell="${code}"]`)).toHaveAttribute("data-best", "frame");
  }
  expect(await version()).toBe(before + 1);
  const wall = await wallOf(page, planId, "A");
  expect(wall.locations.filter((row) => row.location.is_best).map((row) => row.location.code).sort()).toEqual(
    [...block].sort(),
  );
  await expectCounts(main, page, planId);

  // `Esc` cancels a drag: the release changes nothing, and it is not a click on the pressed cell.
  await dragTo(page, end.box, start.box);
  await expect(preview).toHaveText(`Unmark ${block.length} locations`);
  await page.keyboard.press("Escape");
  await expect(targets).toHaveCount(0);
  await page.mouse.up();
  await expect(framed).toHaveCount(block.length);
  expect(await version()).toBe(before + 1);

  // A click is still a click: it unmarks the one location, and the next drag from an unmarked cell
  // marks only the locations without their own mark.
  await grid.locator(`[data-grid-cell="${start.code}"]`).click();
  await expectSaved(page);
  await expect(framed).toHaveCount(block.length - 1);
  await expect(picture.locator(`[data-cell="${start.code}"]`)).toHaveAttribute("data-best", "none");
  expect(await markLabels(request, planId)).not.toContain(`Location ${start.code}`);
  await page.mouse.move(0, 0);
  await dragTo(page, start.box, end.box);
  await expect(preview).toHaveText(`Mark ${start.code}`);
  await expect(targets).toHaveCount(1);
  await page.mouse.up();
  await expectSaved(page);
  await expect(framed).toHaveCount(block.length);

  // Up and to the left, from a marked cell: the drag unmarks the block as one version.
  const marked = await version();
  await dragTo(page, end.box, start.box);
  await expect(preview).toHaveText(`Unmark ${block.length} locations`);
  await expect(page.locator("[data-mark-range]")).toHaveAttribute("data-mark-range", "unmark");
  await page.mouse.up();
  await expectSaved(page);
  await expect(main.getByText("No best locations yet.", { exact: false })).toBeVisible();
  for (const code of block) {
    await expect(picture.locator(`[data-cell="${code}"]`)).toHaveAttribute("data-best", "none");
  }
  expect(await version()).toBe(marked + 1);
  await expectCounts(main, page, planId);

  // The other modes do not drag: in Whole aisle a press that moves over cells marks nothing. (The
  // pointer leaves the wall and `Esc` dismisses the focused cell's tooltip, which sits above the run.)
  await page.mouse.move(0, 0);
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-wall-tooltip]")).toHaveCount(0);
  await main.getByRole("radiogroup", { name: "Marking mode" }).getByRole("radio", { name: "Whole aisle" }).click();
  await dragTo(page, start.box, end.box);
  await expect(page.locator("[data-mark-range]")).toHaveCount(0);
  await page.mouse.up();
  expect(await version()).toBe(marked + 1);
});

test("uj1 fr21 reset on the wall resets the open aisle or every aisle after a confirm", async ({ page, request }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const planId = (await createSamplePlan(request, `Wall reset ${randomUUID().slice(0, 8)}`)).id;
  const version = () => planVersion(request, planId);
  const bestCodes = async (aisle: string) =>
    (await wallOf(page, planId, aisle)).locations.filter((row) => row.location.is_best).map((row) => row.location.code);
  // Aisle A, level 1 in all aisles, and one location of B above level 1.
  const single = (await wallOf(page, planId, "B")).locations.find((row) => row.location.level !== "1")!.location.code;
  await postCommand(request, planId, { type: "set_best_mark", mark: { kind: "aisle", aisle: "A" } });
  await postCommand(request, planId, { type: "set_best_mark", mark: { kind: "level", level: "1", aisle: null } });
  await postCommand(request, planId, { type: "set_best_mark", mark: { kind: "location", location: single } });
  const bestInB = await bestCodes("B");
  expect(bestInB).toContain(single);
  expect((await bestCodes("A")).length).toBeGreaterThan(0);

  await page.goto(`/plans/${planId}/best-locations?aisle=A`);
  const main = page.getByRole("main");
  const picture = main.locator('[data-wall-panel="A"]');
  const reset = main.getByRole("button", { name: "Reset", exact: true });
  const dialog = page.getByRole("alertdialog", { name: "Reset best locations" });
  await expect(main.getByRole("grid", { name: "Aisle A bin wall" })).toBeVisible();
  await expect.poll(() => railLevels(picture)).not.toEqual([]);

  // Reset offers the open aisle and all locations. `Esc` in the confirm resets nothing and
  // returns the focus to Reset.
  const before = await version();
  await reset.click();
  await expect(page.getByRole("menuitem")).toHaveText(["All locations in aisle A", "All locations"]);
  await page.getByRole("menuitem", { name: "All locations in aisle A", exact: true }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAccessibleDescription(
    "Reset removes the best-location marks in aisle A. No location in aisle A is best afterwards; the other aisles keep their best locations. This cannot be undone.",
  );
  await expect(dialog.getByRole("button")).toHaveText(["Cancel", "Reset aisle A"]);
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(reset).toBeFocused();
  expect(await version()).toBe(before);

  // Reset aisle A: one change. No location of A is best; B keeps level 1 and its single location.
  await reset.click();
  await page.getByRole("menuitem", { name: "All locations in aisle A", exact: true }).click();
  await dialog.getByRole("button", { name: "Reset aisle A" }).click();
  await expectSaved(page);
  await expect(reset).toBeFocused();
  expect(await version()).toBe(before + 1);
  await expect.poll(() => railLevels(picture)).toEqual([]);
  await expect(picture.locator('[data-cell]:not([data-best="none"])')).toHaveCount(0);
  await expect(main.getByRole("tab", { name: /^A/ }).locator("[data-best-tag]")).toHaveCount(0);
  expect(await bestCodes("A")).toEqual([]);
  expect(await bestCodes("B")).toEqual(bestInB);
  const labels = await markLabels(request, planId);
  expect(labels).toContain("Level 1 in aisle B");
  expect(labels).toContain(`Location ${single}`);
  expect(labels.filter((label) => /aisle A$|all aisles$/i.test(label))).toEqual([]);
  await expectCounts(main, page, planId);

  // Aisle A has no best location left: its item says so; All locations can still be chosen.
  await reset.click();
  const aisleItem = page.getByRole("menuitem", { name: "All locations in aisle A", exact: true });
  await expect(aisleItem).toHaveAttribute("aria-disabled", "true");
  await expect(aisleItem).toHaveAttribute("title", "Aisle A has no best locations.");
  await page.getByRole("menuitem", { name: "All locations", exact: true }).click();
  await expect(dialog).toHaveAccessibleDescription(
    "Reset removes every best-location mark in the plan. No location is best afterwards. This cannot be undone.",
  );
  await dialog.getByRole("button", { name: "Reset all locations" }).click();
  await expectSaved(page);
  expect(await version()).toBe(before + 2);
  expect(await markLabels(request, planId)).toEqual([]);
  await expect(main.getByTestId("best-counts")).toHaveText("0 best · 0 empty");
  await expect(main.getByText("No best locations yet.", { exact: false })).toBeVisible();
  await expect(main.getByRole("tablist").locator("[data-best-tag]")).toHaveCount(0);

  // Nothing is best: Reset is disabled and says why.
  await expect(reset).toHaveAttribute("aria-disabled", "true");
  await expect(reset).toHaveAccessibleDescription("No best locations to reset.");
  await expect(reset).not.toHaveAttribute("disabled");
  // Forced: Playwright waits on an aria-disabled button, and the press must open no menu.
  await reset.click({ force: true });
  await expect(page.getByRole("menu")).toHaveCount(0);
  expect(await version()).toBe(before + 2);
});

test("uj1 unmarking an aisle on the wall outdates recommendations with View and no Undo", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const planId = (await createSamplePlan(request, `Wall outdated ${randomUUID().slice(0, 8)}`)).id;
  await postCommand(request, planId, { type: "set_best_mark", mark: { kind: "aisle", aisle: "A" } });
  await postCommand(request, planId, { type: "run" });

  await page.goto(`/plans/${planId}/best-locations?aisle=A`);
  const main = page.getByRole("main");
  const modes = main.getByRole("radiogroup", { name: "Marking mode" });
  await modes.getByRole("radio", { name: "Whole aisle" }).click();
  const cell = main.getByRole("grid", { name: "Aisle A bin wall" }).locator("[data-grid-cell]").first();
  await cell.hover();
  await expect(main.locator("[data-mark-preview]")).toHaveText("Unmark aisle A");
  await cell.click();

  const toast = toasts(page).getByText(/^Best-location marks changed · /);
  await expect(toast).toBeVisible();
  const after = await getJson<{ recommendations: { outdated?: { cause: string } | null }[] }>(
    request,
    `/api/plans/${planId}/recommendations`,
  );
  const outdated = after.recommendations.filter((rec) => rec.outdated?.cause === "marks").length;
  expect(outdated).toBeGreaterThan(0);
  const noun = outdated === 1 ? "recommendation is" : "recommendations are";
  await expect(toast).toHaveText(`Best-location marks changed · ${n(outdated)} ${noun} now outdated`);
  await expect(toasts(page).getByRole("button", { name: "Undo", exact: true })).toHaveCount(0);
  await expect(main.getByText("No best locations yet.", { exact: false })).toBeVisible();

  await page.getByRole("button", { name: "View", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/plans/${planId}/recommendations\\?tab=outdated$`));
});

test("uj1 the marking wall shows a load error when the wall view fails", async ({ page, request }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const planId = (await createSamplePlan(request, `Wall error ${randomUUID().slice(0, 8)}`)).id;
  await page.route(`**/api/plans/${planId}/wall?*`, (route) =>
    route.fulfill({ status: 500, contentType: "text/plain", body: "Internal Server Error" }),
  );

  await page.goto(`/plans/${planId}/best-locations?aisle=A`);
  const main = page.getByRole("main");
  await expect(main.getByRole("alert")).toBeVisible();
  await expect(main.getByRole("grid")).toHaveCount(0);
  await expect(main.getByTestId("best-counts")).toHaveCount(0);
});

test("uj1 the marking wall shows a load error when the layout fails", async ({ page, request }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const planId = (await createSamplePlan(request, `Wall layout error ${randomUUID().slice(0, 8)}`)).id;
  await page.route("**/api/imports/*/layout", (route) =>
    route.fulfill({ status: 500, json: { code: "internal", message: "The layout could not be read." } }),
  );

  await page.goto(`/plans/${planId}/best-locations?aisle=A`);
  const main = page.getByRole("main");
  await expect(main.getByRole("alert")).toBeVisible();
  await expect(main.getByRole("grid")).toHaveCount(0);
});
