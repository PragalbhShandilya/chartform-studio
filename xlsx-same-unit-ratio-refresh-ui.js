// Exact prior/fresh local raw ratio recurrence. No creation or linear
// calculated chart receipt can authorize this separately reviewed patch.
(function(root){
'use strict';
const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=String(text);return n},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),near=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
const safe=(s,max=100)=>typeof s==='string'&&s.length>0&&s.length<=max&&s.trim()===s&&/[^\p{White_Space}\p{M}\u2800]/u.test(s)&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(s)&&!/^[=+@-]|[{}]{2}/.test(s),period=v=>/^(?:FY)?[1-9]\d{3}(?:-Q[1-4])?$/.test(v);
let active=null;
function open(){
 if(active)return;
 const reader=root.ChartformCalculatedWorksheetReview,controller=root.ChartformLongDataPivotUI;
 let scope;try{if(!root.ChartformSameUnitRatioRefresh||!reader||!controller)throw Error();scope=controller.captureSameUnitRatioRefresh()}catch{notice('Select an existing verified local raw ratio chart.');return}
 const d=document.createElement('dialog');d.id='sameUnitRatioRefreshDialog';d.className='known-wb-dialog snapshot-coverage-dialog';d.setAttribute('aria-labelledby','sameUnitRatioRefreshTitle');
 d.innerHTML='<header class="comparison-header"><h2 id="sameUnitRatioRefreshTitle">Refresh verified raw ratio chart</h2><button type="button" data-srf-close>Close</button></header><div class="snapshot-coverage-body"><p>Recheck the exact original workbook and a different new workbook. Update only this chart and its recorded snapshot.</p><p data-srf-basis></p><fieldset><legend>1. Select both local workbooks</legend><div class="snapshot-source-fields"><label>Exact original XLSX<input type="file" data-srf-old accept=".xlsx"></label><label>Fresh XLSX<input type="file" data-srf-fresh accept=".xlsx"></label></div></fieldset><fieldset><legend>2. Confirm the same source schema</legend><div class="snapshot-source-fields"><label>B · Exact numerator heading<input data-srf-b maxlength="100" autocomplete="off"></label><label>C · Exact denominator heading<input data-srf-c maxlength="100" autocomplete="off"></label><label>Fresh reporting period<input data-srf-period maxlength="10" placeholder="FY2028" autocomplete="off"></label></div><label class="wide-check"><input type="checkbox" data-srf-basis-ack>Confirm both workbooks use the same exact A/B/C/D headings, B/C common recorded unit and scale and D raw ratio at scale 1 (not percentage), same sheet and complete ordered category rows. The original and fresh periods are as declared.</label></fieldset><p data-srf-status role="status">Checking retained chart content…</p><button type="button" data-srf-review class="primary" disabled>Review both exact workbooks</button><section data-srf-result hidden aria-label="Reviewed changed D values"><h3>Changed result cells</h3><p data-srf-summary></p><div class="variance-bridge-table"><table><caption>Approve every changed D cell in this chart</caption><thead><tr><th scope="col">Select</th><th scope="col">Category</th><th scope="col">Cell</th><th scope="col">Before</th><th scope="col">After</th></tr></thead><tbody data-srf-rows></tbody></table></div><label class="wide-check"><input type="checkbox" data-srf-period-ack>Approve the new declared reporting period.</label><label class="wide-check"><input type="checkbox" data-srf-approve>Approve all changed D cells and the snapshot metadata in one refresh.</label><p class="export-option-hint">Only category and saved D values enter the chart. No Excel formula objects, source operands or automatic link. Different bytes do not prove source truth or freshness.</p><button type="button" data-srf-apply class="primary" disabled>Refresh chart</button></section></div>';
 const q=k=>d.querySelector('[data-srf-'+k+']'),old=q('old'),fresh=q('fresh'),b=q('b'),c=q('c'),newPeriod=q('period'),basisAck=q('basis-ack'),review=q('review'),status=q('status'),result=q('result'),summary=q('summary'),rows=q('rows'),periodAck=q('period-ack'),approval=q('approve'),apply=q('apply'),base=q('basis'),fields=[old,fresh,b,c,newPeriod,basisAck],controls=[...fields,review,status,result,summary,rows,periodAck,approval,apply,base],route=location.href;
 const showBasis=()=>{const a=scope.basis;base.textContent='Original '+a.period+' · A: '+a.categoryHeader+' · D: '+a.metricHeader+' · '+'raw ratio × 1 · shared B/C '+a.operandUnit+' × '+a.operandScale.toLocaleString('en-US')+' · '+a.rowCount+' rows'};
 let closed=false,stale=false,verified=false,epoch=0,pending=null,receipt=null,inflight=null,timer=null,checks=[];
 function owner(){try{return !closed&&!stale&&active?.dialog===d&&d.open&&d.isConnected&&location.href===route&&controls.every(n=>n.isConnected&&d.contains(n))&&controller.sameUnitRatioRefreshCurrent(scope.token)}catch{return false}}
 function plan(){
  const a=scope.basis,headers=[a.categoryHeader,b.value,c.value,a.metricHeader],o=old.files[0],f=fresh.files[0],p=newPeriod.value;
  if(!o||!f||o===f||[o,f].some(x=>x.size<22||x.size>2*1024*1024||!/\.xlsx$/i.test(x.name))||headers.some(x=>!safe(x))||new Set(headers.map(near)).size!==4||!period(p)||p===a.period||!basisAck.checked)return null;
  return {old:o,fresh:f,headers,period:p}
 }
 const matching=(a,b)=>!!a&&!!b&&a.old===b.old&&a.fresh===b.fresh&&a.period===b.period&&same(a.headers,b.headers);
 const exact=j=>verified&&owner()&&scope===j.scope&&epoch===j.epoch&&matching(plan(),j.plan);
 function allApprovals(j){
  const a=receipt?.result?.candidates;
  return receipt?.job===j&&!!a&&periodAck.checked&&approval.checked&&checks.length===a.length&&checks.every((box,i)=>box.isConnected&&rows.contains(box)&&box.checked&&box.dataset.srfId===a[i].id)&&rows.querySelectorAll('input[data-srf-id]').length===checks.length
 }
 function clear(){receipt=null;checks=[];result.hidden=true;rows.replaceChildren();summary.textContent='';periodAck.checked=approval.checked=false;apply.disabled=true}
 function expire(msg='The current chart or refresh scope changed. Close and reopen the refresh.'){
  if(stale||closed)return;stale=true;epoch++;pending=null;clear();review.disabled=true;for(const field of fields)field.disabled=true;status.textContent=msg
 }
 function sync(){
  if(!owner()){if(!inflight)expire();return}
  if(pending&&!exact(pending)||receipt&&!exact(receipt.job)){changed('The workbook selection or declaration changed. Review again.');return}
  review.disabled=!verified||!!pending||!!inflight||!plan();apply.disabled=!!pending||!!inflight||!receipt||!exact(receipt.job)||!allApprovals(receipt.job)
 }
 function changed(msg='Confirm the exact original and fresh workbook declarations.',reconfirm=true){
  epoch++;pending=null;clear();if(reconfirm)basisAck.checked=false;status.textContent=msg;if(!closed&&!stale)sync()
 }
 function raw(selection,f,p){
  const a=scope.basis;return JSON.stringify({selection,headers:f.headers,fields:[{column:f.headers[1],role:'numerator',unit:a.operandUnit,scale:a.operandScale,period:p},{column:f.headers[2],role:'denominator',unit:a.operandUnit,scale:a.operandScale,period:p},{column:f.headers[3],role:'ratio',unit:'ratio',scale:1,period:p}],rowCount:a.rowCount,operation:'divide',profile:'same-unit-ratio-v1'})
 }
 function selectedChanged(){if(inflight&&!allApprovals(inflight))changed('Approval changed. Recheck both exact workbooks.');else sync()}
 function draw(r,j){
  const a=j.scope.basis;if(r.kind!=='sameUnitRatioRefreshReview'||r.status!=='review-required'||r.canApply!==false||r.priorPeriod!==a.period||r.freshPeriod!==j.plan.period||r.unit!==a.unit||r.scale!==a.scale||r.operandUnit!==a.operandUnit||r.operandScale!==a.operandScale||r.summary.matched!==a.rowCount||r.summary.changed!==r.candidates.length||r.summary.unchanged!==a.rowCount-r.candidates.length||!r.candidates.length)throw Error();
  rows.replaceChildren();checks=[];let prior=1;
  for(const item of r.candidates){const n=Number(item.id.slice(1));if(!/^D[1-9]\d*$/.test(item.id)||item.cell!==item.id||n<=prior||n>a.rowCount+1||item.checked!==false||!safe(item.category)||!root.PptxRevision.validNativeNumber(item.before)||!root.PptxRevision.validNativeNumber(item.after)||Object.is(item.before,item.after))throw Error();prior=n;
   const tr=document.createElement('tr'),td=document.createElement('td'),box=document.createElement('input');box.type='checkbox';box.dataset.srfId=item.id;box.setAttribute('aria-label','Approve '+item.category+' '+item.id);box.addEventListener('change',selectedChanged);td.dataset.label='Select';td.append(box);tr.append(td);checks.push(box);
   for(const [label,value] of [['Category',item.category],['Cell',item.cell],['Before',item.before],['After',item.after]]){const cell=el('td',value);cell.dataset.label=label;tr.append(cell)}rows.append(tr)
  }
  summary.textContent=a.period+' → '+r.freshPeriod+' · '+r.summary.matched+' matched · '+r.summary.changed+' changed · '+r.summary.unchanged+' unchanged';periodAck.checked=approval.checked=false;result.hidden=false
 }
 review.onclick=async()=>{
  if(review.disabled||!owner())return;
  changed('Independently rechecking both exact local workbooks…',false);const j={scope,epoch,plan:plan()};j.current=()=>exact(j)&&(pending===j||receipt?.job===j)&&(inflight!==j||allApprovals(j));pending=j;sync();
  try{
   const lhs=await reader.inspectReview(j.plan.old);if(!j.current())return;
   const rhs=await reader.inspectReview(j.plan.fresh);if(!j.current())return;
   if([lhs,rhs].some(x=>x.profile!=='excel-native-general'||x.selection?.selectable!==true))throw Error();
   const r=await controller.reviewSameUnitRatioRefresh(j.scope.token,j.plan.old,raw(lhs.selection,j.plan,j.scope.basis.period),j.plan.fresh,raw(rhs.selection,j.plan,j.plan.period),j.current);
   if(pending!==j||!exact(j))return;
   if(r.status!=='review-required'){status.textContent='Held: exact prior/fresh workbooks, equivalent declared scope and changed D values are required. Nothing changed.';return}
   draw(r,j);receipt={job:j,result:r};status.textContent='Review and approve every changed D cell and the fresh period. Nothing changed yet.'
  }catch{if(pending===j&&owner()){clear();status.textContent='Held: exact workbook or refresh review unavailable.'}}
  finally{if(pending===j){pending=null;sync()}}
 };
 apply.onclick=async()=>{
  if(apply.disabled||!receipt)return;
  const {job:j,result:r}=receipt;if(!allApprovals(j))return;const ids=checks.map(box=>box.dataset.srfId);inflight=j;status.textContent='Revalidating both exact originals, changed D values and approval…';sync();
  try{const ok=await controller.applySameUnitRatioRefresh(j.scope.token,r,ids,j.current);if(ok!==true)throw Error();close();notice('Raw ratio chart refreshed. Undo restores the previous snapshot.')}
  catch{
   if(closed||stale)return;if(!owner()){expire();return}
   if(inflight===j){try{scope=controller.captureSameUnitRatioRefresh();showBasis()}catch{expire();return}changed('Held: refresh did not complete. Confirm and review both files again.')}
  }finally{if(inflight===j){inflight=null;if(!closed&&!stale)sync()}}
 };
 function close(){if(closed)return;closed=true;epoch++;pending=inflight=null;clear();clearInterval(timer);root.removeEventListener('hashchange',expireRoute);root.removeEventListener('popstate',expireRoute);active=null;if(d.open)d.close();d.remove()}
 const expireRoute=()=>expire();
 active={dialog:d,expire};document.body.append(d);d.showModal();showBasis();
 for(const f of fields){f.addEventListener(f.tagName==='INPUT'&&f.type==='text'?'input':f===b||f===c||f===newPeriod?'input':'change',()=>changed(undefined,f!==basisAck))}
 for(const f of [old,fresh])f.addEventListener('cancel',()=>changed('Workbook picker canceled. Confirm both exact selections and review again.'));
 for(const f of [periodAck,approval])f.addEventListener('change',selectedChanged);
 q('close').onclick=close;d.addEventListener('cancel',e=>{if(e.target===d){e.preventDefault();close()}});d.addEventListener('close',close);root.addEventListener('hashchange',expireRoute);root.addEventListener('popstate',expireRoute);timer=setInterval(sync,150);old.focus();
 // Historical marker must match before the UI can review files. This is not
 // source authenticity; original bytes are still required for every review.
 controller.verifySameUnitRatioRefresh(scope.token,owner).then(ok=>{if(closed||stale||!owner())return;if(!ok){expire('Needs review: retained raw ratio chart content no longer matches.');return}verified=true;status.textContent='Choose the exact original and fresh workbook.';sync()}).catch(()=>{if(!closed)expire('Needs review: retained raw ratio chart unavailable.')});
 sync()
}
root.ChartformSameUnitRatioRefreshUI=Object.freeze({open,invalidate:()=>active?.expire()});
})(globalThis);
