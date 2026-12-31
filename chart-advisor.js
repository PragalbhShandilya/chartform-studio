// Deterministic suggestions for an explicitly declared analytical job and
// authoritative complete current chart. No sort, aggregation, chart write,
// model call, source truth claim or export authorization.
(function(root){
'use strict';
const common=typeof module==='object'&&!!module.exports&&typeof require==='function';
const math=common?require('./aggregate-arithmetic.js'):root.ChartformAggregateArithmetic;
const proxy=common?require('node:util').types.isProxy:()=>false;
const own=(o,k)=>Object.hasOwn(o,k),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fail=r=>{throw Error(r)},check=(x,r)=>{if(!x)fail(r)};
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const hold=e=>freeze({status:'held',canApply:false,reason:typeof e?.message==='string'&&/^[a-z][a-z0-9-]{0,63}$/.test(e.message)?e.message:'invalid-input'});
const safe=v=>typeof v==='string'&&v.length>0&&v.length<=120&&v===v.trim()&&/[^\p{White_Space}\p{M}\u2800]/u.test(v)&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v);
const note=v=>typeof v==='string'&&v.length<=2048&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(v);
const near=v=>v.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
const finite=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e100&&!Object.is(v,-0)&&(v===0||Math.abs(v)>=2.2250738585072014e-308);
const types=['bar','horizontal','line','pie','donut'],goals=['comparison','ranking','time','composition'],scales=[1,1000,1000000,1000000000];
const refsByReview=new WeakMap();
function record(v,keys,refs,r){
 check(v&&typeof v==='object'&&!proxy(v)&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length,r);refs.push(v);
 return Object.fromEntries(keys.map(k=>{const d=Object.getOwnPropertyDescriptor(v,k);check(d?.enumerable&&own(d,'value'),r);return [k,d.value]}));
}
function list(v,min,max,refs,r){
 check(!proxy(v)&&Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length>=min&&v.length<=max&&Reflect.ownKeys(v).length===v.length+1,r);refs.push(v);
 return Array.from({length:v.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(v,String(i));check(d?.enumerable&&own(d,'value'),r);return d.value});
}
function snapshot(v){
 const refs=[],s=record(v,['chartId','revision','type','scope','complete','rowCount','visible','static','singleAxis','filtered','visualOrder','headers','rows','source'],refs,'invalid-source');
 check(typeof s.chartId==='string'&&/^chart:[a-z0-9_-]{1,64}$/.test(s.chartId)&&Number.isSafeInteger(s.revision)&&s.revision>0,'invalid-source-identity');
 check(types.includes(s.type)&&s.scope==='shared'&&s.complete===true&&s.visible===true&&s.static===true&&s.singleAxis===true&&s.filtered===false&&s.visualOrder==='stored','unsupported-chart-scope');
 check(Number.isInteger(s.rowCount)&&s.rowCount>=2&&s.rowCount<=100,'unsupported-row-count');
 s.headers=list(s.headers,2,3,refs,'invalid-headers');
 check(s.headers.every(safe)&&new Set(s.headers.map(near)).size===s.headers.length,'ambiguous-header');
 s.rows=list(s.rows,s.rowCount,s.rowCount,refs,'incomplete-table').map(r=>{const a=list(r,s.headers.length,s.headers.length,refs,'invalid-row');check(safe(a[0])&&a.slice(1).every(x=>x===null||finite(x)),'invalid-cell');return a});
 check(new Set(s.rows.map(r=>near(r[0]))).size===s.rows.length,'ambiguous-category');
 s.source=record(s.source,['label','note','reference'],refs,'invalid-source-details');
 check(Object.values(s.source).every(note),'invalid-source-details');
 return {copy:s,refs};
}
function declarations(v,s){
 const refs=[],a=record(v,['goal','series','cadence','whole','confirmed'],refs,'invalid-declaration');
 check(goals.includes(a.goal)&&a.confirmed===true,'explicit-declaration-required');
 a.series=list(a.series,s.headers.length-1,s.headers.length-1,refs,'incomplete-series-declaration').map((b,i)=>{
  const d=record(b,['header','measure','unit','scale','period'],refs,'invalid-series-declaration');
  check(d.header===s.headers[i+1]&&[d.measure,d.unit,d.period].every(safe)&&scales.includes(d.scale),'series-identity-or-basis-mismatch');return d;
 });
 const first=a.series[0];
 check(a.series.every(x=>x.measure===first.measure&&x.unit===first.unit&&x.scale===first.scale&&x.period===first.period),'incomparable-series-basis');
 if(a.goal==='time'){check(['year','quarter','month'].includes(a.cadence)&&a.whole===null,'explicit-cadence-required')}
 else if(a.goal==='composition'){
  check(a.cadence===null&&a.series.length===1,'one-series-composition-required');
  a.whole=record(a.whole,['label','mutuallyExclusive','exhaustive'],refs,'explicit-whole-required');
  check(safe(a.whole.label)&&a.whole.mutuallyExclusive===true&&a.whole.exhaustive===true,'explicit-whole-required');
 }else check(a.cadence===null&&a.whole===null,'unexpected-declaration');
 return {copy:a,refs};
}
function period(label,cadence){
 const re=cadence==='year'?/^(19\d{2}|20\d{2})$/:cadence==='quarter'?/^(19\d{2}|20\d{2})-?Q([1-4])$/:/^(19\d{2}|20\d{2})-(0[1-9]|1[0-2])$/;
 const m=label.match(re);check(m,'invalid-calendar-label');
 return Number(m[1])*(cadence==='year'?1:cadence==='quarter'?4:12)+(m[2]?Number(m[2])-1:0);
}
function recommendations(s,d){
 const options=[],excluded=[],add=(type,reason)=>options.push({type,reason});
 const absent=s.rows.reduce((sum,r)=>sum+r.slice(1).filter(x=>x===null).length,0);
 const zero=s.rows.reduce((sum,r)=>sum+r.slice(1).filter(x=>x===0).length,0);
 const observed=s.rows.length*d.series.length-absent;
 check(observed>0,'no-observed-values');
 check(d.series.every((_,i)=>s.rows.some(r=>r[i+1]!==null)),'series-without-observations');
 let temporal=null,composition=null;
 if(d.goal==='comparison'||d.goal==='ranking'){
  const horizontal=d.goal==='ranking'||s.rows.length>8||s.rows.some(r=>Array.from(r[0]).length>16);
  const bar='Column lengths support direct comparison in recorded order.';
  const h='Horizontal bar lengths support comparison and longer category labels in recorded order.';
  if(horizontal){add('horizontal',h);add('bar',bar)}else{add('bar',bar);add('horizontal',h)}
  excluded.push({types:['line'],reason:'No declared calendar cadence; connected marks could imply an unsupported sequence.'},{types:['pie','donut'],reason:'No declared complete mutually exclusive whole.'});
 }else if(d.goal==='time'){
  check(absent===0,'missing-temporal-observations');
  const ordinal=s.rows.map(r=>period(r[0],d.cadence));
  if(d.cadence==='quarter')check(s.rows.every(r=>r[0].includes('-')===s.rows[0][0].includes('-')),'mixed-calendar-format');
  check(ordinal.every((v,i)=>i===0||v===ordinal[i-1]+1),'calendar-order-or-gap');
  temporal={cadence:d.cadence,format:d.cadence==='year'?'YYYY':d.cadence==='month'?'YYYY-MM':s.rows[0][0].includes('-')?'YYYY-Qn':'YYYYQn',first:s.rows[0][0],last:s.rows.at(-1)[0],count:s.rows.length};
  add('line','Connected marks show change across declared contiguous chronological observations.');
  add('bar','Columns compare each declared contiguous period without connecting marks.');
  excluded.push({types:['horizontal'],reason:'This declared task focuses on chronological change.'},{types:['pie','donut'],reason:'Calendar periods are not declared parts of one whole.'});
 }else{
  check(absent===0,'missing-composition-observations');
  const values=s.rows.map(r=>r[1]);check(values.every(x=>x>=0),'negative-composition-observation');
  const exact=math.calculateExact(values,'sum');check(exact.status==='verified'&&BigInt(exact.numerator)>0n,'nonpositive-composition-total');
  composition={wholeLabel:d.whole.label,totalStored:{numerator:exact.numerator,denominator:exact.denominator},zeroCategories:zero};
  add('bar','Bar lengths compare every recorded part in the declared whole without changing stored numbers.');
  // The existing circular renderer creates only positive sectors. A
  // conservative exact 1% minimum also avoids microscopic/collapsed arcs;
  // this is a display suggestion limit, not a rule about mathematical wholes.
  const legible=s.rows.length<=6&&zero===0&&values.every(v=>{
   const part=math.calculateExact([v],'sum');return part.status==='verified'&&BigInt(part.numerator)*100n*BigInt(exact.denominator)>=BigInt(exact.numerator)*BigInt(part.denominator);
  });
  if(legible){add('pie','Sectors can express proportional contribution to the declared whole.');add('donut','Sectors can express contributions around the declared whole.')}
  else excluded.push({types:['pie','donut'],reason:zero?'Observed zeros have no visible sector; bars retain those categories.':s.rows.length>6?'More than six categories can make circular comparisons hard to read; use bars.':'A recorded positive part is below 1% of the whole; use bars rather than a microscopic sector.'});
  excluded.push({types:['line'],reason:'No declared chronological sequence.'},{types:['horizontal'],reason:'Columns are the bounded common-scale part comparison option; horizontal bars are not evaluated in this goal.'});
 }
 return {options,excluded,evidence:{observed,missing:absent,observedZero:zero,temporal,composition,order:'recorded-order-no-sort',coverage:'complete-declared-table-no-transformation',
  caveat:d.goal==='ranking'?'No ranking or sorting is inferred. If needed, explicitly sort the chart separately.':'These are suggestions, not a guarantee of best design or export fidelity.'}};
}
const still=(a,b)=>same(a.copy,b.copy)&&a.refs.length===b.refs.length&&a.refs.every((x,i)=>x===b.refs[i]);
function review(source,request){
 try{const s=snapshot(source),d=declarations(request,s.copy),r=recommendations(s.copy,d.copy);
  const result=freeze({status:'review-required',canApply:false,source:s.copy,declaration:d.copy,...r});
  refsByReview.set(result,{source,request,s,d,used:false});return result;
 }catch(e){return hold(e)}
}
function confirmChoice(source,request,result,options){
 try{const saved=refsByReview.get(result);check(saved&&!saved.used&&source===saved.source&&request===saved.request,'stale-advisor-review');
  const o=record(options,['type','approved','current'],[],'invalid-choice'),live=()=>{const n=record(options,['type','approved','current'],[],'invalid-choice');return n.type===o.type&&n.approved===true&&n.current===o.current};
  check(o.approved===true&&typeof o.current==='function'&&Object.getPrototypeOf(o.current)!==Object.getPrototypeOf(async function(){})&&result.options.some(x=>x.type===o.type),'explicit-reviewed-choice-required');
  saved.used=true;
  const fresh=()=>{const s=snapshot(source);return still(s,saved.s)&&still(declarations(request,s.copy),saved.d)};
  check(fresh()&&live(),'stale-advisor-review');let current=false;try{current=o.current()}catch{}
  check(current===true&&fresh()&&live(),'stale-advisor-review');
  return freeze({status:'choice-reviewed',canApply:false,choice:{type:o.type,chartId:saved.s.copy.chartId,revision:saved.s.copy.revision},source:result.source,declaration:result.declaration});
 }catch(e){return hold(e)}
}
const api=Object.freeze({review,confirmChoice});
if(common)module.exports=api;else root.ChartformChartAdvisor=api;
})(globalThis);
