# Hosted AI project consent and exact request scope

Chartform asks once before sending extra context to OpenAI from an open project and conversation. The user must explicitly allow access; Cancel, Escape, stale scope and an untrusted click cannot grant it. Subsequent normal Send actions use the full relevant context selected by the existing resolver without another context-review card.

The grant is held only in memory under an opaque project identity. Opening a different project or chat, reloading, entering or receiving a changed shared project, or revoking via Project or Recent chats ends it. It is not saved with a file or in browser recovery. The grant covers relevant current slides, chart data, conversation, and deliberately selected files, notes or images; it does not authorize unselected uploads or unrelated projects. Users must have permission to share the material.

## Exact request boundary

- Resolve source intent before building the final serialized request. A conflicting or unresolved selection remains blocked. The frozen manifest contains only safe categories, counts and selected display names; the digest is memory-only.
- Every request, including later deck-generation calls, validates the exact bytes and current project/route boundaries before fetch. A revoked, stale or cancelled request cannot use an earlier grant. The existing local calculation routes and data/source guards remain unchanged.
- A prompt-only request does not require project-context permission. Any request with extra project or attachment context requires the current project's explicit grant.
- Reference image and explicit file scoping remain narrow where the existing resolver requires it. No downstream provider processing or retention guarantee follows from the browser validation.

Pure regression: `node tests/ai-context-preview.cjs`. Actual browser regressions: `node tests/ai-inline-context-ui-browser.cjs` and `node tests/ai-context-gate-browser.mjs`. Fixtures intercept a local synthetic endpoint; no real AI provider or microphone is used.
