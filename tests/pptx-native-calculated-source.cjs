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
const Native=require('../pptx-native-calculated-source.js'),Revision=require('../pptx-revise.js');
(async()=>{
 const makeDeck=async({values=[40,1,-10],categories=['Jan','Feb','Mar'],name='Profit',extraSeries=false,hidden=false,chartType='bar',barDir='col',min=-100,max=100}={})=>{const g=new ctx.PptxGenJS();g.layout='LAYOUT_WIDE';const slide=g.addSlide();slide.hidden=hidden;slide.addText('Original title and source wording',{x:.4,y:.2,w:10,h:.5,fontSize:24});const series=[{name,labels:categories,values}];if(extraSeries)series.push({name:'Plan',labels:categories,values:[25,0,-5]});slide.addChart(chartType,series,{x:.4,y:1.3,w:12,h:5,barDir,showLegend:false,chartColors:['3366AA'],valAxisMinVal:min,valAxisMaxVal:max});const other=g.addSlide();other.addText('Unchanged slide',{x:.4,y:.2,w:10,h:.5});return new File([await g.write({outputType:'uint8array',compression:true})],'synthetic.pptx',{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'})};
 async function source(data,period='FY2027',op='subtract',declarations={}){const f=await file(packageParts(data,op)),{selection}=await inspectReview(f);return {f,raw:JSON.stringify({selection,headers,fields:fields.map(x=>({...x,period,...declarations})),operation:op,rowCount:data.length})}}
 const newData=[['Jan',110,60,50],['Feb',5,5,0],['Mar',-8,5,-13]],a=await source(newData),deck=await makeDeck(),plan=await Revision.preview(deck,1),yes=()=>true;
 const bind=(p=plan)=>({identity:p.identity,seriesId:p.series[0].id,seriesName:p.series[0].name,formula:p.series[0].formula,chartUnit:'USD',chartScale:1,chartPeriod:'FY2027',confirmBasis:true});
 const run=(d=deck,s=a,b=bind(),current=yes)=>Native.review(d,s.f,s.raw,b,current);
 const options=(r,current=yes)=>({approved:true,approveUnchangedText:true,selectedIds:r.candidates.map(c=>c.id),current});const zip=ctx.JSZip;
 const originalSHA=await digest(deck),sourceSHA=await digest(a.f);const r=await run();assert.equal(r.status,'review-required',JSON.stringify(r));assert.equal(r.canApply,false);assert.equal(r.source.sourceSHA256,sourceSHA);assert.notEqual(r.source.projectionSHA256,sourceSHA);assert.deepEqual(r.candidates.map(c=>[c.category,c.sourceCell,c.before,c.after,c.checked]),[['Jan','D2',40,50,false],['Feb','D3',1,0,false],['Mar','D4',-10,-13,false]]);assert.doesNotMatch(JSON.stringify(r),/Revenue|Cost|B2-C2|precedents|synthetic.xlsx/);
 const result=await Native.revise(r,options(r),{JSZip:zip});assert.equal(result.status,'revised',JSON.stringify(result));assert.deepEqual(result.changedParts,[plan.identity.chartPart,plan.identity.workbookPart]);assert.equal(result.changedWorkbookParts.length,1);assert.equal(await digest(deck),originalSHA);assert.equal(await digest(a.f),sourceSHA);
 const afterFile=new File([result.file],'result.pptx'),after=await Revision.preview(afterFile,1);assert.deepEqual(after.series[0].values,[50,0,-13]);assert.deepEqual(after.series[0].sourceErrors,[null,null,null]);
 const beforeZip=await zip.loadAsync(new Uint8Array(await deck.arrayBuffer())),afterZip=await zip.loadAsync(new Uint8Array(await result.file.arrayBuffer()));assert.deepEqual(Object.keys(beforeZip.files).sort(),Object.keys(afterZip.files).sort());for(const n of Object.keys(beforeZip.files))if(!beforeZip.files[n].dir&&!result.changedParts.includes(n))assert.deepEqual(Buffer.from(await beforeZip.file(n).async('uint8array')),Buffer.from(await afterZip.file(n).async('uint8array')),n);
 const beforeBook=await zip.loadAsync(await beforeZip.file(plan.identity.workbookPart).async('uint8array')),afterBook=await zip.loadAsync(await afterZip.file(plan.identity.workbookPart).async('uint8array'));for(const n of Object.keys(beforeBook.files))if(!beforeBook.files[n].dir&&!result.changedWorkbookParts.includes(n))assert.deepEqual(Buffer.from(await beforeBook.file(n).async('uint8array')),Buffer.from(await afterBook.file(n).async('uint8array')),n);const sheetText=await afterBook.file(result.changedWorkbookParts[0]).async('string');assert.doesNotMatch(sheetText,/Revenue|Cost|B2-C2|<f(?:>|\s)/);
 const negatives=[];function held(n,x){assert.equal(x.status,'held',n);assert.deepEqual(Object.keys(x).sort(),['canApply','reason','status']);negatives.push(n)}
 held('replay',await Native.revise(r,options(r),{JSZip:zip}));
 held('wrong unit',await run(deck,a,{...bind(),chartUnit:'EUR'}));held('wrong scale',await run(deck,a,{...bind(),chartScale:1000}));held('wrong period',await run(deck,a,{...bind(),chartPeriod:'FY2026'}));held('no basis',await run(deck,a,{...bind(),confirmBasis:false}));held('wrong identity',await run(deck,a,{...bind(),identity:{...plan.identity,sha256:'0'.repeat(64)}}));held('wrong series',await run(deck,a,{...bind(),seriesName:'Cost'}));
 for(const [n,data] of [['wrong source order',[...newData].reverse()],['extra category',[...newData,['Apr',2,1,1]]],['stale D cache',[['Jan',110,60,51],...newData.slice(1)]],['missing D cache',[['Jan',110,60,''],...newData.slice(1)]],['source no-op',[['Jan',110,70,40],['Feb',6,5,1],['Mar',-5,5,-10]]]])held(n,await run(deck,await source(data)));
 for(const [n,spec] of [['other series',{extraSeries:true}],['wrong metric',{name:'Revenue'}],['horizontal',{barDir:'bar'}],['line',{chartType:'line'}],['explicit bound',{min:-5,max:45,values:[40,1,-4]}]]){const d=await makeDeck(spec),p=await Revision.preview(d,1);held(n,await run(d,a,bind(p)))}
 let x=await run();held('partial approval',await Native.revise(x,{...options(x),selectedIds:['row-0']},{JSZip:zip}));held('denied receipt consumed',await Native.revise(x,options(x),{JSZip:zip}));x=await run();held('text acknowledgement absent',await Native.revise(x,{...options(x),approveUnchangedText:false},{JSZip:zip}));x=await run();const duplicate=await run();held('later review retires old',await Native.revise(x,options(x),{JSZip:zip}));held('forged receipt',await Native.revise(structuredClone(duplicate),options(duplicate),{JSZip:zip}));let active=true;const current=()=>active;x=await run(deck,a,bind(),current);active=false;held('late scope withdrawal',await Native.revise(x,options(x,current),{JSZip:zip}));const mutable=bind();x=await run(deck,a,mutable);mutable.chartScale=1000;held('changed binding',await Native.revise(x,options(x),{JSZip:zip}));assert.equal(await digest(deck),originalSHA);assert.equal(await digest(a.f),sourceSHA);
 console.log('PASS native calculated source: actual single-series native copy, signed/zero, exact changed parts, '+negatives.length+' holds '+negatives.join('; '));
})().catch(e=>{console.error(e);process.exitCode=1});
