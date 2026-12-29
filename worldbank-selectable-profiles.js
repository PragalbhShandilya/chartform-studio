// Proposed standalone selectable profiles from separately observed Cloud samples.
// Existing Stage90 fixed route remains unchanged; this scratch wrapper accepts
// only subsets of a verified sample's explicit country/year cohort and profile
// metadata, not arbitrary URLs. No live requests, edits, credentials or storage.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports,K=common?require('./worldbank-source-profile-kernel.js'):root.ChartformWorldBankProfileKernel;
const typed=Object.getPrototypeOf(Uint8Array.prototype),typedBuffer=Object.getOwnPropertyDescriptor(typed,'buffer').get,typedLength=Object.getOwnPropertyDescriptor(typed,'length').get;
const isBytes=a=>{if(!(a instanceof Uint8Array)||Object.getPrototypeOf(a)!==Uint8Array.prototype)return false;try{const n=typedLength.call(a);return typedBuffer.call(a) instanceof ArrayBuffer&&n>=2&&n<=1024*1024&&!['buffer','length','byteLength','byteOffset','slice','every','constructor'].some(k=>Object.hasOwn(a,k))}catch{return false}};
const sameBytes=(a,b)=>{if(!isBytes(a)||typedLength.call(a)!==b.length)return false;for(let i=0;i<b.length;i++)if(a[i]!==b[i])return false;return true};
// Only data descriptors and plain dense structures; never invoke caller getters
// or accept partially captured witnesses. Bounded canonical identity comparison.
function witness(v,depth=0,b={left:20000}){
 if(--b.left<0||depth>12)fail('Bounded plain caller witness required.');
 if(v===null||typeof v==='boolean'||typeof v==='string'&&v.length<=2000||typeof v==='number'&&Number.isFinite(v)&&!Object.is(v,-0))return v;
 if(Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length<=1500&&Reflect.ownKeys(v).length===v.length+1){const r=[];for(let i=0;i<v.length;i++){const d=Object.getOwnPropertyDescriptor(v,String(i));if(!d?.enumerable||!own(d,'value'))fail('Plain dense caller array required.');r.push(witness(d.value,depth+1,b))}return r}
 if(v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===Object.keys(v).length){const r={};for(const k of Object.keys(v).sort()){const d=Object.getOwnPropertyDescriptor(v,k);if(!d?.enumerable||!own(d,'value')||['__proto__','prototype','constructor'].includes(k))fail('Plain caller data required.');r[k]=witness(d.value,depth+1,b)}return r}
 fail('Plain caller witness required.')
}
const equalWitness=(actual,captured)=>JSON.stringify(witness(actual))===JSON.stringify(captured);
function field(a,k){const d=a&&Object.getOwnPropertyDescriptor(a,k);if(!d?.enumerable||!own(d,'value'))fail('Plain caller argument required.');return d.value}
function captureArgs(a,ks){if(!a||Object.getPrototypeOf(a)!==Object.prototype)fail('Plain caller arguments required.');return Object.fromEntries(ks.map(k=>[k,field(a,k)]))}
function stableArgs(a,c,objects,raw){for(const k of Object.keys(c)){const actual=field(a,k);if(own(objects,k)){if(actual!==c[k]||!equalWitness(actual,objects[k]))return false}else if(actual!==c[k])return false}return raw===undefined||sameBytes(c.rawBytes,raw)}
function scopeOK(s){return Object.keys(s).length===3&&typeof s.chartId==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(s.chartId)&&Number.isSafeInteger(s.projectRevision)&&s.projectRevision>=0&&Number.isSafeInteger(s.requestEpoch)&&s.requestEpoch>=0}
const freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x)}return x},own=(x,k)=>Object.hasOwn(x,k),fail=m=>{throw Error(m)},MAX=Number.MAX_SAFE_INTEGER;
const profiles=freeze({
 'SP.POP.TOTL':{title:'Population',unit:'People',label:'Population, total',decimal:0,domain:'nonnegative-safe-integer',countries:['IND','USA','CHN'],start:2019,end:2022,observedSampleSHA256:'f75bc1ab2bdc786909356530c4fa9dd07ee4f58d8a5964537656a96348d7e5d1'},
 'NY.GDP.MKTP.CD':{title:'GDP',unit:'Current US$',label:'GDP (current US$)',decimal:0,domain:'nonnegative-bounded-decimal',countries:['IND','USA','CHN'],start:2019,end:2022,observedSampleSHA256:'2fca6416f6172716d1a8b02be41586abbb13bbc6087fa1169b24ec64a2d59ef3'},
 'NY.GDP.MKTP.KD.ZG':{title:'GDP growth',unit:'Annual %',label:'GDP growth (annual %)',decimal:1,domain:'signed-bounded-decimal',countries:['IND','USA','CHN'],start:2019,end:2022,observedSampleSHA256:'99f47d5bd4d643499c95d049f5e1c946221ebc57ad60fe1620f9e87857e44069'},
 'NY.GDP.PCAP.CD':{title:'GDP per capita',unit:'Current US$',label:'GDP per capita (current US$)',decimal:1,domain:'nonnegative-bounded-decimal',countries:['IND','GBR'],start:2020,end:2022,observedSampleSHA256:'7692471f2f9b294f1a68fc8d0ace91866ce168d4746f47bf516bb5c73606d591'}
});
const countries=freeze({IND:{name:'India',iso2:'IN'},USA:{name:'United States',iso2:'US'},CHN:{name:'China',iso2:'CN'},GBR:{name:'United Kingdom',iso2:'GB'}});
function registry(){return profiles}
function request(input){const q=K.request(input),p=profiles[q.indicatorId];if(!p||q.countryIds.some(c=>!p.countries.includes(c))||q.startYear<p.start||q.endYear>p.end)fail('Choose an explicit subset of the observed country/annual cohort for this indicator. Other combinations remain unverified.');return q}
function validDate(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s}
function validTime(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s}
function domain(v,p){if(v===null)return true;if(typeof v!=='number'||!Number.isFinite(v)||Object.is(v,-0)||Math.abs(v)>MAX)return false;if(p.domain==='nonnegative-safe-integer')return Number.isSafeInteger(v)&&v>=0;return p.domain==='signed-bounded-decimal'||v>=0}
async function validate(input,rawBytes,responseURL,fetchedAt){
 const captured=freeze(witness(input)),req=request(captured);if(!isBytes(rawBytes))fail('Exact raw bounded connector response required.');const bytes=new Uint8Array(rawBytes),r=await K.parse(captured,bytes,responseURL),p=profiles[req.indicatorId],parsed=JSON.parse(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)),m=parsed[0];
 if(!own(m,'sourceid')||m.sourceid!=='2'||!validTime(fetchedAt)||!own(m,'lastupdated')||!validDate(m.lastupdated)||m.lastupdated>fetchedAt.slice(0,10))fail('Expected observed literal WDI metadata and provider date no later than explicitly captured UTC fetch date.');
 for(const o of parsed[1]){
  if(!own(o.indicator,'value')||o.indicator.value!==p.label||!own(o.country,'id')||o.country.id!==countries[o.countryiso3code].iso2||!own(o,'obs_status')||o.obs_status!==''||!own(o,'unit')||o.unit!==''||!own(o,'decimal')||o.decimal!==p.decimal||!own(o,'value')||!domain(o.value,p))fail('Unexpected observed indicator/country metadata or value outside its exact declared profile.');
 }
 // Preserve canonical JavaScript parsed decimals exactly. decimal metadata is
 // not a rounding instruction. Parent-observed full grid samples are evidence
 // of a profile only; any selectable subset must pass its actual live response.
 return freeze({...r,profile:{indicatorId:req.indicatorId,label:p.label,unit:p.unit,decimalMetadata:p.decimal,domain:p.domain,allowedCountries:p.countries,observedYears:[p.start,p.end],observedSampleSHA256:p.observedSampleSHA256},localFetchedAt:fetchedAt,validationBasis:'Strict response profile and complete exact selected grid; observed sample hashes are not proof of all selectable subset requests or source authenticity.'})
}
function createSession(){
 const kernel=K.createSession(),issued=new WeakMap(),bound=new WeakMap(),refreshReviews=new WeakMap(),latest=new WeakMap();
 function guard(args,captured,objects,raw){
  const stable=()=>stableArgs(args,captured,objects,raw);
  return ()=>{if(!stable()||typeof captured.current!=='function'||captured.current()!==true||!stable())fail('Guarded caller source, chart or review scope changed.');return true}
 }
 async function previewNew(args){
  const a=captureArgs(args,['request','rawBytes','responseURL','fetchedAt','scope','current']),input=freeze(witness(a.request)),scope=freeze(witness(a.scope));
  request(input);if(!scopeOK(scope)||!isBytes(a.rawBytes))fail('Current explicit connector review required.');
  const raw=new Uint8Array(a.rawBytes),current=guard(args,a,{request:input,scope},raw);current();
  const checked=await validate(input,raw,a.responseURL,a.fetchedAt);current();
  const r=await kernel.previewNew({request:input,rawBytes:raw,responseURL:a.responseURL,scope,current});
  if(r.source.rawSHA256!==checked.rawSHA256)fail('Guarded raw source changed.');current();
  const result=freeze({...r,source:checked});issued.set(result,{kernelReview:r,source:checked,scope});return result
 }
 function bindCreated(args){
  const a=captureArgs(args,['review','chart','scope','approved','current']),rec=issued.get(a.review),scope=freeze(witness(a.scope)),chart=freeze(witness(a.chart));
  if(!rec||a.approved!==true||!scopeOK(scope)||scope.chartId!==rec.scope.chartId||scope.requestEpoch!==rec.scope.requestEpoch||scope.projectRevision!==rec.scope.projectRevision+1)fail('No guarded issued source review to bind.');
  const current=guard(args,a,{scope,chart});current();
  const b=kernel.bindCreated({review:rec.kernelReview,chart,scope,approved:true,current});current();
  const binding=freeze({...b,profile:rec.source.profile,localFetchedAt:rec.source.localFetchedAt});
  issued.delete(a.review);bound.set(binding,{kernelBinding:b,scope,chart,request:freeze({countryIds:b.request.countryIds,indicatorId:b.request.indicatorId,startYear:b.request.startYear,endYear:b.request.endYear}),source:rec.source});return binding
 }
 async function previewRefresh(args){
  const a=captureArgs(args,['binding','chart','scope','rawBytes','responseURL','fetchedAt','current','approvedReviewOnly']),rec=bound.get(a.binding),scope=freeze(witness(a.scope)),chart=freeze(witness(a.chart));
  if(!rec||a.approvedReviewOnly!==true||!scopeOK(scope)||!equalWitness(scope,rec.scope)||!equalWitness(chart,rec.chart)||!isBytes(a.rawBytes))fail('Current guarded session binding required.');
  const raw=new Uint8Array(a.rawBytes),current=guard(args,a,{scope,chart},raw);current();
  const checked=await validate(rec.request,raw,a.responseURL,a.fetchedAt);current();
  const r=await kernel.previewRefresh({binding:rec.kernelBinding,chart,scope,rawBytes:raw,responseURL:a.responseURL,current,approvedReviewOnly:true});
  if(checked.rawSHA256!==r.currentRawSHA256)fail('Guarded raw response changed.');current();
  return freeze({...r,profile:checked.profile,originalLocalFetchedAt:rec.source.localFetchedAt,currentLocalFetchedAt:checked.localFetchedAt,validationBasis:checked.validationBasis})
 }
 // New standalone, explicit complete-cohort review and single-use authorization.
 // The caller later applies the returned replacement synchronously using its
 // current undo-aware chart mutation; this prototype never writes chart state.
 async function previewRefreshForApproval(args){
  const a=captureArgs(args,['binding','chart','scope','rawBytes','responseURL','fetchedAt','current','approvedReviewOnly','reviewEpoch']),rec=bound.get(a.binding);
  if(!rec)fail('Current guarded session binding required.');
  const previous=latest.get(a.binding);if(!Number.isSafeInteger(a.reviewEpoch)||a.reviewEpoch<=rec.scope.requestEpoch||previous&&a.reviewEpoch<=previous.epoch)fail('Fresh increasing review epoch required.');
  // Starting another valid epoch irrevocably invalidates any prior review.
  const ticket={epoch:a.reviewEpoch};latest.set(a.binding,ticket);
  const chart=freeze(witness(a.chart)),scope=freeze(witness(a.scope));if(a.approvedReviewOnly!==true||!equalWitness(scope,rec.scope)||!equalWitness(chart,rec.chart)||!isBytes(a.rawBytes)||!validTime(a.fetchedAt)||a.fetchedAt<=rec.source.localFetchedAt)fail('Fresh exact bound chart, source receipt time and scope required.');
  const raw=new Uint8Array(a.rawBytes),current=guard(args,a,{chart,scope},raw);
  const live=()=>{if(latest.get(a.binding)!==ticket||bound.get(a.binding)!==rec)fail('Refresh review superseded or session retired.');current();if(latest.get(a.binding)!==ticket||bound.get(a.binding)!==rec)fail('Refresh review superseded or session retired.');return true};
  live();
  const reviewed=await previewRefresh({binding:a.binding,chart,scope,rawBytes:raw,responseURL:a.responseURL,fetchedAt:a.fetchedAt,current:live,approvedReviewOnly:true});live();
  if(reviewed.originalRawSHA256!==a.binding.rawSHA256||reviewed.originalLocalFetchedAt!==a.binding.localFetchedAt||reviewed.currentLocalFetchedAt!==a.fetchedAt||reviewed.profile.indicatorId!==rec.request.indicatorId||reviewed.profile.unit!==rec.source.profile.unit||reviewed.currentProviderReportedMetadata.lastUpdated<rec.source.providerReportedMetadata.lastUpdated||!equalWitness(reviewed.headers,witness(rec.chart.headers)))fail('Guarded source identity or unit changed.');
  const changed=reviewed.groups.filter(g=>g.status!=='unchanged'),canAuthorize=changed.length>0&&reviewed.currentCoverage.numeric>0;
  const result=freeze({...reviewed,kind:'completeKnownWorldBankRefreshApprovalReview',reviewEpoch:a.reviewEpoch,changedCount:changed.length,unchangedCount:reviewed.groups.length-changed.length,canAuthorize,wholeApproval:false,canApply:false});
  // Private original arguments + exact raw bytes + immutable result. Never
  // accept a deserialized review, externally supplied groups, or copied binding.
  refreshReviews.set(result,{a,args,scope,chart,raw,ticket,rec,live,changed});return result
 }
 function authorizeRefresh(args){
  const a=captureArgs(args,['review','binding','chart','scope','rawBytes','responseURL','fetchedAt','reviewEpoch','current','approvals','wholeApproved']),v=refreshReviews.get(a.review);
  if(!v||!a.review.canAuthorize||a.wholeApproved!==true||a.binding!==v.a.binding||a.chart!==v.a.chart||a.scope!==v.a.scope||a.rawBytes!==v.a.rawBytes||a.responseURL!==v.a.responseURL||a.fetchedAt!==v.a.fetchedAt||a.reviewEpoch!==v.a.reviewEpoch||latest.get(a.binding)!==v.ticket||bound.get(a.binding)!==v.rec)fail('Current complete changed-cohort review and explicit whole approval required.');
  const approvals=freeze(witness(a.approvals));const expected=v.changed.map(g=>({id:g.id,before:g.before,after:g.after,checked:true}));
  // An exact ordered approval list covers every changed cell once, no
  // unchecked/missing/extra group, no unchanged acknowledgement masquerade.
  if(!equalWitness(approvals,witness(expected)))fail('All exact changed observations require fresh individual approval.');
  const current=guard(args,a,{chart:v.chart,scope:v.scope,approvals},v.raw);
  const check=()=>{v.live();current();if(!stableArgs(v.args,v.a,{chart:v.chart,scope:v.scope},v.raw)||!stableArgs(args,a,{chart:v.chart,scope:v.scope,approvals},v.raw)||latest.get(a.binding)!==v.ticket||bound.get(a.binding)!==v.rec)fail('Refresh witness or approval changed.');};
  check();
  const r=a.review,result=freeze({kind:'oneShotCompleteWorldBankRefreshAuthorization',scope:v.scope,reviewEpoch:r.reviewEpoch,request:r.request,profile:r.profile,headers:r.headers,rows:r.rows,originalRawSHA256:r.originalRawSHA256,currentRawSHA256:r.currentRawSHA256,originalLocalFetchedAt:r.originalLocalFetchedAt,currentLocalFetchedAt:r.currentLocalFetchedAt,currentProviderReportedMetadata:r.currentProviderReportedMetadata,changedCount:r.changedCount,unchangedCount:r.unchangedCount,coverage:r.currentCoverage,retireBinding:true});
  check();
  // Consume and retire old binding before returning. No silent rebind; a
  // subsequent refresh cannot reuse this source session or prior approvals.
  refreshReviews.delete(a.review);latest.delete(a.binding);bound.delete(a.binding);return result
 }
 function cancelRefresh(binding,reviewEpoch){const t=latest.get(binding);if(!t||t.epoch!==reviewEpoch||!bound.has(binding))return false;latest.set(binding,{epoch:reviewEpoch,cancelled:true});return true}
 function invalidateRefresh(binding){if(bound.has(binding)){latest.delete(binding);bound.delete(binding);return true}return false}
 return Object.freeze({previewNew,bindCreated,previewRefresh,previewRefreshForApproval,authorizeRefresh,cancelRefresh,invalidateRefresh});
}
const A=Object.freeze({registry,request,validate,createSession});if(common)module.exports=A;else root.ChartformWorldBankSelectableProfiles=A;
})(globalThis);
