import { join } from "node:path";

import { defineConfig, devices } from "@playwright/test";

const repoRoot = join(__dirname, "..");

export default defineConfig({
  testDir: "./e2e",
  // e2e/production runs only under playwright.production.config.ts (APP_ENV=production, demo on).
  testIgnore: "production/**",
  // Runs after the web server is up. Only matters when a reused `next dev` server runs (it compiles
  // every route once); against the production build it is a quick no-op warm-up.
  globalSetup: "./e2e/support/warm-routes.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    {
      name: "msedge",
      // Edge on macOS fails CVDisplayLinkCreateWithCGDisplay under Playwright, so its GPU compositor
      // never produces a frame: requestAnimationFrame never fires and every "stable" check hangs.
      // Software compositing (--disable-gpu) renders frames normally. Only on macOS.
      use: {
        ...devices["Desktop Edge"],
        channel: "msedge",
        launchOptions: { args: process.platform === "darwin" ? ["--disable-gpu"] : [] },
      },
    },
    // Safari's engine. Safari does not focus a button or link on a mouse click and leaves links
    // out of the Tab order (Option+Tab reaches them): `e2e/support/test.ts` has helpers for both.
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: {
    // A production build (`next build` + `next start`) and a multi-worker backend: dev-mode React
    // re-renders and a single GIL-bound backend process made journeys slow under parallel workers.
    command: "npm run e2e:serve",
    cwd: repoRoot,
    url: "http://localhost:3000/api/health",
    reuseExistingServer: !process.env.CI,
    // Covers `next build` plus migrations and server start.
    timeout: 300_000,
    env: {
      DATABASE_URL: `sqlite:///${join(repoRoot, "backend", "var", "e2e.db")}`,
      NEXT_TELEMETRY_DISABLED: "1",
      // Auth on (Stories 9.1, 9.2): every page needs a session, so the shared `test` in
      // e2e/support/test.ts logs each worker in as a fixed e2e account.
      FEATURE_AUTH: "true",
    },
  },
});
