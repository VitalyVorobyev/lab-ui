/**
 * What an app says about a form that the schema cannot: which fields go together, what to
 * call them, and when a different control is wanted.
 *
 * A schema describes the *data*. It rarely knows that `roi_xywh` is four pixels, that three
 * fields belong under "Detection", or that `refinement` reads better as a strip of
 * segments than a drop-down. That is layout, and it belongs to the app, not to the Rust
 * struct, so it travels beside the schema as a `UiSchema` instead of inside it.
 */

import type { ReactNode } from "react";

import type { JsonSchema } from "./schemaNode";
import { getAtPath, setAtPath } from "./valuePath";

/**
 * Where a field's label goes. `top` stacks the label over the control. `side` is the
 * property-sheet row: the label in a fixed column on the left, the control on the right,
 * about 32 px tall, with the description behind the hint icon. Objects, unions, tuples and
 * lists keep their label above and span the full width either way.
 */
export type LabelPlacement = "top" | "side";

/** A titled set of fields, rendered together. */
export interface UiGroup {
  /** Stable id, used for keys and test hooks. */
  id: string;
  /**
   * The heading. Left out, the group's fields sit in the form with no heading: for the one
   * control a tab is about, which a heading would only repeat. A collapsible group needs one.
   */
  title?: string | undefined;
  /**
   * The fields in the group, as dot paths from the form's root: `threshold`, `solver`,
   * `solver.max_iters`. A path to an object brings its whole subtree; a path to a leaf
   * brings only that leaf, and the object's other fields stay in the ungrouped remainder.
   */
  fields: string[];
  /** Fold the group away behind a `Disclosure`. Otherwise it is a `Section`. */
  collapsible?: boolean | undefined;
  /** Whether a collapsible group starts open. Defaults to closed. */
  defaultOpen?: boolean | undefined;
  /**
   * Lay the group's fields out on one row, each with its label above its control, instead
   * of the form's grid: for a few small numbers that read as one setting (rows × columns ×
   * square size; iterations and tolerances). Give each field a short `label` in `fields`
   * of the `UiSchema`. A row has no room for descriptions or range notes, so they are
   * dropped, and a field that is not a leaf (an object, a list) should stay out of it.
   */
  inline?: boolean | undefined;
  /** This group's label placement, over the form's. */
  labelPlacement?: LabelPlacement | undefined;
  /** A line of explanation under the heading. */
  hint?: ReactNode;
}

/** The widgets a field can be forced into with `FieldUi.widget`. */
export type FieldWidget = "number" | "text" | "select" | "segmented" | "checkbox" | "switch" | "json" | "tuple-row" | "string-list";

/** Per-field presentation, looked up by the field's dot path. */
export interface FieldUi {
  /** The label, instead of the schema's `title` or the humanised key. */
  label?: string | undefined;
  /** Explanation shown in place of the schema's description. */
  hint?: ReactNode;
  /** Do not render the field. Its value is kept as it is. */
  hidden?: boolean | undefined;
  /**
   * The control, instead of the one the schema's shape calls for. A widget that does not
   * fit the field (`segmented` on a number) is ignored.
   */
  widget?: FieldWidget | undefined;
  /** The unit written in the field, instead of the schema's `x-unit`. */
  unit?: string | undefined;
  /**
   * For a number: the factor from the stored value to the one shown, so a person reads and
   * types the unit they think in. `scale: 1000, unit: "mm"` shows a length stored in metres
   * as millimetres. The schema's bounds are scaled with it; `min`, `max` and `step` given
   * here are in the shown unit. What is typed is divided back before it is stored, rounded
   * to 12 significant digits so `25 mm` is stored as `0.025`, not `0.025000000000000001`.
   */
  scale?: number | undefined;
  /** Lower bound the control enforces, instead of the schema's `minimum`. */
  min?: number | undefined;
  /** Upper bound the control enforces, instead of the schema's `maximum`. */
  max?: number | undefined;
  /** Arrow-key step, instead of the schema's `multipleOf` (or 1 for an integer). */
  step?: number | undefined;
  /**
   * The value the consumer uses while the field is absent (or `null`): the effective default
   * of an `Option` that means "the library's default". It is shown and never written: an
   * empty number shows it as its placeholder, an enum or a union shows its option as the
   * chosen one (and offers no "None"). Choosing that option on an optional field removes the
   * key, since the consumer reads both the same way. Use it where the schema's `default` is
   * `null` but the value it stands for is known.
   */
  implied?: unknown;
  /**
   * For an optional or nullable composite (an `Option<Struct>`, an `Option<Enum>` with
   * data): `switch` (the default) puts it behind an on/off switch. `implicit` shows its
   * fields as if it were set, for an option whose absence means "every field at its
   * default": the first edit creates it, and once its last key is removed it is removed
   * too, so an untouched value stays as it came.
   */
  presence?: "switch" | "implicit" | undefined;
  /**
   * For an object or a union: `false` drops its frame and label, so its fields (a union's
   * variant choice first) sit in the surrounding grid. Use it when a group heading or a tab
   * already names the value.
   */
  frame?: boolean | undefined;
  /**
   * For a union: the value it takes when a variant is chosen, by tag, instead of the seed
   * the schema implies (zeros and empty strings). A seed is written as given; give it the
   * union's tag for a tagged union. A variant without a seed keeps the schema's.
   */
  seeds?: Record<string, unknown> | undefined;
  /**
   * Labels for an enum's values and a union's variants, by value or tag:
   * `{ brown_conrady5: "Brown-Conrady" }`.
   */
  enumLabels?: Record<string, string> | undefined;
  /**
   * For an object (or a union's variant): the order of its fields, by key. Keys not listed
   * follow in schema order, and keys that do not exist are ignored. Use it where the
   * schema's own order is not the one to read in (a schema whose keys arrive sorted).
   */
  order?: string[] | undefined;
  /**
   * For an object: lay its fields out on one row with their labels above, like a group's
   * `inline`. The object keeps its frame and label.
   */
  inline?: boolean | undefined;
  /** Columns the field takes in the grid. Containers and lists default to the full row. */
  span?: 1 | 2 | undefined;
  /**
   * Where the description goes: `hint` (the default) is an `InfoHint` beside the label,
   * `inline` is a line under the control, `none` drops it.
   */
  descriptionAs?: "hint" | "inline" | "none" | undefined;
  /**
   * Clearing a number input puts the default back (the default, `true`): the schema's
   * non-null `default`, else the nearest legal value for a required field, else — for an
   * optional field with no usable default — nothing, which removes the key (the schema
   * default then applies). With `false` the field is left empty where it can be (an
   * optional field loses its key) and keeps its value where it cannot (a required,
   * non-nullable one). A required nullable field is set to `null`. An optional field is
   * never set to `null` unless `clearTo` says so.
   */
  restoreDefaultOnClear?: boolean | undefined;
  /**
   * For a nullable field, what clearing writes. `"null"` writes `null` even when the key is
   * optional — the way to let a user choose `None` for an `Option<T>` whose default is
   * `Some(…)`, since for a serde `#[serde(default)]` field an absent key means the default
   * and `null` means `None`. Left out, clearing an optional field removes the key and
   * clearing a required nullable one writes `null` (see `restoreDefaultOnClear`). It has no
   * effect on a field that is not nullable.
   */
  clearTo?: "null" | undefined;
}

/**
 * App-supplied layout for a `SchemaValueForm`.
 *
 * Paths are dot paths from the root of the *value*: `solver.max_iters`, `sensor.kind`.
 * An array element is its index (`cameras.0.id`), and `*` stands for any index
 * (`cameras.*.id`). For a serde externally-tagged enum the tag is a path segment
 * (`solver.robust_loss.Huber.scale`).
 */
export interface UiSchema {
  /**
   * Groups, in order. Fields in a group render under its heading; every visible field not
   * claimed by a group renders after the groups, in schema order.
   */
  groups?: UiGroup[] | undefined;
  /** Per-field presentation, by dot path. */
  fields?: Record<string, FieldUi> | undefined;
  /**
   * The order of the root object's ungrouped fields, by key. Keys not listed follow in
   * schema order. (Fields inside a group follow the group's `fields`; a nested object's
   * order is `FieldUi.order`.)
   */
  order?: string[] | undefined;
  /**
   * Where labels go, for the whole form: `top` (the default) or `side`. A group can
   * override it, and so can the form's prop, which wins over this.
   */
  labelPlacement?: LabelPlacement | undefined;
  /**
   * Where descriptions go for every field the app did not say otherwise about (see
   * `FieldUi.descriptionAs`). Defaults to `hint`, the same in both placements: a long
   * description is a tooltip, never a line in the form.
   */
  descriptionAs?: "hint" | "inline" | "none" | undefined;
}

/** What `renderField` is given for a field. */
export interface RenderFieldContext {
  /** The field's dot path from the root. */
  path: string;
  /** The field's schema with `$ref` and "or null" looked through. */
  schema: JsonSchema;
  /** The field's current value; `undefined` where the key is absent. */
  value: unknown;
  /** Replace the field's value (`undefined` removes the key). */
  onChange: (next: unknown) => void;
  /** Whether the whole form is disabled. */
  disabled: boolean;
}

/**
 * Take over a field. Return `undefined` to let the form's own control render, anything else
 * to render in its place (and in its grid cell, with the field's span).
 */
export type RenderField = (context: RenderFieldContext) => ReactNode;

const NO_UI: FieldUi = {};

/**
 * The presentation for a path: the exact entry, merged over the wildcard entry
 * (`cameras.*.id`) when the path has array indices.
 *
 * @param ui - The app's `UiSchema`, if any.
 * @param path - The field's dot path.
 * @returns The presentation; `{}` where the app said nothing.
 */
export function fieldUiAt(ui: UiSchema | undefined, path: string): FieldUi {
  const table = ui?.fields;
  if (table === undefined) return NO_UI;
  const wildcard = path.replaceAll(/(^|\.)\d+(?=\.|$)/g, "$1*");
  const general = wildcard === path ? undefined : table[wildcard];
  const exact = table[path];
  if (general === undefined) return exact ?? NO_UI;
  return exact === undefined ? general : { ...general, ...exact };
}

/**
 * Put the keys an app listed first, in its order, and the rest after them in their own.
 *
 * @param fields - Items with a `key`, in schema order.
 * @param order - The keys to bring forward; unknown keys are ignored.
 * @returns A new array when `order` changes anything, otherwise `fields` itself.
 */
export function orderFields<T extends { key: string }>(fields: T[], order: readonly string[] | undefined): T[] {
  if (order === undefined || order.length === 0) return fields;
  const rank = new Map<string, number>();
  for (const key of order) if (!rank.has(key)) rank.set(key, rank.size);
  const listed = fields.filter((field) => rank.has(field.key)).sort((a, b) => (rank.get(a.key) ?? 0) - (rank.get(b.key) ?? 0));
  const rest = fields.filter((field) => !rank.has(field.key));
  return [...listed, ...rest];
}

/**
 * Drop each `presence: "implicit"` object on the way to `path` that an edit left empty, the
 * deepest first, so clearing the last field of an implicit block removes the block rather
 * than leaving `{}` behind.
 *
 * @param value - The root value after the edit.
 * @param path - The dot path that was written.
 * @param ui - The app's `UiSchema`.
 * @returns `value` itself when nothing was pruned.
 */
export function pruneImplicit(value: unknown, path: string, ui: UiSchema): unknown {
  const segments = path === "" ? [] : path.split(".");
  let current = value;
  for (let depth = segments.length - 1; depth >= 1; depth--) {
    const parent = segments.slice(0, depth).join(".");
    if (fieldUiAt(ui, parent).presence !== "implicit") continue;
    const held = getAtPath(current, parent);
    if (typeof held === "object" && held !== null && !Array.isArray(held) && Object.keys(held).length === 0) {
      current = setAtPath(current, parent, undefined);
    }
  }
  return current;
}
