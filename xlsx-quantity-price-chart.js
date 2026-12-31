// Separate D-only quantity × unit-price chart draft authority. Existing
// linear calculation and read-only multiplication APIs remain unchanged.
// No chart writes, original Excel formula transfer, source links or provider.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports,Review=common?require('./xlsx-formula-review.js'):root.ChartformCalculatedWorksheetReview,R=common?require('./pptx-revise.js'):root.PptxRevision,proxy=common?require('node:util').types.isProxy:()=>false;
const fail=r=>{throw Error(r)},check=(v,r)=>{if(!v)fail(r)},own=(v,k)=>Object.hasOwn(v,k),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const safe=(s,max=120)=>typeof s==='string'&&s.length>0&&s.length<=max&&s.trim()===s&&/[^\p{White_Space}\p{M}\u2800]/u.test(s)&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(s)&&!/^[=+@-]|[{}]{2}/.test(s),near=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
const unit=v=>['USD','EUR','GBP','INR'].includes(v),scale=v=>[1,1000,1000000,1000000000].includes(v),period=v=>typeof v==='string'&&/^(?:FY)?[1-9]\d{3}(?:-Q[1-4])?$/.test(v),sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const asyncProto=Object.getPrototypeOf(async function(){}),read=Blob.prototype.arrayBuffer,sizeGet=Object.getOwnPropertyDescriptor(Blob.prototype,'size').get,nameGet=Object.getOwnPropertyDescriptor(File.prototype,'name').get;
const sourceLabel='Local quantity × unit price chart',precisionBasis='Exact decimal millionths and independent binary64 agreement with saved D; not source truth or cache freshness.';
const held=e=>freeze({status:'held',canApply:false,reason:typeof e?.message==='string'&&/^[a-z][a-z0-9-]{0,80}$/.test(e.message)?e.message:'quantity-price-chart-unavailable'});
async function digest(bytes){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('')}
const textDigest=s=>digest(new TextEncoder().encode(s));
function record(v,keys,reason,refs){
 check(v&&typeof v==='object'&&!proxy(v)&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length,reason);refs?.push(v);
 return Object.fromEntries(keys.map(k=>{const d=Object.getOwnPropertyDescriptor(v,k);check(d?.enumerable&&own(d,'value'),reason);return [k,d.value]}))
}
function list(v,min,max,reason,refs){
 check(!proxy(v)&&Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length>=min&&v.length<=max&&Reflect.ownKeys(v).length===v.length+1,reason);refs?.push(v);
 return Array.from({length:v.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(v,String(i));check(d?.enumerable&&own(d,'value'),reason);return d.value})
}
function spec(v){
 const x=record(v,['chartType','title','measure','unit','scale','period','confirmed'],'explicit-chart-declaration-required');
 check(x.chartType==='bar'&&safe(x.title)&&safe(x.measure,100)&&unit(x.unit)&&scale(x.scale)&&period(x.period)&&x.confirmed===true,'explicit-chart-declaration-required');
 return freeze(x)
}
function fileIdentity(f){
 check(f&&Object.getPrototypeOf(f)===File.prototype&&!Reflect.ownKeys(f).some(k=>typeof k==='string'&&['size','name','arrayBuffer','slice'].includes(k))&&f.arrayBuffer===read,'exact-native-file-required');
 const size=sizeGet.call(f),name=nameGet.call(f);check(Number.isSafeInteger(size)&&size>=22&&size<=2*1024*1024&&/\.xlsx$/i.test(name),'exact-bounded-xlsx-required');return {size,name}
}
const rawRequest=r=>{check(typeof r==='string'&&r.length<=4096,'exact-review-request-required');return r};
function safeRows(raw,n,reason,refs){
 const seen=new Set();
 return list(raw,n,n,reason,refs).map((v,i)=>{
  const x=list(v,2,2,reason,refs),label=x[0],value=x[1];check(safe(label,100)&&!seen.has(near(label))&&R.validNativeNumber(value)&&!Object.is(value,-0),reason);seen.add(near(label));return [label,value]
 })
}
const sourceNote=(u,s,p)=>'Local selected D values · '+u+' × '+s+' · '+p+' (not linked to Excel)';
const markerKeys=['kind','profile','sourceProfile','sourceSHA256','sourceBytes','categoryHeader','metricHeader','unit','scale','period','rowCount','firstCategoryCell','lastCategoryCell','firstResultCell','lastResultCell','precisionBasis'];
const dataFor=(chart,marker)=>({type:'bar',title:chart.title,subtitle:chart.subtitle,xTitle:chart.xTitle,yTitle:chart.yTitle,headers:chart.headers,rows:chart.rows,source:chart.source,sourceNote:chart.sourceNote,marker});
function chartFrom(r,decl){
 const rows=safeRows(list(r.rows,r.rowCount,r.rowCount,'invalid-result-rows').map((v,i)=>{
  const x=record(v,['category','sourceCell','value'],'invalid-result-row');check(x.sourceCell==='D'+(i+2),'invalid-physical-d-mapping');return [x.category,x.value]
 }),r.rowCount,'invalid-result-rows');
 const marker={kind:'reviewed-recomputed-quantity-price-d',profile:r.profile,sourceProfile:r.sourceProfile,sourceSHA256:r.sourceSHA256,sourceBytes:r.sourceBytes,categoryHeader:r.categoryHeader,metricHeader:r.metricHeader,unit:r.unit,scale:r.scale,period:r.period,rowCount:r.rowCount,firstCategoryCell:'A2',lastCategoryCell:'A'+(r.rowCount+1),firstResultCell:'D2',lastResultCell:'D'+(r.rowCount+1),precisionBasis};
 return {chart:{chartType:'bar',headers:[r.categoryHeader,r.metricHeader],rows,title:decl.title,subtitle:r.period,xTitle:r.categoryHeader,yTitle:r.unit+' × '+r.scale,decimals:6,source:sourceLabel,sourceNote:sourceNote(r.unit,r.scale,r.period),link:'',sourceLinks:[],sourceRows:[],sourceRetrievedAt:'',webDataEdited:false},marker}
}
const latest=new WeakMap(),issued=new WeakMap();
function intact(e){try{return latest.get(e.file)===e&&same(spec(e.input),e.bound)&&same(fileIdentity(e.file),e.identity)&&(!e.approvalGuard||e.approvalGuard())}catch{return false}}
function current(e){try{return intact(e)&&e.owner()===true&&intact(e)}catch{return false}}
const guard=e=>check(current(e),'current-source-or-chart-changed');
async function proof(e,checkpoint=guard){
 checkpoint(e);const bytes=new Uint8Array(await read.call(e.file));checkpoint(e);check(bytes.length===e.identity.size,'source-size-changed');
 const sourceSHA256=await digest(bytes);checkpoint(e);
 const p=await Review.reviewMultiplication(e.file,e.raw);checkpoint(e);
 if(p?.status==='held')fail(p.reason||'quantity-price-review-held');
 const r=record(p,['kind','status','canApply','profile','sourceProfile','sourceSHA256','sourceBytes','operation','categoryHeader','metricHeader','unit','scale','period','rowCount','rows','precision'],'invalid-multiplication-review');
 check(r.kind==='verifiedQuantityUnitPriceReadOnly'&&r.status==='verified-read-only'&&r.canApply===false&&r.profile==='quantity-unit-price-v1'&&r.sourceProfile==='excel-native-general'&&r.operation==='multiply'&&r.sourceSHA256===sourceSHA256&&r.sourceBytes===e.identity.size&&safe(r.categoryHeader,100)&&safe(r.metricHeader,100)&&near(r.categoryHeader)!==near(r.metricHeader)&&r.metricHeader===e.bound.measure&&r.unit===e.bound.unit&&r.scale===e.bound.scale&&r.period===e.bound.period&&Number.isSafeInteger(r.rowCount)&&r.rowCount>=1&&r.rowCount<=100,'unsupported-product-chart-basis-or-scope');
 const {chart,marker}=chartFrom(r,e.bound),contentSHA256=await textDigest(JSON.stringify(dataFor(chart,marker)));checkpoint(e);
 const final=await digest(await read.call(e.file));checkpoint(e);check(final===sourceSHA256,'source-bytes-changed');
 const preview=freeze({kind:'quantityPriceChartReview',status:'review-required',canApply:false,chartType:chart.chartType,title:chart.title,measure:e.bound.measure,unit:r.unit,scale:r.scale,period:r.period,sourceSHA256,sourceBytes:r.sourceBytes,headers:chart.headers,rows:r.rows.map(x=>({...x})),warning:'Separate editable numeric chart from selected D only, not linked formula objects. No original workbook or operand data copied; no source truth or freshness claim.'});
 const draft=freeze({kind:'confirmedQuantityPriceChartDraft',status:'confirmed-chart-draft',canApply:false,...chart,queryAudit:{quantityPriceChart:{...marker,contentSHA256}}});
 return {preview,draft}
}
async function review(file,raw,input,owner){
 if(file&&typeof file==='object')latest.delete(file);
 try{
  check(typeof owner==='function'&&Object.getPrototypeOf(owner)!==asyncProto,'current-owner-required');
  const e={file,raw:rawRequest(raw),input,bound:spec(input),identity:fileIdentity(file),owner};latest.set(file,e);const x=await proof(e);guard(e);e.x=x;issued.set(x.preview,e);return x.preview
 }catch(e){return held(e)}
}
async function confirm(file,raw,input,receipt,options){
 const e=issued.get(receipt);issued.delete(receipt);
 try{
  check(e&&file===e.file&&raw===e.raw&&input===e.input,'exact-fresh-creation-review-required');
  const approved=()=>{const o=record(options,['approved','current'],'explicit-new-chart-approval-required');return o.approved===true&&o.current===e.owner};
  check(approved(),'explicit-new-chart-approval-required');e.approvalGuard=approved;guard(e);
  const fresh=await proof(e);guard(e);check(same(fresh.preview,e.x.preview)&&same(fresh.draft,e.x.draft),'review-evidence-changed');guard(e);return fresh.draft
 }catch(e){return held(e)}
}
function isCurrent(receipt){const e=issued.get(receipt);return !!e&&current(e)}
// Historical retained content consistency only. Never source-byte
// authentication, a current upload proof, refresh, or a chart-authority receipt.
function captureRetained(project){
 check(project&&typeof project==='object'&&!proxy(project)&&Object.getPrototypeOf(project)===Object.prototype,'invalid-retained-chart');
 const refs=[project],get=k=>{const d=Object.getOwnPropertyDescriptor(project,k);check(d?.enumerable&&own(d,'value'),'invalid-retained-chart');return d.value};
 const type=get('type'),title=get('title'),subtitle=get('subtitle'),xTitle=get('xTitle'),yTitle=get('yTitle'),source=get('source'),note=get('sourceNote');
 const audit=record(get('queryAudit'),['quantityPriceChart'],'unsupported-retained-quantity-price-marker',refs),a=record(audit.quantityPriceChart,[...markerKeys,'contentSHA256'],'invalid-retained-quantity-price-marker',refs);
 check(type==='bar'&&safe(title)&&source===sourceLabel&&a.kind==='reviewed-recomputed-quantity-price-d'&&a.profile==='quantity-unit-price-v1'&&a.sourceProfile==='excel-native-general'&&sha(a.sourceSHA256)&&sha(a.contentSHA256)&&Number.isSafeInteger(a.sourceBytes)&&a.sourceBytes>=22&&a.sourceBytes<=2*1024*1024&&safe(a.categoryHeader,100)&&safe(a.metricHeader,100)&&near(a.categoryHeader)!==near(a.metricHeader)&&unit(a.unit)&&scale(a.scale)&&period(a.period)&&a.precisionBasis===precisionBasis&&Number.isSafeInteger(a.rowCount)&&a.rowCount>=1&&a.rowCount<=100&&a.firstCategoryCell==='A2'&&a.lastCategoryCell==='A'+(a.rowCount+1)&&a.firstResultCell==='D2'&&a.lastResultCell==='D'+(a.rowCount+1),'invalid-retained-quantity-price-marker');
 check(subtitle===a.period&&xTitle===a.categoryHeader&&yTitle===a.unit+' × '+a.scale&&note===sourceNote(a.unit,a.scale,a.period),'retained-chart-basis-changed');
 const headers=list(get('headers'),2,2,'retained-chart-headers-changed',refs);check(same(headers,[a.categoryHeader,a.metricHeader]),'retained-chart-headers-changed');
 const rows=safeRows(get('rows'),a.rowCount,'retained-chart-rows-changed',refs);
 check(get('link')===''&&get('sourceRetrievedAt')===''&&get('webDataEdited')===false&&list(get('sourceLinks'),0,0,'unexpected-source-link',refs).length===0&&list(get('sourceRows'),0,0,'unexpected-source-link',refs).length===0,'unexpected-source-link');
 const marker=Object.fromEntries(markerKeys.map(k=>[k,a[k]])),value=JSON.stringify(dataFor({title,subtitle,xTitle,yTitle,headers,rows,source,sourceNote:note},marker));return {value,contentSHA256:a.contentSHA256,refs}
}
async function verifyRetained(project,owner){
 try{
  check(typeof owner==='function'&&Object.getPrototypeOf(owner)!==asyncProto,'current-owner-required');
  const a=captureRetained(project),intact=()=>{const b=captureRetained(project);return a.value===b.value&&a.contentSHA256===b.contentSHA256&&a.refs.length===b.refs.length&&a.refs.every((x,i)=>x===b.refs[i])};
  const current=()=>intact()&&owner()===true&&intact();check(current(),'retained-chart-changed');
  check(await textDigest(a.value)===a.contentSHA256&&current(),'retained-chart-content-changed');
  return freeze({status:'retained-consistent',canApply:false,limitation:'Historical selected chart content matches its retained digest only; no source file re-verification or independent authenticity.'})
 }catch(e){return held(e)}
}
// Separate numeric reprojection lane for exact-source continuity checks.
// It never registers a review/creation receipt or returns a chart draft kind.
const projectionLatest=new WeakMap();
async function reproject(file,raw,input,owner){
 try{
  check(typeof owner==='function'&&Object.getPrototypeOf(owner)!==asyncProto,'current-owner-required');
  const e={file,raw:rawRequest(raw),input,bound:spec(input),identity:fileIdentity(file),owner};projectionLatest.set(file,e);
  const intactProjection=()=>projectionLatest.get(file)===e&&same(spec(input),e.bound)&&same(fileIdentity(file),e.identity);
  const checkpoint=()=>check(intactProjection()&&owner()===true&&intactProjection(),'current-source-or-chart-changed');
  const x=await proof(e,checkpoint);checkpoint();
  const {kind,status,canApply,...projection}=x.draft;
  return freeze({kind:'quantityPriceReadOnlyProjection',status:'verified-projection',canApply:false,projection})
 }catch(error){return held(error)}
}
const api=Object.freeze({review,confirm,isCurrent,verifyRetained,reproject});if(common)module.exports=api;else root.ChartformQuantityPriceChart=api;
})(globalThis);
