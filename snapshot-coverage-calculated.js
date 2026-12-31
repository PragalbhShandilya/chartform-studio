// Local exact calculated Excel report coverage. No original filename retained;
// no source authentication, freshness, chart writes or export authority.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports,W=common?require('./xlsx-formula-review.js'):root.ChartformCalculatedWorksheetReview,C=common?require('./xlsx-calculated-chart.js'):root.ChartformCalculatedWorksheetChart,R=common?require('./xlsx-calculated-refresh.js'):root.ChartformCalculatedRefresh;
const fail=m=>{throw Error(m)},own=(v,k)=>Object.hasOwn(v,k);
const stable=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const same=(a,b)=>stable(a)===stable(b);
const fields=(v,keys)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
const dense=(v,n)=>Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length===n&&Reflect.ownKeys(v).length===n+1&&Array.from({length:n},(_,i)=>Object.getOwnPropertyDescriptor(v,String(i))).every(d=>d?.enumerable&&own(d,'value'));
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const safe=(v,max)=>typeof v==='string'&&v.length>0&&v.length<=max&&v.trim()===v&&/[^\p{White_Space}\p{M}\u2800]/u.test(v)&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v)&&!/^[=+@-]|[{}]{2}/.test(v);
const asyncPrototype=Object.getPrototypeOf(async function(){}),nativeRead=Blob.prototype.arrayBuffer,nativeName=Object.getOwnPropertyDescriptor(File.prototype,'name').get,nativeSize=Object.getOwnPropertyDescriptor(Blob.prototype,'size').get;
const latest=new WeakMap(),results=new WeakMap();
function fileIdentity(file){try{if(Object.getPrototypeOf(file)!==File.prototype||file.arrayBuffer!==nativeRead||['name','size','arrayBuffer','slice'].some(k=>own(file,k)))return null;const name=nativeName.call(file),size=nativeSize.call(file);return typeof name==='string'&&/^.+\.xlsx$/i.test(name)&&Number.isSafeInteger(size)&&size>=22&&size<=2*1024*1024?{name,size}:null}catch{return null}}
// Retain exact object identities as well as the ordinary own descriptors and
// primitive data content. Do not freeze, mutate, or return any live project.
function capture(v){
 let count=300000,budget=48*1024*1024;const refs=[],descriptors=[],ancestors=new Set();
 function word(x){budget-=x.length;if(budget<0)fail('Coverage review content exceeds the local limit.');return x.length+':'+x}
 function walk(x,depth){
  if(--count<0||depth>56)fail('Coverage review content exceeds the local limit.');
  if(x===null)return 'n';if(x===undefined)return 'u';if(typeof x==='boolean')return x?'t':'f';if(typeof x==='string')return 's'+word(x);
  if(typeof x==='number'&&Number.isFinite(x)&&!Object.is(x,-0))return 'd'+word(String(x));
  if(!x||typeof x!=='object'||ancestors.has(x))fail('Coverage review needs ordinary local project data.');
  const array=Array.isArray(x),keys=Reflect.ownKeys(x),proto=Object.getPrototypeOf(x);
  if(array?x.length>1500||!dense(x,x.length):proto!==Object.prototype||keys.some(k=>typeof k!=='string'))fail('Coverage review needs ordinary local project data.');
  refs.push(x);ancestors.add(x);const ordinary=array?keys.filter(k=>k!=='length'):keys;
  const signature=[proto,...ordinary.map(k=>{const d=Object.getOwnPropertyDescriptor(x,k);if(!d?.enumerable||!own(d,'value'))fail('Coverage review needs ordinary explicit fields.');return [k,d.enumerable,d.writable,d.configurable,d.value]})];
  descriptors.push(signature);
  const out=(array?'a':'o')+word(String(ordinary.length))+ordinary.map((k,i)=>word(k)+walk(signature[i+1][4],depth+1)).join('');
  ancestors.delete(x);return out
 }
 const bytes=walk(v,0);return {bytes,refs,descriptors}
}
function unchanged(v,w){
 try{const a=capture(v);return a.bytes===w.bytes&&a.refs.length===w.refs.length&&a.refs.every((x,i)=>x===w.refs[i])&&a.descriptors.every((list,i)=>list.length===w.descriptors[i].length&&list.every((d,j)=>j===0?d===w.descriptors[i][j]:d.every((e,k)=>Object.is(e,w.descriptors[i][j][k]))))}catch{return false}
}


const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),period=x=>typeof x==='string'&&/^(?:FY)?[1-9]\d{3}(?:-Q[1-4])?$/.test(x),unit=x=>['USD','EUR','GBP','INR'].includes(x),scale=x=>[1,1000,1000000,1000000000].includes(x),profile=x=>['minimal','sheetjs-0.20.3','excel-native-general'].includes(x),operation=x=>['add','subtract','sum'].includes(x);
const auditKeys=['kind','profile','sourceSHA256','sourceBytes','sheet','sheetId','operation','categoryHeader','metricHeader','unit','scale','period','rowCount','firstResultCell','lastResultCell','precisionBasis'];
function validScope(slides,scope,d,current,assigned=false){
 if(!Array.isArray(slides)||slides.length<2||slides.length>100||!dense(slides,slides.length)||slides.some(s=>!fields(s,['name','hidden','project'])||typeof s.name!=='string'||s.name.length>180||typeof s.hidden!=='boolean'||!s.project||Object.getPrototypeOf(s.project)!==Object.prototype||s.hidden!==(s.project.skipPresentation===true))||new Set(slides.map(s=>s.project)).size!==slides.length||!Array.isArray(scope)||(assigned?scope.length!==1:scope.length<2||scope.length>5)||!dense(scope,scope.length)||new Set(scope).size!==scope.length||scope.some(i=>!Number.isSafeInteger(i)||Object.is(i,-0)||i<0||i>=slides.length||slides[i].hidden)||!fields(d,['sourceB','sourceC','period','unit','scale','confirmed'])||!safe(d.sourceB,100)||!safe(d.sourceC,100)||d.sourceB===d.sourceC||!period(d.period)||!unit(d.unit)||!scale(d.scale)||d.confirmed!==true||typeof current!=='function'||Object.getPrototypeOf(current)===asyncPrototype)fail('Choose 2–5 distinct visible physical slides and confirm original worksheet headings, intended period, unit and scale.');
}
function intact(e){try{return latest.get(e.slides)===e&&same(fileIdentity(e.file),e.identity)&&unchanged(e.slides,e.sw)&&unchanged(e.scope,e.cw)&&unchanged(e.declaration,e.dw)}catch{return false}}
function checked(e){if(!intact(e))return false;let result=false;try{result=e.current()}catch{return false}return result===true&&intact(e)}
function guard(e){if(!checked(e))fail('Source, selected slides, declarations or current report changed; reopen coverage review.')}
const held=()=>freeze({status:'held',canApply:false,reason:'Exact calculated snapshot coverage is unavailable. Reopen the current report and original workbook review.'});
function row(s,index){
 return {index,slide:index+1,title:safe(s.name,180)?s.name:'Untitled slide',status:'unsupported',reason:'',audit:'not-reviewed',bytes:'unknown',name:'not-recorded',period:'unknown',unit:'unknown',scale:'unknown',recomputation:'not-reviewed',recorded:null,coverage:null}
}
function retained(p){
 const a=p?.queryAudit?.calculatedWorksheet;
 if(!fields(p.queryAudit,['calculatedWorksheet'])||!fields(a,auditKeys)||a.kind!=='reviewed-recomputed-d-column'||!profile(a.profile)||!sha(a.sourceSHA256)||!Number.isSafeInteger(a.sourceBytes)||a.sourceBytes<22||a.sourceBytes>2*1024*1024||!safe(a.sheet,120)||!safe(a.sheetId,160)||!operation(a.operation)||!safe(a.categoryHeader,100)||!safe(a.metricHeader,100)||!unit(a.unit)||!scale(a.scale)||!period(a.period)||!Number.isSafeInteger(a.rowCount)||a.rowCount<1||a.rowCount>100||a.firstResultCell!=='D2'||a.lastResultCell!=='D'+(a.rowCount+1)||a.precisionBasis!=='Exact decimal and binary64 agreement; not cache freshness.'||p.source!=='Reviewed local calculation snapshot')return null;
 return a
}
async function reviewScope(slides,scope,file,declaration,current,assigned){
 if(slides&&typeof slides==='object')latest.delete(slides);
 try{
 const sw=capture(slides),cw=capture(scope),dw=capture(declaration);validScope(slides,scope,declaration,current,assigned);
 const identity=fileIdentity(file);if(!identity)fail('Choose exact local XLSX up to 2 MiB.');
 const e={slides,scope,file,declaration,current,identity,sw,cw,dw};latest.set(slides,e);guard(e);
 const catalog=await W.inspectReview(file);guard(e);
 if(!catalog||!profile(catalog.profile)||catalog.selection?.selectable!==true||!sha(catalog.selection.sourceSHA256))fail('Unsupported original workbook.');
 const rows=[],projectionCache=new Map();
 for(const index of scope){
  const s=slides[index],p=s.project,out=row(s,index),a=retained(p);
  if(!a){
   if(p.queryAudit?.calculatedWorksheet||p.source==='Reviewed local calculation snapshot'){out.status='inconsistent-record';out.audit='inconsistent';out.reason='Retained calculated source metadata is missing or inconsistent.'}
   else if(p.queryAudit?.wideReport||p.queryAudit?.longPivot){out.reason='This is a CSV snapshot, not an eligible calculated Excel source.'}
   else {out.status='no-evidence';out.audit='none';out.reason='No retained calculated Excel evidence.'}
  }else{
   out.recorded={sha256:a.sourceSHA256,size:a.sourceBytes,profile:a.profile,sheet:a.sheet,operation:a.operation,rowCount:a.rowCount,period:a.period,unit:a.unit,scale:a.scale,metric:a.metricHeader,category:a.categoryHeader};
   out.bytes=a.sourceSHA256!==catalog.selection.sourceSHA256?'different':a.sourceBytes===identity.size?'match':'inconsistent-size';
   out.period=a.period===declaration.period?'match':'different';out.unit=a.unit===declaration.unit?'match':'different';out.scale=a.scale===declaration.scale?'match':'different';out.audit='metadata-only';
   if(out.bytes==='different'){out.status='different-source-bytes';out.reason='Recorded bytes differ from the selected workbook. This does not establish that the chart is stale.'}
   else if(out.bytes==='inconsistent-size'){out.status='source-reconstruction-held';out.audit='inconsistent';out.recomputation='held';out.reason='Recorded digest matches but workbook size does not.'}
   else{
    try{
     const headers=[a.categoryHeader,declaration.sourceB,declaration.sourceC,a.metricHeader];
     const raw=JSON.stringify({selection:catalog.selection,headers,fields:headers.slice(1).map(column=>({column,unit:a.unit,scale:a.scale,period:a.period})),rowCount:a.rowCount,operation:a.operation});
     let projection=projectionCache.get(raw);
     if(!projection){projection=await C.projectReview(file,raw);guard(e);projectionCache.set(raw,projection)}
     R.provePrior(p,projection);guard(e);
     const rr=projection.projection.rows,zeros=rr.filter(r=>r[1]===0).length;
     out.audit='reconstructed';out.recomputation='matches';out.coverage={resultRows:rr.length,zeroRows:zeros,nonzeroRows:rr.length-zeros};
     if(out.period==='different'){out.status='period-mismatch';out.reason='Original file reconstructs exactly; declared period differs from intended period.'}
     else if(out.unit==='different'||out.scale==='different'){out.status='basis-mismatch';out.reason='Original file reconstructs exactly; declared unit or scale differs from intended basis.'}
     else {out.status='verified';out.reason='Original local workbook reconstructs every selected D result and retained audit; declared basis matches.'}
    }catch{guard(e);out.status='source-reconstruction-held';out.audit='unverified';out.recomputation='held';out.reason='Matching recorded bytes but complete calculated chart and retained audit could not be reconstructed.'}
   }
  }
  rows.push(out);guard(e);
 }
 const final=await W.inspectReview(file);guard(e);if(!same(final,catalog))fail('Source changed during review.');
 const visible=slides.filter(s=>!s.hidden).length;
 const result=freeze({kind:assigned?'localCalculatedAssignedSlotCoverage':'localCalculatedSnapshotCoverage',canApply:false,status:'review-only',intended:{sha256:catalog.selection.sourceSHA256,size:identity.size,profile:catalog.profile,name:'not-recorded',period:declaration.period,unit:declaration.unit,scale:declaration.scale},scope:{included:rows.length,excludedVisible:visible-rows.length,excludedHidden:slides.length-visible},verified:rows.filter(r=>r.status==='verified').length,rows,limitation:'Physical slide coverage only, not independent metrics or unique source counts. Calculated snapshots intentionally retain no source filename. Matching original local bytes and calculations are not source authenticity, current truth or cache freshness.'});
 results.set(result,e);return result;
 }catch{return held()}
}
// The normal standalone board still requires at least two real slots.
// This distinct read-only child proof is for one explicit physical assignment
// in the mixed board. No fabricated sibling or change to row verification.
function review(slides,scope,file,declaration,current){return reviewScope(slides,scope,file,declaration,current,false)}
function reviewAssignedSlot(slides,index,file,declaration,current){return reviewScope(slides,[index],file,declaration,current,true)}
function isCurrent(result){const e=results.get(result);return !!e&&checked(e)}
const api=Object.freeze({review,reviewAssignedSlot,isCurrent});
if(common)module.exports=api;else root.ChartformCalculatedSnapshotCoverage=api;
})(globalThis);
