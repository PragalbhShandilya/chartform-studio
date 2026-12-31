// Exactly two distinct native column charts, two distinct exact calculated
// Excel workbooks. One local native copied deck, no original edits or provider.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports,C=common?require('./xlsx-calculated-chart.js'):root.ChartformCalculatedWorksheetChart,Revision=common?require('./pptx-revise.js'):root.PptxRevision,Source=common?require('./pptx-native-source.js'):root.PptxNativeSource,Imported=common?require('./pptx-import.js'):root.PptxImport,Batch=common?require('./pptx-native-batch.js'):root.PptxNativeBatch;
const validPart=(p,kind)=>typeof p==='string'&&({slide:/^ppt\/slides\/slide[1-9]\d*\.xml$/,chart:/^ppt\/charts\/chart[1-9]\d*\.xml$/,book:/^ppt\/embeddings\/Microsoft_Excel_Worksheet(?:[1-9]\d*)?\.xlsx$/})[kind].test(p);
const own=(v,k)=>Object.hasOwn(v,k),fail=()=>{throw Error('Exact calculated worksheet and native chart review unavailable.')},fields=(v,ks)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===ks.length&&ks.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
const dense=(v,n)=>Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length===n&&Reflect.ownKeys(v).length===n+1&&Array.from({length:n},(_,i)=>Object.getOwnPropertyDescriptor(v,String(i))).every(d=>d?.enumerable&&own(d,'value'));
const deepFreeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(deepFreeze);Object.freeze(v)}return v},safe=s=>typeof s==='string'&&s.length>0&&s.length<=160&&s===s.trim()&&!/[\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(s);
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b),sameFlat=(a,b)=>a&&b&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&Object.is(a[k],b[k]));
const held=()=>Object.freeze({status:'held',canApply:false,reason:'Exact calculated worksheet and native chart review unavailable. No copy produced.'});
const latest=new WeakMap(),receipts=new WeakMap(),read=Blob.prototype.arrayBuffer,sizeGet=Object.getOwnPropertyDescriptor(Blob.prototype,'size').get,nameGet=Object.getOwnPropertyDescriptor(File.prototype,'name').get,asyncFn=Object.getPrototypeOf(async function(){});
function fileIdentity(f,suffix,limit){if(!f||Object.getPrototypeOf(f)!==File.prototype||Reflect.ownKeys(f).some(k=>typeof k==='string'&&['size','name','arrayBuffer','slice'].includes(k))||f.arrayBuffer!==read)fail();const size=sizeGet.call(f),name=nameGet.call(f);if(size<22||size>limit||!name.toLowerCase().endsWith(suffix))fail();return {name,size}}
const keys=['identity','seriesId','seriesName','formula','chartUnit','chartScale','chartPeriod','confirmBasis'];
function binding(v){
 if(!fields(v,keys)||!fields(v.identity,['sha256','slideNumber','slidePart','frameId','chartPart','workbookPart']))fail();
 const ids=Object.keys(v.identity);if(!fields(v.identity,ids)||ids.length>24||ids.some(k=>!['string','number'].includes(typeof v.identity[k])||(typeof v.identity[k]==='number'&&!Number.isSafeInteger(v.identity[k]))))fail();
 if(!validPart(v.identity.slidePart,'slide')||!validPart(v.identity.chartPart,'chart')||!validPart(v.identity.workbookPart,'book')||typeof v.identity.frameId!=='string'||!/^[1-9]\d*$/.test(v.identity.frameId)||!/^[a-f0-9]{64}$/.test(v.identity.sha256)||!Number.isSafeInteger(v.identity.slideNumber)||v.identity.slideNumber<1||v.identity.slideNumber>30||!['seriesId','seriesName','formula','chartUnit','chartPeriod'].every(k=>safe(v[k]))||!['USD','EUR','GBP','INR'].includes(v.chartUnit)||![1,1000,1000000,1000000000].includes(v.chartScale)||!/^(?:FY)?[1-9]\d{3}(?:-Q[1-4])?$/.test(v.chartPeriod)||v.confirmBasis!==true)fail();
 return deepFreeze(Object.fromEntries(keys.map(k=>[k,k==='identity'?Object.fromEntries(ids.map(i=>[i,v.identity[i]])):v[k]])))
}

const maxOriginal=8*1024*1024,maxSource=2*1024*1024,maxExpanded=24*1024*1024,innerLimit=8*1024*1024;
const hash=async b=>[...new Uint8Array(await root.crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join(''),sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const bytesEqual=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
function archive(b,cap=maxExpanded){const z=Imported.archive(b,cap),names=[...z.entries.keys()];if(names.length>2000||new Set(names.map(n=>n.toLowerCase())).size!==names.length||[...z.entries.values()].reduce((n,e)=>n+e.size,0)>cap)fail();return z}
async function delta(a,b,parts,check,cap=maxExpanded){const names=[...a.entries.keys()].sort(),wanted=new Set(parts);if(wanted.size!==parts.length||parts.some(n=>!a.entries.has(n)||n.endsWith('/'))||!equal(names,[...b.entries.keys()].sort()))fail();let untouched=0;for(const n of names){check();const same=bytesEqual(await a.part(n,cap),await b.part(n,cap));if(wanted.has(n)?same:!same)fail();if(same)untouched++}return untouched}
function intact(e){try{
 return latest.get(e.original)===e&&dense(e.sources,2)&&dense(e.raws,2)&&dense(e.input,2)&&sameFlat(fileIdentity(e.original,'.pptx',maxOriginal),e.originalId)&&e.sources.every((x,i)=>x===e.sourceRefs[i]&&sameFlat(fileIdentity(x,'.xlsx',maxSource),e.sourceIds[i]))&&e.raws.every((x,i)=>x===e.rawCopies[i])&&e.input.every((x,i)=>x===e.bindRefs[i]&&x.identity===e.identityRefs[i]&&equal(binding(x),e.bound[i]))
}catch{return false}}
function current(e){try{return intact(e)&&e.current()===true&&intact(e)}catch{return false}}
const check=e=>{if(!current(e))fail()};
const csvCell=v=>'"'+String(v).replace(/"/g,'""')+'"';
function projectedCsv(d){return [d.headers,...d.rows].map(row=>row.map(csvCell).join(',')).join('\n')}
async function prepare(e){
 check(e);
 const originalBytes=new Uint8Array(await read.call(e.original));check(e);
 const originalSHA256=await hash(originalBytes);check(e);
 if(e.bound.some(b=>b.identity.sha256!==originalSHA256))fail();
 const zip=archive(originalBytes),inspected=await Imported.inspect(e.original);check(e);
 const entries=[];
 for(let k=0;k<2;k++){
  const b=e.bound[k],plan=await Revision.preview(e.original,b.identity.slideNumber);check(e);
  const catalog=await Revision.listChartFrames(e.original,b.identity.slideNumber),frame=catalog.frames[0];check(e);
  if(plan.hidden||plan.valueConstraint||!sameFlat(plan.identity,b.identity)||catalog.hidden||catalog.frames.length!==1||!frame?.supported||!frame.geometry||!frame.placement||!sameFlat(b.identity,Object.fromEntries(Object.entries(frame.identity).filter(([n])=>n!=='chartRelId')))||plan.series.length!==1||plan.series[0].id!==b.seriesId||plan.series[0].name!==b.seriesName||plan.series[0].formula!==b.formula||plan.series[0].sourceErrors.some(x=>x!==null))fail();
  const slide=inspected.slides.find(s=>s.index===plan.identity.slideNumber);
  if(!slide||slide.error||slide.project?.type!=='bar')fail();
  const node=await zip.xml(b.identity.slidePart);check(e);if(!Imported.slideVisible(node)||node.getElementsByTagNameNS('*','chart').length!==1)fail();
  const rebuilt=await C.projectReview(e.sources[k],e.raws[k]);check(e);
  const d=rebuilt.projection,a=d.queryAudit.calculatedWorksheet;
  if(a.sourceBytes!==e.sourceIds[k].size||!sha(a.sourceSHA256)||d.headers[1]!==b.seriesName||a.unit!==b.chartUnit||a.scale!==b.chartScale||a.period!==b.chartPeriod||!equal(plan.series[0].categories,d.rows.map(r=>r[0])))fail();
  const mapping={seriesId:b.seriesId,seriesName:b.seriesName,formula:b.formula,sourceKey:d.headers[0],sourceMetric:d.headers[1],chartUnit:d.yTitle,sourceUnit:d.yTitle,chartPeriod:a.period,sourcePeriod:a.period};
  const csv=projectedCsv(d),p=await Source.preview(plan,csv,mapping);check(e);
  if(!p.candidates.length||p.candidates.length!==p.summary.changed||p.summary.matched!==d.rows.length||p.summary.changed+p.summary.unchanged!==d.rows.length||p.candidates.some(v=>v.checked!==false||v.sourceColumn!==2||v.sourceRecord!==v.rowIndex+2||v.category!==d.rows[v.rowIndex][0]||!Object.is(v.after,d.rows[v.rowIndex][1])))fail();
  const prefix='slide-'+b.identity.slideNumber+':',candidates=p.candidates.map(v=>({id:prefix+v.id,checked:false,slideNumber:b.identity.slideNumber,category:v.category,rowIndex:v.rowIndex,sourceCell:'D'+v.sourceRecord,before:v.before,after:v.after}));
  entries.push({plan,csv,mapping,p,candidates,source:{...structuredClone(a),projectionSHA256:p.sourceSHA256,projectionBasis:'Generated D-only decoded text; separate from exact original workbook bytes.'}});
 }
 if(entries[0].source.sourceSHA256===entries[1].source.sourceSHA256)fail();
 const candidates=entries.flatMap(x=>x.candidates);if(new Set(candidates.map(x=>x.id)).size!==candidates.length)fail();
 const proposal=deepFreeze({kind:'nativeTwoCalculatedWorkbookReview',status:'review-required',canApply:false,originalSHA256,targets:entries.map(x=>({identity:structuredClone(x.plan.identity),source:x.source,summary:structuredClone(x.p.summary)})),candidates,warning:'Two distinct original local calculated XLSX sources; intended periods and units are declared. Approve every changed cell on both slides. All original title, callout and footnote text stays unchanged; verify separately.'});
 return {zip,originalBytes,entries,proposal}
}
async function review(original,sources,raws,input,ownerCurrent){
 try{
  if(!original||typeof original!=='object')fail();latest.delete(original);
  if(typeof ownerCurrent!=='function'||Object.getPrototypeOf(ownerCurrent)===asyncFn||!dense(sources,2)||!dense(raws,2)||!dense(input,2)||sources[0]===sources[1]||sources.includes(original)||raws.some(x=>typeof x!=='string'||x.length>4096))fail();
  const bound=input.map(binding),[a,b]=bound;
  if(a.identity.sha256!==b.identity.sha256||a.identity.slideNumber===b.identity.slideNumber||new Set(bound.flatMap(x=>[x.identity.slidePart,x.identity.chartPart,x.identity.workbookPart]).map(x=>x.toLowerCase())).size!==6)fail();
  const e={original,sources,raws,input,sourceRefs:sources.slice(),rawCopies:raws.slice(),bindRefs:input.slice(),identityRefs:input.map(x=>x.identity),bound,originalId:fileIdentity(original,'.pptx',maxOriginal),sourceIds:sources.map(x=>fileIdentity(x,'.xlsx',maxSource)),current:ownerCurrent};
  latest.set(original,e);const prepared=await prepare(e);check(e);e.prepared=prepared;receipts.set(prepared.proposal,e);return prepared.proposal;
 }catch{return held()}
}
function approvals(v,e){if(!fields(v,['approved','approveUnchangedText','selectedIds','current'])||v.approved!==true||v.approveUnchangedText!==true||v.current!==e.current||!dense(v.selectedIds,v.selectedIds?.length)||v.selectedIds.length<2||v.selectedIds.length>200)fail();return Source.validateApprovalIds(v.selectedIds,e.prepared.proposal.candidates.map(x=>x.id),{requireAll:true})}
async function revise(receipt,options,{JSZip=root.JSZip}={}){
 const e=receipts.get(receipt);receipts.delete(receipt);
 try{
  if(!e)fail();const ids=approvals(options,e),selection=options.selectedIds;
  const valid=()=>{check(e);if(selection!==options.selectedIds||!equal(ids,approvals(options,e)))fail()};
  valid();const fresh=await prepare(e);valid();if(!equal(fresh.proposal,e.prepared.proposal))fail();
  const staged=[];for(const x of fresh.entries){const prefix='slide-'+x.plan.identity.slideNumber+':',local=ids.filter(s=>s.startsWith(prefix)).map(s=>s.slice(prefix.length));staged.push(await Source.stageSelection(x.plan,x.csv,x.mapping,x.p,local));valid()}
  const result=await Batch.reviseBatch(e.original,staged,{JSZip});valid();
  const wanted=fresh.entries.flatMap(x=>[x.plan.identity.chartPart,x.plan.identity.workbookPart]);
  if(!(result.file instanceof Blob)||result.file.size>maxOriginal||!sha(result.sha256)||!equal(result.changedParts,wanted)||!dense(result.reports,2))fail();
  const finalBytes=new Uint8Array(await result.file.arrayBuffer());valid();if(await hash(finalBytes)!==result.sha256)fail();valid();
  const finalZip=archive(finalBytes),untouched=await delta(fresh.zip,finalZip,wanted,valid);valid();if(untouched!==result.verifiedUnchangedParts)fail();
  const finalFile=new File([finalBytes],'verified.pptx'),reports=[];
  for(let k=0;k<2;k++){
   const x=fresh.entries[k],r=result.reports[k],i=x.plan.identity,paths=[i.chartPart,i.workbookPart];
   if(r.slideNumber!==i.slideNumber||!equal(r.changedParts,paths)||!dense(r.changedWorkbookParts,1)||!/^xl\/worksheets\/sheet[1-9]\d*\.xml$/.test(r.changedWorkbookParts[0]))fail();
   const oldInner=archive(await fresh.zip.part(i.workbookPart,maxExpanded),innerLimit),newInner=archive(await finalZip.part(i.workbookPart,maxExpanded),innerLimit),inner=await delta(oldInner,newInner,r.changedWorkbookParts,valid,innerLimit);valid();
   if(inner!==r.verifiedUnchangedWorkbookParts)fail();
   const after=await Revision.preview(finalFile,i.slideNumber);valid();
   const expected=x.plan.series[0].values.slice();x.candidates.forEach(c=>{expected[c.rowIndex]=c.after});
   if(!sameFlat(after.identity,{...i,sha256:result.sha256})||after.series.length!==1||after.series[0].id!==x.plan.series[0].id||!equal(after.series[0].categories,x.plan.series[0].categories)||!equal(after.series[0].values,expected)||after.series[0].sourceErrors.some(v=>v!==null))fail();
   reports.push({slideNumber:i.slideNumber,sourceSHA256:x.source.sourceSHA256,projectionSHA256:x.source.projectionSHA256,changedParts:paths,changedWorkbookParts:r.changedWorkbookParts.slice(),verifiedUnchangedWorkbookParts:inner});
  }
  valid();return Object.freeze({status:'revised',canApply:false,file:result.file,sha256:result.sha256,changedParts:Object.freeze(wanted.slice()),verifiedUnchangedParts:untouched,reports:deepFreeze(reports)});
 }catch{return held()}
}
const api=Object.freeze({review,revise});if(common)module.exports=api;else root.ChartformNativeTwoCalculated=api;
})(globalThis);
