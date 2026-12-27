// Optional metadata editor scoped to the selected metric card. Draft
// declarations never enter the chart until the author confirms and applies.
(()=>{
 const $=id=>document.getElementById(id);
 const fields=$('infoFormulaFields');if(!fields)return;
 const trigger=document.createElement('button');trigger.id='infoEditFormulaUnits';trigger.type='button';trigger.textContent='Units and periods';trigger.setAttribute('aria-haspopup','dialog');
 $('infoApplyFormula').parentElement.before(trigger);
 const dialog=document.createElement('dialog');dialog.id='formulaUnitsDialog';dialog.setAttribute('aria-labelledby','formulaUnitsTitle');
 dialog.innerHTML='<div class="formula-units-header"><h2 id="formulaUnitsTitle">Formula units and periods</h2><button type="button" id="closeFormulaUnits">Close</button></div><p>Declare the unit and reporting period for each referenced column. No conversion is performed. Leave a field blank only if it is intentionally dimensionless or period-independent.</p><div id="formulaUnitRows"></div><p id="formulaUnitsStatus" role="status" aria-live="polite"></p><label class="formula-units-confirm"><input type="checkbox" id="confirmFormulaUnits">I confirm the declarations (including intentional blanks).</label><div class="data-actions"><button type="button" id="saveFormulaUnits" class="primary" disabled>Apply formula with validation</button><button type="button" id="removeFormulaUnits">Use without validation</button></div>';
 document.body.append(dialog);
 let snapshot=null;
 const status=$('formulaUnitsStatus'),rows=$('formulaUnitRows'),confirm=$('confirmFormulaUnits'),save=$('saveFormulaUnits'),remove=$('removeFormulaUnits');
 function block(){return state.infographic?.blocks.find(item=>item.id===$('infoBlockSelect').value)}
 function source(item){return item?.localTable?{...state,...item.localTable}:state}
 function declarations(){
  return Array.from(rows.querySelectorAll('fieldset')).map(row=>({column:row.dataset.column,unit:row.querySelector('[data-unit]').value.trim(),period:row.querySelector('[data-period]').value.trim()}));
 }
 function describe(result,percent){
  if(result.error)return result.error;
  if(result.value===null)return result.base===0?'Unavailable · zero denominator.':'Unavailable · no valid result, zero denominator or out-of-range value.';
  const unit=result.dimensions?.unit?.map(item=>item.name+(item.power===1?'':'^'+item.power)).join(' × ')||'dimensionless';
  const coverage=result.used<result.total?' · '+result.used+' of '+result.total+' rows complete':'';
  return 'Preview: '+InfographicStudio.number(result.value)+(percent?'%':'')+' · '+unit+(result.dimensions?.period?' · '+result.dimensions.period:'')+coverage;
 }
 function currentResult(typed){
  if(!snapshot)return {error:'Open the formula editor first.'};
  const {item,formula,completeRows,percent}=snapshot;
  if(state!==snapshot.project||block()?.id!==item.id)return {error:'Chart or selection changed. Close and reopen the editor.'};
  return MetricFormulas.evaluate(formula,source(item),{completeRows,...(typed?{formulaUnits:declarations(),percent}:{})});
 }
 function preview(){
  const result=currentResult(true);status.textContent=describe(result,snapshot?.percent);
  save.disabled=!!result.error||!confirm.checked;
  remove.disabled=!snapshot||!Object.hasOwn(snapshot.item,'formulaUnits')||!confirm.checked;
  return result;
 }
 function open(){
  const item=block();if(!item||item.kind!=='metric'||item.operation!=='formula')return;
  const formula=$('infoFormula').value;
  snapshot={project:state,item,formula,completeRows:$('infoCompleteRows').checked,format:$('infoMetricFormat').value,percent:$('infoMetricFormat').value==='percent'};
  rows.replaceChildren();confirm.checked=false;
  const previous=Array.isArray(item.formulaUnits)?item.formulaUnits:[];
  try{
   const plan=MetricFormulas.compile(formula,source(item).headers);
   for(const ref of plan.references){
    const fieldset=document.createElement('fieldset'),legend=document.createElement('legend');fieldset.dataset.column=ref.name;legend.textContent=ref.name;fieldset.append(legend);
    const declared=previous.find(d=>d?.column===ref.name);
    for(const [field,label] of [['unit','Unit'],['period','Period']]){
     const element=document.createElement('label'),input=document.createElement('input');element.textContent=label;input.type='text';input.maxLength=100;input.placeholder=field==='unit'?'Dimensionless':'Period-independent';input.value=typeof declared?.[field]==='string'?declared[field]:'';input.setAttribute('data-'+field,'');input.setAttribute('aria-label',ref.name+' '+label.toLowerCase());element.append(input);fieldset.append(element);
    }
    rows.append(fieldset);
   }
  }catch(error){status.textContent=error.message;}
  preview();dialog.showModal();
 }
 function commit(typed){
  if(!confirm.checked||!snapshot)return;
  const result=currentResult(typed);
  if(result.error){status.textContent=result.error;return;}
  const {item,formula,completeRows,format}=snapshot,before=state,hasDraft=formulaDrafts.has(item.id),draft=formulaDrafts.get(item.id);
  formulaDrafts.delete(item.id);
  changeInfoBlock(item.id,{formula,operation:'formula',completeRows,metricFormat:format,formulaUnits:typed?declarations():undefined});
  if(state===before){if(hasDraft)formulaDrafts.set(item.id,draft);status.textContent='Edit was blocked. Unlock the card and try again.';return;}
  dialog.close();persistStudioRecovery();
 }
 trigger.addEventListener('click',open);
 $('closeFormulaUnits').addEventListener('click',()=>dialog.close());
 rows.addEventListener('input',()=>{confirm.checked=false;preview()});
 confirm.addEventListener('change',preview);
 save.addEventListener('click',()=>commit(true));remove.addEventListener('click',()=>commit(false));
 dialog.addEventListener('close',()=>{snapshot=null;rows.replaceChildren();confirm.checked=false;save.disabled=true;});
})();
