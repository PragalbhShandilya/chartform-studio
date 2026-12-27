// Browser-only action on explicitly selected local dataset rows. No fetch or AI
// calls. The app's existing dataset worker provides complete paged observations.
(()=>{
 const byId=id=>document.getElementById(id);
 const button=byId('openSourceRefresh'),dialog=byId('sourceRefreshDialog');
 if(!button||!dialog)return;
 const select=byId('refreshSourceTable'),key=byId('refreshSourceKey'),bind=byId('refreshMetricMappings');
 const status=byId('refreshStatus'),preview=byId('refreshPreview'),apply=byId('applySourceRefresh'),review=byId('previewSourceRefresh'),consent=byId('refreshConfirm');
 let tables=[],openedChart=null,refreshTable=null,panelId=null,plan=null,sourceRef=null,generation=0;
 function setStatus(text){status.textContent=text}
 function invalidate(){
  generation++;plan=null;sourceRef=null;preview.hidden=true;preview.replaceChildren();consent.checked=false;consent.disabled=true;apply.disabled=true;
 }
 function options(control,items,empty){
  control.replaceChildren(new Option(empty,''));
  for(const [name,value] of items)control.add(new Option(name,value));
 }
 function table(){return select.value===''?null:tables[Number(select.value)]}
 function available(ref){
  const t=datasetChartTables().find(item=>!item.pending&&item.path===ref.path&&item.index===ref.index&&item.fingerprint===ref.fingerprint);
  return t&&t.count===ref.count&&JSON.stringify(t.columns)===JSON.stringify(ref.columns);
 }
 const text=value=>value===null?'Blank':String(value);
 function makeElement(tag,textContent,attrs={}){
  const node=document.createElement(tag);if(textContent!==undefined)node.textContent=textContent;
  for(const [attr,val] of Object.entries(attrs))node.setAttribute(attr,val);
  return node;
 }
 function mappingControls(){
  bind.replaceChildren();invalidate();
  const source=table();
  options(key,source?source.columns.map((name,i)=>[name,String(i)]):[],'Choose source key');
  if(!source||!openedChart)return;
  for(const [index,name] of refreshTable.headers.entries()){
   if(!index)continue;
   const row=makeElement('fieldset',undefined,{'data-refresh-metric':String(index)});
   row.append(makeElement('legend',name));
   const labels=[['Source metric','select','metric'],['Chart unit','input','chartUnit'],['Source unit','input','sourceUnit'],['Chart period','input','chartPeriod'],['Source period','input','sourcePeriod']];
   for(const [labelText,tag,field] of labels){
    const label=makeElement('label',labelText),input=makeElement(tag,undefined,{'data-refresh-field':field,'aria-label':name+' '+labelText.toLowerCase()});
    if(tag==='select')options(input,source.columns.map((name,i)=>[name,String(i)]),'Do not refresh');
    else{input.type='text';input.maxLength=100;input.placeholder='Not specified';}
    label.append(input);row.append(label);
   }
   bind.append(row);
  }
 }
 function panel(){return panelId?state.infographic?.blocks.find(b=>b.id===panelId):null;}
 function open(id=null){
  invalidate();openedChart=state;panelId=typeof id==='string'?id:null;const selected=panel();refreshTable=selected?.localTable||state;
  if(panelId&&(!SourceRefresh.canRefreshPanel(selected)||selected.locked)){notice('Choose an unlocked independent category chart panel.');return;}
  if(panelId&&hasFormulaDrafts()){notice('Apply or discard the existing formula draft first.');return;}
  if(hasWorkingDataDraft()){notice('Apply or discard spreadsheet edits before refreshing chart data.');return;}
  tables=datasetChartTables().filter(item=>!item.pending);
  options(select,tables.map((t,i)=>[t.name+' · '+t.count+' rows',String(i)]),'Choose a loaded CSV or Excel table');
  byId('refreshChartKey').textContent=refreshTable.headers[0];
  byId('sourceRefreshTitle').textContent=panelId?'Refresh panel data':'Refresh chart data';
  byId('refreshPanelScope').hidden=!panelId;
  byId('refreshMissing').value='reject';byId('refreshAdded').value='reject';
  mappingControls();review.disabled=!tables.length;
  setStatus(tables.length?'Choose a source table, then map its key and metrics.':'Add a CSV or Excel file in Datasets first, then return here.');
  dialog.showModal();
 }
 button.addEventListener('click',()=>open());
 const panelButton=byId('openPanelSourceRefresh');if(panelButton)panelButton.addEventListener('click',()=>open(byId('infoBlockSelect').value));
 byId('closeSourceRefresh').addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',()=>{invalidate();openedChart=null;refreshTable=null;panelId=null;tables=[];bind.replaceChildren();});
 select.addEventListener('change',()=>{mappingControls();setStatus('Map source fields.');});
 for(const control of [key,bind,byId('refreshMissing'),byId('refreshAdded')])control.addEventListener('input',()=>{invalidate();setStatus('Preview the updated mapping.');});
 consent.addEventListener('change',()=>{apply.disabled=!plan?.changed||!consent.checked});
 function selectedIndex(control){
  if(control.value==='')return null;
  const i=Number(control.value);return Number.isInteger(i)&&i>=0?i:null;
 }
 function metricValue(raw,row,name){
  if(raw===null||raw===undefined||typeof raw==='string'&&!raw.trim())return null;
  const token=typeof raw==='number'?raw:String(raw).trim();
  if(typeof raw!=='number'&&!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(token))throw Error('Row '+row+' / '+name+': use numbers or blanks, without currency or percent symbols.');
  const number=Number(token);
  if(!Number.isFinite(number)||Math.abs(number)>1e100)throw Error('Row '+row+' / '+name+': outside the supported numeric range.');
  return number;
 }
 function showPlan(result){
  const {summary,diff,warnings}=result;
  preview.append(makeElement('p',summary.matched+' matched · '+summary.changedCells+' existing cells changed · '+summary.absent+' missing · '+summary.appended+' added · '+summary.ignored+' ignored'));
  for(const warning of warnings)preview.append(makeElement('p',warning,{class:'status'}));
  const scroller=makeElement('div',undefined,{class:'summary-scroll',tabindex:'0','aria-label':'Before and after changes'});
  const grid=makeElement('table',undefined,{'aria-label':'Refresh changes'}),head=makeElement('thead'),body=makeElement('tbody'),line=makeElement('tr');
  for(const heading of ['Key','Status','Metric','Before','After'])line.append(makeElement('th',heading,{scope:'col'}));
  head.append(line);
  for(const item of diff)for(const cell of item.cells.length?item.cells:[null]){
   const row=makeElement('tr');
   for(const val of [item.key,item.status.replaceAll('-',' '),cell?.metric??'—',cell?text(cell.before):'—',cell?text(cell.after):'—'])row.append(makeElement('td',val));
   body.append(row);
  }
  grid.append(head,body);scroller.append(grid);preview.append(scroller);
  if(!diff.length)preview.append(makeElement('p','No changes to existing values.'));
  preview.hidden=false;consent.disabled=!result.changed;apply.disabled=true;
 }
 review.addEventListener('click',async()=>{
  invalidate();const version=generation;
  try{
   if(state!==openedChart||hasWorkingDataDraft())throw Error('Chart changed. Close and reopen refresh.');
   const source=select.value===''?null:table();if(!source||!available(source))throw Error('Choose an available local source table.');
   if(source.count>500)throw Error('This refresh supports source tables up to 500 rows. Filter or prepare a smaller table first.');
   const keyIndex=selectedIndex(key);if(keyIndex===null)throw Error('Select a source key.');
   const mappings=[],columnMeta=Object.create(null),indices=new Set();
   for(const fieldset of bind.querySelectorAll('fieldset')){
    const get=field=>fieldset.querySelector('[data-refresh-field="'+field+'"]'),input=selectedIndex(get('metric'));
    if(input===null)continue;
    if(input===keyIndex||indices.has(input))throw Error('Each source metric must use a unique non-key column.');
    indices.add(input);
    const chart=refreshTable.headers[Number(fieldset.dataset.refreshMetric)],name=source.columns[input],unit=get('chartUnit').value.trim()||null,period=get('chartPeriod').value.trim()||null;
    mappings.push({chart,source:name,unit,period});
    columnMeta[name]={unit:get('sourceUnit').value.trim()||null,period:get('sourcePeriod').value.trim()||null};
   }
   if(!mappings.length)throw Error('Map at least one metric.');
   const missing=byId('refreshMissing').value,added=byId('refreshAdded').value;
   review.disabled=true;setStatus('Reading selected local table…');
   const rows=[];
   for(let start=0;start<source.count;start+=200){
    const page=await datasetRequest('view',{path:source.path,request:{table:source.index,start}});
    if(version!==generation||!dialog.open)return;
    if(state!==openedChart||!available(source)||page.total!==source.count||JSON.stringify(page.columns)!==JSON.stringify(source.columns))throw Error('Chart or source changed while reading. Preview again.');
    if(page.rows.length!==Math.min(200,source.count-start))throw Error('Could not read every selected source row.');
    for(const [offset,raw] of page.rows.entries()){
     const row=source.columns.map((name,i)=>i===keyIndex?(typeof raw[i]==='number'?String(raw[i]):raw[i]??''):indices.has(i)?metricValue(raw[i],start+offset+1,name):null);
     rows.push(row);
    }
   }
   const incoming={headers:source.columns,rows,columnMeta},options={chartKey:refreshTable.headers[0],sourceKey:source.columns[keyIndex],metrics:mappings,missing,added};
   if(panelId&&byId('infoBlockSelect').value!==panelId)throw Error('Selected panel changed. Reopen refresh.');
   plan=panelId?SourceRefresh.previewPanel(openedChart,panelId,incoming,options):SourceRefresh.preview(openedChart,incoming,options);
   sourceRef=source;
   showPlan(plan);setStatus(plan.changed?'Review every change and confirm before applying.':'Nothing needs updating.');
  }catch(error){if(version===generation)setStatus(error.message);}
  finally{if(dialog.open)review.disabled=!tables.length;}
 });
 apply.addEventListener('click',()=>{
  try{
   if(!consent.checked||!plan?.changed||!sourceRef||!available(sourceRef)||state!==openedChart||hasWorkingDataDraft())throw Error('Chart, source or pending edits changed. Reopen refresh and preview again.');
   const before=state;
   if(panelId){if(byId('infoBlockSelect').value!==panelId||hasFormulaDrafts())throw Error('Selected panel or draft changed. Reopen refresh.');changeInfoBlock(panelId,SourceRefresh.applyPanel(state,plan));}
   else update(SourceRefresh.apply(state,plan));
   if(state===before)throw Error('Chart update was blocked. Unlock editing and preview again.');
   const message=panelId?'Panel data refreshed. Shared data is unchanged.':'Chart data refreshed. Undo restores the previous values and styles.';dialog.close();notice(message);
  }catch(error){invalidate();setStatus(error.message);}
 });
 // Preview detachment separately; no source table is loaded or modified.
 const detachButton=byId('detachSharedPanel');
 if(detachButton){
  const modal=document.createElement('dialog');modal.id='detachPanelDialog';modal.setAttribute('aria-labelledby','detachPanelHeading');
  modal.innerHTML='<h2 id="detachPanelHeading">Detach this chart?</h2><p id="detachPanelStatus" role="status"></p><ul id="detachPanelDetails"></ul><label class="refresh-confirm"><input id="confirmDetachPanel" type="checkbox">Create an independent copy. Future shared-sheet edits will not update this chart.</label><div class="data-actions"><button id="applyDetachPanel" type="button" class="primary" disabled>Detach panel</button><button id="cancelDetachPanel" type="button">Cancel</button></div>';
  document.body.append(modal);
  const message=byId('detachPanelStatus'),details=byId('detachPanelDetails'),confirm=byId('confirmDetachPanel'),save=byId('applyDetachPanel');
  let detachPlan=null,detachBefore=null;
  detachButton.addEventListener('click',()=>{
   detachPlan=null;detachBefore=state;details.replaceChildren();confirm.checked=false;confirm.disabled=true;save.disabled=true;
   try{
    if(hasWorkingDataDraft()||hasFormulaDrafts())throw Error('Apply or discard pending chart edits first.');
    detachPlan=SourceRefresh.previewDetach(state,byId('infoBlockSelect').value,project=>svg(-1,project,false,null,true));
    message.textContent='The current slide renders identically after detachment.';
    details.append(makeElement('li',detachPlan.rows+' categories · '+detachPlan.headers.slice(1).join(', ')));
    for(const warning of detachPlan.warnings)details.append(makeElement('li',warning));
    confirm.disabled=false;
   }catch(error){message.textContent=error.message;}
   modal.showModal();
  });
  confirm.addEventListener('change',()=>save.disabled=!confirm.checked||!detachPlan);
  byId('cancelDetachPanel').addEventListener('click',()=>modal.close());
  save.addEventListener('click',()=>{
   try{
    if(!detachPlan||!confirm.checked||state!==detachBefore||byId('infoBlockSelect').value!==detachPlan.blockId||hasWorkingDataDraft()||hasFormulaDrafts())throw Error('Slide or selection changed. Preview detachment again.');
    const patch=SourceRefresh.applyDetach(state,detachPlan),before=state;
    changeInfoBlock(detachPlan.blockId,patch);
    if(state===before)throw Error('Panel is locked. Unlock it and preview again.');
    modal.close();notice('Panel detached. Future shared data edits will not change this chart.');
   }catch(error){message.textContent=error.message;save.disabled=true;}
  });
  modal.addEventListener('close',()=>{detachPlan=null;detachBefore=null;confirm.checked=false;save.disabled=true;});
 }
})();
