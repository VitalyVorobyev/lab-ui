import { cleanup, render } from "@testing-library/react";
import type { FrameTreeRuntime } from "@vitavision/three";
import { afterAll, afterEach, expect, it, vi } from "vitest";

import { AtFrame, FrameTree } from "./FrameTree";
import { SceneCanvas } from "./SceneCanvas";

// Tailwind is not compiled here; the canvas only renders once its box has a size.
const style = document.createElement("style");
style.textContent = ".viewport { width: 240px; height: 160px; }";
document.head.append(style);
afterAll(() => style.remove());
afterEach(cleanup);

const at = (x: number) => ({ rotation: [0, 0, 0, 1], translation: [x, 0, 0] });
const bakedAt = (x: number) => ({
  dt: 1,
  frames: ["world", "board"],
  samples: [{ t: 0, world_se3_frame: [at(0), at(x)] }],
});

it("keeps a frame's content in the scene when a new scenario is baked", async () => {
  const runtimes: FrameTreeRuntime[] = [];
  const onRuntime = (r: FrameTreeRuntime) => void runtimes.push(r);
  const cell = (baked: ReturnType<typeof bakedAt>) => (
    <SceneCanvas className="viewport" grid={0}>
      <FrameTree baked={baked} onRuntime={onRuntime}>
        <AtFrame name="board">
          <group name="content" />
        </AtFrame>
      </FrameTree>
    </SceneCanvas>
  );
  const content = (r: FrameTreeRuntime | undefined) => r?.frame("board")?.children.map((c) => c.name);
  const { rerender } = render(cell(bakedAt(1)));
  await vi.waitFor(() => expect(content(runtimes[0])).toEqual(["content"]), { timeout: 10_000 });
  for (const n of [1, 2]) {
    rerender(cell(bakedAt(n + 1)));
    await vi.waitFor(() => expect(runtimes).toHaveLength(n + 1), { timeout: 10_000 });
    await vi.waitFor(() => expect(content(runtimes[n])).toEqual(["content"]));
    expect(content(runtimes[n - 1])).toEqual([]);
  }
});
