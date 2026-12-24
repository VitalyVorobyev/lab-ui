# @vitavision/forms

## 0.9.3

### Patch Changes

- 1a5d50c: A number that `SchemaValueForm` refuses stays in its field with its message when the field is left. Before, both disappeared and the field showed the old value, so nothing said that the input was not taken. This holds for bounds, exclusive bounds, whole numbers and text that is not a number; such text no longer counts as an emptied field. The input goes when it is corrected, when Escape or the field's reset discards it, or when the value changes from outside. In a form with a `baseline`, a field with refused input offers its reset even if the value has not changed.
  
  New in `SchemaValueForm`: `onRefusedChange` receives the paths of the fields that hold refused input (invalid JSON included), for example to disable a "Run" button.
  
  New in `NumberInput`, for number-valued fields: `onRefusedChange` keeps refused text when the field is left and reports the refused number, and `validate` adds a rule to `min` and `max`. Without them `NumberInput` behaves as before.
- Updated dependencies [1a5d50c]
  - @vitavision/ui@0.14.4

## 0.9.2

### Patch Changes

- 21ce56b: `diffPaths` again reports an object that one side lacks as one path, as before 0.9.1: a patch built from it writes `block = null` to remove the block, and 0.9.1's leaf-by-leaf paths broke that. `SchemaValueForm` keeps 0.9.1's marks: it compares leaf by leaf on its own, so the field the first edit created inside an implicit block still has its own reset.

## 0.9.1

### Patch Changes

- 3f37e15: A block present on one side of the baseline comparison only (an optional block the first edit created, or one an edit removed) now differs at each of its leaves, so the field that was typed into is marked and has its own reset, instead of only the block counting as one change.

## 0.9.0

### Minor Changes

- ab127da: `SchemaValueForm` marks a change without moving anything: a changed field gets the gutter rule and a reset button in a slot after the control, kept for every field of a form with a baseline; what the baseline had is the reset's tooltip instead of a "changed · was …" line under the control. In a side-label sheet a nested block is a sub-heading over rows that keep the sheet's columns (no border, no indent), and a switched-on optional block's rows sit on the same columns as its switch. New `FieldUi` options: `scale` (a number shown in another unit, such as metres as millimetres), `implied` (the value an absent option stands for: a number's placeholder, an enum's or a union's chosen option, with no "None"), `presence: "implicit"` (an optional block shown as if set, created by the first edit and removed with its last key), `frame: false` (a union's choice or an object's fields in the surrounding grid), and `seeds` (the value a union takes when a variant is chosen). A `UiGroup` may leave out its `title`: its fields then sit in the form with no heading. The chosen option's sentence (an enum value's or a union variant's description) joins the field's hint instead of a line under the control, unless descriptions are `inline`; switch rows follow the density's row height. A required field shows its `*` only while it is empty.

## 0.8.5

### Patch Changes

- a0923ef: `SchemaValueForm` can lay out dense settings.
  
  - **Order.** A `UiGroup` renders its `fields` in the order listed. `UiSchema.order` orders the root's ungrouped fields, and `FieldUi.order` an object's own fields; keys not listed follow in schema order.
  - **Label placement.** `labelPlacement="side"` (the prop, `UiSchema.labelPlacement`, or one group's `labelPlacement`) turns leaf fields into property-sheet rows: the label in a fixed column on the left, the control on the right, about 32 px tall. Objects, unions, tuples and lists keep their label above. It works with both `columns` values. The default is `"top"`, unchanged.
  - **Descriptions.** `UiSchema.descriptionAs` sets the default for every field (`"hint"`, as before, `"inline"` or `"none"`); a field's own `descriptionAs` still wins. A side row shows its description only behind the hint icon.
  - **Inline rows.** `UiGroup.inline` and `FieldUi.inline` lay a few small fields on one row with their labels above, for values that read as one setting (rows, columns and square size). Give the fields short labels; an inline row drops descriptions and range notes.
- Updated dependencies [a0923ef]
  - @vitavision/ui@0.14.3

## 0.8.4

### Patch Changes

- ca50f9f: `SchemaValueForm` can show what differs from a baseline, and per-field messages from elsewhere.
  
  - **`baseline`:** a value to compare with, such as the defaults or a previous run. A field that differs gets a rule in the gutter and a note under the control saying "changed" and what it was, with a Reset that writes the baseline's value back through `onValueChange`. A struct, a variant or a tuple row says how many leaves under it changed, with one Reset for them all. A key missing on one side differs from a key present on the other; arrays of equal length compare by index, others as a whole. Without `baseline` nothing is marked. `diffPaths(value, baseline)` is the same comparison as a list of dot paths.
  - **`messages`:** text attached to fields by dot path (`solver.max_iters`, `cameras.0.id`), for validation that comes from a backend. A string, or `{ severity: "error", text }`, is announced as an alert and marks the control invalid; `{ severity: "warning", text }` is shown without blocking; the path `""` shows above the form. A control's own error (a fraction in an integer field) is shown ahead of the message. A path that no visible field has shows nowhere. `FieldMessage` and `FieldMessages` are exported.
- Updated dependencies [ca50f9f]
  - @vitavision/ui@0.14.2

## 0.8.3

### Patch Changes

- Updated dependencies [e8b571d]
  - @vitavision/ui@0.14.0

## 0.8.2

### Patch Changes

- Updated dependencies [d36cb3c]
- Updated dependencies [d36cb3c]
- Updated dependencies [d36cb3c]
- Updated dependencies [d36cb3c]
  - @vitavision/ui@0.13.0

## 0.8.1

### Patch Changes

- 1914f7f: READMEs, Storybook descriptions and editor documentation no longer refer to the project's internal tickets, decision records or private apps; the text now stands on its own.
- Updated dependencies [c91bc50]
- Updated dependencies [d224648]
- Updated dependencies [1914f7f]
  - @vitavision/ui@0.12.0

## 0.8.0

### Minor Changes

- 7fe0c79: `SchemaValueForm` no longer writes `null` when an optional field is cleared: clearing an optional number or text removes the key (or restores a non-null schema default, for numbers), so serde `#[serde(default)]` structs see "use the default" instead of `None`. A required nullable field still clears to `null`. The new `FieldUi.clearTo: "null"` makes clearing write `null` for an optional `Option<T>` whose default is `Some(…)`. An absent key now shows its schema default as the placeholder (and as the selected option of an enum).
  
  `$ref` with sibling `properties` / `required` (ringgrid's `target_spec` variants) now merges the target's fields with the sibling's instead of dropping them, so every tagged variant exposes its struct fields.

## 0.7.0

### Minor Changes

- 4dc04a5: Add `SchemaValueForm`: edits a whole JSON value through its JSON Schema (schemars 1.x, draft 2020-12) and hands back the whole next value (`value` / `defaultValue` / `onValueChange`). Nested objects at any depth, `$ref` into `$defs`, `type: ["T", "null"]` and `anyOf: [T, null]` (a switch for a nullable block, an empty control for a nullable number or string), serde enums (plain, externally tagged including newtype variants, internally tagged on `kind`), tuples, string lists and a JSON fallback; integers stay integers. A `UiSchema` (`groups`, per-path `fields`, `columns`) carries the layout the schema cannot, and `renderField` takes over any field. New pure helpers: `defaultValueForSchema`, `resolveSchema`, `resolveRef`, `shapeOf`, `fieldAt`, `fieldsAt`, `getAtPath`, `setAtPath`, `firstParagraph`. `SchemaForm` and its helpers are unchanged; they now read `$ref` and the "or null" encodings through the same resolver, so `type: ["T", "null"]` and a `$ref` anywhere a schema is read now resolve there too.

## 0.6.5

### Patch Changes

- Updated dependencies [3a82c8f]
  - @vitavision/ui@0.11.0

## 0.6.4

### Patch Changes

- Updated dependencies [c2d73ad]
  - @vitavision/ui@0.10.0

## 0.6.3

### Patch Changes

- Updated dependencies [5115556]
- Updated dependencies [a037a0f]
  - @vitavision/ui@0.9.0

## 0.6.2

### Patch Changes

- Updated dependencies [a019b87]
  - @vitavision/ui@0.8.0

## 0.6.1

### Patch Changes

- Updated dependencies [bab71f8]
  - @vitavision/ui@0.7.0

## 0.6.0

### Minor Changes

- 7c6c4e4: Split `@vitavision/lab-ui` into four packages: `@vitavision/ui` (tokens, theme, primitives),
  `@vitavision/forms` (`SchemaForm`), `@vitavision/charts` and `@vitavision/stage2d` (`ImageStage`,
  `MeasureOverlay`, value planes). `@vitavision/lab-ui` is now a deprecated re-export of the four
  with the identical 0.5 surface; its `styles.css` imports the four stylesheets, each of which
  declares its own Tailwind `@source`, so consumers no longer need an `@source` line.
  
  Optional props that forward a value now accept `undefined` explicitly (for consumers on
  `exactOptionalPropertyTypes`).

### Patch Changes

- d891e42: Every export is documented (TSDoc; the API report has no undocumented symbols). A
  structured default — a nested model's — now shows as JSON in its field's placeholder
  instead of `[object Object]` (new `displayValue` helper in `api/schemaForm`). Size budget
  set (2.3 kB).
- Updated dependencies [038fcec]
- Updated dependencies [7c6c4e4]
- Updated dependencies [51bdec5]
- Updated dependencies [b60a923]
  - @vitavision/ui@0.6.0
