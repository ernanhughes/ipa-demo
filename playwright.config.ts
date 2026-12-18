import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  reporter: [["list"]],
  use: { baseURL: "http://127.0.0.1:5299/demos/ipa-library/" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // DEMO_SERVE_DIR lets the qualification target an extracted release
    // archive instead of the development build.
    command: `node scripts/serve-nested.mjs ${process.env.DEMO_SERVE_DIR || "dist"}`,
    url: "http://127.0.0.1:5299/demos/ipa-library/",
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
