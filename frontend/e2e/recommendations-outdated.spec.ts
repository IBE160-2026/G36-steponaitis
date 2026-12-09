import { randomUUID } from "node:crypto";

import { type APIRequestContext, expect, test, toasts } from "./support/test";

import { getJson, planVersion } from "./support/plan-api";
import { createSamplePlan } from "./support/sample-plan";

// UJ-1 (Story 5.5; FR-29, AD-7, UX-DR14, UX-DR28): after a run, removing a best-location mark (a
// click on the marked aisle's wall) outdates recommendations; the toast counts them and **View** opens the Outdated tab.

type Summary = { steps: { key: string; checked: boolean }[] };
type Recommendations = {
  version: number;
  recommendations: { status: string; outdated: { cause: string } | null }[];
};

async function command(request: APIRequestContext, planId: string, body: Record<string, unknown>) {
  const response = await request.post(`/api/plans/${planId}/commands`, {
    data: { command_id: randomUUID(), base_version: await planVersion(request, planId), ...body },
    headers: { "Sec-Fetch-Site": "same-origin" },
  });
  expect(response.status(), await response.text()).toBe(200);
}

test("uj1 sees recommendations outdated by a mark change", async ({ page, request }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const planId = (await createSamplePlan(request, `Outdated ${randomUUID().slice(0, 8)}`)).id;
  await command(request, planId, { type: "set_best_mark", mark: { kind: "aisle", aisle: "A" } });
  await command(request, planId, { type: "run" });
  const before = await getJson<Recommendations>(request, `/api/plans/${planId}/recommendations`);
  expect(before.recommendations.length).toBeGreaterThan(0);

  await page.goto(`/plans/${planId}/best-locations`);
  const main = page.getByRole("main");
  await main.getByRole("radiogroup", { name: "Marking mode" }).getByRole("radio", { name: "Whole aisle" }).click();
  await main.getByRole("grid", { name: "Aisle A bin wall" }).locator("[data-grid-cell]").first().click();

  // The toast shows once the command is confirmed, so the server already holds the outdated status.
  const toast = toasts(page).getByText(/^Best-location marks changed · /);
  await expect(toast).toBeVisible();
  const after = await getJson<Recommendations>(request, `/api/plans/${planId}/recommendations`);
  const outdated = after.recommendations.filter((rec) => rec.outdated?.cause === "marks").length;
  expect(outdated).toBeGreaterThan(0);
  const noun = outdated === 1 ? "recommendation is" : "recommendations are";
  await expect(toast).toHaveText(
    `Best-location marks changed · ${outdated.toLocaleString("en-US")} ${noun} now outdated · Run recommendations to continue`,
  );
  await expect(toasts(page).getByRole("button", { name: "Undo", exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: "View", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/plans/${planId}/recommendations\\?tab=outdated$`));
  // Story 5.7: the page opens on the Outdated tab and lists the outdated rows.
  await expect(main.getByRole("tab", { name: /^Outdated, / })).toHaveAttribute("aria-selected", "true");
  const options = main.getByRole("listbox", { name: "Recommendations" }).getByRole("option");
  await expect(options.first()).toHaveAccessibleName(/, outdated, The best-location marks changed\.$/);

  // A marks change that outdates the run leaves Recommendations unchecked until the next run
  // (decision 2026-12-08), also once every open recommendation left is applied.
  await command(request, planId, { type: "apply_all" });
  const settled = await getJson<Recommendations>(request, `/api/plans/${planId}/recommendations`);
  expect(settled.recommendations.filter((rec) => rec.status === "open")).toEqual([]);
  const checked = async () =>
    (await getJson<Summary>(request, `/api/plans/${planId}`)).steps.find((s) => s.key === "recommendations")?.checked;
  expect(await checked()).toBe(false);
  await page.reload();
  const nav = page.getByRole("navigation", { name: "Plan steps" });
  const step = nav.getByRole("link", { name: /^Recommendations\s*, step 3/ });
  // The plate shows once the summary has loaded, so the flow bar then holds its checks.
  await expect(page.getByRole("banner").getByRole("button", { name: /Data as of/ })).toBeVisible();
  await expect(step).not.toHaveAccessibleName(/, done$/);
  // The next run with nothing left open checks it again.
  await command(request, planId, { type: "run" });
  await command(request, planId, { type: "apply_all" });
  expect(await checked()).toBe(true);
  await page.reload();
  await expect(step).toHaveAccessibleName(/Recommendations\s*, step 3, done$/);
});
