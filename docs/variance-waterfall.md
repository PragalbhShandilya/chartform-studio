# Category change bridge — editable waterfall draft (pure prototype)

Separate from the read-only Category change bridge. This module is not mounted
in the product. It does not add/edit slides, write a project, request a model,
or activate a provider. A future UI must capture a fresh exact physical source
scope and explicitly review then approve creation; previous read-only review
receipts cannot authorize creation. Preserve the input chart and append only
one reviewed slide under the existing atomic transaction.

## Contract
- Fresh exact static, complete, visible two-series bar/horizontal snapshot.
  Explicit exact baseline/current headers, same declared measure/unit/scale,
  distinct declared periods, user-declared additive/exclusive/exhaustive
  partition. Declaration is not independently verified source truth, causality
  or chronological order.
- The separate title declaration and one-shot approval are both required.
  Each proof recomputes the existing verified exact bridge and performs exact
  scope/owner/representation validation; stale scope, replaced refs or approval
  during digest hold. No previous read-only approval is reused.
- Output ordinary editable Chartform waterfall: explicit opening value in
  waterfallOpening, one signed delta row per physical stored category,
  waterfallTotal:true creates the closing mark. No duplicated opening/closing
  data row. A zero row remains visible. This is not a linked source chart.
- Two to seven categories, category labels at most 15 UTF-16 code units (no
  generic opening/closing/recorded total collisions), bounded title/measure/
  header/period/partition labels. All opening, delta, prefix and closing values
  must fit existing finite native numeric cell contract, <=1e12 magnitude,
  <=8 fractional decimal places and exact <=12 significant digits. Exact
  rational equality against canonical Number decimal strings is independently
  checked, including the renderer's sequential Number += and to-from. A
  mathematically exact .1+.2 that drifts in the actual running renderer is held;
  no approximate workaround or reordering. Nonzero marks below 0.5% of the
  span hold conservatively because of the renderer's minimum step height.
  Axis/text formatting and responsive scale remain visual presentation, not
  additional numeric precision authority.
- Persist only historical marker containing declared basis, reviewed scope
  chart identity/revision, ordinal range and resulting chart digest.
  No original source metadata, baseline/current category-level values, raw
  evidence, prior narrative, independent external source authentication or
  refresh authority. Opening and deltas are chart data; closing is generated,
  not stored redundantly. verifyRetained only checks matching internal
  content and declared basis, not source authenticity or continued source
  equality. Future UI must immediately retire marker/verified label on data,
  title, axis, unit, period, opening, closing, order or incompatible scope
  edits. Undo may restore historical content, never fresh source proof.

## API
review(sourceSnapshot, basis, {title,confirmed:true}, owner)
returns a creation-review receipt or held.
confirm(sourceSnapshot,basis,titleDeclaration,receipt,{approved:true,current:owner})
returns a confirmed editable chart draft or held. It never applies.
isCurrent(receipt) detects whether the creation review is still bound.
verifyRetained(project,owner) checks the retained chart's internal digest
only. Ordinary project includes type=waterfall instead of draft chartType.

Native Chartform presenter/editor can render this ordinary waterfall;
the actual existing native PowerPoint export classifier returns drawing-only.
Do not claim native editable PPTX waterfall support. If future export is
offered, explicitly disclose drawing-only or hold it, and independently verify
the actual export. No output fidelity or mounted Add/Undo claim yet.

## Local tests
node tests/variance-waterfall.cjs exercises exact signed/zero/fractional
creation, strict floating renderer drift/precision/geometry/labels holds,
one-shot approval, stale references/scope/late digest, historical digest
and chart edits. node tests/variance-waterfall-render.cjs independently
passes four actual draft shapes into existing real detached SVG renderer
and existing PowerPoint export-review classification. It asserts original
state/history/storage unchanged, exact marks/geometry and no external requests.
UI integration, portable save/reopen in mounted app, actual native in-app
presenter, and transaction Add/Undo remain separate future gates.

## Mounted integration follow-up

Separate Review/Finder command "Create change waterfall" is now wired into
the existing opaque exact graph transaction, not the read-only bridge.
It captures the real selected ordinary chart internally, accepts no arbitrary
caller source, reviews and approves the new title and exact declaration,
then inserts one editable waterfall after the source slide. Native original
chart and unrelated siblings remain unchanged. Dedicated Undo restores the
pre-add deck/history/recovery; no dedicated Redo is claimed. Ordinary edits
retire the relevant historical marker and source-note assertion. Normal
edit Undo/Redo can restore/remove historical retained content only.

The mounted tests check actual editor and presenter opening/step/closing
marks, selected drawing-only PPTX archive (no native chart XML or embedded
workbook), portable save/reopen/tamper and explicit marker status, delayed
review/approval withdrawal, scope changes, close/reopen, exact original
recovery and post-install/persistence fault rollback. Existing read-only
bridge remains available for wider or precision/range-held cases.
