import { randomUUID } from "node:crypto";

import { expect, test } from "./support/test";

import { createSamplePlan } from "./support/sample-plan";

// UJ-7 and UJ-6: the planner finds a part or a location with the search field, opens a part's
// panel from a search result, a roster row or the pick groups table, and follows a location chip
// to the Locations wall (Story 2.6, Story 10.3; FR-13, FR-15, FR-20, UX-DR8, UX-DR11, UX-DR24, UX-DR25).

type Ref = { code: string; aisle: string };
type Threshold = { min_picks: number; max_picks: number | null };
type Detail = {
  part: string;
  picks: number;
  class_threshold: Threshold;
  current_location: Ref | null;
  pick_groups: { partner: { part: string }; shared_jobs: number }[];
};
type Search = {
  parts: { part: string }[];
  locations: { location: Ref }[];
};

function picksLine(detail: Detail): string {
  const { min_picks: min, max_picks: max } = detail.class_threshold;
  const threshold = max === null ? `${min} or more` : min === max ? `${min}` : `${min}–${max}`;
  const noun = detail.picks === 1 ? "pick" : "picks";
  return `${detail.picks.toLocaleString("en-US")} ${noun} in the period (${threshold})`;
}

test("uj7 searches for a part, opens its panel and closes it with Esc", async ({ page, request }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const planId = (await createSamplePlan(request, `Panel ${randomUUID().slice(0, 8)}`)).id;
  const search = (await (await request.get(`/api/plans/${planId}/search?q=oil%20filter`)).json()) as Search;
  expect(search.parts.length).toBeGreaterThan(0);
  const firstPart = search.parts[0].part;
  const detail = (await (await request.get(`/api/plans/${planId}/parts/${encodeURIComponent(firstPart)}`)).json()) as Detail;

  await page.goto(`/plans/${planId}/parts`);
  const main = page.getByRole("main");
  await expect(main.getByRole("table", { name: "Parts" }).locator("tbody tr").first()).toBeVisible();

  // Ctrl+/ focuses the field; a plain "/" never does.
  const field = main.getByRole("searchbox", { name: "Search parts and locations" });
  await main.getByRole("heading", { name: "Parts", level: 1 }).click();
  await page.keyboard.press("/");
  await expect(field).not.toBeFocused();
  await page.keyboard.press("Control+/");
  await expect(field).toBeFocused();

  await page.keyboard.type("oil filter");
  const results = main.getByRole("region", { name: "Search results" });
  await expect(results.getByRole("heading", { name: "Parts" })).toBeVisible();
  await expect(results.getByRole("heading", { name: "Locations" })).toBeVisible();
  const partButton = results.locator(`[data-search-part="${firstPart}"]`);
  await expect(partButton).toBeVisible();
  // Opening the panel is client view state: it never waits on a server render of the page.
  const pageRenders: string[] = [];
  const onRequest = (req: { url(): string }) => {
    if (req.url().includes("_rsc=") && req.url().includes(`/plans/${planId}/parts`)) pageRenders.push(req.url());
  };
  page.on("request", onRequest);
  await partButton.click();

  await expect(page).toHaveURL(new RegExp(`/plans/${planId}/parts\\?part=${encodeURIComponent(firstPart)}$`));
  await expect(results).toHaveCount(0);
  await expect(field).toHaveValue("oil filter");
  const panel = page.getByRole("complementary", { name: firstPart });
  const heading = panel.getByRole("heading", { name: firstPart, level: 2 });
  await expect(heading).toBeFocused();
  await expect(panel.locator("[data-picks-line]")).toHaveText(picksLine(detail));
  if (detail.current_location) {
    await expect(panel.locator(`[data-location-chip="${detail.current_location.code}"]`)).toBeVisible();
  } else {
    await expect(panel).toContainText("No current location (no stock above zero)");
  }

  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/plans/${planId}/parts$`));
  await expect(field).toBeFocused();
  page.off("request", onRequest);
  expect(pageRenders).toEqual([]);

  // Esc clears the field, then blurs it.
  await page.keyboard.press("Escape");
  await expect(field).toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(field).not.toBeFocused();

  // No match.
  await field.fill("zzzz");
  await expect(main.getByText("No part or location matches “zzzz”.", { exact: true })).toBeVisible();
  await field.fill("");

  // A roster row click opens a panel; its chip opens the Locations wall at that location with its
  // dialog pinned and focus on its first action (Story 10.3).
  const rows = main.getByRole("table", { name: "Parts" }).locator("tbody tr");
  const roster = (await (await request.get(`/api/plans/${planId}/parts`)).json()) as {
    parts: { part: string; current_location: Ref | null }[];
  };
  const stocked = roster.parts.find((row) => row.current_location !== null)!;
  const index = roster.parts.indexOf(stocked);
  await rows.nth(index).locator("td").first().click();
  await expect(page).toHaveURL(new RegExp(`\\?part=${encodeURIComponent(stocked.part)}$`));
  const rowPanel = page.getByRole("complementary", { name: stocked.part });
  await expect(rowPanel.getByRole("heading", { name: stocked.part, level: 2 })).toBeFocused();
  const location = stocked.current_location!;
  await rowPanel.locator(`[data-location-chip="${location.code}"]`).click();
  const chipDialog = page.getByRole("dialog", { name: location.code });
  await expect(chipDialog).toBeVisible();
  await expect(chipDialog.locator("button, a[href]").first()).toBeFocused();
  // Once the dialog is pinned the URL drops `loc` (epic-10 retro item 86).
  await expect(page).toHaveURL(new RegExp(`/plans/${planId}/locations\\?aisle=${location.aisle}$`));

  // A location search on the Locations page opens the wall at that aisle with the dialog pinned.
  const locationsSearch = (await (await request.get(`/api/plans/${planId}/search?q=a-01-01`)).json()) as Search;
  const target = locationsSearch.locations[0].location;
  const locField = page.getByRole("main").getByRole("searchbox", { name: "Search parts and locations" });
  await page.keyboard.press("Control+/");
  await expect(locField).toBeFocused();
  await page.keyboard.type("a-01-01");
  await page.locator(`[data-search-location="${target.code}"]`).click();
  await expect(page.getByRole("dialog", { name: target.code })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/plans/${planId}/locations\\?aisle=${target.aisle}$`));

  // The part panel on the table: opened from a part result, kept across an aisle change, closed
  // with Esc back to the search field.
  await page.getByRole("main").getByRole("button", { name: "Open as list" }).click();
  await expect(page).toHaveURL(new RegExp(`/plans/${planId}/locations\\?aisle=${target.aisle}&mode=list$`));
  await locField.fill("oil filter");
  await page.locator(`[data-search-part="${firstPart}"]`).click();
  // Opening keeps the view state already in the URL.
  await expect(page).toHaveURL(
    new RegExp(`/plans/${planId}/locations\\?aisle=${target.aisle}&mode=list&part=${encodeURIComponent(firstPart)}$`),
  );
  const listAisle = target.aisle;
  const locPanel = page.getByRole("complementary", { name: firstPart });
  await expect(locPanel).toBeVisible();
  const otherAisle = (await (await request.get(`/api/plans/${planId}/locations`)).json()) as {
    aisles: { aisle: string }[];
  };
  const nextAisle = otherAisle.aisles.find((entry) => entry.aisle !== listAisle)!.aisle;
  await page.getByRole("main").getByLabel("Aisle", { exact: true }).selectOption(nextAisle);
  await expect(page).toHaveURL(new RegExp(`aisle=${nextAisle}&mode=list&part=${encodeURIComponent(firstPart)}$`));
  await expect(locPanel).toBeVisible();
  await locPanel.getByRole("heading", { name: firstPart, level: 2 }).focus();
  await page.keyboard.press("Escape");
  await expect(locPanel).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/plans/${planId}/locations\\?aisle=${nextAisle}&mode=list$`));
  await expect(locField).toBeFocused();
});

test("uj6 opens a pick-group part's panel", async ({ page, request }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const planId = (await createSamplePlan(request, `Panel groups ${randomUUID().slice(0, 8)}`)).id;
  const groups = (await (await request.get(`/api/plans/${planId}/pick-groups`)).json()) as {
    pick_groups: { part_a: { part: string }; part_b: { part: string } }[];
  };
  const part = groups.pick_groups[0].part_a.part;
  const detail = (await (await request.get(`/api/plans/${planId}/parts/${encodeURIComponent(part)}`)).json()) as Detail;
  expect(detail.pick_groups.length).toBeGreaterThan(0);

  await page.goto(`/plans/${planId}/pick-groups`);
  const main = page.getByRole("main");
  const opener = main.getByRole("table", { name: "Pick groups" }).locator(`[data-open-part="${part}"]`).first();
  await opener.click();
  await expect(page).toHaveURL(new RegExp(`/plans/${planId}/pick-groups\\?part=${encodeURIComponent(part)}$`));
  const panel = page.getByRole("complementary", { name: part });
  await expect(panel.getByRole("heading", { name: part, level: 2 })).toBeFocused();
  const partners = panel.locator("[data-partner]");
  await expect(partners).toHaveCount(detail.pick_groups.length);
  await expect(partners.first()).toHaveAttribute("data-partner", detail.pick_groups[0].partner.part);
  await expect(partners.first()).toContainText(`${detail.pick_groups[0].shared_jobs} shared jobs`);

  await panel.getByRole("button", { name: "Close part panel" }).click();
  await expect(panel).toHaveCount(0);
  await expect(opener).toBeFocused();

  // Browser Back closes a panel opened in the page, without reloading it.
  await page.evaluate(() => Object.assign(window, { __samePage: true }));
  await opener.click();
  await expect(page).toHaveURL(new RegExp(`/plans/${planId}/pick-groups\\?part=${encodeURIComponent(part)}$`));
  await expect(panel).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`/plans/${planId}/pick-groups$`));
  await expect(panel).toHaveCount(0);
  expect(await page.evaluate(() => (window as { __samePage?: boolean }).__samePage)).toBe(true);

  // A direct load of `?part=` shows the panel.
  await page.goto(`/plans/${planId}/pick-groups?part=${encodeURIComponent(part)}`);
  await main.getByRole("table", { name: "Pick groups" }).waitFor();
  await expect(panel.getByRole("heading", { name: part, level: 2 })).toBeVisible();
  await expect(panel.locator("[data-partner]")).toHaveCount(detail.pick_groups.length);
});

test("uj7 search waits for typing to pause and a late older answer never replaces a newer one", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const planId = (await createSamplePlan(request, `Debounce ${randomUUID().slice(0, 8)}`)).id;
  await page.goto(`/plans/${planId}/parts`);
  const main = page.getByRole("main");
  await expect(main.getByRole("table", { name: "Parts" }).locator("tbody tr").first()).toBeVisible();
  const field = main.getByRole("searchbox", { name: "Search parts and locations" });

  // The answer to "oil" is held back until a newer query has been answered.
  const queries: string[] = [];
  let releaseOil: () => void = () => {};
  const oilHeld = new Promise<void>((resolve) => (releaseOil = resolve));
  await page.route(`**/api/plans/${planId}/search?**`, async (route) => {
    const q = new URL(route.request().url()).searchParams.get("q") ?? "";
    queries.push(q);
    if (q === "oil") await oilHeld;
    // The page may have cancelled the outdated "oil" request meanwhile (epic-6 retro item 50).
    await route.continue().catch(() => {});
  });

  // How the "oil" request ends: answered late, or cancelled by the page once "zzzz" takes over
  // (queries pass their abort signal, epic-6 retro item 50). Listened for before either can happen.
  const isOil = (url: string) => url.includes("q=oil");
  // The losing wait times out later; it must not reject unhandled.
  const settled = (wait: Promise<unknown>) => wait.then(() => true, () => false);
  const oilEnded = Promise.race([
    settled(page.waitForResponse((response) => isOil(response.url()))),
    settled(page.waitForEvent("requestfailed", (failed) => isOil(failed.url()))),
  ]);

  // A burst of keystrokes sends one request, for the whole query.
  await field.click();
  await page.keyboard.type("oil", { delay: 30 });
  await expect.poll(() => queries).toEqual(["oil"]);

  // A newer query is answered while "oil" is still held back.
  await field.fill("zzzz");
  const results = main.getByRole("region", { name: "Search results" });
  const noMatch = results.getByText("No part or location matches “zzzz”.", { exact: true });
  await expect(noMatch).toBeVisible();
  expect(queries).toEqual(["oil", "zzzz"]);

  // The "oil" request ends (answered late, or already cancelled); the field still shows the answer
  // to "zzzz".
  releaseOil();
  expect(await oilEnded).toBe(true);
  await expect(noMatch).toBeVisible();
  await expect(results.locator("[data-search-part]")).toHaveCount(0);
});

test("uj6 retro86 a link to the same location reopens its wall dialog after it was closed", async ({ page, request }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const planId = (await createSamplePlan(request, `Relink ${randomUUID().slice(0, 8)}`)).id;
  const found = (await (await request.get(`/api/plans/${planId}/search?q=a-01-01`)).json()) as Search;
  const target = found.locations[0].location;

  // A search result opens the wall at that location with its dialog pinned.
  await page.goto(`/plans/${planId}/locations`);
  const field = page.getByRole("main").getByRole("searchbox", { name: "Search parts and locations" });
  await field.fill(target.code);
  await page.locator(`[data-search-location="${target.code}"]`).click();
  const dialog = page.getByRole("dialog", { name: target.code });
  await expect(dialog).toBeVisible();
  // Once pinned, the URL drops `loc` and keeps the aisle (epic-10 retro item 86).
  const pinned = new RegExp(`/plans/${planId}/locations\\?aisle=${target.aisle}$`);
  await expect(page).toHaveURL(pinned);

  // Esc closes it.
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(pinned);

  // The same link again adds `loc` again: the dialog opens again, and `loc` leaves again.
  await field.fill("");
  await field.fill(target.code);
  await expect(page.locator(`[data-search-location="${target.code}"]`)).toHaveAttribute(
    "href",
    `/plans/${planId}/locations?aisle=${target.aisle}&loc=${encodeURIComponent(target.code)}`,
  );
  await page.locator(`[data-search-location="${target.code}"]`).click();
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("button, a[href]").first()).toBeFocused();
  await expect(page).toHaveURL(pinned);
});
