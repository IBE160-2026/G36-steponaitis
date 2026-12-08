import { randomUUID } from "node:crypto";
import { join } from "node:path";

import { expect, type Locator, type Page, pressTab, test, toasts } from "./support/test";

import { getJson, locationRows, postCommand } from "./support/plan-api";
import {
  type CreatedPlan as Summary,
  createSamplePlan as createPlan,
  SAMPLE,
  SAMPLE_FILES as FILES,
} from "./support/sample-plan";

// UJ-1: after New Plan the planner lands on the overview (design B since 2026-12-05: figures, then
// the Settings panel with its link on the heading line and each class beside its rule), opens the
// settings and comes back to the plan from the saved-plans list at `/` (Story 1.9, Story 6.1; FR-7, FR-8, FR-9, FR-18, AD-12,
// AD-20, UX-DR5/6/21/22). The list itself is covered by saved-plans.spec.ts (UJ-3). In Settings the
// planner changes the class limits and the pick-group minimum of the plan while it has no run and
// no move (FR-18, decided 2026-12-03).

const FAST_LABEL = "Fast-moving: lowest number of picks";
const MEDIUM_LABEL = "Medium-moving: lowest number of picks";
const SLOW_LABEL = "Slow-moving: lowest number of picks";
const PICK_GROUP_LABEL = "Pick group: lowest number of shared jobs";
const THIS_PLAN_ONLY = "Changes apply to this plan only. A new plan starts with the values in the config file.";
const NOT_SAVED = "The settings were not saved. The numbers you typed are still on the Settings page.";

type ClassCounts = { fast: number; medium: number; slow: number; dead: number };
type PlanFacts = {
  version: number;
  class_counts: ClassCounts;
  settings: Record<string, number>;
  settings_editable: boolean;
  move_count: number;
};

const STEP_COUNT = 7;

async function localDate(page: Page, instant: string): Promise<string> {
  return page.evaluate((value) => {
    const date = new Date(value);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }, instant);
}

/** The overview's class table, in order: each row's class name and part count. */
async function expectClassCounts(main: Locator, counts: number[]) {
  const rows = main.locator("tr[data-class]");
  await expect(rows).toHaveCount(4);
  for (const [index, name] of ["Fast-moving", "Medium-moving", "Slow-moving", "Dead stock"].entries()) {
    await expect(rows.nth(index).locator("th")).toHaveText(name);
    await expect(rows.nth(index).locator("[data-class-count]")).toHaveText(counts[index].toLocaleString("en-US"));
  }
}

function plate(page: Page) {
  return page.getByRole("banner").getByRole("button", { name: /Data as of/ });
}

test.describe("uj1 plan overview", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
  });

  test("uj1 opens the overview after import", async ({ page, request }) => {
    const name = `Overview ${randomUUID().slice(0, 8)}`;
    await page.goto("/plans/new");
    await page.getByLabel("Plan name").fill(name);
    await page.getByLabel("Locations", { exact: true }).setInputFiles(join(SAMPLE, FILES.locations));
    await page.getByLabel("Inventory", { exact: true }).setInputFiles(join(SAMPLE, FILES.inventory));
    await page.getByLabel("Transactions", { exact: true }).setInputFiles(join(SAMPLE, FILES.transactions));
    await page.getByRole("button", { name: "New Plan", exact: true }).click();

    await expect(page).toHaveURL(/\/plans\/[0-9a-f-]{36}\/overview$/, { timeout: 30_000 });
    const planId = page.url().split("/").at(-2)!;
    const summary = (await (await request.get(`/api/plans/${planId}`)).json()) as Summary;
    const uploaded = await localDate(page, summary.uploaded_at);

    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
    await expect(main.getByText("Data as of", { exact: true })).toBeVisible();
    await expect(main.getByText("2026-09-30", { exact: true })).toBeVisible();
    await expect(main.getByText(uploaded, { exact: true })).toBeVisible();
    await expect(main.getByText("2025-10-01 to 2026-09-30", { exact: true })).toBeVisible();
    // FR-22: the sample plan has no marks yet, so both best counts are 0.
    for (const [figure, term] of [
      ["best", "Best locations"],
      ["empty-best", "Empty best locations"],
    ]) {
      const tile = main.locator(`[data-overview-figure="${figure}"]`);
      await expect(tile.locator("dt")).toContainText(term);
      await expect(tile.locator("[data-figure-value]")).toHaveText("0");
    }
    await expect(main.locator('[data-overview-figure="classified"] [data-figure-value]')).toHaveText("1,545");
    await expectClassCounts(main, [80, 249, 580, 636]);
    // User decision 2026-12-05: the link to Settings is a button on the Settings heading line.
    const settingsLine = main.locator("[data-settings-heading-line]");
    await expect(settingsLine.getByRole("heading", { name: "Settings", level: 2 })).toBeVisible();
    await expect(settingsLine.getByRole("link", { name: "Edit settings", exact: true })).toBeVisible();
    await expect(main.getByText("24 or more picks")).toBeVisible();
    await expect(main.getByText("5 or more shared jobs")).toBeVisible();

    await expect(plate(page)).toContainText(name);
    await expect(plate(page)).toContainText("Data as of 2026-09-30 · round 0");
    await plate(page).hover();
    const tooltip = page.getByRole("tooltip");
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toHaveText(`Uploaded ${uploaded}`);
    await expect(plate(page)).toHaveAttribute("aria-describedby", (await tooltip.getAttribute("id"))!);

    const nav = page.getByRole("navigation", { name: "Plan steps" });
    // Overview is not a flow step: the flow bar marks no step as current and has no link to it.
    await expect(nav.locator("[aria-current]")).toHaveCount(0);
    const links = nav.getByRole("link");
    await expect(links).toHaveCount(STEP_COUNT);
    await expect(nav.getByRole("link", { name: /Overview/ })).toHaveCount(0);
    // On a new plan Locations (1), Pick groups (5) and Parts (6) are done.
    const doneSteps = [0, 4, 5];
    for (let index = 0; index < STEP_COUNT; index += 1) {
      const done = doneSteps.includes(index);
      await expect(links.nth(index)).toContainText(done ? `, step ${index + 1}, done` : `, step ${index + 1}`);
      if (!done) await expect(links.nth(index)).not.toContainText(", done");
    }
    await expect(links.nth(0)).toHaveAttribute("href", `/plans/${planId}/locations`);
    await expect(links.nth(3)).toHaveAttribute("href", `/plans/${planId}/categories`);
    await expect(links.nth(5)).toHaveAttribute("href", `/plans/${planId}/parts`);

    await plate(page).click();
    const menu = page.getByRole("menu");
    // UX-DR5 (Story 6.3): the menu ends with All saved plans and New Plan from this import.
    const items = menu.getByRole("menuitem");
    await expect(items.nth(-2)).toHaveText("All saved plans");
    await expect(items.nth(-1)).toHaveText("New Plan from this import");
    await menu.getByRole("menuitem", { name: "All saved plans" }).click();
    await expect(page).toHaveURL(/\/plans$/);
  });

  test("uj1 opens settings from the overview", async ({ page, request }) => {
    const plan = await createPlan(request, `Settings ${randomUUID().slice(0, 8)}`);
    await page.goto(`/plans/${plan.id}/overview`);
    await page.getByRole("main").getByRole("link", { name: "Edit settings", exact: true }).click();

    await expect(page).toHaveURL(new RegExp(`/plans/${plan.id}/settings$`));
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
    await expect(main.getByText(THIS_PLAN_ONLY)).toBeVisible();
    await expect(main.getByText("6–23 picks")).toBeVisible();
    // A plan without a run or a move: the four numbers are inputs holding the plan's own values.
    for (const [label, value] of [
      [FAST_LABEL, "24"],
      [MEDIUM_LABEL, "6"],
      [SLOW_LABEL, "1"],
      [PICK_GROUP_LABEL, "5"],
    ]) {
      await expect(main.getByLabel(label, { exact: true })).toHaveValue(value);
      await expect(main.getByLabel(label, { exact: true })).toBeEditable();
    }
    await expect(main.getByText("12 months", { exact: true })).toBeVisible();
    await expect(plate(page)).toContainText(plan.name);
    await expect(page.getByRole("navigation", { name: "Plan steps" }).locator("[aria-current]")).toHaveCount(0);
  });

  test("uj1 fr18 changes the fast-moving limit in settings and the class counts follow", async ({ page, request }) => {
    test.setTimeout(90_000);
    const plan = await createPlan(request, `Limits ${randomUUID().slice(0, 8)}`);
    const before = await getJson<PlanFacts>(request, `/api/plans/${plan.id}`);
    expect(before.class_counts).toEqual({ fast: 80, medium: 249, slow: 580, dead: 636 });
    expect(before.settings_editable).toBe(true);
    const commands: string[] = [];
    page.on("request", (sent) => {
      if (sent.method() === "POST" && sent.url().endsWith(`/api/plans/${plan.id}/commands`)) commands.push(sent.url());
    });

    await page.goto(`/plans/${plan.id}/settings`);
    const main = page.getByRole("main");
    const fast = main.getByLabel(FAST_LABEL, { exact: true });
    const medium = main.getByLabel(MEDIUM_LABEL, { exact: true });
    const save = main.getByRole("button", { name: "Save", exact: true });
    const discard = main.getByRole("button", { name: "Discard changes", exact: true });
    await expect(fast).toHaveValue("24");
    // Nothing typed yet: Save says why it is disabled.
    await expect(save).toHaveAttribute("aria-disabled", "true");
    await expect(save).toHaveAccessibleDescription("No changes to save.");

    // Keyboard: Tab walks the four labelled inputs in order, then Save and Discard changes.
    await fast.focus();
    await page.keyboard.press("Tab");
    await expect(medium).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(main.getByLabel(SLOW_LABEL, { exact: true })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(main.getByLabel(PICK_GROUP_LABEL, { exact: true })).toBeFocused();
    await pressTab(page);
    await expect(save).toBeFocused();
    for (const label of [FAST_LABEL, MEDIUM_LABEL, SLOW_LABEL, PICK_GROUP_LABEL]) {
      await expect(main.locator("label", { hasText: label })).toBeVisible();
    }

    // Limits out of order: the sentence shows under the lower limit, which gets the focus and is
    // described by it; nothing is sent.
    const outOfOrder = "The medium-moving limit must be lower than the fast-moving limit.";
    await fast.fill("6");
    await expect(main.getByText("6 or more picks", { exact: true })).toBeVisible();
    // No error shows before the first Save.
    await expect(main.getByText(outOfOrder, { exact: true })).toHaveCount(0);
    await expect(medium).not.toHaveAttribute("aria-invalid", "true");
    await fast.press("Enter");
    await expect(main.getByText(outOfOrder, { exact: true })).toBeVisible();
    // The sentence sits in a polite live region, so it is announced wherever the focus is.
    await expect(main.locator('[aria-live="polite"]').getByText(outOfOrder, { exact: true })).toBeVisible();
    await expect(medium).toBeFocused();
    await expect(medium).toHaveAttribute("aria-invalid", "true");
    await expect(medium).toHaveAccessibleDescription(new RegExp(`${outOfOrder}$`));
    await fast.fill("2.5");
    await expect(main.getByText("Enter a whole number from 1 to 1,000,000.", { exact: true })).toBeVisible();
    await expect(fast).toHaveAccessibleDescription(/Enter a whole number from 1 to 1,000,000\.$/);
    expect(commands).toHaveLength(0);

    // Discard changes puts the plan's own numbers back.
    await discard.click();
    await expect(fast).toHaveValue("24");
    await expect(main.getByText(outOfOrder, { exact: true })).toHaveCount(0);
    await expect(fast).not.toHaveAttribute("aria-invalid", "true");

    // Raise the fast-moving limit to 30: the ranges follow while typing.
    await fast.fill("30");
    await expect(main.getByText("30 or more picks", { exact: true })).toBeVisible();
    await expect(main.getByText("6–29 picks", { exact: true })).toBeVisible();
    await expect(save).not.toHaveAttribute("aria-disabled", "true");

    // The first POST is answered with a refusal the page did not foresee; the second waits until
    // the page has been checked while the save is in flight.
    const refusal = "Reset the plan before you change the settings.";
    let posts = 0;
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(`**/api/plans/${plan.id}/commands`, async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      posts += 1;
      if (posts === 1) {
        await route.fulfill({
          status: 409,
          contentType: "application/json",
          body: JSON.stringify({ error: { code: "command_rejected", message: refusal, details: [] } }),
        });
        return;
      }
      await held;
      await route.fallback();
    });

    // A save the server refuses: its message is toasted, and the typed number stays in the form,
    // ready to be saved again.
    await save.click();
    await expect(toasts(page).getByText(refusal, { exact: true })).toBeVisible();
    await expect(fast).toHaveValue("30");
    await expect(main.getByText("30 or more picks", { exact: true })).toBeVisible();
    await expect(save).not.toHaveAttribute("aria-disabled", "true");
    expect(commands).toHaveLength(1);
    expect((await getJson<PlanFacts>(request, `/api/plans/${plan.id}`)).version).toBe(before.version);

    // While the save is in flight, Save is disabled and says so (AD-12).
    await save.click();
    await expect(save).toHaveAttribute("aria-disabled", "true");
    await expect(save).toHaveAccessibleDescription("Saving the last change…");
    release();

    await expect(
      toasts(page).getByText("Settings saved. 36 parts changed movement class. The plan has 127 pick groups.", {
        exact: true,
      }),
    ).toBeVisible();
    const after = await getJson<PlanFacts>(request, `/api/plans/${plan.id}`);
    expect(after.version).toBe(before.version + 1);
    expect(after.settings.fast_min_picks).toBe(30);
    expect(after.class_counts).toEqual({ fast: 44, medium: 285, slow: 580, dead: 636 });
    await expect(fast).toHaveValue("30");
    await expect(main.getByText("30 or more picks", { exact: true })).toBeVisible();
    await expect(main.getByText("6–29 picks", { exact: true })).toBeVisible();
    await expect(save).toHaveAccessibleDescription("No changes to save.");
    // Two commands were sent: the refused one above and the save.
    expect(commands).toHaveLength(2);
    expect(posts).toBe(2);

    // After a reload the overview counts the classes of the analysis the server computed again.
    await page.goto(`/plans/${plan.id}/overview`);
    const overview = page.getByRole("main");
    await expectClassCounts(overview, [44, 285, 580, 636]);
    await expect(overview.getByText("30 or more picks", { exact: true })).toBeVisible();
    await expect(overview.getByText("6–29 picks", { exact: true })).toBeVisible();
    // The overview's list stays read-only.
    await expect(overview.getByRole("textbox")).toHaveCount(0);
    const parts = await getJson<{ parts: { movement_class: string }[] }>(request, `/api/plans/${plan.id}/parts`);
    expect(parts.parts.filter((part) => part.movement_class === "fast")).toHaveLength(44);
  });

  test("uj1 fr18 numbers typed in settings stay there and a toast says they were not saved", async ({ page, request }) => {
    test.setTimeout(90_000);
    const plan = await createPlan(request, `Unsaved ${randomUUID().slice(0, 8)}`);
    const before = await getJson<PlanFacts>(request, `/api/plans/${plan.id}`);
    const settingsUrl = new RegExp(`/plans/${plan.id}/settings$`);

    await page.goto(`/plans/${plan.id}/settings`);
    const main = page.getByRole("main");
    const fast = main.getByLabel(FAST_LABEL, { exact: true });
    const save = main.getByRole("button", { name: "Save", exact: true });
    const savedPlans = page.getByRole("link", { name: "Smart Warehouse Planner" });
    const notSaved = toasts(page).getByText(NOT_SAVED, { exact: true });
    const openSettings = toasts(page).getByRole("button", { name: "Open Settings", exact: true });
    await expect(fast).toHaveValue("24");

    // From here to Discard changes the form is dirty: the page is left only inside the app (a
    // reload or `page.goto` would meet the browser's own "leave this page?" prompt).
    await fast.fill("30");
    await expect(save).not.toHaveAttribute("aria-disabled", "true");

    // Leaving through a link in the shell: one toast says the numbers were not saved, and its
    // action leads back to the form, where they still are.
    await savedPlans.click();
    await expect(page).toHaveURL(/\/plans$/);
    await expect(notSaved).toBeVisible();
    await expect(notSaved).toHaveCount(1);
    await openSettings.click();
    await expect(page).toHaveURL(settingsUrl);
    await expect(fast).toHaveValue("30");
    await expect(main.getByText("30 or more picks", { exact: true })).toBeVisible();
    await expect(main.getByText("6–29 picks", { exact: true })).toBeVisible();
    await expect(save).not.toHaveAttribute("aria-disabled", "true");
    await expect(notSaved).toHaveCount(0);

    // Leaving with the browser's Back says it again.
    await page.goBack();
    await expect(page).toHaveURL(/\/plans$/);
    await expect(notSaved).toBeVisible();
    await openSettings.click();
    await expect(page).toHaveURL(settingsUrl);
    await expect(fast).toHaveValue("30");
    await expect(notSaved).toHaveCount(0);

    // After Discard changes there is nothing unsaved: leaving says nothing.
    await main.getByRole("button", { name: "Discard changes", exact: true }).click();
    await expect(fast).toHaveValue("24");
    await expect(save).toHaveAccessibleDescription("No changes to save.");
    await savedPlans.click();
    await expect(page).toHaveURL(/\/plans$/);
    await expect(page.getByRole("main").getByRole("heading", { name: "Saved plans", level: 1 })).toBeVisible();
    await expect(notSaved).toHaveCount(0);
    await expect(toasts(page).getByRole("button", { name: "Open Settings", exact: true })).toHaveCount(0);
    // Nothing was ever saved.
    expect(await getJson<PlanFacts>(request, `/api/plans/${plan.id}`)).toEqual(before);
  });

  test("uj1 fr18 the browser asks before numbers typed in settings are thrown away", async ({ context, request }) => {
    test.setTimeout(90_000);
    const plan = await createPlan(request, `Unload ${randomUUID().slice(0, 8)}`);
    // A page of its own: the test closes it, as a planner closes a tab.
    const tab = await context.newPage();
    const asked: string[] = [];
    tab.on("dialog", (dialog) => {
      asked.push(dialog.type());
      // "Stay on the page": the tab stays open with what was typed.
      void dialog.dismiss();
    });

    await tab.goto(`/plans/${plan.id}/settings`);
    const main = tab.getByRole("main");
    const fast = main.getByLabel(FAST_LABEL, { exact: true });
    await expect(fast).toHaveValue("24");
    // Real keystrokes: a browser asks only on a page the user has worked in.
    await fast.click();
    await fast.press("ControlOrMeta+a");
    await tab.keyboard.type("30");
    await expect(fast).toHaveValue("30");
    await expect(main.getByText("30 or more picks", { exact: true })).toBeVisible();

    // Closing the tab with unsaved numbers: the browser asks, and staying keeps them.
    await tab.close({ runBeforeUnload: true });
    await expect.poll(() => asked).toEqual(["beforeunload"]);
    expect(tab.isClosed()).toBe(false);
    await expect(fast).toHaveValue("30");

    // After Discard changes there is nothing to lose: closing asks nothing.
    await main.getByRole("button", { name: "Discard changes", exact: true }).click();
    await expect(fast).toHaveValue("24");
    await tab.close({ runBeforeUnload: true });
    if (tab.context().browser()?.browserType().name() === "webkit") {
      // Playwright's WebKit leaves a tab open after this kind of close even on a page that never
      // asks (seen on a page where nothing was typed), so "closed" proves nothing there. Type
      // again and close again instead: exactly one more question means the close in between
      // asked nothing.
      await fast.click();
      await fast.press("ControlOrMeta+a");
      await tab.keyboard.type("31");
      await expect(fast).toHaveValue("31");
      await tab.close({ runBeforeUnload: true });
      await expect.poll(() => asked).toEqual(["beforeunload", "beforeunload"]);
    } else {
      await expect.poll(() => tab.isClosed()).toBe(true);
      expect(asked).toEqual(["beforeunload"]);
    }
  });

  test("uj1 fr18 a plan with a move shows the settings read-only until it is reset", async ({ page, request }) => {
    test.setTimeout(90_000);
    const plan = await createPlan(request, `Locked ${randomUUID().slice(0, 8)}`);
    const rows = await locationRows(request, plan.id);
    const from = rows.find((row) => row.occupied && row.contents.length === 1)!;
    const to = rows.find((row) => !row.occupied)!;
    await postCommand(request, plan.id, {
      type: "manual_move",
      part: from.contents[0].part,
      from: from.location.code,
      to: to.location.code,
    });
    const moved = await getJson<PlanFacts>(request, `/api/plans/${plan.id}`);
    expect(moved.settings_editable).toBe(false);
    expect(moved.move_count).toBe(1);

    await page.goto(`/plans/${plan.id}/settings`);
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
    await expect(
      main.getByText("The settings can be changed only before the first run or move. Reset the plan to change them.", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(main.getByText("24 or more picks", { exact: true })).toBeVisible();
    await expect(main.getByText(THIS_PLAN_ONLY)).toBeVisible();
    // No input is editable: the numbers are text, and there is no Save.
    await expect(main.getByRole("textbox")).toHaveCount(0);
    await expect(main.locator("input")).toHaveCount(0);
    await expect(main.getByRole("button", { name: "Save", exact: true })).toHaveCount(0);

    // Reset… asks the shared confirm; Esc sends nothing and returns the focus to Reset….
    const reset = main.getByRole("button", { name: "Reset…", exact: true });
    await reset.click();
    const dialog = page.getByRole("alertdialog", { name: "Reset plan" });
    await expect(dialog).toHaveAccessibleDescription(
      "Reset removes 1 move, the recommendations and the no-space parts. Best-location marks and keep-in-place marks stay. The next run is round 1.",
    );
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(reset).toBeFocused();
    expect((await getJson<PlanFacts>(request, `/api/plans/${plan.id}`)).version).toBe(moved.version);

    // The confirm resets the plan and the form is editable, with the focus in its first input.
    await reset.click();
    await dialog.getByRole("button", { name: "Reset plan" }).click();
    await expect(
      toasts(page).getByText("Plan reset. 1 move removed; marks kept. The next run is round 1.", { exact: true }),
    ).toBeVisible();
    const fast = main.getByLabel(FAST_LABEL, { exact: true });
    await expect(fast).toBeEditable();
    await expect(fast).toHaveValue("24");
    await expect(fast).toBeFocused();
    await expect(reset).toHaveCount(0);
    for (const label of [MEDIUM_LABEL, SLOW_LABEL, PICK_GROUP_LABEL]) {
      await expect(main.getByLabel(label, { exact: true })).toBeEditable();
    }
    expect((await getJson<PlanFacts>(request, `/api/plans/${plan.id}`)).settings_editable).toBe(true);

    // The pick-group minimum can be saved again.
    await main.getByLabel(PICK_GROUP_LABEL, { exact: true }).fill("4");
    await expect(main.getByText("4 or more shared jobs", { exact: true })).toBeVisible();
    await main.getByRole("button", { name: "Save", exact: true }).click();
    await expect(
      toasts(page).getByText("Settings saved. 0 parts changed movement class. The plan has 154 pick groups.", {
        exact: true,
      }),
    ).toBeVisible();
    expect((await getJson<PlanFacts>(request, `/api/plans/${plan.id}`)).settings.pick_group_min_shared_jobs).toBe(4);
  });

  test("uj1 malformed plan id is plan not found and opens saved plans", async ({ page }) => {
    // Epic-1 retro item 4: an id that is no UUID names no plan (404 `plan_not_found`).
    await page.goto("/plans/abc/overview");
    await expect(page.getByText("This plan was deleted.")).toBeVisible();
    await expect(page).toHaveURL(/\/plans$/);
    await expect(page.getByRole("main").getByRole("heading", { name: "Saved plans", level: 1 })).toBeVisible();
  });

  test("uj1 unknown plan shows plan was deleted and opens saved plans", async ({ page }) => {
    await page.goto(`/plans/${randomUUID()}/overview`);
    await expect(page.getByText("This plan was deleted.")).toBeVisible();
    await expect(page).toHaveURL(/\/plans$/);
    await expect(page.getByRole("main").getByRole("heading", { name: "Saved plans", level: 1 })).toBeVisible();
    await expect(page.getByText("This plan was deleted.")).toHaveCount(1);
  });

  test("uj1 shows opening text while loading", async ({ page, request }) => {
    const plan = await createPlan(request, `Loading ${randomUUID().slice(0, 8)}`);
    await page.route("**/api/plans", async (route) => {
      const response = await route.fetch();
      const rows = (await response.json()) as { id: string }[];
      await route.fulfill({ response, json: rows.filter((row) => row.id === plan.id) });
    });
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(`**/api/plans/${plan.id}`, async (route) => {
      await held;
      await route.continue();
    });

    await page.goto("/plans");
    await page.getByRole("table", { name: "Saved plans" }).getByRole("row", { name: plan.name }).click();
    // The bare plan URL replaces itself with the overview: nothing is stored for this plan yet.
    await expect(page).toHaveURL(new RegExp(`/plans/${plan.id}/overview$`));
    await expect(page.getByRole("main").getByText(`Opening ${plan.name}…`)).toBeVisible();
    await expect(page.getByRole("main").locator("svg")).toHaveCount(0);
    release();
    await expect(page.getByRole("main").getByRole("heading", { name: "Overview" })).toBeVisible();
  });

  test("uj1 ux_dr5 the flow bar keeps its place while the plan plate loads", async ({ page, request }) => {
    // The plate's slot is held while the summary loads, so a step clicked at that moment is the
    // step that opens (Story 12.5: the flow bar used to shift right when the plate appeared).
    const plan = await createPlan(request, `Steady ${randomUUID().slice(0, 8)}`);
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(`**/api/plans/${plan.id}`, async (route) => {
      await held;
      await route.continue();
    });

    await page.goto(`/plans/${plan.id}/overview`);
    const nav = page.getByRole("navigation", { name: "Plan steps" });
    const moveList = nav.getByRole("link", { name: /^\d*Move list/ });
    await expect(moveList).toBeVisible();
    await expect(plate(page)).toHaveCount(0);
    // Measured only once the web fonts have loaded: under load a late font narrowed the toolbar's
    // text after the first measurement, and Move list moved left with no change from the plate.
    await page.evaluate(() => document.fonts.ready);
    const before = await moveList.boundingBox();
    release();
    await expect(plate(page)).toContainText(plan.name);
    await page.evaluate(() => document.fonts.ready);
    expect(await moveList.boundingBox()).toEqual(before);

    await moveList.click();
    await expect(page).toHaveURL(new RegExp(`/plans/${plan.id}/print$`));
  });

  test("uj1 start page lists the plan just created", async ({ page, request }) => {
    const older = await createPlan(request, `Older ${randomUUID().slice(0, 8)}`);
    await page.goto(`/plans/${older.id}/overview`);
    await expect(plate(page)).toBeVisible();

    await plate(page).click();
    await page.getByRole("menu").getByRole("menuitem", { name: "All saved plans" }).click();
    await expect(page).toHaveURL(/\/plans$/);
    await page.getByRole("main").getByRole("link", { name: "New Plan", exact: true }).click();
    await expect(page).toHaveURL(/\/plans\/new$/);
    const name = `Fresh ${randomUUID().slice(0, 8)}`;
    await page.getByLabel("Plan name").fill(name);
    await page.getByLabel("Locations", { exact: true }).setInputFiles(join(SAMPLE, FILES.locations));
    await page.getByLabel("Inventory", { exact: true }).setInputFiles(join(SAMPLE, FILES.inventory));
    await page.getByLabel("Transactions", { exact: true }).setInputFiles(join(SAMPLE, FILES.transactions));
    await page.getByRole("button", { name: "New Plan", exact: true }).click();
    await expect(page).toHaveURL(/\/plans\/[0-9a-f-]{36}\/overview$/, { timeout: 30_000 });
    const createdUrl = page.url();

    await page.getByRole("link", { name: "Smart Warehouse Planner" }).click();
    await expect(page).toHaveURL(/\/plans$/);
    const table = page.getByRole("table", { name: "Saved plans" });
    await table.getByRole("row", { name }).click();
    // Reopened on its last view in this browser (Story 6.2): the overview it was left on.
    await expect(page).toHaveURL(createdUrl);
    await expect(plate(page)).toContainText(name);
  });

  test("uj1 ux_dr5 the open plate menu never gains items or moves under the pointer", async ({ page, request }) => {
    // Saved plans that arrived while the menu was open pushed "All saved plans" down under the
    // pointer, so a click aimed at it opened another plan (webkit, 2026-12-05). The plate now waits
    // for the list's first answer, and the open menu never gains or reorders items when the list is
    // fetched again (opening it refetches, epic-6 retro item 51); a new plan shows the next time it
    // opens. Only a plan that is gone leaves the open menu (the last phase, and `openMenuItems` in Vitest).
    await createPlan(request, `Other ${randomUUID().slice(0, 8)}`);
    const plan = await createPlan(request, `Menu ${randomUUID().slice(0, 8)}`);
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let lists = 0;
    // Set in the last phase: the arrived plan is gone again (deleted elsewhere).
    let arrivedGone = false;
    const arrivedId = randomUUID();
    const arrivedName = `Arrived ${arrivedId.slice(0, 8)}`;
    await page.route("**/api/plans", async (route) => {
      if (route.request().method() !== "GET") return route.fallback();
      lists += 1;
      if (lists === 1) {
        await held;
        return route.continue();
      }
      // A later fetch finds a plan that arrived since: it would push "All saved plans" down.
      const response = await route.fetch();
      const rows = (await response.json()) as { id: string; name: string }[];
      if (arrivedGone) return route.fulfill({ response, json: rows });
      return route.fulfill({ response, json: [{ ...rows[0], id: arrivedId, name: arrivedName }, ...rows] });
    });

    // While the list is held, the plate's slot is held empty: nothing to open yet.
    const summary = page.waitForResponse((response) => new URL(response.url()).pathname === `/api/plans/${plan.id}`);
    await page.goto(`/plans/${plan.id}/overview`);
    await summary;
    await expect(page.locator("[data-plan-plate-placeholder]")).toHaveCount(1);
    await expect(plate(page)).toHaveCount(0);
    release();
    await expect(plate(page)).toBeVisible();

    // Opened, the menu lists recent plans (at least `other`) above its two actions. Opening it
    // fetches the list again, and the plan that arrived does not join the open menu. The waiter is
    // set once the plate shows, so it matches the menu-open refetch, not the held first answer.
    const reopened = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/plans");
    await plate(page).click();
    const menu = page.getByRole("menu");
    const items = menu.getByRole("menuitem");
    const allSaved = menu.getByRole("menuitem", { name: "All saved plans" });
    await expect(items.nth(2)).toBeVisible();
    await expect(items.last()).toHaveText("New Plan from this import");
    const count = await items.count();
    const before = await allSaved.boundingBox();
    await reopened;
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(items).toHaveCount(count);
    await expect(menu.getByRole("menuitem", { name: arrivedName })).toHaveCount(0);
    expect(await allSaved.boundingBox()).toEqual(before);

    // The list is fetched again (window focus) while the menu is open: the menu stays as it was.
    const refetched = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/plans");
    await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
    await refetched;
    // Let React render the list that just arrived.
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(items).toHaveCount(count);
    await expect(menu.getByRole("menuitem", { name: arrivedName })).toHaveCount(0);
    expect(await allSaved.boundingBox()).toEqual(before);

    // Reopened, the menu shows the new list: the plan that arrived comes first.
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    const reopenFetch = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/plans");
    await plate(page).click();
    await expect(items.first()).toHaveText(arrivedName);
    const arrived = menu.getByRole("menuitem", { name: arrivedName });

    // The arrived plan is deleted elsewhere; the next fetch leaves it out: it leaves the open menu.
    // The open-time refetch (still with it) answers first, so the next answer is the one without it.
    await reopenFetch;
    arrivedGone = true;
    const withoutArrived = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/plans");
    await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
    await withoutArrived;
    await expect(arrived).toHaveCount(0);
    await expect(menu).toBeVisible();
    await allSaved.click();
    await expect(page).toHaveURL(/\/plans$/);
  });

  test("uj1 opens the move list step on its print route", async ({ page, request }) => {
    const plan = await createPlan(request, `Steps ${randomUUID().slice(0, 8)}`);
    await page.goto(`/plans/${plan.id}/overview`);
    const nav = page.getByRole("navigation", { name: "Plan steps" });
    await nav.getByRole("link", { name: /^\d*Move list/ }).click();

    await expect(page).toHaveURL(new RegExp(`/plans/${plan.id}/print$`));
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { name: "Move list", level: 1 })).toBeVisible();
    await expect(nav.locator('[aria-current="step"]')).toHaveCount(1);
    await expect(nav.locator('[aria-current="step"]')).toContainText("Move list");

    await page.goto(`/plans/${plan.id}/move-list`);
    await expect(page).toHaveURL(new RegExp(`/plans/${plan.id}/print$`));

    const response = await page.goto(`/plans/${plan.id}/nope`);
    expect(response?.status()).toBe(404);
  });
});
