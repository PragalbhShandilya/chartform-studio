// Separate bounded larger-report prototype: 4–5 independently verified
// visible ordinary native chart slides, one General-only XLSX series each.
// No UI, links, file writes, storage or provider requests.
(function(root){
 'use strict';
 const common=typeof module!=='undefined'&&module.exports;
 const Revision=common?require('./pptx-revise.js'):root.PptxRevision;
 const Import=common?require('./pptx-import.js'):root.PptxImport;
 const Workbook=common?require('./pptx-native-workbook.js'):root.PptxNativeWorkbook;
 const MiB=1024*1024,limit=24*MiB,maxOriginal=8*MiB,maxTargets=5,maxRows=200,maxTotalRows=1000,maxMs=60000;
 const pptxType='application/vnd.openxmlformats-officedocument.presentationml.presentation',xlsxType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
 const fail=message=>{throw Error(message)};
 const equalBytes=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
 const deadline=()=>{const start=performance.now();return ()=>{if(performance.now()-start>maxMs)fail('Larger report exceeded the bounded operation time; select a smaller report.')}};
 const archive=async file=>{const zip=Import.archive(new Uint8Array(await file.arrayBuffer()),limit),names=[...zip.entries.keys()];if(new Set(names.map(n=>n.toLowerCase())).size!==names.length||[...zip.entries.values()].reduce((n,e)=>n+e.size,0)>limit)fail('Ambiguous or oversized larger report package.');return zip};
 const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
 const proposalDigest=async proposal=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(canonical(proposal)))))].map(n=>n.toString(16).padStart(2,'0')).join('');
 const comparable=plan=>{const {identity,coverage,...data}=plan,{sha256,...target}=identity;return {target,data}};
 const asFile=blob=>new File([blob],'original.pptx',{type:pptxType});
 // Reject references from outside the selections too. The strict single
 // revision independently rechecks exclusivity against the immutable original.
 // Validate every relationship record, even on an unselected part, before
 // reasoning about exclusive ownership: malformed XML is not proof of absence.
 const relNS='http://schemas.openxmlformats.org/package/2006/relationships',xmlnsNS='http://www.w3.org/2000/xmlns/';
 const attrsOf=node=>Array.from(node.attributes||[]).filter(attr=>attr.namespaceURI!==xmlnsNS);
 const relationshipFields=new Set(['Id','Type','Target','TargetMode']);
 function checkedRelationship(node,ids){
  if(node.localName!=='Relationship'||node.namespaceURI!==relNS||node.children.length||node.textContent.trim())fail('Malformed or unknown package relationship child.');
  const attrs=attrsOf(node),fields=new Map();
  for(const attr of attrs){if(attr.namespaceURI!=null||!relationshipFields.has(attr.localName)||fields.has(attr.localName))fail('Unknown or ambiguous package relationship attribute.');fields.set(attr.localName,attr.value)}
  const id=fields.get('Id'),type=fields.get('Type'),target=fields.get('Target'),mode=fields.get('TargetMode');
  if(typeof id!=='string'||!/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(id)||ids.has(id.toLowerCase()))fail('Invalid or duplicate package relationship ID.');ids.add(id.toLowerCase());
  if(typeof type!=='string'||!/^[A-Za-z][A-Za-z0-9+.-]*:[^\s\p{Cc}\p{Cf}]+$/u.test(type)||typeof target!=='string'||!target||target.trim()!==target||/[\p{Cc}\p{Cf}]/u.test(target)||mode!==undefined&&!['Internal','External'].includes(mode))fail('Invalid package relationship type, target or TargetMode.');
  return {target,mode};
 }
 async function verifyOwners(zip,targets,check){
  const owners=new Map(targets.flatMap(t=>[[t.identity.chartPart.toLowerCase(),{part:t.identity.chartPart,expected:t.identity.slidePart,seen:[]}],[t.identity.workbookPart.toLowerCase(),{part:t.identity.workbookPart,expected:t.identity.chartPart,seen:[]}]]));
  for(const path of zip.entries.keys())if(/\.rels$/i.test(path)){
   if(path!=='_rels/.rels'&&!/(?:^|\/)_rels\/[^/]+\.rels$/.test(path))fail('Ambiguous package relationship part.');
   check();const base=path==='_rels/.rels'?'':path.replace(/(^|\/)_rels\//,'$1').replace(/\.rels$/,'');if(base&&!zip.entries.has(base))fail('Relationship source part is missing.');
   const doc=await zip.xml(path),ids=new Set();if(doc.localName!=='Relationships'||doc.namespaceURI!==relNS||attrsOf(doc).length||doc.textContent.trim())fail('Ambiguous package relationship XML.');
   for(const node of Array.from(doc.children||[])){
    const {target,mode}=checkedRelationship(node,ids);if(mode==='External')continue;
    const part=Import.safePart(base,target),entry=owners.get(part.toLowerCase());if(entry){if(part!==entry.part)fail('Case-ambiguous shared package reference.');entry.seen.push(base)}
    if(!zip.entries.has(part))fail('Internal package relationship target is missing.');
   }
  }
  for(const x of owners.values())if(x.seen.length!==1||x.seen[0]!==x.expected)fail('Native chart or workbook part has shared or ambiguous package ownership.');
 }
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const same=(a,b)=>a&&b&&Object.keys(a).length===Object.keys(b).length&&Object.keys(b).every(k=>Object.hasOwn(a,k)&&a[k]===b[k]);
 const freeze=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value)}return value};
 const exactKeys=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
 const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
 const plainPart=v=>typeof v==='string'&&v.length>0;
 const pNS='http://schemas.openxmlformats.org/presentationml/2006/main';
 // The shared strict guard owns OOXML visibility semantics. Additionally hold
 // malformed case-only aliases rather than interpreting them as the default.
 const noVisibilityAlias=(node,key)=>!Array.from(node?.attributes||[]).some(a=>a.localName.toLowerCase()===key&&a.localName!==key);
 function exactChild(node,name){const list=Array.from(node?.children||[]).filter(n=>n.localName===name);if(list.length!==1||list[0].namespaceURI!==pNS)fail('Native chart frame structure is ambiguous.');return list[0]}
 function visibleFrame(slide,identity,frame){
  if(slide.namespaceURI!==pNS||!Import.slideVisible(slide)||!noVisibilityAlias(slide,'show')||slide.getElementsByTagNameNS('*','chart').length!==1)fail('Slide '+identity.slideNumber+': hidden or ambiguous chart slides cannot be selected.');
  const tree=exactChild(exactChild(slide,'cSld'),'spTree'),matches=Array.from(tree.children).filter(n=>n.localName==='graphicFrame'&&n.getElementsByTagNameNS('*','chart').length===1);
  if(matches.length!==1||matches[0].namespaceURI!==pNS)fail('Native chart frame must be one top-level visible object.');
  const props=exactChild(exactChild(matches[0],'nvGraphicFramePr'),'cNvPr');
  const rootProps=exactChild(exactChild(tree,'nvGrpSpPr'),'cNvPr');
  if(props.getAttribute('id')!==identity.frameId||!Import.objectVisible(matches[0])||!noVisibilityAlias(props,'hidden')||!noVisibilityAlias(rootProps,'hidden'))fail('Native chart frame is hidden or has ambiguous visibility.');
  if(!frame.geometry||!frame.placement)fail('Native chart frame placement is not independently verified.');
  return {identity:structuredClone(frame.identity),geometry:structuredClone(frame.geometry),placement:structuredClone(frame.placement),frameName:frame.frameName,chartTitle:frame.chartTitle};
 }

 // Read the raw supplied bytes under the existing size/type cap. All work
 // uses immutable snapshots; final return separately rechecks current inputs.
 async function readRaw(file,extension,max){
  if(!file||typeof file.name!=='string'||!file.name.toLowerCase().endsWith(extension)||!Number.isSafeInteger(file.size)||file.size<=0||file.size>max||typeof file.arrayBuffer!=='function')fail('Choose a valid '+extension.toUpperCase()+' within its size limit.');
  const bytes=await file.arrayBuffer();
  if(!(bytes instanceof ArrayBuffer)||bytes.byteLength!==file.size||bytes.byteLength>max)fail('File size changed while reading; select the original files again.');
  return bytes;
 }
 // Fixed internal names avoid retaining user filenames in returned data.
 async function capture(file,extension,max,type){const bytes=await readRaw(file,extension,max);return new File([bytes],extension==='.pptx'?'original.pptx':'source.xlsx',{type})}
 const rawDigest=async bytes=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
 async function verifySuppliedCurrent(pptx,xlsx,review,check){
  check();const [originalSHA,sourceSHA]=await Promise.all([readRaw(pptx,'.pptx',maxOriginal).then(rawDigest),readRaw(xlsx,'.xlsx',2*MiB).then(rawDigest)]);check();
  if(originalSHA!==review.originalSHA256||sourceSHA!==review.sourceSHA256)fail('Original or source supplied bytes changed during final verification; select, preview and approve again.');
 }
 function validateTargets(input){
  if(!Array.isArray(input)||input.length<4||input.length>maxTargets)fail('Choose four or five distinct native chart slide targets.');
  const targets=structuredClone(input),slides=new Set(),parts=new Set(),originals=new Set(),sources=new Set();
  for(const t of targets){
   const identity=t?.identity,n=identity?.slideNumber;
   if(!exactKeys(t,['identity','selection','mapping','declarationsConfirmed'])||!exactKeys(identity,['sha256','slideNumber','slidePart','frameId','chartPart','workbookPart'])||!sha(identity.sha256)||!Number.isInteger(n)||n<1||n>30||!plainPart(identity.frameId))fail('Choose an independently verified ordinary chart identity for every slide.');
   if(t.declarationsConfirmed!==true)fail('Explicitly confirm each target’s current unit and period declarations.');
   if(slides.has(n))fail('Choose distinct slides.');slides.add(n);originals.add(identity.sha256);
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
 async function prepare(pptx,xlsx,input,check,allowUnchanged=false){
  if(!Revision||!Import||!Workbook||typeof Import.objectVisible!=='function'||typeof Import.slideVisible!=='function')fail('Local native refresh engines and strict visibility guards are unavailable.');
  const targets=validateTargets(input);
  const [original,source]=await Promise.all([capture(pptx,'.pptx',maxOriginal,pptxType),capture(xlsx,'.xlsx',2*MiB,xlsxType)]);
  check();const zip=await archive(original);await verifyOwners(zip,targets,check);
  const inspected=await Workbook.inspect(source);
  if(inspected.sourceSHA256!==targets[0].selection.sourceSHA256)fail('Source XLSX bytes changed; inspect, choose and preview again.');
  const entries=[],candidates=[],unchangedTargets=[];let totalRows=0;
  for(const target of targets){
   const {identity,selection,mapping}=target,number=identity.slideNumber;
   // Bind the exact current package, frame, chart and embedded workbook
   // identity rather than trusting a slide number or an earlier preview.
   check();const plan=await Revision.preview(original,number);
   if(!same(identity,plan.identity)||plan.valueConstraint)fail('Slide '+number+': original identity changed or target is outside the ordinary chart scope.');
   const catalog=await Revision.listChartFrames(original,number),frame=catalog.frames[0];
   if(catalog.frames.length!==1||!frame.supported||!frame.identity)fail('Slide '+number+': choose one independently verified native chart.');
   const {chartRelId,...frameIdentity}=frame.identity;
   if(!same(frameIdentity,identity))fail('Slide '+number+': chart frame identity is ambiguous.');
   // Match the original native batch engine's visible-only scope.
   const slide=await zip.xml(identity.slidePart),frameEvidence=visibleFrame(slide,identity,frame);
   check();const table=await Workbook.readSelectedGeneral(source,selection);
   if(table.rows.length>maxRows||(totalRows+=table.rows.length)>maxTotalRows)fail('Larger report limit is 200 matched rows per target and 1,000 total.');
   const current=await Workbook.preview(plan,source,selection,mapping);
   if(current.sourceSHA256!==inspected.sourceSHA256||!eq(current.selection,selection))fail('Slide '+number+': worksheet identity changed; preview again.');
   // A no-op target needs no revised copy; it cannot be silently dropped
   // from the explicitly chosen batch or used as an implied approval.
   if(!current.sourceProposal.candidates.length&&!allowUnchanged)fail('Slide '+number+': no changed values. Every selected target needs explicit changes.');
   const bound=current.sourceProposal.mapping,key=table.headers.indexOf(bound.sourceKey),metric=table.headers.indexOf(bound.sourceMetric);
   if(key<0||metric<0||key===metric||table.types.some(row=>row[key]!=='text'||row[metric]!=='numeric')||!eq(table.selection,current.selection))fail('Verified worksheet mapping differs from the reviewed columns.');
   const sourceMapping={category:{label:bound.sourceKey,columnIndex:key+1,type:'text'},metric:{label:bound.sourceMetric,columnIndex:metric+1,type:'numeric',numberFormat:'General'}};
   let unchangedProof=null;
   if(!current.sourceProposal.candidates.length){
    const summary=current.sourceProposal.summary;
    if(!allowUnchanged||summary.matched<1||summary.changed!==0||summary.unchanged!==summary.matched||typeof Revision.verifyUnchangedSeries!=='function')fail('Unchanged target coverage cannot be verified completely.');
    check();unchangedProof=await Revision.verifyUnchangedSeries(original,identity,{seriesId:bound.seriesId,seriesName:bound.seriesName,formula:bound.formula});
    if(!eq(unchangedProof.identity,identity)||unchangedProof.verifiedRows!==summary.matched)fail('Unchanged target physical coverage differs from matched source rows.');
    unchangedTargets.push({id:'unchanged-slide-'+number,checked:false,slideNumber:number,matched:summary.matched,proof:unchangedProof});
   }
   entries.push({target,plan,current,frameEvidence,sourceMapping,unchangedProof});
   for(const cell of current.sourceProposal.candidates)candidates.push({...structuredClone(cell),id:'slide-'+number+':'+cell.id,slideNumber:number,worksheet:selection.name});
  }
  if(allowUnchanged&&!candidates.length)fail('Every selected target already matches the current source. No changed copy is needed.');
  const proposal=freeze({kind:allowUnchanged?'nativeLargeGeneralXlsxBatchWithCoverage':'nativeLargeGeneralXlsxBatch',originalSHA256:targets[0].identity.sha256,sourceSHA256:inspected.sourceSHA256,
   targets:entries.map(({target,current,frameEvidence,sourceMapping})=>({identity:target.identity,frame:frameEvidence,mapping:current.sourceProposal.mapping,declarationsConfirmed:target.declarationsConfirmed,sourceMapping,selection:current.selection,matched:current.sourceProposal.summary.matched,changed:current.sourceProposal.summary.changed,unchanged:current.sourceProposal.summary.unchanged,planSHA256:current.sourceProposal.planSHA256,selectedTextSHA256:current.sourceProposal.sourceSHA256})),
   candidates,...(allowUnchanged?{unchangedTargets}:{}),warnings:['Explicit unit and period declarations are user-confirmed, not independently verified.','Every changed cell on every chosen slide requires explicit approval. Original slide footnotes, source text and unrelated content remain unchanged.',...(allowUnchanged?['Every genuinely unchanged target must be explicitly acknowledged separately. No selected target is omitted.']:[])]});
  check();return {original,source,zip,entries,proposal};
 }
 async function preview(pptx,xlsx,targets){return (await prepare(pptx,xlsx,targets,deadline())).proposal}
 async function buildStage(current,reviewed,selectedIds,check,allowUnchanged=false,coverageIds=[]){
  if(!eq(current.proposal,reviewed))fail('Original, source worksheet, mapping or proposal changed; preview and review again.');
  const wanted=current.proposal.candidates.map(c=>c.id),wantedSet=new Set(wanted),chosen=selectedIds;
  if(!Array.isArray(chosen)||chosen.length!==wanted.length||new Set(chosen).size!==chosen.length||Array.from(chosen).some(id=>!wantedSet.has(id)))fail('Explicitly approve every proposed cell on every chosen slide; no partial batch can be staged.');
  const coverageWanted=allowUnchanged?current.proposal.unchangedTargets.map(c=>c.id):[];
  if(allowUnchanged){Workbook.validateApprovalIds(chosen,wanted,{requireAll:true,message:'Explicitly approve every changed cell.'});validateCoverageIds(coverageIds,coverageWanted)}
  const drafts=[];
  for(const {target,plan,current:sheetProposal,unchangedProof} of current.entries){
   const number=target.identity.slideNumber,prefix='slide-'+number+':';
   const local=chosen.filter(id=>id.startsWith(prefix)).map(id=>id.slice(prefix.length));
   // The existing workbook verifier freshly checks raw lexical cells,
   // category mapping, exact source identity and all selected row IDs.
   check();
   if(allowUnchanged&&unchangedProof){if(local.length)fail('Unchanged coverage cannot contain value edits.');drafts.push({kind:'unchanged',identity:target.identity,proof:unchangedProof});continue}
   const draft=await Workbook.stageSelection(plan,current.source,target.selection,target.mapping,sheetProposal,local);
   drafts.push(allowUnchanged?{kind:'changed',draft}:draft);
  }
  const reviewedProposalSHA256=await proposalDigest(current.proposal);check();return freeze({kind:allowUnchanged?'nativeLargeGeneralXlsxBatchWithCoverageReview':'nativeLargeGeneralXlsxBatchReview',originalSHA256:current.proposal.originalSHA256,sourceSHA256:current.proposal.sourceSHA256,reviewedProposalSHA256,
   selectedIds:wanted,...(allowUnchanged?{coverageIds:coverageWanted}:{}),drafts});
 }
 async function stageSelection(pptx,xlsx,targets,proposal,selectedIds){
  const check=deadline(),reviewed=structuredClone(proposal),chosen=structuredClone(selectedIds),current=await prepare(pptx,xlsx,targets,check);
  return buildStage(current,reviewed,chosen,check);
 }
 function validateCoverageIds(ids,wanted=null){
  if(Array.isArray(ids)&&ids.length===0&&Reflect.ownKeys(ids).length===1&&(wanted===null||wanted.length===0))return [];
  return Workbook.validateApprovalIds(ids,wanted,{requireAll:wanted!==null,message:'Explicitly acknowledge every unchanged target; no omissions or extras.'});
 }
 async function previewWithCoverage(pptx,xlsx,targets){return (await prepare(pptx,xlsx,targets,deadline(),true)).proposal}
 async function stageWithCoverage(pptx,xlsx,targets,proposal,selectedIds,coverageIds){
  const chosen=Workbook.validateApprovalIds(selectedIds),coverage=validateCoverageIds(coverageIds),check=deadline(),reviewed=structuredClone(proposal),current=await prepare(pptx,xlsx,targets,check,true);
  return buildStage(current,reviewed,chosen,check,true,coverage);
 }
 async function reviseBatchMode(pptx,xlsx,targets,proposal,staged,{approveBatch=false,JSZip=globalThis.JSZip}={},allowUnchanged=false){
  if(approveBatch!==true)fail('Explicitly approve the complete current batch before downloading a revised copy.');
  if(allowUnchanged){Workbook.validateApprovalIds(staged?.selectedIds);validateCoverageIds(staged?.coverageIds)}
  const check=deadline(),reviewed=structuredClone(proposal),approved=structuredClone(staged),current=await prepare(pptx,xlsx,targets,check,allowUnchanged);
  const fresh=await buildStage(current,reviewed,approved?.selectedIds,check,allowUnchanged,allowUnchanged?approved.coverageIds:[]);
  if(!eq(approved,fresh))fail('Final batch review changed; stage and approve again.');
  if(!JSZip||typeof JSZip.loadAsync!=='function')fail('Local JSZip library is required');
  // Independently perform each full existing verified revision against the
  // same exact original. Keep only the two verified changed part bytes.
  // No complete intermediate copy is returned or retained across targets.
  const retained=new Map(),plans=[],reports=[];
  for(const [i,{target,plan,unchangedProof}] of current.entries.entries()){
   check();const id=target.identity;
   if(allowUnchanged&&unchangedProof){
    if(fresh.drafts[i].kind!=='unchanged'||!eq(fresh.drafts[i].proof,unchangedProof))fail('Unchanged target coverage changed.');
    plans.push({slideNumber:id.slideNumber,expected:comparable(plan),unchangedProof});
    reports.push({slideNumber:id.slideNumber,changedParts:[],changedWorkbookParts:[],unchangedCoverage:unchangedProof});continue;
   }
   const draft=allowUnchanged?fresh.drafts[i].draft:fresh.drafts[i],parts=[id.chartPart,id.workbookPart],one=await Revision.revise(current.original,draft,{JSZip});
   if(!eq(one.changedParts,parts))fail('Unexpected independent revision part scope.');
   const file=asFile(one.file),zip=await archive(file),after=await Revision.preview(file,id.slideNumber),expected=structuredClone(plan.series),series=expected.find(s=>s.id===draft.change.seriesId);
   for(const edit of draft.change.edits)series.values[edit.rowIndex]=edit.value;
   if(!eq(after.series,expected)||after.identity.sha256!==one.sha256||!same({...id,sha256:one.sha256},after.identity))fail('Independent target revision differs from verified values or identity.');
   for(const part of parts){if(retained.has(part))fail('Overlapping changed part');const value=await zip.part(part,limit),old=await current.zip.part(part,limit);if(equalBytes(old,value))fail('Approved part must change');retained.set(part,value)}
   plans.push({slideNumber:id.slideNumber,expected:comparable(after)});
   reports.push({slideNumber:id.slideNumber,changedParts:parts,changedWorkbookParts:one.changedWorkbookParts.slice(),verifiedUnchangedWorkbookParts:one.verifiedUnchangedWorkbookParts});
  }
  // Compose the independently verified, globally disjoint byte replacements
  // once, without a chain of intermediate ZIPs or rebinding unchecked drafts.
  check();const writable=await JSZip.loadAsync(await current.original.arrayBuffer());
  for(const [part,bytes] of retained){if(!writable.file(part))fail('Verified package part disappeared');writable.file(part,bytes,{createFolders:false})}
  const finalBytes=await writable.generateAsync({type:'uint8array',compression:'DEFLATE'});if(finalBytes.byteLength>maxOriginal)fail('Revised report exceeds the compressed size limit.');
  check();const finalFile=asFile(finalBytes),finalZip=await archive(finalFile),names=[...current.zip.entries.keys()].sort();
  if(!eq(names,[...finalZip.entries.keys()].sort())||retained.size!==plans.filter(p=>!p.unchangedProof).length*2)fail('Final package part list or change union differs');
  let unchanged=0;
  for(const name of names){check();const [before,after]=await Promise.all([current.zip.part(name,limit),finalZip.part(name,limit)]);
   if(retained.has(name)){if(equalBytes(before,after)||!equalBytes(retained.get(name),after))fail('Approved part differs from independently verified bytes: '+name)}
   else{if(!equalBytes(before,after))fail('Unrelated package part changed: '+name);unchanged++}
  }
  const finalSHA=await rawDigest(finalBytes);
  for(const item of plans){check();const after=await Revision.preview(finalFile,item.slideNumber);if(after.identity.sha256!==finalSHA||!eq(comparable(after),item.expected))fail('Final target does not match independently verified revision');
   if(item.unchangedProof){const proof=await Revision.verifyUnchangedSeries(finalFile,after.identity,item.unchangedProof.series),{identity,...expected}=item.unchangedProof,{identity:newIdentity,...checked}=proof;if(!same({...identity,sha256:finalSHA},newIdentity)||!eq(expected,checked))fail('Final unchanged physical coverage changed.')}
  }
  await verifySuppliedCurrent(pptx,xlsx,current.proposal,check);check();return {file:new Blob([finalBytes],{type:pptxType}),sha256:finalSHA,changedParts:[...retained.keys()],verifiedUnchangedParts:unchanged,reports};
 }
 const reviseBatch=(pptx,xlsx,targets,proposal,staged,options)=>reviseBatchMode(pptx,xlsx,targets,proposal,staged,options);
 const reviseWithCoverage=(pptx,xlsx,targets,proposal,staged,options)=>reviseBatchMode(pptx,xlsx,targets,proposal,staged,options,true);
 const withUnchanged=Object.freeze({preview:previewWithCoverage,stageSelection:stageWithCoverage,reviseBatch:reviseWithCoverage});
 const api=Object.freeze({preview,stageSelection,reviseBatch,withUnchanged});if(common)module.exports=api;else root.PptxNativeLargeXlsxBatch=api;
})(globalThis);
