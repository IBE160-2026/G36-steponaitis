import { randomUUID } from "node:crypto";

import { gridButton, launcher, planReady, searchField, STEPS } from "./support/launcher";
import { getJson, planVersion, type RosterRow } from "./support/plan-api";
import { createSamplePlan } from "./support/sample-plan";
import { type APIRequestContext, expect, pressTab, test, toasts } from "./support/test";

// UJ-8 (Story 6.5; UX-DR7, UX-DR8): the planner opens the launcher from the keyboard or the grid
// button, reads the flow map, and jumps to a step, runs an action or opens another saved plan.

async function command(request: APIRequestContext, planId: string, body: Record<string, unknown>) {
  const response = await request.post(`/api/plans/${planId}/commands`, {
    data: { command_id: randomUUID(), base_version: await planVersion(request, planId), ...body },
    headers: { "Sec-Fetch-Site": "same-origin" },
    timeout: 60_000,
  });
  expect(response.status(), await response.text()).toBe(200);
}

test.describe("uj8 launcher", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  test("uj8 ctrl+k opens the launcher and esc returns focus", async ({ page, request }) => {
    test.setTimeout(90_000);
    const plan = await createSamplePlan(request, `Launcher ${randomUUID().slice(0, 8)}`);
    await page.goto(`/plans/${plan.id}/parts`);
    const field = page.getByRole("main").getByRole("searchbox", { name: "Search parts and locations" });
    await planReady(page);
    await field.focus();
    await expect(field).toBeFocused();

    await page.keyboard.press("Control+k");
    await expect(launcher(page)).toBeVisible();
    await expect(searchField(page)).toBeFocused();
    await expect(searchField(page)).toHaveValue("");
    await expect(page.locator("#content")).toHaveAttribute("inert", "");
    await expect(searchField(page)).toHaveAccessibleDescription(/Actions are found by search/);
    // The toolbar is inert (and hidden from the accessibility tree), so find the button by its label.
    await expect(page.locator('button[aria-label="Open the launcher"]')).toHaveAttribute("aria-expanded", "true");

    for (const name of STEPS) {
      await expect(launcher(page).getByRole("group", { name, exact: true })).toBeVisible();
    }
    const parts = launcher(page).getByRole("group", { name: "Parts", exact: true });
    await expect(parts.getByText("You are here")).toBeVisible();
    await expect(parts.getByText(/^[\d,]+ parts$/)).toBeVisible();
    // Categories (Story 13.2) is step column 4, between Recommendations and Pick groups.
    const categories = launcher(page).getByRole("group", { name: "Categories", exact: true });
    const cat = categories.getByRole("link", { name: /CAT/ });
    await expect(cat).toHaveAttribute("href", `/plans/${plan.id}/categories`);
    await expect(categories).toContainText("Keyword rules and aisle categories");
    // Overview and Before/after are not steps: they are the Views beside Location labels (Story 14.1).
    for (const name of ["Overview", "Before/after"]) {
      await expect(launcher(page).getByRole("group", { name, exact: true })).toHaveCount(0);
    }
    const views = launcher(page).getByRole("group", { name: "Views", exact: true });
    await expect(views.getByRole("link")).toHaveCount(3);
    const overview = views.getByRole("link", { name: "Overview", exact: true });
    const beforeAfter = views.getByRole("link", { name: "Before/after", exact: true });
    await expect(overview).toHaveAttribute("href", `/plans/${plan.id}/overview`);
    await expect(beforeAfter).toHaveAttribute("href", `/plans/${plan.id}/before-after`);
    const lbl = views.getByRole("link", { name: "Location labels", exact: true });
    await expect(lbl).toHaveAttribute("href", `/plans/${plan.id}/labels`);
    await expect(lbl).not.toHaveAttribute("aria-disabled");
    await expect(lbl).not.toContainText("Coming in stage 2");
    await expect(launcher(page).getByRole("button", { name: /Location labels/ })).toHaveCount(0);
    // ↓ on Overview moves to Before/after inside the Views group.
    await overview.focus();
    await page.keyboard.press("ArrowDown");
    await expect(beforeAfter).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(launcher(page)).toBeHidden();
    await expect(gridButton(page)).toBeFocused();
    await expect(page.locator("#content")).not.toHaveAttribute("inert");
    await expect(gridButton(page)).toHaveAttribute("aria-expanded", "false");

    // Close closes the drawer and returns focus to the grid button.
    await gridButton(page).click();
    await expect(launcher(page)).toBeVisible();
    await launcher(page).getByRole("button", { name: "Close", exact: true }).click();
    await expect(launcher(page)).toBeHidden();
    await expect(gridButton(page)).toBeFocused();
    await expect(page.locator("#content")).not.toHaveAttribute("inert");

    // Enter on Location labels opens the labels on the first aisle (Story 14.1).
    await page.keyboard.press("Control+k");
    await expect(launcher(page)).toBeVisible();
    await launcher(page).getByRole("link", { name: "Location labels", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/plans/${plan.id}/labels\\?aisle=[^&]+$`));
  });

  test("uj8 types mov and opens the move list with the keyboard only", async ({ page, request }) => {
    test.setTimeout(90_000);
    const plan = await createSamplePlan(request, `Launcher ${randomUUID().slice(0, 8)}`);
    await page.goto(`/plans/${plan.id}/overview`);
    await planReady(page);

    await page.keyboard.press("Control+k");
    await expect(searchField(page)).toBeFocused();
    await page.keyboard.type("mov");
    const first = launcher(page).getByRole("option").first();
    await expect(first).toContainText("Move list");
    await expect(first).toHaveAttribute("aria-selected", "true");
    await expect(searchField(page)).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/plans/${plan.id}/print$`));
    await expect(launcher(page)).toBeHidden();
    await expect(page.getByRole("heading", { name: "Move list", level: 1 })).toBeVisible();

    // On `/print` the launcher marks Move list as the current step.
    await page.keyboard.press("Control+k");
    await expect(launcher(page)).toBeVisible();
    const moveList = launcher(page).getByRole("group", { name: "Move list", exact: true });
    await expect(moveList.getByText("You are here")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(launcher(page)).toBeHidden();
  });

  test("uj8 types rec and opens recommendations", async ({ page, request }) => {
    test.setTimeout(90_000);
    const plan = await createSamplePlan(request, `Launcher ${randomUUID().slice(0, 8)}`);
    await page.goto(`/plans/${plan.id}/overview`);
    await planReady(page);

    await page.keyboard.press("Control+k");
    await page.keyboard.type("xyz");
    await expect(launcher(page).getByText("No feature or saved plan matches “xyz”.")).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(launcher(page)).toBeVisible();

    // Esc closes the drawer even with text in the search field; it opens again with an empty search.
    await page.keyboard.press("Escape");
    await expect(launcher(page)).toBeHidden();
    await expect(gridButton(page)).toBeFocused();
    await page.keyboard.press("Control+k");
    await expect(searchField(page)).toHaveValue("");
    await expect(launcher(page).getByRole("group", { name: "Locations", exact: true })).toBeVisible();
    await page.keyboard.type("REC");
    await expect(launcher(page).getByRole("option").first()).toContainText("Recommendations");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/plans/${plan.id}/recommendations$`));
    await expect(launcher(page)).toBeHidden();
  });

  test("uj8 the recommendations column lists no actions and search runs a round", async ({ page, request }) => {
    test.setTimeout(120_000);
    const plan = await createSamplePlan(request, `Launcher ${randomUUID().slice(0, 8)}`);
    await page.goto(`/plans/${plan.id}/overview`);
    await planReady(page);

    await gridButton(page).click();
    await expect(searchField(page)).toBeFocused();
    // The column ends at its count line: the step link is its only control.
    const rec = launcher(page).getByRole("group", { name: "Recommendations", exact: true });
    await expect(rec.getByText("Round 0 · 0 to apply")).toBeVisible();
    await expect(rec.getByRole("button")).toHaveCount(0);
    await expect(launcher(page).getByRole("button", { name: /^Run round/ })).toHaveCount(0);
    const recLink = rec.getByRole("link", { name: /REC/ });
    // Off the step (Overview open), REC has no plate until it gets the focus.
    await expect(recLink).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    // Close, then Locations, Best locations, Recommendations: the fourth Tab from the search field.
    await pressTab(page);
    await expect(launcher(page).getByRole("button", { name: "Close", exact: true })).toBeFocused();
    for (let i = 0; i < 3; i += 1) await pressTab(page);
    await expect(recLink).toBeFocused();
    // The focused step stands on the white plate.
    await expect(recLink).toHaveCSS("background-color", "rgb(255, 255, 255)");

    // Ctrl+K in the open drawer returns to the search field; the action is found there.
    await page.keyboard.press("Control+k");
    await expect(searchField(page)).toBeFocused();
    await page.keyboard.type("run round");
    const first = launcher(page).getByRole("option").first();
    await expect(first).toContainText("Run round 1");
    await expect(first).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(new RegExp(`/plans/${plan.id}/recommendations`));
    await expect(page.getByRole("main").getByTestId("round-chip")).toHaveText("Round 1", { timeout: 30_000 });
    await expect(toasts(page).getByText(/^Recommendations, round 1, /)).toBeVisible();
  });

  test("uj8 opens another saved plan", async ({ page, request }) => {
    test.setTimeout(120_000);
    const suffix = randomUUID().slice(0, 8);
    const open = await createSamplePlan(request, `Open ${suffix}`);
    const other = await createSamplePlan(request, `Other launcher ${suffix}`);
    await page.goto(`/plans/${open.id}/overview`);
    await planReady(page);

    await page.keyboard.press("Control+k");
    await page.keyboard.type(`launcher ${suffix}`);
    const option = launcher(page).getByRole("option", { name: other.name });
    await expect(option).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/plans/${other.id}(/|$)`));
    await expect(launcher(page)).toBeHidden();
  });

  test("uj8 retro51 the step on screen keeps its view query", async ({ page, request }) => {
    test.setTimeout(90_000);
    const plan = await createSamplePlan(request, `Launcher ${randomUUID().slice(0, 8)}`);
    const here = `/plans/${plan.id}/locations?aisle=B&mode=list`;
    const atHere = new RegExp(`/plans/${plan.id}/locations\\?aisle=B&mode=list$`);
    await page.goto(here);
    await planReady(page);
    await expect(page).toHaveURL(atHere);

    // Typed LOC → Enter on Locations, the step on screen: the drawer closes, the page stays.
    await page.keyboard.press("Control+k");
    await expect(searchField(page)).toBeFocused();
    await page.keyboard.type("LOC");
    await expect(launcher(page).getByRole("option").first()).toContainText("Locations");
    await page.keyboard.press("Enter");
    await expect(launcher(page)).toBeHidden();
    await expect(gridButton(page)).toBeFocused();
    await expect(page).toHaveURL(atHere);
    const storedView = () => page.evaluate((key) => localStorage.getItem(key), `swp:plan:${plan.id}:view`);
    await expect.poll(storedView).toBe(JSON.stringify({ step: "locations", query: { aisle: "B", mode: "list" } }));

    // The Locations link is the current URL; a click only closes the drawer.
    await page.keyboard.press("Control+k");
    const locations = launcher(page).getByRole("group", { name: "Locations", exact: true }).getByRole("link");
    await expect(locations).toHaveAttribute("href", here);
    await locations.click();
    await expect(launcher(page)).toBeHidden();
    await expect(page).toHaveURL(atHere);
    expect(await storedView()).toBe(JSON.stringify({ step: "locations", query: { aisle: "B", mode: "list" } }));

    // Another step still opens its own URL.
    await page.keyboard.press("Control+k");
    await page.keyboard.type("REC");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/plans/${plan.id}/recommendations$`));
  });

  test("uj8 retro51 a plan deleted elsewhere leaves switch plan when the launcher opens", async ({ page, request }) => {
    test.setTimeout(120_000);
    const suffix = randomUUID().slice(0, 8);
    const open = await createSamplePlan(request, `Open ${suffix}`);
    const other = await createSamplePlan(request, `Gone launcher ${suffix}`);
    await page.goto(`/plans/${open.id}/overview`);
    await planReady(page);

    await page.keyboard.press("Control+k");
    await page.keyboard.type(`launcher ${suffix}`);
    await expect(launcher(page).getByRole("option", { name: other.name })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(launcher(page)).toBeHidden();

    const response = await request.delete(`/api/plans/${other.id}`, { headers: { "Sec-Fetch-Site": "same-origin" } });
    expect(response.status(), await response.text()).toBe(204);

    // Opening the launcher refetches the saved plans: the deleted plan is no longer offered.
    await page.keyboard.press("Control+k");
    await page.keyboard.type(`launcher ${suffix}`);
    await expect(launcher(page).getByRole("option", { name: other.name })).toHaveCount(0);
    await expect(launcher(page).getByText(`No feature or saved plan matches “launcher ${suffix}”.`)).toBeVisible();
  });

  test("uj8 ux_dr16 apply all asks first and applies only on confirm", async ({ page, request }) => {
    test.setTimeout(120_000);
    const plan = await createSamplePlan(request, `Launcher ${randomUUID().slice(0, 8)}`);
    await command(request, plan.id, { type: "set_best_mark", mark: { kind: "aisle", aisle: "A" } });
    await command(request, plan.id, { type: "run" });
    const before = await planVersion(request, plan.id);
    await page.goto(`/plans/${plan.id}/overview`);
    await planReady(page);

    await page.keyboard.press("Control+k");
    await page.keyboard.type("apply all");
    await expect(launcher(page).getByRole("option").first()).toContainText(/^Apply all \(\d+\)…/);
    await page.keyboard.press("Enter");
    const confirm = page.getByRole("alertdialog", { name: "Apply all" });
    await expect(confirm).toBeVisible();
    await expect(launcher(page)).toHaveCount(0);
    // Ctrl+K is ignored while another modal dialog is open.
    await page.keyboard.press("Control+k");
    await expect(launcher(page)).toHaveCount(0);
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(confirm).toBeHidden();
    await expect(gridButton(page)).toBeFocused();
    expect(await planVersion(request, plan.id)).toBe(before);

    await page.keyboard.press("Control+k");
    await page.keyboard.type("apply all");
    await page.keyboard.press("Enter");
    await confirm.getByRole("button", { name: "Apply all" }).click();
    await expect(page).toHaveURL(new RegExp(`/plans/${plan.id}/recommendations`));
    await expect(toasts(page).getByText(/^Applied \d+ recommendations? from round 1\./)).toBeVisible({ timeout: 30_000 });
  });

  test("uj8 a disabled action does not run from the keyboard", async ({ page, request }) => {
    test.setTimeout(90_000);
    const plan = await createSamplePlan(request, `Launcher ${randomUUID().slice(0, 8)}`);
    const before = await planVersion(request, plan.id);
    await page.goto(`/plans/${plan.id}/overview`);
    await planReady(page);

    await page.keyboard.press("Control+k");
    await page.keyboard.type("apply all");
    const option = launcher(page).getByRole("option").first();
    await expect(option).toContainText("Apply all (0)…");
    await expect(option).toHaveAttribute("aria-disabled", "true");
    await expect(option).toContainText("No open recommendations to apply.");
    await page.keyboard.press("Enter");
    await expect(launcher(page)).toBeVisible();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`/plans/${plan.id}/overview$`));
    expect(await planVersion(request, plan.id)).toBe(before);
  });

  test("uj8 ctrl+k is ignored while the manual move dialog is open", async ({ page, request }) => {
    test.setTimeout(90_000);
    const plan = await createSamplePlan(request, `Launcher ${randomUUID().slice(0, 8)}`);
    const roster = await getJson<{ parts: RosterRow[] }>(request, `/api/plans/${plan.id}/parts`);
    const part = roster.parts.find((row) => row.current_location !== null)!.part;
    await page.goto(`/plans/${plan.id}/parts?part=${encodeURIComponent(part)}`);
    await planReady(page);
    await page.getByRole("complementary", { name: part }).getByRole("button", { name: "Manual move…" }).click();
    const dialog = page.getByRole("dialog", { name: `Manual move · ${part}` });
    await expect(dialog.getByRole("combobox", { name: "To-location" })).toBeFocused();

    await page.keyboard.press("Control+k");
    await expect(launcher(page)).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("combobox", { name: "To-location" })).toBeFocused();
  });

  test("uj8 the steps sit on the tape from 1280px and wrap below it", async ({ page, request }) => {
    test.setTimeout(90_000);
    const plan = await createSamplePlan(request, `Launcher ${randomUUID().slice(0, 8)}`);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/plans/${plan.id}/recommendations`);
    await planReady(page);
    const tops = async () => {
      const ys = await Promise.all(
        STEPS.map(async (name) => (await launcher(page).getByRole("group", { name, exact: true }).boundingBox())?.y ?? -1),
      );
      expect(ys).not.toContain(-1);
      return ys;
    };
    const tape = launcher(page).locator("[data-tape]");
    const sentence = launcher(page).locator("#launcher-where");
    const noSideScroll = async () => {
      const [doc, drawer] = await page.evaluate(() => {
        const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
        return [
          document.documentElement.scrollWidth <= window.innerWidth,
          dialog !== null && dialog.scrollWidth <= dialog.clientWidth,
        ];
      });
      expect(doc && drawer).toBe(true);
    };

    // 1280px, the app's minimum width: one row of seven steps on the tape, with the "You are here" pin.
    await page.keyboard.press("Control+k");
    await expect(launcher(page)).toBeVisible();
    const pin = launcher(page).locator('[data-tag="You are here"]');
    await expect(pin).toBeVisible();
    expect(await pin.evaluate((el) => getComputedStyle(el, "::after").content)).toBe('"You are here"');
    await expect(tape).toBeVisible();
    await expect(sentence).toContainText("along the tape", { useInnerText: true });
    // Opened on Recommendations, the current step stands on the white plate while focus is in the search field.
    await expect(searchField(page)).toBeFocused();
    await expect(
      launcher(page).getByRole("group", { name: "Recommendations", exact: true }).getByRole("link", { name: /REC/ }),
    ).toHaveCSS("background-color", "rgb(255, 255, 255)");
    expect(new Set(await tops()).size).toBe(1);
    await noSideScroll();
    await page.keyboard.press("Escape");

    // Below 1280px the steps wrap into rows and the tape and its markers are gone.
    await page.setViewportSize({ width: 1024, height: 800 });
    await page.keyboard.press("Control+k");
    await expect(launcher(page)).toBeVisible();
    await expect(pin).toBeHidden();
    await expect(tape).toBeHidden();
    await expect(sentence).toBeVisible();
    // The clause is in the DOM but `display: none` below xl, so compare the rendered text.
    await expect(sentence).not.toContainText("along the tape", { useInnerText: true });
    expect(new Set(await tops()).size).toBeGreaterThan(1);
    await expect(launcher(page).getByRole("group", { name: "Recommendations", exact: true })).toContainText(
      "You are here",
    );
    await noSideScroll();
  });

  test("uj8 off a plan there is no launcher", async ({ page }) => {
    await page.goto("/plans");
    await expect(page.getByRole("heading", { name: "Saved plans", level: 1 })).toBeVisible();
    await expect(gridButton(page)).toHaveCount(0);
    await page.keyboard.press("Control+k");
    await expect(launcher(page)).toHaveCount(0);
  });
});
