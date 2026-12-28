// Private shared exact native circular weight engine. Fixed standalone 2-D
// doughnut and pie adapter closures only; no caller-selected chart type.
// No changes to import, manual frame, notes, CSV, recipe or batch APIs.
(function(root){
 'use strict';
 const common=typeof module!=='undefined'&&module.exports;
 const Revision=common?require('./pptx-revise.js'):root.PptxRevision,Import=common?require('./pptx-import.js'):root.PptxImport,Workbook=common?require('./pptx-native-workbook.js'):root.PptxNativeWorkbook;
 const MiB=1024*1024,limit=48*MiB,pptxType='application/vnd.openxmlformats-officedocument.presentationml.presentation',xlsxType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
 const fail=m=>{throw Error(m)},eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),keys=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(n=>Object.hasOwn(v,n)),sha=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
 const same=(a,b)=>a&&b&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&a[k]===b[k]),freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
 const safeLabel=v=>typeof v==='string'&&v.length>0&&v.length<=160&&v===v.trim()&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v);
 const nat=v=>typeof v==='string'&&/^[1-9]\d*$/.test(v)&&Number.isSafeInteger(Number(v))&&Number(v)<=4294967295;
 function createAdapter(chartType,groupTag,label,cap,kind){
 const idKeys=['sha256','slideNumber','slidePart','frameId','chartPart','workbookPart','chartRelId'],geomKeys=['x','y','w','h','slideWidth','slideHeight'],mappingKeys=['seriesId','seriesName','formula','sourceKey','sourceMetric','chartUnit','sourceUnit','chartPeriod','sourcePeriod'];
 const bytesEqual=(a,b)=>a.length===b.length&&a.every((value,i)=>value===b[i]);
 function unique(values,label){const found=new Map(),normalized=new Set();for(const [i,v] of values.entries()){if(!safeLabel(v)||normalized.has(v.normalize('NFKC').toLowerCase()))fail(label+' contains invalid, duplicate or near-colliding labels');found.set(v,i);normalized.add(v.normalize('NFKC').toLowerCase())}return found}
 function geometry(g){return keys(g,geomKeys)&&geomKeys.every(k=>Number.isSafeInteger(g[k]))&&g.x>=0&&g.y>=0&&g.w>0&&g.h>0&&g.slideWidth>0&&g.slideHeight>0&&g.x<=g.slideWidth-g.w&&g.y<=g.slideHeight-g.h}
 async function capture(file,ext,max,type){if(!file||typeof file.name!=='string'||!file.name.toLowerCase().endsWith(ext)||!Number.isSafeInteger(file.size)||file.size<=0||file.size>max||typeof file.arrayBuffer!=='function')fail('Choose a valid '+ext+' within its size limit');const bytes=await file.arrayBuffer();if(!(bytes instanceof ArrayBuffer)||bytes.byteLength!==file.size||bytes.byteLength>max)fail('File size changed while reading');return new File([bytes],ext==='.pptx'?'original.pptx':'source.xlsx',{type})}
 function boundedZip(bytes,max){const zip=Import.archive(bytes,max),names=[...zip.entries.keys()];if(new Set(names.map(n=>n.toLowerCase())).size!==names.length||[...zip.entries.values()].reduce((n,e)=>n+e.size,0)>max)fail('Ambiguous or oversized native package');return zip}
 async function archive(file){return boundedZip(new Uint8Array(await file.arrayBuffer()),limit)}
 function exactTarget(input){const t=structuredClone(input),i=t?.identity;if(!keys(t,['identity','geometry','selection','mapping'])||!keys(i,idKeys)||!sha(i.sha256)||!Number.isInteger(i.slideNumber)||i.slideNumber<1||i.slideNumber>30||!nat(i.frameId)||!['slidePart','chartPart','workbookPart','chartRelId'].every(k=>typeof i[k]==='string'&&i[k])||!geometry(t.geometry)||!sha(t.selection?.sourceSHA256)||t.selection.selectable!==true)fail('Choose one exact native '+label+' frame, verified placement and visible worksheet');return t}
 async function planFor(file,zip,target){
  const i=target.identity,cat=await Revision.listChartFrames(file,i.slideNumber),f=cat.frames[0];
  if(cat.sha256!==i.sha256||cat.frames.length!==1||!f?.supported||!same(f.identity,i)||!same(f.geometry,target.geometry)||!geometry(f.geometry)||!f.placement||f.chartType!==chartType)fail('Choose a verified standalone native 2-D '+label+' chart; frame, geometry or original identity changed');
  const slide=await zip.xml(i.slidePart),visible=Import.slideVisible(slide),shapeIds=Array.from(slide.getElementsByTagNameNS('*','cNvPr'),n=>n.getAttribute('id'));
  if(slide.namespaceURI!=='http://schemas.openxmlformats.org/presentationml/2006/main'||!visible||slide.getElementsByTagNameNS('*','chart').length!==1||shapeIds.some(id=>!nat(id))||new Set(shapeIds).size!==shapeIds.length)fail('Choose one visible standalone top-level chart with unique verified shape IDs');
  const plan=await Revision.previewFrame(file,i);
  if(!same(plan.identity,i)||plan.valueConstraint!=='nonnegative-positive-total'||plan.series.length!==1)fail('Choose a verified ordinary one-series native '+label+' chart');
  return {plan,frame:{index:f.index,frameId:f.frameId,frameName:f.frameName,chartTitle:f.chartTitle,geometry:f.geometry,placement:f.placement}};
 }
 // Read-only eligibility for the explicit frame UI. The original is
 // re-captured and every source/approval operation independently rechecks it.
 async function inspectTarget(file,identity,frameGeometry){
  const target={identity:structuredClone(identity),geometry:structuredClone(frameGeometry)},original=await capture(file,'.pptx',25*MiB,pptxType),zip=await archive(original),{plan,frame}=await planFor(original,zip,target),series=plan.series[0];
  if(series.values.some((v,i)=>!Revision.validNativeNumber(v)||v<0||series.sourceErrors[i]!==null)||!series.values.some(v=>v>0))fail('Every existing '+label+' weight must be finite, nonnegative, exactly source-verified with positive total');
  unique(series.categories,'Chart categories');const chartRoot=await zip.xml(plan.identity.chartPart);expectedChartBytes(await zip.part(plan.identity.chartPart,limit),chartRoot.tagName,series.values.map((v,rowIndex)=>({rowIndex,expected:v,value:v})));
  return freeze({identity:plan.identity,frame});
 }
 function cells(plan,mapping,table,selection){
  if(!keys(mapping,mappingKeys)||mappingKeys.some(k=>!safeLabel(mapping[k]))||mapping.sourceKey===mapping.sourceMetric||mapping.chartUnit!==mapping.sourceUnit||mapping.chartPeriod!==mapping.sourcePeriod)fail('Explicit exact series, columns and matching units and periods are required; no conversion or normalization');
  const series=plan.series[0];
  if(series.id!==mapping.seriesId||series.name!==mapping.seriesName||series.formula!==mapping.formula||!Array.isArray(series.categories)||series.categories.length<1||series.categories.length>500||series.values.length!==series.categories.length||series.sourceErrors.length!==series.categories.length||series.values.some((v,i)=>!Revision.validNativeNumber(v)||v<0||series.sourceErrors[i]!==null)||!series.values.some(v=>v>0))fail('Every existing '+label+' weight must be finite, nonnegative, exactly source-verified with positive total');
  if(!eq(table.selection,selection))fail('Worksheet identity changed');
  const headers=unique(table.headers,'Worksheet headers'),key=headers.get(mapping.sourceKey),metric=headers.get(mapping.sourceMetric);
  if(key===undefined||metric===undefined||key===metric||table.types.some(r=>r[key]!=='text'||r[metric]!=='numeric'))fail('Map one exact text category and raw General numeric metric column');
  const chart=unique(series.categories,'Chart categories'),source=unique(table.rows.map(r=>r[key]),'Worksheet categories');
  if(chart.size!==source.size||[...chart.keys()].some(v=>!source.has(v)))fail('Worksheet must contain exactly the full existing category set; no near-matches');
  const candidates=[],values=[];
  for(const [rowIndex,category] of series.categories.entries()){
   const sourceIndex=source.get(category),raw=table.rows[sourceIndex][metric],before=series.values[rowIndex],after=Revision.parseNumericEdit(raw);
   if(after<0)fail(cap+' weights must be nonnegative');values.push(after);
   if(before!==after)candidates.push({id:'slide-'+plan.identity.slideNumber+':frame-'+plan.identity.frameId+':row-'+rowIndex,checked:false,rowIndex,category,sourceRecord:sourceIndex+2,sourceColumn:metric+1,sourceHeader:mapping.sourceMetric,worksheet:selection.name,raw,before,after});
  }
  if(!values.some(v=>v>0))fail(cap+' weights require a positive total');if(!candidates.length)fail('At least one changed weight is required');
  return {candidates,matched:values.length,changed:candidates.length,unchanged:values.length-candidates.length};
 }
 async function prepare(pptx,xlsx,input){
  const target=exactTarget(input),[original,source]=await Promise.all([capture(pptx,'.pptx',25*MiB,pptxType),capture(xlsx,'.xlsx',2*MiB,xlsxType)]),zip=await archive(original),{plan,frame}=await planFor(original,zip,target),table=await Workbook.readSelectedGeneral(source,target.selection),data=cells(plan,target.mapping,table,target.selection);
  const chartRoot=await zip.xml(target.identity.chartPart),expectedChart=expectedChartBytes(await zip.part(target.identity.chartPart,limit),chartRoot.tagName,data.candidates.map(c=>({rowIndex:c.rowIndex,expected:c.before,value:c.after})));
  return {original,zip,target,plan,frame,expectedChart,proposal:freeze({kind,originalSHA256:target.identity.sha256,sourceSHA256:target.selection.sourceSHA256,identity:target.identity,frame,selection:target.selection,mapping:target.mapping,sourceMapping:Workbook.mappingEvidence(table,target.mapping,'general'),...data,warnings:['Values are raw nonnegative native chart weights, not percentage labels; no percentage conversion or normalization is performed.','Units and periods are user-confirmed; native percentage label settings, source labels and artwork remain unchanged.']})};
 }
 async function preview(pptx,xlsx,input){return (await prepare(pptx,xlsx,input)).proposal}
 async function buildStage(current,reviewed,ids){
  if(!eq(current.proposal,reviewed))fail('Original, source, chart frame, mapping or proposal changed; preview again');
  const wanted=current.proposal.candidates.map(c=>c.id);
  Workbook.validateApprovalIds(ids,wanted,{requireAll:true,message:'Explicitly approve every changed weight; no partial subset'});
  const m=current.target.mapping;
  return freeze({kind:kind+'Review',originalSHA256:current.proposal.originalSHA256,sourceSHA256:current.proposal.sourceSHA256,reviewedProposalSHA256:await Workbook.reviewFingerprint(current.proposal),selectedIds:wanted,draft:{identity:current.target.identity,change:{kind:'seriesValues',seriesId:m.seriesId,seriesName:m.seriesName,formula:m.formula,edits:current.proposal.candidates.map(c=>({rowIndex:c.rowIndex,expected:c.before,value:c.after}))}}});
 }
 async function stageSelection(pptx,xlsx,input,review,ids){const reviewed=structuredClone(review),selected=Workbook.validateApprovalIds(ids,null,{message:'Explicitly approve every changed weight; no partial subset'}),current=await prepare(pptx,xlsx,input);return buildStage(current,reviewed,selected)}
 // Independent raw lexical proof on ordinary XML prefix consistency. Refuse
 // unusual encodings/structures if we cannot show that ONLY the approved
 // value-cache strings changed, not labels, format, hole size, colours etc.
 function expectedChartBytes(bytes,rootName,edits){
  const xml=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes),m=rootName.match(/^([A-Za-z_][\w.-]*:)?chartSpace$/);
  if(!m||/<!DOCTYPE|<!ENTITY|<!\[CDATA\[|<!--/i.test(xml))fail('Unsupported chart lexical namespace prefix or markup');
  const prefix=(m[1]||'').replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  function uniqueBody(scope,tag){const q=prefix+tag,re=new RegExp('<'+q+'(?:\\s[^<>]*)?>([\\s\\S]*?)</'+q+'\\s*>','g'),matches=[...scope.matchAll(re)];if(matches.length!==1)fail('Cannot independently verify exact '+tag+' chart XML span');const item=matches[0];return {text:item[1],offset:item.index+item[0].indexOf('>')+1}}
  let offset=0,inside=xml;for(const tag of ['chart','plotArea',groupTag,'ser','val','numRef','numCache']){const body=uniqueBody(inside,tag);offset+=body.offset;inside=body.text}
  const replacements=[];
  for(const edit of edits){
   const q=prefix+'pt',re=new RegExp('<'+q+'\\s+idx\\s*=\\s*(?:"'+edit.rowIndex+'"|\''+edit.rowIndex+'\')\\s*>([\\s\\S]*?)</'+q+'\\s*>','g'),matches=[...inside.matchAll(re)];
   if(matches.length!==1)fail('Cannot independently verify selected chart cache point');
   const point=matches[0],val=uniqueBody(point[1],'v');
   if(/[<&]/.test(val.text)||Revision.parseNumericEdit(val.text.trim())!==edit.expected)fail('Cannot independently verify original cache lexical number');
   const start=offset+point.index+point[0].indexOf('>')+1+val.offset;replacements.push({start,end:start+val.text.length,value:String(edit.value)});
  }
  let result=xml,previous=xml.length;for(const r of replacements.sort((a,b)=>b.start-a.start)){if(r.end>previous)fail('Overlapping cache span');result=result.slice(0,r.start)+r.value+result.slice(r.end);previous=r.start}
  return new TextEncoder().encode(result);
 }
 async function compareParts(before,after,allowed,max){
  const names=[...before.entries.keys()].sort();if(!eq(names,[...after.entries.keys()].sort()))fail('Package part list changed');
  const allowedSet=new Set(allowed);if(allowedSet.size!==allowed.length)fail('Ambiguous approved changed parts');
  let untouched=0,changed=0;for(const name of names){const [a,b]=await Promise.all([before.part(name,max),after.part(name,max)]),sameBytes=bytesEqual(a,b);if(allowedSet.has(name)){if(sameBytes)fail('Approved part did not change');changed++}else{if(!sameBytes)fail('Unrelated package part changed');untouched++}}
  if(changed!==allowedSet.size)fail('Approved part not present');return untouched;
 }
 async function revise(pptx,xlsx,input,review,staged,{approveAll=false,JSZip=root.JSZip}={}){
  if(approveAll!==true)fail('Explicitly approve the complete current '+label+' refresh before download');
  Workbook.validateApprovalIds(staged?.selectedIds,null,{message:'Explicitly approve every changed weight; no partial subset'});
  const reviewed=structuredClone(review),approval=structuredClone(staged),current=await prepare(pptx,xlsx,input),fresh=await buildStage(current,reviewed,approval?.selectedIds);
  if(!eq(fresh,approval))fail('Final review changed; stage and approve again');
  const i=current.target.identity,allowed=[i.chartPart,i.workbookPart];
  const result=await Revision.revise(current.original,fresh.draft,{JSZip});if(!eq(result.changedParts,allowed)||result.changedWorkbookParts.length!==1)fail('Unexpected native changed parts');
  const file=new File([result.file],'original.pptx',{type:pptxType}),afterZip=await archive(file),untouched=await compareParts(current.zip,afterZip,allowed,limit);
  if(!bytesEqual(current.expectedChart,await afterZip.part(i.chartPart,limit)))fail('Non-data chart XML or approved cached values changed unexpectedly');
  const oldBook=boundedZip(await current.zip.part(i.workbookPart,8*MiB),8*MiB),newBook=boundedZip(await afterZip.part(i.workbookPart,8*MiB),8*MiB),inner=await compareParts(oldBook,newBook,result.changedWorkbookParts,8*MiB);
  const {plan,frame}=await planFor(file,afterZip,{...current.target,identity:{...i,sha256:result.sha256}}),expectedSeries=structuredClone(current.plan.series);for(const e of fresh.draft.change.edits)expectedSeries[0].values[e.rowIndex]=e.value;
  if(!eq(frame,current.frame)||!eq(plan.series,expectedSeries)||!eq(plan.title,current.plan.title)||plan.series[0].sourceErrors.some(v=>v!==null))fail('Final native frame, geometry or workbook values differ from approved review');
  return {file:result.file,sha256:result.sha256,changedParts:allowed,verifiedUnchangedParts:untouched,changedWorkbookParts:result.changedWorkbookParts,verifiedUnchangedWorkbookParts:inner};
 }
 return Object.freeze({inspectTarget,preview,stageSelection,revise});
 }
 const api=Object.freeze({
  donut:createAdapter('donut','doughnutChart','doughnut','Doughnut','nativeStandaloneDonutGeneralXlsx'),
  pie:createAdapter('pie','pieChart','pie','Pie','nativeStandalonePieGeneralXlsx')
 });
 if(common)module.exports=api;else root.PptxNativeCircularXlsx=api;
})(globalThis);
