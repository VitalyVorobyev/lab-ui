import type { Meta, StoryObj } from "@storybook/react-vite";
import { Hand } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { expect, fireEvent, fn, userEvent, waitFor } from "storybook/test";

import type { Point } from "../measureGeometry";
import { ImageStage, useStage, type ImageStageProps, type StageHandle } from "./ImageStage";
import { StageButton, StageReadout, StageToolbar, StageToolbarDivider } from "./StageToolbar";
import { clampView, type Rect, type StageView } from "./view";

/** The synthetic part's pixel size — larger than the frame, so fit and 100% differ. */
const IMAGE = { width: 1280, height: 1024 };

/**
 * A deterministic stand-in for a backlit inspection image: a machined plate with three bores
 * and a scratch on a dark, gridded background. Built as a string, so no network and no DOM.
 */
const INSPECTION_IMAGE = (() => {
  const grid: string[] = [];
  for (let x = 64; x < IMAGE.width; x += 64) grid.push(`M${x} 0V${IMAGE.height}`);
  for (let y = 64; y < IMAGE.height; y += 64) grid.push(`M0 ${y}H${IMAGE.width}`);
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${IMAGE.width}" height="${IMAGE.height}" viewBox="0 0 ${IMAGE.width} ${IMAGE.height}">`,
    `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1f2226"/><stop offset="1" stop-color="#3b4046"/></linearGradient>`,
    `<radialGradient id="metal" cx="0.45" cy="0.4" r="0.75"><stop offset="0" stop-color="#d6d9dd"/><stop offset="1" stop-color="#8f959c"/></radialGradient></defs>`,
    `<rect width="${IMAGE.width}" height="${IMAGE.height}" fill="url(#bg)"/>`,
    `<path d="${grid.join("")}" stroke="#ffffff" stroke-opacity="0.07" stroke-width="1"/>`,
    `<rect x="240" y="192" width="800" height="640" rx="24" fill="url(#metal)"/>`,
    `<circle cx="440" cy="400" r="90" fill="#16181b"/>`,
    `<circle cx="840" cy="400" r="90" fill="#16181b"/>`,
    `<circle cx="640" cy="660" r="60" fill="#16181b"/>`,
    `<path d="M700 250L735 268L782 302" stroke="#5b3b2e" stroke-width="3" fill="none"/>`,
    `</svg>`,
  ].join("");
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
})();

/** Where the scratch is, in image pixels — what the "zoomed" stories frame. */
const DEFECT: Rect = { x: 660, y: 220, width: 160, height: 110 };

function InspectionImage() {
  return (
    <img
      src={INSPECTION_IMAGE}
      alt="Synthetic inspection image: a machined plate with three bores and a scratch"
      draggable={false}
      className="absolute inset-0 h-full w-full"
    />
  );
}

/** A layer that frames a rect once the stage has been measured — a "jump to finding". */
function FrameOnMount({ rect }: { rect: Rect }) {
  const { frame, box } = useStage();
  const doneRef = useRef(false);
  useEffect(() => {
    if (doneRef.current || !(box.width > 0)) return;
    doneRef.current = true;
    frame(rect);
  }, [box.width, frame, rect]);
  return null;
}

interface HarnessOptions {
  toolbar?: boolean;
  /** `static` shows the image size; `hover` follows the pointer through `onHover`. */
  readout?: "static" | "hover";
  /** Adds a hand-tool toggle to the toolbar, driving `panTool`. */
  panToggle?: boolean;
  frameOnMount?: Rect;
}

/**
 * The stage is controlled: the story owns `view` (starting from the arg, normally `null` —
 * "open at a sensible view") and forwards every change to the `onView` spy.
 */
function StatefulStage({ options = {}, ...args }: ImageStageProps & { options?: HarnessOptions }) {
  const [view, setView] = useState<StageView | null>(args.view);
  const [cursor, setCursor] = useState<Point | null>(null);
  const [panTool, setPanTool] = useState(args.panTool ?? false);
  const { onView, onHover } = args;

  const toolbar = options.toolbar ? (
    <StageToolbar>
      {options.panToggle && (
        <StageButton label="Pan tool" pressed={panTool} onClick={() => setPanTool((on) => !on)}>
          <Hand className="size-4" aria-hidden />
        </StageButton>
      )}
    </StageToolbar>
  ) : undefined;

  const readout = options.readout ? <StageReadout cursor={options.readout === "hover" ? cursor : null} /> : undefined;

  return (
    <div style={{ height: 480 }}>
      <ImageStage
        {...args}
        // Sized inline: without the stylesheet the viewport would take its height from the zoomed image.
        style={{ height: "100%", ...args.style }}
        view={view}
        onView={(next, change) => {
          setView(next);
          onView(next, change);
        }}
        panTool={panTool}
        onHover={(point) => {
          setCursor(point);
          onHover?.(point);
        }}
        {...(toolbar ? { toolbar } : {})}
        {...(readout ? { readout } : {})}
      >
        {args.children}
        {options.frameOnMount && <FrameOnMount rect={options.frameOnMount} />}
      </ImageStage>
    </div>
  );
}

/** The readout's own text, e.g. `1280×1024 · fit` or `1280×1024 · 50%`. */
function readoutText(root: HTMLElement): string {
  const span = [...root.querySelectorAll("span")].find((s) => /·/.test(s.textContent ?? ""));
  return span?.textContent ?? "";
}

/** A fingerprint of the stage's view: its translation and its zoomed width. */
function stageTransform(root: HTMLElement): string {
  const box = root.querySelector<HTMLElement>("[data-stage]");
  return `${box?.style.transform ?? ""} ${box?.style.width ?? ""}`;
}

/** The stage box's `translate(tx, ty)` and its width over the image's, as a view. */
function stageView(root: HTMLElement, image: { width: number } = IMAGE): StageView {
  const box = root.querySelector<HTMLElement>("[data-stage]");
  const match = /^translate\((\S+)px, (\S+)px\)$/.exec(box?.style.transform ?? "");
  return { scale: Number.parseFloat(box?.style.width ?? "") / image.width, tx: Number(match?.[1]), ty: Number(match?.[2]) };
}

const meta = {
  title: "stage2d/ImageStage",
  component: ImageStage,
  subcomponents: { StageToolbar, StageButton, StageReadout, StageToolbarDivider },
  parameters: {
    docs: {
      description: {
        component: `A pannable, zoomable frame that transforms **every stacked layer together** — the photograph, a
mask, a \`MeasureOverlay\`, interactive handles — so they stay registered at any zoom and window size.

The stage box is sized to the zoomed image and translated to its place, never scaled by a CSS transform,
so every layer is drawn at screen resolution at any zoom; \`scale\` is CSS pixels per image pixel (\`1\` is 100%). The \`view\` is controlled: pass \`null\` to open at a sensible
view (1:1 if the image fits, otherwise fit) and store what \`onView\` reports; a non-null opening view
is kept, only clamped to what the viewport allows. Layers read the transform through \`useStage()\`.
\`StageToolbar\` (zoom out / percentage menu / zoom in / fit / 100%, plus app groups built from
\`StageButton\` and \`StageToolbarDivider\`) and \`StageReadout\` (cursor in image pixels, and scale)
float over the image, outside the transform.

**Input:** \`panButton\` picks the mouse buttons that pan (\`"right"\` for an app whose left button belongs to a
drawing tool, which also suppresses the context menu), \`doubleClickFit={false}\` frees double-click, and on touch two
fingers pinch-zoom and pan about their midpoint while one finger pans unless \`touchPan="two-finger"\` leaves it to
the app's tools. A tap is a press. Layers that cannot own an element (a marker among thousands) register with the
stage's hit-test; a press then reaches them (\`PointSet\`'s \`onItemPress\`) before the stage reads it as a pan, and
\`useStageHitTest\` answers "what is under the pointer" across layers.

**Fit** is edge to edge by default. \`fit={{ padding, upscale }}\` adds a margin (CSS px on each side) and, with
\`upscale: false\`, never magnifies a small image past 1:1; it applies to every fit path (\`initialView="fit"\`, the
handle's \`fit()\`, the \`0\` key, the double-click toggle, the toolbar's Fit button) and to \`data-fit\`.

**State** is on the viewport as \`data-fit\`, \`data-panning\` and \`data-pan-mode\` (present or absent),
so styling can follow it without a callback. The box (\`[data-stage]\`) carries \`data-moving\` while the view
changes and for 150 ms after, and \`will-change: transform\` while it only pans, so a pan stays on the compositor.

**Use** it for any image result a reader inspects — anything drawn in source-image pixel coordinates.
A press pans only when no layer claims it: an interactive layer stops propagation on \`pointerdown\`
(checking \`useStage().panMode\` first, so the hand tool and a held space bar still win), and
\`onBackgroundClick\` is how it hears "deselect".

**Don't** use it for a static thumbnail with nothing to inspect (a plain \`<img>\` is enough), and don't
put layers *outside* it to make them interactive — that is exactly how layers drift off the image.
\`ZoomPanCanvas\` is its deprecated predecessor.

**Accessibility**: the viewport is \`role="application"\` with an \`aria-label\` (\`label\`, default
"Image canvas") and takes focus; with focus, \`+\` / \`-\` zoom, \`0\` fits, \`1\` is 100% and the arrows
pan (\`panKeys={false}\` frees them). With \`focusable={false}\` (the default when \`shortcuts\` is off) it is a
\`role="group"\` and not a tab stop, for an app that owns the keyboard on its own wrapper. Toolbar buttons are real buttons with \`aria-label\` and
\`aria-pressed\`. The image itself needs its own \`alt\`; overlays are decorative and \`aria-hidden\`,
so a result drawn only on the canvas must also be stated in text beside it.`,
      },
    },
  },
  args: {
    image: IMAGE,
    view: null,
    onView: fn(),
    onHover: fn(),
    onBackgroundClick: fn(),
    children: <InspectionImage />,
  },
  render: (args) => <StatefulStage {...args} />,
} satisfies Meta<typeof ImageStage>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Opens at fit (the image is larger than the frame) and reports the measured view. */
export const DefaultFit: Story = {
  render: (args) => <StatefulStage {...args} options={{ readout: "static" }} />,
  play: async ({ canvas, canvasElement, args }) => {
    await expect(canvas.getByRole("application", { name: "Image canvas" })).toBeInTheDocument();
    await expect(canvas.getByRole("img", { name: /Synthetic inspection image/ })).toBeInTheDocument();
    await waitFor(() => expect(args.onView).toHaveBeenCalled());
    await waitFor(() => expect(readoutText(canvasElement)).toBe("1280×1024 · fit"));
  },
};

/** A controlled view, set by the app — here, framing the scratch as a "jump to finding" would. */
export const Zoomed: Story = {
  render: (args) => <StatefulStage {...args} options={{ toolbar: true, readout: "static", frameOnMount: DEFECT }} />,
  play: async ({ canvas, canvasElement }) => {
    await waitFor(() => expect(readoutText(canvasElement)).toMatch(/^1280×1024 · \d+%$/));
    const stage = canvas.getByRole("application");
    stage.focus();
    await userEvent.keyboard("0");
    await waitFor(() => expect(readoutText(canvasElement)).toBe("1280×1024 · fit"));
    await expect(canvas.getByRole("button", { name: "Fit to window" })).toHaveAttribute("aria-pressed", "true");
  },
};

/** The in-canvas controls, and a readout that follows the pointer in image pixels. */
export const WithToolbarAndReadout: Story = {
  render: (args) => <StatefulStage {...args} options={{ toolbar: true, readout: "hover" }} />,
  play: async ({ canvas, canvasElement, args }) => {
    await waitFor(() => expect(readoutText(canvasElement)).toBe("1280×1024 · fit"));

    // Toolbar zoom-in steps to the next round percentage.
    await userEvent.click(canvas.getByRole("button", { name: "Zoom in" }));
    await waitFor(() => expect(readoutText(canvasElement)).toMatch(/· \d+%$/));
    await expect(canvas.getByRole("button", { name: "Fit to window" })).toHaveAttribute("aria-pressed", "false");

    // Keyboard shortcuts on the focused stage.
    const stage = canvas.getByRole("application");
    stage.focus();
    await userEvent.keyboard("0");
    await waitFor(() => expect(readoutText(canvasElement)).toBe("1280×1024 · fit"));
    await userEvent.keyboard("1");
    await waitFor(() => expect(readoutText(canvasElement)).toBe("1280×1024 · 100%"));
    await userEvent.keyboard("+");
    await waitFor(() => expect(readoutText(canvasElement)).toBe("1280×1024 · 150%"));
    await userEvent.keyboard("0");
    await waitFor(() => expect(readoutText(canvasElement)).toBe("1280×1024 · fit"));

    // Hover: the readout switches from the image size to the cursor, in image pixels.
    const rect = stage.getBoundingClientRect();
    await fireEvent.pointerMove(stage, { clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 });
    await waitFor(() => expect(readoutText(canvasElement)).toMatch(/^\d+\.\d, \d+\.\d px · fit$/));
    await expect(args.onHover).toHaveBeenCalled();

    // Registration: the stage sits inside the viewport's border, so a pointer over the
    // centre of image pixel (100, 200) reads exactly that — not a border's width off.
    const { scale, tx, ty } = stageView(canvasElement);
    await fireEvent.pointerMove(stage, {
      clientX: rect.left + stage.clientLeft + tx + 100.5 * scale,
      clientY: rect.top + stage.clientTop + ty + 200.5 * scale,
    });
    await waitFor(() => expect(readoutText(canvasElement)).toBe("100.0, 200.0 px · fit"));
  },
};

/** The percentage menu: fit and the presets this viewport allows. A press outside closes it. */
export const ZoomMenu: Story = {
  render: (args) => <StatefulStage {...args} options={{ toolbar: true, readout: "static" }} />,
  play: async ({ canvas, canvasElement }) => {
    await waitFor(() => expect(readoutText(canvasElement)).toBe("1280×1024 · fit"));
    const stage = canvas.getByRole("application");
    await expect(stage).toHaveAttribute("data-fit");

    // The percentage button reads "Fit" at fit; its menu lists fit and the presets.
    const trigger = canvas.getByRole("button", { name: "Fit" });
    await expect(trigger).toHaveAttribute("data-state", "closed");
    await userEvent.click(trigger);
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(trigger).toHaveAttribute("data-state", "open");
    await expect(canvas.getByRole("menuitem", { name: "Fit" })).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("menuitem", { name: "200%" }));
    await waitFor(() => expect(readoutText(canvasElement)).toBe("1280×1024 · 200%"));
    await expect(canvas.queryByRole("menu")).not.toBeInTheDocument();
    await expect(stage).not.toHaveAttribute("data-fit");

    // Back to fit through the menu.
    await userEvent.click(canvas.getByRole("button", { name: "200%" }));
    await userEvent.click(canvas.getByRole("menuitem", { name: "Fit" }));
    await waitFor(() => expect(readoutText(canvasElement)).toBe("1280×1024 · fit"));

    // A press anywhere outside the menu closes it without choosing.
    await userEvent.click(canvas.getByRole("button", { name: "Fit" }));
    await expect(canvas.getByRole("menu")).toBeInTheDocument();
    await fireEvent.pointerDown(document.body);
    await waitFor(() => expect(canvas.queryByRole("menu")).not.toBeInTheDocument());
    await expect(readoutText(canvasElement)).toBe("1280×1024 · fit");

    // 100%, then a step out; "Fit to window" returns.
    const actual = canvas.getByRole("button", { name: "Actual size (100%)" });
    await userEvent.click(actual);
    await waitFor(() => expect(readoutText(canvasElement)).toBe("1280×1024 · 100%"));
    await expect(actual).toHaveAttribute("aria-pressed", "true");
    await expect(actual).toHaveAttribute("data-state", "on");
    await userEvent.click(canvas.getByRole("button", { name: "Zoom out" }));
    await waitFor(() => expect(readoutText(canvasElement)).toBe("1280×1024 · 67%"));
    await userEvent.click(canvas.getByRole("button", { name: "Fit to window" }));
    await waitFor(() => expect(readoutText(canvasElement)).toBe("1280×1024 · fit"));
  },
};

/** An app-supplied opening view: kept as given once the viewport is measured, not replaced by fit. */
export const ControlledInitialView: Story = {
  args: { view: { scale: 2, tx: -900, ty: -700 } },
  render: (args) => <StatefulStage {...args} options={{ toolbar: true, readout: "static" }} />,
  play: async ({ canvas, canvasElement, args }) => {
    await waitFor(() => expect(args.onView).toHaveBeenCalled());
    // 200%, not the fit (or 1:1) a `null` view would open at — only clamped to what this
    // viewport allows.
    await expect(readoutText(canvasElement)).toBe("1280×1024 · 200%");
    const stage = canvas.getByRole("application");
    const legal = clampView({ scale: 2, tx: -900, ty: -700 }, { width: stage.clientWidth, height: stage.clientHeight }, IMAGE);
    const shown = stageView(canvasElement);
    await expect(shown.scale).toBe(2);
    await expect(shown.tx).toBeCloseTo(legal.tx, 1);
    await expect(shown.ty).toBeCloseTo(legal.ty, 1);
  },
};

/** A status line over the top-left, outside the transform. */
export const WithBanner: Story = {
  args: {
    banner: <span className="rounded bg-black/60 px-1.5 py-0.5 font-mono text-[10px] text-white">Result is from the previous recipe</span>,
  },
  render: (args) => <StatefulStage {...args} options={{ toolbar: true, readout: "static" }} />,
};

/** A draggable ROI handle living inside the transform: it claims its press, so it never pans. */
function RoiLayer({ selected, onSelect }: { selected: boolean; onSelect: () => void }) {
  const stage = useStage();
  const [centre, setCentre] = useState<Point>({ x: 640, y: 512 });
  const half = 100;
  // The stage box is the zoomed image, so an HTML layer places itself in percentages of it and
  // sizes marks in screen pixels.
  const pct = (value: number, of: number) => `${(value / of) * 100}%`;
  const at = { left: pct(centre.x + 0.5, stage.image.width), top: pct(centre.y + 0.5, stage.image.height) };

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    // The hand tool and a held space bar outrank the layer.
    if (stage.panMode || event.button !== 0) return;
    event.stopPropagation();
    const start = { x: event.clientX, y: event.clientY, centre, scale: stage.view.scale };
    const move = (e: PointerEvent) =>
      setCentre({
        x: start.centre.x + (e.clientX - start.x) / start.scale,
        y: start.centre.y + (e.clientY - start.y) / start.scale,
      });
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none absolute border-signal"
        style={{
          left: pct(centre.x + 0.5 - half, stage.image.width),
          top: pct(centre.y + 0.5 - half, stage.image.height),
          width: pct(2 * half, stage.image.width),
          height: pct(2 * half, stage.image.height),
          borderWidth: selected ? 2 : 1,
          borderStyle: selected ? "solid" : "dashed",
        }}
      />
      <button
        type="button"
        aria-label={`ROI centre at ${Math.round(centre.x)}, ${Math.round(centre.y)}`}
        aria-pressed={selected}
        className="absolute cursor-move rounded-full border-white bg-signal"
        style={{
          ...at,
          transform: "translate(-50%, -50%)",
          width: 16,
          height: 16,
          borderWidth: 2,
        }}
        onPointerDown={onPointerDown}
        onDoubleClick={(event) => event.stopPropagation()}
        onClick={onSelect}
      />
    </>
  );
}

function InteractiveStage(args: ImageStageProps) {
  const [selected, setSelected] = useState(false);
  return (
    <StatefulStage
      {...args}
      options={{ toolbar: true, readout: "hover" }}
      onBackgroundClick={(event, point) => {
        setSelected(false);
        args.onBackgroundClick?.(event, point);
      }}
    >
      {args.children}
      <RoiLayer selected={selected} onSelect={() => setSelected(true)} />
    </StatefulStage>
  );
}

/** An interactive child layer: select and drag the ROI; a background click deselects it. */
export const InteractiveLayer: Story = {
  render: (args) => <InteractiveStage {...args} />,
  play: async ({ canvas, canvasElement, args }) => {
    await waitFor(() => expect(readoutText(canvasElement)).toContain("fit"));
    const handle = canvas.getByRole("button", { name: /^ROI centre at/ });
    await userEvent.click(handle);
    await expect(handle).toHaveAttribute("aria-pressed", "true");

    // Dragging the handle moves the ROI, not the image.
    const before = stageTransform(canvasElement);
    const label = handle.getAttribute("aria-label");
    const r = handle.getBoundingClientRect();
    const from = { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
    await fireEvent.pointerDown(handle, { button: 0, pointerId: 1, ...from });
    await fireEvent.pointerMove(window, { pointerId: 1, clientX: from.clientX + 60, clientY: from.clientY + 30 });
    await fireEvent.pointerUp(window, { button: 0, pointerId: 1, clientX: from.clientX + 60, clientY: from.clientY + 30 });
    await waitFor(() => expect(handle.getAttribute("aria-label")).not.toBe(label));
    await expect(stageTransform(canvasElement)).toBe(before);

    // A press on the background that never became a drag deselects.
    const stage = canvas.getByRole("application");
    const s = stage.getBoundingClientRect();
    const corner = { clientX: s.left + 12, clientY: s.top + 12 };
    await fireEvent.pointerDown(stage, { button: 0, pointerId: 1, ...corner });
    await fireEvent.pointerUp(stage, { button: 0, pointerId: 1, ...corner });
    await waitFor(() => expect(handle).toHaveAttribute("aria-pressed", "false"));
    await expect(args.onBackgroundClick).toHaveBeenCalled();
    // The click's image point comes with it: 12 screen px from the corner is a few image pixels in.
    await expect(args.onBackgroundClick).toHaveBeenLastCalledWith(expect.anything(), expect.anything());
  },
};

/** `onView` says why the view moved and for which viewport: the second argument. */
export const ReportsWhyTheViewChanged: Story = {
  render: (args) => <StatefulStage {...args} options={{ toolbar: true }} />,
  play: async ({ canvas, args }) => {
    const viewport = canvas.getByRole("application", { name: "Image canvas" });
    await waitFor(() => expect(args.onView).toHaveBeenCalled());
    // The opening view is the measure.
    await expect(args.onView).toHaveBeenNthCalledWith(1, expect.anything(), expect.objectContaining({ cause: "measure" }));
    const lastCause = (cause: string) =>
      expect(args.onView).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ cause }));

    viewport.focus();
    await userEvent.keyboard("1");
    await waitFor(() => lastCause("key"));

    const r = viewport.getBoundingClientRect();
    await fireEvent.wheel(viewport, { deltaY: -120, clientX: r.left + 100, clientY: r.top + 100 });
    await waitFor(() => lastCause("gesture"));

    await userEvent.click(canvas.getByRole("button", { name: "Fit to window" }));
    await waitFor(() => lastCause("command"));
  },
};

/** The hand tool: every press pans, whatever layer it lands on. */
export const PanTool: Story = {
  render: (args) => <StatefulStage {...args} options={{ toolbar: true, readout: "static", panToggle: true, frameOnMount: DEFECT }} />,
  play: async ({ canvas, canvasElement }) => {
    await waitFor(() => expect(readoutText(canvasElement)).toMatch(/· \d+%$/));
    const toggle = canvas.getByRole("button", { name: "Pan tool" });
    await userEvent.click(toggle);
    await expect(toggle).toHaveAttribute("aria-pressed", "true");

    const stage = canvas.getByRole("application");
    await waitFor(() => expect(stage).toHaveClass("cursor-grab"));
    const before = stageTransform(canvasElement);
    const s = stage.getBoundingClientRect();
    const from = { clientX: s.left + s.width / 2, clientY: s.top + s.height / 2 };
    await fireEvent.pointerDown(stage, { button: 0, pointerId: 1, ...from });
    await fireEvent.pointerMove(stage, { pointerId: 1, clientX: from.clientX - 80, clientY: from.clientY - 40 });
    await fireEvent.pointerUp(stage, { button: 0, pointerId: 1, clientX: from.clientX - 80, clientY: from.clientY - 40 });
    await waitFor(() => expect(stageTransform(canvasElement)).not.toBe(before));
  },
};

/** An app whose left button belongs to a drawing tool: the right button pans, and no menu opens. */
export const RightButtonPan: Story = {
  args: { panButton: "right" },
  render: (args) => <StatefulStage {...args} options={{ toolbar: true, readout: "static", frameOnMount: DEFECT }} />,
  play: async ({ canvas, canvasElement }) => {
    await waitFor(() => expect(readoutText(canvasElement)).toMatch(/· \d+%$/));
    const stage = canvas.getByRole("application");
    const before = stageTransform(canvasElement);
    const s = stage.getBoundingClientRect();
    const from = { clientX: s.left + s.width / 2, clientY: s.top + s.height / 2 };
    const to = { clientX: from.clientX - 80, clientY: from.clientY - 40 };

    // The left button is the tool's: dragging with it leaves the view alone.
    await fireEvent.pointerDown(stage, { button: 0, pointerId: 1, ...from });
    await fireEvent.pointerMove(stage, { pointerId: 1, ...to });
    await fireEvent.pointerUp(stage, { button: 0, pointerId: 1, ...to });
    await expect(stageTransform(canvasElement)).toBe(before);

    await fireEvent.pointerDown(stage, { button: 2, pointerId: 1, ...from });
    await fireEvent.pointerMove(stage, { pointerId: 1, ...to });
    await fireEvent.pointerUp(stage, { button: 2, pointerId: 1, ...to });
    await waitFor(() => expect(stageTransform(canvasElement)).not.toBe(before));
    // fireEvent returns false when the event was cancelled: no context menu.
    await expect(fireEvent.contextMenu(stage)).toBe(false);
  },
};

/** An app whose tools use double-click: it no longer toggles fit. */
export const NoDoubleClickFit: Story = {
  args: { doubleClickFit: false },
  render: (args) => <StatefulStage {...args} options={{ toolbar: true, readout: "static", frameOnMount: DEFECT }} />,
  play: async ({ canvas, canvasElement }) => {
    await waitFor(() => expect(readoutText(canvasElement)).toMatch(/· \d+%$/));
    const before = stageTransform(canvasElement);
    await fireEvent.doubleClick(canvas.getByRole("application"));
    await expect(stageTransform(canvasElement)).toBe(before);
  },
};

/** Two fingers pinch-zoom about their midpoint; one finger pans, or is the app's with `touchPan="two-finger"`. */
export const TouchGestures: Story = {
  render: (args) => <StatefulStage {...args} options={{ toolbar: true, readout: "static", frameOnMount: DEFECT }} />,
  play: async ({ canvas, canvasElement }) => {
    await waitFor(() => expect(readoutText(canvasElement)).toMatch(/· \d+%$/));
    const stage = canvas.getByRole("application");
    const s = stage.getBoundingClientRect();
    const cx = s.left + s.width / 2;
    const cy = s.top + s.height / 2;
    const finger = (pointerId: number, dx: number, dy = 0) => ({
      pointerType: "touch",
      pointerId,
      button: 0,
      clientX: cx + dx,
      clientY: cy + dy,
    });

    // One finger pans.
    const before = stageView(canvasElement);
    await fireEvent.pointerDown(stage, finger(21, 0));
    await fireEvent.pointerMove(stage, finger(21, -40, -20));
    await fireEvent.pointerUp(stage, finger(21, -40, -20));
    await waitFor(() => expect(stageView(canvasElement).tx).not.toBe(before.tx));

    // Two fingers spreading zoom in about their midpoint.
    const panned = stageView(canvasElement);
    await fireEvent.pointerDown(stage, finger(22, -40));
    await fireEvent.pointerDown(stage, finger(23, 40));
    await fireEvent.pointerMove(stage, finger(23, 80));
    await waitFor(() => expect(stageView(canvasElement).scale).toBeGreaterThan(panned.scale));
    await expect(stage).toHaveAttribute("data-panning");
    await fireEvent.pointerUp(stage, finger(23, 80));
    await fireEvent.pointerUp(stage, finger(22, -40));
    await waitFor(() => expect(stage).not.toHaveAttribute("data-panning"));
  },
};

/**
 * An inspector beside the stage drives it through the stage's `ref`: "frame this finding" and
 * "fit" without reaching into the stage's context.
 */
function InspectorDriven(args: ImageStageProps) {
  const stageRef = useRef<StageHandle>(null);
  const [view, setView] = useState<StageView | null>(null);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <button
          type="button"
          className="rounded-control border border-line-strong px-2 text-sm"
          onClick={() => stageRef.current?.frame(DEFECT)}
        >
          Frame the scratch
        </button>
        <button type="button" className="rounded-control border border-line-strong px-2 text-sm" onClick={() => stageRef.current?.fit()}>
          Fit
        </button>
        <button
          type="button"
          className="rounded-control border border-line-strong px-2 text-sm"
          onClick={() => stageRef.current?.zoomTo(2)}
        >
          200%
        </button>
      </div>
      <div style={{ height: 420 }}>
        <ImageStage
          {...args}
          style={{ height: "100%", ...args.style }}
          ref={stageRef}
          view={view}
          onView={(next, change) => {
            setView(next);
            args.onView(next, change);
          }}
        />
      </div>
    </div>
  );
}

export const HandleFromOutside: Story = {
  render: (args) => <InspectorDriven {...args} />,
  play: async ({ canvas, canvasElement }) => {
    const viewport = canvas.getByRole("application", { name: "Image canvas" });
    await waitFor(() => expect(viewport).toHaveAttribute("data-fit"));
    await userEvent.click(canvas.getByRole("button", { name: "Frame the scratch" }));
    await waitFor(() => expect(viewport).not.toHaveAttribute("data-fit"));
    // The scratch's centre is on screen, near the viewport centre.
    const { scale, tx, ty } = stageView(canvasElement);
    const box = viewport.getBoundingClientRect();
    const cx = tx + scale * (DEFECT.x + DEFECT.width / 2);
    const cy = ty + scale * (DEFECT.y + DEFECT.height / 2);
    await expect(Math.abs(cx - box.width / 2)).toBeLessThan(box.width * 0.1);
    await expect(Math.abs(cy - box.height / 2)).toBeLessThan(box.height * 0.1);
    await userEvent.click(canvas.getByRole("button", { name: "200%" }));
    await waitFor(() => expect(stageView(canvasElement).scale).toBeCloseTo(2, 6));
    await userEvent.click(canvas.getByRole("button", { name: "Fit" }));
    await waitFor(() => expect(viewport).toHaveAttribute("data-fit"));
  },
};

/** A small image: "auto" would open it at 1:1, "fit" fills the frame. */
const SMALL = { width: 120, height: 96 };

// Sized inline, so the frame is the same with or without the stylesheet.
const SIZED = { width: 480, height: 360 };

export const InitialViewFit: Story = {
  args: { image: SMALL, initialView: "fit", style: SIZED },
  play: async ({ canvas, canvasElement }) => {
    const viewport = canvas.getByRole("application", { name: "Image canvas" });
    await waitFor(() => expect(viewport).toHaveAttribute("data-fit"));
    await expect(stageView(canvasElement, SMALL).scale).toBeGreaterThan(1);
  },
};

export const InitialViewAuto: Story = {
  args: { image: SMALL, style: SIZED },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(stageView(canvasElement, SMALL).scale).toBe(1));
  },
};

/**
 * Zoomed far in, the box is as large as the zoomed image and is only translated, so the browser
 * draws the photograph's pixels and every overlay at screen resolution: nothing is magnified from a
 * smaller raster.
 */
export const ZoomedFarIn: Story = {
  args: { image: SMALL, view: { scale: 32, tx: -1500, ty: -1000 }, style: SIZED },
  play: async ({ canvasElement }) => {
    const box = canvasElement.querySelector<HTMLElement>("[data-stage]")!;
    await waitFor(() => expect(stageView(canvasElement, SMALL).scale).toBe(32));
    await expect(box.style.width).toBe(`${SMALL.width * 32}px`);
    await expect(box.style.transform).not.toContain("scale");
  },
};

/** The margin and the upscale cap of every fit: a 24 px border, and a small image never above 1:1. */
export const FitOptions: Story = {
  args: { image: SMALL, initialView: "fit", fit: { padding: 24, upscale: false }, style: SIZED },
  play: async ({ canvas, canvasElement }) => {
    const viewport = canvas.getByRole("application", { name: "Image canvas" });
    await waitFor(() => expect(viewport).toHaveAttribute("data-fit"));
    // 120 x 96 is smaller than the frame: capped at 1:1 and centred, where plain fit would be 3.75x.
    await waitFor(() => expect(stageView(canvasElement, SMALL).scale).toBe(1));
    // Zoom in, then every fit path returns to the same view and is recognised as fit.
    viewport.focus();
    await userEvent.keyboard("{+}");
    await waitFor(() => expect(viewport).not.toHaveAttribute("data-fit"));
    await userEvent.keyboard("0");
    await waitFor(() => expect(viewport).toHaveAttribute("data-fit"));
    await expect(stageView(canvasElement, SMALL).scale).toBe(1);
  },
};

/** A large image fits inside the padded frame: 24 px of margin on the constrained axis. */
export const FitPadding: Story = {
  args: { fit: { padding: 24 }, style: SIZED },
  play: async ({ canvas, canvasElement }) => {
    const viewport = canvas.getByRole("application", { name: "Image canvas" });
    await waitFor(() => expect(viewport).toHaveAttribute("data-fit"));
    // 1280 x 1024 in the 478 x 358 content box less 2 x 24 px: the height is the constraint.
    const { scale, ty } = stageView(canvasElement);
    await expect(ty).toBeCloseTo(24, 0);
    await expect(scale).toBeCloseTo((viewport.clientHeight - 48) / IMAGE.height, 4);
  },
};

/**
 * An app that owns the keyboard on its own wrapper. With `shortcuts` off the stage is not a
 * tab stop either (`focusable` follows `shortcuts`), so the wrapper is the only one and the
 * viewport is a plain named group. Pass `focusable` to decide it separately.
 */
export const NotFocusable: Story = {
  args: { shortcuts: false },
  render: (args) => (
    <div
      role="region"
      aria-label="Annotation editor"
      tabIndex={0}
      className="rounded-control outline-none focus-visible:ring-1 focus-visible:ring-signal"
    >
      <StatefulStage {...args} options={{ readout: "static" }} />
    </div>
  ),
  play: async ({ canvas }) => {
    const stage = canvas.getByRole("group", { name: "Image canvas" });
    await expect(stage).not.toHaveAttribute("tabindex");
    await expect(canvas.queryByRole("application")).toBeNull();
    const editor = canvas.getByRole("region", { name: "Annotation editor" });
    await userEvent.tab();
    await expect(editor).toHaveFocus();
    await userEvent.tab();
    await expect(editor).not.toHaveFocus();
    await expect(stage).not.toHaveFocus();
  },
};
