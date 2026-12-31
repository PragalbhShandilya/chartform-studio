# Refresh two grouped charts from one recurring CSV

From the Studio Data editor, open an existing visible grouped CSV chart, then **Refresh two grouped charts**. Choose the second exact slide, not just its title. Both must have been built or previously refreshed by the grouped CSV workflow and retain the same previous source metadata, reporting period, category/series columns and physical cohort records, with different metric columns. Retained metadata is consistency evidence, not authentication of an earlier file.

Choose one new local CSV (up to 1 MiB, 500 source records). Explicitly map the shared category and series columns and both distinct metric columns, reconfirm each chart's previous unit and additive row grain, and enter the same new source/chart reporting period. The charts preserve their own existing category/series order, styles and titles; subtitles and source notes follow the reviewed period. New or removed category/series labels are held, as are unsupported or locked projects, incomplete source declarations and clipped values.

Review both full before/after tables, coverage and new selected raw record ordinals. A zero is observed, a blank metric is missing, and an absent category/series pair is not zero. If previously observed amounts become missing, choose an explicit per-chart clear-to-null review and separately approve it; the default holds the entire refresh. Values-unchanged provenance updates remain visible. Two unchanged targets have no Apply; a mixed true no-op/change is held.

Confirm each complete target and the whole batch. The product rechecks both immutable source reviews and current owning workspace, then installs both chart patches in one local transaction. Other slides, styles and the original CSV remain unchanged. The immediate **Undo grouped refresh** restores the exact previous deck, both chart histories and source audits while the whole post-refresh witness still matches. A later edit, navigation, changed recovery bytes or revised source invalidates the dedicated action. Existing ordinary per-slide history remains available in the current session. Native chart and portable project exports reflect both refreshed data sets, without embedding the raw CSV.

## Explicit v1 limitations

- Exactly the active grouped chart and one other explicitly chosen eligible visible sibling; no arbitrary slides, cross-file batch, scheduled refresh or AI mapping.
- Recurring one-file dual-metric refresh inherits the original strict CSV parser: formula-like prefixes in any nonselected field, including a raw negative sign in the other metric column, hold the batch. Nonnegative numeric values, genuine zero, blank and absent pairs are covered. The signed-value support of the existing one-chart flow is unchanged.
- The complete ordinary local deck and recovery state must fit its bounded graph review. Active per-slide and sibling histories are restored by the immediate in-memory batch Undo, not promised after a reload.

## Regression

Run the existing local pivot and fixed-cohort refresh suites plus `node tests/long-data-pivot-batch.cjs`. The mounted synthetic browser regression is `node tests/long-data-pivot-batch-browser.cjs`; it covers 320px and 1440px, late second confirmation withdrawal, staged installation and post-write rollback, exact Undo and its failure rollback, Chartform project reopen and actual native PPTX chart/embedded worksheet values.
