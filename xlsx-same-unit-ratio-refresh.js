// Exact old/new raw ratio worksheet continuity. Pure local source proof;
// no original chart mutation, provider, or creation/legacy receipt authority.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports,Q=common?require('./xlsx-same-unit-ratio-chart.js'):root.ChartformSameUnitRatioChart,proxy=common?require('node:util').types.isProxy:()=>false;
const own=(v,k)=>Object.hasOwn(v,k),fail=()=>{throw Error('exact-raw ratio-refresh-unavailable')},check=v=>{if(!v)fail()},asyncProto=Object.getPrototypeOf(async function(){}),read=Blob.prototype.arrayBuffer,sizeGet=Object.getOwnPropertyDescriptor(Blob.prototype,'size').get,nameGet=Object.getOwnPropertyDescriptor(File.prototype,'name').get;
const fields=(v,k)=>v&&typeof v==='object'&&!proxy(v)&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===k.length&&k.every(n=>{const d=Object.getOwnPropertyDescriptor(v,n);return d?.enumerable&&own(d,'value')});
const dense=(v,n)=>!proxy(v)&&Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length===n&&Reflect.ownKeys(v).length===n+1&&Array.from({length:n},(_,i)=>Object.getOwnPropertyDescriptor(v,String(i))).every(d=>d?.enumerable&&own(d,'value'));
const stable=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x),same=(a,b)=>stable(a)===stable(b),freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const held=()=>freeze({status:'held',canApply:false,reason:'Exact prior and fresh raw ratio worksheet refresh could not be verified.'}),period=v=>typeof v==='string'&&/^(?:FY)?[1-9]\d{3}(?:-Q[1-4])?$/.test(v),sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const reviews=new WeakMap(),drafts=new WeakMap(),latest=new WeakMap();
function fileIdentity(f){check(f&&Object.getPrototypeOf(f)===File.prototype&&!Reflect.ownKeys(f).some(k=>typeof k==='string'&&['size','name','arrayBuffer','slice'].includes(k))&&f.arrayBuffer===read);const size=sizeGet.call(f),name=nameGet.call(f);check(Number.isSafeInteger(size)&&size>=22&&size<=2*1024*1024&&/\.xlsx$/i.test(name));return {size,name}}
function capture(v){
 let count=300000,budget=48*1024*1024;const refs=[],descs=[],ancestors=new Set();
 const word=x=>{budget-=x.length;check(budget>=0);return x.length+':'+x};
 function walk(x,depth){check(--count>=0&&depth<=56);if(x===null)return 'n';if(x===undefined)return 'u';if(typeof x==='boolean')return x?'t':'f';if(typeof x==='string')return 's'+word(x);if(typeof x==='number'&&Number.isFinite(x)&&!Object.is(x,-0))return 'd'+word(String(x));
  check(x&&typeof x==='object'&&!proxy(x)&&!ancestors.has(x));const array=Array.isArray(x),keys=Reflect.ownKeys(x),proto=Object.getPrototypeOf(x);check(array?x.length<=1500&&dense(x,x.length):proto===Object.prototype&&keys.every(k=>typeof k==='string'));refs.push(x);ancestors.add(x);const entries=array?keys.filter(k=>k!=='length'):keys,sig=[proto,...entries.map(k=>{const d=Object.getOwnPropertyDescriptor(x,k);check(d?.enumerable&&own(d,'value'));return [k,d.enumerable,d.writable,d.configurable,d.value]})];descs.push(sig);const out=(array?'a':'o')+word(String(entries.length))+entries.map((k,i)=>word(k)+walk(sig[i+1][4],depth+1)).join('');ancestors.delete(x);return out
 }
 return {bytes:walk(v,0),refs,descs}
}
function unchanged(v,w){try{const a=capture(v);return a.bytes===w.bytes&&a.refs.length===w.refs.length&&a.refs.every((x,i)=>x===w.refs[i])&&a.descs.every((l,i)=>l.length===w.descs[i].length&&l.every((d,j)=>j===0?d===w.descs[i][j]:d.every((x,k)=>Object.is(x,w.descs[i][j][k]))))}catch{return false}}
function parse(raw){check(typeof raw==='string'&&raw.length<=4096);const r=JSON.parse(raw);check(JSON.stringify(r)===raw&&fields(r,['selection','headers','fields','rowCount','operation','profile'])&&r.operation==='divide'&&r.profile==='same-unit-ratio-v1'&&dense(r.headers,4)&&dense(r.fields,3)&&r.fields.every(v=>fields(v,['column','role','unit','scale','period']))&&period(r.fields[2].period)&&sha(r.selection?.sourceSHA256)&&Number.isSafeInteger(r.rowCount)&&r.rowCount>=1&&r.rowCount<=100);return r}
const without=(o,key)=>Object.fromEntries(Object.entries(o).filter(([k])=>k!==key));
function declarations(p,a,b){const old=p.queryAudit?.sameUnitRatioChart;check(old&&a.fields[2].period===old.period&&b.fields[2].period!==old.period&&a.selection.sourceSHA256===old.sourceSHA256&&b.selection.sourceSHA256!==old.sourceSHA256&&same(without(a.selection,'sourceSHA256'),without(b.selection,'sourceSHA256'))&&same(a.headers,b.headers)&&a.rowCount===b.rowCount&&a.rowCount===old.rowCount&&same(a.fields.map(v=>without(v,'period')),b.fields.map(v=>without(v,'period'))));
 return [{chartType:'bar',title:p.title,measure:old.metricHeader,unit:old.unit,scale:old.scale,operandUnit:old.operandUnit,operandScale:old.operandScale,period:old.period,confirmed:true},{chartType:'bar',title:p.title,measure:old.metricHeader,unit:old.unit,scale:old.scale,operandUnit:old.operandUnit,operandScale:old.operandScale,period:b.fields[2].period,confirmed:true}]
}
function eligible(p){const emptyArray=v=>Array.isArray(v)&&v.length===0,emptyObject=v=>v===undefined||v===null||Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===0;
 check(p&&p.type==='bar'&&p.locked!==true&&p.skipPresentation!==true&&!p.infographic&&!p.readout&&!p.referenceImage&&!p.keepInk&&!p.comparisonAnnotation&&!p.comparisonAnnotationSource&&!p.comparisonFiltered&&!p.comparisonIdentityConflict&&p.comparisonFrom==null&&p.comparisonTo==null&&!p.comboSecondaryAxis&&!p.valueMin&&!p.valueMax&&!p.showBases&&!p.webDataEdited&&!p.link&&!p.sourceRetrievedAt&&['markers','overlays','sourceLinks','sourceRows','dataBases'].every(k=>emptyArray(p[k]))&&p.motion==='none'&&(p.hiddenLegends===undefined||emptyArray(p.hiddenLegends))&&emptyObject(p.detachedLegends)&&emptyObject(p.legendNames)&&emptyObject(p.motionElements)&&(p.motionElementOrder===undefined||emptyArray(p.motionElementOrder))&&(p.labelColumn===undefined||p.labelColumn===0))
}
function approved(options,e){try{return fields(options,['approveRefresh','approveFreshPeriod','selectedIds','current'])&&options.approveRefresh===true&&options.approveFreshPeriod===true&&options.current===e.owner&&dense(options.selectedIds,e.proposal.candidates.length)&&options.selectedIds.every((v,i)=>v===e.proposal.candidates[i].id)}catch{return false}}
function intact(e){return latest.get(e.project)===e&&unchanged(e.project,e.witness)&&same(fileIdentity(e.oldFile),e.oldIdentity)&&same(fileIdentity(e.freshFile),e.freshIdentity)&&(!e.approvalGuard||e.approvalGuard())}
function current(e){try{return intact(e)&&e.owner()===true&&intact(e)}catch{return false}}
const guard=e=>check(current(e));
function priorMatches(p,a){check(a.chartType==='bar'&&same(p.rows,a.rows)&&same(p.headers,a.headers)&&same(p.queryAudit,a.queryAudit)&&['title','subtitle','xTitle','yTitle','source','sourceNote','link','sourceRetrievedAt','webDataEdited','decimals','dataLabelContent','valueMin','valueMax','xMin','xMax','showXAxis','showYAxis','comboSecondaryAxis','secondaryTitle','secondaryMin','secondaryMax','motion'].every(k=>p[k]===a[k])&&same(p.sourceRows,a.sourceRows)&&same(p.sourceLinks,a.sourceLinks))}
async function prove(e){
 guard(e);eligible(e.project);
 const retained=await Q.verifyRetained(e.project,()=>current(e));guard(e);check(retained.status==='retained-consistent');
 const oldRequest=parse(e.oldRaw),newRequest=parse(e.freshRaw),decls=declarations(e.project,oldRequest,newRequest);
 const oldResult=await Q.reproject(e.oldFile,e.oldRaw,decls[0],()=>current(e));guard(e);
 const freshResult=await Q.reproject(e.freshFile,e.freshRaw,decls[1],()=>current(e));guard(e);
 check([oldResult,freshResult].every(r=>r.kind==='sameUnitRatioReadOnlyProjection'&&r.status==='verified-projection'&&r.canApply===false));
 const a=oldResult.projection,b=freshResult.projection,oa=a.queryAudit.sameUnitRatioChart,na=b.queryAudit.sameUnitRatioChart;priorMatches(e.project,a);
 check(oa.sourceBytes===e.oldIdentity.size&&na.sourceBytes===e.freshIdentity.size&&oa.sourceSHA256!==na.sourceSHA256&&oa.period!==na.period&&same(a.headers,b.headers)&&same(a.rows.map(v=>v[0]),b.rows.map(v=>v[0]))&&['kind','profile','sourceProfile','categoryHeader','metricHeader','operandUnit','operandScale','unit','scale','rowCount','firstCategoryCell','lastCategoryCell','firstResultCell','lastResultCell','precisionBasis'].every(k=>Object.is(oa[k],na[k])));
 const candidates=a.rows.flatMap((row,i)=>Object.is(row[1],b.rows[i][1])?[]:[{id:'D'+(i+2),cell:'D'+(i+2),category:row[0],before:row[1],after:b.rows[i][1],checked:false}]);check(candidates.length>0);
 const patch={rows:structuredClone(b.rows),subtitle:b.subtitle,sourceNote:b.sourceNote,queryAudit:structuredClone(b.queryAudit)};
 const latestRetained=await Q.verifyRetained(e.project,()=>current(e));guard(e);check(latestRetained.status==='retained-consistent');
 const proposal=freeze({kind:'sameUnitRatioRefreshReview',status:'review-required',canApply:false,candidates,summary:{matched:a.rows.length,changed:candidates.length,unchanged:a.rows.length-candidates.length},priorPeriod:oa.period,freshPeriod:na.period,unit:oa.unit,scale:oa.scale,operandUnit:oa.operandUnit,operandScale:oa.operandScale,warning:'Exact original and fresh local raw ratio D values, intended periods and basis. Different source bytes do not establish source truth or freshness. Only selected chart numbers and recorded snapshot metadata will change.'});
 return {proposal,patch}
}
async function review(project,oldFile,oldRaw,freshFile,freshRaw,owner){
 if(project&&typeof project==='object')latest.delete(project);
 try{check(typeof owner==='function'&&Object.getPrototypeOf(owner)!==asyncProto&&oldFile!==freshFile);const e={project,oldFile,oldRaw,freshFile,freshRaw,oldIdentity:fileIdentity(oldFile),freshIdentity:fileIdentity(freshFile),owner,witness:capture(project)};latest.set(project,e);guard(e);const x=await prove(e);guard(e);e.proposal=x.proposal;e.x=x;reviews.set(x.proposal,e);return x.proposal}catch{return held()}
}
async function confirm(receipt,options){const e=reviews.get(receipt);reviews.delete(receipt);try{check(e&&approved(options,e)&&current(e));const ids=Object.getOwnPropertyDescriptor(options,'selectedIds')?.value;check(approved(options,e));e.approvalGuard=()=>approved(options,e)&&Object.getOwnPropertyDescriptor(options,'selectedIds')?.value===ids;guard(e);const x=await prove(e);guard(e);check(same(x,e.x));const result=freeze({kind:'confirmedSameUnitRatioRefreshPatch',status:'authorized',canApply:false,patch:structuredClone(x.patch)});drafts.set(result,e);return result}catch{return held()}}
function take(project,draft,owner){const e=drafts.get(draft);drafts.delete(draft);try{check(e&&project===e.project&&owner===e.owner&&current(e));return draft}catch{return held()}}
const api=Object.freeze({review,confirm,take});if(common)module.exports=api;else root.ChartformSameUnitRatioRefresh=api;
})(globalThis);
