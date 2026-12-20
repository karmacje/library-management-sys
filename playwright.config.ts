import { defineConfig } from "@playwright/test";

const existingURL = process.env.PLAYWRIGHT_BASE_URL;

export default defineConfig({
  testDir: "./tests/browser",
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: { actionTimeout: 15_000, baseURL: existingURL || "http://127.0.0.1:3100", trace: "retain-on-failure" },
  webServer: existingURL ? undefined : {
    command: "pnpm exec next dev --hostname 127.0.0.1 --port 3100",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: false,
    timeout: 240_000,
  },
});
