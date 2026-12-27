# Outbound-context preview and browser dispatch review

The original prototype targeted the browser request shape in 608d64a.
The integrated `ai-context-preview.js` module describes the exact browser request,
requires review for data-bearing requests and dispatches only approved bytes.
Scope resolution remains an independent prerequisite. No claim is made about
downstream provider storage, processing or exact relay content.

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
  Native details, keyboard scrollable payload summary region, responsive
  one-row collapsed state. Production confirmation uses a separate native
  modal with Cancel initially focused.
- Immediately before dispatch or reviewing a changed draft, call
  checkFresh(manifest, exactBody). A changed body or unknown manifest returns
  review required; only dispatch the same body that was reviewed. If changed,
  rebuild and re-review. This module never calls fetch or enforces consent.
  The UI's visible disclosure is not a security boundary.
- For multi-request deck generation, retries or relay transforms, use each
  exact final body, not the initial prompt plan. Only claim provider scope
  if server-side payload forwarding is audited; browser manifest cannot
  attest provider-retention policies or downstream context transformations.
  The image recreation and meeting mapping/proposal paths use the same browser
  dispatch gate. Each multi-step deck call is reviewed independently.
  Narrowing excludes current deck slide context and previous chat, not the
  active chart or explicitly selected uploads; the new body is reviewed again.

Run pure tests without browser: node tests/ai-context-preview.cjs.
The actual client-boundary tests intercept fetch and use synthetic review choices.
Run `npm run check:context-browser` for actual native modal, cancel/abort,
exact-byte review, narrower context and mobile reflow against a loopback-only
synthetic API (requires existing Chrome, no provider calls).
Separate local hidden browser QA injected this component into the actual
AI and Studio screens at 1440×900, 768×1024, 390×844, 320×640 and 400×300.
It verified Enter/Space disclosure, keyboard access to scrollable details,
stale-state focus, plain-text selected labels (including markup-shaped name),
zero composer height change, no horizontal page overflow and hit-testable
Send. No API requests, user data or public-site changes.

Design references: W3C APG Disclosure pattern, WCAG 2.2 focus and reflow,
and ICO layered just-in-time privacy information guidance. This is not a
claim of legal or complete WCAG compliance.
