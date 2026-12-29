// One evaluator for Node's descriptor-checked object API and the private
// browser Worker's primitive canonical JSON boundary. No card/provider/write API.
const MetricDependencyWorker = (() => {
'use strict';
const node = typeof module !== 'undefined' && !!module.exports && typeof require === 'function';
// Do not expose the Node object API in the browser. The browser branch only
// ever reaches validation with JSON.parse-owned inert trees (see receive).
const isProxy = node ? require('node:util').types.isProxy : () => false;
const { calculateExact } = node ? require('./aggregate-arithmetic.js') : globalThis.ChartformAggregateArithmetic;
const { reference } = node ? require('./metric-formulas.js') : MetricFormulas;

function check(ok, reason) { if (!ok) throw Error(reason); }
const held = error => Object.freeze({ status: 'held', canApply: false, reason: error.message });
function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

// Never spread, coerce, await or stringify caller objects. Read only ordinary
// own data descriptors, then build a bounded, detached tree of known fields.
function data(o, k) {
  const d = Object.getOwnPropertyDescriptor(o, k);
  check(d?.enumerable && Object.hasOwn(d, 'value'), 'invalid-property');
  return d.value;
}
function record(o, keys) {
  check(o && typeof o === 'object' && !isProxy(o) && Object.getPrototypeOf(o) === Object.prototype &&
    Reflect.ownKeys(o).length === keys.length, 'invalid-record');
  return Object.fromEntries(keys.map(k => [k, data(o, k)]));
}
function list(a, min, max, read) {
  check(!isProxy(a) && Array.isArray(a) && Object.getPrototypeOf(a) === Array.prototype &&
    a.length >= min && a.length <= max && Reflect.ownKeys(a).length === a.length + 1, 'invalid-list');
  return Array.from({ length: a.length }, (_, i) => read(data(a, i), i));
}
const key = s => s.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim();
function label(s) {
  check(typeof s === 'string' && s.length <= 100 && s.trim() === s && key(s) &&
    !/^m:/u.test(key(s)) && !/[\p{C}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/u.test(s), 'invalid-label');
  return s;
}
function metricId(id) {
  check(typeof id === 'string' && /^m:[a-z][a-z0-9_-]{0,39}$/.test(id), 'invalid-metric-id');
  return id;
}
// Declarations are authoritative. Also refuse obvious contradictory rate
// labels. This is only a veto, never a way to infer a missing declaration.
const percentLabel = s => /[%‰‱]|\b(?:percent(?:age)?s?|pct|bps|basis points?)\b/u.test(key(s));
const relativeLabel = s => percentLabel(s) || /\bratios?\b/u.test(key(s));
// A label can contradict a declaration, never supply it. Use whole tokens
// so business words, acronyms and substrings such as "European" stay neutral.
const currencyCodes = new Set('usd eur gbp inr jpy cad aud chf cny hkd sgd nzd aed sar brl mxn krw zar sek nok dkk'.split(' '));
const scales = new Map([
  ['unit',1], ['thousand',1e3], ['million',1e6], ['billion',1e9],
  ['lakh',1e5], ['crore',1e7], ['trillion',1e12]
]);
const shortScales = new Map([['k',1e3],['m',1e6],['mn',1e6],['bn',1e9]]);
function checkLabel(name, field) {
  const text = key(name);
  // Only explicit currency symbols with one supported interpretation are vetoes.
  // Standalone $ and ¥ deliberately remain ambiguous, not currency inference.
  for (const [symbol, unit] of [['€','EUR'],['£','GBP'],['₹','INR']]) {
    if (text.includes(symbol)) check(unit === field.unit, 'currency-label');
  }
  const words = (text.match(/[\p{L}\p{M}\p{N}]+/gu) || []).flatMap(w => {
    const joined = /^(fy\d{4})(q[1-4])$|^(q[1-4])(fy\d{4})$/.exec(w);
    return joined ? joined.slice(1).filter(Boolean) : [w];
  });
  const phrase = words.join(' ');
  check(!/^(?:fx|foreign exchange)$|(?:^| )(?:fx|exchange)(?: spot| conversion| exchange)? rates?(?: |$)/u.test(phrase), 'exchange-rate-label');

  const [year, quarter] = field.period.toLowerCase().split('-');
  for (const [i,w] of words.entries()) {
    const prev = words[i-1], next = words[i+1];
    if (currencyCodes.has(w)) check(w === field.unit.toLowerCase(), 'currency-label');
    // Only interpret short forms and "units" with a currency or explicit
    // annotation. A business name like "Unit costs" gives no scale evidence.
    const scale = scales.get(w.replace(/s$/, ''));
    if (scale && (currencyCodes.has(prev) || text.includes('('+w+')') || text.includes('['+w+']') ||
        (scale !== 1 && (prev === 'in' || !next || currencyCodes.has(next))))) {
      check(scale === field.scale, 'scale-label');
    }
    if (currencyCodes.has(prev) && shortScales.has(w)) check(shortScales.get(w) === field.scale, 'scale-label');

    // FY and quarter cues are independent. A quarter label on a full-year
    // amount conflicts. A fiscal year alone can label one of its quarters.
    const fy = /^fy\d{4}$/.test(w) ? w :
      (prev === 'fy' && /^\d{4}$/.test(w) ? 'fy'+w : null);
    const q = /^q[1-4]$/.test(w) ? w :
      ((prev === 'q' || prev === 'quarter') && /^[1-4]$/.test(w) ? 'q'+w : null);
    if (fy) check(fy === year, 'period-label');
    if (q) {
      check(q === quarter, 'period-label');
      for (const token of [prev,next]) {
        if (/^\d{4}$/.test(token)) check(token === year.slice(-4), 'period-label');
      }
    }
  }
}
function schema(raw) {
  const s = record(raw, ['scope','tableId','revision','complete','rowCount','headers','fields']);
  check(s.scope === 'shared' && s.complete === true && typeof s.tableId === 'string' &&
    /^table:[a-z0-9_-]{1,64}$/.test(s.tableId) && Number.isSafeInteger(s.revision) && s.revision > 0 &&
    Number.isInteger(s.rowCount) && s.rowCount >= 1 && s.rowCount <= 500, 'invalid-source');
  s.headers = list(s.headers, 2, 9, label);
  check(new Set(s.headers.map(key)).size === s.headers.length, 'ambiguous-header');
  const n = s.headers.length - 1;
  s.fields = list(s.fields, n, n, (rawField, i) => {
    const field = record(rawField, ['column','unit','scale','period']);
    check(field.column === s.headers[i + 1], 'column-mismatch');
    check(!relativeLabel(field.column) && ['USD','EUR','GBP','INR'].includes(field.unit) && [1,1000,1000000,1000000000].includes(field.scale) &&
      typeof field.period === 'string' && /^(?:FY)?[1-9]\d{3}(?:-Q[1-4])?$/.test(field.period), 'unsupported-dimension');
    checkLabel(field.column, field);
    return field;
  });
  return s;
}
function definition(raw, headers) {
  check(raw && typeof raw === 'object' && !isProxy(raw), 'invalid-definition');
  const op = data(raw, 'op');
  const aggregate = op === 'sum' || op === 'mean';
  check(aggregate || ['add','subtract','ratio','percent'].includes(op), 'unsupported-operation');
  const d = record(raw, aggregate ? ['id','name','op','terms'] : ['id','name','op','left','right']);
  metricId(d.id);
  label(d.name);
  if (op !== 'percent' && op !== 'ratio') check(!relativeLabel(d.name), 'relative-amount-label');
  if (op === 'ratio') check(!percentLabel(d.name), 'ratio-label');
  if (op === 'percent') check(!/[‰‱]|\b(?:bps|basis points?|percentage points?)\b/u.test(key(d.name)), 'percent-label');
  if (aggregate) {
    const seen = new Set();
    d.terms = list(d.terms, 1, 8, (rawTerm, i) => {
      const t = record(rawTerm, ['index','column','sign']);
      check(Number.isInteger(t.index) && t.index >= 1 && t.index < headers.length &&
        t.column === headers[t.index] && !seen.has(t.index), 'invalid-physical-reference');
      check(t.sign === 1 || (i > 0 && t.sign === -1), 'invalid-sign');
      seen.add(t.index);
      return t;
    });
  } else {
    metricId(d.left);
    metricId(d.right);
  }
  return d;
}
function snapshot(source, request) {
  const table = record(source, ['schema','rows']);
  const plan = record(request, ['schema','target','definitions']);
  const s = schema(table.schema);
  check(JSON.stringify(s) === JSON.stringify(schema(plan.schema)), 'source-mismatch');
  metricId(plan.target);
  const definitions = list(plan.definitions, 1, 8, d => definition(d, s.headers));
  const rows = list(table.rows, s.rowCount, s.rowCount, row =>
    list(row, s.headers.length, s.headers.length, (v, i) => {
      if (!i) return label(v);
      check(v === null || (Number.isFinite(v) && !Object.is(v, -0) && Math.abs(v) <= 1e100), 'invalid-cell');
      return v;
    }));
  return { schema: s, rows, target: plan.target, definitions };
}

// Resolve only exact IDs. Check every path's height, including paths through
// previously visited nodes. Unused definitions must never change the row mask.
function resolve({schema: s, target, definitions}) {
  const byId = new Map(), names = new Set(s.headers.map(key));
  for (const d of definitions) {
    check(!byId.has(d.id), 'duplicate-id');
    check(!names.has(key(d.name)), 'ambiguous-name');
    byId.set(d.id, d);
    names.add(key(d.name));
  }
  const heights = new Map(), active = new Set(), columns = new Set(), order = [];
  function visit(id) {
    if (heights.has(id)) return heights.get(id);
    const d = byId.get(id);
    check(d, 'unknown-dependency');
    check(!active.has(id), 'dependency-cycle');
    active.add(id);
    const height = d.terms ? 1 : 1 + Math.max(visit(d.left), visit(d.right));
    check(height <= 4, 'dependency-depth');
    if (d.terms) for (const t of d.terms) columns.add(t.index);
    else check([d.left,d.right].every(k => !['ratio','percent'].includes(byId.get(k).op)), 'relative-operand');
    active.delete(id);
    heights.set(id, height);
    order.push(d);
    return height;
  }
  visit(target);
  check(order.length === definitions.length, 'unused-definition');
  const indices = [...columns].sort((a,b) => a-b);
  const dimension = s.fields[indices[0]-1];
  for (const index of indices) {
    const f = s.fields[index-1];
    check(f.unit === dimension.unit && f.scale === dimension.scale && f.period === dimension.period, 'dimension-mismatch');
  }
  for (const d of order) checkLabel(d.name, dimension);
  return { order, indices, dimension };
}

// Reduced fractions throughout. Bounded input, graph depth and an explicit
// magnitude ceiling keep intermediate arithmetic safe even after cancellation.
const abs = n => n < 0n ? -n : n;
function fraction(n, d) {
  check(d !== 0n, 'zero-denominator');
  if (d < 0n) { n = -n; d = -d; }
  // Match aggregate-arithmetic's 5.01e102 ceiling (500 inputs up to 1e100).
  check(abs(n) <= 501n * 10n ** 100n * d, 'result-out-of-range');
  let a = abs(n), b = d;
  while (b) [a,b] = [b,a%b];
  return { n: n/a, d: d/a };
}
function combine(op, a, b) {
  if (op === 'ratio' || op === 'percent') return fraction(a.n*b.d*(op === 'percent' ? 100n : 1n), a.d*b.n);
  return fraction(a.n*b.d + (op === 'add' ? 1n : -1n)*b.n*a.d, a.d*b.d);
}

// Twelve significant digits, rounded on integers. Never convert a tiny
// nonzero value to Number merely for display.
function decimal({n,d}) {
  if (!n) return { display:'0', displayApproximate:false };
  const a = abs(n), pow = p => 10n ** BigInt(p);
  let e = String(a).length - String(d).length;
  if (e >= 0 ? a < d*pow(e) : a*pow(-e) < d) e--;
  const x = a*pow(Math.max(0,11-e)), y = d*pow(Math.max(0,e-11));
  const r = x%y;
  let digits = String(x/y + (2n*r >= y ? 1n : 0n));
  if (digits.length === 13) e++;
  digits = digits.replace(/0+$/, '');
  const text = e < -6 || e > 11 ? digits[0] + (digits.length > 1 ? '.'+digits.slice(1) : '') + 'e' + e
    : e < 0 ? '0.' + '0'.repeat(-1-e) + digits
    : digits.length <= e+1 ? digits.padEnd(e+1,'0') : digits.slice(0,e+1)+'.'+digits.slice(e+1);
  return { display: (n < 0n ? '-' : '') + text, displayApproximate: r !== 0n };
}

function evaluate(input, graph) {
  const { schema: s, rows, target } = input;
  const { order, indices, dimension } = graph;
  const evidence = rows.map((row, index) => {
    const cells = indices.map(i => ({ index:i, column:s.headers[i], value:row[i] }));
    return { index, label:row[0], eligible:cells.every(c => c.value !== null), cells };
  });
  const cohort = rows.filter((_, i) => evidence[i].eligible);
  check(cohort.length, 'no-complete-rows');

  // SUM and AVG distribute over signed terms only because the identical set
  // of rows was selected above. Never read a displayed or cached metric.
  const aggregates = new Map(), values = new Map();
  function column(op, index) {
    const k = op + ':' + index;
    if (!aggregates.has(k)) {
      const result = calculateExact(cohort.map(row => row[index]), op);
      check(result.status === 'verified' && result.observed === cohort.length, 'incomplete-aggregate');
      aggregates.set(k, fraction(BigInt(result.numerator), BigInt(result.denominator)));
    }
    return aggregates.get(k);
  }
  const chain = order.map(d => {
    let value, formula;
    if (d.terms) {
      value = fraction(0n,1n);
      const terms = d.terms.map((t,i) => {
        value = combine(t.sign === 1 ? 'add' : 'subtract', value, column(d.op, t.index));
        return (i ? (t.sign === 1 ? ' + ' : ' - ') : '') + reference(t.column);
      });
      formula = (d.op === 'sum' ? 'SUM' : 'AVG') + '(' + terms.join('') + ')';
    } else {
      value = combine(d.op, values.get(d.left), values.get(d.right));
      formula = (d.op === 'percent' ? '100 * ' : '') + d.left + ({add:' + ',subtract:' - ',ratio:' / ',percent:' / '})[d.op] + d.right;
    }
    values.set(d.id, value);
    const relative = d.op === 'percent' || d.op === 'ratio';
    return { ...d, formula, unit:relative ? d.op : dimension.unit, scale:relative ? 1 : dimension.scale,
      period:dimension.period, numerator:String(value.n), denominator:String(value.d), ...decimal(value) };
  });
  return freeze({ status:'verified', canApply:false, target, schema:s, chain, evidence,
    used:cohort.length, total:rows.length, precisionBasis:'Canonical decimal strings of stored numbers. Display rounded to 12 significant digits.' });
}

// The closure owns the exact validated snapshot, including even excluded rows.
// A preview is synchronous and must present the current table AND request.
function bind(source, request) {
  try {
    const input = snapshot(source, request);
    const graph = resolve(input);
    const witness = JSON.stringify(input);
    return Object.freeze({ status:'bound', canApply:false, preview(currentSource, currentRequest) {
      try {
        check(JSON.stringify(snapshot(currentSource, currentRequest)) === witness, 'stale-input');
        return evaluate(input, graph);
      } catch (error) { return held(error); }
    } });
  } catch (error) { return held(error); }
}
if (node) {
  module.exports = Object.freeze({ bind });
  return;
}

// This adapter is reachable only inside the private dedicated Worker. The
// caller cannot pass objects, proxies, thenables, accessors or revive JSON.
// Keep failures generic and never emit input fragments or partial evidence.
const maxInput = 1024 * 1024, maxOutput = 4 * 1024 * 1024;
const encoder = new TextEncoder();
function parse(raw) {
  check(typeof raw === 'string', 'primitive-string-required');
  check(raw.length > 0 && raw.length <= maxInput && encoder.encode(raw).byteLength <= maxInput, 'input-size');
  // Bound container nesting before parsing or serializing. Ignore brackets
  // inside JSON strings, with ordinary escaped quote/backslash handling.
  let depth = 0, string = false, escape = false;
  for (const c of raw) {
    if (string) {
      if (escape) escape = false;
      else if (c === '\\') escape = true;
      else if (c === '"') string = false;
    } else if (c === '"') string = true;
    else if (c === '{' || c === '[') check(++depth <= 16, 'input-depth');
    else if (c === '}' || c === ']') check(--depth >= 0, 'invalid-json');
  }
  check(depth === 0 && !string, 'invalid-json');
  let value;
  try { value = JSON.parse(raw); } catch { throw Error('invalid-json'); }
  // Reject duplicate keys, whitespace, noncanonical numeric/string literals
  // (including -0), and any encoding normalized by the native parser.
  check(JSON.stringify(value) === raw, 'noncanonical-json');
  return value;
}

function identity(raw) {
  const owner = record(raw, ['projectId','slideId','tableId','planId']);
  for (const [field,prefix] of [['projectId','project'],['slideId','slide'],['tableId','table'],['planId','plan']]) {
    check(typeof owner[field] === 'string' && new RegExp('^'+prefix+':[a-z0-9_-]{1,64}$').test(owner[field]), 'invalid-owner');
  }
  return owner;
}
function context(message) {
  const owner = identity(message.owner);
  check(typeof message.requestId === 'string' && /^request:[a-z0-9_-]{1,64}$/.test(message.requestId), 'invalid-request');
  check(Number.isSafeInteger(message.revision) && message.revision > 0, 'invalid-revision');
  return { owner, requestId:message.requestId, revision:message.revision };
}
function envelope(raw) {
  const value = parse(raw);
  check(value && typeof value === 'object' && !Array.isArray(value), 'invalid-envelope');
  const kind = data(value,'kind'), cancel = kind === 'cancel';
  check(cancel || kind === 'bind' || kind === 'preview', 'invalid-kind');
  const message = record(value, cancel ? ['version','kind','owner','requestId','revision'] :
    ['version','kind','owner','requestId','revision','source','request']);
  check(message.version === 1, 'invalid-version');
  const ctx = context(message), base = { version:1, kind, ...ctx };
  if (cancel) {
    check(JSON.stringify(base) === raw, 'noncanonical-envelope');
    return { kind, ctx };
  }
  // Only this newly parsed, schema-validated snapshot is admitted. Validate
  // the fixed key order of *all* known nested records, not just JSON spelling.
  const input = snapshot(message.source, message.request);
  check(input.schema.tableId === ctx.owner.tableId && input.schema.revision === ctx.revision, 'source-owner-mismatch');
  const source = { schema:input.schema, rows:input.rows };
  const request = { schema:input.schema, target:input.target, definitions:input.definitions };
  check(JSON.stringify({...base, source, request}) === raw, 'noncanonical-envelope');
  return { kind, ctx, input, witness:JSON.stringify(input) };
}
const failure = reason => JSON.stringify({status:'held',canApply:false,reason});
let pending = null, retired = false;
function receive(raw) {
  if (retired) return failure('request-retired');
  try {
    const message = envelope(raw);
    if (message.kind === 'bind') {
      check(!pending, 'duplicate-bind');
      // Resolve the graph before acknowledging binding. No arithmetic,
      // provider, application or source persistence occurs on bind.
      const graph = resolve(message.input);
      pending = {ctx:message.ctx, witness:message.witness, input:message.input, graph};
      return JSON.stringify({status:'bound',canApply:false,...message.ctx});
    }
    check(pending, 'not-bound');
    check(JSON.stringify(pending.ctx) === JSON.stringify(message.ctx), 'stale-context');
    const saved = pending;
    // Every terminal operation consumes its authority before evaluating.
    pending = null;
    retired = true;
    if (message.kind === 'cancel') return failure('cancelled');
    check(saved.witness === message.witness, 'stale-input');
    const audit = evaluate(saved.input, saved.graph);
    const response = JSON.stringify({status:'verified',canApply:false,...saved.ctx,audit});
    check(response.length <= maxOutput && encoder.encode(response).byteLength <= maxOutput, 'output-size');
    return response;
  } catch (error) {
    pending = null;
    retired = true;
    // Fixed core/boundary errors contain no input excerpts. Unexpected
    // exceptions are not surfaced, even when a runtime embeds offending data.
    const reason = typeof error?.message === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(error.message)
      ? error.message : 'invalid-request';
    return failure(reason);
  }
}
return receive;
})();
