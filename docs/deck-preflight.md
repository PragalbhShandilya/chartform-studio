# Deck preflight engine

This module is deliberately **read-only** and is not a validation of source figures or an export guarantee. It performs no I/O, DOM changes, paid AI, copying of chart data/source URLs into findings, or automatic edits.

## Using it in Studio

In **Review → Deck preflight**, choose PowerPoint or PDF, check the warning and advisory counts, and use a finding to navigate to its slide (selecting a specific block or overlay when the ID still matches). Check again after editing. This workflow does not apply, discard, save or otherwise change the project. Navigation is blocked while spreadsheet, formula or chart-panel edits remain. Meeting review state is unknown in this independent dialog; use the Meeting revisions panel for unresolved notes.

## Integration

The app loads `deck-preflight.js` and `deck-preflight-ui.js` via both public and hosted asset routing, with cache-busting and regression checks. The browser API is:

```js
const report = ChartformDeckPreflight.inspect(
  ChartformDeck.getSlides(),
  {
    target: 'pptx',
    overlayBounds: (item, project) => overlayPlacementBox(item, project),
    hasDataDraft: hasWorkingDataDraft()
  }
);
```

The wrappers contain a project, width, height and hidden status. Studio passes identical wrappers without rendering SVGs, avoiding unnecessary work. Native chart capabilities are a documented baseline of the existing exporter. The caller can pass a current `nativeChartTypes` array after exporter changes. Pass `target:'pdf'` to omit PPTX-only warnings. If the open meeting-review dialog supplies a **currently staged** plan, use `reviewPlan: plan`. An omitted plan is unknown, not a promise that no proposed edits remain. Pass explicit null only when the UI has established that there is no staged plan. Pass a deliberate ISO `asOf` date and `maxSourceAgeDays` only if a reporting-specific retrieval-age threshold exists; otherwise chronological staleness is not guessed.

The result includes issue `id`, `code`, `severity` (warning/info), `slideIndex` (zero-based or null for a deck-level issue), `slideNumber`, `objectId` (block/overlay ID or logical target), `path`, `hidden`, `message`, `action` and counts when helpful. IDs are stable within the same slide ordering and object identities. Use textContent, not innerHTML; navigate using the existing guarded slide navigation, not by bypassing pending data changes and not by mutating the project. Re-run after edits. Show the summary and limitations, so a zero warning count never reads as proof that a deck is correct.

Recorded source metadata is checked for presence, validity and row-link coverage. The module does not retrieve metadata, verify sources, guess accounting/reporting periods or convert data. Unit recognition is only an informational heuristic, not verification. Off-canvas checks use known slide dimensions and rotated infographic bounds; overlay measurements are optional because text width cannot reliably be inferred from normalized geometry. Existing Review → Layout measures possible overlaps separately. Native chart warnings flag baseline unsupported cases, but actual editable PowerPoint fidelity must be tested.

`node tests/deck-preflight.cjs` tests immutable synthetic multi-slide data, current meeting-demo plan shapes, expected warnings, known-vs-unknown states and browser-global parity; no live provider is invoked. The full regression script includes this test and syntax checks for both modules. An independent headless-browser smoke test opened the actual local Studio meeting-demo route, checked the Review ribbon and issue IDs, switched to PDF, confirmed project equality, verified the dialog at 390px width and navigated to a finding without error.
