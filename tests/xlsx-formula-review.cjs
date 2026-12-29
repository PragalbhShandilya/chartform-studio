'use strict';
// Native OOXML packages, in memory only. Use the existing test DOM and
// memoize exact XML strings so repeated metadata needs one Python parse.
require('./two-source-test-dom.cjs');
const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
const { createHash } = require('node:crypto');
const { inspectReview, review } = require('../xlsx-formula-review.js');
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
// Real output of the repository's pinned writer, not XML constructed to fit
// the verifier. The writer stores the supplied cache, not a recalculation.
function generated(data,op='subtract',title='Monthly data',customize=()=>{}) {
  const workbook = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([headers,...data]);
  data.forEach((_,i) => {
    const n = i+2;
    ws['D'+n].f = op === 'sum' ? 'SUM(B'+n+':C'+n+')' : 'B'+n+(op === 'add' ? '+' : '-')+'C'+n;
  });
  XLSX.utils.book_append_sheet(workbook,ws,title);
  customize(workbook,ws);
  return new Blob([XLSX.write(workbook,{type:'buffer',bookType:'xlsx',compression:true})]);
}
async function writerProof() {
  assert.equal(XLSX.version,'0.20.3');
  const data = [['Jan',100,60,40],['Feb',0.1,0.05,0.05],['Mar',-0.1,-0.05,-0.05],['Apr',0.01,0.01,0]];
  const input = generated(data);
  const discovery = await inspectReview(input);
  frozen(discovery);
  const {selection} = discovery;
  assert.equal(discovery.profile,'sheetjs-0.20.3');
  assert.equal(selection.name,'Monthly data');
  assert.equal(selection.sourceSHA256,await digest(input));
  const req = {selection,headers,fields,operation:'subtract',rowCount:data.length};
  const audit = await review(input,JSON.stringify(req));
  assert.equal(audit.status,'review-required',audit.reason);
  assert.equal(audit.canApply,false);
  frozen(audit);
  assert.deepEqual(audit.audit.map(x=>x.decimalMicros),['40000000','50000','-50000','0']);
  assert.equal(audit.audit[1].precedents[0].raw,'0.1');
  assert.equal(await digest(input),selection.sourceSHA256);
  await assert.rejects(W.inspect(new File([input],'synthetic.xlsx')),/Unsupported workbook parts/);

  // Python's ZIP and XML readers independently recover the generated cells.
  const verify = require('node:child_process').spawnSync('python3',['-B','-c',[
    'import sys,io,zipfile,xml.etree.ElementTree as E,json',
    'from decimal import Decimal',
    'z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))',
    'assert len(z.namelist())==10 and z.testzip() is None',
    'root=E.fromstring(z.read("xl/worksheets/sheet1.xml"))',
    'out=[]',
    'for n,row in enumerate(root.findall("{*}sheetData/{*}row")[1:],2):',
    ' a,b,c,d=list(row)',
    ' assert [x.get("r") for x in row]==[k+str(n) for k in "ABCD"]',
    ' assert d.findtext("{*}f")==f"B{n}-C{n}"',
    ' x,y,v=[t.findtext("{*}v") for t in (b,c,d)]',
    ' assert Decimal(x)-Decimal(y)==Decimal(v) and float(x)-float(y)==float(v)',
    ' out.append([a.findtext("{*}v"),float(x),float(y),float(v)])',
    'print(json.dumps(out))'
  ].join('\n')],{input:Buffer.from(await input.arrayBuffer())});
  assert.equal(verify.status,0,String(verify.stderr));
  assert.deepEqual(JSON.parse(verify.stdout),data);

  for (const operation of ['add','sum']) {
    const good = generated([['A',0.05,0.05,0.10]],operation,'Q1');
    const request = {...req,selection:(await inspectReview(good)).selection,rowCount:1,operation};
    const ok = await review(good,JSON.stringify(request));
    assert.equal(ok.status,'review-required',ok.reason);
    assert.equal(ok.audit[0].decimalMicros,'100000');
    const bad = generated([['A',0.1,0.2,0.3]],operation,'Q1');
    held(await review(bad,JSON.stringify({...request,selection:(await inspectReview(bad)).selection})),'binary64-disagreement');
  }
  // Opposite failure: Number subtraction cannot see the penny fraction.
  assert.equal(100000000000000-0.001,100000000000000);
  const rounded = generated([['A',100000000000000,0.001,100000000000000]]);
  held(await review(rounded,JSON.stringify({...req,selection:(await inspectReview(rounded)).selection,rowCount:1})),'stale-cache');
  const stale = generated([['A',100,60,45]]);
  held(await review(stale,JSON.stringify(req)),'selection-mismatch');
  held(await review(stale,JSON.stringify({...req,selection:(await inspectReview(stale)).selection,rowCount:1})),'stale-cache');
  for (const customize of [
    (book,ws)=>{ws['!rows']=[{},{hidden:true}];},
    (book,ws)=>{ws['!cols']=[{},{hidden:true}];},
    (book,ws)=>{ws['!autofilter']={ref:'A1:D5'};},
    (book,ws)=>{ws.D2.z='0.00%';},
    (book,ws)=>{ws.D3.f='B2-C2';},
    (book,ws)=>{ws.B2.f='50+50';},
    (book,ws)=>{ws.D3.F='D3:D4';},
    book=>XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([[1]]),'Other')
  ]) {
    const changed = generated(data,'subtract','Monthly data',customize);
    held(await review(changed,JSON.stringify({...req,selection:{...selection,sourceSHA256:await digest(changed)}})));
  }
  const original = await ctx.JSZip.loadAsync(new Uint8Array(await input.arrayBuffer()));
  const parts = {};
  for (const [path,entry] of Object.entries(original.files)) parts[path] = await entry.async('string');
  async function alter(part,a,b) {
    const xml = parts[part].replace(a,b);
    assert.notEqual(xml,parts[part]);
    const changed = await file({...parts,[part]:xml});
    const current = {...selection,sourceSHA256:await digest(changed)};
    return review(changed,JSON.stringify({...req,selection:current}));
  }
  const padded = await alter(sheet,'<v>0.1</v>','<v>0.10</v>');
  assert.equal(padded.status,'review-required',padded.reason);
  assert.equal(padded.audit[1].precedents[0].raw,'0.10');
  for (const [part,a,b] of [
    [book,'<sheet name=','<sheet state="hidden" name='],
    [book,'<sheets>','<definedNames/><sheets>'],
    ['docProps/app.xml','Monthly data','Other'],
    ['docProps/core.xml','coreProperties','otherProperties'],
    ['xl/styles.xml','numFmtId="0"','numFmtId="9"'],
    ['xl/metadata.xml','fDynamic="1"','fDynamic="0"'],
    ['xl/theme/theme1.xml','<a:theme ','<a:theme hidden="1" '],
    ['[Content_Types].xml','sheet.main+xml','sheet.macroEnabled.main+xml'],
    ['_rels/.rels','xl/workbook.xml','xl/workbook2.xml'],
    [links,'Target="styles.xml"','TargetMode="External" Target="styles.xml"'],
    [sheet,'sqref="A1:D5"','sqref="A1:D4"'],[sheet,'numberStoredAsText','formula'],
    [sheet,'r="D2"','r="D2" cm="1"'],[sheet,'r="B2"','r="B2" s="0"'],
    [sheet,'<f>','<f t="shared" si="1">'],[sheet,'<f>','<f t="array">'],
    [sheet,'<v>40</v>',''],[sheet,'<v>40</v>','<v>40.000000000000001</v>'],
    [sheet,'<v>0</v>','<v>-0.00</v>'],[sheet,'<v>0.1</v>','<v>1e-1</v>'],
    [sheet,'B2-C2','NOW()'],[sheet,'r="C2"','r="B2"'],
    [sheet,'<row r="2"','<row r="2" hidden="1"'],[sheet,'<sheetData>','<autoFilter ref="A1:D5"/><sheetData>']
  ]) held(await alter(part,a,b));
  console.log('Bundled SheetJS 0.20.3 native profile and independent Python ZIP/XML/Decimal passed. Both directions of arithmetic disagreement held.');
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
  assert.deepEqual(await inspectReview(f),{profile:'minimal',selection});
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
  await writerProof();
  console.log('Total held across both profiles: '+holds);
})().catch(error=>{console.error(error);process.exitCode=1;});
