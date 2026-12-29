'use strict';
// Standalone proof. Never turn an XLSX cache into a values-only worksheet,
// a source proposal, or evidence of Excel having recently recalculated.
const { archive } = require('./pptx-import.js');
const { inspect } = require('./pptx-native-workbook.js');
const { parseNumericEdit } = require('./pptx-revise.js');
const { bind } = require('./metric-dependencies.js');
const S = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const XMLNS = 'http://www.w3.org/2000/xmlns/';
const maxBytes = 2 * 1024 * 1024;
const check = (ok, reason) => { if (!ok) throw Error(reason); };
const freeze = o => {
  if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }
  return o;
};
const kids = n => Array.from(n.children);
const attr = (n,k) => n.getAttribute(k);

// Exact immediate structure. Do not find the first matching descendant.
// The offline DOM adapter stores mixed text as _text and child _tail.
function node(n, name, allowed = [], text = false, ns = S) {
  check(n?.localName === name && n.namespaceURI === ns, 'unexpected-element');
  for (const a of n.attributes) {
    check(a.namespaceURI === XMLNS || (a.namespaceURI == null && allowed.includes(a.localName)), 'unexpected-attribute');
  }
  if (text) {
    check(!kids(n).length, 'nested-value');
  } else {
    const parts = n.childNodes ? Array.from(n.childNodes).filter(c => c.nodeType !== 1).map(c => c.nodeValue)
      : [n._text,...kids(n).map(c => c._tail)];
    check(parts.every(t => !t?.trim()), 'unexpected-text');
  }
  return kids(n);
}
function leaf(n, name, attrs = []) {
  check(node(n, name, attrs).length === 0, 'unexpected-children');
}

// Only the neutral, unstyled profile. No effective style or shared-string
// dependency can be hidden elsewhere. The shared native inspector checks
// exact MIME types, relationships, visibility and raw package SHA-256.
async function packageProfile(zip) {
  const parts = ['[Content_Types].xml','_rels/.rels','xl/workbook.xml',
    'xl/_rels/workbook.xml.rels','xl/worksheets/sheet1.xml'];
  const dirs = ['_rels/','xl/','xl/_rels/','xl/worksheets/'];
  check([...zip.entries.keys()].every(p => parts.includes(p) || dirs.includes(p)), 'unsupported-part');
  check(parts.every(p => zip.entries.has(p)), 'part-inventory');
  for (const [path,e] of zip.entries) {
    if (dirs.includes(path)) { check(e.size === 0, 'nonempty-directory'); continue; }
    const raw = new TextDecoder('utf-8',{fatal:true}).decode(await zip.part(path, maxBytes));
    // Reject comments, DTDs, alternate encodings, CDATA and processing
    // instructions before interpreting any leaf text.
    const body = raw.replace(/^<\?xml version="1\.0"(?: encoding="UTF-8")?(?: standalone="yes")?\?>/i,'');
    check(!/<[!?]/.test(body), 'unsupported-xml');
  }
  const ct = 'http://schemas.openxmlformats.org/package/2006/content-types';
  const rel = 'http://schemas.openxmlformats.org/package/2006/relationships';
  for (const path of [parts[0],parts[1],parts[3]]) {
    const types = path === parts[0], ns = types ? ct : rel;
    const entries = node(await zip.xml(path),types ? 'Types' : 'Relationships',[],false,ns);
    check(entries.length === (types ? 4 : 1),'part-inventory');
    for (const item of entries) {
      const name = types ? (item.localName === 'Default' ? 'Default' : 'Override') : 'Relationship';
      const keys = types ? ['ContentType',name === 'Default' ? 'Extension' : 'PartName'] : ['Id','Type','Target'];
      check(node(item,name,keys,false,ns).length === 0,'nested-metadata');
    }
  }
  const children = node(await zip.xml(parts[2]),'workbook');
  if (children[0]?.localName === 'workbookPr') {
    const props = children.shift();
    leaf(props,'workbookPr',['date1904']);
    check([null,'0','false'].includes(attr(props,'date1904')), 'workbook-settings');
  }
  const sheets = node(children.shift(),'sheets');
  // inspect checks the exact sheet element, namespaced r:id and visible state.
  check(sheets.length === 1 && children.length <= 1,'single-sheet-required');
  if (children.length) {
    const calc = children[0];
    leaf(calc,'calcPr',['calcId','fullPrecision','calcMode']);
    check([null,'1','true'].includes(attr(calc,'fullPrecision')) &&
      [null,'auto'].includes(attr(calc,'calcMode')) &&
      (attr(calc,'calcId') === null || /^\d{1,9}$/.test(attr(calc,'calcId'))),'calculation-settings');
  }
  const title = attr(sheets[0],'name');
  check(title && title.length <= 31 && !/[\[\]:*?/\\]|^'|'$|_x[\da-f]{4}_/i.test(title),'invalid-sheet-name');
}

function stringCell(cell, address) {
  const [inline,...rest] = node(cell,'c',['r','t']);
  check(attr(cell,'r') === address && attr(cell,'t') === 'inlineStr' && !rest.length,'invalid-text-cell');
  const ts = node(inline,'is');
  check(ts.length === 1,'invalid-inline-string');
  node(ts[0],'t',[],true);
  const value = ts[0].textContent;
  check(value && value.length <= 100 && value === value.trim() &&
    !/^[=+@-]|_x[\da-f]{4}_|[\p{C}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/iu.test(value),'invalid-label');
  return value;
}

// Fixed-point 1/64 ticks: reject decimal-to-binary rounding, signed zero,
// over-precision and exponents. Do not let a rounded JS Number prove itself.
function number(v, address) {
  check(v, 'missing-number');
  node(v,'v',[],true);
  const raw = v.textContent;
  check(/^-?(?:0|[1-9]\d{0,14})(?:\.\d{1,6})?$/.test(raw),'numeric-lexeme');
  const [whole,frac=''] = raw.split('.');
  const scaled = BigInt(whole + frac) * 64n, divisor = 10n ** BigInt(frac.length);
  check(scaled % divisor === 0n && !(scaled === 0n && raw.startsWith('-')), 'inexact-or-negative-zero');
  const ticks = scaled / divisor, value = parseNumericEdit(raw);
  check(BigInt(value * 64) === ticks,'binary64-rounding');
  return { ticks, evidence:{address,raw,value} };
}
function numericParts(cell, address) {
  const parts = node(cell,'c',['r','t']);
  check(attr(cell,'r') === address && [null,'n'].includes(attr(cell,'t')), 'numeric-cell-identity');
  return parts;
}
function checkRow(cells, r, operation) {
  const label = stringCell(cells[0],'A'+r);
  const [b,c] = ['B','C'].map((col,i) => {
    const parts = numericParts(cells[i+1],col+r);
    check(parts.length === 1 && parts[0].localName === 'v','literal-precedent-required');
    return number(parts[0],col+r);
  });
  const address = 'D'+r, parts = numericParts(cells[3],address);
  check(parts[0]?.localName === 'f','formula-required');
  check(parts.length > 1 && parts[1].localName === 'v' && parts[1].textContent.length,'missing-cache');
  check(parts.length === 2,'ambiguous-cache');
  node(parts[0],'f',[],true);
  const formula = parts[0].textContent;
  const expected = operation === 'sum' ? 'SUM(B'+r+':C'+r+')' : 'B'+r+(operation === 'add' ? '+' : '-')+'C'+r;
  check(formula === expected, 'unexpected-formula');
  const cache = number(parts[1],address);
  const sub = operation === 'subtract';
  const ticks = sub ? b.ticks-c.ticks : b.ticks+c.ticks;
  const computed = sub ? b.evidence.value-c.evidence.value : b.evidence.value+c.evidence.value;
  check(cache.ticks === ticks && Object.is(computed,cache.evidence.value),'stale-cache');
  return { label, labelAddress:'A'+r, address, formula, precedents:[b.evidence,c.evidence],
    cache:cache.evidence, recomputed:computed, ticks64:String(ticks) };
}

function worksheet(root, request) {
  const children = node(root,'worksheet');
  const dimension = children.shift();
  leaf(dimension,'dimension',['ref']);
  check(attr(dimension,'ref') === 'A1:D'+(request.rowCount+1),'range-mismatch');
  if (children[0]?.localName === 'sheetViews') {
    const views = node(children.shift(),'sheetViews');
    check(views.length === 1,'unsupported-view');
    leaf(views[0],'sheetView',['workbookViewId']);
    check(attr(views[0],'workbookViewId') === '0','unsupported-view');
  }
  check(children.length === 1,'unexpected-worksheet-structure');
  const rows = node(children[0],'sheetData');
  check(rows.length === request.rowCount+1,'incomplete-table');
  const labels = new Set(), audit = [];
  for (const [i,row] of rows.entries()) {
    const cells = node(row,'row',['r']);
    check(attr(row,'r') === String(i+1) && cells.length === 4,'row-identity');
    if (!i) {
      const headers = cells.map((cell,j) => stringCell(cell,'ABCD'[j]+'1'));
      check(JSON.stringify(headers) === JSON.stringify(request.headers),'header-mismatch');
      continue;
    }
    const item = checkRow(cells,i+1,request.operation);
    const key = item.label.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
    check(key && !labels.has(key),'ambiguous-row');
    labels.add(key);
    audit.push(item);
  }
  return audit;
}

// Secondary cross-check only AFTER each row agrees. A pair of compensating
// stale caches must never pass by their column totals alone. Reuse the
// monetary declaration and header guards from the named metric evaluator.
function reconcile(request, audit) {
  const { headers, fields, rowCount, operation, selection } = request;
  const schema = {scope:'shared',tableId:'table:'+selection.sourceSHA256,revision:1,complete:true,rowCount,headers,fields};
  const rows = audit.map(r => [r.label,...r.precedents.map(p => p.value),r.cache.value]);
  const terms = [1,2,3].map(index => ({index,column:headers[index],sign:index === 3 || (index === 2 && operation === 'subtract') ? -1 : 1}));
  const source = {schema,rows}, target = 'm:residual';
  const plan = {schema,target,definitions:[{id:target,name:'Workbook residual check',op:'sum',terms}]};
  const bound = bind(source,plan);
  check(bound.status === 'bound',bound.reason);
  const result = bound.preview(source,plan);
  check(result.status === 'verified' && result.used === rowCount && result.chain[0].numerator === '0','residual-mismatch');
}

// Use an immutable native Blob and primitive canonical JSON. Never await a
// caller's file-like object or consult a mutable selection across ZIP reads.
async function review(blob, raw) {
  try {
    check(typeof raw === 'string' && raw.length <= 4096,'invalid-request');
    const request = JSON.parse(raw);
    check(request && JSON.stringify(request) === raw &&
      Object.keys(request).sort().join('|') === 'fields|headers|operation|rowCount|selection' &&
      ['add','subtract','sum'].includes(request.operation) &&
      Number.isInteger(request.rowCount) && request.rowCount > 0 && request.rowCount <= 500,'invalid-request');
    const input = Blob.prototype.slice.call(blob,0,maxBytes+1);
    check(input.size <= maxBytes,'oversized-source');
    const bytes = new Uint8Array(await input.arrayBuffer());
    const zip = archive(bytes,4*maxBytes);
    await packageProfile(zip);
    const catalog = await inspect(new File([bytes],'source.xlsx'));
    check(catalog.sheets.length === 1 && catalog.sheets[0].selectable &&
      JSON.stringify(request.selection) === JSON.stringify(catalog.sheets[0]),'selection-mismatch');
    const audit = worksheet(await zip.xml(catalog.sheets[0].part),request);
    reconcile(request,audit);
    return freeze({status:'review-required',canApply:false,selection:catalog.sheets[0],headers:request.headers,
      fields:request.fields,operation:request.operation,rowCount:request.rowCount,audit,
      precision:'Exact multiples of 1/64, matching stored decimals and binary64. Review the source period, units and formula intent.'});
  } catch (error) {
    return Object.freeze({status:'held',canApply:false,reason:error.message});
  }
}
module.exports = Object.freeze({review});
