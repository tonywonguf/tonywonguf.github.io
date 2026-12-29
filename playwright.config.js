import { defineConfig } from "@playwright/test";

const browserName = process.env.BROWSER || "chromium";
// The CI machines have no GPU, so Chromium needs these flags for WebGL. WebKit does not start with them.
const args = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"];

export default defineConfig({
  testDir: "test/e2e",
  timeout: 45000,
  // All tests are in one file, and --shard divides a file only when its tests can run in parallel.
  // One worker keeps the timing tests away from the CPU load of other pages.
  fullyParallel: true,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:4321",
    browserName,
    screenshot: "only-on-failure",
    launchOptions: browserName === "chromium" ? { args } : {},
  },
  webServer: [
    {
      command: "npx astro preview --port 4321 --host 127.0.0.1",
      url: "http://127.0.0.1:4321/",
      reuseExistingServer: true,
      timeout: 30000,
    },
    // The same site with a made-up resume, for the windows in fit.spec.js. It needs its own build.
    {
      command: "node scripts/resume-fixture.mjs --port 4322",
      url: "http://127.0.0.1:4322/",
      reuseExistingServer: true,
      timeout: 120000,
      gracefulShutdown: { signal: "SIGTERM", timeout: 2000 },
    },
  ],
});
