// Explicit original calculated workbook source coverage; always read-only.
(function(root){
'use strict';
const labels={verified:'Verified recorded snapshot','different-source-bytes':'Different source bytes','period-mismatch':'Period mismatch','basis-mismatch':'Unit or scale mismatch','source-reconstruction-held':'Reconstruction held','inconsistent-record':'Inconsistent retained record',unsupported:'Unsupported','no-evidence':'No calculated snapshot evidence'};
const relation={match:'Match',different:'Different',unknown:'Unknown','not-reviewed':'Not reviewed',matches:'Matches',held:'Held',reconstructed:'Reconstructed','metadata-only':'Metadata only',unverified:'Unverified',inconsistent:'Inconsistent',none:'None','not-recorded':'Not recorded','inconsistent-size':'Inconsistent size'};
const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=String(text);return n},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function open(capture){
 if(document.getElementById('calculatedSourceCoverageDialog')||document.getElementById('snapshotCoverageDialog'))return;
 const d=document.createElement('dialog');d.id='calculatedSourceCoverageDialog';d.className='known-wb-dialog snapshot-coverage-dialog';d.setAttribute('aria-labelledby','calculatedSourceCoverageTitle');
 d.innerHTML='<header class="comparison-header"><h2 id="calculatedSourceCoverageTitle">Calculated source coverage</h2><button type="button" data-close>Close</button></header><div class="snapshot-coverage-body"><p>Check selected calculated charts against one original local Excel workbook. Compare its recorded period, unit and scale without editing the report.</p><fieldset><legend>Original workbook and intended basis</legend><div class="snapshot-source-fields"><label>Original exact XLSX<input type="file" accept=".xlsx" data-file></label><label>Exact source column B heading<input data-b maxlength="100"></label><label>Exact source column C heading<input data-c maxlength="100"></label><label>Intended reporting period<input data-period maxlength="10" placeholder="FY2027"></label><label>Intended currency<select data-unit><option value="">Choose currency</option><option>USD</option><option>EUR</option><option>GBP</option><option>INR</option></select></label><label>Intended scale<select data-scale><option value="">Choose scale</option><option value="1">1</option><option value="1000">1,000</option><option value="1000000">1,000,000</option><option value="1000000000">1,000,000,000</option></select></label></div></fieldset><fieldset data-scope><legend>Select 2–5 visible calculated slides</legend><div data-choices></div><p data-count role="status"></p></fieldset><label class="executive-ack"><input type="checkbox" data-confirm>Confirm these exact source headings, selected slides and intended period, currency and scale.</label><p data-status role="status">Choose the workbook, basis and slides.</p><button type="button" class="primary" data-check disabled>Review calculated coverage</button><section data-result hidden aria-label="Read-only calculated source coverage results"><h3 data-total></h3><p data-intended></p><div data-rows class="snapshot-coverage-rows"></div><p class="export-option-hint">Physical slide coverage only, not independent metrics. Calculated snapshots do not retain source filenames. Matching original local bytes and calculations do not establish source authenticity, current truth or cache freshness. Different bytes do not prove staleness. No charts are refreshed or written.</p></section></div>';
 document.body.append(d);d.showModal();
 const q=k=>d.querySelector('[data-'+k+']'),file=q('file'),b=q('b'),c=q('c'),period=q('period'),unit=q('unit'),scale=q('scale'),confirm=q('confirm'),choices=q('choices'),count=q('count'),status=q('status'),check=q('check'),result=q('result'),rows=q('rows'),total=q('total'),intended=q('intended');
 const inputs=[file,b,c,period,unit,scale,confirm],controls=[...inputs,choices,count,status,check,result,rows,total,intended];
 let target=null,epoch=0,busy=false,receipt=null,stale=false,timer=null,boxes=[];
 const connected=()=>d.isConnected&&d.open&&[...controls,...boxes].every(n=>n.isConnected&&d.contains(n));
 const selected=()=>boxes.filter(x=>x.checked).map(x=>Number(x.value));
 const owner=()=>{try{return connected()&&!stale&&target?.valid()===true}catch{return false}};
 function read(){
  const scope=selected(),f=file.files[0],declaration={sourceB:b.value,sourceC:c.value,period:period.value,unit:unit.value,scale:Number(scale.value),confirmed:confirm.checked};
  return owner()&&scope.length>=2&&scope.length<=5&&f&&declaration.confirmed&&[b.value,c.value].every(v=>v&&v.trim()===v&&v.length<=100)&&b.value!==c.value&&/^(?:FY)?[1-9]\d{3}(?:-Q[1-4])?$/.test(period.value)&&['USD','EUR','GBP','INR'].includes(unit.value)&&[1,1000,1000000,1000000000].includes(declaration.scale)?{scope,f,declaration}:null;
 }
 const equal=(a,b)=>!!a&&!!b&&a.f===b.f&&same(a.scope,b.scope)&&same(a.declaration,b.declaration);
 function clear(){receipt=null;result.hidden=true;rows.replaceChildren();total.textContent=intended.textContent=''}
 function sync(){
  const n=selected().length,visible=target?.slides.filter(s=>!s.hidden).length??0,hidden=(target?.slides.length??0)-visible;
  count.textContent=n+' selected · '+(visible-n)+' other visible excluded · '+hidden+' hidden excluded';check.disabled=busy||!read();
  for(const box of boxes)box.disabled=stale||n>=5&&!box.checked;
 }
 function invalidate(reconfirm=true){epoch++;busy=false;clear();if(reconfirm)confirm.checked=false;if(!stale)status.textContent='Confirm the current worksheet headings, intended basis and selected slides.';sync()}
 function expire(){if(stale)return;stale=true;epoch++;busy=false;clear();status.textContent='Deck or review scope changed. Close and reopen Calculated source coverage.';for(const n of inputs)n.disabled=true;sync()}
 const routeChanged=()=>expire();
 function draw(r){
  total.textContent=r.verified+' of '+r.scope.included+' verified recorded snapshots';
  intended.textContent='Intended: '+r.intended.period+' · '+r.intended.unit+' × '+r.intended.scale.toLocaleString('en-US')+' stored units · '+r.intended.profile+' · SHA-256 '+r.intended.sha256;
  for(const item of r.rows){
   const card=document.createElement('article');card.className='snapshot-status-card';card.dataset.coverageSlide=String(item.slide);card.dataset.coverageStatus=item.status;
   card.append(el('h4','Slide '+item.slide+' · '+item.title),el('strong',labels[item.status]),el('p',item.reason));
   const dl=document.createElement('dl');for(const [k,v] of [['Retained audit',item.audit],['Source bytes',item.bytes],['Filename',item.name],['Declared period',item.period],['Currency unit',item.unit],['Scale',item.scale],['Reconstruction',item.recomputation]])dl.append(el('dt',k),el('dd',relation[v]));
   card.append(dl);
   if(item.recorded){const x=item.recorded,details=document.createElement('details');details.append(el('summary','Recorded source metadata'),el('p',x.profile+' · '+x.sheet+' · '+x.operation+' · '+x.period+' · '+x.unit+' × '+x.scale.toLocaleString('en-US')),el('p','SHA-256 '+x.sha256+' · '+x.size+' bytes · '+x.rowCount+' recorded result rows'));card.append(details)}
   if(item.coverage){const x=item.coverage;card.append(el('p',x.resultRows+' checked result rows · '+x.zeroRows+' zero · '+x.nonzeroRows+' nonzero'))}
   rows.append(card);
  }
  result.hidden=false;
 }
 try{
  target=capture(d);
  target.slides.forEach((s,index)=>{if(s.hidden||!s.project.queryAudit?.calculatedWorksheet&&s.project.source!=='Reviewed local calculation snapshot')return;const label=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.value=String(index);box.dataset.slide=String(index+1);label.append(box,el('span','Slide '+(index+1)+' · '+s.name));choices.append(label);boxes.push(box)});
  if(boxes.length<2)status.textContent='Choose a local report with at least two visible calculated charts.';
 }catch{expire();status.textContent='Current local calculated report unavailable.'}
 for(const n of [file,unit,scale,...boxes])n.onchange=()=>invalidate();
 for(const n of [b,c,period])n.oninput=()=>invalidate();
 confirm.onchange=()=>invalidate(false);
 check.onclick=async()=>{
  if(check.disabled)return;const value=read();if(!value)return;const id=++epoch;busy=true;clear();status.textContent='Rechecking exact original workbook and selected calculated charts…';sync();
  const current=()=>id===epoch&&owner()&&equal(read(),value);
  try{const r=await root.ChartformCalculatedSnapshotCoverage.review(target.slides,value.scope,value.f,value.declaration,current);
   if(!current()||r.status!=='review-only'||!root.ChartformCalculatedSnapshotCoverage.isCurrent(r))throw Error('Held');
   receipt=r;draw(r);status.textContent='Read-only calculated coverage complete.';
  }catch{if(id===epoch&&d.open){clear();if(!owner())expire();else status.textContent='Held: verify the exact original compatible workbook, declared basis and selected chart scope.'}}
  finally{if(id===epoch){busy=false;sync()}}
 };
 q('close').onclick=()=>d.close();
 d.onclose=()=>{epoch++;clearInterval(timer);root.removeEventListener('hashchange',routeChanged);clear();file.value=b.value=c.value='';d.remove()};
 root.addEventListener('hashchange',routeChanged);
 timer=setInterval(()=>{if(!d.open||stale)return;if(!owner()||receipt&&!root.ChartformCalculatedSnapshotCoverage.isCurrent(receipt))expire()},400);
 sync();file.focus();
}
root.ChartformCalculatedSourceCoverageUI=Object.freeze({open});
})(globalThis);
