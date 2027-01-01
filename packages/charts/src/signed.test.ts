import { describe, expect, it } from "vitest";

import { signedColours, signedDomain, signedText, signedTotal, stackSigned } from "./signed";

const parts = (...values: number[]) => values.map((value, index) => ({ name: `p${index}`, value }));

describe("stackSigned", () => {
  it("stacks each sign outwards from zero in draw order", () => {
    expect(stackSigned(parts(5, -2, 3, -4)).map(({ from, to }) => [from, to])).toEqual([
      [0, 5],
      [0, -2],
      [5, 8],
      [-2, -6],
    ]);
  });

  it("leaves out zeros and non-finite values without moving the others", () => {
    expect(stackSigned(parts(1, 0, -0, Number.NaN, Infinity, -Infinity, 2))).toEqual([
      { name: "p0", value: 1, from: 0, to: 1 },
      { name: "p6", value: 2, from: 1, to: 3 },
    ]);
  });
});

describe("signedTotal", () => {
  it("is the sum, unless a total is given", () => {
    expect(signedTotal({ segments: parts(5, -2) })).toBe(3);
    expect(signedTotal({ segments: parts(5, -2), total: 0 })).toBe(0);
    expect(signedTotal({ segments: [] })).toBe(0);
  });

  it("is not the sum of the other parts when one is missing", () => {
    expect(signedTotal({ segments: parts(5, Number.NaN) })).toBeNaN();
    expect(signedTotal({ segments: parts(5, Number.NaN), total: 7 })).toBe(7);
  });
});

describe("signedDomain", () => {
  it("holds both stacks, not only the net", () => {
    expect(signedDomain([{ segments: parts(5, -2, 3, -4) }])).toEqual([-6, 8]);
  });

  it("holds zero when every value has one sign", () => {
    expect(signedDomain([{ segments: parts(5, 1) }])).toEqual([0, 6]);
    expect(signedDomain([{ segments: parts(-5, -1) }])).toEqual([-6, 0]);
  });

  it("holds totals and intervals beyond the stacks, over all rows", () => {
    expect(
      signedDomain([
        { segments: parts(1), total: 9 },
        { segments: parts(2), interval: [-3, 4] },
      ]),
    ).toEqual([-3, 9]);
  });

  it("is widened by a given range and never cropped by it", () => {
    expect(signedDomain([{ segments: parts(5) }], [-10, 2])).toEqual([-10, 5]);
    expect(signedDomain([{ segments: parts(5) }], [6, 8])).toEqual([0, 8]);
  });

  it("is never degenerate, and has zero in the middle when there is nothing but zeros", () => {
    expect(signedDomain([{ segments: parts(0, 0), interval: [0, 0] }])).toEqual([-1, 1]);
    expect(signedDomain([])).toEqual([-1, 1]);
  });

  it("ignores non-finite values", () => {
    expect(signedDomain([{ segments: parts(Number.NaN, 2), interval: [-Infinity, 3] }], [Number.NaN, 4])).toEqual([0, 4]);
  });
});

describe("signedColours", () => {
  it("follows the name over all rows, in order of first appearance", () => {
    const rows = [
      { segments: [{ name: "b", value: 1 }] },
      {
        segments: [
          { name: "a", value: 1 },
          { name: "b", value: 2 },
        ],
      },
    ];
    expect([...signedColours(rows)]).toEqual([
      ["b", "var(--series-1)"],
      ["a", "var(--series-2)"],
    ]);
  });

  it("uses the first colour given for a name in every row", () => {
    const rows = [
      { segments: [{ name: "a", value: 1 }] },
      { segments: [{ name: "a", value: 1, colour: "red" }] },
      { segments: [{ name: "a", value: 1, colour: "blue" }] },
    ];
    expect(signedColours(rows).get("a")).toBe("red");
  });
});

describe("signedText", () => {
  const format = (size: number) => `${size.toFixed(1)} mm`;

  it("writes the sign itself and hands over the size", () => {
    expect(signedText(1.25, format)).toBe("+1.3 mm");
    expect(signedText(-2, format)).toBe("−2.0 mm");
    expect(signedText(0, format)).toBe("0.0 mm");
    expect(signedText(-0, format)).toBe("0.0 mm");
  });

  it("writes no sign for a value that is rounded to zero", () => {
    expect(signedText(0.04, format)).toBe("0.0 mm");
    expect(signedText(-0.04, format)).toBe("0.0 mm");
    expect(signedText(0.06, format)).toBe("+0.1 mm");
    expect(signedText(-0.06, format)).toBe("−0.1 mm");
  });

  it("keeps the sign of a text without digits, except for zero", () => {
    const words = () => "small";
    expect(signedText(0.04, words)).toBe("+small");
    expect(signedText(-0.04, words)).toBe("−small");
    expect(signedText(0, words)).toBe("small");
  });

  it("does not write a missing value as a number", () => {
    expect(signedText(Number.NaN, format)).toBe("—");
    expect(signedText(-Infinity, format)).toBe("—");
  });
});
