import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { playwright } from "@vitest/browser-playwright";
import { defaultClientConditions, defaultServerConditions } from "vite";
import { defineConfig } from "vitest/config";

/**
 * The §4 story harness. Every story in `packages/*` is a fixture for two projects:
 *
 *   - `browser`: rendered in Chromium (Vitest browser mode) with the real Tailwind CSS, its
 *     `play` function run, then axe in the light and the dark theme — 0 serious/critical;
 *   - `ssr`: `renderToString` in Node with 0 console errors or warnings (vitavision renders
 *     on the server, so every package must);
 *   - `webkit`: the zoom-sharpness test in WebKit;
 *   - `motion`: Chromium started with `prefers-reduced-motion: reduce`, for the tests that
 *     need the media query to be genuinely in effect (the `browser` project leaves it off).
 */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { conditions: ["@vitavision/source", ...defaultClientConditions] },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "browser",
          include: ["test/**/*.browser.test.tsx"],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: "chromium" }],
            viewport: { width: 1280, height: 800 },
          },
        },
      },
      {
        extends: true,
        // The zoom-sharpness test again in WebKit, the engine of Safari and of a desktop webview.
        test: {
          name: "webkit",
          include: ["test/crisp-zoom.browser.test.tsx"],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: "webkit" }],
            viewport: { width: 1280, height: 800 },
          },
        },
      },
      {
        extends: true,
        test: {
          name: "motion",
          include: ["test/**/*.motion.test.tsx"],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright({ contextOptions: { reducedMotion: "reduce" } }),
            instances: [{ browser: "chromium" }],
            viewport: { width: 1280, height: 800 },
          },
        },
      },
      {
        extends: true,
        // Node-side resolution ignores `resolve.conditions`: without these, a workspace package
        // resolves to its `dist/` (absent on a clean checkout) instead of its sources.
        ssr: { resolve: { conditions: ["@vitavision/source", ...defaultServerConditions] } },
        test: {
          name: "ssr",
          environment: "node",
          include: ["test/**/*.ssr.test.tsx"],
          server: { deps: { inline: [/@vitavision\//] } },
        },
      },
    ],
  },
});
