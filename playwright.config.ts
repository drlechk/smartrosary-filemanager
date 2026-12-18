import { defineConfig } from "@playwright/test";
const ci = !!process.env.CI;
const url = ci ? "http://127.0.0.1:5188" : "http://127.0.0.1:5187";
export default defineConfig({
  testMatch: "**/*.spec.ts",
  use: { baseURL: url, channel: ci ? undefined : "chrome" },
  webServer: {
    command: ci ? "npm run preview" : "npm run dev",
    url,
    reuseExistingServer: !ci,
  },
});
