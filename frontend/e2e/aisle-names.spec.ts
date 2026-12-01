import { randomUUID } from "node:crypto";

import { createSamplePlan } from "./support/sample-plan";
import { expect, test } from "./support/test";

// UJ-1, FR-45 (user request 2026-12-01): the Locations and Best locations steps name an aisle with
// its categories, "Aisle A (Filters, Fluids)". Aisle categories are global and start from the
// seeded starter list (FR-47); no spec writes aisle A or B, so their starter categories are read
// here as they are. `categories.spec.ts` covers a category added on the Categories page.

test.describe("uj1 aisle names", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  test("uj1 fr45 the locations step names each aisle with its categories", async ({ page, request }) => {
    test.setTimeout(120_000);
    const planId = (await createSamplePlan(request, `Aisle names ${randomUUID().slice(0, 8)}`)).id;
    const main = page.getByRole("main");

    // One aisle: the open aisle's heading, and the next aisle's when its tab opens.
    await page.goto(`/plans/${planId}/locations?aisle=A`);
    await expect(main.getByRole("grid", { name: "Aisle A bin wall" })).toBeVisible();
    await expect(main.getByRole("heading", { level: 2, name: "Aisle A (Filters, Fluids)", exact: true })).toBeVisible();
    await main.getByRole("tablist", { name: "Aisles" }).getByRole("tab", { name: /^B/ }).click();
    await expect(main.getByRole("heading", { level: 2, name: "Aisle B (Brakes)", exact: true })).toBeVisible();

    // Whole warehouse: every card lists its aisle's categories under the counts.
    await main.getByRole("radiogroup", { name: "Locations view" }).getByRole("radio", { name: "Whole warehouse" }).click();
    await expect(main.locator("[data-aisle-card]")).toHaveCount(9);
    await expect(main.locator('[data-aisle-card="A"] [data-aisle-categories="A"]')).toHaveText("Filters, Fluids");
    await expect(main.locator('[data-aisle-card="B"] [data-aisle-categories="B"]')).toHaveText("Brakes");
    // Several categories come in the server's order (by name).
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

  test("uj1 fr45 the best locations step names each aisle with its categories", async ({ page, request }) => {
    test.setTimeout(120_000);
    const planId = (await createSamplePlan(request, `Aisle names best ${randomUUID().slice(0, 8)}`)).id;
    const main = page.getByRole("main");

    // The marking wall: the open aisle's heading.
    await page.goto(`/plans/${planId}/best-locations?aisle=B`);
    await expect(main.getByRole("grid", { name: "Aisle B bin wall" })).toBeVisible();
    await expect(main.getByRole("heading", { level: 2, name: "Aisle B (Brakes)", exact: true })).toBeVisible();
    await main.getByRole("tablist", { name: "Aisles" }).getByRole("tab", { name: /^A/ }).click();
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
