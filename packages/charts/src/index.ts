/**
 * `@vitavision/charts` — small SVG charts over one shared scale and frame.
 */

export {
  FLUID_DEFAULT_HEIGHT,
  Frame,
  Legend,
  areaFor,
  plotArea,
  seriesColour,
  useFluidSize,
  DEFECT_COLOUR,
  NORMAL_COLOUR,
  SERIES_COLOURS,
  type FrameProps,
  type LegendItem,
  type LegendProps,
  type Variant,
} from "./Frame";

export { extent, formatTick, histogram, linePath, linearScale, logScale, niceStep, padDomain, type Scale, type Tick } from "./scale";

export { LineChart, type LineChartProps, type Series } from "./LineChart";
export { bandPath, formatWithBand, type SeriesBand } from "./band";

export {
  ScatterChart,
  type ScatterChartProps,
  type ScatterColourBy,
  type ScatterPick,
  type ScatterPoint,
  type ScatterReferenceLine,
  type ScatterSeries,
} from "./ScatterChart";
export { SCATTER_COLOUR_STEPS, colourDomain, colourStep, nearestProjected } from "./scatter";

export { StackedBars, type BarRow, type StackedBarsProps } from "./BarChart";

export { SignedBars, type SignedBarRow, type SignedBarSegment, type SignedBarsProps } from "./SignedBars";

export { Histogram, type HistogramCounts, type HistogramOptions, type HistogramProps, type HistogramValues } from "./Histogram";

export { ScoreHistogram, type ScoreHistogramProps } from "./ScoreHistogram";

export { LineProfile, type EdgeMark, type LineProfileProps, type ProfileSeries } from "./LineProfile";

export {
  Bands,
  Markers,
  PlotInteraction,
  seriesValueAt,
  type Band,
  type InteractionProps,
  type Marker,
  type PlotArea,
  type ReadoutSeries,
} from "./interaction";

export {
  COLORMAPS,
  DIVERGING_COLORMAPS,
  colormap,
  colormapGradient,
  colormapRgb,
  colormapValue,
  isDivergingColormap,
  symmetricDomain,
  type ColormapName,
} from "./colormap";

export { ColormapLegend, type ColormapClipped, type ColormapLegendProps, type ColormapMarker } from "./ColormapLegend";
