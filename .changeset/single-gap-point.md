---
"@vitavision/charts": patch
---

`LineChart` and `LineProfile` draw nothing for a series whose only point is a gap (`NaN` or infinite). Before, they drew a dot without a valid position, which the browser reported as an error.
