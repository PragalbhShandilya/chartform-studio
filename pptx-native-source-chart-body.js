// Isolated deterministic local source adapter. One ordinary supported native
// chart series + one simple body on the same verified slide or a separate chart-free slide.
// Existing strict source and mixed engines own physical proof and output.
(function(root){
 'use strict';
 const common=typeof module!=='undefined'&&module.exports;
 const Import=common?require('./pptx-import.js'):root.PptxImport,Revision=common?require('./pptx-revise.js'):root.PptxRevision,Workbook=common?require('./pptx-native-workbook.js'):root.PptxNativeWorkbook,Mixed=common?require('./pptx-native-mixed.js'):root.PptxNativeMixed,Two=common?require('./pptx-native-two-series-xlsx.js'):root.PptxNativeTwoSeriesXlsx;
 const Claim=common?require('./claim-audit.js'):root.ChartformClaimAudit,Binding=common?require('./claim-review-binding.js'):root.ChartformClaimReviewBinding,Paired=common?require('./paired-review-scale.js'):root.ChartformPairedReviewScale;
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
  check();return {...cur,mixedInput,mixedProposal,proposal,engine,plan,table};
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
 // Two-series fixed-callout composition uses independently approved existing
 // two-series and one-series/body engines, both against the unchanged original.
 // It never combines partially reviewed outputs. Same-slide body scope is
 // independently proven by the chart-bound mixed adapter, including placement.
 const twoKind='nativeSourceBoundTwoSeriesAndBody';
 async function prepareTwo(p,x,input,check,JSZip){
  const t=clone(input);if(!Two||!keys(t,['chart','body','selection','mapping','secondMapping','declarationsConfirmed','narrative'])||!keys(t.secondMapping,mappingKeys))fail('Choose two explicit series and exact mappings plus a verified fixed callout.');
  const {secondMapping:second,...firstInput}=t,m=t.mapping;
  if(!t.chart?.identity||!t.body?.identity)fail('Choose explicit verified chart and callout identities.');
  if(!keys(m,mappingKeys)||m.seriesId===second.seriesId||m.sourceMetric===second.sourceMetric||m.sourceKey!==second.sourceKey||![second.seriesName,second.sourceMetric].every(safeLabel)||['chartUnit','sourceUnit','chartPeriod','sourcePeriod'].some(k=>m[k]!==second[k]))fail('Choose a distinct second series and numeric source column, one category column, and matching units and current periods for both.');
  const first=await prepare(p,x,firstInput,check,JSZip),sameSlide=t.chart.identity.slideNumber===t.body.identity.slideNumber,twoEngine=sameSlide?Two.withSameSlide:Two,twoInput={...t.chart,selection:t.selection,mappings:[m,second],...(sameSlide?{bodyScope:t.body}:{})};if(!twoEngine)fail('Same-slide two-series adapter unavailable.');
  check();const both=await twoEngine.preview(first.original,first.source,twoInput);check();const f=first.proposal;
  if(both.originalSHA256!==first.originalSHA256||both.sourceSHA256!==first.sourceSHA256||!same(both.identity,t.chart.identity)||!same(both.frame.geometry,t.chart.geometry)||!same(both.selection,t.selection)||(sameSlide?!same(both.bodyScope,t.body):Object.hasOwn(both,'bodyScope'))||both.targets.length!==2||both.candidates.length<2||both.candidates.some(c=>c.checked!==false)||!both.targets.every(e=>e.changed>0&&[m,second].some(v=>same(v,e.mapping))))fail('Two-series source identity, complete mappings or unchecked evidence changed.');
  const primary=both.targets.find(e=>e.mapping.seriesId===m.seriesId),secondary=both.targets.find(e=>e.mapping.seriesId===second.seriesId);
  if(!primary||!secondary||!same(primary.sourceMapping,f.source.mappingEvidence)||primary.matched!==f.source.summary.matched||primary.changed!==f.source.summary.changed||primary.unchanged!==f.source.summary.unchanged||primary.planSHA256!==f.source.planSHA256||primary.selectedTextSHA256!==f.source.selectedTextSHA256||secondary.matched!==primary.matched)fail('Independent proofs of the narrative series or source cohort differ.');
  const originalCandidates=f.candidates.filter(c=>c.kind==='seriesValue'),primaryCandidates=both.candidates.filter(c=>c.seriesId===m.seriesId);
  if(originalCandidates.length!==primaryCandidates.length||both.candidates.length!==primary.changed+secondary.changed)fail('Selected series review is incomplete.');
  const candidates=both.candidates.map(c=>{
   const mapping=c.seriesId===m.seriesId?m:c.seriesId===second.seriesId?second:null;if(!mapping||c.seriesName!==mapping.seriesName||!Number.isInteger(c.rowIndex)||c.rowIndex<0||c.rowIndex>=primary.matched||c.sourceHeader!==mapping.sourceMetric)fail('Unsupported independent two-series candidate evidence.');
   const cell=Import.range(mapping.formula).cells[c.rowIndex];if(!cell)fail('Exact native source cell missing.');
   if(mapping===m){const b=originalCandidates.find(v=>v.id==='chart:'+t.chart.identity.slideNumber+':'+m.seriesId+':'+c.rowIndex);if(!b||['category','seriesName','before','after','sourceRecord','sourceColumn','sourceHeader','raw'].some(k=>!same(b[k],c[k]))||b.cell!==cell)fail('Independent narrative series value or raw source evidence differs.');}
   return {...c,kind:'seriesValue',slideNumber:t.chart.identity.slideNumber,cell};
  });
  const bodyCandidates=f.candidates.filter(c=>c.kind==='bodyText');if(bodyCandidates.length!==1||bodyCandidates[0].checked!==false)fail('Expected one exact unchecked fixed body candidate.');candidates.push(bodyCandidates[0]);approvedIds(candidates.map(c=>c.id));
  const proposal=freeze({...f,kind:twoKind,source:{...f.source,secondMapping:second,seriesMappings:both.targets},candidates,warnings:['Both series require changed values from one current General worksheet, one compatible unit and period, and explicit approval.','The fixed callout comes only from the first selected series and one changed category; no other content changes.']});
  return {...first,firstInput,both,twoInput,twoEngine,firstProposal:f,proposal};
 }
 async function twoPreview(p,x,input,{JSZip=root.JSZip}={}){const check=deadline(),c=await prepareTwo(p,x,input,check,JSZip);await fresh(p,x,c,check);return c.proposal}
 async function twoBuildStage(c,reviewed,ids,check){
  if(!same(c.proposal,reviewed))fail('Original, source, both mappings or reviewed callout changed; preview again.');const wanted=c.proposal.candidates.map(v=>v.id);approvedIds(ids,wanted);check();
  const firstIds=c.firstProposal.candidates.map(v=>v.id),bothIds=c.both.candidates.map(v=>v.id),firstStage=await buildStage({...c,proposal:c.firstProposal},c.firstProposal,firstIds,check),twoStage=await c.twoEngine.stageSelection(c.original,c.source,c.twoInput,c.both,bothIds);check();
  return freeze({kind:twoKind+'Review',originalSHA256:c.originalSHA256,sourceSHA256:c.sourceSHA256,reviewedProposalSHA256:await fingerprint(c.proposal),selectedIds:wanted,firstStage,twoStage});
 }
 async function twoStageSelection(p,x,input,proposal,ids,{JSZip=root.JSZip}={}){const chosen=approvedIds(ids),reviewed=clone(proposal),check=deadline(),c=await prepareTwo(p,x,input,check,JSZip),proof=await twoBuildStage(c,reviewed,chosen,check);await fresh(p,x,c,check);return proof}
 const sameBytes=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
 function checkedZip(bytes,cap=maxExpanded){const z=Import.archive(bytes,cap),names=[...z.entries.keys()];if(new Set(names.map(n=>n.toLowerCase())).size!==names.length||[...z.entries.values()].reduce((n,e)=>n+e.size,0)>cap)fail('Ambiguous or oversized combined package.');return z}
 async function compareScope(a,b,changed,cap=maxExpanded){const names=[...a.entries.keys()].sort(),wanted=new Set(changed);if(wanted.size!==changed.length||!same(names,[...b.entries.keys()].sort())||changed.some(n=>!a.entries.has(n)))fail('Combined native part set changed.');let untouched=0;for(const n of names){const eq=sameBytes(await a.part(n,cap),await b.part(n,cap));if(wanted.has(n)?eq:!eq)fail('Unexpected native package change: '+n);if(eq)untouched++}return untouched}
 async function verifiedOutput(result,parts){if(!result?.file||result.file.size>maxOriginal||!same(result.changedParts,parts)||result.changedWorkbookParts?.length!==1)fail('Independent output scope changed.');const bytes=new Uint8Array(await result.file.arrayBuffer());if(await rawSHA(bytes)!==result.sha256)fail('Independent native output identity changed.');return {bytes,zip:checkedZip(bytes),sheet:result.changedWorkbookParts[0]}}
 async function twoRevise(p,x,input,proposal,staged,{approveAll=false,JSZip=root.JSZip}={}){
  if(approveAll!==true)fail('Explicitly approve the complete two-series chart and callout revision.');if(!JSZip||typeof JSZip.loadAsync!=='function')fail('Local JSZip is required.');
  const ids=approvedIds(staged?.selectedIds),approved=clone(staged),reviewed=clone(proposal),check=deadline(),c=await prepareTwo(p,x,input,check,JSZip),current=await twoBuildStage(c,reviewed,ids,check);if(!same(current,approved))fail('Final two-series callout review changed; preview, stage and approve again.');
  const i=c.twoInput.identity,body=c.firstInput.body,parts=[i.chartPart,i.workbookPart,body.identity.slidePart],originalBytes=new Uint8Array(await c.original.arrayBuffer()),original=checkedZip(originalBytes);
  const sameSlide=i.slideNumber===body.identity.slideNumber;if(new Set(parts.map(n=>n.toLowerCase())).size!==3||sameSlide!==(body.identity.slidePart===i.slidePart))fail('Combined output requires congruent explicit slide identities and disjoint verified native target parts.');check();
  const twoResult=await c.twoEngine.reviseBatch(c.original,c.source,c.twoInput,c.both,current.twoStage,{approveAll:true,JSZip}),firstResult=await c.engine.revise(c.original,c.mixedInput,c.mixedProposal,current.firstStage.mixedStage,{approveAll:true,JSZip}),twoOut=await verifiedOutput(twoResult,parts.slice(0,2)),firstOut=await verifiedOutput(firstResult,parts);check();
  if(twoOut.sheet!==firstOut.sheet)fail('Independent selected series worksheet differs.');await compareScope(original,twoOut.zip,parts.slice(0,2));await compareScope(original,firstOut.zip,parts);
  const oldInner=checkedZip(await original.part(i.workbookPart,maxExpanded),8*MiB),twoInner=checkedZip(await twoOut.zip.part(i.workbookPart,maxExpanded),8*MiB),firstInner=checkedZip(await firstOut.zip.part(i.workbookPart,maxExpanded),8*MiB),inner=await compareScope(oldInner,twoInner,[twoOut.sheet],8*MiB);await compareScope(oldInner,firstInner,[firstOut.sheet],8*MiB);
  const replacements=new Map([[parts[0],await twoOut.zip.part(parts[0],maxExpanded)],[parts[1],await twoOut.zip.part(parts[1],maxExpanded)],[parts[2],await firstOut.zip.part(parts[2],maxExpanded)]]),w=await JSZip.loadAsync(originalBytes);for(const [name,value] of replacements){if(!w.file(name)||w.file(name).dir)fail('Approved native target missing.');w.file(name,value,{createFolders:false})}const bytes=await w.generateAsync({type:'uint8array',compression:'DEFLATE'}),zip=checkedZip(bytes),untouched=await compareScope(original,zip,parts);check();
  for(const [name,value] of replacements)if(!sameBytes(value,await zip.part(name,maxExpanded)))fail('Combined native copy differs from independently verified output.');
  const innerFinal=checkedZip(await zip.part(parts[1],maxExpanded),8*MiB);if(await compareScope(oldInner,innerFinal,[twoOut.sheet],8*MiB)!==inner||!sameBytes(await innerFinal.part(twoOut.sheet,8*MiB),await twoInner.part(twoOut.sheet,8*MiB)))fail('Combined embedded worksheet differs from independent two-series proof.');
  const file=new File([bytes],'combined.pptx'),sha256=await rawSHA(bytes),actual=await (sameSlide?Revision.previewFrame(file,{...c.twoInput.frameIdentity,sha256}):Revision.preview(file,i.slideNumber)),numeric=await (sameSlide?Revision.previewFrame(new File([twoOut.bytes],'verified-two.pptx'),{...c.twoInput.frameIdentity,sha256:twoResult.sha256}):Revision.preview(new File([twoOut.bytes],'verified-two.pptx'),i.slideNumber)),finalBody=await (sameSlide?Revision.chartBody.preview(file,{...body.identity,sha256},{identity:{...c.twoInput.frameIdentity,sha256},geometry:c.twoInput.geometry}):Revision.previewSlideBody(file,{...body.identity,sha256}));
  if(!same(actual.identity,{...(sameSlide?c.twoInput.frameIdentity:i),sha256})||!same(actual.series,numeric.series)||!same(actual.axisBounds,numeric.axisBounds)||finalBody.body.text!==c.firstProposal.narrative.afterText||!same(finalBody.placement,body.placement)||bytes.length>maxOriginal)fail('Final combined native values, axes, body or placement differ.');
  await fresh(p,x,c,check);return {file:new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}),sha256,changedParts:parts,changedWorkbookParts:[twoOut.sheet],verifiedUnchangedParts:untouched,verifiedUnchangedWorkbookParts:inner};
 }
 const withTwoSeries=Object.freeze({preview:twoPreview,stageSelection:twoStageSelection,revise:twoRevise});
 // Explicit coverage mode: the second series has no numerical edits. The
 // first series still requires changed values and an exact fixed callout.
 // The selected second series and every physical numeric cell are independently
 // verified, reviewed, and re-hashed after the shared chart/workbook changes.
 const unchangedKind='nativeSourceBoundCalloutWithUnchangedSecondSeries';
 async function prepareUnchanged(p,x,input,check,JSZip){
  const t=clone(input);if(!Revision.verifyUnchangedSeriesCells||!keys(t,['chart','body','selection','mapping','secondMapping','declarationsConfirmed','narrative'])||!keys(t.secondMapping,mappingKeys))fail('Choose an explicit second unchanged series, mapping and verified fixed callout.');
  const {secondMapping:second,...firstInput}=t,m=t.mapping;
  if(!t.chart?.identity||!t.body?.identity)fail('Choose exact chart and body identities for unchanged second-series coverage.');
  if(!keys(m,mappingKeys)||m.seriesId===second.seriesId||m.sourceMetric===second.sourceMetric||m.sourceKey!==second.sourceKey||![second.seriesName,second.sourceMetric].every(safeLabel)||['chartUnit','sourceUnit','chartPeriod','sourcePeriod'].some(k=>m[k]!==second[k]))fail('Choose a distinct second series and metric, one category column and matching units and current periods.');
  const r1=Import.range(m.formula),r2=Import.range(second.formula);if(r1.sheet!==r2.sheet||r1.cells.some(c=>r2.cells.includes(c)))fail('Explicit series must use distinct numerical ranges in the same verified embedded worksheet.');
  const first=await prepare(p,x,firstInput,check,JSZip),i=t.chart.identity,sameSlide=i.slideNumber===t.body.identity.slideNumber;
  if(sameSlide&&!Revision.verifyUnchangedSeriesFrameCells)fail('Same-slide unchanged second-series verification unavailable.');
  let plan;if(sameSlide){const scoped=await Revision.previewFrame(first.original,t.chart.frameIdentity);if(!same(scoped.identity,t.chart.frameIdentity))fail('Exact unchanged second-series frame identity changed.');plan={...scoped,identity:i};}else plan=await Revision.preview(first.original,i.slideNumber);
  const verified=await Workbook.preview(plan,first.source,t.selection,second),sv=verified.sourceProposal,f=first.proposal;
  if(!same(plan.identity,i)||verified.sourceSHA256!==first.sourceSHA256||!same(verified.selection,t.selection)||!same(sv.mapping,second)||sv.planSHA256!==f.source.planSHA256||sv.sourceSHA256!==f.source.selectedTextSHA256||sv.summary.matched!==f.source.summary.matched)fail('Independent unchanged second-series source scope differs.');
  if(sv.candidates.length||sv.summary.changed!==0||sv.summary.unchanged!==sv.summary.matched||sv.summary.matched<1||sv.summary.matched>maxRows)fail('Second series is not wholly unchanged. Turn off unchanged coverage to review edits to both series.');
  const selected=plan.series.filter(s=>s.id===second.seriesId&&s.name===second.seriesName&&s.formula===second.formula);if(selected.length!==1||selected[0].values.length!==sv.summary.matched||selected[0].values.some(n=>!Revision.validNativeNumber(n)||Object.is(n,-0)))fail('Exact unchanged series and verified values differ.');
  const native=selected[0],binding={seriesId:second.seriesId,seriesName:second.seriesName,formula:second.formula};check();const proof=await (sameSlide?Revision.verifyUnchangedSeriesFrameCells(first.original,t.chart.frameIdentity,binding,{geometry:t.chart.geometry,body:t.body}):Revision.verifyUnchangedSeriesCells(first.original,i,binding)),table=await Workbook.readSelectedGeneral(first.source,t.selection),mappingEvidence=Workbook.mappingEvidence(table,second,'general');
  if(!same(proof.identity,sameSlide?t.chart.frameIdentity:i)||!same(proof.series,binding)||proof.verifiedRows!==sv.summary.matched||!same(proof.cellSHA256.map(c=>c.address),r2.cells)||!same(table.selection,t.selection)||table.rows.length!==sv.summary.matched)fail('Physical unchanged second-series and source coverage differ.');
  const k=table.headers.indexOf(second.sourceKey),v=table.headers.indexOf(second.sourceMetric),seen=new Map();if(k<0||v<0||k===v)fail('Explicit unchanged source columns missing.');
  for(const [idx,row] of table.rows.entries()){if(table.types[idx][k]!=='text'||table.types[idx][v]!=='numeric'||seen.has(row[k]))fail('Unchanged source category or raw General metric is ambiguous.');seen.set(row[k],idx)}
  const rows=native.categories.map((category,j)=>{const at=seen.get(category),raw=table.rows[at]?.[v],value=Revision.parseNumericEdit(raw);if(!seen.has(category)||!Revision.validNativeNumber(value)||Object.is(value,-0)||value!==native.values[j])fail('Unchanged second-series source value differs from the exact original native value.');return {category,value,sourceRecord:at+2,sourceColumn:v+1,sourceHeader:second.sourceMetric,raw,cell:r2.cells[j]}});
  const coverage={id:'unchanged-series-'+i.slideNumber+'-'+second.seriesId,checked:false,kind:'unchangedSeries',slideNumber:i.slideNumber,seriesId:second.seriesId,seriesName:second.seriesName,matched:rows.length,rows,mapping:second,sourceMapping:mappingEvidence,planSHA256:sv.planSHA256,selectedTextSHA256:sv.sourceSHA256,proof};
  const firstValues=f.candidates.filter(c=>c.kind==='seriesValue'),body=f.candidates.filter(c=>c.kind==='bodyText');if(!firstValues.length||body.length!==1||f.candidates.some(c=>c.checked!==false))fail('First series and fixed body must have exact unchecked changes.');
  const candidates=[...firstValues,coverage,...body];approvedIds(candidates.map(c=>c.id));const proposal=freeze({...f,kind:unchangedKind,source:{...f.source,secondMapping:second},candidates,warnings:['Every changed first-series value and fixed callout requires approval. Explicitly acknowledge every matched unchanged second-series row as one coverage item.','The second series and its physical native cells are verified unchanged; no second-series value is rewritten.']});check();return {...first,firstProposal:f,firstInput,proposal,coverage,sameSlide};
 }
 async function unchangedPreview(p,x,input,{JSZip=root.JSZip}={}){const check=deadline(),c=await prepareUnchanged(p,x,input,check,JSZip);await fresh(p,x,c,check);return c.proposal}
 async function unchangedBuildStage(c,reviewed,ids,check){
  if(!same(c.proposal,reviewed))fail('Original, source, unchanged coverage or reviewed callout changed; preview again.');const wanted=c.proposal.candidates.map(v=>v.id);approvedIds(ids,wanted);check();
  const firstIds=c.firstProposal.candidates.map(v=>v.id),firstStage=await buildStage({...c,proposal:c.firstProposal},c.firstProposal,firstIds,check);return freeze({kind:unchangedKind+'Review',originalSHA256:c.originalSHA256,sourceSHA256:c.sourceSHA256,reviewedProposalSHA256:await fingerprint(c.proposal),selectedIds:wanted,acknowledgedUnchangedSecond:c.coverage.id,firstStage});
 }
 async function unchangedStage(p,x,input,proposal,ids,{JSZip=root.JSZip}={}){const chosen=approvedIds(ids),reviewed=clone(proposal),check=deadline(),c=await prepareUnchanged(p,x,input,check,JSZip),proof=await unchangedBuildStage(c,reviewed,chosen,check);await fresh(p,x,c,check);return proof}
 async function unchangedRevise(p,x,input,proposal,staged,{approveAll=false,JSZip=root.JSZip,receiptRequested=false}={}){
  if(approveAll!==true)fail('Explicitly approve the complete changed first-series, unchanged second-series coverage, and fixed callout.');const ids=approvedIds(staged?.selectedIds),approved=clone(staged),reviewed=clone(proposal),check=deadline(),c=await prepareUnchanged(p,x,input,check,JSZip),current=await unchangedBuildStage(c,reviewed,ids,check);if(!same(current,approved))fail('Final unchanged second-series acknowledgment or review changed; preview, stage and approve again.');
  const i=c.firstInput.chart.identity,b=c.firstInput.body,parts=[i.chartPart,i.workbookPart,b.identity.slidePart],baseline=c.coverage.proof,original=checkedZip(new Uint8Array(await c.original.arrayBuffer()));check();
  const result=await c.engine.revise(c.original,c.mixedInput,c.mixedProposal,current.firstStage.mixedStage,{approveAll:true,JSZip}),out=await verifiedOutput(result,parts);if(out.sheet!==baseline.sheetPart)fail('Changed first series and unchanged second series must share the same exact worksheet.');
  const untouched=await compareScope(original,out.zip,parts),oldInner=checkedZip(await original.part(i.workbookPart,maxExpanded),8*MiB),newInner=checkedZip(await out.zip.part(i.workbookPart,maxExpanded),8*MiB),inner=await compareScope(oldInner,newInner,[out.sheet],8*MiB);
  const file=new File([out.bytes],'combined.pptx'),sha256=result.sha256,newFrame={...c.firstInput.chart.frameIdentity,sha256},newBody={...b,identity:{...b.identity,sha256},target:{...b.target,text:c.firstProposal.narrative.afterText}},after=await (c.sameSlide?Revision.verifyUnchangedSeriesFrameCells(file,newFrame,baseline.series,{geometry:c.firstInput.chart.geometry,body:newBody}):Revision.verifyUnchangedSeriesCells(file,{...i,sha256},baseline.series));check();
  if(!same(after.identity,{...baseline.identity,sha256:result.sha256})||!same(after.series,baseline.series)||after.verifiedRows!==baseline.verifiedRows||after.sheetPart!==baseline.sheetPart||after.seriesSHA256!==baseline.seriesSHA256||!same(after.cellSHA256,baseline.cellSHA256))fail('Final unchanged second-series lexical chart or workbook cell bytes differ.');
  const body=await (c.sameSlide?Revision.chartBody.preview(file,newBody.identity,{identity:newFrame,geometry:c.firstInput.chart.geometry}):Revision.previewSlideBody(file,newBody.identity));if(!same(body.identity,newBody.identity)||!same(body.body,newBody.target)||!same(body.placement,b.placement))fail('Final fixed callout differs.');
  await fresh(p,x,c,check);const outResult={...result,verifiedUnchangedParts:untouched,verifiedUnchangedWorkbookParts:inner,verifiedUnchangedSecondSeries:{series:after.series,verifiedRows:after.verifiedRows,seriesSHA256:after.seriesSHA256,cellSHA256:after.cellSHA256}};if(receiptRequested===true&&c.sameSlide)registerReceipt(outResult,p,x,{...c.firstInput,secondMapping:c.coverage.mapping},c.proposal,current,false);return outResult;
 }
 const withUnchangedSecond=Object.freeze({preview:unchangedPreview,stageSelection:unchangedStage,revise:unchangedRevise});
 // Read-only quantitative claim review uses the entire verified cohort, not
 // the changed-value subset. It is separately requested and never feeds stage
 // or revision, and it makes no inference about prose, units or chronology.
 const columnLabel=n=>{let out='';for(;n>0;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;return out};
 async function auditClaim(p,x,input,reviewed,request,{JSZip=root.JSZip}={}){
  const t=clone(input),r=clone(request),review=clone(reviewed),check=deadline();
  if(!Claim?.auditClaim||!Binding?.captureClaimReview||!keys(r,['claim','orderConfirmed','requestEpoch','mode'])||!Number.isSafeInteger(r.requestEpoch)||r.requestEpoch<0||typeof r.orderConfirmed!=='boolean'||!['single','two','unchangedSecond'].includes(r.mode)||!r.claim||typeof r.claim.kind!=='string'||(r.mode==='single')!==!Object.hasOwn(t,'secondMapping'))fail('Choose a structured claim against the exact current reviewed source scope.');
  const trends=['strictlyIncreasing','strictlyDecreasing','flat'],isTrend=trends.includes(r.claim.kind);
  if(isTrend&&r.orderConfirmed!==true)fail('Explicitly confirm original chart category order as chronological for this trend claim.');
  if(r.claim.kind==='change'){
   const percent=['%','percent','percentage'].includes(String(t.mapping?.sourceUnit).toLowerCase());
   if(r.claim.unit!==(percent?'percent':'number'))fail('Explicit raw claim unit must match the previously declared chart and source unit; no unit conversion or inference.');
  }
  const prepared=await prepareReviewCohort(p,x,t,review,r.mode,check,JSZip),{rows}=prepared;
  check();const originalAudit=Claim.auditClaim(rows.map(row=>({key:row.key,value:row.original})),r.claim),proposedAudit=Claim.auditClaim(rows.map(row=>({key:row.key,value:row.proposed})),r.claim);
  const evidence=await bindReviewCohort(p,x,t,review,r.mode,r.requestEpoch,{claim:r.claim,orderConfirmed:r.orderConfirmed},prepared,check);
  return freeze({...evidence,kind:'sourceBoundClaimReviewOnly',claim:r.claim,orderConfirmed:r.orderConfirmed,originalAudit,proposedAudit});
 }
 async function prepareReviewCohort(p,x,t,review,mode,check,JSZip){
  const c=await (mode==='single'?prepare(p,x,t,check,JSZip):mode==='two'?prepareTwo(p,x,t,check,JSZip):prepareUnchanged(p,x,t,check,JSZip));
  if(!same(c.proposal,review))fail('The exact current source preview changed; review again before comparing the verified values.');
  const m=t.mapping,i=t.chart.identity,plan=c.plan,table=c.table,source=await Workbook.preview(plan,c.source,t.selection,m),sourceSummary=source.sourceProposal.summary;
  if(!same(plan.identity,i)||!same(table.selection,t.selection)||!same(source.selection,t.selection)||source.sourceSHA256!==c.sourceSHA256||!same(source.sourceProposal.mapping,m)||sourceSummary.matched!==table.rows.length||sourceSummary.changed+sourceSummary.unchanged!==table.rows.length||table.rows.length<2||table.rows.length>maxRows)fail('Full exact General source cohort is not available for a claim.');
  const native=plan.series.filter(s=>s.id===m.seriesId&&s.name===m.seriesName&&s.formula===m.formula);
  if(native.length!==1||native[0].values.length!==table.rows.length||native[0].categories.length!==table.rows.length||native[0].sourceErrors.some(e=>e!==null)||native[0].values.some(v=>!Revision.validNativeNumber(v)||Object.is(v,-0)))fail('All original native series values must be independently verified finite values; blanks cannot be interpreted as zero.');
  const series=native[0],binding={seriesId:m.seriesId,seriesName:m.seriesName,formula:m.formula},sameSlide=i.slideNumber===t.body.identity.slideNumber,proof=await (sameSlide?Revision.verifyUnchangedSeriesFrameCells(c.original,t.chart.frameIdentity,binding,{geometry:t.chart.geometry,body:t.body}):Revision.verifyUnchangedSeriesCells(c.original,i,binding)),range=Import.range(m.formula);
  if(!same(proof.identity,sameSlide?t.chart.frameIdentity:i)||!same(proof.series,binding)||proof.verifiedRows!==table.rows.length||!same(proof.cellSHA256.map(x=>x.address),range.cells))fail('Original native cell and series proof differs.');
  const originalZip=checkedZip(new Uint8Array(await c.original.arrayBuffer())),book=checkedZip(await originalZip.part(i.workbookPart,maxExpanded),8*MiB),rootSheet=await book.xml(proof.sheetPart),ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',physicalCells=new Map();
  for(const cell of rootSheet.getElementsByTagNameNS(ns,'c')){const address=cell.getAttribute('r');if(physicalCells.has(address))fail('Native physical cell is ambiguous.');physicalCells.set(address,cell)}
  const k=table.headers.indexOf(m.sourceKey),v=table.headers.indexOf(m.sourceMetric),seen=new Map();
  if(k<0||v<0||k===v)fail('Exact distinct source columns required.');
  for(const [index,row] of table.rows.entries()){
   if(table.types[index][k]!=='text'||table.types[index][v]!=='numeric'||typeof row[k]!=='string'||!safeLabel(row[k])||seen.has(row[k]))fail('Source category or raw numeric cell is ambiguous.');
   seen.set(row[k],index);
  }
  const chosen=new Set(series.categories);if(chosen.size!==series.categories.length||chosen.size!==seen.size||series.categories.some(key=>!seen.has(key)))fail('Exact complete source cohort differs from native series categories.');
  const rows=series.categories.map((key,index)=>{
   const row=seen.get(key),sourceRaw=table.rows[row][v],proposed=Revision.parseNumericEdit(sourceRaw),address=range.cells[index],cell=physicalCells.get(address),values=Array.from(cell?.children||[]).filter(n=>n.namespaceURI===ns&&n.localName==='v'),originalRaw=values[0]?.textContent;
   if(!safeLabel(key)||!Revision.validNativeNumber(proposed)||Object.is(proposed,-0)||values.length!==1||typeof originalRaw!=='string'||Revision.parseNumericEdit(originalRaw.trim())!==series.values[index])fail('Exact native/source raw value cannot be proven.');
   return {key,original:series.values[index],proposed,originalRaw,sourceRaw,sourceKeyCell:columnLabel(k+1)+(row+2),sourceValueCell:columnLabel(v+1)+(row+2),nativeCell:address,nativeCellSHA256:proof.cellSHA256[index].sha256};
  });
  check();return {c,m,proof,plan,table,source,range,rows};
 }
 // One immutable source/target/review binding for both read-only surfaces.
 async function bindReviewCohort(p,x,t,review,mode,requestEpoch,requested,prepared,check){
  const {c,m,proof,table,source,range,rows}=prepared;
  const targetSha=await fingerprint({mode,chart:t.chart,body:t.body,mapping:m,selection:t.selection,sourceMapping:Workbook.mappingEvidence(table,m,'general'),selectedTextSHA256:source.sourceProposal.sourceSHA256,planSHA256:source.sourceProposal.planSHA256,reviewSHA256:await fingerprint(review),nativeProof:proof}),claimSha=await fingerprint(requested),bindingInput={originalSha:c.originalSHA256,sourceSha:c.sourceSHA256,targetSha,worksheet:t.selection.name,seriesId:m.seriesId,keyColumn:m.sourceKey,valueColumn:m.sourceMetric,unit:m.sourceUnit,period:m.sourcePeriod,claimSha,requestEpoch,rows:rows.map(row=>({key:row.key,value:row.proposed,cell:row.sourceValueCell,raw:row.sourceRaw}))};
  const captured=Binding.captureClaimReview(bindingInput);if(!captured||!Binding.isClaimReviewCurrent(captured,bindingInput))fail('Review scope could not be bound exactly.');
  await fresh(p,x,c,check);return {binding:captured,seriesName:m.seriesName,sourceWorksheet:t.selection.name,embeddedWorksheet:range.sheet,originalPeriod:t.narrative.oldPeriod,proposedPeriod:m.sourcePeriod,unit:m.sourceUnit,rows};
 }
 async function compareReview(p,x,input,reviewed,request,{JSZip=root.JSZip}={}){
  const t=clone(input),review=clone(reviewed),r=clone(request),check=deadline();
  if(!Paired?.pairedPlotDomain||!Binding?.captureClaimReview||!keys(r,['requestEpoch','mode'])||!Number.isSafeInteger(r.requestEpoch)||r.requestEpoch<0||!['single','two','unchangedSecond'].includes(r.mode)||(r.mode==='single')!==!Object.hasOwn(t,'secondMapping'))fail('Choose a comparison of the exact current verified source scope.');
  const prepared=await prepareReviewCohort(p,x,t,review,r.mode,check,JSZip),{m,rows}=prepared,scale=Paired.pairedPlotDomain(rows.map(row=>({key:row.key,value:row.original})),rows.map(row=>({key:row.key,value:row.proposed})),m.chartUnit,m.sourceUnit,true);
  if(!['ready','flat'].includes(scale.status)||scale.marks.length!==rows.length||scale.domain[0]>0||scale.domain[1]<0||scale.unit!==m.sourceUnit||!scale.marks.every((mark,j)=>mark.key===rows[j].key&&mark.before===rows[j].original&&mark.after===rows[j].proposed))fail('Exact common zero-baseline review scale unavailable.');
  const evidence=await bindReviewCohort(p,x,t,review,r.mode,r.requestEpoch,{kind:'pairedLinearReview',includeZero:true},prepared,check);
  return freeze({...evidence,kind:'sourceBoundPairedReviewOnly',scale});
 }

 // Atomic report: same-slide changed series + verified unchanged series +
 // fixed body, and one independently selected ordinary chart on another slide.
 // Both verified engines run against the SAME immutable original and source.
 async function reportPrepare(p,x,input,check,JSZip){
  const t=clone(input),a=t.first,b=t.additional;
  if(!keys(t,['first','additional'])||!a?.chart?.identity||!a?.body?.identity||!a.secondMapping||a.declarationsConfirmed!==true||!keys(b,['identity','selection','mapping','declarationsConfirmed'])||b.declarationsConfirmed!==true||!keys(b.mapping,mappingKeys))fail('Choose both distinct current chart targets, a fixed same-slide body, unchanged coverage and fresh declarations.');
  const i=a.chart.identity,j=b.identity,m=b.mapping;
  if(!j||a.body.identity.slidePart!==i.slidePart||a.body.identity.slideNumber!==i.slideNumber||!Number.isInteger(j.slideNumber)||j.slideNumber===i.slideNumber||!same(a.selection,b.selection)||Object.hasOwn(j,'chartRelId')||![m.seriesName,m.sourceKey,m.sourceMetric,m.chartUnit,m.sourceUnit,m.chartPeriod,m.sourcePeriod].every(safeLabel)||m.chartUnit!==m.sourceUnit||m.chartPeriod!==m.sourcePeriod||m.chartPeriod!==a.mapping.chartPeriod||m.sourceMetric===a.mapping.sourceMetric||m.sourceMetric===a.secondMapping.sourceMetric)fail('Use a separate ordinary chart slide, the same exact worksheet and current period, a distinct source metric, and matching declared units.');
  const parts=[i.chartPart,i.workbookPart,i.slidePart,j.chartPart,j.workbookPart],distinct=[...parts,j.slidePart];
  if(!distinct.every(n=>typeof n==='string'&&/^ppt\/(?:charts\/chart[1-9]\d*\.xml|embeddings\/[^/]+\.xlsx|slides\/slide[1-9]\d*\.xml)$/.test(n))||new Set(distinct.map(n=>n.toLowerCase())).size!==6)fail('Selected native package scopes overlap or are unsupported.');
  const c=await snapshots(p,x);check();
  if([i.sha256,j.sha256,a.body.identity.sha256].some(v=>v!==c.originalSHA256)||a.selection.sourceSHA256!==c.sourceSHA256||b.selection.sourceSHA256!==c.sourceSHA256)fail('Original/source identity changed; select both current targets again.');
  const first=await withUnchangedSecond.preview(c.original,c.source,a,{JSZip});check();
  const plan=await Revision.preview(c.original,j.slideNumber);
  if(plan.hidden||plan.valueConstraint||!same(plan.identity,j))fail('Additional chart is not a verified distinct ordinary chart slide.');
  const selected=plan.series.filter(q=>q.id===m.seriesId&&q.name===m.seriesName&&q.formula===m.formula);
  if(selected.length!==1||!selected[0].values.length||selected[0].values.length>maxRows||selected[0].values.some((v,n)=>!Revision.validNativeNumber(v)||Object.is(v,-0)||selected[0].sourceErrors?.[n]!==null))fail('Additional chart series or native cells are not verified.');
  const table=await Workbook.readSelectedGeneral(c.source,b.selection),mappingEvidence=Workbook.mappingEvidence(table,m,'general'),second=await Workbook.preview(plan,c.source,b.selection,m),range=Import.range(m.formula);
  if(!range||!same(second.selection,b.selection)||second.sourceSHA256!==c.sourceSHA256||!same(second.sourceProposal.mapping,m)||second.sourceProposal.summary.matched!==selected[0].values.length||!second.sourceProposal.candidates.length||second.sourceProposal.candidates.some(q=>q.checked!==false))fail('Additional chart requires one complete verified changed source series.');
  const candidates=[...first.candidates,...second.sourceProposal.candidates.map(v=>({...v,id:'additional:'+j.slideNumber+':'+v.id,kind:'seriesValue',seriesName:m.seriesName,slideNumber:j.slideNumber,cell:range.cells[v.rowIndex]}))];
  approvedIds(candidates.map(v=>v.id));if(candidates.some(v=>v.checked!==false||v.kind==='seriesValue'&&!v.cell))fail('Independent source review evidence differs.');
  const proposal=freeze({kind:'nativeSourceReportChartBodyAndChart',originalSHA256:c.originalSHA256,sourceSHA256:c.sourceSHA256,source:first.source,first,additional:{identity:j,mapping:m,mappingEvidence,review:second},candidates,parts});
  check();return {...c,t,first,plan,second,proposal,parts};
 }
 async function reportPreview(p,x,input,{JSZip=root.JSZip}={}){const check=deadline(),c=await reportPrepare(p,x,input,check,JSZip);await fresh(p,x,c,check);return c.proposal}
 async function reportStageBuild(c,review,ids,check,JSZip){
  if(!same(c.proposal,review))fail('Current two-chart report review changed; preview again.');
  const wanted=c.proposal.candidates.map(v=>v.id);approvedIds(ids,wanted);
  const first=await withUnchangedSecond.stageSelection(c.original,c.source,c.t.first,c.first,c.first.candidates.map(v=>v.id),{JSZip});
  check();const b=c.t.additional,additional=await Workbook.stageSelection(c.plan,c.source,b.selection,b.mapping,c.second,c.second.sourceProposal.candidates.map(v=>v.id));
  check();return freeze({kind:'nativeSourceReportChartBodyAndChartReview',originalSHA256:c.originalSHA256,sourceSHA256:c.sourceSHA256,reviewSHA256:await fingerprint(c.proposal),selectedIds:wanted,first,additional});
 }
 async function reportStage(p,x,input,proposal,ids,{JSZip=root.JSZip}={}){const selected=approvedIds(ids),review=clone(proposal),check=deadline(),c=await reportPrepare(p,x,input,check,JSZip),stage=await reportStageBuild(c,review,selected,check,JSZip);await fresh(p,x,c,check);return stage}
 async function reportRevise(p,x,input,proposal,staged,{approveAll=false,JSZip=root.JSZip,receiptRequested=false}={}){
  if(approveAll!==true||!JSZip||typeof JSZip.loadAsync!=='function')fail('Explicitly approve the entire report copy, including all changed cells, fixed body and unchanged coverage.');
  const approved=clone(staged),review=clone(proposal),ids=approvedIds(approved?.selectedIds),check=deadline(),c=await reportPrepare(p,x,input,check,JSZip),current=await reportStageBuild(c,review,ids,check,JSZip);
  if(!same(current,approved))fail('Final combined report approval changed; preview, stage and approve again.');
  const bytes0=new Uint8Array(await c.original.arrayBuffer()),original=checkedZip(bytes0),p1=c.parts.slice(0,3),p2=c.parts.slice(3),t=c.t.first,j=c.t.additional.identity;
  // No output escapes if either authoritative engine refuses.
  const r1=await withUnchangedSecond.revise(c.original,c.source,t,c.first,current.first,{approveAll:true,JSZip});check();
  const r2=await Revision.revise(c.original,current.additional,{JSZip}),a=await verifiedOutput(r1,p1),b=await verifiedOutput(r2,p2);check();
  await compareScope(original,a.zip,p1);await compareScope(original,b.zip,p2);
  const replacements=new Map(),w=await JSZip.loadAsync(bytes0);for(const [out,parts] of [[a,p1],[b,p2]])for(const name of parts){const v=await out.zip.part(name,maxExpanded);if(!w.file(name)||w.file(name).dir)fail('Reviewed report package target disappeared.');replacements.set(name,v);w.file(name,v,{createFolders:false})}
  const bytes=await w.generateAsync({type:'uint8array',compression:'DEFLATE'});if(bytes.length>maxOriginal)fail('Combined report exceeds supported size.');
  const zip=checkedZip(bytes),untouched=await compareScope(original,zip,c.parts);for(const [name,value] of replacements)if(!sameBytes(value,await zip.part(name,maxExpanded)))fail('Combined native report differs from an independent verified output part.');
  let inner=0;for(const [out,workbook] of [[a,p1[1]],[b,p2[1]]]){const old=checkedZip(await original.part(workbook,maxExpanded),8*MiB),expected=checkedZip(await out.zip.part(workbook,maxExpanded),8*MiB),actual=checkedZip(await zip.part(workbook,maxExpanded),8*MiB),count=await compareScope(old,expected,[out.sheet],8*MiB);if(await compareScope(old,actual,[out.sheet],8*MiB)!==count||!sameBytes(await expected.part(out.sheet,8*MiB),await actual.part(out.sheet,8*MiB)))fail('Combined report workbook worksheet differs from independent proof.');inner+=count}
  const sha256=await rawSHA(bytes),file=new File([bytes],'combined.pptx'),firstFrame={...t.chart.frameIdentity,sha256},expectedA=await Revision.previewFrame(new File([a.bytes],'verified-a.pptx'),{...t.chart.frameIdentity,sha256:r1.sha256}),actualA=await Revision.previewFrame(file,firstFrame),expectedB=await Revision.preview(new File([b.bytes],'verified-b.pptx'),j.slideNumber),actualB=await Revision.preview(file,j.slideNumber),body={...t.body,identity:{...t.body.identity,sha256},target:{...t.body.target,text:c.first.narrative.afterText}};
  if(!same(actualA.identity,firstFrame)||!same(actualB.identity,{...j,sha256})||!same(actualA.series,expectedA.series)||!same(actualB.series,expectedB.series)||!same(actualA.axisBounds,expectedA.axisBounds)||!same(actualB.axisBounds,expectedB.axisBounds))fail('Combined native charts differ from independently verified outputs.');
  const finalBody=await Revision.chartBody.preview(file,body.identity,{identity:firstFrame,geometry:t.chart.geometry}),plan=await Revision.verifyUnchangedSeriesFrameCells(file,firstFrame,r1.verifiedUnchangedSecondSeries.series,{geometry:t.chart.geometry,body});
  if(!same(finalBody.identity,body.identity)||!same(finalBody.body,body.target)||!same(finalBody.placement,body.placement)||plan.seriesSHA256!==r1.verifiedUnchangedSecondSeries.seriesSHA256||!same(plan.cellSHA256,r1.verifiedUnchangedSecondSeries.cellSHA256)||plan.verifiedRows!==r1.verifiedUnchangedSecondSeries.verifiedRows)fail('Final unchanged coverage or body proof differs.');
  await fresh(p,x,c,check);const outResult={file:new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}),sha256,changedParts:c.parts,changedWorkbookParts:[{workbook:p1[1],sheet:a.sheet},{workbook:p2[1],sheet:b.sheet}],verifiedUnchangedParts:untouched,verifiedUnchangedWorkbookParts:inner,verifiedUnchangedSecondSeries:r1.verifiedUnchangedSecondSeries};if(receiptRequested===true)registerReceipt(outResult,p,x,c.t,c.proposal,current,true);return outResult;
 }
 const withAdditionalChart=Object.freeze({preview:reportPreview,stageSelection:reportStage,revise:reportRevise});

 // Optional local proof sidecar. Only the actual successful native result
 // object registered by an explicitly opted-in invocation can produce one.
 // Registration or receipt failure never invalidates the authoritative PPTX.
 const receiptContexts=new WeakMap(),reportReceiptKind='nativeSourceReportChartBodyAndChart';
 const numericId=v=>typeof v==='string'&&/^[1-9]\d{0,14}$/.test(v);
 const chartPath=v=>typeof v==='string'&&/^ppt\/charts\/chart[1-9]\d*\.xml$/.test(v),bookPath=v=>typeof v==='string'&&/^ppt\/embeddings\/Microsoft_Excel_Worksheet(?:[1-9]\d*)?\.xlsx$/.test(v),slidePath=v=>typeof v==='string'&&/^ppt\/slides\/slide[1-9]\d*\.xml$/.test(v),sheetPath=v=>typeof v==='string'&&/^xl\/worksheets\/sheet[1-9]\d*\.xml$/.test(v);
 function receiptAvailable(input,review){
  try{const mixed=review.kind===reportReceiptKind,t=mixed?input.first:input,i=t.chart.identity,j=mixed?input.additional.identity:null,f=mixed?review.first:review;if(f.kind!==unchangedKind||t.body.identity.slideNumber!==i.slideNumber||t.body.identity.slidePart!==i.slidePart||!t.secondMapping||!chartPath(i.chartPart)||!bookPath(i.workbookPart)||!slidePath(i.slidePart)||!sheetPath(t.selection.part)||!numericId(i.frameId)||!numericId(t.body.identity.shapeId)||!numericId(t.selection.sheetId))return false;return !mixed||j.slideNumber!==i.slideNumber&&chartPath(j.chartPart)&&bookPath(j.workbookPart)&&slidePath(j.slidePart)&&numericId(j.frameId)}catch{return false}
 }
 function registerReceipt(result,original,source,input,review,stage,mixed){
  // Fail privately: nothing about optional witness creation can change PPTX validity.
  try{if(!receiptAvailable(input,review))return;const {file,...resultEvidence}=result;receiptContexts.set(result,{file,original,source,input:freeze(clone(input)),review:freeze(clone(review)),stage:freeze(clone(stage)),meta:freeze(clone(resultEvidence)),mixed})}catch{/* optional sidecar unavailable */}
 }
 async function receiptManifest(a,b,expected,cap,check){
  const names=[...a.entries.keys()].sort(),other=[...b.entries.keys()].sort(),dirs=names.filter(n=>n.endsWith('/')),paths=names.filter(n=>!n.endsWith('/'));
  if(!same(names,other)||new Set(expected).size!==expected.length||expected.some(n=>!paths.includes(n))||dirs.some(n=>a.entries.get(n).size!==0||b.entries.get(n).size!==0))fail('Receipt package paths or directories differ.');
  const old=[],next=[],changes=[],untouched=[];
  for(const n of paths){check();const before=await a.part(n,cap),after=await b.part(n,cap),h1=await rawSHA(before),h2=await rawSHA(after),p={part:n,contentSHA256:h1,byteLength:before.length},q={part:n,contentSHA256:h2,byteLength:after.length};old.push(p);next.push(q);if(sameBytes(before,after))untouched.push({partPathSHA256:await rawSHA(new TextEncoder().encode(n)),sha256:h1,byteLength:before.length});else changes.push({part:n,beforeSHA256:h1,afterSHA256:h2,beforeBytes:before.length,afterBytes:after.length});}
  if(!same(changes.map(v=>v.part).sort(),expected.slice().sort()))fail('Receipt changed parts differ from current approved output.');
  return {filePartCount:paths.length,originalManifestSHA256:await fingerprint(old),outputManifestSHA256:await fingerprint(next),changedParts:changes,byteIdenticalUntouchedFileParts:untouched.length,verifiedUnchangedDirectoryEntries:dirs.length,directoryInventorySHA256:await fingerprint(dirs),engineVerifiedUntouchedZIPEntries:untouched.length+dirs.length,untouchedInventorySHA256:await fingerprint(untouched)};
 }
 async function createAuditReceipt(result,{current}={}){
  const c=receiptContexts.get(result);if(!c||typeof current!=='function'||current()!==true)fail('Choose a current verified opt-in native receipt.');receiptContexts.delete(result);
  const checkDeadline=deadline(),check=()=>{checkDeadline();if(current()!==true)fail('Receipt review is no longer current.')},r=c.stage,v=c.review,meta=c.meta,t=c.mixed?c.input.first:c.input,i=t.chart.identity,f=c.mixed?v.first:v,firstStage=c.mixed?r.first:r,first=f.candidates.filter(x=>x.kind==='seriesValue'),body=f.candidates.filter(x=>x.kind==='bodyText'),coverage=f.candidates.filter(x=>x.kind==='unchangedSeries'),sum=f.source.summary;
  const resultMeta=()=>{const ds=Object.getOwnPropertyDescriptors(result);if(Reflect.ownKeys(ds).length!==Object.keys(ds).length||Object.values(ds).some(x=>!x.enumerable||!Object.hasOwn(x,'value'))||ds.file?.value!==c.file)fail('Receipt result object changed.');return Object.fromEntries(Object.entries(ds).filter(([k])=>k!=='file').map(([k,v])=>[k,v.value]))};
  if(!same(resultMeta(),meta)||!receiptAvailable(c.input,v)||!same(r.selectedIds,v.candidates.map(x=>x.id))||!same(firstStage.selectedIds,f.candidates.map(x=>x.id))||v.candidates.some(x=>x.checked!==false)||firstStage.reviewedProposalSHA256!==await fingerprint(f)||(c.mixed?r.reviewSHA256!==await fingerprint(v):r.reviewedProposalSHA256!==await fingerprint(v))||!first.length||body.length!==1||coverage.length!==1||first.length+2!==f.candidates.length||sum.changed!==first.length||sum.matched!==sum.changed+sum.unchanged||coverage[0].matched!==sum.matched||firstStage.acknowledgedUnchangedSecond!==coverage[0].id||!same(meta.verifiedUnchangedSecondSeries.series,coverage[0].proof.series)||meta.verifiedUnchangedSecondSeries.seriesSHA256!==coverage[0].proof.seriesSHA256||!same(meta.verifiedUnchangedSecondSeries.cellSHA256,coverage[0].proof.cellSHA256)||meta.verifiedUnchangedSecondSeries.verifiedRows!==coverage[0].matched)fail('Receipt approval scope or unchanged proof differs.');
  check();const [o,s,n]=await Promise.all([capture(c.original,'.pptx',maxOriginal),capture(c.source,'.xlsx',maxSource),(async()=>{const bytes=new Uint8Array(await c.file.arrayBuffer());if(bytes.length!==c.file.size||bytes.length<1||bytes.length>maxOriginal)fail('Receipt output bytes differ.');return {bytes,sha:await rawSHA(bytes)}})()]);
  if([i.sha256,v.originalSHA256,r.originalSHA256,firstStage.originalSHA256].some(x=>x!==o.sha)||[t.selection.sourceSHA256,v.sourceSHA256,r.sourceSHA256,firstStage.sourceSHA256].some(x=>x!==s.sha)||n.sha!==meta.sha256)fail('Receipt original, source or output bytes changed.');
  let parts=[i.chartPart,i.workbookPart,i.slidePart],workbooks=[],counts={primaryChangedChartCells:sum.changed,primaryMatchedUnchangedRows:sum.unchanged,explicitlyAcknowledgedUnchangedSecondSeriesRows:coverage[0].matched,changedFixedBodyParagraphs:1},scope={primarySlideNumber:i.slideNumber,primaryFrameId:i.frameId,bodyShapeId:t.body.identity.shapeId,sourceWorksheetId:t.selection.sheetId,sourceWorksheetPart:t.selection.part};
  if(c.mixed){const j=c.input.additional.identity,add=v.additional.review.sourceProposal,addIds=v.candidates.slice(f.candidates.length);parts.push(j.chartPart,j.workbookPart);if(v.kind!==reportReceiptKind||!same(v.parts,parts)||j.sha256!==o.sha||v.additional.review.sourceSHA256!==s.sha||!addIds.length||add.summary.changed!==addIds.length||add.summary.matched!==add.summary.changed+add.summary.unchanged||!same(addIds.map(x=>x.id),add.candidates.map(x=>'additional:'+j.slideNumber+':'+x.id))||!same(r.additional.change.edits,add.candidates.map(x=>({rowIndex:x.rowIndex,expected:x.before,value:x.after})))||meta.changedWorkbookParts.length!==2||!meta.changedWorkbookParts.every((x,k)=>x.workbook===[i.workbookPart,j.workbookPart][k]&&sheetPath(x.sheet)))fail('Receipt additional chart scope differs.');workbooks=meta.changedWorkbookParts;scope.additionalSlideNumber=j.slideNumber;scope.additionalFrameId=j.frameId;counts.additionalChangedChartCells=add.summary.changed;counts.additionalMatchedUnchangedRows=add.summary.unchanged}
  else{if(meta.changedWorkbookParts.length!==1||!sheetPath(meta.changedWorkbookParts[0]))fail('Receipt native worksheet scope differs.');workbooks=[{workbook:i.workbookPart,sheet:meta.changedWorkbookParts[0]}]}
  if(!same(meta.changedParts,parts)||new Set(parts.map(x=>x.toLowerCase())).size!==parts.length)fail('Receipt report parts scope differs.');
  const za=checkedZip(o.bytes),zb=checkedZip(n.bytes),outer=await receiptManifest(za,zb,parts,maxExpanded,check),embedded=[];
  for(const x of workbooks){check();embedded.push({parentPart:x.workbook,...await receiptManifest(checkedZip(await za.part(x.workbook,maxExpanded),8*MiB),checkedZip(await zb.part(x.workbook,maxExpanded),8*MiB),[x.sheet],8*MiB,check)})}
  if(outer.engineVerifiedUntouchedZIPEntries!==meta.verifiedUnchangedParts||embedded.reduce((n,x)=>n+x.engineVerifiedUntouchedZIPEntries,0)!==meta.verifiedUnchangedWorkbookParts)fail('Receipt file/directory counts differ from verified engine.');
  const P='http://schemas.openxmlformats.org/presentationml/2006/main',doc=await za.xml('ppt/presentation.xml'),lists=Array.from(doc.children).filter(x=>x.localName==='sldIdLst'&&x.namespaceURI===P);
  if(doc.namespaceURI!==P||doc.localName!=='presentation'||lists.length!==1||Array.from(lists[0].children).some(x=>x.localName!=='sldId'||x.namespaceURI!==P)||new Set(Array.from(lists[0].children,x=>x.getAttribute('id'))).size!==lists[0].children.length||![i.slideNumber,...(c.mixed?[scope.additionalSlideNumber]:[])].every(x=>Number.isSafeInteger(x)&&x>=1&&x<=lists[0].children.length))fail('Receipt slide inventory differs.');
  counts.unselectedSlides=lists[0].children.length-(c.mixed?2:1);counts.heldInsideApprovedScope=0;counts.heldOutsideApprovedScope='not assessed';counts.unselectedNativeData='not independently reviewed';
  // Final raw re-hash and exact successful result identity; no receipt detached
  // from the same still-current explicit local download closure.
  check();await fresh(c.original,c.source,{originalSHA256:o.sha,sourceSHA256:s.sha},check);if(!same(resultMeta(),meta)||await rawSHA(await c.file.arrayBuffer())!==n.sha)fail('Receipt output identity changed.');check();
  return freeze({schema:'chartform-local-native-refresh-receipt-v1',status:'verified-local-copy-created',workflow:c.mixed?'two-chart-fixed-callout-unchanged-second':'same-slide-fixed-callout-unchanged-second',inputs:{originalPptxSHA256:o.sha,sourceXlsxSHA256:s.sha,outputPptxSHA256:n.sha},scope,counts,manifests:{outer,embeddedWorkbooks:embedded},coverage:{unchangedSeriesSHA256:meta.verifiedUnchangedSecondSeries.seriesSHA256,unchangedCellWitnessCount:coverage[0].matched},review:{reviewedProposalSHA256:c.mixed?r.reviewSHA256:r.reviewedProposalSHA256,notReusableApproval:true},limitations:['Explicit local receipt; no cell values, category labels, declaration labels, body text, input filenames or URLs included. Hashes and internal package structure can still be sensitive.','Hashes bind exact bytes and manifests; not a digital signature, independent source verification or guarantee of Office rendering.','Unselected data not independently assessed. This is not a recipe, approval token or access credential.']});
 }
 const api=Object.freeze({preview,stageSelection,revise,withTwoSeries,withUnchangedSecond,withAdditionalChart,receiptAvailable,createAuditReceipt,auditClaim,compareReview});
 if(common)module.exports=api;else root.PptxNativeSourceChartBody=api;
})(globalThis);
