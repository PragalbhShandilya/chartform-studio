// Local calculated D-only source -> one original native clustered column chart
// and one physically separate simple body on the SAME visible slide. The
// existing mixed engine owns exact package/geometry/lexical proofs.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports,Calculated=common?require('./xlsx-calculated-chart.js'):root.ChartformCalculatedWorksheetChart,Revision=common?require('./pptx-revise.js'):root.PptxRevision,Source=common?require('./pptx-native-source.js'):root.PptxNativeSource,Imported=common?require('./pptx-import.js'):root.PptxImport,Mixed=common?require('./pptx-native-mixed.js'):root.PptxNativeMixed;
const MiB=1024*1024,limit=8*MiB,expanded=24*MiB,sourceLimit=2*MiB,kind='nativeCalculatedCalloutReview',C='http://schemas.openxmlformats.org/drawingml/2006/chart';
const fail=()=>{throw Error('Exact calculated chart and fixed callout review unavailable.')},own=(v,k)=>Object.hasOwn(v,k),fields=(v,ks)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===ks.length&&ks.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
const dense=(v,n)=>Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length===n&&Reflect.ownKeys(v).length===n+1&&Array.from({length:n},(_,i)=>Object.getOwnPropertyDescriptor(v,String(i))).every(d=>d?.enumerable&&own(d,'value'));
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v},safe=(s,n=160)=>typeof s==='string'&&s.length>0&&s.length<=n&&s===s.trim()&&!/[\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(s)&&/[^\p{White_Space}\p{M}⠀]/u.test(s),label=s=>safe(s,120)&&!/[—:(){}]/u.test(s),period=s=>typeof s==='string'&&/^(?:FY)?[1-9]\d{3}(?:-Q[1-4])?$/.test(s);
const sha=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s),digest=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
function canonical(v,depth=0,b={left:30000}){
 if(--b.left<0||depth>24)fail();
 if(v===null||typeof v==='boolean'||typeof v==='string'&&v.length<=12000||typeof v==='number'&&Number.isFinite(v)&&!Object.is(v,-0))return JSON.stringify(v);
 if(Array.isArray(v)&&v.length<=1000&&dense(v,v.length))return '['+v.map(x=>canonical(x,depth+1,b)).join(',')+']';
 if(v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===Object.keys(v).length&&Object.keys(v).every(k=>own(Object.getOwnPropertyDescriptor(v,k),'value')))return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(Object.getOwnPropertyDescriptor(v,k).value,depth+1,b)).join(',')+'}';
 fail()
}
const same=(a,b)=>canonical(a)===canonical(b),clone=v=>JSON.parse(canonical(v));
const read=Blob.prototype.arrayBuffer,sizeGet=Object.getOwnPropertyDescriptor(Blob.prototype,'size').get,nameGet=Object.getOwnPropertyDescriptor(File.prototype,'name').get,asyncFn=Object.getPrototypeOf(async function(){});
function fileIdentity(f,suffix,cap){if(!f||Object.getPrototypeOf(f)!==File.prototype||Reflect.ownKeys(f).some(k=>typeof k==='string'&&['size','name','arrayBuffer','slice'].includes(k))||f.arrayBuffer!==read)fail();const size=sizeGet.call(f),name=nameGet.call(f);if(size<22||size>cap||!name.toLowerCase().endsWith(suffix))fail();return {name,size}}
const idKeys=['sha256','slideNumber','slidePart','frameId','chartPart','workbookPart'],bodyKeys=['kind','sha256','slideNumber','slidePart','slideRelId','shapeId','placeholderType','paragraphIndex'];
function binding(v){
 if(!fields(v,['chart','body','chartUnit','chartScale','chartPeriod','oldPeriod','category','confirmBasis']))fail();
 const t=clone(v),c=t.chart,b=t.body,i=c?.identity,f=c?.frameIdentity,j=b?.identity;
 if(!fields(c,['identity','frameIdentity','geometry','seriesId','seriesName','formula'])||!fields(i,idKeys)||!fields(f,[...idKeys,'chartRelId'])||!same(i,Object.fromEntries(idKeys.map(k=>[k,f[k]])))||!sha(i.sha256)||!Number.isInteger(i.slideNumber)||i.slideNumber<1||i.slideNumber>30||!['slidePart','frameId','chartPart','workbookPart'].every(k=>safe(i[k],500))||!safe(f.chartRelId,100)||!fields(c.geometry,['x','y','w','h','slideWidth','slideHeight'])||!Object.values(c.geometry).every(Number.isSafeInteger)||!safe(c.seriesId)||!label(c.seriesName)||!safe(c.formula,500))fail();
 if(!fields(b,['identity','placement','target'])||!fields(j,bodyKeys)||j.kind!=='slideBody'||j.placeholderType!=='body'||j.paragraphIndex!==0||!safe(j.shapeId)||!safe(j.slideRelId)||j.sha256!==i.sha256||j.slideNumber!==i.slideNumber||j.slidePart!==i.slidePart||!fields(b.placement,['x','y','width','height'])||!Object.values(b.placement).every(Number.isFinite)||!fields(b.target,['kind','shapeId','paragraphIndex','text','supported'])||b.target.kind!=='body'||b.target.shapeId!==j.shapeId||b.target.paragraphIndex!==0||b.target.supported!==true||!safe(b.target.text,250))fail();
 if(!['USD','EUR','GBP','INR'].includes(t.chartUnit)||![1,1000,1000000,1000000000].includes(t.chartScale)||!period(t.chartPeriod)||!period(t.oldPeriod)||t.oldPeriod===t.chartPeriod||!label(t.category)||t.confirmBasis!==true)fail();
 return freeze(t)
}
function callout(metric,category,v,unit,scale,p){
 if(!label(metric)||!label(category)||!Revision.validNativeNumber(v)||Object.is(v,-0)||Revision.parseNumericEdit(String(v))!==v)fail();
 const text=metric+' — '+category+': '+String(v)+' '+unit+' × '+String(scale)+' ('+p+')';if(!safe(text,250))fail();return text
}
const latest=new WeakMap(),receipts=new WeakMap(),held=()=>Object.freeze({status:'held',canApply:false,reason:'Exact calculated chart and fixed callout review unavailable. No copy produced.'});
function intact(e){try{return latest.get(e.original)===e&&same(binding(e.input),e.bound)&&e.input.chart===e.chart&&e.input.body===e.body&&e.input.chart.identity===e.chartIdentity&&e.input.chart.frameIdentity===e.frameIdentity&&e.input.body.identity===e.bodyIdentity&&same(fileIdentity(e.original,'.pptx',limit),e.originalId)&&same(fileIdentity(e.source,'.xlsx',sourceLimit),e.sourceId)}catch{return false}}
function current(e){try{return intact(e)&&e.current()===true&&intact(e)}catch{return false}}
const check=e=>{if(!current(e))fail()};
async function originalArchive(e){
 const bytes=new Uint8Array(await read.call(e.original));check(e);if(bytes.length!==e.originalId.size||await digest(bytes)!==e.bound.chart.identity.sha256)fail();
 const z=Imported.archive(bytes,expanded),names=[...z.entries.keys()];if(new Set(names.map(n=>n.toLowerCase())).size!==names.length||[...z.entries.values()].reduce((n,p)=>n+p.size,0)>expanded)fail();
 const doc=await z.xml(e.bound.chart.identity.chartPart),bars=Array.from(doc.getElementsByTagNameNS(C,'barChart')),direct=(v,k)=>Array.from(v.children).filter(n=>n.namespaceURI===C&&n.localName===k);
 if(doc.namespaceURI!==C||bars.length!==1||direct(bars[0],'barDir').length!==1||direct(bars[0],'barDir')[0].getAttribute('val')!=='col'||direct(bars[0],'grouping').length!==1||direct(bars[0],'grouping')[0].getAttribute('val')!=='clustered')fail();
 return z
}
const cell=v=>'"'+String(v).replace(/"/g,'""')+'"';
async function prepare(e,Zip){
 check(e);const t=e.bound,c=t.chart,b=t.body,engine=Mixed?.withSameSlide;if(!engine||!Zip||typeof Zip.loadAsync!=='function')fail();
 await originalArchive(e);check(e);
 const frame=await Revision.listChartFrames(e.original,c.identity.slideNumber);check(e);
 if(frame.hidden||frame.frames.length!==1||!frame.frames[0].supported||frame.frames[0].chartType||!same(frame.frames[0].identity,c.frameIdentity)||!same(frame.frames[0].geometry,c.geometry))fail();
 const exact=await engine.chartSeries(e.original,c.frameIdentity,c.geometry);check(e);
 const planRaw=await Revision.previewFrame(e.original,c.frameIdentity);check(e);
 if(planRaw.hidden||planRaw.valueConstraint||!same(planRaw.identity,c.frameIdentity)||!same(exact.identity,c.identity)||!same(exact.frameIdentity,c.frameIdentity)||!same(exact.geometry,c.geometry)||planRaw.series.length!==1||exact.series.length!==1)fail();
 const plan={...planRaw,identity:exact.identity},s=plan.series[0],x=exact.series[0];
 if(s.id!==c.seriesId||s.name!==c.seriesName||s.formula!==c.formula||x.id!==s.id||x.name!==s.name||x.formula!==s.formula||!same(s.values,x.values)||!same(s.categories,x.categories)||s.sourceErrors.some(v=>v!==null)||s.values.some(v=>!Revision.validNativeNumber(v)||Object.is(v,-0)))fail();
 const body=await engine.bodyTarget(e.original,b.identity,c.frameIdentity,c.geometry);check(e);if(!same(body,b))fail();
 const rebuilt=await Calculated.projectReview(e.source,e.raw);check(e);const d=rebuilt.projection,a=d.queryAudit.calculatedWorksheet;
 if(d.headers[1]!==c.seriesName||a.unit!==t.chartUnit||a.scale!==t.chartScale||a.period!==t.chartPeriod||!same(s.categories,d.rows.map(r=>r[0])))fail();
 const mapping={seriesId:c.seriesId,seriesName:c.seriesName,formula:c.formula,sourceKey:d.headers[0],sourceMetric:d.headers[1],chartUnit:d.yTitle,sourceUnit:d.yTitle,chartPeriod:a.period,sourcePeriod:a.period},csv=[d.headers,...d.rows].map(r=>r.map(cell).join(',')).join('\n');
 const projection=await Source.preview(plan,csv,mapping);check(e);
 if(!projection.candidates.length||projection.summary.matched!==d.rows.length||projection.summary.changed+projection.summary.unchanged!==d.rows.length||projection.candidates.some(v=>v.checked!==false||v.sourceColumn!==2||v.sourceRecord!==v.rowIndex+2||v.category!==d.rows[v.rowIndex][0]||!Object.is(v.after,d.rows[v.rowIndex][1])))fail();
 const picked=projection.candidates.filter(v=>v.category===t.category);if(picked.length!==1)fail();const anchor=picked[0],before=callout(c.seriesName,t.category,anchor.before,t.chartUnit,t.chartScale,t.oldPeriod),after=callout(c.seriesName,t.category,anchor.after,t.chartUnit,t.chartScale,t.chartPeriod);
 if(before!==b.target.text||before===after)fail();
 const mixedInput={chart:{...c,edits:projection.candidates.map(v=>({rowIndex:v.rowIndex,expected:v.before,value:v.after}))},body:{...b,value:after}},mixed=await engine.preview(e.original,mixedInput,{JSZip:Zip});check(e);
 if(mixed.originalSHA256!==c.identity.sha256||mixed.candidates.length!==projection.candidates.length+1||mixed.candidates.some(v=>v.checked!==false))fail();
 const candidates=projection.candidates.map(v=>{const id='chart:'+c.identity.slideNumber+':'+c.seriesId+':'+v.rowIndex,m=mixed.candidates.find(k=>k.id===id);if(!m||m.kind!=='seriesValue'||m.seriesName!==c.seriesName||m.category!==v.category||!Object.is(m.before,v.before)||!Object.is(m.after,v.after)||m.cell!==x.cells[v.rowIndex])fail();return {id,kind:'seriesValue',checked:false,category:v.category,rowIndex:v.rowIndex,sourceCell:'D'+v.sourceRecord,targetCell:m.cell,before:v.before,after:v.after}});
 const bodyId='body:'+b.identity.slideNumber+':'+b.identity.shapeId,bodyCandidate=mixed.candidates.find(v=>v.id===bodyId);if(!bodyCandidate||bodyCandidate.kind!=='bodyText'||bodyCandidate.before!==before||bodyCandidate.after!==after)fail();
 candidates.push({id:bodyId,kind:'bodyText',checked:false,category:t.category,sourceCell:'D'+anchor.sourceRecord,before,after});
 const proposal=freeze({kind,status:'review-required',canApply:false,originalIdentity:clone(c.identity),frameIdentity:clone(c.frameIdentity),bodyIdentity:clone(b.identity),source:{...clone(a),projectionSHA256:projection.sourceSHA256,projectionBasis:'Generated D-only decoded text, not uploaded CSV.'},summary:clone(projection.summary),narrative:{template:'metric-category-value-unit-scale-period-v1',category:t.category,unit:t.chartUnit,scale:t.chartScale,oldPeriod:t.oldPeriod,newPeriod:t.chartPeriod,sourceCell:'D'+anchor.sourceRecord},candidates,warning:'Unit, scale and periods are user declarations, not independent evidence. All other original text remains unchanged. No source formulas or input precedent amounts enter the copy.'});
 if(await digest(await read.call(e.source))!==a.sourceSHA256||await digest(await read.call(e.original))!==c.identity.sha256)fail();check(e);
 return {engine,plan,projection,mixedInput,mixed,proposal}
}
async function review(original,source,raw,input,ownerCurrent,{JSZip=root.JSZip}={}){
 try{if(!original||typeof original!=='object')fail();latest.delete(original);if(typeof ownerCurrent!=='function'||Object.getPrototypeOf(ownerCurrent)===asyncFn||typeof raw!=='string'||raw.length>4096||original===source)fail();
  const bound=binding(input),e={original,source,raw,input,bound,chart:input.chart,body:input.body,chartIdentity:input.chart.identity,frameIdentity:input.chart.frameIdentity,bodyIdentity:input.body.identity,originalId:fileIdentity(original,'.pptx',limit),sourceId:fileIdentity(source,'.xlsx',sourceLimit),current:ownerCurrent,Zip:JSZip};latest.set(original,e);const r=await prepare(e,JSZip);check(e);e.prepared=r;receipts.set(r.proposal,e);return r.proposal
 }catch{return held()}
}
function approvals(v,e){
 if(!fields(v,['approved','approveUnchangedText','selectedIds','current'])||v.approved!==true||v.approveUnchangedText!==true||v.current!==e.current||!dense(v.selectedIds,v.selectedIds?.length)||!v.selectedIds.length||v.selectedIds.length>101)fail();
 return Source.validateApprovalIds(v.selectedIds,e.prepared.proposal.candidates.map(c=>c.id),{requireAll:true})
}
async function revise(receipt,options,{JSZip=root.JSZip}={}){
 const e=receipts.get(receipt);receipts.delete(receipt);
 try{if(!e||JSZip!==e.Zip)fail();const ids=approvals(options,e),selection=options.selectedIds,valid=()=>{check(e);if(selection!==options.selectedIds||!same(ids,approvals(options,e)))fail()};
  valid();const fresh=await prepare(e,JSZip);valid();if(!same(fresh.proposal,e.prepared.proposal))fail();
  const stage=await fresh.engine.stageSelection(e.original,fresh.mixedInput,fresh.mixed,ids);valid();
  const result=await fresh.engine.revise(e.original,fresh.mixedInput,fresh.mixed,stage,{approveAll:true,JSZip});valid();
  const c=e.bound.chart,b=e.bound.body,parts=[c.identity.chartPart,c.identity.workbookPart,b.identity.slidePart];
  if(!same(result.changedParts,parts)||result.changedWorkbookParts.length!==1||!(result.file instanceof Blob)||result.file.size>limit||!sha(result.sha256)||await digest(await result.file.arrayBuffer())!==result.sha256)fail();
  const revised=new File([result.file],e.originalId.name,{type:result.file.type}),frame={...c.frameIdentity,sha256:result.sha256},after=await Revision.previewFrame(revised,frame);valid();
  const expected=fresh.plan.series[0].values.slice();fresh.projection.candidates.forEach(v=>{expected[v.rowIndex]=v.after});
  if(!same(after.identity,frame)||after.series.length!==1||after.series[0].id!==c.seriesId||!same(after.series[0].categories,fresh.plan.series[0].categories)||!same(after.series[0].values,expected)||after.series[0].sourceErrors.some(v=>v!==null))fail();
  const exactBody=await Revision.chartBody.preview(revised,{...b.identity,sha256:result.sha256},{identity:frame,geometry:c.geometry});valid();
  if(!same(exactBody.identity,{...b.identity,sha256:result.sha256})||!same(exactBody.placement,b.placement)||!same(exactBody.body,{...b.target,text:fresh.mixedInput.body.value}))fail();
  if(await digest(await read.call(e.original))!==c.identity.sha256||await digest(await read.call(e.source))!==fresh.proposal.source.sourceSHA256)fail();valid();
  return Object.freeze({status:'revised',canApply:false,file:result.file,sha256:result.sha256,changedParts:Object.freeze(parts),changedWorkbookParts:Object.freeze(result.changedWorkbookParts.slice()),verifiedUnchangedParts:result.verifiedUnchangedParts,verifiedUnchangedWorkbookParts:result.verifiedUnchangedWorkbookParts,sourceSHA256:fresh.proposal.source.sourceSHA256})
 }catch{return held()}
}
const api=Object.freeze({review,revise});if(common)module.exports=api;else root.ChartformNativeCalculatedCallout=api;
})(globalThis);
