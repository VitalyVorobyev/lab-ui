/**
 * Helpers for a lit, physically shaded scene: shadow flags on loaded meshes, and an
 * image-based-lighting environment built on the GPU with no file to fetch.
 */

import { Mesh, type Object3D, PMREMGenerator, type Texture, type WebGLRenderer } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/** Which shadow flags {@link setShadowFlags} sets; a flag left out is not changed. */
export interface ShadowFlags {
  /** `castShadow` of every mesh. */
  cast?: boolean;
  /** `receiveShadow` of every mesh. */
  receive?: boolean;
}

/**
 * Set `castShadow` and `receiveShadow` on every mesh under `roots` (the roots included), for
 * meshes loaded from files, which carry neither. Shadows also need a renderer with its shadow
 * map enabled and a light whose `castShadow` is on.
 */
export function setShadowFlags(roots: Iterable<Object3D>, flags: ShadowFlags): void {
  const { cast, receive } = flags;
  for (const root of roots) {
    root.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      if (cast !== undefined) node.castShadow = cast;
      if (receive !== undefined) node.receiveShadow = receive;
    });
  }
}

/** Options of {@link createRoomEnvironment}. */
export interface RoomEnvironmentOptions {
  /** Blur of the prefiltered map, in radians. Default 0.04, a slightly softened room. */
  blur?: number;
}

/** An environment map built by {@link createRoomEnvironment}. */
export interface RoomEnvironmentMap {
  /** The prefiltered map: assign it to `scene.environment` (or a material's `envMap`). */
  texture: Texture;
  /** Free the map's GPU memory. Unset it from the scene first. */
  dispose(): void;
}

/**
 * A neutral studio room — a lit box with soft area lights — prefiltered for image-based
 * lighting, so metal and glossy surfaces have something to reflect. Built on the GPU with
 * `renderer`: nothing is fetched. Use it as `scene.environment`, not as the background; dispose
 * it when the scene goes away.
 */
export function createRoomEnvironment(renderer: WebGLRenderer, options: RoomEnvironmentOptions = {}): RoomEnvironmentMap {
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const target = pmrem.fromScene(room, options.blur ?? 0.04);
  room.dispose();
  pmrem.dispose();
  return { texture: target.texture, dispose: () => target.dispose() };
}
