/**
 * Signed contributions: parts that push a sum up or down, stacked to both sides of zero.
 *
 * The net is the point of the chart and the parts are the reason for it, so the total has a
 * lane of its own under the bar. Drawn over the bar it would sit inside a segment whenever
 * parts cancel, and read as a border between two of them.
 */

import { Fragment } from "react";

import { cn } from "@vitavision/ui";

import { Legend } from "./Frame";
import { linearScale, type Scale } from "./scale";
import { signedColours, signedDomain, signedText, signedTotal, stackSigned, type PlacedPart } from "./signed";

/** One signed part of a {@link SignedBarRow}. */
export interface SignedBarSegment {
  /** What the part is. Unique within its row; the same name has the same colour in every row. */
  name: string;
  /** Its contribution, with its sign. A non-finite value draws nothing and reads `—`. */
  value: number;
  /** Any CSS colour. Omitted: the series palette, in order of the names' first appearance. */
  colour?: string | undefined;
}

/** One row of {@link SignedBars}: a sum and its signed parts. */
export interface SignedBarRow {
  /** What the sum is of, and the React key: unique within one chart. */
  label: string;
  /** A short remark beside the label. */
  note?: string | undefined;
  /** The parts, in draw order from zero outwards. */
  segments: readonly SignedBarSegment[];
  /**
   * The net value, marked under the bar. Omitted: the sum of the segments, or `—` when one of
   * them is not finite. Give it when the total is not the plain sum.
   */
  total?: number | undefined;
  /** The range the total may lie in, low to high, drawn as a whisker. */
  interval?: readonly [number, number] | undefined;
}

/** Props for {@link SignedBars}. */
export interface SignedBarsProps {
  /** The rows, top to bottom. */
  rows: readonly SignedBarRow[];
  /** Accessible name of the table. Required. */
  label: string;
  /**
   * Writes a value's size with its unit, without its sign: the chart adds `+` or `−`, and
   * neither to a value written as zero (`0.0 mm`).
   */
  format: (size: number) => string;
  /**
   * A range the scale covers at least, to give two charts the same scale. It is widened to hold
   * zero and everything drawn, so nothing is cut off. Omitted: just those.
   */
  domain?: readonly [number, number] | undefined;
  /** Show the legend of segment names and the total's marker. Default `true`. */
  showLegend?: boolean | undefined;
  /** Extra classes for the outer element, merged with `cn`. */
  className?: string | undefined;
}

/** The part of `scale`'s range between two values, as CSS `left` and `width`. */
function span(scale: Scale, a: number, b: number) {
  const left = scale.project(Math.min(a, b));
  return { left: `${left}%`, width: `${scale.project(Math.max(a, b)) - left}%` };
}

/**
 * One segment. The gap to its neighbour, or to the zero line, is taken from its end nearer to
 * zero, so its outer end stays exact.
 */
function Bar({ part, scale, colour, title }: { part: PlacedPart; scale: Scale; colour: string | undefined; title: string }) {
  return (
    <div
      className={cn("absolute top-0 flex h-3.5", part.value > 0 ? "justify-end" : "justify-start")}
      style={span(scale, part.from, part.to)}
      title={title}
      data-segment={part.name}
    >
      <div className="h-full w-[calc(100%-2px)] min-w-px shrink-0" style={{ backgroundColor: colour }} />
    </div>
  );
}

const DIAMOND = "size-2 rotate-45 bg-fg";

/**
 * Signed contributions, one row per sum: positive segments stack to the right of zero, negative
 * ones to the left, all rows on one scale. A diamond under each bar marks the total, with a
 * whisker for its interval.
 *
 * @remarks
 * Exposed as an ARIA `table`: each row has a `rowheader` (the label and its note), a cell with
 * the total and its interval, and a cell with every segment's name and signed value. The
 * drawing repeats them and is hidden from assistive technology.
 */
export function SignedBars({ rows, label, format, domain, showLegend = true, className }: SignedBarsProps) {
  const scale = linearScale(signedDomain(rows, domain), 0, 100);
  const colours = signedColours(rows);
  const text = (value: number) => signedText(value, format);

  return (
    <div className={cn("flex flex-col gap-3 text-xs", className)}>
      <div className="flex flex-col gap-3" role="table" aria-label={label}>
        {rows.map((row) => {
          const total = signedTotal(row);
          const { interval } = row;
          const drawnInterval = interval?.every(Number.isFinite) ? interval : undefined;
          return (
            <div key={row.label} className="flex flex-col gap-1" role="row">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="min-w-0 break-words" role="rowheader">
                  <span className="font-mono">{row.label}</span>
                  {row.note && <span className="text-fg-muted"> {row.note}</span>}
                </span>
                <span className="ml-auto text-right font-mono" role="cell">
                  <span className="sr-only">total </span>
                  <span>{text(total)}</span>
                  {interval && (
                    <span className="text-fg-muted">
                      {" "}
                      ({text(interval[0])} to {text(interval[1])})
                    </span>
                  )}
                </span>
              </div>
              {/* The inset holds half a diamond, for a total at either end of the scale. */}
              <div aria-hidden className="relative mx-1.5 h-6.5">
                {stackSigned(row.segments).map((part) => (
                  <Bar
                    key={part.name}
                    part={part}
                    scale={scale}
                    colour={colours.get(part.name)}
                    title={`${part.name}: ${text(part.value)}`}
                  />
                ))}
                <div className="absolute -inset-y-1 w-px -translate-x-1/2 bg-fg" style={{ left: `${scale.project(0)}%` }} data-zero="" />
                {drawnInterval && (
                  <div
                    className="absolute bottom-0 flex h-2 items-center border-x border-fg"
                    style={span(scale, drawnInterval[0], drawnInterval[1])}
                    title={`interval: ${text(drawnInterval[0])} to ${text(drawnInterval[1])}`}
                    data-interval=""
                  >
                    <div className="h-px w-full bg-fg" />
                  </div>
                )}
                {Number.isFinite(total) && (
                  <div
                    className={cn("absolute bottom-0 -translate-x-1/2", DIAMOND)}
                    style={{ left: `${scale.project(total)}%` }}
                    title={`total: ${text(total)}`}
                    data-total=""
                  />
                )}
              </div>
              <span className="font-mono text-fg-muted" role="cell">
                {row.segments.map((segment, index) => (
                  <Fragment key={segment.name}>
                    {index > 0 && " · "}
                    <span className="inline-block">{`${segment.name} ${text(segment.value)}`}</span>
                  </Fragment>
                ))}
              </span>
            </div>
          );
        })}
      </div>
      {showLegend && rows.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-fg-muted" data-legend="">
          {colours.size > 0 && <Legend items={[...colours].map(([name, colour]) => ({ label: name, colour }))} />}
          <span className="flex items-center gap-1.5 font-mono">
            <span aria-hidden className={cn("mx-1", DIAMOND)} />
            total
          </span>
        </div>
      )}
    </div>
  );
}
