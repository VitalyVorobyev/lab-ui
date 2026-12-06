// @ts-check
/**
 * Run every story of a package as a test: render it and run its `play` (the stories are the
 * fixtures). Accessibility and server rendering are checked over the same
 * stories by the Storybook app's harness; this is the per-package run that counts towards
 * the package's own coverage.
 *
 *     // src/stories.test.tsx
 *     import { runStories } from "@vitavision/config-vitest/stories";
 *     runStories(import.meta.glob("./**\/*.stories.tsx", { eager: true }), { decorators: [...] });
 *
 * A story that is slow to render on a software GPU (a CI runner) can raise its own test timeout
 * with `parameters: { testTimeout: 60_000 }` (milliseconds); the others keep the default.
 */

import { composeStories, setProjectAnnotations } from "@storybook/react-vite";
import { afterEach, describe, it } from "vitest";

/**
 * @param {Record<string, any>} modules  story modules, e.g. from `import.meta.glob(…, { eager: true })`
 * @param {Record<string, unknown>} [annotations]  project annotations (decorators, parameters)
 */
export function runStories(modules, annotations = {}) {
  setProjectAnnotations(annotations);
  /** @type {HTMLElement | null} */
  let mounted = null;
  afterEach(() => {
    mounted?.remove();
    mounted = null;
  });
  for (const [path, module] of Object.entries(modules)) {
    const title = module.default?.title ?? path;
    describe(title, () => {
      for (const [name, Story] of Object.entries(composeStories(module))) {
        /** @type {number | undefined} */
        const timeout = /** @type {any} */ (Story).parameters?.testTimeout;
        it(
          name,
          async () => {
            mounted = document.createElement("div");
            document.body.append(mounted);
            await /** @type {any} */ (Story).run({ canvasElement: mounted });
          },
          timeout,
        );
      }
    });
  }
}
