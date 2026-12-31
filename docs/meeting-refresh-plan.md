# One meeting review for the cover, chart and callout

An analyst receives a new workbook and three instructions. The cover names the reporting period. A chart contains the numbers. A separate text slide repeats one number. The planner checks whether the three instructions agree with each other, the selected files and the original slide content. It produces an unchecked review or a single hold. It never produces a PowerPoint file.

## Why another planner

The first recommendation in [the quarterly council](quarterly-product-council.md) is a single review against one original. The existing native batch in `pptx-meeting-batch.js` accepts two or three ordinary chart slides. It rejects a chart-free cover even when the title inspector accepts that cover. In `pptx-revise-ui.js`, `manualOnly()` hides note suggestions for standalone titles and paragraphs. The workbook/notes comparison checks explicit numeric suggestions. The fixed source-callout adapter already handles a mapped chart and body. None of those paths interpret these three uploaded instructions together. This module does not replace their checks or extend their write permissions.

## Example

```text
Slide 1: Change title from "FY2025 results" to "FY2026 results".
Slide 2: Refresh "Revenue" from sheet "Monthly" by "Month" in USD millions for FY2026.
Slide 3: Update the "Mar" callout using slide 2 (FY2025 to FY2026).
```

With chart values Jan 20, Feb 8, Mar 5, and worksheet rows Mar 0, Jan 20, Feb 11, the plan includes the title, February 8 → 11, March 5 → 0 and the corresponding body change from “Revenue — Mar: 5 USD millions (FY2025)” to “Revenue — Mar: 0 USD millions (FY2026)”. The March source is B2 and the embedded chart target is B4. January remains in the coverage record.

The three lines can appear in any order. Blank lines and single leading bullet markers are allowed. The exact case, punctuation and complete wording are required. No headings, inherited context, implicit slide numbers, extra instructions, PDF, DOCX or free-form interpretation. Missing or contradictory lines hold the entire review. Notes cannot supply numeric replacements.

## Offline interface

Use Node with the repository test DOM adapter for synthetic verification. The owner must provide the current three immutable native File objects, a stable project ID and a monotonic selection revision. Build the scope independently from confirmed controls. Do not copy it from untrusted note text.

```js
const {createReviewer} = require('../pptx-meeting-refresh-plan.js');
const scope = JSON.stringify({
  project:'sample', revision:3, titleSlide:1, chartSlide:2, bodySlide:3,
  sheet:'Monthly', metric:'Revenue', key:'Month',
  chartUnit:'USD millions', sourceUnit:'USD millions',
  oldPeriod:'FY2025', chartPeriod:'FY2026', sourcePeriod:'FY2026', confirmed:true
});
let current = {deck, workbook, notes, scope};
const reviewer = createReviewer(() => current);
const plan = await reviewer.preview();
if (plan.status === 'review-required') {
  const renewed = await reviewer.recheck(plan);
  // Only the fresh result may be shown. It still grants no approval.
}
reviewer.cancel();
```

The synchronous owner must increment revision on every relevant change, including switching away and back, undo or draft changes. Cancel on dismissal. Each new preview or recheck retires the previous result. A recheck requires the original frozen result in the same session, reopens all files and compares the rebuilt witness. The witness covers all three byte digests, basis, physical shape, frame, series, formula, selected worksheet and cell mappings, exact line evidence, changes and unchanged rows. Hashes do not authenticate an author. A caller replaying a historical owner state or failing to advance revision cannot be detected by a stateless file inspection.

## Checking the units printed on the chart

The planner reads the selected physical chart title, both axis titles and every supported text box on that slide, including the subtitle and source note. It joins text runs within a single static paragraph. The review records those labels and their classifications in `source.labels`, covered by the witness. A missing axis title is allowed. Generic captions such as “Value”, “Revenue by period” and “Monthly revenue” add no unit evidence.

An explicit unit must match the confirmed currency and scale together. For example, “Revenue (USD millions)” can accompany a USD millions declaration. “USD units”, “EUR millions”, “Percent”, “$m” and “USD” alone all hold the entire review. The accepted caption grammar is deliberately small and English only. Unrecognised wording can hold a valid deck. Linked titles, ambiguous text and unsupported numeric label formats also hold. This check never supplies a missing declaration, converts values or interprets artwork, master slides or other slides as unit evidence.

## Boundaries

- One PPTX up to 8 MiB, one XLSX up to 2 MiB and one UTF-8 TXT or MD excerpt up to 6,000 characters. All processing stays local. Do not send audit contents to telemetry or a provider.
- Three distinct visible physical slide numbers within the first 30. A unique chart-free title with a leading FY year and plain text suffix, one ordinary supported single-series chart, and a separate unique simple native body. The exact old callout must match the chart. Its category must change. The cover replacement can only advance the same period.
- The selected General worksheet has exactly the declared key and metric columns in that order. Every chart key must match once, at most 200 rows. The source and series names must agree exactly. The bounded key and monetary metric vocabulary is in `capture`. No formula source cells, scale conversion, percentages or arbitrary cross-table joins. Currency, scale and period are independent human declarations. Matching declarations cannot prove the business meaning of a number.
- The review uses native physical inspection and source preview only. There is no write, export, provider or approval route. A future integration needs fresh independent approvals, per-target native write verification, atomic output and rendered slide checks. No guarantee of layout fit, unchanged commentary accuracy or general Office compatibility.

Run `node tests/meeting-refresh-plan.cjs` from the checkout root. The fixture builds editable synthetic PPTX, XLSX and meeting files in memory, using the existing exporter correction only on its own generated chart workbook. No browser or credentials are required.

## Dedicated mounted local review

Project → Review cover, chart & callout meeting plan opens a new isolated
tab. Choose all three physical slides and one current General worksheet,
the literal category/metric headings, declared currency and scale, and
old/new period. Upload one local TXT/MD excerpt or paste the complete
three-line text. The review does not stage, apply or download anything;
it shows the exact title substitution, workbook-mapped numeric changes,
unchanged rows, source-linked callout and local SHA/evidence details.
Actual identical-file cancellation keeps the dialog open but retires
the complete review. Silent replacement, selection/notes/basis changes,
route change, cancel and late work clear any previously shown result.

A recheck of unchanged pasted text retains the exact ephemeral File
from the current receipt. Editing the text retires that File and review.
The browser owner creates a private plain state and a canonical JSON
scope only from actual controls. JavaScript in a browser has no Node
`util.types.isProxy` detector; the module retains the existing Node
proxy check in Node. Browser inputs originate only from that mounted
owner and native File controls; no provider or public request API.

`node tests/meeting-refresh-plan.cjs` retains all original Node tests.
`node tests/meeting-refresh-plan-browser.cjs` executes the same 105
real fixture refusal and accepted cases in Chromium's genuine DOM,
WebCrypto and File implementation. Optional independent acceptance
packet via `CHARTFORM_MEETING_INDEPENDENT_DIR` and
`CHARTFORM_MEETING_NODE_REFERENCE` runs the separate independent 64
refusal suite and compares the entire positive and held proofs for
the same frozen raw bytes against the accepted Node reference.
`node tests/meeting-refresh-plan-ui-browser.cjs` runs actual 320/1440
mounted flows, including all eight prior explicit contradictory printed
chart labels, matching zero callout and unchanged row, file/paste
recheck, late/cancel/route and ordinary recovery behavior. No modal-local
data or recovery writes, provider requests or downloads are allowed.
