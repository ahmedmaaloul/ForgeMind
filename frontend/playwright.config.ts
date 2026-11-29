import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  workers: 1,
  use: {
    baseURL: process.env.FORGE_WEB_URL || "http://127.0.0.1:3000",
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
  },
});
