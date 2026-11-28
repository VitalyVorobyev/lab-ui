---
"@vitavision/forms": minor
---

`SchemaValueForm` can lay out dense settings.

- **Order.** A `UiGroup` renders its `fields` in the order listed. `UiSchema.order` orders the root's ungrouped fields, and `FieldUi.order` an object's own fields; keys not listed follow in schema order.
- **Label placement.** `labelPlacement="side"` (the prop, `UiSchema.labelPlacement`, or one group's `labelPlacement`) turns leaf fields into property-sheet rows: the label in a fixed column on the left, the control on the right, about 32 px tall. Objects, unions, tuples and lists keep their label above. It works with both `columns` values. The default is `"top"`, unchanged.
- **Descriptions.** `UiSchema.descriptionAs` sets the default for every field (`"hint"`, as before, `"inline"` or `"none"`); a field's own `descriptionAs` still wins. A side row shows its description only behind the hint icon.
- **Inline rows.** `UiGroup.inline` and `FieldUi.inline` lay a few small fields on one row with their labels above, for values that read as one setting (rows, columns and square size). Give the fields short labels; an inline row drops descriptions and range notes.
