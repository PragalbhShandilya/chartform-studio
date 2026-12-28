// Unpublished local same-slide XLSX batch prototype. Ordinary independent
// top-level native frames only. No changes to legacy distinct-slide or notes.
(function(root){
 'use strict';
 const common=typeof module!=='undefined'&&module.exports;
 const Revision=common?require('./pptx-revise.js'):root.PptxRevision,Import=common?require('./pptx-import.js'):root.PptxImport,Workbook=common?require('./pptx-native-workbook.js'):root.PptxNativeWorkbook;
 const MiB=1024*1024,limit=48*MiB,pptxType='application/vnd.openxmlformats-officedocument.presentationml.presentation',xlsxType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
 const fail=m=>{throw Error(m)},eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),keys=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(n=>Object.hasOwn(v,n)),sha=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
 const same=(a,b)=>a&&b&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&a[k]===b[k]);
 const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
 const safeLabel=v=>typeof v==='string'&&v.length>0&&v.length<=160&&v===v.trim()&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v);
 const near=v=>v.trim().normalize('NFKC').toLowerCase();
 const idKeys=['sha256','slideNumber','slidePart','frameId','chartPart','workbookPart','chartRelId'];
 const geomKeys=['x','y','w','h','slideWidth','slideHeight'];
 const mappingKeys=['seriesId','seriesName','formula','sourceKey','sourceMetric','chartUnit','sourceUnit','chartPeriod','sourcePeriod'];
 const nat=v=>typeof v==='string'&&/^[1-9]\d*$/.test(v)&&Number.isSafeInteger(Number(v))&&Number(v)<=4294967295;
 const part=v=>typeof v==='string'&&v.length>0;
 const bytesEqual=(a,b)=>a.length===b.length&&a.every((value,i)=>value===b[i]);
 function unique(values,label){const found=new Map(),normalized=new Set();for(const [i,v] of values.entries()){if(!safeLabel(v)||normalized.has(near(v)))fail(label+' contains invalid, duplicate or near-colliding labels');found.set(v,i);normalized.add(near(v))}return found}
 function geometry(g){return keys(g,geomKeys)&&geomKeys.every(k=>Number.isSafeInteger(g[k]))&&g.x>=0&&g.y>=0&&g.w>0&&g.h>0&&g.slideWidth>0&&g.slideHeight>0&&g.x<=g.slideWidth-g.w&&g.y<=g.slideHeight-g.h}
 function overlapping(a,b){return Math.max(a.x,b.x)<Math.min(a.x+a.w,b.x+b.w)&&Math.max(a.y,b.y)<Math.min(a.y+a.h,b.y+b.h)}
 function distinctPlacement(a,b){return ['x','y','width','height'].some(k=>Math.abs(a.placement[k]-b.placement[k])>=.03)}
 function sameLabel(a,b){return String(a.chartTitle||'').trim().toLowerCase()===String(b.chartTitle||'').trim().toLowerCase()&&eq((a.series||[]).map(v=>String(v).trim().toLowerCase()),(b.series||[]).map(v=>String(v).trim().toLowerCase()))}
 const targetKey=i=>'slide-'+i.slideNumber+':frame-'+i.frameId+':';
 async function capture(file,ext,max,type){
  if(!file||typeof file.name!=='string'||!file.name.toLowerCase().endsWith(ext)||!Number.isSafeInteger(file.size)||file.size<=0||file.size>max||typeof file.arrayBuffer!=='function')fail('Choose a valid '+ext+' within its size limit');
  const bytes=await file.arrayBuffer();if(!(bytes instanceof ArrayBuffer)||bytes.byteLength!==file.size||bytes.byteLength>max)fail('File size changed while reading');
  return new File([bytes],ext==='.pptx'?'original.pptx':'source.xlsx',{type});
 }
 async function archive(file){const zip=Import.archive(new Uint8Array(await file.arrayBuffer()),limit),names=[...zip.entries.keys()];if(new Set(names.map(n=>n.toLowerCase())).size!==names.length||[...zip.entries.values()].reduce((n,e)=>n+e.size,0)>limit)fail('Ambiguous or oversized original package');return zip}
 function targets(input){
  if(!Array.isArray(input)||input.length<2||input.length>3)fail('Choose two or three explicit independent native frames on one visible slide');
  const selected=structuredClone(input),first=selected[0]?.identity,ids=new Set(),rels=new Set(),parts=new Set(),sources=new Set();
  for(const t of selected){const i=t?.identity;
   if(!keys(t,['identity','geometry','selection','mapping'])||!keys(i,idKeys)||!sha(i.sha256)||!Number.isInteger(i.slideNumber)||i.slideNumber<1||i.slideNumber>30||!nat(i.frameId)||!part(i.chartRelId)||!part(i.slidePart)||!geometry(t.geometry))fail('Choose exact native frame identity and verified placement');
   if(i.sha256!==first.sha256||i.slideNumber!==first.slideNumber||i.slidePart!==first.slidePart)fail('All chosen frames must be on the same original slide');
   if(ids.has(i.frameId)||rels.has(i.chartRelId))fail('Duplicate frame or relationship selection');ids.add(i.frameId);rels.add(i.chartRelId);
   for(const p of [i.chartPart,i.workbookPart]){if(!part(p)||parts.has(p.toLowerCase())||p.toLowerCase()===i.slidePart.toLowerCase())fail('Shared or overlapping native chart/workbook parts are not supported');parts.add(p.toLowerCase())}
   if(!sha(t.selection?.sourceSHA256)||t.selection.selectable!==true)fail('Choose a verified visible worksheet');sources.add(t.selection.sourceSHA256);
  }
  if(sources.size!==1)fail('Choose one current values-only source XLSX');
  return selected;
 }
 async function catalog(file,zip,identity,known=null){
  const cat=known||await Revision.listChartFrames(file,identity.slideNumber);
  if(cat.sha256!==identity.sha256||!cat.frames.some(f=>f.supported&&same(f.identity,identity)))fail('Original presentation or native frame identity changed, or target unsupported; preview again');
  const slide=await zip.xml(identity.slidePart),visible=Import.slideVisible(slide);
  if(slide.namespaceURI!=='http://schemas.openxmlformats.org/presentationml/2006/main'||!visible||slide.getElementsByTagNameNS('*','chart').length!==cat.frames.length||cat.frames.length<2)fail('Choose a visible slide containing only identifiable top-level chart frames');
  const shapeIds=Array.from(slide.getElementsByTagNameNS('*','cNvPr'),node=>node.getAttribute('id'));
  if(shapeIds.some(id=>!nat(id))||new Set(shapeIds).size!==shapeIds.length)fail('Ambiguous native slide shape/frame IDs');
  return cat.frames;
 }
 function frameReason(f,frames){
  if(!f?.supported||!f.identity||!geometry(f.geometry)||!f.placement)return 'Unsupported or unverified native chart placement';
  if(f.chartType)return 'Choose an ordinary native chart, not a circular chart';
  if(frames.some(other=>other!==f&&(!geometry(other.geometry)||!other.placement||overlapping(f.geometry,other.geometry)||sameLabel(f,other)&&!distinctPlacement(f,other))))return 'Ambiguous, overlapping or unavailable native chart placement';
  return '';
 }
 // UI discovery is read-only and cannot authorize edits. Each selected
 // frame is independently reverified with exact geometry and SHA later.
 async function listTargets(file,slideNumber){
  const original=await capture(file,'.pptx',25*MiB,pptxType),zip=await archive(original),cat=await Revision.listChartFrames(original,slideNumber),first=cat.frames.find(f=>f.supported&&f.identity);
  if(!first)fail('No independently verified native chart frames');
  const frames=await catalog(original,zip,first.identity,cat);
  return freeze({slideNumber,sha256:cat.sha256,frames:frames.map(f=>({...structuredClone(f),eligible:!frameReason(f,frames),heldReason:frameReason(f,frames)}))});
 }
 async function planFor(file,target,frames){
  const f=frames.find(v=>v.frameId===target.identity.frameId);
  if(!f?.supported||!f.identity||!same(f.identity,target.identity)||!geometry(f.geometry)||!same(f.geometry,target.geometry)||!f.placement)fail('Native frame identity or verified geometry changed, or chart is unsupported');
  if(frameReason(f,frames))fail(frameReason(f,frames)+'; choose physically distinct ordinary frames');
  const plan=await Revision.previewFrame(file,f.identity);
  if(plan.valueConstraint||!same(plan.identity,f.identity))fail('Choose an independently verified ordinary native chart frame');
  return {plan,frame:{index:f.index,frameId:f.frameId,frameName:f.frameName,chartTitle:f.chartTitle,geometry:structuredClone(f.geometry),placement:structuredClone(f.placement)}};
 }
 function proposedCells(plan,mapping,table,selection){
  if(!keys(mapping,mappingKeys)||mappingKeys.some(k=>!safeLabel(mapping[k]))||mapping.sourceKey===mapping.sourceMetric||mapping.chartUnit!==mapping.sourceUnit||mapping.chartPeriod!==mapping.sourcePeriod)fail('Explicit exact series, columns, matching unit and period are required');
  unique(plan.series.map(s=>s.name),'Native series');
  const hits=plan.series.filter(s=>s.id===mapping.seriesId&&s.name===mapping.seriesName&&s.formula===mapping.formula);
  if(hits.length!==1)fail('Native series identity changed');
  const series=hits[0];if(!Array.isArray(series.categories)||series.categories.length<1||series.categories.length>500||series.values.length!==series.categories.length||series.sourceErrors.length!==series.categories.length||series.values.some((v,i)=>!Revision.validNativeNumber(v)||series.sourceErrors[i]!==null))fail('Every target value must be finite and exactly source-verified');
  if(!eq(table.selection,selection))fail('Worksheet identity changed');
  const names=unique(table.headers,'Worksheet headers'),key=names.get(mapping.sourceKey),metric=names.get(mapping.sourceMetric);
  if(key===undefined||metric===undefined||key===metric||table.types.some(r=>r[key]!=='text'||r[metric]!=='numeric'))fail('Map an exact text category and General numeric metric column');
  const chart=unique(series.categories,'Chart categories'),source=unique(table.rows.map(r=>r[key]),'Worksheet categories');
  if(chart.size!==source.size||[...chart.keys()].some(v=>!source.has(v)))fail('Worksheet must contain exactly the full existing category set (no near-matches)');
  const candidates=[];for(const [rowIndex,category] of series.categories.entries()){
   const sourceIndex=source.get(category),raw=table.rows[sourceIndex][metric],before=series.values[rowIndex],after=Revision.parseNumericEdit(raw),bounds=plan.axisBounds||{};
   if(Number.isFinite(bounds.min)&&after<bounds.min||Number.isFinite(bounds.max)&&after>bounds.max)fail('Value exceeds original chart axis bounds');
   if(before===after)continue;
   candidates.push({id:targetKey(plan.identity)+'row-'+rowIndex,checked:false,slideNumber:plan.identity.slideNumber,frameId:plan.identity.frameId,rowIndex,category,sourceRecord:sourceIndex+2,sourceColumn:metric+1,sourceHeader:mapping.sourceMetric,worksheet:selection.name,raw,before,after});
  }
  if(!candidates.length)fail('Every selected frame must contain at least one changed value');
  return {candidates,matched:series.categories.length,changed:candidates.length,unchanged:series.categories.length-candidates.length};
 }
 async function prepare(pptx,xlsx,input){
  const selected=targets(input),[original,source]=await Promise.all([capture(pptx,'.pptx',25*MiB,pptxType),capture(xlsx,'.xlsx',2*MiB,xlsxType)]),zip=await archive(original),frames=await catalog(original,zip,selected[0].identity),inspection=await Workbook.inspect(source);
  if(inspection.sourceSHA256!==selected[0].selection.sourceSHA256)fail('Source XLSX bytes changed; inspect again');
  const entries=[];
  for(const target of selected){const {plan,frame}=await planFor(original,target,frames),table=await Workbook.readSelectedGeneral(source,target.selection),proposal=proposedCells(plan,target.mapping,table,target.selection);
   entries.push({target,plan,frame,sourceMapping:Workbook.mappingEvidence(table,target.mapping,'general'),...proposal});
  }
  entries.sort((a,b)=>a.frame.index-b.frame.index);
  return {original,source,zip,entries,proposal:freeze({kind:'nativeSameSlideFrameXlsxBatch',originalSHA256:selected[0].identity.sha256,sourceSHA256:inspection.sourceSHA256,slideNumber:selected[0].identity.slideNumber,targets:entries.map(({target,frame,sourceMapping,matched,changed,unchanged})=>({identity:target.identity,frame,mapping:target.mapping,sourceMapping,selection:target.selection,matched,changed,unchanged})),candidates:entries.flatMap(e=>e.candidates),warnings:['User-confirmed matching units and periods; original slide labels, source text and artwork remain unchanged.','Approve every changed cell in every selected native chart; only one separate output copy is produced.']})};
 }
 async function preview(pptx,xlsx,input){return (await prepare(pptx,xlsx,input)).proposal}
 async function buildStage(current,reviewed,ids){
  if(!eq(current.proposal,reviewed))fail('Original, source, frame, geometry, mapping or proposal changed; preview again');
  const wanted=current.proposal.candidates.map(c=>c.id);
  Workbook.validateApprovalIds(ids,wanted,{requireAll:true,message:'Explicitly approve every proposed cell in every selected frame; no partial batch'});
  return freeze({kind:'nativeSameSlideFrameXlsxBatchReview',originalSHA256:current.proposal.originalSHA256,sourceSHA256:current.proposal.sourceSHA256,reviewedProposalSHA256:await Workbook.reviewFingerprint(current.proposal),selectedIds:wanted,drafts:current.entries.map(({target,candidates})=>({identity:target.identity,change:{kind:'seriesValues',seriesId:target.mapping.seriesId,seriesName:target.mapping.seriesName,formula:target.mapping.formula,edits:candidates.map(c=>({rowIndex:c.rowIndex,expected:c.before,value:c.after}))}}))});
 }
 async function stageSelection(pptx,xlsx,input,proposal,selectedIds){const reviewed=structuredClone(proposal),ids=Workbook.validateApprovalIds(selectedIds,null,{message:'Explicitly approve every proposed cell in every selected frame; no partial batch'}),current=await prepare(pptx,xlsx,input);return buildStage(current,reviewed,ids)}
 const comparable=plan=>{const {identity,coverage,...data}=plan,{sha256,...target}=identity;return {target,data}};
 const asFile=blob=>new File([blob],'original.pptx',{type:pptxType});
 async function verifiedAfter(file,entry,newSha){
  const revised=await archive(file),target={...entry.target,identity:{...entry.target.identity,sha256:newSha}},frames=await catalog(file,revised,target.identity),{plan,frame}=await planFor(file,target,frames);
  if(!eq(frame,entry.frame))fail('Native frame geometry or identity description changed');
  return {zip:revised,plan};
 }
 function expectedParts(entry){return [entry.target.identity.chartPart,entry.target.identity.workbookPart]}
 async function reviseBatch(pptx,xlsx,input,reviewed,staged,{approveBatch=false,JSZip=root.JSZip}={}){
  if(approveBatch!==true)fail('Explicitly approve the complete current batch before download');
  Workbook.validateApprovalIds(staged?.selectedIds,null,{message:'Explicitly approve every proposed cell in every selected frame; no partial batch'});
  const proposal=structuredClone(reviewed),approval=structuredClone(staged),current=await prepare(pptx,xlsx,input),fresh=await buildStage(current,proposal,approval?.selectedIds);
  if(!eq(approval,fresh))fail('Final batch review changed; stage and approve again');
  // Independent dry-runs against the original verify every edit before
  // composing any result. Rebind only the digest after each verified update.
  const plans=[];
  for(const [i,entry] of current.entries.entries()){
   const draft=fresh.drafts[i],parts=expectedParts(entry),check=await Revision.revise(current.original,draft,{JSZip});
   if(!eq(check.changedParts,parts))fail('Unexpected preflight changed parts');
   const {plan}=await verifiedAfter(asFile(check.file),entry,check.sha256),expected=structuredClone(entry.plan.series);
   const series=expected.find(s=>s.id===draft.change.seriesId);for(const e of draft.change.edits){series.values[e.rowIndex]=e.value;if(series.sourceErrors[e.rowIndex]!==null)fail('Unexpected source error')}
   if(!eq(plan.series,expected))fail('Preflight revised values or unselected chart series changed');
   plans.push({entry,draft,parts,expected:comparable(plan)});
  }
  let file=current.original,digest=current.proposal.originalSHA256;const retained=new Map(),reports=[];
  for(const item of plans){
   const {entry,draft,parts}=item,{plan}=await verifiedAfter(file,entry,digest);
   if(!eq(comparable(plan),comparable(entry.plan)))fail('Frame target changed after an earlier draft');
   const result=await Revision.revise(file,{...draft,identity:plan.identity},{JSZip});
   if(!eq(result.changedParts,parts))fail('Unexpected changed parts');
   file=asFile(result.file);digest=result.sha256;
   const {zip,plan:after}=await verifiedAfter(file,entry,digest);
   if(!eq(comparable(after),item.expected))fail('Native revision result differs from its preflight');
   for(const [name,bytes] of retained)if(!bytesEqual(bytes,await zip.part(name,limit)))fail('Earlier approved part was altered');
   for(const name of parts)retained.set(name,await zip.part(name,limit));
   reports.push({slideNumber:entry.target.identity.slideNumber,frameId:entry.target.identity.frameId,changedParts:parts.slice(),changedWorkbookParts:result.changedWorkbookParts.slice(),verifiedUnchangedWorkbookParts:result.verifiedUnchangedWorkbookParts});
  }
  const finalZip=await archive(file),names=[...current.zip.entries.keys()].sort(),union=plans.flatMap(x=>x.parts);
  if(!eq(names,[...finalZip.entries.keys()].sort())||retained.size!==union.length||new Set(union).size!==union.length)fail('Unexpected final package part list or change union');
  let unchanged=0;for(const name of names){const [a,b]=await Promise.all([current.zip.part(name,limit),finalZip.part(name,limit)]);if(retained.has(name)){if(bytesEqual(a,b)||!bytesEqual(retained.get(name),b))fail('Approved part did not change exactly as verified')}else{if(!bytesEqual(a,b))fail('Unrelated package part changed');unchanged++}}
  for(const item of plans){const {plan}=await verifiedAfter(file,item.entry,digest);if(!eq(comparable(plan),item.expected)||plan.identity.sha256!==digest)fail('Final frame values or identity differ from verified revision')}
  return {file:new Blob([file],{type:pptxType}),sha256:digest,changedParts:union,verifiedUnchangedParts:unchanged,reports};
 }
 const api=Object.freeze({listTargets,preview,stageSelection,reviseBatch});if(common)module.exports=api;else root.PptxNativeFrameXlsxBatch=api;
})(globalThis);
