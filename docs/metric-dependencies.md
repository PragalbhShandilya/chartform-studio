# Named metric previews

This is a local synchronous CommonJS reference evaluator plus an isolated classic Worker prototype using the same arithmetic. A narrow read-only Studio review now owns a private Worker for two explicit sums and a terminal ratio/percent. There is no provider, persistence, apply, export or chart write path. The existing standalone parser and AI validation still resolve bracketed names only to physical columns. Inlining a margin already works. The new capability is sharing definitions by ID without sharing previously evaluated card totals.

## Minimal caller

```js
const { bind } = require('./metric-dependencies.js');
const headers = ['Month','Revenue','Cost'];
const schema = {
  scope:'shared', tableId:'table:income', revision:1, complete:true, rowCount:2, headers,
  fields:headers.slice(1).map(column => ({column, unit:'USD', scale:1, period:'2026'}))
};
const source = {schema, rows:[['Jan',100,60],['Feb',200,null]]};
const request = {
  schema:structuredClone(schema), target:'m:margin',
  definitions:[
    {id:'m:profit', name:'Gross profit', op:'sum', terms:[
      {index:1, column:'Revenue', sign:1}, {index:2, column:'Cost', sign:-1}
    ]},
    {id:'m:sales', name:'Revenue total', op:'sum', terms:[{index:1,column:'Revenue',sign:1}]},
    {id:'m:margin', name:'Gross margin', op:'percent', left:'m:profit', right:'m:sales'}
  ]
};
const bound = bind(source,request);
const audit = bound.status === 'bound' ? bound.preview(source,request) : bound;
if (audit.status === 'verified') {
  const target = audit.chain.at(-1);
  console.log(target.display, target.unit, audit.used, audit.total); // 40 percent 1 2
}
```

The profit definition needs both Revenue and Cost. February lacks Cost. The common mask also removes February from the revenue denominator. The preview shows 40 / 100 times 100, not 40 / 300 times 100. A separate revenue-only preview with just the revenue definition would still show 300. Never cache a scalar by metric ID across requests.

## Contract

- Supply the complete current shared table and an independent copy of the expected schema in the plan. The table ID starts with `table:` followed by 1–64 lowercase ASCII letters, digits, underscores or hyphens. Revision is a positive safe integer. Both schemas must agree exactly, including field order, headers, explicit units and periods. Additional fields, sparse arrays, thenables, proxies and accessors are rejected. One label column and 1–8 numeric columns, 1–500 dense rows. Row labels are text and may repeat. The physical row index, not the label, identifies the evidence.
- Raw cells are null or finite numbers up to 1e100 in magnitude. Negative zero is held. Numeric declarations are intentionally limited to monetary amounts in USD, EUR, GBP or INR at scales 1, 1000, 1000000 or 1000000000. Periods use four digits, optionally prefixed with FY (for example 2026 or FY2026), optionally followed by -Q1 through -Q4. Every referenced column must have the same unit, scale and period. There is no FX, scaling, cadence inference or conversion. Obvious relative labels can veto conflicting declarations. Header text cannot establish a correct unit, period, population or business definition.
- One requested target, 1–8 exact reachable definitions and at most four levels including leaves. Reuse across branches is allowed. IDs match `m:[a-z][a-z0-9_-]{0,39}`. Names are labels only. IDs are reserved outside display and physical names. Duplicate or ambiguous normalized display names or headers are held. A renamed display label requires a fresh bind. A missing reference never resolves by name.
- The input grammar is structured data, with no formula text parser. A `sum` or `mean` takes unique signed terms. Each term binds an exact numeric index (1 is the first numeric column) AND the exact corresponding header, with a leading +1 and subsequent +1 or -1. These mean SUM or AVG of a row expression. On one identical mask, both distribute over signed terms. `add` and `subtract` combine monetary results. `ratio` and `percent` are terminal divisions of monetary results. Only percent multiplies by 100. The returned unit tags distinguish a fraction from its percentage. Neither may feed another operation. This excludes rates as raw amounts, arbitrary constants, row-level ratios and new free-form expressions.
- Every reachable leaf contributes to one complete-row mask before any aggregation. A null removes the entire row. Zero and signed observations remain. No complete row, a zero denominator or an out-of-bounds intermediate holds the entire preview. Incomplete source data and null cells in a complete source are distinct.
- The verified audit includes a dependency-first chain with the target last, structured terms or dependency IDs, readable formulas, unit, scale, period, reduced numerator and denominator strings, display string and rounding flag. Evidence lists every physical row (zero-based), eligibility and all selected source cells including nulls. No other column's values are emitted. Output is deeply frozen. Always render labels and formulas as plain text. The formula is an explanation, not executable standalone syntax.
- Arithmetic uses exact fractions of canonical stored decimal strings via aggregate-arithmetic.js. Results may differ from floating-point evaluation, including original spreadsheet lexical or binary precision. Intermediate magnitudes above 5.01e102 are held. Display rounds only at the end to 12 significant digits, ties away from zero. Nonzero subnormal ratios remain visible as text. Check `displayApproximate` before rendering. Never feed the displayed string back into another definition.

## Explicit label conflicts

Both physical numeric headers and derived metric names are checked against the declared source dimensions. A conflict holds the whole preview. A matching label never fills in a missing declaration, changes the scale or authorizes conversion.

- Whole-token currency codes are checked against a small explicit list in `checkLabel` and `currencyCodes`, including the four supported currencies and common unsupported ones such as JPY. EUR and USD labels cannot describe two USD inputs. Explicit €, £ and ₹ are checked against the corresponding supported EUR, GBP and INR declaration; standalone $ and ¥ remain ambiguous and do not determine a currency. Short forms k, m, mn and bn are scale cues after currency codes. Long scale names are checked in contexts such as “USD millions”, “in thousands” or “[billions]”. “Unit costs” stays neutral.
- An explicit FY and four digits must match the fiscal year. A Q1–Q4 marker must match the declared quarter, including an adjacent four-digit year if supplied. A Q2 label conflicts with an annual declaration. FY2026 alone can describe FY2026-Q2. Compound forms such as FY2026Q2 and Q2FY2026 are supported.
- Explicit exchange-rate phrases cannot serve as monetary amounts. “FX gains”, “exchange fees” and “run rate” remain ordinary business names.

This is a bounded contradiction check. It does not understand all symbols, ISO codes, languages, two-digit fiscal years, arbitrary scale notation or business meanings. Unrecognized text is neutral. The caller still needs authoritative monetary declarations even if a label passes.

## Integration boundaries

The bound closure captures a private descriptor-checked copy. Each preview requires fresh synchronous inputs matching the entire validated snapshot, including excluded rows, definitions, labels and their order. Holds return only status, reason and canApply=false. Neither binding nor preview grants authority to edit. The caller is trusted to supply the authoritative live data. Replaying a historical table and plan together cannot be distinguished here from a genuinely unchanged source.

Before wiring this into Studio or AI, obtain a complete current table from a trusted owner, maintain monotonic revisions including undo and switch-away/back, and allocate stable non-recycled definition IDs. Independently verify project, slide, source ownership, current drafts, revision and request identity before showing any pending result. Reject local panels and partial or unrelated tables. Do not send raw evidence to a provider. Node's proxy check is not a browser API. A browser adapter needs an equivalently trusted inert data boundary. Do not remove this check to make bundling easier.

### Private Worker boundary and read-only Studio review

`metric-dependencies-worker.js` imports the identical aggregate arithmetic, formula-reference helper and dependency evaluator. The Node CommonJS export remains `{bind}` with its original trap-free `isProxy` checks. The browser branch exposes only a primitive-string receiver enclosed in a private dedicated Worker; neither the object validator, evaluator, nor Node bind is available to browser callers. The isolated Worker entry and dependencies are served as versioned same-origin browser assets; the Studio UI uses them solely for local review. They are not part of the AI schema, chart write, export or provider paths.

One new private Worker is required for each request. A trusted owner must construct a fresh envelope directly from its authoritative complete shared table and plan, never stringify an arbitrary supplied object. Use this exact insertion-order structure, where `source` and `request` have the canonical ordered schema, row, definition and term properties shown in the Node example above. Both schemas must be independently reconstructed from current authoritative fields.

```js
// A trusted owner's example, using canonical source and request fields.
const owner = {
  projectId:'project:demo', slideId:'slide:one',
  tableId:'table:income', planId:'plan:margin'
};
const envelope = {
  version:1, kind:'bind', owner, requestId:'request:unique-one',
  revision:1, source, request
};
// Send the primitive string only to a privately owned fresh Worker.
worker.postMessage(JSON.stringify(envelope));
// After a bound acknowledgement and a fresh authoritative read:
// worker.postMessage(JSON.stringify(currentEnvelopeWithKindPreview));
```

The owner fields are exact opaque scoped tokens, each type prefixed as shown, followed by 1–64 lowercase ASCII letters, digits, underscores or hyphens. The request ID has the same bounded form with `request:` prefix; the monotonic positive safe integer revision must exactly match both schemas. A revision alone does not establish source freshness. The owner's independently reconstructed source and plan must exactly match the bound request, including all excluded rows, declarations, names, definitions and order. Reject negative zero, missing fields, holes and invalid values before owner encoding, since caller-side JSON conversion can otherwise erase those distinctions.

- The receiver accepts only a primitive string, at most 1 MiB UTF-8 and 16 container levels. It uses native JSON.parse without a reviver, and compares native re-encoding with the original primitive. This rejects duplicate keys, noncanonical numeric/string encodings (including raw negative zero), whitespace and values normalized by JSON parsing. The fixed schema is then re-encoded in exact known key order and compared with the entire envelope, refusing unknown keys/order. Only this newly owned inert tree enters the shared validation/evaluator. No inbound object property, proxy trap, custom coercion or callback is inspected.
- `kind:'bind'` validates the exact snapshot/graph and returns a primitive JSON receipt with status `bound`, canApply=false, owner, requestId and revision. It never evaluates or returns evidence. One subsequent `kind:'preview'` with the same complete exact envelope (except kind) consumes the binding before evaluation. A verified reply echoes the owner/request/revision and contains the full existing frozen audit serialized as plain JSON text (bounded at 4 MiB). No cached metric value is reused across requests. A `kind:'cancel'` envelope contains only version, kind, owner, requestId and revision; cancellation retires the channel.
- The Worker retires on any terminal operation or malformed/stale/wrong-owner/wrong-request/wrong-revision/duplicate message. Held replies are only status, canApply=false and a bounded reason; no evidence, source text or partial result is returned. Replays against that Worker cannot produce another preview. The owner must terminate the Worker on completion, cancellation, error, revision change, navigation or timeout. The prototype does not pretend to recognize a historical replay on a new Worker or validate arbitrary page message senders.
- Before any future UI displays a bound acknowledgement or verified result, it must independently check the originating private Worker identity, current project/slide/table/plan, monotonic revision/epoch (including undo and switch-away/back), still-active one-use request, draft and exact fresh source/plan envelope. Parse only bounded primitive replies; do not accept imported receipts, external messages or a reconstructed result as proof. Suppress stale results; terminate the failed owner channel. Render labels/formulas as plain text. No apply, approval, editing, persistence, telemetry or provider authority.

Live cards, persistent dependency editing, recalculation after filtering, serialization, per-edit approval, source-linked export and AI schema support each require separate acceptance tests and review. The isolated worker_threads test runs the actual classic Worker script and imported modules in a VM shim using real worker messages; it is not a mounted browser test, performance benchmark or deployed feature.

Run `node tests/metric-dependencies.cjs`, `node tests/metric-dependencies-worker.cjs` and `node tests/metric-formulas.cjs` from the repository root.


### Studio: Linked metric review

Open Data editor → Linked metric review on an unlocked ordinary bar, horizontal, line or area chart with exactly a category and two numeric source columns. The stored table must be dense and complete, with no pending data or formula drafts, local panel, overlays, ambiguous source associations or derived query audit. No truncated table is treated as complete. Choose either column or the signed difference between them for each of two named SUM amounts; both distinct columns must be referenced. Choose an explicit shared currency, raw stored scale and period, confirm the source basis, then choose a terminal percent or ratio. This UI intentionally does not expose the full reference graph grammar, editing or persistent metrics.

Each private Worker receives a bounded primitive canonical JSON string reconstructed from the authoritative current Studio table and the explicit current form. The owner independently checks scope, exact detached table, owner and active slide/deck/state identities, monotonic Studio and request epochs, draft version, plan and acknowledgement before every reply and next operation. It invalidates on draft/editor/selection/project/route/undo changes, closes on navigation or hidden document, and terminates on completion, cancellation, timeout or error. These are local preview safeguards, not a way to authenticate external source data.

Example: Revenue 100 and Cost 60 in Jan, Revenue 200 and Cost missing in Feb. Gross profit SUM(Revenue−Cost) / Revenue total SUM(Revenue) ×100 returns 40%, with one of two rows matched. The denominator is 100, not 300. Both sums use the same complete-row mask. Null remains excluded; signed and zero observations are retained. Coverage lists each physical row and stored source value. Precision and display rounding are identified. Non-unit scale monetary chain amounts explicitly show the stored unit multiplier (for example 100 USD × 1,000,000); no conversion or new rounding is applied. Review output is not a metric card, saved calculation or editable chart.

No AI requests, source uploads, automatic currency conversions or chart/history/recovery changes are initiated by this interface.
