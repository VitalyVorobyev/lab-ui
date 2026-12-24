import { WebGLRenderer } from "three";
import { afterAll, describe, expect, it, vi } from "vitest";

import { createRoomEnvironment } from "./lighting";

const renderer = new WebGLRenderer();
afterAll(() => {
  // Reading a pixel waits for the GPU: the next file would otherwise wait for the last room.
  const gl = renderer.getContext();
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  renderer.dispose();
});

/**
 * One room environment is about 7 s of work for the software GPU of a slow CI runner, and the
 * first test builds two. The limit is four times that.
 */
const ROOM_TEST_MS = 60_000;

describe("createRoomEnvironment", { timeout: ROOM_TEST_MS }, () => {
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
