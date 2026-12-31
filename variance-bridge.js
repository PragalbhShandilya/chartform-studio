// Read-only category change decomposition from a complete declared additive
// current chart. No causal explanation, relative percentage, conversion,
// provider request, chart mutation or native export authority.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports,A=common?require('./aggregate-arithmetic.js'):root.ChartformAggregateArithmetic,proxy=common?require('node:util').types.isProxy:()=>false;
const fail=r=>{throw Error(r)},check=(ok,r)=>{if(!ok)fail(r)},own=(v,k)=>Object.hasOwn(v,k);
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const held=e=>freeze({status:'held',canApply:false,reason:typeof e?.message==='string'&&/^[a-z][a-z0-9-]{0,80}$/.test(e.message)?e.message:'invalid-bridge-input'});
const safe=(s,max=120)=>typeof s==='string'&&s.length>0&&s.length<=max&&s.trim()===s&&/[^\p{White_Space}\p{M}\u2800]/u.test(s)&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(s),near=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
const number=v=>typeof v==='number'&&Number.isFinite(v)&&!Object.is(v,-0)&&Math.abs(v)<=1e100&&(v===0||Math.abs(v)>=2.2250738585072014e-308);
const units=['USD','EUR','GBP','INR','count','units'],scales=[1,1000,1000000,1000000000],asyncProto=Object.getPrototypeOf(async function(){});
function record(v,keys,refs,reason){
 check(v&&typeof v==='object'&&!proxy(v)&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length,reason);
 refs.push(v);return Object.fromEntries(keys.map(k=>{const d=Object.getOwnPropertyDescriptor(v,k);check(d?.enumerable&&own(d,'value'),reason);return [k,d.value]}))
}
function list(v,min,max,refs,reason){
 check(!proxy(v)&&Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length>=min&&v.length<=max&&Reflect.ownKeys(v).length===v.length+1,reason);
 refs.push(v);return Array.from({length:v.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(v,String(i));check(d?.enumerable&&own(d,'value'),reason);return d.value})
}
function headers(v,refs){const a=list(v,3,3,refs,'exact-three-headers-required');check(a.every(x=>safe(x))&&new Set(a.map(near)).size===3,'ambiguous-header');return a}
function resolve(h,name){const hits=h.flatMap((x,i)=>near(x)===near(name)?[i]:[]);return hits.length===1&&hits[0]>0&&h[hits[0]]===name?hits[0]:null}
function intent(prompt,chartHeaders,{externalScope=false}={}){
 if(typeof prompt!=='string'||!prompt.trim()||externalScope===true)return {kind:'other'};
 const p=prompt.trim(),plain=p.replace(/"[^"]*"/g,'');
 // Leave separately scoped uploads/reference/web to existing consent path.
 if(/\b(?:uploaded|attached|workbooks?|worksheets?|spreadsheets?|files?|datasets?|reference slide|previous slide|slide\s+\d+|web|internet|online|https?:\/\/)\b/i.test(plain)||/\.(?:csv|xlsx?|pptx?|docx?|txt|md)\b/i.test(p))return {kind:'other'};
 const requested=/\b(?:decompose|break down|explain|what drove|what contributed to|variance bridge|change bridge)\b/i.test(plain)&&/\b(?:change|variance|bridge|drove|contributed)\b/i.test(plain);
 if(!requested)return {kind:'other'};
 const hold=()=>({kind:'held',canApply:false,reason:'Use one explicit category change decomposition with two exact quoted current headers; no causal, percent, edit or compound operation.'});
 if(p.length>500||/[;\r\n]/.test(p))return hold();
 const m=/^(?:please\s+)?(?:decompose|break down)\s+(?:the\s+)?change\s+from\s+"([^"]+)"\s+to\s+"([^"]+)"\s+by\s+category[.!?]?$/i.exec(p);
 if(!m||!safe(m[1])||!safe(m[2]))return hold();
 try{const h=headers(chartHeaders,[]),from=resolve(h,m[1]),to=resolve(h,m[2]);if(from===null||to===null||from===to)return hold();
 return {kind:'variance-bridge-review',requestedEdit:false,requiresDeclarations:true,canApply:false,fromHeader:h[from],toHeader:h[to],fromColumn:from,toColumn:to}
 }catch{return hold()}
}
function snapshot(v){
 const refs=[],s=record(v,['chartId','revision','type','scope','complete','rowCount','visible','static','singleAxis','filtered','visualOrder','headers','rows','source'],refs,'invalid-source');
 check(typeof s.chartId==='string'&&/^chart:[a-z0-9_-]{1,64}$/.test(s.chartId)&&Number.isSafeInteger(s.revision)&&s.revision>0,'invalid-source-identity');
 check(['bar','horizontal'].includes(s.type)&&s.scope==='shared'&&s.complete===true&&s.visible===true&&s.static===true&&s.singleAxis===true&&s.filtered===false&&s.visualOrder==='stored','unsupported-chart-scope');
 check(Number.isInteger(s.rowCount)&&s.rowCount>=2&&s.rowCount<=100,'unsupported-row-count');
 s.headers=headers(s.headers,refs);s.rows=list(s.rows,s.rowCount,s.rowCount,refs,'incomplete-table').map(r=>{const a=list(r,3,3,refs,'invalid-row');check(safe(a[0]),'invalid-category');check(a.slice(1).every(number),'missing-or-invalid-numeric-cell');return a});
 check(new Set(s.rows.map(r=>near(r[0]))).size===s.rows.length,'ambiguous-category');
 s.source=record(s.source,['label','note','reference'],refs,'invalid-source-metadata');
 check(Object.values(s.source).every(v=>typeof v==='string'&&v.length<=2048&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(v)),'invalid-source-metadata');
 return {copy:s,refs}
}
function declarations(v,s){
 const refs=[],d=record(v,['from','to','partition','confirmed'],refs,'invalid-declaration');
 check(d.confirmed===true,'explicit-declaration-required');
 for(const k of ['from','to']){
  const a=d[k]=record(d[k],['header','measure','unit','scale','period'],refs,'invalid-basis');
  check(safe(a.header)&&safe(a.measure)&&units.includes(a.unit)&&scales.includes(a.scale)&&safe(a.period),'invalid-basis');
  check(resolve(s.headers,a.header)!==null,'exact-header-required')
 }
 check(d.from.header!==d.to.header&&near(d.from.period)!==near(d.to.period),'distinct-header-and-period-required');
 check(d.from.measure===d.to.measure&&d.from.unit===d.to.unit&&d.from.scale===d.to.scale,'incomparable-basis');
 const p=d.partition=record(d.partition,['categoryHeader','wholeLabel','additive','mutuallyExclusive','exhaustive'],refs,'invalid-partition');
 check(p.categoryHeader===s.headers[0]&&safe(p.wholeLabel)&&p.additive===true&&p.mutuallyExclusive===true&&p.exhaustive===true,'explicit-additive-partition-required');
 return {copy:d,refs}
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),sameRefs=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const max=10n**100n,min=A.calculateExact([2.2250738585072014e-308],'sum'),minN=BigInt(min.numerator),minD=BigInt(min.denominator),abs=n=>n<0n?-n:n;
function gcd(a,b){a=abs(a);b=abs(b);while(b)[a,b]=[b,a%b];return a}
function add(x,y){const n=x.n*y.d+y.n*x.d,d=x.d*y.d,g=gcd(n,d);return {n:n/g,d:d/g}}
const rational=x=>({n:BigInt(x.numerator),d:BigInt(x.denominator)}),eq=(a,b)=>a.n*b.d===b.n*a.d,cmp=(a,b)=>{const diff=a.n*b.d-b.n*a.d;return diff>0n?1:diff<0n?-1:0};
const negate=x=>x===0?0:-x;
function exact(values){
 const x=A.calculateExact(values.length?values:[0],'sum');check(x.status==='verified','exact-arithmetic-unavailable');const n=BigInt(x.numerator),d=BigInt(x.denominator),a=abs(n);
 check(d>0n&&a<=max*d&&(a===0n||a*minD>=minN*d),'exact-result-out-of-range');
 check(typeof x.display==='string'&&typeof x.displayApproximate==='boolean','exact-display-unavailable');
 return {numerator:x.numerator,denominator:x.denominator,display:x.display,displayApproximate:x.displayApproximate}
}
function compute(s,d){
 const fi=resolve(s.headers,d.from.header),ti=resolve(s.headers,d.to.header),from=s.rows.map(r=>r[fi]),to=s.rows.map(r=>r[ti]),terms=(indices)=>indices.flatMap(i=>[to[i],negate(from[i])]);
 const all=s.rows.map((_,i)=>i),rows=[],positives=[],negatives=[],zeros=[];let total={n:0n,d:1n};
 for(let i=0;i<s.rows.length;i++){
  const x=exact(terms([i])),r=rational(x),sign=r.n>0n?'increase':r.n<0n?'decrease':'unchanged';
  (r.n>0n?positives:r.n<0n?negatives:zeros).push(i);total=add(total,r);
  rows.push({rowIndex:i,category:s.rows[i][0],baseline:{columnIndex:fi,value:from[i],decimal:String(from[i])},current:{columnIndex:ti,value:to[i],decimal:String(to[i])},delta:x,direction:sign})
 }
 const baseline=exact(from),current=exact(to),net=exact(terms(all)),positive=exact(terms(positives)),negative=exact(terms(negatives));
 check(eq(total,rational(net))&&eq(add(rational(positive),rational(negative)),rational(net))&&eq(add(rational(baseline),rational(net)),rational(current)),'exact-reconciliation-failed');
 function extremes(indices,direction){
  if(!indices.length)return [];
  let best=rational(rows[indices[0]].delta);
  for(const i of indices){const r=rational(rows[i].delta);if(cmp(r,best)===direction)best=r}
  return indices.filter(i=>eq(rational(rows[i].delta),best)).map(i=>({rowIndex:i,category:rows[i].category,delta:rows[i].delta}))
 }
 const direction=cmp(rational(net),{n:0n,d:1n});
 return freeze({kind:'categoryChangeDecomposition',canApply:false,chart:{chartId:s.chartId,revision:s.revision,categoryHeader:s.headers[0],sourceBasis:'Complete current stored chart table; physical row indexes only. No original bytes or source authenticity verified.'},basis:{...d,from:{...d.from,columnIndex:fi},to:{...d.to,columnIndex:ti}},summary:{baseline,current,net,positiveOffset:positive,negativeOffset:negative,direction:direction>0?'increase':direction<0?'decrease':'unchanged',categoryCount:rows.length,increased:positives.length,decreased:negatives.length,unchanged:zeros.length,reconcilesExactly:true},rows,largestPositive:extremes(positives,1),largestNegative:extremes(negatives,-1),precisionBasis:'Exact rational of canonical stored decimal number strings; display rounds to 12 significant digits. No original lexical spreadsheet precision or independently verified source truth.',limitation:'Arithmetic category contributions under the user-declared additive, mutually exclusive and exhaustive partition; not causal drivers, relative shares, conversion, or evidence of chronological order.'})
}
const latest=new WeakMap(),reviews=new WeakMap(),confirmed=new WeakMap();
function intact(e){try{const a=snapshot(e.source),b=declarations(e.spec,a.copy);return latest.get(e.source)===e&&same(a.copy,e.s.copy)&&same(b.copy,e.d.copy)&&sameRefs(a.refs,e.s.refs)&&sameRefs(b.refs,e.d.refs)}catch{return false}}
function current(e){try{return intact(e)&&e.owner()===true&&intact(e)}catch{return false}}
function review(source,spec,owner){
 if(source&&typeof source==='object')latest.delete(source);
 try{
  check(typeof owner==='function'&&Object.getPrototypeOf(owner)!==asyncProto,'current-owner-required');
  const s=snapshot(source),d=declarations(spec,s.copy),e={source,spec,owner,s,d};latest.set(source,e);check(current(e),'stale-review');
  const report=compute(s.copy,d.copy);check(current(e),'stale-review');const result=freeze({status:'review-required',...report});reviews.set(result,e);return result
 }catch(e){return held(e)}
}
function confirm(source,spec,result,options){
 const e=reviews.get(result);reviews.delete(result);
 try{check(e&&source===e.source&&spec===e.spec,'exact-review-required');const approved=()=>{const o=record(options,['approved','current'],[],'explicit-approval-required');return o.approved===true&&o.current===e.owner};check(approved(),'explicit-approval-required');check(current(e)&&approved(),'stale-review');
 const fresh=compute(e.s.copy,e.d.copy);check(same(result,{status:'review-required',...fresh})&&current(e)&&approved(),'stale-review');
 const out=freeze({status:'confirmed-read-only',...fresh});confirmed.set(out,e);return out
 }catch(e){return held(e)}
}
function isCurrent(result){const e=reviews.get(result)||confirmed.get(result);return !!e&&current(e)}
const api=Object.freeze({intent,review,confirm,isCurrent});if(common)module.exports=api;else root.ChartformVarianceBridge=api;
})(globalThis);
