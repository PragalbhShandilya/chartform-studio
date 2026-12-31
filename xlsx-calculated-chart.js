// Separate D-only chart draft authority. Existing worksheet review remains read-only.
// No editable formula objects, Excel links, source changes, provider or Studio mutation.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports,Review=common?require('./xlsx-formula-review.js'):root.ChartformCalculatedWorksheetReview,R=common?require('./pptx-revise.js'):root.PptxRevision,fail=m=>{throw Error(m)},own=(v,k)=>Object.hasOwn(v,k),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const issued=new WeakMap(),latest=new WeakMap(),sizeGet=Object.getOwnPropertyDescriptor(Blob.prototype,'size').get,read=Blob.prototype.arrayBuffer,nameGet=Object.getOwnPropertyDescriptor(File.prototype,'name').get,asyncPrototype=Object.getPrototypeOf(async function(){}),safe=s=>typeof s==='string'&&s.length>0&&s.length<=120&&s.trim()===s&&!/[\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(s);
function actualFile(f){
 if(!f||Object.getPrototypeOf(f)!==File.prototype||Reflect.ownKeys(f).some(k=>typeof k==='string'&&['size','name','arrayBuffer','slice'].includes(k))||f.arrayBuffer!==read)fail('Choose the same exact native local XLSX File');
 const size=sizeGet.call(f),name=nameGet.call(f);if(size<22||size>2*1024*1024||!/\.xlsx$/i.test(name))fail('Choose a bounded local XLSX File');
 return size;
}
function request(raw){if(typeof raw!=='string'||raw.length>4096)fail('Require the exact current primitive worksheet review request');return raw}
function extract(report,size){
 if(!report||report.status!=='review-required'||report.canApply!==false||!['minimal','sheetjs-0.20.3','excel-native-general'].includes(report.profile)||!Number.isSafeInteger(report.rowCount)||report.rowCount<1||report.rowCount>100||report.audit.length!==report.rowCount||report.headers.length!==4||report.headers.some(h=>!safe(h)))fail('Create a new chart from 1–100 complete reviewed calculated rows without truncation');
 const {headers,selection,operation,fields}=report;
 if(!selection||selection.selectable!==true||!safe(selection.name)||typeof selection.sheetId!=='string'||!(/^[a-f0-9]{64}$/).test(selection.sourceSHA256)||!['add','subtract','sum'].includes(operation)||fields.length!==3||fields.some((f,i)=>f.column!==headers[i+1]||!['USD','EUR','GBP','INR'].includes(f.unit)||![1,1000,1000000,1000000000].includes(f.scale)||!/^(?:FY)?[1-9]\d{3}(?:-Q[1-4])?$/.test(f.period)||f.unit!==fields[0].unit||f.scale!==fields[0].scale||f.period!==fields[0].period))fail('Require exact reviewed source identity and matching monetary declarations');
 const seen=new Set(),rows=report.audit.map((r,i)=>{
  const n=i+2,k=r.label?.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
  if(!safe(r.label)||!k||seen.has(k)||r.labelAddress!=='A'+n||r.address!=='D'+n||r.cache.address!==r.address||r.precedents.length!==2||r.precedents[0].address!=='B'+n||r.precedents[1].address!=='C'+n||!R.validNativeNumber(r.recomputed)||Object.is(r.recomputed,-0)||!Object.is(r.recomputed,r.cache.value))fail('Calculated row identity or recomputed value changed');seen.add(k);return [r.label,r.recomputed];
 });
 const f=fields[0],scale=f.scale===1?'1':String(f.scale),unit=f.unit+' × '+scale,period=f.period;
 // Portable snapshot only. No raw worksheet, filename/path, formula text,
 // B/C amounts, source File, or live review/approval in the draft.
 return freeze({kind:'confirmedCalculatedWorksheetChartDraft',chartType:'bar',headers:[headers[0],headers[3]],rows,title:headers[3],subtitle:period,xTitle:headers[0],yTitle:unit,decimals:6,source:'Reviewed local calculation snapshot',sourceNote:'Local reviewed calculation snapshot · '+unit+' · '+period+' (not linked to Excel)',queryAudit:{calculatedWorksheet:{kind:'reviewed-recomputed-d-column',profile:report.profile,sourceSHA256:selection.sourceSHA256,sourceBytes:size,sheet:selection.name,sheetId:selection.sheetId,operation,categoryHeader:headers[0],metricHeader:headers[3],unit:f.unit,scale:f.scale,period,rowCount:report.rowCount,firstResultCell:'D2',lastResultCell:'D'+(report.rowCount+1),precisionBasis:'Exact decimal and binary64 agreement; not cache freshness.'}}});
}
function exactOptions(options){
 const keys=['chartType','confirmNewChart','confirmSnapshot','current'];
 if(!options||Object.getPrototypeOf(options)!==Object.prototype||Reflect.ownKeys(options).length!==keys.length)fail('Explicitly approve a new D-only local chart snapshot');
 const out={};for(const k of keys){const d=Object.getOwnPropertyDescriptor(options,k);if(!d?.enumerable||!own(d,'value'))fail('Explicitly approve a new D-only local chart snapshot');out[k]=d.value}
 if(out.chartType!=='bar'||out.confirmNewChart!==true||out.confirmSnapshot!==true||typeof out.current!=='function'||Object.getPrototypeOf(out.current)===asyncPrototype)fail('Explicitly approve a new column chart from recomputed D only; not an Excel link');
 return out;
}
// UI may replace its *call* to the existing read-only review with this wrapper.
// Returned report is precisely the original report; no changes to its status
// or content, and review of >100 rows remains available read-only.
async function review(file,raw){
 const size=actualFile(file);request(raw);const token={};latest.set(file,token);
 const result=await Review.review(file,raw);
 if(actualFile(file)!==size||latest.get(file)!==token)fail('Source or current review changed during review');
 if(result.status==='review-required')issued.set(result,{file,raw,size,token,used:false});
 return result;
}
function requireEligible(file,raw,result){
 const e=issued.get(result);
 if(!e||e.used||e.file!==file||e.raw!==raw||latest.get(file)!==e.token||e.size!==actualFile(file))fail('Require the exact fresh current issued review and source selection');
 request(raw);return extract(result,e.size);
}
function eligible(file,raw,result){try{requireEligible(file,raw,result);return true}catch{return false}}
async function confirm(file,raw,result,options){
 const e=issued.get(result),draft=requireEligible(file,raw,result),approved=exactOptions(options);
 // Consume before any user callback or async work, including reentrant call.
 e.used=true;
 const check=()=>{const o=exactOptions(options);if(o.current!==approved.current||o.chartType!==approved.chartType||o.confirmNewChart!==approved.confirmNewChart||o.confirmSnapshot!==approved.confirmSnapshot||e.file!==file||e.raw!==raw||latest.get(file)!==e.token||e.size!==actualFile(file))fail('Current selection or approval changed; review again')};
 const current=()=>{check();let yes=false;try{yes=approved.current()}catch{fail('Current owning workspace changed; review again')}if(yes!==true)fail('Current owning workspace changed; review again');check()};
 current();
 const fresh=await Review.review(file,raw);check();
 if(!same(fresh,result))fail('Current worksheet evidence changed or held; review again');
 const verified=extract(fresh,e.size);if(!same(verified,draft))fail('Recomputed chart draft differs; review again');
 // Last synchronous trusted caller witness; no await/callback after proof.
 current();return verified;
}
// Read-only projection for a separate refresh authority. It has no creation
// receipt and never authorizes chart writes or returns a confirmed draft.
async function projectReview(file,raw){
 const size=actualFile(file);request(raw);const report=await Review.review(file,raw);
 if(actualFile(file)!==size)fail('Current source changed');
 const {kind,...projection}=extract(report,size);
 return freeze({kind:'calculatedWorksheetReadOnlyProjection',canApply:false,headers:structuredClone(report.headers),projection});
}
const api=Object.freeze({review,eligible,confirm,projectReview});if(common)module.exports=api;else root.ChartformCalculatedWorksheetChart=api;
})(globalThis);
