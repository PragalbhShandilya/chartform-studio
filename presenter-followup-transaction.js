// Unmounted private Studio transaction adapter for one genuine fresh follow-up.
// The eventual host binds actual local witness/graph/recovery helpers, never a
// caller-provided project setter. No event, UI, storage or export on creation.
(function(root){
'use strict';
const common=typeof module==='object'&&!!module.exports,FollowUp=common?require('./presenter-followup.js'):root.ChartformPresenterFollowUp;
const check=(ok,msg)=>{if(!ok)throw Error(msg)},eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),desc=Object.getOwnPropertyDescriptors,own=(x,k)=>Object.hasOwn(x,k),freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const held=(reason='follow-up-transaction-held')=>freeze({status:'held',canApply:false,canExport:false,reason});
const equalDesc=(a,b)=>!!a&&!!b&&a.enumerable===b.enumerable&&a.configurable===b.configurable&&own(a,'value')&&own(b,'value')&&a.writable===b.writable&&Object.is(a.value,b.value);
function ownEqual(o,d){return !!o&&Reflect.ownKeys(o).length===Reflect.ownKeys(d).length&&Reflect.ownKeys(d).every(k=>equalDesc(Object.getOwnPropertyDescriptor(o,k),d[k]))}
const hostKeys=['readOwner','snapshot','witness','model','available','scopeCurrent','modelMatches','graphOf','historyRoots','baseProject','recoverable','preflight','lock','install','persist','verifyRecovery','restore','renderCurrent','authorizeCreate','authorizeHistory'];
function createController(host){
 check(host&&Object.getPrototypeOf(host)===Object.prototype&&Reflect.ownKeys(host).length===hostKeys.length&&hostKeys.every(k=>{const d=Object.getOwnPropertyDescriptor(host,k);return d?.enumerable&&own(d,'value')&&typeof d.value==='function'}),'private-transaction-host-required');host=Object.freeze(Object.fromEntries(hostKeys.map(k=>[k,host[k]])));
 // Only this closure's own genuine queue can supply a plan. A caller cannot
 // inject another queue, fabricate a draft, or replace the selected rows.
 const q=FollowUp.createQueue(()=>host.readOwner());let work=null,generation=0,history=null,busy=false;
 function retireReview(){generation++;work=null;q.retireReview()}
 function clear(){retireReview();q.clear()}
 function local(t,inside=false){return host.scopeCurrent(t,inside)===true&&t.deck.length<30&&!t.deck.some(e=>e.roomId)&&t.active>=0&&t.active<t.deck.length}
 function active(w){return !!w&&work===w&&w.token===generation&&local(w.target)}
 async function review(){if(busy)return held();retireReview();const token=generation;try{const target=host.snapshot();check(local(target),'current-local-target-required');const w={target,token};work=w;const d=await q.review();check(active(w)&&d.status==='review-required','fresh-review-required');w.review=d;return d}catch{if(token===generation)retireReview();return held()}}
 async function confirm(draft,approval){const w=work;try{check(!busy&&active(w)&&w.review===draft&&!w.plan,'fresh-reviewed-target-required');const p=await q.confirm(draft,approval);check(active(w)&&p.status==='confirmed-follow-up-chart-draft'&&q.isCurrent(p),'exact-fresh-draft-required');w.plan=p;return p}catch{if(work===w)retireReview();return held()}}
 function current(plan){const w=work;try{if(!w||w.plan!==plan)return false;if(active(w)&&q.isCurrent(plan)&&active(w))return true}catch{}if(work===w)retireReview();return false}
 function projectFor(plan,t){
  check(plan.status==='confirmed-follow-up-chart-draft'&&plan.canApply===false&&plan.canExport===false&&plan.canShow===false,'fresh-private-plan-required');const d=plan.chart,s=plan.source,r=plan.question;
  check(d.chartType==='bar'&&d.headers.length===2&&d.rows.length===plan.categoryCount&&d.rows.length>=2&&d.rows.length<=10&&d.headers[0]===r.geographyHeader&&d.headers[1]===r.measure&&d.rows.every(row=>Array.isArray(row)&&row.length===2&&typeof row[0]==='string'&&Number.isFinite(row[1])&&!Object.is(row[1],-0)),'ordinary-category-chart-required');
  const audit={presenterFollowUp:{kind:'reviewed-local-breakdown-v1',source:{sha256:s.sha256,size:s.size,sheet:s.sheet,mapping:structuredClone(s.mapping)},question:structuredClone(r),originPhysicalSlide:plan.origin.physicalSlide,categoryCount:plan.categoryCount,precisionBasis:'Exact stored decimal; no scaling, sorting or source-truth claim'}};
  const p={...structuredClone(host.baseProject()),projectName:t.state.projectName,type:'bar',title:d.title,subtitle:d.subtitle,headers:structuredClone(d.headers),rows:structuredClone(d.rows),decimals:d.decimals,xTitle:d.xTitle,yTitle:d.yTitle,source:d.source,sourceNote:d.sourceNote,queryAudit:audit,link:'',sourceLinks:[],sourceRows:[],sourceRetrievedAt:'',webDataEdited:false,referenceImage:'',referenceName:'',legend:false,motion:'none',infographic:null,markers:[],overlays:[],skipPresentation:false};
  check(host.recoverable(p)===true,'ordinary-editable-chart-required');return p;
 }
 function rollback(t){try{host.lock(true);host.restore(t);try{host.renderCurrent()}catch{}host.restore(t);return host.modelMatches(t)===true}catch{return false}finally{host.lock(false)}}
 function historyState(){try{if(!history)return null;const t=history.position==='after'?history.after:history.before;if(!host.available()||host.modelMatches(t)!==true){history=null;return null}return history.position==='after'?'undo':'redo'}catch{history=null;return null}}
 function create(plan,approval){if(busy)return held();busy=true;const w=work;let previous=null,started=false,priorHistory=history;try{
  check(current(plan)&&host.authorizeCreate(approval)===true&&current(plan),'trusted-current-create-required');const t=w.target,p=projectFor(plan,t),expected=JSON.stringify(p),i=t.deck.length;previous=host.witness();check(active(w)&&host.modelMatches(previous)===true,'target-changed');
  // Original array and entries are never mutated. Same exact active chart,
  // stored history, baseline and sibling entries become the prior graph.
  check(Reflect.ownKeys(t.deck[t.active]).every(k=>typeof k==='string'&&['roomId','project','undo','redo','baseline'].includes(k)),'unsupported-active-entry');
  const oldActive={roomId:t.deck[t.active].roomId,project:t.state,undo:t.undo.slice(),redo:t.redo.slice(),baseline:t.baseline},entry={project:p},next=t.deck.slice();next[t.active]=oldActive;next.push(entry);
  const expectedEntries=desc(next),expectedEntry=desc(entry),expectedOldActive=desc(oldActive),projectGraph=host.graphOf([p,oldActive.undo,oldActive.redo]);
  const installed=()=>{const m=host.model();return host.available(true)===true&&m.routeEpoch===t.routeEpoch&&m.storage===previous.storage&&m.recovery===previous.recovery&&m.state!==t.state&&JSON.stringify(m.state)===expected&&m.version===t.version+1&&m.deck===next&&m.active===i&&m.range===null&&m.anchor===null&&m.baseline===null&&m.removed===t.removed&&m.draft===null&&!m.undo.length&&!m.redo.length&&ownEqual(next,expectedEntries)&&ownEqual(entry,expectedEntry)&&ownEqual(oldActive,expectedOldActive)&&projectGraph.intact()&&t.graph.intact(host.historyRoots())};
  started=true;host.lock(true);check(host.preflight(structuredClone(p))===true&&local(t,true)&&q.isCurrent(plan)&&host.authorizeCreate(approval)===true&&local(t,true)&&q.isCurrent(plan)&&JSON.stringify(p)===expected,'preflight-or-approval-held');
  check(q.consume(plan)===plan,'fresh-plan-consumption-held');work=null;generation++;
  check(host.install(next,i)===true&&installed()&&host.authorizeCreate(approval)===true&&installed()&&previous.storage.getItem('chartform-project')===previous.projectBytes&&previous.recovery.getItem('chartform-working-session')===previous.recoveryBytes,'incomplete-install');
  host.lock(false);check(host.persist(expected)===true&&installed()&&previous.storage.getItem('chartform-project')===expected&&host.verifyRecovery()===true&&installed()&&host.authorizeCreate(approval)===true&&installed(),'incomplete-recovery');
  const after=host.witness();check(host.modelMatches(after)===true,'unverified-after-state');history={before:previous,after,position:'after'};return freeze({status:'created-follow-up-slide',canApply:false,canExport:false,physicalSlide:i+1,categoryCount:plan.categoryCount});
 }catch{if(started){const ok=rollback(previous);history=ok?priorHistory:null;retireReview();return held(ok?'follow-up-transaction-rolled-back':'follow-up-rollback-unverified')}return held()}finally{if(started)host.lock(false);busy=false}}
 function historyAction(action,approval){if(busy)return held();busy=true;const phase=historyState();try{if(!phase||phase!==action||host.authorizeHistory(action,approval)!==true||historyState()!==phase){busy=false;return held()}}catch{busy=false;return held()}const job=history,from=phase==='undo'?job.after:job.before,to=phase==='undo'?job.before:job.after;try{host.lock(true);host.restore(to);check(host.renderCurrent()===true,'restore-render-held');host.restore(to);check(host.modelMatches(to)===true,'restore-unverified');job.position=phase==='undo'?'before':'after';return freeze({status:phase==='undo'?'undone-follow-up-slide':'redone-follow-up-slide',canApply:false,canExport:false})}catch{const ok=rollback(from);if(!ok)history=null;return held(ok?'follow-up-history-rolled-back':'follow-up-history-rollback-unverified')}finally{host.lock(false);busy=false}}
 return Object.freeze({keep:approval=>q.keep(approval),status:()=>q.status(),review,confirm,current,create,retireReview,clear,historyState,historyAction,retireHistory(){history=null}});
}
const api=Object.freeze({createController});if(common)module.exports=api;else root.ChartformPresenterFollowUpTransaction=api;
})(globalThis);
