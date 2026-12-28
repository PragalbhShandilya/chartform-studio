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
 async function verifyOwners(zip,targets,check){
  const owners=new Map(targets.flatMap(t=>[[t.identity.chartPart.toLowerCase(),{part:t.identity.chartPart,expected:t.identity.slidePart,seen:[]}],[t.identity.workbookPart.toLowerCase(),{part:t.identity.workbookPart,expected:t.identity.chartPart,seen:[]}]]));
  for(const path of zip.entries.keys())if(/\.rels$/i.test(path)){
   if(!/(?:^|\/)_rels\/[^/]*\.rels$/.test(path))fail('Ambiguous package relationship part.');
   check();const base=path==='_rels/.rels'?'':path.replace(/(^|\/)_rels\//,'$1').replace(/\.rels$/,'');const doc=await zip.xml(path);
   if(doc.localName!=='Relationships'||doc.namespaceURI!=='http://schemas.openxmlformats.org/package/2006/relationships')fail('Ambiguous package relationship XML.');
   for(const node of Array.from(doc.children||[]))if(node.localName==='Relationship'&&node.getAttribute('TargetMode')!=='External'){
    const part=Import.safePart(base,node.getAttribute('Target')),entry=owners.get(part.toLowerCase());if(entry){if(part!==entry.part)fail('Case-ambiguous shared package reference.');entry.seen.push(base)}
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
 function visibleBoolean(node,key,allowed){
  const attrs=Array.from(node?.attributes||[]).filter(a=>a.localName.toLowerCase()===key.toLowerCase());
  return attrs.length===0||attrs.length===1&&attrs[0].localName===key&&!attrs[0].namespaceURI&&allowed.includes(attrs[0].value);
 }
 function exactChild(node,name){const list=Array.from(node?.children||[]).filter(n=>n.localName===name);if(list.length!==1||list[0].namespaceURI!==pNS)fail('Native chart frame structure is ambiguous.');return list[0]}
 function visibleFrame(slide,identity,frame){
  if(slide.namespaceURI!==pNS||!visibleBoolean(slide,'show',['1','true'])||slide.getElementsByTagNameNS('*','chart').length!==1)fail('Slide '+identity.slideNumber+': hidden or ambiguous chart slides cannot be selected.');
  const tree=exactChild(exactChild(slide,'cSld'),'spTree'),matches=Array.from(tree.children).filter(n=>n.localName==='graphicFrame'&&n.getElementsByTagNameNS('*','chart').length===1);
  if(matches.length!==1||matches[0].namespaceURI!==pNS)fail('Native chart frame must be one top-level visible object.');
  const props=exactChild(exactChild(matches[0],'nvGraphicFramePr'),'cNvPr');
  if(props.getAttribute('id')!==identity.frameId||!visibleBoolean(props,'hidden',['0','false']))fail('Native chart frame is hidden or has ambiguous visibility.');
  if(!frame.geometry||!frame.placement)fail('Native chart frame placement is not independently verified.');
  return {identity:structuredClone(frame.identity),geometry:structuredClone(frame.geometry),placement:structuredClone(frame.placement),frameName:frame.frameName,chartTitle:frame.chartTitle};
 }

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
 async function prepare(pptx,xlsx,input,check){
  if(!Revision||!Import||!Workbook)fail('Local native refresh engines are unavailable.');
  const targets=validateTargets(input);
  const [original,source]=await Promise.all([capture(pptx,'.pptx',maxOriginal,pptxType),capture(xlsx,'.xlsx',2*MiB,xlsxType)]);
  check();const zip=await archive(original);await verifyOwners(zip,targets,check);
  const inspected=await Workbook.inspect(source);
  if(inspected.sourceSHA256!==targets[0].selection.sourceSHA256)fail('Source XLSX bytes changed; inspect, choose and preview again.');
  const entries=[],candidates=[];let totalRows=0;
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
   if(!current.sourceProposal.candidates.length)fail('Slide '+number+': no changed values. Every selected target needs explicit changes.');
   const bound=current.sourceProposal.mapping,key=table.headers.indexOf(bound.sourceKey),metric=table.headers.indexOf(bound.sourceMetric);
   if(key<0||metric<0||key===metric||table.types.some(row=>row[key]!=='text'||row[metric]!=='numeric')||!eq(table.selection,current.selection))fail('Verified worksheet mapping differs from the reviewed columns.');
   const sourceMapping={category:{label:bound.sourceKey,columnIndex:key+1,type:'text'},metric:{label:bound.sourceMetric,columnIndex:metric+1,type:'numeric',numberFormat:'General'}};
   entries.push({target,plan,current,frameEvidence,sourceMapping});
   for(const cell of current.sourceProposal.candidates)candidates.push({...structuredClone(cell),id:'slide-'+number+':'+cell.id,slideNumber:number,worksheet:selection.name});
  }
  const proposal=freeze({kind:'nativeLargeGeneralXlsxBatch',originalSHA256:targets[0].identity.sha256,sourceSHA256:inspected.sourceSHA256,
   targets:entries.map(({target,current,frameEvidence,sourceMapping})=>({identity:target.identity,frame:frameEvidence,mapping:current.sourceProposal.mapping,declarationsConfirmed:target.declarationsConfirmed,sourceMapping,selection:current.selection,matched:current.sourceProposal.summary.matched,changed:current.sourceProposal.summary.changed,unchanged:current.sourceProposal.summary.unchanged,planSHA256:current.sourceProposal.planSHA256,selectedTextSHA256:current.sourceProposal.sourceSHA256})),
   candidates,warnings:['Explicit unit and period declarations are user-confirmed, not independently verified.','Every changed cell on every chosen slide requires explicit approval. Original slide footnotes, source text and unrelated content remain unchanged.']});
  check();return {original,source,zip,entries,proposal};
 }
 async function preview(pptx,xlsx,targets){return (await prepare(pptx,xlsx,targets,deadline())).proposal}
 async function buildStage(current,reviewed,selectedIds,check){
  if(!eq(current.proposal,reviewed))fail('Original, source worksheet, mapping or proposal changed; preview and review again.');
  const wanted=current.proposal.candidates.map(c=>c.id),wantedSet=new Set(wanted),chosen=selectedIds;
  if(!Array.isArray(chosen)||chosen.length!==wanted.length||new Set(chosen).size!==chosen.length||chosen.some(id=>!wantedSet.has(id)))fail('Explicitly approve every proposed cell on every chosen slide; no partial batch can be staged.');
  const drafts=[];
  for(const {target,plan,current:sheetProposal} of current.entries){
   const number=target.identity.slideNumber,prefix='slide-'+number+':';
   const local=chosen.filter(id=>id.startsWith(prefix)).map(id=>id.slice(prefix.length));
   // The existing workbook verifier freshly checks raw lexical cells,
   // category mapping, exact source identity and all selected row IDs.
   check();drafts.push(await Workbook.stageSelection(plan,current.source,target.selection,target.mapping,sheetProposal,local));
  }
  const reviewedProposalSHA256=await proposalDigest(current.proposal);check();return freeze({kind:'nativeLargeGeneralXlsxBatchReview',originalSHA256:current.proposal.originalSHA256,sourceSHA256:current.proposal.sourceSHA256,reviewedProposalSHA256,
   selectedIds:wanted,drafts});
 }
 async function stageSelection(pptx,xlsx,targets,proposal,selectedIds){
  const check=deadline(),reviewed=structuredClone(proposal),chosen=structuredClone(selectedIds),current=await prepare(pptx,xlsx,targets,check);
  return buildStage(current,reviewed,chosen,check);
 }
 async function reviseBatch(pptx,xlsx,targets,proposal,staged,{approveBatch=false,JSZip=globalThis.JSZip}={}){
  if(approveBatch!==true)fail('Explicitly approve the complete current batch before downloading a revised copy.');
  const check=deadline(),reviewed=structuredClone(proposal),approved=structuredClone(staged),current=await prepare(pptx,xlsx,targets,check);
  const fresh=await buildStage(current,reviewed,approved?.selectedIds,check);
  if(!eq(approved,fresh))fail('Final batch review changed; stage and approve again.');
  if(!JSZip||typeof JSZip.loadAsync!=='function')fail('Local JSZip library is required');
  // Independently perform each full existing verified revision against the
  // same exact original. Keep only the two verified changed part bytes.
  // No complete intermediate copy is returned or retained across targets.
  const retained=new Map(),plans=[],reports=[];
  for(const [i,{target,plan}] of current.entries.entries()){
   check();const draft=fresh.drafts[i],id=target.identity,parts=[id.chartPart,id.workbookPart],one=await Revision.revise(current.original,draft,{JSZip});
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
  if(!eq(names,[...finalZip.entries.keys()].sort())||retained.size!==plans.length*2)fail('Final package part list or change union differs');
  let unchanged=0;
  for(const name of names){check();const [before,after]=await Promise.all([current.zip.part(name,limit),finalZip.part(name,limit)]);
   if(retained.has(name)){if(equalBytes(before,after)||!equalBytes(retained.get(name),after))fail('Approved part differs from independently verified bytes: '+name)}
   else{if(!equalBytes(before,after))fail('Unrelated package part changed: '+name);unchanged++}
  }
  const finalSHA=[...new Uint8Array(await crypto.subtle.digest('SHA-256',finalBytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
  for(const item of plans){check();const after=await Revision.preview(finalFile,item.slideNumber);if(after.identity.sha256!==finalSHA||!eq(comparable(after),item.expected))fail('Final target does not match independently verified revision');}
  check();return {file:new Blob([finalBytes],{type:pptxType}),sha256:finalSHA,changedParts:[...retained.keys()],verifiedUnchangedParts:unchanged,reports};
 }
 const api=Object.freeze({preview,stageSelection,reviseBatch});if(common)module.exports=api;else root.PptxNativeLargeXlsxBatch=api;
})(globalThis);
