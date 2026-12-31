# Quantity × unit-price recurring chart refresh (pure local contract)

This separate proof supports a static ordinary single-series quantity-price
chart with the exact retained `queryAudit.quantityPriceChart` marker,
historical content digest, original editable numeric D rows and simple
display scope. It never treats a generic chart, legacy formula chart, raw
ratio chart, or manual/source-linked chart as compatible.

Both explicit original prior XLSX and explicit fresh XLSX must be native
desktop General quantity-price workbooks. Re-run the existing
quantity-price verifier against both exact raw files, and compare the whole
prior projection (including source SHA-256/size and content marker) with the
current chart. The new file has distinct original bytes and a different
declared intended period. Match every exact old/new heading/role, currency,
quantity count scale 1, price-per-count and result scale, same sheet
selection and complete ordered category cohort. The chart title, category
and metric identity, axes, unit, scale and existing ordinary styling are
unchanged. Both workbooks are immutable. Different raw bytes or periods
alone do not authorize a refresh: at least one exact D value must change.

The existing creation verifier has a separate read-only reprojection method
that returns only a numeric projection, with its own current-file witness
lane and no create receipt. The recurrence authority uses a separate
one-shot reviewed proposal and only changed physical D cells (unchecked at
review), plus matched/changed/unchanged counts. Every changed ID, an explicit
fresh-period acknowledgement and whole refresh approval are mandatory.
Recompute both exact original workbooks and current retained chart at
confirmation; scope or approval withdrawal, replay or a new review retires
the earlier authority. The only authorized patch fields are `rows`,
`subtitle`, `sourceNote`, `queryAudit`. A separate one-shot take checks the
same project object and approval before the consumer may apply. No writes
occur in this pure module, nor is a UI or automatic source refresh enabled.

API:
`ChartformQuantityPriceRefresh.review(project, priorFile, priorRaw, freshFile,
freshRaw, ownerCurrent)`;
`confirm(receipt,{approveRefresh:true,approveFreshPeriod:true,
selectedIds:receipt.candidates.map(c=>c.id),current:ownerCurrent})`;
`take(project,authorizedDraft,ownerCurrent)`.
The raw arguments are canonical explicit existing quantity-price review
requests. No source B/C values, formula text, filenames/paths or raw package
bytes enter the review or patch. Source digest and byte count are historical
metadata, not external truth/freshness. No legacy refresh, summary or native
PowerPoint original-revision compatibility is inferred.

Synthetic browser tests create the existing verified chart from an actual
desktop-format workbook derivative, reproof old/fresh, repeated refresh,
selected numeric native PPTX output, proper immutable project/sibling/style,
coherent forged digest/incorrect raw source, replay and late scope/approval
refusal, and unchanged creation/ratio/legacy gates. Separate actual mounted
UI, downstream transaction and release require later decisions.

## Mounted integration follow-up

The separate Review/Finder command "Refresh verified quantity-price chart"
is discoverable only on a compatible ordinary chart whose current historical
retained digest matches. This is not authentication of the prior source.
Opening the dialog independently checks the retained chart again. It
requires the exact original local XLSX and a distinct fresh local XLSX,
same A/D category/result identities and exact user-entered B/C headers,
recorded unit/scale/row count and explicitly declared new period. The shared
schema acknowledgement covers both sources and the count / currency per
count / total roles. Every changed physical D cell, the new period and the
whole refresh must be explicitly approved; partial selection cannot apply.
Cancel/reselect, changed declaration, stale chart/deck or withdrawn approval
retire the entire review.

A fresh exact original proof and independent new proof precede one authorized
four-field (rows, subtitle, sourceNote, queryAudit) patch through the
existing atomic local refresh transaction. It preserves the same chart,
title, order, styles, unchanged values and sibling slide objects. One ordinary
chart Undo/Redo restores/removes the previous historical snapshot; no
dedicated added-slide Undo is claimed. No source data or filename is retained
beyond the existing selected-D chart and bounded historical marker, no new
legacy calculation/native original-PPTX revision authority, no provider.

Actual mounted mobile/desktop synthetic tests include repeated refresh,
one-cell and all-cell changes, signed/zero/fractional values, exact selected
numeric native PPTX cache/workbook, prior/fresh same-D/no-op, partial and late
approval, picker cancel, route and sibling changes, rollback pre-render,
post-apply and persistence failure, portable marker and tamper, and direct
and focused-result Finder Enter. Existing creation and read-only workflows
remain separate.
