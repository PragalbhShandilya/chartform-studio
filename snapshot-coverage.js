// Local snapshot coverage is not source authentication, auto-refresh or export gating.
// Reuse exact grouped and selected-wide audits and matching-file recomputation; no live references returned.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports,Refresh=common?require('./long-data-pivot-refresh.js'):root.ChartformLongDataPivotRefresh,Pivot=common?require('./long-data-pivot.js'):root.ChartformLongDataPivot,Wide=common?require('./wide-report.js'):root.ChartformWideReport;
const fail=m=>{throw Error(m)},own=(v,k)=>Object.hasOwn(v,k);
const stable=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const same=(a,b)=>stable(a)===stable(b);
const fields=(v,keys)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
const dense=(v,n)=>Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length===n&&Reflect.ownKeys(v).length===n+1&&Array.from({length:n},(_,i)=>Object.getOwnPropertyDescriptor(v,String(i))).every(d=>d?.enumerable&&own(d,'value'));
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const safe=(v,max)=>typeof v==='string'&&v.length>0&&v.length<=max&&v.trim()===v&&/[^\p{White_Space}\p{M}\u2800]/u.test(v)&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v)&&!/^[=+@-]|[{}]{2}/.test(v);
const asyncPrototype=Object.getPrototypeOf(async function(){}),nativeRead=Blob.prototype.arrayBuffer,nativeName=Object.getOwnPropertyDescriptor(File.prototype,'name').get,nativeSize=Object.getOwnPropertyDescriptor(Blob.prototype,'size').get;
const latest=new WeakMap(),results=new WeakMap();
function fileIdentity(file){try{if(Object.getPrototypeOf(file)!==File.prototype||file.arrayBuffer!==nativeRead||['name','size','arrayBuffer'].some(k=>own(file,k)))return null;const name=nativeName.call(file),size=nativeSize.call(file);return safe(name,255)&&/^.+\.csv$/i.test(name)&&Number.isSafeInteger(size)&&size>0&&size<=1048576?{name,size}:null}catch{return null}}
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

function validScope(slides,scope,period,current,assigned=false){
 if(!Array.isArray(slides)||slides.length<2||slides.length>100||!dense(slides,slides.length)||slides.some(s=>!fields(s,['name','hidden','project'])||typeof s.name!=='string'||s.name.length>180||typeof s.hidden!=='boolean'||!s.project||Object.getPrototypeOf(s.project)!==Object.prototype||s.hidden!==(s.project.skipPresentation===true))||new Set(slides.map(s=>s.project)).size!==slides.length||!Array.isArray(scope)||(assigned?scope.length!==1:scope.length<2||scope.length>10)||!dense(scope,scope.length)||new Set(scope).size!==scope.length||scope.some(i=>!Number.isSafeInteger(i)||Object.is(i,-0)||i<0||i>=slides.length||slides[i].hidden)||!safe(period,160)||typeof current!=='function'||Object.getPrototypeOf(current)===asyncPrototype)fail('Choose 2–10 distinct physical visible slides, an exact reporting period and a current local deck.');
}
function intact(e){try{return latest.get(e.slides)===e&&same(fileIdentity(e.file),e.identity)&&unchanged(e.slides,e.sw)&&unchanged(e.scope,e.cw)}catch{return false}}
function checked(e){if(!intact(e))return false;let result=false;try{result=e.current()}catch{return false}return result===true&&intact(e)}
function guard(e){if(!checked(e))fail('Source, selected slides or current report changed; reopen the coverage review.')}
function summary(s,index){return {index,slide:index+1,title:safe(s.name,180)?s.name:'Untitled slide',status:'unsupported',reason:'',audit:'not-reviewed',bytes:'unknown',name:'unknown',period:'unknown',recomputation:'not-reviewed',recorded:null,coverage:null}}
function classify(s,index){
 const out=summary(s,index),p=s.project,a=p.queryAudit;
 if(p.infographic!=null){out.reason='Non-chart or multi-element slide; grouped snapshot review does not inspect it.';return {out}}
 if(p.comparisonAnnotation!=null){out.reason='Bound comparison annotation is outside the supported grouped review.';return {out}}
 if(a?.wideReport||p.source==='Reviewed local wide CSV snapshot'){
  if(a?.wideReport?.kind!=='reviewed-wide-csv-metric'&&p.source!=='Reviewed local wide CSV snapshot'){out.reason='Wide CSV report snapshot not supported by this grouped review.';return {out}}
  let prior;
  try{prior=Wide.verifyRetainedMetric(p)}catch(error){
   const unsupported=error.message==='Use an ordinary static unannotated wide CSV metric chart without unsupported bindings.';
   out.status=unsupported?'unsupported':'inconsistent-record';out.audit=unsupported?'not-reviewed':'inconsistent';
   out.reason=unsupported?'Chart configuration is outside the supported ordinary wide snapshot review.':'Current chart and retained wide metric evidence do not verify consistently.';
   return {out};
  }
  out.audit='internally-consistent';out.profile='wide-selected-metric';out.recorded={name:prior.source.name,sha256:prior.source.sha256,size:prior.source.size,rowCount:prior.source.rowCount,period:prior.mapping.period,metric:prior.mapping.metric.header,unit:prior.mapping.metric.unit,scale:prior.mapping.metric.scale,category:prior.mapping.category.header,categoryColumn:prior.mapping.category.columnOrdinal,metricColumn:prior.mapping.metric.columnOrdinal};
  return {out,prior,wide:true};
 }
 if(!a?.longPivot){out.status=p.source==='Reviewed local CSV pivot'?'inconsistent-record':'no-evidence';out.audit=p.source==='Reviewed local CSV pivot'?'inconsistent':'none';out.reason='No complete retained grouped CSV audit.';return {out}}
 if(p.source!=='Reviewed local CSV pivot'){out.status='inconsistent-record';out.audit='inconsistent';out.reason='Retained grouped evidence does not match the current chart source designation.';return {out}}
 let prior;
 try{prior=Refresh.verifyProject(p)}catch(error){
  const unsupported=error.message==='Use an ordinary static unannotated grouped chart without unsupported bindings.';
  out.status=unsupported?'unsupported':'inconsistent-record';out.audit=unsupported?'not-reviewed':'inconsistent';out.reason=unsupported?'Chart configuration is outside the supported ordinary grouped review.':'Current chart and retained grouped evidence do not verify consistently.';return {out}
 }
 out.audit='internally-consistent';out.recorded={name:prior.source.name,sha256:prior.source.sha256,size:prior.source.size,rowCount:prior.source.rowCount,period:prior.mapping.period,metric:prior.mapping.metricHeader,unit:prior.mapping.unit};
 return {out,prior}
}
function matchesWideProjection(project,prior,reprojection,catalog){
 const old=prior.source,next=reprojection.source;
 return next.sha256===old.sha256&&next.sha256===catalog.sha256&&next.name===catalog.name&&next.size===old.size&&next.size===catalog.size&&next.bom===old.bom&&next.bom===catalog.bom&&next.rowCount===old.rowCount&&next.rowCount===catalog.rowCount&&next.columnCount===old.columnCount&&next.recordOrdinalBasis===old.recordOrdinalBasis&&
  same(prior.mapping,reprojection.mapping)&&same(prior.coverage,reprojection.coverage)&&same(prior.chronology,reprojection.chronology)&&prior.precisionBasis===reprojection.precisionBasis&&same(project.headers,reprojection.headers)&&same(project.rows,reprojection.rows)&&project.type===reprojection.chartType&&project.title===reprojection.title&&project.subtitle===reprojection.subtitle&&project.xTitle===reprojection.xTitle&&project.yTitle===reprojection.yTitle;
}
function matchesProjection(project,prior,pivot,catalog){
 const old=prior.source,newSource=pivot.source;
 if(old.sha256!==newSource.sha256||old.size!==newSource.size||old.bom!==newSource.bom||old.rowCount!==newSource.rowCount||!same(prior.mapping,pivot.mapping)||old.size!==catalog.size||old.bom!==catalog.bom||old.rowCount!==catalog.rowCount||prior.precisionBasis!==pivot.precisionBasis)return false;
 const columns=project.headers,rows=project.rows,expected=prior.coverage,actual=pivot.audit;
 if(pivot.headers.length!==columns.length||pivot.headers[0]!==columns[0]||columns.slice(1).some(x=>!pivot.headers.includes(x))||pivot.rows.length!==rows.length||rows.some(r=>!pivot.rows.some(n=>n[0]===r[0]))||actual.cells.length!==expected.cells.length||['numericRows','blankRows','absentCells','blankCells'].some(k=>actual[k]!==expected[k]))return false;
 const lookup=new Map(actual.cells.map(c=>[JSON.stringify([c.category,c.series]),c]));
 return expected.cells.every(c=>same(c,lookup.get(JSON.stringify([c.category,c.series]))));
}
async function reviewScope(slides,scope,file,period,current,assigned){
 const sw=capture(slides),cw=capture(scope);validScope(slides,scope,period,current,assigned);
 const identity=fileIdentity(file);if(!identity)fail('Choose an exact local CSV up to 1 MiB.');
 const e={slides,scope,file,period,current,identity,sw,cw};latest.set(slides,e);guard(e);
 const catalog=await Pivot.inspect(file);guard(e);
 const rows=[];
 for(const index of scope){
  const {out,prior,wide}=classify(slides[index],index);
  if(prior){
   out.bytes=prior.source.sha256===catalog.sha256?'match':'different';out.name=prior.source.name===catalog.name?'match':'different';out.period=prior.mapping.period===period?'match':'different';
   if(out.bytes==='match'){
    try{
     if(wide){
      const projection=await Wide.reprojectMetric(file,prior.mapping,slides[index].project.type);guard(e);
      if(!matchesWideProjection(slides[index].project,prior,projection,catalog))throw Error('mismatch');
      const a=projection.coverage;out.recomputation='matches';out.coverage={observed:a.observed,missing:a.missing,zero:a.zero,recordOrdinals:a.recordOrdinals.slice()};
     }else{
     const pivot=await Pivot.preview(file,catalog,prior.mapping);guard(e);
     if(!matchesProjection(slides[index].project,prior,pivot,catalog))throw Error('mismatch');
     const a=pivot.audit;
     out.recomputation='matches';out.coverage={numericRows:a.numericRows,blankRows:a.blankRows,absentCells:a.absentCells,blankCells:a.blankCells,zeroRecords:a.cells.reduce((n,c)=>n+c.zero,0),cells:a.cells.length};
     }
    }catch{guard(e);out.recomputation='held';out.status='source-reconstruction-held';out.reason='Matching recorded hash, but exact source-to-chart values and coverage could not be reconstructed.'}
   }
   if(out.recomputation!=='held'){
    if(out.bytes==='different'){out.status='different-source-bytes';out.reason='Recorded source bytes differ from the chosen file. This does not establish that the slide is stale.'}
    else if(out.period==='different'){out.status='period-mismatch';out.reason='Recorded user-declared period differs from the intended reporting period.'}
    else if(out.name==='different'){out.status='source-name-mismatch';out.reason='Bytes and recomputation match; the recorded and selected filenames differ.'}
    else {out.status='verified';out.reason=wide?'Current selected metric values and coverage reconstruct from the chosen bytes; declared period matches. Other metrics and original plan not reviewed.':'Current grouped values and coverage reconstruct from the chosen bytes; declared period matches.'}
   }
  }
  rows.push(out);guard(e);
 }
 // Re-read even when none of the included charts records a matching hash.
 const final=await Pivot.inspect(file);guard(e);
 if(!same(catalog,final))fail('Source changed during coverage review.');
 const visible=slides.filter(s=>!s.hidden).length;
 const result=freeze({kind:assigned?'localGroupedAssignedSlotCoverage':'localGroupedSnapshotCoverage',canApply:false,status:'review-only',intended:{name:assigned?'selected-not-shown':catalog.name,sha256:catalog.sha256,size:catalog.size,rowCount:catalog.rowCount,period},scope:{included:rows.length,excludedVisible:visible-rows.length,excludedHidden:slides.length-visible},verified:rows.filter(r=>r.status==='verified').length,rows});
 results.set(result,e);return result;
}
// The normal standalone board still requires at least two real slots.
// This distinct read-only child proof is for one explicit physical assignment
// in the mixed board. No fabricated sibling or change to row verification.
function review(slides,scope,file,period,current){return reviewScope(slides,scope,file,period,current,false)}
function reviewAssignedSlot(slides,index,file,period,current){return reviewScope(slides,[index],file,period,current,true)}
function isCurrent(result){const e=results.get(result);return !!e&&checked(e)}
const api=Object.freeze({review,reviewAssignedSlot,isCurrent});
if(common)module.exports=api;else root.ChartformSnapshotCoverage=api;
})(globalThis);
