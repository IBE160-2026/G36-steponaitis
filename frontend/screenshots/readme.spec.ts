import { join } from "node:path";

import { newPlanThroughUi } from "../e2e/support/sample-plan";
import { applyButton } from "../e2e/support/recommendations";
import { expect, type Page, test } from "@playwright/test";

// The README screenshots: one walk through the grader steps on `data/sample/`, a picture of each
// screen. Run with `npm run screenshots`; the files go to `.docs/screenshots/`. Plain Playwright `test`:
// the e2e fixture logs in as a test planner, and these pictures start as a visitor would.

const OUT = join(__dirname, "..", "..", ".docs", "screenshots");

/**
 * Opens `path` as a link inside the app would. With the demo on, a page load that does not come from
 * the app (no same-origin referrer) opens the front page first (spec-landing-page-never-skipped.md).
 */
async function open(page: Page, path: string) {
  await page.goto(path, { referer: new URL("/plans", page.url()).href });
}

async function shoot(page: Page, name: string, fullPage = false) {
  await page.mouse.move(0, 0);
  await page.screenshot({ path: join(OUT, `${name}.png`), animations: "disabled", fullPage });
}

test("readme screenshots on the sample data", async ({ page }) => {
  test.setTimeout(180_000);
  const main = page.getByRole("main");

  // 1. The front page, then Demo version.
  await page.goto("/");
  await expect(main.getByRole("heading", { level: 1, name: "Every move comes with a reason." })).toBeVisible();
  await shoot(page, "01-front-page");
  await main.getByRole("button", { name: "Demo version" }).click();
  await expect(page).toHaveURL(/\/plans$/, { timeout: 30_000 });

  await open(page, "/plans/new");
  const planId = await newPlanThroughUi(page, "Sample warehouse");

  // 2. The Locations wall, aisle A.
  await open(page, `/plans/${planId}/locations`);
  await expect(main.getByRole("grid", { name: "Aisle A bin wall" })).toBeVisible();
  await shoot(page, "02-locations-wall");

  // 3. Best locations: mark aisle A and level 1 in all aisles, then show the wall.
  await open(page, `/plans/${planId}/best-locations`);
  await main.getByRole("button", { name: "Open as list", exact: true }).click();
  await main.getByRole("combobox", { name: "Aisle" }).selectOption("A");
  await main.getByRole("button", { name: "Mark aisle A", exact: true }).click();
  await expect(main.getByRole("button", { name: "Unmark aisle A", exact: true })).toBeVisible();
  const modes = main.getByRole("radiogroup", { name: "Marking mode" });
  await modes.getByRole("radio", { name: "Level" }).click();
  await main.getByRole("combobox", { name: "Level" }).selectOption("1");
  await main.getByRole("radiogroup", { name: "Level scope" }).getByRole("radio", { name: "in all aisles" }).click();
  await main.getByRole("button", { name: "Mark level 1 in all aisles", exact: true }).click();
  await expect(main.getByRole("button", { name: "Unmark level 1 in all aisles", exact: true })).toBeVisible();
  await open(page, `/plans/${planId}/best-locations`);
  const wall = main.getByRole("button", { name: "Open as wall", exact: true });
  if (await wall.isVisible()) await wall.click();
  await expect(main.getByRole("grid", { name: /bin wall$/ })).toBeVisible();
  await shoot(page, "03-best-locations");

  // 4. Recommendations: run, the first one selected with its reason and wall crops.
  await open(page, `/plans/${planId}/recommendations`);
  await main.getByRole("button", { name: "Run recommendations" }).click();
  await expect(main.getByTestId("round-chip")).toHaveText("Round 1");
  const detail = main.getByRole("region", { name: "Selected recommendation" });
  await applyButton(detail);
  // Both wall crops drawn (a crop still loading has `data-crop-placeholder` set to its aisle).
  await expect(detail.locator("[data-crop-placeholder]")).toHaveCount(0);
  await expect(detail.locator("[data-crop]")).toHaveCount(2);
  await shoot(page, "04-recommendation-detail");

  // Apply three, so Before/after and the Move list have something to show.
  for (let move = 1; move <= 3; move++) {
    await (await applyButton(detail)).click();
    await expect(page.getByText(new RegExp(`^Applied · move ${move}, round 1 · `))).toBeVisible();
  }

  // 5. Before/after.
  await open(page, `/plans/${planId}/before-after`);
  await expect(main.getByRole("table", { name: "Before/after" })).toBeVisible();
  await shoot(page, "05-before-after");

  // 6. The Move list.
  await open(page, `/plans/${planId}/print`);
  await expect(main.locator("[data-move-line]")).toHaveCount(3);
  await shoot(page, "06-move-list");

  // 7. Location labels for aisle A, with QR codes.
  await open(page, `/plans/${planId}/labels?aisle=A`);
  await expect(main.getByRole("heading", { name: "Location labels · Aisle A", level: 1 })).toBeVisible();
  await expect(main.getByRole("img").first()).toBeVisible();
  await shoot(page, "07-labels");

  // 8. The category check: each part's category against the categories of the aisle it is in.
  await open(page, `/plans/${planId}/categories/check`);
  await expect(main.getByRole("heading", { level: 1, name: "Category check" })).toBeVisible();
  await expect(main.getByRole("table", { name: "Category check" })).toBeVisible();
  await shoot(page, "08-category-check");

  // 9. The plan overview with its Settings section, the whole page.
  await open(page, `/plans/${planId}/overview`);
  await expect(main.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
  const settings = main.locator("[data-settings-heading-line]");
  await expect(settings.getByRole("heading", { name: "Settings", level: 2 })).toBeVisible();
  await shoot(page, "09-overview-settings", true);
});
