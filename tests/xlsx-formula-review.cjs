'use strict';
// Native OOXML packages, in memory only. Use the existing test DOM and
// memoize exact XML strings so repeated metadata needs one Python parse.
require('./two-source-test-dom.cjs');
const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
const { createHash } = require('node:crypto');
const { review } = require('../xlsx-formula-review.js');
const W = require('../pptx-native-workbook.js');
const XLSX = require('../vendor/xlsx.full.min.js');
const dom = new DOMParser(), docs = new Map();
global.DOMParser = class {
  parseFromString(s,t) {
    if (!docs.has(s)) docs.set(s,dom.parseFromString(s,t));
    return docs.get(s);
  }
};
const ctx = vm.createContext({ArrayBuffer,Blob,Uint8Array,TextEncoder,TextDecoder,atob,btoa,console,setTimeout,clearTimeout});
ctx.window = ctx;
ctx.navigator = {userAgent:''};
ctx.document = {createElement:()=>({remove(){}}),head:{append(){}}};
vm.runInContext(fs.readFileSync('vendor/pptxgen.bundle.js','utf8'),ctx);
const S = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const P = 'http://schemas.openxmlformats.org/package/2006/relationships';
const T = 'http://schemas.openxmlformats.org/package/2006/content-types';
const CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
const headers = ['Month','Revenue','Cost','Profit'];
const fields = headers.slice(1).map(column=>({column,unit:'USD',scale:1,period:'FY2026'}));
const label = (r,x) => '<c r="'+r+'" t="inlineStr"><is><t>'+x+'</t></is></c>';
const lit = (r,x) => '<c r="'+r+'"><v>'+x+'</v></c>';
const sheet = 'xl/worksheets/sheet1.xml', book = 'xl/workbook.xml', links = 'xl/_rels/workbook.xml.rels';
function packageParts(data=[['Jan',100,60,40],['Feb',-5,5,-10]], operation='subtract') {
  const rows = data.map(([key,b,c,d],i) => {
    const n = i+2;
    const f = {subtract:'B'+n+'-C'+n,add:'B'+n+'+C'+n,sum:'SUM(B'+n+':C'+n+')'}[operation];
    return '<row r="'+n+'">'+label('A'+n,key)+lit('B'+n,b)+lit('C'+n,c)+
      '<c r="D'+n+'" t="n"><f>'+f+'</f><v>'+d+'</v></c></row>';
  });
  return {
    '[Content_Types].xml':'<Types xmlns="'+T+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="'+CT+'sheet.main+xml"/><Override PartName="/'+sheet+'" ContentType="'+CT+'worksheet+xml"/></Types>',
    '_rels/.rels':'<Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    [book]:'<workbook xmlns="'+S+'" xmlns:r="'+R+'"><sheets><sheet name="Monthly" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="191029"/></workbook>',
    [links]:'<Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    [sheet]:'<worksheet xmlns="'+S+'"><dimension ref="A1:D'+(1+rows.length)+'"/><sheetData><row r="1">'+headers.map((h,i)=>label('ABCD'[i]+'1',h)).join('')+'</row>'+rows.join('')+'</sheetData></worksheet>'
  };
}
async function file(parts) {
  const z = new ctx.JSZip();
  for (const [path,xml] of Object.entries(parts)) z.file(path,xml);
  return new File([await z.generateAsync({type:'uint8array',compression:'DEFLATE'})],'synthetic.xlsx');
}
const digest = async f => createHash('sha256').update(new Uint8Array(await f.arrayBuffer())).digest('hex');
let holds = 0;
function held(r,reason) {
  assert.deepEqual(Object.keys(r).sort(),['canApply','reason','status']);
  assert.equal(r.status,'held');
  assert.equal(r.canApply,false);
  assert(Object.isFrozen(r));
  if (reason) assert.equal(r.reason,reason);
  holds++;
}
function frozen(x) {
  if (x && typeof x === 'object') { assert(Object.isFrozen(x)); Object.values(x).forEach(frozen); }
}
(async()=>{
  const parts = packageParts(), f = await file(parts);
  const selection = (await W.inspect(f)).sheets[0];
  const req = {selection,headers,fields,rowCount:2,operation:'subtract'};
  const raw = JSON.stringify(req);
  assert.equal(selection.sourceSHA256,await digest(f));
  // The existing route must keep refusing even this valid cache.
  for (const read of [W.readSelected,W.readSelectedGeneral,W.readSelectedPlainNumberEvidence]) {
    await assert.rejects(read(f,selection),/Formula cells are unsupported/);
  }
  const report = await review(f,raw);
  assert.equal(report.status,'review-required',report.reason);
  assert.equal(report.canApply,false);
  frozen(report);
  assert.equal(await digest(f),selection.sourceSHA256);
  assert.deepEqual(report.audit[0],{label:'Jan',labelAddress:'A2',address:'D2',formula:'B2-C2',
    precedents:[{address:'B2',raw:'100',value:100},{address:'C2',raw:'60',value:60}],
    cache:{address:'D2',raw:'40',value:40},recomputed:40,ticks64:'2560'});
  assert.equal(report.audit[1].recomputed,-10);
  const parsed = XLSX.read(new Uint8Array(await f.arrayBuffer()),{type:'array'}).Sheets.Monthly;
  assert.deepEqual([parsed.B2.v,parsed.C2.v,parsed.D2.f,parsed.D2.v],[100,60,'B2-C2',40]);
  const literal = await file({...parts,[sheet]:parts[sheet].replaceAll(/<f>[^<]+<\/f>/g,'')});
  const table = await W.readSelected(literal,(await W.inspect(literal)).sheets[0]);
  assert.deepEqual(table.rows,[['Jan','100','60','40'],['Feb','-5','5','-10']]);
  console.log('Native XLSX and independent SheetJS read passed. Existing literal reader still rejects formulas.');
  async function fresh(parts,patch={}) {
    // Rebind the real bytes for every mutation. Wrong-hash refusals cannot
    // make invalid formula, physical cell or metadata tests pass by accident.
    const changed = await file(parts);
    const current = {...selection,sourceSHA256:await digest(changed)};
    return review(changed,JSON.stringify({...req,selection:current,...patch}));
  }
  for (const operation of ['subtract','add','sum']) {
    const data = [['A',0,0,'0.0'],['B','0.015625','0.5',operation==='subtract'?'-0.484375':'0.515625'],
      ['C',999999999999999,0,999999999999999]];
    const r = await fresh(packageParts(data,operation),{operation,rowCount:3});
    assert.equal(r.status,'review-required',r.reason);
    assert.deepEqual(r.audit.map(x=>x.recomputed),data.map(x=>Number(x[3])));
    assert.equal(r.audit[0].cache.raw,'0.0');
  }
  const many = Array.from({length:500},(_,i)=>['Row '+i,i,1,i-1]);
  assert.equal((await fresh(packageParts(many),{rowCount:500})).audit.at(-1).formula,'B501-C501');
  const replace = (path,a,b) => {
    const next = parts[path].replace(a,b);
    assert.notEqual(next,parts[path]);
    return {...parts,[path]:next};
  };
  const stale = replace(sheet,'<v>40</v>','<v>45</v>');
  held(await fresh(stale),'stale-cache');
  held(await fresh(replace(sheet,'<v>60</v>','<v>55</v>')),'stale-cache');
  held(await fresh({...stale,[sheet]:stale[sheet].replace('<v>-10</v>','<v>-15</v>')}),'stale-cache');
  held(await review(await file(stale),raw),'selection-mismatch');
  held(await fresh(replace(sheet,'<v>40</v>','')),'missing-cache');
  held(await fresh(replace(sheet,'<v>40</v>','<v/>')),'missing-cache');
  held(await fresh(replace(sheet,'<f>B2-C2</f>','')),'formula-required');
  held(await fresh(replace(sheet,'<v>40</v>','<v>40</v><v>40</v>')),'ambiguous-cache');
  held(await fresh(replace(book,'name="Monthly"','name="Invalid/Sheet"')),'invalid-sheet-name');
  for (const bad of ['B2+B2','B2-C3','B3-C2','B2-D2','B2-C20','B2:C2','B2+C2','SUM(B2:C3)',
    'SUM(SUM(B2:C2))','B2/2','B2 - C2','=$B$2-C2','Sheet2!B2-C2','[Book.xlsx]Sheet!B2','NOW()','DefinedName','']) {
    held(await fresh(replace(sheet,'B2-C2',bad)),'unexpected-formula');
  }
  for (const [from,to] of [
    ['<v>40</v>','<v><v>40</v></v>'],['<f>','<f t="array">'],['<f>','<f t="shared" si="1">'],
    ['<f>','<f t="dataTable">'],['<f>','<f ca="1">'],['<f>','<f xmlns="urn:other">'],
    ['<f>','<f>B2-C2</f><f>'],['<v>100</v>','<f>50+50</f><v>100</v>'],
    ['<v>100</v>','<v/>'],['<v>100</v>',''],['<v>100</v>','<v>100</v><v>100</v>'],
    ['r="B2"','r="B2" t="str"'],['r="D2"','r="D2" cm="1"'],['r="B2"','r="B2" s="1"'],
    ['r="C2"','r="B2"'],['r="C2"','r="C3"'],['r="D3"','r="D2"'],['A1:D3','A1:D2'],
    ['>Feb<','>Jan<'],['<row r="2"','<row r="3"'],['<row r="2"','<row hidden="1" r="2"'],
    ['<row r="2"','<row r="2" ht="0"'],['<row r="2"','<row xmlns:q="urn:q" q:hidden="1" r="2"'],
    ['<sheetData>','<cols><col min="2" max="2" hidden="1"/></cols><sheetData>'],
    ['</sheetData>','</sheetData><autoFilter ref="A1:D3"/>'],['</sheetData>','</sheetData><c r="B2"><v>999</v></c>'],
    ['<sheetData>','<sheetFormatPr zeroHeight="1"/><sheetData>'],['<sheetData>','<sheetPr filterMode="1"/><sheetData>']
  ]) held(await fresh(replace(sheet,from,to)));
  for (const [a,b,c] of [['-0',0,0],[1,1,'-0.00'],[0.5,'-0',0.5],['0.1','0.1',0],
    [1,0,'1.00000000000000001'],['1e309',1,1],['1e-999',0,0],['9007199254740993',0,'9007199254740992'],
    [0,0,'NaN'],[1,0,'Infinity'],['1.0000001',0,1],['',0,0]]) {
    held(await fresh(packageParts([['A',a,b,c]]),{rowCount:1}));
  }
  for (const [part,from,to] of [
    [book,'<sheets>','<definedNames/><sheets>'],[book,'<sheet ','<sheet state="hidden" '],
    [book,'<calcPr ','<calcPr fullPrecision="0" '],[book,'<calcPr ','<calcPr calcMode="manual" '],
    [links,'<Relationship ','<Relationship TargetMode="External" '],[links,'sheet1.xml','sheet2.xml'],
    [book,'</sheets>','<sheet name="Second" sheetId="2" r:id="rId2"/></sheets>']
  ]) held(await fresh(replace(part,from,to)));
  for (const path of ['xl/styles.xml','xl/calcChain.xml','xl/vbaProject.bin','xl/externalLinks/externalLink1.xml','xl/worksheets/SHEET1.xml']) {
    held(await fresh({...parts,[path]:'<unexpected/>'}),'unsupported-part');
  }
  for (const patch of [{selection:{...selection,name:'Other'}},{selection:null},{rowCount:1},{rowCount:501},
    {headers:headers.slice().reverse()},{operation:'execute'},{fields:fields.slice(0,2)},{fields:[]},{extra:true}]) {
    held(await review(f,JSON.stringify({...req,...patch})));
  }
  for (const [k,v] of [['period','FY2025'],['scale',1000],['unit','EUR'],['unit','%'],['unit',''],['column','Elsewhere']]) {
    const changed = structuredClone(req);
    changed.fields[1][k] = v;
    held(await review(f,JSON.stringify(changed)));
  }
  // Review consumes a native immutable byte snapshot and a primitive request.
  const copy = new Uint8Array(await f.arrayBuffer());
  const pending = review(new Blob([copy]),raw);
  copy.fill(0);
  assert.deepEqual(await pending,report);
  let calls = 0;
  held(await review({arrayBuffer(){calls++;}},raw));
  assert.equal(calls,0);
  held(await review(f,raw.replace('"rowCount":2','"rowCount":2,"rowCount":2')));
  held(await review(f,{toJSON(){throw Error('never call')}}),'invalid-request');
  console.log('All three expressions, zero, signed amounts, exact fractions and 500 rows passed. Held '+holds+' cases with no partial audit.');
})().catch(error=>{console.error(error);process.exitCode=1;});
