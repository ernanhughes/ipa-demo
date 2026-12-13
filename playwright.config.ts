import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  reporter: [["list"]],
  use: { baseURL: "http://127.0.0.1:5299/demos/ipa-library/" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "node scripts/serve-nested.mjs dist",
    url: "http://127.0.0.1:5299/demos/ipa-library/",
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
