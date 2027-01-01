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
function syncUndo(){try{undoButton.hidden=!undoCurrent()}catch{undoButton.hidden=true}if(undoButton.hidden)lastAdd=null;else undoButton.textContent=lastAdd.varianceWaterfall?'Undo change waterfall':lastAdd.sameUnitRatio?'Undo raw ratio slide':lastAdd.quantityPrice?'Undo quantity-price slide':lastAdd.summary?'Undo executive summary':lastAdd.wide?'Undo two report slides':lastAdd.calculated?'Undo calculated slide':'Undo grouped slide';}
function projectForCalculated(d){
 if(d.kind!=='confirmedCalculatedWorksheetChartDraft'||d.chartType!=='bar'||d.headers.length!==2||d.rows.length<1||d.rows.length>100||d.queryAudit?.calculatedWorksheet?.kind!=='reviewed-recomputed-d-column')fail('The approved calculated snapshot is not eligible.');
 const p={...structuredClone(initial),projectName:state.projectName,title:d.title,subtitle:d.subtitle,headers:structuredClone(d.headers),rows:structuredClone(d.rows),type:'bar',xTitle:d.xTitle,yTitle:d.yTitle,decimals:d.decimals,source:d.source,sourceNote:d.sourceNote,queryAudit:structuredClone(d.queryAudit),link:'',sourceLinks:[],sourceRows:[],legend:false,motion:'none',infographic:null,markers:[],overlays:[]};
 if(!recoverableProject(p))fail('The complete reviewed calculated column is not editable.');
 return p;
}
function projectForQuantityPrice(d){
 if(d?.kind!=='confirmedQuantityPriceChartDraft'||d.status!=='confirmed-chart-draft'||d.canApply!==false||d.chartType!=='bar'||d.headers.length!==2||d.rows.length<1||d.rows.length>100||d.queryAudit?.quantityPriceChart?.kind!=='reviewed-recomputed-quantity-price-d')fail('The approved quantity-price snapshot is not eligible.');
 const p={...structuredClone(initial),projectName:state.projectName,title:d.title,subtitle:d.subtitle,headers:structuredClone(d.headers),rows:structuredClone(d.rows),type:'bar',xTitle:d.xTitle,yTitle:d.yTitle,decimals:d.decimals,source:d.source,sourceNote:d.sourceNote,queryAudit:structuredClone(d.queryAudit),link:'',sourceLinks:[],sourceRows:[],sourceRetrievedAt:'',webDataEdited:false,legend:false,motion:'none',infographic:null,markers:[],overlays:[]};
 if(!recoverableProject(p))fail('The complete reviewed quantity-price column is not editable.');
 return p
}
function projectForVarianceWaterfall(d){
 if(d?.kind!=='confirmedVarianceWaterfallDraft'||d.status!=='confirmed-chart-draft'||d.canApply!==false||d.chartType!=='waterfall'||d.headers.length!==2||d.rows.length<2||d.rows.length>7||d.queryAudit?.varianceWaterfall?.kind!=='reviewed-category-change-waterfall-v1')fail('The approved change waterfall is not eligible.');
 const {kind,status,canApply,chartType,...fields}=d,p={...structuredClone(initial),projectName:state.projectName,...structuredClone(fields),type:chartType,markers:[],overlays:[]};
 if(!recoverableProject(p))fail('The reviewed waterfall cannot be saved as an editable chart.');return p
}
function projectForSameUnitRatio(d){
 if(d?.kind!=='confirmedSameUnitRatioChartDraft'||d.status!=='confirmed-chart-draft'||d.canApply!==false||d.chartType!=='bar'||d.headers.length!==2||d.rows.length<1||d.rows.length>100||d.queryAudit?.sameUnitRatioChart?.kind!=='reviewed-recomputed-same-unit-ratio-d')fail('The approved raw ratio snapshot is not eligible.');
 const p={...structuredClone(initial),projectName:state.projectName,title:d.title,subtitle:d.subtitle,headers:structuredClone(d.headers),rows:structuredClone(d.rows),type:'bar',xTitle:d.xTitle,yTitle:d.yTitle,decimals:d.decimals,dataLabelContent:d.dataLabelContent,valueMin:d.valueMin,valueMax:d.valueMax,xMin:d.xMin,xMax:d.xMax,showXAxis:d.showXAxis,showYAxis:d.showYAxis,comboSecondaryAxis:d.comboSecondaryAxis,secondaryTitle:d.secondaryTitle,secondaryMin:d.secondaryMin,secondaryMax:d.secondaryMax,source:d.source,sourceNote:d.sourceNote,queryAudit:structuredClone(d.queryAudit),link:'',sourceLinks:[],sourceRows:[],sourceRetrievedAt:'',webDataEdited:false,legend:false,motion:'none',infographic:null,markers:[],overlays:[]};
 if(!recoverableProject(p))fail('The complete reviewed raw ratio column is not editable.');
 return p
}
function projectForSummary(config){
 const p={...structuredClone(initial),projectName:state.projectName,title:'Executive summary',subtitle:'',headers:['Category','Value'],rows:[['No chart data',null]],type:'bar',source:'Source-bound executive summary',link:'',sourceLinks:[],sourceRows:[],queryAudit:null,motion:'none',markers:[],overlays:[],infographic:InfographicStudio.normalize({format:'landscape',blocks:[{id:'summary-placeholder',kind:'text',x:44,y:45,width:720,height:70,title:'Executive summary',body:'Source binding requires review.',fontSize:24}]}),portableExecutiveSummary:structuredClone(config)};
 if(!recoverableProject(p))fail('The portable native summary cannot be saved.');
 return p
}
function commit(t,d,calculated=false,summary=false,quantityPrice=false,varianceWaterfall=false,sameUnitRatio=false){
 if(!scopeCurrent(t))fail('The local target deck changed. Review the current deck again.');
 // The old array and every sibling remain untouched. Store prior active slide
 // and histories in a new entry and build a prospective new deck separately.
 const p=varianceWaterfall?projectForVarianceWaterfall(d):sameUnitRatio?projectForSameUnitRatio(d):quantityPrice?projectForQuantityPrice(d):summary?projectForSummary(d):calculated?projectForCalculated(d):projectFor(d),expected=JSON.stringify(p),i=summary?t.deck.length:t.active+1,previous=witness(),priorAdd=lastAdd,operation=varianceWaterfall?'Change waterfall':sameUnitRatio?'Raw ratio slide':quantityPrice?'Quantity-price slide':summary?'Executive summary':calculated?'Calculated slide':'Grouped slide';
 if(!scopeCurrent(t))fail('The current chart or source changed. Review again.');
 const oldActive={roomId:t.deck[t.active].roomId,project:t.state,undo:t.undo.slice(),redo:t.redo.slice(),baseline:t.baseline},entry={project:p};
 const next=t.deck.slice();next[t.active]=oldActive;next.splice(i,0,entry);
 const expectedEntries=desc(next),expectedEntry=desc(entry),expectedOldActive=desc(oldActive);
 const projectGraph=graphOf([p,oldActive.undo,oldActive.redo]);
 const installed=()=>routeEpoch===t.routeEpoch&&location.hash==='#studio'&&!new URLSearchParams(location.search).has('room')&&!$('shareProject')?.hasAttribute('data-live')&&workspaceStorage()===previous.storage&&sessionStorage===previous.recovery&&state!==t.state&&JSON.stringify(state)===expected&&explicitSortStateVersion===t.version+1&&slideDeck===next&&activeSlide===i&&slideRange===null&&rangeAnchor===null&&baseline===null&&removedSlide===t.removed&&persistedSheetDraft===null&&!undoStack.length&&!redoStack.length&&ownEqual(next,expectedEntries)&&ownEqual(entry,expectedEntry)&&ownEqual(oldActive,expectedOldActive)&&projectGraph.intact()&&t.graph.intact([undoStack,redoStack]);
 try{
  mappedBrandLocalTransaction=true;
  svg(-1,structuredClone(p));
  if(!scopeCurrent(t,true)||JSON.stringify(p)!==expected||summary&&root.ChartformExecutiveSummaryPortable.resolveSync(nativeSummarySources(),d).status!=='resolved')fail('The reviewed project or target changed before installation.');
  slideDeck=next;
  if(showSlide(i)===false||!installed()||summary&&root.ChartformExecutiveSummaryPortable.resolveSync(nativeSummarySources(),d).status!=='resolved'||previous.storage.getItem(storeKey)!==previous.projectBytes||previous.recovery.getItem(recoveryKey)!==previous.recoveryBytes)fail('The full '+operation.toLowerCase()+' was refused or incomplete.');
  mappedBrandLocalTransaction=false;previous.storage.setItem(storeKey,expected);persistStudioRecovery();
  const saved=StudioRecovery.readSession();
  if(!installed()||previous.storage.getItem(storeKey)!==expected||recoveryStorageFailed||!saved||!same(saved.project,state)||!same(saved.deck,serializeSlideDeck())||!same(saved.undo,undoStack)||!same(saved.redo,redoStack))fail('The complete '+operation.toLowerCase()+' could not be saved exactly.');
  clearBatchUndo();lastAdd={before:previous,after:witness(),calculated,summary,quantityPrice,varianceWaterfall,sameUnitRatio};undoButton.textContent=varianceWaterfall?'Undo change waterfall':sameUnitRatio?'Undo raw ratio slide':quantityPrice?'Undo quantity-price slide':summary?'Undo executive summary':calculated?'Undo calculated slide':'Undo grouped slide';undoButton.hidden=false;
  return true;
 }catch(error){lastAdd=null;undoButton.hidden=true;try{rollback(previous,error,operation)}finally{if(calculated||summary||quantityPrice||varianceWaterfall||sameUnitRatio){lastAdd=priorAdd;syncUndo();syncBatchUndo()}}}finally{mappedBrandLocalTransaction=false}
}
// Only authentic opaque capture and pure confirmed calculation can use this
// internal additive transaction. No public arbitrary project/patch setter.
const summaryScopes=new WeakMap();
function captureSummary(){const t=snapshot();if(t.deck.some(e=>e.roomId))fail('Open a local deck.');const token=Object.freeze({});summaryScopes.set(token,t);return token}
function addSummary(token,receipt){const t=summaryScopes.get(token);summaryScopes.delete(token);if(!t||!scopeCurrent(t)||t.deck.some(e=>e.roomId))fail('Current exact local deck changed.');const a=root.ChartformExecutiveSummaryPortable.confirmCreation(receipt,{approved:true});if(a.status!=='authorized'||!root.ChartformExecutiveSummaryNative.render(root.ChartformExecutiveSummaryPortable.resolveSync(nativeSummarySources(),a.config)).includes('data-native-summary-status="resolved"'))fail('Review both exact sources again.');return commit(t,a.config,false,true)}
const calculatedScopes=new WeakMap();
function captureCalculated(){if(!knownWBTargetAllowed())fail('Select one unlocked ordinary chart.');const t=snapshot(),token=Object.freeze({});calculatedScopes.set(token,{target:t,used:false});return token}
function calculatedCurrent(token){try{const x=calculatedScopes.get(token);return !!x&&!x.used&&knownWBTargetAllowed()&&scopeCurrent(x.target)}catch{return false}}
async function addCalculated(token,file,raw,report,current){const x=calculatedScopes.get(token);if(!x||!calculatedCurrent(token)||typeof current!=='function'||!root.ChartformCalculatedWorksheetChart)fail('The current local deck or worksheet review changed.');const t=x.target;x.used=true;const alive=()=>{if(!knownWBTargetAllowed()||!scopeCurrent(t))return false;let yes=false;try{yes=current()===true}catch{return false}return yes&&knownWBTargetAllowed()&&scopeCurrent(t)};if(!alive())fail('The current source or chart approval changed.');const d=await root.ChartformCalculatedWorksheetChart.confirm(file,raw,report,{chartType:'bar',confirmNewChart:true,confirmSnapshot:true,current:alive});if(!alive())fail('Source, approval or deck changed before creation.');return commit(t,d,true)}
// Separate quantity-price creation authority, with an opaque target and the
// exact current callback bound on the new chart review through approval.
const quantityPriceScopes=new WeakMap();
function captureQuantityPrice(){
 if(!knownWBTargetAllowed())fail('Select one unlocked ordinary chart.');
 const t=snapshot(),token=Object.freeze({});if(t.deck.some(e=>e.roomId))fail('Open a local deck.');
 quantityPriceScopes.set(token,{target:t,used:false,job:null});return token
}
function quantityPriceCurrent(token){try{const e=quantityPriceScopes.get(token);return !!e&&knownWBTargetAllowed()&&scopeCurrent(e.target)}catch{return false}}
async function reviewQuantityPrice(token,file,raw,spec,current){
 const e=quantityPriceScopes.get(token);if(!e||e.used||!quantityPriceCurrent(token)||typeof current!=='function'||!root.ChartformQuantityPriceChart)fail('The current local deck or worksheet review changed.');
 const job={file,raw,spec,current};job.owner=()=>{if(e.job!==job||!quantityPriceCurrent(token))return false;let yes=false;try{yes=current()===true}catch{return false}return yes&&e.job===job&&quantityPriceCurrent(token)};e.job=job;
 if(!job.owner())fail('Current quantity-price selection changed.');
 const receipt=await root.ChartformQuantityPriceChart.review(file,raw,spec,job.owner);
 if(!job.owner())fail('Current quantity-price selection changed.');job.receipt=receipt;return receipt
}
async function addQuantityPrice(token,file,raw,spec,receipt,current){
 const e=quantityPriceScopes.get(token),j=e?.job;
 if(!e||e.used||!j||j.file!==file||j.raw!==raw||j.spec!==spec||j.receipt!==receipt||j.current!==current||!j.owner()||!root.ChartformQuantityPriceChart.isCurrent(receipt))fail('Current exact chart review or approval changed.');
 try{
  e.used=true;const d=await root.ChartformQuantityPriceChart.confirm(file,raw,spec,receipt,{approved:true,current:j.owner});
  if(d.status!=='confirmed-chart-draft'||!j.owner())fail('Quantity-price approval or source changed before creation.');
  const p=projectForQuantityPrice(d),proof=await root.ChartformQuantityPriceChart.verifyRetained(p,j.owner);
  if(proof.status!=='retained-consistent'||!j.owner())fail('Reviewed chart content could not be verified.');
  return commit(e.target,d,false,false,true)
 }finally{quantityPriceScopes.delete(token)}
}
// Separate waterfall creation authority: derive source from the actual live
// chart inside the opaque exact-deck transaction, never from caller data.
const varianceWaterfallScopes=new WeakMap();
function captureVarianceWaterfall(){
 if(!varianceWaterfallAllowed())fail('Select one eligible local two-series chart.');
 const target=snapshot(),source=advisorUI.source(state,annotationNewId(),linkedMetricScopeEpoch),token=Object.freeze({});
 if(target.deck.some(e=>e.roomId)||!scopeCurrent(target))fail('The local deck changed.');
 varianceWaterfallScopes.set(token,{target,source,used:false,job:null});
 return Object.freeze({token,headers:Object.freeze(source.headers.slice())})
}
function varianceWaterfallCurrent(token){try{const e=varianceWaterfallScopes.get(token);return !!e&&varianceWaterfallAllowed()&&scopeCurrent(e.target)}catch{return false}}
function reviewVarianceWaterfall(token,spec,input,current){
 const e=varianceWaterfallScopes.get(token);
 if(!e||e.used||!varianceWaterfallCurrent(token)||typeof current!=='function'||!root.ChartformVarianceWaterfall)fail('Current waterfall source changed.');
 const j={spec,input,current};j.owner=()=>{if(e.job!==j||!varianceWaterfallCurrent(token))return false;let yes=false;try{yes=current()===true}catch{return false}return yes&&e.job===j&&varianceWaterfallCurrent(token)};e.job=j;
 if(!j.owner())fail('Current waterfall declaration changed.');
 const receipt=root.ChartformVarianceWaterfall.review(e.source,spec,input,j.owner);if(!j.owner())fail('Current waterfall source changed.');j.receipt=receipt;return receipt
}
async function addVarianceWaterfall(token,spec,input,receipt,current){
 const e=varianceWaterfallScopes.get(token),j=e?.job;
 if(!e||e.used||!j||j.spec!==spec||j.input!==input||j.receipt!==receipt||j.current!==current||!j.owner()||!root.ChartformVarianceWaterfall.isCurrent(receipt))fail('Current exact waterfall review or approval changed.');
 try{
  e.used=true;const d=await root.ChartformVarianceWaterfall.confirm(e.source,spec,input,receipt,{approved:true,current:j.owner});
  if(d.status!=='confirmed-chart-draft'||!j.owner())fail('Waterfall source or approval changed.');
  const p=projectForVarianceWaterfall(d),proof=await root.ChartformVarianceWaterfall.verifyRetained(p,j.owner);
  if(proof.status!=='retained-consistent'||!j.owner())fail('Reviewed waterfall content could not be verified.');
  return commit(e.target,d,false,false,false,true)
 }finally{e.job=null}
}
const sameUnitRatioScopes=new WeakMap();
function captureSameUnitRatio(){
 if(!knownWBTargetAllowed())fail('Select one unlocked ordinary chart.');
 const t=snapshot(),token=Object.freeze({});if(t.deck.some(e=>e.roomId))fail('Open a local deck.');
 sameUnitRatioScopes.set(token,{target:t,used:false,job:null});return token
}
function sameUnitRatioCurrent(token){try{const e=sameUnitRatioScopes.get(token);return !!e&&knownWBTargetAllowed()&&scopeCurrent(e.target)}catch{return false}}
async function reviewSameUnitRatio(token,file,raw,spec,current){
 const e=sameUnitRatioScopes.get(token);if(!e||e.used||!sameUnitRatioCurrent(token)||typeof current!=='function'||!root.ChartformSameUnitRatioChart)fail('The current local deck or worksheet review changed.');
 const job={file,raw,spec,current};job.owner=()=>{if(e.job!==job||!sameUnitRatioCurrent(token))return false;let yes=false;try{yes=current()===true}catch{return false}return yes&&e.job===job&&sameUnitRatioCurrent(token)};e.job=job;
 if(!job.owner())fail('Current raw ratio selection changed.');
 const receipt=await root.ChartformSameUnitRatioChart.review(file,raw,spec,job.owner);
 if(!job.owner())fail('Current raw ratio selection changed.');job.receipt=receipt;return receipt
}
async function addSameUnitRatio(token,file,raw,spec,receipt,current){
 const e=sameUnitRatioScopes.get(token),j=e?.job;
 if(!e||e.used||!j||j.file!==file||j.raw!==raw||j.spec!==spec||j.receipt!==receipt||j.current!==current||!j.owner()||!root.ChartformSameUnitRatioChart.isCurrent(receipt))fail('Current exact chart review or approval changed.');
 try{
  e.used=true;const d=await root.ChartformSameUnitRatioChart.confirm(file,raw,spec,receipt,{approved:true,current:j.owner});
  if(d.status!=='confirmed-chart-draft'||!j.owner())fail('Quantity-price approval or source changed before creation.');
  const p=projectForSameUnitRatio(d),proof=await root.ChartformSameUnitRatioChart.verifyRetained(p,j.owner);
  if(proof.status!=='retained-consistent'||!j.owner())fail('Reviewed chart content could not be verified.');
  return commit(e.target,d,false,false,false,false,true)
 }finally{sameUnitRatioScopes.delete(token)}
}
// Wide CSV report creation shares the exact local additive transaction
// witness, but admits precisely two confirmed single-metric drafts at once.
const wideScopes=new WeakMap();
function wideAvailable(inside=false){return available(inside)&&knownWBTargetAllowed()&&slideDeck.length<=maxProjectSlides-2&&!slideDeck.some(e=>e.roomId)}
function captureWide(){
 if(!wideAvailable())fail('Open an unlocked ordinary local slide with room for two more slides and no pending edits.');
 const token=Object.freeze({}),t=witness();wideScopes.set(token,{target:t,used:false});return token;
}
function wideCurrent(token){try{const x=wideScopes.get(token);return !!x&&!x.used&&wideAvailable()&&scopeCurrent(x.target)}catch{return false}}
function projectForWide(d,precision){
 if(!d||!['bar','horizontal','line'].includes(d.chartType)||!Array.isArray(d.headers)||d.headers.length!==2||!Array.isArray(d.rows)||d.rows.length<2||d.rows.length>100||
 !d.source||!/^[a-f0-9]{64}$/.test(d.source.sha256)||d.source.rowCount!==d.rows.length||!d.mapping||d.mapping.category.header!==d.headers[0]||d.mapping.metric.header!==d.headers[1]||!d.coverage||typeof precision!=='string')fail('The reviewed single-metric report draft is not eligible.');
 const m=d.mapping,source=structuredClone(d.source),coverage=structuredClone(d.coverage),provenance={kind:'reviewed-wide-csv-metric',source,mapping:structuredClone(m),coverage,chronology:structuredClone(d.chronology),precisionBasis:precision};
 const unit=m.metric.unit+(m.metric.scale===1?'':' × '+String(m.metric.scale));
 const p={...structuredClone(initial),projectName:state.projectName,title:d.title,subtitle:d.subtitle,headers:structuredClone(d.headers),rows:structuredClone(d.rows),type:d.chartType,xTitle:d.xTitle,yTitle:d.yTitle,decimals:6,
  source:'Reviewed local wide CSV snapshot',sourceNote:'Local CSV snapshot · '+unit+' · '+m.period+' (not linked to the source file)',link:'',sourceLinks:[],sourceRows:[],queryAudit:{wideReport:provenance},legend:false,points:true,motion:'none',infographic:null,markers:[],overlays:[]};
 if(!recoverableProject(p))fail('The complete reviewed metric is not editable.');return p;
}
function wideSvg(project){
 const clone=structuredClone(project),before=JSON.stringify(clone),markup=svg(-1,clone,false,null,false);
 if(JSON.stringify(clone)!==before)fail('Report preview altered its cloned project.');
 const doc=new DOMParser().parseFromString(markup,'image/svg+xml'),root=doc.documentElement;
 if(root.localName!=='svg'||doc.querySelector('parsererror'))fail('Could not verify the reviewed chart SVG.');
 const rows=[...root.querySelectorAll('.markpoint[data-chart-row]')].map(n=>[Number(n.getAttribute('data-chart-row')),Number(n.getAttribute('data-chart-series')??0)]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const expected=project.rows.flatMap((r,i)=>r[1]===null?[]:[[i,0]]);
 if(!same(rows,expected))fail('The rendered chart does not retain every observed metric point.');
 return markup;
}
function widePreview(token,result){
 if(!wideCurrent(token)||result?.kind!=='wideCsvReportReview'||result.slides.length!==2)fail('Current exact report review changed.');
 const markup=result.slides.map(d=>wideSvg(projectForWide(d,result.precisionBasis)));
 if(!wideCurrent(token))fail('Current target changed during preview.');return markup;
}
function commitWide(t,d,alive){
 if(!wideAvailable()||!scopeCurrent(t)||d?.kind!=='confirmedWideCsvReportDraft'||d.canApply!==false||d.drafts.length!==2||
 d.drafts.some((x,i)=>x.kind!=='reviewedWideCsvMetricDraft'||x.slot!==i+1||!same(x.source,d.source)))fail('Expected two exact reviewed local metric slides.');
 const projects=d.drafts.map(x=>projectForWide(x,d.precisionBasis)),expected=projects.map(p=>JSON.stringify(p)),previous=witness(),priorAdd=lastAdd,priorBatch=lastBatch,i=t.active+1;
 if(!scopeCurrent(t)||!alive())fail('Current source, approval or target changed.');
 const oldActive={roomId:t.deck[t.active].roomId,project:t.state,undo:t.undo.slice(),redo:t.redo.slice(),baseline:t.baseline},entries=projects.map(project=>({project}));
 const next=t.deck.slice();next[t.active]=oldActive;next.splice(i,0,...entries);
 const expectedEntries=desc(next),entryDescriptors=entries.map(desc),oldActiveDesc=desc(oldActive),projectGraph=graphOf([...projects,oldActive.undo,oldActive.redo]);
 const expectedDeck=JSON.stringify({active:i,slides:next.map((e,j)=>j===i?null:e.project)});
 const installed=()=>routeEpoch===t.routeEpoch&&location.hash==='#studio'&&!new URLSearchParams(location.search).has('room')&&!$('shareProject')?.hasAttribute('data-live')&&workspaceStorage()===t.storage&&sessionStorage===t.recovery&&
 state!==t.state&&JSON.stringify(state)===expected[0]&&explicitSortStateVersion===t.version+1&&slideDeck===next&&activeSlide===i&&slideRange===null&&rangeAnchor===null&&baseline===null&&removedSlide===t.removed&&persistedSheetDraft===null&&!undoStack.length&&!redoStack.length&&
 ownEqual(next,expectedEntries)&&entries.every((entry,j)=>ownEqual(entry,entryDescriptors[j]))&&ownEqual(oldActive,oldActiveDesc)&&projectGraph.intact()&&t.graph.intact([undoStack,redoStack])&&JSON.stringify(serializeSlideDeck())===expectedDeck;
 try{
  mappedBrandLocalTransaction=true;
  for(const p of projects)wideSvg(p);
  if(!wideAvailable(true)||!scopeCurrent(t,true)||!alive(true)||!projectGraph.intact()||projects.some((p,j)=>JSON.stringify(p)!==expected[j]))fail('Current report, source or deck changed before installation.');
  slideDeck=next;
  if(showSlide(i)===false||!installed()||t.storage.getItem(storeKey)!==previous.projectBytes||t.recovery.getItem(recoveryKey)!==previous.recoveryBytes)fail('The complete two-slide report was refused or incomplete.');
  mappedBrandLocalTransaction=false;t.storage.setItem(storeKey,expected[0]);persistStudioRecovery();
  const saved=StudioRecovery.readSession();
  if(!installed()||t.storage.getItem(storeKey)!==expected[0]||recoveryStorageFailed||!saved||JSON.stringify(saved.project)!==expected[0]||JSON.stringify(saved.deck)!==expectedDeck||!same(saved.undo,undoStack)||!same(saved.redo,redoStack))fail('The full two-slide report could not be saved exactly.');
  clearBatchUndo();lastAdd={before:previous,after:witness(),wide:true};undoButton.textContent='Undo two report slides';undoButton.hidden=false;
  return true;
 }catch(error){try{rollback(previous,error,'Two-slide report')}finally{lastAdd=priorAdd;lastBatch=priorBatch;syncUndo();syncBatchUndo()}}
 finally{mappedBrandLocalTransaction=false}
}
async function addWide(token,file,catalog,plan,result,approvals,current){
 const x=wideScopes.get(token);if(!x||!wideCurrent(token)||typeof current!=='function')fail('Current report or target changed. Review again.');
 const t=x.target;x.used=true;
 const alive=(inside=false)=>{if(!wideAvailable(inside)||!scopeCurrent(t,inside))return false;let yes=false;try{yes=current()===true}catch{return false}return yes&&wideAvailable(inside)&&scopeCurrent(t,inside)};
 if(!alive())fail('Current report approval changed.');
 const d=await root.ChartformWideReport.confirm(file,catalog,plan,result,{approvals,wholeApproved:true,current:()=>alive()});
 if(!alive())fail('Current report approval or target changed.');return commitWide(t,d,alive);
}
function undo(){
 if(!undoCurrent()){syncUndo();notice('Added slide changed; use the normal slide removal controls if needed.');return}
 const {before,after,calculated,wide,summary,quantityPrice,varianceWaterfall,sameUnitRatio}=lastAdd;
 // Before mutating the new deck, ensure retained old chart/deck objects are
 // still identical excluding chart-history arrays now owned by new slide.
 if(!before.graph.intact([undoStack,redoStack])){lastAdd=null;syncUndo();notice('Previous chart changed; added-slide Undo is no longer available.');return}
 try{
  mappedBrandLocalTransaction=true;restore(before);render();restore(before);
  if(!restored(before))fail('Could not verify restoration of the previous deck.');
  lastAdd=null;undoButton.hidden=true;notice(varianceWaterfall?'Change waterfall removed; previous deck restored.':sameUnitRatio?'Raw ratio slide removed; previous deck restored.':quantityPrice?'Quantity-price slide removed; previous deck restored.':summary?'Executive summary removed; previous deck restored.':wide?'Both report slides removed; previous deck restored.':calculated?'Calculated slide removed; previous deck restored.':'Grouped slide removed; previous deck restored.');refreshController?.sync();
 }catch(error){try{rollback(after,error)}catch(e){notice(e.message)}if(!wide||!restored(after)){lastAdd=null;undoButton.hidden=true}}
 finally{mappedBrandLocalTransaction=false}
}
undoButton.addEventListener('click',undo);
// Never undo another edit or an altered recovery state. The immediate
// dedicated action is independent of ordinary chart undo history.
for(const event of ['input','change','click'])document.addEventListener(event,e=>{if(!e.target?.closest?.('#longPivotDialog,#openLongPivot,#undoLongPivot,#longPivotRefreshDialog,#openLongPivotRefresh,#longPivotBatchDialog,#openLongPivotBatch,#undoLongPivotBatch,#calcXlsxDialog,#openCalculatedXlsx,#calculatedRefreshDialog,#openCalculatedRefresh,#wideReportDialog,#openWideReport,#wideRefreshDialog,#openWideRefresh,#executiveSummaryDialog,#openExecutiveSummaryDraft,#calculatedSummaryDialog,#openCalculatedSummaryDraft,#calculatedSourceCoverageDialog,#openCalculatedSourceCoverage,#quantityPriceChartDialog,#openQuantityPriceChart,#varianceWaterfallDialog,#openVarianceWaterfall,#sameUnitRatioChartDialog,#openSameUnitRatioChart,#quantityPriceRefreshDialog,#openQuantityPriceRefresh,#sameUnitRatioRefreshDialog,#openSameUnitRatioRefresh'))queueMicrotask(()=>{syncUndo();syncBatchUndo()})});root.addEventListener('hashchange',()=>{routeEpoch++;syncUndo();syncBatchUndo()});
root.addEventListener('pagehide',()=>{routeEpoch++;syncUndo();syncBatchUndo()});
// Same-chart refresh is separate from additive grouped-slide creation. It
// keeps the old chart and all sibling entries, with one normal chart Undo.
function refreshTarget(){
 if(!available())fail('Finish or discard pending edits and open a local grouped chart in Studio.');
 root.ChartformLongDataPivotRefresh.verifyProject(state);return witness();
}
function refreshCurrent(t,inside=false){return available(inside)&&modelMatches(t)}
function refreshApply(t,d,calculated=false,current=()=>true,quantityPrice=false,sameUnitRatio=false){
 const operation=sameUnitRatio?'Raw ratio chart refresh':quantityPrice?'Quantity-price chart refresh':calculated?'Calculated chart refresh':'Grouped chart refresh';
 if(!refreshCurrent(t)||(sameUnitRatio?d?.kind!=='confirmedSameUnitRatioRefreshPatch'||d.status!=='authorized':quantityPrice?d?.kind!=='confirmedQuantityPriceRefreshPatch'||d.status!=='authorized':calculated?d?.kind!=='confirmedCalculatedRefreshPatch'||d.status!=='authorized':d?.kind!=='confirmedGroupedCsvRefreshDraft'||!['values-changed','provenance-only'].includes(d.status))||!d.patch||Object.keys(d.patch).length!==4||!['rows','queryAudit','subtitle','sourceNote'].every(k=>Object.hasOwn(d.patch,k)))fail('The reviewed chart or exact local target changed.');
 const previous=witness(),patch=structuredClone(d.patch),next={...t.state,...patch};
 if(sameUnitRatio){if(next.queryAudit?.sameUnitRatioChart?.kind!=='reviewed-recomputed-same-unit-ratio-d'||next.queryAudit.sameUnitRatioChart.unit!=='ratio'||next.queryAudit.sameUnitRatioChart.scale!==1||next.rows.some(r=>!Number.isFinite(r[1])||Object.is(r[1],-0)))fail('The complete reviewed raw ratio snapshot is not editable.')}
 else if(quantityPrice){if(next.queryAudit?.quantityPriceChart?.kind!=='reviewed-recomputed-quantity-price-d'||next.rows.some(r=>!Number.isFinite(r[1])))fail('The complete reviewed quantity-price snapshot is not editable.')}
 else if(!calculated)root.ChartformLongDataPivotRefresh.verifyProject(next);
 else if(next.queryAudit?.calculatedWorksheet?.kind!=='reviewed-recomputed-d-column'||next.rows.some(r=>!Number.isFinite(r[1])))fail('The complete calculated snapshot is not editable.');
 if(!recoverableProject(next)||!same(next.headers,t.state.headers)||next.rows.length!==t.state.rows.length||next.rows.some((r,i)=>r[0]!==t.state.rows[i][0]))fail('The complete fixed-cohort grouped chart is not editable.');
 if(globalThis.StudioArrange?.blocked(t.state,patch))fail('Unlock the selected chart before refreshing.');
 const expected=JSON.stringify(next),nextGraph=graphOf([next]),expectedUndo=desc([...t.undo,t.state].slice(-40)),emptyRedo=desc([]);
 const installed=()=>routeEpoch===t.routeEpoch&&location.hash==='#studio'&&!new URLSearchParams(location.search).has('room')&&!$('shareProject')?.hasAttribute('data-live')&&workspaceStorage()===t.storage&&sessionStorage===t.recovery&&state===next&&explicitSortStateVersion===t.version+1&&slideDeck===t.deck&&activeSlide===t.active&&slideRange===t.range&&rangeAnchor===t.anchor&&baseline===t.baseline&&removedSlide===t.removed&&persistedSheetDraft===t.draft&&t.graph.intact([undoStack,redoStack])&&nextGraph.intact()&&ownEqual(undoStack,expectedUndo)&&ownEqual(redoStack,emptyRedo)&&JSON.stringify(state)===expected;
 try{
  mappedBrandLocalTransaction=true;svg(-1,structuredClone(next));
  if(!refreshCurrent(t,true)||((calculated||quantityPrice||sameUnitRatio)&&(current()!==true||!refreshCurrent(t,true)))||!nextGraph.intact()||JSON.stringify(next)!==expected)fail('The current chart or reviewed values changed before refresh.');
  undoStack.push(t.state);if(undoStack.length>40)undoStack.shift();
  if(applyState(next)===false||!installed()||t.storage.getItem(storeKey)!==previous.projectBytes||t.recovery.getItem(recoveryKey)!==previous.recoveryBytes)fail('The '+operation.toLowerCase()+' was refused or incomplete.');
  mappedBrandLocalTransaction=false;t.storage.setItem(storeKey,expected);persistStudioRecovery();
  const saved=StudioRecovery.readSession();
  if(!installed()||t.storage.getItem(storeKey)!==expected||recoveryStorageFailed||!saved||!same(saved.project,state)||!same(saved.deck,serializeSlideDeck())||!same(saved.undo,undoStack)||!same(saved.redo,redoStack))fail('The complete '+operation.toLowerCase()+' could not be saved exactly.');
  clearBatchUndo();lastAdd=null;undoButton.hidden=true;return true;
 }catch(error){rollback(previous,error,operation)}finally{mappedBrandLocalTransaction=false}
}
// Separate quantity-price recurrence: a live exact graph witness, original
// and fresh local files, one-shot pure authorization, ordinary chart Undo.
function quantityPriceRefreshEligible(p){
 const a=p?.queryAudit?.quantityPriceChart,emptyArray=v=>Array.isArray(v)&&v.length===0,emptyObject=v=>v===undefined||v===null||Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===0;
 return !!a&&Object.keys(p.queryAudit).length===1&&a.kind==='reviewed-recomputed-quantity-price-d'&&a.profile==='quantity-unit-price-v1'&&a.sourceProfile==='excel-native-general'&&typeof a.sourceSHA256==='string'&&/^[a-f0-9]{64}$/.test(a.sourceSHA256)&&typeof a.contentSHA256==='string'&&/^[a-f0-9]{64}$/.test(a.contentSHA256)&&Number.isInteger(a.rowCount)&&a.rowCount>=1&&a.rowCount<=100&&p.rows.length===a.rowCount&&p.headers.length===2&&p.headers[0]===a.categoryHeader&&p.headers[1]===a.metricHeader&&['USD','EUR','GBP','INR'].includes(a.unit)&&[1,1000,1000000,1000000000].includes(a.scale)&&typeof a.period==='string'&&/^(?:FY)?[1-9]\d{3}(?:-Q[1-4])?$/.test(a.period)&&p.type==='bar'&&p.locked!==true&&p.skipPresentation!==true&&!p.infographic&&!p.readout&&!p.referenceImage&&!p.keepInk&&!p.comparisonAnnotation&&!p.comparisonAnnotationSource&&!p.comparisonFiltered&&!p.comparisonIdentityConflict&&p.comparisonFrom==null&&p.comparisonTo==null&&!p.comboSecondaryAxis&&!p.valueMin&&!p.valueMax&&!p.showBases&&!p.webDataEdited&&!p.link&&!p.sourceRetrievedAt&&['markers','overlays','sourceLinks','sourceRows','dataBases'].every(k=>emptyArray(p[k]))&&p.motion==='none'&&(p.hiddenLegends===undefined||emptyArray(p.hiddenLegends))&&emptyObject(p.detachedLegends)&&emptyObject(p.legendNames)&&emptyObject(p.motionElements)&&(p.motionElementOrder===undefined||emptyArray(p.motionElementOrder))&&(p.labelColumn===undefined||p.labelColumn===0)
}
const quantityPriceRefreshScopes=new WeakMap();
function canRefreshQuantityPrice(inside=false){try{return available(inside)&&knownWBTargetAllowed()&&!slideDeck.some(e=>e.roomId)&&quantityPriceRefreshEligible(state)}catch{return false}}
function captureQuantityPriceRefresh(){
 if(!canRefreshQuantityPrice())fail('Select one existing local verified quantity-price chart.');
 const token=Object.freeze({}),target=witness(),marker=state.queryAudit.quantityPriceChart;
 quantityPriceRefreshScopes.set(token,{target,used:false,job:null,installing:false});
 return Object.freeze({token,basis:Object.freeze({categoryHeader:marker.categoryHeader,metricHeader:marker.metricHeader,unit:marker.unit,scale:marker.scale,period:marker.period,rowCount:marker.rowCount})})
}
function quantityPriceRefreshCurrent(token){try{const e=quantityPriceRefreshScopes.get(token);return !!e&&canRefreshQuantityPrice(e.installing)&&modelMatches(e.target)}catch{return false}}
async function verifyQuantityPriceRefresh(token,current){
 const e=quantityPriceRefreshScopes.get(token),alive=()=>quantityPriceRefreshCurrent(token)&&current()===true&&quantityPriceRefreshCurrent(token);
 if(!e||!alive())return false;
 const proof=await root.ChartformQuantityPriceChart.verifyRetained(e.target.state,alive);return proof.status==='retained-consistent'&&alive()
}
async function reviewQuantityPriceRefresh(token,oldFile,oldRaw,freshFile,freshRaw,current){
 const e=quantityPriceRefreshScopes.get(token);
 if(!e||e.used||!quantityPriceRefreshCurrent(token)||typeof current!=='function'||!root.ChartformQuantityPriceRefresh)fail('Current local quantity-price chart changed.');
 const j={oldFile,oldRaw,freshFile,freshRaw,current};j.owner=()=>{if(e.job!==j||!quantityPriceRefreshCurrent(token))return false;let yes=false;try{yes=current()===true}catch{return false}return yes&&e.job===j&&quantityPriceRefreshCurrent(token)};e.job=j;
 if(!j.owner())fail('Current local refresh scope changed.');
 const receipt=await root.ChartformQuantityPriceRefresh.review(e.target.state,oldFile,oldRaw,freshFile,freshRaw,j.owner);if(!j.owner())fail('Current local refresh scope changed.');j.receipt=receipt;return receipt
}
async function applyQuantityPriceRefresh(token,receipt,selectedIds,current){
 const e=quantityPriceRefreshScopes.get(token),j=e?.job;
 if(!e||e.used||!j||j.receipt!==receipt||j.current!==current||!j.owner()||!Array.isArray(selectedIds)||selectedIds.length!==receipt.candidates?.length||selectedIds.some((v,i)=>v!==receipt.candidates[i].id))fail('Current exact refresh or approval changed.');
 try{
  e.used=true;
  const d=await root.ChartformQuantityPriceRefresh.confirm(receipt,{selectedIds,approveFreshPeriod:true,approveRefresh:true,current:j.owner});
  if(d.status!=='authorized'||!j.owner())fail('Current exact original or fresh worksheet changed.');
  const next={...e.target.state,...structuredClone(d.patch)},proof=await root.ChartformQuantityPriceChart.verifyRetained(next,j.owner);
  if(proof.status!=='retained-consistent'||!j.owner())fail('The reviewed replacement snapshot could not be verified.');
  const authorized=root.ChartformQuantityPriceRefresh.take(e.target.state,d,j.owner);
  if(authorized.status!=='authorized'||!j.owner())fail('The exact current refresh is no longer approved.');
  e.installing=true;
  return refreshApply(e.target,authorized,false,j.owner,true)
 }finally{e.installing=false;e.job=null}
}
function sameUnitRatioRefreshEligible(p){
 const a=p?.queryAudit?.sameUnitRatioChart,emptyArray=v=>Array.isArray(v)&&v.length===0,emptyObject=v=>v===undefined||v===null||Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===0;
 return !!a&&Object.keys(p.queryAudit).length===1&&a.kind==='reviewed-recomputed-same-unit-ratio-d'&&a.profile==='same-unit-ratio-v1'&&a.sourceProfile==='excel-native-general'&&typeof a.sourceSHA256==='string'&&/^[a-f0-9]{64}$/.test(a.sourceSHA256)&&typeof a.contentSHA256==='string'&&/^[a-f0-9]{64}$/.test(a.contentSHA256)&&Number.isInteger(a.rowCount)&&a.rowCount>=1&&a.rowCount<=100&&p.rows.length===a.rowCount&&p.headers.length===2&&p.headers[0]===a.categoryHeader&&p.headers[1]===a.metricHeader&&a.unit==='ratio'&&a.scale===1&&['USD','EUR','GBP','INR','count','units'].includes(a.operandUnit)&&[1,1000,1000000,1000000000].includes(a.operandScale)&&typeof a.period==='string'&&/^(?:FY)?[1-9]\d{3}(?:-Q[1-4])?$/.test(a.period)&&p.type==='bar'&&p.locked!==true&&p.skipPresentation!==true&&!p.infographic&&!p.readout&&!p.referenceImage&&!p.keepInk&&!p.comparisonAnnotation&&!p.comparisonAnnotationSource&&!p.comparisonFiltered&&!p.comparisonIdentityConflict&&p.comparisonFrom==null&&p.comparisonTo==null&&!p.comboSecondaryAxis&&!p.valueMin&&!p.valueMax&&!p.showBases&&!p.webDataEdited&&!p.link&&!p.sourceRetrievedAt&&['markers','overlays','sourceLinks','sourceRows','dataBases'].every(k=>emptyArray(p[k]))&&p.decimals===6&&p.dataLabelContent==='value'&&p.showXAxis===true&&p.showYAxis===true&&p.xMin===''&&p.xMax===''&&p.secondaryTitle===''&&p.secondaryMin===''&&p.secondaryMax===''&&p.motion==='none'&&(p.hiddenLegends===undefined||emptyArray(p.hiddenLegends))&&emptyObject(p.detachedLegends)&&emptyObject(p.legendNames)&&emptyObject(p.motionElements)&&(p.motionElementOrder===undefined||emptyArray(p.motionElementOrder))&&(p.labelColumn===undefined||p.labelColumn===0)
}
const sameUnitRatioRefreshScopes=new WeakMap();
function canRefreshSameUnitRatio(inside=false){try{return available(inside)&&knownWBTargetAllowed()&&!slideDeck.some(e=>e.roomId)&&sameUnitRatioRefreshEligible(state)}catch{return false}}
function captureSameUnitRatioRefresh(){
 if(!canRefreshSameUnitRatio())fail('Select one existing local verified raw ratio chart.');
 const token=Object.freeze({}),target=witness(),marker=state.queryAudit.sameUnitRatioChart;
 sameUnitRatioRefreshScopes.set(token,{target,used:false,job:null,installing:false});
 return Object.freeze({token,basis:Object.freeze({categoryHeader:marker.categoryHeader,metricHeader:marker.metricHeader,unit:marker.unit,scale:marker.scale,operandUnit:marker.operandUnit,operandScale:marker.operandScale,period:marker.period,rowCount:marker.rowCount})})
}
function sameUnitRatioRefreshCurrent(token){try{const e=sameUnitRatioRefreshScopes.get(token);return !!e&&canRefreshSameUnitRatio(e.installing)&&modelMatches(e.target)}catch{return false}}
async function verifySameUnitRatioRefresh(token,current){
 const e=sameUnitRatioRefreshScopes.get(token),alive=()=>sameUnitRatioRefreshCurrent(token)&&current()===true&&sameUnitRatioRefreshCurrent(token);
 if(!e||!alive())return false;
 const proof=await root.ChartformSameUnitRatioChart.verifyRetained(e.target.state,alive);return proof.status==='retained-consistent'&&alive()
}
async function reviewSameUnitRatioRefresh(token,oldFile,oldRaw,freshFile,freshRaw,current){
 const e=sameUnitRatioRefreshScopes.get(token);
 if(!e||e.used||!sameUnitRatioRefreshCurrent(token)||typeof current!=='function'||!root.ChartformSameUnitRatioRefresh)fail('Current local raw ratio chart changed.');
 const j={oldFile,oldRaw,freshFile,freshRaw,current};j.owner=()=>{if(e.job!==j||!sameUnitRatioRefreshCurrent(token))return false;let yes=false;try{yes=current()===true}catch{return false}return yes&&e.job===j&&sameUnitRatioRefreshCurrent(token)};e.job=j;
 if(!j.owner())fail('Current local refresh scope changed.');
 const receipt=await root.ChartformSameUnitRatioRefresh.review(e.target.state,oldFile,oldRaw,freshFile,freshRaw,j.owner);if(!j.owner())fail('Current local refresh scope changed.');j.receipt=receipt;return receipt
}
async function applySameUnitRatioRefresh(token,receipt,selectedIds,current){
 const e=sameUnitRatioRefreshScopes.get(token),j=e?.job;
 if(!e||e.used||!j||j.receipt!==receipt||j.current!==current||!j.owner()||!Array.isArray(selectedIds)||selectedIds.length!==receipt.candidates?.length||selectedIds.some((v,i)=>v!==receipt.candidates[i].id))fail('Current exact refresh or approval changed.');
 try{
  e.used=true;
  const d=await root.ChartformSameUnitRatioRefresh.confirm(receipt,{selectedIds,approveFreshPeriod:true,approveRefresh:true,current:j.owner});
  if(d.status!=='authorized'||!j.owner())fail('Current exact original or fresh worksheet changed.');
  const next={...e.target.state,...structuredClone(d.patch)},proof=await root.ChartformSameUnitRatioChart.verifyRetained(next,j.owner);
  if(proof.status!=='retained-consistent'||!j.owner())fail('The reviewed replacement snapshot could not be verified.');
  const authorized=root.ChartformSameUnitRatioRefresh.take(e.target.state,d,j.owner);
  if(authorized.status!=='authorized'||!j.owner())fail('The exact current refresh is no longer approved.');
  e.installing=true;
  return refreshApply(e.target,authorized,false,j.owner,false,true)
 }finally{e.installing=false;e.job=null}
}
// Two-target recurring deck refresh: one active chart and one explicit
// visible sibling. Shares complete descriptor witness with grouped creation.
let lastBatch=null;
const batchUndoButton=$('undoLongPivotBatch');
function batchCanOpen(){
 return available()&&chosenSlides().length===1&&chosenSlides()[0]===activeSlide&&!!state.queryAudit?.longPivot&&slideDeck.some((e,i)=>i!==activeSlide&&e.project?.queryAudit?.longPivot&&!e.project.skipPresentation&&!e.project.locked)
}
function batchCapture(){
 if(!batchCanOpen())fail('Open one local grouped chart with a second visible grouped slide and no pending edits.');
 const t=witness(),active={index:t.active,project:t.state},prior=root.ChartformLongDataPivotRefresh.verifyProject(active.project);
 if(new Set(t.deck).size!==t.deck.length)fail('The local deck has ambiguous slide entries.');
 const siblings=t.deck.flatMap((entry,i)=>{
  if(i===t.active||!entry.project)return [];
  try{
   const old=root.ChartformLongDataPivotRefresh.verifyProject(entry.project),a=prior.mapping,b=old.mapping;
   if(!same(prior.source,old.source)||a.categoryHeader!==b.categoryHeader||a.seriesHeader!==b.seriesHeader||a.categoryIndex!==b.categoryIndex||a.seriesIndex!==b.seriesIndex||a.metricHeader===b.metricHeader||a.metricIndex===b.metricIndex||a.period!==b.period||a.rowGrain!==b.rowGrain)return [];
   return [{index:i,project:entry.project}]
  }catch{return []}
 });
 if(!siblings.length)fail('No other eligible grouped chart retains the same source, dimensions and prior period for a distinct metric.');
 return {witness:t,active,siblings}
}
function batchScopeCurrent(s,inside=false){
 return available(inside)&&chosenSlides().length===1&&chosenSlides()[0]===activeSlide&&modelMatches(s.witness)
}
function batchUndoCurrent(){
 return !!lastBatch&&available()&&modelMatches(lastBatch.after)&&lastBatch.before.graph.intact([undoStack,redoStack,lastBatch.entry])
}
function syncBatchUndo(){
 try{batchUndoButton.hidden=!batchUndoCurrent()}catch{batchUndoButton.hidden=true}
 if(batchUndoButton.hidden)lastBatch=null;else batchUndoButton.textContent=lastBatch.wide?'Undo wide refresh':'Undo grouped refresh';
 calculatedRefreshController?.sync();
}
function clearBatchUndo(){lastBatch=null;batchUndoButton.hidden=true}
function wideRefreshCanOpen(){
 return available()&&!slideDeck.some(e=>e.roomId)&&chosenSlides().length===1&&chosenSlides()[0]===activeSlide&&!!state.queryAudit?.wideReport&&slideDeck.some((e,i)=>i!==activeSlide&&e.project?.queryAudit?.wideReport&&!e.project.skipPresentation&&!e.project.locked)
}
function wideRefreshCapture(){
 if(!wideRefreshCanOpen())fail('Open one local wide metric chart with a second visible metric slide and no pending edits.');
 const t=witness(),active={index:t.active,project:t.state},prior=root.ChartformWideReport.verifyRetainedMetric(active.project);
 if(new Set(t.deck).size!==t.deck.length)fail('The local deck has ambiguous slide entries.');
 const siblings=t.deck.flatMap((entry,i)=>{
  if(i===t.active||!entry.project)return [];
  try{
   const old=root.ChartformWideReport.verifyRetainedMetric(entry.project),a=prior.mapping,b=old.mapping;
   if(!same(prior.source,old.source)||!same(a.category,b.category)||a.metric.header===b.metric.header||a.metric.index===b.metric.index||a.snapshot!==b.snapshot||a.period!==b.period||!same(active.project.rows.map(r=>r[0]),entry.project.rows.map(r=>r[0])))return [];
   return [{index:i,project:entry.project}]
  }catch{return []}
 });
 if(!siblings.length)fail('No visible eligible metric chart shares the same retained source, category order and prior period.');
 return {witness:t,active,siblings,wide:true}
}
function wideRefreshCurrent(s,inside=false){return s.wide===true&&!slideDeck.some(e=>e.roomId)&&batchScopeCurrent(s,inside)}
function wideRefreshApply(scope,targets,file,catalog,plan,policies,draft,current){
 if(!wideRefreshCurrent(scope)||targets.length!==2||targets[0]!==scope.active||!scope.siblings.includes(targets[1])||targets[0].project!==state||targets[0].index!==activeSlide||slideDeck[targets[1].index].project!==targets[1].project)fail('Exact active and sibling metric selection changed.');
 const authorized=root.ChartformWideReportRefresh.take(targets,file,catalog,plan,policies,draft,current);
 return installBatch(scope,targets,authorized,current,true);
}
function batchApply(scope,targets,file,catalog,plans,draft,current){
 if(!batchScopeCurrent(scope)||targets.length!==2||targets[0]!==scope.active||!scope.siblings.includes(targets[1])||targets[0].project!==state||
    targets[0].index!==activeSlide||slideDeck[targets[1].index].project!==targets[1].project)fail('Exact active and sibling slide selection changed.');
 const authorized=root.ChartformLongDataPivotBatch.take(targets,file,catalog,plans,draft,current);
 return installBatch(scope,targets,authorized,current,false);
}
function installBatch(scope,targets,authorized,current,wide){
 const t=scope.witness,entry=t.deck[targets[1].index],operation=wide?'Wide metric refresh':'Grouped deck refresh',valid=inside=>wide?wideRefreshCurrent(scope,inside):batchScopeCurrent(scope,inside);
 if(authorized.kind!==(wide?'confirmedWideCsvRefreshDraft':'confirmedGroupedCsvBatchDraft')||authorized.targets.length!==2||authorized.targets.some((r,i)=>r.index!==targets[i].index||
  !['values-changed','provenance-only'].includes(r.status)||!r.patch||Object.keys(r.patch).length!==4||!['rows','queryAudit','subtitle','sourceNote'].every(k=>Object.hasOwn(r.patch,k))))fail('Expected two exact reviewed grouped chart patches.');
 if(['undo','redo'].some(k=>entry[k]!==undefined&&(!Array.isArray(entry[k])||entry[k]===undoStack||entry[k]===redoStack)))fail('Selected sibling history is not ordinary independent slide history.');
 const next=authorized.targets.map((r,i)=>{
  const old=targets[i].project,patch=structuredClone(r.patch),p={...old,...patch};
  if(wide)root.ChartformWideReport.verifyRetainedMetric(p);else root.ChartformLongDataPivotRefresh.verifyProject(p);
  if(!recoverableProject(p)||!same(p.headers,old.headers)||p.rows.length!==old.rows.length||p.rows.some((row,j)=>row[0]!==old.rows[j][0])||root.StudioArrange?.blocked(old,patch))fail('A reviewed target is no longer an editable fixed-cohort chart.');
  return p
 });
 const previous=witness(),priorAdd=lastAdd,priorBatch=lastBatch,priorEntryDesc=desc(entry),siblingUndo=[...(entry.undo||[]),targets[1].project].slice(-40),siblingRedo=[];
 const expectedActiveUndo=desc([...t.undo,t.state].slice(-40)),emptyRedo=desc([]),expectedEntry={...priorEntryDesc};
 for(const [k,v] of Object.entries({project:next[1],undo:siblingUndo,redo:siblingRedo}))expectedEntry[k]=priorEntryDesc[k]?{...priorEntryDesc[k],value:v}:{value:v,writable:true,configurable:true,enumerable:true};
 const nextGraph=graphOf([...next,siblingUndo,siblingRedo]),expected=next.map(p=>JSON.stringify(p)),expectedDeck=JSON.stringify({active:t.active,slides:t.deck.map((e,i)=>i===t.active?null:i===targets[1].index?next[1]:e.project)});
 const installed=()=>routeEpoch===t.routeEpoch&&location.hash==='#studio'&&!new URLSearchParams(location.search).has('room')&&!$('shareProject')?.hasAttribute('data-live')&&
  workspaceStorage()===t.storage&&sessionStorage===t.recovery&&state===next[0]&&explicitSortStateVersion===t.version+1&&slideDeck===t.deck&&activeSlide===t.active&&
  slideRange===t.range&&rangeAnchor===t.anchor&&baseline===t.baseline&&removedSlide===t.removed&&persistedSheetDraft===t.draft&&t.graph.intact([undoStack,redoStack,entry])&&
  nextGraph.intact()&&ownEqual(entry,expectedEntry)&&ownEqual(undoStack,expectedActiveUndo)&&ownEqual(redoStack,emptyRedo)&&JSON.stringify(state)===expected[0]&&
  JSON.stringify(entry.project)===expected[1]&&JSON.stringify(serializeSlideDeck())===expectedDeck;
 try{
  mappedBrandLocalTransaction=true;
  for(const p of next)if(wide)wideSvg(p);else svg(-1,structuredClone(p));
  if(!valid(true)||current(true)!==true||!valid(true)||!nextGraph.intact()||next.some((p,i)=>JSON.stringify(p)!==expected[i]))fail('Current deck, source or reviewed values changed before batch installation.');
  entry.project=next[1];entry.undo=siblingUndo;entry.redo=siblingRedo;
  undoStack.push(t.state);if(undoStack.length>40)undoStack.shift();
  if(applyState(next[0])===false||!installed()||t.storage.getItem(storeKey)!==previous.projectBytes||t.recovery.getItem(recoveryKey)!==previous.recoveryBytes)fail('The full grouped batch was refused or incomplete.');
  mappedBrandLocalTransaction=false;t.storage.setItem(storeKey,expected[0]);persistStudioRecovery();
  const saved=StudioRecovery.readSession();
  if(!installed()||t.storage.getItem(storeKey)!==expected[0]||recoveryStorageFailed||!saved||JSON.stringify(saved.project)!==expected[0]||JSON.stringify(saved.deck)!==expectedDeck||!same(saved.undo,undoStack)||!same(saved.redo,redoStack))fail('Both reviewed charts could not be saved exactly.');
  lastAdd=null;undoButton.hidden=true;lastBatch={before:previous,after:witness(),entry,wide};batchUndoButton.textContent=wide?'Undo wide refresh':'Undo grouped refresh';batchUndoButton.hidden=false;
  return true
 }catch(error){clearBatchUndo();try{rollback(previous,error,operation)}finally{if(wide){lastAdd=priorAdd;lastBatch=priorBatch;syncUndo();syncBatchUndo()}}}finally{mappedBrandLocalTransaction=false}
}
function undoBatch(){
 if(!batchUndoCurrent()){syncBatchUndo();notice('The deck changed; batch Undo is no longer available.');return}
 const prior=lastBatch,{before,after,wide}=prior;
 try{
  mappedBrandLocalTransaction=true;restore(before);render();restore(before);
  if(!restored(before))fail('Could not verify restoration of the full previous deck.');
  clearBatchUndo();notice(wide?'Both previous wide metric charts, source audits and histories restored.':'Both previous grouped charts, source audits and histories restored.');refreshController?.sync();batchController?.sync();wideRefreshController?.sync()
 }catch(error){try{rollback(after,error,wide?'Wide refresh Undo':'Grouped deck Undo')}catch(e){notice(e.message)}if(wide&&restored(after)){lastBatch=prior;syncBatchUndo()}else clearBatchUndo()}
 finally{mappedBrandLocalTransaction=false;refreshController?.sync();batchController?.sync();wideRefreshController?.sync()}
}
batchUndoButton.addEventListener('click',undoBatch);

// Separate local two-object refresh: sparse plan is evidence only, never a
// generic application callback. Active ordinary chart + distinct table sibling.
let lastChartTable=null;
const pairUndo=$('undoChartTableRefresh'),pairRedo=$('redoChartTableRefresh');
const nonemptyPair=v=>Array.isArray(v)?v.length>0:v&&typeof v==='object'?Object.keys(v).length>0:!!v;
function pairMetadataAllowed(p){return !!p&&!p.locked&&!p.queryAudit&&!p.portableExecutiveSummary&&!p.referenceImage&&!p.aiComposition&&!p.webDataEdited&&!p.sourceRetrievedAt&&!p.link&&!p.comparisonAnnotation&&!p.comparisonFiltered&&!p._panelRowOrder&&!p._panelColumns&&!p._fluidPanel&&!p.usesActiveChartRows&&!p.infographic?.blocks?.some(b=>b.locked||b.localTable)&&![p.sourceLinks,p.sourceRows,p.dataBases,p.markers,p.overlays].some(nonemptyPair)&&!/(?:reviewed|verified|snapshot)/i.test(p.source||'')}
function pairCandidates(){
 if(!available()||slideDeck.some(e=>e.roomId)||chosenSlides().length!==1||chosenSlides()[0]!==activeSlide||!pairMetadataAllowed(state)||state.infographic||!['bar','horizontal','line'].includes(state.type))return [];
 const other=slideDeck.flatMap((e,i)=>i!==activeSlide&&e.project&&!e.project.skipPresentation&&pairMetadataAllowed(e.project)&&e.project.infographic?.blocks?.length===1?[{index:i,project:e.project}]:[]);
 return other.filter(x=>root.ChartformStudioChartTableReconcileUI.eligible([{project:state,hidden:false},{project:x.project,hidden:false}]));
}
function canOpenChartTableRefresh(){try{return pairCandidates().length>0}catch{return false}}
function chartTableHistoryState(){try{if(!lastChartTable||!available())return null;const t=lastChartTable,last=t.position==='after'?t.after:t.before;if(!modelMatches(last)){lastChartTable=null;return null}return t.position==='after'?'undo':'redo'}catch{return null}}
function syncChartTableHistory(){const phase=chartTableHistoryState();if(pairUndo)pairUndo.hidden=phase!=='undo';if(pairRedo)pairRedo.hidden=phase!=='redo';if(!phase)return;for(const id of ['undo','undoData'])if($(id)){$(id).disabled=phase!=='undo';$(id).title='Undo both chart and table refresh'}for(const id of ['redo','redoData'])if($(id)){$(id).disabled=phase!=='redo';$(id).title='Redo both chart and table refresh'}}
function clearChartTableHistory(){lastChartTable=null;if(pairUndo)pairUndo.hidden=true;if(pairRedo)pairRedo.hidden=true}
function chartTableHistory(action){
 const phase=chartTableHistoryState();if(!phase)return null;if(action!==phase){notice('Use the available whole chart/table '+phase+' before further edits.');return false}
 const job=lastChartTable,from=phase==='undo'?job.after:job.before,to=phase==='undo'?job.before:job.after;
 try{mappedBrandLocalTransaction=true;invalidateLinkedMetricScope();restore(to);render();restore(to);if(!restored(to))fail('Whole chart/table history could not be restored.');job.position=phase==='undo'?'before':'after';notice(phase==='undo'?'Both previous chart and table restored.':'Both refreshed chart and table restored.');return true}
 catch(err){try{rollback(from,err,'Chart/table '+phase)}catch(e){notice(e.message)}if(!restored(from))clearChartTableHistory();return false}
 finally{mappedBrandLocalTransaction=false;syncChartTableHistory()}
}
pairUndo?.addEventListener('click',()=>chartTableHistory('undo'));pairRedo?.addEventListener('click',()=>chartTableHistory('redo'));
for(const event of ['input','change','click'])document.addEventListener(event,()=>queueMicrotask(syncChartTableHistory));root.addEventListener('hashchange',clearChartTableHistory);root.addEventListener('pagehide',clearChartTableHistory);
function chartTablePlanEngine(kind){if(kind==='csv')return root.ChartformStudioChartTableRefreshPlan;if(kind==='xlsx')return root.ChartformStudioChartTableXlsxRefreshPlan;fail('Unknown explicit chart/table source kind.')}
function checkedXlsxPairPlan(plan,spec){
 const w=spec.worksheet,selected=plan.worksheet,addr=n=>n<=26?String.fromCharCode(64+n):'A'+String.fromCharCode(64+n-26);
 if(plan.sourceType!=='xlsx-general-values-only'||!w||w.selectable!==true||!selected||plan.sourceSHA256!==w.sourceSHA256||!['sheetId','name','relationshipId','part'].every(k=>selected[k]===w[k])||!Number.isSafeInteger(spec.sourceKeyColumn)||!Number.isSafeInteger(spec.sourceMetricColumn)||spec.sourceKeyColumn<1||spec.sourceMetricColumn<1||spec.sourceKeyColumn>32||spec.sourceMetricColumn>32||spec.sourceKeyColumn===spec.sourceMetricColumn)fail('Exact worksheet source binding changed.');
 for(const p of plan.patches)for(const c of p.cells){
  if(c.sourceColumn!==spec.sourceMetricColumn||c.sourceKeyColumn!==spec.sourceKeyColumn||!Number.isSafeInteger(c.sourceRecord)||c.sourceRecord<2||c.sourceCell!==addr(c.sourceColumn)+c.sourceRecord||c.sourceKeyCell!==addr(c.sourceKeyColumn)+c.sourceRecord||root.PptxRevision.parseNumericEdit(c.rawLexical)!==c.after||c.after===0&&c.rawLexical.startsWith('-'))fail('Exact physical worksheet cell proof changed.');
 }
}
function captureChartTableRefresh(parent,kind='csv'){
 const planEngine=chartTablePlanEngine(kind);
 if(!planEngine||!parent?.open||parent.id!==(kind==='xlsx'?'studioChartTableXlsxRefreshDialog':'studioChartTableRefreshDialog')||!canOpenChartTableRefresh())fail('Choose a compatible active chart and distinct local table slide.');
 const t=witness(),choices=pairCandidates(),projects=t.deck.map((e,i)=>i===t.active?t.state:e.project),slides=projects.map(p=>({name:p.title||'Untitled',hidden:p.skipPresentation===true,project:p}));
 if(new Set(t.deck).size!==t.deck.length||new Set(projects).size!==projects.length)fail('Ambiguous deck scope.');
 let job=null,installing=false;
 const valid=()=>parent.open&&parent.isConnected&&available(installing)&&modelMatches(t)&&!t.deck.some(e=>e.roomId);
 async function prepare(file,spec,current){
  if(job?.draft)planEngine.retire(job.draft);job=null;
  if(!valid()||current()!==true||spec.chartIndex!==t.active||!choices.some(x=>x.index===spec.tableIndex))fail('Exact active chart/table selection changed.');
  const j={file,spec,current,draft:null,used:false};job=j;
  const owner=()=>job===j&&valid()&&current()===true;
  const d=await planEngine.prepare(slides,file,spec,owner);
  if(!owner())fail('Current deck, file or selection changed.');j.draft=d;return d
 }
 async function apply(draft,approval,current){
  const j=job;if(!j||j.used||j.draft!==draft||!valid()||j.current()!==true||current()!==true)fail('Fresh exact approval required.');j.used=true;
  const owner=()=>job===j&&valid()&&j.current()===true&&current()===true;
  let plan;try{
   plan=await planEngine.approve(draft,approval);
   if(plan.status!=='planned'||!owner()||!planEngine.isCurrent(plan))fail('Held: reviewed chart/table plan no longer current.');
   if(kind==='xlsx')checkedXlsxPairPlan(plan,j.spec);else if(plan.sourceType||plan.worksheet)fail('Unexpected workbook evidence in the CSV route.');
   const raw=await Blob.prototype.arrayBuffer.call(j.file),digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',raw))].map(n=>n.toString(16).padStart(2,'0')).join('');
   if(digest!==plan.sourceSHA256||!owner()||!planEngine.isCurrent(plan))fail('Fresh source or approval changed.');
   installing=true;return installChartTable(t,choices,plan,owner,kind);
  }finally{installing=false;if(plan)planEngine.retire(plan);job=null}
 }
 function retire(){if(job?.draft)planEngine.retire(job.draft);job=null}
 return {slides,active:t.active,tableIndices:choices.map(x=>x.index),valid,prepare,apply,retire}
}
function installChartTable(t,choices,plan,owner,kind){
 const proof=chartTablePlanEngine(kind);
 if(!owner()||!proof.isCurrent(plan)||plan.canApply!==false||plan.scope.chartIndex!==t.active||plan.patches.length!==2||plan.patches[0].slideIndex!==t.active||plan.patches[1].slideIndex!==plan.scope.tableIndex||!choices.some(x=>x.index===plan.scope.tableIndex))fail('Exact dedicated chart/table scope required.');
 const entry=t.deck[plan.scope.tableIndex],old=[t.state,entry.project],priorEntry=desc(entry),priorPair=lastChartTable,priorAdd=lastAdd,priorBatch=lastBatch;
 const next=plan.patches.map((patch,i)=>{
  const p=old[i],column=i===0?1:plan.scope.tableMetricColumn;
  if(!pairMetadataAllowed(p)||patch.columnIndex!==column||patch.changedRows!==plan.changedRows||patch.unchangedRows!==plan.unchangedRows||patch.cells.length!==patch.changedRows||p.rows.length!==patch.changedRows+patch.unchangedRows||p.headers[column]!==plan.scope.metricHeader||p.headers[0]!==plan.scope.categoryHeader)fail('Exact selected chart/table scope changed.');
  const rows=p.rows.map(r=>r.slice()),seen=new Set();
  for(const cell of patch.cells){const j=cell.row-1;if(!Number.isSafeInteger(j)||j<0||j>=rows.length||seen.has(j)||!Object.is(rows[j][column],cell.before)||!root.PptxRevision.validNativeNumber(cell.after)||Object.is(cell.after,-0))fail('Exact selected old cell changed.');seen.add(j);rows[j][column]=cell.after}
  if(rows.some((r,j)=>r.length!==p.rows[j].length||r.some((v,k)=>!(k===column&&seen.has(j))&&!Object.is(v,p.rows[j][k]))))fail('Unexpected selected-row patch.');
  const candidate={...p,rows};
  if(!recoverableProject(candidate)||root.StudioArrange?.blocked(p,{rows})||Object.keys(p).some(k=>k!=='rows'&&candidate[k]!==p[k]))fail('Unsupported editable target or changed structural field.');
  return candidate
 });
 const nextGraph=graphOf(next),expected=next.map(p=>JSON.stringify(p)),expectedEntry={...priorEntry,project:{...priorEntry.project,value:next[1]}},expectedDeck=JSON.stringify({active:t.active,slides:t.deck.map((e,i)=>i===t.active?null:i===plan.scope.tableIndex?next[1]:e.project)});
 const installed=()=>routeEpoch===t.routeEpoch&&location.hash==='#studio'&&!new URLSearchParams(location.search).has('room')&&!$('shareProject')?.hasAttribute('data-live')&&workspaceStorage()===t.storage&&sessionStorage===t.recovery&&state===next[0]&&explicitSortStateVersion===t.version+1&&slideDeck===t.deck&&activeSlide===t.active&&slideRange===t.range&&rangeAnchor===t.anchor&&baseline===t.baseline&&removedSlide===t.removed&&persistedSheetDraft===t.draft&&t.graph.intact([entry])&&nextGraph.intact()&&ownEqual(entry,expectedEntry)&&JSON.stringify(state)===expected[0]&&JSON.stringify(entry.project)===expected[1]&&JSON.stringify(serializeSlideDeck())===expectedDeck&&same(undoStack,t.undo)&&same(redoStack,t.redo);
 try{
  mappedBrandLocalTransaction=true;for(const p of next)svg(-1,structuredClone(p));
  if(!owner()||!proof.isCurrent(plan)||!modelMatches(t)||!nextGraph.intact()||next.some((p,i)=>JSON.stringify(p)!==expected[i]))fail('Current scope or approved cells changed before installation.');
  entry.project=next[1];if(applyState(next[0],true)===false||!installed()||t.storage.getItem(storeKey)!==t.projectBytes||t.recovery.getItem(recoveryKey)!==t.recoveryBytes)fail('Whole chart/table installation was refused.');
  mappedBrandLocalTransaction=false;t.storage.setItem(storeKey,expected[0]);persistStudioRecovery();
  const saved=StudioRecovery.readSession();if(!installed()||t.storage.getItem(storeKey)!==expected[0]||recoveryStorageFailed||!saved||JSON.stringify(saved.project)!==expected[0]||JSON.stringify(saved.deck)!==expectedDeck||!same(saved.undo,undoStack)||!same(saved.redo,redoStack))fail('Whole chart/table recovery could not be saved exactly.');
  lastAdd=null;undoButton.hidden=true;clearBatchUndo();lastChartTable={before:t,after:witness(),position:'after'};syncChartTableHistory();return true
 }catch(err){try{rollback(t,err,'Chart/table refresh')}finally{lastChartTable=priorPair;lastAdd=priorAdd;lastBatch=priorBatch;syncUndo();syncBatchUndo();syncChartTableHistory()}}
 finally{mappedBrandLocalTransaction=false}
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
 dialog.onclose=()=>{token++;busy=false;clearReview();dialog.remove();syncUndo();refreshController?.sync();batchController?.sync();if(added&&!undoButton.hidden){undoButton.focus({preventScroll:true});undoButton.scrollIntoView({block:'nearest'})}};
 dialog.showModal();controls.file.focus();sync();
}
$('openLongPivot').addEventListener('click',open);
const wideController=root.ChartformWideReportUI?.mount({capture:captureWide,isCurrent:wideCurrent,preview:widePreview,apply:addWide,notice,focusUndo(){if(!undoButton.hidden){undoButton.focus({preventScroll:true});undoButton.scrollIntoView({block:'nearest'})}}});
const refreshController=root.ChartformLongDataPivotRefreshUI?.mount({capture:refreshTarget,isCurrent:refreshCurrent,apply:refreshApply,getProject:()=>state,notice});
const batchController=root.ChartformLongDataPivotBatchUI?.mount({capture:batchCapture,isCurrent:batchScopeCurrent,apply:batchApply,canOpen:batchCanOpen,notice,focusUndo(){if(!batchUndoButton.hidden){batchUndoButton.focus({preventScroll:true});batchUndoButton.scrollIntoView({block:'nearest'})}}});
function calculatedRefreshCanOpen(){return available()&&knownWBTargetAllowed()&&!slideDeck.some(e=>e.roomId)&&!!state.queryAudit?.calculatedWorksheet&&state.type==='bar'}
function calculatedRefreshCapture(){if(!calculatedRefreshCanOpen())fail('Select an existing local calculated column chart.');return witness()}
function calculatedRefreshCurrent(t,inside=false){return available(inside)&&knownWBTargetAllowed()&&!slideDeck.some(e=>e.roomId)&&modelMatches(t)}
function calculatedRefreshApply(t,d,current){if(!calculatedRefreshCurrent(t)||current()!==true)fail('Current calculated chart or approval changed.');const authorized=root.ChartformCalculatedRefresh.take(t.state,d,current);if(authorized.status!=='authorized')fail('The exact refreshed calculation is no longer approved.');return refreshApply(t,authorized,true,current)}
const calculatedRefreshController=root.ChartformCalculatedRefreshUI?.mount({capture:calculatedRefreshCapture,isCurrent:calculatedRefreshCurrent,canOpen:calculatedRefreshCanOpen,apply:calculatedRefreshApply,notice});
const wideRefreshController=root.ChartformWideReportRefreshUI?.mount({capture:wideRefreshCapture,isCurrent:wideRefreshCurrent,apply:wideRefreshApply,canOpen:wideRefreshCanOpen,notice,focusUndo(){if(!batchUndoButton.hidden){batchUndoButton.focus({preventScroll:true});batchUndoButton.scrollIntoView({block:'nearest'})}}});
// One private follow-up host. Existing deck/recovery witnesses own the only installation.
let followUpBound=false;
function bindPresenterFollowUp(readOwner,authorizeCreate,authorizeHistory){
 if(followUpBound||![readOwner,authorizeCreate,authorizeHistory].every(f=>typeof f==='function')||!root.ChartformPresenterFollowUpOutputTransaction)return null;followUpBound=true;
 const captureGraph=()=>{const t=model();t.graph=graphOf([t.state,t.deck,t.range,t.anchor,t.baseline,t.removed,t.draft,undoStack,redoStack]);if(location.hash!=='#studio'||t.deck.some(e=>e.roomId))fail('Open the exact local Studio deck.');return ()=>location.hash==='#studio'&&modelMatches(t,false)};
 function preflight(p){try{
  const detached=document.createElement('div');detached.innerHTML=svg(-1,p,false,null,false,null);const c=detached.firstElementChild;if(detached.children.length!==1||c?.localName!=='svg'||c.querySelector('script,foreignObject,a,image,iframe,object,embed'))return false;
  for(const e of [c,...c.querySelectorAll('*')])for(const a of e.attributes)if(/^on/i.test(a.name)||/^(?:href|xlink:href)$/i.test(a.name)&&!a.value.startsWith('#')||/^(?:x|y|cx|cy|r|d|transform|viewBox|width|height|data-domain|data-plot)$/i.test(a.name)&&/(?:NaN|Infinity)/.test(a.value))return false;
  if(p.queryAudit?.presenterFollowUpTable){
   const block=p.infographic?.blocks?.[0],proof=root.ChartformFollowUpExactTableFormat.describe(p,block),tables=[...c.querySelectorAll('g[data-exact-followup-table]')],heading=c.querySelector('[data-exact-table-title]');if(tables.length!==1||heading?.textContent!==proof.title||c.querySelector('[data-chart-series]'))return false;
   const rows=[...tables[0].querySelectorAll(':scope > g[role=row]')],expected=[proof.headers,...proof.rows];if(rows.length!==expected.length)return false;return rows.every((row,i)=>{const cells=[...row.querySelectorAll(':scope > g[data-table-column]')];return cells.length===2&&cells.every((cell,j)=>{const rect=cell.querySelector(':scope > rect'),nested=cell.querySelector(':scope > svg'),label=nested?.querySelector('text'),title=cell.querySelector(':scope > title');const nums=['x','y','width','height'].map(k=>Number(rect?.getAttribute(k)));return cell.getAttribute('data-table-row')===String(i-1)&&cell.getAttribute('data-table-column')===String(j)&&label?.textContent===expected[i][j]&&label.getAttribute('font-family')==='Arial,sans-serif'&&title?.textContent===(i===0?expected[i][j]:expected[i][0]+' · '+expected[0][j]+': '+expected[i][j])&&nums.every(Number.isFinite)&&nums[2]>0&&nums[3]>0&&nums[0]>=block.x-1e-6&&nums[1]>=block.y-1e-6&&nums[0]+nums[2]<=block.x+block.width+1e-6&&nums[1]+nums[3]<=block.y+block.height+1e-6})});
  }
  const marks=[...c.querySelectorAll('[data-chart-row][data-chart-series]')],plot=c.getAttribute('data-plot')?.split(',').map(Number),rows=p.rows;if(c.querySelector('g[data-plot-frame]')?.getAttribute('transform')!=='translate(0 0) scale(1)'||marks.length!==rows.length||marks.some(m=>m.localName!=='rect'||!m.classList.contains('markpoint'))||c.querySelector('path.series-path')||!plot||plot.length!==4||!plot.every(Number.isFinite)||plot[0]>=plot[2]||plot[1]>=plot[3])return false;
  const scale=chartValueScale(rows.map(r=>r[1]),null,false),domain=c.getAttribute('data-domain')?.split(',').map(Number),texts=[...c.querySelectorAll('text[data-chart-edit="xAxis"]')],ticks=texts.slice(0,-1);if(texts.at(-1)?.textContent!==p.xTitle||!domain||domain.length!==2||!domain.every(Number.isFinite)||domain.some((v,i)=>v!==scale.domain[i])||domain[0]>0||domain[1]<0||ticks.length!==rows.length)return false;
  const step=(plot[2]-plot[0])/rows.length,slot=barSlotWidth(p),w=slot!==undefined?step*slot:Math.min(54,step*.74),barW=Math.max(.5,w-1),zero=plot[3]-scale.fraction(0)*(plot[3]-plot[1]),near=(a,b)=>Math.abs(a-b)<=1e-6;if(!Number.isFinite(zero)||zero<plot[1]-1e-6||zero>plot[3]+1e-6||![...c.querySelectorAll('path')].some(x=>x.getAttribute('d')==='M'+plot[0]+' '+zero+'H'+plot[2]))return false;
  return marks.every((m,i)=>{const [label,v]=rows[i],attrs=['x','y','width','height'];if(attrs.some(k=>!m.hasAttribute(k)))return false;const [x,y,width,height]=attrs.map(k=>Number(m.getAttribute(k))),cx=plot[0]+step*(i+.5),end=plot[3]-scale.fraction(v)*(plot[3]-plot[1]),tick=ticks[i],literal=tick.querySelector('title')?.textContent||tick.textContent;return [x,y,width,height,end].every(Number.isFinite)&&m.getAttribute('data-chart-row')===String(i)&&m.getAttribute('data-chart-series')==='0'&&near(x,cx-w/2)&&near(width,barW)&&near(y,Math.min(end,zero))&&near(height,Math.abs(end-zero))&&x>=plot[0]-1e-6&&x+width<=plot[2]+1e-6&&y>=plot[1]-1e-6&&y+height<=plot[3]+1e-6&&near(Number(tick.getAttribute('x')),cx)&&literal===label&&!!m.querySelector('title')&&(v===0?height===0&&near(y,zero):height>=2&&(v>0?end<zero:end>zero))});
 }catch{return false}}
 const controller=root.ChartformPresenterFollowUpOutputTransaction.createController({readOwner,snapshot,witness,model,available,scopeCurrent,modelMatches,graphOf,historyRoots:()=>[undoStack,redoStack],baseProject:()=>initial,recoverable:recoverableProject,preflight,lock:value=>{mappedBrandLocalTransaction=value},install:(next,index)=>{slideDeck=next;return showSlide(index)!==false},persist:expected=>{workspaceStorage().setItem(storeKey,expected);persistStudioRecovery();return !recoveryStorageFailed},verifyRecovery:()=>{const saved=StudioRecovery.readSession();return !!saved&&!recoveryStorageFailed&&same(saved.project,state)&&same(saved.deck,serializeSlideDeck())&&same(saved.undo,undoStack)&&same(saved.redo,redoStack)},restore,renderCurrent:()=>{invalidateLinkedMetricScope();render();return true},authorizeCreate,authorizeHistory});
 return Object.freeze({captureGraph,controller:Object.freeze({...controller,create(plan,approval){const r=controller.create(plan,approval);if(['created-follow-up-slide','created-follow-up-table-slide'].includes(r.status)){lastAdd=null;undoButton.hidden=true;clearBatchUndo();clearChartTableHistory();syncUndo();syncBatchUndo();syncChartTableHistory()}return r}})});
}
// Separate source-first Excel triple. Only the privately owned pure session
// supplies reviewed specs; no arbitrary project/patch setter is exposed.
let miniBound=false,miniHistory=null;
function miniHistoryState(){try{if(!miniHistory||!available())return null;const w=miniHistory.position==='after'?miniHistory.after:miniHistory.before;if(!modelMatches(w)){miniHistory=null;return null}return miniHistory.position==='after'?'undo':'redo'}catch{return null}}
function miniHistoryAction(action,event){if(!(event instanceof Event)||!event.isTrusted||miniHistoryState()!==action)return false;const h=miniHistory,from=action==='undo'?h.after:h.before,to=action==='undo'?h.before:h.after;try{mappedBrandLocalTransaction=true;restore(to);render();restore(to);if(!restored(to))fail('Whole report restoration held.');h.position=action==='undo'?'before':'after';notice(action==='undo'?'Report slides removed. Original deck restored.':'All three report slides restored.');return true}catch(error){try{rollback(from,error,'Three-slide Excel report history')}catch{}if(!restored(from))miniHistory=null;notice('Whole report history held.');return false}finally{mappedBrandLocalTransaction=false;root.ChartformExcelMiniReportUI?.sync()}}
function miniAvailable(inside=false){return available(inside)&&!deckDialog.open&&slideDeck.length<=maxProjectSlides-3&&!slideDeck.some(e=>e.roomId)&&chosenSlides().length===1&&chosenSlides()[0]===activeSlide&&!state.locked}
function miniProject(d,source,chart){const table=d.kind==='table',m=table?chart:d;const marker={kind:table?'reviewed-excel-mini-report-table-v1':'reviewed-excel-mini-report-chart-v1',slot:d.slot,source:structuredClone(source),mapping:structuredClone(d.mapping),basis:structuredClone(d.basis),period:d.period};const p={...structuredClone(initial),projectName:state.projectName,type:m.chartType,title:m.title,subtitle:m.subtitle,headers:structuredClone(m.headers),rows:structuredClone(m.rows),decimals:m.decimals,xTitle:m.xTitle,yTitle:m.yTitle,source:table?'Reviewed local Excel report table':'Reviewed local Excel report chart',sourceNote:'Exact selected worksheet · '+m.period+' · '+m.basis.unit+' × '+m.basis.scale+' (declared basis; local snapshot)',queryAudit:{excelMiniReport:marker},link:'',sourceLinks:[],sourceRows:[],sourceRetrievedAt:'',webDataEdited:false,referenceImage:'',referenceName:'',legend:false,motion:'none',infographic:null,markers:[],overlays:[],skipPresentation:false,activeRules:false,fitMarks:false,signMarks:false};if(table){p.infographic=InfographicStudio.normalize({format:'landscape',blocks:[{id:'follow-up-exact-table',kind:'table',title:d.title,body:'Exact reviewed local Excel values',x:20,y:20,width:780,height:440,fontSize:14,color:'#172033',fill:'#ffffff',tableHeaderFill:'#263752',tableAltFill:'#f3f5f8',tableGridColor:'#d2d8e2',tableNumberFormat:'exact-decimal',tableColumnWidths:[.5,.5],tableLastRowTotal:false,tableHideFirstColumnText:false,tableCentered:false,tableAltFirst:false}]});if(p.infographic?.blocks?.length!==1||p.infographic.blocks[0].tableNumberFormat!=='exact-decimal')fail('Exact editable report table held.');const q=root.ChartformFollowUpExactTableFormat.describe(p,p.infographic.blocks[0]);if(!same(q.headers,d.headers)||!same(q.rows,d.rows)||q.title!==d.title)fail('Exact table cell or fit held.')}if(!recoverableProject(p))fail('Reviewed project cannot be edited exactly.');return p}
function miniProjects(proof){if(!proof||proof.canApply!==false||proof.canExport!==false||proof.canShow!==false||proof.slides?.length!==3||proof.slides.some((d,i)=>d.slot!==i+1||d.kind!==(i===2?'table':'chart'))||![1,2].includes(proof.slides[2].metricSlot))fail('Complete reviewed report required.');return proof.slides.map(d=>miniProject(d,proof.source,proof.slides[proof.slides[2].metricSlot-1]))}
function miniSvg(p){const clone=structuredClone(p),before=JSON.stringify(clone),markup=svg(-1,clone,false,null,false),doc=new DOMParser().parseFromString(markup,'image/svg+xml'),c=doc.documentElement;if(JSON.stringify(clone)!==before||c.localName!=='svg'||doc.querySelector('parsererror,script,foreignObject,image,iframe,object,embed,a'))fail('Unsafe report preview.');for(const n of [c,...c.querySelectorAll('*')])for(const a of n.attributes)if(/^on/i.test(a.name)||/^(?:href|xlink:href)$/i.test(a.name)&&!a.value.startsWith('#')||/^(?:x|y|cx|cy|r|d|transform|viewBox|width|height|data-domain|data-plot)$/i.test(a.name)&&/(?:NaN|Infinity)/.test(a.value))fail('Unsafe report geometry.');if(p.infographic){const b=p.infographic.blocks[0],expected=root.ChartformFollowUpExactTableFormat.describe(p,b),tables=c.querySelectorAll('g[data-exact-followup-table]'),heading=c.querySelector('[data-exact-table-title]');if(tables.length!==1||heading?.textContent!==expected.title||c.querySelector('[data-chart-series]'))fail('Exact report table preview held.');const rows=[...tables[0].querySelectorAll(':scope > g[role=row]')],all=[expected.headers,...expected.rows];if(rows.length!==all.length||rows.some((row,i)=>{const cells=[...row.querySelectorAll(':scope > g[data-table-column]')];return cells.length!==2||cells.some((cell,j)=>{const rect=cell.querySelector(':scope > rect'),label=cell.querySelector(':scope > svg text'),nums=['x','y','width','height'].map(k=>Number(rect?.getAttribute(k)));return !rect||cell.getAttribute('data-table-row')!==String(i-1)||cell.getAttribute('data-table-column')!==String(j)||label?.textContent!==all[i][j]||!nums.every(Number.isFinite)||nums[2]<=0||nums[3]<=0||nums[0]<b.x-1e-6||nums[1]<b.y-1e-6||nums[0]+nums[2]>b.x+b.width+1e-6||nums[1]+nums[3]>b.y+b.height+1e-6})}))fail('Exact native table preview was incomplete.');return markup}
 const plot=c.getAttribute('data-plot')?.split(',').map(Number),domain=c.getAttribute('data-domain')?.split(',').map(Number),marks=[...c.querySelectorAll('[data-chart-row][data-chart-series]')],horizontal=p.type==='horizontal',scale=chartValueScale(p.rows.map(r=>r[1]),null,false),near=(a,b)=>Math.abs(a-b)<=1e-6;if(!plot||plot.length!==4||!plot.every(Number.isFinite)||plot[0]>=plot[2]||plot[1]>=plot[3]||!domain||!same(domain,scale.domain)||domain[0]>0||domain[1]<0||marks.length!==p.rows.length||c.querySelector('g[data-plot-frame]')?.getAttribute('transform')!=='translate(0 0) scale(1)')fail('Exact report chart geometry held.');const [l,t,r,b]=plot,span=horizontal?r-l:b-t,zero=horizontal?l+scale.fraction(0)*span:b-scale.fraction(0)*span,step=horizontal?(b-t)/p.rows.length:(r-l)/p.rows.length,slot=barSlotWidth(p),w=horizontal?(slot===undefined?Math.min(18,step*.8):step*slot/.9):(slot===undefined?Math.min(54,step*.74):step*slot),ticks=[...c.querySelectorAll('text[data-chart-edit="'+(horizontal?'yAxis':'xAxis')+'"]')].slice(0,-1);if(ticks.length!==p.rows.length||!Number.isFinite(zero)||!marks.every((n,i)=>{const [key,v]=p.rows[i],a=['x','y','width','height'];if(n.localName!=='rect'||!n.classList.contains('markpoint')||n.getAttribute('data-chart-row')!==String(i)||n.getAttribute('data-chart-series')!=='0'||!a.every(k=>n.hasAttribute(k)))return false;const [x,y,width,height]=a.map(k=>Number(n.getAttribute(k))),end=horizontal?l+scale.fraction(v)*span:b-scale.fraction(v)*span,mid=(horizontal?t:l)+step*(i+.5),size=horizontal?width:height,label=ticks[i].querySelector('title')?.textContent||ticks[i].textContent;return [x,y,width,height,end].every(Number.isFinite)&&label===key&&!!n.querySelector('title')&&x>=l-1e-6&&y>=t-1e-6&&x+width<=r+1e-6&&y+height<=b+1e-6&&near(size,Math.abs(end-zero))&&(horizontal?near(x,Math.min(end,zero))&&near(y,mid-w/2)&&near(height,w*.9):near(x,mid-w/2)&&near(y,Math.min(end,zero))&&near(width,Math.max(.5,w-1)))&&(v===0?size===0:size>=2)}))fail('A complete signed/zero chart cannot be rendered safely. No report added.');return markup}
function bindExcelMiniReport(readSelection,approve){if(miniBound||typeof readSelection!=='function'||typeof approve!=='function'||!root.ChartformExcelMiniReport)return null;miniBound=true;let w=null;const alive=(inside=false)=>!!w&&miniAvailable(inside)&&scopeCurrent(w.t,inside),readOwner=()=>{if(!alive(mappedBrandLocalTransaction))fail('Local report deck changed.');const q=readSelection();if(!q||q.session!==w.session)fail('Current local source required.');return {session:w.session,revision:1,route:'#studio',active:true,deck:w.meta,file:q.file,sheet:q.sheet,request:q.request}};function clear(){w?.core?.close();w=null}async function begin(){clear();if(!miniAvailable())fail('Open one unlocked local slide with room for three more.');const t=witness(),session=crypto.randomUUID(),budget=deckExportBudget(),bytes=JSON.stringify([t.active,deckExportProjects().map(p=>deckExportContent(p,budget))]),capture={t,session};w=capture;const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(bytes)))].map(x=>x.toString(16).padStart(2,'0')).join('');if(w!==capture||!alive())fail('Local deck changed.');w.meta=Object.freeze({id:session,revision:t.version,sha256:digest,physicalSlide:t.active+1});w.core=root.ChartformExcelMiniReport.createSession(readOwner);return session}function current(){try{return alive()}catch{return false}}function retireSource(){if(w){w.core?.retire();w.draft=null}}async function attach(){if(!alive())fail('Local deck changed.');w.draft=null;return w.core.attach()}async function review(c){const j=w;if(!alive())fail('Local deck changed.');j.draft=null;const draft=await j.core.preview(c);if(w!==j||!alive()||draft.status!=='review-required-excel-mini-report')fail('Exact report review held.');const previews=miniProjects(draft).map(miniSvg);if(w!==j||!alive())fail('Local report changed.');j.draft=draft;return {draft,previews}}async function add(draft,approval,lease){const j=w;if(!alive()||j.draft!==draft||!approve(lease))fail('Fresh trusted complete report approval required.');const proof=await j.core.confirm(draft,approval);if(w!==j||!alive()||!j.core.isCurrent(proof)||!approve(lease))fail('Fresh exact report proof or approval changed.');const t=j.t,projects=miniProjects(proof),expected=projects.map(p=>JSON.stringify(p)),previous=witness(),priorHistory=miniHistory,priorAdd=lastAdd,priorBatch=lastBatch,i=t.deck.length,oldActive={roomId:t.deck[t.active].roomId,project:t.state,undo:t.undo.slice(),redo:t.redo.slice(),baseline:t.baseline},entries=projects.map(project=>({project})),next=t.deck.slice();next[t.active]=oldActive;next.push(...entries);const deckDesc=desc(next),entryDesc=entries.map(desc),oldDesc=desc(oldActive),projectGraph=graphOf([...projects,oldActive.undo,oldActive.redo]),expectedDeck=JSON.stringify({active:i,slides:next.map((e,k)=>k===i?null:e.project)}),installed=()=>available(true)&&routeEpoch===t.routeEpoch&&workspaceStorage()===t.storage&&sessionStorage===t.recovery&&state!==t.state&&JSON.stringify(state)===expected[0]&&explicitSortStateVersion===t.version+1&&slideDeck===next&&activeSlide===i&&slideRange===null&&rangeAnchor===null&&baseline===null&&removedSlide===t.removed&&persistedSheetDraft===null&&!undoStack.length&&!redoStack.length&&ownEqual(next,deckDesc)&&entries.every((e,k)=>ownEqual(e,entryDesc[k]))&&ownEqual(oldActive,oldDesc)&&projectGraph.intact()&&t.graph.intact([undoStack,redoStack])&&JSON.stringify(serializeSlideDeck())===expectedDeck;
 try{mappedBrandLocalTransaction=true;projects.forEach(miniSvg);if(w!==j||!alive(true)||!j.core.isCurrent(proof)||!approve(lease)||!projectGraph.intact()||projects.some((p,k)=>JSON.stringify(p)!==expected[k]))fail('Current report, original deck or approval changed.');j.core.close();w=null;slideDeck=next;if(showSlide(i)===false||!installed()||!approve(lease)||t.storage.getItem(storeKey)!==previous.projectBytes||t.recovery.getItem(recoveryKey)!==previous.recoveryBytes)fail('Complete report installation held.');mappedBrandLocalTransaction=false;t.storage.setItem(storeKey,expected[0]);persistStudioRecovery();const saved=StudioRecovery.readSession();if(!installed()||!approve(lease)||t.storage.getItem(storeKey)!==expected[0]||recoveryStorageFailed||!saved||JSON.stringify(saved.project)!==expected[0]||JSON.stringify(saved.deck)!==expectedDeck||!same(saved.undo,undoStack)||!same(saved.redo,redoStack))fail('Complete report recovery held.');miniHistory={before:previous,after:witness(),position:'after'};lastAdd=null;clearBatchUndo();clearChartTableHistory();syncUndo();syncBatchUndo();return true}catch(error){try{rollback(previous,error,'Three-slide Excel report')}finally{miniHistory=priorHistory;lastAdd=priorAdd;lastBatch=priorBatch;syncUndo();syncBatchUndo();clear()}}finally{mappedBrandLocalTransaction=false}}
 return Object.freeze({begin,current,retireSource,attach,review,add,clear,historyState:miniHistoryState,historyAction:miniHistoryAction,retireHistory(){miniHistory=null}})}
// Separate exact source-first recurrence: no arbitrary patch setter.
let miniRefreshBound=false,miniRefreshHistory=null;
function miniRefreshCandidates(){
 if(!available()||deckDialog.open||slideDeck.some(e=>e.roomId)||chosenSlides().length!==1||chosenSlides()[0]!==activeSlide||!state.queryAudit?.excelMiniReport)return [];
 const projects=slideDeck.map((e,i)=>i===activeSlide?state:e.project);
 if(new Set(slideDeck).size!==slideDeck.length||new Set(projects).size!==projects.length)return [];
 return projects.flatMap((p,i)=>{const m=p?.queryAudit?.excelMiniReport;return m&&[1,2,3].includes(m.slot)&&m.kind===(m.slot===3?'reviewed-excel-mini-report-table-v1':'reviewed-excel-mini-report-chart-v1')&&!p.locked&&!p.skipPresentation?[{physicalSlide:i+1,slot:m.slot,title:String(p.title||'Report slide'),period:m.period}]:[]})
}
// A reviewed report refresh is an atomic cohort boundary. Ordinary per-slide
// histories cannot restore a snapshot from before that boundary independently.
// The exact before/after transaction witnesses retain the full coherent inverse.
function miniRefreshHistoryBoundary(deck,slots,activeIndex,targets,undo,redo){
 const entries=slots.map((slot,i)=>{
  const entry=deck[slot-1],expected=desc(entry),undo=[],redo=[];
  function field(key,value){const d=expected[key];if(d&&(!Object.hasOwn(d,'value')||!d.writable))fail('Unexpected report slide descriptor.');expected[key]=d?{...d,value}:{value,writable:true,enumerable:true,configurable:true}}
  field('undo',undo);field('redo',redo);
  if(i!==activeIndex){if(!expected.project)fail('Unexpected report slide descriptor.');field('project',targets[i])}
  return {entry,expected,undo,redo};
 });
 const empty=desc([]),graph=graphOf(entries.flatMap(e=>[e.undo,e.redo])),ignored=[...entries.map(e=>e.entry),undo,redo];
 return {ignored,install(){for(const e of entries)Object.defineProperties(e.entry,e.expected);undo.length=redo.length=0},intact(){return graph.intact()&&entries.every(e=>Object.getPrototypeOf(e.entry)===Object.prototype&&ownEqual(e.entry,e.expected))&&Object.getPrototypeOf(undo)===Array.prototype&&Object.getPrototypeOf(redo)===Array.prototype&&ownEqual(undo,empty)&&ownEqual(redo,empty)}};
}
function miniRefreshHistoryState(){try{if(!miniRefreshHistory||!available())return null;const s=miniRefreshHistory.position==='after'?miniRefreshHistory.after:miniRefreshHistory.before;if(!modelMatches(s)){miniRefreshHistory=null;return null}return miniRefreshHistory.position==='after'?'undo':'redo'}catch{return null}}
function miniRefreshHistoryAction(action,event){if(!(event instanceof Event)||!event.isTrusted||miniRefreshHistoryState()!==action)return false;const h=miniRefreshHistory,from=action==='undo'?h.after:h.before,to=action==='undo'?h.before:h.after;try{mappedBrandLocalTransaction=true;invalidateLinkedMetricScope();restore(to);render();restore(to);if(!restored(to))fail('Whole report refresh restoration held.');h.position=action==='undo'?'before':'after';notice(action==='undo'?'All three previous report slides restored.':'All three refreshed report slides restored.');return true}catch(error){try{rollback(from,error,'Three-slide report refresh history')}catch{}if(!restored(from))miniRefreshHistory=null;notice('Whole report refresh history held.');return false}finally{mappedBrandLocalTransaction=false;root.ChartformExcelMiniReportRefreshUI?.sync()}}
function bindExcelMiniReportRefresh(readSelection,approve){
 if(miniRefreshBound||typeof readSelection!=='function'||typeof approve!=='function'||!root.ChartformExcelMiniReportRefresh)return null;
 miniRefreshBound=true;let w=null;
 const alive=(inside=false)=>!!w&&available(inside)&&!deckDialog.open&&!slideDeck.some(e=>e.roomId)&&modelMatches(w.t);
 function clear(){w?.core?.close();w=null}
 async function begin(){
  clear();const choices=miniRefreshCandidates();if(![1,2,3].every(i=>choices.some(c=>c.slot===i)))fail('Open one of the intact report slides in a local deck.');
  const t=witness(),session=crypto.randomUUID(),projects=t.deck.map((e,i)=>i===t.active?t.state:e.project),budget=deckExportBudget(),text=JSON.stringify([t.active,deckExportProjects().map(p=>deckExportContent(p,budget))]),capture={t,session,projects,choices,job:null};w=capture;
  const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(x=>x.toString(16).padStart(2,'0')).join('');
  if(w!==capture||!alive())fail('Local report deck changed.');capture.meta=Object.freeze({id:session,revision:t.version,sha256:digest,physicalSlide:t.active+1});return {session,choices:structuredClone(choices)};
 }
 function current(){try{return alive()}catch{return false}}
 function retireSource(){if(w?.job){w.job.core.close();w.job=null}}
 function projectPatches(j,plan){
  const t=j.capture.t;if(plan.status!=='review-required-excel-mini-report-refresh'||plan.canApply!==false||plan.canExport!==false||plan.canShow!==false||!same(plan.selectedSlots,j.slots)||plan.patches.length!==3)fail('Complete exact report review required.');
  return plan.patches.map((patch,i)=>{
   const p=j.capture.projects[j.slots[i]-1],keys=Object.keys(patch.changes),allowed=['rows','subtitle','decimals','sourceNote','queryAudit',...(i===2?['infographic']:[])];
   if(patch.physicalSlide!==j.slots[i]||patch.slot!==i+1||keys.some(k=>!allowed.includes(k))||!keys.includes('queryAudit')||!keys.includes('subtitle')||p.skipPresentation||p.locked||root.StudioArrange?.blocked(p,patch.changes))fail('Exact fixed report patch held.');
   const next={...p,...structuredClone(patch.changes)};
   if(!recoverableProject(next)||!same(p.headers,next.headers)||!same(p.rows.map(r=>r[0]),next.rows.map(r=>r[0]))||Object.keys(next).some(k=>!allowed.includes(k)&&next[k]!==p[k]))fail('Unexpected report field changed.');
   if(i===2){const x=structuredClone(p.infographic),y=structuredClone(next.infographic);x.blocks[0].title=y.blocks[0].title;if(!same(x,y))fail('Table structure or style changed.')}
   return next
  })
 }
 async function review(){
  if(!alive())fail('Local report deck changed.');retireSource();const capture=w,q=readSelection();if(!q||q.session!==capture.session||!Array.isArray(q.slots)||q.slots.length!==3||!q.slots.includes(capture.t.active+1)||!q.slots.every((n,i)=>capture.choices.some(c=>c.slot===i+1&&c.physicalSlide===n))||q.slots.some((n,i)=>i&&n!==q.slots[i-1]+1))fail('Choose three consecutive exact report slides including the current slide.');
  const j={capture,slots:Object.freeze(q.slots.slice()),oldFile:q.oldFile,newFile:q.newFile,oldSheet:q.oldSheet,newSheet:q.newSheet,newPeriod:q.newPeriod};capture.job=j;
  const selection=()=>{if(w!==capture||capture.job!==j||!alive(mappedBrandLocalTransaction))fail('Current report changed.');const a=readSelection();if(!a||a.session!==capture.session||!same(a.slots,j.slots)||a.oldFile!==j.oldFile||a.newFile!==j.newFile||a.oldSheet!==j.oldSheet||a.newSheet!==j.newSheet||a.newPeriod!==j.newPeriod||a.confirmed!==true)fail('Current source or report selection changed.');return {session:capture.session,revision:1,route:'#studio',active:true,deck:capture.meta,projects:capture.projects,slots:j.slots,oldFile:j.oldFile,newFile:j.newFile,oldSheet:j.oldSheet,newSheet:j.newSheet,newPeriod:j.newPeriod,confirmed:true}};
  j.core=root.ChartformExcelMiniReportRefresh.createSession(selection);const plan=await j.core.preview();if(!j.core.isCurrent(plan))fail('Exact original and fresh workbook proof held.');
  const projects=projectPatches(j,plan),previews=projects.map(miniSvg);if(!j.core.isCurrent(plan))fail('Current report changed.');j.plan=plan;return {plan,previews,labels:projects.map(p=>({title:p.title,unit:p.queryAudit.excelMiniReport.basis.unit,scale:p.queryAudit.excelMiniReport.basis.scale}))}
 }
 async function apply(plan,lease){
  const j=w?.job;if(!j||j.plan!==plan||!alive()||!j.core.isCurrent(plan)||!approve(lease))fail('Fresh trusted whole report approval required.');
  const fresh=await j.core.preview();if(!j.core.isCurrent(fresh)||!same(plan,fresh)||!approve(lease))fail('Fresh original or new report proof changed.');
  const t=j.capture.t,targets=projectPatches(j,fresh),activeIndex=j.slots.indexOf(t.active+1),active=targets[activeIndex],expected=targets.map(p=>JSON.stringify(p)),history=miniRefreshHistoryBoundary(t.deck,j.slots,activeIndex,targets,undoStack,redoStack),prior={add:lastAdd,batch:lastBatch,pair:lastChartTable,mini:miniHistory,refresh:miniRefreshHistory},nextGraph=graphOf(targets),expectedDeck=JSON.stringify({active:t.active,slides:t.deck.map((e,i)=>i===t.active?null:j.slots.includes(i+1)?targets[j.slots.indexOf(i+1)]:e.project)});
  const installed=()=>available(true)&&routeEpoch===t.routeEpoch&&workspaceStorage()===t.storage&&sessionStorage===t.recovery&&state!==t.state&&JSON.stringify(state)===expected[activeIndex]&&explicitSortStateVersion===t.version+1&&slideDeck===t.deck&&activeSlide===t.active&&slideRange===t.range&&rangeAnchor===t.anchor&&baseline===t.baseline&&removedSlide===t.removed&&persistedSheetDraft===t.draft&&t.graph.intact(history.ignored)&&nextGraph.intact()&&history.intact()&&JSON.stringify(serializeSlideDeck())===expectedDeck;
  try{mappedBrandLocalTransaction=true;targets.forEach(miniSvg);if(!j.core.isCurrent(fresh)||!alive(true)||!approve(lease)||!nextGraph.intact()||targets.some((p,i)=>JSON.stringify(p)!==expected[i]))fail('Current exact report or approval changed before installation.');
   j.core.close();w=null;history.install();
   if(applyState(active,true)===false||!installed()||!approve(lease)||t.storage.getItem(storeKey)!==t.projectBytes||t.recovery.getItem(recoveryKey)!==t.recoveryBytes)fail('Whole report refresh installation held.');
   mappedBrandLocalTransaction=false;t.storage.setItem(storeKey,expected[activeIndex]);persistStudioRecovery();const saved=StudioRecovery.readSession();
   if(!installed()||!approve(lease)||t.storage.getItem(storeKey)!==expected[activeIndex]||recoveryStorageFailed||!saved||JSON.stringify(saved.project)!==expected[activeIndex]||JSON.stringify(saved.deck)!==expectedDeck||!same(saved.undo,undoStack)||!same(saved.redo,redoStack))fail('Whole report refresh recovery held.');
   miniHistory=null;miniRefreshHistory={before:t,after:witness(),position:'after'};lastAdd=null;clearBatchUndo();clearChartTableHistory();syncUndo();syncBatchUndo();return true
  }catch(error){try{rollback(t,error,'Three-slide Excel report refresh')}finally{lastAdd=prior.add;lastBatch=prior.batch;lastChartTable=prior.pair;miniHistory=prior.mini;miniRefreshHistory=prior.refresh;syncUndo();syncBatchUndo();syncChartTableHistory();clear()}}
  finally{mappedBrandLocalTransaction=false}
 }
 return Object.freeze({begin,current,retireSource,review,apply,clear,historyState:miniRefreshHistoryState,historyAction:miniRefreshHistoryAction,retireHistory(){miniRefreshHistory=null}})
}
root.ChartformLongDataPivotUI=Object.freeze({bindExcelMiniReportRefresh,bindExcelMiniReport,bindPresenterFollowUp,open,canOpenChartTableRefresh,captureChartTableRefresh,chartTableHistoryState,chartTableHistory,syncChartTableHistory,captureSummary,addSummary,captureCalculated,calculatedCurrent,addCalculated,captureQuantityPrice,quantityPriceCurrent,reviewQuantityPrice,addQuantityPrice,captureVarianceWaterfall,varianceWaterfallCurrent,reviewVarianceWaterfall,addVarianceWaterfall,captureSameUnitRatio,sameUnitRatioCurrent,reviewSameUnitRatio,addSameUnitRatio,canRefreshQuantityPrice,captureQuantityPriceRefresh,quantityPriceRefreshCurrent,verifyQuantityPriceRefresh,reviewQuantityPriceRefresh,applyQuantityPriceRefresh,canRefreshSameUnitRatio,captureSameUnitRatioRefresh,sameUnitRatioRefreshCurrent,verifySameUnitRatioRefresh,reviewSameUnitRatioRefresh,applySameUnitRatioRefresh,syncBatchUndo,invalidateUndo(){if(!mappedBrandLocalTransaction){clearChartTableHistory();if(lastAdd)syncUndo();if(lastBatch)syncBatchUndo();refreshController?.sync();batchController?.sync();wideRefreshController?.sync();calculatedRefreshController?.sync()}}});})(globalThis);
