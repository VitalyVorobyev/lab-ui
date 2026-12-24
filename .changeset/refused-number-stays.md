---
"@vitavision/ui": patch
"@vitavision/forms": patch
---

A number that `SchemaValueForm` refuses stays in its field with its message when the field is left. Before, both disappeared and the field showed the old value, so nothing said that the input was not taken. This holds for bounds, exclusive bounds, whole numbers and text that is not a number; such text no longer counts as an emptied field. The input goes when it is corrected, when Escape or the field's reset discards it, or when the value changes from outside. In a form with a `baseline`, a field with refused input offers its reset even if the value has not changed.

New in `SchemaValueForm`: `onRefusedChange` receives the paths of the fields that hold refused input (invalid JSON included), for example to disable a "Run" button.

New in `NumberInput`, for number-valued fields: `onRefusedChange` keeps refused text when the field is left and reports the refused number, and `validate` adds a rule to `min` and `max`. Without them `NumberInput` behaves as before.
