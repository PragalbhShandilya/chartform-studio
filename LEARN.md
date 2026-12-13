# Learn Chartform by changing one chart

Start with a question you can answer on screen. If February goes from 15 to 30, why does its bar grow, why might January shrink, and how can Undo bring both back?

## 1. Run your own copy

From the repository directory, run `node --run dev` and open [the local Studio](http://localhost:4173/#studio). Keep that terminal open. Use a second terminal for tests. The chart exercises work without an API key. See the [setup notes](README.md) for the local AI service.

Open the data editor on a column chart. Use two rows and one measure. Here is a simplified view of the JavaScript data behind those cells.

```js
const project = {
  headers: ['Month', 'Sales'],
  rows: [['Jan', 10], ['Feb', 15]]
}
```

- An **object** groups named properties. `project.rows` reads one property.
- An **array** keeps items in order. Counting starts at zero, so `project.rows[1][0]` is February and `project.rows[1][1]` is 15.
- A **series** is one set of measurements. Sales is data column 1 because column 0 holds names. It is also colour series 0 because the palette skips the names. Check which index a function expects before passing it a column.

Try this standalone exercise in your browser console after entering the example object above.

```js
const rows = project.rows.map((row, index) =>
  index === 1 ? [row[0], 30] : row
)
const next = { ...project, rows }
console.table(next.rows)
console.assert(project.rows[1][1] === 15)
```

`map` visits each row. The conditional creates a new February row and reuses January. The spread copies the outer properties, then the new rows replace the old ones. January still belongs to both versions. Mutating that shared row later would also change history. These console variables are a small exercise independent of your open project.

## 2. Follow the edit through Studio

| Stop | What to inspect |
| --- | --- |
| [`loadSheet`](app.js#L9949) and [`drawSheet`](app.js#L10020) | Compare what is visible in a draft with the last committed project. |
| [`update`](app.js#L1610) | Watch the incoming patch. A replacement table can invalidate category colours and sample bases. |
| [`applyState`](app.js#L1590) | Follow the new snapshot through redraw and recovery. Try Undo and inspect the redo flag. |
| [`render`](app.js#L738) | Find the calls that refresh other views using the same project. |
| [`svg`](app.js#L3049) | Check which snapshot is being drawn. A slide thumbnail and the main canvas can use different ones. |

In the browser debugger, set a breakpoint on the first executable line inside `update`. Change a title in Studio. Inspect `changes`, step over the spread and compare `next.title` with `state.title`. Use the call stack to find the control that initiated the edit. Resume before testing Undo.

**Why January may shrink**. On a zero-based linear axis with 200 drawing units available, a value of 10 takes 100 units when the maximum is 20. Raise the maximum to 40 and the same value takes 50 units. The chart may choose rounded bounds automatically. Inspect the bounds before concluding the data changed. SVG measures vertical positions downward from the top, so a positive bar starts at the baseline minus its height.

## 3. Change a design decision

Open [`chartPointColor`](category-layout.js#L11). The key for February's first series is `1:0`. The optional lookup allows older projects to omit the overrides object. The fallback uses a category slot so a reorder can preserve identity. Trace [`commitCategoryMove`](app.js#L8047) and read the [reorder tests](tests/category-layout.cjs).

**First exercise**. On a temporary branch, change one hex colour in the series palette in [category-layout.js](category-layout.js). Refresh the asset versions using the commands below. Open a chart using that palette without a custom override. Recolour a single bar, drag its category, undo, then export. Check that the custom colour follows the category. If nothing changes, inspect the saved point and series overrides before changing CSS.

For page design, open [index.html](index.html) and find `homeHeading`. HTML gives it a name and structure. [home.css](home.css) determines the box and typography. [`initHomeScrollStory`](app.js#L9777) connects scrolling to the walkthrough. To diagnose clipped lettering, inspect the span and its ancestors for padding, line height and overflow. Test at a narrow width and at desktop width.

## 4. Understand a more complex graphic

Start with [`rankedProfile`](infographics.js#L542) and the final example in [the infographic tests](tests/infographics.cjs). Read the two columns independently. A weekly change of −4 places the bar left of zero. A market cap of 7 supplies the text inside. Changing 7 to 9 should change the label alone. Changing −4 to +4 should flip the bar. A common scale preserves comparisons across signs. Independent scales require a clear disclosure because equal lengths can then mean different amounts.

A block passes through [`normalize`](infographics.js#L80) before [`render`](infographics.js#L608) places it. The parent passes a drawing function into the layout engine. That function is a **callback**. An ordinary embedded chart can call back into the shared SVG renderer with a smaller project. Clearing the child infographic prevents an endless loop. Image crops use source coordinates, while the block rectangle determines placement on the final page. A cropped logo remains an image even when the adjacent bars are editable.

For motion, follow [`chartBuildPlan`](motion-build.js#L10) into [`chartBuildFraction`](motion-build.js#L106). Ask which element appears first, then how far that element has progressed. For slides, [`fitSlide`](deck-export.js#L37) chooses the smaller of the width and height ratios. A 400 × 400 illustration on an 800 × 600 page becomes 600 × 600 with 100 units on either side. Keep the project file for future data edits.

## 5. Trace an AI request

Try “Make February red” on the chart above. Write down three expectations before testing. February is red, January retains its colour, and both numbers remain unchanged.

1. [`assistant`](app.js#L4693) decides how to handle the turn. A local edit may finish without an API request. For hosted work, inspect [`aiRequestPayload`](app.js#L4522).
2. The [hosted worker](hosting/worker.mjs) handles HTTP requests. Local development uses [Python](scripts/serve.py) and a [Node bridge](scripts/ai_bridge.mjs). Both reach [`generateChart`](scripts/chart-ai.mjs#L1375). Keep API keys in server configuration and out of browser files, logs and commits.
3. The [capability list](scripts/chart-capabilities.mjs) tells the model what it can request. The [design guide](scripts/chart-design-guide.mjs) influences layout choices. For reference images, compare [`referenceGeometrySchema`](scripts/chart-ai.mjs#L154) with [`referenceImageLayout`](scripts/chart-ai.mjs#L181). Accepting a field, preserving it and drawing it are separate steps.
4. Inspect [`verifyRequestPlan`](scripts/chart-ai.mjs#L1298) and [`applyPointStyleEdits`](app.js#L4885). Check the resulting project against your three expectations. The [appearance tests](tests/ai-appearance.cjs) are a place to add another example.

Changing instructions affects subsequent requests. It does not retrain model weights. Test with a new conversation as well as a follow-up to catch accidental dependencies on earlier data.

## 6. Follow an uploaded number

[`datasetRequest`](app.js#L3790) sends work to [a background worker](datasets-worker.js). An ID pairs each response with the correct caller. This matters if two files finish in reverse order. Check [`csvRows`](datasets-worker.js#L12) with a quoted company name containing a comma. Check [`normalizeExcelSheet`](datasets-worker.js#L57) if dates appear as large numbers.

For calculations, compare [`compile`](metric-formulas.js#L7) with [`chartPointComparison`](statistics.js#L57). One interprets formulas and the other compares endpoints. A move from 10 to 15 is +5 and +50%. Reversing it is −5 and about −33.33% because the denominator changed. Starting at zero leaves relative growth undefined. Preserve missing values separately from measured zeros.

For an independent Python exercise, save a file named `example.csv` containing the following rows.

```csv
Month,Sales
Jan,10
Feb,15
```

Run `python3 scripts/analyze_data.py --input example.csv --format csv --output report.json`. Read the report beside [the Python calculations](python/chartform_data/__init__.py). Delete February's value and rerun, then replace it with 0. Compare the counts and averages. This command runs separately from the browser worker.

## 7. Check your work before sharing

Edit [metric-formulas.js](metric-formulas.js), [infographics.js](infographics.js) and [studio-recovery.js](studio-recovery.js) directly. The marked copies inside app.js are refreshed by [the asset script](scripts/version_assets.py). It also changes URL suffixes so browsers can fetch the new files.

```sh
node --run version-assets
node tests/infographics.cjs
node --run check
git diff --stat
git diff --check
```

The targeted test is quick feedback. The full suite also covers other features and starts local test servers. The Git commands show the scope and flag whitespace errors. Review the actual diff before committing, especially generated copies. A passing test cannot tell you whether a headline is clipped. Preview the page and open an exported file too.

Use the [repository map](INSTRUCTIONS.md) when you know which feature you want to change. If a line has moved, search for the linked function name.
