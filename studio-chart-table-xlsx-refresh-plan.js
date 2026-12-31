// Separate XLSX-General reviewed sparse patch PLAN; existing CSV untouched.
// No writes, mutation, native PPTX authority, provider or app transaction here.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports,C=common?require('./studio-chart-table-xlsx-reconcile.js'):root.ChartformStudioChartTableXlsxReconcile,proxy=common?require('node:util').types.isProxy:()=>false;
const assert=(v,reason)=>{if(!v)throw Error(reason)},own=(v,k)=>Object.hasOwn(v,k);
const fields=(v,keys)=>v&&typeof v==='object'&&!proxy(v)&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
const dense=v=>Array.isArray(v)&&!proxy(v)&&Object.getPrototypeOf(v)===Array.prototype&&Reflect.ownKeys(v).length===v.length+1&&Array.from({length:v.length},(_,i)=>Object.getOwnPropertyDescriptor(v,String(i))).every(d=>d?.enumerable&&own(d,'value'));
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const latest=new WeakMap(),drafts=new WeakMap(),plans=new WeakMap();
const held=reason=>freeze({status:'held',canApply:false,reason:/^[a-z][a-z0-9-]{0,80}$/.test(reason||'')?reason:'invalid-refresh-plan'});
function stop(e){if(e){e.retired=true;if(e.proof)C.retire(e.proof)}}
function live(e){try{return !e.retired&&latest.get(e.slides)===e&&e.proof&&C.isCurrent(e.proof)&&!e.retired&&latest.get(e.slides)===e}catch{return false}}
function guard(e){assert(live(e),'stale-refresh-review')}
function freshProof(proof){assert(proof?.status==='reviewed'&&proof.canApply===false,'source-or-scope-held');assert(proof.basis.chart.period!==proof.basis.source.period&&proof.basis.chart.period.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim()!==proof.basis.source.period.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim(),'distinct-new-period-required');assert(proof.counts.chartTableDifferent===0&&proof.rows.every(r=>r.chart===r.table),'old-chart-table-drift');assert(proof.counts.chartSourceDifferent>0&&proof.counts.chartSourceDifferent===proof.counts.tableSourceDifferent,'no-exact-changes')}
function candidates(proof){return proof.rows.filter(r=>r.chart!==r.source).map(r=>({id:'row-'+r.chartRow+'-'+r.tableRow,category:r.category,before:r.chart,after:r.source,chartRow:r.chartRow,chartColumn:1,tableRow:r.tableRow,tableColumn:proof.scope.tableMetricColumn,sourceRecord:r.sourceRecord,sourceColumn:r.sourceColumn,sourceKeyColumn:r.sourceKeyColumn,sourceCell:r.sourceCell,sourceKeyCell:r.sourceKeyCell,rawLexical:r.rawLexical,checked:false}))}
function proposedRows(e,proof,edits){
 const chart=e.slides[proof.scope.chartIndex].project,table=e.slides[proof.scope.tableIndex].project;
 const targets=[{p:chart,slide:proof.scope.chartIndex,column:1,rowKey:'chartRow'},{p:table,slide:proof.scope.tableIndex,column:proof.scope.tableMetricColumn,rowKey:'tableRow'}];
 // Intentionally preserve primitive numeric/null unrelated columns; unknown
 // cell shapes are not authorized for future atomic data replacement.
 const cleanCell=(v,i)=>i===0?typeof v==='string':v===null||typeof v==='number'&&Number.isFinite(v)&&!Object.is(v,-0);
 return targets.map(t=>{
  assert(dense(t.p.rows)&&t.p.rows.every(r=>dense(r)&&r.length===t.p.headers.length&&r.every(cleanCell)),'unsupported-unselected-cell');
  const original=t.p.rows,next=original.map(r=>r.slice()),mapped=new Map();
  for(const c of edits){const idx=c[t.rowKey]-1;assert(Number.isSafeInteger(idx)&&idx>=0&&idx<original.length&&!mapped.has(idx)&&original[idx][0]===c.category&&Object.is(original[idx][t.column],c.before),'old-physical-cell-changed');next[idx][t.column]=c.after;mapped.set(idx,c)}
  assert(next.length===original.length&&next.every((r,i)=>r.length===original[i].length&&r.every((v,j)=>Object.is(v,j===t.column&&mapped.has(i)?mapped.get(i).after:original[i][j]))),'unselected-cell-changed');
  assert(next.every((r,i)=>r.some((v,j)=>!Object.is(v,original[i][j]))===mapped.has(i)),'unexpected-row-change');
  return {slideIndex:t.slide,columnIndex:t.column,changedRows:mapped.size,unchangedRows:original.length-mapped.size,cells:[...mapped].map(([i,c])=>({row:i+1,before:c.before,after:c.after,sourceRecord:c.sourceRecord,sourceColumn:c.sourceColumn,sourceKeyColumn:c.sourceKeyColumn,sourceCell:c.sourceCell,sourceKeyCell:c.sourceKeyCell,rawLexical:c.rawLexical}))}
 })
}
async function prepare(slides,file,spec,current){
 let e;try{
  if(slides&&typeof slides==='object')stop(latest.get(slides));assert(typeof current==='function','current-scope-required');
  e={slides,file,spec,current,retired:false,used:false,proof:null};latest.set(slides,e);
  const proof=await C.review(slides,file,spec,()=>!e.retired&&latest.get(slides)===e&&current()===true);
  e.proof=proof;freshProof(proof);guard(e);const rows=candidates(proof);proposedRows(e,proof,rows);guard(e);
  const draft=freeze({status:'review-required',canApply:false,scope:structuredClone(proof.scope),basis:structuredClone(proof.basis),sourceType:proof.sourceType,worksheet:structuredClone(proof.worksheet),sourceSHA256:proof.sourceSHA256,candidates:rows,unchangedRows:proof.rows.length-rows.length,limitations:['Separate explicit fresh approval required for the entire selected cohort.','Only stored editable Chartform chart and table cells; no source truth, displayed text, or native PowerPoint claim.','All other cells and structural fields remain untouched in the proposed plan, not an applied transaction.']});drafts.set(draft,e);return draft
 }catch(err){stop(e);return held(err?.message)}
}
async function approve(draft,approval){
 const e=drafts.get(draft);if(!e||e.used)return held('unknown-or-consumed-review');try{
  e.used=true;guard(e);
  assert(fields(approval,['selectedIds','approved','acknowledgeOtherFields','confirmNewPeriod'])&&approval.approved===true&&approval.acknowledgeOtherFields===true&&approval.confirmNewPeriod===true&&dense(approval.selectedIds),'explicit-complete-approval-required');
  const selectedRef=approval.selectedIds,selected=selectedRef.slice(),wanted=draft.candidates.map(r=>r.id);
  assert(selected.length===wanted.length&&new Set(selected).size===selected.length&&selected.every(i=>typeof i==='string'&&wanted.includes(i)),'approve-every-changed-row');
  const prior=e.proof;const proof=await C.review(e.slides,e.file,e.spec,()=>!e.retired&&latest.get(e.slides)===e&&e.current()===true);
  e.proof=proof;freshProof(proof);guard(e);assert(same(proof,prior)&&proof.sourceSHA256===draft.sourceSHA256&&same(candidates(proof),draft.candidates),'fresh-proof-differs');
  // Reject mutable approval objects that changed during the fresh read.
  assert(fields(approval,['selectedIds','approved','acknowledgeOtherFields','confirmNewPeriod'])&&approval.approved===true&&approval.acknowledgeOtherFields===true&&approval.confirmNewPeriod===true&&approval.selectedIds===selectedRef&&dense(approval.selectedIds)&&same(approval.selectedIds,selected),'approval-changed');
  const patches=proposedRows(e,proof,draft.candidates);guard(e);
  const plan=freeze({status:'planned',canApply:false,scope:structuredClone(proof.scope),basis:structuredClone(proof.basis),sourceType:proof.sourceType,worksheet:structuredClone(proof.worksheet),sourceSHA256:proof.sourceSHA256,changedRows:draft.candidates.length,unchangedRows:draft.unchangedRows,patches,limitations:['Sparse data-cell plan only. No app transaction or mutation authority.','A future implementation must independently verify the same scope, all unchanged fields and atomic transaction/rollback.','No native PowerPoint revision, persisted source material, or automatic freshness claim.']});plans.set(plan,e);return plan
 }catch(err){stop(e);return held(err?.message)}
}
function isCurrent(plan){const e=plans.get(plan);if(!e)return false;if(!live(e)){stop(e);return false}return true}
function retire(v){const e=plans.get(v)||drafts.get(v);if(e)stop(e)}
const api=Object.freeze({prepare,approve,isCurrent,retire});if(common)module.exports=api;else root.ChartformStudioChartTableXlsxRefreshPlan=api;
})(globalThis);
