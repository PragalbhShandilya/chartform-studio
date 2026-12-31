// Explicit local grouped and selected-wide source coverage. Never write the project, recovery,
// source, export state or prior review authorization.
(function(root){
'use strict';
const labels={'verified':'Verified snapshot','different-source-bytes':'Different source bytes','source-name-mismatch':'Different filename','period-mismatch':'Period mismatch','inconsistent-record':'Inconsistent retained record','source-reconstruction-held':'Reconstruction held','unsupported':'Unsupported','no-evidence':'No supported snapshot evidence'};
const relation={match:'Match',different:'Different',unknown:'Unknown','not-reviewed':'Not reviewed',matches:'Matches',held:'Held','internally-consistent':'Internally consistent',inconsistent:'Inconsistent',none:'None'};
const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=String(text);return n};
function open(capture){
 if(document.getElementById('snapshotCoverageDialog'))return;
 const d=document.createElement('dialog');d.id='snapshotCoverageDialog';d.className='known-wb-dialog snapshot-coverage-dialog';d.setAttribute('aria-labelledby','snapshotCoverageTitle');
 d.innerHTML='<header class="comparison-header"><h2 id="snapshotCoverageTitle">Snapshot coverage</h2><button type="button" data-close>Close</button></header><div class="snapshot-coverage-body"><p>Compare retained grouped charts and selected wide-report metrics with one intended local CSV snapshot. Choose the visible slides that should share this source and declare its reporting period.</p><div class="snapshot-source-fields"><label>Local CSV<input type="file" accept=".csv,text/csv" data-file></label><label>Intended reporting period<input data-period maxlength="160" placeholder="FY2026 Q1"></label></div><fieldset data-scope><legend>Select 2–10 visible slides</legend><div data-choices></div><p data-count role="status"></p></fieldset><p data-status role="status">Choose the slides, file and period.</p><button type="button" class="primary" data-check disabled>Review snapshot coverage</button><section data-result hidden aria-label="Snapshot coverage results"><h3 data-total></h3><p data-intended></p><div data-rows class="snapshot-coverage-rows"></div><p class="export-option-hint">Matching bytes and recomputed values do not authenticate source truth or the declared reporting period. Different source bytes do not establish that a chart is stale. Wide charts verify only their own selected metric and category, not the original two-metric plan or other fields. This review does not refresh charts or block export.</p></section></div>';
 document.body.append(d);d.showModal();
 const get=x=>d.querySelector(x),file=get('[data-file]'),period=get('[data-period]'),choices=get('[data-choices]'),count=get('[data-count]'),status=get('[data-status]'),check=get('[data-check]'),result=get('[data-result]'),rows=get('[data-rows]'),total=get('[data-total]'),intended=get('[data-intended]');
 let target=null,epoch=0,busy=false,receipt=null,stale=false,timer=null,boxes=[];
 const connected=()=>d.isConnected&&d.open&&[file,period,choices,count,status,check,result,rows,total,intended,...boxes].every(n=>n.isConnected&&d.contains(n));
 const selected=()=>boxes.filter(b=>b.checked).map(b=>Number(b.value));
 const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
 const owner=()=>{try{return connected()&&!stale&&target?.valid()===true}catch{return false}};
 function clear(){receipt=null;result.hidden=true;rows.replaceChildren();total.textContent='';intended.textContent=''}
 function sync(){const n=selected().length,visible=target?.slides.filter(x=>!x.hidden).length??0,hidden=(target?.slides.length??0)-visible;count.textContent=n+' selected · '+(visible-n)+' other visible excluded · '+hidden+' hidden excluded';check.disabled=!owner()||busy||n<2||n>10||!file.files[0]||!period.value.trim();for(const b of boxes)b.disabled=stale||n>=10&&!b.checked}
 function invalidate(){epoch++;busy=false;clear();sync()}
 function expire(){if(stale)return;stale=true;epoch++;busy=false;clear();status.textContent='Deck or review scope changed. Close and reopen Snapshot coverage.';file.disabled=true;period.disabled=true;sync()}
 const routeChanged=()=>expire();
 function draw(r){
  total.textContent=r.verified+' of '+r.scope.included+' verified snapshots';
  intended.textContent='Intended: '+r.intended.name+' · '+r.intended.period+' · '+r.intended.rowCount+' decoded records · SHA-256 '+r.intended.sha256;
  for(const item of r.rows){
   const card=document.createElement('article');card.className='snapshot-status-card';card.dataset.coverageSlide=String(item.slide);card.dataset.coverageStatus=item.status;
   const wide=item.profile==='wide-selected-metric';
   if(wide)card.dataset.coverageProfile=item.profile;
   card.append(el('h4','Slide '+item.slide+' · '+item.title),el('strong',wide&&item.status==='verified'?'Verified selected metric':labels[item.status]),el('p',item.reason));
   const dl=document.createElement('dl');for(const [k,v] of [['Retained audit',item.audit],['Source bytes',item.bytes],['Filename',item.name],['Declared period',item.period],['Reconstruction',item.recomputation]])dl.append(el('dt',k),el('dd',relation[v]));
   card.append(dl);
   if(item.recorded){const details=document.createElement('details');details.append(el('summary','Recorded source evidence'),el('p',item.recorded.name+' · '+item.recorded.period+' · '+item.recorded.metric+' · '+item.recorded.unit),el('p','SHA-256 '+item.recorded.sha256+' · '+item.recorded.rowCount+' decoded records'));if(wide){details.append(el('p','Stored measure: '+item.recorded.unit+' × '+item.recorded.scale.toLocaleString('en-US')+' · category '+item.recorded.category+' (column '+item.recorded.categoryColumn+') · metric column '+item.recorded.metricColumn));}card.append(details)}
   if(item.coverage){const a=item.coverage;if(wide){card.append(el('p',a.observed+' observed values · '+a.zero+' zero values · '+a.missing+' missing values'),el('p','Decoded CSV records '+a.recordOrdinals[0]+'–'+a.recordOrdinals.at(-1)+' (header = 1, not physical lines)'))}else card.append(el('p',a.numericRows+' numeric records · '+a.zeroRecords+' zero records · '+a.blankRows+' blank records · '+a.blankCells+' all-blank cells · '+a.absentCells+' absent cells'))}
   rows.append(card);
  }
  result.hidden=false;
 }
 try{
  target=capture(d);
  target.slides.forEach((s,index)=>{if(s.hidden)return;const label=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.value=String(index);box.dataset.slide=String(index+1);label.append(box,el('span','Slide '+(index+1)+' · '+s.name));choices.append(label);boxes.push(box)});
 }catch(e){expire();status.textContent=e.message||'Current local deck is unavailable.'}
 for(const field of [file,period,...boxes])field.addEventListener(field===period?'input':'change',()=>{invalidate();if(!stale)status.textContent='Ready when the slides, file and period are selected.'});
 check.onclick=async()=>{
  invalidate();if(check.disabled)return;const id=epoch,chosen=selected(),source=file.files[0],declared=period.value;
  busy=true;status.textContent='Reviewing exact local snapshot coverage…';sync();
  const current=()=>id===epoch&&owner()&&file.files[0]===source&&period.value===declared&&same(chosen,selected());
  try{
   const r=await root.ChartformSnapshotCoverage.review(target.slides,chosen,source,declared,current);
   if(!current()||!root.ChartformSnapshotCoverage.isCurrent(r)){if(id===epoch)expire();return}
   receipt=r;draw(r);status.textContent='Read-only review complete.';
  }catch(e){if(id!==epoch)return;clear();if(!owner())expire();else status.textContent='Held: '+(e.message||'Source review could not verify the selected snapshot.')}
  finally{if(id===epoch){busy=false;sync()}}
 };
 get('[data-close]').onclick=()=>d.close();
 d.onclose=()=>{epoch++;clearInterval(timer);root.removeEventListener('hashchange',routeChanged);clear();d.remove()};
 root.addEventListener('hashchange',routeChanged);
 timer=setInterval(()=>{if(!d.open||stale)return;if(!owner()||receipt&&!root.ChartformSnapshotCoverage.isCurrent(receipt))expire()},400);
 sync();file.focus();
}
root.ChartformSnapshotCoverageUI=Object.freeze({open});
})(globalThis);
