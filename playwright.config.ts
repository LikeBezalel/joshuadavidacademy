import { defineConfig, devices } from "@playwright/test";

/**
 * E2E against the local stack: `npm run db:start`, `npm run seed:demo`, then
 * `npm run test:e2e`. Sign-in codes are read from the local mail catcher
 * (Mailpit). Starts `next dev` unless E2E_BASE_URL points at a running app.
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: { baseURL, screenshot: "only-on-failure" },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    { name: "desktop", dependencies: ["setup"], use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", dependencies: ["setup"], use: { ...devices["Pixel 7"] } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: "npx next dev -p 3000", url: baseURL, reuseExistingServer: true, timeout: 120_000 },
});
