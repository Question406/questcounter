import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  timeout: 60000,
  reporter: "list",
  use: {
    channel: process.env.CHROME_CHANNEL || "chrome",
    viewport: { width: 1536, height: 940 },
    locale: "zh-CN",
    screenshot: "only-on-failure",
    trace: process.env.CI ? "retain-on-failure" : "off",
    actionTimeout: 4500,
  },
});
