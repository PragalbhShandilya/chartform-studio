// Calculated Excel executive facts: explicit exact original XLSX, read-only.
(function(root){
'use strict';
const text=(tag,value)=>{const n=document.createElement(tag);n.textContent=String(value);return n},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function open(capture){
 if(document.getElementById('calculatedSummaryDialog')||document.getElementById('executiveSummaryDialog'))return;
 const d=document.createElement('dialog');d.id='calculatedSummaryDialog';d.className='known-wb-dialog snapshot-coverage-dialog executive-summary-dialog';d.setAttribute('aria-labelledby','calculatedSummaryTitle');
 d.innerHTML='<header class="comparison-header"><h2 id="calculatedSummaryTitle">Calculated summary draft</h2><button type="button" data-close>Close</button></header><div class="snapshot-coverage-body"><p>Draft one exact fact from a local calculated chart. Supply its original workbook to recheck the recorded result; nothing is saved.</p><fieldset><legend>Original calculated source</legend><label>Physical slide<select data-slide></select></label><p data-basis></p><label>Original exact XLSX<input type="file" accept=".xlsx" data-file disabled></label><label>Exact source column B heading<input data-b maxlength="120" disabled></label><label>Exact source column C heading<input data-c maxlength="120" disabled></label><label>Fact type<select data-mode disabled><option value="reported-value">Reported value</option><option value="absolute-change">Signed absolute change (to − from)</option></select></label><label>Category / from<select data-first disabled></select></label><label data-last-label hidden>To category<select data-last disabled></select></label><label class="executive-ack"><input type="checkbox" data-confirm disabled>Confirm this exact recorded source, calculation, units, scale, period and selected D cell(s).</label></fieldset><p data-status role="status">Choose a visible calculated Excel chart.</p><button type="button" class="primary" data-review disabled>Review original workbook and draft</button><section data-result hidden aria-label="Read-only calculated executive summary draft"><h3>Read-only calculated narrative</h3><div class="snapshot-coverage-rows" data-sentences></div><p class="export-option-hint">The original local file bytes match the recorded source and its calculations were independently recomputed. This is historical consistency, not source authenticity, current truth or cache freshness. Displayed approximations are marked. This draft cannot add a slide or export.</p></section></div>';
 document.body.append(d);d.showModal();
 const q=k=>d.querySelector('[data-'+k+']'),slide=q('slide'),file=q('file'),b=q('b'),c=q('c'),mode=q('mode'),first=q('first'),last=q('last'),confirm=q('confirm'),basisText=q('basis'),status=q('status'),review=q('review'),result=q('result'),sentences=q('sentences'),inputs=[slide,file,b,c,mode,first,last,confirm],controls=[...inputs,basisText,status,review,result,sentences];
 let target=null,selectedBasis=null,epoch=0,stale=false,busy=false,receipt=null,timer=null;
 const intact=()=>d.open&&d.isConnected&&controls.every(n=>n.isConnected&&d.contains(n));
 const owner=()=>{try{return intact()&&!stale&&target?.valid()===true}catch{return false}};
 function clear(){receipt=null;result.hidden=true;sentences.replaceChildren()}
 function populate(el,items,label){el.replaceChildren(new Option(label,''));for(const [i,label] of items)el.append(new Option(label,String(i)));el.disabled=items.length===0}
 function basisFor(p){
  const a=p?.queryAudit?.calculatedWorksheet;
  if(!a||a.kind!=='reviewed-recomputed-d-column'||p.type!=='bar'||p.motion!=='none'||p.skipPresentation||!Array.isArray(p.headers)||p.headers.length!==2||!Array.isArray(p.rows)||p.rows.length!==a.rowCount||p.headers[0]!==a.categoryHeader||p.headers[1]!==a.metricHeader||!p.rows.every(r=>Array.isArray(r)&&r.length===2&&typeof r[0]==='string')||!['add','subtract','sum'].includes(a.operation))throw Error('Unsupported calculated chart.');
  return {measure:a.metricHeader,unit:a.unit,scale:a.scale,period:a.period,profile:a.profile,sheet:a.sheet,operation:a.operation,sourceSHA256:a.sourceSHA256,sourceBytes:a.sourceBytes}
 }
 function resetChart(){
  selectedBasis=null;file.value=b.value=c.value='';mode.value='reported-value';q('last-label').hidden=true;
  confirm.checked=false;for(const n of [file,b,c,mode,first,last,confirm])n.disabled=true;
  basisText.textContent='';populate(first,[],'Choose physical D cell');populate(last,[],'Choose physical D cell');
  if(!/^\d+$/.test(slide.value))return;
  try{const p=target.slides[Number(slide.value)].project,bb=basisFor(p);selectedBasis=bb;basisText.textContent=bb.measure+' · '+bb.operation+' · '+bb.unit+' × '+String(bb.scale)+' stored units · '+bb.period+' · '+bb.profile+' / '+bb.sheet;
   const rows=p.rows.map((r,i)=>[i,r[0]+' · D'+(i+2)]);populate(first,rows,'Choose physical D cell');populate(last,rows,'Choose physical D cell');for(const n of [file,b,c,mode,confirm])n.disabled=false;
  }catch{basisText.textContent='Unsupported calculated chart; choose another visible calculated chart.'}
 }
 function read(){
  if(!owner()||!selectedBasis||!file.files[0]||!confirm.checked||!/^\d+$/.test(slide.value)||!/^\d+$/.test(first.value)||mode.value==='absolute-change'&&!/^\d+$/.test(last.value)||![b.value,c.value].every(v=>v&&v.trim()===v&&v.length<=120)||!['reported-value','absolute-change'].includes(mode.value))return null;
  const slideIndex=Number(slide.value),p=target.slides[slideIndex].project,indices=[Number(first.value)];if(mode.value==='absolute-change')indices.push(Number(last.value));
  if(indices.some(i=>i>=p.rows.length)||indices.length===2&&indices[0]===indices[1])return null;
  return {file:file.files[0],headers:[p.headers[0],b.value,c.value,p.headers[1]],fact:{slideIndex,mode:mode.value,series:{columnIndex:1,header:p.headers[1]},points:indices.map(rowIndex=>({rowIndex,category:p.rows[rowIndex][0],cell:'D'+(rowIndex+2)})),basis:{...selectedBasis},confirmed:true},rowCount:p.rows.length}
 }
 const equal=(a,b)=>!!a&&!!b&&a.file===b.file&&same(a.headers,b.headers)&&same(a.fact,b.fact)&&a.rowCount===b.rowCount;
 function sync(){try{review.disabled=busy||!read()}catch{review.disabled=true}}
 function changed(reconfirm=true){epoch++;busy=false;clear();if(reconfirm)confirm.checked=false;if(!stale)status.textContent='Review the exact original workbook and selected D fact.';sync()}
 function expire(){if(stale)return;stale=true;epoch++;busy=false;clear();status.textContent='Deck or review scope changed. Close and reopen Calculated summary draft.';for(const n of inputs)n.disabled=true;review.disabled=true}
 const routeChanged=()=>expire();
 try{target=capture(d);populate(slide,target.slides.flatMap((s,i)=>{if(s.hidden)return [];try{basisFor(s.project);return [[i,'Slide '+(i+1)+' · '+s.name]]}catch{return []}}),'Choose calculated chart');resetChart()}
 catch{expire();status.textContent='Current local calculated deck unavailable.'}
 slide.onchange=()=>{resetChart();changed()};
 mode.onchange=()=>{q('last-label').hidden=mode.value!=='absolute-change';changed()};
 for(const n of [file,first,last])n.onchange=()=>changed();
 for(const n of [b,c])n.oninput=()=>changed();
 confirm.onchange=()=>changed(false);
 review.onclick=async()=>{
  if(review.disabled)return;const values=read();if(!values)return;const id=++epoch;busy=true;clear();sync();status.textContent='Independently checking the original workbook locally…';
  const current=()=>id===epoch&&owner()&&equal(read(),values);
  try{const ins=await root.ChartformCalculatedWorksheetReview.inspectReview(values.file);if(!current())throw Error('Selection changed');
   const f=values.fact,bb=f.basis,raw=JSON.stringify({selection:ins.selection,headers:values.headers,fields:values.headers.slice(1).map(column=>({column,unit:bb.unit,scale:bb.scale,period:bb.period})),rowCount:values.rowCount,operation:bb.operation});
   const draft=await root.ChartformCalculatedExecutiveDraft.review(target.slides,f,values.file,raw,current);
   if(!current()||draft.status!=='read-only-draft'||!root.ChartformCalculatedExecutiveDraft.isCurrent(draft))throw Error('Held');
   const card=text('article','');card.className='snapshot-status-card';card.append(text('h4','Slide '+draft.slideNumber+' · '+draft.title),text('p',draft.text));
   const detail=text('details','');detail.append(text('summary','Recorded source and exact arithmetic'),text('p','Recorded source SHA-256 '+draft.basis.sourceSHA256),text('p','Exact result '+draft.result.exact.numerator+' / '+draft.result.exact.denominator+(draft.result.displayApproximate?' · Display rounded (≈)':' · Exact display')));
   for(const point of draft.points)detail.append(text('p',point.category+' · '+point.cell+' · exact stored value '+point.canonicalStoredValue));
   card.append(detail);sentences.append(card);receipt=draft;result.hidden=false;status.textContent='Original exact source reviewed. Read-only draft complete.';
  }catch{if(id===epoch&&d.open){clear();if(!owner())expire();else status.textContent='Held: choose the exact original compatible workbook and matching declarations again.'}}
  finally{if(id===epoch){busy=false;sync()}}
 };
 q('close').onclick=()=>d.close();
 d.onclose=()=>{epoch++;clearInterval(timer);root.removeEventListener('hashchange',routeChanged);clear();file.value=b.value=c.value='';d.remove()};
 root.addEventListener('hashchange',routeChanged);
 timer=setInterval(()=>{if(!d.open||stale)return;if(!owner()||receipt&&!root.ChartformCalculatedExecutiveDraft.isCurrent(receipt))expire()},400);
 sync();slide.focus();
}
root.ChartformCalculatedSummaryUI=Object.freeze({open});
})(globalThis);
