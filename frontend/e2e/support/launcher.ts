import { expect, type Locator, type Page } from "./test";

// Shared by the journeys that use the launcher (launcher.spec.ts, user-journeys.spec.ts).

/** The flow steps, one launcher column each, in flow order. */
export const STEPS = [
  "Locations",
  "Best locations",
  "Recommendations",
  "Categories",
  "Pick groups",
  "Parts",
  "Move list",
] as const;

export function launcher(page: Page): Locator {
  return page.getByRole("dialog", { name: "Launcher" });
}

export function searchField(page: Page): Locator {
  return launcher(page).getByPlaceholder("Search features, actions and plans");
}

export function gridButton(page: Page): Locator {
  return page.getByRole("button", { name: "Open the launcher" });
}

/** The launcher's Views (plan views that are not flow steps): each code's text-only link name. */
const PLATES = { OVR: "Overview", "B/A": "Before/after", LBL: "Location labels" } as const;

/**
 * Opens Overview (OVR), Before/after (B/A) or Location labels (LBL) from the launcher's Views: these
 * are not in the flow bar. The caller waits for the URL.
 */
export async function openPlate(page: Page, code: keyof typeof PLATES) {
  await gridButton(page).click();
  await expect(launcher(page)).toBeVisible();
  await launcher(page).getByRole("group", { name: "Views", exact: true }).getByRole("link", { name: PLATES[code], exact: true }).click();
  await expect(launcher(page)).toBeHidden();
}

/** The plan plate shows once the summary has loaded on the client, so the shortcut listener is live. */
export async function planReady(page: Page) {
  await expect(page.getByRole("banner").getByText(/^Data as of /)).toBeVisible();
}
