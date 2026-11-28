/**
 * The decision threshold of a histogram: a dashed rule across the plot at one x, and — when
 * the caller can take a new value — a handle on it that a pointer drags and the arrow keys
 * step.
 */

import { useRef } from "react";

import { defaultFormat, type PlotArea } from "./interaction";
import type { Scale } from "./scale";

/** A dashed vertical rule at `value`; nothing when it is missing or not finite. */
export function ThresholdRule({ value, xScale, area }: { value: number | undefined; xScale: Scale; area: PlotArea }) {
  if (value === undefined || !Number.isFinite(value)) return null;
  const x = xScale.project(value);
  return <line data-threshold="" x1={x} x2={x} y1={area.y0} y2={area.y1} stroke="currentColor" strokeWidth={1.25} strokeDasharray="3 2" />;
}

/** How wide the grab area around the rule is, in viewBox units. */
const GRAB = 12;

/** Props of {@link DraggableThreshold}. */
export interface DraggableThresholdProps {
  /** Where the rule is, in x domain units. */
  value: number | undefined;
  xScale: Scale;
  area: PlotArea;
  /** One arrow-key step, in x domain units (a bin's width). */
  step: number;
  /** Called with the new x while dragging or stepping, clamped to the domain. */
  onChange: (x: number) => void;
  /** The slider's accessible name. */
  label: string;
  /** Appended to the value text, e.g. `DN`. */
  unit?: string | undefined;
  /** Not draggable. A string is the reason, shown as the handle's tooltip. */
  disabled?: boolean | string | undefined;
}

/**
 * The threshold as a slider: the dashed rule plus a wider invisible grab area and a small
 * handle at the top. Pointer capture keeps a drag going outside the plot.
 */
export function DraggableThreshold({ value, xScale, area, step, onChange, label, unit, disabled = false }: DraggableThresholdProps) {
  const dragging = useRef(false);
  if (value === undefined || !Number.isFinite(value)) return null;

  const [low, high] = [Math.min(...xScale.domain), Math.max(...xScale.domain)];
  const off = disabled !== false;
  const reason = typeof disabled === "string" ? disabled : undefined;
  const x = xScale.project(value);

  const emit = (next: number) => onChange(Math.min(high, Math.max(low, next)));
  const xAt = (event: { clientX: number; clientY: number; currentTarget: SVGGElement }): number => {
    const svg = event.currentTarget.ownerSVGElement;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return value;
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    return xScale.invert(point.matrixTransform(ctm.inverse()).x);
  };

  const keyStep = (key: string): number | null => {
    switch (key) {
      case "ArrowRight":
      case "ArrowUp":
        return value + step;
      case "ArrowLeft":
      case "ArrowDown":
        return value - step;
      case "PageUp":
        return value + 10 * step;
      case "PageDown":
        return value - 10 * step;
      case "Home":
        return low;
      case "End":
        return high;
      default:
        return null;
    }
  };

  return (
    <g
      data-threshold-handle=""
      data-disabled={off ? "" : undefined}
      role="slider"
      tabIndex={off ? -1 : 0}
      aria-label={label}
      aria-orientation="horizontal"
      aria-valuemin={low}
      aria-valuemax={high}
      aria-valuenow={value}
      aria-valuetext={`${defaultFormat(value)}${unit ? ` ${unit}` : ""}`}
      aria-disabled={off || undefined}
      className="group text-fg outline-none"
      style={{ cursor: off ? "not-allowed" : "col-resize", touchAction: "none" }}
      onKeyDown={(event) => {
        if (off) return;
        const next = keyStep(event.key);
        if (next === null) return;
        event.preventDefault();
        emit(next);
      }}
      onPointerDown={(event) => {
        if (off) return;
        dragging.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.focus();
        emit(xAt(event));
      }}
      onPointerMove={(event) => {
        if (dragging.current) emit(xAt(event));
      }}
      onPointerUp={(event) => {
        dragging.current = false;
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      }}
      onPointerCancel={() => {
        dragging.current = false;
      }}
    >
      {reason !== undefined && <title>{reason}</title>}
      <rect x={x - GRAB / 2} y={area.y1} width={GRAB} height={area.y0 - area.y1} fill="transparent" />
      <line
        data-threshold=""
        x1={x}
        x2={x}
        y1={area.y0}
        y2={area.y1}
        stroke="currentColor"
        strokeWidth={1.25}
        strokeDasharray="3 2"
        opacity={off ? 0.6 : 1}
      />
      <path data-handle="" d={`M${x - 4} ${area.y1 - 1} h8 l-4 6 z`} fill="currentColor" opacity={off ? 0.6 : 1} />
      <rect
        x={x - GRAB / 2}
        y={area.y1 - 2}
        width={GRAB}
        height={area.y0 - area.y1 + 2}
        rx={2}
        fill="none"
        stroke="var(--signal)"
        strokeWidth={2}
        className="hidden group-focus-visible:block"
      />
    </g>
  );
}
