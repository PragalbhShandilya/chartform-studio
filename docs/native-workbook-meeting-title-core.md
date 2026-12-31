# One local workbook and one literal meeting-title change

This isolated pure prototype combines two existing authoritative native
PowerPoint workflows in one original-copy result. It does not add UI,
change the existing workbook or meeting routes, or enable any provider.
It supports exactly one ordinary visible native one-series column chart
and a different visible chart-free native title placeholder. The analyst
explicitly selects one bounded values-only General XLSX, one exact
source category column, one exact metric heading matching the native
series name, and matching declared units and reporting periods.
Reordered source rows are mapped only by exact complete unique keys;
no conversion, fuzzy labels, formulas, unsupported number formats or
missing/extra categories.

The meeting input is exactly one clean literal numbered title line,
for example `Slide 2: Title: "Cost & outlook — FY2027"`. Its SHA-256
covers the exact supplied UTF-8 text. General prose, trailing/extra
lines, relative instructions, numeric note overrides, competing
instructions, ambiguous scopes and unsupported titles are refused.
The literal title is user-directed wording, not a verified factual
claim or an AI interpretation. No title/body/source inference.

`ChartformNativeWorkbookMeetingTitle.review(originalFile, sourceFile,
noteText, input, owner)` yields a held result or a one-use read-only
receipt. `input` has exactly `chart:{identity,selection,mapping,
declarationsConfirmed:true}` and `title:{identity}`. Obtain the exact
ordinary chart identity and series from `PptxRevision.preview`, the
chart-free title identity from `PptxRevision.previewSlideTitle`,
and current source selection from `PptxNativeWorkbook.inspect`.
The mapping uses the established nine string fields: seriesId,
seriesName, formula, sourceKey, sourceMetric, chartUnit, sourceUnit,
chartPeriod, sourcePeriod. The original native cache/workbook values
must independently pass the entire existing exclusive General native
series proof (including unchanged rows). Every changed workbook cell
and the exact title line start unchecked. Source cell evidence uses
physical A1 coordinates. Original/source SHA, exact notes SHA, the
internal source projection digest and separate native old-part digests
are bound to the review. Files, source rows and unrelated note prose
are never written or sent.

`revise(receipt,{approved:true,approveUnchangedText:true,
selectedIds,current:owner},{JSZip})` consumes the live receipt once.
All exact selected changed cells plus the literal title must be
approved; no partial output. Re-read exact original/source and
recompute both plans and note literal before staging. Run the existing
strict General workbook stage and native chart revision on the same
immutable original as the separate existing meeting-local stage and
chart-free native title revision. Both picks are independent and
must be distinct physical slides; no shared/aliased parts. There
must be one changed chart cell and one changed title.

The final local archive uses exactly three disjoint replacements from
those independent verified copies: selected chart XML, selected
embedded workbook and the separate title-only slide XML. One exact
inner worksheet changes. All other expanded outer/inner members
must be byte-identical, and final chart cache, embedded workbook,
complete series and native title are re-inspected. A second engine
failure, stale input, source/target change, approval change, replay,
invalid title, late owner withdrawal, scope overlap or no-op in either
target returns no file. Neither independent temporary copy is returned.
The type of the returned final file is native PPTX; no desktop rendering
or fit guarantee. Source and original Files remain untouched.

The included browser test creates synthetic native chart, real
chart-free title, image/artwork/hidden and chart siblings, plus local
strict General synthetic workbook. It inspects actual resulting ZIP,
raw numeric chart cache and embedded worksheet, exact title lexical
span replacement, every unrelated regular member, zero and signed
fractional cases, all changed and one changed/unchanged rows and
failure/late cases at the actual independent copy boundary.

## Dedicated native UI

Project → Refresh chart + meeting title opens an isolated local-only
tab. Select one ordinary chart slide and a separate chart-free title,
one General worksheet and exact category/metric columns, common
declared unit/period, and one explicit numbered title note. Paste
the note or load a local TXT/MD excerpt into the editable text box.
The note SHA covers the exact displayed excerpt, not the original
note file bytes; files with extra text or line endings must be edited
to a single complete instruction before review. No note file data is
persisted or sent externally. All changed workbook cells and the
title begin unchecked, and both the unchanged-other-text and whole
copy approvals are explicit.

Actual mounted 320/1440 tests cover local identical-file cancellation
for original, workbook and note, literal note edit, disconnected late
cell/title approval withdrawal after actual native copy creation,
ordinary Studio title recovery, exact atomic output, unsupported and
no-op refusal, late preview, second native engine failure, double-click
one download and Escape/route retirement. The shared recovery-event
classifier uses the exact independently verified composed-path helper
from 22ee84c2: intentional review input that removes its own checkbox
during event bubbling remains excluded from generic recovery writes.
This is not a global recovery disable; normal Studio title edits still
persist. Later integration must preserve one equivalent shared helper.
