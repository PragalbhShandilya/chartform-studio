// Local read-only calculated XLSX review. Never edits a chart or saves a source.
(function(root){
'use strict';
function mount({capture,isCurrent,notice}){
 const $=id=>document.getElementById(id),dialog=$('calcXlsxDialog'),form=$('calcXlsxForm'),
 file=$('calcXlsxFile'),ack=$('calcXlsxConfirm'),status=$('calcXlsxStatus'),submit=$('calcXlsxRun'),
 result=$('calcXlsxResult'),profileText=$('calcXlsxProfile'),create=$('calcXlsxCreate'),createLimit=$('calcXlsxCreateLimit'),createAck=$('calcXlsxCreateConfirm'),createButton=$('calcXlsxCreateSlide');
 const headerIds=['calcXlsxA','calcXlsxB','calcXlsxC','calcXlsxD'];
 const profiles={'minimal':'Minimal General workbook','sheetjs-0.20.3':'Compatible SheetJS General workbook','excel-native-general':'Compatible desktop Excel General workbook'};
 const reasons={'stale-cache':'A stored result disagrees with its two literal inputs.',
  'binary64-disagreement':'Exact decimal and Excel-style binary arithmetic do not agree.',
  'unexpected-formula':'The selected calculation does not match every row.',
  'missing-cache':'A calculated row has no stored result.',
  'dimension-mismatch':'The declared units, scale or period conflict.',
  'selection-mismatch':'The selected workbook or sheet changed.'};
 let session=null,source=null,pending=null,discovery=null,revision=0,chartReview=null,adding=null;
 const next=()=>{if(revision>=Number.MAX_SAFE_INTEGER)throw Error('Restart workspace');return ++revision};
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const el=(tag,value)=>{const n=document.createElement(tag);n.textContent=String(value);return n};
 function clearView(){chartReview=null;adding=null;create.hidden=true;createLimit.hidden=true;createLimit.textContent='';createAck.checked=false;createButton.disabled=true;result.hidden=true;$('calcXlsxRows').replaceChildren();$('calcXlsxHeadings').replaceChildren();$('calcXlsxBasis').textContent='';}
 function current(s){return session===s&&dialog.open&&isCurrent(s.scope)}
 function clearReview(){pending=null;next();clearView();}
 function reset(){clearReview();discovery=null;source=null;ack.checked=false;profileText.textContent='';status.textContent=''}
 function dismiss(){reset();session=null;submit.disabled=true;form.reset();if(dialog.open)dialog.close()}
 function changedScope(){if(session){dismiss();notice('Workspace changed; reopen Calculated Excel review to start again.')}}
 function plan(){
  const headers=headerIds.map(id=>$(id).value),unit=$('calcXlsxCurrency').value,scale=Number($('calcXlsxScale').value),
   period=$('calcXlsxPeriod').value,rowCount=Number($('calcXlsxRowsCount').value),operation=$('calcXlsxOperation').value;
  if(headers.some(x=>!x||x!==x.trim()||x.length>100)||!['USD','EUR','GBP','INR'].includes(unit)||
    ![1,1000,1000000,1000000000].includes(scale)||!/^(?:FY)?[1-9]\d{3}(?:-Q[1-4])?$/.test(period)||
    !Number.isInteger(rowCount)||rowCount<1||rowCount>500||!['add','subtract','sum'].includes(operation)||!ack.checked)throw Error('Invalid declaration');
  return {selection:source.selection,headers,fields:headers.slice(1).map(column=>({column,unit,scale,period})),operation,rowCount}
 }
 function ready(){
  if(!session||!current(session)||!source||source.file!==file.files[0]||pending||adding||discovery||!root.ChartformCalculatedWorksheetReview)return false;
  try{plan();return true}catch{return false}
 }
 function currentChart(r){try{return !!r&&chartReview===r&&current(r.session)&&revision===r.revision&&source===r.source&&source.file===file.files[0]&&same(plan(),r.plan)&&createAck.checked&&dialog.contains(createAck)&&createAck.isConnected&&dialog.contains(createButton)&&createButton.isConnected}catch{return false}}
 function eligibleChart(){try{return !!chartReview&&!!session?.creationScope&&root.ChartformLongDataPivotUI?.calculatedCurrent(session.creationScope)&&root.ChartformCalculatedWorksheetChart?.eligible(chartReview.source.file,chartReview.raw,chartReview.report)}catch{return false}}
 function sync(){submit.disabled=!ready();createAck.disabled=!!adding;createButton.disabled=!!pending||!!adding||!eligibleChart()||!currentChart(chartReview)}

 function open(){
  if(session||dialog.open)dismiss();
  try{
   const scope=capture();
   if(!root.ChartformCalculatedWorksheetReview)throw Error('Local review unavailable');
   let creationScope=null;try{creationScope=root.ChartformLongDataPivotUI?.captureCalculated()||null}catch{}session={scope,creationScope};reset();form.reset();dialog.showModal();sync();file.focus()
  }catch{session=null;notice('Open one unlocked ordinary chart without pending drafts to review a calculated workbook.')}
 }
 async function choose(){
  reset();sync();const s=session,f=file.files[0];
  if(!s||!current(s)||!f)return;
  if(!/\.xlsx$/i.test(f.name)||f.size>2*1024*1024){status.textContent='Choose a local .xlsx file up to 2 MB.';return}
  const job={session:s,file:f};discovery=job;status.textContent='Checking the local workbook…';sync();
  try{
   const r=await root.ChartformCalculatedWorksheetReview.inspectReview(f);
   if(discovery!==job||!current(s)||file.files[0]!==f)return;
   if(!profiles[r.profile]||r.selection?.selectable!==true)throw Error('Unsupported workbook');
   source=Object.freeze({file:f,selection:r.selection,profile:r.profile});
   profileText.textContent=profiles[r.profile]+' · '+r.selection.name;
   status.textContent='Enter the four exact column headers, row count and calculation.';
  }catch{if(discovery===job&&current(s)){source=null;profileText.textContent='';status.textContent='Workbook held. Use a compatible one-sheet, General-format file.'}}
  finally{if(discovery===job){discovery=null;if(!current(s)){changedScope();return}sync()}}
 }
 function fresh(job){
  if(!current(job.session)||pending!==job||revision!==job.revision||source!==job.source||source.file!==file.files[0]||!same(plan(),job.plan))throw Error('Review changed');
 }
 function render(report,job){
  const p=job.plan,fields=p.fields[0];
  if(report.profile!==job.source.profile||report.canApply!==false||report.rowCount!==p.rowCount||
    report.operation!==p.operation||!same(report.selection,p.selection)||!same(report.headers,p.headers)||!same(report.fields,p.fields)||
    !Array.isArray(report.audit)||report.audit.length!==p.rowCount)throw Error('Invalid review');
  const rows=report.audit;
  for(let i=0;i<rows.length;i++){
   const r=rows[i],n=i+2;
   if(r.address!=='D'+n||r.labelAddress!=='A'+n||r.precedents?.[0]?.address!=='B'+n||r.precedents?.[1]?.address!=='C'+n||
     r.cache?.address!==r.address||!Number.isFinite(r.recomputed)||r.recomputed!==r.cache.value)throw Error('Invalid row');
  }
  $('calcXlsxBasis').textContent=rows.length+' of '+p.rowCount+' rows agree · '+fields.unit+' × '+fields.scale.toLocaleString('en-US')+' (stored units) · '+fields.period+'. Exact decimal and binary64 checks agree.';
  for(const label of [p.headers[0],p.headers[1]+' (raw)',p.headers[2]+' (raw)',p.headers[3]+' (formula)',p.headers[3]+' (cached)',p.headers[3]+' (recomputed)'])
   $('calcXlsxHeadings').append(el('th',label));
  for(const r of rows){
   const tr=document.createElement('tr');
   tr.append(el('td',r.label),el('td',r.precedents[0].address+': '+r.precedents[0].raw),el('td',r.precedents[1].address+': '+r.precedents[1].raw),
    el('td',r.address+': '+r.formula),el('td',r.cache.raw),el('td',r.recomputed));$('calcXlsxRows').append(tr)
  }
  result.hidden=false;
  chartReview={session:job.session,source:job.source,plan:job.plan,revision:job.revision,raw:job.raw,report};
  const allowed=eligibleChart();create.hidden=!allowed;createLimit.hidden=allowed;createLimit.textContent=report.rowCount>100?'This complete review is read-only. Chart creation supports 1–100 rows without truncating.':allowed?'':'Current deck is not eligible for adding a calculated chart. Read-only review remains available.';
 }
 async function run(){
  if(!ready())return;
  clearView();const p=plan(),job={session,source,plan:p,raw:JSON.stringify(p),revision:next()};pending=job;sync();status.textContent='Reviewing all declared rows locally…';
  try{
   const engine=root.ChartformCalculatedWorksheetChart||root.ChartformCalculatedWorksheetReview,r=await engine.review(job.source.file,job.raw);fresh(job);
   if(r.status==='held'&&r.canApply===false){status.textContent=reasons[r.reason]||'Workbook held. Check the exact headers, General values, complete rows and supported calculation.';return}
   if(r.status!=='review-required')throw Error('Invalid review');
   render(r,job);status.textContent='Read-only review. Nothing was applied, uploaded or saved.';
  }catch{if(pending===job){if(!current(job.session)){changedScope();return}clearView();status.textContent='Review expired or unavailable. No result was retained.'}}
  finally{if(pending===job){pending=null;sync()}}
 }
 createAck.addEventListener('change',sync);
 createButton.addEventListener('click',async()=>{
  if(adding||!eligibleChart()||!currentChart(chartReview)){sync();return}
  const r=chartReview,job={r,session,token:session.creationScope};adding=job;sync();status.textContent='Rechecking complete worksheet and local deck before adding the new slide…';
  const currentAdd=()=>adding===job&&currentChart(r);
  try{const ok=await root.ChartformLongDataPivotUI.addCalculated(job.token,r.source.file,r.raw,r.report,currentAdd);if(ok!==true)throw Error('New chart was not installed');if(dialog.open)dismiss();notice('Added one editable calculated chart slide. Undo calculated slide restores the previous deck before other edits.')}
  catch(error){const message=(error.message||'Could not add verified calculated chart.')+' Review the current workbook again. Reopen the dialog if the deck changed.';if(adding===job&&dialog.open){clearReview();status.textContent=message;sync()}else notice(message)}
  finally{if(adding===job){adding=null;sync()}}
 });
 $('openCalculatedXlsx').addEventListener('click',open);$('calcXlsxClose').addEventListener('click',dismiss);
 dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss()});dialog.addEventListener('close',()=>{if(!dialog.open&&session)dismiss()});
 file.addEventListener('change',choose);
 function planChanged(event){if(event.target===file)return;clearReview();if(event.target!==ack)ack.checked=false;if(!discovery)status.textContent='';sync()}
 form.addEventListener('input',planChanged);form.addEventListener('change',planChanged);
 form.addEventListener('submit',e=>{e.preventDefault();run()});
 return Object.freeze({onScopeChange:changedScope})
}
root.ChartformCalculatedXlsxUI=Object.freeze({mount});
})(globalThis);
