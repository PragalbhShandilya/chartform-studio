// One active local calculated chart: exact old and fresh workbook review.
(function(root){
'use strict';
function mount(owner){
 const button=document.getElementById('openCalculatedRefresh'),core=root.ChartformCalculatedRefresh,reader=root.ChartformCalculatedWorksheetReview;let live=null;
 function syncButton(){try{button.hidden=!owner.canOpen()}catch{button.hidden=true}if(live?.dialog.open&&!live.installing&&!owner.isCurrent(live.scope))live.dialog.close()}
 function open(){
  if(live?.dialog.open)return;let scope;try{scope=owner.capture()}catch(e){owner.notice(e.message);return}
  const prior=scope.state.queryAudit.calculatedWorksheet,dialog=document.createElement('dialog');dialog.id='calculatedRefreshDialog';dialog.className='known-wb-dialog wide-report-dialog';dialog.setAttribute('aria-labelledby','calculatedRefreshTitle');
  dialog.innerHTML='<header class="comparison-header"><h2 id="calculatedRefreshTitle">Refresh calculated chart</h2><button type="button" data-close>Close</button></header><div class="wide-report-body"><p>Verify the original and replacement workbooks locally. Keep the same chart and ordered categories.</p><p data-basis></p><label>Original exact XLSX<input type="file" accept=".xlsx" data-old></label><label>New XLSX<input type="file" accept=".xlsx" data-fresh></label><fieldset><legend>Exact source declarations</legend><div class="wide-report-fields"><label>Source column B heading<input data-b maxlength="100"></label><label>Source column C heading<input data-c maxlength="100"></label><label>New reporting period<input data-period maxlength="10" placeholder="FY2027"></label></div><label class="wide-check"><input type="checkbox" data-basis-ack>Confirm the same exact headings, calculation, units, scale and ordered categories for both files.</label><button type="button" data-review disabled>Review both workbooks</button></fieldset><p role="status" data-status>Choose both source files.</p><section data-preview hidden><h3>Reviewed D values</h3><p data-summary></p><div class="wide-report-table" tabindex="0" data-values></div><label class="wide-check"><input type="checkbox" data-period-ack>Approve the new declared reporting period.</label><label class="wide-check"><input type="checkbox" data-approve>Approve refreshing this chart in one local transaction.</label><p>Local recorded snapshots only, not linked Excel formulas or automatic updates.</p></section></div><footer class="data-actions"><button type="button" data-cancel>Cancel</button><button type="button" class="primary" data-apply disabled>Refresh chart</button></footer>';
  document.body.append(dialog);const session={dialog,scope,installing:false};live=session;
  const get=s=>dialog.querySelector('[data-'+s+']'),old=get('old'),fresh=get('fresh'),b=get('b'),c=get('c'),period=get('period'),basisAck=get('basis-ack'),periodAck=get('period-ack'),approve=get('approve'),reviewBtn=get('review'),apply=get('apply'),preview=get('preview'),status=get('status'),values=get('values');
  let epoch=0,busy=false,reviewed=null,job=null;
  const controls=[old,fresh,b,c,period,basisAck,periodAck,approve,reviewBtn,apply,status,preview,values];
  get('basis').textContent='Original: '+prior.sheet+' · '+prior.categoryHeader+' / '+prior.metricHeader+' · '+prior.operation+' · '+prior.unit+' × '+prior.scale+' · '+prior.rowCount+' rows · '+prior.period;
  const intact=()=>dialog.open&&dialog.isConnected&&controls.every(x=>x.isConnected&&dialog.contains(x))&&owner.isCurrent(scope,session.installing);
  function form(){const headers=[prior.categoryHeader,b.value,c.value,prior.metricHeader];return intact()&&old.files[0]&&fresh.files[0]&&basisAck.checked&&headers.every(x=>x&&x.trim()===x&&x.length<=100)&&/^(?:FY)?[1-9]\d{3}(?:-Q[1-4])?$/.test(period.value)&&period.value!==prior.period?{old:old.files[0],fresh:fresh.files[0],headers,period:period.value}:null}
  const matches=(x,y)=>!!x&&!!y&&x.old===y.old&&x.fresh===y.fresh&&x.period===y.period&&JSON.stringify(x.headers)===JSON.stringify(y.headers);
  function clear(){reviewed=job=null;approve.checked=periodAck.checked=false;preview.hidden=true;values.replaceChildren()}
  function sync(){let ready=false,accepted=false;try{ready=!!form();accepted=!!reviewed&&!!job&&matches(form(),job.form)&&approve.checked&&periodAck.checked}catch{}reviewBtn.disabled=busy||!ready;apply.disabled=busy||!accepted}
  function changed(){epoch++;busy=false;clear();status.textContent='Review both exact workbook selections and declarations.';sync()}
  for(const x of [old,fresh,b,c,period,basisAck]){x.addEventListener(x===b||x===c||x===period?'input':'change',()=>{if(x!==basisAck)basisAck.checked=false;changed()})}
  for(const x of [approve,periodAck])x.addEventListener('change',sync);
  const el=(tag,value)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=String(value);return n};
  const raw=(selection,f,p)=>JSON.stringify({selection,headers:f.headers,fields:f.headers.slice(1).map(column=>({column,unit:prior.unit,scale:prior.scale,period:p})),operation:prior.operation,rowCount:prior.rowCount});
  function render(r){const table=el('table'),head=el('thead'),row=el('tr'),body=el('tbody');for(const name of ['Category','Cell','Previous','New']){const th=el('th',name);th.scope='col';row.append(th)}head.append(row);for(const d of r.diff){const tr=el('tr');for(const v of [d.category,d.cell,d.before,d.after])tr.append(el('td',v));body.append(tr)}table.append(head,body);values.replaceChildren(table);get('summary').textContent=r.priorPeriod+' → '+r.freshPeriod+' · '+r.changedCells+' changed result cells'+(r.changedCells?'':' (source/period only)');preview.hidden=false}
  reviewBtn.onclick=async()=>{
   if(reviewBtn.disabled)return;const f=form(),id=++epoch;clear();busy=true;sync();status.textContent='Independently rechecking both local files…';
   const j={id,form:f,phase:'review'};job=j;const alive=()=>job===j&&id===epoch&&matches(form(),f)&&(j.phase==='review'||approve.checked&&periodAck.checked);j.alive=alive;
   try{const a=await reader.inspectReview(f.old);if(!alive())throw Error('Selection changed');const n=await reader.inspectReview(f.fresh);if(!alive())throw Error('Selection changed');const r=await core.review(scope.state,f.old,raw(a.selection,f,prior.period),f.fresh,raw(n.selection,f,f.period),alive);if(!alive())throw Error('Selection changed');if(r.status!=='review-required'){clear();status.textContent='Held. Verify the exact previous workbook, supported calculations and declarations.';return}reviewed=r;render(r);status.textContent='Both exact source snapshots reviewed. Nothing changed yet.'}
   catch{if(id===epoch&&dialog.open){clear();status.textContent='Review expired or unavailable. Recheck source selections.'}}
   finally{if(id===epoch){busy=false;sync()}}
  };
  apply.onclick=async()=>{
   if(apply.disabled)return;const j=job,r=reviewed;busy=true;j.phase='apply';sync();status.textContent='Revalidating exact D values and approval…';
   try{const d=await core.confirm(r,{approveRefresh:true,approveFreshPeriod:true,current:j.alive});if(d.status!=='authorized'||!j.alive())throw Error('The exact current refresh is no longer approved.');session.installing=true;if(owner.apply(scope,d,j.alive)!==true)throw Error('No chart installed.');dialog.close();owner.notice('Calculated chart refreshed. Undo restores the previous snapshot.')}
   catch(e){if(j.id===epoch&&dialog.open){clear();status.textContent=e.message+' Review both files again.'}}
   finally{session.installing=false;if(j.id===epoch){busy=false;sync()}}
  };
  get('close').onclick=get('cancel').onclick=()=>dialog.close();dialog.onclose=()=>{epoch++;clear();dialog.remove();if(live===session)live=null;syncButton()};dialog.showModal();old.focus();sync()
 }
 button.addEventListener('click',open);syncButton();return Object.freeze({sync:syncButton})
}
root.ChartformCalculatedRefreshUI=Object.freeze({mount});
})(globalThis);
