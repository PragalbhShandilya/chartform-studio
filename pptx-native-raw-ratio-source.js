// Separate opt-in same-unit raw-ratio Excel -> original native chart copy.
// No formula/operand transfer, original mutation, percent conversion,
// legacy calculated/CSV receipt authority, provider, or UI.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports,Q=common?require('./xlsx-same-unit-ratio-chart.js'):root.ChartformSameUnitRatioChart,Revision=common?require('./pptx-revise.js'):root.PptxRevision,Source=common?require('./pptx-native-source.js'):root.PptxNativeSource,Imported=common?require('./pptx-import.js'):root.PptxImport,proxy=common?require('node:util').types.isProxy:()=>false;
const own=(v,k)=>Object.hasOwn(v,k),fail=()=>{throw Error('Exact raw-ratio worksheet and native chart review unavailable.')},check=v=>{if(!v)fail()};
const fields=(v,ks)=>v&&!proxy(v)&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===ks.length&&ks.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
const dense=(v,n)=>!proxy(v)&&Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length===n&&Reflect.ownKeys(v).length===n+1&&Array.from({length:n},(_,i)=>Object.getOwnPropertyDescriptor(v,String(i))).every(d=>d?.enumerable&&own(d,'value'));
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const safe=(s,max=160)=>typeof s==='string'&&s.length>0&&s.length<=max&&s===s.trim()&&/[^\p{White_Space}\p{M}\u2800]/u.test(s)&&!/[\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(s);
const percent=s=>typeof s==='string'&&/[%٪‰‱]|\bper\s*cent(?:age)?\b/i.test(s.normalize('NFKC'));
const rawText=(s,max=160)=>safe(s,max)&&!percent(s),literalRatio=s=>rawText(s,100)&&/\bratio\b/i.test(s.normalize('NFKC'));
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b),sameFlat=(a,b)=>a&&b&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>own(b,k)&&Object.is(a[k],b[k]));
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const held=()=>Object.freeze({status:'held',canApply:false,reason:'Exact raw-ratio worksheet and native chart review unavailable. No copy produced.'});
const latest=new WeakMap(),receipts=new WeakMap(),read=Blob.prototype.arrayBuffer,sizeGet=Object.getOwnPropertyDescriptor(Blob.prototype,'size').get,nameGet=Object.getOwnPropertyDescriptor(File.prototype,'name').get,asyncFn=Object.getPrototypeOf(async function(){});
function fileIdentity(f,suffix,limit){check(f&&Object.getPrototypeOf(f)===File.prototype&&!Reflect.ownKeys(f).some(k=>typeof k==='string'&&['size','name','arrayBuffer','slice'].includes(k))&&f.arrayBuffer===read);const size=sizeGet.call(f),name=nameGet.call(f);check(Number.isSafeInteger(size)&&size>=22&&size<=limit&&name.toLowerCase().endsWith(suffix));return{name,size}}
const keys=['identity','seriesId','seriesName','formula','chartTitle','chartUnit','chartScale','chartPeriod','operandUnit','operandScale','confirmBasis'];
function binding(v){
 check(fields(v,keys)&&v.identity&&Object.getPrototypeOf(v.identity)===Object.prototype&&!proxy(v.identity));
 const ids=Object.keys(v.identity);check(fields(v.identity,ids)&&ids.length<=24&&ids.every(k=>['string','number'].includes(typeof v.identity[k])&&(typeof v.identity[k]!=='number'||Number.isSafeInteger(v.identity[k]))));
 check(sha(v.identity.sha256)&&!own(v.identity,'chartRelId')&&!v.identity.kind&&Number.isSafeInteger(v.identity.slideNumber)&&v.identity.slideNumber>=1&&v.identity.slideNumber<=30&&safe(v.seriesId)&&literalRatio(v.seriesName)&&safe(v.formula)&&rawText(v.chartTitle,120)&&v.chartUnit==='ratio'&&v.chartScale===1&&typeof v.chartPeriod==='string'&&/^(?:FY)?[1-9]\d{3}(?:-Q[1-4])?$/.test(v.chartPeriod)&&['USD','EUR','GBP','INR','count','units'].includes(v.operandUnit)&&[1,1000,1000000,1000000000].includes(v.operandScale)&&v.confirmBasis===true);
 return freeze(Object.fromEntries(keys.map(k=>[k,k==='identity'?Object.fromEntries(ids.map(i=>[i,v.identity[i]])):v[k]])))
}
function intact(e){try{return latest.get(e.original)===e&&equal(binding(e.input),e.bound)&&e.input.identity===e.identity&&sameFlat(fileIdentity(e.original,'.pptx',8*1024*1024),e.originalId)&&sameFlat(fileIdentity(e.source,'.xlsx',2*1024*1024),e.sourceId)}catch{return false}}
function current(e){try{return intact(e)&&e.current()===true&&intact(e)}catch{return false}}
const guard=e=>check(current(e));
const csvCell=v=>'"'+String(v).replace(/"/g,'""')+'"',projectedCsv=d=>[d.headers,...d.rows].map(row=>row.map(csvCell).join(',')).join('\n');
const digest=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(n=>n.toString(16).padStart(2,'0')).join('');
const chartNS='http://schemas.openxmlformats.org/drawingml/2006/chart';
const elements=(doc,k)=>Array.from(doc.getElementsByTagNameNS('*',k));
const exactAttr=(el,k)=>{const a=Array.from(el.attributes||[]).filter(x=>x.localName.toLowerCase()===k.toLowerCase());check(a.length<=1&&a.every(x=>x.name===k&&!x.namespaceURI));return a[0]?.value??null};
const plainFormat=s=>typeof s==='string'&&/^(?:General|0(?:\.0+)?|#,##0(?:\.0+)?)$/i.test(s);
async function rawChartFormat(file,identity,alive){
 const bytes=new Uint8Array(await read.call(file));alive();check(await digest(bytes)===identity.sha256);alive();
 const zip=Imported.archive(bytes,48*1024*1024),doc=await zip.xml(identity.chartPart);alive();
 check(doc.localName==='chartSpace'&&doc.namespaceURI===chartNS);
 // Explicitly examine all chart numeric format/percent flags, including
 // data label numFmt (not just the value axis/cache checked by the importer).
 for(const node of elements(doc,'numFmt')){
  const code=exactAttr(node,'formatCode'),linked=exactAttr(node,'sourceLinked');
  check(node.namespaceURI===chartNS&&plainFormat(code)&&[null,'0','1','true','false'].includes(linked));
 }
 for(const node of elements(doc,'formatCode'))check(node.namespaceURI===chartNS&&plainFormat(node.textContent));
 for(const node of elements(doc,'showPercent'))check(node.namespaceURI===chartNS&&['0','false'].includes(exactAttr(node,'val')));
 check(['dispUnits','extLst','pivotSource','dLbl'].every(k=>elements(doc,k).length===0));
 check(elements(doc,'t').every(t=>!percent(t.textContent)));
}
async function target(file,expected,bound,alive){
 const plan=await Revision.preview(file,expected.slideNumber);alive();
 check(!plan.hidden&&!plan.valueConstraint&&sameFlat(plan.identity,expected)&&plan.title?.supported===true&&plan.title.text===bound.chartTitle&&plan.series.length===1);
 const s=plan.series[0];check(s.id===bound.seriesId&&s.name===bound.seriesName&&s.formula===bound.formula&&s.values.length>=1&&s.values.length<=100&&s.values.every(Revision.validNativeNumber)&&s.sourceErrors.every(v=>v===null));
 const inspected=await Imported.inspect(file);alive();const slide=inspected.slides.find(s=>s.index===plan.identity.slideNumber),p=slide?.project;
 check(slide&&!slide.error&&p?.type==='bar'&&p.title===bound.chartTitle&&p.yTitle==='Raw ratio'&&p.showXAxis===true&&p.showYAxis===true&&!p.skipPresentation&&p.headers.length===2&&p.headers[1]===bound.seriesName&&[p.title,p.xTitle,p.yTitle,p.subtitle,p.sourceNote,...p.headers].every(v=>typeof v==='string'&&!percent(v)));
 await rawChartFormat(file,plan.identity,alive);alive();
 // This read-only proof checks all exact physical General cells, selected
 // workbook visibility/styles, cache, and exclusive chart/workbook parts.
 const proof=await Revision.verifyUnchangedSeriesCells(file,plan.identity,{seriesId:s.id,seriesName:s.name,formula:s.formula});alive();
 check(sameFlat(proof.identity,plan.identity)&&proof.verifiedRows===s.values.length&&sha(proof.chartSHA256)&&sha(proof.workbookSHA256)&&sha(proof.worksheetSHA256)&&Array.isArray(proof.cellSHA256)&&proof.cellSHA256.length===s.values.length&&typeof proof.sheetPart==='string');
 return {plan,proof}
}
async function prepare(e){
 const alive=()=>guard(e);alive();const x=await target(e.original,e.bound.identity,e.bound,alive);alive();
 const {plan,proof}=x,b=e.bound,decl={chartType:'bar',title:b.chartTitle,measure:b.seriesName,unit:'ratio',scale:1,operandUnit:b.operandUnit,operandScale:b.operandScale,period:b.chartPeriod,confirmed:true};
 const rebuilt=await Q.reproject(e.source,e.raw,decl,()=>current(e));alive();
 check(rebuilt.kind==='sameUnitRatioReadOnlyProjection'&&rebuilt.status==='verified-projection'&&rebuilt.canApply===false);
 const d=rebuilt.projection,a=d.queryAudit?.sameUnitRatioChart;
 check(d.chartType==='bar'&&d.title===b.chartTitle&&d.yTitle==='Raw ratio'&&d.headers[1]===b.seriesName&&a?.kind==='reviewed-recomputed-same-unit-ratio-d'&&a.profile==='same-unit-ratio-v1'&&a.sourceProfile==='excel-native-general'&&sha(a.sourceSHA256)&&a.sourceBytes===e.sourceId.size&&a.unit==='ratio'&&a.scale===1&&a.operandUnit===b.operandUnit&&a.operandScale===b.operandScale&&a.period===b.chartPeriod&&equal(plan.series[0].categories,d.rows.map(r=>r[0]))&&d.rows.every(v=>Revision.validNativeNumber(v[1]))&&a.sourceSHA256!==plan.identity.sha256);
 const mapping={seriesId:b.seriesId,seriesName:b.seriesName,formula:b.formula,sourceKey:d.headers[0],sourceMetric:d.headers[1],chartUnit:'Raw ratio',sourceUnit:'Raw ratio',chartPeriod:a.period,sourcePeriod:a.period};
 const csv=projectedCsv(d),p=await Source.preview(plan,csv,mapping);alive();
 check(p.candidates.length>0&&p.summary.matched===d.rows.length&&p.summary.changed+p.summary.unchanged===d.rows.length&&sha(p.sourceSHA256)&&p.sourceSHA256!==a.sourceSHA256&&p.candidates.every(v=>v.checked===false&&v.sourceColumn===2&&v.sourceRecord===v.rowIndex+2&&v.category===d.rows[v.rowIndex][0]&&Object.is(v.after,d.rows[v.rowIndex][1])));
 const source={kind:a.kind,profile:a.profile,sourceProfile:a.sourceProfile,sourceSHA256:a.sourceSHA256,sourceBytes:a.sourceBytes,categoryHeader:a.categoryHeader,metricHeader:a.metricHeader,unit:a.unit,scale:a.scale,operandUnit:a.operandUnit,operandScale:a.operandScale,period:a.period,rowCount:a.rowCount,firstResultCell:a.firstResultCell,lastResultCell:a.lastResultCell,projectionSHA256:p.sourceSHA256,projectionBasis:'Private generated D-only decoded text, not uploaded CSV or workbook byte fingerprint.'};
 const proposal=freeze({kind:'nativeRawRatioSourceReview',status:'review-required',canApply:false,originalIdentity:structuredClone(plan.identity),chartTitle:b.chartTitle,chartUnit:'ratio',chartScale:1,source,summary:structuredClone(p.summary),candidates:p.candidates.map(v=>({id:v.id,checked:false,category:v.category,rowIndex:v.rowIndex,sourceCell:'D'+v.sourceRecord,before:v.before,after:v.after})),warning:'Raw ratios only, not percentages. Shared operand basis and intended period are declared, not external source truth or freshness. Original slide title, notes and other text stay unchanged; verify them separately.'});
 return {plan,proof,csv,mapping,p,proposal}
}
async function review(original,source,raw,input,ownerCurrent){
 try{check(original&&typeof original==='object');latest.delete(original);check(typeof ownerCurrent==='function'&&Object.getPrototypeOf(ownerCurrent)!==asyncFn&&typeof raw==='string'&&raw.length<=4096&&original!==source);const bound=binding(input),e={original,source,raw,input,identity:input.identity,bound,originalId:fileIdentity(original,'.pptx',8*1024*1024),sourceId:fileIdentity(source,'.xlsx',2*1024*1024),current:ownerCurrent};latest.set(original,e);const r=await prepare(e);guard(e);e.prepared=r;receipts.set(r.proposal,e);return r.proposal}catch{return held()}
}
function approvals(v,e){
 check(fields(v,['approved','approveUnchangedText','selectedIds','current'])&&v.approved===true&&v.approveUnchangedText===true&&v.current===e.current&&dense(v.selectedIds,v.selectedIds?.length)&&v.selectedIds.length>0&&v.selectedIds.length<=100);
 return Source.validateApprovalIds(v.selectedIds,e.prepared.proposal.candidates.map(c=>c.id),{requireAll:true})
}
async function revise(receipt,options,{JSZip=root.JSZip}={}){
 const e=receipts.get(receipt);receipts.delete(receipt);
 try{
  check(e);const ids=approvals(options,e),selection=options.selectedIds;
  const valid=()=>{guard(e);check(selection===options.selectedIds&&equal(ids,approvals(options,e)))};
  valid();const fresh=await prepare(e);valid();check(equal(fresh.proposal,e.prepared.proposal)&&equal(fresh.proof,e.prepared.proof));
  const staged=await Source.stageSelection(fresh.plan,fresh.csv,fresh.mapping,fresh.p,ids);valid();
  const r=await Revision.revise(e.original,staged,{JSZip});valid();
  check(equal(r.changedParts,[fresh.plan.identity.chartPart,fresh.plan.identity.workbookPart])&&equal(r.changedWorkbookParts,[fresh.proof.sheetPart])&&r.file instanceof Blob&&sha(r.sha256)&&r.sha256!==fresh.plan.identity.sha256);
  const file=new File([r.file],e.originalId.name,{type:r.file.type}),after=await target(file,{...fresh.plan.identity,sha256:r.sha256},e.bound,valid);valid();
  const before=fresh.plan.series[0],s=after.plan.series[0],expected=before.values.slice(),changed=new Set();
  for(const c of fresh.proposal.candidates){expected[c.rowIndex]=c.after;changed.add(c.rowIndex)}
  check(s.id===before.id&&s.name===before.name&&s.formula===before.formula&&equal(s.categories,before.categories)&&equal(s.values,expected)&&s.sourceErrors.every(v=>v===null)&&after.proof.sheetPart===fresh.proof.sheetPart);
  check(fresh.proof.cellSHA256.every((cell,i)=>cell.address===after.proof.cellSHA256[i].address&&(changed.has(i)?cell.sha256!==after.proof.cellSHA256[i].sha256:cell.sha256===after.proof.cellSHA256[i].sha256)));
  valid();return Object.freeze({status:'revised',canApply:false,file:r.file,sha256:r.sha256,changedParts:Object.freeze(r.changedParts.slice()),changedWorkbookParts:Object.freeze(r.changedWorkbookParts.slice()),verifiedUnchangedParts:r.verifiedUnchangedParts,verifiedUnchangedWorkbookParts:r.verifiedUnchangedWorkbookParts,sourceSHA256:fresh.proposal.source.sourceSHA256})
 }catch{return held()}
}
const api=Object.freeze({review,revise});if(common)module.exports=api;else root.ChartformNativeRawRatioSource=api;
})(globalThis);
