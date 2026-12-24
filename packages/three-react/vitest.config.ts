import { library } from "@vitavision/config-vitest";
import { mergeConfig } from "vitest/config";

// One file at a time in each browser. The WebGL contexts of a browser share one GPU thread,
// and on software WebGL a room environment occupies it for seconds: a test file beside it
// cannot draw until that is done, and runs into its time limit.
export default mergeConfig(library(), { test: { fileParallelism: false } });
