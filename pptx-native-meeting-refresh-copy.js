// Separate one-shot local native copy. The review-only planner never grants
// permission; this adapter derives a fresh proof from current immutable Files.
(function(root){
'use strict';
const c=typeof module!=='undefined'&&module.exports,P=c?require('./pptx-meeting-refresh-plan.js'):root.PptxMeetingRefreshPlan,R=c?require('./pptx-revise.js'):root.PptxRevision,M=c?require('./pptx-native-mixed.js'):root.PptxNativeMixed,S=c?require('./pptx-native-source-chart-body.js'):root.PptxNativeSourceChartBody,I=c?require('./pptx-import.js'):root.PptxImport;
const MiB=1024*1024,outer=24*MiB,inner=8*MiB,max=8*MiB,type='application/vnd.openxmlformats-officedocument.presentationml.presentation',held=()=>Object.freeze({status:'held',canApply:false,canExport:false,reason:'Current exact meeting copy could not be verified. No copy produced.'}),check=(x)=>{if(!x)throw Error('Exact native proof changed.')},eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v},sameBytes=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]),sha=async b=>[...new Uint8Array(await root.crypto.subtle.digest('SHA-256',b))].map(n=>n.toString(16).padStart(2,'0')).join(''),read=Blob.prototype.arrayBuffer,own=(o,k)=>Object.hasOwn(o,k);
const exact=(v,keys)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
function capture(owner){const s=owner();check(exact(s,['deck','workbook','notes','scope'])&&typeof s.scope==='string'&&s.scope.length<=6000&&[s.deck,s.workbook,s.notes].every(f=>Object.getPrototypeOf(f)===File.prototype&&f.arrayBuffer===read)&&new Set([s.deck,s.workbook,s.notes]).size===3);return {deck:s.deck,workbook:s.workbook,notes:s.notes,scope:s.scope}}
function sameOwner(a,b){return a.deck===b.deck&&a.workbook===b.workbook&&a.notes===b.notes&&a.scope===b.scope}
function arc(bytes,cap){const a=I.archive(bytes,cap),names=[...a.entries.keys()];check(names.length<=2000&&new Set(names.map(n=>n.toLowerCase())).size===names.length&&[...a.entries.values()].reduce((n,e)=>n+e.size,0)<=cap);return a}
async function archiveDiff(a,b,changed,cap,guard){const names=[...a.entries.keys()].sort(),wanted=new Set(changed);check(wanted.size===changed.length&&changed.every(n=>a.entries.has(n)&&!n.endsWith('/'))&&eq(names,[...b.entries.keys()].sort()));let untouched=0;for(const n of names){guard();const same=sameBytes(await a.part(n,cap),await b.part(n,cap));check(wanted.has(n)?!same:same);if(same)untouched++}guard();return untouched}
async function bytes(f,cap,guard){const b=new Uint8Array(await read.call(f));guard();check(b.length===f.size&&b.length<=cap);return b}
async function verifyFiles(state,proof,guard){const b=await bytes(state.deck,max,guard),w=await bytes(state.workbook,2*MiB,guard),n=await bytes(state.notes,24003,guard);const h=await Promise.all([sha(b),sha(w),sha(n)]);guard();check(eq(h,[proof.hashes.deck,proof.hashes.workbook,proof.hashes.notes]));return b}
function createCopyReviewer(owner,{JSZip=root.JSZip}={}){
 let serial=0,active=null;
 const stop=()=>{serial++;active=null};
 function guardOf(state,token){const begin=performance.now();return ()=>{check(token===serial&&performance.now()-begin<120000&&sameOwner(state,capture(owner))&&token===serial)}}
 async function prove(state,guard){
  guard();const p=await P.createReviewer(()=>{guard();return state}).preview();guard();check(p.status==='review-required'&&!p.canApply&&!p.canExport);
  const source=p.source,title=p.actions[0],body=p.actions.at(-1),deltas=p.actions.slice(1,-1);
  check(title.kind==='slideTitle'&&body.kind==='bodyText'&&deltas.length>0&&deltas.every(x=>x.kind==='seriesValue')&&new Set([title.target.slideNumber,source.identity.slideNumber,body.target.slideNumber]).size===3);
  const chartParts=[source.identity.chartPart,source.identity.workbookPart,body.target.slidePart],titleParts=[title.target.slidePart],parts=[...chartParts,...titleParts];
  check(new Set(parts.map(n=>n.toLowerCase())).size===4);
  const originalBytes=await verifyFiles(state,p,guard),original=arc(originalBytes,outer),bodyTarget=await M.bodyTarget(state.deck,body.target),titleTarget=await R.previewSlideTitle(state.deck,title.target.slideNumber);guard();
  check(eq(titleTarget.identity,title.target)&&titleTarget.title.text===title.before&&!titleTarget.hidden&&eq(bodyTarget.identity,body.target)&&eq(bodyTarget.placement,body.placement)&&bodyTarget.target.text===body.before);
  const input={chart:{identity:source.identity,frameIdentity:source.frame,geometry:source.geometry},body:bodyTarget,selection:source.selection,mapping:source.mapping,declarationsConfirmed:true,narrative:{template:'metric-category-value-unit-period-v1',category:body.category,oldPeriod:p.scope.oldPeriod}};
  const child=await S.preview(state.deck,state.workbook,input,{JSZip});guard();
  check(child.originalSHA256===p.hashes.deck&&child.sourceSHA256===p.hashes.workbook&&eq(child.source.summary,source.summary)&&child.candidates.length===deltas.length+1);
  const ids=[];
  for(const delta of deltas){const id='chart:'+source.identity.slideNumber+':'+source.mapping.seriesId+':'+delta.rowIndex,cc=child.candidates.find(x=>x.id===id);check(cc?.kind==='seriesValue'&&cc.checked===false&&cc.category===delta.category&&cc.before===delta.before&&cc.after===delta.after&&cc.cell===delta.targetCell&&'B'+cc.sourceRecord===delta.sourceCell&&cc.sourceColumn===2&&cc.raw===delta.raw);ids.push(id)}
  const bodyId='body:'+body.target.slideNumber+':'+body.target.shapeId,bc=child.candidates.find(x=>x.id===bodyId);
  check(bc?.kind==='bodyText'&&bc.checked===false&&bc.before===body.before&&bc.after===body.after&&bc.sourceCategory===body.category&&'B'+bc.sourceRecord===body.sourceCell&&bc.sourceColumn===2);ids.push(bodyId);
  const titleId='title:'+title.target.slideNumber+':'+title.target.shapeId,all=[titleId,...ids],review=freeze({status:'review-required',kind:'nativeMeetingRefreshCopyReview',canApply:false,canExport:false,proof:p,candidates:p.actions.map((action,i)=>({...action,id:all[i],checked:false})),warnings:['All numeric replacements come only from the fresh exact selected worksheet.','Unchanged rows and other original text are retained. No source truth, layout fit, or general Office compatibility guarantee.']});
  guard();return {p,review,ids,input,child,titleTarget,title,body,parts,chartParts,titleParts,originalBytes,original}
 }
 async function preview(){stop();const token=serial;try{check(typeof owner==='function'&&typeof JSZip?.loadAsync==='function');const state=capture(owner),guard=guardOf(state,token),e=await prove(state,guard);await verifyFiles(state,e.p,guard);guard();active={state,token,e};return e.review}catch{return held()}}
 function approval(o,want){check(exact(o,['approveAll','approveUnchanged','approveOtherText','selectedIds'])&&o.approveAll===true&&o.approveUnchanged===true&&o.approveOtherText===true);const a=o.selectedIds;check(Array.isArray(a)&&Object.getPrototypeOf(a)===Array.prototype&&Reflect.ownKeys(a).length===a.length+1&&a.length===want.length);const values=Array.from({length:a.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(a,String(i));check(d?.enumerable&&own(d,'value')&&typeof d.value==='string');return d.value});check(want.every(id=>values.includes(id))&&new Set(values).size===values.length);return JSON.stringify(values)}
 async function revise(review,options){
  const saved=active;active=null;
  try{check(saved&&review===saved.e.review);const {state,token,e}=saved,ownerGuard=guardOf(state,token),want=e.review.candidates.map(x=>x.id),chosen=approval(options,want),ref=options.selectedIds;
   const guard=()=>{ownerGuard();check(options.selectedIds===ref&&approval(options,want)===chosen);ownerGuard()};
   guard();const f=await prove(state,guard);check(eq(f.review,e.review));guard();
   const stage=await S.stageSelection(state.deck,state.workbook,f.input,f.child,f.ids,{JSZip});guard();
   const m=await S.revise(state.deck,state.workbook,f.input,f.child,stage,{approveAll:true,JSZip});guard();
   const t=await R.reviseSlideTitle(state.deck,{identity:f.titleTarget.identity,change:{kind:'title',target:f.titleTarget.title,value:f.title.after}},{JSZip});guard();
   check(eq(m.changedParts,f.chartParts)&&eq(t.changedParts,f.titleParts)&&m.changedWorkbookParts.length===1&&/^xl\/worksheets\/sheet[1-9]\d*\.xml$/.test(m.changedWorkbookParts[0])&&t.changedWorkbookParts.length===0);
   const [mb,tb]=await Promise.all([bytes(m.file,max,guard),bytes(t.file,max,guard)]);guard();check(await sha(mb)===m.sha256&&await sha(tb)===t.sha256);guard();
   const mz=arc(mb,outer),tz=arc(tb,outer),old=f.original,sheet=m.changedWorkbookParts[0],book=f.chartParts[1],oldInner=arc(await old.part(book,outer),inner),newInner=arc(await mz.part(book,outer),inner);guard();
   check(await archiveDiff(old,mz,f.chartParts,outer,guard)===m.verifiedUnchangedParts&&await archiveDiff(old,tz,f.titleParts,outer,guard)===t.verifiedUnchangedParts);
   const untouchedInner=await archiveDiff(oldInner,newInner,[sheet],inner,guard);check(untouchedInner===m.verifiedUnchangedWorkbookParts);
   const patches=new Map();for(const n of f.chartParts)patches.set(n,await mz.part(n,outer));patches.set(f.titleParts[0],await tz.part(f.titleParts[0],outer));guard();
   const z=await JSZip.loadAsync(f.originalBytes);guard();for(const [n,b] of patches){check(z.file(n)&&!z.file(n).dir);z.file(n,b,{createFolders:false})}
   const output=await z.generateAsync({type:'uint8array',compression:'DEFLATE'});guard();check(output.length<=max);const final=arc(output,outer),untouched=await archiveDiff(old,final,f.parts,outer,guard),outputSHA=await sha(output),file=new File([output],'verified.pptx',{type});guard();
   for(const [n,b] of patches){check(sameBytes(await final.part(n,outer),b));guard()}
   const finalInner=arc(await final.part(book,outer),inner);check(await archiveDiff(oldInner,finalInner,[sheet],inner,guard)===untouchedInner&&sameBytes(await finalInner.part(sheet,inner),await newInner.part(sheet,inner)));guard();
   const p=f.p,fp=await M.chartSeries(file,{...p.source.frame,sha256:outputSHA},p.source.geometry),fb=await M.bodyTarget(file,{...f.body.target,sha256:outputSHA}),ft=await R.previewSlideTitle(file,f.title.target.slideNumber);guard();
   check(fp.series.length===1&&eq(fp.series[0].categories,p.source.rows.map(x=>x.category))&&eq(fp.series[0].values,p.source.rows.map(x=>x.after))&&eq(fp.series[0].cells,p.source.rows.map(x=>x.targetCell))&&eq(fp.identity,{...p.source.identity,sha256:outputSHA})&&eq(fb.identity,{...f.body.target,sha256:outputSHA})&&eq(fb.placement,f.body.placement)&&fb.target.text===f.body.after&&eq(ft.identity,{...f.title.target,sha256:outputSHA})&&ft.title.text===f.title.after&&!ft.hidden);
   await verifyFiles(state,p,guard);guard();return freeze({status:'revised',canApply:false,canExport:false,file:new Blob([output],{type}),sha256:outputSHA,changedParts:f.parts.slice(),changedWorkbookParts:[sheet],verifiedUnchangedParts:untouched,verifiedUnchangedWorkbookParts:untouchedInner})
  }catch{return held()}
 }
 return Object.freeze({preview,revise,cancel:stop})
}
const api=Object.freeze({createCopyReviewer});if(c)module.exports=api;else root.PptxNativeMeetingRefreshCopy=api;
})(globalThis);
