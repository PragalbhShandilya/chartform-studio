(function(root){
'use strict';
// Explicit read-only two supplied-table reconciliation, never merges/edits.
// Actual uploaded data stays local; inputs are exact complete selected tables.
const {calculateExact}=typeof module!=='undefined'&&module.exports?require('./aggregate-arithmetic.js'):root.ChartformAggregateArithmetic;
const own=(v,k)=>Object.hasOwn(v,k),fail=r=>{throw Error(r)},canonical=v=>JSON.stringify(v);
const finite=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e100&&!Object.is(v,-0);
const safe=(v,max=120)=>typeof v==='string'&&v.length>0&&v.length<=max&&v===v.trim()&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v)&&/[^\p{White_Space}\p{M}\u2800]/u.test(v);
const near=v=>v.normalize('NFKC').toLowerCase();
const id=v=>typeof v==='string'&&/^[a-z0-9_:-]{1,80}$/i.test(v);
function obj(v,keys){if(!v||Object.getPrototypeOf(v)!==Object.prototype||Reflect.ownKeys(v).length!==keys.length)fail('invalid-object');return Object.fromEntries(keys.map(k=>{const d=Object.getOwnPropertyDescriptor(v,k);if(!d?.enumerable||!own(d,'value'))fail('invalid-object');return [k,d.value]}))}
function arr(v,min,max){if(!Array.isArray(v)||Object.getPrototypeOf(v)!==Array.prototype||v.length<min||v.length>max||Reflect.ownKeys(v).length!==v.length+1)fail('invalid-dense-array');return Array.from({length:v.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(v,String(i));if(!d?.enumerable||!own(d,'value'))fail('invalid-dense-array');return d.value})}
function freeze(v){if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v}
function table(v){
 const t=obj(v,['id','name','columns','rows','rowCount','complete']);
 if(!id(t.id)||!safe(t.name,240)||t.complete!==true||!Number.isSafeInteger(t.rowCount)||t.rowCount<1||t.rowCount>500)fail('complete-selected-table-required');
 const columns=arr(t.columns,2,32);
 if(!columns.every(s=>safe(s))||new Set(columns.map(near)).size!==columns.length)fail('ambiguous-column-labels');
 const rows=arr(t.rows,1,500).map(r=>{
  const cells=arr(r,columns.length,columns.length);
  if(cells.some(v=>v!==null&&typeof v!=='boolean'&&!(typeof v==='string'&&v.length<=1000)&&!finite(v)))fail('invalid-table-cell');
  return cells;
 });
 if(rows.length!==t.rowCount)fail('incomplete-table-rows');
 return {...t,columns,rows};
}
const specKeys=['leftId','rightId','leftKey','rightKey','leftMetric','rightMetric','leftKeyDefinition','rightKeyDefinition','leftMeasureDefinition','rightMeasureDefinition','leftUnit','rightUnit','leftPeriod','rightPeriod','confirmed','missing','equality','order'];
function prepare(left,right,spec){
 const a=table(left),b=table(right),s=obj(spec,specKeys);
 if(a.id===b.id||near(a.id)===near(b.id)||near(a.name)===near(b.name)||s.leftId!==a.id||s.rightId!==b.id)fail('two-distinct-explicit-table-identities-required');
 for(const k of ['leftKey','rightKey','leftMetric','rightMetric','leftKeyDefinition','rightKeyDefinition','leftMeasureDefinition','rightMeasureDefinition','leftUnit','rightUnit','leftPeriod','rightPeriod'])if(!safe(s[k]))fail('invalid-explicit-declarations');
 if(s.confirmed!==true||s.leftKeyDefinition!==s.rightKeyDefinition||s.leftMeasureDefinition!==s.rightMeasureDefinition||s.leftUnit!==s.rightUnit||s.leftPeriod!==s.rightPeriod)fail('matching-confirmed-key-measure-unit-period-required');
 if(s.missing!=='distinct'||s.equality!=='exact-canonical'||s.order!=='left-then-right-only')fail('explicit-comparison-policy-required');
 const records=(t,key,metric,side)=>{
  const ki=t.columns.indexOf(key),mi=t.columns.indexOf(metric);if(ki<0||mi<0||ki===mi)fail(side+'-exact-column-missing');
  const map=new Map(),aliases=new Map();
  for(const [i,r] of t.rows.entries()){
   const k=r[ki],v=r[mi];
   if(!safe(k))fail(side+'-invalid-text-key');
   if(v!==null&&!finite(v))fail(side+'-metric-not-typed-number-or-null');
   if(map.has(k))fail(side+'-duplicate-exact-key');
   if(aliases.has(near(k)))fail(side+'-ambiguous-key-alias');
   aliases.set(near(k),k);map.set(k,{rowIndex:i,value:v});
  }
  return {map,aliases,keyIndex:ki,metricIndex:mi};
 };
 const l=records(a,s.leftKey,s.leftMetric,'left'),r=records(b,s.rightKey,s.rightMetric,'right');
 for(const [alias,k] of l.aliases)if(r.aliases.has(alias)&&r.aliases.get(alias)!==k)fail('cross-table-key-alias-ambiguous');
 return {a,b,s,l,r};
}
function compute(left,right,spec){
 const {a,b,s,l,r}=prepare(left,right,spec);
 const order=[...l.map.keys(),...[...r.map.keys()].filter(k=>!l.map.has(k))],rows=[];
 const counts={'match':0,'conflict':0,'left-value-missing':0,'right-value-missing':0,'both-values-missing':0,'left-key-only':0,'right-key-only':0};
 for(const key of order){
  const x=l.map.get(key),y=r.map.get(key);let status,delta=null;
  if(!x)status='right-key-only';
  else if(!y)status='left-key-only';
  else if(x.value===null&&y.value===null)status='both-values-missing';
  else if(x.value===null)status='left-value-missing';
  else if(y.value===null)status='right-value-missing';
  else{
   status=Object.is(x.value,y.value)?'match':'conflict';
   // Exact canonical stored decimal subtraction, preserving true zero and
   // using the separately verified exact arithmetic kernel, no tolerance.
   const d=calculateExact([y.value,x.value===0?0:-x.value],'sum');
   if(d.status!=='verified')fail('numeric-difference-unavailable');
   delta={direction:'right-minus-left',numerator:d.numerator,denominator:d.denominator,display:d.display,displayApproximate:d.displayApproximate};
  }
  counts[status]++;
  rows.push({key,status,leftRow:x?.rowIndex??null,rightRow:y?.rowIndex??null,leftValue:x?.value??null,rightValue:y?.value??null,difference:delta});
 }
 return freeze({status:'verified-read-only',canApply:false,canMerge:false,comparisonSpec:s,tableEvidence:{left:{id:a.id,name:a.name,rowCount:a.rowCount,keyIndex:l.keyIndex,metricIndex:l.metricIndex},right:{id:b.id,name:b.name,rowCount:b.rowCount,keyIndex:r.keyIndex,metricIndex:r.metricIndex}},rows,counts,unitBasis:'Exact user-declared same key meaning, metric definition, unit and period; no independent source/definition verification or conversion.',equalityBasis:'Exact current stored numeric values; difference computed from canonical decimal forms, not original spreadsheet lexical precision.',missingBasis:'Absent keys, present null values and true numeric zero are distinct. No aggregate, picked duplicate, inferred cross-key alias or merged data.'});
}
function inspect(left,right,spec){
 try{return compute(left,right,spec)}catch(e){return freeze({status:'held',canApply:false,canMerge:false,reason:e.message||'invalid-input'})}
}
function capture(left,right,spec){
 const p=prepare(left,right,spec);return freeze({canApply:false,leftCanonical:canonical(p.a),rightCanonical:canonical(p.b),specCanonical:canonical(p.s)});
}
function review(left,right,spec,receipt){
 try{
  const old=obj(receipt,['canApply','leftCanonical','rightCanonical','specCanonical']),fresh=capture(left,right,spec);
  if(old.canApply!==false||['leftCanonical','rightCanonical','specCanonical'].some(k=>old[k]!==fresh[k]))fail('stale-table-or-declaration-snapshot');
  return compute(left,right,spec);
 }catch(e){return freeze({status:'held',canApply:false,canMerge:false,reason:e.message||'invalid-input'})}
}
// The actual source SHA-256 is separately verified by typed intake.
// This transient receipt compares full normalized tables and declarations, not a credential.
function requested(prompt){if(typeof prompt!=='string')return false;const p=prompt.trim();return /^(?:please\s+)?reconcile\b/i.test(p)&&/\b(?:two|both|sources?|files?|tables?|workbooks?|csv|xlsx|by (?:key|id|account))\b/i.test(p)||/^(?:please\s+)?(?:compare|check|find)\b/i.test(p)&&/\b(?:discrepanc(?:y|ies)|reconcil(?:e|iation)|mismatch(?:es)?)\b/i.test(p)&&/\b(?:two|both|sources?|files?|tables?|workbooks?|csv|xlsx)\b/i.test(p)}
const api=Object.freeze({inspect,capture,review,requested});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ChartformTwoSourceReconcile=api;
})(globalThis);
