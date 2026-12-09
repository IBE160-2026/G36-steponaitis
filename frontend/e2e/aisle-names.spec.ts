import { randomUUID } from "node:crypto";

import { createSamplePlan } from "./support/sample-plan";
import { expect, test } from "./support/test";

// UJ-1, FR-45 (user request 2026-12-01): the Locations and Best locations steps name an aisle with
// its categories: "Aisle A (Filters, Fluids)" over the wall, "Filters, Fluids" on the aisle's tab.
// Aisle categories are global and start from the seeded starter list (FR-47), read here as they are.
// No spec writes aisle A; `user-journeys` fr46 replaces one aisle's list per browser (B and D among
// them), so each test first takes the lock of the aisles it reads besides A (`aisleLock`).
// `categories.spec.ts` covers a category added on the Categories page.

test.describe("uj1 aisle names", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  test("uj1 fr45 the locations step names each aisle with its categories", async ({ page, request, aisleLock }) => {
    // Room to wait for fr46, which holds its aisle while it changes the list.
    test.setTimeout(240_000);
    const planId = (await createSamplePlan(request, `Aisle names ${randomUUID().slice(0, 8)}`)).id;
    await aisleLock(["B", "D"]);
    const main = page.getByRole("main");

    // One aisle: every tab lists its aisle's categories; several come in the server's order (by name).
    await page.goto(`/plans/${planId}/locations?aisle=A`);
    await expect(main.getByRole("grid", { name: "Aisle A bin wall" })).toBeVisible();
    const tabs = main.getByRole("tablist", { name: "Aisles" });
    await expect(tabs.locator('[data-aisle-tab="A"] [data-aisle-tab-categories="A"]')).toHaveText("Filters, Fluids");
    await expect(tabs.locator('[data-aisle-tab="B"] [data-aisle-tab-categories="B"]')).toHaveText("Brakes");
    await expect(tabs.locator('[data-aisle-tab="D"] [data-aisle-tab-categories="D"]')).toHaveText(
      "Electrical, Ignition, Sensors",
    );
    // A long list wraps inside its tab: nothing is cut off, and the tabs of a row are equally tall.
    const tabD = tabs.locator('[data-aisle-tab="D"]');
    expect(await tabD.evaluate((tab) => tab.scrollWidth <= tab.clientWidth && tab.scrollHeight <= tab.clientHeight)).toBe(
      true,
    );
    const boxA = await tabs.locator('[data-aisle-tab="A"]').boundingBox();
    const boxB = await tabs.locator('[data-aisle-tab="B"]').boundingBox();
    expect(boxA).not.toBeNull();
    expect(boxA?.height).toBe(boxB?.height);
    // The open aisle's heading, and the next aisle's when its tab opens.
    await expect(main.getByRole("heading", { level: 2, name: "Aisle A (Filters, Fluids)", exact: true })).toBeVisible();
    await tabs.getByRole("tab", { name: /^B/ }).click();
    await expect(main.getByRole("heading", { level: 2, name: "Aisle B (Brakes)", exact: true })).toBeVisible();

    // Whole warehouse: every card lists its aisle's categories under the counts.
    await main.getByRole("radiogroup", { name: "Locations view" }).getByRole("radio", { name: "Whole warehouse" }).click();
    await expect(main.locator("[data-aisle-card]")).toHaveCount(9);
    await expect(main.locator('[data-aisle-card="A"] [data-aisle-categories="A"]')).toHaveText("Filters, Fluids");
    await expect(main.locator('[data-aisle-card="B"] [data-aisle-categories="B"]')).toHaveText("Brakes");
    await expect(main.locator('[data-aisle-card="D"] [data-aisle-categories="D"]')).toHaveText(
      "Electrical, Ignition, Sensors",
    );

    // Open as list: the aisle's occupancy line and the aisle filter name the categories.
    await page.goto(`/plans/${planId}/locations?aisle=A&mode=list`);
    await expect(main.locator('[data-occupancy-line="A"]')).toHaveText(/^Aisle A \(Filters, Fluids\) · \d/);
    await expect(main.locator('[data-occupancy-line="B"]')).toHaveText(/^Aisle B \(Brakes\) · \d/);
    const filter = main.getByRole("combobox", { name: "Aisle" });
    await expect(filter).toHaveValue("A");
    await expect(filter.locator('option[value="A"]')).toHaveText("A (Filters, Fluids)");
    await expect(filter.locator('option[value="B"]')).toHaveText("B (Brakes)");
    // The filter still chooses by aisle.
    await filter.selectOption("B");
    await expect(page).toHaveURL(new RegExp(`/plans/${planId}/locations\\?aisle=B&mode=list$`));
  });

  test("uj1 fr45 the best locations step names each aisle with its categories", async ({ page, request, aisleLock }) => {
    test.setTimeout(240_000);
    const planId = (await createSamplePlan(request, `Aisle names best ${randomUUID().slice(0, 8)}`)).id;
    await aisleLock(["B"]);
    const main = page.getByRole("main");

    // The marking wall: the tabs and the open aisle's heading.
    await page.goto(`/plans/${planId}/best-locations?aisle=B`);
    await expect(main.getByRole("grid", { name: "Aisle B bin wall" })).toBeVisible();
    const tabs = main.getByRole("tablist", { name: "Aisles" });
    await expect(tabs.locator('[data-aisle-tab="A"] [data-aisle-tab-categories="A"]')).toHaveText("Filters, Fluids");
    await expect(tabs.locator('[data-aisle-tab="B"] [data-aisle-tab-categories="B"]')).toHaveText("Brakes");
    await expect(main.getByRole("heading", { level: 2, name: "Aisle B (Brakes)", exact: true })).toBeVisible();
    await tabs.getByRole("tab", { name: /^A/ }).click();
    await expect(main.getByRole("heading", { level: 2, name: "Aisle A (Filters, Fluids)", exact: true })).toBeVisible();
    // Marking and Reset still name the aisle alone.
    await expect(main.getByRole("grid", { name: "Aisle A bin wall" })).toBeVisible();

    // Open as list: the aisle filter names the categories.
    await main.getByRole("button", { name: "Open as list" }).click();
    await expect(page).toHaveURL(new RegExp(`/plans/${planId}/best-locations\\?aisle=A&mode=list$`));
    const filter = main.getByRole("combobox", { name: "Aisle" });
    await expect(filter).toHaveValue("A");
    await expect(filter.locator('option[value="A"]')).toHaveText("A (Filters, Fluids)");
    await expect(filter.locator('option[value="B"]')).toHaveText("B (Brakes)");
  });
});
