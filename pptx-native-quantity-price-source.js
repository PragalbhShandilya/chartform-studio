// Separate local native PPTX update from exactly reverified quantity × unit-price D values.
// No general Excel formula evaluation, source mutation, persistent receipt, UI,
// provider, or direct source worksheet copying into the output package.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports,Q=common?require('./xlsx-quantity-price-chart.js'):root.ChartformQuantityPriceChart,Revision=common?require('./pptx-revise.js'):root.PptxRevision,Source=common?require('./pptx-native-source.js'):root.PptxNativeSource,Imported=common?require('./pptx-import.js'):root.PptxImport;
const own=(v,k)=>Object.hasOwn(v,k),fail=()=>{throw Error('Exact quantity-price worksheet and native chart review unavailable.')},fields=(v,ks)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===ks.length&&ks.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
const dense=(v,n)=>Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length===n&&Reflect.ownKeys(v).length===n+1&&Array.from({length:n},(_,i)=>Object.getOwnPropertyDescriptor(v,String(i))).every(d=>d?.enumerable&&own(d,'value'));
const deepFreeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(deepFreeze);Object.freeze(v)}return v},safe=s=>typeof s==='string'&&s.length>0&&s.length<=160&&s===s.trim()&&!/[\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(s);
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b),sameFlat=(a,b)=>a&&b&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&Object.is(a[k],b[k]));
const held=()=>Object.freeze({status:'held',canApply:false,reason:'Exact quantity-price worksheet and native chart review unavailable. No copy produced.'});
const latest=new WeakMap(),receipts=new WeakMap(),read=Blob.prototype.arrayBuffer,sizeGet=Object.getOwnPropertyDescriptor(Blob.prototype,'size').get,nameGet=Object.getOwnPropertyDescriptor(File.prototype,'name').get,asyncFn=Object.getPrototypeOf(async function(){});
function fileIdentity(f,suffix,limit){if(!f||Object.getPrototypeOf(f)!==File.prototype||Reflect.ownKeys(f).some(k=>typeof k==='string'&&['size','name','arrayBuffer','slice'].includes(k))||f.arrayBuffer!==read)fail();const size=sizeGet.call(f),name=nameGet.call(f);if(size<22||size>limit||!name.toLowerCase().endsWith(suffix))fail();return {name,size}}
const keys=['identity','seriesId','seriesName','formula','chartUnit','chartScale','chartPeriod','confirmBasis'];
function binding(v){
 if(!fields(v,keys)||!v.identity||Object.getPrototypeOf(v.identity)!==Object.prototype)fail();
 const ids=Object.keys(v.identity);if(!fields(v.identity,ids)||ids.length>24||ids.some(k=>!['string','number'].includes(typeof v.identity[k])||(typeof v.identity[k]==='number'&&!Number.isSafeInteger(v.identity[k]))))fail();
 if(!/^[a-f0-9]{64}$/.test(v.identity.sha256)||!Number.isSafeInteger(v.identity.slideNumber)||v.identity.slideNumber<1||v.identity.slideNumber>30||!['seriesId','seriesName','formula','chartUnit','chartPeriod'].every(k=>safe(v[k]))||!['USD','EUR','GBP','INR'].includes(v.chartUnit)||![1,1000,1000000,1000000000].includes(v.chartScale)||!/^(?:FY)?[1-9]\d{3}(?:-Q[1-4])?$/.test(v.chartPeriod)||v.confirmBasis!==true)fail();
 return deepFreeze(Object.fromEntries(keys.map(k=>[k,k==='identity'?Object.fromEntries(ids.map(i=>[i,v.identity[i]])):v[k]])))
}
function intact(e){try{const b=binding(e.input);return latest.get(e.original)===e&&equal(b,e.bound)&&e.input.identity===e.identity&&sameFlat(fileIdentity(e.original,'.pptx',8*1024*1024),e.originalId)&&sameFlat(fileIdentity(e.source,'.xlsx',2*1024*1024),e.sourceId)}catch{return false}}
function current(e){try{return intact(e)&&e.current()===true&&intact(e)}catch{return false}}
const check=e=>{if(!current(e))fail()};
// Safe canonical RFC-style decoded CSV projection from D only, never a claim
// that a CSV was uploaded. The original XLSX hash and physical D address are
// carried separately; B/C fields and formulas remain internal to the verifier.
const csvCell=v=>'"'+String(v).replace(/"/g,'""')+'"';
function projectedCsv(d){return [d.headers,...d.rows].map(row=>row.map(csvCell).join(',')).join('\n')}
async function prepare(e){
 check(e);const plan=await Revision.preview(e.original,e.bound.identity.slideNumber);check(e);
 if(plan.hidden||plan.valueConstraint||!sameFlat(plan.identity,e.bound.identity)||plan.series.length!==1||plan.series[0].id!==e.bound.seriesId||plan.series[0].name!==e.bound.seriesName||plan.series[0].formula!==e.bound.formula||!dense(plan.series[0].values,plan.series[0].categories.length)||plan.series[0].values.some(v=>!Revision.validNativeNumber(v)||Object.is(v,-0))||!dense(plan.series[0].sourceErrors,plan.series[0].values.length)||plan.series[0].sourceErrors.some(v=>v!==null))fail();
 const inspected=await Imported.inspect(e.original);check(e);const slide=inspected.slides.find(s=>s.index===plan.identity.slideNumber);
 if(!slide||slide.error||slide.project?.type!=='bar')fail();
 const seriesBinding={seriesId:e.bound.seriesId,seriesName:e.bound.seriesName,formula:e.bound.formula};
 // Strong all-row, exclusive-package proof (including values unchanged by this update).
 const prior=await Revision.verifyUnchangedSeries(e.original,plan.identity,seriesBinding);check(e);
 if(prior.verifiedRows!==plan.series[0].values.length||!sameFlat(prior.identity,plan.identity)||!sameFlat(prior.series,seriesBinding))fail();
 const spec={chartType:'bar',title:'Native quantity-price projection',measure:e.bound.seriesName,unit:e.bound.chartUnit,scale:e.bound.chartScale,period:e.bound.chartPeriod,confirmed:true};
 const rebuilt=await Q.reproject(e.source,e.raw,spec,()=>current(e));check(e);
 if(rebuilt.kind!=='quantityPriceReadOnlyProjection'||rebuilt.status!=='verified-projection'||rebuilt.canApply!==false)fail();
 const d=rebuilt.projection,a=d.queryAudit.quantityPriceChart;
 if(a.kind!=='reviewed-recomputed-quantity-price-d'||a.profile!=='quantity-unit-price-v1'||a.sourceProfile!=='excel-native-general'||a.sourceBytes!==e.sourceId.size||a.rowCount!==d.rows.length||a.firstResultCell!=='D2'||a.lastResultCell!=='D'+(d.rows.length+1))fail();
 if(d.headers[1]!==e.bound.seriesName||a.unit!==e.bound.chartUnit||a.scale!==e.bound.chartScale||a.period!==e.bound.chartPeriod||!equal(plan.series[0].categories,d.rows.map(r=>r[0])))fail();
 const mapping={seriesId:e.bound.seriesId,seriesName:e.bound.seriesName,formula:e.bound.formula,sourceKey:d.headers[0],sourceMetric:d.headers[1],chartUnit:d.yTitle,sourceUnit:d.yTitle,chartPeriod:a.period,sourcePeriod:a.period};
 const csv=projectedCsv(d),p=await Source.preview(plan,csv,mapping);check(e);
 if(!p.candidates.length||p.summary.matched!==d.rows.length||p.summary.changed+p.summary.unchanged!==d.rows.length||p.candidates.some(v=>v.checked!==false||v.sourceColumn!==2||v.sourceRecord!==v.rowIndex+2||v.category!==d.rows[v.rowIndex][0]||!Object.is(v.after,d.rows[v.rowIndex][1])))fail();
 const proposal=deepFreeze({kind:'nativeQuantityPriceSourceReview',status:'review-required',canApply:false,originalIdentity:structuredClone(plan.identity),priorNativeProof:{verifiedRows:prior.verifiedRows,chartSHA256:prior.chartSHA256,workbookSHA256:prior.workbookSHA256,worksheetSHA256:prior.worksheetSHA256},source:{kind:a.kind,profile:a.profile,sourceProfile:a.sourceProfile,sourceSHA256:a.sourceSHA256,sourceBytes:a.sourceBytes,categoryHeader:a.categoryHeader,metricHeader:a.metricHeader,unit:a.unit,scale:a.scale,period:a.period,rowCount:a.rowCount,firstCategoryCell:a.firstCategoryCell,lastCategoryCell:a.lastCategoryCell,firstResultCell:a.firstResultCell,lastResultCell:a.lastResultCell,precisionBasis:a.precisionBasis,projectionSHA256:p.sourceSHA256,projectionBasis:'Generated D-only decoded text, not an uploaded CSV or exact workbook byte fingerprint.'},summary:structuredClone(p.summary),candidates:p.candidates.map(v=>({id:v.id,checked:false,category:v.category,rowIndex:v.rowIndex,sourceCell:'D'+v.sourceRecord,before:v.before,after:v.after})),warning:'Quantity count and unit price basis, currency, scale and intended new period are user declarations. Exact selected D is independently recomputed, not linked to source Excel or verified freshness. Original slide title, callouts and footnotes remain unchanged; verify those separately.'});
 return {plan,csv,mapping,p,proposal,seriesBinding};
}
async function review(original,source,raw,input,ownerCurrent){
 try{if(!original||typeof original!=='object')fail();latest.delete(original);if(typeof ownerCurrent!=='function'||Object.getPrototypeOf(ownerCurrent)===asyncFn||typeof raw!=='string'||raw.length>4096||original===source)fail();const bound=binding(input);const e={original,source,raw,input,identity:input.identity,bound,originalId:fileIdentity(original,'.pptx',8*1024*1024),sourceId:fileIdentity(source,'.xlsx',2*1024*1024),current:ownerCurrent};latest.set(original,e);const r=await prepare(e);check(e);e.prepared=r;receipts.set(r.proposal,e);return r.proposal}catch{return held()}
}
function approvals(v,e){if(!fields(v,['approved','approveUnchangedText','selectedIds','current'])||v.approved!==true||v.approveUnchangedText!==true||v.current!==e.current||!dense(v.selectedIds,v.selectedIds?.length)||!v.selectedIds.length||v.selectedIds.length>100)fail();const ids=Source.validateApprovalIds(v.selectedIds,e.prepared.proposal.candidates.map(c=>c.id),{requireAll:true});return ids}
async function revise(receipt,options,{JSZip=root.JSZip}={}){
 const e=receipts.get(receipt);receipts.delete(receipt);
 try{if(!e)fail();const ids=approvals(options,e),selection=options.selectedIds;
  const valid=()=>{check(e);if(selection!==options.selectedIds||!equal(ids,approvals(options,e)))fail()};
  valid();const fresh=await prepare(e);valid();if(!equal(fresh.proposal,e.prepared.proposal))fail();
  const staged=await Source.stageSelection(fresh.plan,fresh.csv,fresh.mapping,fresh.p,ids);valid();
  const result=await Revision.revise(e.original,staged,{JSZip});valid();if(!equal(result.changedParts,[fresh.plan.identity.chartPart,fresh.plan.identity.workbookPart])||result.changedWorkbookParts.length!==1||!(result.file instanceof Blob)||!/^[a-f0-9]{64}$/.test(result.sha256))fail();
  const revised=new File([result.file],e.originalId.name,{type:result.file.type}),after=await Revision.preview(revised,e.bound.identity.slideNumber);valid();
  const expected=fresh.plan.series[0].values.slice();fresh.proposal.candidates.forEach(c=>{expected[c.rowIndex]=c.after});
  if(after.hidden||after.valueConstraint||after.series.length!==1||after.series[0].id!==fresh.plan.series[0].id||after.series[0].name!==fresh.plan.series[0].name||after.series[0].formula!==fresh.plan.series[0].formula||!equal(after.series[0].categories,fresh.plan.series[0].categories)||!equal(after.series[0].values,expected)||after.series[0].sourceErrors.some(v=>v!==null))fail();
  const finalProof=await Revision.verifyUnchangedSeries(revised,after.identity,fresh.seriesBinding);valid();
  if(finalProof.verifiedRows!==expected.length||!sameFlat(finalProof.identity,after.identity)||!sameFlat(finalProof.series,fresh.seriesBinding)||after.identity.sha256!==result.sha256)fail();
  return Object.freeze({status:'revised',canApply:false,file:result.file,sha256:result.sha256,changedParts:Object.freeze(result.changedParts.slice()),changedWorkbookParts:Object.freeze(result.changedWorkbookParts.slice()),verifiedUnchangedParts:result.verifiedUnchangedParts,verifiedUnchangedWorkbookParts:result.verifiedUnchangedWorkbookParts,sourceSHA256:fresh.proposal.source.sourceSHA256});
 }catch{return held()}
}
const api=Object.freeze({review,revise});if(common)module.exports=api;else root.ChartformNativeQuantityPriceSource=api;
})(globalThis);
