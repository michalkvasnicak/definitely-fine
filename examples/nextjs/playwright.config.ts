import { defineConfig, devices } from "@playwright/test";

const port = 3006;

export default defineConfig({
  testDir: "./tests",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "on-first-retry",
  },
  webServer: {
    command: "pnpm build && pnpm start",
    port,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
