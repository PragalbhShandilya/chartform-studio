// Explicit selectable, observed-profile World Bank review only. No automatic requests,
// arbitrary destinations, proxy, persisted binding, or edits before approval.
(function(root){
'use strict';
const q=Object.freeze({countryIds:Object.freeze(['IND','USA']),indicatorId:'SP.POP.TOTL',startYear:2020,endYear:2022}),max=1024*1024;
async function fetchSelected(input,{signal,fetcher=root.fetch}={}){
 const {endpoint}=root.ChartformWorldBankSelectableProfiles.request(input),controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000),abort=()=>controller.abort();
 if(signal?.aborted)controller.abort();else signal?.addEventListener('abort',abort,{once:true});
 let reader;try{
  if(controller.signal.aborted)throw Error('Source request cancelled or timed out.');
  const response=await fetcher(endpoint,{method:'GET',mode:'cors',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:controller.signal});
  if(controller.signal.aborted)throw Error('Source request cancelled or timed out.');
  if(!response.ok||response.status!==200||response.redirected!==false||response.url!==endpoint||!/^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?\s*$/i.test(response.headers.get('content-type')||''))throw Error('Expected one direct JSON response from the selected World Bank source.');
  const length=response.headers.get('content-length');
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>max))throw Error('Source response exceeds the permitted size.');
  if(!response.body?.getReader)throw Error('Bounded streaming response is unavailable.');
  reader=response.body.getReader();const chunks=[];let size=0;
  for(;;){const result=await reader.read();if(controller.signal.aborted)throw Error('Source request cancelled or timed out.');if(result.done)break;if(!(result.value instanceof Uint8Array)||size+result.value.byteLength>max){controller.abort();throw Error('Source response exceeds 1 MiB.')}size+=result.value.byteLength;chunks.push(result.value.slice())}
  const bytes=new Uint8Array(size);let offset=0;for(const v of chunks){bytes.set(v,offset);offset+=v.length}
  return {bytes,url:endpoint,fetchedAt:new Date().toISOString()};
 }finally{clearTimeout(timeout);signal?.removeEventListener('abort',abort);if(reader){try{reader.cancel().catch(()=>{})}catch{}try{reader.releaseLock()}catch{}}}
}
function fetchFixed(options){return fetchSelected(q,options)}
function mount({capture,isCurrent,makeEditor,notice}){
 const $=id=>document.getElementById(id),A=root.ChartformWorldBankSelectableProfiles,profiles=A.registry(),dialog=$('knownWorldBankDialog'),status=$('knownWBStatus'),reviewBox=$('knownWBReview'),rows=$('knownWBRows'),evidence=$('knownWBEvidence'),fetchButton=$('knownWBFetch'),confirm=$('knownWBConfirm'),approved=$('knownWBApprove'),select=$('knownWBSelection'),indicator=$('knownWBIndicator'),countryBox=$('knownWBCountries'),start=$('knownWBStart'),end=$('knownWBEnd'),headings=$('knownWBHeadings');let epoch=0,pending=null,review=null,bound=null,applying=false,session=null,mode='new';const editor=makeEditor(()=>epoch),renewing=root.ChartformWorldBankRenewingSession;
 const say=text=>{status.textContent=text;},names={IND:'India',USA:'United States',CHN:'China',GBR:'United Kingdom'};
 const cell=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e},option=(v,label)=>{const e=cell('option',label);e.value=v;return e};
 for(const [id,p] of Object.entries(profiles))indicator.append(option(id,p.title+' · '+p.unit));
 function readSelection(){return {countryIds:[...countryBox.querySelectorAll('input:checked')].map(v=>v.value),indicatorId:indicator.value,startYear:Number(start.value),endYear:Number(end.value)}}
 function normalized(input){try{return A.request(input)}catch{return null}}
 function showSelection(input,locked=false){const p=profiles[input.indicatorId];indicator.value=input.indicatorId;countryBox.replaceChildren();start.replaceChildren();end.replaceChildren();
  for(const c of p.countries){const wrap=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.value=c;box.checked=input.countryIds.includes(c);box.disabled=locked;box.onchange=changed;wrap.append(box,document.createTextNode(names[c]+' ('+c+')'));countryBox.append(wrap)}
  for(let y=p.start;y<=p.end;y++){start.append(option(y,y));end.append(option(y,y))}start.value=String(input.startYear);end.value=String(input.endYear);indicator.disabled=start.disabled=end.disabled=locked;
  $('knownWBProfileHint').textContent=p.unit+' · Supported years '+p.start+'–'+p.end+'. Other combinations are outside this reviewed source workflow.';
 }
 function clear(){if(review?.kind==='refresh')review.bound.session.cancelRefresh(review.bound.binding,review.epoch);review=null;reviewBox.hidden=true;rows.replaceChildren();evidence.replaceChildren();approved.checked=false;approved.disabled=true;confirm.disabled=true;}
 function reset(message='',close=false){epoch++;pending?.abort();pending=null;clear();select.checked=false;fetchButton.disabled=true;say(message);if(close&&dialog.open)dialog.close();}
 function changed(){reset();const valid=normalized(readSelection());select.disabled=!valid;say(valid?'Confirm the revised exact source selection.':'Select at least one supported country and a valid start/end year.');}
 indicator.onchange=()=>{const p=profiles[indicator.value];if(!p)return;const old=readSelection(),ids=old.countryIds.filter(c=>p.countries.includes(c));showSelection({indicatorId:indicator.value,countryIds:ids,startYear:p.start,endYear:p.end});changed()};start.onchange=end.onchange=changed;
 function open(){reset();if(bound&&!bound.current()){bound.session.invalidate(bound.binding);bound=null;editor.invalidate();}mode=bound?'refresh':'new';if(!bound)session=renewing.createRenewingSession({read:editor.read,commit:editor.commit});showSelection(bound?bound.request:q,!!bound);select.disabled=false;dialog.showModal();say(bound?'This exact newly created chart has a current session source binding. Confirm the same selection to review a complete refresh. No changes until every changed value and the whole refresh are approved.':'Confirm the exact source selection to request its data.');select.focus();}
 function close(){reset('',true)}
 function current(s,t,input){return dialog.open&&epoch===t&&isCurrent(s)&&select.checked&&JSON.stringify(readSelection())===JSON.stringify(input)}
 function tableHeaders(headers,refresh){headings.replaceChildren();for(const [i,h] of headers.entries()){const th=cell('th',refresh&&i>0?h+' · before → new':h);th.scope='col';headings.append(th)}}
 select.onchange=()=>{if(pending)pending.abort();pending=null;epoch++;clear();fetchButton.disabled=!select.checked||!normalized(readSelection());say(select.checked?'Ready to request the exact source.':'Confirm the exact source selection.');};
 $('openKnownWorldBank').onclick=open;$('knownWBClose').onclick=close;$('knownWBCancel').onclick=close;
 dialog.oncancel=e=>{e.preventDefault();close()};dialog.onclose=()=>{if(!dialog.open)reset()};
 fetchButton.onclick=async()=>{
  if(!select.checked||pending)return;clear();let snapshot;const t=++epoch,input=readSelection(),selection=normalized(input);if(!selection){say('Choose a supported exact source selection.');return}
  try{snapshot=capture(t)}catch(error){say(error.message);return}
  const controller=new AbortController();pending=controller;fetchButton.disabled=true;say('Requesting the exact source…');
  try{
   const f=await fetchSelected(input,{signal:controller.signal});if(!current(snapshot,t,input))throw Error('Current chart or source selection changed; request the preview again.');
   const bytes=f.bytes.slice();
   if(mode==='refresh'){
    const b=bound;if(!b||!b.current())throw Error('Current source binding expired.');
    const refreshArgs={binding:b.binding,chart:b.chart,scope:b.scope,rawBytes:bytes,responseURL:f.url,fetchedAt:f.fetchedAt,current:()=>current(snapshot,t,input)&&bound===b&&b.current(),approvedReviewOnly:true,reviewEpoch:t},compared=await b.session.previewRefreshForApproval(refreshArgs);
    if(!current(snapshot,t,input)||!b.current())throw Error('Current guarded source or bound chart changed during review.');
    review={kind:'refresh',issued:compared,snapshot,epoch:t,input,bound:b,refreshArgs,checks:[]};$('knownWBApplyControls').hidden=!compared.canAuthorize;tableHeaders(compared.headers,true);$('knownWBApproveLabel').textContent='Approve the complete source refresh (all changed observations)';confirm.textContent='Apply complete refresh';
    const text=v=>v===null?'Reported null':String(v);
    for(const year of compared.rows){const tr=document.createElement('tr'),head=cell('th',year[0]);head.scope='row';tr.append(head);for(const id of input.countryIds){const g=compared.groups.find(v=>v.countryId===id&&v.year===year[0]);const td=cell('td',text(g.before)+' → '+text(g.after)+' · '+g.status);if(compared.canAuthorize&&g.status!=='unchanged'){const label=document.createElement('label'),box=document.createElement('input');label.className='known-wb-change';box.type='checkbox';box.setAttribute('aria-label','Approve '+names[id]+' '+g.year+': '+text(g.before)+' to '+text(g.after));label.append(box,document.createTextNode('Approve change'));td.append(label);review.checks.push({box,group:g});box.onchange=syncApproval}tr.append(td)}rows.append(tr)}
    for(const [k,v] of [['Indicator',compared.profile.label],['Unit',compared.profile.unit],['Original raw SHA-256',compared.originalRawSHA256],['Current raw SHA-256',compared.currentRawSHA256],['Provider-reported last update',compared.currentProviderReportedMetadata.lastUpdated],['Original locally received at',compared.originalLocalFetchedAt],['Locally received at',compared.currentLocalFetchedAt],['Source URL',f.url],['Coverage',compared.currentCoverage.received+' of '+compared.currentCoverage.expected+' observations']])evidence.append(cell('dt',k),cell('dd',v));
    approved.disabled=!compared.canAuthorize;reviewBox.hidden=false;say(compared.canAuthorize?'Review all '+compared.currentCoverage.expected+' observations. Approve each of the '+compared.changedCount+' changes and the complete refresh. No values have changed yet.':compared.currentCoverage.numeric===0?'All observations are reported null. Read-only comparison; no refresh can be applied.':'Read-only comparison of all '+compared.currentCoverage.expected+' observations. No changed values; no refresh is needed.');return;
   }
   const issued=await session.previewNew({request:input,rawBytes:bytes,responseURL:f.url,fetchedAt:f.fetchedAt,scope:editor.read().scope,current:()=>current(snapshot,t,input)});
   if(!current(snapshot,t,input))throw Error('Current guarded source or chart changed during review.');
   review={kind:'new',issued,snapshot,epoch:t,input,fetchedAt:issued.source.localFetchedAt,endpoint:f.url};$('knownWBApproveLabel').textContent='Replace the selected chart with these reviewed data';confirm.textContent='Apply reviewed chart';const data=issued.source;$('knownWBApplyControls').hidden=false;tableHeaders(data.headers,false);
   for(const row of data.rows){const tr=document.createElement('tr');for(let i=0;i<row.length;i++){const td=cell(i===0?'th':'td',row[i]===null?'Reported null':String(row[i]));if(i===0)td.scope='row';tr.append(td)}rows.append(tr)}
   const items=[['Indicator',data.profile.label],['Unit',data.profile.unit],['Coverage',data.coverage.received+' of '+data.coverage.expected+' observations · '+data.coverage.numeric+' numeric · '+data.coverage.reportedNull+' reported null'],['Provider-reported last update',data.providerReportedMetadata.lastUpdated],['Provider-reported source ID',data.providerReportedMetadata.sourceId],['Locally received at',data.localFetchedAt],['Raw response SHA-256',data.rawSHA256],['Source URL',f.url]];
   for(const [k,v] of items)evidence.append(cell('dt',k),cell('dd',v));
   approved.disabled=data.coverage.numeric===0;reviewBox.hidden=false;say(data.coverage.numeric===0?'No reported numeric value. No chart can be created.':'Review all '+data.coverage.expected+' observations before replacing the selected chart.');approved.focus({preventScroll:true});
  }catch(error){if(epoch===t&&dialog.open){clear();say(controller.signal.aborted?'Source request cancelled. No chart changed.':error.message||'Source review refused. No chart changed.')}}finally{if(epoch===t){pending=null;fetchButton.disabled=!select.checked||!normalized(readSelection())}}
 };
 function syncApproval(){confirm.disabled=!review||!approved.checked||approved.disabled||review.kind==='refresh'&&(!review.issued.canAuthorize||review.checks.length!==review.issued.changedCount||review.checks.some(v=>!v.box.checked));}
 approved.onchange=syncApproval;
 confirm.onclick=()=>{
  const r=review;if(!r||!approved.checked||approved.disabled||!current(r.snapshot,r.epoch,r.input)){clear();say('Review expired. Request the source again. No chart changed.');return;}
  if(r.kind==='refresh'){
   if(!r.issued.canAuthorize||r.checks.length!==r.issued.changedCount||r.checks.some(v=>!v.box.checked)){say('Approve every changed observation and the complete refresh. Nothing changed.');syncApproval();return}
   let outcome;applying=true;
   try{const a=r.refreshArgs,checks=new Map(r.checks.map(v=>[v.group.id,v]));outcome=r.bound.session.commitRefresh({review:r.issued,binding:a.binding,chart:a.chart,scope:a.scope,rawBytes:a.rawBytes,responseURL:a.responseURL,fetchedAt:a.fetchedAt,reviewEpoch:a.reviewEpoch,current:()=>current(r.snapshot,r.epoch,r.input)&&bound===r.bound&&r.bound.current()&&approved.checked&&r.checks.every(v=>v.box.checked),approvals:r.issued.groups.filter(g=>g.status!=='unchanged').map(g=>({id:g.id,before:g.before,after:g.after,checked:checks.get(g.id)?.box.checked===true})),wholeApproved:approved.checked})}
   catch(error){const unchanged=isCurrent(r.snapshot);r.bound.session.invalidate(r.bound.binding);bound=null;editor.invalidate();clear();say(unchanged?'Refresh was not applied. Previous values were retained; the old session binding is invalidated.':'Refresh outcome could not be verified. Inspect the chart before retrying; the old source binding is invalidated.');return}
   finally{applying=false}
   bound=null;
   if(outcome.status==='applied-and-renewed'){
    try{const live=editor.read();if(live.chart!==outcome.chart||live.scope!==outcome.scope)throw Error('Renewed editor witness changed.');bound={session:r.bound.session,binding:outcome.binding,scope:outcome.scope,chart:outcome.chart,current:()=>editor.isBound(live),request:r.input};close();notice('Complete World Bank refresh applied. Undo restores the prior chart. You can request another reviewed refresh.');return}
    catch{r.bound.session.invalidate(outcome.binding);editor.invalidate();clear();say('Refresh applied, but the renewed source binding is unavailable.');return}
   }
   editor.invalidate();clear();say(outcome.status==='not-applied'?'Refresh was not applied. Previous values were retained; the old session binding is invalidated.':outcome.status==='applied-binding-unavailable'?'Refresh applied, but the renewed source binding is unavailable.':'Refresh outcome could not be verified. Inspect the chart before retrying; the old source binding is invalidated.');return;

  }
  const data=r.issued.source;applying=true;let result;
  try{result=editor.create(r.snapshot,{source:data,endpoint:r.endpoint,fetchedAt:r.fetchedAt});if(!result)throw Error('Chart could not be replaced. No source binding created.');}
  catch(error){say(error.message);clear();return}finally{applying=false}
  try{const live=editor.read(),binding=session.bindCreated({review:r.issued,chart:live.chart,scope:live.scope,approved:true,current:result.current});bound={session,binding,scope:live.scope,chart:live.chart,current:()=>editor.isBound(live),request:r.input};close();notice('World Bank '+data.request.title+' chart created from the reviewed response. Undo restores the previous chart.')}
  catch(error){bound=null;editor.invalidate();clear();say('Chart created, but the session source binding is unavailable. No automatic refresh was enabled.')}
 };
 function onStateChange(){if(applying)return;if(bound)bound.session.invalidate(bound.binding);bound=null;editor.invalidate();if(dialog.open)reset('Current chart changed; review cancelled. No source data was applied.',true)}
 return Object.freeze({onStateChange,close});
}
const api=Object.freeze({mount,fetchFixed,fetchSelected});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ChartformWorldBankReviewUI=api;
})(globalThis);
