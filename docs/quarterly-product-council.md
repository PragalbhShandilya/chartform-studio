# Chartform product council

## Quarterly reporting as the first end-to-end workflow

These recommendations use ten professional perspectives. They are design proposals based on a synthetic report test. They have yet to be validated in customer interviews. The order reflects the impact on an analyst who needs to deliver an accurate, editable deck on deadline.

### 1. Reporting lead — one review for workbook changes and meeting notes

The seven-slide test required an intermediate export and re-upload. Let the analyst attach a deck, a workbook and notes in one review. Compile independent changes against the same original and show conflicts side by side. Start every change unchecked. Produce one copy only after fresh approval.

**Test**

Import the Northline deck, select both series on slide 2 and submit the two notes for slides 3 and 4. Produce the same five changed package parts in one download. If a note conflicts with Excel, require a choice before staging.

### 2. AI engineer — answers grounded in the open report

Let the model interpret the question and ask local calculation tools for the answer. Keep a short record of the metric, period, scope and source behind each answer. Discard that context when the slide or input changes. A question must never become an edit by accident.

**Test**

Ask which month had the lowest sales, then “And the highest?” and “How far apart were they?” Verify the numbers, ties and missing observations from the source. Change slides and confirm that an ambiguous follow-up cannot reuse a stale result. All three questions have initial coverage in this branch. Explicit slide-change invalidation still needs testing.

### 3. Data engineer — match this quarter’s workbook to the last one

Detect renamed tabs, unit changes, new categories and reordered columns before applying a saved recipe. Distinguish an actual zero from missing data. Show the exact sheet, cell and original value for every proposed change.

**Test**

Reorder Q1–Q3, rename the transactions column, change USD millions to billions and duplicate a key. Reordering should work automatically. The changed unit and ambiguous matches must block export until resolved.

### 4. Editorial analyst — check every claim after a refresh

Find slide titles, callouts and notes that make quantitative claims. Recalculate what is verifiable and flag unsupported explanations. Offer replacement copy with the source figures alongside it.

**Test**

Change August renewals from 79 to 95 with September at 88. Flag “Renewals rose each month in Q3” and propose a factual correction. Preserve unrelated commentary.

### 5. Product designer — a visual before-and-after review

Show the prior and proposed slides at identical scale, with linked selection between an edit and its chart mark. Let the reviewer navigate only changed slides, then inspect untouched slides if needed.

**Test**

In the seven-slide example, navigate directly between slides 2, 3 and 4. Compare both axes at a glance. Keyboard selection must bring each change into view without covering the chart.

### 6. PowerPoint engineer — native export compatibility report

Inspect chart relationships, formula references, editable text, nesting, hidden slides and timing. Tell users what will remain editable and where the original must be retained. Add a desktop PowerPoint verification run for releases.

**Test**

Open the exported deck without a repair prompt, use Edit Data in Excel on a disposable copy, update a value, reopen it and verify both the chart and underlying table. Play the grouped animation and confirm the hidden slide is skipped.

### 7. Visualization designer — layout checks before export

Measure text and label bounds at the intended slide ratio. Detect small content caused by a portrait canvas on a landscape slide, collisions with the legend and missing units. Preview corrections without silently changing an imported style.

**Test**

Compare the same title and grouped panels on portrait and landscape canvases. Flag unused space on the mismatched canvas, keep deliberate portrait designs available and preserve group alignment.

### 8. Security engineer — provable source boundaries

Show the precise records leaving the device before a model request. Keep eligible calculations local, strip unrelated files and revoke consent when scope changes. Document the data used without storing the source contents in diagnostics.

**Test**

Attach forecast.xlsx and unrelated.xlsx. Request only the forecast. Inspect the request and any retry for a unique sentinel from the unrelated file. Both must be clean.

### 9. Collaboration engineer — protect manual work during AI edits

Compare each proposed property with its value when the request began. Merge independent edits and show conflicts only for overlapping changes. Give each reviewer a clear undo history.

**Test**

Have two editors change the title and the bar color simultaneously. Apply both. Then change the same title while AI is working and require an explicit decision before replacement.

### 10. Performance engineer — keep large reviews responsive

Move sheet parsing and package inspection off the main thread. Cache results by immutable file identity and discard stale work immediately. Measure increasingly large reports on the same hardware.

**Test**

Repeat the 5-slide, 1,000-row workload with cancellation, file reselection and a fresh preview. Record time to first interaction, peak memory and input delay. Compare exact output parts on every run.

## Release order

First ship the combined review and source-bound analysis. Next add workbook matching, narrative checks and visual comparison. Keep export fidelity, confidentiality and performance as release gates throughout. Expand collaborative approval once the single-user transaction is reliable.
