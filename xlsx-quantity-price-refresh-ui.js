// Exact prior/fresh local quantity-price recurrence. No creation or linear
// calculated chart receipt can authorize this separately reviewed patch.
(function(root){
'use strict';
const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=String(text);return n},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),near=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
const safe=(s,max=100)=>typeof s==='string'&&s.length>0&&s.length<=max&&s.trim()===s&&/[^\p{White_Space}\p{M}\u2800]/u.test(s)&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(s)&&!/^[=+@-]|[{}]{2}/.test(s),period=v=>/^(?:FY)?[1-9]\d{3}(?:-Q[1-4])?$/.test(v);
let active=null;
function open(){
 if(active)return;
 const reader=root.ChartformCalculatedWorksheetReview,controller=root.ChartformLongDataPivotUI;
 let scope;try{if(!root.ChartformQuantityPriceRefresh||!reader||!controller)throw Error();scope=controller.captureQuantityPriceRefresh()}catch{notice('Select an existing verified local quantity-price chart.');return}
 const d=document.createElement('dialog');d.id='quantityPriceRefreshDialog';d.className='known-wb-dialog snapshot-coverage-dialog';d.setAttribute('aria-labelledby','quantityPriceRefreshTitle');
 d.innerHTML='<header class="comparison-header"><h2 id="quantityPriceRefreshTitle">Refresh verified quantity-price chart</h2><button type="button" data-qpf-close>Close</button></header><div class="snapshot-coverage-body"><p>Recheck the exact original workbook and a different new workbook. Update only this chart and its recorded snapshot.</p><p data-qpf-basis></p><fieldset><legend>1. Select both local workbooks</legend><div class="snapshot-source-fields"><label>Exact original XLSX<input type="file" data-qpf-old accept=".xlsx"></label><label>Fresh XLSX<input type="file" data-qpf-fresh accept=".xlsx"></label></div></fieldset><fieldset><legend>2. Confirm the same source schema</legend><div class="snapshot-source-fields"><label>B · Exact quantity heading<input data-qpf-b maxlength="100" autocomplete="off"></label><label>C · Exact unit price heading<input data-qpf-c maxlength="100" autocomplete="off"></label><label>Fresh reporting period<input data-qpf-period maxlength="10" placeholder="FY2028" autocomplete="off"></label></div><label class="wide-check"><input type="checkbox" data-qpf-basis-ack>Confirm both workbooks use the same exact A/B/C/D headings, B count at scale 1, C currency per count and D total in the recorded currency and scale, same sheet and complete ordered category rows. The original and fresh periods are as declared.</label></fieldset><p data-qpf-status role="status">Checking retained chart content…</p><button type="button" data-qpf-review class="primary" disabled>Review both exact workbooks</button><section data-qpf-result hidden aria-label="Reviewed changed D values"><h3>Changed result cells</h3><p data-qpf-summary></p><div class="variance-bridge-table"><table><caption>Approve every changed D cell in this chart</caption><thead><tr><th scope="col">Select</th><th scope="col">Category</th><th scope="col">Cell</th><th scope="col">Before</th><th scope="col">After</th></tr></thead><tbody data-qpf-rows></tbody></table></div><label class="wide-check"><input type="checkbox" data-qpf-period-ack>Approve the new declared reporting period.</label><label class="wide-check"><input type="checkbox" data-qpf-approve>Approve all changed D cells and the snapshot metadata in one refresh.</label><p class="export-option-hint">Only category and saved D values enter the chart. No Excel formula objects, source operands or automatic link. Different bytes do not prove source truth or freshness.</p><button type="button" data-qpf-apply class="primary" disabled>Refresh chart</button></section></div>';
 const q=k=>d.querySelector('[data-qpf-'+k+']'),old=q('old'),fresh=q('fresh'),b=q('b'),c=q('c'),newPeriod=q('period'),basisAck=q('basis-ack'),review=q('review'),status=q('status'),result=q('result'),summary=q('summary'),rows=q('rows'),periodAck=q('period-ack'),approval=q('approve'),apply=q('apply'),base=q('basis'),fields=[old,fresh,b,c,newPeriod,basisAck],controls=[...fields,review,status,result,summary,rows,periodAck,approval,apply,base],route=location.href;
 const showBasis=()=>{const a=scope.basis;base.textContent='Original '+a.period+' · A: '+a.categoryHeader+' · D: '+a.metricHeader+' · '+a.unit+' × '+a.scale.toLocaleString('en-US')+' · '+a.rowCount+' rows'};
 let closed=false,stale=false,verified=false,epoch=0,pending=null,receipt=null,inflight=null,timer=null,checks=[];
 function owner(){try{return !closed&&!stale&&active?.dialog===d&&d.open&&d.isConnected&&location.href===route&&controls.every(n=>n.isConnected&&d.contains(n))&&controller.quantityPriceRefreshCurrent(scope.token)}catch{return false}}
 function plan(){
  const a=scope.basis,headers=[a.categoryHeader,b.value,c.value,a.metricHeader],o=old.files[0],f=fresh.files[0],p=newPeriod.value;
  if(!o||!f||o===f||[o,f].some(x=>x.size<22||x.size>2*1024*1024||!/\.xlsx$/i.test(x.name))||headers.some(x=>!safe(x))||new Set(headers.map(near)).size!==4||!period(p)||p===a.period||!basisAck.checked)return null;
  return {old:o,fresh:f,headers,period:p}
 }
 const matching=(a,b)=>!!a&&!!b&&a.old===b.old&&a.fresh===b.fresh&&a.period===b.period&&same(a.headers,b.headers);
 const exact=j=>verified&&owner()&&scope===j.scope&&epoch===j.epoch&&matching(plan(),j.plan);
 function allApprovals(j){
  const a=receipt?.result?.candidates;
  return receipt?.job===j&&!!a&&periodAck.checked&&approval.checked&&checks.length===a.length&&checks.every((box,i)=>box.isConnected&&rows.contains(box)&&box.checked&&box.dataset.qpfId===a[i].id)&&rows.querySelectorAll('input[data-qpf-id]').length===checks.length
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
  const a=scope.basis;return JSON.stringify({selection,headers:f.headers,fields:[{column:f.headers[1],role:'quantity',unit:'count',scale:1,period:p},{column:f.headers[2],role:'unitPrice',unit:a.unit+'-per-count',scale:a.scale,period:p},{column:f.headers[3],role:'total',unit:a.unit,scale:a.scale,period:p}],rowCount:a.rowCount,operation:'multiply',profile:'quantity-unit-price-v1'})
 }
 function selectedChanged(){if(inflight&&!allApprovals(inflight))changed('Approval changed. Recheck both exact workbooks.');else sync()}
 function draw(r,j){
  const a=j.scope.basis;if(r.kind!=='quantityPriceRefreshReview'||r.status!=='review-required'||r.canApply!==false||r.priorPeriod!==a.period||r.freshPeriod!==j.plan.period||r.unit!==a.unit||r.scale!==a.scale||r.summary.matched!==a.rowCount||r.summary.changed!==r.candidates.length||r.summary.unchanged!==a.rowCount-r.candidates.length||!r.candidates.length)throw Error();
  rows.replaceChildren();checks=[];let prior=1;
  for(const item of r.candidates){const n=Number(item.id.slice(1));if(!/^D[1-9]\d*$/.test(item.id)||item.cell!==item.id||n<=prior||n>a.rowCount+1||item.checked!==false||!safe(item.category)||!root.PptxRevision.validNativeNumber(item.before)||!root.PptxRevision.validNativeNumber(item.after)||Object.is(item.before,item.after))throw Error();prior=n;
   const tr=document.createElement('tr'),td=document.createElement('td'),box=document.createElement('input');box.type='checkbox';box.dataset.qpfId=item.id;box.setAttribute('aria-label','Approve '+item.category+' '+item.id);box.addEventListener('change',selectedChanged);td.dataset.label='Select';td.append(box);tr.append(td);checks.push(box);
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
   const r=await controller.reviewQuantityPriceRefresh(j.scope.token,j.plan.old,raw(lhs.selection,j.plan,j.scope.basis.period),j.plan.fresh,raw(rhs.selection,j.plan,j.plan.period),j.current);
   if(pending!==j||!exact(j))return;
   if(r.status!=='review-required'){status.textContent='Held: exact prior/fresh workbooks, equivalent declared scope and changed D values are required. Nothing changed.';return}
   draw(r,j);receipt={job:j,result:r};status.textContent='Review and approve every changed D cell and the fresh period. Nothing changed yet.'
  }catch{if(pending===j&&owner()){clear();status.textContent='Held: exact workbook or refresh review unavailable.'}}
  finally{if(pending===j){pending=null;sync()}}
 };
 apply.onclick=async()=>{
  if(apply.disabled||!receipt)return;
  const {job:j,result:r}=receipt;if(!allApprovals(j))return;const ids=checks.map(box=>box.dataset.qpfId);inflight=j;status.textContent='Revalidating both exact originals, changed D values and approval…';sync();
  try{const ok=await controller.applyQuantityPriceRefresh(j.scope.token,r,ids,j.current);if(ok!==true)throw Error();close();notice('Quantity-price chart refreshed. Undo restores the previous snapshot.')}
  catch{
   if(closed||stale)return;if(!owner()){expire();return}
   if(inflight===j){try{scope=controller.captureQuantityPriceRefresh();showBasis()}catch{expire();return}changed('Held: refresh did not complete. Confirm and review both files again.')}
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
 controller.verifyQuantityPriceRefresh(scope.token,owner).then(ok=>{if(closed||stale||!owner())return;if(!ok){expire('Needs review: retained quantity-price chart content no longer matches.');return}verified=true;status.textContent='Choose the exact original and fresh workbook.';sync()}).catch(()=>{if(!closed)expire('Needs review: retained quantity-price chart unavailable.')});
 sync()
}
root.ChartformQuantityPriceRefreshUI=Object.freeze({open,invalidate:()=>active?.expire()});
})(globalThis);
