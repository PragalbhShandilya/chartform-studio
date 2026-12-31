// Fixed neutral local narrative review; no deck writes or persistent summary.
(function(root){
'use strict';
const text=(tag,value)=>{const el=document.createElement(tag);el.textContent=String(value);return el};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function open(capture){
 if(document.getElementById('executiveSummaryDialog'))return;
 const d=document.createElement('dialog');d.id='executiveSummaryDialog';d.className='known-wb-dialog snapshot-coverage-dialog executive-summary-dialog';d.setAttribute('aria-labelledby','executiveSummaryTitle');
 d.innerHTML='<header class="comparison-header"><h2 id="executiveSummaryTitle">Executive summary draft</h2><button type="button" data-close>Close</button></header><div class="snapshot-coverage-body"><p>Draft two neutral facts from two existing local charts. Choose exact chart points and confirm each retained basis. Review the facts first, then optionally add a read-only summary at the end.</p><div class="snapshot-coverage-rows" data-slots></div><p data-status role="status">Choose two different visible source-backed slides.</p><button type="button" class="primary" data-review disabled>Review both facts</button><section data-result hidden aria-label="Reviewed executive summary draft"><h3>Read-only narrative draft</h3><div class="snapshot-coverage-rows" data-sentences></div><p class="export-option-hint">Historical retained audit consistency only. Original source bytes and truth are not independently verified. Values use exact stored-decimal arithmetic; displayed approximations are marked. Nothing is saved until you explicitly add the summary.</p><div data-native-action hidden><label class="executive-ack"><input type="checkbox" data-confirm-add>Approve both facts and add a source-bound summary slide at the end. Changed sources will require a new review. Export is unavailable for this slide.</label><button type="button" class="primary" data-add disabled>Add executive summary slide</button></div></section></div>';
 document.body.append(d);d.showModal();
 const q=name=>d.querySelector('[data-'+name+']'),slots=q('slots'),status=q('status'),reviewBtn=q('review'),result=q('result'),sentences=q('sentences');
 let target=null,epoch=0,stale=false,receipt=null,fields=[],timer=null;
 const intact=()=>d.open&&d.isConnected&&[slots,status,reviewBtn,result,sentences,...fields.flatMap(f=>[f.slide,f.series,f.mode,f.first,f.last,f.confirm,f.basis,f.message])].every(n=>n.isConnected&&d.contains(n));
 const owner=()=>{try{return intact()&&!stale&&target?.valid()===true}catch{return false}};
 function clear(){receipt=null;result.hidden=true;sentences.replaceChildren();q('confirm-add').checked=false;q('add').disabled=true;q('native-action').hidden=true}
 function clearOptions(select,label){select.replaceChildren(new Option(label,''));select.disabled=true}
 function populate(select,values,label){clearOptions(select,label);for(const [index,value] of values)select.append(new Option(value,String(index)));select.disabled=false}
 function basisFor(p){
  // Source options are only a convenience. The independently accepted
  // narrative core re-verifies full profile, all values and literal bindings.
  if(p?.queryAudit?.wideReport){const a=root.ChartformWideReport.verifyRetainedMetric(p),m=a.mapping;return {measure:m.metric.measure,unit:m.metric.unit,scale:m.metric.scale,period:m.period,snapshot:m.snapshot}}
  if(p?.queryAudit?.longPivot){const a=root.ChartformLongDataPivotRefresh.verifyProject(p),m=a.mapping;return {measure:m.metricHeader,unit:m.unit,scale:1,period:m.period,snapshot:a.source.name}}
  throw Error('No supported retained local grouped or wide evidence.')
 }
 function data(f){
  f.confirm.checked=false;f.confirm.disabled=true;f.selectedBasis=null;f.basis.textContent='';clearOptions(f.series,'Choose exact series');clearOptions(f.first,'Choose category');clearOptions(f.last,'Choose second category');f.mode.disabled=true;f.message.textContent='Choose a visible source-backed chart.';
  if(!/^\d+$/.test(f.slide.value))return;
  const slide=target.slides[Number(f.slide.value)],p=slide.project;
  try{
   const basis=basisFor(p);f.selectedBasis=basis;f.basis.textContent=basis.measure+' · '+basis.unit+' × '+basis.scale.toLocaleString('en-US')+' stored units · '+basis.period+' · '+basis.snapshot;
   populate(f.series,p.headers.slice(1).map((h,i)=>[i+1,h]),'Choose exact series');const labels=p.rows.map((r,i)=>[i,r[0]]);populate(f.first,labels,'Choose category');populate(f.last,labels,'Choose second category');f.mode.disabled=false;f.confirm.disabled=false;f.message.textContent='Select the literal stored chart points.';
  }catch{f.message.textContent='Unsupported or inconsistent retained local source evidence.'}
 }
 function read(){
  if(!owner()||fields.length!==2||fields.some(f=>!f.selectedBasis||!f.confirm.checked||!/^\d+$/.test(f.slide.value)||!/^\d+$/.test(f.series.value)||!/^\d+$/.test(f.first.value)||f.mode.value==='absolute-change'&&!/^\d+$/.test(f.last.value)))return null;
  const scope=fields.map(f=>Number(f.slide.value));if(scope[0]===scope[1])return null;
  const facts=fields.map((f,i)=>{
   const p=target.slides[scope[i]].project,ci=Number(f.series.value),indexes=[Number(f.first.value)];if(f.mode.value==='absolute-change')indexes.push(Number(f.last.value));
   if(indexes.some(x=>x>=p.rows.length)||ci<1||ci>=p.headers.length||indexes.length===2&&indexes[0]===indexes[1])return null;
   return {slideIndex:scope[i],mode:f.mode.value,series:{columnIndex:ci,header:p.headers[ci]},points:indexes.map(rowIndex=>({rowIndex,category:p.rows[rowIndex][0]})),basis:{...f.selectedBasis},confirmed:f.confirm.checked};
  });
  return facts.every(Boolean)?{scope,facts}:null
 }
 function sync(){try{reviewBtn.disabled=!read()}catch{reviewBtn.disabled=true}}
 function changed(){epoch++;clear();if(!stale)status.textContent='Review both exact selected facts and confirmed basis.';sync()}
 function expire(){if(stale)return;stale=true;epoch++;clear();status.textContent='Deck or review scope changed. Close and reopen Executive summary draft.';for(const f of fields)for(const e of [f.slide,f.series,f.mode,f.first,f.last,f.confirm])e.disabled=true;reviewBtn.disabled=true}
 const routeChanged=()=>expire();
 function row(fact){
  const box=text('article','');box.className='snapshot-status-card';box.dataset.factSlide=String(fact.slideNumber);box.dataset.factProfile=fact.profile;
  box.append(text('h4','Slide '+fact.slideNumber+' · '+fact.title),text('p',fact.text));
  const detail=text('details','');detail.append(text('summary','Recorded source and exact arithmetic'),text('p',fact.recordedSource.name+' · SHA-256 '+fact.recordedSource.sha256),text('p','Exact result '+fact.result.exact.numerator+' / '+fact.result.exact.denominator+(fact.result.displayApproximate?' · Display rounded (≈)':' · Exact display')));
  for(const point of fact.points){
   const s=point.source;detail.append(text('p',point.category+' · '+point.header+' · stored chart row '+point.storedRow+', column '+point.storedColumn+' · exact stored value '+point.canonicalStoredValue),text('p','Original CSV category column '+s.categoryColumn+(s.seriesColumn?' · series column '+s.seriesColumn:'')+' · metric column '+s.metricColumn+' · decoded record ordinals '+s.recordOrdinals.join(', ')),text('p',s.basis));
  }
  box.append(detail);sentences.append(box);
 }
 try{
  target=capture(d);
  for(let i=0;i<2;i++){
   const box=document.createElement('fieldset');box.dataset.factSlot=String(i);box.innerHTML='<legend>Fact '+(i+1)+'</legend><label>Physical slide<select data-slide></select></label><p data-message></p><label>Series<select data-series disabled></select></label><label>Fact type<select data-mode disabled><option value="reported-value">Reported value</option><option value="absolute-change">Signed absolute change (to − from)</option></select></label><label>Category / from<select data-first disabled></select></label><label data-last-label hidden>To category<select data-last disabled></select></label><p data-basis></p><label class="executive-ack"><input type="checkbox" data-confirm disabled>Confirm this exact retained measure, unit, scale, period and snapshot.</label>';
   const f={slide:box.querySelector('[data-slide]'),series:box.querySelector('[data-series]'),mode:box.querySelector('[data-mode]'),first:box.querySelector('[data-first]'),last:box.querySelector('[data-last]'),confirm:box.querySelector('[data-confirm]'),basis:box.querySelector('[data-basis]'),message:box.querySelector('[data-message]')};
   populate(f.slide,target.slides.flatMap((s,j)=>s.hidden?[]:[[j,'Slide '+(j+1)+' · '+s.name]]),'Choose physical slide');
   fields.push(f);slots.append(box);data(f);
   f.slide.onchange=()=>{data(f);changed()};f.mode.onchange=()=>{box.querySelector('[data-last-label]').hidden=f.mode.value!=='absolute-change';f.confirm.checked=false;changed()};
   for(const e of [f.series,f.first,f.last])e.onchange=()=>{f.confirm.checked=false;changed()};f.confirm.onchange=changed;
  }
 }catch(e){expire();status.textContent=e.message||'Current local deck unavailable.'}
 reviewBtn.onclick=()=>{
  changed();const values=read();if(!values)return;
  const id=epoch,current=()=>id===epoch&&owner()&&same(read(),values);
  const r=root.ChartformExecutiveSummary.review(target.slides,values.scope,values.facts,current);
  if(!current()||r.status!=='review-required'||!root.ChartformExecutiveSummary.isCurrent(r)){clear();if(!owner())expire();else status.textContent='Held: '+(r.reason||'Current source evidence is unavailable.');return}
  receipt=r;for(const fact of r.sentences)row(fact);result.hidden=false;status.textContent='Read-only draft complete.';q('native-action').hidden=!target.add;
 };
 q('confirm-add').onchange=()=>{q('add').disabled=!q('confirm-add').checked||!receipt||!root.ChartformExecutiveSummary.isCurrent(receipt)};
 q('add').onclick=async()=>{
  const approved=q('confirm-add').checked,prior=receipt,values=read(),id=epoch;
  const current=()=>approved&&q('confirm-add').checked&&id===epoch&&owner()&&receipt===prior&&root.ChartformExecutiveSummary.isCurrent(prior)&&same(read(),values);
  if(!target.add||!prior||!values||!current())return;
  q('add').disabled=true;
  try{
   // Distinct wrappers avoid superseding the authentic read-only receipt.
   const portable=await root.ChartformExecutiveSummaryPortable.reviewCreation(target.slides.map(s=>({...s})),values.scope,values.facts,current);
   if(!current()||portable.status!=='review-required'||!root.ChartformExecutiveSummaryPortable.isCurrentCreation(portable))throw Error('Source binding changed or is ambiguous. Review again.');
   if(target.add(portable)!==true)throw Error('Summary slide could not be added.');
   d.close();
  }catch(error){if(d.open){clear();status.textContent=error.message||'Summary could not be added. Review again.'}}
 };
 q('close').onclick=()=>d.close();
 d.onclose=()=>{epoch++;clearInterval(timer);root.removeEventListener('hashchange',routeChanged);clear();d.remove()};
 root.addEventListener('hashchange',routeChanged);
 timer=setInterval(()=>{if(!d.open||stale)return;if(!owner()||receipt&&!root.ChartformExecutiveSummary.isCurrent(receipt))expire()},400);
 sync();fields[0]?.slide.focus()
}
root.ChartformExecutiveSummaryUI=Object.freeze({open});
})(globalThis);
