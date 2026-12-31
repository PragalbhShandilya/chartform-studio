// One explicitly selected local wide CSV -> two independently reviewed
// one-metric chart drafts. No implicit aggregation, writes, source refresh,
// provider calls, native PowerPoint/percentage claims or unrelated cell data.
(function(root){
'use strict';
const common=typeof module==='object'&&!!module.exports&&typeof require==='function';
const Source=common?require('./pptx-native-source.js'):root.PptxNativeSource,Revision=common?require('./pptx-revise.js'):root.PptxRevision,Advisor=common?require('./chart-advisor.js'):root.ChartformChartAdvisor;
const proxy=common?require('node:util').types.isProxy:()=>false;
const fail=m=>{throw Error(m)},check=(v,m)=>{if(!v)fail(m)},own=(v,k)=>Object.hasOwn(v,k),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const safe=(v,max=120)=>typeof v==='string'&&v.length>0&&v.length<=max&&v===v.trim()&&/[^\p{White_Space}\p{M}\u2800]/u.test(v)&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v)&&!/^[=+@-]|[{}]{2}/.test(v);
const near=v=>v.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
const catalogRegistry=new WeakMap(),reviewRegistry=new WeakMap(),latestCatalog=new WeakMap(),latestReview=new WeakMap();
const nativeRead=Blob.prototype.arrayBuffer,nativeName=Object.getOwnPropertyDescriptor(File.prototype,'name').get,nativeSize=Object.getOwnPropertyDescriptor(Blob.prototype,'size').get;
const precisionBasis='Existing exact native numeric admission; raw stored chart values, no transformation, conversion, aggregation or inferred percentage formatting.';
const asyncPrototype=Object.getPrototypeOf(async function(){}),types=['bar','horizontal','line'],scales=[1,1000,1000000,1000000000];
function identity(file){
 check(file&&typeof file==='object'&&!proxy(file)&&Object.getPrototypeOf(file)===File.prototype&&!['name','size','arrayBuffer'].some(k=>own(file,k))&&file.arrayBuffer===nativeRead,'Choose an unmodified local CSV File.');
 const name=nativeName.call(file),size=nativeSize.call(file);
 check(safe(name,160)&&!/[\\/:]/.test(name)&&/^.+\.csv$/i.test(name)&&Number.isSafeInteger(size)&&size>0&&size<=1048576&&typeof root.crypto?.subtle?.digest==='function','Choose a local CSV file up to 1 MiB.');
 return {name,size};
}
function identityMatches(file,c){try{return same(identity(file),{name:c.name,size:c.size})}catch{return false}}
async function capture(file){
 const id=identity(file),data=await nativeRead.call(file);
 check(data instanceof ArrayBuffer&&data.byteLength===id.size&&identityMatches(file,id),'CSV identity changed.');
 const bytes=new Uint8Array(data).slice(),hash=await root.crypto.subtle.digest('SHA-256',bytes);
 check(identityMatches(file,id),'CSV identity changed.');
 return {...id,bytes,sha256:Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')};
}
function records(c){
 let text;try{text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(c.bytes)}catch{fail('Invalid UTF-8 CSV.')}
 const table=Source.parseCSV(text),headers=table[0],rows=table.slice(1);
 check(headers.length>=3&&headers.every(h=>safe(h))&&new Set(headers.map(near)).size===headers.length,'Choose exact distinct safe physical headers.');
 check(rows.length>=2&&rows.length<=100,'Use a complete table of 2–100 rows; no truncation.');
 return {headers,rows,bom:text.startsWith('\ufeff')};
}
function matchesFile(c,catalog){return identityMatches(catalogRegistry.get(catalog)?.file,catalog)&&c.name===catalog.name&&c.size===catalog.size&&c.sha256===catalog.sha256}
async function inspect(file){
 identity(file);const token={};latestCatalog.set(file,token);latestReview.delete(file);
 const c=await capture(file),t=records(c);
 check(latestCatalog.get(file)===token,'A newer source inspection replaced this one.');
 const catalog=freeze({kind:'wideCsvReportCatalog',name:c.name,size:c.size,sha256:c.sha256,bom:t.bom,headers:t.headers,rowCount:t.rows.length});
 catalogRegistry.set(catalog,{file,token});return catalog;
}
function record(v,keys,refs,message){
 check(v&&typeof v==='object'&&!proxy(v)&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length,message);refs.push(v);
 return Object.fromEntries(keys.map(k=>{const d=Object.getOwnPropertyDescriptor(v,k);check(d?.enumerable&&own(d,'value'),message);return [k,d.value]}));
}
function list(v,length,refs,message){
 check(Array.isArray(v)&&!proxy(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length===length&&Reflect.ownKeys(v).length===length+1,message);refs.push(v);
 return Array.from({length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(v,String(i));check(d?.enumerable&&own(d,'value'),message);return d.value});
}
function column(i,h,headers){
 check(Number.isSafeInteger(i)&&!Object.is(i,-0)&&i>=0&&i<headers.length&&headers[i]===h,'Choose exact physical columns by header and index.');
}
function planSnapshot(v,headers){
 const refs=[],m=record(v,['category','metrics','snapshot','period','confirmed'],refs,'Declare exactly one category and two metrics, common snapshot and period.');
 check(m.confirmed===true&&safe(m.snapshot,120)&&safe(m.period,120),'Explicitly confirm the common snapshot and reporting period.');
 m.category=record(m.category,['index','header'],refs,'Choose an exact physical category column.');column(m.category.index,m.category.header,headers);
 check(m.category.header.length<=48,'Category header exceeds the supported axis title length.');
 m.metrics=list(m.metrics,2,refs,'Choose two distinct metric plans.').map(v=>{
  const x=record(v,['index','header','chartType','measure','unit','scale','cadence','confirmed'],refs,'Declare each metric separately.');column(x.index,x.header,headers);
  check(x.confirmed===true&&types.includes(x.chartType)&&safe(x.measure,100)&&safe(x.unit,24)&&scales.includes(x.scale),'Confirm each metric, unit, scale and chart type.');
  check(x.chartType==='line'?['year','quarter','month'].includes(x.cadence):x.cadence===null,'Explicit calendar cadence is required for a line only.');
  return x;
 });
 check(new Set([m.category.index,...m.metrics.map(x=>x.index)]).size===3,'Select three distinct physical columns.');
 return {copy:m,refs};
}
const sameSnapshot=(a,b)=>same(a.copy,b.copy)&&a.refs.length===b.refs.length&&a.refs.every((v,i)=>v===b.refs[i]);
function exactValue(raw){
 if(raw==='')return null;
 check(!/^-[0.]+(?:[eE][+-]?\d+)?$/.test(raw),'Negative zero is held; use explicit zero.');
 return Revision.parseNumericEdit(raw);
}
function sourceMetadata(c,t){return {name:c.name,size:c.size,sha256:c.sha256,bom:t.bom,rowCount:t.rows.length,columnCount:t.headers.length,recordOrdinalBasis:'Decoded rectangular CSV records; header = 1, not physical text lines.'}}
function metricSlide(source,m,metric,j,selected){
  const rows=selected.map(x=>[x.category,x.value]),observed=rows.filter(r=>r[1]!==null).length,zero=rows.filter(r=>r[1]===0).length;
  check(observed>0,'Both metric columns need observed numbers.');
  let chronology=null;
  if(metric.chartType==='line'){
   // Reuse the independently reviewed exact calendar guard. No new date
   // parser or line through missing observations and no implicit sort.
   const candidate={chartId:'chart:wide-report-'+(j+1),revision:1,type:'bar',scope:'shared',complete:true,rowCount:rows.length,visible:true,static:true,singleAxis:true,filtered:false,visualOrder:'stored',headers:[m.category.header,metric.header],rows,source:{label:'Reviewed local CSV',note:'',reference:''}};
   const decision=Advisor.review(candidate,{goal:'time',series:[{header:metric.header,measure:metric.measure,unit:metric.unit,scale:metric.scale,period:m.period}],cadence:metric.cadence,whole:null,confirmed:true});
   check(decision.status==='review-required'&&decision.options.some(o=>o.type==='line'),'Line requires complete contiguous declared calendar observations: '+(decision.reason||'held'));
   chronology=decision.evidence.temporal;
  }
  const unitLabel=metric.unit+(metric.scale===1?'':' × '+String(metric.scale).replace(/\B(?=(\d{3})+(?!\d))/g,','));
  const horizontal=metric.chartType==='horizontal';
  const mapping={category:{index:m.category.index,header:m.category.header,columnOrdinal:m.category.index+1},metric:{index:metric.index,header:metric.header,columnOrdinal:metric.index+1,measure:metric.measure,unit:metric.unit,scale:metric.scale},snapshot:m.snapshot,period:m.period,cadence:metric.cadence};
  return {slot:j+1,chartType:metric.chartType,headers:[m.category.header,metric.header],rows,title:metric.measure,xTitle:horizontal?unitLabel:m.category.header,yTitle:horizontal?m.category.header:unitLabel,subtitle:m.period,
   source,mapping,coverage:{observed,missing:rows.length-observed,zero,recordOrdinals:selected.map(x=>x.recordOrdinal)},chronology,evidence:selected};
}
function build(c,t,m){
 const used=new Set([m.category.index,...m.metrics.map(x=>x.index)]),labels=new Set(),cells=[[],[]];
 for(const [i,row] of t.rows.entries()){
  check(row.every((v,j)=>used.has(j)||!/^[\s]*[=+@-]/.test(v)),'Formula-like unrelated field held.');
  const category=row[m.category.index];check(safe(category)&&!labels.has(near(category)),'Category labels are blank, unsafe, repeated or ambiguous.');labels.add(near(category));
  for(const [j,metric] of m.metrics.entries()){
   const raw=row[metric.index],value=exactValue(raw);
   cells[j].push({recordOrdinal:i+2,categoryColumnOrdinal:m.category.index+1,metricColumnOrdinal:metric.index+1,category,raw,value});
  }
 }
 const source=sourceMetadata(c,t);
 const slides=m.metrics.map((metric,j)=>metricSlide(source,m,metric,j,cells[j]));
 return freeze({kind:'wideCsvReportReview',status:'review-required',canApply:false,source,slides,precisionBasis});
}
async function preview(file,catalog,plan){
 const catalogEntry=catalogRegistry.get(catalog);
 check(catalogEntry?.file===file&&latestCatalog.get(file)===catalogEntry.token&&identityMatches(file,catalog),'Review the current exact local wide CSV first.');
 const snapshot=planSnapshot(plan,catalog.headers),token={};latestReview.set(file,token);
 const c=await capture(file);check(matchesFile(c,catalog)&&latestCatalog.get(file)===catalogEntry.token&&latestReview.get(file)===token&&sameSnapshot(planSnapshot(plan,catalog.headers),snapshot),'Current source or plan changed; review again.');
 const t=records(c);check(same(t.headers,catalog.headers)&&t.rows.length===catalog.rowCount&&t.bom===catalog.bom,'Current physical table changed.');
 const result=build(c,t,snapshot.copy);reviewRegistry.set(result,{file,catalog,plan,snapshot,token,used:false});return result;
}
function approvalsSnapshot(options,result){
 const refs=[],o=record(options,['approvals','wholeApproved','current'],refs,'Approve both selected metrics and the whole report.');
 check(o.wholeApproved===true&&typeof o.current==='function'&&Object.getPrototypeOf(o.current)!==asyncPrototype,'Approve both metrics and the whole report.');
 o.approvals=list(o.approvals,2,refs,'Approve both exact metric slots.').map((v,i)=>{
  const a=record(v,['slot','metricIndex','approved'],refs,'Approve both exact metric slots.');
  check(a.slot===i+1&&a.metricIndex===result.slides[i].mapping.metric.index&&a.approved===true,'Approve both exact metric slots.');return a;
 });
 return {copy:{wholeApproved:true,approvals:o.approvals},refs,current:o.current};
}
async function confirm(file,catalog,plan,result,options){
 const e=reviewRegistry.get(result),ce=catalogRegistry.get(catalog);
 check(e&&!e.used&&e.file===file&&e.catalog===catalog&&e.plan===plan&&ce?.file===file&&latestCatalog.get(file)===ce.token&&latestReview.get(file)===e.token,'Review the exact current complete report.');
 const approval=approvalsSnapshot(options,result);
 const current=()=>{try{return latestCatalog.get(file)===ce.token&&latestReview.get(file)===e.token&&identityMatches(file,catalog)&&sameSnapshot(planSnapshot(plan,catalog.headers),e.snapshot)&&sameSnapshot(approvalsSnapshot(options,result),approval)&&approvalsSnapshot(options,result).current===approval.current}catch{return false}};
 check(current(),'Current source, plan or approval changed. Review again.');e.used=true;
 // Consume on an approved attempt, before the asynchronous raw-byte read.
 let scope=false;try{scope=approval.current()}catch{}
 check(scope===true&&current(),'Current report review expired.');
 const c=await capture(file);check(matchesFile(c,catalog)&&current(),'Current report review expired.');
 const t=records(c),recomputed=build(c,t,e.snapshot.copy);check(same(recomputed,result)&&current(),'Current report preview changed.');
 scope=false;try{scope=approval.current()}catch{}
 check(scope===true&&current(),'Current report approval expired.');
 // Only own category+metric data and bounded selected-column provenance
 // remain in each draft. Full lexical review stays private; no unused fields,
 // chart history, source File, or prior approval objects are carried forward.
 const drafts=result.slides.map(({evidence,...slide})=>({...slide,kind:'reviewedWideCsvMetricDraft'}));
 return freeze({kind:'confirmedWideCsvReportDraft',canApply:false,source:result.source,drafts,precisionBasis:result.precisionBasis});
}
// Verifies only one retained selected projection, not the historical two-slot
// plan. Unselected field semantics are not evaluated or emitted. The original
// producer's full-table formula-like-field guard remains unchanged.
function retainedPlan(mapping,chartType){
 const refs=[],m=record(mapping,['category','metric','snapshot','period','cadence'],refs,'Retained metric mapping is incomplete.');
 check(safe(m.snapshot,120)&&safe(m.period,120)&&types.includes(chartType),'Retained chart type or declaration is unsupported.');
 m.category=record(m.category,['index','header','columnOrdinal'],refs,'Retained category mapping is incomplete.');
 const metric=record(m.metric,['index','header','columnOrdinal','measure','unit','scale'],refs,'Retained metric mapping is incomplete.');
 check([m.category,metric].every(x=>Number.isSafeInteger(x.index)&&!Object.is(x.index,-0)&&x.index>=0&&x.index<32&&x.columnOrdinal===x.index+1&&safe(x.header)), 'Retained physical column is invalid.');
 check(m.category.index!==metric.index&&near(m.category.header)!==near(metric.header)&&m.category.header.length<=48&&safe(metric.measure,100)&&safe(metric.unit,24)&&scales.includes(metric.scale),'Retained field or unit declaration is invalid.');
 check(chartType==='line'?['year','quarter','month'].includes(m.cadence):m.cadence===null,'Retained line cadence is incomplete.');
 return {copy:{...m,metric},refs};
}
// Inspect retained selected-only audit consistency using the same declaration,
// numeric, category and temporal rules as the original report generator.
function verifyRetainedMetric(project){
 const refs=[],unsupported='Use an ordinary static unannotated wide CSV metric chart without unsupported bindings.';
 check(project&&Object.getPrototypeOf(project)===Object.prototype&&types.includes(project.type)&&project.infographic==null&&project.motion==='none'&&!project.locked&&!project.skipPresentation&&!project.keepInk&&!project.referenceImage&&project.readout==null&&project.comparisonAnnotation==null&&project.comparisonFrom==null&&project.comparisonTo==null&&!project.comparisonFiltered&&!project.comboSecondaryAxis&&!project.showBases&&!project.webDataEdited&&!project.link&&!project.sourceRetrievedAt&&
 ['markers','overlays','sourceLinks','sourceRows','dataBases','motionElementOrder','hiddenLegends'].every(k=>project[k]===undefined||Array.isArray(project[k])&&!project[k].length)&&['motionElements','partEdits','manualInk','detachedLegends'].every(k=>project[k]==null||typeof project[k]==='object'&&!Reflect.ownKeys(project[k]).length)&&['valueMin','valueMax','xMin','xMax','secondaryMin','secondaryMax'].every(k=>project[k]==null||project[k]===''),unsupported);
 check(project.source==='Reviewed local wide CSV snapshot','Current chart source designation does not match retained wide evidence.');
 const audit=record(project.queryAudit,['wideReport'],refs,'Retained wide audit is incomplete.'),a=record(audit.wideReport,['kind','source','mapping','coverage','chronology','precisionBasis'],refs,'Retained wide audit is incomplete.');
 check(a.kind==='reviewed-wide-csv-metric'&&a.precisionBasis===precisionBasis,'Retained wide evidence basis is inconsistent.');
 const source=record(a.source,['name','size','sha256','bom','rowCount','columnCount','recordOrdinalBasis'],refs,'Retained wide source metadata is incomplete.');
 check(safe(source.name,160)&&!/[\\/:]/.test(source.name)&&/^.+\.csv$/i.test(source.name)&&Number.isSafeInteger(source.size)&&source.size>0&&source.size<=1048576&&typeof source.sha256==='string'&&/^[a-f0-9]{64}$/.test(source.sha256)&&typeof source.bom==='boolean'&&Number.isSafeInteger(source.rowCount)&&source.rowCount>=2&&source.rowCount<=100&&Number.isSafeInteger(source.columnCount)&&source.columnCount>=3&&source.columnCount<=32&&source.recordOrdinalBasis==='Decoded rectangular CSV records; header = 1, not physical text lines.','Retained wide source metadata is invalid.');
 const m=retainedPlan(a.mapping,project.type).copy,metric={...m.metric,chartType:project.type,cadence:m.cadence};
 check(source.columnCount>=Math.max(m.category.columnOrdinal,metric.columnOrdinal),'Retained physical column exceeds recorded table.');
 const headers=list(project.headers,2,refs,'Retained chart headers are incomplete.');
 check(same(headers,[m.category.header,metric.header]),'Retained selected chart headers differ from the mapping.');
 const labels=new Set(),rows=list(project.rows,source.rowCount,refs,'Retained selected chart row count differs from source.'),selected=rows.map((row,i)=>{
  const [category,value]=list(row,2,refs,'Retained selected row is invalid.');
  check(safe(category)&&!labels.has(near(category))&&(value===null||Revision.validNativeNumber(value)&&!Object.is(value,-0)),'Retained category or metric value is invalid.');labels.add(near(category));
  return {recordOrdinal:i+2,category,value};
 });
 const reconstructed=metricSlide(source,m,metric,0,selected),coverage=record(a.coverage,['observed','missing','zero','recordOrdinals'],refs,'Retained selected coverage is incomplete.');
 check(same(list(coverage.recordOrdinals,source.rowCount,refs,'Retained decoded record ordinals are incomplete.'),reconstructed.coverage.recordOrdinals)&&['observed','missing','zero'].every(k=>Object.is(coverage[k],reconstructed.coverage[k])),'Retained selected coverage differs from current chart.');
 if(reconstructed.chronology===null)check(a.chronology===null,'Retained chronology is inconsistent.');
 else {const chrono=record(a.chronology,['cadence','format','first','last','count'],refs,'Retained line chronology is incomplete.');check(Object.keys(chrono).every(k=>Object.is(chrono[k],reconstructed.chronology[k])),'Retained line chronology differs from current chart.')}
 const unit=m.metric.unit+(m.metric.scale===1?'':' × '+String(m.metric.scale));
 check(project.title===reconstructed.title&&project.subtitle===reconstructed.subtitle&&project.xTitle===reconstructed.xTitle&&project.yTitle===reconstructed.yTitle&&project.sourceNote==='Local CSV snapshot · '+unit+' · '+m.period+' (not linked to the source file)','Current chart title, axis or period basis differs from retained wide evidence.');
 return freeze({source,mapping:reconstructed.mapping,coverage:reconstructed.coverage,chronology:reconstructed.chronology,precisionBasis});
}
async function reprojectMetric(file,mapping,chartType){
 const witness=retainedPlan(mapping,chartType),m=witness.copy,c=await capture(file);
 check(sameSnapshot(retainedPlan(mapping,chartType),witness),'Retained selected projection changed.');
 const t=records(c),metric={...m.metric,chartType,cadence:m.cadence};
 column(m.category.index,m.category.header,t.headers);column(metric.index,metric.header,t.headers);
 const labels=new Set(),selected=[];
 for(const [i,row] of t.rows.entries()){
  const category=row[m.category.index];check(safe(category)&&!labels.has(near(category)),'Category labels are blank, unsafe, repeated or ambiguous.');labels.add(near(category));
  const raw=row[metric.index],value=exactValue(raw);
  selected.push({recordOrdinal:i+2,categoryColumnOrdinal:m.category.index+1,metricColumnOrdinal:metric.index+1,category,raw,value});
 }
 const {slot,evidence,...projection}=metricSlide(sourceMetadata(c,t),m,metric,0,selected);
 return freeze({kind:'wideCsvMetricProjection',canApply:false,precisionBasis, ...projection});
}
const api=Object.freeze({inspect,preview,confirm,reprojectMetric,verifyRetainedMetric});if(common)module.exports=api;else root.ChartformWideReport=api;
})(globalThis);
