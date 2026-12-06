import {
  type MeshLoader,
  type RobotVisual,
  applyRobotMaterial,
  attachRobotVisuals,
  disposeObject,
  loadRobotVisuals,
  setShadowFlags,
} from "@vitavision/three";
import { useEffect, useRef, useState } from "react";
import type { MeshStandardMaterial, Object3D } from "three";

import { useSceneColors } from "./colors";
import { AtFrame, useFrameTree } from "./FrameTree";
import { FrameAxes } from "./gizmos";
import { invalidateScene } from "./sceneSignal";

/** Props of {@link Robot}. */
export interface RobotProps {
  /** Scene robot id: its links are frames `"<id>/<link>"`. */
  id: string;
  /** The manifest's `visuals`. */
  visuals: readonly RobotVisual[];
  /** Maps a manifest-relative mesh path to a URL. Read when the meshes load (a new `visuals`). */
  resolve: (meshPath: string) => string;
  /** Mesh loader (default: glTF). Read when the meshes load (a new `visuals`). */
  loader?: MeshLoader;
  /** Links to draw axes for, e.g. the TCP; links whose mesh failed get axes too. */
  axes?: readonly string[];
  /** Called once loading settles with the links whose mesh failed. */
  onLoaded?: ((failed: { link: string; error: string }[]) => void) | undefined;
  /**
   * `"theme"` draws every link in one matte material from the `fg-muted` token; `"source"` keeps
   * the materials the mesh files carry (their colours, metalness and textures). Changing it
   * reloads the meshes. Default `"theme"`.
   */
  materials?: "theme" | "source";
  /** Whether the link meshes cast shadows (see `SceneCanvas`'s `shadows`). Default `false`. */
  castShadow?: boolean;
  /**
   * Whether the link meshes receive shadows, their own included. Default `false`. Under
   * `SceneCanvas` `shadows="soft"` a receiving mesh also casts (three.js VSM), whatever
   * `castShadow` says.
   */
  receiveShadow?: boolean;
  /**
   * Called once for each loaded link mesh, after it is attached to its frame and its material
   * set, e.g. to add texture coordinates or textures. With `materials="theme"` every link shares
   * one material. Read when the meshes load: a new function does not reload them.
   */
  decorate?: ((link: string, object: Object3D) => void) | undefined;
}

/**
 * A robot's link meshes, attached to its link frames in the enclosing `FrameTree`, in one
 * matte material from the `fg-muted` token, or in the materials of the mesh files with
 * `materials="source"`. Attaching, removing or recolouring the meshes
 * invalidates the scene (see {@link invalidateScene}), so a `SensorImage` of it redraws.
 */
export function Robot({
  id,
  visuals,
  resolve,
  loader,
  axes = [],
  onLoaded,
  materials = "theme",
  castShadow = false,
  receiveShadow = false,
  decorate,
}: RobotProps) {
  const runtime = useFrameTree();
  const colors = useSceneColors();
  const [state, setState] = useState<{
    meshes: ReadonlyMap<string, Object3D> | null;
    material: MeshStandardMaterial | null;
    failed: string[];
  }>({ meshes: null, material: null, failed: [] });
  const onLoadedRef = useRef(onLoaded);
  const decorateRef = useRef(decorate);
  // Inline `resolve`/`loader`/`decorate` (and a re-created but equal `visuals`) must not re-fetch
  // and re-attach every mesh on each parent render: load by the visuals' content.
  const sourceRef = useRef({ resolve, loader });
  useEffect(() => {
    onLoadedRef.current = onLoaded;
    decorateRef.current = decorate;
    sourceRef.current = { resolve, loader };
  }, [onLoaded, decorate, resolve, loader]);
  const visualsKey = JSON.stringify(visuals);

  useEffect(() => {
    let cancelled = false;
    let meshes: Map<string, Object3D> | undefined;
    let material: MeshStandardMaterial | undefined;
    const { resolve: resolveUrl, loader: meshLoader } = sourceRef.current;
    void loadRobotVisuals(JSON.parse(visualsKey) as RobotVisual[], resolveUrl, meshLoader).then((result) => {
      if (cancelled) {
        for (const m of result.meshes.values()) disposeObject(m);
        return;
      }
      meshes = result.meshes;
      attachRobotVisuals(runtime, id, meshes);
      // Built neutral; the effect below applies the theme colour (and follows it).
      if (materials === "theme") material = applyRobotMaterial(meshes.values(), "gray");
      for (const [link, object] of meshes) decorateRef.current?.(link, object);
      setState({ meshes, material: material ?? null, failed: result.failed.map((f) => f.link) });
      onLoadedRef.current?.(result.failed);
      invalidateScene(runtime);
    });
    return () => {
      cancelled = true;
      for (const m of meshes?.values() ?? []) {
        m.removeFromParent();
        disposeObject(m);
      }
      material?.dispose();
      if (meshes) invalidateScene(runtime);
    };
  }, [runtime, id, visualsKey, materials]);

  useEffect(() => {
    if (!state.meshes) return;
    setShadowFlags(state.meshes.values(), { cast: castShadow, receive: receiveShadow });
    invalidateScene(runtime);
  }, [runtime, state.meshes, castShadow, receiveShadow]);

  useEffect(() => {
    if (!state.material) return;
    state.material.color.set(colors.muted);
    invalidateScene(runtime);
  }, [runtime, state.material, colors.muted]);

  return (
    <>
      {[...new Set([...axes, ...state.failed])].map((link) => (
        <AtFrame key={link} name={`${id}/${link}`}>
          <FrameAxes size={0.06} />
        </AtFrame>
      ))}
    </>
  );
}
