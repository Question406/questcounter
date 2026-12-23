import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  workers: 1,
  timeout: 60000,
  reporter: "list",
  use: {
    channel: process.env.CHROME_CHANNEL || "chrome",
    viewport: { width: 1536, height: 940 },
    locale: "zh-CN",
    screenshot: "only-on-failure",
    actionTimeout: 4500,
  },
});
