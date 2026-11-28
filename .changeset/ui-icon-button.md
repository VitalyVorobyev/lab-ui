---
"@vitavision/ui": minor
---

Add `IconButton` and `IconToggleGroup`, the icon-only controls for dense toolbars. `IconButton` takes a required `label` that is both its accessible name and its tooltip (with an optional `hint` line and `shortcut` key cap), `pressed` for a toggle, and the `variant` and `size` of `Button`. `IconToggleGroup` is a strip of icon toggles, one selected (`type="single"`, the default) or any number (`type="multiple"`), controlled with `value` or uncontrolled with `defaultValue`, with arrow-key movement along the strip. Both need a `TooltipProvider` above them.

`Field` gains `layout="side"`: a property-sheet row with the label in a fixed column on the left (one line, truncated, the full text in its `title`) and the control on the right. Set the column's width with the `--field-label-w` CSS variable. The default `layout="top"` renders exactly as before.
