// Isolated proposed renewal, not mounted or applied in production.
// Trusted editor adapter owns actual read/commit. No caller-authored success
// receipts accepted; no exported authority/renew method.
(function(root){
'use strict';
const A=typeof module!=='undefined'&&module.exports?require('./worldbank-selectable-profiles.js'):root.ChartformWorldBankSelectableProfiles;
const fail=m=>{throw Error(m)},own=(x,k)=>Object.hasOwn(x,k),freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x)}return x};
function field(x,k){const d=x&&Object.getOwnPropertyDescriptor(x,k);if(!d?.enumerable||!own(d,'value'))fail('Plain caller witness required.');return d.value}
function capture(x,keys){if(!x||Object.getPrototypeOf(x)!==Object.prototype)fail('Plain caller witness required.');return Object.fromEntries(keys.map(k=>[k,field(x,k)]))}
function copy(v,depth=0,b={left:20000}){
 if(--b.left<0||depth>12)fail('Bounded witness required.');
 if(v===null||typeof v==='boolean'||typeof v==='string'&&v.length<=2000||typeof v==='number'&&Number.isFinite(v)&&!Object.is(v,-0))return v;
 if(Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length<=1500&&Reflect.ownKeys(v).length===v.length+1)return Array.from({length:v.length},(_,i)=>copy(field(v,String(i)),depth+1,b));
 if(v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===Object.keys(v).length){const o={};for(const k of Object.keys(v).sort()){if(['__proto__','prototype','constructor'].includes(k))fail('Unsupported key.');o[k]=copy(field(v,k),depth+1,b)}return o}
 fail('Plain exact witness required.')
}
const same=(a,b)=>JSON.stringify(copy(a))===JSON.stringify(copy(b));
const typed=Object.getPrototypeOf(Uint8Array.prototype),len=Object.getOwnPropertyDescriptor(typed,'length').get,buf=Object.getOwnPropertyDescriptor(typed,'buffer').get;
const isBytes=a=>{try{return a instanceof Uint8Array&&Object.getPrototypeOf(a)===Uint8Array.prototype&&buf.call(a) instanceof ArrayBuffer&&len.call(a)>=2&&len.call(a)<=1024*1024&&!['buffer','length','byteLength','byteOffset','slice','every','constructor'].some(k=>own(a,k))}catch{return false}};
const sameBytes=(a,b)=>isBytes(a)&&len.call(a)===b.length&&b.every((v,i)=>a[i]===v);
function exactArgs(args,a,objects={},raw){for(const k of Object.keys(a)){const v=field(args,k);if(v!==a[k]||own(objects,k)&&!same(v,objects[k]))return false}return raw===undefined||sameBytes(a.rawBytes,raw)}
const scopeOK=s=>s&&Object.keys(s).length===3&&typeof s.chartId==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(s.chartId)&&Number.isSafeInteger(s.projectRevision)&&s.projectRevision>=0&&Number.isSafeInteger(s.requestEpoch)&&s.requestEpoch>=0;
const chartFrom=s=>({headers:s.headers,rows:s.rows});
function expectedSource(s){const p=s.profile,q=s.request;return freeze({type:'line',indicatorId:q.indicatorId,unit:p.unit,source:'World Bank · '+q.indicatorId,link:'https://data.worldbank.org/indicator/'+q.indicatorId,sourceLinks:[{title:'World Bank · '+q.title,url:q.endpoint}],sourceRows:s.rows.map(()=>[q.endpoint]),sourceRetrievedAt:s.localFetchedAt,sourceNote:'Source: World Bank · Reported update '+s.providerReportedMetadata.lastUpdated,webDataEdited:false,rawSHA256:s.rawSHA256,providerReportedMetadata:s.providerReportedMetadata})}
// read() returns the actual target and state identity tokens (never recreated
// wrappers), the exact live chart, scope and actual source evidence. It must
// consult real editor state + private ephemeral source receipt; it must not
// synthesize an expected result from proposed rows. commit() is trusted
// synchronous atomic editor update with real rollback, not caller code.
function createRenewingSession(adapter){
 const {read,commit}=capture(adapter,['read','commit']);if(typeof read!=='function'||typeof commit!=='function')fail('Trusted synchronous editor adapter required.');
 const core=A.createSession(),newReviews=new WeakMap(),bindings=new WeakMap(),refreshReviews=new WeakMap(),receipts=new WeakMap(),issuedStates=new WeakSet();let activeCommit=null;
 function live(){const x=capture(read(),['target','state','scope','chart','source','appearance']),scope=freeze(copy(x.scope));if(!x.target||typeof x.target!=='object'||!x.state||typeof x.state!=='object'||!scopeOK(scope))fail('Exact live editor identity required.');return {refs:x,scope,chart:freeze(copy(x.chart)),source:freeze(copy(x.source)),appearance:freeze(copy(x.appearance))}}
 function sameLive(a,b){return a.refs.target===b.refs.target&&a.refs.state===b.refs.state&&a.refs.chart===b.refs.chart&&a.refs.scope===b.refs.scope&&a.refs.source===b.refs.source&&a.refs.appearance===b.refs.appearance&&same(a.scope,b.scope)&&same(a.chart,b.chart)&&same(a.source,b.source)&&same(a.appearance,b.appearance)}
 function checkLive(expected){if(!sameLive(expected,live()))fail('Live chart/source/target witness changed.');return true}
 async function previewNew(args){
  if(activeCommit)fail('Commit in progress.');
  const a=capture(args,['request','rawBytes','responseURL','fetchedAt','scope','current']),before=live(),request=freeze(copy(a.request)),scope=freeze(copy(a.scope));
  if(a.scope!==before.refs.scope||!same(scope,before.scope)||!isBytes(a.rawBytes))fail('Actual pre-creation live scope required.');
  const raw=new Uint8Array(a.rawBytes);
  const stable=()=>exactArgs(args,a,{request,scope},raw);
  const current=()=>{if(!stable()||typeof a.current!=='function'||a.current()!==true||!stable())fail('Creation witness changed.');checkLive(before);if(!stable())fail('Creation witness changed.');return true};
  current();const r=await core.previewNew({...a,current});current();newReviews.set(r,{before,args,a,request,scope,raw,stable});return r
 }
 function bindCreated(args){
  const a=capture(args,['review','chart','scope','approved','current']),prior=newReviews.get(a.review);
  if(activeCommit||!prior)fail('No current issued new source review.');
  const x=live(),chart=freeze(copy(a.chart)),scope=freeze(copy(a.scope)),src=expectedSource(a.review.source);
  const exact=()=>prior.stable()&&exactArgs(args,a,{chart,scope})&&x.refs.target===prior.before.refs.target&&x.refs.state!==prior.before.refs.state&&x.refs.chart!==prior.before.refs.chart&&!issuedStates.has(x.refs.state)&&same(x.scope,{...prior.before.scope,projectRevision:prior.before.scope.projectRevision+1})&&x.refs.chart===a.chart&&x.refs.scope===a.scope&&same(x.chart,chart)&&same(x.scope,scope)&&same(x.source,src);
  const current=()=>{if(!exact()||typeof a.current!=='function'||a.current()!==true||!exact())fail('Creation witness changed.');checkLive(x);if(!exact())fail('Creation witness changed.');return true};
  current();const b=core.bindCreated({...a,current});current();newReviews.delete(a.review);issuedStates.add(x.refs.state);bindings.set(b,{live:x,source:a.review.source,latest:0});return b
 }
 async function previewRefreshForApproval(args){
  const a=capture(args,['binding','chart','scope','rawBytes','responseURL','fetchedAt','current','approvedReviewOnly','reviewEpoch']),rec=bindings.get(a.binding);
  if(!rec||activeCommit||!isBytes(a.rawBytes)||a.chart!==rec.live.refs.chart||a.scope!==rec.live.refs.scope||!Number.isSafeInteger(a.reviewEpoch)||a.reviewEpoch<=rec.latest||a.reviewEpoch<=rec.live.scope.requestEpoch)fail('Fresh current bound chart and renewal review epoch required.');
  const raw=new Uint8Array(a.rawBytes),chart=freeze(copy(a.chart)),scope=freeze(copy(a.scope));rec.latest=a.reviewEpoch;const ticket={epoch:a.reviewEpoch};rec.ticket=ticket;
  // The actual editor epoch is new; original chart/target/source identity
  // and revision are unchanged. An editor read can never infer source binding.
  const before=live(),expectedEpoch={...rec.live.scope,requestEpoch:a.reviewEpoch};
  if(before.refs.target!==rec.live.refs.target||before.refs.state!==rec.live.refs.state||before.refs.chart!==rec.live.refs.chart||before.refs.source!==rec.live.refs.source||before.refs.appearance!==rec.live.refs.appearance||!same(before.scope,expectedEpoch)||!same(before.chart,chart)||!same(before.source,rec.live.source)||!same(before.appearance,rec.live.appearance))fail('Bound source or actual editor changed.');
  const stable=()=>bindings.get(a.binding)===rec&&rec.ticket===ticket&&exactArgs(args,a,{chart,scope},raw);
  const current=()=>{if(!stable()||typeof a.current!=='function'||a.current()!==true||!stable())fail('Current review witness changed.');checkLive(before);if(!stable())fail('Current review witness changed.');return true};
  current();const forward={...a,current},r=await core.previewRefreshForApproval(forward);current();
  let prepared=null;
  if(r.canAuthorize){
   const q=r.request,request={countryIds:q.countryIds,indicatorId:q.indicatorId,startYear:q.startYear,endYear:q.endYear};
   prepared=await core.previewNew({request,rawBytes:a.rawBytes,responseURL:a.responseURL,fetchedAt:a.fetchedAt,scope:before.refs.scope,current});current();
   if(prepared.source.rawSHA256!==r.currentRawSHA256||prepared.source.localFetchedAt!==r.currentLocalFetchedAt||!same(chartFrom(prepared.source),chartFrom(r))||!same(prepared.source.profile,r.profile)||!same(prepared.source.providerReportedMetadata,r.currentProviderReportedMetadata))fail('Renewal source evidence differs from approved comparison.');
  }
  refreshReviews.set(r,{a,args,raw,chart,scope,rec,ticket,before,current,stable,forward,prepared});return r
 }
 function commitRefresh(args){
  const a=capture(args,['review','binding','chart','scope','rawBytes','responseURL','fetchedAt','reviewEpoch','current','approvals','wholeApproved']),v=refreshReviews.get(a.review);
  if(activeCommit||!v||!v.prepared||a.binding!==v.a.binding||a.chart!==v.a.chart||a.scope!==v.a.scope||a.rawBytes!==v.a.rawBytes||a.responseURL!==v.a.responseURL||a.fetchedAt!==v.a.fetchedAt||a.reviewEpoch!==v.a.reviewEpoch||!v.stable())fail('No fresh prepared complete refresh review.');
  const approvals=freeze(copy(a.approvals)),stableApproval=()=>exactArgs(args,a,{chart:v.chart,scope:v.scope,approvals},v.raw);
  activeCommit={binding:a.binding,rec:v.rec,ticket:v.ticket};
  try{
   const current=()=>{if(!stableApproval()||!v.stable()||typeof a.current!=='function'||a.current()!==true||!stableApproval()||!v.stable())fail('Approval witness changed.');v.current();if(!stableApproval()||!v.stable())fail('Approval witness changed.');return true};
   // Actual private authorization object never returned to caller or
   // accepted as input. Stage94 core consumes it and retires old binding.
   const authorization=core.authorizeRefresh({...a,current});refreshReviews.delete(a.review);bindings.delete(a.binding);
   // Guard after last callback; never allow browser/UI caller to manufacture
   // receipt or claim success independently of the trusted editor.
   if(!stableApproval()||!exactArgs(v.args,v.a,{chart:v.chart,scope:v.scope},v.raw))return freeze({status:'not-applied',binding:null});
   let result=false,threw=false;try{result=commit(authorization,{target:v.before.refs.target,state:v.before.refs.state,scope:v.before.refs.scope});}catch{threw=true}
   let after;try{after=live()}catch{return freeze({status:'commit-unverified',binding:null})}
   if(result!==true||threw){return freeze({status:(result===false||threw)&&sameLive(v.before,after)?'not-applied':'commit-unverified',binding:null})}
   const expectScope={...v.before.scope,projectRevision:v.before.scope.projectRevision+1},expectSource=expectedSource(v.prepared.source);
   const verified=()=>after.refs.target===v.before.refs.target&&after.refs.state!==v.before.refs.state&&!issuedStates.has(after.refs.state)&&after.refs.chart!==v.before.refs.chart&&same(after.scope,expectScope)&&same(after.chart,chartFrom(v.prepared.source))&&same(after.source,expectSource)&&same(after.appearance,v.before.appearance)&&stableApproval()&&exactArgs(v.args,v.a,{chart:v.chart,scope:v.scope},v.raw)&&v.rec.ticket===v.ticket;
   if(!verified())return freeze({status:'commit-unverified',binding:null});
   // Core-issued success receipt is internal and keyed to exact auth object.
   // Independently re-read actual editor after trusted commit; never a user
   // supplied receipt or deserialized proof.
   receipts.set(authorization,{after,ticket:v.ticket});
   const currentAfter=()=>{if(receipts.get(authorization)?.after!==after||!verified())fail('Renewal receipt invalid.');checkLive(after);if(!verified())fail('Renewal witness changed.');return true};
   let binding;try{currentAfter();binding=core.bindCreated({review:v.prepared,chart:after.refs.chart,scope:after.refs.scope,approved:true,current:currentAfter});currentAfter();}catch{if(binding)core.invalidateRefresh(binding);receipts.delete(authorization);return freeze({status:'applied-binding-unavailable',binding:null})}
   receipts.delete(authorization);issuedStates.add(after.refs.state);bindings.set(binding,{live:after,source:v.prepared.source,latest:0});return Object.freeze({status:'applied-and-renewed',binding,chart:after.refs.chart,scope:after.refs.scope});
  }finally{activeCommit=null}
 }
 function cancelRefresh(binding,epoch){const rec=bindings.get(binding)||(activeCommit?.binding===binding?activeCommit.rec:null);if(!rec||rec.ticket?.epoch!==epoch)return false;rec.ticket={epoch,cancelled:true};core.cancelRefresh(binding,epoch);return true}
 function invalidate(binding){const rec=bindings.get(binding)||(activeCommit?.binding===binding?activeCommit.rec:null);if(!rec)return false;rec.ticket=null;bindings.delete(binding);core.invalidateRefresh(binding);return true}
 return Object.freeze({previewNew,bindCreated,previewRefreshForApproval,commitRefresh,cancelRefresh,invalidate});
}
const api=Object.freeze({createRenewingSession});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ChartformWorldBankRenewingSession=api;
})(globalThis);
