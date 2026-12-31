// Local mixed snapshot coverage: temporary explicit source cards and physical assignments.
(function(root){
'use strict';
const labels={verified:'Verified recorded snapshot','different-source-bytes':'Different source bytes','source-name-mismatch':'Filename mismatch','period-mismatch':'Period mismatch','basis-mismatch':'Unit or scale mismatch','source-reconstruction-held':'Reconstruction held','inconsistent-record':'Inconsistent retained record',unsupported:'Unsupported','no-evidence':'No retained evidence',unassigned:'Unassigned','wrong-profile':'Wrong source type','basis-required':'Scale required','held-source-scope':'Held source scope','source-review-held':'Source review held'};
const relation={match:'Match',different:'Different',unknown:'Unknown','not-reviewed':'Not reviewed',matches:'Matches',held:'Held',reconstructed:'Reconstructed','metadata-only':'Metadata only',unverified:'Unverified',inconsistent:'Inconsistent',none:'None','not-recorded':'Not recorded','not-declared':'Not declared','inconsistent-size':'Inconsistent size','internally-consistent':'Internally consistent'};
const profiles={grouped:'Grouped CSV',wide:'Wide CSV',calculated:'Calculated Excel',none:'No retained evidence',ambiguous:'Ambiguous profile'};
const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=String(text);return n},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const scaleOptions='<option value="">Choose scale</option><option value="1">1</option><option value="1000">1,000</option><option value="1000000">1,000,000</option><option value="1000000000">1,000,000,000</option>';
function profile(p){const a=p.queryAudit,k=[];if(a?.longPivot||p.source==='Reviewed local CSV pivot')k.push('grouped');if(a?.wideReport||p.source==='Reviewed local wide CSV snapshot')k.push('wide');if(a?.calculatedWorksheet||p.source==='Reviewed local calculation snapshot')k.push('calculated');return k.length>1?'ambiguous':k[0]||'none'}
const compatible=(p,k)=>k==='csv'?p==='grouped'||p==='wide':p==='calculated';
const safe=(v,max)=>typeof v==='string'&&v.length>0&&v.length<=max&&v.trim()===v&&/[^\p{White_Space}\p{M}\u2800]/u.test(v)&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v)&&!/^[=+@-]|[{}]{2}/.test(v);
function open(capture){
 if(document.querySelector('#mixedSnapshotCoverageDialog,#calculatedSourceCoverageDialog,#snapshotCoverageDialog'))return;
 const d=document.createElement('dialog');d.id='mixedSnapshotCoverageDialog';d.className='known-wb-dialog snapshot-coverage-dialog mixed-coverage-dialog';d.setAttribute('aria-labelledby','mixedSnapshotCoverageTitle');
 d.innerHTML='<header class="comparison-header"><h2 id="mixedSnapshotCoverageTitle">Mixed source coverage</h2><button type="button" data-close>Close</button></header><div class="snapshot-coverage-body"><p>Check selected report slides against explicitly assigned local CSV or calculated Excel sources. No charts are changed.</p><fieldset><legend>1. Select 2–10 visible slides</legend><div data-choices></div><p data-count role="status"></p></fieldset><fieldset><legend>2. Add original source cards</legend><div class="mixed-source-actions"><button type="button" data-add-csv>Add CSV</button><button type="button" data-add-excel>Add calculated Excel</button></div><p>Assign each selected slide to a source in step 1. By default each proof needs at least two genuine eligible slides per card; no automatic matching.</p><label class="executive-ack"><input type="checkbox" data-assigned-single>Allow a source to cover one explicitly assigned slide</label><p data-single-explanation class="export-option-hint">Optional: the overall report still needs 2–10 visible slides.</p><div data-cards></div></fieldset><p data-status role="status">Select slides and assign sources.</p><button type="button" data-check class="primary" disabled>Review mixed coverage</button><section data-result hidden aria-label="Read-only mixed source coverage results"><h3 data-total></h3><div data-card-results></div><div data-rows class="snapshot-coverage-rows"></div><p class="export-option-hint">Physical slide coverage only, not independent metrics or cross-source comparability. Grouped scale and calculated source filename are not separately recorded. Matching bytes and calculations do not establish source authenticity, current truth or cache freshness. Different bytes do not prove staleness.</p></section></div>';
 document.body.append(d);d.showModal();
 const q=k=>d.querySelector('[data-'+k+']'),choices=q('choices'),count=q('count'),cardsEl=q('cards'),addCsv=q('add-csv'),addExcel=q('add-excel'),status=q('status'),check=q('check'),result=q('result'),total=q('total'),rows=q('rows'),cardResults=q('card-results'),single=q('assigned-single');
 const controls=[choices,count,cardsEl,addCsv,addExcel,status,check,result,total,rows,cardResults,single];
 let target=null,epoch=0,busy=false,receipt=null,receiptInput=null,stale=false,timer=null,serial=0,closed=false;
 const slots=[],cards=[];
 const connected=()=>d.isConnected&&d.open&&[...controls,...slots.flatMap(s=>[s.box,s.select]),...cards.flatMap(c=>c.controls)].every(n=>n.isConnected&&d.contains(n));
 const owner=()=>{try{return connected()&&!stale&&target?.valid()===true}catch{return false}};
 const selected=()=>slots.filter(s=>s.box.checked);
 const used=c=>selected().filter(s=>s.select.value===c.id);
 function decl(c){
  const x={period:c.period.value,unit:c.unit.value,scale:c.scale.value===''?null:Number(c.scale.value),confirmed:c.confirm.checked};
  if(c.kind==='calculated')return {sourceB:c.b.value,sourceC:c.c.value,...x};
  return x
 }
 function read(){
  const selectedSlots=selected();if(!owner()||selectedSlots.length<2||selectedSlots.length>10)return null;
  const scope=selectedSlots.map(s=>s.index),assignments=selectedSlots.map(s=>({index:s.index,cardId:s.select.value||null})),values=[];
  for(const c of cards){
   const f=c.file.files[0],a=decl(c);
   if(!used(c).length||!f||!a.confirmed||!safe(a.period,160)||!safe(a.unit,160))return null;
   if(c.kind==='calculated'&&(!safe(a.sourceB,100)||!safe(a.sourceC,100)||a.sourceB===a.sourceC||!/^(?:FY)?[1-9]\d{3}(?:-Q[1-4])?$/.test(a.period)||!['USD','EUR','GBP','INR'].includes(a.unit)||a.scale===null))return null;
   values.push({id:c.id,kind:c.kind,file:f,declaration:a})
  }
  if(assignments.some(a=>a.cardId!==null&&!values.some(c=>c.id===a.cardId)))return null;
  return {scope,cards:values,assignments,assignedSlots:single.checked}
 }
 function equal(a,b){return !!a&&!!b&&a.assignedSlots===b.assignedSlots&&same(a.scope,b.scope)&&same(a.assignments,b.assignments)&&a.cards.length===b.cards.length&&a.cards.every((x,i)=>x.id===b.cards[i].id&&x.kind===b.cards[i].kind&&x.file===b.cards[i].file&&same(x.declaration,b.cards[i].declaration))}
 function clear(){receipt=null;receiptInput=null;result.hidden=true;total.textContent='';rows.replaceChildren();cardResults.replaceChildren()}
 function options(){for(const s of slots){const prior=s.select.value;s.select.replaceChildren(new Option('Unassigned',''));for(const c of cards)if(compatible(s.profile,c.kind))s.select.append(new Option(c.label,c.id));s.select.value=s.box.checked&&Array.from(s.select.options).some(o=>o.value===prior)?prior:''}}
 function sync(){
  const n=selected().length,visible=target?.slides.filter(s=>!s.hidden).length??0,hidden=(target?.slides.length??0)-visible;
  count.textContent=n+' selected · '+(visible-n)+' other visible excluded · '+hidden+' hidden excluded';check.disabled=busy||!read();addCsv.disabled=addExcel.disabled=stale||cards.length>=5;single.disabled=stale;
  for(const s of slots){s.box.disabled=stale||n>=10&&!s.box.checked;s.select.disabled=stale||!s.box.checked||!cards.some(c=>compatible(s.profile,c.kind))}
  for(const c of cards){
   const assigned=used(c),a=decl(c),eligible=assigned.filter(s=>s.profile!=='wide'||a.scale!==null).length,max=c.kind==='csv'?10:5,min=single.checked?1:2;
   c.count.textContent=assigned.length+' assigned · '+eligible+' eligible · '+(eligible<min||eligible>max?'held: needs '+min+'–'+max+' eligible slides':'scope ready');
   for(const control of c.controls)control.disabled=stale;
  }
 }
 function invalidate(reconfirm=true){epoch++;busy=false;clear();if(reconfirm)for(const c of cards)c.confirm.checked=false;if(!stale)status.textContent='Confirm each current source and its assigned slides.';sync()}
 function expire(){if(stale)return;stale=true;epoch++;busy=false;clear();status.textContent='Deck or review scope changed. Close and reopen Mixed source coverage.';sync()}
 function add(kind){
  if(stale||cards.length>=5)return;
  const id='source-'+(++serial),label='Source '+serial+' · '+(kind==='csv'?'CSV':'Calculated Excel'),card=document.createElement('fieldset');card.className='mixed-source-card';card.dataset.sourceCard=id;
  const heading=el('legend',label);card.append(heading);
  const fields=document.createElement('div');fields.className='snapshot-source-fields';
  fields.innerHTML='<label>Original exact '+(kind==='csv'?'CSV':'XLSX')+'<input type="file" accept="'+(kind==='csv'?'.csv':'.xlsx')+'" data-file></label>'+(kind==='calculated'?'<label>Exact column B heading<input data-b maxlength="100"></label><label>Exact column C heading<input data-c maxlength="100"></label>':'')+'<label>Intended period<input data-period maxlength="'+(kind==='csv'?'160':'10')+'"></label>'+(kind==='csv'?'<label>Intended unit (literal)<input data-unit maxlength="160"></label>':'<label>Intended currency<select data-unit><option value="">Choose currency</option><option>USD</option><option>EUR</option><option>GBP</option><option>INR</option></select></label>')+'<label>Intended scale<select data-scale>'+scaleOptions.replace('Choose scale',kind==='csv'?'Not separately recorded (grouped only)':'Choose scale')+'</select></label>';
  card.append(fields);const cCount=el('p','');cCount.dataset.cardCount='';cCount.setAttribute('role','status');card.append(cCount);
  const ack=document.createElement('label');ack.className='executive-ack';const confirm=document.createElement('input');confirm.type='checkbox';confirm.dataset.confirm='';ack.append(confirm,el('span','Confirm this source, its assignments and intended basis.'));card.append(ack);
  const remove=el('button','Remove source');remove.type='button';remove.dataset.remove='';card.append(remove);cardsEl.append(card);
  const f=k=>card.querySelector('[data-'+k+']'),c={id,label,kind,card,file:f('file'),period:f('period'),unit:f('unit'),scale:f('scale'),b:f('b'),c:f('c'),confirm,count:cCount,remove,controls:[...fields.querySelectorAll('input,select'),confirm,remove]};
  cards.push(c);
  for(const n of c.controls.filter(n=>n!==confirm&&n!==remove)){n.addEventListener(n===c.file||n.tagName==='SELECT'?'change':'input',()=>invalidate())}
  confirm.onchange=()=>invalidate(false);
  remove.onclick=()=>{cards.splice(cards.indexOf(c),1);c.file.value='';card.remove();options();invalidate()};
  options();invalidate();c.file.focus();
 }
 function draw(r){
  total.textContent=r.verified+' of '+r.scope.included+' verified recorded snapshots';
  for(const item of r.cards){const card=cards.find(c=>c.id===item.id),x=item.intended;cardResults.append(el('p',card.label+' · '+item.status.replaceAll('-',' ')+' · '+item.eligible+' eligible · '+x.period+' · '+x.unit+(x.scale===null?' · grouped scale not recorded':' × '+x.scale.toLocaleString('en-US'))))}
  for(const item of r.rows){
   const card=el('article','');card.className='snapshot-status-card';card.dataset.coverageSlide=String(item.slide);card.dataset.coverageStatus=item.status;
   card.append(el('h4','Slide '+item.slide+' · '+item.title),el('strong',labels[item.status]||'Held'),el('p',profiles[item.profile]+' · '+(cards.find(c=>c.id===item.cardId)?.label||'Unassigned')),el('p',item.reason));
   const dl=document.createElement('dl');
   for(const [k,v] of [['Retained audit',item.audit],['Source bytes',item.bytes],['Filename',item.name],['Declared period',item.period],['Unit',item.unit],['Scale',item.scale],['Reconstruction',item.recomputation]])dl.append(el('dt',k),el('dd',relation[v]||'Unknown'));
   card.append(dl);
   if(item.recorded){const x=item.recorded,details=document.createElement('details');details.append(el('summary','Recorded source metadata'),el('p',x.period+' · '+x.unit+(typeof x.scale==='number'?' × '+x.scale.toLocaleString('en-US'):' · scale not separately recorded')),el('p','SHA-256 '+x.sha256+' · '+x.size+' bytes · '+x.rowCount+' recorded rows'));if(item.profile!=='calculated'&&x.name)details.append(el('p','Recorded CSV filename: '+x.name));card.append(details)}
   if(item.coverage){const x=item.coverage;let summary=item.profile==='calculated'?x.resultRows+' checked result rows · '+x.zeroRows+' zero · '+x.nonzeroRows+' nonzero':item.profile==='wide'?x.observed+' observed · '+x.missing+' missing · '+x.zero+' zero':x.numericRows+' numeric rows · '+x.blankRows+' blank rows · '+x.absentCells+' absent cells · '+x.blankCells+' blank cells · '+x.zeroRecords+' zero records';card.append(el('p',summary))}
   rows.append(card)
  }
  result.hidden=false
 }
 try{
  target=capture(d);target.slides.forEach((s,index)=>{if(s.hidden)return;const p=profile(s.project),row=document.createElement('div');row.className='mixed-slot';const label=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.dataset.slide=String(index+1);label.append(box,el('span','Slide '+(index+1)+' · '+s.name+' · '+profiles[p]));row.append(label);const select=document.createElement('select');select.dataset.assignment=String(index+1);select.setAttribute('aria-label','Source for slide '+(index+1));select.append(new Option('Unassigned',''));row.append(select);choices.append(row);const slot={index,profile:p,box,select};slots.push(slot);box.onchange=()=>{if(!box.checked)select.value='';options();invalidate()};select.onchange=()=>invalidate()})
 }catch{expire();status.textContent='Current local report unavailable.'}
 addCsv.onclick=()=>add('csv');addExcel.onclick=()=>add('calculated');single.onchange=()=>invalidate();
 check.onclick=async()=>{
  if(check.disabled)return;const value=read();if(!value)return;const id=++epoch;busy=true;clear();status.textContent='Reviewing exact assigned sources and selected slides…';sync();
  const current=()=>id===epoch&&owner()&&equal(read(),value);
  try{const api=root.ChartformMixedSnapshotCoverage,review=value.assignedSlots?api.reviewAssignedSources:api.review;const r=await review(target.slides,value.scope,value.cards,value.assignments,current);
   if(!current()||r.status!=='review-only'||r.kind!==(value.assignedSlots?'localMixedAssignedSnapshotCoverage':'localMixedSnapshotCoverage')||!root.ChartformMixedSnapshotCoverage.isCurrent(r))throw Error('Held');receipt=r;receiptInput=value;draw(r);status.textContent='Read-only mixed coverage complete.'
  }catch{if(id===epoch&&d.open){clear();if(!owner())expire();else status.textContent='Held: verify source files, declarations and assignments.'}}
  finally{if(id===epoch){busy=false;sync()}}
 };
 const close=()=>{if(closed)return;closed=true;epoch++;clearInterval(timer);root.removeEventListener('hashchange',expire);clear();for(const c of cards)c.file.value='';d.remove()};
 q('close').onclick=close;
 d.addEventListener('cancel',e=>{if(e.target===d){e.preventDefault();close()}else if(cards.some(c=>c.file===e.target)){invalidate()}});
 d.addEventListener('close',close);root.addEventListener('hashchange',expire);
 timer=setInterval(()=>{if(!d.open||stale)return;if(!owner())expire();else if(receipt&&!equal(read(),receiptInput))invalidate();else if(receipt&&!root.ChartformMixedSnapshotCoverage.isCurrent(receipt))expire()},400);
 sync();addCsv.focus()
}
root.ChartformMixedSnapshotCoverageUI=Object.freeze({open});
})(globalThis);
