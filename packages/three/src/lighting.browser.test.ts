import { WebGLRenderer } from "three";
import { afterAll, describe, expect, it, vi } from "vitest";

import { createRoomEnvironment } from "./lighting";

const renderer = new WebGLRenderer();
afterAll(() => renderer.dispose());

describe("createRoomEnvironment", () => {
  it("prefilters a room for image-based lighting without fetching anything", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    // The first build also creates the renderer's own lookup tables: measure from the second.
    createRoomEnvironment(renderer).dispose();
    const textures = renderer.info.memory.textures;
    const env = createRoomEnvironment(renderer);
    expect((env.texture as { isPMREMTexture?: boolean }).isPMREMTexture).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
    // The room's own render targets are freed at once; only the map stays on the GPU.
    expect(renderer.info.memory.textures).toBe(textures + 1);
    env.dispose();
    expect(renderer.info.memory.textures).toBe(textures);
    fetchSpy.mockRestore();
  });

  it("takes a blur", () => {
    const env = createRoomEnvironment(renderer, { blur: 0 });
    expect((env.texture as { isPMREMTexture?: boolean }).isPMREMTexture).toBe(true);
    env.dispose();
  });
});
