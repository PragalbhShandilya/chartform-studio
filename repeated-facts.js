(function(root){
'use strict';
// Local read-only declaration check for exact raw cells on selected deck slides.
const fail=m=>{throw Error(m)},near=v=>v.normalize('NFKC').toLowerCase(),safe=v=>typeof v==='string'&&v.length>0&&v.length<=160&&v===v.trim()&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v)&&/[^\p{White_Space}\p{M}\u2800]/u.test(v),native=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e100&&!Object.is(v,-0),own=(v,k)=>Object.hasOwn(v,k);
function object(v,keys){if(!v||Object.getPrototypeOf(v)!==Object.prototype||Reflect.ownKeys(v).length!==keys.length)fail('exact-declaration-shape-required');return Object.fromEntries(keys.map(k=>{const d=Object.getOwnPropertyDescriptor(v,k);if(!d?.enumerable||!own(d,'value'))fail('exact-declaration-shape-required');return [k,d.value]}))}
function array(v,min,max){if(!Array.isArray(v)||Object.getPrototypeOf(v)!==Array.prototype||v.length<min||v.length>max||Reflect.ownKeys(v).length!==v.length+1)fail('invalid-dense-array');return Array.from({length:v.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(v,String(i));if(!d?.enumerable||!own(d,'value'))fail('invalid-dense-array');return d.value})}
function freeze(v){if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v}
function url(v){if(typeof v!=='string'||v.length>2048)return false;try{const u=new URL(v);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password}catch{return false}}
function date(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}\.\d{3}Z)?$/.test(v))return false;const day=v.length===10,t=Date.parse(day?v+'T00:00:00Z':v);return Number.isFinite(t)&&(day?new Date(t).toISOString().slice(0,10):new Date(t).toISOString())===v}
const required=['slideIndex','rowIndex','columnIndex','category','header','metricDefinition','categoryDefinition','unit','period','snapshot','sourceURL','retrievalDate','confirmed'];
function inspectCore(slides,scope,bindings){
 const deck=array(slides,2,100),selected=array(scope,2,100);if(selected.some(i=>!Number.isInteger(i)||i<0||i>=deck.length||deck[i]?.hidden!==false||deck[i]?.project?.skipPresentation===true)||new Set(selected).size!==selected.length)fail('explicit-valid-export-scope-required');
 const b=array(bindings,2,8).map(v=>object(v,required)),indices=b.map(x=>x.slideIndex);if(new Set(indices).size!==b.length)fail('distinct-selected-slide-fact-required');
 const first=b[0],definitions=['metricDefinition','categoryDefinition','unit','period','snapshot','category'];
 for(const v of b){if(v.confirmed!==true||![v.category,v.header,...definitions.map(k=>v[k])].every(safe)||!url(v.sourceURL)||!date(v.retrievalDate)||definitions.some(k=>v[k]!==first[k])||v.sourceURL!==first.sourceURL||v.retrievalDate!==first.retrievalDate)fail('same-explicit-category-measure-unit-period-snapshot-required')}
 const evidence=b.map(v=>{
  if(!selected.includes(v.slideIndex)||!Number.isInteger(v.slideIndex))fail('fact-slide-outside-export-scope');const slide=deck[v.slideIndex],p=slide?.project;
  if(slide?.hidden!==false||!p||p.skipPresentation===true||p.infographic||!['bar','horizontal','line'].includes(p.type)||p.webDataEdited!==false||p.queryAudit!=null||p.referenceImage||p.keepInk||(!Array.isArray(p.hiddenLegends)||p.hiddenLegends.length)||p.comparisonFrom!=null||p.comparisonTo!=null||p.complete===false||p.usesActiveChartRows===true||Object.hasOwn(p,'_panelRowOrder')||Object.hasOwn(p,'_panelColumns')||Object.hasOwn(p,'rowCount')&&p.rowCount!==p.rows?.length)fail('selected-ordinary-visible-unedited-chart-required');
  const h=array(p.headers,2,32),r=array(p.rows,1,500);if(!h.every(safe)||new Set(h.map(near)).size!==h.length)fail('ambiguous-series-header');
  const rows=r.map(row=>array(row,h.length,h.length));if(rows.some(row=>!safe(row[0])||row.slice(1).some(x=>x!==null&&!native(x)))||new Set(rows.map(row=>near(row[0]))).size!==rows.length)fail('ambiguous-or-invalid-raw-category-table');
  const {rowIndex:ri,columnIndex:ci}=v;if(!Number.isInteger(ri)||ri<0||ri>=rows.length||!Number.isInteger(ci)||ci<1||ci>=h.length||rows[ri][0]!==v.category||h[ci]!==v.header)fail('exact-current-cell-binding-required');
  const links=array(p.sourceLinks,1,100),refs=array(p.sourceRows,rows.length,rows.length);if(p.sourceRetrievedAt!==v.retrievalDate||links.filter(l=>l?.url===v.sourceURL).length!==1||!links.some(l=>l?.url===v.sourceURL&&typeof l.title==='string'&&l.title.trim())||array(refs[ri],1,1)[0]!==v.sourceURL)fail('matching-recorded-row-source-required');
  return {slideIndex:v.slideIndex,slideNumber:v.slideIndex+1,rowIndex:ri,columnIndex:ci,category:v.category,header:v.header,rawValue:rows[ri][ci],sourceURL:v.sourceURL,retrievalDate:v.retrievalDate};
 });
 const numeric=evidence.filter(e=>e.rawValue!==null),missing=evidence.length-numeric.length,groups=new Set(numeric.map(e=>e.rawValue));const status=groups.size>1?'conflict':missing===evidence.length?'unavailable':missing?'incomplete':'consistent';
 return freeze({status,canApply:false,counts:{selected:evidence.length,numeric:numeric.length,missing,distinctNumeric:groups.size},evidence,basis:'User-declared same category, metric, unit, period and snapshot; exact current raw stored values and recorded row links only. No independent verification of original source contents or rendered charts; equality is not accuracy.'});
}
function inspect(slides,scope,bindings){try{return inspectCore(slides,scope,bindings)}catch(e){return freeze({status:'held',canApply:false,reason:e.message})}}

// Only actual recorded selected-cell evidence. UI never infers a binding.
function cellOptions(slide,ri,ci){
 const p=slide?.project;
 if(slide?.hidden!==false||!p||p.skipPresentation===true||p.infographic||!['bar','horizontal','line'].includes(p.type)||p.webDataEdited!==false||p.queryAudit!=null||p.referenceImage||p.keepInk||!Array.isArray(p.hiddenLegends)||p.hiddenLegends.length||p.comparisonFrom!=null||p.comparisonTo!=null||p.complete===false||p.usesActiveChartRows===true||Object.hasOwn(p,'_panelRowOrder')||Object.hasOwn(p,'_panelColumns')||Object.hasOwn(p,'rowCount')&&p.rowCount!==p.rows?.length)return {status:'held',reason:'Choose one ordinary visible unedited source-backed chart.'};
 try{const h=array(p.headers,2,32),rows=array(p.rows,1,500).map(r=>array(r,h.length,h.length));if(!h.every(safe)||new Set(h.map(near)).size!==h.length||rows.some(r=>!safe(r[0])||r.slice(1).some(v=>v!==null&&!native(v)))||new Set(rows.map(r=>near(r[0]))).size!==rows.length)fail('Ambiguous or unsupported complete raw table');
 const out={status:'ready',headers:h.map((label,index)=>({label,index})).slice(1),categories:rows.map((r,index)=>({label:r[0],index}))};
 if(Number.isInteger(ri)&&ri>=0&&ri<rows.length&&Number.isInteger(ci)&&ci>=1&&ci<h.length){const links=array(p.sourceLinks,1,100),refs=array(p.sourceRows,rows.length,rows.length),[u]=array(refs[ri],1,1);if(!url(u)||!date(p.sourceRetrievedAt)||links.filter(l=>l?.url===u).length!==1||!links.some(l=>l?.url===u&&typeof l.title==='string'&&l.title.trim()))fail('Selected row lacks one exact recorded source and retrieval timestamp');out.sourceURL=u;out.retrievalDate=p.sourceRetrievedAt;out.rawValue=rows[ri][ci]}
 return freeze(out);
 }catch(e){return Object.freeze({status:'held',reason:e.message||'Unsupported current chart'})}
}
const api=Object.freeze({inspect,cellOptions});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ChartformRepeatedFacts=api;
})(globalThis);
