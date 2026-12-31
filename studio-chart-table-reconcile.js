// Read-only comparison of current typed Chartform project cells and a local CSV.
// No native PPTX parsing, display fidelity, refresh authority, provider or writes.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports,CSV=common?require('./pptx-native-source.js'):root.PptxNativeSource,R=common?require('./pptx-revise.js'):root.PptxRevision,proxy=common?require('node:util').types.isProxy:()=>false;
const fail=m=>{throw Error(m)},assert=(v,m)=>{if(!v)fail(m)},own=(v,k)=>Object.hasOwn(v,k),freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const ordinary=v=>v&&typeof v==='object'&&!proxy(v)&&Object.getPrototypeOf(v)===Object.prototype;
const dense=v=>Array.isArray(v)&&!proxy(v)&&Object.getPrototypeOf(v)===Array.prototype&&Reflect.ownKeys(v).length===v.length+1&&Array.from({length:v.length},(_,i)=>Object.getOwnPropertyDescriptor(v,String(i))).every(d=>d?.enumerable&&own(d,'value'));
const fields=(v,keys)=>ordinary(v)&&Reflect.ownKeys(v).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
const safe=s=>typeof s==='string'&&s.length>=1&&s.length<=120&&s===s.trim()&&/[^\p{White_Space}\p{M}\u2800]/u.test(s)&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(s)&&!/^[-+=@]/.test(s);
const near=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim(),unique=a=>a.every(safe)&&new Set(a.map(near)).size===a.length;
const nonempty=v=>Array.isArray(v)?v.length>0:v&&typeof v==='object'?Object.keys(v).length>0:!!v;
const latest=new WeakMap(),receipts=new WeakMap(),nativeRead=Blob.prototype.arrayBuffer;
const nativeName=Object.getOwnPropertyDescriptor(File.prototype,'name').get,nativeSize=Object.getOwnPropertyDescriptor(Blob.prototype,'size').get;
function witness(value){
 let budget=24*1024*1024,nodes=200000;const refs=[],descriptors=[],ancestors=new Set();
 function string(s){budget-=s.length;assert(budget>=0,'graph-exceeds-bound');return s.length+':'+s}
 function walk(v,depth){assert(--nodes>=0&&depth<=48,'graph-exceeds-bound');if(v===null)return 'null';if(v===undefined)return 'u';if(typeof v==='boolean')return v?'t':'f';if(typeof v==='string')return 's'+string(v);
  if(typeof v==='number'&&Number.isFinite(v)&&!Object.is(v,-0))return 'n'+string(String(v));
  assert(v&&!ancestors.has(v)&&(Array.isArray(v)?dense(v)&&v.length<=1500:ordinary(v)),'invalid-current-graph');const keys=Reflect.ownKeys(v).filter(k=>!Array.isArray(v)||k!=='length');assert(keys.every(k=>typeof k==='string'),'invalid-current-graph');
  const d=keys.map(k=>{const x=Object.getOwnPropertyDescriptor(v,k);assert(x?.enumerable&&own(x,'value'),'invalid-current-graph');return [k,x.writable,x.configurable,x.value]});
  refs.push(v);descriptors.push(d);ancestors.add(v);const out=(Array.isArray(v)?'a':'o')+string(String(keys.length))+d.map(x=>string(x[0])+walk(x[3],depth+1)).join('');ancestors.delete(v);return out
 }return {content:walk(value,0),refs,descriptors}
}
function unchanged(v,w){try{const a=witness(v);return a.content===w.content&&a.refs.length===w.refs.length&&a.refs.every((r,i)=>r===w.refs[i])&&a.descriptors.every((d,i)=>d.length===w.descriptors[i].length&&d.every((x,j)=>x.every((z,k)=>Object.is(z,w.descriptors[i][j][k]))))}catch{return false}}
function fileInfo(f){assert(Object.getPrototypeOf(f)===File.prototype&&f.arrayBuffer===nativeRead&&!['name','size','arrayBuffer'].some(k=>own(f,k)),'choose-local-csv');const name=nativeName.call(f),size=nativeSize.call(f);assert(/\.csv$/i.test(name)&&Number.isSafeInteger(size)&&size>0&&size<=1048576,'choose-local-csv');return {name,size}}
const specKeys=['chartIndex','tableIndex','tableId','categoryHeader','metricHeader','tableMetricColumn','sourceKey','sourceMetric','chartBasis','tableBasis','sourceBasis','confirmed'];
const unit=['USD','EUR','GBP','INR','count','units'],scale=[1,1000,1000000,1000000000];
function basis(a){assert(fields(a,['measure','unit','scale','period'])&&safe(a.measure)&&safe(a.period)&&unit.includes(a.unit)&&scale.includes(a.scale),'declare-basis');return {measure:a.measure,unit:a.unit,scale:a.scale,period:a.period}}
function sameBasis(a,b){return a.measure===b.measure&&a.unit===b.unit&&a.scale===b.scale}
function validNumber(v){return typeof v==='number'&&!Object.is(v,-0)&&R.validNativeNumber(v)}
function data(p,col){assert(dense(p.headers)&&p.headers.length>=2&&p.headers.length<=9&&unique(p.headers)&&dense(p.rows)&&p.rows.length>=1&&p.rows.length<=48&&p.complete!==false&&(!own(p,'rowCount')||p.rowCount===p.rows.length),'unsupported-or-incomplete-table');
 assert(Number.isSafeInteger(col)&&col>0&&col<p.headers.length&&p.rows.every(r=>dense(r)&&r.length===p.headers.length&&safe(r[0])&&validNumber(r[col]))&&unique(p.rows.map(r=>r[0])),'invalid-or-ambiguous-current-cell');
 return new Map(p.rows.map((r,i)=>[r[0],{value:r[col],row:i+1}]))
}
function select(slides,spec){
 assert(fields(spec,specKeys)&&spec.confirmed===true&&safe(spec.tableId)&&safe(spec.categoryHeader)&&safe(spec.metricHeader)&&safe(spec.sourceKey)&&safe(spec.sourceMetric)&&spec.categoryHeader===spec.sourceKey&&spec.metricHeader===spec.sourceMetric&&spec.categoryHeader!==spec.metricHeader,'confirm-exact-scope');
 assert(dense(slides)&&slides.length>=2&&slides.length<=30&&slides.every(s=>fields(s,['name','hidden','project'])&&typeof s.name==='string'&&typeof s.hidden==='boolean'&&ordinary(s.project)&&s.hidden===(s.project.skipPresentation===true))&&new Set(slides.map(s=>s.project)).size===slides.length,'invalid-current-slides');
 const {chartIndex:ci,tableIndex:ti}=spec;assert([ci,ti].every(i=>Number.isSafeInteger(i)&&!Object.is(i,-0)&&i>=0&&i<slides.length)&&ci!==ti&&!slides[ci].hidden&&!slides[ti].hidden,'select-distinct-visible-slides');
 const chart=slides[ci].project,table=slides[ti].project;
 assert(['bar','horizontal','line'].includes(chart.type)&&chart.headers?.length===2&&chart.motion==='none'&&!chart.infographic&&!chart.queryAudit&&!chart.aiComposition&&!chart.referenceImage&&!chart.webDataEdited&&!chart._panelRowOrder&&!chart._panelColumns&&!chart._fluidPanel&&!chart.usesActiveChartRows&&!chart.comparisonFiltered&&!chart.comboSecondaryAxis&&!chart.columnDepth&&![chart.categoryOrder,chart.hiddenLegends,chart.overlays,chart.motionElements,chart.markers].some(nonempty),'unsupported-current-chart');
 assert(ordinary(table.infographic)&&table.infographic.format==='landscape'&&dense(table.infographic.blocks)&&table.infographic.blocks.length===1&&!table.queryAudit&&!table.aiComposition&&!table.referenceImage&&!table.webDataEdited&&!table._panelRowOrder&&!table._panelColumns&&!table.usesActiveChartRows&&!table.comparisonFiltered&&!nonempty(table.categoryOrder),'unsupported-current-table');
 const b=table.infographic.blocks[0];assert(ordinary(b)&&b.kind==='table'&&b.id===spec.tableId&&b.hidden!==true&&b.visible!==false&&!b.localTable&&!b.tableHideFirstColumnText&&!b.tableLastRowTotal&&[undefined,'number'].includes(b.tableNumberFormat)&&!b.groupId&&[b.x,b.y,b.width,b.height].every(Number.isFinite)&&b.x>=0&&b.y>=0&&b.width>0&&b.height>0&&b.x+b.width<=820&&b.y+b.height<=480,'unsupported-table-block');
 const a=basis(spec.chartBasis),t=basis(spec.tableBasis),f=basis(spec.sourceBasis);assert(sameBasis(a,t)&&sameBasis(a,f)&&a.period===t.period&&a.measure===spec.metricHeader,'incomparable-basis');
 assert(chart.headers[0]===spec.categoryHeader&&chart.headers[1]===spec.metricHeader&&table.headers?.[0]===spec.categoryHeader&&table.headers?.[spec.tableMetricColumn]===spec.metricHeader,'exact-header-selection-required');
 const cr=data(chart,1),tr=data(table,spec.tableMetricColumn);assert(cr.size===tr.size&&[...cr.keys()].every(x=>tr.has(x)),'different-current-key-cohort');return {cr,tr,a,t,f}
}
function isIntact(e){try{return !e.retired&&latest.get(e.slides)===e&&unchanged(e.slides,e.graph)&&unchanged(e.spec,e.specGraph)&&fileInfo(e.file).size===e.info.size&&e.current()===true&&!e.retired&&latest.get(e.slides)===e&&unchanged(e.slides,e.graph)&&unchanged(e.spec,e.specGraph)}catch{return false}}
function guard(e){if(!isIntact(e)){e.retired=true;fail('stale-review')}}
const held=reason=>freeze({status:'held',canApply:false,reason:/^[a-z][a-z0-9-]{0,70}$/.test(reason||'')?reason:'unsupported-source-or-scope'});
async function review(slides,file,spec,current){
 let e;try{
  const previous=slides&&typeof slides==='object'?latest.get(slides):null;if(previous)previous.retired=true;
  assert(typeof current==='function'&&Object.getPrototypeOf(current)!==Object.getPrototypeOf(async function(){}),'current-scope-required');
  e={slides,file,spec,current,graph:witness(slides),specGraph:witness(spec),info:fileInfo(file),retired:false};latest.set(slides,e);guard(e);
  const s=select(slides,spec),buf=await nativeRead.call(file);guard(e);assert(buf.byteLength===e.info.size,'source-length-changed');
  const hash=[...new Uint8Array(await root.crypto.subtle.digest('SHA-256',buf))].map(x=>x.toString(16).padStart(2,'0')).join('');guard(e);
  const [headers,...rows]=CSV.parseCSV(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(buf));assert(unique(headers),'ambiguous-source-header');const ki=headers.indexOf(spec.sourceKey),mi=headers.indexOf(spec.sourceMetric);assert(ki>=0&&mi>=0&&ki!==mi,'exact-source-header-selection-required');
  assert(rows.length===s.cr.size&&unique(rows.map(r=>r[ki])),'incomplete-or-ambiguous-source-cohort');
  const sv=new Map(rows.map((r,i)=>{let v;try{assert(!/^-0(?:\.0+)?(?:[eE][+-]?\d+)?$/.test(r[mi]),'invalid-source-numeric-cell');v=R.parseNumericEdit(r[mi]);assert(v!==0||!r[mi].startsWith('-'),'invalid-source-numeric-cell')}catch{fail('invalid-source-numeric-cell')}return [r[ki],{value:v,record:i+2}]}));assert([...s.cr.keys()].every(k=>sv.has(k)),'different-source-key-cohort');
  const eq=(a,b)=>a===b?'match':'different',compared=[...s.cr].map(([category,c])=>{const t=s.tr.get(category),v=sv.get(category);return {category,chartRow:c.row,tableRow:t.row,sourceRecord:v.record,sourceColumn:mi+1,chart:c.value,table:t.value,source:v.value,chartTable:eq(c.value,t.value),chartSource:eq(c.value,v.value),tableSource:eq(t.value,v.value)}});
  const counts={chartTableDifferent:compared.filter(x=>x.chartTable==='different').length,chartSourceDifferent:compared.filter(x=>x.chartSource==='different').length,tableSourceDifferent:compared.filter(x=>x.tableSource==='different').length};
  guard(e);const out=freeze({status:'reviewed',canApply:false,scope:{chartIndex:spec.chartIndex,tableIndex:spec.tableIndex,tableId:spec.tableId,categoryHeader:spec.categoryHeader,metricHeader:spec.metricHeader,tableMetricColumn:spec.tableMetricColumn},basis:{chart:s.a,table:s.t,source:s.f},sourceSHA256:hash,counts,rows:compared,limitations:['Stored editable Chartform numbers, not rendered text or original PowerPoint cells.','Source record ordinal includes header; not a physical line number.','Basis and periods are user declarations; no freshness, chronology, causality or truth inferred.','Different values are not replacement authority. Nothing is changed.']});
  receipts.set(out,e);return out
 }catch(err){if(e)e.retired=true;return held(err?.message)}
}
function isCurrent(result){const e=receipts.get(result);if(!e)return false;if(!isIntact(e)){e.retired=true;return false}return true}
function retire(result){const e=receipts.get(result);if(e)e.retired=true}
const api=Object.freeze({review,isCurrent,retire});if(common)module.exports=api;else root.ChartformStudioChartTableReconcile=api;
})(globalThis);
