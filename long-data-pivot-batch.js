// Two-target, one-source grouped CSV review. Delegates every arithmetic and
// per-chart proof to the existing fixed-cohort refresh. No editor writes here.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports;
const Refresh=common?require('./long-data-pivot-refresh.js'):root.ChartformLongDataPivotRefresh;
const fail=m=>{throw Error(m)},own=(v,k)=>Object.hasOwn(v,k);
const stable=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const same=(a,b)=>stable(a)===stable(b);
const fields=(v,keys)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
const dense=(v,n)=>Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length===n&&Reflect.ownKeys(v).length===n+1&&Array.from({length:n},(_,i)=>Object.getOwnPropertyDescriptor(v,String(i))).every(d=>d?.enumerable&&own(d,'value'));
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const reviews=new WeakMap(),drafts=new WeakMap(),asyncPrototype=Object.getPrototypeOf(async function(){});
const nativeRead=Blob.prototype.arrayBuffer,nativeName=Object.getOwnPropertyDescriptor(File.prototype,'name').get,nativeSize=Object.getOwnPropertyDescriptor(Blob.prototype,'size').get;
function fileMatches(file,catalog){
 try{return Object.getPrototypeOf(file)===File.prototype&&file.arrayBuffer===nativeRead&&!['name','size','arrayBuffer'].some(k=>own(file,k))&&nativeName.call(file)===catalog.name&&nativeSize.call(file)===catalog.size}catch{return false}
}
// Retain exact object identities as well as the ordinary own descriptors and
// primitive data content. Do not freeze, mutate, or return any live project.
function capture(v){
 let count=300000,budget=48*1024*1024;const refs=[],descriptors=[],ancestors=new Set();
 function word(x){budget-=x.length;if(budget<0)fail('Batch review content exceeds the local limit.');return x.length+':'+x}
 function walk(x,depth){
  if(--count<0||depth>56)fail('Batch review content exceeds the local limit.');
  if(x===null)return 'n';if(x===undefined)return 'u';if(typeof x==='boolean')return x?'t':'f';if(typeof x==='string')return 's'+word(x);
  if(typeof x==='number'&&Number.isFinite(x)&&!Object.is(x,-0))return 'd'+word(String(x));
  if(!x||typeof x!=='object'||ancestors.has(x))fail('Batch review needs ordinary local project data.');
  const array=Array.isArray(x),keys=Reflect.ownKeys(x),proto=Object.getPrototypeOf(x);
  if(array?x.length>1500||!dense(x,x.length):proto!==Object.prototype||keys.some(k=>typeof k!=='string'))fail('Batch review needs ordinary local project data.');
  refs.push(x);ancestors.add(x);const ordinary=array?keys.filter(k=>k!=='length'):keys;
  const signature=[proto,...ordinary.map(k=>{const d=Object.getOwnPropertyDescriptor(x,k);if(!d?.enumerable||!own(d,'value'))fail('Batch review needs ordinary explicit fields.');return [k,d.enumerable,d.writable,d.configurable,d.value]})];
  descriptors.push(signature);
  const out=(array?'a':'o')+word(String(ordinary.length))+ordinary.map((k,i)=>word(k)+walk(signature[i+1][4],depth+1)).join('');
  ancestors.delete(x);return out
 }
 const bytes=walk(v,0);return {bytes,refs,descriptors}
}
function unchanged(v,w){
 try{const a=capture(v);return a.bytes===w.bytes&&a.refs.length===w.refs.length&&a.refs.every((x,i)=>x===w.refs[i])&&a.descriptors.every((list,i)=>list.length===w.descriptors[i].length&&list.every((d,j)=>j===0?d===w.descriptors[i][j]:d.every((e,k)=>Object.is(e,w.descriptors[i][j][k]))))}catch{return false}
}
function cohort(project,prior){
 return {category:project.headers[0],series:project.headers.slice(1).sort(),categories:project.rows.map(r=>r[0]).sort(),
  records:prior.coverage.cells.map(c=>[c.category,c.series,c.records,c.recordOrdinals]).sort((a,b)=>JSON.stringify(a.slice(0,2)).localeCompare(JSON.stringify(b.slice(0,2))))}
}
function sourceFor(c){return {name:c.name,sha256:c.sha256,size:c.size,bom:c.bom,rowCount:c.rowCount}}
function distinct(a,b){return a.categoryHeader===b.categoryHeader&&a.seriesHeader===b.seriesHeader&&a.categoryIndex===b.categoryIndex&&a.seriesIndex===b.seriesIndex&&a.metricHeader!==b.metricHeader&&a.metricIndex!==b.metricIndex&&a.rowGrain===b.rowGrain&&a.period===b.period}
function validate(targets,plans){
 if(!dense(targets,2)||!dense(plans,2)||targets.some(t=>!fields(t,['index','project'])||!Number.isSafeInteger(t.index)||Object.is(t.index,-0)||t.index<0||t.index>29)||
   targets[0].index===targets[1].index||targets[0].project===targets[1].project||plans.some((p,i)=>!fields(p,['index','mapping','policy'])||p.index!==targets[i].index))fail('Select exactly two distinct grouped chart slides and matching plans.');
 const prior=targets.map(t=>Refresh.verifyProject(t.project));
 const [a,b]=prior;
 if(!same(a.source,b.source)||!distinct(a.mapping,b.mapping)||!same(cohort(targets[0].project,a),cohort(targets[1].project,b)))fail('Both charts must retain the same prior local source, period, exact category/series records and distinct metric columns.');
 const [x,y]=plans.map(p=>p.mapping);
 if(!x||!y||!distinct(x,y)||x.categoryHeader!==a.mapping.categoryHeader||x.seriesHeader!==a.mapping.seriesHeader||
  x.metricHeader!==a.mapping.metricHeader||y.metricHeader!==b.mapping.metricHeader||x.rowGrain!==a.mapping.rowGrain||
  y.rowGrain!==b.mapping.rowGrain||x.unit!==a.mapping.unit||y.unit!==b.mapping.unit||
  plans.some((p,i)=>p.policy?.oldPeriod!==prior[i].mapping.period||p.policy?.newChartPeriod!==p.mapping.period))fail('Choose the same exact logical category/series columns, two distinct metric columns, retained units and grain, and one shared new reporting period.');
 return prior
}
function intact(e){return unchanged(e.targets,e.tw)&&unchanged(e.plans,e.pw)&&fileMatches(e.file,e.catalog)}
function assertReview(r,prior,plan,catalog){
 if(!same(r.beforeSource,prior.source)||!same(r.afterSource,sourceFor(catalog))||!same(r.afterMapping,plan.mapping)||
   r.newSubtitle!==plan.mapping.period||r.canApply!==false)fail('The individual grouped review is not bound to the exact common source and plan.')
}
async function preview(targets,file,catalog,plans){
 const tw=capture(targets),pw=capture(plans),e={targets,file,catalog,plans,tw,pw};const prior=validate(targets,plans);
 if(!intact(e))fail('Batch source, charts or declarations changed.');
 const list=[];
 for(let i=0;i<2;i++){
  const r=await Refresh.preview(targets[i].project,file,catalog,plans[i].mapping,plans[i].policy);
  if(!intact(e))fail('Batch source, charts or declarations changed during review.');
  assertReview(r,prior[i],plans[i],catalog);list.push(r)
 }
 if(!same(list[0].rawEvidence.map(x=>[x.record,x.category,x.series,x.categoryColumn,x.seriesColumn]),list[1].rawEvidence.map(x=>[x.record,x.category,x.series,x.categoryColumn,x.seriesColumn])))fail('Both reviews must retain the same exact new physical category and series records.');
 const noops=list.filter(r=>r.status==='no-op').length;
 if(noops===1)fail('One target is unchanged while the other changed. Refresh each chart separately.');
 const review=freeze({kind:'groupedCsvBatchReview',canApply:false,status:noops===2?'no-op':'changed',
   targets:list.map((r,i)=>({index:targets[i].index,review:r})),beforeSource:list[0].beforeSource,afterSource:list[0].afterSource});
 reviews.set(review,{...e,list,used:false,busy:false});return review
}
function approvalMatches(options,targets,list){
 if(!fields(options,['approved','targetApprovals','current'])||options.approved!==true||typeof options.current!=='function'||
    Object.getPrototypeOf(options.current)===asyncPrototype||!dense(options.targetApprovals,2))return false;
 return options.targetApprovals.every((a,i)=>fields(a,['index','approved','clearApproved'])&&a.index===targets[i].index&&a.approved===true&&a.clearApproved===!!list[i].summary.missingObserved)
}
async function confirm(targets,file,catalog,plans,review,options){
 const e=reviews.get(review);
 if(!e||e.used||e.busy||review.status==='no-op'||e.targets!==targets||e.file!==file||e.catalog!==catalog||e.plans!==plans||!intact(e)||!approvalMatches(options,targets,e.list))fail('Review both changed charts and explicitly approve each target and the complete batch.');
 const approvals=options.targetApprovals,aw=capture(approvals),current=options.current;
 const authorized=()=>!e.used&&e.busy&&intact(e)&&options.current===current&&options.targetApprovals===approvals&&unchanged(approvals,aw)&&approvalMatches(options,targets,e.list);
 const checked=()=>{if(!authorized())return false;let ok=false;try{ok=current()}catch{}return ok===true&&authorized()};
 e.busy=true;
 try{
  const result=[];
  for(let i=0;i<2;i++){
   if(!checked())fail('Current batch source, charts, declarations or approvals changed.');
   const d=await Refresh.confirm(targets[i].project,file,catalog,plans[i].mapping,plans[i].policy,e.list[i],{approved:true,current:checked});
   if(!checked()||d.kind!=='confirmedGroupedCsvRefreshDraft'||d.status!==e.list[i].status||
    !same(d.beforeSource,review.beforeSource)||!same(d.afterSource,review.afterSource)||!same(d.patch,e.list[i].patch))fail('The batch confirmation changed before both targets were verified.');
   result.push({index:targets[i].index,status:d.status,patch:d.patch})
  }
  if(!checked())fail('Current batch source, charts, declarations or approvals changed.');
  const draft=freeze({kind:'confirmedGroupedCsvBatchDraft',canApply:false,targets:result,beforeSource:review.beforeSource,afterSource:review.afterSource});
  drafts.set(draft,{e,options,approvals,aw,current});return draft
 }finally{e.busy=false;e.used=true}
}
// One synchronous, private receipt check immediately before the UI's atomic
// transaction. A fabricated, copied or previously consumed draft is held.
function take(targets,file,catalog,plans,draft,current){
 const d=drafts.get(draft);drafts.delete(draft);
 if(!d||d.e.targets!==targets||d.e.file!==file||d.e.catalog!==catalog||d.e.plans!==plans||d.current!==current||
   !intact(d.e)||d.options.current!==current||d.options.targetApprovals!==d.approvals||!unchanged(d.approvals,d.aw)||
   !approvalMatches(d.options,targets,d.e.list))fail('The exact one-use batch confirmation is unavailable. Review both charts again.');
 let ok=false;try{ok=current()}catch{}
 if(ok!==true||!intact(d.e)||d.options.current!==current||d.options.targetApprovals!==d.approvals||!unchanged(d.approvals,d.aw)||
   !approvalMatches(d.options,targets,d.e.list))fail('Current batch source, charts, declarations or approvals changed.');
 return draft
}
const api=Object.freeze({inspect:Refresh.inspect,preview,confirm,take});if(common)module.exports=api;else root.ChartformLongDataPivotBatch=api;
})(globalThis);
