// Two independently reviewed local report copies, both from the same native original.
// Pure bounded prototype; no output until both native copies verify. No UI or storage.
(function(root){
'use strict';
const common=typeof module==='object'&&!!module.exports,R=common?require('./pptx-revise.js'):root.PptxRevision,W=common?require('./pptx-native-workbook.js'):root.PptxNativeWorkbook,B=common?require('./pptx-native-xlsx-batch.js'):root.PptxNativeXlsxBatch,I=common?require('./pptx-import.js'):root.PptxImport,proxy=common?require('node:util').types.isProxy:()=>false;
const check=(v,r)=>{if(!v)throw Error(r)},own=(x,k)=>Object.hasOwn(x,k),freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x)}return x},eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),MiB=1024*1024;
const fields=(v,keys)=>v&&typeof v==='object'&&!proxy(v)&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
const dense=v=>Array.isArray(v)&&!proxy(v)&&Object.getPrototypeOf(v)===Array.prototype&&Reflect.ownKeys(v).length===v.length+1&&Array.from({length:v.length},(_,i)=>Object.getOwnPropertyDescriptor(v,String(i))).every(d=>d?.enumerable&&own(d,'value'));
const held=e=>freeze({status:'held',canApply:false,canExport:false,reason:typeof e==='string'&&/^[a-z][a-z0-9-]{0,80}$/.test(e)?e:'native-variant-copy-unverified'});
const readNative=Blob.prototype.arrayBuffer,sizeNative=Object.getOwnPropertyDescriptor(Blob.prototype,'size').get,nameNative=Object.getOwnPropertyDescriptor(File.prototype,'name').get;
const shaText=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v),safe=v=>typeof v==='string'&&v.length>0&&v.length<=160&&v===v.trim()&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v),near=v=>v.normalize('NFKC').toLowerCase();
async function hash(bytes){return [...new Uint8Array(await root.crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('')}
function canonical(v,depth=0,b={n:90000}){check(--b.n>=0&&depth<=30,'bounded-target-evidence-required');if(v===null||typeof v==='boolean'||typeof v==='string'&&v.length<=24000||typeof v==='number'&&Number.isFinite(v)&&!Object.is(v,-0))return JSON.stringify(v);if(Array.isArray(v)&&dense(v)&&v.length<=3000)return '['+v.map(x=>canonical(x,depth+1,b)).join(',')+']';check(v&&typeof v==='object'&&!proxy(v)&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===Object.keys(v).length,'invalid-target-evidence');const keys=Object.keys(v).sort();check(keys.every(k=>Object.getOwnPropertyDescriptor(v,k)?.enumerable&&own(Object.getOwnPropertyDescriptor(v,k),'value')),'invalid-target-evidence');return '{'+keys.map(k=>JSON.stringify(k)+':'+canonical(v[k],depth+1,b)).join(',')+'}'}
const same=(a,b)=>canonical(a)===canonical(b);
function fileMeta(f,p,max){check(f&&!proxy(f)&&Object.getPrototypeOf(f)===File.prototype&&!Reflect.ownKeys(f).some(k=>typeof k==='string')&&f.arrayBuffer===readNative,'native-file-required');const size=sizeNative.call(f);check(Number.isSafeInteger(size)&&size>0&&size<=max&&p.test(nameNative.call(f)),'bounded-file-required');return size}
async function raw(f,p,max,guard){guard();const size=fileMeta(f,p,max),bytes=new Uint8Array(await readNative.call(f));guard();check(bytes.length===size,'stale-input');const sha=await hash(bytes);guard();return {bytes,sha}}
const idKeys=['sha256','slideNumber','slidePart','frameId','chartPart','workbookPart'],mappingKeys=['seriesId','seriesName','formula','sourceKey','sourceMetric','chartUnit','sourceUnit','chartPeriod','sourcePeriod'];

function capture(owner){
 const o=owner();check(fields(o,['session','revision','original','variants'])&&typeof o.session==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(o.session)&&Number.isSafeInteger(o.revision)&&o.revision>0&&dense(o.variants)&&o.variants.length===2,'exact-variant-owner-required');
 fileMeta(o.original,/\.pptx$/i,8*MiB);const refs=[],specs=[];
 for(const v of o.variants){
  check(fields(v,['label','source','targets'])&&safe(v.label)&&v.label.length<=60&&/^[\p{L}\p{N} _.-]+$/u.test(v.label)&&dense(v.targets)&&v.targets.length===2,'exact-variant-required');
  fileMeta(v.source,/\.xlsx$/i,2*MiB);refs.push(v.source);canonical(v.targets);
  const targets=structuredClone(v.targets);
  check(targets.every(t=>fields(t,['identity','selection','mapping','declarationsConfirmed'])&&t.declarationsConfirmed===true&&fields(t.identity,idKeys)&&fields(t.mapping,mappingKeys)&&mappingKeys.every(k=>safe(t.mapping[k]))&&shaText(t.identity.sha256)&&shaText(t.selection?.sourceSHA256)&&t.selection.selectable===true&&Number.isInteger(t.identity.slideNumber)&&t.identity.slideNumber>=1&&t.identity.slideNumber<=30&&/^ppt\/slides\/slide[1-9]\d*\.xml$/.test(t.identity.slidePart)&&/^ppt\/charts\/chart[1-9]\d*\.xml$/.test(t.identity.chartPart)&&/^ppt\/embeddings\/Microsoft_Excel_Worksheet(?:[1-9]\d*)?\.xlsx$/.test(t.identity.workbookPart)&&t.mapping.chartUnit===t.mapping.sourceUnit&&t.mapping.chartPeriod===t.mapping.sourcePeriod),'exact-current-chart-mapping-required');
  const [a,b]=targets;
  check(a.identity.sha256===b.identity.sha256&&a.identity.slideNumber!==b.identity.slideNumber&&new Set(targets.flatMap(t=>[t.identity.slidePart,t.identity.chartPart,t.identity.workbookPart]).map(x=>x.toLowerCase())).size===6&&same(a.selection,b.selection),'distinct-two-slides-one-selected-worksheet-required');
  specs.push({label:v.label,targets:targets.sort((a,b)=>a.identity.slideNumber-b.identity.slideNumber)});
 }
 check(refs[0]!==refs[1]&&near(specs[0].label)!==near(specs[1].label),'distinct-variant-labels-and-files-required');
 for(let n=0;n<2;n++){const a=specs[0].targets[n],b=specs[1].targets[n];check(same(a.identity,b.identity)&&['seriesId','seriesName','formula'].every(k=>a.mapping[k]===b.mapping[k]),'same-original-chart-and-series-required')}
 return {...o,refs,specs,sig:canonical(specs),variantRefs:[...o.variants]};
}
const sameOwner=(a,b)=>['session','revision','original','variants','sig'].every(k=>a[k]===b[k])&&a.refs.every((f,i)=>f===b.refs[i])&&a.variantRefs.every((f,i)=>f===b.variantRefs[i]);
async function bindings(o,g){
 const original=await raw(o.original,/\.pptx$/i,8*MiB,g),sources=[];
 for(const f of o.refs)sources.push(await raw(f,/\.xlsx$/i,2*MiB,g));
 check(sources[0].sha!==sources[1].sha,'distinct-raw-source-bytes-required');
 return {original,sources,hashes:{originalSHA256:original.sha,sourceSHA256s:sources.map(x=>x.sha)}};
}
function archive(bytes,cap){const a=I.archive(bytes,cap),names=[...a.entries.keys()];check(names.length<=2000&&new Set(names.map(n=>n.toLowerCase())).size===names.length&&[...a.entries.values()].reduce((n,e)=>n+e.size,0)<=cap,'ambiguous-native-package');return a}
const bytesEqual=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
async function exactDiff(a,b,parts,cap,g){const names=[...a.entries.keys()].sort();check(eq(names,[...b.entries.keys()].sort())&&parts.every(p=>a.entries.has(p))&&new Set(parts).size===parts.length,'native-part-inventory-changed');let unchanged=0;for(const n of names){g();const same=bytesEqual(await a.part(n,cap),await b.part(n,cap));g();check(parts.includes(n)?!same:same,'unexpected-native-part-change');if(same)unchanged++}return unchanged}

async function prepare(o,g){
 const b=await bindings(o,g),entries=[],rows=[],summary=[];
 for(let k=0;k<2;k++){
  const {label,targets}=o.specs[k],source=o.refs[k],selection=targets[0].selection;
  check(targets.every(t=>t.identity.sha256===b.original.sha&&t.selection.sourceSHA256===b.sources[k].sha),'stale-target-source');
  const table=await W.readSelectedGeneral(source,selection);g();
  check(same(table.selection,selection)&&table.rows.length>=1&&table.rows.length<=100,'bounded-general-source-required');
  const batchTargets=targets.map(({identity,selection,mapping})=>({identity,selection,mapping}));
  const proposal=await B.preview(o.original,source,batchTargets);g();
  check(proposal.originalSHA256===b.original.sha&&proposal.sourceSHA256===b.sources[k].sha&&proposal.targets.length===2&&proposal.targets.every(t=>t.matched>=1&&t.matched<=100&&t.changed>0)&&proposal.candidates.length>=2&&proposal.candidates.length<=200,'complete-current-variant-required');
  const plans=[];
  for(const t of targets){const p=await R.preview(o.original,t.identity.slideNumber);g();check(same(p.identity,t.identity)&&!p.hidden&&!p.valueConstraint,'stale-native-chart');plans.push(p)}
  const selectedValues=targets.map((t,i)=>{const p=plans[i],s=p.series.find(x=>x.id===t.mapping.seriesId);check(s,'selected-series-required');const changes=proposal.candidates.filter(c=>c.slideNumber===t.identity.slideNumber);return s.values.map((v,j)=>changes.find(c=>c.category===s.categories[j])?.after??v)});
  const index=k+1;
  rows.push(...proposal.candidates.map(c=>({...c,id:'variant-'+index+':'+c.id,variant:index})));
  summary.push({label,variant:index,sourceSHA256:proposal.sourceSHA256,targets:proposal.targets});
  entries.push({targets,batchTargets,proposal,plans,selectedValues});
 }
 const sameSelectedValues=eq(entries[0].selectedValues,entries[1].selectedValues);
 const proof=freeze({status:'review-required',canApply:false,canExport:false,hashes:b.hashes,variants:summary,candidates:rows,sameSelectedValues,limitations:['Both copies independently use the exact original; only explicitly selected native series numbers change. Original text, period labels, layout and unselected embedded data are retained and must already be safe for both variants.','Variant labels are external metadata only, not recipients. Each unit and period declaration is user-confirmed; source truth and printed labels are not independently verified.',sameSelectedValues?'Both reviewed sources yield the same selected values.':'Selected values differ between the reviewed sources.']});g();return {b,entries,proof};
}
function createSession(owner,{JSZip=root.JSZip}={}){
 check(typeof owner==='function'&&B?.reviseBatch&&JSZip&&typeof JSZip.loadAsync==='function','native-copy-engines-required');let generation=0,high=null,active=null;
 function retire(){generation++;active=null}
 function live(o,t){check(generation===t&&sameOwner(o,capture(owner))&&generation===t,'stale-variant-scope')}
 function monotonic(o){if(high&&high.session===o.session){check(o.revision>=high.revision,'owner-revision-required');if(o.revision===high.revision)check(sameOwner(o,high),'owner-revision-required')}high=o}
 function failure(t,e){if(t===generation)retire();return held(e?.message)}
 async function preview(){retire();const t=generation;try{const o=capture(owner);monotonic(o);const g=()=>live(o,t),p=await prepare(o,g),fresh=await bindings(o,g);check(eq(fresh.hashes,p.proof.hashes),'fresh-copy-inputs-differ');g();active={o,proof:p.proof};return p.proof}catch(e){return failure(t,e)}}
 function approve(v,ids){check(fields(v,['approveAll','approveUnchanged','approveOtherText','approveBoth','selectedIds'])&&v.approveAll===true&&v.approveUnchanged===true&&v.approveOtherText===true&&v.approveBoth===true&&dense(v.selectedIds)&&eq(v.selectedIds,ids),'all-cells-and-both-copies-approval-required')}
 async function revise(review,approval){const saved=active;retire();const t=generation;try{
  check(saved?.proof===review,'fresh-review-required');const ids=review.candidates.map(c=>c.id),g=()=>{live(saved.o,t);approve(approval,ids);live(saved.o,t)};g();
  const p=await prepare(saved.o,g);check(eq(p.proof,review),'fresh-copy-proof-differs');g();
  const old=archive(p.b.original.bytes,24*MiB),outputs=[];
  for(let k=0;k<2;k++){
   const e=p.entries[k],prefix='variant-'+(k+1)+':',local=ids.filter(id=>id.startsWith(prefix)).map(id=>id.slice(prefix.length)),source=saved.o.refs[k];
   const staged=await B.stageSelection(saved.o.original,source,e.batchTargets,e.proposal,local);g();
   const copy=await B.reviseBatch(saved.o.original,source,e.batchTargets,e.proposal,staged,{approveBatch:true,JSZip});g();
   check(copy?.file&&copy.file.size<=8*MiB&&copy.reports?.length===2,'native-copy-unverified');
   const bytes=new Uint8Array(await copy.file.arrayBuffer()),outSha=await hash(bytes),out=archive(bytes,24*MiB),parts=e.targets.flatMap(x=>[x.identity.chartPart,x.identity.workbookPart]);g();
   check(outSha===copy.sha256&&eq(parts,copy.changedParts)&&await exactDiff(old,out,parts,24*MiB,g)===copy.verifiedUnchangedParts,'unexpected-native-copy-scope');
   for(let j=0;j<2;j++){
    const target=e.targets[j],i=target.identity,plan=e.plans[j],rep=copy.reports.find(x=>x.slideNumber===i.slideNumber);
    check(rep&&eq(rep.changedParts,[i.chartPart,i.workbookPart])&&rep.changedWorkbookParts.length===1&&/^xl\/worksheets\/sheet[1-9]\d*\.xml$/.test(rep.changedWorkbookParts[0]),'unexpected-embedded-copy-scope');
    const oldW=archive(await old.part(i.workbookPart,24*MiB),8*MiB),newW=archive(await out.part(i.workbookPart,24*MiB),8*MiB);
    check(await exactDiff(oldW,newW,rep.changedWorkbookParts,8*MiB,g)===rep.verifiedUnchangedWorkbookParts,'unexpected-embedded-copy-scope');
    const after=await R.preview(new File([bytes],'verified.pptx'),i.slideNumber);g();check(same(after.identity,{...i,sha256:outSha})&&after.series.length===plan.series.length,'native-copy-reimport-differs');
    for(const s of plan.series){const a=after.series.find(x=>x.id===s.id),expected=s.id===target.mapping.seriesId?e.selectedValues[j]:s.values;check(a&&eq(a.categories,s.categories)&&eq(a.values,expected)&&a.sourceErrors.every(x=>x===null),'native-copy-reimport-differs')}
   }
   outputs.push(Object.freeze({label:saved.o.specs[k].label,file:copy.file,sha256:outSha,changedParts:freeze(copy.changedParts),verifiedUnchangedParts:copy.verifiedUnchangedParts,reports:freeze(copy.reports)}));g();
  }
  const fresh=await bindings(saved.o,g);g();check(eq(fresh.hashes,review.hashes),'fresh-copy-inputs-differ');g();
  return Object.freeze({status:'revised',canApply:false,canExport:true,sameSelectedValues:review.sameSelectedValues,copies:Object.freeze(outputs)});
 }catch(e){return failure(t,e)}}
 return Object.freeze({preview,revise,cancel:retire,retire,close:retire})
}
const api=Object.freeze({createSession});if(common)module.exports=api;else root.ChartformNativeReportVariants=api;
})(globalThis);
