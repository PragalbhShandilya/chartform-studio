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
const C=require('../xlsx-calculated-chart.js'),F=require('../xlsx-calculated-refresh.js');
(async()=>{
 const oldData=[['Jan',100,60,40],['Feb',5,5,0],['Mar',-5,5,-10]],nextData=[['Jan',110,60,50],['Feb',5,5,0],['Mar',-8,5,-13]];
 async function source(data,period='FY2026',op='subtract',declarations={}){const f=await file(packageParts(data,op)),{selection}=await inspectReview(f);return {f,raw:JSON.stringify({selection,headers,fields:fields.map(x=>({...x,period,...declarations})),operation:op,rowCount:data.length})}}
 const a=await source(oldData),b=await source(nextData,'FY2027'),old=await C.projectReview(a.f,a.raw),d=old.projection;
 const mk=()=>({...structuredClone(d),type:'bar',locked:false,skipPresentation:false,infographic:null,sourceLinks:[],sourceRows:[],dataBases:[],markers:[],overlays:[],motion:'none',link:'',sourceRetrievedAt:'',webDataEdited:false,valueMin:'',valueMax:'',color:'#ffaa11',elementPositions:{title:{x:20,y:40}}});
 const yes=()=>true,opts=(current=yes)=>({approveRefresh:true,approveFreshPeriod:true,current});
 const run=(p=mk(),oldFile=a,freshFile=b,current=yes)=>F.review(p,oldFile.f,oldFile.raw,freshFile.f,freshFile.raw,current);
 function hold(r){assert.equal(r.status,'held');assert.equal(r.canApply,false);assert.deepEqual(Object.keys(r).sort(),['canApply','reason','status'])}
 const p=mk(),before=structuredClone(p),r=await run(p);assert.equal(r.status,'review-required');assert.equal(r.changedCells,2);assert.deepEqual(r.diff.map(x=>[x.category,x.cell,x.before,x.after]),[['Jan','D2',40,50],['Feb','D3',0,0],['Mar','D4',-10,-13]]);assert.equal(r.priorPeriod,'FY2026');assert.equal(r.freshPeriod,'FY2027');assert.deepEqual(p,before);
 const patch=await F.confirm(r,opts());assert.equal(patch.status,'authorized');assert.deepEqual(Object.keys(patch.patch).sort(),['queryAudit','rows','sourceNote','subtitle']);assert(Object.isFrozen(patch.patch.rows[0]));assert.equal(patch.patch.queryAudit.calculatedWorksheet.sourceSHA256,await digest(b.f));assert.deepEqual(patch.patch.rows,[['Jan',50],['Feb',0],['Mar',-13]]);
 for(const s of ['Revenue','Cost','B2-C2','precedents','synthetic.xlsx','arrayBuffer','cache.raw'])assert(!JSON.stringify(patch).includes(s),s);
 assert.deepEqual(p,before);assert.strictEqual(F.take(p,patch,yes),patch);hold(F.take(p,patch,yes));hold(await F.confirm(r,opts()));
 const merged={...p,...patch.patch};assert.strictEqual(merged.elementPositions,p.elementPositions);assert.strictEqual(merged.color,p.color);
 const negatives=[];async function check(name,p,prior=a,fresh=b){hold(await run(p,prior,fresh));negatives.push(name)}
 await check('edited prior value',{...mk(),rows:[['Jan',41],['Feb',0],['Mar',-10]]});await check('tampered digest',{...mk(),queryAudit:{calculatedWorksheet:{...d.queryAudit.calculatedWorksheet,sourceSHA256:'0'.repeat(64)}}});await check('other old bytes',mk(),await source([['Jan',101,60,41],...oldData.slice(1)]));await check('same period',mk(),a,await source(nextData));await check('raw row reorder',mk(),a,await source([...nextData].reverse(),'FY2027'));await check('changed cohort',mk(),a,await source([['Apr',110,60,50],...nextData.slice(1)],'FY2027'));await check('operation mismatch',mk(),a,await source([['Jan',110,60,170],['Feb',5,5,10],['Mar',-8,5,-3]],'FY2027','add'));await check('unit mismatch',mk(),a,await source(nextData,'FY2027','subtract',{unit:'EUR'}));await check('scale mismatch',mk(),a,await source(nextData,'FY2027','subtract',{scale:1000}));await check('stale cache',mk(),a,await source([['Jan',110,60,51],...nextData.slice(1)],'FY2027'));await check('blank cache',mk(),a,await source([['Jan',110,60,''],...nextData.slice(1)],'FY2027'));await check('locked',{...mk(),locked:true});await check('overlay',{...mk(),overlays:[{text:'stale'}]});await check('explicit axis bound',{...mk(),valueMax:'45'});await check('edited source title',{...mk(),title:'new'});await check('same source object',mk(),a,a);await check('hidden series',{...mk(),hiddenLegends:[0]});await check('detached legend',{...mk(),detachedLegends:{0:true}});await check('renamed legend',{...mk(),legendNames:{0:'Wrong metric'}});await check('retained motion binding',{...mk(),motionElements:{0:{duration:1}}});
 let active=true;const c=()=>active,s=mk(),re=await run(s,a,b,c);active=false;hold(await F.confirm(re,opts(c)));negatives.push('late withdrawal');const u=mk(),ur=await run(u);u.elementPositions.title.x++;hold(await F.confirm(ur,opts()));negatives.push('stale styling graph');const t=mk(),tr=await run(t);const changed=await F.confirm(tr,opts());t.rows[0][1]=0;hold(F.take(t,changed,yes));negatives.push('stale take');const k=mk(),kr=await run(k);hold(await F.confirm(kr,{...opts(),approveFreshPeriod:false}));hold(await F.confirm(kr,opts()));negatives.push('declined consumes');
 const equalNext=await source(oldData.map(([x,n,c,d])=>[x,n+1,c+1,d]),'FY2027'),q=await run(mk(),a,equalNext);assert.equal(q.status,'review-required');assert.equal(q.changedCells,0);assert.equal((await F.confirm(q,opts())).status,'authorized');
 console.log('PASS calculated refresh: signed/zero native D changes, provenance-only period, one-shot approval, '+negatives.length+' holds: '+negatives.join('; '));
})().catch(e=>{console.error(e);process.exitCode=1});
