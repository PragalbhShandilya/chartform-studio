// Optional local post-revision handoff. No receipt is generated without an
// explicit request and an actual successful copy. Never writes or downloads.
(function(root){
 'use strict';
 const common=typeof module!=='undefined'&&module.exports;
 const Revision=common?require('./pptx-revise.js'):root.PptxRevision;
 const Batch=common?require('./pptx-native-batch.js'):root.PptxNativeBatch;
 const Import=common?require('./pptx-import.js'):root.PptxImport;
 const MiB=1024*1024,limit=48*MiB,compressed=10*MiB,maxEdits=500,type='application/vnd.openxmlformats-officedocument.presentationml.presentation';
 const fail=m=>{throw Error(m)},eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),sameBytes=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
 const hex=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s),uint=n=>Number.isSafeInteger(n)&&n>=0;
 const freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x)}return x};
 // Receipt labels are exact approved text, not source-file metadata. Refuse
 // visibly unsafe/control/path/credential-like labels rather than redacting
 // approved data. Arbitrary confidential words cannot be automatically detected.
 const safeText=s=>typeof s==='string'&&s.length>0&&s.length<=250&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(s)&&!/(?:https?:\/\/|file:\/\/|(?:^|\s)(?:\/[A-Za-z0-9._~-]|[A-Za-z]:[\\/]|\\\\)|(?:^|\s)(?:sk-(?:proj-)?[A-Za-z0-9_-]{10,}|Bearer\s+[A-Za-z0-9._~-]+)|\b[^\s]+\.(?:pptx|xlsx|csv|json|docx)\b)/iu.test(s);
 const text=s=>{if(!safeText(s))fail('Approved receipt text is invalid or contains path/credential-like content; no receipt was created.');return s};
 // Bound caller-supplied metadata before cloning: never copy a hidden
 // report, source table, oversized field, cyclic object or nested payload.
 function boundedClone(value){
  let nodes=0,chars=0;const seen=new Set();
  function walk(v,depth){
   if(++nodes>12000||depth>8)fail('Receipt metadata exceeds its supported bounds.');
   if(typeof v==='string'){chars+=v.length;if(v.length>1024||chars>120000)fail('Receipt metadata exceeds its supported bounds.');return}
   if(v===null||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v))return;
   if(typeof v!=='object'||seen.has(v))fail('Invalid receipt metadata.');
   seen.add(v);const keys=Object.keys(v);if(keys.length>500)fail('Receipt metadata exceeds its supported bounds.');
   for(const k of keys){if(k.length>100||['__proto__','prototype','constructor'].includes(k))fail('Invalid receipt metadata.');chars+=k.length;walk(v[k],depth+1)}
   seen.delete(v);
  }
  walk(value,0);return structuredClone(value);
 }
 const plain=(x,allowed)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>allowed.includes(k));
 async function hash(b){if(!root.crypto?.subtle)fail('Secure SHA-256 is unavailable');return Array.from(new Uint8Array(await root.crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('')}
 async function bytes(file){if(!file||!Number.isInteger(file.size)||file.size<22||file.size>compressed||typeof file.arrayBuffer!=='function')fail('Receipt verification supports presentation copies up to 10 MiB.');const b=new Uint8Array(await file.arrayBuffer());if(b.byteLength!==file.size||b.byteLength>compressed)fail('Presentation copy changed during receipt verification.');return b}
 function archive(b){const a=Import.archive(b,limit),names=[...a.entries.keys()];if(new Set(names.map(n=>n.toLowerCase())).size!==names.length||[...a.entries.values()].reduce((n,e)=>n+e.size,0)>limit)fail('Ambiguous or oversized receipt package.');return a}
 async function exactPackage(actual,verified,nested=new Set()){const a=archive(actual),v=archive(verified),names=[...a.entries.keys()].sort();if(!eq(names,[...v.entries.keys()].sort()))fail('Successful copy does not match verified receipt scope.');for(const n of names){const [x,y]=await Promise.all([a.part(n,limit),v.part(n,limit)]);if(nested.has(n)){await exactPackage(x,y)}else if(!sameBytes(x,y))fail('Successful copy does not match verified receipt scope.');}}
 const asFile=(b)=>new File([b],'presentation.pptx',{type});
 function counters(r,batch){if(batch)return {changedParts:r.changedParts,verifiedUnchangedParts:r.verifiedUnchangedParts,reports:r.reports};return {changedParts:r.changedParts,changedWorkbookParts:r.changedWorkbookParts,verifiedUnchangedParts:r.verifiedUnchangedParts,verifiedUnchangedWorkbookParts:r.verifiedUnchangedWorkbookParts}}
 async function fresh(file,id){if(id.kind==='slideTitle')return Revision.previewSlideTitle(file,id.slideNumber);if(id.kind==='slideBody')return Revision.previewSlideBody(file,id);if(Object.hasOwn(id,'chartRelId'))return Revision.previewFrame(file,id);return Revision.preview(file,id.slideNumber)}
 function draftList(input){
  if(!Array.isArray(input)||!input.length||input.length>3)fail('Receipt requires one to three successfully approved slide revisions.');
  const drafts=input.map(p=>({identity:boundedClone(p?.identity),change:boundedClone(p?.change)}));
  if(drafts.some(d=>!hex(d.identity?.sha256)||!Number.isInteger(d.identity.slideNumber)||d.identity.slideNumber<1||d.identity.slideNumber>30||!['title','body','seriesValues'].includes(d.change?.kind))||new Set(drafts.map(d=>d.identity.slideNumber)).size!==drafts.length||new Set(drafts.map(d=>d.identity.sha256)).size!==1)fail('Invalid successful revision scope.');
  let count=0;for(const d of drafts){if(d.change.kind==='seriesValues'){if(!Array.isArray(d.change.edits)||!d.change.edits.length)fail('Approved numeric edits are missing.');count+=d.change.edits.length}else count++}
  if(count>maxEdits)fail('Receipt supports at most 500 approved changes.');
  return drafts;
 }
 function evidenceMap(evidence,targets){
  // Optional user's explicit attribution only. No raw notes, values, source
  // filenames, URLs, source contents, or arbitrary properties are retained.
  if(evidence===undefined)return {declarations:[],records:[],held:null};
  if(!plain(evidence,['declarations','records','heldCount']))fail('Invalid optional receipt evidence.');
  const declarations=evidence.declarations??[],records=evidence.records??[],held=evidence.heldCount??null;
  if(!Array.isArray(declarations)||declarations.length>targets.length||!Array.isArray(records)||records.length>maxEdits||held!==null&&(!uint(held)||held>500))fail('Invalid optional receipt evidence.');
  const slideSet=new Set(),recordSet=new Set();
  const ds=declarations.map(d=>{if(!plain(d,['slideNumber','unit','period'])||Object.keys(d).length!==3||slideSet.has(d.slideNumber)||!targets.some(t=>t.slideNumber===d.slideNumber&&t.editKind==='seriesValues'))fail('Declaration must belong to an approved target.');slideSet.add(d.slideNumber);return {slideNumber:d.slideNumber,unit:text(d.unit),period:text(d.period),status:'User-declared, not independently verified'}});
  const rs=records.map(r=>{
   if(!plain(r,['slideNumber','rowIndex','sourceKind','record','worksheet','sourceHeader'])||!['csv','xlsx','meeting'].includes(r.sourceKind)||!Number.isInteger(r.record)||r.record<1||r.record>501)fail('Invalid source evidence record.');
   const target=targets.find(t=>t.slideNumber===r.slideNumber),row=r.rowIndex??null,key=String(r.slideNumber)+':'+String(row);
   if(!target||r.sourceKind!=='meeting'&&target.editKind!=='seriesValues'||recordSet.has(key)||!target.changes.some(c=>(c.rowIndex??null)===row)||r.sourceKind==='xlsx'&&(!r.worksheet||r.record<2)||r.sourceKind==='csv'&&(r.worksheet!==undefined||r.record<2)||r.sourceKind==='meeting'&&(r.worksheet!==undefined||r.sourceHeader!==undefined||r.record>100))fail('Source evidence must refer to one approved change.');
   recordSet.add(key);return {slideNumber:r.slideNumber,...(row===null?{}:{rowIndex:row}),sourceKind:r.sourceKind,record:r.record,...(r.worksheet===undefined?{}:{worksheet:text(r.worksheet)}),...(r.sourceHeader===undefined?{}:{sourceHeader:text(r.sourceHeader)}),status:'User-supplied attribution, not source verification'};
  });
  return {declarations:ds,records:rs,held};
 }
 async function create({requested=false,original,result,proposals,evidence,includeEvidence=false,JSZip=root.JSZip}={}){
  if(requested!==true)fail('Explicitly request a receipt after successful revision.');
  if(!Revision||!Batch||!Import||!result?.file||!hex(result.sha256)||!JSZip?.loadAsync)fail('A successful local revision result is required.');
  const drafts=draftList(proposals),snapshot=includeEvidence===true&&evidence!==undefined?boundedClone(evidence):undefined,claimed=boundedClone(counters(result,drafts.length>1)),claimedSha=result.sha256;
  const [baseBytes,actualBytes]=await Promise.all([bytes(original),bytes(result.file)]),baseSha=await hash(baseBytes),actualSha=await hash(actualBytes);
  if(baseSha!==drafts[0].identity.sha256||actualSha!==claimedSha||actualSha===baseSha)fail('Original or successful revised copy does not match the approved revision.');
  const originalFile=asFile(baseBytes),targets=[];
  for(const d of drafts){
   const plan=await fresh(originalFile,d.identity),id=plan.identity,ch=d.change;if(!eq(id,d.identity))fail('Approved target identity changed.');
   const target={slideNumber:id.slideNumber,...(id.frameId?{frameId:text(String(id.frameId))}:{}),...(id.shapeId?{shapeId:text(String(id.shapeId))}:{}),editKind:ch.kind,changes:[]};
   if(ch.kind==='seriesValues'){
    const s=plan.series.find(s=>s.id===ch.seriesId&&s.name===ch.seriesName&&s.formula===ch.formula);if(!s)fail('Approved series identity changed.');
    target.series=text(s.name);target.changes=ch.edits.map(e=>{if(!Number.isInteger(e.rowIndex)||s.values[e.rowIndex]!==e.expected||!Revision.validNativeNumber(e.value)||!Revision.validNativeNumber(e.expected)||e.value===e.expected)fail('Approved value changed.');return {rowIndex:e.rowIndex,category:text(s.categories[e.rowIndex]),before:e.expected,after:e.value}});
    target.changedScope=['Native chart','Embedded workbook','One worksheet within embedded workbook'];
   }else{
    const t=ch.kind==='body'?plan.body:plan.title;if(!t?.supported&&ch.kind==='title'||!t||!eq(t,ch.target)||t.text===ch.value)fail('Approved text target changed.');
    target.changes=[{before:text(t.text),after:text(ch.value)}];if(t.shapeId)target.shapeId=text(String(t.shapeId));
    target.changedScope=[ch.kind==='title'&&t.kind==='chart'?'Native chart':'Slide XML'];
   }
   targets.push(target);
  }
  const attribution=evidenceMap(snapshot,targets);
  // Re-run the existing exact verifier only on explicit request. Compare
  // unpacked part bytes (including the selected embedded workbook's own parts),
  // not ZIP header timestamps/compression, because a
  // freshly produced copy may use a different container timestamp.
  let verified;
  if(drafts.length>1)verified=await Batch.reviseBatch(originalFile,drafts,{JSZip});
  else{const d=drafts[0];verified=await (d.identity.kind==='slideBody'?Revision.reviseSlideBody(originalFile,d,{JSZip}):d.identity.kind==='slideTitle'?Revision.reviseSlideTitle(originalFile,d,{JSZip}):Revision.revise(originalFile,d,{JSZip}));}
  const reference=await bytes(verified.file);
  if(!eq(claimed,counters(verified,drafts.length>1)))fail('Successful revision result verification counts do not match.');
  await exactPackage(actualBytes,reference,new Set(drafts.filter(d=>d.change.kind==='seriesValues').map(d=>d.identity.workbookPart)));
  const counts=counters(verified,drafts.length>1),workbooks=drafts.length>1?counts.reports:[counts];
  return freeze({kind:'chartform-native-revision-receipt',version:1,status:'Successful local revision verified; original unchanged',targets,verification:{changedPresentationParts:counts.changedParts.length,unchangedPresentationParts:counts.verifiedUnchangedParts,changedWorkbookParts:workbooks.reduce((n,r)=>n+r.changedWorkbookParts.length,0),unchangedWorkbookParts:workbooks.reduce((n,r)=>n+r.verifiedUnchangedWorkbookParts,0)},...(attribution.declarations.length?{declarations:attribution.declarations}:{}),...(attribution.records.length?{sourceEvidence:attribution.records}:{}),unresolved:attribution.held===null?{status:'Not reported'}:{status:attribution.held?'Held':'None reported',heldCount:attribution.held},confidentiality:'Local receipt contains approved edit text/values; it may still be confidential. Inspect before sharing. No source filenames, source contents beyond approved edits, or automatic transmission.'});
 }
 const api=Object.freeze({create});if(common)module.exports=api;else root.PptxNativeReceipt=api;
})(globalThis);
