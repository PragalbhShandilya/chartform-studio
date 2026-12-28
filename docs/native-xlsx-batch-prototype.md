# Local native XLSX batch refresh (developer prototype)

The pure core is not a live Excel connection, hosted AI, background scheduler, or
automatic file-writing path. This prototype composes the existing strict native XLSX
mapping verifier and atomic original PowerPoint revision engine.

**Scope.** One explicitly selected local values-only XLSX, two or three
distinct visible ordinary native chart slides from one unchanged PPTX. Each
target independently binds its current slide/chart/workbook identity, selected
visible worksheet identity, exact source category/metric columns, one series
and its formula, and matching current chart/source units and periods. The
existing 25 MB / 30-slide presentation and 48 MiB expanded batch limits, 2 MiB
/ 8 MiB expanded XLSX, 10 sheets, 500 rows and 32 columns still apply. Embedded
target chart/workbook parts must be independent. Circular, hidden, explicit
multi-chart, shared/ambiguous parts, missing/extra/duplicate categories,
formula-bearing or unsupported selected worksheets, invalid numeric data,
unknown units/periods, and stale identities are held. Units/periods are declared
by the caller, not independently inferred. Sources are read-only; the same
worksheet or source cell can be deliberately selected for two distinct targets
but never transfers approval. Nonselected sheet cell content is not parsed or
returned; the entire source package is hashed.

**API.** Load after the existing import, revision, source, workbook and batch
modules in a trusted local page, or require in a Node environment with those
engines' existing DOM/ZIP dependencies. The core module is
`pptx-native-xlsx-batch.js`.

1. Independently discover ordinary chart identities with
   `PptxRevision.preview(original, slideNumber)` and source sheet identity with
   `PptxNativeWorkbook.inspect(source)`; the caller must explicitly choose
   each identity and mapping. Form an array of two or three targets:

   ```js
   {
     identity: selectedPlan.identity,
     selection: selectedVerifiedSheet,
     mapping: {
       seriesId, seriesName, formula,
       sourceKey, sourceMetric,
       chartUnit, sourceUnit, chartPeriod, sourcePeriod
     }
   }
   ```

2. `preview(original, source, targets)` returns a frozen, deterministic
   proposal with both complete SHA-256 identities, scoped worksheet metadata,
   selected mapping and evidence, old/new changed values, and globally distinct
   `slide-N:row-M` IDs. All start unchecked. This prototype requires at least
   one actual proposed value change on each target; a no-op target must not be
   silently removed. No source filename, path, file bytes or unselected
   worksheet values appear in the returned proposal. OOXML internal part
   identities are retained for exact verification.
3. `stageSelection(original, source, targets, proposal, selectedIds)`
   requires explicit selection of every candidate across all targets. There
   is no partial batch or acknowledge-unselected mode in this prototype.
   It snapshots both inputs again, recomputes and compares the complete
   proposal, and returns the frozen staged review. Show all targets and
   changed values before final approval.
4. `reviseBatch(original, source, targets, proposal, staged, {approveBatch: true, JSZip})`
   requires a separate, explicit final approval of the current review. It
   snapshots and re-verifies both complete inputs and every mapping, proposal,
   selection and staged draft. The existing native batch engine independently
   dry-runs all targets and verifies the exact union of changed parts and
   every untouched part before returning a single revised Blob. Failure
   returns no output. No persistence, write, upload or reuse of approvals;
   in a future UI, file/selection/review changes must invalidate staging and
   late asynchronous output.

The original PPTX and chosen XLSX are always unchanged. A fresh month's file,
unit/period declaration, selection or mapping requires a fresh preview and
explicit approval. This is not automatic updating, a live Excel connection,
general slide reconstruction, or an Office playback guarantee.

**Synthetic browser verification:** Run
`node tests/pptx-native-xlsx-batch-browser.cjs` (or
`npm run check:native-xlsx-batch-browser`). The test creates real native-chart
PPTX and values-only XLSX packages inside a headless local browser, with no
network/API. It verifies 2- and 3-target exact charts and embedded worksheet
parts, all untouched parts, same-source explicit independent approval, input
SHA-256, fresh source declarations, failure on shared embedded workbook
relationships and mismatched later target. No fixture downloads or user data.

## Isolated UI candidate

The local Project menu entry **Refresh multiple PPTX slides** opens
`?revise=xlsx-batch#studio` in a separate tab. It does not change the existing
Revise original PPTX manual, notes, and single-source/recipe workflows.

Choose the original presentation and one current values-only XLSX. For each
of two or three targets, independently select an eligible slide, native series,
visible worksheet, text category column, numeric metric column and current
matching unit/period declarations. Preview all matches, approve each proposed
cell, stage the complete batch, and separately check the final approval before
downloading. Changing either file, any target, mapping, declaration or
selection invalidates pending review; late results after these changes or
closing the dialog are discarded. No background updates, saved source paths,
provider calls, automatic mappings, automatic staging or approvals.

Run `npm run check:native-xlsx-batch-ui-browser` for the synthetic actual browser
workflow across desktop and narrow viewports, including atomic native output,
all approval gates, stale preview/download and isolated Project menu entry.
This candidate is not a claim of physical Office app verification.
