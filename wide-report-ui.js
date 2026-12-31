// Local two-metric report mapping and review, with physically separate
// per-metric and whole approvals; actual target owner performs the commit.
(function(root){
'use strict';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),names={bar:'Column',horizontal:'Horizontal bar',line:'Line'};
const fail=m=>{throw Error(m)};
function mount(owner){
 function el(tag,value){const node=document.createElement(tag);node.textContent=String(value);return node}
 function metricFields(slot){return '<fieldset class="wide-report-metric"><legend>Chart '+slot+'</legend><label>Metric column<select data-field="metric'+slot+'"></select></label><label>Measure / title<input data-field="measure'+slot+'" maxlength="100"></label><label>Unit<input data-field="unit'+slot+'" maxlength="24" placeholder="USD or count"></label><label>Stored scale<select data-field="scale'+slot+'"><option value="1">Units</option><option value="1000">Thousands</option><option value="1000000">Millions</option><option value="1000000000">Billions</option></select></label><label>Chart type<select data-field="type'+slot+'"><option value="bar">Column</option><option value="horizontal">Horizontal bar</option><option value="line">Line</option></select></label><label data-cadence="'+slot+'" hidden>Calendar cadence<select data-field="cadence'+slot+'"><option value="">Choose</option><option value="year">Year (YYYY)</option><option value="quarter">Quarter (YYYYQn or YYYY-Qn)</option><option value="month">Month (YYYY-MM)</option></select></label><label class="wide-check"><input type="checkbox" data-field="confirm'+slot+'">Confirm this metric, unit, scale and type.</label></fieldset>'}
 function open(){
  if(document.querySelector('#wideReportDialog'))return;
  let target;try{target=owner.capture()}catch(e){owner.notice(e.message);return}
  const dialog=document.createElement('dialog');dialog.id='wideReportDialog';dialog.className='known-wb-dialog wide-report-dialog';dialog.setAttribute('aria-labelledby','wideReportTitle');
  dialog.innerHTML='<header class="comparison-header"><h2 id="wideReportTitle">Two charts from CSV</h2><button type="button" data-close>Close</button></header><div class="wide-report-body"><p>Choose a category and two distinct metrics. Add two editable chart slides after the current slide, without grouping, sorting or changing the source.</p><label>Local CSV<input type="file" accept=".csv,text/csv" data-field="file"></label><p data-status role="status">Choose a local CSV file.</p><fieldset data-choices hidden><legend>Map the complete wide table</legend><div class="wide-report-fields"><label>Category column<select data-field="category"></select></label><label>Source snapshot<input data-field="snapshot" maxlength="120" placeholder="Monthly operations report"></label><label>Reporting period<input data-field="period" maxlength="120" placeholder="FY2026"></label></div><div class="wide-report-columns">'+metricFields(1)+metricFields(2)+'</div><label class="wide-check"><input type="checkbox" data-field="common">Confirm the complete current table and common snapshot and period.</label><button type="button" data-review disabled>Review both charts</button></fieldset><section data-review-section hidden aria-label="Reviewed chart slides"><h3>Review the two new slides</h3><p data-source></p><div data-cards class="wide-report-columns"></div><label class="wide-check"><input type="checkbox" data-field="approve1" disabled>Approve chart 1 and its reviewed source values.</label><label class="wide-check"><input type="checkbox" data-field="approve2" disabled>Approve chart 2 and its reviewed source values.</label><label class="wide-check"><input type="checkbox" data-field="approveWhole" disabled>Approve adding both editable slides to the local deck in this order.</label><p>These are local snapshots, not links to the source file. No automatic refresh or numeric format conversion.</p></section></div><footer class="data-actions"><button type="button" data-cancel>Cancel</button><button type="button" class="primary" data-create disabled>Add two report slides</button></footer>';
  document.body.append(dialog);
  const get=s=>dialog.querySelector(s),fields=Object.fromEntries([...dialog.querySelectorAll('[data-field]')].map(e=>[e.dataset.field,e])),status=get('[data-status]'),reviewBtn=get('[data-review]'),create=get('[data-create]'),cards=get('[data-cards]'),section=get('[data-review-section]'),choices=get('[data-choices]');
  let epoch=0,busy=false,file=null,catalog=null,review=null,plan=null,added=false;
  const attached=e=>e.isConnected&&dialog.contains(e),intact=()=>dialog.open&&Object.values(fields).every(attached)&&attached(reviewBtn)&&attached(create);
  const chosen=()=>intact()&&file&&fields.file.files[0]===file;
  function mapping(){
   if(!chosen()||!catalog)return null;
   const indexes=[fields.category,fields.metric1,fields.metric2].map(e=>/^\d+$/.test(e.value)?Number(e.value):-1);
   if(new Set(indexes).size!==3||indexes.some(i=>i<0||i>=catalog.headers.length)||!fields.common.checked||!fields.snapshot.value||!fields.period.value)return null;
   const metrics=[1,2].map((slot,i)=>({index:indexes[i+1],header:catalog.headers[indexes[i+1]],chartType:fields['type'+slot].value,measure:fields['measure'+slot].value,unit:fields['unit'+slot].value,scale:Number(fields['scale'+slot].value),cadence:fields['type'+slot].value==='line'?fields['cadence'+slot].value:null,confirmed:fields['confirm'+slot].checked}));
   if(metrics.some(m=>!m.measure||!m.unit||!m.confirmed||m.chartType==='line'&&!m.cadence))return null;
   return {category:{index:indexes[0],header:catalog.headers[indexes[0]]},metrics,snapshot:fields.snapshot.value,period:fields.period.value,confirmed:fields.common.checked}
  }
  const selectionCurrent=()=>chosen()&&review&&plan&&same(mapping(),plan)&&fields.approve1.checked&&fields.approve2.checked&&fields.approveWhole.checked;
  function sync(){
   let current=false,ready=false;try{current=chosen()&&owner.isCurrent(target);ready=current&&selectionCurrent()}catch{}
   reviewBtn.disabled=busy||!current||!mapping();create.disabled=busy||!ready;
  }
  function clearReview(){
   review=plan=null;cards.replaceChildren();get('[data-source]').textContent='';section.hidden=true;
   for(const name of ['approve1','approve2','approveWhole']){fields[name].checked=false;fields[name].disabled=true}
  }
  function cadenceFields(){for(const slot of [1,2])get('[data-cadence="'+slot+'"]').hidden=fields['type'+slot].value!=='line'}
  function changed(){epoch++;busy=false;clearReview();cadenceFields();status.textContent='Review the exact selected columns and declarations.';sync()}
  fields.file.onchange=async()=>{
   const id=++epoch,f=fields.file.files[0];busy=true;file=catalog=null;choices.hidden=true;clearReview();sync();status.textContent='Checking exact local CSV…';
   try{const c=await root.ChartformWideReport.inspect(f);if(id!==epoch||!intact()||fields.file.files[0]!==f)return;if(!owner.isCurrent(target))fail('The local deck changed. Close and reopen the report.');
    file=f;catalog=c;for(const s of [fields.category,fields.metric1,fields.metric2]){const prompt=el('option','Choose column');prompt.value='';s.replaceChildren(prompt);c.headers.forEach((header,i)=>{const o=el('option',header+' · column '+(i+1));o.value=String(i);s.append(o)})}
    for(const name of ['common','confirm1','confirm2'])fields[name].checked=false;
    choices.hidden=false;status.textContent=c.rowCount+' decoded records · '+c.headers.length+' physical columns.';
   }catch(e){if(id===epoch)status.textContent=e.message}finally{if(id===epoch){busy=false;sync()}}
  };
  for(const [name,control] of Object.entries(fields))if(name!=='file'&&!name.startsWith('approve')){control.addEventListener('input',changed);control.addEventListener('change',changed)}
  for(const name of ['approve1','approve2','approveWhole'])fields[name].addEventListener('change',sync);
  function render(r,markup){
   get('[data-source]').textContent=r.source.name+' · SHA-256 '+r.source.sha256+' · '+r.source.rowCount+' decoded records. Record ordinals count the header as 1, not text lines.';
   const fragment=document.createDocumentFragment();
   for(const [i,slide] of r.slides.entries()){
    const card=document.createElement('article');card.className='wide-report-card';card.dataset.slot=String(i+1);
    card.append(el('h4','Chart '+slide.slot+' · '+slide.mapping.metric.header+' · '+names[slide.chartType]));
    const image=document.createElement('div');image.className='wide-report-preview';image.innerHTML=markup[i];card.append(image);
    card.append(el('p',slide.mapping.metric.unit+' × '+slide.mapping.metric.scale+' stored units · '+slide.mapping.period+' · '+slide.coverage.observed+' observed / '+slide.coverage.missing+' blank / '+slide.coverage.zero+' zero.'));
    card.append(el('small','Category column '+slide.mapping.category.columnOrdinal+' · metric column '+slide.mapping.metric.columnOrdinal+' · decoded records 2–'+(slide.rows.length+1)+'.'));
    const details=document.createElement('details');details.append(el('summary','Selected raw values and record ordinals'));
    const table=document.createElement('table'),wrap=document.createElement('div');wrap.className='wide-report-table';wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','Selected metric evidence');const thead=document.createElement('thead'),tr=document.createElement('tr');for(const title of ['Decoded record','Category','Raw value']){const th=el('th',title);th.scope='col';tr.append(th)}thead.append(tr);table.append(thead);const body=document.createElement('tbody');
    for(const e of slide.evidence){const row=document.createElement('tr');for(const value of [e.recordOrdinal,e.category,e.raw===''?'(blank)':e.raw])row.append(el('td',value));body.append(row)}table.append(body);wrap.append(table);details.append(wrap);card.append(details);fragment.append(card);
   }
   cards.replaceChildren(fragment);section.hidden=false;for(const name of ['approve1','approve2','approveWhole'])fields[name].disabled=false;
  }
  reviewBtn.onclick=async()=>{
   if(reviewBtn.disabled)return;const m=mapping(),id=++epoch,f=file,c=catalog;busy=true;clearReview();sync();status.textContent='Checking every selected value…';
   try{const r=await root.ChartformWideReport.preview(f,c,m);if(id!==epoch||!chosen()||file!==f||catalog!==c||!owner.isCurrent(target)||!same(mapping(),m))fail('Current source, plan or deck changed.');const markup=owner.preview(target,r);if(id!==epoch||!chosen()||!owner.isCurrent(target)||!same(mapping(),m))fail('Current preview changed.');review=r;plan=m;render(r,markup);status.textContent='Review each metric and approve both slides.'}
   catch(e){if(id===epoch&&dialog.open){clearReview();status.textContent=e.message}}finally{if(id===epoch){busy=false;sync()}}
  };
  create.onclick=async()=>{
   if(busy||!selectionCurrent()||!owner.isCurrent(target)){sync();return;}
   const id=epoch,r=review,m=plan,f=file,c=catalog,approvals=r.slides.map(s=>({slot:s.slot,metricIndex:s.mapping.metric.index,approved:true}));
   // During pure confirmation the opaque owner scope is consumed; this
   // callback checks actual live controls, while the owner checks the target.
   const current=()=>id===epoch&&review===r&&plan===m&&file===f&&catalog===c&&selectionCurrent();
   busy=true;sync();status.textContent='Verifying the source and both approvals again…';
   try{if(!current())fail('Current report changed.');await owner.apply(target,f,c,m,r,approvals,current);added=true;dialog.close();owner.notice('Added two editable report slides. Undo two report slides restores the previous deck before further edits.')}
   catch(e){if(id===epoch&&dialog.open){clearReview();status.textContent=e.message+' Review again before retrying.'}}
   finally{if(id===epoch){busy=false;sync()}}
  };
  get('[data-close]').onclick=get('[data-cancel]').onclick=()=>dialog.close();
  dialog.onclose=()=>{epoch++;busy=false;clearReview();dialog.remove();if(added)owner.focusUndo()};
  dialog.showModal();fields.file.focus();sync();
 }
 document.getElementById('openWideReport').addEventListener('click',open);
 return Object.freeze({open});
}
root.ChartformWideReportUI=Object.freeze({mount});
})(globalThis);
