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
- No new user interface is provided by this module: typed declarations are available in project JSON and the engine contract. Studio formula authoring UI still edits existing untyped formula field. No automatic units or period inference, multi-dataset mixing, unit conversion, or new AI calls. Future UI should have an explicit column metadata editor and preview validation, and disable percentage format when dimensions do not match.

Run `node tests/metric-formulas.cjs` for deterministic regression and rendering/export fixtures.
