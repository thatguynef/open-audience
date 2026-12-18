import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 8790);
const baseURL = `http://openaudience.localhost:${port}`;

// One worker, in order: the tests share the dev organization's data, and a
// handle is read once a day, so each test uses handles of its own.
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    locale: "en-US",
    timezoneId: "UTC",
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
  },
  webServer: {
    command: "sh e2e/server.sh",
    url: baseURL,
    timeout: 180_000,
    reuseExistingServer: false,
    // SIGTERM lets e2e/server.sh stop the dev server's children and drop its copy.
    gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
    env: { E2E_PORT: String(port) },
  },
});
