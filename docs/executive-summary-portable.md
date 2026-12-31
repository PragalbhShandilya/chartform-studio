# Portable executive summary core (local prototype)

The existing executive-summary review independently proves two exact neutral
facts against retained grouped/wide chart records. The portable wrapper adds
explicit one-shot authorization and content-addressed persistence without
retaining numeric results or narrative sentences.

* `await reviewCreation(slides, scope, facts, current)` reuses the existing
  exact review. Supply the same ordinary physical slide wrappers and synchronous
  current-owner predicate. It holds duplicate selected project content or a
  duplicate existing comparisonChartId. The returned receipt is ephemeral.
* `confirmCreation(receipt, {approved:true})` consumes that exact live receipt
  once. It returns declarative config only. Nothing writes to the deck; a
  separate integration must perform the approved atomic append.
* `await resolve(slides, config, current)` revalidates config shape and digest,
  exact SHA-256 of canonical portable JSON project content at each original
  physical index, uniqueness across all visible/hidden slides and the existing
  comparisonChartId if any; then reruns the original summary review against a
  private snapshot. Any held result has no numeric or narrative fields.
  Consumers must await completion against the current deck before rendering,
  and must clear old output on every graph/route/config change. Append at a new
  final position only; insertion ahead of selected sources changes their index.

Source identity is canonical JSON content, not object provenance. An exact
replacement with the same content at the same index and without a preexisting
ID is equivalent. Canonical content includes all ordinary project fields
(including visual settings, so even appearance changes conservatively hold).
Existing comparisonChartId is checked if present; this wrapper neither creates
IDs nor changes source projects. Unsupported malformed JSON, hidden sources,
ambiguous IDs/content, moved/edited/deleted sources, changed declarations,
precision holds and stale owner scopes must show only NEEDS REVIEW. The config
digest detects inconsistent edits, not intentional coordinated re-signing;
this is not a signature, authentication of original source bytes, or claim of
malicious document tamper resistance. Only ordinary portable JSON is supported.

## Native local integration

The review dialog may authorize adding a read-only native summary at the very
end, using the guarded local additive transaction and dedicated immediate
Undo. Current Studio and native presenter views resolve synchronously against
the full live deck on each draw; review and creation never persist numerical
sentences. Generic SVG/thumbnail renders intentionally display only a preview
placeholder, not cached claims. Source edits, moved/deleted/duplicate sources
or malformed bindings display NEEDS REVIEW. Native speaker rehearsal uses the
current full local deck for resolution, including unselected sources, not
persisted or clipped data. Browser print suppresses the live numeric layer.
PowerPoint, PDF, metric workbook, image/HTML/video and image copying for the
summary are held; selected normal slides remain exportable. Portable JSON
save, reopen and working-session reload are supported; startup resolves only after deferred source-review modules have loaded. Live sharing and direct AI edits of the summary
are held. A long exact narrative that cannot fit the fixed landscape layout
is refused rather than clipped. No provider calls.

The synchronous SHA-256 implementation is checked against Node and WebCrypto,
including standard vectors, UTF-8 and padding boundaries. Duplicate content
ignores the existing comparisonChartId field when testing uniqueness; the
full exact content hash and any pre-existing stable ID are both validated.
