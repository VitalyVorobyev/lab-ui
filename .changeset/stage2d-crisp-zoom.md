---
"@vitavision/stage2d": minor
---

A zoomed `ImageStage` shows the photograph's pixels as hard blocks and keeps overlay marks crisp, at any zoom, in Chromium and WebKit.

The stage box (`[data-stage]`) is now as large as the zoomed image (the image's pixel size times `scale`) and is only translated, instead of being laid out at the image's size and magnified by a CSS `scale()`. A browser that rasterises a transformed layer at one scale and magnifies it at another smoothed pixel edges and thickened strokes; now the image and every vector layer are drawn at screen resolution. `will-change: transform` is set only while the view pans, never across a zoom.

Nothing changes for layers that draw in image coordinates (a child `<svg viewBox={imageViewBox(image)}>` at `inset-0`, `useScreenPx`, `useStage().toViewport`), and `[data-stage]` still covers the image on screen. What differs: the box's CSS size is the zoomed size and its `transform` has no `scale(...)`. A layer that places an HTML element in image pixels (`left: x`, `width: w`) must use percentages of the box (`x / image.width * 100%`), as `HeatmapLayer` now does, or `useStage().toViewport`.
