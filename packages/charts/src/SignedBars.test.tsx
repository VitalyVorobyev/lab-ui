import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SignedBars, type SignedBarRow } from "./SignedBars";

const format = (size: number) => `${size} mm`;

const ROWS: SignedBarRow[] = [
  {
    label: "first",
    segments: [
      { name: "a", value: 6 },
      { name: "b", value: -2 },
      { name: "c", value: 2 },
    ],
    interval: [4, 7],
  },
  { label: "second", note: "a remark", segments: [{ name: "c", value: -1 }] },
];

const left = (element: Element | null) => Number.parseFloat((element as HTMLElement).style.left);
const width = (element: Element | null) => Number.parseFloat((element as HTMLElement).style.width);

describe("SignedBars", () => {
  it("places every mark on one scale", () => {
    const { container } = render(<SignedBars label="s" rows={ROWS} format={format} />);
    // The scale is -2 .. 8: ten units, so a unit is 10 %.
    const [a, b, c, c2] = container.querySelectorAll("[data-segment]");
    expect([left(a!), width(a!)]).toEqual([20, 60]);
    expect([left(b!), width(b!)]).toEqual([0, 20]);
    expect([left(c!), width(c!)]).toEqual([80, 20]);
    expect([left(c2!), width(c2!)]).toEqual([10, 10]);
    expect([...container.querySelectorAll("[data-zero]")].map(left)).toEqual([20, 20]);
    expect([...container.querySelectorAll("[data-total]")].map(left)).toEqual([80, 10]);
    const whisker = container.querySelector("[data-interval]");
    expect(left(whisker)).toBeCloseTo(60);
    expect(width(whisker)).toBeCloseTo(30);
  });

  it("says every value in text, with its sign", () => {
    render(<SignedBars label="Budget" rows={ROWS} format={format} />);
    expect(screen.getByRole("table", { name: "Budget" })).toBeTruthy();
    expect(screen.getAllByRole("rowheader").map((e) => e.textContent)).toEqual(["first", "second a remark"]);
    expect(screen.getAllByRole("cell").map((e) => e.textContent)).toEqual([
      "total +6 mm (+4 mm to +7 mm)",
      "a +6 mm · b −2 mm · c +2 mm",
      "total −1 mm",
      "c −1 mm",
    ]);
  });

  it("names each mark and its value on hover", () => {
    const { container } = render(<SignedBars label="s" rows={ROWS} format={format} />);
    expect([...container.querySelectorAll("[title]")].map((e) => e.getAttribute("title"))).toEqual([
      "a: +6 mm",
      "b: −2 mm",
      "c: +2 mm",
      "interval: +4 mm to +7 mm",
      "total: +6 mm",
      "c: −1 mm",
      "total: −1 mm",
    ]);
  });

  it("keeps a name's colour between rows", () => {
    const { container } = render(<SignedBars label="s" rows={ROWS} format={format} />);
    const fills = [...container.querySelectorAll<HTMLElement>("[data-segment='c'] > div")].map((e) => e.style.backgroundColor);
    expect(fills).toEqual(["var(--series-3)", "var(--series-3)"]);
  });

  it("draws nothing for a missing value and does not call it zero", () => {
    const rows: SignedBarRow[] = [
      {
        label: "r",
        segments: [
          { name: "a", value: 1 },
          { name: "b", value: Number.NaN },
        ],
        interval: [Number.NaN, 2],
      },
    ];
    const { container } = render(<SignedBars label="s" rows={rows} format={format} />);
    expect(container.querySelectorAll("[data-segment]")).toHaveLength(1);
    expect(container.querySelector("[data-total], [data-interval]")).toBeNull();
    expect(screen.getAllByRole("cell").map((e) => e.textContent)).toEqual(["total — (— to +2 mm)", "a +1 mm · b —"]);
    for (const element of container.querySelectorAll("[style]")) expect(element.getAttribute("style")).not.toMatch(/NaN|Infinity/);
  });

  it("widens the scale to a given domain", () => {
    const { container } = render(<SignedBars label="s" rows={ROWS} format={format} domain={[-12, 3]} />);
    // -12 .. 8
    expect(left(container.querySelector("[data-zero]"))).toBe(60);
  });

  it("shows the legend unless told not to", () => {
    const { container, rerender } = render(<SignedBars label="s" rows={ROWS} format={format} className="mt-4" />);
    expect(screen.getAllByRole("listitem").map((e) => e.textContent)).toEqual(["a", "b", "c"]);
    expect(container.querySelector("[data-legend]")?.textContent).toBe("abctotal");
    expect(container.firstElementChild?.classList.contains("mt-4")).toBe(true);
    rerender(<SignedBars label="s" rows={ROWS} format={format} showLegend={false} />);
    expect(container.querySelector("[data-legend]")).toBeNull();
  });
});
