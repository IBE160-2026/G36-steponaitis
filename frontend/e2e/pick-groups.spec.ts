import { randomUUID } from "node:crypto";

import { expect, test } from "./support/test";

import { createSamplePlan } from "./support/sample-plan";

// UJ-6: the planner opens the Pick groups step and reads which parts are picked together and
// where each part is and whether each pair sits in the same aisle (Story 2.5; FR-20, UX-DR29).

type Ref = { code: string };
type Part = { part: string; description: string; current_location: Ref | null; other_locations: Ref[]; aisle: string | null };
type Row = { part_a: Part; part_b: Part; shared_jobs: number; same_aisle: boolean };
type View = { version: number; pick_groups: Row[] };

test("uj6 checks which parts are picked together on the pick groups table", async ({ page, request }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  const planId = (await createSamplePlan(request, `Pick groups ${randomUUID().slice(0, 8)}`)).id;
  const api = await request.get(`/api/plans/${planId}/pick-groups`);
  expect(api.status()).toBe(200);
  const view = (await api.json()) as View;
  expect(view.pick_groups.length).toBeGreaterThan(0);

  await page.goto(`/plans/${planId}/overview`);
  const nav = page.getByRole("navigation", { name: "Plan steps" });
  await nav.getByRole("link", { name: /^\d*Pick groups/ }).click();
  await expect(page).toHaveURL(new RegExp(`/plans/${planId}/pick-groups$`));

  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Overview of parts often picked together", level: 1 })).toBeVisible();
  const count = view.pick_groups.length;
  const countLine = `${count.toLocaleString("en-US")} ${count === 1 ? "pick group" : "pick groups"}`;
  await expect(main.getByText(countLine, { exact: true })).toBeVisible();

  const body = main.getByRole("table", { name: "Pick groups" }).locator("tbody tr");
  await expect(body).toHaveCount(count);

  const first = view.pick_groups[0];
  const firstRow = body.first();
  await expect(firstRow).toContainText(first.part_a.part);
  await expect(firstRow).toContainText(first.part_b.part);
  await expect(firstRow.getByRole("cell").nth(2)).toHaveText(first.shared_jobs.toLocaleString("en-US"));
  await expect(firstRow.locator("[data-same-aisle]")).toHaveText(first.same_aisle ? "Same aisle" : "Different aisles");

  await expect(main.getByRole("columnheader", { name: "Location of part A" })).toBeVisible();
  await expect(main.getByRole("columnheader", { name: "Location of part B" })).toBeVisible();
  // The current location's code, then the part's other stocked locations when it has any.
  const locationText = (part: Part) => {
    if (part.current_location === null) return "No current location";
    const others = part.other_locations.map((ref) => ref.code);
    const label = others.length === 1 ? "Other location" : "Other locations";
    return part.current_location.code + (others.length > 0 ? `${label}: ${others.join(", ")}` : "");
  };
  const locationsA = await body.locator("td:nth-child(4)").allTextContents();
  const locationsB = await body.locator("td:nth-child(5)").allTextContents();
  expect(locationsA).toEqual(view.pick_groups.map((row) => locationText(row.part_a)));
  expect(locationsB).toEqual(view.pick_groups.map((row) => locationText(row.part_b)));
  expect(view.pick_groups.some((row) => row.part_a.current_location !== null)).toBe(true);
  // The sample data has pick-group parts stocked in several locations: each shows its other locations.
  const withOthers = view.pick_groups.flatMap((row) => [row.part_a, row.part_b]).filter((part) => part.other_locations.length > 0);
  expect(withOthers.length).toBeGreaterThan(0);
  await expect(body.locator("[data-other-locations]")).toHaveCount(withOthers.length);

  const cells = await body.locator("[data-same-aisle]").allTextContents();
  expect(cells).toEqual(view.pick_groups.map((row) => (row.same_aisle ? "Same aisle" : "Different aisles")));
});
