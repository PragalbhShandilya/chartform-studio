# Temporary live-presenter metric swap (pure local candidate)

A client requests Profit rather than Revenue during a Chartform slideshow.
The presenter explicitly attaches the exact current local CSV or strict General
values-only XLSX worksheet within the live presentation session. This is
not a global dataset lookup: previously uploaded data may be backed up in
StudioRecovery, but a portable deck or a chart's remembered recipe does not
establish that the original fresh raw workbook is attached or available. A
file that is unavailable must be reselected. Do not auto-match by filename,
load hidden sheets, or infer a metric formula.

The genuine selected File is fingerprinted, and an immutable catalogue
contains source type, selected worksheet, raw SHA, byte size, row count and
eligible *physical* headers with category/metric flags, never unrelated cell
values, paths or filenames. Only a 1–100-row complete rectangular 3–12-column
source is supported; existing strict CSV and General worksheet reader
rules, formula restrictions, exact native numeric limits, and case-sensitive
nonambiguous headers/categories are unchanged. Unknown or formula-derived
Profit is not supported. XLSX text/numeric cell kinds must match selected
roles; CSV metrics must be exact finite numeric strings. Blank, negative zero,
ambiguous keys and unsupported formatted or calculated source fail closed.

The current visible static ordinary one-series category chart must have
complete finite rows, unfiltered stored order, one axis and exact current
measure/basis. The selected source's **current** metric must exactly
reproduce every stored chart value and the same complete category cohort.
The selected *different* physical target metric must already exist in the
same source, with separately confirmed measure and same literal unit, scale
and reporting period. Reordered source rows are matched by exact category
keys; original chart order is retained. No aggregation, arithmetic,
conversion, missing-value inference, source authenticity/freshness claim
or textual interpretation. A line requires complete, contiguous,
explicit calendar cadence via the existing chart advisor.

## Owner API and lifecycle

`createSession(owner)` requires a synchronous owner returning exact keys:

- `session`: stable safe session identifier, e.g. a fresh UUID, never reused.
- `attachmentRevision`: positive monotonic integer advanced for every file
  or sheet change, even changes later restored.
- `file`: exact genuine File; `sheet`: exact selected worksheet name or null
  for CSV.
- `chartRevision`: positive monotonic integer advanced for every physical
  slide navigation/chart/type/order/build/request change, even if restored.
- `chart`: current plain chart descriptor below; `request`: exact mapping and
  declared basis. Both may be null during attachment. No general project
  object or arbitrary setters.

Example chart:
```js
{physicalSlide:2,type:'bar',visible:true,static:true,complete:true,
 singleAxis:true,filtered:false,visualOrder:'stored',
 headers:['Month','Revenue'],rows:[['Jan',10],['Feb',0],['Mar',-5]],
 basis:{measure:'Revenue',unit:'USD',scale:1000000,period:'FY2025'}}
```
Example request:
```js
{category:{columnOrdinal:1,header:'Month'},
 current:{columnOrdinal:2,header:'Revenue'},
 target:{columnOrdinal:3,header:'Profit'},
 currentBasis:{measure:'Revenue',unit:'USD',scale:1000000,period:'FY2025'},
 targetBasis:{measure:'Profit',unit:'USD',scale:1000000,period:'FY2025'},
 cadence:null,confirmed:true}
```

Call `attach()` to obtain an exact `attached-source` catalogue. Only this
session's actual catalogue can authorize `preview(catalogue)`; it returns an
unchecked `review-required` receipt with selected target rows, physical source
record/column evidence, coverage, literal basis and a narrow renderer draft
(title, axes, subtitle, type, headers, rows, neutral source note). Confirm
`confirm(receipt,{showTemporary:true})` once; it reopens exact selected source,
checks full retained current chart evidence and produces a
`temporary-presenter-preview` result. It is **not** permission to apply to
Studio, save, export, revise a PowerPoint or transmit to a model/provider.
A stale or held result has no draft. `retire()` invalidates an outstanding review
on navigation/request change but leaves the attachment available for another
explicitly eligible slide. `close()` removes all session authority. The caller
must advance revisions for transient changes, maintain exact object references
through an asynchronous operation and retire on dismissal; a stateless file
reader cannot detect changes restored without any owner revision.

Integration must add a separate presentation-only override keyed by session
and current physical slide, never mutate editor project, history, saved
recovery, source or deck. Reset override/pending review when moving slide,
dismissing/closing or explicitly restoring; keep the local attachment only
within the live show. No persistence or copy/export uses the override.
Existing source-derived axes, legends, old measure text, annotations, overlays
or unsupported styles must not silently reuse old values. Use appropriate
neutral exact labels and preserve only proven compatible visual properties.
Review new displayed values before showing, support instant restore, and
keep input UI out of the audience view when possible. No universal latency,
separate-screen privacy, microphone or AI claim.

Run `node tests/presenter-metric-swap-browser.cjs` for genuine browser CSV
and General XLSX fixtures; signed/zero/reordered output, physical mapping,
horizontal and calendar line, missing/current mismatch/units/scope/format
refusals, stale session and approval withdrawal during actual crypto. No
external requests, source/chart mutation or application state write.

## Mounted local presenter (candidate, not released)

Open the existing temporary chart command panel in an eligible current
slide, then **Attach local data for metric changes**. Use a genuine explicit
CSV file or choose the exact visible General XLSX worksheet. Select physical
category/current/target columns and confirm the same literal currency or
count unit, stored scale and period. The current chart's printed numeric
axis must match the declared unit/scale. A source file is retained only in
memory for the active slideshow; no previous upload or filename is
automatically reattached.

Type **Remake this Revenue chart by Profit** to resolve exact unique literal
current/target metric names (case-insensitive match to existing physical
headers). The command does not infer Profit, infer basis, change a metric
without a source, or guess fuzzy labels. If necessary finish the visible
mapping controls. Review the selected target rows and exact physical source
record/column evidence, then choose **Show in presentation**. The selected
source is freshly verified against the original/current chart first. The
local command panel hides after the temporary view is shown. No independent
audience/private-screen guarantee is made.

Existing type-only commands can operate on the temporary metric view. This
does not change the original slide or master. Reset, navigation, explicit
source switch, stale file or current chart, and presentation end discard
temporary view/approval. Source attachment may remain during slide
navigation; new slides require fresh mapping. Close or route exit removes
it. All source controls and temporary renders remain out of recovery,
projects, export and provider traffic. Ordinary native PPTX export is
verified to retain the original chart values and type.

The future independent Q&A controller can use the same explicit selected
File/worksheet through a private, one-time `bindQuestionSource(controller)`
closure; `sourceStatus()` exposes safe selected/catalog metadata only.
The raw File accessor is not a general global API. A source for which the
metric catalogue is held (for example, repeated category keys) remains
selected for a separate strict Q&A proof; it grants no metric swap authority.
The lifecycle notifies the bound controller on source changes, review
retirement, panel-only hide, and complete close. This candidate does not
include Q&A or voice itself.

Run `node tests/presenter-metric-swap-ui-browser.cjs` for actual 320px CSV
and 1440px General XLSX presenter cases with signed/zero/reordered values,
user-selected target preview, explicit Show, type change compatibility,
privacy/source/approval holds, native cancellation and late invalidation,
original native export and zero mounted recovery writes.
