---
"@vitavision/charts": patch
---

`Histogram` can make its threshold draggable. Pass `onThresholdChange(x)` and the dashed rule becomes a slider: drag it, or focus it and press the arrow keys (one bin per step), Page Up and Page Down (ten bins), Home or End. `x` is in data units, clamped to the domain; the chart does not keep the value, so move `threshold` to follow it. The slider has a value text, `thresholdLabel` names it (default "Threshold"), and `thresholdDisabled` freezes it, with a string as the reason shown in its tooltip. While the threshold is draggable the SVG is a `group` rather than an `img`, so assistive technology can reach the slider. `onPick` still reports clicks.
