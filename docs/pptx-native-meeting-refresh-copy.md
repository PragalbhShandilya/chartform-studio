# One local native copy for three coordinated meeting instructions (local candidate)

This independent adapter is mounted in the local candidate, not published. It consumes no
existing read-only receipt. Given the same exact current local native PPTX,
strict General values-only XLSX and TXT/Markdown triplet plus an independently
declared canonical owner scope used by the existing meeting-refresh planner,
it creates a new private planner, verifies the source-bound chart/callout child
and the exact title identity. It exposes fresh unchecked candidates, never a
copy during review. Only a current, one-shot receipt and explicit selection of
every changed target, complete approval, unchanged row acknowledgment and other
text acknowledgment permit generation.

The supported scope is unchanged from the existing meeting plan: three distinct
visible physical slides: chart-free simple title, one ordinary supported native
single-series chart, and a separate unique chart-free simple body. The exact
note grammar and declarations remain unchanged. Numbers come only from the
selected complete General worksheet, not note text. The fixed callout category
must actually change. Same-slide target combinations, extra instructions,
arbitrary narratives, ambiguous printed unit, incomplete categories, no-op
workbooks and unsupported native geometry hold. No format or parser broadening.

The chart/cache/workbook plus fixed body child and title child each operate
against the exact unchanged original. Only four disjoint package parts may
change: selected chart XML, its embedded XLSX, body slide XML and title slide
XML. Exactly one embedded worksheet changes. Verify all inventory and untouched
part bytes, exact child replacements, final native chart complete values and
physical cell mapping, final body text and placement, final title identity and
text and all original/source/notes digests before returning one copy. There is
no provider, project state, writing to original file, or download behavior.

Use a synchronous owner returning exactly {deck,workbook,notes,scope}; the
canonical scope must increment its existing monotonic revision for every
relevant selection change even if values are restored. It must not be recycled.
`createCopyReviewer(owner,{JSZip})` returns `preview()`, `revise(receipt,
{approveAll:true,approveUnchanged:true,approveOtherText:true,selectedIds})`
and `cancel()`. Only the exact receipt object from the current session is
accepted. The wrapper reopens all three native Files and reruns the child
proof before and after approval. Changing the owner or approvals retires the
result; cancel, new preview and one-shot consumption cannot be replayed.
A caller that fails to signal transient owner changes cannot be reliably
detected by a purely local stateless file check.

This is not an independent truth/freshness check, rendered layout verification,
automatic AI interpretation, or support for arbitrary PowerPoint files.
Authenticity and declared units/periods remain the user's responsibility.

Run `node tests/pptx-native-meeting-refresh-copy-browser.cjs` in a checkout with
local Playwright and Chromium. Uses existing synthetic fixture generator,
genuine DOM and WebCrypto, exact selected native parts, zero values and hold
cases including stale selection/cancellation, partial approvals, contradictory
basis, no-op, fault and late owner revision. The Node read-only fixture adapter
does not preserve native XML qualified tag prefixes; no lexical-verifier
weakening was made to support that synthetic adapter.


## Local mounted action

Project → Revise cover, chart & callout opens an isolated tab containing the
separate original-copy review. The earlier Review cover, chart & callout plan
remains read-only and cannot authorize this copy. Choose the three exact local
files (or paste the complete literal note), distinct physical slides and
confirmed workbook basis. Every changed row and text target is unchecked by
default; the unchanged rows, other original text and whole-copy approval are
each explicit. The dedicated download produces one new file and retires all
approvals. All file/control edits, actual same-file cancel, route dismissal and
late results retire current evidence. No working-project or shared storage
writes are made by this action.

The mounted warning explicitly states existing original geometry is preserved;
rendered fit and overlaps are not checked, and text does not auto-reflow.
Review the resulting slides in presentation view. A pre-existing unrelated
overlapping textbox is preserved, not detected or corrected.

Run `node tests/pptx-native-meeting-refresh-copy-ui-browser.cjs` for actual
320/1440 native copy, exact package inventory, eight contradictory label
refusals, existing overlap disclosure, real file picker cancellation in all
three files, late approval withdrawal, native failure, one download and
route/close handling. The Project menu inventory is now 17 actions.
