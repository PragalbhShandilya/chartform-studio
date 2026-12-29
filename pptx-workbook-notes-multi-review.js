(function(root){
'use strict';
// Isolated read-only adapter: two distinct ordinary native chart slides, same
// current General XLSX worksheet, one explicitly declared mapping per slide.
// Existing batch parser and native source-note verifier remain authoritative.
const common=typeof module!=='undefined'&&module.exports,Batch=common?require('./pptx-meeting-batch.js'):root.PptxMeetingBatch,C=common?require('./pptx-workbook-notes-review.js'):root.PptxWorkbookNotesReview,encoder=new TextEncoder(),H=async b=>{if(!root.crypto?.subtle)fail('Secure local SHA-256 unavailable.');return [...new Uint8Array(await root.crypto.subtle.digest('SHA-256',b))].map(v=>v.toString(16).padStart(2,'0')).join('')},fail=m=>{throw Error(m)};
function canonical(v,depth=0,b={left:140000}){if(--b.left<0||depth>30)fail('bounded evidence required');if(v===null||typeof v==='boolean'||typeof v==='string'&&v.length<=24000||typeof v==='number'&&Number.isFinite(v)&&!Object.is(v,-0))return JSON.stringify(v);if(Array.isArray(v)&&v.length<=3000&&Reflect.ownKeys(v).length===v.length+1&&Array.from({length:v.length},(_,i)=>Object.getOwnPropertyDescriptor(v,String(i))).every(d=>d?.enumerable&&Object.hasOwn(d,'value')))return '['+v.map(x=>canonical(x,depth+1,b)).join(',')+']';if(v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===Object.keys(v).length&&Object.keys(v).every(k=>Object.hasOwn(Object.getOwnPropertyDescriptor(v,k),'value')))return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k],depth+1,b)).join(',')+'}';fail('invalid evidence')}
const digest=v=>H(encoder.encode(canonical(v))),eq=(a,b)=>canonical(a)===canonical(b),fields=(v,ks)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===ks.length&&ks.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&Object.hasOwn(d,'value')}),freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
async function capture(f,ext,max){if(!f||typeof f.name!=='string'||!f.name.toLowerCase().endsWith(ext)||!Number.isSafeInteger(f.size)||f.size<1||f.size>max||typeof f.arrayBuffer!=='function')fail('current bounded typed input required');const b=await f.arrayBuffer();if(!(b instanceof ArrayBuffer)||b.byteLength!==f.size)fail('file size changed');return {sha:await H(new Uint8Array(b).slice()),file:new File([b],'current'+ext)}}
async function compare(input){
 if(!fields(input,['original','source','targets','notesText','requestEpoch','current']))fail('exact current read-only input required');
 const {original,source,targets,notesText,requestEpoch,current}=input;
 if(!Batch?.propose||!C?.compare||typeof current!=='function'||current()!==true||!Number.isSafeInteger(requestEpoch)||requestEpoch<0)fail('current read-only comparison required');
 if(!Array.isArray(targets)||Object.getPrototypeOf(targets)!==Array.prototype||targets.length!==2||Reflect.ownKeys(targets).length!==3||![0,1].every(i=>{const d=Object.getOwnPropertyDescriptor(targets,String(i));return d?.enumerable&&Object.hasOwn(d,'value')})||!targets.every(t=>fields(t,['plan','selection','mapping','workbook','declarationsConfirmed'])&&t.declarationsConfirmed===true))fail('choose exactly two separately declared current targets');
 const initial=canonical({targets,notesText,requestEpoch}),t=structuredClone(targets),snap=await H(encoder.encode(initial)),MiB=1024*1024,[o,s]=await Promise.all([capture(original,'.pptx',8*MiB),capture(source,'.xlsx',2*MiB)]);
 if(!eq(t[0].selection,t[1].selection)||t[0].mapping.sourceMetric===t[1].mapping.sourceMetric||t[0].mapping.chartPeriod!==t[1].mapping.chartPeriod||t.some(q=>q.plan.identity.sha256!==o.sha||q.selection.sourceSHA256!==s.sha||q.plan.hidden||q.plan.valueConstraint||q.mapping.chartUnit!==q.mapping.sourceUnit||q.mapping.chartPeriod!==q.mapping.sourcePeriod))fail('different or stale scope, source metric or period');
 // No edits/staging. Existing full explicit-line target router refuses unresolved, duplicate,
 // unselected, overlapping and ambiguous lines before either comparison runs.
 const batch=Batch.propose(t.map(q=>({plan:q.plan,mode:'seriesValues',seriesId:q.mapping.seriesId})),notesText);if(batch.candidates.some(v=>[v.evidence.literal,v.evidence.previous?.literal].some(l=>typeof l==='string'&&l.startsWith('-')&&Number(l)===0)))fail('negative-zero literal unsupported in this combined review');const lines=notesText.split(/\r?\n/),results=[],seen=new Set();
 for(const q of t.slice().sort((a,b)=>a.plan.identity.slideNumber-b.plan.identity.slideNumber)){
  const slide=q.plan.identity.slideNumber,selected=batch.candidates.filter(c=>c.slideNumber===slide),local=selected.map(c=>c.text.replace(/^[-*•] (?=(?:Slide|slide) )/u,'')),req={selection:q.selection,mapping:q.mapping,notesText:local.join('\n'),requestEpoch},r=await C.compare(o.file,s.file,q.plan,q.workbook,req);
  if(r.status!=='review'||r.canMerge!==false||r.unresolved.length||r.noteChanged!==selected.length||r.binding.originalSHA256!==o.sha||r.binding.sourceSHA256!==s.sha)fail('whole review held: distinct current changed workbook and note evidence required for each target');
  const noteSeen=new Set(),groups=r.groups.map(g=>{
   if(g.checked!==false||typeof g.targetSha!=='string'||!/^[0-9a-f]{64}$/.test(g.targetSha)||seen.has(g.targetSha)||!eq(g.parts,[q.plan.identity.chartPart,q.plan.identity.workbookPart]))fail('cross-target collision or native scope changed');seen.add(g.targetSha);
   return {...g,slideNumber:slide,proposals:g.proposals.map(p=>{
    if(p.lane==='workbook')return {...p,globalId:'slide-'+slide+':workbook:'+p.id};
    if(p.lane!=='notes')fail('unknown review lane');
    const e=p.evidence,bc=selected[e.line-1],text=bc?.text,offset=/^[-*•] (?=(?:Slide|slide) )/u.test(text||'')?2:0,prev=e.previous?{...e.previous,start:e.previous.start+offset,end:e.previous.end+offset}:undefined,global={literal:e.literal,start:e.start+offset,end:e.end+offset,...(prev?{previous:prev}:{})};
    if(!bc||noteSeen.has(bc.id)||e.id!=='n'+(e.line-1)||p.id!==e.id||e.text!==local[e.line-1]||lines[bc.line-1]!==text||bc.category!==g.category||bc.before!==g.before||bc.after!==p.after||!eq(global,bc.evidence)||text.slice(global.start,global.end)!==global.literal||prev&&text.slice(prev.start,prev.end)!==prev.literal)fail('global literal line evidence differs');
    noteSeen.add(bc.id);return {...p,globalId:'slide-'+slide+':notes:'+bc.id,evidence:{...e,...global,line:bc.line,text,localLine:e.line}};
   })};
  });
  if(noteSeen.size!==selected.length)fail('incomplete global note coverage');
  results.push({slideNumber:slide,identity:q.plan.identity,seriesName:r.seriesName,unit:r.unit,period:r.period,worksheet:r.worksheet,binding:r.binding,groups});
 }
 const ids=results.flatMap(x=>x.groups.flatMap(g=>g.proposals.map(p=>p.globalId)));if(new Set(ids).size!==ids.length)fail('Duplicate global review proposal identity.');
 if(current()!==true||snap!==await digest({targets,notesText,requestEpoch})||(await capture(original,'.pptx',8*MiB)).sha!==o.sha||(await capture(source,'.xlsx',2*MiB)).sha!==s.sha||current()!==true)fail('stale raw inputs or review scope');
 return freeze({kind:'twoSlideWorkbookMeetingReviewOnly',canMerge:false,canStage:false,binding:{originalSHA256:o.sha,sourceSHA256:s.sha,requestEpoch,notesSHA256:await H(encoder.encode(notesText)),targetSHA256:snap},results});
}
const api=Object.freeze({compare});if(common)module.exports=api;else root.PptxWorkbookNotesMultiReview=api;
})(globalThis);
