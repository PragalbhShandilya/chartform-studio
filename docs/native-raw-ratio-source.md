# Exact native PowerPoint copy from a verified same-unit raw-ratio worksheet

Pure local prototype; not mounted in the application. Separate ratio
reprojection lane uses existing exact worksheet verification and does not issue
a new-chart creation receipt or native revision authorization. Existing
linear calculation, raw ratio creation, local CSV and legacy native revision
contracts remain distinct.

## Target and declaration

One exact ordinary visible clustered column chart on an original PPTX slide,
one native series, complete ordered physical categories and source-verified
finite current values. Require the actual visible value axis literal
"Raw ratio", the exact supported single-run chart/slide title and native
series ID/name/workbook formula. The metric name must explicitly identify a
ratio, the title/metric/axes/subtitle/footnote cannot say percent, percentage,
per cent, or contain percent/per-mille symbols. Hold ambiguous/circular/
horizontal/line/dual-axis/hidden/alias/unsupported chart scopes; no guessing.
Require explicit chartUnit = ratio, chartScale = 1, intended period, same
operand unit and scale. These declarations do not authenticate external
source truth or chronological freshness. No automatic percent conversion.

The existing native preview/importer and strict full-series General physical
cell/visibility/exclusive part proof are run before and after. Additionally
inspect the target chart XML for all numeric format codes (plain General/raw
decimal only), percent flags, display scaling, extension or hidden details.
This includes numeric data-label formats, which are not assumed safe just
because the axis format is General. Existing display precision is not altered.
The raw worksheet must be the same-unit-ratio-v1 General XLSX profile; exact
complete A/D mapping, same numerator/denominator declared unit and scale and
period, D = raw ratio at scale 1. Use fresh native workbook-byte proof and
private D-only text projection with separately labeled projection SHA, not an
uploaded CSV. Never put operand headers, values, formula strings, files or
paths into the review/output package.

## API

ChartformNativeRawRatioSource.review(originalFile,sourceFile,canonicalRaw,
binding,ownerCurrent) accepts exact binding keys:
identity, seriesId, seriesName, formula, chartTitle, chartUnit, chartScale,
chartPeriod, operandUnit, operandScale, confirmBasis.

A reviewed proposal is one-shot, bound to both file identities, exact target
identity, all declared basis and owner-current callback. Only changed rows
appear unchecked, with physical D-cell addresses and before/after values.
No-op held. Revise(receipt,{approved:true,approveUnchangedText:true,
selectedIds:allChangedIDs,current:ownerCurrent}) recomputes both proofs,
checks every approval freshly, stages via existing native source engine,
and returns a new copy only after selected-only revised package proof.
Stale, late changes, partial/duplicate/replayed approvals or mismatched
target/basis/source/format return held with no file.

The native Revision engine rewrites only the selected chart XML and embedded
workbook, only one worksheet inside the workbook. Exact unchanged outer and
inner bytes are independently checked by that engine. Recheck native cache,
worksheet and original geometry/style/text; verify exact lexical hashes for
unchanged target cells and changed cells, with the original presentation
and source untouched. No output source B/C or original worksheet formula
objects, no arbitrary title/body text changes, no provider calls.

Actual browser-DOM synthetic tests: signed/zero/fractional copy, same-unit EUR
scaled operands -> raw ratio, all-zero raw ratios with only two changed D
values, exact cache/workbook and untouched package, no-op/hidden/alias/mismatch/
percent formatting (axis/cache/label/workbook), explicit format/scaling/basis/
scope refusals, stale/replayed/partial/late approval. Original file bytes and
workspace unchanged. Pure only; any mounted UI/action requires separate
acceptance and independent actual testing.

## Local mounted route

Project → **Refresh native PPTX from raw ratio Excel** opens a separate
isolated Studio tab. Choose the original PPTX and visible native column
chart with a single ratio series and explicit **Raw ratio** value axis.
The exact chart title and metric are displayed; supply the local General
worksheet, exact A/B/C headings (D follows the exact original series name),
shared operand unit/scale, intended period, and confirm the declaration.
The independently verified changed D cells and unchanged text and whole
copy approvals are initially unchecked. Only after all are explicitly
approved is the separate revised PPTX available for download.

Both file selections, original chart selection, and every declaration or
approval change retire pending review/copy authority. Same-file picker
cancellation invalidates the review without dismissing the dialog; true
Escape closes it. This route does not modify the opener, source or original
file, Studio project, or saved history. It is distinct from existing
calculated Excel, ratio creation/recurrence and native CSV workflows.

Mounted synthetic browser test at 320 and 1440px: exact native raw numeric
cache and worksheet, selected-only archive changes, one intended download,
no-op/invalid source and unsupported target holds, partial approvals,
same-file cancellation on both inputs, late review/copy withdrawal and
route/close, injected writer failure, exact source/original and workspace
preservation. No provider requests. This is local candidate evidence, not
deployment or real source-authentication claims.
