const chartUses = {
  line: 'ordered trends across categories or time',
  step: 'ordered changes held between observations',
  area: 'ordered trends with filled magnitude',
  combo: 'the first numeric series as columns and remaining series as lines, with an optional independent right axis for the line series',
  bar: 'vertical comparisons',
  horizontal: 'horizontal rankings or comparisons with long labels',
  stacked: 'additive series contributions by category',
  lollipop: 'point comparisons against a baseline',
  waterfall: 'running impact of changes in the first numeric series',
  pie: 'parts of a whole from the first numeric series, with nonnegative values',
  donut: 'parts of a whole from the first numeric series, with nonnegative values',
  scatter: 'relationships between observations, with a continuous X axis for numeric category values',
  histogram: 'frequency distribution of raw observations in the first numeric series, binned by the renderer',
  heatmap: 'a matrix using categories as columns and numeric series as rows',
  radar: 'profiles with 3–24 categories and nonnegative values',
  radarFilled: 'filled profiles with 3–24 categories and nonnegative values',
  treemap: 'rectangle areas from the first numeric series, with nonnegative values',
  funnel: 'nonnegative stages in row order from the first numeric series',
  box: 'quartiles and outliers computed from observations in each numeric series',
  candlestick: 'ordered Date categories and four numeric series in Open, High, Low, Close order',
  ohlc: 'ordered Date categories and four numeric series in Open, High, Low, Close order',
  bubble: 'numeric X categories followed by numeric Y and positive Size series',
  normalized: 'nonnegative series scaled to 100% within each category',
};

const blockUses = {
  text: 'editable prose with optional inline data formulas using {{=FORMULA}} or {{=FORMULA|0}} for explicit precision',
  metric: 'a figure calculated from the shared numeric data',
  chart: 'a chart panel bound to exact numeric column names in the shared table',
  flow: 'a non-circular adjacency flow, or flowMode hub with independently measured incoming/outgoing numeric columns',
  timeline: 'ordered milestones from the shared rows',
  wordcloud: 'category words sized by positive values in a bound series',
  image: 'an image region in an attached reference, or an existing image asset carried forward',
  shape: 'a native infographic shape block with diagonal lines and dashed outlines',
  bubbles: 'positioned circular cards with data-bound values, logo crops and editable positions/radii',
  table: 'a native data-bound table with row, column, total and number-format styles',
};

function describeOptions(options, descriptions) {
  return options.map(option => descriptions[option] ? option + ' (' + descriptions[option] + ')' : option).join(', ');
}

// Build the model's menu from the supported options supplied by the engine.
// This text advertises the operations the engine can perform. Add a capability here only once the response format and renderer support it.
export function chartCapabilityInstructions({
  chartTypes, appearanceFields, overlayTypes, infographicKinds, formulaOperations, metricStatistics,
  infographicFormats, overlayLineStyles, limits,
}) {
  return [
    'Chartform engine capability reference. Use these bounds for planning, generation and capability answers. Promise only actions available through the current response and input.',
    'Charts: ' + describeOptions(chartTypes, chartUses) + '. The table has a category column and up to ' + limits.series + ' numeric series, with up to ' + limits.rows + ' rows. Preserve nulls for missing values.',
    'Infographics: compose one ' + infographicFormats.join(', ') + ' document with up to ' + limits.blocks + ' blocks sharing the table. Native blocks: ' + describeOptions(infographicKinds, blockUses) + '.',
    'Metric operations: ' + formulaOperations.join(', ') + '. Built-in statistics: ' + metricStatistics.join(', ') + '. Formulas use exact [column names], numbers, parentheses, +, -, *, /, and SUM, AVG, AVERAGE, MIN, MAX, COUNT, FIRST, LAST, PREVIOUS, MEDIAN or ABS. Aggregate to one number, choose completeRows when values need the same eligible rows, and use metricFormat percent to append the percent sign to a value already scaled to percentage units. FIRST, LAST and PREVIOUS read the first, final and penultimate row in table order. Division by zero is unavailable.',
    'Existing visual appearance can be patched with up to ' + limits.appearance + ' fields, scoped to the active standalone chart, infographic, or exact block ID as applicable. Allowed fields: ' + appearanceFields.join(', ') + '. In particular, this covers titles, colours, transparent canvas, axes, grid, labels, legend, fonts and motion mode, per-element cues and order, trigger, speed curve, cascade sequence and timing. Axis label size applies to Cartesian charts, including line, scatter, bubble, histogram, heatmap and box plots. Bar width and internal chart canvas height apply to vertical and horizontal bar charts, including infographic chart panels. Use block coordinates and dimensions for infographic panel placement and outer size. X bounds require scatter or bubble with numeric X; value bounds depend on the chart type. New visuals use the creation schema rather than appearance patches.',
    'Mark styling can set up to ' + limits.markStyles + ' colours on available marks by row and numeric series, with a block ID when needed. Use zero-based row and series indices; rowIndex -1 identifies a box summary. A series or row must actually render on that chart or panel. Connecting line segments use the starting mark’s colour.',
    'Anchored overlays can add up to ' + limits.overlays + ' shapes on a valid block or data target. Allowed types: ' + overlayTypes.join(', ') + '. Allowed line styles: ' + overlayLineStyles.join(', ') + '. Use the exact block ID and row/series indices when applicable. Use the existing overlay ID to update its color or line style, edit a text label’s wording or size (8–48 px), position a text label above, below, left or right of a plotted mark, or remove the overlay. Text label size and position can also be set when adding a label.',
    'Data and destinations: use supplied values and available project rows, or retrieve public data with web search when available, citing retrieved sources and supporting each plotted row. For an attached reference use readable image values; estimate only from a readable scale, disclose estimates and leave illegible observations missing. The active slide or selected chart panel is the only editable existing target. A new destination creates one new slide. Other supplied slides are read-only sources for comparisons or data derivations when measures and units match. Deck context can be partial and includes at most ' + limits.referenceSlides + ' slides. Never fill missing project values by guessing or substituting public numbers.',
    'Local Studio data commands can inspect imported CSV/Excel fields (dataset columns), aggregate (sum Sales by Region), compare, and join (sum Revenue by Region joining on Customer ID). Open-ended requests can receive bounded rows from explicitly referenced uploaded CSV or Excel tables and combine them with verified public data. Large tables may be represented by metadata only. The provider can also use supplied chart and deck context, prompt and conversation. Reference-image generation uses the prompt, conversation and attached image. The provider cannot directly open raw files or run local dataset commands.',
    'Studio-only controls include the full PowerPoint-style freeform shape library, draggable/reorderable marks, detaching individual bars, snapping and alignment, Shift multi-selection, editable legend entries and widths, base counts below columns, scatter trendlines/residuals, histogram bin controls, data summary and two-point comparisons, and file downloads. The Data summary can be downloaded as CSV. Studio exports the deck to PowerPoint or PDF, and offers current-slide PNG and SVG with optional transparency, animated SVG and animated video. The project menu can download an editable Chartform project. Explain relevant Studio controls for these requests. The AI response itself cannot click controls, manipulate freeform selections, or export files.',
  ].join('\n') + '\n';
}
