# Outbound-context preview (not loaded or deployed)

This isolated prototype targets the browser request shape in 608d64a.
The security resolver must establish scope independently; this module only
describes what an exact prepared request body contains.

## Contract

- Pass the exact JSON string used for the browser fetch, including the final
  streaming flag and any report/deck/image fields. Resolve explicit source
  selection before constructing that string. The caller must attest
  resolution: 'resolved' only after validated scope resolution succeeds.
  Unknown/conflicting scope is a review state, never an empty manifest.
- prepare(body, {resolution:'resolved'}) returns a frozen manifest of safe
  categories and counts. Selected file and worksheet display names are the
  only source labels extracted; no prompts, headers, cells, title contents,
  previous-message text, report contents, image content, or digest in the
  manifest. The digest is stored in a private WeakMap, no persistent storage.
  A dataset with no rows is described as no rows, not claimed to be a
  metadata-only instruction; omissions are limited to actual browser body,
  not downstream provider handling.
- render(composer, manifest) places a compact, keyboard accessible disclosure
  just before the existing form. No new send controls or outbound actions.
  Explicitly labeled prototype. Native details, keyboard scrollable payload
  summary region, responsive one-row collapsed state.
- Immediately before dispatch or reviewing a changed draft, call
  checkFresh(manifest, exactBody). A changed body or unknown manifest returns
  review required; only dispatch the same body that was reviewed. If changed,
  rebuild and re-review. This module never calls fetch or enforces consent.
  The UI's visible disclosure is not a security boundary.
- For multi-request deck generation, retries or relay transforms, use each
  exact final body, not the initial prompt plan. Only claim provider scope
  if server-side payload forwarding is audited; browser manifest cannot
  attest provider-retention policies or downstream context transformations.
  Keep the prototype label until real gate integration.

Run pure tests without browser: node tests/ai-context-preview.cjs.
Separate local hidden browser QA injected this component into the actual
AI and Studio screens at 1440×900, 768×1024, 390×844, 320×640 and 400×300.
It verified Enter/Space disclosure, keyboard access to scrollable details,
stale-state focus, plain-text selected labels (including markup-shaped name),
zero composer height change, no horizontal page overflow and hit-testable
Send. No API requests, user data or public-site changes.

Design references: W3C APG Disclosure pattern, WCAG 2.2 focus and reflow,
and ICO layered just-in-time privacy information guidance. This is not a
claim of legal or complete WCAG compliance.
