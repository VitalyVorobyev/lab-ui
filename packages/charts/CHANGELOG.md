# @vitavision/charts

## 0.8.7

### Patch Changes

- ae21484: New `SignedBars`, for a sum whose parts have both signs, such as an error budget. Each row stacks its positive `segments` to the right of zero and its negative ones to the left, and all rows share one scale. A diamond under the bar marks the total, with a whisker for an optional `interval`.
  
  ```tsx
  <SignedBars
    label="Error by cause"
    format={(size) => `${size.toFixed(0)} µm`}
    rows={[
      {
        label: "all causes",
        segments: [
          { name: "rotation", value: 520 },
          { name: "translation", value: -80 },
        ],
        interval: [310, 560],
      },
    ]}
  />
  ```
  
  `format` gets a value's size and the chart writes the sign. The same segment name has the same colour in every row. A value that is not finite draws nothing and reads `—`, as does a total that would have been summed from it.

## 0.8.6

### Patch Changes

- df8889e: `LineChart` and `LineProfile` draw nothing for a series whose only point is a gap (`NaN` or infinite). Before, they drew a dot without a valid position, which the browser reported as an error.

## 0.8.5

### Patch Changes

- a0923ef: `Histogram` can make its threshold draggable. Pass `onThresholdChange(x)` and the dashed rule becomes a slider: drag it, or focus it and press the arrow keys (one bin per step), Page Up and Page Down (ten bins), Home or End. `x` is in data units, clamped to the domain; the chart does not keep the value, so move `threshold` to follow it. The slider has a value text, `thresholdLabel` names it (default "Threshold"), and `thresholdDisabled` freezes it, with a string as the reason shown in its tooltip. While the threshold is draggable the SVG is a `group` rather than an `img`, so assistive technology can reach the slider. `onPick` still reports clicks.
- Updated dependencies [a0923ef]
  - @vitavision/ui@0.14.3

## 0.8.4

### Patch Changes

- bf76ad0: `LineChart` draws an error band around a series, and writes its x labels with a formatter. `ColormapLegend` marks values and shows a saturated end.
  
  - **`Series.band`** takes `lower` and `upper` (one value per point, by index) and an optional `label`. The band is a translucent area in the series colour under all the lines; a missing or non-finite edge leaves a gap rather than a bridge; the y domain grows to hold it unless `yDomain` is fixed. The legend swatch shows a band with the label after the name (`± band` by default), and the hover readout reads `value ± half-width`, or the value with its `[lower, upper]` range when the band is not symmetric. `bandPath` and `formatWithBand` are exported for charts you draw yourself.
  - **`LineChart` `xFormat`** writes the x tick labels and the x in the hover readout (a date from a timestamp). Ticks stay at round numbers of the x unit, not at calendar boundaries.
  - **`ColormapLegend` `marker`** ticks one value or a list (`number`, or `{ value, label? }`) on the bar, with its text beside it: the label, or the value with the unit. A horizontal legend with a marker puts the values under the bar and the markers' text above it.
  - **`ColormapLegend` `clipped`** (`"high"`, `"low"` or `"both"`) says the scale saturates: the end gets a cap in its colour and its value reads `≥ max` or `≤ min`, even when a `ticks` list leaves the end out.
  
  Nothing changes for a chart or legend that does not use them.
- ca50f9f: Add the `magma`, `inferno` and `blueOrange` colour maps, a vertical `ColormapLegend`, and `ScatterChart`.
  
  - **Maps:** `magma` and `inferno` run from black to a pale end, for a heatmap over a dark image. `blueOrange` is a diverging map for a signed value: a deep blue through a neutral light grey to a deep orange, built so both arms fall in lightness at the same rate. `colormapRgb`, `colormapValue` and `colormapGradient` take every name in `COLORMAPS`; `isDivergingColormap` and `DIVERGING_COLORMAPS` say which are diverging, and `symmetricDomain([low, high])` gives the `[-m, m]` that puts a diverging map's middle on zero.
  - **`ColormapLegend`:** `orientation="vertical"` stands the bar up beside a map, high end at the top, unit after the label, with `length` for its height. `ticks` labels values along the bar (a list, or a rough count of round values plus the two ends), and `symmetric` centres the scale on zero. Without them the legend is the one line it was.
  - **`ScatterChart`:** points over two axes on the shared frame, palette and variants. `colourBy` colours each point by its `value` through a map and shows the scale in the footer; `referenceLines` draw dashed rules at a value of either axis; `onHover`, `onPick` and `highlighted` ring and report the nearest point. Points are drawn as a few batched paths.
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

- 81808c8: Add `Histogram`, a single-series histogram: raw `values` (binned with `bins` and an optional `domain`) or pre-binned `counts` over a `domain`; `markers`, `bands`, `onHover`, `onPick`, and a `cursor` that highlights the bin containing an x; `logY`, `unit`, and the `fluid` variant. Breaking (type only): `ScoreHistogram`'s props type is now `ScoreHistogramProps`; `HistogramProps` names the new component's props.

## 0.7.1

### Patch Changes

- Updated dependencies [3a82c8f]
  - @vitavision/ui@0.11.0

## 0.7.0

### Minor Changes

- 5671b43: Add fluid sizing, interaction, bands, markers and sequential colour maps.
  
  - **`variant="fluid"`.** `Frame`, `LineChart` and `LineProfile` take their container's width,
    measured with `useFluidSize`, at a fixed `height` (default 200). Text renders at its true
    size at any width. `areaFor(variant, size)` gives the fluid plot area.
  - **Interaction on `LineChart` and `LineProfile`.**
    - `onHover(x | null)` draws a crosshair and a value readout of every series at x.
    - `onPick(x)` reports a click.
    - `cursor` draws an x chosen elsewhere, e.g. the canvas a profile was sampled on.
  - **`bands`** (x ranges with a tone and a label) and **`markers`** (ticks on the x axis).
    `Bands`, `Markers`, `PlotInteraction` and `seriesValueAt` are exported for custom charts.
  - **`Scale.invert`.** Implementers of `Scale` must add it, which makes this a minor.
  - **Sequential colour maps.**
    - `colormap("viridis" | "cividis", t)`, `colormapValue(map, value, domain)`, `colormapRgb`
      and `colormapGradient`.
    - `ColormapLegend` shows a map's scale with its units, which the spec requires beside every
      map.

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

- bab71f8: Dark `--series-3` `#8ba3ff` → `#7ba8ff`, so every pair of series stays ≥ 9.4 OKLab ΔE×100 apart under protanopia too (it was 9.1), now held by a unit test. `BarChart` tracks and legend swatches use the radius tokens.
- Updated dependencies [bab71f8]
  - @vitavision/ui@0.7.0

## 0.6.0

### Minor Changes

- 9336e74: **Breaking (values, not names):** chart colours are design tokens now, not hex strings.
  
  - `SERIES_COLOURS` is `["var(--series-1)", …, "var(--series-6)"]`, and `seriesColour(i)`
    returns those. The palette is defined in `@vitavision/charts/styles.css` for the light
    and the dark theme, so that stylesheet must be imported (after `@vitavision/ui/styles.css`)
    for series to be coloured. Code that parsed or manipulated the hex strings (alpha
    suffixes, `color-mix` on a literal) has to work on the CSS value instead.
  - The palette itself changed. Old (both themes): `#3bc9db #f0883e #a78bfa #34d399 #f87171
    #8b949b`. New, light: `#0f92c5 #b57c38 #7e5be6 #482ab3 #e04b9b #595f65`; dark:
    `#27e4ef #c27421 #8ba3ff #4a6ee0 #f96dcc #7f878d` — cyan, orange, violet, blue, pink,
    neutral. The old series 4 and 5 were the dark theme's verdict colours, which a series
    must never reuse; every new colour holds 3:1 against the panel in its theme, and all six stay
    apart under simulated protanopia, deuteranopia and tritanopia.
  - `NORMAL_COLOUR` is `"var(--normal)"` and `DEFECT_COLOUR` is `"var(--defect)"` — the
    `@vitavision/ui` verdict tokens, so they follow the theme too.
  - Every chart (`Frame`, `Legend`, `LineChart`, `LineProfile`, `ScoreHistogram`,
    `StackedBars`) accepts `className`, merged with `cn`.
  - New prop types: `LegendProps`, `LegendItem`, `StackedBarsProps`.
  - Every export has TSDoc; the API report has no undocumented items.
- 7c6c4e4: Split `@vitavision/lab-ui` into four packages: `@vitavision/ui` (tokens, theme, primitives),
  `@vitavision/forms` (`SchemaForm`), `@vitavision/charts` and `@vitavision/stage2d` (`ImageStage`,
  `MeasureOverlay`, value planes). `@vitavision/lab-ui` is now a deprecated re-export of the four
  with the identical 0.5 surface; its `styles.css` imports the four stylesheets, each of which
  declares its own Tailwind `@source`, so consumers no longer need an `@source` line.
  
  Optional props that forward a value now accept `undefined` explicitly (for consumers on
  `exactOptionalPropertyTypes`).

### Patch Changes

- Updated dependencies [038fcec]
- Updated dependencies [7c6c4e4]
- Updated dependencies [51bdec5]
- Updated dependencies [b60a923]
  - @vitavision/ui@0.6.0
