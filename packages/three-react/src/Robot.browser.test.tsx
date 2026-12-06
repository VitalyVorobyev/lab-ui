import { cleanup, render } from "@testing-library/react";
import type { FrameTreeRuntime, MeshLoader } from "@vitavision/three";
import { BoxGeometry, Mesh, MeshStandardMaterial, type Object3D } from "three";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";

import { FrameTree } from "./FrameTree";
import { Robot, type RobotProps } from "./Robot";
import { SceneCanvas } from "./SceneCanvas";

// Tailwind is not compiled here; the canvas only renders once its box has a size.
const style = document.createElement("style");
style.textContent = ".viewport { width: 240px; height: 160px; }";
document.head.append(style);
afterAll(() => style.remove());
afterEach(cleanup);

const I = { rotation: [0, 0, 0, 1], translation: [0, 0, 0] };
const baked = { dt: 1, frames: ["world", "arm/base", "arm/tool"], samples: [{ t: 0, world_se3_frame: [I, I, I] }] };
const VISUALS = [
  { link: "base", mesh: "base.glb" },
  { link: "tool", mesh: "tool.glb" },
];

/** A loader whose meshes carry their own orange metal material, as a glTF file would. */
function sourceLoader() {
  const load = vi.fn(() =>
    Promise.resolve<Object3D>(new Mesh(new BoxGeometry(0.1, 0.1, 0.1), new MeshStandardMaterial({ color: "orange", metalness: 1 }))),
  );
  return { load } satisfies MeshLoader;
}

const WAIT = { timeout: 10_000 };

function cell(props: Partial<RobotProps> & Pick<RobotProps, "loader">, onRuntime: (r: FrameTreeRuntime) => void) {
  return (
    <SceneCanvas className="viewport" grid={0}>
      <FrameTree baked={baked} onRuntime={onRuntime}>
        <Robot id="arm" visuals={VISUALS} resolve={(p) => p} {...props} />
      </FrameTree>
    </SceneCanvas>
  );
}

const meshAt = (runtime: FrameTreeRuntime, link: string) => runtime.frame(`arm/${link}`)!.children[0] as Mesh | undefined;

describe("Robot", () => {
  it("draws in the theme material, casting no shadows, by default", async () => {
    let runtime: FrameTreeRuntime | undefined;
    render(cell({ loader: sourceLoader() }, (r) => (runtime = r)));
    await vi.waitFor(() => expect(runtime && meshAt(runtime, "tool")).toBeDefined(), WAIT);
    const base = meshAt(runtime!, "base")!;
    const tool = meshAt(runtime!, "tool")!;
    expect(base.material).toBe(tool.material);
    expect((base.material as MeshStandardMaterial).metalness).toBe(0.1);
    expect([base.castShadow, base.receiveShadow]).toEqual([false, false]);
  });

  it("keeps the source materials, sets shadow flags and decorates each link once", async () => {
    let runtime: FrameTreeRuntime | undefined;
    const loader = sourceLoader();
    const decorated: string[] = [];
    const props = (extra: Partial<RobotProps> = {}): Partial<RobotProps> & Pick<RobotProps, "loader"> => ({
      loader,
      materials: "source",
      castShadow: true,
      receiveShadow: true,
      // A new function on every render, as an inline prop would be.
      decorate: (link, object) => {
        decorated.push(link);
        object.userData.decorated = true;
      },
      ...extra,
    });
    const { rerender } = render(cell(props(), (r) => (runtime = r)));
    await vi.waitFor(() => expect(runtime && meshAt(runtime, "tool")).toBeDefined(), WAIT);
    const base = meshAt(runtime!, "base")!;
    const tool = meshAt(runtime!, "tool")!;
    expect(base.material).not.toBe(tool.material);
    expect((base.material as MeshStandardMaterial).metalness).toBe(1);
    await vi.waitFor(() => expect([tool.castShadow, tool.receiveShadow]).toEqual([true, true]), WAIT);
    expect(decorated.sort()).toEqual(["base", "tool"]);
    expect(base.userData.decorated).toBe(true);

    // A new `decorate` and new shadow flags do not reload the meshes.
    rerender(cell(props({ receiveShadow: false }), (r) => (runtime = r)));
    await vi.waitFor(() => expect(tool.receiveShadow).toBe(false), WAIT);
    expect(tool.castShadow).toBe(true);
    expect(loader.load).toHaveBeenCalledTimes(2);
    expect(decorated).toHaveLength(2);

    // Switching to the theme material reloads them.
    rerender(cell(props({ materials: "theme" }), (r) => (runtime = r)));
    await vi.waitFor(() => expect(loader.load).toHaveBeenCalledTimes(4), WAIT);
    await vi.waitFor(() => expect(decorated).toHaveLength(4), WAIT);
    const reloaded = meshAt(runtime!, "tool")!;
    expect(reloaded).not.toBe(tool);
    expect(reloaded.material).toBe(meshAt(runtime!, "base")!.material);
    expect((reloaded.material as MeshStandardMaterial).metalness).toBe(0.1);
    expect(tool.parent).toBeNull();
  });
});
