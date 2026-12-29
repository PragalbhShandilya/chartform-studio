(function(root){
'use strict';
const {verifyScale}=typeof module!=='undefined'&&module.exports?require('./unit-scale-oracle.js'):root.ChartformUnitScaleOracle;
const fail=r=>{throw Error(r)},own=(o,k)=>Object.hasOwn(o,k);
function clone(v,depth=0,budget={n:0},seen=new Set()){
 if(++budget.n>60000||depth>25)fail('input-complexity');
 if(v===null||typeof v==='boolean'||typeof v==='string'||typeof v==='number'&&Number.isFinite(v)&&!Object.is(v,-0))return v;
 if(!v||typeof v!=='object'||seen.has(v))fail('invalid-json-data');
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
function planScaleProvenance(project,proposed,spec){
 try{
  const p=clone(project);
  if(!p||!['bar','line','area','horizontal'].includes(p.type)||p.infographic||p._panelRowOrder!==undefined||p._panelColumns!==undefined||p.complete===false||p.skipPresentation===true||own(p,'rowCount')&&p.rowCount!==p.rows?.length)fail('complete-ordinary-chart-required');
  const proof=verifyScale({headers:p.headers,rows:p.rows},proposed,spec);if(proof.status!=='verified')fail(proof.reason);
  const n=p.rows.length,cols=p.headers.length-1;
  const dense=k=>{const v=own(p,k)?p[k]:[];if(!Array.isArray(v))fail(k+'-invalid');return v};
  const map=k=>{const v=own(p,k)?p[k]:{};if(!v||typeof v!=='object'||Array.isArray(v))fail(k+'-invalid');return v};
  const empty=k=>{if(Object.keys(map(k)).length)fail(k+'-unsupported')};
  const emptyList=k=>{if(dense(k).length)fail(k+'-unsupported')};
  // Chart axis/layout/row-bound semantics change when rebasing a metric. Initial
  // proposal is table-only; unsupported extra layout state is held, not stripped.
  for(const k of ['elementPositions','partEdits','motionElements','detachedLegends','legendPositions','manualInk'])empty(k);
  for(const k of ['overlays','motionElementOrder','markers','colourRules','activeRules'])emptyList(k);
  if(p.queryAudit!==undefined&&p.queryAudit!==null||p.readout?.enabled||p.referenceImage||p.keepInk||p.comparisonFrom!=null||p.comparisonTo!=null)fail('complex-bound-evidence-unsupported');
  const cat=dense('categoryOrder');if(cat.length&&(cat.length!==n||cat.some((r,i)=>r!==i)))fail('category-order-unsupported');
  const links=dense('sourceLinks'),rowSources=dense('sourceRows'),urls=new Set();
  for(const x of links){if(!x||typeof x!=='object'||Array.isArray(x)||typeof x.url!=='string'||!x.url||urls.has(x.url))fail('source-links-ambiguous');urls.add(x.url)}
  if(rowSources.length&&rowSources.length!==n||rowSources.some(r=>!Array.isArray(r)||r.some(x=>typeof x!=='string'||!urls.has(x))))fail('source-row-mapping-incomplete');
  const bases=dense('dataBases');if(bases.length&&bases.length!==n||bases.some(x=>x!==null&&typeof x!=='string'&&typeof x!=='number'))fail('bases-incomplete');
  const slots=dense('categoryColorSlots');if(slots.length&&slots.length!==n||slots.some(x=>!Number.isSafeInteger(x)||x<0))fail('category-slots-incomplete');
  const pointColors=map('pointColors'),seriesColors=map('seriesColors');
  for(const [k,v] of Object.entries(pointColors)){const m=/^(0|[1-9]\d*):(0|[1-9]\d*)$/.exec(k);if(!m||Number(m[1])>=n||Number(m[2])>=cols||typeof v!=='string'||!v)fail('point-colors-invalid')}
  for(const [k,v] of Object.entries(seriesColors))if(!/^(0|[1-9]\d*)$/.test(k)||Number(k)>=cols||typeof v!=='string'||!v)fail('series-colors-invalid');
  for(const k of ['legendNames','legendStyles'])for(const key of Object.keys(map(k)))if(!/^series:(0|[1-9]\d*)$/.test(key)||Number(key.slice(7))>=cols)fail('legend-binding-unsupported');
  if(dense('hiddenLegends').some(key=>typeof key!=='string'||!/^series:(0|[1-9]\d*)$/.test(key)||Number(key.slice(7))>=cols))fail('legend-binding-unsupported');
  for(const k of ['source','sourceNote','sourceRetrievedAt','link'])if(own(p,k)&&typeof p[k]!=='string')fail('source-text-invalid');
  if(own(p,'webDataEdited')&&typeof p.webDataEdited!=='boolean')fail('source-state-invalid');
  const evidence=proof.evidence.map(e=>({...e,...(rowSources.length?{originalRowSourceURLs:[...rowSources[e.originalRow]]}:{})}));
  const preserved={sourceLinks:links,sourceRows:rowSources,dataBases:bases,categoryColorSlots:slots,categoryOrder:cat,pointColors,seriesColors,legendNames:map('legendNames'),legendStyles:map('legendStyles'),hiddenLegends:dense('hiddenLegends'),...Object.fromEntries(['source','sourceNote','sourceRetrievedAt','link','webDataEdited'].filter(k=>own(p,k)).map(k=>[k,p[k]]))};
  return freeze({status:'verified',canApply:false,tableOnly:true,proof,evidence,preservedOriginalMetadata:preserved,sourceRowCoverage:rowSources.length?'original row associations only; no independent converted-cell source claim':'no original row-level source associations supplied',visualScope:'Different decimal scales or stale axis labels can mislead. Separate axis/visual scope must be confirmed before any chart mutation; original appearance is not verified by this table proof.'});
 }catch(e){return freeze({status:'held',canApply:false,reason:e.message||'invalid-input'})}
}
const api=Object.freeze({planScaleProvenance});
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ChartformUnitScaleProvenance=api;
})(globalThis);
