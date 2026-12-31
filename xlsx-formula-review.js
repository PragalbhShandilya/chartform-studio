(function(root){
'use strict';
// Standalone proof. Never turn an XLSX cache into a values-only worksheet,
// a source proposal, or evidence of Excel having recently recalculated.
const common = typeof module !== 'undefined' && !!module.exports && typeof require === 'function';
const { excelSelection, excelParts } = common ? require('./xlsx-excel-formula-profile.js') : root.ChartformExcelFormulaProfile;
const { archive } = common ? require('./pptx-import.js') : root.PptxImport;
const { inspect } = common ? require('./pptx-native-workbook.js') : root.PptxNativeWorkbook;
const { parseNumericEdit } = common ? require('./pptx-revise.js') : root.PptxRevision;
const bind = common ? require('./metric-dependencies.js').bind : null;
const S = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const descent = 'http://schemas.microsoft.com/office/spreadsheetml/2009/9/ac';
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
function node(n, name, allowed = [], text = false, ns = S, desktopRow = false) {
  check(n?.localName === name && n.namespaceURI === ns, 'unexpected-element');
  for (const a of n.attributes) {
    if (desktopRow && a.namespaceURI === descent && a.localName === 'dyDescent') continue;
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

// Bundled SheetJS 0.20.3, default one-sheet writer, no style overrides.
// Pin decompressed bytes, including unused format 56, the unreferenced
// dynamic-array defaults, content types and the entire relationship graph.
// Only the title slot in two documents can vary. Never strip extra metadata.
const pins = new Map([
  ['xl/_rels/workbook.xml.rels','5c6814e99f1923bdd1f515947be8a57f7846fced7d3cb01b4da3e194b4081b4e'],
  ['xl/theme/theme1.xml','af2fb29aa44e18757cbc03afd5c6ddf60deef78419009b6d07367fff46136fb1'],
  ['xl/styles.xml','1cd6076bd97af399158ba1214d7fd77dbd74d8cc497de99c755dea4f0da0e1ae'],
  ['xl/metadata.xml','fc5f9244ff0aa7d0115fa3722020e4dd2ae749cdc5820de7cde7b10741cb52bc'],
  ['xl/workbook.xml','960e465a18b10391864daf17b349c9d611d077446d737420b86636afdf7832b2'],
  ['_rels/.rels','0abebc7d82d195beb48d8458978e74108a2943a8e269ed657c306355ba8f6295'],
  ['docProps/app.xml','abd0711f357edf6b0d9344895753ed4d12356719dda09d450d2c7eb7293a1fd1'],
  ['docProps/core.xml','1954deab9d45f733d7d230a805ed29ceadb5c373cc2b3a08c4763cb062557839'],
  ['[Content_Types].xml','64cd6cda2fd8ff82110c3e0227dca039831577f64080c8b5a9f6a6160767e209']
]);
const sha = async bytes => {
  if (common) return require('node:crypto').createHash('sha256').update(bytes).digest('hex');
  const data = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
  check(root.crypto?.subtle,'local-digest-unavailable');
  return Array.from(new Uint8Array(await root.crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('');
};
const decode = bytes => new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
async function sheetJsSelection(zip, bytes) {
  const part = 'xl/worksheets/sheet1.xml';
  const dirs = ['_rels/','xl/','xl/_rels/','xl/worksheets/','xl/theme/','docProps/'];
  for (const [path,entry] of zip.entries) {
    check(path === part || pins.has(path) || (dirs.includes(path) && !entry.size && !entry.comp),'unsupported-part');
  }
  let name;
  for (const [path,expected] of pins) {
    let data = await zip.part(path,16384);
    if (path === 'xl/workbook.xml' || path === 'docProps/app.xml') {
      const workbook = path === 'xl/workbook.xml';
      const xml = decode(data);
      const slot = workbook ? /<sheet name="([A-Za-z][A-Za-z0-9 _-]{0,30})"/ : /(?<=<vt:vector size="1" baseType="lpstr">)<vt:lpstr>([A-Za-z][A-Za-z0-9 _-]{0,30})<\/vt:lpstr>/;
      const title = slot.exec(xml)?.[1];
      check(title && title === title.trim() && !/_x[\da-f]{4}_/i.test(title),'sheet-title');
      if (workbook) name = title;
      else check(title === name,'sheet-title');
      data = xml.replace(slot,workbook ? '<sheet name="__TITLE__"' : '<vt:lpstr>__TITLE__</vt:lpstr>');
    }
    check(await sha(data) === expected,'sheetjs-metadata');
  }
  const xml = decode(await zip.part(part,maxBytes));
  const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n';
  check(xml.startsWith(declaration) && !/<[!?]/.test(xml.slice(declaration.length)),'unsupported-xml');
  return {sheetId:'1',name,relationshipId:'rId1',part,selectable:true,sourceSHA256:await sha(bytes)};
}

async function openReview(blob) {
  const input = Blob.prototype.slice.call(blob,0,maxBytes+1);
  check(input.size <= maxBytes,'oversized-source');
  const bytes = new Uint8Array(await input.arrayBuffer());
  const zip = archive(bytes,4*maxBytes);
  if (zip.entries.has('xl/calcChain.xml') && zip.entries.has('xl/sharedStrings.xml')) {
    return {zip,profile:'excel-native-general',selection:await excelSelection(zip,bytes)};
  }
  if (zip.entries.has('xl/metadata.xml')) {
    return {zip,profile:'sheetjs-0.20.3',selection:await sheetJsSelection(zip,bytes)};
  }
  await packageProfile(zip);
  const catalog = await inspect(new File([bytes],'source.xlsx'));
  check(catalog.sheets.length === 1 && catalog.sheets[0].selectable,'selection-mismatch');
  return {zip,profile:'minimal',selection:catalog.sheets[0]};
}

// Catalog only. Reopen and recheck all bytes on review, including SHA and
// user's explicit sheet selection. No eligibility or cache proof at discovery.
async function inspectReview(blob) {
  const {profile,selection} = await openReview(blob);
  return freeze({profile,selection});
}

function stringCell(cell, address, sheetjs) {
  const [inline,...rest] = node(cell,'c',['r','t']);
  check(attr(cell,'r') === address && attr(cell,'t') === (sheetjs ? 'str' : 'inlineStr') && !rest.length,'invalid-text-cell');
  const ts = sheetjs ? [inline] : node(inline,'is');
  check(ts.length === 1,'invalid-inline-string');
  node(ts[0],sheetjs ? 'v' : 't',[],true);
  return plainText(ts[0].textContent);
}
function plainText(value) {
  check(value && value.length <= 100 && value === value.trim() &&
    !/^[=+@-]|_x[\da-f]{4}_|[\p{C}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/iu.test(value),'invalid-label');
  return value;
}

// Exact millionths from the XML digits, before Number conversion. Keep the
// original profile's extra dyadic restriction. All decimals must round
// trip canonically as well as satisfy both independent arithmetic checks.
function number(v, address, decimalProfile) {
  check(v, 'missing-number');
  node(v,'v',[],true);
  return numberLexeme(v.textContent,address,decimalProfile);
}
function numberLexeme(raw,address,decimalProfile){
  check(typeof raw==='string'&&/^-?(?:0|[1-9]\d{0,14})(?:\.\d{1,6})?$/.test(raw),'numeric-lexeme');
  const [whole,frac=''] = raw.split('.');
  const micros = BigInt(whole + frac.padEnd(6,'0'));
  check(!(micros === 0n && raw.startsWith('-')), 'negative-zero');
  const value = parseNumericEdit(raw);
  const digits = frac.replace(/0+$/,'');
  check(String(value) === whole + (digits ? '.'+digits : ''),'numeric-roundtrip');
  if (!decimalProfile) check(micros % 15625n === 0n && BigInt(value * 64) === micros / 15625n,'inexact-dyadic');
  return { micros, evidence:{address,raw,value} };
}
function numericParts(cell, address, decimalProfile) {
  const parts = node(cell,'c',['r','t']);
  check(attr(cell,'r') === address && (decimalProfile ? attr(cell,'t') === null : [null,'n'].includes(attr(cell,'t'))), 'numeric-cell-identity');
  return parts;
}
function checkRow(cells, r, operation, decimalProfile, label) {
  const [b,c] = ['B','C'].map((col,i) => {
    const parts = numericParts(cells[i+1],col+r,decimalProfile);
    check(parts.length === 1 && parts[0].localName === 'v','literal-precedent-required');
    return number(parts[0],col+r,decimalProfile);
  });
  const address = 'D'+r, parts = numericParts(cells[3],address,decimalProfile);
  check(parts[0]?.localName === 'f','formula-required');
  check(parts.length > 1 && parts[1].localName === 'v' && parts[1].textContent.length,'missing-cache');
  check(parts.length === 2,'ambiguous-cache');
  node(parts[0],'f',[],true);
  const formula = parts[0].textContent;
  const multiply = operation === 'multiply', divide = operation === 'divide';
  const expected = operation === 'sum' ? 'SUM(B'+r+':C'+r+')' : 'B'+r+(multiply ? '*' : divide ? '/' : operation === 'add' ? '+' : '-')+'C'+r;
  check(formula === expected, 'unexpected-formula');
  const cache = number(parts[1],address,decimalProfile);
  const sub = operation === 'subtract';
  // Both literal inputs and saved results are bounded to whole millionths.
  // Do not round a product into that lattice, even when Excel's display does.
  const product = multiply ? b.micros*c.micros : 0n;
  if (multiply) check(decimalProfile && product % 1000000n === 0n, 'inexact-product-micros');
  if (divide) {
    check(decimalProfile && c.micros !== 0n,'zero-denominator');
    check((b.micros*1000000n) % c.micros === 0n,'inexact-ratio-micros');
  }
  const linear=multiply||divide?null:linearArithmetic(b,c,sub);
  const micros = multiply ? product/1000000n : divide ? b.micros*1000000n/c.micros : linear.micros;
  const computed = multiply ? b.evidence.value*c.evidence.value : divide ? b.evidence.value/c.evidence.value : linear.computed;
  if (multiply || divide) check(Number.isFinite(computed) && !Object.is(computed,-0) &&
    (computed !== 0 || micros === 0n), divide ? 'ratio-range' : 'product-range');
  check(cache.micros === micros,'stale-cache');
  check(Object.is(computed,cache.evidence.value),'binary64-disagreement');
  return { label, labelAddress:'A'+r, address, formula, precedents:[b.evidence,c.evidence],
    cache:cache.evidence, recomputed:computed, ...(decimalProfile ? {decimalMicros:String(micros)} : {ticks64:String(micros / 15625n)}) };
}

function linearArithmetic(b,c,subtract){return {micros:subtract?b.micros-c.micros:b.micros+c.micros,computed:subtract?b.evidence.value-c.evidence.value:b.evidence.value+c.evidence.value}}
// Same exact bounded lexical/decimal/binary64 arithmetic as the established
// worksheet review, with no XML parsing, file access or formula execution.
// The caller must independently prove every original physical formula cell.
function verifyLinkedDifference(currentRaw,otherRaw,cacheRaw,formula,row){
 try{check(Number.isSafeInteger(row)&&row>=2&&row<=11&&formula==='C'+row+'-D'+row,'unexpected-formula');
 const b=numberLexeme(currentRaw,'C'+row,true),c=numberLexeme(otherRaw,'D'+row,true),cache=numberLexeme(cacheRaw,'E'+row,true),{micros,computed}=linearArithmetic(b,c,true);
 check(cache.micros===micros,'stale-cache');check(Object.is(computed,cache.evidence.value),'binary64-disagreement');
 return freeze({status:'verified-linked-subtraction',canApply:false,currentValue:String(b.evidence.value),computedValue:String(computed),currentNumber:b.evidence.value,targetNumber:computed});
 }catch(error){return Object.freeze({status:'held',canApply:false,reason:safeReason(error)})}
}

function worksheet(root, request, sheetjs) {
  const children = node(root,'worksheet');
  const dimension = children.shift();
  leaf(dimension,'dimension',['ref']);
  check(attr(dimension,'ref') === 'A1:D'+(request.rowCount+1),'range-mismatch');
  if (sheetjs || children[0]?.localName === 'sheetViews') {
    const views = node(children.shift(),'sheetViews');
    check(views.length === 1,'unsupported-view');
    leaf(views[0],'sheetView',['workbookViewId']);
    check(attr(views[0],'workbookViewId') === '0','unsupported-view');
  }
  if (sheetjs) {
    const warnings = node(children.pop(),'ignoredErrors');
    check(warnings.length === 1,'unexpected-warning');
    leaf(warnings[0],'ignoredError',['numberStoredAsText','sqref']);
    check(attr(warnings[0],'numberStoredAsText') === '1' &&
      attr(warnings[0],'sqref') === attr(dimension,'ref'),'unexpected-warning');
  }
  check(children.length === 1,'unexpected-worksheet-structure');
  const rows = node(children[0],'sheetData');
  check(rows.length === request.rowCount+1,'incomplete-table');
  return auditRows(rows,request,sheetjs);
}

// The desktop envelope is checked before parsing. Attributes below sheetData
// are still untrusted. Only the observed row geometry hint is permitted.
function desktopTable({root,sst,chain},request) {
  const count = request.rowCount;
  const items = node(sst,'sst',['count','uniqueCount']);
  check(items.length === count+4 && attr(sst,'count') === String(items.length) &&
    attr(sst,'uniqueCount') === String(items.length),'shared-string-count');
  const strings = items.map(si=>{
    const children = node(si,'si');
    check(children.length === 1,'shared-string-shape');
    node(children[0],'t',[],true);
    return plainText(children[0].textContent);
  });
  check(new Set(strings).size === strings.length,'duplicate-shared-string');
  // Membership only. The calculation chain never supplies a value.
  const targets = node(chain,'calcChain');
  check(targets.length === count,'chain-count');
  targets.forEach((c,i)=>{
    leaf(c,'c',['r','i','l']);
    check(attr(c,'r') === 'D'+(i+2) && attr(c,'i') === '1' &&
      attr(c,'l') === (i === 0 ? '1' : null),'chain-identity');
  });
  // The envelope pin masks the interior of sheetData. Verify the entire
  // direct child inventory too, so a second sibling cannot hide in that slot.
  const children = kids(root);
  check(children.map(c=>c.localName).join('|') === 'dimension|sheetViews|sheetFormatPr|sheetData|pageMargins' &&
    root.getElementsByTagNameNS('*','sheetData').length === 1,'desktop-sheet-structure');
  const rows = node(children[3],'sheetData');
  check(rows.length === count+1,'incomplete-table');
  return auditRows(rows,request,false,strings);
}

function sharedCell(cell,address,index,strings) {
  const parts = node(cell,'c',['r','t']);
  check(attr(cell,'r') === address && attr(cell,'t') === 's' && parts.length === 1,'shared-cell');
  node(parts[0],'v',[],true);
  check(parts[0].textContent === String(index),'shared-string-index');
  return strings[index];
}
function auditRows(rows,request,sheetjs,strings) {
  const labels = new Set(), audit = [];
  for (const [i,row] of rows.entries()) {
    if (strings) {
      const hints = [...row.attributes].filter(a=>a.namespaceURI === descent && a.localName === 'dyDescent');
      check(hints.length === 1 && hints[0].value === '0.2' && attr(row,'spans') === '1:4','excel-row-format');
    }
    const cells = strings ? node(row,'row',['r','spans'],false,S,true) : node(row,'row',['r']);
    check(attr(row,'r') === String(i+1) && cells.length === 4,'row-identity');
    if (!i) {
      const headers = cells.map((cell,j) => strings ? sharedCell(cell,'ABCD'[j]+'1',j,strings) : stringCell(cell,'ABCD'[j]+'1',sheetjs));
      check(JSON.stringify(headers) === JSON.stringify(request.headers),'header-mismatch');
      continue;
    }
    const address = 'A'+(i+1);
    const rowLabel = strings ? sharedCell(cells[0],address,i+3,strings) : stringCell(cells[0],address,sheetjs);
    const item = checkRow(cells,i+1,request.operation,sheetjs || !!strings,rowLabel);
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
async function reconcile(request, audit) {
  const { headers, fields, rowCount, operation, selection } = request;
  const schema = {scope:'shared',tableId:'table:'+selection.sourceSHA256,revision:1,complete:true,rowCount,headers,fields};
  const rows = audit.map(r => [r.label,...r.precedents.map(p => p.value),r.cache.value]);
  const terms = [1,2,3].map(index => ({index,column:headers[index],sign:index === 3 || (index === 2 && operation === 'subtract') ? -1 : 1}));
  const source = {schema,rows}, target = 'm:residual';
  const plan = {schema,target,definitions:[{id:target,name:'Workbook residual check',op:'sum',terms}]};
  if (!common) {
    const result = await browserResidual(source,plan);
    check(result.status === 'verified' && result.used === rowCount && result.chain[0].numerator === '0','residual-mismatch');
    return;
  }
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
    const {zip,profile,selection} = await openReview(blob);
    check(JSON.stringify(request.selection) === JSON.stringify(selection),'selection-mismatch');
    const audit = profile === 'excel-native-general'
      ? desktopTable(await excelParts(zip,request.rowCount),request)
      : worksheet(await zip.xml(selection.part),request,profile === 'sheetjs-0.20.3');
    await reconcile(request,audit);
    return freeze({status:'review-required',canApply:false,profile,selection,headers:request.headers,
      fields:request.fields,operation:request.operation,rowCount:request.rowCount,audit,
      precision:'Exact decimal and binary64 checks agree. Review the source period, units and formula intent.'});
  } catch (error) {
    return Object.freeze({status:'held',canApply:false,reason:common ? error.message : safeReason(error)});
  }
}
// Explicit read-only quantity × unit-price profile. No reuse of the original
// same-currency linear residual for dimensionally different multiplication.
// Existing review() still rejects multiply; no chart/native eligibility.
async function reviewMultiplication(blob, raw) {
  try {
    check(Object.getPrototypeOf(blob) === File.prototype &&
      !Reflect.ownKeys(blob).some(k=>typeof k==='string'&&['size','name','arrayBuffer','slice'].includes(k)) &&
      blob.arrayBuffer === Blob.prototype.arrayBuffer &&
      /\.xlsx$/i.test(Object.getOwnPropertyDescriptor(File.prototype,'name').get.call(blob)),
      'native-file-required');
    check(typeof raw === 'string' && raw.length <= 4096,'invalid-request');
    const request = JSON.parse(raw);
    const exact=(v,keys)=>v && Object.getPrototypeOf(v)===Object.prototype &&
      Object.keys(v).sort().join('|')===keys;
    check(exact(request,'fields|headers|operation|profile|rowCount|selection') &&
      JSON.stringify(request) === raw && request.profile==='quantity-unit-price-v1' &&
      request.operation==='multiply' && Number.isInteger(request.rowCount) &&
      request.rowCount>0 && request.rowCount<=500,'invalid-product-request');
    const {headers,fields}=request, norm=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
    check(Array.isArray(headers)&&headers.length===4&&headers.every(v=>typeof v==='string'&&plainText(v)===v)
      &&new Set(headers.map(norm)).size===4,'invalid-product-headers');
    // V1 accepts only recognizable narrow header pairs; do not guess units
    // from unlabeled numbers or support currency×currency or percentage axes.
    const pair=norm(headers[2]),result=norm(headers[3]);
    check(['quantity','units','count','units sold'].includes(norm(headers[1])) &&
      (['unit price','price per unit'].includes(pair)&&['revenue','total revenue','sales value','total price'].includes(result)
      ||['unit cost','cost per unit'].includes(pair)&&['total cost','cost'].includes(result)),
      'unsupported-product-labels');
    check(Array.isArray(fields)&&fields.length===3&&fields.every((f,i)=>
      exact(f,'column|period|role|scale|unit')&&f.column===headers[i+1]&&typeof f.period==='string'&&
      /^(?:FY)?[1-9]\d{3}(?:-Q[1-4])?$/.test(f.period)),
      'invalid-product-declarations');
    const [q,p,d]=fields;
    check(q.role==='quantity'&&q.unit==='count'&&q.scale===1&&
      p.role==='unitPrice'&&d.role==='total'&&['USD','EUR','GBP','INR'].includes(d.unit)&&
      p.unit===d.unit+'-per-count'&&[1,1000,1000000,1000000000].includes(d.scale)&&
      p.scale===d.scale&&q.period===p.period&&p.period===d.period,'product-dimension-mismatch');
    const {zip,profile,selection}=await openReview(blob);
    check(profile==='excel-native-general','unsupported-product-profile');
    check(JSON.stringify(request.selection)===JSON.stringify(selection),'selection-mismatch');
    const audit=desktopTable(await excelParts(zip,request.rowCount),request);
    // Do not return precedents, formula text, raw workbook bytes or a
    // chart-compatible receipt. The only exposed numbers are verified D.
    return freeze({kind:'verifiedQuantityUnitPriceReadOnly',status:'verified-read-only',canApply:false,
      profile:request.profile,sourceProfile:profile,sourceSHA256:selection.sourceSHA256,
      sourceBytes:Object.getOwnPropertyDescriptor(Blob.prototype,'size').get.call(blob),
      operation:'multiply',categoryHeader:headers[0],metricHeader:headers[3],
      unit:d.unit,scale:d.scale,period:d.period,rowCount:request.rowCount,
      rows:audit.map(r=>({category:r.label,sourceCell:r.address,value:r.recomputed})),
      precision:'Exact decimal millionths and independent binary64 multiplication agree with every saved D; no freshness or source-truth claim.'});
  } catch(error) {
    return Object.freeze({status:'held',canApply:false,reason:safeReason(error)});
  }
}
// Separate dimensionless same-unit ratio proof. D is a raw ratio, not a
// percentage; no chart/native/source proposal or linear residual authority.
// Only this explicitly opted-in method can invoke the private divide branch.
async function reviewRatio(blob, raw) {
  try {
    check(Object.getPrototypeOf(blob) === File.prototype &&
      !Reflect.ownKeys(blob).some(k=>typeof k==='string'&&['size','name','arrayBuffer','slice'].includes(k)) &&
      blob.arrayBuffer === Blob.prototype.arrayBuffer &&
      /\.xlsx$/i.test(Object.getOwnPropertyDescriptor(File.prototype,'name').get.call(blob)),
      'native-file-required');
    check(typeof raw === 'string' && raw.length <= 4096,'invalid-request');
    const request = JSON.parse(raw), exact=(v,keys)=>v && Object.getPrototypeOf(v)===Object.prototype && Object.keys(v).sort().join('|')===keys;
    check(exact(request,'fields|headers|operation|profile|rowCount|selection') &&
      JSON.stringify(request) === raw && request.profile==='same-unit-ratio-v1' &&
      request.operation==='divide' && Number.isInteger(request.rowCount) &&
      request.rowCount>0 && request.rowCount<=500,'invalid-ratio-request');
    const {headers,fields}=request, norm=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
    check(Array.isArray(headers)&&headers.length===4&&headers.every(v=>typeof v==='string'&&plainText(v)===v)
      &&new Set(headers.map(norm)).size===4,'invalid-ratio-headers');
    const numerator=norm(headers[1]),denominator=norm(headers[2]),result=norm(headers[3]);
    check(numerator==='numerator'&&denominator==='denominator'&&['ratio','raw ratio'].includes(result) ||
      numerator==='profit'&&denominator==='revenue'&&['ratio','raw ratio','profit/revenue ratio','profit / revenue ratio'].includes(result),
      'unsupported-ratio-labels');
    check(Array.isArray(fields)&&fields.length===3&&fields.every((f,i)=>
      exact(f,'column|period|role|scale|unit')&&f.column===headers[i+1]&&typeof f.period==='string'&&
      /^(?:FY)?[1-9]\d{3}(?:-Q[1-4])?$/.test(f.period)), 'invalid-ratio-declarations');
    const [b,c,d]=fields;
    check(b.role==='numerator'&&c.role==='denominator'&&d.role==='ratio'&&
      ['USD','EUR','GBP','INR','count','units'].includes(b.unit)&&b.unit===c.unit&&
      [1,1000,1000000,1000000000].includes(b.scale)&&b.scale===c.scale&&
      d.unit==='ratio'&&d.scale===1&&b.period===c.period&&c.period===d.period,'ratio-dimension-mismatch');
    // Recognizable monetary headers require an explicit same currency.
    check(numerator!=='profit'||['USD','EUR','GBP','INR'].includes(b.unit),'ratio-dimension-mismatch');
    const {zip,profile,selection}=await openReview(blob);
    check(profile==='excel-native-general','unsupported-ratio-profile');
    check(JSON.stringify(request.selection) === JSON.stringify(selection),'selection-mismatch');
    const audit=desktopTable(await excelParts(zip,request.rowCount),request);
    // Only verified D is exposed. Never leak operands, formula text, source
    // bytes, names or a chart-compatible receipt.
    return freeze({kind:'verifiedSameUnitRatioReadOnly',status:'verified-read-only',canApply:false,
      profile:request.profile,sourceProfile:profile,sourceSHA256:selection.sourceSHA256,
      sourceBytes:Object.getOwnPropertyDescriptor(Blob.prototype,'size').get.call(blob),
      operation:'divide',categoryHeader:headers[0],metricHeader:headers[3],
      operandUnit:b.unit,operandScale:b.scale,unit:'ratio',scale:1,period:d.period,rowCount:request.rowCount,
      rows:audit.map(r=>({category:r.label,sourceCell:r.address,value:r.recomputed})),
      precision:'Exact decimal millionths and independent binary64 division agree with every saved D. A raw dimensionless ratio, not percentage formatting, source truth or freshness.'});
  } catch(error) { return Object.freeze({status:'held',canApply:false,reason:safeReason(error)}); }
}
// Browser uses the existing private named-metric Worker. Only internal,
// parsed-and-validated worksheet data is sent. No caller-controlled URL.
const browserWorkerUrl = './metric-dependencies-worker.js?v=a715ef6a9e3a';
function safeReason(error) {
  return typeof error?.message === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(error.message)
    ? error.message : 'review-unavailable';
}
async function browserResidual(source, request) {
  const owner = {projectId:'project:local-workbook-review',slideId:'slide:local',
    tableId:source.schema.tableId,planId:'plan:residual'};
  const requestId = 'request:'+root.crypto.randomUUID().toLowerCase();
  const envelope = {version:1,kind:'bind',owner,requestId,revision:source.schema.revision,source,request};
  const worker = new root.Worker(browserWorkerUrl);
  try {
    const send = kind => new Promise((resolve,reject)=>{
      const timeout = setTimeout(()=>finish(Error('residual-timeout')),12000);
      function finish(err,value) {
        clearTimeout(timeout);
        worker.onmessage = worker.onerror = worker.onmessageerror = null;
        if(err) reject(err); else resolve(value);
      }
      worker.onerror = worker.onmessageerror = () => finish(Error('residual-unavailable'));
      worker.onmessage = event => {
        try {
          const raw = event.data;
          check(typeof raw==='string' && raw.length<=4*1024*1024,'invalid-receipt');
          const r = JSON.parse(raw);
          check(JSON.stringify(r)===raw && r.canApply===false,'invalid-receipt');
          if(r.status==='held') throw Error(safeReason({message:r.reason}));
          const status = kind==='bind' ? 'bound' : 'verified';
          check(r.status===status && r.requestId===requestId && r.revision===envelope.revision &&
            JSON.stringify(r.owner)===JSON.stringify(owner),'invalid-receipt');
          finish(null,r);
        } catch(e) {finish(e)}
      };
      try {worker.postMessage(JSON.stringify({...envelope,kind}));} catch(e) {finish(e)}
    });
    await send('bind');
    const receipt = await send('preview');
    return receipt.audit;
  } finally { worker.terminate(); }
}
const api = Object.freeze({inspectReview,review,reviewMultiplication,reviewRatio,verifyLinkedDifference});
if (common) module.exports = api; else root.ChartformCalculatedWorksheetReview = api;
})(globalThis);
