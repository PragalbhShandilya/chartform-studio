# Stable-key chart refresh (local engine)

`SourceRefresh.preview(project, sourceTable, options)` produces a read-only plan without applying data or making network requests. `SourceRefresh.apply(project, plan)` returns a fresh patch after rechecking that the current chart still matches the exact preview snapshot. The caller can hand the patch to Studio's existing undoable `update(patch)` once.

## Contract

- Source table: `{headers, rows, columnMeta: { [sourceHeader]: {unit, period} }}`. Metrics must be typed finite numbers or explicit nulls; parse data through the existing CSV/Excel importer first. Metadata may explicitly be null if not specified. A caller must confirm each chart binding's unit and reporting period; incompatible source metadata is rejected, not converted.
- Options: `{chartKey, sourceKey, metrics: [{chart, source, unit, period}], missing: 'reject'|'retain'|'blank', added: 'reject'|'append'|'ignore'}`. Both policies default to rejecting unexpected categories pending a user decision. Key/header names refer to exact, unique columns. The chart key is its category column; keys must be unique nonblank text. Case, whitespace and Unicode normalization near-collisions are errors, not invisible joins.
- Existing chart category order remains unchanged despite incoming source reorder. Missing keys can retain original data or blank selected metrics; there is no implicit drop. Append adds new categories in incoming order with unselected metrics blank, and the 500-chart-row cap is enforced. All existing row- and series-bound style/marker/animation settings remain attached.
- `summary`, `diff`, and `warnings` are provided for before/after review. `diff` includes changed rows, missing rows, appended or ignored rows; `changedCells` counts edits to existing cells, not appended cells.
- Changed observations clear prior row-level publication claims and query-audit counts because the refreshed rows are not verified against those old sources. Earlier links/retrieval timestamp remain historical references, with the edited-source status and warning; unchanged data keeps all original evidence. Per-row survey bases are cleared for changed/new categories because their denominators are unverified.
- The function does not fetch URLs, rerun aggregate queries, prove source validity, refresh a linked external workbook automatically, support compound keys, or silently advance periods. It does not change chart titles, axis labels, units, colours or existing presentation semantics.

## Integration proposal

After existing upload parsing, show a “Refresh chart data” action in the data panel: select the source table (local file, no automatic downloading), its key column, target chart category column, metric pairs, and explicitly confirm units/period. Compute the plan against current state; present changes, unmatched/new rows, policy controls and provenance warnings. Keep the pending source/plan private and local. Apply only after confirmation, by calling `SourceRefresh.apply(state, plan)` followed by `update(patch)` if `plan.changed`; reject stale previews and existing pending spreadsheet edits. Cancel does not modify chart state. The patch explicitly supplies row-dependent fields that `update()` otherwise resets. Register the module in the browser entry point and test script during integration; do not auto-fetch or alter brand/data UI from this module.

Run standalone regression with `node tests/source-refresh.cjs`.
