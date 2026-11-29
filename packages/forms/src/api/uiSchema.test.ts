import { describe, expect, it } from "vitest";

import { fieldUiAt, orderFields, pruneImplicit } from "./uiSchema";

describe("fieldUiAt", () => {
  it("says nothing by default", () => {
    expect(fieldUiAt(undefined, "a")).toEqual({});
    expect(fieldUiAt({}, "a")).toEqual({});
    expect(fieldUiAt({ fields: {} }, "a")).toEqual({});
  });

  it("finds an exact path", () => {
    expect(fieldUiAt({ fields: { "solver.max_iters": { label: "Iterations" } } }, "solver.max_iters")).toEqual({
      label: "Iterations",
    });
  });

  it("matches an array index with *", () => {
    const ui = { fields: { "cameras.*.id": { label: "Camera" } } };
    expect(fieldUiAt(ui, "cameras.3.id")).toEqual({ label: "Camera" });
    expect(fieldUiAt(ui, "cameras.id")).toEqual({});
  });

  it("merges an exact entry over the wildcard", () => {
    const ui = { fields: { "a.*": { label: "Any", unit: "px" }, "a.0": { label: "First" } } };
    expect(fieldUiAt(ui, "a.0")).toEqual({ label: "First", unit: "px" });
    expect(fieldUiAt(ui, "a.1")).toEqual({ label: "Any", unit: "px" });
  });
});

describe("orderFields", () => {
  const fields = ["a", "b", "c", "d"].map((key) => ({ key }));
  const keys = (list: { key: string }[]) => list.map((field) => field.key);

  it("brings the listed keys forward in the listed order, the rest after in schema order", () => {
    expect(keys(orderFields(fields, ["c", "a"]))).toEqual(["c", "a", "b", "d"]);
  });

  it("ignores unknown and repeated keys", () => {
    expect(keys(orderFields(fields, ["x", "d", "d", "b"]))).toEqual(["d", "b", "a", "c"]);
  });

  it("hands back the same array when there is nothing to do", () => {
    expect(orderFields(fields, undefined)).toBe(fields);
    expect(orderFields(fields, [])).toBe(fields);
  });
});

describe("pruneImplicit", () => {
  const ui = { fields: { detector: { presence: "implicit" as const }, "detector.chess": { presence: "implicit" as const } } };

  it("removes the implicit blocks an edit left empty, the deepest first", () => {
    expect(pruneImplicit({ a: 1, detector: { chess: {} } }, "detector.chess.threshold", ui)).toEqual({ a: 1 });
  });

  it("keeps a block that still holds a key, and one that is not implicit", () => {
    const kept = { detector: { chess: {}, min: 4 } };
    expect(pruneImplicit(kept, "detector.chess.threshold", ui)).toEqual({ detector: { min: 4 } });
    const plain = { other: {} };
    expect(pruneImplicit(plain, "other.x", ui)).toBe(plain);
    expect(pruneImplicit(plain, "", ui)).toBe(plain);
  });
});
