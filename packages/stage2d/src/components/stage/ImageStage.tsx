/**
 * A pannable, zoomable frame that transforms **everything stacked inside it together**.
 *
 * A result viewer over a stack — a photograph, an anomaly map, a model's segmentation, a
 * measurement overlay drawn in source-image pixel coordinates — and the layers only stay
 * registered with each other if one transform moves all of them.
 *
 * The stage element is sized to **exactly the zoomed image** (the image's pixel size times
 * `scale`) and translated to its place (see `view.ts`); it is never scaled by a transform, so the
 * browser draws every layer at screen resolution however far it is zoomed. Two things follow, and
 * both are the point:
 *
 *   - a child `<svg viewBox="0 0 W H">` at `inset-0` is registered with the photograph at
 *     every viewport size, with no letterbox correction to get wrong. Its predecessor
 *     scaled layers by the *frame's* size, so an aspect mismatch between frame and image
 *     drew the overlay stretched against a letterboxed picture — layers drifting apart on
 *     window resize;
 *   - `scale` means CSS pixels per image pixel, so "100%" is a value rather than a
 *     coincidence, and zooming *out* past fit is expressible.
 *
 * Interactive children are supported, which is the other half of the rewrite. This stage
 * starts a pan only when the gesture is unclaimed — the press landed on the background, or
 * used the middle button, or held space, or the caller says the pan tool is active. A layer
 * that wants a press simply handles it. The predecessor called `setPointerCapture` on every
 * `pointerdown`, so an ROI handle or a clickable contour could not exist inside it at all,
 * and its consumers put those layers *outside* the transform — where they no longer moved
 * with the image.
 */

import { createContext, use, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent, ReactNode, Ref } from "react";

import { cn } from "@vitavision/ui";
import type { Point } from "../measureGeometry";
import { CLICK_SLOP, centroid, hitRadiusPx, isTap, panButtonCodes, pinchView, type StageMouseButton } from "./gesture";
import { StageHitContext, type StagePointerEvent } from "./hitContext";
import { createHitRegistry } from "./hitTest";
import {
  clampView,
  fitView,
  frameRect,
  imageLengthFor,
  initialView,
  insideImage,
  isFit,
  preserveCenter,
  scaleRange,
  toImage,
  toScreen,
  zoomAbout,
  type Box,
  type ClampOptions,
  type FitOptions,
  type Rect,
  type StageView,
} from "./view";

const WHEEL_SENSITIVITY = 0.0015;
/**
 * How long after the last pan the stage box keeps `will-change: transform`.
 *
 * The box is sized to the zoomed image and only ever translated, so a promoted layer is
 * rasterised at the device's own resolution and a pan stays on the compositor (without the hint
 * every overlay path is repainted each frame: 130 ms against 17 ms with 4,000 corners in view
 * under software raster). The hint is never on across a zoom: a layer whose size changes while
 * it is promoted keeps stale tiles (Chromium shows a blurred strip of the old raster, measured
 * in `apps/storybook/test/crisp-zoom.browser.test.tsx`).
 */
const MOVING_SETTLE_MS = 150;
/** The view before the viewport has been measured — nothing is on screen yet. */
const UNMEASURED_VIEW: StageView = { scale: 1, tx: 0, ty: 0 };

/** A press that may become a pan, a click or a tap. */
interface Drag {
  x: number;
  y: number;
  tx: number;
  ty: number;
  /** Strayed past the click slop at some point, so it is not a click or a tap. */
  moved: boolean;
  /** Whether movement pans the view. */
  pan: boolean;
  /** A touch, which reports a tap rather than a click. */
  touch: boolean;
  /** `timeStamp` of the press. */
  at: number;
  /** The touch's pointer id, or `-1`. */
  pointerId: number;
}

/** Why a view was reported through `ImageStage`'s `onView`. */
export interface StageViewChange {
  /**
   * What moved the view:
   * - `"gesture"`: a wheel zoom, a drag or touch pan, a pinch, a double-click.
   * - `"key"`: a keyboard shortcut or pan key.
   * - `"command"`: a call to the handle or the context (`fit`, `zoomTo`, `frame`, `setView`),
   *   which includes the toolbar's buttons.
   * - `"measure"`: the opening view, and a resize re-anchoring the view.
   */
  cause: "gesture" | "key" | "command" | "measure";
  /** The measured viewport, in CSS pixels, at the moment of the change. */
  box: Box;
}

/** What `useStage` returns: the transform of the enclosing `ImageStage`, and its controls. */
export interface StageContext {
  /** The view in effect — the controlled `view`, or the opening view while that is `null`. */
  view: StageView;
  /** Set a view, clamped to the legal range for the current viewport. */
  setView: (view: StageView) => void;
  /** The source image's pixel dimensions. */
  image: Box;
  /** The viewport's CSS size — `{0, 0}` until first measured. */
  box: Box;
  /** Client coordinates → image pixels. */
  toImage: (client: Point) => Point;
  /** Image pixels → client coordinates. */
  toClient: (image: Point) => Point;
  /** Image pixels → viewport-local CSS pixels. */
  toViewport: (image: Point) => Point;
  /** The image-pixel length that covers `css` screen pixels — for screen-constant geometry. */
  imageLength: (css: number) => number;
  /**
   * Put a rect (image coordinates) on screen with a margin: `pad` is a fraction of the rect's
   * own width and height added on each side (default 0.15).
   */
  frame: (rect: Rect, pad?: number) => void;
  /** Fit the whole image. */
  fit: () => void;
  /** Set a scale about the viewport centre, or about `anchor` in client coordinates. */
  zoomTo: (scale: number, anchor?: Point) => void;
  /** Whether the view is (indistinguishably) fit. */
  isFit: boolean;
  /** True while a pan is in progress, so layers can suppress hover work. */
  panning: boolean;
  /**
   * True when panning must win over anything a layer would otherwise do with a press —
   * the hand tool, or space held. Layers check this before claiming a `pointerdown`; it is
   * the only way a modifier can outrank a child, since a child that stops propagation is
   * heard before this component is.
   */
  panMode: boolean;
}

/**
 * The stage's controls for code outside it — an inspector's "frame this contour", a
 * "fit on open" — through `ImageStage`'s `ref`. Each is a no-op until the viewport has been
 * measured. Layers inside the stage use `useStage` instead.
 */
export interface StageHandle {
  /**
   * Put a rect (image coordinates) on screen with a margin: `pad` is a fraction of the rect's
   * own width and height added on each side (default 0.15).
   */
  frame: (rect: Rect, pad?: number) => void;
  /** Fit the whole image. */
  fit: () => void;
  /** Set a scale about the viewport centre, or about `anchor` in client coordinates. */
  zoomTo: (scale: number, anchor?: Point) => void;
}

const ImageStageContext = createContext<StageContext | null>(null);

/**
 * The stage a layer is drawn into: its view, the coordinate conversions, and the zoom
 * controls.
 *
 * @throws `Error` outside an `ImageStage`, which is always a wiring bug.
 */
export function useStage(): StageContext {
  const ctx = use(ImageStageContext);
  if (ctx === null) throw new Error("useStage must be used inside <ImageStage>.");
  return ctx;
}

/** Props of `ImageStage`. */
export interface ImageStageProps {
  /** The source image's pixel dimensions — the stage's own layout size. */
  image: Box;
  /**
   * The view (controlled). `null` opens at a sensible view — 1:1 if the image fits,
   * otherwise fit — reported through `onView` once the viewport is measured. A non-null
   * view is kept on first measure, only clamped to the legal range.
   */
  view: StageView | null;
  /**
   * Called with every view change: gestures, keys, toolbar, and viewport resizes. The second
   * argument says why and carries the measured viewport; a one-argument callback ignores it.
   * A `null` `view` that the stage has already measured is re-opened and reported again, with
   * cause `"measure"`.
   */
  onView: (view: StageView, change: StageViewChange) => void;
  /** Layers, each `absolute inset-0` and sized by the stage (the zoomed image). */
  children: ReactNode;
  /** Rendered floating over the bottom-left, outside the transform. */
  toolbar?: ReactNode;
  /** Rendered floating over the bottom-right, outside the transform. */
  readout?: ReactNode;
  /** Rendered over the top-left — a mode banner, a staleness warning. */
  banner?: ReactNode;
  /** Force panning regardless of where the press lands (a "hand tool"). */
  panTool?: boolean;
  /**
   * The mouse buttons that pan on drag, over background no layer claimed. Defaults to
   * `["left", "middle"]`. An app whose left button belongs to the active drawing tool passes
   * `"right"`; the context menu is then suppressed on the stage, since the button's job is
   * to drag. The hand tool and a held space bar still pan with the left button.
   */
  panButton?: StageMouseButton | readonly StageMouseButton[] | undefined;
  /**
   * Whether a double-click toggles fit and the previous view. On by default; turn it off in
   * an app whose tools use double-click, such as closing a polygon. A double-click a layer
   * takes through the hit-test (an editable `ContourEditor` inserting a vertex) never toggles.
   */
  doubleClickFit?: boolean | undefined;
  /**
   * What one finger does on background no layer claimed: `"one-finger"` (the default) pans,
   * as the mouse does; `"two-finger"` leaves it to the app's tools and pans only with two.
   * Two fingers always pinch-zoom about their midpoint and pan with it. A tap (a touch that
   * stays put and is short) is a press: a layer's `onItemPress` hears it, or else
   * `onBackgroundClick`.
   */
  touchPan?: "one-finger" | "two-finger" | undefined;
  /** Merged onto the viewport with `cn`. */
  className?: string;
  /** Inline style for the viewport. */
  style?: CSSProperties;
  /** Where the pointer is over the image, in image pixels, or `null` when it is outside. */
  onHover?: (point: Point | null) => void;
  /**
   * A press on the background that was not a pan — how a layer hears "deselect". `point` is
   * where it landed, in image coordinates (the pixel-centre convention, unclamped).
   */
  onBackgroundClick?: (event: ReactPointerEvent<HTMLDivElement>, point: Point) => void;
  /** The legal scale range; see `clampView`. */
  clamp?: ClampOptions;
  /** Keyboard zoom/pan shortcuts. On by default; the stage takes focus to receive them. */
  shortcuts?: boolean;
  /**
   * Whether the viewport is a tab stop (`tabIndex={0}`, `role="application"`). Defaults to
   * `shortcuts`. Off, the viewport is a plain `role="group"` that takes no focus, for an app that
   * owns the keyboard on an element around the stage and would otherwise have two nested tab
   * stops. With `shortcuts` on and `focusable` off the keys still work while focus is on an
   * element inside the stage, such as an editor's handle.
   */
  focusable?: boolean | undefined;
  /**
   * Whether the arrow keys pan. On by default, and worth turning off in an app where the
   * arrows have a better job — stepping through a list of findings, say. The zoom keys
   * (`+`, `-`, `0`, `1`) are unaffected, and dragging still pans either way.
   */
  panKeys?: boolean;
  /** The viewport's accessible name. Defaults to "Image canvas". */
  label?: string;
  /**
   * How a `null` view opens: `"auto"` (the default) at 1:1 when the image fits the viewport
   * (inside the `fit` margin) and fit otherwise; `"fit"` always fit, for a viewer that should show the whole frame
   * whatever its size.
   */
  initialView?: "auto" | "fit" | undefined;
  /**
   * The margin and upscale cap of every fit: `initialView="fit"`, the handle's and the
   * context's `fit()`, the `0` key, the double-click toggle, the toolbar's Fit button, and
   * `isFit` / `data-fit`. Defaults to filling the viewport edge to edge, upscaling freely.
   * Each field is read by value, so an inline object does not re-fit the view.
   */
  fit?: FitOptions | undefined;
  /** The stage's controls for code outside it; see `StageHandle`. */
  ref?: Ref<StageHandle> | undefined;
}

/**
 * A pannable, zoomable viewport over a stack of layers that fill one box (`[data-stage]`) sized
 * to the zoomed image, so an overlay drawn in image coordinates (a child `<svg>` with
 * `viewBox={imageViewBox(image)}`) stays registered with the photograph at any zoom and window
 * size. Layers read the transform through `useStage`.
 *
 * Nothing is magnified by the compositor: the photograph's pixels are drawn as blocks
 * (`ImageLayer`, past `pixelatedAbove`) and every vector layer is rasterised at screen
 * resolution, so 1 px marks stay 1 px at 32x. A layer that positions an HTML element in
 * image pixels must use percentages of the box (`x / image.width * 100%`) or `useStage`'s
 * `toViewport`, since the box's CSS size is the zoomed size.
 *
 * The box carries `data-moving` while the view changes and for 150 ms after, and
 * `will-change: transform` while it only pans, so a pan stays on the compositor.
 *
 * State is exposed on the viewport as `data-fit` (the view is fit), `data-panning` (a drag
 * is in progress) and `data-pan-mode` (the hand tool is on or space is held), each present
 * or absent.
 *
 * The viewport is a `role="application"` tab stop named by `label`. With `focusable` off (the
 * default when `shortcuts` is off) it is a `role="group"` and takes no focus.
 */
export function ImageStage({
  image,
  view,
  onView,
  children,
  toolbar,
  readout,
  banner,
  panTool = false,
  panButton,
  doubleClickFit = true,
  touchPan = "one-finger",
  className,
  style,
  onHover,
  onBackgroundClick,
  clamp,
  shortcuts = true,
  focusable = shortcuts,
  panKeys = true,
  label = "Image canvas",
  initialView: opening = "auto",
  fit: fitOptions,
  ref,
}: ImageStageProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState<Box>({ width: 0, height: 0 });
  // The measured size, readable synchronously — `setBox`'s updater must stay pure, and the
  // resize handler needs the *previous* box to re-anchor the view against.
  const measuredRef = useRef<Box>({ width: 0, height: 0 });
  const [panning, setPanning] = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const panMode = panTool || spaceHeld;

  // What the handlers attached once (and the stable callbacks below) read: the props and
  // box of the last commit, so none of them closes over stale values.
  const fitOpts = useMemo<FitOptions>(
    () => ({ padding: fitOptions?.padding, upscale: fitOptions?.upscale }),
    [fitOptions?.padding, fitOptions?.upscale],
  );
  const effective = useMemo(
    () => view ?? (box.width > 0 ? openingView(opening, box, image, fitOpts) : UNMEASURED_VIEW),
    [view, box, image, opening, fitOpts],
  );

  const latestRef = useRef({
    view,
    effective: UNMEASURED_VIEW,
    box,
    image,
    clamp,
    onView,
    opening,
    fitOpts,
  });
  useLayoutEffect(() => {
    latestRef.current = {
      view,
      effective,
      box,
      image,
      clamp,
      onView,
      opening,
      fitOpts,
    };
  });
  /** Whether the opening view of the current `null` view has been reported. */
  const openedRef = useRef(false);
  /** The view to come back to when a double-click leaves fit. */
  const previousRef = useRef<StageView | null>(null);
  const dragRef = useRef<Drag | null>(null);
  /** The touches down now, by pointer id, in client coordinates. */
  const touchesRef = useRef(new Map<number, Point>());
  /** The two-finger gesture in progress, from the moment the second finger went down. */
  const pinchRef = useRef<{
    distance: number;
    centre: Point;
    view: StageView;
  } | null>(null);
  /** The registry the stage's layers answer hit-tests through. */
  const [hits] = useState(() => createHitRegistry<StagePointerEvent>());
  const panButtons = useMemo(() => panButtonCodes(panButton), [panButton]);

  // `data-moving` on the box while the view changes, and `will-change: transform` while it only
  // pans (the scale is unchanged); set on the element itself so a pan costs no React render.
  // See `MOVING_SETTLE_MS`.
  const scaleRef = useRef(effective.scale);
  useEffect(() => {
    const element = boxRef.current;
    if (!element) return;
    const zoomed = scaleRef.current !== effective.scale;
    scaleRef.current = effective.scale;
    element.style.willChange = zoomed ? "" : "transform";
    element.dataset["moving"] = "";
    const timer = setTimeout(() => {
      element.style.willChange = "";
      delete element.dataset["moving"];
    }, MOVING_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [effective.scale, effective.tx, effective.ty]);

  /** Report a view with its cause and the viewport it was made for (the measured one by default). */
  const emit = useCallback((next: StageView, cause: StageViewChange["cause"], box?: Box) => {
    const { box: b, onView: report } = latestRef.current;
    report(next, { cause, box: box ?? b });
  }, []);

  const commit = useCallback(
    (next: StageView, cause: StageViewChange["cause"] = "command") => {
      const { box: b, image: i, clamp: c } = latestRef.current;
      emit(b.width > 0 ? clampView(next, b, i, c) : next, cause);
    },
    [emit],
  );

  // A `null` view the stage has already measured: `measure` only fires when the size changes,
  // so without this the opening view was drawn but never reported, and the pane stayed on a
  // view the app did not hold. Once per null period; a non-null view re-arms it.
  useEffect(() => {
    if (view !== null) {
      openedRef.current = false;
      return;
    }
    if (box.width > 0 && !openedRef.current) {
      openedRef.current = true;
      emit(openingView(opening, box, image, fitOpts), "measure");
    }
  }, [view, box, image, opening, fitOpts, emit]);

  /*
   * The viewport, measured and observed from the moment it mounts (a callback ref with a
   * cleanup, so the subscription lives exactly as long as the element).
   *
   * Its size is a *dependency* of the view, not just of the layout: fit is a relationship to
   * it, and a pan offset that was legal in a wide window is off-screen in a narrow one.
   * Without this the picture appeared to slide out from under its own overlay whenever the
   * window changed shape.
   *
   * The wheel listener is attached here by hand because React registers `wheel` at the root
   * as **passive**, which makes `preventDefault` in a synthetic handler a no-op — the page
   * would scroll behind the canvas while you zoom, which reads as the zoom being broken.
   */
  const attachViewport = useCallback(
    (element: HTMLDivElement | null) => {
      viewportRef.current = element;
      if (!element) return;

      const measure = ({ width, height }: Box) => {
        if (!(width > 0) || !(height > 0)) return;
        const current = measuredRef.current;
        if (current.width === width && current.height === height) return;
        const next = { width, height };
        measuredRef.current = next;
        setBox(next);
        const { view: v, image: i, clamp: c, opening: o, fitOpts: f } = latestRef.current;
        if (v === null) {
          openedRef.current = true;
          emit(openingView(o, next, i, f), "measure", next);
        }
        // The first measurement: there is no previous viewport to re-anchor against, so the
        // caller's view is kept — only made legal for this one.
        else if (!(current.width > 0)) emit(clampView(v, next, i, c), "measure", next);
        else emit(preserveCenter(v, current, next, i, c, f), "measure", next);
      };

      // Synchronously, so the first paint already has the right view — and as the *content*
      // box, which is what the observer reports; measuring the border box here re-anchored
      // the view by the border's width as soon as the observer's first report arrived.
      measure(contentSize(element));
      const observer = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (entry) measure(entry.contentRect);
      });
      observer.observe(element);

      const onWheel = (event: WheelEvent) => {
        event.preventDefault();
        const { effective: v, box: b, image: i, clamp: c } = latestRef.current;
        if (!(b.width > 0)) return;
        const origin = viewportOrigin(element);
        const [min, max] = scaleRange(b, i, c);
        const factor = Math.exp(-event.deltaY * WHEEL_SENSITIVITY);
        const scale = Math.min(max, Math.max(min, v.scale * factor));
        const anchor = {
          x: event.clientX - origin.x,
          y: event.clientY - origin.y,
        };
        emit(clampView(zoomAbout(v, scale, anchor), b, i, c), "gesture");
      };
      element.addEventListener("wheel", onWheel, { passive: false });

      return () => {
        observer.disconnect();
        element.removeEventListener("wheel", onWheel);
        viewportRef.current = null;
      };
    },
    [emit],
  );

  /* Space is a *modifier*, not a command: held, it turns any press into a pan, which is the
   * one gesture that has to work no matter which layer is under the cursor. */
  useEffect(() => {
    if (!shortcuts) return;
    const down = (event: KeyboardEvent) => {
      if (event.code === "Space" && !isTypingTarget(event.target)) setSpaceHeld(true);
    };
    const up = (event: KeyboardEvent) => {
      if (event.code === "Space") setSpaceHeld(false);
    };
    const blur = () => setSpaceHeld(false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [shortcuts]);

  const clientToImage = useCallback((p: Point): Point => {
    const element = viewportRef.current;
    const { view: held, effective: v, box: b } = latestRef.current;
    // Unmeasured and uncontrolled: there is no view to convert with yet.
    if (!element || (held === null && !(b.width > 0))) return { x: 0, y: 0 };
    const origin = viewportOrigin(element);
    return toImage(v, { x: p.x - origin.x, y: p.y - origin.y });
  }, []);

  const imageToClient = useCallback((p: Point): Point => {
    const element = viewportRef.current;
    const { view: held, effective: v, box: b } = latestRef.current;
    // Unmeasured and uncontrolled: there is no view to convert with yet.
    if (!element || (held === null && !(b.width > 0))) return { x: 0, y: 0 };
    const origin = viewportOrigin(element);
    const local = toScreen(v, p);
    return { x: local.x + origin.x, y: local.y + origin.y };
  }, []);

  const fitBy = useCallback(
    (cause: StageViewChange["cause"]) => {
      const { box: b, image: i, view: v, fitOpts: f } = latestRef.current;
      if (!(b.width > 0)) return;
      if (v !== null && !isFit(v, b, i, f)) previousRef.current = v;
      emit(fitView(b, i, f), cause);
    },
    [emit],
  );
  const fit = useCallback(() => fitBy("command"), [fitBy]);

  const zoomBy = useCallback(
    (cause: StageViewChange["cause"], scale: number, anchor?: Point) => {
      const { effective: v, box: b, image: i, clamp: c } = latestRef.current;
      const element = viewportRef.current;
      if (!(b.width > 0) || !element) return;
      const origin = viewportOrigin(element);
      const local = anchor ? { x: anchor.x - origin.x, y: anchor.y - origin.y } : { x: b.width / 2, y: b.height / 2 };
      const [min, max] = scaleRange(b, i, c);
      emit(clampView(zoomAbout(v, Math.min(max, Math.max(min, scale)), local), b, i, c), cause);
    },
    [emit],
  );
  const zoomTo = useCallback((scale: number, anchor?: Point) => zoomBy("command", scale, anchor), [zoomBy]);

  const frame = useCallback(
    (rect: Rect, pad?: number) => {
      const { box: b, image: i } = latestRef.current;
      if (!(b.width > 0)) return;
      emit(frameRect(b, i, rect, pad), "command");
    },
    [emit],
  );

  useImperativeHandle(ref, () => ({ frame, fit, zoomTo }), [frame, fit, zoomTo]);

  const atFit = box.width > 0 && isFit(effective, box, image, fitOpts);

  const context = useMemo<StageContext>(
    () => ({
      view: effective,
      setView: commit,
      image,
      box,
      toImage: clientToImage,
      toClient: imageToClient,
      toViewport: (p: Point) => toScreen(effective, p),
      imageLength: (css: number) => imageLengthFor(effective, css),
      frame,
      fit,
      zoomTo,
      isFit: atFit,
      panning,
      panMode,
    }),
    [effective, commit, image, box, clientToImage, imageToClient, frame, fit, zoomTo, atFit, panning, panMode],
  );

  /** The pointer's tolerance for hover and presses in image pixels: a fingertip is fatter. */
  const hitRadius = (event: { pointerType: string }) => imageLengthFor(effective, hitRadiusPx(event.pointerType));

  /** Offer a press to the items under it, topmost first; whether one claimed it. */
  const routePress = (event: ReactPointerEvent<HTMLDivElement>) =>
    hits.routePress(clientToImage({ x: event.clientX, y: event.clientY }), hitRadius(event), event);

  /*
   * Panning is the *default* reading of a press, and a layer opts out of it by handling the
   * event and stopping propagation — so the stage needs to know nothing about ROI handles or
   * clickable contours, and a layer needs no permission to exist. The predecessor inverted
   * this: it captured every `pointerdown` unconditionally, which is why its consumers had to
   * mount interactive layers outside the transform, where they stopped moving with the image.
   *
   * Layers that cannot own an element — a marker among thousands — register with the hit
   * registry instead, and the press reaches them here: after every element-level handler had
   * its say, before the stage reads the press as a pan.
   */
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "touch") {
      touchDown(event);
      return;
    }
    const primary = event.button === 0;
    if (primary && !panMode && routePress(event)) return;
    // The hand tool and a held space bar pan with the primary button whatever `panButton` says.
    const pan = panButtons.has(event.button) || (primary && panMode);
    if (!pan && !primary) return;
    event.preventDefault();
    dragRef.current = {
      x: event.clientX,
      y: event.clientY,
      tx: effective.tx,
      ty: effective.ty,
      moved: false,
      pan,
      touch: false,
      at: event.timeStamp,
      pointerId: event.pointerId,
    };
    if (pan) setPanning(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "touch") {
      touchMove(event);
      return;
    }
    const origin = dragRef.current;
    if (!origin?.pan) {
      onHover?.(hoverPoint(event, viewportRef.current, effective, image));
      hits.routeHover(clientToImage({ x: event.clientX, y: event.clientY }), hitRadius(event));
      if (origin && !origin.moved && Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > CLICK_SLOP) {
        origin.moved = true;
      }
      return;
    }
    const dx = event.clientX - origin.x;
    const dy = event.clientY - origin.y;
    if (!origin.moved && Math.hypot(dx, dy) <= CLICK_SLOP) return;
    origin.moved = true;
    // During a pan the pointer is holding the image, not pointing at a pixel.
    onHover?.(null);
    hits.clearHover();
    commit({ scale: effective.scale, tx: origin.tx + dx, ty: origin.ty + dy }, "gesture");
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const origin = dragRef.current;
    if (origin?.touch) return; // a touch ends through `touchEnd`
    dragRef.current = null;
    setPanning(false);
    if (origin && !origin.moved && event.button === 0) {
      onBackgroundClick?.(event, clientToImage({ x: event.clientX, y: event.clientY }));
    }
  };

  /*
   * Touch. The first finger is a pan candidate (if `touchPan` says so) and a tap candidate;
   * the second turns the gesture into a pinch about the fingers' midpoint, which also
   * carries the view with it. A tap is a press and is reported on release, because on
   * `pointerdown` a finger might still be the first of two.
   */
  const touchDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const touches = touchesRef.current;
    if (touches.size >= 2) return; // a third finger has no job
    event.preventDefault();
    touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // The touch ended or was taken by the browser before this handler ran. The gesture
      // still works from the events the viewport receives; capture only keeps a drag that
      // leaves the viewport.
    }
    if (touches.size === 1) {
      dragRef.current = {
        x: event.clientX,
        y: event.clientY,
        tx: effective.tx,
        ty: effective.ty,
        moved: false,
        pan: touchPan === "one-finger" || panMode,
        touch: true,
        at: event.timeStamp,
        pointerId: event.pointerId,
      };
      return;
    }
    const [a, b] = [...touches.values()] as [Point, Point];
    const origin = viewportOrigin(event.currentTarget);
    const mid = centroid(a, b);
    pinchRef.current = {
      distance: Math.hypot(a.x - b.x, a.y - b.y),
      centre: { x: mid.x - origin.x, y: mid.y - origin.y },
      view: effective,
    };
    if (dragRef.current) dragRef.current.moved = true; // two fingers are never a tap
    setPanning(true);
    onHover?.(null);
    hits.clearHover();
  };

  const touchMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const touches = touchesRef.current;
    if (!touches.has(event.pointerId)) return;
    touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const pinch = pinchRef.current;
    if (pinch && touches.size === 2) {
      if (!(box.width > 0)) return;
      const [a, b] = [...touches.values()] as [Point, Point];
      const origin = viewportOrigin(event.currentTarget);
      const mid = centroid(a, b);
      commit(
        pinchView(
          pinch.view,
          pinch.distance,
          pinch.centre,
          Math.hypot(a.x - b.x, a.y - b.y),
          { x: mid.x - origin.x, y: mid.y - origin.y },
          scaleRange(box, image, clamp),
        ),
        "gesture",
      );
      return;
    }
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) <= CLICK_SLOP) return;
    drag.moved = true;
    if (!drag.pan) return;
    setPanning(true);
    onHover?.(null);
    commit({ scale: effective.scale, tx: drag.tx + dx, ty: drag.ty + dy }, "gesture");
  };

  const touchEnd = (event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const touches = touchesRef.current;
    if (!touches.delete(event.pointerId)) return; // already ended (the capture is lost after the release)
    if (pinchRef.current) {
      pinchRef.current = null;
      const rest = [...touches.entries()][0];
      if (rest) {
        // One finger is still down: it carries on as a pan from where it is, never as a tap.
        dragRef.current = {
          x: rest[1].x,
          y: rest[1].y,
          tx: effective.tx,
          ty: effective.ty,
          moved: true,
          pan: touchPan === "one-finger" || panMode,
          touch: true,
          at: event.timeStamp,
          pointerId: rest[0],
        };
        return;
      }
    }
    if (touches.size > 0) return;
    const drag = dragRef.current;
    dragRef.current = null;
    setPanning(false);
    if (!drag || cancelled || drag.moved || !isTap(0, event.timeStamp - drag.at)) return;
    if (!routePress(event)) onBackgroundClick?.(event, clientToImage({ x: event.clientX, y: event.clientY }));
  };

  /*
   * Fit ↔ **the view you were just at**, which is the gesture a reader actually wants: a
   * double-click to see the whole part, another to go back to the corner they were working
   * in. Toggling against 1:1 instead (the predecessor's behaviour) throws that place away.
   *
   * A layer that registered for double-clicks hears one first (inserting a vertex on a
   * contour, say); when it takes it, the view stays where it is.
   */
  const onDoubleClick = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!panMode && hits.routeDoubleClick(clientToImage({ x: event.clientX, y: event.clientY }), hitRadius(event))) return;
    if (!doubleClickFit || !(box.width > 0)) return;
    if (atFit) {
      const restore = previousRef.current;
      if (restore) {
        emit(clampView(restore, box, image, clamp), "gesture");
      } else {
        zoomBy("gesture", 1, { x: event.clientX, y: event.clientY });
      }
      return;
    }
    previousRef.current = effective;
    emit(fitView(box, image, fitOpts), "gesture");
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!shortcuts || isTypingTarget(event.target)) return;
    const [min, max] = scaleRange(box, image, clamp);
    const nudge = 60;
    switch (event.key) {
      case "+":
      case "=":
        zoomBy("key", Math.min(max, effective.scale * 1.5));
        break;
      case "-":
      case "_":
        zoomBy("key", Math.max(min, effective.scale / 1.5));
        break;
      case "0":
        fitBy("key");
        break;
      case "1":
        zoomBy("key", 1);
        break;
      case "ArrowLeft":
        if (!panKeys) return;
        commit({ ...effective, tx: effective.tx + nudge }, "key");
        break;
      case "ArrowRight":
        if (!panKeys) return;
        commit({ ...effective, tx: effective.tx - nudge }, "key");
        break;
      case "ArrowUp":
        if (!panKeys) return;
        commit({ ...effective, ty: effective.ty + nudge }, "key");
        break;
      case "ArrowDown":
        if (!panKeys) return;
        commit({ ...effective, ty: effective.ty - nudge }, "key");
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  return (
    <ImageStageContext value={context}>
      <StageHitContext value={hits}>
        <div
          ref={attachViewport}
          role={focusable ? "application" : "group"}
          aria-label={label}
          tabIndex={focusable ? 0 : undefined}
          style={style}
          data-fit={atFit ? "" : undefined}
          data-panning={panning ? "" : undefined}
          data-pan-mode={panMode ? "" : undefined}
          className={cn(
            // `@container/stage`: the toolbar and readout collapse by the canvas's own width,
            // not the window's — a canvas beside a wide inspector is narrow on a wide screen.
            "@container/stage relative h-full w-full touch-none overflow-hidden rounded-control border border-line bg-canvas select-none",
            "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-signal",
            panning ? "cursor-grabbing" : panMode ? "cursor-grab" : "cursor-default",
            className,
          )}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(event) => (event.pointerType === "touch" ? touchEnd(event, false) : endDrag(event))}
          // A drag interrupted by a lost capture — a context menu, a browser gesture, the
          // pointer leaving the window — used to leave the drag set, so the next hover panned
          // the image with no button held down.
          onPointerCancel={(event) => (event.pointerType === "touch" ? touchEnd(event, true) : endDrag(event))}
          onLostPointerCapture={(event) => (event.pointerType === "touch" ? touchEnd(event, true) : endDrag(event))}
          onPointerLeave={() => {
            onHover?.(null);
            hits.clearHover();
          }}
          onDoubleClick={onDoubleClick}
          // The button's job is to drag; a menu opening at the end of every pan would undo it.
          onContextMenu={panButtons.has(2) ? (event) => event.preventDefault() : undefined}
          onKeyDown={onKeyDown}
        >
          {/* One box holding every layer, sized to the zoomed image and only translated: no layer is
              ever scaled by a transform, so the compositor never magnifies a raster and the
              photograph and every overlay are drawn at screen resolution at any zoom. */}
          <div
            ref={boxRef}
            data-stage
            className="absolute top-0 left-0"
            style={{
              width: image.width * effective.scale,
              height: image.height * effective.scale,
              transform: `translate(${effective.tx}px, ${effective.ty}px)`,
            }}
          >
            {children}
          </div>

          {banner && <div className="pointer-events-none absolute top-2 left-2 z-10">{banner}</div>}

          {/* One row, not two corners: as separate absolute boxes the toolbar and the readout
              overlapped as soon as the canvas was narrower than their combined width, which is
              an ordinary window on a two-column workbench. `justify-between` keeps them apart
              and lets the readout be the one that gives up room. */}
          {(toolbar || readout) && (
            // Wraps rather than clips: on a canvas too narrow for both, the readout moves onto
            // its own line above the toolbar instead of being truncated to nothing.
            <div className="pointer-events-none absolute inset-x-2 bottom-2 z-10 flex flex-wrap-reverse items-end justify-between gap-2">
              <div className="pointer-events-auto max-w-full shrink-0">{toolbar}</div>
              <div data-readout-slot="" className="max-w-full min-w-0 truncate">
                {readout}
              </div>
            </div>
          )}
        </div>
      </StageHitContext>
    </ImageStageContext>
  );
}

/** The view a `null` view opens at, by the `initialView` policy. */
function openingView(opening: "auto" | "fit", box: Box, image: Box, fit: FitOptions): StageView {
  return opening === "fit" ? fitView(box, image, fit) : initialView(box, image, fit);
}

function hoverPoint(
  event: { clientX: number; clientY: number },
  element: HTMLDivElement | null,
  view: StageView,
  image: Box,
): Point | null {
  if (!element) return null;
  const origin = viewportOrigin(element);
  const p = toImage(view, {
    x: event.clientX - origin.x,
    y: event.clientY - origin.y,
  });
  return insideImage(p, image) ? p : null;
}

/**
 * Where viewport-local `(0, 0)` is in client coordinates: the *padding* box's corner, which
 * is where the absolutely positioned stage sits — not the border box's, which is what
 * `getBoundingClientRect` reports. The difference is the border's width, a whole image
 * pixel at 100% between the cursor and the pixel reported under it.
 */
function viewportOrigin(element: HTMLElement): Point {
  const rect = element.getBoundingClientRect();
  return { x: rect.left + element.clientLeft, y: rect.top + element.clientTop };
}

/** The element's content-box size, the box `ResizeObserver` reports as `contentRect`. */
function contentSize(element: HTMLElement): Box {
  const rect = element.getBoundingClientRect();
  const style = getComputedStyle(element);
  const px = (value: string) => Number.parseFloat(value) || 0;
  return {
    width: rect.width - px(style.borderLeftWidth) - px(style.borderRightWidth) - px(style.paddingLeft) - px(style.paddingRight),
    height: rect.height - px(style.borderTopWidth) - px(style.borderBottomWidth) - px(style.paddingTop) - px(style.paddingBottom),
  };
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}
