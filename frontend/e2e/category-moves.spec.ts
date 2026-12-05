import { randomUUID } from "node:crypto";

import { getJson, partDetail, postCommand, type Ref } from "./support/plan-api";
import { createSamplePlan } from "./support/sample-plan";
import { expect, type Locator, type Page, test, toasts } from "./support/test";

// UJ-1, FR-52: Move parts to categories on the Category check, and the Categories pages' one line
// (Category check · Keyword rules · Aisle categories) with each aisle named with its categories.
// Keyword rules and aisle categories are global and other specs change aisles B–I while this one
// runs (the starter categories of F–I always stay; B–E are cleared for a while). So the journey
// reads the tables and never writes them, and it works only with parts that stand in aisle A (no
// test writes it) and move to aisle F, G, H or I, or that stand in F–I and move to A. It never
// applies the whole list: it skips all, takes its own rows back and applies those.

type MoveRow = {
  part: string;
  from_location: Ref;
  to_location: Ref;
  to_aisle_categories: string[];
  waits_for: string[];
};
type StayRow = { part: string; cause: string; current_location: Ref };
type MovesView = { moves: MoveRow[]; stays: StayRow[] };
type Summary = { move_count: number };

const STEADY_AISLES = ["F", "G", "H", "I"];
const COUNT_LINE = /^[\d,]+ moves? · [\d,]+ applied · [\d,]+ skipped · [\d,]+ parts? stays?$/;

function movesOf(request: Parameters<typeof getJson>[0], planId: string): Promise<MovesView> {
  return getJson<MovesView>(request, `/api/plans/${planId}/category-moves`);
}

/** The first two suggested moves from aisle A into an empty location of an aisle no other spec empties. */
function steadyMoves(view: MovesView): MoveRow[] {
  return view.moves
    .filter(
      (row) =>
        row.waits_for.length === 0 &&
        row.from_location.aisle === "A" &&
        STEADY_AISLES.includes(row.to_location.aisle),
    )
    .slice(0, 2);
}

/**
 * Two moves that go together: the first takes a part out of aisle A into an empty location of a
 * steady aisle; the second brings a part from a steady aisle into the location the first leaves.
 */
function steadyChain(view: MovesView): [MoveRow, MoveRow] | undefined {
  const byPart = new Map(view.moves.map((row) => [row.part, row]));
  for (const second of view.moves) {
    if (second.waits_for.length !== 1 || !STEADY_AISLES.includes(second.from_location.aisle)) continue;
    const first = byPart.get(second.waits_for[0]);
    if (
      first &&
      first.waits_for.length === 0 &&
      first.from_location.aisle === "A" &&
      first.from_location.code === second.to_location.code &&
      STEADY_AISLES.includes(first.to_location.aisle)
    ) {
      return [first, second];
    }
  }
  return undefined;
}

async function moveCount(request: Parameters<typeof getJson>[0], planId: string): Promise<number> {
  return (await getJson<Summary>(request, `/api/plans/${planId}`)).move_count;
}

function movesTable(page: Page): Locator {
  return page.getByRole("main").getByRole("table", { name: "Moves to category aisles" });
}

function moveRow(page: Page, part: string): Locator {
  return movesTable(page).locator("tbody tr").filter({ has: page.locator(`[data-open-part="${part}"]`) });
}

function rowButton(page: Page, label: "Apply" | "Skip" | "Cancel", part: string): Locator {
  return moveRow(page, part).getByRole("button", { name: `${label} ${part}`, exact: true });
}

/** How long a saved change may take to show when all four browsers run at once (as in the other specs). */
const SAVED_MS = 30_000;

async function expectStatus(page: Page, part: string, status: "open" | "applied" | "skipped" | "changed") {
  await expect(moveRow(page, part).locator("[data-move-actions]")).toHaveAttribute("data-move-status", status, {
    timeout: SAVED_MS,
  });
}

/** Presses Move parts to categories and waits for the list. */
async function makeList(page: Page) {
  await page.getByRole("main").getByRole("button", { name: "Move parts to categories", exact: true }).click();
  await expect(movesTable(page)).toBeVisible({ timeout: SAVED_MS });
}

function countLine(page: Page): Locator {
  return page.getByRole("main").locator("[data-category-moves-count]");
}

test.describe("uj1 category moves", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  test("uj1 fr45 fr46 the categories pages lead with one line and name each aisle with its categories", async ({
    page,
    request,
  }) => {
    const planId = (await createSamplePlan(request, `Categories line ${randomUUID().slice(0, 8)}`)).id;
    await page.goto(`/plans/${planId}/categories?tab=aisles`);
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1, name: "Categories" })).toBeVisible();

    // One line: Category check, Keyword rules, Aisle categories, left to right at one height.
    const check = main.getByRole("link", { name: "Category check", exact: true });
    const rules = main.getByRole("tab", { name: "Keyword rules" });
    const aisles = main.getByRole("tab", { name: "Aisle categories" });
    const boxes = [await check.boundingBox(), await rules.boundingBox(), await aisles.boundingBox()];
    expect(boxes.every((box) => box !== null)).toBe(true);
    const [first, second, third] = boxes as NonNullable<(typeof boxes)[number]>[];
    expect(Math.abs(first.y - second.y)).toBeLessThan(2);
    expect(Math.abs(second.y - third.y)).toBeLessThan(2);
    expect(first.x).toBeLessThan(second.x);
    expect(second.x).toBeLessThan(third.x);

    // Aisle A (no test writes it) is named with its starter categories in brackets.
    const aisleA = main.getByRole("listitem", { name: "Aisle A", exact: true });
    await expect(aisleA.locator('[data-aisle-summary="A"]')).toHaveText("(Filters, Fluids)");
    await expect(aisleA).toContainText("Aisle A (Filters, Fluids)");

    // The same line on the Category check: three links, Category check the current page.
    await check.click();
    await expect(page).toHaveURL(new RegExp(`/plans/${planId}/categories/check$`));
    await expect(main.getByRole("heading", { level: 1, name: "Category check" })).toBeVisible();
    const nav = main.getByRole("navigation", { name: "Categories" });
    await expect(nav.getByRole("link")).toHaveText(["Category check", "Keyword rules", "Aisle categories"]);
    await expect(nav.getByRole("link", { name: "Category check" })).toHaveAttribute("aria-current", "page");
    await nav.getByRole("link", { name: "Aisle categories" }).click();
    await expect(page).toHaveURL(new RegExp(`/plans/${planId}/categories\\?tab=aisles$`));
    await expect(main.getByRole("tab", { name: "Aisle categories" })).toHaveAttribute("aria-selected", "true");
    await main.getByRole("link", { name: "Category check", exact: true }).click();
    await main.getByRole("navigation", { name: "Categories" }).getByRole("link", { name: "Keyword rules" }).click();
    await expect(page).toHaveURL(new RegExp(`/plans/${planId}/categories$`));
    await expect(main.getByRole("tab", { name: "Keyword rules" })).toHaveAttribute("aria-selected", "true");
  });

  test("uj1 fr52 move parts to categories: apply, skip and cancel one by one and all at once", async ({
    page,
    request,
  }) => {
    test.setTimeout(180_000);
    const planId = (await createSamplePlan(request, `Category moves ${randomUUID().slice(0, 8)}`)).id;
    const [one, two] = steadyMoves(await movesOf(request, planId));
    expect(one, "two suggested moves from aisle A into aisles F–I").toBeDefined();
    expect(two, "two suggested moves from aisle A into aisles F–I").toBeDefined();
    const main = page.getByRole("main");

    // The button makes the list; it takes the place of the check's table.
    await page.goto(`/plans/${planId}/categories/check`);
    await expect(main.getByRole("table", { name: "Category check" })).toBeVisible();
    await makeList(page);
    await expect(main.getByRole("table", { name: "Category check" })).toHaveCount(0);
    await expect(countLine(page)).toHaveText(COUNT_LINE);
    await expect(countLine(page)).toContainText("· 0 applied · 0 skipped ·");

    // A row: the part, from and to, and the to-aisle named with its categories.
    const row = moveRow(page, one.part);
    await expect(row).toHaveCount(1);
    await expect(row.locator(`[data-location-chip="${one.from_location.code}"]`)).toBeVisible();
    await expect(row.locator(`[data-location-chip="${one.to_location.code}"]`)).toBeVisible();
    await expect(row.getByRole("cell").nth(5)).toContainText(`Aisle ${one.to_location.aisle} (`);
    await expectStatus(page, one.part, "open");

    // Apply one with the keyboard: the move is saved, the row says Applied, the focus goes to Cancel.
    await rowButton(page, "Apply", one.part).focus();
    await page.keyboard.press("Enter");
    const moved = `Moved ${one.part} ${one.from_location.code} → ${one.to_location.code} (Manual, round 0)`;
    const toast = toasts(page).getByText(moved, { exact: true });
    await expect(toast).toBeVisible();
    // The pointer rests on the toast, which keeps it (UX-DR14) for the Undo below: the checks in
    // between took over its 10 s in a busy Firefox, and the toast closed first.
    await toast.hover();
    await expectStatus(page, one.part, "applied");
    await expect(row).toContainText("Applied");
    await expect(rowButton(page, "Cancel", one.part)).toBeFocused();
    expect((await partDetail(request, planId, one.part)).current_location?.code).toBe(one.to_location.code);
    await expect(countLine(page)).toContainText("· 1 applied · 0 skipped ·");

    // The toast's Undo takes the move back: the row is open again.
    await toasts(page).getByRole("button", { name: "Undo", exact: true }).click();
    await expectStatus(page, one.part, "open");
    expect((await partDetail(request, planId, one.part)).current_location?.code).toBe(one.from_location.code);

    // Skip one, and cancel the skip.
    await rowButton(page, "Skip", two.part).click();
    await expectStatus(page, two.part, "skipped");
    await expect(moveRow(page, two.part)).toContainText("Skipped");
    await expect(countLine(page)).toContainText("· 0 applied · 1 skipped ·");
    await rowButton(page, "Cancel", two.part).click();
    await expectStatus(page, two.part, "open");

    // Skip all at once; nothing is saved by a skip.
    await main.getByRole("button", { name: /^Skip all \(/ }).click();
    await expectStatus(page, one.part, "skipped");
    await expectStatus(page, two.part, "skipped");
    await expect(main.getByRole("button", { name: "Apply all (0)", exact: true })).toHaveAttribute("aria-disabled", "true");
    expect(await moveCount(request, planId)).toBe(0);

    // Take the two rows back and apply all that is left open: both, after a confirm.
    await rowButton(page, "Cancel", one.part).click();
    await rowButton(page, "Cancel", two.part).click();
    await main.getByRole("button", { name: "Apply all (2)", exact: true }).click();
    const confirm = page.getByRole("alertdialog", { name: "Apply all" });
    await expect(confirm).toContainText("Move 2 parts to an aisle that has their category?");
    await expect(confirm.getByRole("button", { name: "Cancel", exact: true })).toBeFocused();
    await confirm.getByRole("button", { name: "Apply all", exact: true }).click();
    await expectStatus(page, one.part, "applied");
    await expectStatus(page, two.part, "applied");
    await expect(
      toasts(page).getByText("Moved 2 parts to aisles that have their category (Manual, round 0)", { exact: true }),
    ).toBeVisible();
    expect(await moveCount(request, planId)).toBe(2);
    expect((await partDetail(request, planId, two.part)).current_location?.code).toBe(two.to_location.code);
    await expect(countLine(page)).toContainText("· 2 applied ·");

    // Cancel one applied move: the part goes back and the row is open again.
    await rowButton(page, "Cancel", one.part).click();
    await expectStatus(page, one.part, "open");
    await expect(
      toasts(page).getByText(`Moved ${one.part} back to ${one.from_location.code}`, { exact: true }),
    ).toBeVisible();
    expect(await moveCount(request, planId)).toBe(1);

    // Cancel all at once: the other move goes back too, and the skipped rows are open again.
    await main.getByRole("button", { name: /^Cancel all \(/ }).click();
    const cancel = page.getByRole("alertdialog", { name: "Cancel all" });
    await expect(cancel).toContainText("Move 1 part back to where it was?");
    await expect(cancel.getByRole("button", { name: "Keep the changes", exact: true })).toBeFocused();
    await cancel.getByRole("button", { name: "Move them back", exact: true }).click();
    await expectStatus(page, two.part, "open");
    await expect(countLine(page)).toContainText("· 0 applied · 0 skipped ·");
    await expect(main.getByRole("button", { name: "Cancel all (0)", exact: true })).toHaveAttribute("aria-disabled", "true");
    expect(await moveCount(request, planId)).toBe(0);
    expect((await partDetail(request, planId, two.part)).current_location?.code).toBe(two.from_location.code);

    // Close the list: the check's table is back.
    await main.getByRole("button", { name: "Close the list", exact: true }).click();
    await expect(movesTable(page)).toHaveCount(0);
    await expect(main.getByRole("table", { name: "Category check" })).toBeVisible();
  });

  test("uj1 fr52 a move into a location another move leaves is applied and taken back with it", async ({
    page,
    request,
  }) => {
    test.setTimeout(180_000);
    const planId = (await createSamplePlan(request, `Category chain ${randomUUID().slice(0, 8)}`)).id;
    const view = await movesOf(request, planId);
    // One list reaches further than the locations that are empty now.
    expect(view.moves.some((row) => row.waits_for.length > 0)).toBe(true);
    const chain = steadyChain(view);
    expect(chain, "a move out of aisle A and a move into the location it leaves").toBeDefined();
    const [first, second] = chain as [MoveRow, MoveRow];
    const main = page.getByRole("main");

    await page.goto(`/plans/${planId}/categories/check`);
    await makeList(page);

    // The second row says what it waits for; the first, into an empty location, says nothing.
    await expect(moveRow(page, second.part).locator("[data-move-after]")).toHaveText(`after ${first.part}`);
    await expect(moveRow(page, first.part).locator("[data-move-after]")).toHaveCount(0);
    await expect(moveRow(page, second.part).locator(`[data-location-chip="${first.from_location.code}"]`)).toBeVisible();

    // While the first row is skipped, the second cannot be applied, and says why.
    await rowButton(page, "Skip", first.part).click();
    await expectStatus(page, first.part, "skipped");
    await expect(rowButton(page, "Apply", second.part)).toHaveAttribute("aria-disabled", "true");
    await expect(moveRow(page, second.part)).toContainText(`${first.part} has to move first, and it is skipped.`);
    await rowButton(page, "Cancel", first.part).click();
    await expectStatus(page, first.part, "open");
    await expect(rowButton(page, "Apply", second.part)).not.toHaveAttribute("aria-disabled", "true");

    // Apply on the second row makes both moves as one change.
    await rowButton(page, "Apply", second.part).click();
    await expectStatus(page, second.part, "applied");
    await expectStatus(page, first.part, "applied");
    await expect(
      toasts(page).getByText("Moved 2 parts to aisles that have their category (Manual, round 0)", { exact: true }),
    ).toBeVisible();
    expect(await moveCount(request, planId)).toBe(2);
    expect((await partDetail(request, planId, first.part)).current_location?.code).toBe(first.to_location.code);
    expect((await partDetail(request, planId, second.part)).current_location?.code).toBe(first.from_location.code);
    await expect(moveRow(page, second.part).locator("[data-move-after]")).toHaveCount(0);

    // Cancel on the first row takes the second back with it: its location is needed again.
    await rowButton(page, "Cancel", first.part).click();
    await expectStatus(page, first.part, "open");
    await expectStatus(page, second.part, "open");
    await expect(toasts(page).getByText("Moved 2 parts back to where they were", { exact: true })).toBeVisible();
    expect(await moveCount(request, planId)).toBe(0);
    expect((await partDetail(request, planId, first.part)).current_location?.code).toBe(first.from_location.code);
    expect((await partDetail(request, planId, second.part)).current_location?.code).toBe(second.from_location.code);
    await expect(moveRow(page, second.part).locator("[data-move-after]")).toHaveText(`after ${first.part}`);

    // The first row alone is still one move; then the second needs nothing more.
    await rowButton(page, "Apply", first.part).click();
    await expectStatus(page, first.part, "applied");
    await expectStatus(page, second.part, "open");
    await expect(moveRow(page, second.part).locator("[data-move-after]")).toHaveCount(0);
    await rowButton(page, "Apply", second.part).click();
    await expectStatus(page, second.part, "applied");
    expect(await moveCount(request, planId)).toBe(2);
    await expect(countLine(page)).toContainText("· 2 applied ·");
    await main.getByRole("button", { name: "Close the list", exact: true }).click();
    await expect(movesTable(page)).toHaveCount(0);
  });

  test("uj1 fr52 fr21 category moves leave the best locations alone", async ({ page, request }) => {
    test.setTimeout(120_000);
    const planId = (await createSamplePlan(request, `Category moves best ${randomUUID().slice(0, 8)}`)).id;
    const [one, two] = steadyMoves(await movesOf(request, planId));
    expect(two, "two suggested moves from aisle A into aisles F–I").toBeDefined();
    // The location suggested to the first part becomes best, and so does where the second part stands.
    for (const location of [one.to_location.code, two.from_location.code]) {
      await postCommand(request, planId, { type: "set_best_mark", mark: { kind: "location", location } });
    }
    const main = page.getByRole("main");

    await page.goto(`/plans/${planId}/categories/check`);
    await makeList(page);

    // No move goes into the best location: the first part gets another one in an aisle for its category.
    await expect(movesTable(page).locator(`[data-location-chip="${one.to_location.code}"]`)).toHaveCount(0);
    const row = moveRow(page, one.part);
    await expect(row).toHaveCount(1);
    await expect(row.locator(`[data-location-chip="${one.from_location.code}"]`)).toBeVisible();

    // The part in a best location is not moved: it is listed under Parts that stay with the reason.
    await expect(moveRow(page, two.part)).toHaveCount(0);
    const stays = main.getByRole("table", { name: "Parts that stay" });
    const stay = stays.locator("tbody tr").filter({ has: page.locator(`[data-open-part="${two.part}"]`) });
    await expect(stay).toHaveCount(1);
    await expect(stay).toContainText("In a best location");

    // Applying the first part's move puts it in a location that is not best.
    await rowButton(page, "Apply", one.part).click();
    await expectStatus(page, one.part, "applied");
    const after = (await partDetail(request, planId, one.part)).current_location;
    expect(after?.code).not.toBe(one.to_location.code);
    expect(after?.code).not.toBe(one.from_location.code);
    const view = await getJson<{ locations: { location: Ref & { is_best: boolean } }[] }>(
      request,
      `/api/plans/${planId}/locations`,
    );
    expect(view.locations.find((entry) => entry.location.code === after?.code)?.location.is_best).toBe(false);
  });
});
