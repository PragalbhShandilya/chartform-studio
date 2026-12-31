// Complete single-period source observations, not an extrema or ranking claim.
// Private reuse of the accepted cohort verifier; no public child receipt or
// authority. The original owner's request identity and content stay witnessed.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports;
const Core=common?require('./presenter-extrema.js'):root.ChartformPresenterExtrema;
const proxy=common?require('node:util').types.isProxy:()=>false;
const own=(x,k)=>Object.hasOwn(x,k),check=(ok,r)=>{if(!ok)throw Error(r)},freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const fields=(v,keys)=>v&&typeof v==='object'&&!proxy(v)&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
const ownerKeys=['session','attachmentRevision','file','sheet','chartRevision','chart','request'];
const keys=['metricHeader','measure','geographyHeader','periodHeader','period','unitHeader','unit','scaleHeader','scale','periodMode','scope','complete','confirmed'];
const held=()=>freeze({status:'held',canShow:false,canApply:false,canExport:false,reason:'complete-breakdown-unverified'});
const primitive=v=>v===null||typeof v==='string'||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)&&!Object.is(v,-0);
function createSession(owner){
 check(typeof owner==='function','presentation-owner-required');let prior=null,translated=null,witness=null,receipt=null,shown=null,generation=0;
 // The accepted core requires its own stable request object. Translate only
 // an exact primitive declaration; replacing or mutating the outer object
 // invalidates the translated identity, even with identical field values.
 function adapt(){const o=owner();check(fields(o,ownerKeys),'presentation-owner-required');const r=o.request;if(r===null){prior=witness=translated=null;return {...o,request:null}}
  check(fields(r,keys)&&keys.every(k=>primitive(r[k]))&&r.scope==='all-eligible'&&r.complete===true&&r.confirmed===true,'explicit-complete-breakdown-required');const data=Object.fromEntries(keys.map(k=>[k,r[k]])),sig=JSON.stringify(data);if(r!==prior||sig!==witness){prior=r;witness=sig;translated=Object.freeze({...data,extremum:'highest'})}return {...o,request:translated};
 }
 const inner=Core.createSession(adapt);
 function display(v,confirmed){check(v?.status===(confirmed?'temporary-presenter-extremum':'review-required')&&Array.isArray(v.observations)&&v.categoryCount===v.observations.length&&v.categoryCount>=2&&v.categoryCount<=10,'complete-breakdown-unverified');const result={status:confirmed?'temporary-presenter-breakdown':'review-required',canShow:confirmed,canApply:false,canExport:false,scope:'all-eligible',measure:v.measure,geographyHeader:v.geographyHeader,period:v.period,periodMode:v.periodMode,unit:v.unit,scale:v.scale,displayUnit:v.displayUnit,categoryCount:v.categoryCount,observations:v.observations,source:v.source,basis:v.basis,limitations:['All 2–10 eligible distinct geography rows in physical source order for this one exact General worksheet and declared period. No sorting, ranking, aggregation, joins or subsetting.','Each stored decimal value and cell is individually re-proved. Unit and scale are user-declared where not mapped; no independently verified source truth or freshness.','Temporary read-only answer; not a saved edit or export.']};if(confirmed)Object.assign(result,{session:v.session,physicalSlide:v.physicalSlide,chartRevision:v.chartRevision});return freeze(result)}
 function begin(){generation++;receipt=shown=null;return generation}
 function fail(token){if(token===generation){receipt=shown=null;inner.retire()}return held()}
 async function attach(){const token=begin();try{const a=await inner.attach();return token===generation&&a?.status==='attached-source'?a:fail(token)}catch{return fail(token)}}
 async function preview(catalog){const token=begin();try{const p=await inner.preview(catalog);if(token!==generation)return held();const d=display(p,false);receipt={outer:d,inner:p};return d}catch{return fail(token)}}
 async function confirm(draft,approval){const saved=receipt,token=begin();try{check(saved?.outer===draft,'fresh-explicit-breakdown-approval-required');const p=await inner.confirm(saved.inner,approval);if(token!==generation)return held();const result=display(p,true);check(inner.isCurrent(p),'stale-breakdown');shown={outer:result,inner:p};return result}catch{return fail(token)}}
 function isCurrent(plan){if(!shown||shown.outer!==plan)return false;if(!inner.isCurrent(shown.inner)){begin();return false}return true}
 function retire(){begin();inner.retire()}
 function detach(){begin();inner.detach();prior=witness=translated=null}
 return freeze({attach,preview,confirm,isCurrent,retire,detach,close:detach});
}
const api=Object.freeze({createSession});if(common)module.exports=api;else root.ChartformPresenterBreakdown=api;
})(globalThis);
