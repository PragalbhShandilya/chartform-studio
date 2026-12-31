// One read-only two-mark comparison of canonical stored decimal chart numbers.
// The Studio owner must supply its authoritative applied chart snapshot.
// No DOM geometry, chart writes, persisted numeric prose or source-truth claim.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&!!module.exports&&typeof require==='function';
const Arithmetic=common?require('./aggregate-arithmetic.js'):root.ChartformAggregateArithmetic;
const proxy=common?require('node:util').types.isProxy:()=>false;
const own=(o,k)=>Object.hasOwn(o,k),fail=r=>{throw Error(r)},check=(ok,r)=>{if(!ok)fail(r)};
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const reason=e=>typeof e?.message==='string'&&/^[a-z][a-z0-9-]{0,63}$/.test(e.message)?e.message:'invalid-input';
const unavailable=r=>Object.freeze({status:'unavailable',canApply:false,reason:r});
const held=r=>Object.freeze({status:'held',canApply:false,reason:r});
const boundKinds=['bar','line'],modes=['absolute','relativePercent'],scales=[1,1000,1000000,1000000000];
const validId=v=>typeof v==='string'&&/^chart:[a-z0-9_-]{1,64}$/.test(v);
const safe=v=>typeof v==='string'&&v.length>0&&v.length<=120&&v===v.trim()&&/[^\p{White_Space}\p{M}\u2800]/u.test(v)&&
 !/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v);
const near=v=>v.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
const minNormal=2.2250738585072014e-308;
const finite=v=>typeof v==='number'&&Number.isFinite(v)&&!Object.is(v,-0)&&Math.abs(v)<=1e100&&(v===0||Math.abs(v)>=minNormal);
const sourceKeys=['chartId','revision','type','scope','complete','rowCount','visible','static','singleAxis','filtered','visualOrder','headers','rows','basis'];
const basisKeys=['seriesHeader','measure','unit','scale','axisLabel'];
const specKeys=['from','to','mode','basis','declarationsConfirmed'];
const bindingKeys=['kind','version','chartId','chartType','categoryHeader','from','to','mode','basis'];
const reviews=new WeakMap(),asyncPrototype=Object.getPrototypeOf(async function(){});
function object(v,keys,refs,code){
 check(v&&typeof v==='object'&&!proxy(v)&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length,code);
 refs.push(v);
 return Object.fromEntries(keys.map(k=>{const d=Object.getOwnPropertyDescriptor(v,k);check(d?.enumerable&&own(d,'value'),code);return [k,d.value]}))
}
function list(v,min,max,refs,code){
 check(!proxy(v)&&Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length>=min&&v.length<=max&&Reflect.ownKeys(v).length===v.length+1,code);
 refs.push(v);
 return Array.from({length:v.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(v,String(i));check(d?.enumerable&&own(d,'value'),code);return d.value})
}
function copyBasis(value,refs){
 const b=object(value,basisKeys,refs,'invalid-basis');
 check([b.seriesHeader,b.measure,b.unit,b.axisLabel].every(safe)&&scales.includes(b.scale),'invalid-basis');
 return b
}
function point(v,refs){
 const p=object(v,['category','seriesHeader'],refs,'invalid-point');
 check(safe(p.category)&&safe(p.seriesHeader),'invalid-point');return p
}
function sourceSnapshot(value){
 const refs=[],s=object(value,sourceKeys,refs,'invalid-source');
 check(validId(s.chartId)&&Number.isSafeInteger(s.revision)&&s.revision>0,'invalid-source-identity');
 check(boundKinds.includes(s.type)&&s.scope==='shared'&&s.complete===true&&s.visible===true&&s.static===true&&
   s.singleAxis===true&&s.filtered===false&&s.visualOrder==='stored','unsupported-chart');
 check(Number.isInteger(s.rowCount)&&s.rowCount>=2&&s.rowCount<=500,'incomplete-chart');
 s.headers=list(s.headers,2,9,refs,'invalid-headers');
 check(s.headers.every(safe)&&new Set(s.headers.map(near)).size===s.headers.length,'ambiguous-header');
 s.rows=list(s.rows,s.rowCount,s.rowCount,refs,'incomplete-chart').map(row=>{
  const copy=list(row,s.headers.length,s.headers.length,refs,'invalid-row');
  check(safe(copy[0])&&copy.slice(1).every(v=>v===null||finite(v)),'invalid-cell');return copy
 });
 check(new Set(s.rows.map(row=>near(row[0]))).size===s.rows.length,'ambiguous-category');
 s.basis=copyBasis(s.basis,refs);
 check(s.headers.indexOf(s.basis.seriesHeader)>0,'basis-series-missing');
 return {copy:s,refs}
}
function specSnapshot(value){
 const refs=[],s=object(value,specKeys,refs,'invalid-spec');
 s.from=point(s.from,refs);s.to=point(s.to,refs);s.basis=copyBasis(s.basis,refs);
 check(modes.includes(s.mode)&&s.declarationsConfirmed===true,'explicit-declaration-required');
 check(s.from.category!==s.to.category&&s.from.seriesHeader===s.to.seriesHeader&&s.from.seriesHeader===s.basis.seriesHeader,'distinct-same-series-points-required');
 return {copy:s,refs}
}
function bindingSnapshot(v){
 const refs=[],b=object(v,bindingKeys,refs,'invalid-binding');
 check(b.kind==='dataBoundComparison'&&b.version===1&&validId(b.chartId)&&boundKinds.includes(b.chartType)&&safe(b.categoryHeader)&&modes.includes(b.mode),'invalid-binding');
 b.from=point(b.from,refs);b.to=point(b.to,refs);b.basis=copyBasis(b.basis,refs);
 check(b.from.category!==b.to.category&&b.from.seriesHeader===b.to.seriesHeader&&b.from.seriesHeader===b.basis.seriesHeader,'invalid-binding');return b
}
const abs=n=>n<0n?-n:n;
function gcd(a,b){a=abs(a);b=abs(b);while(b)[a,b]=[b,a%b];return a||1n}
const power=n=>{check(Number.isSafeInteger(n)&&n>=0&&n<=900,'result-out-of-range');return 10n**BigInt(n)};
const maxMagnitude=power(100),minNormalN=22250738585072014n,minNormalD=power(324);
function exactSum(values){
 const a=Arithmetic.calculateExact(values,'sum');
 check(a.status==='verified','exact-calculation-unavailable');
 return [BigInt(a.numerator),BigInt(a.denominator)]
}
function reduce(n,d){check(d>0n,'exact-calculation-unavailable');const g=gcd(n,d);return [n/g,d/g]}
// Round the exact rational only for rendering, using the same 12-significant
// decimal convention as the existing aggregate review. Never use a rounded
// result as a stored chart number or as the next calculation's input.
function displayRational(n,d){
 check(abs(n)<=d*maxMagnitude,'result-out-of-range');
 if(n===0n)return {display:'0',displayApproximate:false};
 // Check the exact magnitude before display rounding, which can otherwise
 // make an unsupported subnormal rational look like a normal number.
 const a=abs(n);check(a*minNormalD>=d*minNormalN,'result-not-representable');let e=String(a).length-String(d).length;
 if(e>=0?a<d*power(e):a*power(-e)<d)e--;
 const shift=11-e,x=shift>=0?a*power(shift):a,y=shift>=0?d:d*power(-shift);
 let q=x/y;const rem=x%y;if(rem*2n>=y)q++;
 if(q>=power(12)){q/=10n;e++}
 const digits=String(q).replace(/0+$/,'');let display;
 if(e>=-6&&e<=11){
  if(e<0)display='0.'+'0'.repeat(-e-1)+digits;
  else if(digits.length<=e+1)display=digits+'0'.repeat(e+1-digits.length);
  else display=digits.slice(0,e+1)+'.'+digits.slice(e+1);
 }else display=digits[0]+(digits.length>1?'.'+digits.slice(1):'')+'e'+(e>=0?'+':'')+e;
 if(n<0n)display='-'+display;
 const numeric=Number(display);
 check(Number.isFinite(numeric)&&Math.abs(numeric)>=minNormal&&!Object.is(numeric,-0),'result-not-representable');
 return {display,displayApproximate:rem!==0n}
}
function exact(n,d){return {numerator:String(n),denominator:String(d)}}
function anchor(s,p){
 const rowIndex=s.rows.findIndex(r=>r[0]===p.category),headerIndex=s.headers.indexOf(p.seriesHeader);
 check(rowIndex>=0&&headerIndex>0,'anchor-missing');
 const value=s.rows[rowIndex][headerIndex];check(value!==null,'missing-selected-value');
 const [n,d]=exactSum([value]);
 return {category:p.category,seriesHeader:p.seriesHeader,rowIndex,headerIndex,seriesIndex:headerIndex-1,storedValue:value,canonicalStoredValue:String(value),exact:exact(n,d)}
}
function measure(s,b){
 check(s.chartId===b.chartId&&s.type===b.chartType&&s.headers[0]===b.categoryHeader,'source-identity-mismatch');
 check(same(s.basis,b.basis),'source-basis-mismatch');
 const from=anchor(s,b.from),to=anchor(s,b.to);
 let [n,d]=exactSum([to.storedValue,from.storedValue===0?0:-from.storedValue]);
 const relative=b.mode==='relativePercent';
 if(relative){
  check(from.storedValue>0,'nonpositive-relative-baseline');
  const [baseN,baseD]=exactSum([from.storedValue]);[n,d]=reduce(n*baseD*100n,d*baseN)
 }else [n,d]=reduce(n,d);
 const rounded=displayRational(n,d),direction=n>0n?'increase':n<0n?'decrease':'unchanged';
 const measurement={mode:b.mode,exact:exact(n,d),...rounded,direction,
  unit:relative?'%':b.basis.unit,scale:relative?1:b.basis.scale,representation:relative?'relative-percent':'stored-unit-delta'};
 const sign=direction==='increase'?'+':'',prefix=rounded.displayApproximate?'≈ ':'';
 const scaleText=b.basis.scale===1?(b.basis.unit==='%'?' (stored units)':''):' × '+String(b.basis.scale).replace(/\B(?=(\d{3})+(?!\d))/g,',')+' (stored units)';
 const label=relative?'Relative '+prefix+sign+rounded.display+'%':'Δ '+prefix+sign+rounded.display+' '+b.basis.unit+scaleText;
 return freeze({status:'available',canApply:false,measurement,
  renderEvidence:{kind:'twoMarkComparisonAnchors',geometry:'requires-current-rendered-mark-positions',plainTextLabel:label,
   chart:{chartId:s.chartId,revision:s.revision,type:s.type,categoryHeader:s.headers[0]},basis:{...b.basis},from,to},
  precisionBasis:'Exact rational of canonical stored decimal number strings; display rounds to 12 significant digits. Not original source lexical precision or independent source verification.'})
}
function evaluate(source,binding){
 if(binding===null||binding===undefined)return Object.freeze({status:'not-bound',canApply:false,reason:'no-binding'});
 try{const s=sourceSnapshot(source).copy,b=bindingSnapshot(binding);return measure(s,b)}catch(e){return unavailable(reason(e))}
}
function reviewCreation(source,spec){
 try{
  const current=sourceSnapshot(source),requested=specSnapshot(spec),s=current.copy,p=requested.copy;
  check(same(s.basis,p.basis),'source-basis-mismatch');
  const binding={kind:'dataBoundComparison',version:1,chartId:s.chartId,chartType:s.type,categoryHeader:s.headers[0],from:p.from,to:p.to,mode:p.mode,basis:p.basis};
  const result=measure(s,binding);
  const review=freeze({status:'review-required',canApply:false,bindingPreview:binding,measurement:result.measurement,renderEvidence:result.renderEvidence,precisionBasis:result.precisionBasis});
  reviews.set(review,{source,spec,current,requested,used:false});return review
 }catch(e){return unavailable(reason(e))}
}
function sameSnapshot(fresh,prior){return same(fresh.copy,prior.copy)&&fresh.refs.length===prior.refs.length&&fresh.refs.every((v,i)=>v===prior.refs[i])}
function confirmCreation(source,spec,review,options){
 try{
  const e=reviews.get(review);
  check(e&&!e.used&&e.source===source&&e.spec===spec&&review.status==='review-required','stale-creation-review');
  const o=object(options,['approved','current'],[],'invalid-approval');
  check(o.approved===true&&typeof o.current==='function'&&Object.getPrototypeOf(o.current)!==asyncPrototype,'explicit-current-approval-required');
  e.used=true;
  const fresh=()=>sameSnapshot(sourceSnapshot(source),e.current)&&sameSnapshot(specSnapshot(spec),e.requested);
  const live=()=>{const v=object(options,['approved','current'],[],'invalid-approval');return v.approved===true&&v.current===o.current};
  check(fresh()&&live(),'stale-creation-review');
  let approved=false;try{approved=o.current()}catch{}
  check(approved===true&&fresh()&&live(),'stale-creation-review');
  // Return only typed configuration; no numeric values, rendered label or
  // permission to apply. Future owner still checks its real editor scope.
  return freeze({status:'review-complete',canApply:false,binding:review.bindingPreview})
 }catch(e){return held(reason(e))}
}
const api=Object.freeze({evaluate,reviewCreation,confirmCreation});
if(common)module.exports=api;else root.ChartformComparisonAnnotation=api;
})(globalThis);
