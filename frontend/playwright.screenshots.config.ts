import { join } from "node:path";

import { defineConfig, devices } from "@playwright/test";

const repoRoot = join(__dirname, "..");

// README screenshots (`npm run screenshots`): the production build with both flags on, as on the
// public site (see APP_ENV below), against the e2e database (deleted on every start) and the files in `data/sample/`.
// It writes `.docs/screenshots/*.png`. Not part of the e2e gate: its own testDir and config.
export default defineConfig({
  testDir: "./screenshots",
  reporter: "list",
  use: { baseURL: "http://localhost:3000" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    command: "npm run e2e:serve",
    cwd: repoRoot,
    url: "http://localhost:3000/api/health",
    reuseExistingServer: false,
    timeout: 300_000,
    env: {
      DATABASE_URL: `sqlite:///${join(repoRoot, "backend", "var", "e2e.db")}`,
      NEXT_TELEMETRY_DISABLED: "1",
      // Local mode with both flags on: the public site's screens, without its Secure cookie, which a
      // plain-http localhost run does not keep across page loads.
      APP_ENV: "local",
      FEATURE_AUTH: "true",
      FEATURE_DEMO: "true",
    },
  },
});
