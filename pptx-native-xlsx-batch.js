// Local prototype only: one values-only XLSX, two or three independently
// verified native chart slides, one explicitly mapped series on each.
// No UI, links, file writes, storage or provider requests.
(function(root){
 'use strict';
 const common=typeof module!=='undefined'&&module.exports;
 const Revision=common?require('./pptx-revise.js'):root.PptxRevision;
 const Import=common?require('./pptx-import.js'):root.PptxImport;
 const Workbook=common?require('./pptx-native-workbook.js'):root.PptxNativeWorkbook;
 const Batch=common?require('./pptx-native-batch.js'):root.PptxNativeBatch;
 const MiB=1024*1024,limit=48*MiB;
 const pptxType='application/vnd.openxmlformats-officedocument.presentationml.presentation',xlsxType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
 const fail=message=>{throw Error(message)};
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const same=(a,b)=>a&&b&&Object.keys(a).length===Object.keys(b).length&&Object.keys(b).every(k=>Object.hasOwn(a,k)&&a[k]===b[k]);
 const freeze=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value)}return value};
 const exactKeys=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
 const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
 const plainPart=v=>typeof v==='string'&&v.length>0;

 // Capture the supplied files once per operation. The verified proposal and
 // all stage/final calculations use immutable snapshots of those exact bytes.
 // Fixed internal names avoid retaining any user filenames in returned data.
 async function capture(file,extension,max,type){
  if(!file||typeof file.name!=='string'||!file.name.toLowerCase().endsWith(extension)||!Number.isSafeInteger(file.size)||file.size<=0||file.size>max||typeof file.arrayBuffer!=='function')fail('Choose a valid '+extension.toUpperCase()+' within its size limit.');
  const bytes=await file.arrayBuffer();
  if(!(bytes instanceof ArrayBuffer)||bytes.byteLength!==file.size||bytes.byteLength>max)fail('File size changed while reading; select the original files again.');
  return new File([bytes],extension==='.pptx'?'original.pptx':'source.xlsx',{type});
 }
 function validateTargets(input){
  if(!Array.isArray(input)||input.length<2||input.length>3)fail('Choose two or three distinct native chart slide targets.');
  const targets=structuredClone(input),slides=new Set(),parts=new Set(),originals=new Set(),sources=new Set();
  for(const t of targets){
   const identity=t?.identity,n=identity?.slideNumber;
   if(!exactKeys(t,['identity','selection','mapping'])||!identity||identity.kind||Object.hasOwn(identity,'chartRelId')||!sha(identity.sha256)||!Number.isInteger(n)||n<1||n>30||!plainPart(identity.frameId))fail('Choose an independently verified ordinary chart identity for every slide.');
   if(slides.has(n))fail('Choose two or three distinct slides.');slides.add(n);originals.add(identity.sha256);
   for(const part of [identity.slidePart,identity.chartPart,identity.workbookPart]){
    if(!plainPart(part)||parts.has(part.toLowerCase()))fail('Shared or overlapping original chart package parts are not supported.');
    parts.add(part.toLowerCase());
   }
   if(!sha(t.selection?.sourceSHA256)||t.selection.selectable!==true)fail('Explicitly choose a verified visible worksheet for every target.');
   sources.add(t.selection.sourceSHA256);
  }
  if(originals.size!==1||sources.size!==1)fail('All targets must use the same original PPTX and one current XLSX identity.');
  return targets.sort((a,b)=>a.identity.slideNumber-b.identity.slideNumber);
 }
 async function prepare(pptx,xlsx,input){
  if(!Revision||!Import||!Workbook||!Batch)fail('Local native refresh engines are unavailable.');
  const targets=validateTargets(input);
  const [original,source]=await Promise.all([capture(pptx,'.pptx',25*MiB,pptxType),capture(xlsx,'.xlsx',2*MiB,xlsxType)]);
  const archive=Import.archive(new Uint8Array(await original.arrayBuffer()),limit),names=[...archive.entries.keys()];
  if(new Set(names.map(n=>n.toLowerCase())).size!==names.length||[...archive.entries.values()].reduce((n,e)=>n+e.size,0)>limit)fail('Ambiguous or oversized original revision package.');
  const inspected=await Workbook.inspect(source);
  if(inspected.sourceSHA256!==targets[0].selection.sourceSHA256)fail('Source XLSX bytes changed; inspect, choose and preview again.');
  const entries=[],candidates=[];
  for(const target of targets){
   const {identity,selection,mapping}=target,number=identity.slideNumber;
   // Bind the exact current package, frame, chart and embedded workbook
   // identity rather than trusting a slide number or an earlier preview.
   const plan=await Revision.preview(original,number);
   if(!same(identity,plan.identity)||plan.valueConstraint)fail('Slide '+number+': original identity changed or target is outside the ordinary chart scope.');
   const catalog=await Revision.listChartFrames(original,number),frame=catalog.frames[0];
   if(catalog.frames.length!==1||!frame.supported||!frame.identity)fail('Slide '+number+': choose one independently verified native chart.');
   const {chartRelId,...frameIdentity}=frame.identity;
   if(!same(frameIdentity,identity))fail('Slide '+number+': chart frame identity is ambiguous.');
   // Match the original native batch engine's visible-only scope.
   const slide=await archive.xml(identity.slidePart),visible=Import.slideVisible(slide);
   if(slide.namespaceURI!=='http://schemas.openxmlformats.org/presentationml/2006/main'||!visible||slide.getElementsByTagNameNS('*','chart').length!==1)fail('Slide '+number+': hidden or ambiguous chart slides cannot be selected.');
   const current=await Workbook.preview(plan,source,selection,mapping),table=await Workbook.readSelected(source,selection);
   if(current.sourceSHA256!==inspected.sourceSHA256||!eq(current.selection,selection)||!eq(table.selection,selection))fail('Slide '+number+': worksheet identity changed; preview again.');
   // A no-op target needs no revised copy; it cannot be silently dropped
   // from the explicitly chosen batch or used as an implied approval.
   if(!current.sourceProposal.candidates.length)fail('Slide '+number+': no changed values. Choose two or three targets with explicit changes.');
   const frameEvidence={identity:structuredClone(frame.identity),geometry:structuredClone(frame.geometry),placement:structuredClone(frame.placement),frameName:frame.frameName,chartTitle:frame.chartTitle};
   entries.push({target,plan,current,frameEvidence,sourceMapping:Workbook.mappingEvidence(table,current.sourceProposal.mapping,'strict-plain-number')});
   for(const cell of current.sourceProposal.candidates)candidates.push({...structuredClone(cell),id:'slide-'+number+':'+cell.id,slideNumber:number,worksheet:selection.name});
  }
  const proposal=freeze({kind:'nativeXlsxBatch',originalSHA256:targets[0].identity.sha256,sourceSHA256:inspected.sourceSHA256,
   targets:entries.map(({target,current,frameEvidence,sourceMapping})=>({identity:target.identity,frameEvidence,mapping:current.sourceProposal.mapping,sourceMapping,selection:current.selection,matched:current.sourceProposal.summary.matched,changed:current.sourceProposal.summary.changed,unchanged:current.sourceProposal.summary.unchanged,planSHA256:current.sourceProposal.planSHA256,selectedTextSHA256:current.sourceProposal.sourceSHA256})),
   candidates,warnings:['Explicit unit and period declarations are user-confirmed, not independently verified.','Every changed cell on every chosen slide requires explicit approval. Original slide footnotes, source text and unrelated content remain unchanged.']});
  return {original,source,entries,proposal};
 }
 async function preview(pptx,xlsx,targets){return (await prepare(pptx,xlsx,targets)).proposal}
 async function buildStage(current,reviewed,selectedIds){
  if(!eq(current.proposal,reviewed))fail('Original, source worksheet, mapping or proposal changed; preview and review again.');
  const wanted=current.proposal.candidates.map(c=>c.id),chosen=selectedIds;
  Workbook.validateApprovalIds(chosen,wanted,{requireAll:true,message:'Explicitly approve every proposed cell on every chosen slide; no partial batch can be staged.'});
  const drafts=[];
  for(const {target,plan,current:sheetProposal} of current.entries){
   const number=target.identity.slideNumber,prefix='slide-'+number+':';
   const local=chosen.filter(id=>id.startsWith(prefix)).map(id=>id.slice(prefix.length));
   // The existing workbook verifier freshly checks raw lexical cells,
   // category mapping, exact source identity and all selected row IDs.
   drafts.push(await Workbook.stageSelection(plan,current.source,target.selection,target.mapping,sheetProposal,local));
  }
  return freeze({kind:'nativeXlsxBatchReview',originalSHA256:current.proposal.originalSHA256,sourceSHA256:current.proposal.sourceSHA256,reviewedProposalSHA256:await Workbook.reviewFingerprint(current.proposal),
   selectedIds:wanted,drafts});
 }
 async function stageSelection(pptx,xlsx,targets,proposal,selectedIds){
  const reviewed=structuredClone(proposal),chosen=Workbook.validateApprovalIds(selectedIds,null,{message:'Explicitly approve every proposed cell on every chosen slide; no partial batch can be staged.'}),current=await prepare(pptx,xlsx,targets);
  return buildStage(current,reviewed,chosen);
 }
 async function reviseBatch(pptx,xlsx,targets,proposal,staged,{approveBatch=false,JSZip=globalThis.JSZip}={}){
  if(approveBatch!==true)fail('Explicitly approve the complete current batch before downloading a revised copy.');
  Workbook.validateApprovalIds(staged?.selectedIds,null,{message:'Explicitly approve every proposed cell on every chosen slide; no partial batch can be staged.'});
  const reviewed=structuredClone(proposal),approved=structuredClone(staged),current=await prepare(pptx,xlsx,targets);
  const fresh=await buildStage(current,reviewed,approved?.selectedIds);
  if(!eq(approved,fresh))fail('Final batch review changed; stage and approve again.');
  // Existing native engine dry-runs every target and verifies the exact
  // changed part union and every untouched part before returning one Blob.
  return Batch.reviseBatch(current.original,fresh.drafts,{JSZip});
 }
 const api=Object.freeze({preview,stageSelection,reviseBatch});if(common)module.exports=api;else root.PptxNativeXlsxBatch=api;
})(globalThis);
