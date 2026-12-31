// Independent creation proof for a bounded editable Chartform waterfall.
// Source arithmetic is exact canonical decimal, not causal or source truth.
// No project write or native editable PowerPoint waterfall authority.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports,B=common?require('./variance-bridge.js'):root.ChartformVarianceBridge,A=common?require('./aggregate-arithmetic.js'):root.ChartformAggregateArithmetic,R=common?require('./pptx-revise.js'):root.PptxRevision,proxy=common?require('node:util').types.isProxy:()=>false;
const fail=r=>{throw Error(r)},check=(ok,r)=>{if(!ok)fail(r)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),own=(v,k)=>Object.hasOwn(v,k),freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const held=e=>freeze({status:'held',canApply:false,reason:typeof e?.message==='string'&&/^[a-z][a-z0-9-]{0,80}$/.test(e.message)?e.message:'waterfall-unavailable'});
const safe=(s,max)=>typeof s==='string'&&s.length>0&&s.length<=max&&s.trim()===s&&/[^\p{White_Space}\p{M}\u2800]/u.test(s)&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(s)&&!/^[=+@-]|[{}]{2}/.test(s),near=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
const allowedCategory=s=>safe(s,15)&&!['opening balance','closing total','recorded total'].includes(near(s));
const label='Reviewed category change bridge',note='Historical arithmetic of the reviewed stored chart; original source not reverified.',limitation='Editable Chartform waterfall, not a source link. PowerPoint waterfall is drawing-only, not a native editable chart. No causal inference, percentage share or source authenticity.';
const precision='Exact canonical decimal values and exact current JavaScript running balances; display formatting is separate.';
const units=['USD','EUR','GBP','INR','count','units'],scales=[1,1000,1000000,1000000000],asyncProto=Object.getPrototypeOf(async function(){});
function record(o,keys,reason,refs){
 check(o&&typeof o==='object'&&!proxy(o)&&Object.getPrototypeOf(o)===Object.prototype&&Reflect.ownKeys(o).length===keys.length,reason);refs?.push(o);
 return Object.fromEntries(keys.map(k=>{const d=Object.getOwnPropertyDescriptor(o,k);check(d?.enumerable&&own(d,'value'),reason);return[k,d.value]}))
}
function list(v,min,max,reason,refs){
 check(!proxy(v)&&Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length>=min&&v.length<=max&&Reflect.ownKeys(v).length===v.length+1,reason);refs?.push(v);
 return Array.from({length:v.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(v,String(i));check(d?.enumerable&&own(d,'value'),reason);return d.value})
}
const declaration=v=>{const x=record(v,['title','confirmed'],'explicit-waterfall-declaration-required');check(safe(x.title,100)&&x.confirmed===true,'explicit-waterfall-declaration-required');return x};
const exact=v=>{const x=A.calculateExact(v,'sum');check(x.status==='verified','exact-arithmetic-unavailable');return x};
const equals=(a,b)=>BigInt(a.numerator)*BigInt(b.denominator)===BigInt(b.numerator)*BigInt(a.denominator);
function numeric(n){
 // Bound to exact 12 significant digits, maximum 8 fractional places,
 // magnitude <= 1e12, and the existing native numeric-cell contract.
 check(R.validNativeNumber(n)&&!Object.is(n,-0)&&Math.abs(n)<=1e12,'waterfall-numeric-range');
 const x=exact([n]);check(!x.displayApproximate&&100000000n%BigInt(x.denominator)===0n,'waterfall-precision-unrepresentable');return x
}
function encode(x){
 check(x.displayApproximate===false,'waterfall-precision-unrepresentable');const n=Number(x.display);
 check(equals(numeric(n),x),'waterfall-precision-unrepresentable');return n
}
function running(opening,rows,expectedClosing){
 numeric(opening);let level=opening,low=Math.min(0,opening),high=Math.max(0,opening);const prefix=[opening];
 for(const [,v] of rows){
  numeric(v);const from=level;level+=v;prefix.push(v);
  check(equals(numeric(level),exact(prefix))&&equals(numeric(level-from),numeric(v)),'waterfall-running-balance-drift');
  low=Math.min(low,level);high=Math.max(high,level);
 }
 numeric(expectedClosing);check(level===expectedClosing&&equals(numeric(level),exact(prefix)),'waterfall-closing-mismatch');
 const span=high-low;
 // The renderer uses a 2px minimum step mark. Avoid implying a materially
 // different height for a vanishing nonzero step in a normal chart. This is
 // an intentionally conservative base model, not a guarantee for every zoom.
 check(span===0||[opening,...rows.map(r=>r[1]),level].every(n=>n===0||Math.abs(n)/span>=.005),'waterfall-geometry-range');
 return level
}
function projection(report,decl){
 check(report.kind==='categoryChangeDecomposition'&&report.summary.reconcilesExactly===true&&report.rows.length>=2&&report.rows.length<=7,'waterfall-row-count');
 const b=report.basis,categoryHeader=report.chart.categoryHeader;
 check(safe(categoryHeader,40)&&safe(b.from.header,40)&&safe(b.to.header,40)&&safe(b.from.measure,40)&&safe(b.from.period,30)&&safe(b.to.period,30)&&safe(b.partition.wholeLabel,60),'waterfall-label-range');
 const header=b.from.measure+' change';check(near(header)!==near(categoryHeader),'waterfall-header-collision');
 const rows=report.rows.map((r,i)=>{check(r.rowIndex===i&&allowedCategory(r.category),'waterfall-category-label');return[r.category,encode(r.delta)]});
 const opening=encode(report.summary.baseline),closing=encode(report.summary.current);
 running(opening,rows,closing);
 const marker={kind:'reviewed-category-change-waterfall-v1',chartId:report.chart.chartId,revision:report.chart.revision,fromHeader:b.from.header,toHeader:b.to.header,fromColumn:b.from.columnIndex,toColumn:b.to.columnIndex,fromPeriod:b.from.period,toPeriod:b.to.period,measure:b.from.measure,unit:b.from.unit,scale:b.from.scale,categoryHeader,wholeLabel:b.partition.wholeLabel,rowCount:rows.length,firstRow:0,lastRow:rows.length-1,partition:'user-declared additive mutually exclusive exhaustive',precision};
 const chart={chartType:'waterfall',title:decl.title,subtitle:marker.fromPeriod+' → '+marker.toPeriod,xTitle:categoryHeader,yTitle:marker.unit+' × '+marker.scale,headers:[categoryHeader,header],rows,waterfallOpening:String(opening),waterfallTotal:true,decimals:8,legend:false,motion:'none',dataLabels:true,dataLabelContent:'value',categoryOrder:[],comparisonFiltered:false,comparisonFrom:null,comparisonTo:null,comparisonScale:'values',infographic:null,readout:null,source:label,sourceNote:note,link:'',sourceLinks:[],sourceRows:[],sourceRetrievedAt:'',webDataEdited:false};
 return {chart,marker,closing}
}
const fields=['title','subtitle','xTitle','yTitle','headers','rows','waterfallOpening','waterfallTotal','decimals','source','sourceNote','link','sourceLinks','sourceRows','sourceRetrievedAt','webDataEdited','categoryOrder','comparisonFiltered','comparisonFrom','comparisonTo','comparisonScale','infographic','readout','dataLabelContent'];
const canonical=(c,m)=>JSON.stringify({type:'waterfall',...Object.fromEntries(fields.map(k=>[k,c[k]])),marker:m});
const digest=async s=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(n=>n.toString(16).padStart(2,'0')).join('');
const latest=new WeakMap(),issued=new WeakMap();
function current(e){try{return latest.get(e.source)===e&&same(declaration(e.input),e.decl)&&B.isCurrent(e.report)&&e.owner()===true&&latest.get(e.source)===e&&same(declaration(e.input),e.decl)&&B.isCurrent(e.report)&&(!e.approval||e.approval())}catch{return false}}
const prove=e=>check(current(e),'current-waterfall-scope-changed');
function review(source,spec,input,owner){
 if(source&&typeof source==='object')latest.delete(source);
 try{
  check(typeof owner==='function'&&Object.getPrototypeOf(owner)!==asyncProto,'current-owner-required');
  const decl=declaration(input),report=B.review(source,spec,owner);
  if(report.status==='held')fail(report.reason);
  const e={source,spec,input,decl,report,owner};latest.set(source,e);prove(e);
  const p=projection(report,decl),result=freeze({kind:'varianceWaterfallCreationReview',status:'review-required',canApply:false,title:p.chart.title,basis:p.marker,opening:Number(p.chart.waterfallOpening),rows:p.chart.rows,closing:p.closing,limitation});prove(e);e.result=result;issued.set(result,e);return result
 }catch(e){return held(e)}
}
async function confirm(source,spec,input,receipt,options){
 const e=issued.get(receipt);issued.delete(receipt);
 try{
  check(e&&e.source===source&&e.spec===spec&&e.input===input,'exact-fresh-waterfall-review-required');
  e.approval=()=>{const o=record(options,['approved','current'],'explicit-waterfall-approval-required');return o.approved===true&&o.current===e.owner};
  check(e.approval(),'explicit-waterfall-approval-required');prove(e);
  const p=projection(e.report,e.decl);
  check(same(e.result,{kind:'varianceWaterfallCreationReview',status:'review-required',canApply:false,title:p.chart.title,basis:p.marker,opening:Number(p.chart.waterfallOpening),rows:p.chart.rows,closing:p.closing,limitation}),'waterfall-review-changed');
  const contentSHA256=await digest(canonical(p.chart,p.marker));prove(e);
  const fresh=B.confirm(source,spec,e.report,{approved:true,current:e.owner});check(fresh.status==='confirmed-read-only'&&B.isCurrent(fresh)&&latest.get(source)===e,'current-waterfall-scope-changed');
  e.report=fresh;prove(e);const q=projection(fresh,e.decl);check(canonical(q.chart,q.marker)===canonical(p.chart,p.marker),'waterfall-review-changed');prove(e);
  return freeze({kind:'confirmedVarianceWaterfallDraft',status:'confirmed-chart-draft',canApply:false,...q.chart,queryAudit:{varianceWaterfall:{...q.marker,contentSHA256}}})
 }catch(e){return held(e)}
}
function isCurrent(receipt){const e=issued.get(receipt);return !!e&&current(e)}
const markerKeys=['kind','chartId','revision','fromHeader','toHeader','fromColumn','toColumn','fromPeriod','toPeriod','measure','unit','scale','categoryHeader','wholeLabel','rowCount','firstRow','lastRow','partition','precision'];
function capture(p){
 check(p&&typeof p==='object'&&!proxy(p)&&Object.getPrototypeOf(p)===Object.prototype,'invalid-retained-waterfall');
 const refs=[p],get=k=>{const d=Object.getOwnPropertyDescriptor(p,k);check(d?.enumerable&&own(d,'value'),'invalid-retained-waterfall');return d.value};
 check(get('type')==='waterfall','retained-waterfall-type-changed');
 const a=record(get('queryAudit'),['varianceWaterfall'],'invalid-retained-waterfall-marker',refs),m=record(a.varianceWaterfall,[...markerKeys,'contentSHA256'],'invalid-retained-waterfall-marker',refs);
 check(m.kind==='reviewed-category-change-waterfall-v1'&&/^chart:[a-z0-9_-]{1,64}$/.test(m.chartId)&&typeof m.chartId==='string'&&Number.isSafeInteger(m.revision)&&m.revision>0&&safe(m.fromHeader,40)&&safe(m.toHeader,40)&&near(m.fromHeader)!==near(m.toHeader)&&[1,2].includes(m.fromColumn)&&[1,2].includes(m.toColumn)&&m.fromColumn!==m.toColumn&&safe(m.fromPeriod,30)&&safe(m.toPeriod,30)&&near(m.fromPeriod)!==near(m.toPeriod)&&safe(m.measure,40)&&units.includes(m.unit)&&scales.includes(m.scale)&&safe(m.categoryHeader,40)&&safe(m.wholeLabel,60)&&Number.isInteger(m.rowCount)&&m.rowCount>=2&&m.rowCount<=7&&m.firstRow===0&&m.lastRow===m.rowCount-1&&m.partition==='user-declared additive mutually exclusive exhaustive'&&m.precision===precision&&typeof m.contentSHA256==='string'&&/^[0-9a-f]{64}$/.test(m.contentSHA256),'invalid-retained-waterfall-marker');
 const c=Object.fromEntries(fields.map(k=>[k,get(k)]));
 check(safe(c.title,100)&&c.subtitle===m.fromPeriod+' → '+m.toPeriod&&c.xTitle===m.categoryHeader&&c.yTitle===m.unit+' × '+m.scale&&c.source===label&&c.sourceNote===note&&c.waterfallTotal===true&&c.decimals===8&&c.link===''&&c.sourceRetrievedAt===''&&c.webDataEdited===false&&c.comparisonFiltered===false&&c.comparisonFrom===null&&c.comparisonTo===null&&c.comparisonScale==='values'&&c.infographic===null&&c.readout===null&&c.dataLabelContent==='value','retained-waterfall-basis-changed');
 check(list(c.sourceLinks,0,0,'unexpected-source-link',refs).length===0&&list(c.sourceRows,0,0,'unexpected-source-link',refs).length===0&&list(c.categoryOrder,0,0,'retained-waterfall-order-changed',refs).length===0,'unexpected-source-link');
 check(same(list(c.headers,2,2,'retained-waterfall-headers-changed',refs),[m.categoryHeader,m.measure+' change'])&&near(c.headers[0])!==near(c.headers[1]),'retained-waterfall-headers-changed');
 const seen=new Set();c.rows=list(c.rows,m.rowCount,m.rowCount,'retained-waterfall-rows-changed',refs).map(r=>{const x=list(r,2,2,'retained-waterfall-rows-changed',refs);check(allowedCategory(x[0])&&!seen.has(near(x[0])),'retained-waterfall-rows-changed');seen.add(near(x[0]));numeric(x[1]);return x});
 check(typeof c.waterfallOpening==='string'&&String(Number(c.waterfallOpening))===c.waterfallOpening,'retained-waterfall-opening-changed');
 const opening=Number(c.waterfallOpening),closing=encode(exact([opening,...c.rows.map(r=>r[1])]));
 running(opening,c.rows,closing);
 return {refs,text:canonical(c,Object.fromEntries(markerKeys.map(k=>[k,m[k]]))),sha:m.contentSHA256}
}
async function verifyRetained(project,owner){
 try{
  check(typeof owner==='function'&&Object.getPrototypeOf(owner)!==asyncProto,'current-owner-required');
  const a=capture(project),intact=()=>{const b=capture(project);return a.text===b.text&&a.sha===b.sha&&a.refs.length===b.refs.length&&a.refs.every((v,i)=>v===b.refs[i])},now=()=>intact()&&owner()===true&&intact();
  check(now(),'retained-waterfall-changed');check(await digest(a.text)===a.sha&&now(),'retained-waterfall-content-changed');return freeze({status:'retained-consistent',canApply:false,limitation:note})
 }catch(e){return held(e)}
}
const api=Object.freeze({review,confirm,isCurrent,verifyRetained});if(common)module.exports=api;else root.ChartformVarianceWaterfall=api;
})(globalThis);
