// Read-only review + one exact merged copy: two independent calculated sources,
// one ordinary chart, one chart and fixed same-slide body. Never feed a child
// output into the next child; both proofs run against identical original bytes.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports,Callout=common?require('./pptx-native-calculated-callout.js'):root.ChartformNativeCalculatedCallout,Ordinary=common?require('./pptx-native-calculated-source.js'):root.ChartformNativeCalculatedSource,Revision=common?require('./pptx-revise.js'):root.PptxRevision,Source=common?require('./pptx-native-source.js'):root.PptxNativeSource,Imported=common?require('./pptx-import.js'):root.PptxImport,Mixed=common?require('./pptx-native-mixed.js'):root.PptxNativeMixed;
const MiB=1024*1024,limit=8*MiB,expanded=24*MiB,sourceLimit=2*MiB,innerLimit=8*MiB,kind='nativeTwoCalculatedCalloutReview',C='http://schemas.openxmlformats.org/drawingml/2006/chart';
const fail=()=>{throw Error('Exact two calculated chart and fixed callout review unavailable.')},own=(v,k)=>Object.hasOwn(v,k),fields=(v,ks)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===ks.length&&ks.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
const dense=(v,n)=>Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length===n&&Reflect.ownKeys(v).length===n+1&&Array.from({length:n},(_,i)=>Object.getOwnPropertyDescriptor(v,String(i))).every(d=>d?.enumerable&&own(d,'value'));
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v},sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v),digest=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
function canonical(v,depth=0,b={left:50000},refs){
 if(--b.left<0||depth>26)fail();
 if(v===null||typeof v==='boolean'||typeof v==='string'&&v.length<=12000||typeof v==='number'&&Number.isFinite(v)&&!Object.is(v,-0))return JSON.stringify(v);
 if(Array.isArray(v)&&v.length<=1000&&dense(v,v.length)){refs?.push(v);return '['+v.map(x=>canonical(x,depth+1,b,refs)).join(',')+']'}
 if(v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===Object.keys(v).length&&Object.keys(v).every(k=>own(Object.getOwnPropertyDescriptor(v,k),'value'))){refs?.push(v);return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(Object.getOwnPropertyDescriptor(v,k).value,depth+1,b,refs)).join(',')+'}'}
 fail()
}
const same=(a,b)=>canonical(a)===canonical(b),clone=v=>JSON.parse(canonical(v));
const read=Blob.prototype.arrayBuffer,sizeGet=Object.getOwnPropertyDescriptor(Blob.prototype,'size').get,nameGet=Object.getOwnPropertyDescriptor(File.prototype,'name').get,asyncFn=Object.getPrototypeOf(async function(){});
function fileIdentity(f,suffix,cap){if(!f||Object.getPrototypeOf(f)!==File.prototype||Reflect.ownKeys(f).some(k=>typeof k==='string'&&['size','name','arrayBuffer','slice'].includes(k))||f.arrayBuffer!==read)fail();const size=sizeGet.call(f),name=nameGet.call(f);if(size<22||size>cap||!name.toLowerCase().endsWith(suffix))fail();return {name,size}}
const idKeys=['sha256','slideNumber','slidePart','frameId','chartPart','workbookPart'];
function physicalIdentity(i){
 if(!fields(i,idKeys)||!sha(i.sha256)||!Number.isSafeInteger(i.slideNumber)||i.slideNumber<1||i.slideNumber>30||typeof i.frameId!=='string'||!/^[1-9]\d*$/.test(i.frameId)||typeof i.slidePart!=='string'||!/^ppt\/slides\/slide[1-9]\d*\.xml$/.test(i.slidePart)||typeof i.chartPart!=='string'||!/^ppt\/charts\/chart[1-9]\d*\.xml$/.test(i.chartPart)||typeof i.workbookPart!=='string'||!/^ppt\/embeddings\/Microsoft_Excel_Worksheet(?:[1-9]\d*)?\.xlsx$/.test(i.workbookPart))fail();
 return i
}
function binding(v,refs){
 if(!fields(v,['callout','ordinary']))fail();
 const raw=canonical(v,0,{left:50000},refs),t=JSON.parse(raw),a=physicalIdentity(t.callout?.chart?.identity),b=physicalIdentity(t.ordinary?.identity),j=t.callout?.body?.identity;
 const owned=[a.slidePart,a.chartPart,a.workbookPart,b.slidePart,b.chartPart,b.workbookPart];
 if(a.sha256!==b.sha256||a.slideNumber===b.slideNumber||new Set(owned.map(x=>x.toLowerCase())).size!==6||j?.sha256!==a.sha256||j.slideNumber!==a.slideNumber||j.slidePart!==a.slidePart)fail();
 return freeze(t)
}
const held=()=>Object.freeze({status:'held',canApply:false,reason:'Exact two calculated charts and fixed callout review unavailable. No copy produced.'});
const latest=new WeakMap(),receipts=new WeakMap(),bytesEqual=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
function archive(b,cap=expanded){const z=Imported.archive(b,cap),names=[...z.entries.keys()];if(names.length>2000||new Set(names.map(n=>n.toLowerCase())).size!==names.length||[...z.entries.values()].reduce((n,e)=>n+e.size,0)>cap)fail();return z}
async function delta(a,b,changed,check,cap=expanded,expected){
 const names=[...a.entries.keys()].sort(),wanted=new Set(changed);if(wanted.size!==changed.length||changed.some(n=>!a.entries.has(n)||n.endsWith('/'))||!same(names,[...b.entries.keys()].sort()))fail();
 let untouched=0;for(const n of names){check();const x=await a.part(n,cap),y=await b.part(n,cap);check();const equal=bytesEqual(x,y);if(wanted.has(n)?equal:!equal)fail();if(wanted.has(n)&&expected&&!bytesEqual(y,expected.get(n)))fail();if(equal)untouched++}return untouched
}
function intact(e){try{
 const refs=[],bound=binding(e.input,refs);
 return latest.get(e.original)===e&&dense(e.sources,2)&&dense(e.raws,2)&&e.sources.every((s,i)=>s===e.sourceRefs[i]&&same(fileIdentity(s,'.xlsx',sourceLimit),e.sourceIds[i]))&&e.raws.every((r,i)=>r===e.rawCopies[i])&&same(fileIdentity(e.original,'.pptx',limit),e.originalId)&&same(bound,e.bound)&&refs.length===e.refs.length&&refs.every((r,i)=>r===e.refs[i])&&(!e.approvalGuard||e.approvalGuard())
}catch{return false}}
function current(e){try{return intact(e)&&e.owner()===true&&intact(e)}catch{return false}}
const check=e=>{if(!current(e))fail()};
const partSet=(i,body=false)=>[i.chartPart,i.workbookPart,...(body?[i.slidePart]:[])];
function withoutSHA(v){const {sha256,...o}=v;return o}
function comparePlan(v){const {identity,coverage,...rest}=v;return {...rest,identity:withoutSHA(identity)}}
function expectedPlan(old,candidates){const x=clone(comparePlan(old));for(const v of candidates){if(v.kind==='bodyText')continue;const s=x.series[0];if(!s||!Number.isSafeInteger(v.rowIndex)||v.rowIndex<0||v.rowIndex>=s.values.length||s.categories[v.rowIndex]!==v.category||!Object.is(s.values[v.rowIndex],v.before)||s.sourceErrors[v.rowIndex]!==null)fail();s.values[v.rowIndex]=v.after}return x}
async function proveChart(file,zip,bound,withBody,e){
 const i=withBody?bound.chart.identity:bound.identity,b=withBody?bound.chart:bound,frameResult=await Revision.listChartFrames(file,i.slideNumber);check(e);
 const f=frameResult.frames[0];if(frameResult.hidden||frameResult.sha256!==i.sha256||frameResult.frames.length!==1||!f?.supported||f.chartType||!f.geometry||!f.placement||!same(i, Object.fromEntries(idKeys.map(k=>[k,f.identity[k]])))||withBody&&(!same(f.identity,b.frameIdentity)||!same(f.geometry,b.geometry)))fail();
 const doc=await zip.xml(i.chartPart),bars=Array.from(doc.getElementsByTagNameNS(C,'barChart')),direct=(v,k)=>Array.from(v.children).filter(n=>n.namespaceURI===C&&n.localName===k);check(e);
 if(doc.namespaceURI!==C||bars.length!==1||direct(bars[0],'barDir').length!==1||direct(bars[0],'barDir')[0].getAttribute('val')!=='col'||direct(bars[0],'grouping').length!==1||direct(bars[0],'grouping')[0].getAttribute('val')!=='clustered')fail();
 const plan=await (withBody?Revision.previewFrame(file,f.identity):Revision.preview(file,i.slideNumber));check(e);
 const exact=await (withBody?Mixed.withSameSlide.chartSeries(file,f.identity,f.geometry):Mixed.chartSeries(file,f.identity,f.geometry));check(e);
 if(plan.hidden||plan.valueConstraint||!same(plan.identity,withBody?f.identity:i)||!same(exact.identity,i)||!same(exact.frameIdentity,f.identity)||!same(exact.geometry,f.geometry)||plan.series.length!==1||exact.series.length!==1)fail();
 const s=plan.series[0],x=exact.series[0];if(s.id!==b.seriesId||s.name!==b.seriesName||s.formula!==b.formula||x.id!==s.id||x.name!==s.name||x.formula!==s.formula||!same(s.values,x.values)||!same(s.categories,x.categories)||s.sourceErrors.some(v=>v!==null)||s.values.some(v=>!Revision.validNativeNumber(v)||Object.is(v,-0)))fail();
 return {plan,frame:f,exact}
}
async function prepare(e){
 check(e);const bytes=new Uint8Array(await read.call(e.original));check(e);
 const originalSHA=await digest(bytes);check(e);if(bytes.length!==e.originalId.size||originalSHA!==e.bound.callout.chart.identity.sha256)fail();
 const zip=archive(bytes),sourceHashes=[];
 for(let k=0;k<2;k++){const b=new Uint8Array(await read.call(e.sources[k]));check(e);if(b.length!==e.sourceIds[k].size)fail();sourceHashes.push(await digest(b));check(e)}
 if(sourceHashes[0]===sourceHashes[1])fail();
 const first=await proveChart(e.original,zip,e.bound.callout,true,e),second=await proveChart(e.original,zip,e.bound.ordinary,false,e);check(e);
 const firstReview=await Callout.review(e.original,e.sources[0],e.raws[0],e.input.callout,e.childCurrent,{JSZip:e.Zip});check(e);
 const secondReview=await Ordinary.review(e.original,e.sources[1],e.raws[1],e.input.ordinary,e.childCurrent);check(e);
 if([firstReview,secondReview].some((r,i)=>r.status!=='review-required'||r.canApply!==false||r.source.sourceSHA256!==sourceHashes[i]||r.source.sourceBytes!==e.sourceIds[i].size||!r.candidates.length||r.candidates.some(c=>c.checked!==false)))fail();
 const entries=[{mode:'callout',review:firstReview,proof:first,identity:e.bound.callout.chart.identity},{mode:'ordinary',review:secondReview,proof:second,identity:e.bound.ordinary.identity}];
 if(firstReview.candidates.filter(c=>c.kind==='bodyText').length!==1||firstReview.candidates.filter(c=>c.kind==='seriesValue').length<1||secondReview.candidates.some(c=>c.kind!==undefined)||!same(firstReview.originalIdentity,entries[0].identity)||!same(secondReview.originalIdentity,entries[1].identity))fail();
 const candidates=entries.flatMap(x=>x.review.candidates.map(c=>({...clone(c),kind:c.kind||'seriesValue',id:x.mode+':'+c.id,target:x.mode,slideNumber:x.identity.slideNumber})));
 if(new Set(candidates.map(c=>c.id)).size!==candidates.length)fail();
 const proposal=freeze({kind,status:'review-required',canApply:false,originalSHA256:originalSHA,targets:entries.map(x=>({mode:x.mode,identity:clone(x.identity),source:clone(x.review.source),summary:clone(x.review.summary),...(x.mode==='callout'?{bodyIdentity:clone(x.review.bodyIdentity),narrative:clone(x.review.narrative)}:{})})),candidates,warning:'Approve every changed D row on both original charts and the one fixed body together. All other original text and parts remain unchanged. Unit, scale and periods are declarations; no source formulas or input operands enter the copy.'});
 if(await digest(await read.call(e.original))!==originalSHA)fail();check(e);
 return {zip,bytes,entries,proposal,sourceHashes}
}
async function review(original,sources,raws,input,owner,{JSZip=root.JSZip}={}){
 try{
  if(!original||typeof original!=='object')fail();latest.delete(original);
  if(typeof owner!=='function'||Object.getPrototypeOf(owner)===asyncFn||!dense(sources,2)||!dense(raws,2)||sources[0]===sources[1]||sources.includes(original)||raws.some(r=>typeof r!=='string'||r.length>4096)||!JSZip||typeof JSZip.loadAsync!=='function')fail();
  const refs=[],bound=binding(input,refs),e={original,sources,raws,input,owner,Zip:JSZip,refs,bound,originalId:fileIdentity(original,'.pptx',limit),sourceRefs:sources.slice(),sourceIds:sources.map(s=>fileIdentity(s,'.xlsx',sourceLimit)),rawCopies:raws.slice()};
  e.childCurrent=()=>current(e);latest.set(original,e);const r=await prepare(e);check(e);e.prepared=r;receipts.set(r.proposal,e);return r.proposal
 }catch{return held()}
}
function approvals(v,e){
 if(!fields(v,['approved','approveUnchangedText','selectedIds','current'])||v.approved!==true||v.approveUnchangedText!==true||v.current!==e.owner||!dense(v.selectedIds,v.selectedIds?.length)||!v.selectedIds.length||v.selectedIds.length>201)fail();
 return Source.validateApprovalIds(v.selectedIds,e.prepared.proposal.candidates.map(c=>c.id),{requireAll:true})
}
async function childDelta(fresh,entry,result,check,map){
 const i=entry.identity,wanted=partSet(i,entry.mode==='callout');
 if(result.status!=='revised'||result.canApply!==false||result.sourceSHA256!==entry.review.source.sourceSHA256||!same(result.changedParts,wanted)||!dense(result.changedWorkbookParts,1)||!/^xl\/worksheets\/sheet[1-9]\d*\.xml$/.test(result.changedWorkbookParts[0])||!(result.file instanceof Blob)||result.file.size>limit||!sha(result.sha256))fail();
 const bytes=new Uint8Array(await result.file.arrayBuffer());check();if(await digest(bytes)!==result.sha256)fail();check();
 const z=archive(bytes),outer=await delta(fresh.zip,z,wanted,check);if(outer!==result.verifiedUnchangedParts)fail();
 const oldInner=archive(await fresh.zip.part(i.workbookPart,expanded),innerLimit),newInner=archive(await z.part(i.workbookPart,expanded),innerLimit),inner=await delta(oldInner,newInner,result.changedWorkbookParts,check,innerLimit);check();
 if(inner!==result.verifiedUnchangedWorkbookParts)fail();
 for(const part of wanted){if(map.has(part))fail();map.set(part,await z.part(part,expanded));check()}
 return {mode:entry.mode,slideNumber:i.slideNumber,sourceSHA256:result.sourceSHA256,projectionSHA256:entry.review.source.projectionSHA256,changedParts:wanted,changedWorkbookParts:result.changedWorkbookParts.slice(),verifiedUnchangedWorkbookParts:inner}
}
async function revise(receipt,options,{JSZip=root.JSZip}={}){
 const e=receipts.get(receipt);receipts.delete(receipt);
 try{
  if(!e||JSZip!==e.Zip)fail();const selection=options.selectedIds,ids=approvals(options,e);e.approvalGuard=()=>selection===options.selectedIds&&same(ids,approvals(options,e));
  const valid=()=>check(e);valid();
  const fresh=await prepare(e);valid();if(!same(fresh.proposal,e.prepared.proposal))fail();
  const retained=new Map(),reports=[];
  // Each child consumes its private approved receipt against the SAME original.
  // This never downloads or uses a first child copy as the next child's input.
  for(const entry of fresh.entries){
   const local=ids.filter(s=>s.startsWith(entry.mode+':')).map(s=>s.slice(entry.mode.length+1)),opts={approved:true,approveUnchangedText:true,selectedIds:local,current:e.childCurrent};
   const result=await (entry.mode==='callout'?Callout:Ordinary).revise(entry.review,opts,{JSZip});valid();
   reports.push(await childDelta(fresh,entry,result,valid,retained));valid()
  }
  const wanted=reports.flatMap(r=>r.changedParts);if(wanted.length!==5||retained.size!==5||new Set(wanted.map(n=>n.toLowerCase())).size!==5)fail();
  const writer=await JSZip.loadAsync(fresh.bytes);valid();
  for(const [name,bytes] of retained){if(!writer.file(name))fail();writer.file(name,bytes,{createFolders:false})}
  const combined=await writer.generateAsync({type:'uint8array',compression:'DEFLATE'});valid();if(combined.length>limit)fail();
  const finalZip=archive(combined),verifiedUnchangedParts=await delta(fresh.zip,finalZip,wanted,valid,expanded,retained);valid();
  const finalSHA=await digest(combined),finalFile=new File([combined],e.originalId.name,{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'});valid();
  for(let k=0;k<2;k++){
   const entry=fresh.entries[k],r=reports[k],i=entry.identity,oldInner=archive(await fresh.zip.part(i.workbookPart,expanded),innerLimit),newInner=archive(await finalZip.part(i.workbookPart,expanded),innerLimit);
   if(await delta(oldInner,newInner,r.changedWorkbookParts,valid,innerLimit)!==r.verifiedUnchangedWorkbookParts)fail();valid();
   const b=clone(e.bound[entry.mode]),withBody=entry.mode==='callout';
   if(withBody){b.chart.identity.sha256=b.chart.frameIdentity.sha256=b.body.identity.sha256=finalSHA}else b.identity.sha256=finalSHA;
   const proof=await proveChart(finalFile,finalZip,b,withBody,e);valid();
   if(!same(comparePlan(proof.plan),expectedPlan(entry.proof.plan,entry.review.candidates))||!same(withoutSHA(proof.frame.identity),withoutSHA(entry.proof.frame.identity))||!same(proof.frame.geometry,entry.proof.frame.geometry)||!same(proof.frame.placement,entry.proof.frame.placement)||!same(proof.exact.series[0].cells,entry.proof.exact.series[0].cells))fail();
   if(withBody){const exactBody=await Mixed.withSameSlide.bodyTarget(finalFile,b.body.identity,b.chart.frameIdentity,b.chart.geometry);valid();const body=entry.review.candidates.find(c=>c.kind==='bodyText');if(!same(exactBody.identity,b.body.identity)||!same(exactBody.placement,b.body.placement)||!same(exactBody.target,{...b.body.target,text:body.after}))fail()}
  }
  if(await digest(await read.call(e.original))!==fresh.proposal.originalSHA256)fail();valid();
  for(let k=0;k<2;k++){if(await digest(await read.call(e.sources[k]))!==fresh.sourceHashes[k])fail();valid()}
  return Object.freeze({status:'revised',canApply:false,file:new Blob([combined],{type:finalFile.type}),sha256:finalSHA,changedParts:Object.freeze(wanted),verifiedUnchangedParts,reports:freeze(reports)})
 }catch{return held()}
}
const api=Object.freeze({review,revise});if(common)module.exports=api;else root.ChartformNativeTwoCalculatedCallout=api;
})(globalThis);
