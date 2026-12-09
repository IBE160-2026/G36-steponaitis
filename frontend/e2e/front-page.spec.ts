import { HEADLINE, LOG_OUT_OPENS_MS, logIn, PANELS, signUp, turnDemoOn } from "./support/auth";
import { expect, type Page, test } from "./support/test";

// UJ-5 "an examiner tries the app" (Story 9.6, FR-40, FR-50, NFR-5, UX-DR54): the demo front page.
// The e2e server runs as a local install (FEATURE_DEMO off, which keeps the suite free of the
// 50-plan demo cap), so these tests turn the flag on in the browser only, as demo-version.spec.ts
// does: GET /api/session is rewritten to `feature_demo: true` and POST /api/auth/demo is forwarded to
// a real `demo`/`demo` login.

test.use({ storageState: { cookies: [], origins: [] } });

function hero(page: Page) {
  return page.getByRole("main");
}

test.describe("uj5 the demo front page", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await turnDemoOn(page);
  });

  test("nfr5 uj5 the demo front page shows the flow and its three ways in", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/$/);

    const banner = page.getByRole("banner");
    await expect(banner).toHaveCount(1);
    await expect(banner.getByText("Smart Warehouse Planner", { exact: true })).toBeVisible();
    const opener = banner.getByRole("button", { name: "How it works" });
    await expect(opener).toBeVisible();
    // Log in is in the hero only: the header holds no link.
    await expect(banner.getByRole("link")).toHaveCount(0);
    // The app toolbar, its flow bar and the avatar are absent.
    await expect(banner.getByRole("button", { name: "User menu" })).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Plan steps" })).toHaveCount(0);

    const main = hero(page);
    await expect(main.getByRole("heading", { level: 1, name: HEADLINE })).toBeVisible();
    await expect(main.getByRole("link", { name: "Log in" })).toBeVisible();
    await expect(main.getByRole("link", { name: "Create account" })).toBeVisible();
    const demo = main.getByRole("button", { name: "Demo version" });
    await expect(demo).toBeVisible();
    await expect(demo.locator('[data-icon="play"]')).toBeVisible();
    await expect(main.getByRole("img", { name: /A shelf wall in aisle G, section 14/ })).toBeVisible();
    await expect(main.getByText("RULE 1 · MOVE 1")).toBeVisible();

    // How it works stays closed until its button is pressed.
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator("[data-how-it-works-guide]")).toHaveCount(0);

    const flow = page.locator("#one-part");
    await expect(flow.getByRole("heading", { level: 2, name: "One part, start to finish" })).toBeVisible();
    const items = flow.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 3 }) });
    await expect(items).toHaveCount(4);
    for (const [index, title] of PANELS.entries()) {
      await expect(items.nth(index).getByRole("heading", { level: 3 })).toHaveText(title);
    }
    // Static illustrations: no control inside the panels.
    await expect(flow.getByRole("button")).toHaveCount(0);
    await expect(flow.getByRole("link")).toHaveCount(0);

    // Nothing scrolls sideways at 320px wide.
    await page.setViewportSize({ width: 320, height: 800 });
    await expect(main.getByRole("heading", { level: 1, name: HEADLINE })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("nfr5 uj5 How it works opens the guide in a dialog over the front page", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 500 });
    await page.goto("/");
    const opener = page.getByRole("banner").getByRole("button", { name: "How it works" });

    await opener.click();
    const guide = page.getByRole("dialog", { name: "How it works" });
    await expect(guide).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
    await expect(guide.getByText(/^Smart Warehouse Planner turns your warehouse exports into a plan of part moves\./)).toBeVisible();
    await expect(guide.getByRole("heading", { level: 3 })).toHaveText(["The three rules", "How many rounds"]);
    await expect(guide.locator("[data-guide-step]")).toHaveCount(5);
    await expect(guide.locator("[data-guide-rule]")).toHaveCount(3);
    // Close is the dialog's only control.
    await expect(guide.getByRole("button")).toHaveCount(1);
    await expect(guide.getByRole("button", { name: "Close How it works" })).toBeVisible();
    await expect(guide.getByRole("link")).toHaveCount(0);

    // The dialog fits the window and its guide scrolls under the title and Close.
    const box = await guide.boundingBox();
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(500);
    const lastRound = guide.getByText("Keep running rounds until one finds nothing more to suggest.", { exact: false });
    await expect(lastRound).not.toBeInViewport();
    await lastRound.scrollIntoViewIfNeeded();
    await expect(lastRound).toBeInViewport();
    await expect(guide.getByRole("heading", { name: "How it works" })).toBeInViewport();

    // Escape closes it and gives focus back to the header button.
    await page.keyboard.press("Escape");
    await expect(guide).toHaveCount(0);
    await expect(opener).toBeFocused();

    // Close does too.
    await opener.click();
    await guide.getByRole("button", { name: "Close How it works" }).click();
    await expect(guide).toHaveCount(0);

    // Nothing in it scrolls sideways at 320px wide.
    await page.setViewportSize({ width: 320, height: 640 });
    await opener.click();
    await expect(guide).toBeVisible();
    const overflow = await guide
      .locator("[data-how-it-works-scroll]")
      .evaluate((element) => element.scrollWidth - element.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("fr50 uj5 Demo version from the front page opens the saved-plans list as demo, and Log out returns to the front page", async ({
    page,
  }) => {
    await page.goto("/");
    await hero(page).getByRole("button", { name: "Demo version" }).click();

    await expect(page).toHaveURL(/\/plans$/);
    await expect(page.getByRole("heading", { name: "Saved plans", level: 1 })).toBeVisible();
    const avatar = page.getByRole("banner").getByRole("button", { name: "User menu" });
    await expect(avatar).toHaveText("DE");

    await avatar.click();
    await page.getByRole("menu").getByRole("menuitem", { name: "Log out" }).click();

    await expect(page).toHaveURL(/\/$/, { timeout: LOG_OUT_OPENS_MS });
    await expect(page.getByRole("heading", { level: 1, name: HEADLINE })).toBeVisible();
    await expect(page.getByRole("banner").getByRole("button", { name: "User menu" })).toHaveCount(0);
  });

  test("fr50 uj5 Demo version asks before switching a user logged in with their own account to demo", async ({
    page,
  }) => {
    const demoPosts: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === "/api/auth/demo") demoPosts.push(request.method());
    });
    // page.request shares the browser's cookies: the new account's session is the page's session.
    const username = await signUp(page.request, "uj5");
    await page.goto("/");
    const demoButton = hero(page).getByRole("button", { name: "Demo version" });
    const confirm = page.getByRole("alertdialog", { name: "Switch to the demo account?" });

    // Cancel changes nothing: still the front page, no demo login, focus back on Demo version.
    await demoButton.click();
    await expect(confirm).toBeVisible();
    await expect(confirm).toContainText(
      `You are logged in as ${username}. Demo version logs you out and logs you in as demo. To come back, log in again with your own password.`,
    );
    await expect(confirm.getByRole("button", { name: "Cancel" })).toBeFocused();
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(confirm).toBeHidden();
    await expect(demoButton).toBeFocused();
    await expect(page).toHaveURL(/\/$/);

    // Escape closes it the same way.
    await demoButton.click();
    await expect(confirm).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(confirm).toBeHidden();
    await expect(demoButton).toBeFocused();
    expect(demoPosts).toEqual([]);

    // Switch runs Demo version: the saved-plans list as demo.
    await demoButton.click();
    await confirm.getByRole("button", { name: "Switch" }).click();
    await expect(page).toHaveURL(/\/plans$/);
    await expect(page.getByRole("heading", { name: "Saved plans", level: 1 })).toBeVisible();
    await expect(page.getByRole("banner").getByRole("button", { name: "User menu" })).toHaveText("DE");
    expect(demoPosts).toEqual(["POST"]);

    // Logged in as demo, Demo version runs at once with no question.
    await page.goto("/");
    await demoButton.click();
    // No Switch is pressed here: reaching the list proves no question stood in the way.
    await expect(page).toHaveURL(/\/plans$/);
    expect(demoPosts).toEqual(["POST", "POST"]);

    // The Log in page, opened by URL while logged in with an own account, asks the same way.
    const other = await signUp(page.request, "uj5");
    await page.goto("/login");
    const card = page.getByRole("region", { name: "Log in" });
    await card.getByRole("button", { name: "Demo version" }).click();
    await expect(confirm).toContainText(`You are logged in as ${other}.`);
    await expect(confirm.getByRole("button", { name: "Cancel" })).toBeFocused();
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(confirm).toBeHidden();
    await expect(card.getByRole("button", { name: "Demo version" })).toBeFocused();
    await expect(page).toHaveURL(/\/login$/);
    expect(demoPosts).toEqual(["POST", "POST"]);
    await card.getByRole("button", { name: "Demo version" }).click();
    await page.keyboard.press("Escape");
    await expect(confirm).toBeHidden();
    await expect(card.getByRole("button", { name: "Demo version" })).toBeFocused();
    expect(demoPosts).toEqual(["POST", "POST"]);
    await card.getByRole("button", { name: "Demo version" }).click();
    await confirm.getByRole("button", { name: "Switch" }).click();
    await expect(page).toHaveURL(/\/plans$/);
    await expect(page.getByRole("banner").getByRole("button", { name: "User menu" })).toHaveText("DE");
  });

  test("fr40 uj5 Log in and Create account on the front page open their pages", async ({ page }) => {
    await page.goto("/");
    await hero(page).getByRole("link", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("region", { name: "Log in" })).toBeVisible();

    await page.goto("/");
    await hero(page).getByRole("link", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/signup$/);
    await expect(page.getByRole("region", { name: "Create account" })).toBeVisible();
  });

  test("fr50 uj5 opening the app always starts on the front page, signed in or not, and the opened page follows", async ({
    page,
  }) => {
    // Signed out: a link into a page opens the front page first; Log in then opens the linked page.
    await page.goto("/plans/new?from=link");
    await expect(page).toHaveURL(/\/$/);
    await expect(hero(page).getByRole("heading", { level: 1, name: HEADLINE })).toBeVisible();
    await hero(page).getByRole("link", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await logIn(page, "demo", "demo");
    await expect(page).toHaveURL(/\/plans\/new\?from=link$/);
    await expect(page.getByRole("banner").getByRole("button", { name: "User menu" })).toHaveText("DE");

    // Signed in, the app link opens the front page with its three ways in, not the saved-plans list.
    await page.goto("/");
    await expect(page).toHaveURL(/\/$/);
    const main = hero(page);
    await expect(main.getByRole("heading", { level: 1, name: HEADLINE })).toBeVisible();
    await expect(main.getByRole("link", { name: "Log in" })).toBeVisible();
    await expect(main.getByRole("link", { name: "Create account" })).toBeVisible();
    await expect(main.getByRole("button", { name: "Demo version" })).toBeVisible();
    await expect(page.getByRole("banner").getByRole("button", { name: "User menu" })).toHaveCount(0);

    // Signed in, a fresh open of the saved-plans list lands on the front page; Demo version opens it.
    await page.goto("/plans");
    await expect(page).toHaveURL(/\/$/);
    await expect(main.getByRole("heading", { level: 1, name: HEADLINE })).toBeVisible();
    await main.getByRole("button", { name: "Demo version" }).click();
    await expect(page).toHaveURL(/\/plans$/);
    await expect(page.getByRole("heading", { name: "Saved plans", level: 1 })).toBeVisible();

    // A reload is not opening the app: the page stays open.
    await page.reload();
    await expect(page.getByRole("heading", { name: "Saved plans", level: 1 })).toBeVisible();
    await expect(page).toHaveURL(/\/plans$/);

    // A tab opened from an app page opens the clicked page, not the front page. The demo routes
    // cover the whole context, so the new tab sees the demo flag on too.
    await turnDemoOn(page.context());
    const [tab] = await Promise.all([
      page.waitForEvent("popup"),
      page.evaluate(() => void window.open("/plans/new", "_blank")),
    ]);
    await expect(tab).toHaveURL(/\/plans\/new$/);
    await expect(tab.getByRole("banner").getByRole("button", { name: "User menu" })).toHaveText("DE");
    await expect(tab).toHaveURL(/\/plans\/new$/);
    // The same tab opening the app by address does land on the front page: the rule is live there.
    await tab.goto("/plans");
    await expect(tab).toHaveURL(/\/$/);
    await expect(hero(tab).getByRole("heading", { level: 1, name: HEADLINE })).toBeVisible();
    await tab.close();
  });
});
