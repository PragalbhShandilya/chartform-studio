# Hosted AI tool scope

The browser requires informed, revocable consent for extra context in the open
project and conversation, then validates each exact serialized browser request.
The grant is memory-only and resets on project/chat changes or reload. It is not
a claim about provider retention or every downstream transformation.
Both the local Node bridge and hosted Worker use `generateChart`, which
validates supplied context and independently restricts provider tools:

- Explicit supplied-only or no-web requests do not receive web search, even
  if the supplied context is otherwise eligible for tools. Requests containing
  uploaded files, project data or previous conversation likewise require an
  explicit public research request to enable web search.
- Metadata-only column listings are answered directly from supplied column
  headings, without calling the model or sending rows to it. Requests that
  simultaneously require values and prohibit reading values return a
  clarification. Complete uploaded tables can still use the calculation tool
  in ordinary analysis, and tables without rows do not enable it.
- A model response claiming web evidence for a restricted request is rejected
  before the repair pass, rather than accepting fabricated source claims or
  reintroducing unauthorized evidence.
- Public-only requests and deliberately mixed public research may use web
  search. For mixed research, the model instructions expressly forbid private
  file names, headers, cells, identifiers and derived private values in search
  queries. Because provider-side search query construction is not controlled
  by Chartform, this is not a guarantee that private context cannot appear in
  a search query. For confidential material, separate the public research
  request from the private-data analysis and restrict the latter to supplied
  data. Provider processing and retention are governed by that provider's
  applicable settings and policies; the code requests `store:false` but does
  not claim a general no-retention policy.

The metadata-only guard protects the model boundary. It cannot undo an old
browser's transmission of rows to the Chartform backend; the browser's own
scope resolver, current project consent and exact-body validation remain necessary. No hidden project,
chat, or upload data is recovered by these backend routes.

Regression checks use `node tests/chart-ai.mjs` and
`node tests/provider-scope-host.mjs`. The latter compiles the actual hosting
Worker in a disposable directory and runs the actual Node bridge with a
synthetic provider preloader. No network or real customer data is used.

## Hosted Site access

The hosted Worker requires a nonempty, single opaque
`oai-authenticated-user-id` on `/api/chart` and `/api/status` before reading an
AI request body, assigning the per-user rate limit or returning readiness.
Missing or malformed identity receives a generic 401; the status endpoint
exposes only a boolean to signed-in users and does not expose credentials or
model configuration. The hosted Site's invite/ACL configuration is unchanged.

This guard relies on OpenAI Sites' outer authenticated dispatch supplying the
trusted platform identity header after access checks. It is defense in depth,
not a separate authentication stack: the Worker does not itself establish that
an arbitrary client-injected header is valid outside the Sites platform. Do not
serve the generated Worker directly in an environment where untrusted callers
can supply platform identity headers. Local Python/Node development continues
using its existing local workflow, and GitHub Pages remains static.
