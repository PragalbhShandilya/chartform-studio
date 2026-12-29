// Local review and additive grouped-slide transaction. No write to the
// source; only the reviewed output and non-raw audit travel with the slide.
(function(root){
'use strict';
const fail=m=>{throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),desc=Object.getOwnPropertyDescriptors;
const equalDesc=(a,b)=>!!a&&!!b&&a.enumerable===b.enumerable&&a.configurable===b.configurable&&Object.hasOwn(a,'value')&&Object.hasOwn(b,'value')&&a.writable===b.writable&&Object.is(a.value,b.value);
function ownEqual(o,expected){const a=desc(o),keys=Reflect.ownKeys(expected);return Reflect.ownKeys(a).length===keys.length&&keys.every(k=>equalDesc(a[k],expected[k]));}
function graphOf(roots){
 const graph=new Map();
 function visit(o){
  if(!o||typeof o!=='object'||graph.has(o))return;
  const proto=Object.getPrototypeOf(o),descriptors=desc(o);
  if(graph.size>=150000||(proto!==Object.prototype&&proto!==Array.prototype)||Reflect.ownKeys(descriptors).some(k=>typeof k!=='string'||!Object.hasOwn(descriptors[k],'value')))fail('Current project is too complex for a verified local slide transaction.');
  graph.set(o,{proto,descriptors});for(const d of Object.values(descriptors))visit(d.value)
 }
 roots.forEach(visit);
 return {intact(ignore=[]){return [...graph].every(([o,w])=>ignore.includes(o)||Object.getPrototypeOf(o)===w.proto&&ownEqual(o,w.descriptors))},
 restore(){for(const [o,w] of [...graph].reverse()){if(Object.getPrototypeOf(o)!==w.proto&&!Reflect.setPrototypeOf(o,w.proto))fail('Could not restore previous project prototype.');for(const k of Reflect.ownKeys(o))if(!Object.hasOwn(w.descriptors,k)&&!Reflect.deleteProperty(o,k))fail('Could not restore previous project field.');Object.defineProperties(o,w.descriptors)}}};
}
const storeKey='chartform-project',recoveryKey='chartform-working-session';
let routeEpoch=0;
const available=(inside=false)=>location.hash==='#studio'&&!$('studioView').classList.contains('viewer-focused')&&!new URLSearchParams(location.search).has('room')&&!$('shareProject')?.hasAttribute('data-live')&&studioRecoveryReady&&(inside||!mappedBrandLocalTransaction)&&!recoveryStorageFailed&&!datasetRestoring&&!recoveryFilesPending&&!editingInfoChart&&!assistantRequest&&!traceSession&&!hasFormulaDrafts()&&!hasWorkingDataDraft()&&$('projectName').value===state.projectName;
function model(){
 return {state,version:explicitSortStateVersion,routeEpoch,deck:slideDeck,active:activeSlide,range:slideRange,anchor:rangeAnchor,baseline,removed:removedSlide,undo:undoStack.slice(),redo:redoStack.slice(),draft:persistedSheetDraft,recoveryFailed:recoveryStorageFailed,storage:workspaceStorage(),recovery:sessionStorage};
}
function snapshot(){
 if(!available()||slideDeck.length>=maxProjectSlides)fail('Open a local Studio deck with fewer than 30 slides and finish or discard pending edits first.');
 return witness();
}
function witness(){
 const t=model();t.projectBytes=t.storage.getItem(storeKey);t.recoveryBytes=t.recovery.getItem(recoveryKey);
 t.graph=graphOf([t.state,t.deck,t.range,t.anchor,t.baseline,t.removed,t.draft,undoStack,redoStack]);
 return t;
}
function modelMatches(t,checkStorage=true){
 return state===t.state&&explicitSortStateVersion===t.version&&routeEpoch===t.routeEpoch&&slideDeck===t.deck&&activeSlide===t.active&&slideRange===t.range&&rangeAnchor===t.anchor&&baseline===t.baseline&&removedSlide===t.removed&&persistedSheetDraft===t.draft&&recoveryStorageFailed===t.recoveryFailed&&workspaceStorage()===t.storage&&sessionStorage===t.recovery&&t.graph.intact()&&(!checkStorage||t.storage.getItem(storeKey)===t.projectBytes&&t.recovery.getItem(recoveryKey)===t.recoveryBytes);
}
function restoreBytes(storage,key,bytes){if(storage.getItem(key)===bytes)return;if(bytes===null)storage.removeItem(key);else storage.setItem(key,bytes)}
function restore(t){
 t.graph.restore();state=t.state;explicitSortStateVersion=t.version;slideDeck=t.deck;activeSlide=t.active;slideRange=t.range;rangeAnchor=t.anchor;baseline=t.baseline;removedSlide=t.removed;persistedSheetDraft=t.draft;recoveryStorageFailed=t.recoveryFailed;
 restoreBytes(t.storage,storeKey,t.projectBytes);restoreBytes(t.recovery,recoveryKey,t.recoveryBytes);
}
function restored(t){try{return modelMatches(t)}catch{return false}}
function rollback(t,originalError,operation='Grouped slide'){
 mappedBrandLocalTransaction=true;
 try{restore(t);try{render()}catch{}restore(t);if(!restored(t))fail('Previous local project or history could not be restored exactly.')}
 catch{fail(operation+' transaction did not complete; previous local project/recovery could not be verified. Reopen your saved project.')}
 finally{mappedBrandLocalTransaction=false}
 throw originalError;
}
function scopeCurrent(t,inside=false){return available(inside)&&slideDeck.length<maxProjectSlides&&modelMatches(t)}
function projectFor(d){
 const m=d.mapping,a=d.audit,cells=a.cells,groups=d.rows.map(row=>[row[0],...d.headers.slice(1).map(series=>cells.find(c=>c.category===row[0]&&c.series===series).numeric)]);
 const audit={operation:'sum',measure:m.metricHeader,group:m.categoryHeader,join:null,compare:false,countRows:false,inputRows:d.source.rowCount,usedRows:a.numericRows,missingMeasure:a.blankRows,missingGroup:0,unmatched:0,columns:structuredClone(d.headers),groups,sources:[d.source.name],displayedGroups:d.rows.length,omittedGroups:0,longPivot:{source:structuredClone(d.source),mapping:structuredClone(m),coverage:structuredClone(a),precisionBasis:d.precisionBasis}};
 const p={...structuredClone(initial),projectName:state.projectName,title:('Sum '+m.metricHeader+' by '+m.categoryHeader).slice(0,150),subtitle:m.period,headers:structuredClone(d.headers),rows:structuredClone(d.rows),type:m.chartType,xTitle:m.categoryHeader,yTitle:m.unit,source:'Reviewed local CSV pivot',sourceNote:'Local CSV · '+m.unit+' · '+m.period,link:'',sourceLinks:[],sourceRows:[],queryAudit:audit,legend:true,motion:'none',infographic:null,markers:[],overlays:[]};
 if(!recoverableProject(p))fail('The complete reviewed grouped chart is not editable.');
 return p;
}
let lastAdd=null;
const undoButton=$('undoLongPivot');
const undoCurrent=()=>!!lastAdd&&available()&&modelMatches(lastAdd.after);
function syncUndo(){try{undoButton.hidden=!undoCurrent()}catch{undoButton.hidden=true}if(undoButton.hidden)lastAdd=null;}
function commit(t,d){
 if(!scopeCurrent(t))fail('The local target deck changed. Review the current deck again.');
 // The old array and every sibling remain untouched. Store prior active slide
 // and histories in a new entry and build a prospective new deck separately.
 const p=projectFor(d),expected=JSON.stringify(p),i=t.active+1,previous=witness();
 if(!scopeCurrent(t))fail('The current chart or source changed. Review again.');
 const oldActive={roomId:t.deck[t.active].roomId,project:t.state,undo:t.undo.slice(),redo:t.redo.slice(),baseline:t.baseline},entry={project:p};
 const next=t.deck.slice();next[t.active]=oldActive;next.splice(i,0,entry);
 const expectedEntries=desc(next),expectedEntry=desc(entry),expectedOldActive=desc(oldActive);
 const projectGraph=graphOf([p,oldActive.undo,oldActive.redo]);
 const installed=()=>routeEpoch===t.routeEpoch&&location.hash==='#studio'&&!new URLSearchParams(location.search).has('room')&&!$('shareProject')?.hasAttribute('data-live')&&workspaceStorage()===previous.storage&&sessionStorage===previous.recovery&&state!==t.state&&JSON.stringify(state)===expected&&explicitSortStateVersion===t.version+1&&slideDeck===next&&activeSlide===i&&slideRange===null&&rangeAnchor===null&&baseline===null&&removedSlide===t.removed&&persistedSheetDraft===null&&!undoStack.length&&!redoStack.length&&ownEqual(next,expectedEntries)&&ownEqual(entry,expectedEntry)&&ownEqual(oldActive,expectedOldActive)&&projectGraph.intact()&&t.graph.intact([undoStack,redoStack]);
 try{
  mappedBrandLocalTransaction=true;
  svg(-1,structuredClone(p));
  if(!scopeCurrent(t,true)||JSON.stringify(p)!==expected)fail('The reviewed project or target changed before installation.');
  slideDeck=next;
  if(showSlide(i)===false||!installed()||previous.storage.getItem(storeKey)!==previous.projectBytes||previous.recovery.getItem(recoveryKey)!==previous.recoveryBytes)fail('The full grouped slide was refused or incomplete.');
  mappedBrandLocalTransaction=false;previous.storage.setItem(storeKey,expected);persistStudioRecovery();
  const saved=StudioRecovery.readSession();
  if(!installed()||previous.storage.getItem(storeKey)!==expected||recoveryStorageFailed||!saved||!same(saved.project,state)||!same(saved.deck,serializeSlideDeck())||!same(saved.undo,undoStack)||!same(saved.redo,redoStack))fail('The complete grouped slide could not be saved exactly.');
  lastAdd={before:previous,after:witness()};undoButton.hidden=false;
  return true;
 }catch(error){lastAdd=null;undoButton.hidden=true;rollback(previous,error)}finally{mappedBrandLocalTransaction=false}
}
function undo(){
 if(!undoCurrent()){syncUndo();notice('Grouped slide changed; use the normal slide removal controls if needed.');return}
 const {before,after}=lastAdd;
 // Before mutating the new deck, ensure retained old chart/deck objects are
 // still identical excluding chart-history arrays now owned by new slide.
 if(!before.graph.intact([undoStack,redoStack])){lastAdd=null;syncUndo();notice('Previous chart changed; grouped-slide Undo is no longer available.');return}
 try{
  mappedBrandLocalTransaction=true;restore(before);render();restore(before);
  if(!restored(before))fail('Could not verify restoration of the previous deck.');
  lastAdd=null;undoButton.hidden=true;notice('Grouped slide removed; previous deck restored.');refreshController?.sync();
 }catch(error){try{rollback(after,error)}catch(e){notice(e.message)}lastAdd=null;undoButton.hidden=true}
 finally{mappedBrandLocalTransaction=false}
}
undoButton.addEventListener('click',undo);
// Never undo another edit or an altered recovery state. The immediate
// dedicated action is independent of ordinary chart undo history.
for(const event of ['input','change','click'])document.addEventListener(event,e=>{if(!e.target?.closest?.('#longPivotDialog,#openLongPivot,#undoLongPivot,#longPivotRefreshDialog,#openLongPivotRefresh'))queueMicrotask(syncUndo)});
root.addEventListener('hashchange',()=>{routeEpoch++;syncUndo()});
root.addEventListener('pagehide',()=>{routeEpoch++;syncUndo()});
// Same-chart refresh is separate from additive grouped-slide creation. It
// keeps the old chart and all sibling entries, with one normal chart Undo.
function refreshTarget(){
 if(!available())fail('Finish or discard pending edits and open a local grouped chart in Studio.');
 root.ChartformLongDataPivotRefresh.verifyProject(state);return witness();
}
function refreshCurrent(t,inside=false){return available(inside)&&modelMatches(t)}
function refreshApply(t,d){
 if(!refreshCurrent(t)||d?.kind!=='confirmedGroupedCsvRefreshDraft'||!['values-changed','provenance-only'].includes(d.status)||!d.patch||Object.keys(d.patch).length!==4||!['rows','queryAudit','subtitle','sourceNote'].every(k=>Object.hasOwn(d.patch,k)))fail('The reviewed grouped chart or exact local target changed.');
 const previous=witness(),patch=structuredClone(d.patch),next={...t.state,...patch};
 root.ChartformLongDataPivotRefresh.verifyProject(next);
 if(!recoverableProject(next)||!same(next.headers,t.state.headers)||next.rows.length!==t.state.rows.length||next.rows.some((r,i)=>r[0]!==t.state.rows[i][0]))fail('The complete fixed-cohort grouped chart is not editable.');
 if(globalThis.StudioArrange?.blocked(t.state,patch))fail('Unlock the selected chart before refreshing.');
 const expected=JSON.stringify(next),nextGraph=graphOf([next]),expectedUndo=desc([...t.undo,t.state].slice(-40)),emptyRedo=desc([]);
 const installed=()=>routeEpoch===t.routeEpoch&&location.hash==='#studio'&&!new URLSearchParams(location.search).has('room')&&!$('shareProject')?.hasAttribute('data-live')&&workspaceStorage()===t.storage&&sessionStorage===t.recovery&&state===next&&explicitSortStateVersion===t.version+1&&slideDeck===t.deck&&activeSlide===t.active&&slideRange===t.range&&rangeAnchor===t.anchor&&baseline===t.baseline&&removedSlide===t.removed&&persistedSheetDraft===t.draft&&t.graph.intact([undoStack,redoStack])&&nextGraph.intact()&&ownEqual(undoStack,expectedUndo)&&ownEqual(redoStack,emptyRedo)&&JSON.stringify(state)===expected;
 try{
  mappedBrandLocalTransaction=true;svg(-1,structuredClone(next));
  if(!refreshCurrent(t,true)||!nextGraph.intact()||JSON.stringify(next)!==expected)fail('The current chart or reviewed values changed before refresh.');
  undoStack.push(t.state);if(undoStack.length>40)undoStack.shift();
  if(applyState(next)===false||!installed()||t.storage.getItem(storeKey)!==previous.projectBytes||t.recovery.getItem(recoveryKey)!==previous.recoveryBytes)fail('The grouped refresh was refused or incomplete.');
  mappedBrandLocalTransaction=false;t.storage.setItem(storeKey,expected);persistStudioRecovery();
  const saved=StudioRecovery.readSession();
  if(!installed()||t.storage.getItem(storeKey)!==expected||recoveryStorageFailed||!saved||!same(saved.project,state)||!same(saved.deck,serializeSlideDeck())||!same(saved.undo,undoStack)||!same(saved.redo,redoStack))fail('The complete grouped refresh could not be saved exactly.');
  lastAdd=null;undoButton.hidden=true;return true;
 }catch(error){rollback(previous,error,'Grouped chart refresh')}finally{mappedBrandLocalTransaction=false}
}
function open(){
 if(document.querySelector('#longPivotDialog'))return;
 let target;try{target=snapshot()}catch(e){notice(e.message);return}
 const dialog=document.createElement('dialog');dialog.id='longPivotDialog';dialog.setAttribute('aria-label','Grouped chart from local CSV');
 dialog.innerHTML=`<style>#longPivotDialog{box-sizing:border-box;width:min(820px,95vw);max-height:90dvh;padding:16px;color:var(--text,#f8f8fc);background:var(--surface,#19191d);border:1px solid var(--border,#404046);border-radius:14px;overflow:hidden}#longPivotDialog[open]{display:flex;flex-direction:column}#longPivotDialog::backdrop{background:#0008}#longPivotDialog header,#longPivotDialog footer{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-shrink:0}#longPivotDialog footer{justify-content:flex-end;flex-wrap:wrap;padding-top:10px;border-top:1px solid var(--border,#404046)}#longPivotDialog h2{font-size:18px;margin:0}#longPivotDialog .pivotBody{min-height:0;overflow:auto;overscroll-behavior:contain;padding:3px}#longPivotDialog p,#longPivotDialog label{font-size:13px;line-height:1.45;overflow-wrap:anywhere}#longPivotDialog .pivotFields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-block:10px}#longPivotDialog label{display:grid;gap:5px}#longPivotDialog label.pivotAck{display:flex;align-items:flex-start;gap:8px;margin:12px 0}#longPivotDialog input,#longPivotDialog select{box-sizing:border-box;width:100%;min-width:0;max-width:100%;min-height:36px}#longPivotDialog input[type=checkbox]{width:18px;height:18px;min-height:18px;flex:none}#longPivotDialog details{margin:10px 0}#longPivotDialog .pivotTable{overflow:auto;max-height:230px;border:1px solid var(--border,#404046);border-radius:8px}#longPivotDialog table{border-collapse:collapse;width:100%;font-size:12px}#longPivotDialog th,#longPivotDialog td{padding:7px;border-bottom:1px solid var(--border,#404046);text-align:left;white-space:nowrap}#longPivotDialog [hidden]{display:none!important}@media(max-width:480px){#longPivotDialog{padding:11px}#longPivotDialog .pivotFields{grid-template-columns:minmax(0,1fr)}#longPivotDialog input:not([type=checkbox]),#longPivotDialog select{font-size:16px;min-height:42px}}</style><header><h2>Grouped chart from CSV</h2><button type="button" data-close aria-label="Close">×</button></header><div class="pivotBody"><p>Turn one long-format table into editable chart series. Sum rows by a category and a series label. The resulting chart is added after this slide; existing slides and the original CSV stay unchanged.</p><label>Local CSV file<input type="file" accept=".csv,text/csv" data-file></label><p role="status" aria-live="polite">Choose a CSV file.</p><fieldset data-choices hidden><legend>Choose three distinct columns</legend><div class="pivotFields"><label>Category<select data-category></select></label><label>Series<select data-series></select></label><label>Numeric value<select data-metric></select></label><label>Chart type<select data-type><option value="bar">Grouped columns</option><option value="horizontal">Grouped bars</option><option value="line">Lines</option></select></label><label>Unit<input data-unit maxlength="160" placeholder="USD millions"></label><label>Reporting period<input data-period maxlength="160" placeholder="FY2026 Q1"></label></div><label>What does one source row represent?<input data-grain maxlength="160" placeholder="One additive transaction"></label><label class="pivotAck"><input type="checkbox" data-additive>Rows with the same category and series are additive; summing them is appropriate. All selected values share the declared unit and reporting period.</label><button type="button" data-review disabled>Review grouped values</button></fieldset><section data-preview hidden><h3>Review complete chart data</h3><p data-summary></p><p data-source></p><div data-grid></div><details><summary>All grouped cells and coverage</summary><div data-coverage></div></details><details><summary>All selected raw source records</summary><div data-evidence></div></details><label class="pivotAck"><input type="checkbox" data-approve>Approve all reviewed values and coverage. Add one editable chart slide to this local project.</label></section></div><footer><button type="button" data-cancel>Cancel</button><button type="button" class="primary" data-apply disabled>Add grouped slide</button></footer>`;
 document.body.append(dialog);const get=s=>dialog.querySelector(s),controls={file:get('[data-file]'),category:get('[data-category]'),series:get('[data-series]'),metric:get('[data-metric]'),type:get('[data-type]'),unit:get('[data-unit]'),period:get('[data-period]'),grain:get('[data-grain]'),additive:get('[data-additive]'),approve:get('[data-approve]')};
 const status=get('[role=status]'),choices=get('[data-choices]'),reviewButton=get('[data-review]'),apply=get('[data-apply]'),preview=get('[data-preview]');
 let token=0,busy=false,catalog=null,chosen=null,reviewed=null,mapping=null,added=false;
 const connected=el=>el.isConnected&&dialog.contains(el),intact=()=>dialog.open&&Object.values(controls).every(connected)&&connected(reviewButton)&&connected(apply);
 function form(){
  const {category,series,metric,type,unit,period,grain,additive}=controls;
  if(!catalog||!intact()||![category,series,metric].every(el=>/^\d+$/.test(el.value)))return null;
  const ids=[category,series,metric].map(el=>Number(el.value));
  if(new Set(ids).size!==3||ids.some(i=>!Number.isSafeInteger(i)||i<0||i>=catalog.headers.length)||!additive.checked||!unit.value||!period.value||!grain.value)return null;
  return {categoryIndex:ids[0],categoryHeader:catalog.headers[ids[0]],seriesIndex:ids[1],seriesHeader:catalog.headers[ids[1]],metricIndex:ids[2],metricHeader:catalog.headers[ids[2]],unit:unit.value,period:period.value,rowGrain:grain.value,additiveRowsConfirmed:additive.checked,chartType:type.value};
 }
 function current(){return intact()&&chosen===controls.file.files[0]&&scopeCurrent(target);}
 function eligible(){return current()&&reviewed&&mapping&&same(form(),mapping)&&controls.approve.checked;}
 function sync(){let c=false,e=false;try{c=current();e=eligible()}catch{}reviewButton.disabled=busy||!c||!form();apply.disabled=busy||!e;}
 function clearReview(){reviewed=mapping=null;controls.approve.checked=false;preview.hidden=true;for(const sel of ['[data-grid]','[data-coverage]','[data-evidence]'])get(sel).replaceChildren();}
 function changed(){token++;busy=false;clearReview();status.textContent='Choose Review grouped values to check the exact current selection.';sync();}
 function el(tag,value){const node=document.createElement(tag);node.textContent=String(value);return node;}
 function table(container,headers,rows){const wrap=document.createElement('div');wrap.className='pivotTable';wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','Scrollable review table');const t=document.createElement('table'),head=document.createElement('thead'),h=document.createElement('tr'),body=document.createElement('tbody');for(const name of headers){const th=el('th',name);th.scope='col';h.append(th)}head.append(h);for(const row of rows){const tr=document.createElement('tr');for(const value of row)tr.append(el('td',value===null?'(blank)':value));body.append(tr)}t.append(head,body);wrap.append(t);container.replaceChildren(wrap);}
 function renderReview(r){
  const a=r.audit;get('[data-summary]').textContent=`${r.rows.length} categories · ${r.headers.length-1} series · ${a.numericRows} numeric records · ${a.blankRows} blank records · ${a.blankCells} blank-only cells · ${a.absentCells} absent cells. Zero remains an observed value. ${r.precisionBasis}`;
  get('[data-source]').textContent=`${r.source.name} · SHA-256 ${r.source.sha256} · ${r.mapping.unit} · ${r.mapping.period}`;
  table(get('[data-grid]'),r.headers,r.rows);
  table(get('[data-coverage]'),['Category','Series','Status','Numeric','Blank','Zero','Raw record ordinals','Exact value'],a.cells.map(c=>[c.category,c.series,c.status==='all-blank'?'Blank only':c.status==='absent'?'Absent pair':'Observed',c.numeric,c.blank,c.zero,c.recordOrdinals.join(', '),c.value]));
  table(get('[data-evidence]'),['Decoded record ordinal','Category','Series','Raw metric'],r.evidence.map(e=>[e.record,e.category,e.series,e.rawMetric===''?'(blank)':e.rawMetric]));
  preview.hidden=false;
 }
 controls.file.onchange=async()=>{
  const id=++token,f=controls.file.files[0];busy=true;catalog=chosen=null;choices.hidden=true;clearReview();sync();status.textContent='Checking local CSV…';
  try{const c=await root.ChartformLongDataPivot.inspect(f);if(id!==token||!intact()||controls.file.files[0]!==f)return;if(!scopeCurrent(target))fail('Current deck changed. Close and reopen the review.');catalog=c;chosen=f;for(const select of [controls.category,controls.series,controls.metric]){const prompt=el('option','Choose column');prompt.value='';select.replaceChildren(prompt);c.headers.forEach((name,i)=>{const o=el('option',name+' · column '+(i+1));o.value=String(i);select.append(o)})}controls.additive.checked=false;choices.hidden=false;status.textContent=c.rowCount+' source records · '+c.headers.length+' columns. Choose exact fields.';}
  catch(e){if(id===token)status.textContent=e.message}finally{if(id===token){busy=false;sync()}}
 };
 for(const name of ['category','series','metric','type','unit','period','grain','additive']){controls[name].addEventListener('input',changed);controls[name].addEventListener('change',changed)}
 controls.approve.addEventListener('change',sync);
 reviewButton.onclick=async()=>{if(reviewButton.disabled)return;const m=form(),id=++token,f=chosen,c=catalog;busy=true;clearReview();sync();status.textContent='Checking every selected row and exact sum…';try{const r=await root.ChartformLongDataPivot.preview(f,c,m);if(id!==token||!current()||!same(form(),m))fail('Current source, mapping or deck changed. Review again.');mapping=m;reviewed=r;renderReview(r);status.textContent='Check every value and coverage before approving.';}catch(e){if(id===token)status.textContent=e.message}finally{if(id===token){busy=false;sync()}}};
 apply.onclick=async()=>{if(busy||!eligible()){sync();return}const id=token,r=reviewed,m=mapping,f=chosen,c=catalog;busy=true;sync();const approved=()=>id===token&&reviewed===r&&mapping===m&&eligible();try{const d=await root.ChartformLongDataPivot.confirm(f,c,m,r,{approved:true,current:approved});if(!approved())fail('Current source, mapping, approval or deck changed. Review again.');commit(target,d);added=true;dialog.close();notice('Added one grouped chart slide. Undo grouped slide restores the previous deck before further edits.')}catch(e){if(id===token&&dialog.open){clearReview();status.textContent=e.message+' Review again before retrying.'}}finally{if(id===token){busy=false;sync()}}};
 get('[data-close]').onclick=get('[data-cancel]').onclick=()=>dialog.close();
 dialog.onclose=()=>{token++;busy=false;clearReview();dialog.remove();syncUndo();refreshController?.sync();if(added&&!undoButton.hidden){undoButton.focus({preventScroll:true});undoButton.scrollIntoView({block:'nearest'})}};
 dialog.showModal();controls.file.focus();sync();
}
$('openLongPivot').addEventListener('click',open);
const refreshController=root.ChartformLongDataPivotRefreshUI?.mount({capture:refreshTarget,isCurrent:refreshCurrent,apply:refreshApply,getProject:()=>state,notice});
root.ChartformLongDataPivotUI=Object.freeze({open,invalidateUndo(){if(!mappedBrandLocalTransaction){if(lastAdd)syncUndo();refreshController?.sync()}}});
})(globalThis);
