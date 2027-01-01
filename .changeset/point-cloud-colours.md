---
"@vitavision/three": patch
"@vitavision/three-react": patch
---

`PointCloud` shows per-point `colors` as they are. They were multiplied by the single `color`, which in `three-react` is the theme's `fg`, so they were nearly black in the light theme. The channels are linear, as in three's own vertex colours.
