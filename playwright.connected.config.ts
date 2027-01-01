import { defineConfig } from "@playwright/test";
export default defineConfig({
  outputDir: "test-results-connected",
  testDir: "./tests/browser", testMatch: ["connected.spec.ts", "membership.spec.ts", "taxonomy-connected.spec.ts", "extraction-connected.spec.ts"], workers: 1,
  timeout: 90_000, expect: { timeout: 15_000 },
  use: { baseURL: "http://127.0.0.1:3110", actionTimeout: 15_000, trace: "retain-on-failure" },
  webServer: [
    { command: "node tests/support/supabase-service.mjs", url: "http://127.0.0.1:54329/health", reuseExistingServer: false, timeout: 90_000 },
    { command: "pnpm exec next start --hostname 127.0.0.1 --port 3110", url: "http://127.0.0.1:3110/catalog", reuseExistingServer: false, timeout: 90_000,
      env: { APP_ORIGIN: "http://127.0.0.1:3110", SUPABASE_URL: "http://127.0.0.1:54329", SUPABASE_PUBLISHABLE_KEY: "fixture-publishable-key", SUPABASE_LIBRARY_ID: "00000000-0000-4000-8000-000000000001", SUPABASE_SECRET_KEY: "sb_secret_isolated_test_key",
      // The provider boundary is stubbed by the loopback fixture.
      GOOGLE_GEMINI_BASE_URL: "http://127.0.0.1:54329", GEMINI_API_KEY: "fixture-gemini-key", GEMINI_MODEL: "gemini-3.5-flash-lite" } },
  ],
});
