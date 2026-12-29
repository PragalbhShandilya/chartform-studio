'use strict';
// Browser branch under a classic-script VM with genuine WebCrypto, the same
// ZIP/DOM adapter as Node regression, and a new private Worker-receiver realm
// per request. This is not mounted Chrome/Safari or a performance test.
require('./two-source-test-dom.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {webcrypto,createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
const reviewed=require('../xlsx-formula-review.js');
const XLSX=require('../vendor/xlsx.full.min.js');
let created=0,terminated=0;
function content(name,version) {
 const bytes=fs.readFileSync(path.join(root,name));
 if(version) assert.equal(createHash('sha256').update(bytes).digest('hex').slice(0,12),version);
 return bytes.toString('utf8');
}
class PrivateWorker {
 constructor(url) {
   const [name,version]=url.split('?v=');
   assert.equal(name,'./metric-dependencies-worker.js');assert(version);
   this.messages=0;created++;
   const box={TextEncoder,postMessage:data=>queueMicrotask(()=>this.onmessage?.({data}))};
   box.self=box;
   const context=vm.createContext(box);
   box.importScripts=(...files)=>{
    for(const f of files) {
      const [p,v]=f.split('?v=');
      assert(['./aggregate-arithmetic.js','./metric-formulas.js','./metric-dependencies.js'].includes(p));
      vm.runInContext(content(p,v),context,{filename:p});
    }
   };
   vm.runInContext(content(name,version),context,{filename:name});this.box=box;
 }
 postMessage(raw){assert.equal(typeof raw,'string');this.messages++;this.box.onmessage({data:raw});}
 terminate(){assert(this.messages===1||this.messages===2);this.box=null;terminated++}
}
const sandbox={TextEncoder,TextDecoder,Uint8Array,Blob,File,crypto:webcrypto,Worker:PrivateWorker,setTimeout,clearTimeout,
 PptxImport:require('../pptx-import.js'),PptxNativeWorkbook:require('../pptx-native-workbook.js'),PptxRevision:require('../pptx-revise.js')};
const browser=vm.createContext(sandbox);
for(const name of ['xlsx-excel-formula-profile.js','xlsx-formula-review.js']) vm.runInContext(content(name),browser,{filename:name});
const api=sandbox.ChartformCalculatedWorksheetReview;
const headers=['Month','Revenue','Cost','Profit'], fields=headers.slice(1).map(column=>({column,unit:'USD',scale:1,period:'FY2026'}));
function generated(data) {
 const wb=XLSX.utils.book_new(),ws=XLSX.utils.aoa_to_sheet([headers,...data]);
 data.forEach((_,i)=>ws['D'+(i+2)].f='B'+(i+2)+'-C'+(i+2));
 XLSX.utils.book_append_sheet(wb,ws,'Monthly');
 return new Blob([XLSX.write(wb,{type:'buffer',bookType:'xlsx',compression:true})]);
}
const canonical=x=>JSON.parse(JSON.stringify(x));
async function parity(file,profile,rows,rating) {
 const [a,b]=await Promise.all([reviewed.inspectReview(file),api.inspectReview(file)]);
 assert.deepEqual(canonical(a),canonical(b));assert.equal(b.profile,profile);
 const req={selection:b.selection,headers,fields,operation:'subtract',rowCount:rows};
 const [r,s]=await Promise.all([reviewed.review(file,JSON.stringify(req)),api.review(file,JSON.stringify(req))]);
 assert.deepEqual(canonical(r),canonical(s));assert.equal(s.status,rating);assert.equal(s.canApply,false);
 return {selection:b.selection,audit:s.audit};
}
(async()=>{
 const local=new Blob([fs.readFileSync(path.join(root,'tests/fixtures/excel-formula-minimal.xlsx'))]);
 const native=await parity(local,'excel-native-general',3,'review-required');
 assert.deepEqual(canonical(native.audit).map(x=>x.recomputed),[40,.05,-3.75]);
 const ordinary=generated([['Jan',.1,.05,.05],['Feb',2,2,0]]);
 const sheet=await parity(ordinary,'sheetjs-0.20.3',2,'review-required');
 assert.deepEqual(canonical(sheet.audit).map(x=>x.recomputed),[.05,0]);
 await parity(generated([['Jan',100,60,45]]),'sheetjs-0.20.3',1,'held');
 assert.equal(created,2);assert.equal(terminated,created);
 const req={selection:native.selection,headers,fields,operation:'subtract',rowCount:3};
 const stale=await api.review(ordinary,JSON.stringify(req));
 assert.equal(stale.status,'held');assert.equal(stale.canApply,false);assert.deepEqual(Object.keys(stale).sort(),['canApply','reason','status']);
 assert.equal(created,2);
 console.log('Browser WebCrypto + private metric Worker adapter parity passed; native/SheetJS positive, stale cache/source held. No browser mount claimed.');
})().catch(e=>{console.error(e);process.exitCode=1});
