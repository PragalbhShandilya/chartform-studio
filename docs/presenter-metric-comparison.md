# Read-only same-row metric comparison (pure)
The separate `ChartformPresenterMetricComparison.createSession(owner)` accepts the existing exact Answer owner (`session, attachmentRevision, file, sheet, chartRevision, chart, request`). Request:
```
{
 metricAHeader:'Actual Revenue', metricAColumn:3,
 metricBHeader:'Plan Revenue', metricBColumn:4,
 geographyHeader:'Geography', geography:'US',
 periodHeader:'Year', period:'2026',
 unitHeader:'Unit', unit:'USD', scaleHeader:'Scale', scale:1,
 periodMode:'exact-filter', comparison:'difference',
 baseline:null, comparable:true, complete:true, confirmed:true
}
```
Optional comparison `difference-and-percent` requires literal metric B header as baseline and strictly positive B. Exact decimal A−B and reduced rational percentage; nonterminating display explicitly rounded to six decimal places with exact signed fraction retained.

Two independent unchanged ordinary single-row Answer sessions prove the same exact original native General XLSX/File/SHA/selected sheet and selected physical row: same geo, period, Unit and Scale cell addresses, distinct physically selected metric columns. Both full complete typed-source proofs must agree, same exclusion counts; strict source rules and near-label ambiguity unchanged. The explicitly selected physical Unit/Scale mapping is mandatory; declarative compatibility is not semantic proof. Other-period/geography values are excluded, no join, sum, conversion, inferred aggregation, freshness or source authenticity. Both literal metric labels/ordinals must match catalogue; host profile shortcuts must later additionally resolve both into the same exact reviewed basis group, not inferred.

Attach -> `attached-source`; preview -> `review-required`; exact fresh one-shot confirm `{showTemporary:true}` -> `temporary-presenter-metric-comparison` and `isCurrent`. Approval/source/request/chart must remain live across both independent proofs; no partial result or exposed unrelated values. Result contains exact operand cell evidence, selected physical row, metric header/ordinal, period and excluded counts; no persistence, source edits, upload or provider. This is isolated pure, not a mounted UI or actual host authority.

Own headless real browser test `node tests/presenter-metric-comparison-browser.cjs`: 72 outcomes (15 confirmed,57 held), including real native reordered columns, literal periods, signed/zero fractional operands, named B percent, exact source cell and same-row evidence, wrong mappings, duplicate/source/fault/approval late holds. Existing Answer 51 and period comparison 67 outcomes unchanged.
