import { defineConfig } from "@playwright/test";
import { activeServer, disabledServer, websiteId } from "./tests/browser/settings.mjs";

const builds = [
   { server: activeServer, outDir: "analytics-enabled", flag: "true" },
   { server: disabledServer, outDir: "analytics-disabled", flag: "false" },
];

export default defineConfig({
   testDir: "./tests/browser",
   workers: 2,
   fullyParallel: true,
   use: {
      channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL,
      launchOptions: { args: ["--use-fake-device-for-media-stream"] },
      serviceWorkers: "block",
      trace: "retain-on-failure",
   },
   webServer: builds.map(({ server, outDir, flag }) => {
      const buildDir = `.consent-build.local/${outDir}`;
      return {
         command: `npm run build -- --outDir ${buildDir} && npm run preview -- --outDir ${buildDir} --host 127.0.0.1 --port ${new URL(server).port} --strictPort`,
         url: `${server}/privacy`,
         timeout: 120_000,
         env: {
            VITE_API_URL: "/api",
            VITE_USDA_API_KEY: "browser-test-only",
            VITE_CLOUDINARY_URL: "https://res.cloudinary.com/macromonitor-fixture/image/upload/",
            VITE_UMAMI_ENABLED: flag,
            VITE_UMAMI_WEBSITE_ID: websiteId,
         },
      };
   }),
});
