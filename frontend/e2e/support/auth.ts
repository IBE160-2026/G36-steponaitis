import type { BrowserContext, Route } from "@playwright/test";

import { type APIRequestContext, expect, type Page } from "./test";

// Shared by the journeys that start logged out (login, signup, session expiry, the demo and the
// user journeys): unique usernames, sign-up through the API, Log in through the page and the demo
// flag turned on in the browser only.

const SAME_SITE = { "Sec-Fetch-Site": "same-origin" };

/** The demo front page's headline and the titles of its four panels (UJ-5). */
export const HEADLINE = "Every move comes with a reason.";
export const PANELS = ["In your export", "Classified fast", "You decide", "On the move list"];

/** The password every account made by `signUp` has. */
export const PASSWORD = "secret";

/**
 * A fresh username: `prefix`, the time and six random digits, letters and numbers only. With a
 * three-letter prefix that is 3 + 13 + 6 = 22 letters and numbers.
 */
export function uniqueUsername(prefix = "uj3"): string {
  const digits = Math.floor(Math.random() * 1_000_000)
    .toString()
    .padStart(6, "0");
  return `${prefix}${Date.now()}${digits}`;
}

/** Signs up a new account through the API; `request` then carries its session. */
export async function signUp(request: APIRequestContext, prefix = "uj3"): Promise<string> {
  const username = uniqueUsername(prefix);
  const response = await request.post("/api/auth/signup", {
    data: { username, password: PASSWORD, password_repeat: PASSWORD },
    headers: SAME_SITE,
  });
  expect(response.status(), await response.text()).toBe(201);
  return username;
}

/** Logs in through the Log in page, which must already be open. */
export async function logIn(page: Page, username: string, password = PASSWORD) {
  const card = page.getByRole("region", { name: "Log in" });
  await expect(card).toBeVisible();
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await card.getByRole("button", { name: "Log in" }).click();
}

/**
 * How long the page Log out opens may take to arrive: the page guard's hold (`LEAVE_HOLD_MS` in
 * modules/auth/auth-guard.tsx). Under a loaded e2e server the front page can take longer than the
 * default `expect` timeout, and the guard keeps waiting for it this long.
 */
export const LOG_OUT_OPENS_MS = 15_000;

/** How often a `demo` login that meets the login throttle is sent again, and the wait between. */
const DEMO_LOGIN_TRIES = 10;
const DEMO_LOGIN_WAIT_MS = 500;

/**
 * The e2e server runs as a local install (FEATURE_DEMO off, which keeps the suite free of the
 * 50-plan demo cap), so the demo is turned on in this browser only: GET /api/session is rewritten
 * to `feature_demo: true` and POST /api/auth/demo is forwarded to a real `demo`/`demo` login.
 * `onDemo` sees the method of every request to /api/auth/demo. Given a browser context instead of a
 * page, the routes apply to every page of it, including tabs the app opens.
 *
 * With the demo on, `demo` is not throttled (FR-50, AD-18). The local install does throttle it:
 * attempts are counted before the password check, so five `demo` logins in flight at once (the
 * browsers of the gate run the same specs together) answer 429 `login_locked` until the first
 * success clears the count. A `demo` login through these routes therefore sends a 429 again, as
 * the worker login in support/test.ts does, so the page sees what the demo deployment gives.
 */
export async function turnDemoOn(page: Page | BrowserContext, onDemo?: (method: string) => void) {
  const demoLogin = async (route: Route, headers: Record<string, string>) => {
    const url = new URL("/api/auth/login", route.request().url()).toString();
    const postData = JSON.stringify({ username: "demo", password: "demo" });
    for (let attempt = 1; ; attempt++) {
      const response = await route.fetch({ url, method: "POST", headers, postData });
      if (response.status() !== 429 || attempt >= DEMO_LOGIN_TRIES) return response;
      await new Promise((resolve) => setTimeout(resolve, DEMO_LOGIN_WAIT_MS));
    }
  };
  await page.route("**/api/session", async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as Record<string, unknown>;
    await route.fulfill({ response, json: { ...body, feature_demo: true } });
  });
  await page.route("**/api/auth/demo", async (route) => {
    const request = route.request();
    onDemo?.(request.method());
    const response = await demoLogin(route, { ...request.headers(), "content-type": "application/json" });
    await route.fulfill({ response });
  });
  // Log in typed as demo/demo with the right password: unthrottled too. Any other login passes through.
  await page.route("**/api/auth/login", async (route) => {
    const request = route.request();
    const body = request.method() === "POST" ? (request.postDataJSON() as Record<string, unknown> | null) : null;
    if (body?.username !== "demo" || body?.password !== "demo") return route.continue();
    await route.fulfill({ response: await demoLogin(route, request.headers()) });
  });
}
