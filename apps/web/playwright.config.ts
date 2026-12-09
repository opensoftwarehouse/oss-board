import { defineConfig, devices } from "@playwright/test";

const port = 3100;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // Production build: what ships is what is tested
    command: `bun run build && bun run start --port ${port}`,
    url: `http://localhost:${port}/login`,
    // the specs drive the demo; a developer's .env.local may point at the API
    env: { NEXT_PUBLIC_DATA_SOURCE: "demo" },
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
});
