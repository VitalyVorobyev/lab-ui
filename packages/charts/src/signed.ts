/**
 * The pure core of `SignedBars`: where each signed part sits, the scale all rows share, and
 * which colour a part's name has. Nothing here touches React or the DOM.
 */

import { seriesColour } from "./Frame";
import { extent, padDomain } from "./scale";

/** A part of a signed sum, as the geometry reads it. */
interface SignedPart {
  name: string;
  value: number;
  colour?: string | undefined;
}

/** What the geometry reads of a row. */
interface SignedRow {
  segments: readonly SignedPart[];
  total?: number | undefined;
  interval?: readonly [number, number] | undefined;
}

/** One part placed on the scale, in domain units. */
export interface PlacedPart {
  name: string;
  value: number;
  /** The end nearer to zero. */
  from: number;
  /** The end farther from zero. */
  to: number;
}

/**
 * Stack parts outwards from zero in draw order: the positive ones upwards, the negative ones
 * downwards. A zero or non-finite value takes no room and is left out.
 */
export function stackSigned(segments: readonly SignedPart[]): PlacedPart[] {
  let positive = 0;
  let negative = 0;
  const placed: PlacedPart[] = [];
  for (const { name, value } of segments) {
    if (!Number.isFinite(value) || value === 0) continue;
    const from = value > 0 ? positive : negative;
    const to = from + value;
    if (value > 0) positive = to;
    else negative = to;
    placed.push({ name, value, from, to });
  }
  return placed;
}

/**
 * A row's total: the given one, or the sum of its parts. `NaN` when a part has no finite value,
 * because the sum of the others is not the total.
 */
export function signedTotal({ segments, total }: SignedRow): number {
  return total ?? segments.reduce((sum, { value }) => sum + value, 0);
}

/**
 * The scale all rows share. It holds zero, every stack, total and interval, and `atLeast`, and
 * is never degenerate.
 */
export function signedDomain(rows: readonly SignedRow[], atLeast: readonly number[] = []): [number, number] {
  const values = [0, ...atLeast];
  for (const row of rows) {
    values.push(signedTotal(row), ...(row.interval ?? []));
    for (const part of stackSigned(row.segments)) values.push(part.to);
  }
  return padDomain(...extent(values));
}

/**
 * One colour per name, over all rows: the first colour given for it, else the series colour of
 * the name's place in order of first appearance.
 */
export function signedColours(rows: readonly SignedRow[]): Map<string, string> {
  const given = new Map<string, string | undefined>();
  for (const { segments } of rows) {
    for (const { name, colour } of segments) given.set(name, given.get(name) ?? colour);
  }
  return new Map([...given].map(([name, colour], index) => [name, colour ?? seriesColour(index)]));
}

/**
 * A value with an explicit sign; a non-finite value is an em dash.
 *
 * A value that `format` rounds to zero has no sign, as a plain zero has none: the sign would
 * claim a direction that the number does not show. A text without digits keeps its sign.
 */
export function signedText(value: number, format: (size: number) => string): string {
  if (!Number.isFinite(value)) return "—";
  const size = format(Math.abs(value));
  if (value === 0 || (/\d/.test(size) && !/[1-9]/.test(size))) return size;
  return `${value > 0 ? "+" : "−"}${size}`;
}
