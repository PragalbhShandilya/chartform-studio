// Local copy-only batch composer; reuse the single-slide verifier for every edit.
// Exactly two or three independent visible single-chart slides, no general deck edits.
(function(root){
 'use strict';
 const common=typeof module!=='undefined'&&module.exports;
 const Revision=common?require('./pptx-revise.js'):root.PptxRevision;
 const Import=common?require('./pptx-import.js'):root.PptxImport;
 const MiB=1024*1024,limit=48*MiB,type='application/vnd.openxmlformats-officedocument.presentationml.presentation';
 const fail=message=>{throw Error(message)};
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const same=(a,b)=>a&&b&&Object.keys(a).length===Object.keys(b).length&&Object.keys(b).every(k=>a[k]===b[k]);
 const equalBytes=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
 const asFile=(blob,name)=>new File([blob],name,{type});
 const archive=async file=>{const zip=Import.archive(new Uint8Array(await file.arrayBuffer()),limit),names=[...zip.entries.keys()];if(new Set(names.map(n=>n.toLowerCase())).size!==names.length||[...zip.entries.values()].reduce((n,e)=>n+e.size,0)>limit)fail('Ambiguous or oversized revision package');return zip};
 const comparable=plan=>{const {identity,coverage,...data}=plan;const {sha256,...target}=identity;return {target,data}};
 function changedParts(plan,change){return change.kind==='title'?[plan.title.kind==='slide'?plan.identity.slidePart:plan.identity.chartPart]:[plan.identity.chartPart,plan.identity.workbookPart]}
 async function verifyTarget(file,zip,draft){
  const {identity,change}=draft;
  if(!identity||Object.hasOwn(identity,'chartRelId')||identity.kind||!['title','seriesValues'].includes(change?.kind))fail('Choose one ordinary single-chart slide revision per target');
  const plan=await Revision.preview(file,identity.slideNumber);
  if(!same(identity,plan.identity))fail('Original presentation or target identity changed');
  const catalog=await Revision.listChartFrames(file,identity.slideNumber),frame=catalog.frames[0];
  if(catalog.frames.length!==1||!frame.supported||!frame.identity)fail('Target must contain one independently verified native chart');
  const {chartRelId,...frameIdentity}=frame.identity;
  if(!same(frameIdentity,identity))fail('Native chart identity is ambiguous');
  const slide=await zip.xml(identity.slidePart),show=slide.getAttribute('show');
  if(slide.namespaceURI!=='http://schemas.openxmlformats.org/presentationml/2006/main'||show!==null&&!['1','true'].includes(show)||slide.getElementsByTagNameNS('*','chart').length!==1)fail('Hidden or ambiguous chart slides cannot be selected');
  if(change.kind==='title'&&!plan.title.supported)fail('Selected title not supported');
  if(change.kind==='seriesValues'){
   const series=plan.series.filter(s=>s.id===change.seriesId&&s.name===change.seriesName&&s.formula===change.formula);
   if(series.length!==1||!Array.isArray(change.edits)||change.edits.some(e=>!e||series[0].sourceErrors[e.rowIndex]!==null))fail('Selected numeric source cells are not verified exactly');
  }
  return plan;
 }
 async function reviseBatch(file,proposals,{JSZip=globalThis.JSZip}={}){
  if(!file||typeof file.name!=='string'||!/\.pptx$/i.test(file.name)||file.size>25*MiB||!Array.isArray(proposals)||proposals.length<2||proposals.length>3)fail('Choose a PPTX and two or three distinct native chart slide revisions');
  if(!JSZip||typeof JSZip.loadAsync!=='function')fail('Local JSZip library is required');
  // Freeze caller intent at the start; a mutable draft cannot change mid-review.
  const drafts=structuredClone(proposals);
  if(drafts.some(d=>!d?.identity||!Number.isInteger(d.identity.slideNumber))||new Set(drafts.map(d=>d.identity.slideNumber)).size!==drafts.length)fail('Batch targets must name distinct slides');
  if(new Set(drafts.map(d=>d.identity.sha256)).size!==1)fail('All batch targets must share the same original package identity');
  const original=asFile(await file.arrayBuffer(),file.name),originalZip=await archive(original),plans=[],owned=new Set(),union=new Set();
  for(const draft of drafts){
   const plan=await verifyTarget(original,originalZip,draft),ids=plan.identity;
   for(const part of [ids.slidePart,ids.chartPart,ids.workbookPart]){if(owned.has(part))fail('Shared or overlapping target package parts');owned.add(part)}
   const changed=changedParts(plan,draft.change);
   for(const part of changed){if(union.has(part))fail('Overlapping changed package parts');union.add(part)}
   plans.push({draft,plan,changed});
  }
  // Dry-run every draft against the original, including raw workbook precision,
  // protected package, old-value guards, title XML and native appearance checks.
  // No dry-run output is exposed, even if later draft fails.
  for(const item of plans){
   const check=await Revision.revise(original,item.draft,{JSZip});
   if(!eq(check.changedParts,item.changed))fail('Unexpected preflight change scope');
   const after=await Revision.preview(asFile(check.file,file.name),item.plan.identity.slideNumber);
   if(item.draft.change.kind==="title"&&!same(after.title,{...item.plan.title,text:item.draft.change.value}))fail("Revised title is ambiguous or no longer matches the original target");
   if(item.draft.change.kind==="seriesValues"){const selected=after.series.find(s=>s.id===item.draft.change.seriesId);if(!selected||item.draft.change.edits.some(e=>selected.values[e.rowIndex]!==e.value||selected.sourceErrors[e.rowIndex]!==null))fail("Revised workbook values are not verified exactly")}
   item.expectedAfter=comparable(after);
  }
  let current=original,lastSha=drafts[0].identity.sha256;
  const retained=new Map(),reports=[];
  for(const item of plans){
   const identity={...item.plan.identity,sha256:lastSha};
   const fresh=await verifyTarget(current,await archive(current),{identity,change:item.draft.change});
   if(!eq(comparable(fresh),comparable(item.plan)))fail('Target content changed after an earlier draft');
   const result=await Revision.revise(current,{identity:fresh.identity,change:item.draft.change},{JSZip});
   if(!eq(result.changedParts,item.changed))fail('Unexpected batch change scope');
   current=asFile(result.file,file.name);lastSha=result.sha256;
   const nextZip=await archive(current);
   for(const [name,bytes] of retained)if(!equalBytes(bytes,await nextZip.part(name,limit)))fail('Earlier approved change was altered: '+name);
   for(const part of result.changedParts)retained.set(part,await nextZip.part(part,limit));
   const after=await Revision.preview(current,identity.slideNumber);
   if(!eq(comparable(after),item.expectedAfter))fail('Native revision result differs from original preflight');
   reports.push({slideNumber:identity.slideNumber,changedParts:result.changedParts.slice(),changedWorkbookParts:result.changedWorkbookParts.slice(),verifiedUnchangedWorkbookParts:result.verifiedUnchangedWorkbookParts});
  }
  const finalZip=await archive(current),names=[...originalZip.entries.keys()].sort();
  if(!eq(names,[...finalZip.entries.keys()].sort())||retained.size!==union.size)fail('Batch package part list or change union changed unexpectedly');
  let unchanged=0;
  for(const name of names){
   const [before,after]=await Promise.all([originalZip.part(name,limit),finalZip.part(name,limit)]);
   if(union.has(name)){if(equalBytes(before,after)||!equalBytes(retained.get(name),after))fail('Approved part did not change as verified: '+name)}
   else{if(!equalBytes(before,after))fail('Unrelated package part changed: '+name);unchanged++}
  }
  for(const item of plans){
   const after=await Revision.preview(current,item.plan.identity.slideNumber);
   if(!eq(comparable(after),item.expectedAfter)||after.identity.sha256!==lastSha)fail('Final target identity or values differ from verified revision');
  }
  return {file:new Blob([current],{type}),sha256:lastSha,changedParts:[...union],verifiedUnchangedParts:unchanged,reports};
 }
 const api=Object.freeze({reviseBatch});if(common)module.exports=api;else root.PptxNativeBatch=api;
})(globalThis);
