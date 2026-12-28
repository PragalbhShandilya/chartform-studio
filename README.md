# Chartform Studio

[Learn Chartform by changing one chart](LEARN.md) · Follow a cell edit through the code, try a design change and test the result.

Chartform Studio is a browser-based editor for making, annotating, animating, and exporting charts.

[Open the live studio](https://pragalbhshandilya.github.io/chartform-studio/) - link

Start from the intro page or open the [studio directly](https://pragalbhshandilya.github.io/chartform-studio/#studio). The studio keeps the chart between the data tools and Inspector on desktop. Chat opens in an overlay. Valid spreadsheet edits preview live, and Apply saves them to the project.

## What you can do

- Browse 48 editable [chart templates](https://pragalbhshandilya.github.io/chartform-studio/#templates).
- Inspect values with the pointer or arrow keys. Tab into data marks; arrows explore, Alt+arrows edit or reorder, and Shift increases numeric edits to ten units. Shift-drag line charts to compare points.
- Set series and individual point colors in the Inspector’s Format section.

- Create a chart from a supported prompt, CSV file or URL, or supported World Bank indicator.
- Edit chart data and appearance, save reusable styles, and compare a revision with a pinned reference.
- Trace points from an uploaded image to reconstruct an editable chart.
- Add draggable annotations and shapes, edit their line styles in floating menus, and animate individual bars or series.
- Export PNG, SVG, animated SVG, HTML with a data table, CSV, or an editable Chartform project.

## Work with larger datasets

In Studio, choose **Datasets** in the left dock, then add CSV, XLSX, or XLS files with Select files. Chartform reads files in the browser and stores uploaded file bytes locally for refresh recovery in that tab. Use the file’s three-dot menu → Create chart to choose a source, group, calculation and chart type; select all tables explicitly to pool or compare them. The 25 MB file, 250,000 row per table, and 4 million total cell limits apply to this workflow. Export the resulting chart project to retain its data after closing the tab.

Chat supports commands such as `sum Sales by Region`, `compare sum Sales by Region`, and `sum Revenue by Region joining on Customer ID`. Ask `dataset columns` to see the loaded fields. Use `start from template Reservoir levels over time` to open a gallery template with editable sample data. The chart assistant uses rule-based commands and Chat keeps the latest 150 messages in browser storage. Refreshing restores the working chart, annotations, animation settings, conversation, unapplied spreadsheet cells, workspace controls and uploaded files. Returning Home or Templates starts a fresh chart. Use Save project to keep a browser-local snapshot, then Open project to load it. Saving an existing name retains the latest save and four earlier saves; expand Previous saves to restore one. Apply or discard pending data edits before saving or opening a project. Saved styles use browser storage. Export a project file to keep a portable copy. Data requests require a network connection. CSV URLs must allow browser access from the studio.

## Run locally

The browser editor uses JavaScript, HTML and CSS. Python 3.9+ runs the local HTTP server, asset versioning, hosting builds and offline data analysis. Node.js 24+ runs the shared AI engine through a server-only bridge. No Python or npm packages need to be installed.

```sh
node --run dev
node --run check
node --run version-assets
```

You can also start the preview directly with `python3 scripts/serve.py`. Open [localhost:4173](http://localhost:4173). Tests include an isolated local HTTP server, so the environment must permit loopback connections.

For offline CSV analysis:

```sh
python3 scripts/analyze_data.py --input data.csv --format csv --output report.json
```

Reports distinguish valid numbers, missing values and invalid cells. Decimal totals are serialized as strings to preserve precision. Use `--numeric-columns Revenue Cost` to select measures explicitly. Exported Chartform project JSON is supported with `--format project`.

See [INSTRUCTIONS.md](INSTRUCTIONS.md) for the source map and [PYTHON_MIGRATION.md](PYTHON_MIGRATION.md) for the architecture decisions.

## Deploy updates

GitHub Pages serves the root of the `main` branch. Update the site files on `main` and let Pages finish deploying. The live URL stays the same.

[GitHub Pages settings](https://github.com/PragalbhShandilya/chartform-studio/settings/pages)

## Chartform AI

The dedicated `#ai` page keeps conversation and chart preview side by side. Existing sample-data and rule-based edits work without credentials. Open-ended generation uses the server-only `POST /api/chart` route in the Python preview server, forwarded to the shared Node AI engine, with structured JSON responses, shape validation, request limits, and `store:false`. Set credentials only through secure setup; `.env.local` is ignored. GitHub Pages cannot run this server route. The protected workspace is deployed at https://chartform-studio.shandilya-pragalbh.chatgpt.site/ and requires an invited account. The public Pages navigation links there for open-ended AI. `python3 scripts/build_host.py` produces the JavaScript Worker required by that hosting service; it does not upload Python source for runtime execution. Live generation and follow-up editing have been verified using illustrative regional values; automated boundary tests use a mock provider. The server key is held as a hosting secret.

Open-ended AI receives up to 24 recent messages plus a chronological extract of older user and assistant messages. The extract retains the first substantive user message and fits other recent excerpts within a 12,000-byte budget, with up to 2,000 characters per older user message and 500 per older assistant message. Recent messages have an 18,000-character combined budget. Later corrections take precedence, and older details can age out. Extracts carry across reloads and when reopening a saved recent chat in the same browser.

Save browser projects explicitly from the Studio header; use JSON export for a portable project file.

Chartform AI can research public figures with web search and ask for missing scope before generating a chart. Published sources appear beside the chart and remain with saved projects. The UI marks data edited after retrieval. Exact values and units should be checked against the linked primary sources.

## Editable infographics

Infographic documents combine native text, calculated metrics, linked chart panels, financial flows, timelines, images, word clouds and shapes. Twenty-two infographic templates are available in Templates. Move blocks with their handles, resize from a corner, Shift-select blocks for shared formatting, or right-click for properties. Chart panels open the existing chart editor and return their data, formatting and annotations to the document. Working documents and an in-progress panel edit recover after refresh.

Word clouds take words from the category column and positive weights from a selected numeric series. Drag words independently; right-click to edit text, weight, size, colour and angle. Changes to labels and weights update the shared table. Reset word layout restores automatic packing. Up to 100 positive-weight rows are considered, highest weights first; very small panels may fit fewer words. Zero, negative and missing weights are excluded. Manual font sizes and rotation prioritise author control and may overlap neighbouring words.

Motion supports document blocks, individual words and bars/lines within chart panels, with order, effect, timing and click-triggered playback. PNG/SVG support transparent backgrounds; editable JSON preserves document blocks, embedded photos and word styling. HTML exports keep cross-panel selection and metric updates.

AI can compose an infographic from supplied data or verified public sources and recreate a reference image as editable text, charts and blocks. This uses structured generation instructions and validation, not model fine-tuning. Photos remain image assets. Extracted or illegible numbers require review; no exact image-tracing guarantee is made. Panels currently share one table, with a per-panel series selector; different independent tables on one canvas are not yet supported.

Design research used public [App Economy Insights income-statement examples](https://www.linkedin.com/posts/app-economy-insights_apples-income-statement-for-beginners-activity-7052284882886033408-siEL), [financial storytelling discussions](https://www.linkedin.com/posts/brentdykes_datastorytelling-finance-datavisualization-activity-7095779820025905152-B6fN), [public Sankey examples](https://www.sankeyart.com/sankeys/public/) and [Our World in Data chart schema](https://docs.owid.io/projects/grapher/schema-reference/). Reusable patterns include earnings flows, revenue mix, scorecards, timelines, annotated comparisons and headline metrics. Template figures are illustrative; real financial flows require consistent periods and reconciled source amounts.

Metric cards support one-column aggregation, rowwise differences/addition, ratios of totals and percentages of totals. Two-column calculations use complete row pairs. Missing endpoints keep last/change/growth unavailable instead of silently substituting an earlier value. A zero total denominator is unavailable, not zero percent. AI binds calculations by exact header names and checks explicit named formula captions against operand direction. The Totals and ratios layout provides four linked metrics and two charts; applying it to current data uses the actual first two numeric header names. Multi-step nested formulas remain outside this calculation editor.

### Mixed uploaded and public data

Open-ended AI requests can reference up to six uploaded CSV/Excel tables and combine them with retrieved public sources. Complete tables with at most 500 rows and 32 columns are sent within a shared 90 KB dataset budget and 155 KB overall request budget. Oversized tables are metadata-only; the AI must ask for an extract rather than treat a preview as complete. Files are sent only when the prompt references uploaded files, datasets or a table name. Public web searches must use public research terms, not private values or file names. Mixed outputs preserve uploaded-file references and retrieved row-level public sources. These checks validate provenance and input completeness; live arithmetic should still be verified for complex analysis.

Mixed uploaded-data requests can use OpenAI’s hosted Python Code Interpreter to join tables, calculate derived series and cross-check figures. This is an AI-controlled calculation tool; the browser editor and deployed request handler stay JavaScript. Standard provider tool charges apply.

### Revise a deck from meeting notes

Open **[the meeting demo](https://pragalbhshandilya.github.io/chartform-studio/?demo=meeting#studio)** or choose **Review → Meeting demo** to try two editable synthetic slides and their preloaded meeting notes in a separate tab. Select the proposed changes, apply, undo, and export to PowerPoint without an AI request. The demo library is tab-local; download the project or PPTX to keep it.

**PowerPoint export fidelity and metric audit:** The export dialog distinguishes native charts with embedded data workbooks from drawing-only visuals and static calculated text. Formula-backed metric cards export their exact visible value as editable text, not as an Excel-linked object. Select **Metric audit workbook (.xlsx)** to download a separate workbook with the original Chartform expressions, verified displayed values, referenced input cells, complete-row coverage and source provenance. Common bounded formulas receive guarded Excel recalculation formulas with cached Studio values. Unsupported translations remain visibly audit-only; the original formula and inputs are retained. The workbook is independent of PowerPoint: editing it does not automatically update the slide. Supported native chart labels retain value/category/series and pie percentage modes; 100% stacked charts keep raw inputs and a percentage axis, but native share labels are omitted with a warning (use PDF for exact share labels).

**Revise original PowerPoint without rebuilding the deck:** In Studio choose **Project → Revise original PPTX** or [open the isolated local editor](https://pragalbhshandilya.github.io/chartform-studio/?revise=pptx#studio). Select a file and a supported slide, then edit a simple title, selected numeric values of a supported native chart, or a short single unbulleted paragraph in an explicit native body placeholder on a chart-free slide. Review exact before/after changes, then download a separately named revised copy. Not every stock content placeholder is supported. You may also stage exact meeting directives, e.g. `Slide 1: Title: "Updated outlook"` or `Slide 1: Series "Revenue", Category "Q1", Value: 20`. Every nonblank line must identify the selected slide; one title or series per revision. Unresolved, duplicate, mixed-scope and ambiguous directives are refused; stage, edit if needed, review, and download separately. This local deterministic mapping is not AI transcript interpretation. For a short, clearly scoped excerpt on a single-chart slide, choose Title or one series, then open **Suggest edits from short notes**. Direct phrases such as “Set Jan to 7.” or “Rename the title to "Q4 outlook".” can become unchecked, evidence-backed before/after suggestions. Unrecognized nonempty lines block later suggestions; trim the excerpt to a clear scope. Choose suggestions explicitly and acknowledge unresolved/unselected items before staging to the existing manual review. This is a bounded local parser, not AI transcript interpretation or automatic editing. Unsupported slides stay in the document. On a multi-chart slide, explicitly select one verified native chart using its original position, chart title and frame ID, then make a manual chart-title or numeric-series edit. Unsupported or indistinguishable chart frames are held unchanged. Structured meeting directives and local short-note suggestions remain single-chart only. See [native chart frame selection](docs/native-pptx-frame-selection.md). The ordinary one-chart importer is unchanged. This is a bounded local revision workflow, not an arbitrary deck editor. **Developer helper:** `pptx-revise.js` is a local prototype for an explicit single title edit or selected existing finite series values on a supported native column/bar/line chart slide. Preview uses a SHA-256 package identity plus exact slide, chart frame, chart and workbook parts. Revisions return a new PPTX Blob, never overwrite the source, and verify all other uncompressed package entries and inner workbook parts byte-for-byte. The prototype rejects ambiguous titles, stale identities, shared chart/workbook relationships, linked or formula-bearing workbooks, unsafe archives, invalid axes and unavailable/blank input edits. Values must fit Excel’s 15 significant digits and this editor’s nonzero normal range (approximately 2.23 × 10⁻³⁰⁸ through 10¹⁰⁰ in magnitude), or zero. Values that would silently underflow, round through subnormal precision or exceed that range are refused. Re-inspection verifies target chart cache and workbook data agree; unsupported siblings, hidden slides, media and masters remain untouched. This is not arbitrary editable PowerPoint reconstruction or a native PowerPoint playback guarantee. Run `node tests/pptx-revise.cjs` (Node 22+ and Python 3 stdlib) for synthetic in-memory title and value revisions, unchanged package checks and rejection tests. Prototype API: `preview(file, slideNumber)` yields `identity`, `title`, `series`, and coverage; `revise(file, {identity, change:{kind:"title", target:preview.title, value:"New title"}}, {JSZip})` returns a new verified Blob and changed-part report. A `seriesValues` change uses the previewed `seriesId`, `seriesName`, `formula` and explicit `edits:[{rowIndex,expected,value}]`. Callers must present the proposal and obtain selection before revision.

**Import existing PowerPoint charts:** In Studio choose **Project → Import PowerPoint** or [open the isolated importer](https://pragalbhshandilya.github.io/chartform-studio/?import=pptx#studio). The isolated import tab reads a PPTX locally (25 MB / 30 slides max), previews each slide and its entire verified embedded workbook data, and asks you to select and confirm supported slides. V1 supports a single native editable clustered column, bar or standard line chart per slide with simple headings and an optional source footnote. It retains category/series data and available workbook headers, explicit titles/axis units, source text, supported series/point colours, limits and legend position. Workbook/cache mismatches, formulas, linked workbooks, unsafe archives, unsupported chart types and complex objects are not imported. Fonts, master layouts, animations and unsupported objects are not copied; the design is rebuilt in Studio, and omitted slides are listed explicitly. Original files and open projects are untouched. Download the newly imported Chartform JSON or PowerPoint to keep your edits. Imported data is a values-only snapshot; it is not linked back to the original workbook. No AI requests are required. Contributors can run `node tests/pptx-import-browser.mjs` with Node 22+ and Chrome (`CHROME_BIN` overrides its path) to reproduce the synthetic round-trip and rejection tests.

Open your editable Chartform project in Studio, choose **Review → Meeting revisions**, then paste a transcript or upload a TXT, MD or DOCX note. Use `Slide 2: Move legend to bottom` or `All slides: Replace "FY25" with "FY26"` to scope instructions. A blank line or unnumbered heading ends the previous slide group; specify a new slide before continuing. Review the final before/after proposals, select individual edits (or a whole slide), then apply. AI proposals start unselected. The dialog retains an undo for the batch until the deck changes; individual slide Undo remains available. This workflow preserves the existing data, formula bindings, assets and locked objects rather than regenerating slides. Unmapped, ambiguous and unsupported instructions remain visible. The optional **Interpret remaining notes with AI** button can map an unassigned transcript using slide titles/panel labels and then propose supported changes for up to six targeted slides in one batch. It sends the scoped slide text/appearance and notes without table rows or web research to the configured provider. Ambiguous notes remain visible; verify AI mappings before applying. The public GitHub Pages Studio supports explicit local directives without AI. The optional AI interpretation requires a configured hosted AI workspace; it is not available in the public static Studio. **Review → Meeting revisions** operates on editable Chartform projects only. To edit a supported native PowerPoint chart or supported simple title/body text directly in an existing PPTX, use **Project → Revise original PPTX** above instead; it creates a separate local copy without rebuilding the presentation. To bring supported PowerPoint chart data into a new editable Chartform project, use **Project → Import PowerPoint**; that is a separate reconstruction workflow.
