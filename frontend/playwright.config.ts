import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  workers: 1,
  use: {
    baseURL: process.env.FORGE_WEB_URL || "http://127.0.0.1:3000",
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH || undefined,
      // Software WebGL, so the 3D twin renders on GPU-less CI runners too.
      args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    },
  },
});
