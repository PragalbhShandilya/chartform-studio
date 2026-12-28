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
  #pptxXlsxBatch h2{margin:0;font-size:19px}#pptxXlsxBatch h3{font-size:15px;margin:8px 0}#pptxXlsxBatch p,#pptxXlsxBatch small,#pptxXlsxBatch label,#pptxXlsxBatch legend{font-size:13px;line-height:1.45;overflow-wrap:anywhere}
  #pptxXlsxBatch p,#pptxXlsxBatch small{color:#c6c3d0;margin:6px 0}#pptxXlsxBatch label{display:block;margin:7px 0;font-weight:600;min-width:0}#pptxXlsxBatch .pxbBody{overflow:auto;min-height:0;padding:4px 3px;scroll-padding-block:8px;overscroll-behavior:contain}
  #pptxXlsxBatch label :is(input:not([type=checkbox]),select){width:100%;min-width:0;max-width:100%;box-sizing:border-box;display:block;margin:4px 0 0;color:#eee;background:#111115;border:1px solid #404046;border-radius:8px;padding:8px;font:inherit}
  #pptxXlsxBatch input[type=file]{padding:5px}#pptxXlsxBatch button{min-height:36px;padding:7px 12px;color:#eee;background:#2a2a31;border:1px solid #46464e;border-radius:9px;font:inherit;font-size:13px;max-width:100%}#pptxXlsxBatch footer{justify-content:flex-end;flex-wrap:wrap;padding-top:10px;border-top:1px solid #383840}#pptxXlsxBatch button[data-pxb-download]{background:#e6deff;color:#17131d}#pptxXlsxBatch :is(button,input,select):disabled{opacity:.45}#pptxXlsxBatch :focus-visible{outline:2px solid #e6deff;outline-offset:2px}
  #pptxXlsxBatch fieldset,#pptxXlsxBatch [data-pxb-review],#pptxXlsxBatch [data-pxb-final]{min-width:0;margin:10px 0;padding:10px;background:#24242a;border:1px solid #383840;border-radius:10px}
  #pptxXlsxBatch .pxbGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 10px}#pptxXlsxBatch .pxbCheck{display:flex;gap:8px;align-items:flex-start;cursor:pointer;font-weight:400;min-height:26px}#pptxXlsxBatch .pxbCheck input{width:18px;height:18px;flex:0 0 auto;margin:1px 0}#pptxXlsxBatch .pxbCheck span{min-width:0}#pptxXlsxBatch .pxbCheck small{display:block;font-size:12px;margin:2px 0}#pptxXlsxBatch [role=status]{color:#e6deff}#pptxXlsxBatch [hidden]{display:none!important}
  @media(max-width:560px){#pptxXlsxBatch{padding:12px}#pptxXlsxBatch .pxbGrid{grid-template-columns:minmax(0,1fr)}}@media(max-height:500px){#pptxXlsxBatch{padding:10px}#pptxXlsxBatch footer{padding-top:5px}}
  </style><header><h2 id="pxbHeading">Refresh multiple original PPTX slides</h2><button data-pxb-close type="button" aria-label="Close">×</button></header>
  <div class="pxbBody"><p>Update existing numeric chart values on two or three independent native chart slides from one local values-only XLSX. Both files stay on this device. Review exact changes and download one separate copy.</p>
  <label>Original PPTX (25 MB / 30 slides)<input data-pxb-pptx type="file" accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"></label><p data-pxb-pptx-status role="status">Choose the original presentation.</p>
  <label>Current values-only XLSX (2 MB, up to 10 worksheets)<input data-pxb-xlsx type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label><p data-pxb-xlsx-status role="status">Choose one current workbook.</p>
  <p>Choose a different visible chart slide and one verified series on each. Map an exact text category column and General numeric metric column, then declare matching units and periods. No new or missing categories, blanks, formulas or conversion.</p>
  <div data-pxb-targets></div><button type="button" data-pxb-add>Add third slide</button>
  <button type="button" data-pxb-preview>Preview matching values</button>
  <section data-pxb-review hidden><h3>Review proposed cells</h3><p>Approve each changed cell individually. Every chosen slide needs a change. No partial batch can be staged.</p><div data-pxb-candidates></div><button data-pxb-stage type="button">Stage and review batch</button></section>
  <section data-pxb-final hidden><h3>Approve the complete batch</h3><p data-pxb-final-text></p><label class="pxbCheck"><input type="checkbox" data-pxb-ack><span>I approve every listed change for one separate revised copy.</span></label></section>
  <p data-pxb-status role="status" tabindex="-1"></p></div><footer><button data-pxb-download type="button">Download revised batch</button></footer>`;
  document.body.append(modal);
  const q=s=>modal.querySelector(s),body=q('.pxbBody'),pptx=q('[data-pxb-pptx]'),xlsx=q('[data-pxb-xlsx]'),pptxStatus=q('[data-pxb-pptx-status]'),xlsxStatus=q('[data-pxb-xlsx-status]'),
   targets=q('[data-pxb-targets]'),add=q('[data-pxb-add]'),preview=q('[data-pxb-preview]'),review=q('[data-pxb-review]'),candidates=q('[data-pxb-candidates]'),
   stage=q('[data-pxb-stage]'),final=q('[data-pxb-final]'),finalText=q('[data-pxb-final-text]'),ack=q('[data-pxb-ack]'),download=q('[data-pxb-download]'),status=q('[data-pxb-status]');
  let original=null,source=null,slideChoices=[],sheetCatalog=null,originalEpoch=0,sourceEpoch=0,epoch=0,rows=[],proposal=null,staged=null,busy=false;
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const msg=error=>String(error?.message||error||'Could not verify the selection.').slice(0,350);
  const option=(label,value='',disabled=false)=>{const result=new Option(label,value);result.disabled=disabled;return result};
  function feedback(message,focus=false){status.textContent=message;if(focus&&modal.open){status.focus({preventScroll:true});status.scrollIntoView({block:'nearest'})}}
  function clearFinal(){staged=null;ack.checked=false;final.hidden=true;finalText.textContent=''}
  function invalidate(message=''){epoch++;busy=false;proposal=null;review.hidden=true;candidates.replaceChildren();clearFinal();feedback(message)}
  function resetDeclarations(row){for(const field of row.fields)field.value=''}
  function vals(select,items,placeholder){const previous=select.value;select.replaceChildren(option(placeholder),...items);if([...select.options].some(o=>o.value===previous&&!o.disabled))select.value=previous;else select.value=''}
  function slideOptions(){for(const row of rows){const other=new Set(rows.filter(r=>r!==row).map(r=>r.slide.value).filter(Boolean));vals(row.slide,slideChoices.map(s=>option('Slide '+s.index+' · '+(s.title||'Untitled')+(s.eligible?'':' · unavailable'),String(s.index),!s.eligible||other.has(String(s.index)))),'Choose a slide…')}}
  function sheetOptions(){for(const row of rows)vals(row.sheet,(sheetCatalog?.sheets||[]).map(s=>option(s.name+(s.selectable?'':' · unavailable'),s.sheetId,!s.selectable)),'Choose a worksheet…')}
  function mappingTarget(row){
   const selected=row.plan?.series.find(s=>s.id===row.series.value),sheet=row.selection;
   if(!selected||!sheet||!row.table||Number(row.slide.value)!==row.plan.identity.slideNumber||row.sheet.value!==sheet.sheetId||
    !same(row.table.selection,sheet)||!row.key.value||!row.metric.value||row.fields.some(f=>!f.value)||
    [row.slide,row.series,row.sheet,row.key,row.metric].some(select=>!select.selectedOptions[0]||select.selectedOptions[0].disabled))return null;
   const [chartUnit,sourceUnit,chartPeriod,sourcePeriod]=row.fields.map(f=>f.value);
   return {identity:row.plan.identity,selection:sheet,mapping:{seriesId:selected.id,seriesName:selected.name,formula:selected.formula,sourceKey:row.key.value,sourceMetric:row.metric.value,chartUnit,sourceUnit,chartPeriod,sourcePeriod}};
  }
  const currentTargets=()=>rows.map(mappingTarget);
  const selectedIds=()=>[...candidates.querySelectorAll('input:checked')].map(el=>el.value);
  function ready(){return !!original&&!!source&&pptx.files[0]===original&&xlsx.files[0]===source&&rows.length>=2&&rows.length<=3&&rows.every(r=>!r.planPending&&!r.sheetPending)&&currentTargets().every(Boolean)&&new Set(rows.map(r=>r.slide.value)).size===rows.length}
  function buttons(){
   const files=!!original&&!!source;
   for(const row of rows){
    row.slide.disabled=!files||!slideChoices.length;row.series.disabled=!row.plan||row.planPending;
    row.sheet.disabled=!files||!sheetCatalog;row.key.disabled=!row.table;row.metric.disabled=!row.table;
    for(const field of row.fields)field.disabled=!row.plan||!row.table;
    if(row.remove)row.remove.disabled=!files;
   }
   add.disabled=!files||rows.length>=3;preview.disabled=busy||!ready();
   stage.disabled=busy||!ready()||!proposal||!proposal.candidates.length||selectedIds().length!==proposal.candidates.length;ack.disabled=busy||!staged;
   download.disabled=busy||!ready()||!staged||!ack.checked;
  }
  function rowMessage(row,message){row.note.textContent=message}
  function resetTarget(row){row.plan=null;row.planPending=false;row.planToken++;row.series.replaceChildren(option('Choose a series…'));resetDeclarations(row)}
  function resetSheet(row){row.selection=null;row.table=null;row.sheetPending=false;row.sheetToken++;row.key.replaceChildren(option('Choose text category…'));row.metric.replaceChildren(option('Choose numeric metric…'));resetDeclarations(row)}
  function selectField(parent,caption,key){
   const label=document.createElement('label'),select=document.createElement('select');select.dataset[key]='';label.append(caption,select);parent.append(label);return select;
  }
  function field(parent,caption,key){
   const label=document.createElement('label'),input=document.createElement('input');input.type='text';input.maxLength=160;input.autocomplete='off';input.dataset[key]='';label.append(caption,input);parent.append(label);return input;
  }
  function addRow(){
   if(rows.length>=3)return;
   const wrap=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent='Target '+(rows.length+1);wrap.append(legend);
   const grid=document.createElement('div');grid.className='pxbGrid';wrap.append(grid);
   const row={wrap,slide:selectField(grid,'Slide','pxbSlide'),series:selectField(grid,'Native series','pxbSeries'),sheet:selectField(grid,'Visible worksheet','pxbSheet'),key:selectField(grid,'Text category column','pxbKey'),metric:selectField(grid,'General numeric metric','pxbMetric'),planToken:0,sheetToken:0,plan:null,selection:null,table:null,planPending:false,sheetPending:false};
   row.fields=[field(grid,'Chart unit','pxbChartUnit'),field(grid,'Source unit','pxbSourceUnit'),field(grid,'Chart period','pxbChartPeriod'),field(grid,'Source period','pxbSourcePeriod')];
   row.note=document.createElement('p');row.note.setAttribute('role','status');wrap.append(row.note);
   resetTarget(row);resetSheet(row);rows.push(row);targets.append(wrap);slideOptions();sheetOptions();
   if(rows.length===3){row.remove=document.createElement('button');row.remove.type='button';row.remove.textContent='Remove third slide';row.remove.onclick=()=>{invalidate('Target removed. Review a fresh batch.');rows=rows.filter(r=>r!==row);wrap.remove();slideOptions();buttons();add.focus()};wrap.append(row.remove)}
   row.slide.onchange=async()=>{
    invalidate('Slide changed. Preview the current mappings again.');resetTarget(row);slideOptions();const n=Number(row.slide.value),file=original,token=row.planToken;
    rowMessage(row,'');if(!n||!file){buttons();return}row.planPending=true;buttons();
    const alive=()=>modal.open&&rows.includes(row)&&original===file&&pptx.files[0]===file&&row.planToken===token&&Number(row.slide.value)===n;
    try{const plan=await PptxRevision.preview(file,n);if(!alive())return;if(plan.identity.kind||plan.valueConstraint||Object.hasOwn(plan.identity,'chartRelId'))throw Error('Choose an ordinary visible single-chart slide.');row.plan=plan;
     const items=plan.series.map(s=>option(s.name,s.id,s.sourceErrors.some(Boolean)||s.values.some(v=>!PptxRevision.validNativeNumber(v))));vals(row.series,items,'Choose a series…');rowMessage(row,'Slide '+n+' verified. Choose a series with finite verified values.')}
    catch(error){if(alive())rowMessage(row,msg(error))}
    finally{if(alive()){row.planPending=false;buttons()}}
   };
   row.sheet.onchange=async()=>{
    invalidate('Worksheet changed. Preview the current mappings again.');resetSheet(row);const picked=sheetCatalog?.sheets.find(s=>s.sheetId===row.sheet.value&&s.selectable),file=source,token=row.sheetToken;
    rowMessage(row,'');if(!picked||!file){buttons();return}row.sheetPending=true;buttons();
    const alive=()=>modal.open&&rows.includes(row)&&source===file&&xlsx.files[0]===file&&row.sheetToken===token&&row.sheet.value===picked.sheetId;
    try{const table=await PptxNativeWorkbook.readSelected(file,picked);if(!alive())return;row.selection=picked;row.table=table;
     vals(row.key,table.headers.map((h,i)=>option(h,h,!table.types.every(r=>r[i]==='text'))),'Choose text category…');
     vals(row.metric,table.headers.map((h,i)=>option(h,h,!table.types.every(r=>r[i]==='numeric'))),'Choose numeric metric…');rowMessage(row,table.rows.length+' verified worksheet rows. Confirm columns, unit and period.')}
    catch(error){if(alive())rowMessage(row,msg(error))}
    finally{if(alive()){row.sheetPending=false;buttons()}}
   };
   for(const control of [row.series,row.key,row.metric,...row.fields])control.oninput=()=>{invalidate('Mapping or declaration changed. Preview again.');buttons()};
   return row;
  }
  function resetRows(){for(const r of rows){r.planToken++;r.sheetToken++}rows=[];targets.replaceChildren();addRow();addRow();buttons()}
  pptx.onchange=async()=>{
   invalidate('Original file changed. All targets and approvals have been reset.');const picked=pptx.files[0],token=++originalEpoch;original=null;slideChoices=[];resetRows();pptxStatus.textContent='Inspecting original locally…';if(!picked){pptxStatus.textContent='Choose the original presentation.';return}
   const alive=()=>modal.open&&token===originalEpoch&&pptx.files[0]===picked;
   try{const inspected=await PptxImport.inspect(picked);if(!alive())return;slideChoices=inspected.slides.map(s=>({index:s.index,title:s.title,eligible:!!s.project&&!s.project.skipPresentation&&['bar','horizontal','line'].includes(s.project.type)}));original=picked;slideOptions();pptxStatus.textContent=slideChoices.filter(s=>s.eligible).length+' potential visible chart slides. Exact identities are verified when selected.'}
   catch(error){if(alive())pptxStatus.textContent=msg(error)}finally{if(alive())buttons()}
  };
  xlsx.onchange=async()=>{
   invalidate('Source file changed. All targets and approvals have been reset.');const picked=xlsx.files[0],token=++sourceEpoch;source=null;sheetCatalog=null;resetRows();xlsxStatus.textContent='Inspecting workbook locally…';if(!picked){xlsxStatus.textContent='Choose one current workbook.';return}
   const alive=()=>modal.open&&token===sourceEpoch&&xlsx.files[0]===picked;
   try{const inspected=await PptxNativeWorkbook.inspect(picked);if(!alive())return;source=picked;sheetCatalog=inspected;sheetOptions();xlsxStatus.textContent=inspected.sheets.filter(s=>s.selectable).length+' visible worksheets. Choose a worksheet for each target separately.'}
   catch(error){if(alive())xlsxStatus.textContent=msg(error)}finally{if(alive())buttons()}
  };
  add.onclick=()=>{if(add.disabled)return;invalidate('Choose all three targets and preview fresh mappings.');const row=addRow();buttons();row.slide.focus()};
  function snapshot(){return {epoch,original,source,targets:structuredClone(currentTargets())}}
  function alive(s){return modal.open&&s.epoch===epoch&&s.original===original&&s.source===source&&pptx.files[0]===original&&xlsx.files[0]===source&&ready()&&same(s.targets,currentTargets())}
  preview.onclick=async()=>{
   if(preview.disabled)return;invalidate('Verifying all selected mappings locally…');const snap=snapshot();busy=true;buttons();
   try{const out=await PptxNativeXlsxBatch.preview(snap.original,snap.source,snap.targets);if(!alive(snap))return;proposal=out;review.hidden=false;
    for(const target of out.targets){
     const heading=document.createElement('h3');heading.textContent='Slide '+target.identity.slideNumber+' · '+target.mapping.seriesName+' · '+target.selection.name;candidates.append(heading);
     const summary=document.createElement('p');summary.textContent=target.matched+' matched · '+target.changed+' changed · '+target.unchanged+' unchanged. '+target.mapping.chartUnit+' · '+target.mapping.chartPeriod;candidates.append(summary);
     for(const cell of out.candidates.filter(c=>c.slideNumber===target.identity.slideNumber)){
      const label=document.createElement('label'),check=document.createElement('input'),text=document.createElement('span'),detail=document.createElement('small');
      label.className='pxbCheck';check.type='checkbox';check.value=cell.id;check.checked=false;
      const summary=document.createElement('strong');summary.textContent=cell.category+': '+cell.before+' → '+cell.after;
      detail.textContent=cell.worksheet+' · record '+cell.sourceRecord+' · '+cell.sourceHeader+' · '+cell.raw;
      text.append(summary,detail);label.append(check,text);candidates.append(label);
      check.onchange=()=>{epoch++;busy=false;clearFinal();feedback('Approve every changed cell, then stage the complete batch.');buttons()};
     }
    }
    feedback(out.candidates.length+' exact proposed cells. No values have been changed.',true);
   }catch(error){if(alive(snap))feedback('Batch held: '+msg(error),true)}
   finally{if(alive(snap)){busy=false;buttons()}}
  };
  stage.onclick=async()=>{
   if(stage.disabled||!proposal)return;const snap=snapshot(),reviewed=proposal,ids=selectedIds();clearFinal();busy=true;buttons();
   try{const out=await PptxNativeXlsxBatch.stageSelection(snap.original,snap.source,snap.targets,reviewed,ids);if(!alive(snap)||proposal!==reviewed||!same(ids,selectedIds()))return;staged=out;final.hidden=false;const name=original.name.split(/[\\/]/).at(-1);
    finalText.textContent='File: '+name+' · Workbook: '+source.name.split(/[\\/]/).at(-1)+' · Slides '+snap.targets.map(t=>t.identity.slideNumber).join(', ')+' · '+ids.length+' reviewed cells. Matching units and periods are user-confirmed, not independently verified. Source labels and other content remain unchanged. Confirm their wording is still accurate.';
    feedback('One atomic batch staged. Original files unchanged.');}
   catch(error){if(alive(snap)){invalidate('Batch held: '+msg(error));buttons();status.focus()}}
   finally{if(alive(snap)){busy=false;buttons();if(staged)ack.focus({preventScroll:true});if(staged)ack.scrollIntoView({block:'nearest'})}}
  };
  ack.onchange=()=>{if(busy){epoch++;busy=false;clearFinal();feedback('Approval changed. Stage again before downloading.')}buttons()};
  download.onclick=async()=>{
   if(download.disabled||!proposal||!staged)return;const snap=snapshot(),reviewed=proposal,approved=staged,ids=selectedIds();busy=true;buttons();feedback('Verifying every approved target and creating one copy…',true);
   const approvedNow=()=>alive(snap)&&proposal===reviewed&&staged===approved&&ack.checked&&same(ids,selectedIds());
   try{const JSZip=await localZip();if(!approvedNow())return;const result=await PptxNativeXlsxBatch.reviseBatch(snap.original,snap.source,snap.targets,reviewed,approved,{approveBatch:true,JSZip});if(!approvedNow())return;
    const url=URL.createObjectURL(result.file),a=document.createElement('a');a.href=url;a.download=snap.original.name.split(/[\\/]/).at(-1).replace(/\.pptx$/i,'')+'-revised-xlsx-batch.pptx';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
    invalidate('One revised copy downloaded. '+result.verifiedUnchangedParts+' untouched presentation parts verified byte-for-byte. Original files unchanged.');buttons();status.focus();status.scrollIntoView({block:'nearest'});
   }catch(error){if(approvedNow()){invalidate('Batch refused; no file created. '+msg(error));buttons();status.focus()}}
   finally{if(alive(snap)){busy=false;buttons()}}
  };
  q('[data-pxb-close]').onclick=()=>modal.close();modal.addEventListener('close',()=>{epoch++;originalEpoch++;sourceEpoch++;for(const r of rows){r.planToken++;r.sheetToken++}original=null;source=null;proposal=null;staged=null;modal.remove()});
  resetRows();modal.showModal();buttons();pptx.focus();
 }
 window.PptxXlsxBatchUI={open:openTab};if(new URLSearchParams(location.search).get('revise')==='xlsx-batch'&&location.hash==='#studio')dialog();
})();
