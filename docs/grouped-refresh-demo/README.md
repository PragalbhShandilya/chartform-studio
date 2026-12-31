# Native Studio demo: refresh one grouped report

A separate 90-second synthetic demonstration, not customer data or traction. Never open, replace or edit the YC pitch master. Use a new **local** Studio report and keep the two CSV files on the device. The example represents two snapshots of the same Jan–Mar reporting cohort; the latest snapshot removes one previously observed pair. No external data or AI provider is needed.

## Prepare (before the presentation)

1. Open Studio at [#studio](https://pragalbhshandilya.github.io/chartform-studio/#studio) in a separate browser context from the pitch (an isolated local browser session or profile, not merely another tab sharing local project storage).
2. In Data editor, select **Grouped chart from CSV** and choose `forecast-before.csv`. Map **Month** to Category, **Scenario** to Series and **Revenue** to Numeric value. Choose Grouped columns.
3. Set Unit to `USD millions`, Reporting period to `Snapshot A`, and row grain to `One additive transaction`. Confirm additivity. Review, approve all values and coverage, then **Add grouped slide**. Leave the generated title and source text intact. Keep this slide selected.

## Present (about 90 seconds)

1. In Data editor select **Refresh grouped chart** and choose `forecast-after.csv`. Explicitly remap the reordered fields: Month (column 3), Scenario (column 2), Revenue (column 1). Retype the same unit and row grain, enter `Snapshot B` for both new periods, and confirm the fixed cohort, fresh declarations and accurate title.
2. Select **Review grouped refresh** with the default hold-if-missing policy. Show the hold: March Actual had −5, but its pair is absent in the new file. Explain that the product will not silently carry forward an old value.
3. For this fictional data only, select **Allow explicit reviewed clear to blank** and review again. Show the before/after values, distinct observed/blank-only/absent coverage and the old/new local source fingerprints. Approve the identified cleared value and the whole review; select **Refresh this chart**.
4. Show the same editable chart in its original category/series order; optionally choose Present to show the native result. Return to Studio and use the ordinary chart Undo to restore the previous values and source audit (Redo restores the reviewed update). The pitch master remains unchanged.

## Expected evidence

| Month | Actual before | Plan before | Actual after | Plan after |
| --- | ---: | ---: | ---: | ---: |
| Jan | 120 | 110 | 130 | 110 |
| Feb | 0 | blank only | 0 | 0 |
| Mar | -5 | absent | absent | 5 |

Jan Actual before = 100 + 20. Both zeroes in the new February row are observed, not missing. The old March Actual becomes absent and is cleared to null only with explicit approval; the old March Plan was absent. The review retains Jan/Feb/Mar and Actual/Plan order even though the new first-seen order differs. Four values change, one previously observed pair disappears. This demo does not establish independent source truth, a live connection, automatic refresh, multi-slide refresh, or general PowerPoint fidelity.

The two source files are synthetic and intended for demonstration only.
