// Explicit, separate local two-wide-metric renewal. Only the private owner
// consumes the core's exact approval receipt and performs one transaction.
(function(root){
'use strict';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function mount(owner){
 const button=document.getElementById('openWideRefresh'),core=root.ChartformWideReportRefresh;
 let live=null;
 function syncButton(){try{button.hidden=!owner.canOpen()}catch{button.hidden=true}if(live?.dialog.open&&!live.installing&&!owner.isCurrent(live.scope))live.dialog.close()}
 function open(){
  if(live?.dialog.open)return;
  let scope;try{scope=owner.capture()}catch(e){owner.notice(e.message);return}
  const dialog=document.createElement('dialog');dialog.id='wideRefreshDialog';dialog.className='known-wb-dialog wide-report-dialog';dialog.setAttribute('aria-labelledby','wideRefreshTitle');
  dialog.innerHTML='<header class="comparison-header"><h2 id="wideRefreshTitle">Refresh two wide charts</h2><button type="button" data-close>Close</button></header><div class="wide-report-body"><p>Renew two existing metric charts from one local CSV. Keep the exact category rows and current chart design; both refresh or neither does.</p><p data-active></p><label>Second metric slide<select data-sibling><option value="">Choose slide</option></select></label><label>New local CSV<input data-file type="file" accept=".csv,text/csv"></label><p data-status role="status">Choose a sibling chart and the new source.</p><fieldset data-mapping hidden><legend>Exact new source mapping</legend><div class="wide-report-fields"><label>Category column<select data-category></select></label><label>New common reporting period<input data-period maxlength="120"></label></div><label class="wide-check"><input data-fixed type="checkbox">Confirm the same category rows, in the same order, and common reporting period.</label><div class="wide-report-columns" data-targets></div><button type="button" data-review disabled>Review both changes</button></fieldset><section data-preview hidden><h3>Both metric changes</h3><p data-summary></p><p data-source></p><div class="wide-report-columns" data-results></div><label class="wide-check"><input data-approve type="checkbox">Approve refreshing both charts in one local transaction.</label><p>Local snapshots only; no link, auto-refresh, unit conversion or source authentication.</p></section></div><footer class="data-actions"><button type="button" data-cancel>Cancel</button><button type="button" class="primary" data-apply disabled>Refresh both charts</button></footer>';
  document.body.append(dialog);const session={dialog,scope,installing:false};live=session;
  const get=s=>dialog.querySelector('[data-'+s+']'),el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);return n};
  const file=get('file'),sibling=get('sibling'),category=get('category'),period=get('period'),fixed=get('fixed'),status=get('status'),mapping=get('mapping'),targets=get('targets'),reviewBtn=get('review'),preview=get('preview'),results=get('results'),whole=get('approve'),apply=get('apply');
  let epoch=0,fileEpoch=0,busy=false,loading=false,chosen=null,catalog=null,pair=null,fields=[],reviewed=null,config=null,approvals=[],applied=false;
  const previous=t=>t.project.queryAudit.wideReport.mapping;
  const describe=t=>'Slide '+(t.index+1)+' · '+t.project.title+' · '+previous(t).period;
  get('active').textContent='Current '+describe(scope.active);for(const t of scope.siblings){const o=new Option(describe(t),String(t.index));sibling.append(o)}
  const selectOptions=select=>{select.replaceChildren(new Option('Choose column',''));if(catalog)catalog.headers.forEach((h,i)=>select.append(new Option(h+' · column '+(i+1),String(i))))};
  function declarationFields(){
   targets.replaceChildren();fields=[];if(!pair)return;
   for(const t of pair){
    const m=previous(t),box=el('fieldset'),legend=el('legend',describe(t)),info=el('p',m.metric.measure+' · '+m.metric.unit+' × '+m.metric.scale.toLocaleString('en-US')+' stored units · '+({bar:'Column',horizontal:'Horizontal bar',line:'Line'}[t.project.type])+' · '+m.snapshot);
    const metric=el('select'),label=el('label','Metric column');metric.dataset.metric=String(fields.length);selectOptions(metric);label.append(metric);
    const missing=el('select'),policy=el('label','Previously observed values now missing');missing.dataset.missing=String(fields.length);missing.append(new Option('Hold refresh','hold'));if(t.project.type!=='line')missing.append(new Option('Review clearing to blank','clear'));policy.append(missing);
    const confirm=el('input'),ack=el('label');confirm.type='checkbox';confirm.dataset.fresh=String(fields.length);ack.className='wide-check';ack.append(confirm,el('span','Confirm the same stated metric, unit, scale and current chart type.'));
    box.append(legend,info,label,policy,ack);targets.append(box);fields.push({metric,missing,confirm});
    for(const c of [metric,missing,confirm])c.addEventListener('change',changed);
   }
  }
  const intact=()=>dialog.open&&dialog.isConnected&&[file,sibling,category,period,fixed,status,reviewBtn,apply,whole,...fields.flatMap(f=>Object.values(f)),...approvals.flatMap(a=>Object.values(a))].every(e=>e.isConnected&&dialog.contains(e));
  const current=(inside=false)=>intact()&&owner.isCurrent(scope,inside)&&pair&&pair[0]===scope.active&&String(pair[1].index)===sibling.value&&chosen&&file.files[0]===chosen&&catalog;
  function form(inside=false){
   if(!current(inside)||!fixed.checked||!period.value||fields.length!==2||!fields.every(f=>f.confirm.checked)||![category,...fields.map(f=>f.metric)].every(e=>/^\d+$/.test(e.value)))return null;
   const indexes=[category,...fields.map(f=>f.metric)].map(e=>Number(e.value));if(new Set(indexes).size!==3||indexes.some(i=>i>=catalog.headers.length))return null;
   const plan={category:{index:indexes[0],header:catalog.headers[indexes[0]]},metrics:pair.map((t,i)=>{const m=previous(t);return {index:indexes[i+1],header:catalog.headers[indexes[i+1]],chartType:t.project.type,measure:m.metric.measure,unit:m.metric.unit,scale:m.metric.scale,cadence:m.cadence,confirmed:fields[i].confirm.checked}}),snapshot:previous(pair[0]).snapshot,period:period.value,confirmed:fixed.checked};
   const policies=pair.map((t,i)=>({index:t.index,oldPeriod:previous(t).period,missingObserved:fields[i].missing.value,fixedOrderConfirmed:fixed.checked,freshBasisConfirmed:fields[i].confirm.checked}));return {plan,policies};
  }
  function eligible(inside=false){return current(inside)&&reviewed?.status==='changed'&&config&&same(form(inside),config)&&whole.checked&&approvals.length===2&&approvals.every((a,i)=>a.approve.checked&&a.clear.checked===!!reviewed.targets[i].summary.missingObserved)}
  function sync(){let c=false,e=false;try{c=!!form();e=!!eligible()}catch{}reviewBtn.disabled=busy||loading||!c;apply.disabled=busy||loading||!e;mapping.hidden=!catalog||!pair}
  function clearReview(){reviewed=config=null;approvals=[];whole.checked=false;preview.hidden=true;results.replaceChildren()}
  function changed(){epoch++;busy=false;clearReview();if(!loading)status.textContent='Review the updated exact source and declarations.';sync()}
  sibling.onchange=()=>{const t=scope.siblings.find(t=>String(t.index)===sibling.value);pair=t?[scope.active,t]:null;fixed.checked=false;declarationFields();changed()};
  file.onchange=async()=>{
   const id=++fileEpoch,f=file.files[0];epoch++;busy=false;loading=true;catalog=chosen=null;clearReview();sync();status.textContent='Checking the local CSV…';
   try{const c=await core.inspect(f);if(id!==fileEpoch||!intact()||file.files[0]!==f)return;if(!owner.isCurrent(scope))throw Error('Current deck changed. Reopen the review.');catalog=c;chosen=f;selectOptions(category);period.value='';fixed.checked=false;declarationFields();status.textContent=c.rowCount+' source records. Choose the exact physical columns and reconfirm both metric bases.'}
   catch(e){if(id===fileEpoch)status.textContent=e.message}
   finally{if(id===fileEpoch){loading=false;sync()}}
  };
  for(const e of [category,period,fixed])e.addEventListener(e===period?'input':'change',changed);
  whole.onchange=sync;
  function table(container,headers,rows){const details=el('details'),summary=el('summary','Review every stored value and decoded record'),wrap=el('div'),t=el('table'),head=el('thead'),tr=el('tr'),body=el('tbody');wrap.className='wide-report-table';wrap.tabIndex=0;for(const h of headers){const th=el('th',h);th.scope='col';tr.append(th)}head.append(tr);for(const row of rows){const tr=el('tr');for(const v of row)tr.append(el('td',v===null?'(missing)':v));body.append(tr)}t.append(head,body);wrap.append(t);details.append(summary,wrap);container.append(details)}
  function render(r){
   results.replaceChildren();approvals=[];get('summary').textContent=r.status==='no-op'?'Both charts unchanged. Nothing to apply.':'Review each chart and approve the complete transaction.';get('source').textContent='Previous '+r.beforeSource.name+' · SHA-256 '+r.beforeSource.sha256+' / New '+r.afterSource.name+' · SHA-256 '+r.afterSource.sha256;
   for(const [i,t] of r.targets.entries()){
    const box=el('section');box.dataset.reviewTarget=String(i);box.dataset.status=t.status;
    box.append(el('h4',describe(pair[i])),el('p',t.status==='no-op'?'Unchanged':t.status==='provenance-only'?'Provenance only (same values)':'Values changed'),el('p','New period '+t.afterMapping.period+' · '+t.summary.valuesChanged+' changed values · '+t.summary.missingObserved+' clearing to missing'),el('p','Category column '+t.afterMapping.category.columnOrdinal+' · metric column '+t.afterMapping.metric.columnOrdinal+' · '+t.afterCoverage.observed+' observed · '+t.afterCoverage.zero+' zero · '+t.afterCoverage.missing+' missing'));
    table(box,['Category','Before','After','Decoded record'],t.diff.map(x=>[x.category,x.before,x.after,x.recordOrdinal]));
    const clear=el('input'),approve=el('input'),cl=el('label'),al=el('label');clear.type=approve.type='checkbox';clear.dataset.clearAck=String(i);approve.dataset.approveTarget=String(i);cl.className=al.className='wide-check';cl.hidden=!t.summary.missingObserved;cl.append(clear,el('span','Explicitly approve clearing these previously observed values to missing.'));al.append(approve,el('span','Approve this metric chart and reviewed source.'));clear.disabled=approve.disabled=r.status==='no-op';clear.onchange=approve.onchange=sync;box.append(cl,al);approvals.push({clear,approve});results.append(box);
   }
   whole.disabled=r.status==='no-op';preview.hidden=false;
  }
  reviewBtn.onclick=async()=>{
   if(reviewBtn.disabled)return;const c=form(),id=++epoch,t=pair,f=chosen,cat=catalog;busy=true;clearReview();sync();status.textContent='Reviewing both exact metric projections…';
   try{const r=await core.preview(t,f,cat,c.plan,c.policies);if(id!==epoch||pair!==t||!current()||!same(form(),c))throw Error('Source, selected chart or declaration changed. Review again.');reviewed=r;config=c;render(r);status.textContent=r.status==='no-op'?'Nothing changed. Close the review.':'Review both changes before approving.'}
   catch(e){if(id===epoch)status.textContent=e.message}finally{if(id===epoch){busy=false;sync()}}
  };
  apply.onclick=async()=>{
   if(busy||!eligible()){sync();return}const id=epoch,r=reviewed,c=config,t=pair,f=chosen,cat=catalog;busy=true;sync();
   const alive=(inside=false)=>id===epoch&&reviewed===r&&config===c&&pair===t&&eligible(inside);
   const options={approved:true,targetApprovals:approvals.map((a,i)=>({index:t[i].index,approved:a.approve.checked,clearApproved:a.clear.checked})),current:alive};
   try{const d=await core.confirm(t,f,cat,c.plan,c.policies,r,options);if(!alive())throw Error('Source, approvals or deck changed. Review again.');session.installing=true;owner.apply(scope,t,f,cat,c.plan,c.policies,d,alive);applied=true;dialog.close();owner.notice('Both wide metric charts refreshed. Undo wide refresh restores the complete previous deck before further edits.')}
   catch(e){if(id===epoch&&dialog.open){clearReview();status.textContent=e.message+' Review both charts again.'}}
   finally{session.installing=false;if(id===epoch){busy=false;sync()}}
  };
  get('close').onclick=get('cancel').onclick=()=>dialog.close();dialog.onclose=()=>{epoch++;fileEpoch++;busy=loading=false;clearReview();dialog.remove();if(live===session)live=null;syncButton();if(applied)owner.focusUndo()};dialog.showModal();sibling.focus();sync()
 }
 button.addEventListener('click',open);syncButton();return Object.freeze({sync:syncButton})
}
root.ChartformWideReportRefreshUI=Object.freeze({mount});
})(globalThis);
