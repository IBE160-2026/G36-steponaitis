import { randomUUID } from "node:crypto";

import { type APIRequestContext, expect, test, toasts } from "./support/test";

import { getJson, planVersion } from "./support/plan-api";
import { createSamplePlan } from "./support/sample-plan";

// Story 7.3 (FR-35, UX-DR38, UX-DR14): Undo last move in the Recommendations header names the move
// it would undo and the undone toast uses the exact UX-DR38 sentences. Undoing a move made after
// the latest run puts its recommendation back under Open with no new run; undoing a move older
// than the latest run shows that run's recommendations as "Outdated after undo."; and a move
// toast's Undo takes back that move.

type Row = { id: string; number: number; rule: string; part: string; from_location: string; to_location: string; status: string };
type View = { recommendations: Row[] };
type Summary = {
  undo_preview: { move_number: number } | null;
  current_round: number;
  steps: { key: string; checked: boolean }[];
};

async function command(request: APIRequestContext, planId: string, body: Record<string, unknown>) {
  const response = await request.post(`/api/plans/${planId}/commands`, {
    data: { command_id: randomUUID(), base_version: await planVersion(request, planId), ...body },
    headers: { "Sec-Fetch-Site": "same-origin" },
  });
  expect(response.status(), await response.text()).toBe(200);
}

test("uj3 undoes the last move", async ({ page, request }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const planId = (await createSamplePlan(request, `Undo ${randomUUID().slice(0, 8)}`)).id;
  await command(request, planId, { type: "set_best_mark", mark: { kind: "aisle", aisle: "A" } });
  await command(request, planId, { type: "run" });
  const ran = await getJson<View>(request, `/api/plans/${planId}/recommendations`);
  const rec = ran.recommendations.find((row) => row.status === "open")!;
  expect(rec).toBeDefined();

  await page.goto(`/plans/${planId}/recommendations?tab=open`);
  const main = page.getByRole("main");
  const undo = main.getByRole("button", { name: "Undo last move", exact: true });
  await expect(undo).toHaveAttribute("aria-disabled", "true");
  await expect(undo).toHaveAccessibleDescription("No moves to undo");

  const list = main.getByRole("listbox", { name: "Recommendations" });
  await list.getByRole("option", { name: new RegExp(`^#${rec.number}, ${rec.part}, `) }).click();
  const detail = main.getByRole("region", { name: "Selected recommendation" });
  await detail.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(
    toasts(page).getByText(`Applied · move 1, round 1 · ${rec.part} ${rec.from_location} → ${rec.to_location}`, {
      exact: true,
    }),
  ).toBeVisible();

  // Hover or focus names the move; a click undoes it.
  const label = `Undo move 1: ${rec.part} ${rec.from_location} → ${rec.to_location}`;
  await expect(undo).not.toHaveAttribute("aria-disabled");
  await expect(undo).toHaveAccessibleDescription(label);
  await undo.hover();
  await expect(main.getByRole("tooltip").filter({ hasText: label })).toBeVisible();
  await undo.click();
  await expect(toasts(page).getByText("Undid move 1.", { exact: true })).toBeVisible();
  await expect(undo).toHaveAttribute("aria-disabled", "true");
  await expect(undo).toHaveAccessibleDescription("No moves to undo");

  // Move 1 was made after the run: the list is as it was before it, with no new run. The
  // recommendation is back under Open and nothing is outdated.
  const option = list.getByRole("option", { name: new RegExp(`^#${rec.number}, ${rec.part}, `) });
  await expect(option).toBeVisible();
  await expect(main.getByTestId("round-chip")).toHaveText("Round 1");
  const after = await getJson<View>(request, `/api/plans/${planId}/recommendations`);
  expect(after.recommendations.map((row) => [row.id, row.status])).toEqual(
    ran.recommendations.map((row) => [row.id, row.status]),
  );

  // The same recommendation applies again (move 2); the toast's Undo takes back exactly that move.
  await option.click();
  await detail.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(toasts(page).getByText(/^Applied · move 2, round 1 · /)).toBeVisible();
  await toasts(page).getByRole("button", { name: "Undo", exact: true }).click();
  await expect(toasts(page).getByText("Undid move 2.", { exact: true })).toBeVisible();
  await expect(option).toBeVisible();
  await expect(undo).toHaveAccessibleDescription("No moves to undo");

  // A move older than the latest run: round 2 was run with move 3 in the planning copy, so
  // undoing move 3 outdates round 2's recommendations until the next run.
  await option.click();
  await detail.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(toasts(page).getByText(/^Applied · move 3, round 1 · /)).toBeVisible();
  await command(request, planId, { type: "run" });
  const round2 = await getJson<View>(request, `/api/plans/${planId}/recommendations`);
  expect(round2.recommendations.some((row) => row.status === "open")).toBe(true);
  await page.goto(`/plans/${planId}/recommendations?tab=open`);
  await expect(main.getByTestId("round-chip")).toHaveText("Round 2");
  await expect(undo).toHaveAccessibleDescription(label.replace("Undo move 1:", "Undo move 3:"));
  await undo.click();
  await expect(
    toasts(page).getByText(
      "Undid move 3. Unapplied recommendations of round 2 are now outdated. Run recommendations to continue.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(undo).toHaveAccessibleDescription("No moves to undo");
  await main.getByRole("tab", { name: /^Outdated, / }).click();
  await expect(list.getByRole("option").first()).toHaveAccessibleName(/, outdated, Outdated after undo\.$/);
  const outdated = await getJson<View>(request, `/api/plans/${planId}/recommendations`);
  expect(outdated.recommendations.every((row) => row.status === "outdated")).toBe(true);
  const summary = await getJson<Summary>(request, `/api/plans/${planId}`);
  expect(summary.undo_preview).toBeNull();
  expect(summary.current_round).toBe(2);
  // Epic-7 retro item 59: the run is outdated by the undo, so Recommendations is not done.
  expect(summary.steps.find((step) => step.key === "recommendations")?.checked).toBe(false);
  const nav = page.getByRole("navigation", { name: "Plan steps" });
  await expect(nav.getByRole("link", { name: /^Recommendations\s*, step 3/ })).not.toHaveAccessibleName(/, done$/);
});
