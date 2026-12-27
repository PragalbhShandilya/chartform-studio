# Stable-key chart refresh (local engine)

`SourceRefresh.preview(project, sourceTable, options)` produces a read-only plan without applying data or making network requests. `SourceRefresh.apply(project, plan)` returns a fresh patch after rechecking that the current chart still matches the exact preview snapshot. The caller can hand the patch to Studio's existing undoable `update(patch)` once.

## Contract

- Source table: `{headers, rows, columnMeta: { [sourceHeader]: {unit, period} }}`. Metrics must be typed finite numbers or explicit nulls; parse data through the existing CSV/Excel importer first. Metadata may explicitly be null if not specified. A caller must confirm each chart binding's unit and reporting period; incompatible source metadata is rejected, not converted.
- Options: `{chartKey, sourceKey, metrics: [{chart, source, unit, period}], missing: 'reject'|'retain'|'blank', added: 'reject'|'append'|'ignore'}`. Both policies default to rejecting unexpected categories pending a user decision. Key/header names refer to exact, unique columns. The chart key is its category column; keys must be unique nonblank text. Case, whitespace and Unicode normalization near-collisions are errors, not invisible joins.
- Existing chart category order remains unchanged despite incoming source reorder. Missing keys can retain original data or blank selected metrics; there is no implicit drop. Append adds new categories in incoming order with unselected metrics blank, and the 500-chart-row cap is enforced. All existing row- and series-bound style/marker/animation settings remain attached.
- `summary`, `diff`, and `warnings` are provided for before/after review. `diff` includes changed rows, missing rows, appended or ignored rows; `changedCells` counts edits to existing cells, not appended cells.
- Changed observations clear prior row-level publication claims and query-audit counts because the refreshed rows are not verified against those old sources. Earlier links/retrieval timestamp remain historical references, with the edited-source status and warning; unchanged data keeps all original evidence. Per-row survey bases are cleared for changed/new categories because their denominators are unverified.
- The function does not fetch URLs, rerun aggregate queries, prove source validity, refresh a linked external workbook automatically, support compound keys, or silently advance periods. It does not change chart titles, axis labels, units, colours or existing presentation semantics.

## Studio workflow

Upload a CSV or Excel file in **Datasets**, then use **Data editor → Refresh from dataset**. Choose the local source table and its key column, select only the metrics to refresh, and separately enter units and periods for the existing chart and incoming source. Blank metadata explicitly means unspecified. Review missing/new-key policies, preview changes, then confirm matching metadata and apply. Case/whitespace ambiguity, duplicate keys, missing required mappings, unsupported numeric formats, or mismatched units/periods stop the refresh. A changed source, chart, form or pending spreadsheet draft invalidates a preview; close and reopen or re-preview as instructed. Cancel never changes the chart. One undo restores the existing chart and its source metadata. This uses the local dataset worker only and requests every source row (up to 500, no silent truncation). Source filenames are not added to exported chart credits automatically. For larger source tables, prepare a filtered local table first.

The renderer and native export are unchanged: a browser regression verifies both mixed-axis rendering and an editable PowerPoint chart with its embedded workbook after refresh. No online source or AI provider request is made.

Run standalone regression with `node tests/source-refresh.cjs`.

Optional real browser workflow: `PLAYWRIGHT_MODULE=/path/to/playwright CHROME_EXECUTABLE=/path/to/chrome node tests/source-refresh-browser.cjs`. Requires an already installed Chromium and Playwright; it uses isolated sessions, synthetic files, loopback static server only, and discards the temporary exported PPTX. Desktop and mobile-width browser layouts are covered.

## Refresh an independent infographic panel

When a chart panel already has an independent local table (for example, an imported or copied chart), select it in **Layout → Selected block** and choose **Refresh panel from dataset**. It uses the same local table picker, explicit matching key and metric/unit/period declarations, missing/new row policy, preview and confirmation. Existing local categories stay in the same order and new rows are appended only by choice. The slide's shared data, source credits, sibling panels and chart style remain unchanged. Existing local point colours and series styling are retained, and changed row bases are blanked until verified. The full local chart editor does not claim the host sheet's source evidence.

This is deliberately restricted to existing independent categorical chart panels, not shared worksheet panels, specialized numeric-X/scatter/bubble/OHLC/distribution schemas, or custom diverging profiles. It is not automatic external workbook integration or a new table conversion feature. Confirm metric units/periods on each refresh; no source filename is automatically added to the published chart. Blank selected metrics remain blank, zero is zero. Local panel marks do not cross-filter the shared table. Optional real-browser test: `PLAYWRIGHT_MODULE=/path/to/playwright CHROME_EXECUTABLE=/path/to/chrome node tests/panel-refresh-browser.cjs`.
