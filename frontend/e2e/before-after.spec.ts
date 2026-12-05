import { randomUUID } from "node:crypto";

import { expect, test } from "./support/test";

import { aisleRow } from "./support/before-after";
import { openPlate } from "./support/launcher";
import { type Detail, getJson, locationRows, moveFromPanel, partDetail, postCommand } from "./support/plan-api";
import { createSamplePlan } from "./support/sample-plan";

// UJ-1 climax (Story 4.6, FR-37, UX-DR51): the Before/after page shows what a manual move changes,
// per aisle; the flow bar never checks the Before/after step.

type Count = { before: number; after: number };
type Average = { before: string | null; after: string | null };
type BeforeAfter = {
  aisles: { aisle: string; occupied: Count; empty_best: Count; fast_best_column: Average }[];
  total: { empty_best: Count; fast_best_column: Average };
};

const NO_MOVES = "No moves yet: before and after are the same.";
const n = (value: number) => value.toLocaleString("en-US");

test("uj1 before/after shows a manual move", async ({ page, request }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const planId = (await createSamplePlan(request, `Before after ${randomUUID().slice(0, 8)}`)).id;
  const rows = await locationRows(request, planId);
  // A part stored at one location only, and an empty location in another aisle.
  let detail: Detail | undefined;
  for (const row of rows) {
    if (row.contents.length !== 1) continue;
    const candidate = await partDetail(request, planId, row.contents[0].part);
    if (candidate.other_locations.length === 0 && candidate.current_location?.code === row.location.code) {
      detail = candidate;
      break;
    }
  }
  expect(detail).toBeDefined();
  const part = detail!.part;
  const source = detail!.current_location!;
  const target = rows.find((row) => !row.occupied && row.location.aisle !== source.aisle)!.location;
  const fresh = await getJson<BeforeAfter>(request, `/api/plans/${planId}/before-after`);
  const occupied = (aisle: string) => fresh.aisles.find((row) => row.aisle === aisle)!.occupied.before;

  await page.goto(`/plans/${planId}/before-after`);
  const main = page.getByRole("main");
  const nav = page.getByRole("navigation", { name: "Plan steps" });
  await expect(main.getByRole("heading", { name: "Before/after" })).toBeVisible();
  await expect(main.getByText(NO_MOVES, { exact: true })).toBeVisible();
  // Before/after is not a flow step: the flow bar has no link to it and marks no step as current.
  await expect(nav.getByRole("link", { name: /Before\/after/ })).toHaveCount(0);
  await expect(nav.locator("[aria-current]")).toHaveCount(0);
  const table = main.getByRole("table", { name: "Before/after" });
  await expect(aisleRow(table, source.aisle).locator('[data-count="occupied"]')).toHaveText(
    `${n(occupied(source.aisle))} → ${n(occupied(source.aisle))}`,
  );

  // Client-side navigation keeps the cached Before/after query, so it must refetch after the move.
  await nav.getByRole("link", { name: /Parts\s*, step 6/ }).click();
  await expect(page).toHaveURL(new RegExp(`/plans/${planId}/parts$`));
  const field = main.getByRole("searchbox", { name: "Search parts and locations" });
  await field.click();
  await page.keyboard.type(part);
  await main.locator(`[data-search-part="${part}"]`).click();
  const panel = page.getByRole("complementary", { name: part });
  await moveFromPanel(page, panel, part, source.code, target.code);

  await openPlate(page, "B/A");
  await expect(page).toHaveURL(new RegExp(`/plans/${planId}/before-after$`));
  await expect(table).toBeVisible();
  await expect(main.getByText(NO_MOVES, { exact: true })).toHaveCount(0);
  const sourceRow = aisleRow(table, source.aisle);
  const targetRow = aisleRow(table, target.aisle);
  await expect(sourceRow.locator("td").nth(2)).toContainText(part);
  await expect(targetRow.locator("td").nth(1)).toContainText(part);
  await expect(sourceRow.locator('[data-count="occupied"]')).toHaveText(
    `${n(occupied(source.aisle))} → ${n(occupied(source.aisle) - 1)}`,
  );
  await expect(targetRow.locator('[data-count="occupied"]')).toHaveText(
    `${n(occupied(target.aisle))} → ${n(occupied(target.aisle) + 1)}`,
  );

  // One tab stop; ↑/↓ move between rows.
  const first = table.locator("tbody tr").first();
  await first.focus();
  await page.keyboard.press("ArrowDown");
  await expect(table.locator("tbody tr").nth(1)).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(first).toBeFocused();
  await expect(table.locator('tbody tr[tabindex="0"]')).toHaveCount(1);
});


test("uj1 fr24 fr37 before/after shows the empty best locations and the fast-moving parts' average column", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const planId = (await createSamplePlan(request, `Rule 1 measures ${randomUUID().slice(0, 8)}`)).id;
  await postCommand(request, planId, { type: "set_best_mark", mark: { kind: "aisle", aisle: "A" } });
  await postCommand(request, planId, { type: "run" });
  await postCommand(request, planId, { type: "apply_all" });
  const view = await getJson<BeforeAfter>(request, `/api/plans/${planId}/before-after`);
  const { empty_best: emptyBest, fast_best_column: average } = view.total;
  // The page shows the server's numbers as they are: counts with thousands separators, the
  // averages with their one decimal, a dash where there is none.
  const avg = (value: string | null) => (value === null ? "—" : Number(value).toLocaleString("en-US", { minimumFractionDigits: 1 }));

  await page.goto(`/plans/${planId}/before-after`);
  const table = page.getByRole("main").getByRole("table", { name: "Before/after" });
  await expect(table.getByRole("columnheader", { name: "Empty best locations" })).toBeVisible();
  await expect(table.getByRole("columnheader", { name: "Fast-moving, average column" })).toBeVisible();
  const total = aisleRow(table, "Total");
  await expect(total.locator('[data-count="empty_best"]')).toHaveText(`${n(emptyBest.before)} → ${n(emptyBest.after)}`);
  await expect(total.locator('[data-count="fast_best_column"]')).toHaveText(`${avg(average.before)} → ${avg(average.after)}`);
  for (const row of view.aisles) {
    const cells = aisleRow(table, row.aisle);
    await expect(cells.locator('[data-count="empty_best"]')).toHaveText(
      `${n(row.empty_best.before)} → ${n(row.empty_best.after)}`,
    );
    await expect(cells.locator('[data-count="fast_best_column"]')).toHaveText(
      `${avg(row.fast_best_column.before)} → ${avg(row.fast_best_column.after)}`,
    );
  }
});
