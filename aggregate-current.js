(function(root){
'use strict';
const {calculateExact,calculateWeightedExact}=typeof module!=='undefined'&&module.exports?require('./aggregate-arithmetic.js'):root.ChartformAggregateArithmetic;
const fail=reason=>{throw Error(reason)},own=(x,k)=>Object.hasOwn(x,k);
const validNumber=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e100&&!Object.is(v,-0);
const label=v=>typeof v==='string'&&v.length>0&&v.length<=120&&v===v.trim()&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v);
const near=v=>v.normalize('NFKC').toLowerCase();
function clone(v,depth=0,budget={n:0},seen=new Set()){
 if(++budget.n>50000||depth>20)fail('complex-input');
 if(v===null||typeof v==='boolean'||typeof v==='string'||typeof v==='number'&&Number.isFinite(v)&&!Object.is(v,-0))return v;
 if(!v||typeof v!=='object'||seen.has(v))fail('invalid-data');
 seen.add(v);let result;
 if(Array.isArray(v)){
  if(Object.getPrototypeOf(v)!==Array.prototype||Reflect.ownKeys(v).length!==v.length+1||v.length>10000)fail('sparse-or-unsafe-array');
  result=Array.from({length:v.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(v,String(i));if(!d?.enumerable||!own(d,'value'))fail('sparse-or-unsafe-array');return clone(d.value,depth+1,budget,seen)});
 }else{
  if(Object.getPrototypeOf(v)!==Object.prototype)fail('invalid-object');
  result=Object.fromEntries(Reflect.ownKeys(v).map(k=>{if(typeof k!=='string'||['__proto__','prototype','constructor'].includes(k))fail('unsafe-key');const d=Object.getOwnPropertyDescriptor(v,k);if(!d?.enumerable||!own(d,'value'))fail('unsafe-object');return [k,clone(d.value,depth+1,budget,seen)]}));
 }
 seen.delete(v);return result;
}
function freeze(v){if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v}
function checkTable(c){
  if(!c||!['bar','horizontal','line','area'].includes(c.type)||c.infographic||own(c,'_panelRowOrder')||own(c,'_panelColumns')||c.complete===false||c.usesActiveChartRows===true||c.skipPresentation===true||!Array.isArray(c.headers)||!Array.isArray(c.rows)||c.headers.length<2||c.headers.length>9||c.rows.length<1||c.rows.length>500||own(c,'rowCount')&&c.rowCount!==c.rows.length)fail('complete-ordinary-current-chart-required');
  if(!c.headers.every(label)||new Set(c.headers.map(near)).size!==c.headers.length||!c.rows.every(r=>Array.isArray(r)&&r.length===c.headers.length&&label(r[0])&&r.slice(1).every(v=>v===null||validNumber(v))))fail('invalid-exact-chart-table');
}
function checkedSources(c){
  const links=own(c,'sourceLinks')?c.sourceLinks:[];const rows=own(c,'sourceRows')?c.sourceRows:[];
  if(!Array.isArray(links)||!links.every(v=>v&&typeof v==='object'&&!Array.isArray(v)&&typeof v.url==='string'&&v.url.length>0)||new Set(links.map(v=>v.url)).size!==links.length||!Array.isArray(rows)||rows.length&&rows.length!==c.rows.length)fail('source-evidence-incomplete');
  const urls=new Set(links.map(v=>v.url));
  if(rows.some(r=>!Array.isArray(r)||r.some(v=>typeof v!=='string'||!urls.has(v))))fail('source-evidence-unverified');
  return rows;
}
function aggregateCurrent(chart,spec){
 try{
  const c=clone(chart),s=clone(spec),exact=keys=>Object.keys(s).sort().join('\0')===keys.sort().join('\0');
  checkTable(c);
  if(!s||!['sum','mean'].includes(s.operation)||!label(s.metric)||!(s.unit===null||label(s.unit))||s.scope==='all'&&!exact(['operation','metric','scope','unit'])||s.scope==='category'&&(!exact(['operation','metric','scope','category','unit'])||!label(s.category))||!['all','category'].includes(s.scope))fail('invalid-aggregate-declaration');
  const col=c.headers.indexOf(s.metric);if(col<1)fail('choose-exact-unique-numeric-column');
  if(s.scope==='category'&&c.rows.some(r=>near(r[0])===near(s.category)&&r[0]!==s.category))fail('category-label-ambiguous');
  const order=c.rows.flatMap((r,i)=>s.scope==='all'||r[0]===s.category?[i]:[]);
  if(!order.length)fail('category-not-found');
  const rows=checkedSources(c);
  const vals=order.map(i=>c.rows[i][col]),result=calculateExact(vals,s.operation);
  if(result.status==='held')fail(result.reason);
  const linkedRows=rows.length?order.filter(i=>rows[i].length).length:0;
  const evidence=order.map(i=>({originalRow:i,category:c.rows[i][0],value:c.rows[i][col],...(rows.length?{sourceURLs:[...rows[i]]}:{})}));
  return freeze({status:'verified',canApply:false,metric:s.metric,columnIndex:col,scope:s.scope,...(s.scope==='category'?{category:s.category}:{}),unit:s.unit,unitBasis:s.unit===null?'stored chart values; no unit inferred':'explicit caller-declared label; no unit conversion or verification',operation:s.operation,interpretation:s.operation==='sum'?'Arithmetic sum only; no additivity or aggregate-rate claim.':'Unweighted arithmetic mean of observed cells; no population weights or aggregate-rate claim.',sourceRowCoverage:!rows.length?'chart-table-only; no row-level source claim':!linkedRows?'row-evidence-present-but-no-source-links-for-cohort':'explicit-known-row-associations for linked rows only',linkedRows,unlinkedRows:order.length-linkedRows,results:result,evidence});
 }catch(e){return freeze({status:'held',canApply:false,reason:e.message||'invalid-data'})}
}
function checkWeightedTable(c){
  checkTable(c);
  for(const key of ['complete','usesActiveChartRows','skipPresentation','webDataEdited']){
   if(own(c,key)&&typeof c[key]!=='boolean')fail('invalid-table-flag');
  }
  const rows=checkedSources(c);
  if(c.webDataEdited&&rows.some(row=>row.length))fail('edited-source-associations');
  if(rows.some(row=>new Set(row).size!==row.length))fail('duplicate-source-association');
  return rows;
}
// Take only plain, owned data properties. Review a detached, immutable
// table and check the same source metadata again before returning a result.
function weightedSnapshot(project){
 const fields=['type','headers','rows','infographic','_panelRowOrder','_panelColumns','complete','rowCount','skipPresentation','usesActiveChartRows','sourceLinks','sourceRows','source','sourceNote','sourceRetrievedAt','webDataEdited','link','queryAudit','projectName','title','dataBases'];
 try{
  if(!project||Object.getPrototypeOf(project)!==Object.prototype)fail('unsafe-project');
  const selected={};
  for(const k of fields){
   const d=Object.getOwnPropertyDescriptor(project,k);
   if(!d)continue;
   if(!d.enumerable||!own(d,'value'))fail('unsafe-field');
   selected[k]=d.value;
  }
  const c=clone(selected);
  checkWeightedTable(c);
  return freeze(c);
 }catch{return null}
}
// Weighted means are a distinct review contract. Never accept a weighted
// operation on the unweighted endpoint, even when a weight column is present.
function weightedCurrent(chart,request){
 try{
  const c=clone(chart),s=clone(request);
  const rows=checkWeightedTable(c);
  const fields=['metric','weight','metricUnit','weightUnit','metricPeriod','weightPeriod','metricCohort','weightCohort'];
  if(!s||Object.getPrototypeOf(s)!==Object.prototype||Object.keys(s).length!==fields.length+2||
     !fields.every(k=>own(s,k)&&label(s[k]))||!own(s,'confirmed')||s.confirmed!==true||
     !own(s,'weightKind')||!['count','quantity'].includes(s.weightKind))fail('invalid-weight-declaration');
  if(s.metricPeriod!==s.weightPeriod||s.metricCohort!==s.weightCohort)fail('different-cohort-or-period');
  const metric=c.headers.indexOf(s.metric),weight=c.headers.indexOf(s.weight);
  if(metric<1||weight<1||metric===weight)fail('distinct-columns-required');
  const result=calculateWeightedExact(c.rows.map(r=>r[metric]),c.rows.map(r=>r[weight]),s.weightKind);
  if(result.status!=='verified')fail(result.reason);
  const evidence=c.rows.map((row,i)=>({originalRow:i,row,contributes:row[weight]>0,...(rows.length?{sourceURLs:rows[i]}:{})}));
  const linkedContributors=evidence.filter(e=>e.contributes&&e.sourceURLs?.length).length;
  return freeze({status:'verified',canApply:false,headers:c.headers,metric,weight,declarations:s,
   results:result,evidence,linkedContributors,hasRowSources:!!rows.length});
 }catch(e){return freeze({status:'held',canApply:false,reason:e.message||'invalid-data'})}
}
const api=Object.freeze({aggregateCurrent,weightedCurrent,weightedSnapshot});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ChartformAggregateCurrent=api;
})(globalThis);
