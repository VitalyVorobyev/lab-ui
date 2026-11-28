/**
 * A zoomed stage shows the photograph's own pixels as hard blocks and draws overlay marks as
 * crisp vector strokes of a constant screen size, at any zoom: in Chromium and in WebKit (the
 * engine of Safari and of a desktop webview).
 *
 * What it measures is a screenshot of the real `ImageStage` with the real Tailwind CSS, because
 * the failure it guards against only exists in rendered pixels: a layer that the browser
 * rasterises at one scale and magnifies at another smooths a pixel edge over several screen
 * pixels and thickens a hairline. The image is a 1 px checkerboard, so every cell boundary is a
 * full black/white step: a nearest-neighbour edge is one screen pixel wide, a bilinear one is a
 * ramp. The marker is a `plus` over a flat image.
 *
 * Views are checked at once after a zoom, and after a pan with the compositor hint on, since
 * those are the moments a promoted layer shows stale pixels.
 */

import "../src/styles.css";

import { ImageLayer, ImageStage, PointSet, type StageView } from "@vitavision/stage2d";
import { createRoot, type Root } from "react-dom/client";
import { useEffect, useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";

const IMAGE = { width: 600, height: 400 };
const VIEWPORT = { width: 480, height: 320 };
const CENTRE = { x: 300, y: 200 };
/** The red channel of the `feature` overlay colour the marker is drawn in (`#ed9d43`). */
const MARK_RED = 0xed;
const ITEMS = [{ id: "centre", x: CENTRE.x, y: CENTRE.y }];

let host: HTMLElement | null = null;
let root: Root | null = null;
let setView: ((view: StageView) => void) | null = null;

afterEach(() => {
  root?.unmount();
  host?.remove();
  root = null;
  host = null;
  setView = null;
});

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const frames = async (n: number) => {
  for (let i = 0; i < n; i++) await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
};

/** A PNG object URL: a 1 px black/white checkerboard, or a flat dark grey. */
async function pictureUrl(kind: "checker" | "flat"): Promise<string> {
  const canvas = document.createElement("canvas");
  canvas.width = IMAGE.width;
  canvas.height = IMAGE.height;
  const ctx = canvas.getContext("2d")!;
  const data = ctx.createImageData(IMAGE.width, IMAGE.height);
  for (let y = 0; y < IMAGE.height; y++) {
    for (let x = 0; x < IMAGE.width; x++) {
      const v = kind === "flat" ? 32 : (x + y) & 1 ? 255 : 0;
      const i = (y * IMAGE.width + x) * 4;
      data.data[i] = data.data[i + 1] = data.data[i + 2] = v;
      data.data[i + 3] = 255;
    }
  }
  ctx.putImageData(data, 0, 0);
  const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), "image/png"));
  return URL.createObjectURL(blob);
}

function Harness({ src, marker, expose }: { src: string; marker: boolean; expose: (set: (view: StageView) => void) => void }) {
  const [view, set] = useState<StageView | null>({ scale: 0.5, tx: 0, ty: 0 });
  useEffect(() => expose(set), [expose, set]);
  return (
    <div style={{ position: "fixed", left: 0, top: 0, width: VIEWPORT.width, height: VIEWPORT.height }}>
      <ImageStage image={IMAGE} view={view} onView={set} className="rounded-none border-0" shortcuts={false}>
        <ImageLayer src={src} alt="" pixelatedAbove={1} />
        {marker && <PointSet items={ITEMS} kind="plus" halo={false} labels={false} pickable={false} />}
      </ImageStage>
    </div>
  );
}

async function mount(kind: "checker" | "flat", marker: boolean): Promise<HTMLElement> {
  const src = await pictureUrl(kind);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  root.render(<Harness src={src} marker={marker} expose={(set) => (setView = set)} />);
  const container = host;
  await expect.poll(() => container.querySelector("img")?.complete ?? false).toBe(true);
  const viewport = container.firstElementChild as HTMLElement;
  await frames(2);
  return viewport;
}

/** The view that puts the centre of image pixel `CENTRE` at the viewport's centre at `scale`. */
const centredOn = (scale: number, dx = 0): StageView => ({
  scale,
  tx: VIEWPORT.width / 2 - (CENTRE.x + 0.5) * scale + dx,
  ty: VIEWPORT.height / 2 - (CENTRE.y + 0.5) * scale,
});

/** A wheel-zoom gesture: one view per frame, each 12 % past the last, from the current scale to `target`. */
async function zoomGesture(from: number, target: number): Promise<void> {
  for (let scale = from; scale < target;) {
    scale = Math.min(target, scale * 1.12);
    setView!(centredOn(scale));
    await frames(1);
  }
}

interface Shot {
  width: number;
  height: number;
  /** Device pixels per CSS pixel. */
  dpr: number;
  data: Uint8ClampedArray;
}

async function shoot(element: HTMLElement): Promise<Shot> {
  const result = await page.screenshot({ element, save: false, base64: true });
  const base64 = typeof result === "string" ? result : (result as { base64: string }).base64;
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0);
  return {
    width: bitmap.width,
    height: bitmap.height,
    dpr: bitmap.width / VIEWPORT.width,
    data: ctx.getImageData(0, 0, bitmap.width, bitmap.height).data,
  };
}

const grey = (shot: Shot, x: number, y: number) => shot.data[(y * shot.width + x) * 4 + 1]!;

/**
 * Along a row through the checkerboard: the screen pixels that are neither black nor white (an
 * interpolated edge), and the largest step between neighbours (a hard edge is the full 255).
 */
function edgeProfile(shot: Shot): { blended: number; steps: number; weakestStep: number } {
  const y = Math.round((VIEWPORT.height / 2 + 30) * shot.dpr);
  let blended = 0;
  let steps = 0;
  let weakestStep = 255;
  for (let x = Math.round(20 * shot.dpr); x < shot.width - Math.round(20 * shot.dpr); x++) {
    const v = grey(shot, x, y);
    if (v > 12 && v < 243) blended++;
    const step = Math.abs(v - grey(shot, x - 1, y));
    if (step > 0) {
      steps++;
      weakestStep = Math.min(weakestStep, step);
    }
  }
  return { blended, steps, weakestStep };
}

/** The marker's bounding box and stroke width, in CSS pixels, from the pixels that differ from the flat image. */
function markerSize(shot: Shot): { width: number; height: number; stroke: number } {
  const isMark = (x: number, y: number) => {
    const i = (y * shot.width + x) * 4;
    return Math.abs(shot.data[i]! - 32) + Math.abs(shot.data[i + 1]! - 32) + Math.abs(shot.data[i + 2]! - 32) > 90;
  };
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (let y = 0; y < shot.height; y++) {
    for (let x = 0; x < shot.width; x++) {
      if (!isMark(x, y)) continue;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  // The vertical arm's width, three CSS pixels below the centre, where only that arm is: the
  // mark's coverage (its red against the flat image's, over the marker colour's), so a stroke that
  // straddles two screen pixels still sums to its width.
  const row = Math.round((VIEWPORT.height / 2 + 3) * shot.dpr);
  let coverage = 0;
  for (let x = Math.round((VIEWPORT.width / 2 - 8) * shot.dpr); x < Math.round((VIEWPORT.width / 2 + 8) * shot.dpr); x++) {
    coverage += Math.max(0, (shot.data[(row * shot.width + x) * 4]! - 32) / (MARK_RED - 32));
  }
  return { width: (maxX - minX + 1) / shot.dpr, height: (maxY - minY + 1) / shot.dpr, stroke: coverage / shot.dpr };
}

describe("a zoomed stage is crisp", () => {
  it.each([12.58, 16, 32])(
    "shows a 1 px checkerboard as hard blocks at %dx, right after a zoom gesture and settled",
    async (scale) => {
      const viewport = await mount("checker", false);
      await zoomGesture(0.5, scale);
      // Right after the last step: inside the window a compositor hint covers.
      await sleep(30);
      const immediately = edgeProfile(await shoot(viewport));
      await sleep(400);
      const settled = edgeProfile(await shoot(viewport));
      for (const profile of [immediately, settled]) {
        expect(profile.steps).toBeGreaterThan(8);
        expect(profile.blended).toBe(0);
        expect(profile.weakestStep).toBeGreaterThanOrEqual(250);
      }
    },
    60_000,
  );

  it("keeps the blocks hard while the view pans by a fraction of a pixel", async () => {
    const viewport = await mount("checker", false);
    setView!(centredOn(16));
    await sleep(400);
    setView!(centredOn(16, 37.3));
    await frames(2);
    await sleep(30);
    const profile = edgeProfile(await shoot(viewport));
    expect(profile.steps).toBeGreaterThan(8);
    expect(profile.blended).toBe(0);
    expect(profile.weakestStep).toBeGreaterThanOrEqual(250);
  }, 60_000);

  it("draws a marker at the same screen size and stroke width at 1x and 16x", async () => {
    const viewport = await mount("flat", true);
    setView!(centredOn(1));
    await sleep(400);
    const near = markerSize(await shoot(viewport));
    await zoomGesture(1, 16);
    await sleep(30);
    const far = markerSize(await shoot(viewport));
    setView!(centredOn(16, 0));
    await sleep(400);
    const settled = markerSize(await shoot(viewport));
    expect(near.width).toBeGreaterThan(4);
    // The default stroke is 1.5 screen pixels.
    expect(near.stroke).toBeGreaterThan(1.2);
    expect(near.stroke).toBeLessThan(1.8);
    for (const zoomed of [far, settled]) {
      expect(Math.abs(zoomed.width - near.width)).toBeLessThanOrEqual(1);
      expect(Math.abs(zoomed.height - near.height)).toBeLessThanOrEqual(1);
      expect(Math.abs(zoomed.stroke - near.stroke)).toBeLessThanOrEqual(0.3);
    }
  }, 60_000);
});
