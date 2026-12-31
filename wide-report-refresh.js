// Two retained selected-metric charts; one fresh strict wide CSV review.
// No project mutation, inferred mapping, source authentication or automatic refresh.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports,Wide=common?require('./wide-report.js'):root.ChartformWideReport;
const fail=m=>{throw Error(m)},own=(v,k)=>Object.hasOwn(v,k);
const stable=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const same=(a,b)=>stable(a)===stable(b);
const fields=(v,keys)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
const dense=(v,n)=>Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length===n&&Reflect.ownKeys(v).length===n+1&&Array.from({length:n},(_,i)=>Object.getOwnPropertyDescriptor(v,String(i))).every(d=>d?.enumerable&&own(d,'value'));
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const reviews=new WeakMap(),drafts=new WeakMap(),latest=new WeakMap(),asyncPrototype=Object.getPrototypeOf(async function(){});
const nativeRead=Blob.prototype.arrayBuffer,nativeName=Object.getOwnPropertyDescriptor(File.prototype,'name').get,nativeSize=Object.getOwnPropertyDescriptor(Blob.prototype,'size').get;
function fileMatches(file,catalog){
 try{return Object.getPrototypeOf(file)===File.prototype&&file.arrayBuffer===nativeRead&&!['name','size','arrayBuffer'].some(k=>own(file,k))&&nativeName.call(file)===catalog.name&&nativeSize.call(file)===catalog.size}catch{return false}
}
// Retain exact object identities as well as the ordinary own descriptors and
// primitive data content. Do not freeze, mutate, or return any live project.
function capture(v){
 let count=300000,budget=48*1024*1024;const refs=[],descriptors=[],ancestors=new Set();
 function word(x){budget-=x.length;if(budget<0)fail('Wide refresh review content exceeds the local limit.');return x.length+':'+x}
 function walk(x,depth){
  if(--count<0||depth>56)fail('Wide refresh review content exceeds the local limit.');
  if(x===null)return 'n';if(x===undefined)return 'u';if(typeof x==='boolean')return x?'t':'f';if(typeof x==='string')return 's'+word(x);
  if(typeof x==='number'&&Number.isFinite(x)&&!Object.is(x,-0))return 'd'+word(String(x));
  if(!x||typeof x!=='object'||ancestors.has(x))fail('Wide refresh review needs ordinary local project data.');
  const array=Array.isArray(x),keys=Reflect.ownKeys(x),proto=Object.getPrototypeOf(x);
  if(array?x.length>1500||!dense(x,x.length):proto!==Object.prototype||keys.some(k=>typeof k!=='string'))fail('Wide refresh review needs ordinary local project data.');
  refs.push(x);ancestors.add(x);const ordinary=array?keys.filter(k=>k!=='length'):keys;
  const signature=[proto,...ordinary.map(k=>{const d=Object.getOwnPropertyDescriptor(x,k);if(!d?.enumerable||!own(d,'value'))fail('Wide refresh review needs ordinary explicit fields.');return [k,d.enumerable,d.writable,d.configurable,d.value]})];
  descriptors.push(signature);
  const out=(array?'a':'o')+word(String(ordinary.length))+ordinary.map((k,i)=>word(k)+walk(signature[i+1][4],depth+1)).join('');
  ancestors.delete(x);return out
 }
 const bytes=walk(v,0);return {bytes,refs,descriptors}
}
function unchanged(v,w){
 try{const a=capture(v);return a.bytes===w.bytes&&a.refs.length===w.refs.length&&a.refs.every((x,i)=>x===w.refs[i])&&a.descriptors.every((list,i)=>list.length===w.descriptors[i].length&&list.every((d,j)=>j===0?d===w.descriptors[i][j]:d.every((e,k)=>Object.is(e,w.descriptors[i][j][k]))))}catch{return false}
}

function validate(targets,plan,policies){
 if(!dense(targets,2)||!dense(policies,2)||targets.some(t=>!fields(t,['index','project'])||!Number.isSafeInteger(t.index)||Object.is(t.index,-0)||t.index<0||t.index>=30)||targets[0].index===targets[1].index||targets[0].project===targets[1].project||!fields(plan,['category','metrics','snapshot','period','confirmed'])||!dense(plan.metrics,2)||plan.confirmed!==true)fail('Choose exactly two distinct physical retained metric charts and fresh declarations.');
 const prior=targets.map(t=>Wide.verifyRetainedMetric(t.project)),[a,b]=prior;
 const basis=(x,y)=>x.measure===y.measure&&x.unit===y.unit&&x.scale===y.scale&&x.header===y.header;
 if(!same(a.source,b.source)||!same(a.mapping.category,b.mapping.category)||a.mapping.snapshot!==b.mapping.snapshot||a.mapping.period!==b.mapping.period||
 a.mapping.metric.index===b.mapping.metric.index||a.mapping.metric.header===b.mapping.metric.header||!same(targets[0].project.rows.map(r=>r[0]),targets[1].project.rows.map(r=>r[0])))fail('Both charts must retain the same source, reporting period, snapshot, category mapping and exact ordered cohort, with distinct metrics.');
 if(!fields(plan.category,['index','header'])||plan.category.header!==a.mapping.category.header||plan.snapshot!==a.mapping.snapshot||
 plan.metrics.some((m,i)=>!fields(m,['index','header','chartType','measure','unit','scale','cadence','confirmed'])||m.confirmed!==true||!basis(m,prior[i].mapping.metric)||m.chartType!==targets[i].project.type||m.cadence!==prior[i].mapping.cadence)||
 policies.some((p,i)=>!fields(p,['index','oldPeriod','missingObserved','fixedOrderConfirmed','freshBasisConfirmed'])||p.index!==targets[i].index||p.oldPeriod!==prior[i].mapping.period||!['hold','clear'].includes(p.missingObserved)||p.fixedOrderConfirmed!==true||p.freshBasisConfirmed!==true))fail('Confirm the same exact logical fields, fixed row order, metric basis, chart type and current period, with explicit fresh declarations and missing-observation policy for each chart.');
 return prior
}
function intact(e){return latest.get(e.targets)===e&&unchanged(e.targets,e.tw)&&unchanged(e.plan,e.pw)&&unchanged(e.policies,e.ow)&&fileMatches(e.file,e.catalog)}
function sourceFrom(c){return {name:c.name,size:c.size,sha256:c.sha256,bom:c.bom,rowCount:c.rowCount,columnCount:c.headers.length,recordOrdinalBasis:'Decoded rectangular CSV records; header = 1, not physical text lines.'}}
function analyze(target,prior,slide,precision,policy){
 const p=target.project,m=slide.mapping;
 if(!same(p.headers,slide.headers)||p.rows.length!==slide.rows.length||p.rows.some((r,i)=>r[0]!==slide.rows[i][0]))fail('The new file must preserve the exact same category cohort and stored row order. No sorting is inferred.');
 if(p.type!==slide.chartType||p.title!==slide.title||p.xTitle!==slide.xTitle||p.yTitle!==slide.yTitle||!same(prior.chronology,slide.chronology)||precision!==prior.precisionBasis)fail('The reviewed current chart basis or chronology changed.');
 const diff=p.rows.map((r,i)=>({category:r[0],before:r[1],after:slide.rows[i][1],recordOrdinal:slide.coverage.recordOrdinals[i],valueChanged:!Object.is(r[1],slide.rows[i][1])}));
 const valuesChanged=diff.filter(x=>x.valueChanged).length,missingObserved=diff.filter(x=>x.before!==null&&x.after===null).length;
 if(missingObserved&&policy.missingObserved!=='clear')fail('Previously observed values are now missing. Choose explicit clear-to-null for that metric or revise the source.');
 const unit=m.metric.unit+(m.metric.scale===1?'':' × '+String(m.metric.scale));
 const patch={rows:structuredClone(slide.rows),subtitle:m.period,sourceNote:'Local CSV snapshot · '+unit+' · '+m.period+' (not linked to the source file)',queryAudit:{wideReport:{kind:'reviewed-wide-csv-metric',source:structuredClone(slide.source),mapping:structuredClone(m),coverage:structuredClone(slide.coverage),chronology:structuredClone(slide.chronology),precisionBasis:precision}}};
 // Exact new chart proof, keeping every non-patch field including style.
 Wide.verifyRetainedMetric({...p,...patch});
 const noOp=same(p.rows,patch.rows)&&same(p.queryAudit,patch.queryAudit)&&p.subtitle===patch.subtitle&&p.sourceNote===patch.sourceNote;
 return {index:target.index,status:noOp?'no-op':valuesChanged?'values-changed':'provenance-only',beforeSource:structuredClone(prior.source),afterSource:structuredClone(slide.source),beforeMapping:structuredClone(prior.mapping),afterMapping:structuredClone(m),beforeCoverage:structuredClone(prior.coverage),afterCoverage:structuredClone(slide.coverage),headers:p.headers.slice(),diff,summary:{valuesChanged,missingObserved},patch}
}
async function preview(targets,file,catalog,plan,policies){
 const e={targets,file,catalog,plan,policies,tw:capture(targets),pw:capture(plan),ow:capture(policies),used:false,busy:false},prior=validate(targets,plan,policies);
 latest.set(targets,e);if(!intact(e))fail('Current target, source or declarations changed.');
 const wide=await Wide.preview(file,catalog,plan);
 if(!intact(e)||wide.kind!=='wideCsvReportReview'||wide.canApply!==false||!same(wide.source,sourceFrom(catalog)))fail('Current target, source or declarations changed.');
 const list=wide.slides.map((slide,i)=>analyze(targets[i],prior[i],slide,wide.precisionBasis,policies[i]));
 const noops=list.filter(x=>x.status==='no-op').length;
 if(noops===1)fail('One retained chart is unchanged while the other differs; review both charts from the same exact previous basis.');
 const review=freeze({kind:'wideCsvRefreshReview',canApply:false,status:noops===2?'no-op':'changed',targets:list,beforeSource:structuredClone(prior[0].source),afterSource:structuredClone(wide.source)});
 reviews.set(review,{...e,owner:e,wide,list});return review
}
function approvalMatches(options,e){
 return fields(options,['approved','targetApprovals','current'])&&options.approved===true&&typeof options.current==='function'&&Object.getPrototypeOf(options.current)!==asyncPrototype&&dense(options.targetApprovals,2)&&options.targetApprovals.every((a,i)=>fields(a,['index','approved','clearApproved'])&&a.index===e.targets[i].index&&a.approved===true&&a.clearApproved===!!e.list[i].summary.missingObserved);
}
function reviewIntact(e){return intact(e.owner)}
async function confirm(targets,file,catalog,plan,policies,review,options){
 const e=reviews.get(review);
 if(!e||e.used||e.busy||review.status==='no-op'||e.targets!==targets||e.file!==file||e.catalog!==catalog||e.plan!==plan||e.policies!==policies||!reviewIntact(e)||!approvalMatches(options,e))fail('Review both changed metric charts and explicitly approve each target and the complete refresh.');
 const approvals=options.targetApprovals,aw=capture(approvals),current=options.current;
 const authorized=()=>!e.used&&e.busy&&reviewIntact(e)&&options.current===current&&options.targetApprovals===approvals&&unchanged(approvals,aw)&&approvalMatches(options,e);
 const checked=()=>{if(!authorized())return false;let ok=false;try{ok=current()}catch{}return ok===true&&authorized()};
 e.busy=true;
 try{
  if(!checked())fail('Current metric charts, source, declarations or approvals changed.');
  const d=await Wide.confirm(file,catalog,plan,e.wide,{wholeApproved:true,approvals:e.wide.slides.map(s=>({slot:s.slot,metricIndex:s.mapping.metric.index,approved:true})),current:checked});
  if(!checked()||d.kind!=='confirmedWideCsvReportDraft'||d.canApply!==false||d.drafts.length!==2||!same(d.source,review.afterSource))fail('Current wide refresh changed before confirmation.');
  const prior=validate(targets,plan,policies),list=d.drafts.map((slide,i)=>analyze(targets[i],prior[i],slide,d.precisionBasis,policies[i]));
  if(!same(list,e.list)||!checked())fail('Confirmed selected metric projection changed.');
  const draft=freeze({kind:'confirmedWideCsvRefreshDraft',canApply:false,targets:list.map(t=>({index:t.index,status:t.status,patch:t.patch})),beforeSource:review.beforeSource,afterSource:review.afterSource});
  drafts.set(draft,{e,options,approvals,aw,current});return draft
 }finally{e.busy=false;e.used=true}
}
function take(targets,file,catalog,plan,policies,draft,current){
 const d=drafts.get(draft);drafts.delete(draft);
 const valid=()=>d&&d.e.targets===targets&&d.e.file===file&&d.e.catalog===catalog&&d.e.plan===plan&&d.e.policies===policies&&d.current===current&&reviewIntact(d.e)&&d.options.current===current&&d.options.targetApprovals===d.approvals&&unchanged(d.approvals,d.aw)&&approvalMatches(d.options,d.e);
 if(!valid())fail('The exact one-use metric refresh confirmation is unavailable.');
 let ok=false;try{ok=current()}catch{}if(ok!==true||!valid())fail('Current metric refresh scope or approvals changed.');
 return draft
}
const api=Object.freeze({inspect:Wide.inspect,preview,confirm,take});if(common)module.exports=api;else root.ChartformWideReportRefresh=api;
})(globalThis);
