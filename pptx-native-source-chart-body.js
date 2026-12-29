// Isolated deterministic local source adapter. One ordinary supported native
// chart series + one simple body on the same verified slide or a separate chart-free slide.
// Existing strict source and mixed engines own physical proof and output.
(function(root){
 'use strict';
 const common=typeof module!=='undefined'&&module.exports;
 const Import=common?require('./pptx-import.js'):root.PptxImport,Revision=common?require('./pptx-revise.js'):root.PptxRevision,Workbook=common?require('./pptx-native-workbook.js'):root.PptxNativeWorkbook,Mixed=common?require('./pptx-native-mixed.js'):root.PptxNativeMixed;
 const MiB=1024*1024,maxOriginal=8*MiB,maxExpanded=24*MiB,maxSource=2*MiB,maxRows=200,template='metric-category-value-unit-period-v1',kind='nativeSourceBoundChartAndBody';
 const fail=m=>{throw Error(m)},keys=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Reflect.ownKeys(v).length===k.length&&k.every(n=>Object.hasOwn(Object.getOwnPropertyDescriptor(v,n)||{},'value'));
 const ownDense=a=>Array.isArray(a)&&Reflect.ownKeys(a).length===a.length+1&&Array.from({length:a.length},(_,i)=>Object.getOwnPropertyDescriptor(a,String(i))).every(d=>d&&Object.hasOwn(d,'value'));
 const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
 // No caller accessors, symbols, custom prototypes, sparse values or arbitrary
 // nested objects in reviewed evidence. Bound traversal before cloning.
 function canonical(v,depth=0,budget={left:50000}){
  if(--budget.left<0||depth>20)fail('Reviewed source-bound evidence exceeds its bounds.');
  if(v===null||typeof v==='boolean'||typeof v==='string'||typeof v==='number'&&Number.isFinite(v)&&!Object.is(v,-0)){if(typeof v==='string'&&v.length>12000)fail('Reviewed source-bound label exceeds its bounds.');return JSON.stringify(v)}
  if(Array.isArray(v)&&v.length<=1500&&ownDense(v))return '['+v.map(x=>canonical(x,depth+1,budget)).join(',')+']';
  if(v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===Object.keys(v).length&&Object.keys(v).every(k=>Object.hasOwn(Object.getOwnPropertyDescriptor(v,k)||{},'value')))return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k],depth+1,budget)).join(',')+'}';
  fail('Unsupported reviewed source-bound evidence.');
 }
 const same=(a,b)=>canonical(a)===canonical(b),clone=x=>{canonical(x);return structuredClone(x)};
 const rawSHA=async bytes=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
 const fingerprint=x=>rawSHA(new TextEncoder().encode(canonical(x)));
 const deadline=()=>{const start=performance.now();return ()=>{if(performance.now()-start>60000)fail('Source-bound report exceeded its time limit; use a smaller supported report.')}};
 const safeLabel=v=>typeof v==='string'&&v.length>=1&&v.length<=120&&v===v.trim()&&!/[—:(){}\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v)&&/[^\p{White_Space}\p{M}\u2800]/u.test(v);
 function renderCallout(metric,category,value,unit,period){
  if(![metric,category,unit,period].every(safeLabel)||!Revision.validNativeNumber(value)||Object.is(value,-0))fail('Use exact nonambiguous metric, category, period and unit labels without template delimiters, and a verified finite value.');
  const canonicalValue=String(value);if(Revision.parseNumericEdit(canonicalValue)!==value)fail('Canonical native number must retain the exact verified value.');
  const text=metric+' — '+category+': '+canonicalValue+' '+unit+' ('+period+')';
  if(text.length>250)fail('Deterministic metric callout exceeds the supported native body length.');
  return text;
 }
 async function capture(file,extension,cap){
  if(!file||typeof file.name!=='string'||!file.name.toLowerCase().endsWith(extension)||!Number.isSafeInteger(file.size)||file.size<1||file.size>cap||typeof file.arrayBuffer!=='function')fail('Choose the current local original PPTX and General XLSX within the source-bound size limits.');
  const b=await file.arrayBuffer();if(!(b instanceof ArrayBuffer)||b.byteLength!==file.size||b.byteLength>cap)fail('Supplied file size changed while reading.');
  return {bytes:new Uint8Array(b).slice(),sha:await rawSHA(b)};
 }
 async function snapshots(p,x){const [original,source]=await Promise.all([capture(p,'.pptx',maxOriginal),capture(x,'.xlsx',maxSource)]),zip=Import.archive(original.bytes,maxExpanded),names=[...zip.entries.keys()];if(new Set(names.map(n=>n.toLowerCase())).size!==names.length||[...zip.entries.values()].reduce((n,e)=>n+e.size,0)>maxExpanded)fail('Ambiguous or oversized original native package.');
  return {original:new File([original.bytes],'selected.pptx'),source:new File([source.bytes],'selected.xlsx'),originalSHA256:original.sha,sourceSHA256:source.sha};
 }
 async function fresh(p,x,current,check){check();const [o,s]=await Promise.all([capture(p,'.pptx',maxOriginal),capture(x,'.xlsx',maxSource)]);check();if(o.sha!==current.originalSHA256||s.sha!==current.sourceSHA256)fail('Original or source supplied bytes changed during final verification; select, preview and approve again.')}
 const chartKeys=['identity','frameIdentity','geometry'],bodyKeys=['identity','placement','target'],mappingKeys=['seriesId','seriesName','formula','sourceKey','sourceMetric','chartUnit','sourceUnit','chartPeriod','sourcePeriod'];
 function inputFor(input){
  const t=clone(input);
  if(!keys(t,['chart','body','selection','mapping','declarationsConfirmed','narrative'])||!keys(t.chart,chartKeys)||!keys(t.body,bodyKeys)||!keys(t.mapping,mappingKeys)||!keys(t.narrative,['template','category','oldPeriod'])||t.narrative.template!==template||t.declarationsConfirmed!==true||!t.selection||t.selection.selectable!==true)fail('Explicitly choose one current chart, body, visible worksheet, source mapping and confirmed metric callout template.');
  const m=t.mapping,n=t.narrative;
  if(![m.seriesName,m.sourceMetric,n.category,m.chartUnit,m.sourceUnit,m.chartPeriod,m.sourcePeriod,n.oldPeriod].every(safeLabel)||m.chartUnit!==m.sourceUnit||m.chartPeriod!==m.sourcePeriod||n.oldPeriod===m.chartPeriod)fail('Fresh matching units and current new periods plus a different exact old period are required; ambiguous template labels are unsupported.');
  if(!t.chart.identity||!t.chart.frameIdentity||!t.body.identity||!t.body.target)fail('Choose a native chart and explicit supported body.');
  return t;
 }
 async function prepare(p,x,input,check,JSZip){
  const t=inputFor(input),cur=await snapshots(p,x);check();
  if(t.chart.identity.sha256!==cur.originalSHA256||t.chart.frameIdentity.sha256!==cur.originalSHA256||t.body.identity.sha256!==cur.originalSHA256||t.selection.sourceSHA256!==cur.sourceSHA256)fail('Original or source identity changed; explicitly select current targets and source again.');
  const sameSlide=t.chart.identity.slideNumber===t.body.identity.slideNumber,engine=sameSlide?Mixed.withSameSlide:Mixed;
  if(!engine)fail('Current chart/body scope is unsupported.');
  const catalog=await Revision.listChartFrames(cur.original,t.chart.identity.slideNumber),frame=catalog.frames[0];
  if(catalog.hidden||catalog.frames.length!==1||!frame?.supported||frame.chartType||!frame.placement||!same(frame.identity,t.chart.frameIdentity)||!same(frame.geometry,t.chart.geometry))fail('Choose one verified ordinary visible native chart with its exact frame and geometry.');
  // For same-slide scope, derive the source mapping from the explicitly proven
  // frame, not slide-wide inference. The mixed engine proves every physical
  // General cell, verifies the body and independently reopens both outputs.
  let plan;if(sameSlide){const exact=await engine.chartSeries(cur.original,frame.identity,frame.geometry);if(!same(exact.identity,t.chart.identity)||!same(exact.frameIdentity,frame.identity))fail('Exact same-slide chart identity changed.');const scoped=await Revision.previewFrame(cur.original,frame.identity);if(!same(scoped.identity,frame.identity))fail('Exact frame changed.');plan={...scoped,identity:exact.identity};}else plan=await Revision.preview(cur.original,t.chart.identity.slideNumber);
  if(plan.hidden||plan.valueConstraint||!same(plan.identity,t.chart.identity))fail('Choose one verified ordinary visible native chart and exact identity.');
  const body=await (sameSlide?engine.bodyTarget(cur.original,t.body.identity,t.chart.frameIdentity,t.chart.geometry):engine.bodyTarget(cur.original,t.body.identity));
  if(!same(body,t.body))fail('Exact original body text or placement changed.');
  check();const table=await Workbook.readSelectedGeneral(cur.source,t.selection);
  if(!same(table.selection,t.selection)||table.rows.length>maxRows)fail('Select the current General worksheet with at most 200 matched rows.');
  const source=await Workbook.preview(plan,cur.source,t.selection,t.mapping);
  if(source.sourceSHA256!==cur.sourceSHA256||!same(source.selection,t.selection)||!same(source.sourceProposal.mapping,t.mapping)||source.sourceProposal.summary.matched!==table.rows.length||source.sourceProposal.summary.changed+source.sourceProposal.summary.unchanged!==table.rows.length)fail('Source worksheet or mapping evidence changed.');
  const changes=source.sourceProposal.candidates,metric=changes.filter(c=>c.category===t.narrative.category);
  if(metric.length!==1||!changes.length||changes.length>maxRows||changes.some(c=>c.checked!==false))fail('Choose one exact changed source category for the narrative; unchanged callouts and omitted chart edits are not supported.');
  const cell=metric[0],m=t.mapping,n=t.narrative,before=renderCallout(m.seriesName,n.category,cell.before,m.chartUnit,n.oldPeriod),after=renderCallout(m.seriesName,n.category,cell.after,m.sourceUnit,m.sourcePeriod);
  if(before!==t.body.target.text)fail('Existing body does not exactly match the selected metric template and original value, unit and old period.');
  if(before===after)fail('The metric callout would be unchanged; no mixed copy is needed.');
  const mixedInput={chart:{...t.chart,seriesId:m.seriesId,seriesName:m.seriesName,formula:m.formula,edits:changes.map(c=>({rowIndex:c.rowIndex,expected:c.before,value:c.after}))},body:{...t.body,value:after}};
  check();const mixedProposal=await engine.preview(cur.original,mixedInput,{JSZip});check();
  if(mixedProposal.originalSHA256!==cur.originalSHA256||mixedProposal.candidates.length!==changes.length+1||mixedProposal.candidates.some(c=>c.checked!==false))fail('Mixed review scope or unchecked evidence changed.');
  const candidates=changes.map(c=>{const id='chart:'+t.chart.identity.slideNumber+':'+m.seriesId+':'+c.rowIndex,mixed=mixedProposal.candidates.find(v=>v.id===id);if(!mixed||mixed.kind!=='seriesValue'||mixed.category!==c.category||mixed.before!==c.before||mixed.after!==c.after||mixed.seriesName!==m.seriesName)fail('Source-bound chart candidate differs from independent native mixed proof.');return {...mixed,sourceRecord:c.sourceRecord,sourceColumn:c.sourceColumn,sourceHeader:c.sourceHeader,raw:c.raw}});
  const bodyId='body:'+t.body.identity.slideNumber+':'+t.body.identity.shapeId,bodyCandidate=mixedProposal.candidates.find(c=>c.id===bodyId);
  if(!bodyCandidate||bodyCandidate.kind!=='bodyText'||bodyCandidate.before!==before||bodyCandidate.after!==after)fail('Source-bound body candidate differs from independent native mixed proof.');
  candidates.push({...bodyCandidate,sourceCategory:n.category,sourceRecord:cell.sourceRecord,sourceColumn:cell.sourceColumn,sourceHeader:cell.sourceHeader,raw:cell.raw});
  const proposal=freeze({kind,originalSHA256:cur.originalSHA256,sourceSHA256:cur.sourceSHA256,chart:mixedProposal.chart,body:mixedProposal.body,
   source:{selection:source.selection,mappingEvidence:Workbook.mappingEvidence(table,t.mapping,'general'),mapping:source.sourceProposal.mapping,planSHA256:source.sourceProposal.planSHA256,selectedTextSHA256:source.sourceProposal.sourceSHA256,summary:source.sourceProposal.summary},
   narrative:{template,category:n.category,metric:m.seriesName,unit:m.chartUnit,oldPeriod:n.oldPeriod,newPeriod:m.sourcePeriod,sourceRecord:cell.sourceRecord,sourceColumn:cell.sourceColumn,sourceHeader:cell.sourceHeader,raw:cell.raw,beforeValue:cell.before,afterValue:cell.after,beforeText:before,afterText:after},
   candidates,warnings:['Units and periods are user-confirmed labels, not independently verified. No conversion, rounding or AI judgment.','Only this exact neutral metric callout and selected series change; all other text and content stay unchanged.']});
  check();return {...cur,mixedInput,mixedProposal,proposal,engine};
 }
 async function preview(p,x,input,{JSZip=root.JSZip}={}){const check=deadline(),c=await prepare(p,x,input,check,JSZip);await fresh(p,x,c,check);return c.proposal}
 function approvedIds(ids,wanted=null){return Workbook.validateApprovalIds(ids,wanted,{requireAll:wanted!==null,message:'Explicitly approve every source-bound chart value and the exact body change.'})}
 async function buildStage(c,reviewed,ids,check){
  if(!same(c.proposal,reviewed))fail('Original, source, mapping, template or reviewed proposal changed; preview again.');
  const wanted=c.proposal.candidates.map(v=>v.id);approvedIds(ids,wanted);check();
  const mixedStage=await c.engine.stageSelection(c.original,c.mixedInput,c.mixedProposal,wanted);
  return freeze({kind:kind+'Review',originalSHA256:c.originalSHA256,sourceSHA256:c.sourceSHA256,reviewedProposalSHA256:await fingerprint(c.proposal),selectedIds:wanted,mixedStage});
 }
 async function stageSelection(p,x,input,proposal,ids,{JSZip=root.JSZip}={}){
  const chosen=approvedIds(ids),reviewed=clone(proposal),check=deadline(),c=await prepare(p,x,input,check,JSZip),review=await buildStage(c,reviewed,chosen,check);await fresh(p,x,c,check);return review;
 }
 async function revise(p,x,input,proposal,staged,{approveAll=false,JSZip=root.JSZip}={}){
  if(approveAll!==true)fail('Explicitly approve the complete current source-bound chart and callout revision.');
  const selected=approvedIds(staged?.selectedIds),approved=clone(staged),reviewed=clone(proposal),check=deadline(),c=await prepare(p,x,input,check,JSZip),current=await buildStage(c,reviewed,selected,check);
  if(!same(current,approved))fail('Final source-bound review changed; preview, stage and approve again.');
  check();const result=await c.engine.revise(c.original,c.mixedInput,c.mixedProposal,current.mixedStage,{approveAll:true,JSZip});
  const parts=[c.mixedInput.chart.identity.chartPart,c.mixedInput.chart.identity.workbookPart,c.mixedInput.body.identity.slidePart];
  if(!same(result.changedParts,parts)||result.changedWorkbookParts?.length!==1||!result.file||result.file.size>maxOriginal||await rawSHA(await result.file.arrayBuffer())!==result.sha256)fail('Final source-bound native copy differs from independent mixed proof.');
  await fresh(p,x,c,check);return result;
 }
 const api=Object.freeze({preview,stageSelection,revise});
 if(common)module.exports=api;else root.PptxNativeSourceChartBody=api;
})(globalThis);
