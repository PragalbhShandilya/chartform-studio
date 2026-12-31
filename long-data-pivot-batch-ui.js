// One local source, two explicitly selected grouped charts, one reviewed
// atomic owner transaction. Raw CSV records remain in the open review only.
(function(root){
'use strict';
function mount(owner){
 const button=document.getElementById('openLongPivotBatch'),core=root.ChartformLongDataPivotBatch,same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 let live=null;
 function syncButton(){
  try{button.hidden=!owner.canOpen()}catch{button.hidden=true}
  if(live?.dialog.open&&!live.installing&&!owner.isCurrent(live.scope))live.dialog.close();
 }
 function open(){
  if(live?.dialog.open)return;
  let scope;try{scope=owner.capture()}catch(e){owner.notice(e.message);return}
  const dialog=document.createElement('dialog');dialog.id='longPivotBatchDialog';dialog.setAttribute('aria-label','Refresh two grouped charts');
  dialog.innerHTML=`<style>#longPivotBatchDialog{box-sizing:border-box;width:min(880px,95vw);max-height:90dvh;padding:16px;color:var(--text,#f8f8fc);background:var(--surface,#19191d);border:1px solid var(--border,#404046);border-radius:14px;overflow:hidden}#longPivotBatchDialog[open]{display:flex;flex-direction:column}#longPivotBatchDialog::backdrop{background:#0008}#longPivotBatchDialog header,#longPivotBatchDialog footer{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-shrink:0}#longPivotBatchDialog footer{justify-content:flex-end;flex-wrap:wrap;padding-top:10px;border-top:1px solid var(--border,#404046)}#longPivotBatchDialog h2{font-size:18px;margin:0}#longPivotBatchDialog .batchBody{min-height:0;overflow:auto;overscroll-behavior:contain;padding:3px}#longPivotBatchDialog p,#longPivotBatchDialog label{font-size:13px;line-height:1.45;overflow-wrap:anywhere}#longPivotBatchDialog fieldset{min-width:0;margin:10px 0;padding:10px}#longPivotBatchDialog .batchFields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-block:10px}#longPivotBatchDialog label{display:grid;gap:5px}#longPivotBatchDialog label.batchAck{display:flex;align-items:flex-start;gap:8px;margin:10px 0}#longPivotBatchDialog input,#longPivotBatchDialog select{box-sizing:border-box;width:100%;min-width:0;max-width:100%;min-height:36px}#longPivotBatchDialog input[type=checkbox]{width:18px;height:18px;min-height:18px;flex:none}#longPivotBatchDialog details{margin:10px 0}#longPivotBatchDialog .batchTable{overflow:auto;max-height:230px;border:1px solid var(--border,#404046);border-radius:8px}#longPivotBatchDialog table{border-collapse:collapse;width:100%;font-size:12px}#longPivotBatchDialog td,#longPivotBatchDialog th{padding:7px;border-bottom:1px solid var(--border,#404046);text-align:left;white-space:nowrap}#longPivotBatchDialog [hidden]{display:none!important}@media(max-width:480px){#longPivotBatchDialog{padding:11px}#longPivotBatchDialog .batchFields{grid-template-columns:minmax(0,1fr)}#longPivotBatchDialog input:not([type=checkbox]),#longPivotBatchDialog select{font-size:16px;min-height:42px}}</style>
<header><h2>Refresh two grouped charts</h2><button type="button" data-close aria-label="Close">×</button></header><div class="batchBody">
<p>Review one recurring CSV for two visible grouped charts with the same prior source and dimensions, and different measures. Both refresh together or neither does.</p>
<p data-active></p><label>Second grouped slide<select data-sibling><option value="">Choose slide</option></select></label>
<label>New local CSV<input type="file" accept=".csv,text/csv" data-file></label><p role="status" aria-live="polite">Choose a sibling slide and a CSV.</p>
<fieldset data-choices hidden><legend>Exact new source columns</legend><div class="batchFields">
<label>Common category<select data-category></select></label><label>Common series<select data-series></select></label>
<label>New source period<input data-period maxlength="160"></label><label>Matching new chart period<input data-chart-period maxlength="160"></label></div>
<label class="batchAck"><input type="checkbox" data-fixed>Keep both exact existing category and series cohorts.</label>
<div data-declarations></div><button type="button" data-review disabled>Review both charts</button></fieldset>
<section data-preview hidden><h3>Review both complete changes</h3><p data-summary></p><p data-source></p><div data-diffs></div>
<label class="batchAck"><input type="checkbox" data-approve>Approve this complete two-chart refresh as one local transaction.</label></section>
</div><footer><button type="button" data-cancel>Cancel</button><button type="button" class="primary" data-apply disabled>Refresh both charts</button></footer>`;
  document.body.append(dialog);const session={dialog,scope,installing:false};live=session;
  const get=s=>dialog.querySelector(s),el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);return n};
  const controls={file:get('[data-file]'),sibling:get('[data-sibling]'),category:get('[data-category]'),series:get('[data-series]'),period:get('[data-period]'),chartPeriod:get('[data-chart-period]'),fixed:get('[data-fixed]'),approve:get('[data-approve]')};
  const status=get('[role=status]'),choices=get('[data-choices]'),preview=get('[data-preview]'),reviewButton=get('[data-review]'),apply=get('[data-apply]');
  let token=0,fileToken=0,busy=false,loading=false,chosen=null,catalog=null,pair=null,reviewed=null,plans=null,fields=[],approvals=[],applied=false;
  const prior=t=>t.project.queryAudit.longPivot.mapping;
  const describe=t=>'Slide '+(t.index+1)+' · '+t.project.title+' · '+prior(t).metricHeader+' ('+prior(t).unit+', '+prior(t).period+')';
  get('[data-active]').textContent='Current '+describe(scope.active);
  for(const t of scope.siblings){const option=el('option',describe(t));option.value=String(t.index);controls.sibling.append(option)}
  const intact=()=>dialog.open&&live===session&&[...Object.values(controls),reviewButton,apply,...fields.flatMap(Object.values),...approvals.flatMap(Object.values)].every(n=>n.isConnected&&dialog.contains(n));
  function current(inside=false){return intact()&&pair&&chosen===controls.file.files[0]&&controls.sibling.value===String(pair[1].index)&&owner.isCurrent(scope,inside)}
  function selectOptions(select){const prompt=el('option','Choose column');prompt.value='';select.replaceChildren(prompt);if(catalog)catalog.headers.forEach((name,i)=>{const option=el('option',name+' · column '+(i+1));option.value=String(i);select.append(option)})}
  function declarations(){
   fields=[];const container=get('[data-declarations]');container.replaceChildren();
   if(!pair)return;
   for(const [i,t] of pair.entries()){
    const old=prior(t),field=el('fieldset'),legend=el('legend',describe(t));field.append(legend);
    field.insertAdjacentHTML('beforeend',`<div class="batchFields"><label>Numeric value column<select data-metric></select></label><label>Same unit<input data-unit maxlength="160"></label></div>
<label>Same additive row grain<input data-grain maxlength="160"></label>
<label>Previously observed pairs now missing<select data-missing><option value="hold">Hold if missing</option><option value="clear">Review clear to blank</option></select></label>
<label class="batchAck"><input type="checkbox" data-fresh>Reconfirm the unit, additive row grain and new reporting period for this chart.</label>
<label class="batchAck"><input type="checkbox" data-title>The current title still accurately describes the new period.</label>`);
    field.dataset.target=String(i);container.append(field);const f=Object.fromEntries(['metric','unit','grain','missing','fresh','title'].map(k=>[k,field.querySelector('[data-'+k+']')]));
    f.unit.placeholder=old.unit;f.grain.placeholder=old.rowGrain;selectOptions(f.metric);fields.push(f);
    for(const n of Object.values(f)){n.addEventListener('input',changed);n.addEventListener('change',changed)}
   }
  }
  function form(){
   if(!catalog||!pair||!intact()||fields.length!==2||![controls.category,controls.series,...fields.map(f=>f.metric)].every(n=>/^\d+$/.test(n.value))||!controls.fixed.checked||!controls.period.value||controls.chartPeriod.value!==controls.period.value)return null;
   const ids=[controls.category,controls.series,...fields.map(f=>f.metric)].map(n=>Number(n.value));
   if(new Set(ids).size!==4||ids.some(i=>i>=catalog.headers.length)||fields.some(f=>!f.unit.value||!f.grain.value||!f.fresh.checked||!f.title.checked))return null;
   return pair.map((t,i)=>({index:t.index,mapping:{categoryIndex:ids[0],categoryHeader:catalog.headers[ids[0]],seriesIndex:ids[1],seriesHeader:catalog.headers[ids[1]],metricIndex:ids[i+2],metricHeader:catalog.headers[ids[i+2]],unit:fields[i].unit.value,period:controls.period.value,rowGrain:fields[i].grain.value,additiveRowsConfirmed:fields[i].fresh.checked,chartType:t.project.type},
   policy:{oldPeriod:prior(t).period,newChartPeriod:controls.chartPeriod.value,missingObserved:fields[i].missing.value,fixedCohortConfirmed:controls.fixed.checked,freshDeclarationsConfirmed:fields[i].fresh.checked,unchangedTitleConfirmed:fields[i].title.checked}}))
  }
  function eligible(inside=false){
   return current(inside)&&reviewed?.status==='changed'&&plans&&same(form(),plans)&&controls.approve.checked&&approvals.length===2&&approvals.every((a,i)=>a.approve.checked&&a.clear.checked===!!reviewed.targets[i].review.summary.missingObserved)
  }
  function sync(){let c=false,e=false,f=null;try{c=current();e=eligible();f=form()}catch{}reviewButton.disabled=busy||loading||!c||!f;apply.disabled=busy||loading||!e;choices.hidden=!catalog||!pair}
  function clearReview(){reviewed=plans=null;approvals=[];controls.approve.checked=false;preview.hidden=true;get('[data-diffs]').replaceChildren()}
  function changed(){token++;busy=false;clearReview();if(!loading)status.textContent='Review the updated exact source and declarations.';sync()}
  controls.sibling.onchange=()=>{const t=scope.siblings.find(s=>String(s.index)===controls.sibling.value);pair=t?[scope.active,t]:null;controls.fixed.checked=false;declarations();changed()};
  controls.file.onchange=async()=>{
   const id=++fileToken,f=controls.file.files[0];token++;busy=false;loading=true;catalog=chosen=null;clearReview();sync();status.textContent='Checking local CSV…';
   try{const c=await core.inspect(f);if(id!==fileToken||!intact()||controls.file.files[0]!==f)return;if(!owner.isCurrent(scope))throw Error('Current deck changed. Reopen the review.');
    catalog=c;chosen=f;selectOptions(controls.category);selectOptions(controls.series);controls.fixed.checked=false;controls.period.value=controls.chartPeriod.value='';declarations();status.textContent=c.rowCount+' source records. Choose both exact metric columns and reconfirm the declarations.'}
   catch(e){if(id===fileToken)status.textContent=e.message}
   finally{if(id===fileToken){loading=false;sync()}}
  };
  for(const name of ['category','series','period','chartPeriod','fixed']){controls[name].addEventListener('input',changed);controls[name].addEventListener('change',changed)}
  controls.approve.addEventListener('change',sync);
  function table(container,headers,rows){
   const wrap=el('div');wrap.className='batchTable';wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','Scrollable review table');
   const t=el('table'),head=el('thead'),tr=el('tr'),body=el('tbody');for(const h of headers){const th=el('th',h);th.scope='col';tr.append(th)}head.append(tr);
   for(const row of rows){const r=el('tr');for(const value of row)r.append(el('td',value===null?'(blank)':value));body.append(r)}
   t.append(head,body);wrap.append(t);container.append(wrap)
  }
  const label=x=>x==='all-blank'?'Blank only':x==='absent'?'Absent pair':'Observed';
  function render(r){
   const container=get('[data-diffs]');container.replaceChildren();approvals=[];
   get('[data-summary]').textContent=r.status==='no-op'?'Both charts unchanged. Nothing to apply.':'Two full reviews. Approve each target and the whole transaction.';
   get('[data-source]').textContent='Previous '+r.beforeSource.name+' · SHA-256 '+r.beforeSource.sha256+' / New '+r.afterSource.name+' · SHA-256 '+r.afterSource.sha256;
   for(const [i,target] of r.targets.entries()){const v=target.review,t=pair[i],section=el('section');section.dataset.reviewTarget=String(i);
    section.append(el('h4',describe(t)),el('p',v.status==='no-op'?'No changes.':v.status==='provenance-only'?'Values unchanged; source, coverage or declarations changed.':v.summary.valueChanges+' values changed.'),el('p',v.summary.coverageChanges+' coverage/record changes; '+v.summary.missingObserved+' previously observed pairs now missing.'),el('p','Title stays “'+v.oldTitle+'”. Subtitle: '+v.oldSubtitle+' → '+v.newSubtitle+'. Source note: '+v.oldSourceNote+' → '+v.newSourceNote+'.'));
    table(section,['Category','Series','Before','After','Before coverage','After coverage'],v.diff.map(d=>[d.category,d.series,d.before.value,d.after.value,label(d.before.status),label(d.after.status)]));
    const detail=el('details'),raw=el('details');detail.append(el('summary','All cell coverage and record ordinals'));raw.append(el('summary','New selected raw source records'));
    table(detail,['Category','Series','Before numeric','New numeric','Before blank','New blank','Before zero','New zero','Old record ordinals','New record ordinals'],v.diff.map(d=>[d.category,d.series,d.before.numeric,d.after.numeric,d.before.blank,d.after.blank,d.before.zero,d.after.zero,d.before.recordOrdinals.join(', '),d.after.recordOrdinals.join(', ')]));
    table(raw,['Decoded record ordinal','Category','Series','Raw metric'],v.rawEvidence.map(e=>[e.record,e.category,e.series,e.rawMetric===''?'(blank)':e.rawMetric]));section.append(detail,raw);
    const clearLabel=el('label'),approveLabel=el('label'),clear=el('input'),approve=el('input');clear.type=approve.type='checkbox';clear.dataset.clearAck=String(i);approve.dataset.approveTarget=String(i);clearLabel.className=approveLabel.className='batchAck';clearLabel.hidden=!v.summary.missingObserved;
    clearLabel.append(clear,el('span','Explicitly approve clearing these previously observed values to blank.'));approveLabel.append(approve,el('span','Approve every reviewed change for this chart.'));section.append(clearLabel,approveLabel);
    approve.disabled=r.status==='no-op';clear.disabled=r.status==='no-op';approve.addEventListener('change',sync);clear.addEventListener('change',sync);approvals.push({approve,clear});container.append(section)
   }
   controls.approve.disabled=r.status==='no-op';preview.hidden=false;
  }
  reviewButton.onclick=async()=>{
   if(reviewButton.disabled)return;const selected=pair,plan=form(),id=++token,f=chosen,c=catalog;busy=true;clearReview();sync();status.textContent='Reviewing both exact charts and all source rows…';
   try{const r=await core.preview(selected,f,c,plan);if(id!==token||pair!==selected||!current()||!same(form(),plan))throw Error('Source, declaration or deck changed. Review again.');
    reviewed=r;plans=plan;render(r);status.textContent=r.status==='no-op'?'Nothing changed. Close the review.':'Review both changes before approving.'}
   catch(e){if(id===token)status.textContent=e.message}
   finally{if(id===token){busy=false;sync()}}
  };
  apply.onclick=async()=>{
   if(busy||!eligible()){sync();return}const id=token,r=reviewed,p=plans,t=pair,f=chosen,c=catalog;busy=true;sync();
   const approved=(inside=false)=>id===token&&reviewed===r&&plans===p&&pair===t&&eligible(inside);
   const opts={approved:true,targetApprovals:approvals.map((a,i)=>({index:t[i].index,approved:a.approve.checked,clearApproved:a.clear.checked})),current:approved};
   try{const d=await core.confirm(t,f,c,p,r,opts);if(!approved())throw Error('Source, approvals or deck changed. Review again.');session.installing=true;owner.apply(scope,t,f,c,p,d,approved);applied=true;dialog.close();owner.notice('Both grouped charts refreshed. Undo grouped refresh restores the complete previous deck before further edits.')}
   catch(e){if(id===token&&dialog.open){clearReview();status.textContent=e.message+' Review both charts again.'}}
   finally{session.installing=false;if(id===token){busy=false;sync()}}
  };
  get('[data-close]').onclick=get('[data-cancel]').onclick=()=>dialog.close();dialog.onclose=()=>{token++;fileToken++;busy=loading=false;clearReview();dialog.remove();if(live===session)live=null;syncButton();if(applied)owner.focusUndo()};dialog.showModal();controls.sibling.focus();sync()
 }
 button.addEventListener('click',open);syncButton();return Object.freeze({sync:syncButton})
}
root.ChartformLongDataPivotBatchUI=Object.freeze({mount});
})(globalThis);
