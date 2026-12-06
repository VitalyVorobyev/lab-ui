import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Points } from "three";
import { describe, expect, it } from "vitest";

import { setShadowFlags } from "./lighting";

const mesh = () => new Mesh(new BoxGeometry(), new MeshBasicMaterial());

describe("setShadowFlags", () => {
  it("sets both flags on every mesh under every root, the roots included", () => {
    const root = new Group();
    const child = new Group();
    const a = mesh();
    const b = mesh();
    const c = mesh();
    root.add(a, child);
    child.add(b);
    setShadowFlags([root, c], { cast: true, receive: true });
    for (const m of [a, b, c]) {
      expect(m.castShadow).toBe(true);
      expect(m.receiveShadow).toBe(true);
    }
  });

  it("changes only the flags it is given", () => {
    const m = mesh();
    m.receiveShadow = true;
    setShadowFlags([m], { cast: true });
    expect([m.castShadow, m.receiveShadow]).toEqual([true, true]);
    setShadowFlags([m], { receive: false });
    expect([m.castShadow, m.receiveShadow]).toEqual([true, false]);
    setShadowFlags([m], {});
    expect([m.castShadow, m.receiveShadow]).toEqual([true, false]);
  });

  it("leaves objects that are not meshes alone", () => {
    const root = new Group();
    const points = new Points();
    root.add(points);
    setShadowFlags([root], { cast: true, receive: true });
    expect([root.castShadow, root.receiveShadow, points.castShadow, points.receiveShadow]).toEqual([false, false, false, false]);
  });
});
