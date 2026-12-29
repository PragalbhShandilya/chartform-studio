// Local original-PPTX revision route; isolated from the existing manual,
// notes and single-chart source/recipe workflows. No provider or storage.
(() => {
 'use strict';
 function openTab(){const url=new URL(location.href);url.search='';url.searchParams.set('revise','xlsx-batch');url.hash='studio';window.open(url.href,'_blank','noopener,noreferrer')}
 let zipPromise;
 function localZip(){
  if(window.JSZip)return Promise.resolve(window.JSZip);
  if(!zipPromise)zipPromise=new Promise((resolve,reject)=>{
   const src=document.querySelector('script[data-pptx-src]')?.dataset.pptxSrc;
   if(!src){reject(Error('Local PowerPoint library unavailable'));return}
   const url=new URL(src,location.href);
   if(url.origin!==location.origin){reject(Error('Local PowerPoint library unavailable'));return}
   const script=document.createElement('script');script.src=url.href;
   script.onload=()=>{script.remove();window.JSZip?resolve(window.JSZip):reject(Error('Could not initialize PowerPoint library'))};
   script.onerror=()=>{script.remove();reject(Error('Could not load PowerPoint library'))};document.head.append(script);
  }).catch(error=>{zipPromise=null;throw error});
  return zipPromise;
 }
 function dialog(){
  if(document.querySelector('#pptxXlsxBatch'))return;
  const modal=document.createElement('dialog');modal.id='pptxXlsxBatch';modal.setAttribute('aria-labelledby','pxbHeading');
  modal.innerHTML=`<style>
  #pptxXlsxBatch{box-sizing:border-box;width:min(740px,94vw);max-height:90dvh;padding:20px;color:#fafafa;background:#19191d;border:1px solid #404046;border-radius:18px;overflow:hidden;box-shadow:0 24px 70px #0008}
  #pptxXlsxBatch[open]{display:flex;flex-direction:column}#pptxXlsxBatch::backdrop{background:#0008}#pptxXlsxBatch header,#pptxXlsxBatch footer{display:flex;align-items:center;justify-content:space-between;gap:9px;flex-shrink:0}
  #pptxXlsxBatch h2{margin:0;font-size:19px}#pptxXlsxBatch h3{font-size:15px;margin:8px 0}#pptxXlsxBatch p,#pptxXlsxBatch small,#pptxXlsxBatch label,#pptxXlsxBatch legend,#pptxXlsxBatch [data-pxb-recipe-slots] li{font-size:13px;line-height:1.45;overflow-wrap:anywhere}
  #pptxXlsxBatch p,#pptxXlsxBatch small{color:#c6c3d0;margin:6px 0}#pptxXlsxBatch label{display:block;margin:7px 0;font-weight:600;min-width:0}#pptxXlsxBatch .pxbBody{overflow:auto;min-height:0;padding:4px 3px;scroll-padding-block:8px;overscroll-behavior:contain}
  #pptxXlsxBatch label :is(input:not([type=checkbox]),select){width:100%;min-width:0;max-width:100%;box-sizing:border-box;display:block;margin:4px 0 0;color:#eee;background:#111115;border:1px solid #404046;border-radius:8px;padding:8px;font:inherit}
  #pptxXlsxBatch input[type=file]{padding:5px}#pptxXlsxBatch button{min-height:36px;padding:7px 12px;color:#eee;background:#2a2a31;border:1px solid #46464e;border-radius:9px;font:inherit;font-size:13px;max-width:100%}#pptxXlsxBatch footer{justify-content:flex-end;flex-wrap:wrap;padding-top:10px;border-top:1px solid #383840}#pptxXlsxBatch button[data-pxb-download]{background:#e6deff;color:#17131d}#pptxXlsxBatch :is(button,input,select):disabled{opacity:.45}#pptxXlsxBatch :focus-visible{outline:2px solid #e6deff;outline-offset:2px}
  #pptxXlsxBatch fieldset,#pptxXlsxBatch [data-pxb-review],#pptxXlsxBatch [data-pxb-final]{min-width:0;margin:10px 0;padding:10px;background:#24242a;border:1px solid #383840;border-radius:10px}
  #pptxXlsxBatch .pxbGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 10px}#pptxXlsxBatch .pxbCheck{display:flex;gap:8px;align-items:flex-start;cursor:pointer;font-weight:400;min-height:26px}#pptxXlsxBatch .pxbCheck input{width:18px;height:18px;flex:0 0 auto;margin:1px 0}#pptxXlsxBatch .pxbCheck span{min-width:0}#pptxXlsxBatch .pxbCheck small{display:block;font-size:12px;margin:2px 0}#pptxXlsxBatch [role=status]{color:#e6deff}#pptxXlsxBatch [hidden]{display:none!important}
  #pptxXlsxBatch .pxbMode{display:flex;flex-wrap:wrap;gap:10px;margin:8px 0}#pptxXlsxBatch .pxbMode label{display:flex;align-items:center;gap:6px;margin:0;font-weight:500}#pptxXlsxBatch .pxbMode input{display:inline;width:16px;margin:0}#pptxXlsxBatch .pxbMap{position:relative;width:min(100%,320px);aspect-ratio:16/9;background:#151519;border:1px solid #50505a;margin:8px 0;border-radius:8px;overflow:hidden}#pptxXlsxBatch .pxbMap span{position:absolute;border:1px solid #78788c;border-radius:3px;background:#292933;color:#ddd;font:12px system-ui;display:grid;place-items:center;box-sizing:border-box}#pptxXlsxBatch .pxbMap .picked{background:#4e446e;border-color:#e6deff;color:white}#pptxXlsxBatch .pxbMap .held{opacity:.45}
  @media(max-width:560px){#pptxXlsxBatch{padding:12px}#pptxXlsxBatch .pxbGrid{grid-template-columns:minmax(0,1fr)}}@media(max-height:500px){#pptxXlsxBatch{padding:10px}#pptxXlsxBatch footer{padding-top:5px}}
  </style><header><h2 id="pxbHeading">Refresh multiple original PPTX slides</h2><button data-pxb-close type="button" aria-label="Close">×</button></header>
  <div class="pxbBody"><p data-pxb-intro>Update existing numeric chart values on two or three independent native chart slides from one local values-only XLSX. Both files stay on this device. Review exact changes and download one separate copy.</p>
  <label><span data-pxb-pptx-label>Original PPTX (25 MB / 30 slides)</span><input data-pxb-pptx type="file" accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"></label><p data-pxb-pptx-status role="status">Choose the original presentation.</p>
  <label>Current values-only XLSX (2 MB, up to 10 worksheets)<input data-pxb-xlsx type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label><p data-pxb-xlsx-status role="status">Choose one current workbook.</p>
  <div class="pxbMode" role="group" aria-label="Refresh scope"><label><input type="radio" name="pxbMode" data-pxb-distinct checked>One chart per slide</label><label><input type="radio" name="pxbMode" data-pxb-same>Charts on one slide</label><label><input type="radio" name="pxbMode" data-pxb-large>4–5 separate slides</label></div>
  <section data-pxb-coverage-mode hidden><label class="pxbCheck"><input type="checkbox" data-pxb-coverage><span>Include verified unchanged targets</span></label><p>Optional for manual mapping or a loaded recipe. Acknowledge each completely matched unchanged target separately. At least one real value must change. This choice is not saved in a recipe.</p></section>
  <div data-pxb-dashboard-scope hidden><label>Dashboard slide<select data-pxb-dashboard></select></label><p data-pxb-dashboard-status role="status"></p><div data-pxb-map class="pxbMap" aria-hidden="true" hidden></div><p data-pxb-map-caption hidden>Chart frame positions on the original slide. Shaded frames are selected.</p></div>
  <section data-pxb-recipe hidden><h3>Reusable report mapping</h3><p>Save the mapping labels after a fresh review. Recipes contain labels and prior declarations, which may be confidential. No source values or approvals.</p><label>Load local report recipe (.json)<input type="file" data-pxb-recipe-file accept=".json,application/json"></label><p data-pxb-recipe-status role="status"></p><ol data-pxb-recipe-slots></ol><button type="button" data-pxb-recipe-use>Use recipe column mappings</button> <button type="button" data-pxb-recipe-clear>Clear recipe</button><section data-pxb-diagnostic hidden><button type="button" data-pxb-diagnostic-check disabled>Check report compatibility</button><p>Read-only. Checks every selected current recipe slot. The recipe contains no previous values, coverage choice or approval.</p><p data-pxb-diagnostic-status role="status" aria-live="polite"></p><div data-pxb-diagnostic-results hidden></div></section></section>
  <p data-pxb-instructions>Choose a different visible chart slide and one verified series on each. Map an exact text category column and General numeric metric column, then declare matching units and periods. No new or missing categories, blanks, formulas or conversion.</p>
  <div data-pxb-targets></div><button type="button" data-pxb-add>Add third slide</button>
  <button type="button" data-pxb-preview>Preview matching values</button>
  <section data-pxb-review hidden><h3>Review proposed cells</h3><p data-pxb-review-intro>Approve each changed cell individually. Every chosen target needs a change. No partial batch can be staged.</p><div data-pxb-candidates></div><section data-pxb-unchanged-review hidden><h3>Verified unchanged targets</h3><p>Acknowledge each selected target that already matches the current source. Its chart and workbook will remain byte-identical.</p><div data-pxb-coverage-candidates></div></section><button data-pxb-stage type="button">Stage and review batch</button> <button data-pxb-recipe-save type="button" hidden>Save report mapping recipe</button></section>
  <section data-pxb-final hidden><h3>Approve the complete batch</h3><p data-pxb-final-text></p><label class="pxbCheck"><input type="checkbox" data-pxb-ack><span>I approve every listed change for one separate revised copy.</span></label></section>
  <p data-pxb-status role="status" tabindex="-1"></p></div><footer><button data-pxb-download type="button">Download revised batch</button></footer>`;
  document.body.append(modal);
  const q=s=>modal.querySelector(s),body=q('.pxbBody'),pptx=q('[data-pxb-pptx]'),xlsx=q('[data-pxb-xlsx]'),pptxStatus=q('[data-pxb-pptx-status]'),xlsxStatus=q('[data-pxb-xlsx-status]'),
   targets=q('[data-pxb-targets]'),add=q('[data-pxb-add]'),sameRadio=q('[data-pxb-same]'),distinctRadio=q('[data-pxb-distinct]'),largeRadio=q('[data-pxb-large]'),dashboard=q('[data-pxb-dashboard]'),dashboardScope=q('[data-pxb-dashboard-scope]'),dashboardStatus=q('[data-pxb-dashboard-status]'),frameMap=q('[data-pxb-map]'),preview=q('[data-pxb-preview]'),review=q('[data-pxb-review]'),candidates=q('[data-pxb-candidates]'),
   stage=q('[data-pxb-stage]'),final=q('[data-pxb-final]'),finalText=q('[data-pxb-final-text]'),ack=q('[data-pxb-ack]'),download=q('[data-pxb-download]'),status=q('[data-pxb-status]');
  let original=null,source=null,slideChoices=[],dashCandidates=[],dashChoices=[],dashCatalog=null,dashEpoch=0,dashPending=false,sheetCatalog=null,originalEpoch=0,sourceEpoch=0,epoch=0,rows=[],proposal=null,staged=null,busy=false;
  const recipeAPI=window.PptxNativeLargeReportRecipe,recipePanel=q('[data-pxb-recipe]'),recipeFile=q('[data-pxb-recipe-file]'),recipeStatus=q('[data-pxb-recipe-status]'),recipeSlots=q('[data-pxb-recipe-slots]'),recipeUse=q('[data-pxb-recipe-use]'),recipeClear=q('[data-pxb-recipe-clear]'),recipeSave=q('[data-pxb-recipe-save]');
  const coverageAvailable=!!window.PptxNativeLargeXlsxBatch?.withUnchanged;
  const coveragePanel=q('[data-pxb-coverage-mode]'),coverage=q('[data-pxb-coverage]'),unchangedReview=q('[data-pxb-unchanged-review]'),coverageCandidates=q('[data-pxb-coverage-candidates]');
  let recipe=null,recipeApplied=null,recipePending=false;
  const reportDiagnosticPanel=q('[data-pxb-diagnostic]'),reportDiagnosticCheck=q('[data-pxb-diagnostic-check]'),reportDiagnosticStatus=q('[data-pxb-diagnostic-status]'),reportDiagnosticResults=q('[data-pxb-diagnostic-results]');
  let reportDiagnosticEpoch=0,reportDiagnosticBusy=false;
  function resetReportDiagnostic(){reportDiagnosticEpoch++;reportDiagnosticBusy=false;reportDiagnosticPanel.removeAttribute('aria-busy');reportDiagnosticStatus.textContent='';reportDiagnosticResults.replaceChildren();reportDiagnosticResults.hidden=true}
  function reportDiagnosticAvailable(){return !!window.PptxReportRecipeCompatibility?.inspect&&recipeReady()&&!recipePending}
  function reportDiagnosticButtons(){const active=reportDiagnosticAvailable();if(!active&&(reportDiagnosticBusy||!reportDiagnosticResults.hidden||reportDiagnosticStatus.textContent))resetReportDiagnostic();reportDiagnosticPanel.hidden=!active;reportDiagnosticCheck.disabled=!active||busy||reportDiagnosticBusy}
  const reportDiagnosticMessages={
   'slot-slide-title-mismatch':'Selected current slide title differs from this saved slot. Do not guess a rename.',
   'visible-title-ambiguous-or-mismatched':'Visible slide title is missing, ambiguous or not this current slide.',
   'slot-worksheet-mismatch-or-hidden':'Choose the saved exact current visible external worksheet.',
   'slot-series-identity-mismatch':'Choose the exact intended current native series.',
   'duplicate-slide':'Two targets select the same current slide.',
   'shared-package-part':'Selected native slide/chart/workbook package parts overlap.',
   'source-key-missing':'Saved external category header is absent.',
   'source-metric-missing':'Saved external metric header is absent.',
   'source-key-wrong-type':'Category column requires exact text cells.',
   'source-metric-wrong-type':'Metric column requires General numeric cells.',
   'source-categories-invalid-or-ambiguous':'External category labels are absent, unsafe or duplicate.',
   'source-category-missing':'Current external source omits existing chart categories.',
   'source-category-extra':'Current external source includes extra chart categories.',
   'source-category-near-collision':'Similar current category labels are not exact. Do not rename to force a match.',
   'current-columns-unconfirmed':'Use the exact saved columns for this target; this check never selects them.',
   'fresh-declarations-required-or-mismatch':'Confirm fresh matching chart/source units and periods for this target.',
   'strict-preview-refused':'The existing strict report preview refused this scope.'
  };
  function renderReportDiagnostic(out){const make=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e};reportDiagnosticResults.replaceChildren(make('strong',out.status==='strict-preview-verified'?'Current strict report preview verified — review only':'Report compatibility held'),make('p',out.coverageMode?'Current run includes verified unchanged targets, with separate acknowledgement required.':'Current run requires a real change on every selected target.'));
   const global=out.issues.filter(x=>x.slot===0);if(global.length){const list=make('ul','');for(const issue of global){const item=make('li',reportDiagnosticMessages[issue.code]||('Held: '+issue.code+'. Verify the current report; do not guess.'));item.dataset.reportDiagnosticIssue=issue.code;list.append(item)}reportDiagnosticResults.append(list)}
   for(const s of out.summaries){const section=make('section','');section.dataset.reportDiagnosticSlot=String(s.slot);section.append(make('h3','Target '+s.slot+' · Slide '+s.slideNumber+' · '+s.title),make('p',s.seriesName+' · Embedded worksheet: '+s.embeddedWorksheet+' ('+s.embeddedCells+' cells) · External worksheet: '+s.externalWorksheet),make('p',s.chartCategories+' chart categories · '+s.sourceRows+' source rows'));
    const relevant=out.issues.filter(x=>x.slot===s.slot);if(relevant.length){const list=make('ul','');for(const issue of relevant){const item=make('li',reportDiagnosticMessages[issue.code]||('Held: '+issue.code+'. Verify the authoritative mapping.'));item.dataset.reportDiagnosticIssue=issue.code;list.append(item)}section.append(list)}
    for(const [title,keys] of [['Missing current source categories',s.missingCategories],['Extra current source categories',s.extraCategories]])if(keys.length){const list=make('ul','');for(const key of keys)list.append(make('li',key));section.append(make('strong',title),list)}
    if(s.declarationsChanged&&!relevant.some(x=>x.code==='fresh-declarations-required-or-mismatch'))section.append(make('p','Fresh declarations differ from saved hints, not evidence of a historical data change.'));
    if(s.strictCounts){const c=s.strictCounts;section.append(make('p',c.matched+' matched · '+c.changed+' changed · '+c.unchanged+' unchanged'+(c.unchangedTarget?' · complete unchanged target, separate acknowledgement required':'')))}reportDiagnosticResults.append(section)}
   if(out.refusal)reportDiagnosticResults.append(make('p',msg(out.refusal)));reportDiagnosticResults.append(make('p','No cells selected or approved. Run the normal preview and individually review all selected targets.'));reportDiagnosticResults.hidden=false
  }
  reportDiagnosticCheck.onclick=async()=>{if(reportDiagnosticCheck.disabled||!reportDiagnosticAvailable())return;const o=original,x=source,r=recipe,ticket=epoch,diagnosticRequest=++reportDiagnosticEpoch,scopes=structuredClone(recipeScopes()),plans=rows.map(v=>v.plan),columns=recipeColumns(),confirmations=recipeConfirmations(),catalog=sheetCatalog,currentCoverage=coverageMode();
   const alive=()=>modal.open&&reportDiagnosticAvailable()&&epoch===ticket&&reportDiagnosticEpoch===diagnosticRequest&&original===o&&source===x&&pptx.files[0]===o&&xlsx.files[0]===x&&recipe===r&&sheetCatalog===catalog&&coverageMode()===currentCoverage&&same(scopes,recipeScopes())&&rows.every((v,i)=>v.plan===plans[i])&&same(columns,recipeColumns())&&same(confirmations,recipeConfirmations());
   reportDiagnosticBusy=true;reportDiagnosticResults.hidden=true;reportDiagnosticResults.replaceChildren();reportDiagnosticPanel.setAttribute('aria-busy','true');reportDiagnosticStatus.textContent='Verifying all current recipe targets locally…';reportDiagnosticButtons();
   try{const out=await PptxReportRecipeCompatibility.inspect(o,x,r,{scopes,plans,columns,confirmations,catalog,coverageMode:currentCoverage,epoch:diagnosticRequest});if(!alive())return;if(out.canApply!==false||out.lane!=='large-report'||out.binding.epoch!==diagnosticRequest||out.coverageMode!==currentCoverage)throw Error('Current diagnostic scope changed.');renderReportDiagnostic(out);reportDiagnosticStatus.textContent='Compatibility check finished.'}catch(e){if(alive())reportDiagnosticStatus.textContent='Compatibility held: '+msg(e)}finally{if(reportDiagnosticEpoch===diagnosticRequest){reportDiagnosticBusy=false;reportDiagnosticPanel.removeAttribute('aria-busy');if(!alive())resetReportDiagnostic();reportDiagnosticButtons()}}
  };

  const declarations=['chartUnit','sourceUnit','chartPeriod','sourcePeriod'];
  const recipeSlot=(i,key)=>recipe?.['slot'+(i+1)+key[0].toUpperCase()+key.slice(1)];
  const dashboardMode=()=>sameRadio.checked;
  const largeMode=()=>largeRadio.checked,scopeMode=()=>dashboardMode()?'frame':largeMode()?'large':'distinct',minTargets=()=>largeMode()?4:2,maxTargets=()=>largeMode()?5:3;
  const coverageMode=()=>coverageAvailable&&largeMode()&&coverage.checked;
  const coverageConflict=()=>coverage.checked&&(!coverageAvailable||!largeMode()||recipePending||!!recipe&&!recipeAPI?.withUnchanged);
  const currentRecipeAPI=()=>coverageMode()?recipeAPI?.withUnchanged:recipeAPI;
  const batchEngine=()=>dashboardMode()?window.PptxNativeFrameXlsxBatch:largeMode()?(coverageMode()?window.PptxNativeLargeXlsxBatch.withUnchanged:window.PptxNativeLargeXlsxBatch):window.PptxNativeXlsxBatch;
  const expectedKind=()=>dashboardMode()?'nativeSameSlideFrameXlsxBatch':largeMode()?(coverageMode()?'nativeLargeGeneralXlsxBatchWithCoverage':'nativeLargeGeneralXlsxBatch'):'nativeXlsxBatch';
  const originalWithinScope=()=>!!original&&(!largeMode()||original.size<=8*1024*1024);
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const msg=error=>String(error?.message||error||'Could not verify the selection.').slice(0,350);
  const option=(label,value='',disabled=false)=>{const result=new Option(label,value);result.disabled=disabled;return result};
  function feedback(message,focus=false){status.textContent=message;if(focus&&modal.open){status.focus({preventScroll:true});status.scrollIntoView({block:'nearest'})}}
  function clearFinal(){staged=null;ack.checked=false;final.hidden=true;finalText.textContent=''}
  function invalidate(message=''){resetReportDiagnostic();epoch++;busy=false;recipePending=false;proposal=null;review.hidden=true;candidates.replaceChildren();coverageCandidates.replaceChildren();unchangedReview.hidden=true;clearFinal();feedback(message)}
  function recipeScope(row){
   const selected=row.plan?.series.find(v=>v.id===row.series.value);
   if(!selected||!row.largeFrame||!row.selection||!row.table||row.planPending||row.sheetPending||Number(row.slide.value)!==row.plan.identity.slideNumber||row.sheet.value!==row.selection.sheetId||[row.slide,row.series,row.sheet].some(e=>!e.selectedOptions[0]||e.selectedOptions[0].disabled))return null;
   return {identity:row.plan.identity,selection:row.selection,series:{seriesId:selected.id,seriesName:selected.name,formula:selected.formula}};
  }
  const recipeScopes=()=>rows.map(recipeScope),recipeColumns=()=>rows.map(r=>({sourceKey:r.key.value,sourceMetric:r.metric.value}));
  const recipeConfirmations=()=>rows.map(r=>({confirmed:r.confirm?.checked===true,...Object.fromEntries(declarations.map((key,i)=>[key,r.fields[i].value]))}));
  const recipeReady=()=>!!recipe&&!coverageConflict()&&largeMode()&&originalWithinScope()&&source&&original===pptx.files[0]&&source===xlsx.files[0]&&rows.length===recipe.count&&recipeScopes().every(Boolean);
  const recipeCurrent=()=>recipeReady()&&recipeApplied&&same(recipeApplied.scopes,recipeScopes())&&same(recipeApplied.columns,recipeColumns());
  function updateRecipeSlots(){
   recipeSlots.replaceChildren();if(recipe)for(let i=0;i<recipe.count;i++){const li=document.createElement('li');li.textContent='Target '+(i+1)+': '+recipeSlot(i,'slideTitle')+' · '+recipeSlot(i,'seriesName')+' · '+recipeSlot(i,'worksheetName')+' · '+recipeSlot(i,'sourceKey')+' → '+recipeSlot(i,'sourceMetric');recipeSlots.append(li)}
  }
  function discardRecipe(){
   resetReportDiagnostic();recipe=null;recipeApplied=null;recipePending=false;recipeFile.value='';recipeStatus.textContent='';recipeSlots.replaceChildren();
  }
  // Changing chart, sheet or column clears the applied mapping, not just the final approval.
  function invalidateRecipeMapping(){
   if(!recipe)return;recipeApplied=null;for(const row of rows){row.key.value='';row.metric.value='';resetDeclarations(row)}recipeStatus.textContent='Target or mapping changed. Choose current targets and use recipe mappings again.';
  }
  function resetDeclarations(row){for(const field of row.fields)field.value='';if(row.confirm)row.confirm.checked=false}
  function vals(select,items,placeholder){const previous=select.value;select.replaceChildren(option(placeholder),...items);if([...select.options].some(o=>o.value===previous&&!o.disabled))select.value=previous;else select.value=''}
  function slideOptions(){for(const row of rows){const other=new Set(rows.filter(r=>r!==row).map(r=>r.slide.value).filter(Boolean));vals(row.slide,slideChoices.map(s=>option('Slide '+s.index+' · '+(s.title||'Untitled')+(s.eligible?'':' · unavailable'),String(s.index),!s.eligible||other.has(String(s.index)))),'Choose a slide…')}}
  function sheetOptions(){for(const row of rows)vals(row.sheet,(sheetCatalog?.sheets||[]).map(s=>option(s.name+(s.selectable?'':' · unavailable'),s.sheetId,!s.selectable)),'Choose a worksheet…')}
  function frameLabel(f){const p=f.placement,percent=v=>(v*100).toFixed(1)+'%';return 'Chart '+f.index+(p?' · left '+percent(p.x)+', top '+percent(p.y)+', size '+percent(p.width)+' × '+percent(p.height):' · position unavailable')+' · '+(f.chartTitle||'Untitled chart')+' · frame '+f.frameId+(f.series?.length?' · '+f.series.join(', '):'')}
  function drawFrameMap(){frameMap.replaceChildren();const placed=(dashCatalog?.frames||[]).filter(f=>f.placement);frameMap.hidden=!placed.length;q('[data-pxb-map-caption]').hidden=!placed.length;if(placed.length){const g=placed[0].geometry;frameMap.style.aspectRatio=g.slideWidth+'/'+g.slideHeight}for(const f of placed){const p=f.placement,e=document.createElement('span');e.textContent=String(f.index);e.style.left=p.x*100+'%';e.style.top=p.y*100+'%';e.style.width=p.width*100+'%';e.style.height=p.height*100+'%';if(!f.eligible)e.classList.add('held');if(rows.some(r=>r.frame.value===f.frameId))e.classList.add('picked');frameMap.append(e)}}
  function frameOptions(){for(const row of rows){const other=new Set(rows.filter(r=>r!==row).map(r=>r.frame.value).filter(Boolean));vals(row.frame,(dashCatalog?.frames||[]).map(f=>option(frameLabel(f)+(f.eligible?'':' · unavailable'),f.frameId,!f.eligible||other.has(f.frameId))),'Choose a native chart…')}drawFrameMap()}
  function dashboardOptions(){vals(dashboard,dashChoices.map(s=>option('Slide '+s.index+' · '+(s.eligible?s.catalog.frames.filter(f=>f.eligible).length+' verified chart frames':'unavailable'+(s.reason?' · '+s.reason:'')),String(s.index),!s.eligible)),'Choose a verified visible slide…')}
  function clearDashboard(){dashEpoch++;dashPending=false;dashChoices=[];dashCatalog=null;dashboard.replaceChildren(option('Choose a verified visible slide…'));dashboardStatus.textContent='';frameOptions()}
  async function scanDashboards(){
   clearDashboard();const token=dashEpoch,file=original;if(!dashboardMode()||!file){buttons();return}
   dashPending=true;dashboardStatus.textContent='Verifying visible dashboard slides locally…';buttons();
   const alive=()=>modal.open&&dashboardMode()&&dashEpoch===token&&original===file&&pptx.files[0]===file;
   for(const item of dashCandidates){
    let entry={index:item.index,eligible:false};
    try{const catalog=await window.PptxNativeFrameXlsxBatch.listTargets(file,item.index);if(!alive())return;entry={index:item.index,catalog,eligible:catalog.frames.filter(f=>f.eligible).length>=2}}
    catch(error){if(!alive())return;entry.reason=msg(error)}
    dashChoices.push(entry);
   }
   if(!alive())return;dashPending=false;dashboardOptions();dashboardStatus.textContent=dashChoices.filter(s=>s.eligible).length+' visible slides have at least two verified, physically distinct ordinary chart frames.';buttons();
  }
  function resetDashboardSelection(){dashCatalog=null;dashboard.value='';frameOptions()}
  function mappingTarget(row){
   const selected=row.plan?.series.find(s=>s.id===row.series.value),sheet=row.selection;
   const frame=dashboardMode()?row.selectedFrame:null,select=dashboardMode()?row.frame:row.slide;
   if(!selected||!sheet||!row.table||largeMode()&&(!row.largeFrame||!row.confirm?.checked)||(!dashboardMode()&&Number(row.slide.value)!==row.plan.identity.slideNumber)||(dashboardMode()&&(!frame||row.frame.value!==frame.frameId||Number(dashboard.value)!==row.plan.identity.slideNumber))||row.sheet.value!==sheet.sheetId||
    !same(row.table.selection,sheet)||!row.key.value||!row.metric.value||row.fields.some(f=>!f.value)||
    [select,row.series,row.sheet,row.key,row.metric].some(select=>!select.selectedOptions[0]||select.selectedOptions[0].disabled))return null;
   const [chartUnit,sourceUnit,chartPeriod,sourcePeriod]=row.fields.map(f=>f.value);
   if(largeMode()&&(chartUnit!==sourceUnit||chartPeriod!==sourcePeriod||row.table.rows.length>200))return null;
   return {identity:row.plan.identity,...(frame?{geometry:frame.geometry}:{}),...(largeMode()?{declarationsConfirmed:true}:{}),selection:sheet,mapping:{seriesId:selected.id,seriesName:selected.name,formula:selected.formula,sourceKey:row.key.value,sourceMetric:row.metric.value,chartUnit,sourceUnit,chartPeriod,sourcePeriod}};
  }
  const currentTargets=()=>rows.map(mappingTarget);
  const selectedIds=()=>[...candidates.querySelectorAll('input:checked')].map(el=>el.value);
  const selectedCoverageIds=()=>[...coverageCandidates.querySelectorAll('input:checked')].map(el=>el.value);
  const allCoverageAcknowledged=()=>{const ids=selectedCoverageIds(),wanted=coverageMode()?proposal?.unchangedTargets?.map(v=>v.id):[];return Array.isArray(wanted)&&ids.length===wanted.length&&new Set(ids).size===ids.length&&wanted.every(id=>ids.includes(id))};
  function ready(){return !coverageConflict()&&!recipePending&&(!recipe||recipeCurrent())&&originalWithinScope()&&!!source&&pptx.files[0]===original&&xlsx.files[0]===source&&rows.length>=minTargets()&&rows.length<=maxTargets()&&rows.every(r=>!r.planPending&&!r.sheetPending)&&currentTargets().every(Boolean)&&new Set(rows.map(r=>dashboardMode()?r.frame.value:r.slide.value)).size===rows.length&&(!dashboardMode()||!!dashCatalog&&!dashPending&&!!dashboard.value)}
  function buttons(){
   const files=originalWithinScope()&&!!source;
   coveragePanel.hidden=!coverageAvailable||!largeMode();coverage.disabled=!coverageAvailable||!largeMode()||recipePending||!!recipe&&!recipeAPI?.withUnchanged;
   recipePanel.hidden=!largeMode()||!recipeAPI||coverageMode()&&!recipeAPI.withUnchanged;recipeSave.hidden=!largeMode()||!currentRecipeAPI();
   recipeFile.disabled=!currentRecipeAPI()||!files||!largeMode()||!recipeAPI||busy;recipeUse.disabled=busy||recipePending||!recipeReady();recipeClear.disabled=!recipe&&!recipePending;
   recipeSave.disabled=busy||!largeMode()||!currentRecipeAPI()||!ready()||!proposal||proposal.kind!==expectedKind()||selectedIds().length!==0||selectedCoverageIds().length!==0||!!staged;
   dashboard.disabled=!files||dashPending||!dashChoices.some(s=>s.eligible);
   for(const row of rows){
    row.slide.disabled=recipePending||dashboardMode()||!files||!slideChoices.length;row.frame.disabled=!dashboardMode()||!files||!dashCatalog||dashPending;row.slide.closest('label').hidden=dashboardMode();row.frame.closest('label').hidden=!dashboardMode();row.series.disabled=!row.plan||row.planPending;
    row.sheet.disabled=recipePending||!files||!sheetCatalog;row.key.disabled=!row.table||!!recipe;row.metric.disabled=!row.table||!!recipe;
    for(const field of row.fields)field.disabled=!row.plan||!row.table||!!recipe&&!recipeCurrent();
    if(row.confirm){const [a,b,c,d]=row.fields.map(f=>f.value);row.confirm.disabled=!files||!row.plan||!row.table||row.planPending||row.sheetPending||!row.series.value||!row.key.value||!row.metric.value||row.key.value===row.metric.value||!a||!c||a!==b||c!==d}
    if(row.remove)row.remove.disabled=recipePending||!files||!!recipe;
   }
   add.disabled=recipePending||!!recipe||!files||rows.length>=maxTargets()||largeMode()&&slideChoices.filter(s=>s.eligible).length<5||dashboardMode()&&(!dashCatalog||dashCatalog.frames.filter(f=>f.eligible).length<3);preview.disabled=busy||!ready();
   stage.disabled=busy||!ready()||!proposal||proposal.kind!==expectedKind()||!proposal.candidates.length||selectedIds().length!==proposal.candidates.length||!allCoverageAcknowledged();ack.disabled=busy||!staged||staged.kind!==expectedKind()+'Review';
   download.disabled=busy||!ready()||!staged||staged.kind!==expectedKind()+'Review'||!ack.checked||!allCoverageAcknowledged();reportDiagnosticButtons();
  }
  function rowMessage(row,message){row.note.textContent=message}
  function resetTarget(row){row.plan=null;row.selectedFrame=null;row.largeFrame=null;row.planPending=false;row.planToken++;row.series.replaceChildren(option('Choose a series…'));resetDeclarations(row)}
  function resetSheet(row){row.selection=null;row.table=null;row.sheetPending=false;row.sheetToken++;row.key.replaceChildren(option('Choose text category…'));row.metric.replaceChildren(option('Choose numeric metric…'));resetDeclarations(row)}
  function selectField(parent,caption,key){
   const label=document.createElement('label'),select=document.createElement('select');select.dataset[key]='';label.append(caption,select);parent.append(label);return select;
  }
  function field(parent,caption,key){
   const label=document.createElement('label'),input=document.createElement('input');input.type='text';input.maxLength=160;input.autocomplete='off';input.dataset[key]='';label.append(caption,input);parent.append(label);return input;
  }
  function addRow(){
   if(rows.length>=maxTargets())return;
   const wrap=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent='Target '+(rows.length+1);wrap.append(legend);
   const grid=document.createElement('div');grid.className='pxbGrid';wrap.append(grid);
   const row={wrap,slide:selectField(grid,'Slide','pxbSlide'),frame:selectField(grid,'Native chart frame','pxbFrame'),series:selectField(grid,'Native series','pxbSeries'),sheet:selectField(grid,'Visible worksheet','pxbSheet'),key:selectField(grid,'Text category column','pxbKey'),metric:selectField(grid,'General numeric metric','pxbMetric'),planToken:0,sheetToken:0,plan:null,selection:null,table:null,planPending:false,sheetPending:false};
   row.fields=[field(grid,'Chart unit','pxbChartUnit'),field(grid,'Source unit','pxbSourceUnit'),field(grid,'Chart period','pxbChartPeriod'),field(grid,'Source period','pxbSourcePeriod')];
   if(largeMode()){const label=document.createElement('label'),confirm=document.createElement('input'),text=document.createElement('span');label.className='pxbCheck';confirm.type='checkbox';confirm.dataset.pxbConfirmDeclarations='';text.textContent='Confirm these current units and periods for this target';label.append(confirm,text);wrap.append(label);row.confirm=confirm;confirm.onchange=()=>{invalidate('Declaration confirmation changed. Preview again.');buttons()}}
   row.note=document.createElement('p');row.note.setAttribute('role','status');wrap.append(row.note);row.sheetNote=document.createElement('p');row.sheetNote.setAttribute('role','status');row.sheetNote.dataset.pxbSheetNote='';row.sheetNote.hidden=!dashboardMode()&&!largeMode();wrap.append(row.sheetNote);
   resetTarget(row);resetSheet(row);rows.push(row);targets.append(wrap);slideOptions();frameOptions();sheetOptions();
   if(rows.length===maxTargets()){row.remove=document.createElement('button');row.remove.type='button';row.remove.textContent=largeMode()?'Remove fifth slide':dashboardMode()?'Remove third chart':'Remove third slide';row.remove.onclick=()=>{invalidate('Target removed. Review a fresh batch.');rows=rows.filter(r=>r!==row);wrap.remove();slideOptions();frameOptions();buttons();add.focus()};wrap.append(row.remove)}
   row.slide.onchange=async()=>{
    invalidate('Slide changed. Preview the current mappings again.');invalidateRecipeMapping();resetTarget(row);slideOptions();const n=Number(row.slide.value),file=original,token=row.planToken,mode=scopeMode();
    rowMessage(row,'');if(!n||!file){buttons();return}row.planPending=true;buttons();
    const alive=()=>modal.open&&scopeMode()===mode&&rows.includes(row)&&original===file&&pptx.files[0]===file&&row.planToken===token&&Number(row.slide.value)===n;
    try{const plan=await PptxRevision.preview(file,n);if(!alive())return;if(plan.hidden||plan.identity.kind||plan.valueConstraint||Object.hasOwn(plan.identity,'chartRelId'))throw Error('Choose an ordinary visible single-chart slide.');
     if(mode==='large'){rowMessage(row,'Verifying exact native chart frame and placement…');const catalog=await PptxRevision.listChartFrames(file,n);if(!alive())return;const f=catalog.frames[0];if(catalog.hidden||catalog.frames.length!==1||!f?.supported||!f.identity||!f.geometry||!f.placement||f.chartType)throw Error('Choose a visible ordinary chart with verified placement.');const {chartRelId,...identity}=f.identity;if(!same(identity,plan.identity))throw Error('Chart identity changed. Choose again.');row.largeFrame=f}
     row.plan=plan;
     const items=plan.series.map(s=>option(s.name,s.id,s.sourceErrors.some(Boolean)||s.values.some(v=>!PptxRevision.validNativeNumber(v))));vals(row.series,items,'Choose a series…');rowMessage(row,'Slide '+n+' verified. Choose a series with finite verified values.')}
    catch(error){if(alive())rowMessage(row,msg(error))}
    finally{if(alive()){row.planPending=false;buttons()}}
   };
   row.frame.onchange=async()=>{
    invalidate('Chart frame changed. Preview the current mappings again.');resetTarget(row);frameOptions();
    const picked=dashCatalog?.frames.find(f=>f.eligible&&f.frameId===row.frame.value),file=original,token=row.planToken;
    rowMessage(row,'');if(!picked||!file){buttons();return}row.planPending=true;buttons();
    const alive=()=>modal.open&&dashboardMode()&&rows.includes(row)&&original===file&&pptx.files[0]===file&&row.planToken===token&&row.frame.value===picked.frameId&&dashCatalog?.frames.includes(picked);
    try{const plan=await PptxRevision.previewFrame(file,picked.identity);if(!alive())return;if(!same(plan.identity,picked.identity)||plan.valueConstraint)throw Error('Choose an exact independently verified ordinary native chart frame.');row.plan=plan;row.selectedFrame=picked;
     vals(row.series,plan.series.map(s=>option(s.name,s.id,s.sourceErrors.some(Boolean)||s.values.some(v=>!PptxRevision.validNativeNumber(v)))),'Choose a series…');rowMessage(row,frameLabel(picked)+' verified. Choose a series with finite verified values.')}
    catch(error){if(alive())rowMessage(row,msg(error))}finally{if(alive()){row.planPending=false;buttons()}}
   };
   row.sheet.onchange=async()=>{
    invalidate('Worksheet changed. Preview the current mappings again.');invalidateRecipeMapping();resetSheet(row);const picked=sheetCatalog?.sheets.find(s=>s.sheetId===row.sheet.value&&s.selectable),file=source,token=row.sheetToken,mode=scopeMode(),generalMode=mode!=='distinct';
    const sheetFeedback=message=>{if(generalMode)row.sheetNote.textContent=message;else rowMessage(row,message)};sheetFeedback('');if(!picked||!file){buttons();return}row.sheetPending=true;buttons();
    const alive=()=>modal.open&&scopeMode()===mode&&rows.includes(row)&&source===file&&xlsx.files[0]===file&&row.sheetToken===token&&row.sheet.value===picked.sheetId;
    try{const table=await (generalMode?PptxNativeWorkbook.readSelectedGeneral(file,picked):PptxNativeWorkbook.readSelected(file,picked));if(!alive())return;if(mode==='large'&&table.rows.length>200)throw Error('This mode supports at most 200 matched rows per target. Choose a smaller complete table.');row.selection=picked;row.table=table;
     vals(row.key,table.headers.map((h,i)=>option(h,h,!table.types.every(r=>r[i]==='text'))),'Choose text category…');
     vals(row.metric,table.headers.map((h,i)=>option(h,h,!table.types.every(r=>r[i]==='numeric'))),'Choose numeric metric…');sheetFeedback(table.rows.length+' verified worksheet rows. Confirm columns, unit and period.')}
    catch(error){if(alive())sheetFeedback(PptxRevisionUI.workbookRecovery(msg(error)))}
    finally{if(alive()){row.sheetPending=false;buttons()}}
   };
   for(const control of [row.series,row.key,row.metric,...row.fields])control.oninput=()=>{if(row.confirm)row.confirm.checked=false;invalidate('Mapping or declaration changed. Preview again.');if([row.series,row.key,row.metric].includes(control))invalidateRecipeMapping();buttons()};
   return row;
  }
  function resetRows(){for(const r of rows){r.planToken++;r.sheetToken++}rows=[];targets.replaceChildren();for(let i=0;i<minTargets();i++)addRow();buttons()}
  function originalStatus(){if(!original)return;const count=slideChoices.filter(s=>s.eligible).length;pptxStatus.textContent=largeMode()?original.size>8*1024*1024?'Larger reports require an original PPTX up to 8 MiB. Choose a smaller presentation.':count+' potential single-chart slides. Choose at least four; placement and exact identity are verified individually.':count+' potential single-chart slides · '+dashCandidates.length+' potential dashboard slides. Exact identities are verified locally.'}
  function updateMode(){dashboardScope.hidden=!dashboardMode();q('[data-pxb-pptx-label]').textContent=largeMode()?'Original PPTX (8 MiB / 30 slides)':'Original PPTX (25 MB / 30 slides)';q('[data-pxb-intro]').textContent=largeMode()?'Update four or five distinct visible native chart slides from one local General values-only XLSX. Both files stay on this device; one separate verified copy. Limits: original 8 MiB compressed / 24 MiB expanded, source 2 MiB, up to 200 matched rows per target / 1,000 total. Operations stop at verification checkpoints after 60 seconds.':dashboardMode()?'Refresh two or three independent native charts on one slide using one General values-only XLSX. Both files stay on this device. Review exact changes and download one separate copy.':'Update existing numeric chart values on two or three independent native chart slides from one local values-only XLSX. Both files stay on this device. Review exact changes and download one separate copy.';q('#pxbHeading').textContent=largeMode()?'Refresh four or five original PPTX slides':dashboardMode()?'Refresh charts on one slide':'Refresh multiple original PPTX slides';add.textContent=largeMode()?'Add fifth slide':dashboardMode()?'Add third chart':'Add third slide';q('[data-pxb-instructions]').textContent=largeMode()?'Choose a different visible slide with one ordinary native chart for every target. Map one verified series, exact category and General numeric column, and confirm matching units and periods separately. No new or missing categories, blanks, formulas or conversion.':dashboardMode()?'Choose one visible slide and two or three distinct native chart frames. Map one verified series on each to an exact text category and General numeric worksheet column; confirm matching units and periods. No new categories, blanks, formulas or conversion.':'Choose a different visible chart slide and one verified series on each. Map an exact text category column and General numeric metric column, then declare matching units and periods. No new or missing categories, blanks, formulas or conversion.';originalStatus()}
  for(const radio of [sameRadio,distinctRadio,largeRadio])radio.onchange=()=>{invalidate('Refresh scope changed. Choose fresh targets and approvals.');discardRecipe();coverage.checked=false;clearDashboard();updateMode();resetRows();if(!original&&pptx.files[0])pptx.onchange();else if(dashboardMode())scanDashboards()};
  coverage.onchange=()=>{
   if(coverageConflict()){
    // A pending recipe read or unavailable coverage cannot change scope.
    // Reject stale/synthetic events and require a fresh preview.
    const pendingRecipe=recipePending;coverage.checked=false;invalidate('Wait for the current recipe read or choose a supported larger-report scope.');
    if(pendingRecipe){discardRecipe();resetRows()}buttons();return;
   }
   invalidate('Unchanged-target coverage changed. Preview again and acknowledge every target.');buttons()
  };
  dashboard.onchange=()=>{invalidate('Dashboard slide changed. Choose fresh chart frames and approvals.');dashCatalog=dashChoices.find(s=>s.eligible&&String(s.index)===dashboard.value)?.catalog||null;resetRows();frameOptions();dashboardStatus.textContent=dashCatalog?'Choose two or three different verified chart frames. Others remain unchanged.':'Choose a verified visible dashboard slide.';buttons()};

  pptx.onchange=async()=>{
   invalidate('Original file changed. All targets and approvals have been reset.');discardRecipe();coverage.checked=false;const picked=pptx.files[0],token=++originalEpoch;original=null;slideChoices=[];dashCandidates=[];clearDashboard();resetRows();pptxStatus.textContent='Inspecting original locally…';if(!picked){pptxStatus.textContent='Choose the original presentation.';return}if(largeMode()&&picked.size>8*1024*1024){pptxStatus.textContent='Larger reports require an original PPTX up to 8 MiB. Choose a smaller presentation.';buttons();return}
   const alive=()=>modal.open&&token===originalEpoch&&pptx.files[0]===picked;
   try{const inspected=await PptxImport.inspect(picked,{visibleOnly:true});if(!alive())return;slideChoices=inspected.slides.map(s=>({index:s.index,title:s.title,eligible:!!s.project&&!s.project.skipPresentation&&['bar','horizontal','line'].includes(s.project.type)}));dashCandidates=inspected.slides.filter(s=>Number.isSafeInteger(s.nativeFrameCount)&&s.nativeFrameCount>=2&&s.nativeFrameCount<=12);original=picked;slideOptions();originalStatus();if(dashboardMode())scanDashboards()}
   catch(error){if(alive())pptxStatus.textContent=msg(error)}finally{if(alive())buttons()}
  };
  xlsx.onchange=async()=>{
   invalidate('Source file changed. All targets and approvals have been reset.');discardRecipe();coverage.checked=false;const picked=xlsx.files[0],token=++sourceEpoch;source=null;sheetCatalog=null;resetDashboardSelection();resetRows();xlsxStatus.textContent='Inspecting workbook locally…';if(!picked){xlsxStatus.textContent='Choose one current workbook.';return}
   const alive=()=>modal.open&&token===sourceEpoch&&xlsx.files[0]===picked;
   try{const inspected=await PptxNativeWorkbook.inspect(picked);if(!alive())return;source=picked;sheetCatalog=inspected;sheetOptions();xlsxStatus.textContent=inspected.sheets.filter(s=>s.selectable).length+' visible worksheets. Choose a worksheet for each target separately.'}
   catch(error){if(alive())xlsxStatus.textContent=msg(error)}finally{if(alive())buttons()}
  };
  add.onclick=()=>{if(add.disabled)return;invalidate(largeMode()?'Choose all five targets and preview fresh mappings.':'Choose all three targets and preview fresh mappings.');const row=addRow();buttons();(dashboardMode()?row.frame:row.slide).focus()};
  recipeFile.onchange=async()=>{
   if(!currentRecipeAPI()){recipeFile.value='';return}if(recipeFile.disabled)return;const file=recipeFile.files[0];invalidate('Loading local mapping recipe…');recipe=null;recipeApplied=null;recipeStatus.textContent='';recipeSlots.replaceChildren();if(!file){buttons();return}
   // Keep the explicit selected File in this operation only. Selecting another
   // recipe, source or deck invalidates its epoch; no late hints can appear.
   const ticket=epoch,previousOriginal=original,previousSource=source,previousCoverage=coverageMode();recipePending=true;resetRows();buttons();
   const current=()=>modal.open&&largeMode()&&coverageMode()===previousCoverage&&epoch===ticket&&original===previousOriginal&&source===previousSource&&pptx.files[0]===original&&xlsx.files[0]===source&&recipeFile.files[0]===file;
   try{const loaded=await recipeAPI.readFile(file);if(!current())return;if(slideChoices.filter(v=>v.eligible).length<loaded.count)throw Error('Current original has too few visible chart slides for this recipe.');recipe=loaded;resetRows();while(rows.length<recipe.count)addRow();updateRecipeSlots();recipeStatus.textContent='Choose each exact current visible slide, series and worksheet shown in slot order. Nothing has been selected or approved.';feedback('Recipe loaded. Choose each current target explicitly.',true)}
   catch(error){if(current()){discardRecipe();resetRows();feedback('Recipe refused: '+msg(error),true)}}
   finally{if(current()){recipePending=false;buttons()}}
  };
  recipeClear.onclick=()=>{if(recipeClear.disabled)return;invalidate('Recipe cleared. Choose fresh mappings.');discardRecipe();resetRows();buttons();recipeFile.focus()};
  recipeUse.onclick=async()=>{
   if(recipeUse.disabled||coverageConflict())return;invalidate('Verifying current recipe mappings…');recipeApplied=null;for(const row of rows){row.key.value='';row.metric.value='';resetDeclarations(row)}
   const ticket=epoch,r=recipe,o=original,x=source,scopes=structuredClone(recipeScopes());busy=true;buttons();
   const current=()=>modal.open&&largeMode()&&!coverageConflict()&&epoch===ticket&&recipe===r&&original===o&&source===x&&pptx.files[0]===o&&xlsx.files[0]===x&&recipeReady()&&same(scopes,recipeScopes());
   try{const out=await recipeAPI.suggest(o,x,scopes,r);if(!current())return;if(!Array.isArray(out.columns)||out.columns.length!==rows.length||out.columns.some((c,i)=>![[rows[i].key,c.sourceKey],[rows[i].metric,c.sourceMetric]].every(([sel,v])=>[...sel.options].some(opt=>opt.value===v&&!opt.disabled))))throw Error('Current column selections changed. Choose mappings again.');
    rows.forEach((row,i)=>{row.key.value=out.columns[i].sourceKey;row.metric.value=out.columns[i].sourceMetric;resetDeclarations(row)});recipeApplied={scopes,columns:structuredClone(out.columns)};recipeStatus.textContent='Mapping labels filled. Enter fresh units and periods and confirm each target before preview. No cells selected.';feedback('Current recipe mapping verified.',true)}
   catch(error){if(current())feedback('Recipe held: '+msg(error),true)}finally{if(current()){busy=false;buttons()}}
  };
  recipeSave.onclick=async()=>{
   if(recipeSave.disabled||coverageConflict())return;const snap=snapshot(),reviewed=proposal;busy=true;buttons();feedback('Verifying current unchecked recipe labels…',true);
   const current=()=>!coverageConflict()&&alive(snap)&&proposal===reviewed&&selectedIds().length===0&&selectedCoverageIds().length===0&&!staged;
   try{const out=await currentRecipeAPI().create(snap.original,snap.source,snap.targets,reviewed);if(!current())return;const url=URL.createObjectURL(new Blob([recipeAPI.serialize(out)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='chartform-report-recipe.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);feedback('Local recipe saved. No values or approvals included.',true)}
   catch(error){if(current())feedback('Recipe not saved: '+msg(error),true)}finally{if(current()){busy=false;buttons()}}
  };
  function snapshot(){return {epoch,original,source,frameMode:dashboardMode(),scope:scopeMode(),coverage:coverageMode(),dashboard:dashboard.value,targets:structuredClone(currentTargets()),recipe,recipeScopes:recipe?structuredClone(recipeScopes()):null,recipeConfirmations:recipe?structuredClone(recipeConfirmations()):null}}
  function alive(s){return modal.open&&s.epoch===epoch&&s.scope===scopeMode()&&s.coverage===coverageMode()&&s.frameMode===dashboardMode()&&s.dashboard===dashboard.value&&s.original===original&&s.source===source&&pptx.files[0]===original&&xlsx.files[0]===source&&ready()&&s.recipe===recipe&&same(s.targets,currentTargets())}
  preview.onclick=async()=>{
   if(preview.disabled||!ready())return;invalidate('Verifying all selected mappings locally…');const snap=snapshot();busy=true;buttons();
   try{let out;if(snap.recipe){const next=await currentRecipeAPI().preview(snap.original,snap.source,snap.recipeScopes,snap.recipe,snap.recipeConfirmations);if(!alive(snap))return;if(next.targets.length!==snap.targets.length||next.targets.some((t,i)=>!same(t.identity,snap.targets[i].identity)||!same(t.selection,snap.targets[i].selection)||!same(t.mapping,snap.targets[i].mapping)||t.declarationsConfirmed!==true))throw Error('Current recipe mappings changed. Choose and review again.');out=next.proposal}else out=await batchEngine().preview(snap.original,snap.source,snap.targets);if(!alive(snap))return;if(out.kind!==expectedKind())throw Error('Unexpected review scope. Choose fresh targets.');if(snap.coverage&&(!Array.isArray(out.unchangedTargets)||!out.candidates.length))throw Error('The coverage review must include at least one actual change.');
    proposal=out;review.hidden=false;q('[data-pxb-review-intro]').textContent=snap.coverage?'Approve each changed cell and acknowledge every verified unchanged target. No partial batch can be staged.':'Approve each changed cell individually. Every chosen target needs a change. No partial batch can be staged.';
    for(const target of out.targets){
     const heading=document.createElement('h3');heading.textContent='Slide '+target.identity.slideNumber+(snap.frameMode?' · '+frameLabel({...target.frame,series:[]}):snap.scope==='large'?' · frame '+target.frame.identity.frameId+' · '+(target.frame.chartTitle||'Untitled chart'):'')+' · '+target.mapping.seriesName+' · '+target.selection.name;candidates.append(heading);
     const summary=document.createElement('p');summary.textContent=target.matched+' matched · '+target.changed+' changed · '+target.unchanged+' unchanged. '+target.mapping.chartUnit+' · '+target.mapping.chartPeriod;candidates.append(summary);
     for(const cell of out.candidates.filter(c=>c.slideNumber===target.identity.slideNumber&&(!snap.frameMode||c.frameId===target.identity.frameId))){
      const label=document.createElement('label'),check=document.createElement('input'),text=document.createElement('span'),detail=document.createElement('small');
      label.className='pxbCheck';check.type='checkbox';check.value=cell.id;check.checked=false;
      const summary=document.createElement('strong');summary.textContent=cell.category+': '+cell.before+' → '+cell.after;
      detail.textContent=cell.worksheet+' · record '+cell.sourceRecord+' · '+cell.sourceHeader+' · '+cell.raw;
      text.append(summary,detail);label.append(check,text);candidates.append(label);
      check.onchange=()=>{epoch++;busy=false;clearFinal();feedback('Approve every changed cell, then stage the complete batch.');buttons()};
     }
    }
    if(snap.coverage){
     unchangedReview.hidden=out.unchangedTargets.length===0;
     for(const checked of out.unchangedTargets){const target=out.targets.find(t=>t.identity.slideNumber===checked.slideNumber);if(!target||target.changed!==0||target.matched!==checked.matched||checked.checked!==false)throw Error('Verified unchanged target scope differs.');
      const label=document.createElement('label'),input=document.createElement('input'),text=document.createElement('span'),heading=document.createElement('strong'),detail=document.createElement('small');label.className='pxbCheck';input.type='checkbox';input.value=checked.id;input.checked=false;heading.textContent='Slide '+checked.slideNumber+' · '+target.mapping.seriesName+' · already matches';detail.textContent=checked.matched+' matched values · '+target.selection.name+' · '+target.mapping.sourceMetric+' · '+target.mapping.chartUnit+' · '+target.mapping.chartPeriod;text.append(heading,detail);label.append(input,text);coverageCandidates.append(label);input.onchange=()=>{epoch++;busy=false;clearFinal();feedback('Acknowledge every unchanged target, then stage the complete batch.');buttons()}
     }
    }
    feedback(out.candidates.length+' exact proposed cells'+(snap.coverage?' and '+out.unchangedTargets.length+' verified unchanged targets':'')+'. No values have been changed.',true);
   }catch(error){if(alive(snap)){if(snap.coverage){proposal=null;review.hidden=true;candidates.replaceChildren();coverageCandidates.replaceChildren();unchangedReview.hidden=true}feedback('Batch held: '+msg(error),true)}}
   finally{if(alive(snap)){busy=false;buttons()}}
  };
  stage.onclick=async()=>{
   if(stage.disabled||!proposal||!ready()||!allCoverageAcknowledged())return;const snap=snapshot(),reviewed=proposal,ids=selectedIds(),coverageIds=selectedCoverageIds();clearFinal();busy=true;buttons();if(snap.scope==='large')feedback('Rechecking all approved cells and mappings locally…',true);
   try{const out=await batchEngine().stageSelection(snap.original,snap.source,snap.targets,reviewed,ids,...(snap.coverage?[coverageIds]:[]));if(!alive(snap)||proposal!==reviewed||!same(ids,selectedIds())||!same(coverageIds,selectedCoverageIds()))return;if(out.kind!==expectedKind()+'Review')throw Error('Unexpected staged review scope. Preview again.');staged=out;final.hidden=false;const name=original.name.split(/[\\/]/).at(-1);
    finalText.textContent='File: '+name+' · Workbook: '+source.name.split(/[\\/]/).at(-1)+(snap.frameMode?' · Slide '+snap.targets[0].identity.slideNumber+' · '+reviewed.targets.map(t=>frameLabel({...t.frame,series:[t.mapping.seriesName]})).join(' | '):' · Slides '+snap.targets.map(t=>t.identity.slideNumber).join(', '))+' · '+ids.length+' reviewed cells'+(snap.coverage?' · '+coverageIds.length+' explicitly acknowledged unchanged targets, no selected target omitted':'')+'. Matching units and periods are user-confirmed, not independently verified. Source labels and other content remain unchanged. Confirm their wording is still accurate.';
    feedback('One atomic batch staged. Original files unchanged.');}
   catch(error){if(alive(snap)){invalidate('Batch held: '+msg(error));buttons();status.focus()}}
   finally{if(alive(snap)){busy=false;buttons();if(staged)ack.focus({preventScroll:true});if(staged)ack.scrollIntoView({block:'nearest'})}}
  };
  ack.onchange=()=>{if(busy){epoch++;busy=false;clearFinal();feedback('Approval changed. Stage again before downloading.')}buttons()};
  download.onclick=async()=>{
   if(download.disabled||!proposal||!staged||!ready()||!allCoverageAcknowledged())return;const snap=snapshot(),reviewed=proposal,approved=staged,ids=selectedIds(),coverageIds=selectedCoverageIds();busy=true;buttons();feedback('Verifying every approved target and creating one copy…',true);
   const approvedNow=()=>alive(snap)&&proposal===reviewed&&staged===approved&&ack.checked&&same(ids,selectedIds())&&same(coverageIds,selectedCoverageIds())&&allCoverageAcknowledged();
   try{const JSZip=await localZip();if(!approvedNow())return;const result=await batchEngine().reviseBatch(snap.original,snap.source,snap.targets,reviewed,approved,{approveBatch:true,JSZip});if(!approvedNow())return;
    const url=URL.createObjectURL(result.file),a=document.createElement('a');a.href=url;a.download=snap.original.name.split(/[\\/]/).at(-1).replace(/\.pptx$/i,'')+(snap.frameMode?'-revised-chart-frames.pptx':snap.scope==='large'?'-revised-large-xlsx-batch.pptx':'-revised-xlsx-batch.pptx');a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
    invalidate('One revised copy downloaded. '+(snap.coverage?coverageIds.length+' unchanged selected targets preserved. ':'')+result.verifiedUnchangedParts+' untouched presentation parts verified byte-for-byte. Original files unchanged.');buttons();status.focus();status.scrollIntoView({block:'nearest'});
   }catch(error){if(approvedNow()){invalidate('Batch refused; no file created. '+msg(error));buttons();status.focus()}}
   finally{if(alive(snap)){busy=false;buttons()}}
  };
  q('[data-pxb-close]').onclick=()=>modal.close();modal.addEventListener('close',()=>{epoch++;originalEpoch++;sourceEpoch++;dashEpoch++;for(const r of rows){r.planToken++;r.sheetToken++}original=null;source=null;proposal=null;staged=null;discardRecipe();modal.remove()});
  updateMode();resetRows();modal.showModal();buttons();pptx.focus();
 }
 window.PptxXlsxBatchUI={open:openTab};if(new URLSearchParams(location.search).get('revise')==='xlsx-batch'&&location.hash==='#studio')dialog();
})();
