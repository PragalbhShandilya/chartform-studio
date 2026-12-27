# Explicit unit-aware metric formulas

Existing Chartform formulas already support nested arithmetic, aggregates and named columns. The optional `formulaUnits` property on an infographic metric block activates conservative dimensional checking without altering existing untyped formulas:

```json
{"kind":"metric","operation":"formula","formula":"100 * SUM([Revenue] - [Cost] - [Opex]) / SUM([Revenue])","metricFormat":"percent","completeRows":true,"formulaUnits":[{"column":"Revenue","unit":"₹ crore","period":"FY26"},{"column":"Cost","unit":"₹ crore","period":"FY26"},{"column":"Opex","unit":"₹ crore","period":"FY26"}]}
```

- Every referenced numeric column needs an explicit exact-name declaration. `unit: ""` means intentionally dimensionless; `period: ""` means intentionally period-independent. Nonblank reporting periods must match. Nothing is guessed from header text.
- Addition and subtraction require identical dimensions. Multiplication/division compose or cancel opaque unit labels, with the resulting dimensions available in the formula evaluation. ₹ lakh and ₹ crore are **not** automatically scaled. Percent-labeled metric cards require dimensionless results or explicit percent units. Percent formatting is presentation only; the expression must use its own explicit scale (e.g. multiply by 100).
- Existing complete-row filtering and null/zero/negative semantics remain; explicit typed formulas reject invalid intermediate row arithmetic (such as division by zero), preventing partial cohort arithmetic from looking valid. Untyped formulas retain existing results and include invalid intermediate row counts in metric notes.
- Typed declarations survive project normalization and saved JSON; invalid metadata remains invalid rather than silently becoming unchecked. Metric rendering, selected-row display, and standalone HTML use the same evaluator.
- Existing imported panels with a separate local table keep their own overall metric; their marks do not trigger shared-table filtering, and shared filtering does not overwrite them. Local metric notes use their own rows, not the host table. Independent panel authoring and local-to-local filtering remain outside this change.
- In Studio choose **Layout → Selected block → Formula → Units and periods**. The dialog lists exact referenced columns from the selected card’s own data table; enter and explicitly confirm units and periods, including intentional blanks, and inspect the calculation preview. Apply updates one card and its formula in one undoable action. Incompatible declarations prevent applying; a zero denominator remains visibly unavailable rather than becoming zero. Closing discards metadata edits. To return to legacy untyped behavior, explicitly confirm and choose **Use without validation**. No automatic unit or period inference, data conversion, cross-dataset merge or new AI call occurs.

Run `node tests/metric-formulas.cjs` for deterministic regression and rendering/export fixtures.

Optional real-browser authoring regression: `PLAYWRIGHT_MODULE=/path/to/playwright CHROME_EXECUTABLE=/path/to/chrome node tests/formula-units-browser.cjs`. Uses local synthetic fixtures, desktop/mobile viewports, real project download/reopen and native PPTX export; removes its temporary downloads.
