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
function mount({capture,isCurrent,apply,notice}){
 const $=id=>document.getElementById(id),A=root.ChartformWorldBankSelectableProfiles,profiles=A.registry(),dialog=$('knownWorldBankDialog'),status=$('knownWBStatus'),reviewBox=$('knownWBReview'),rows=$('knownWBRows'),evidence=$('knownWBEvidence'),fetchButton=$('knownWBFetch'),confirm=$('knownWBConfirm'),approved=$('knownWBApprove'),select=$('knownWBSelection'),indicator=$('knownWBIndicator'),countryBox=$('knownWBCountries'),start=$('knownWBStart'),end=$('knownWBEnd'),headings=$('knownWBHeadings');let epoch=0,pending=null,review=null,bound=null,applying=false,session=null,mode='new';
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
 function clear(){review=null;reviewBox.hidden=true;rows.replaceChildren();evidence.replaceChildren();approved.checked=false;approved.disabled=true;confirm.disabled=true;}
 function reset(message='',close=false){epoch++;pending?.abort();pending=null;clear();select.checked=false;fetchButton.disabled=true;say(message);if(close&&dialog.open)dialog.close();}
 function changed(){reset();const valid=normalized(readSelection());select.disabled=!valid;say(valid?'Confirm the revised exact source selection.':'Select at least one supported country and a valid start/end year.');}
 indicator.onchange=()=>{const p=profiles[indicator.value];if(!p)return;const old=readSelection(),ids=old.countryIds.filter(c=>p.countries.includes(c));showSelection({indicatorId:indicator.value,countryIds:ids,startYear:p.start,endYear:p.end});changed()};start.onchange=end.onchange=changed;
 function open(){reset();if(bound&&!bound.current())bound=null;mode=bound?'refresh':'new';if(!bound)session=A.createSession();showSelection(bound?bound.request:q,!!bound);select.disabled=false;dialog.showModal();say(bound?'This exact newly created chart has a current session source binding. Confirm the same selection to review differences (read-only).':'Confirm the exact source selection to request its data.');select.focus();}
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
    const compared=await b.session.previewRefresh({binding:b.binding,chart:b.chart,scope:b.scope,rawBytes:bytes,responseURL:f.url,fetchedAt:f.fetchedAt,current:()=>current(snapshot,t,input)&&bound===b&&b.current(),approvedReviewOnly:true});
    if(!current(snapshot,t,input)||!b.current())throw Error('Current guarded source or bound chart changed during review.');
    review=null;$('knownWBApplyControls').hidden=true;tableHeaders(compared.headers,true);
    const text=v=>v===null?'Reported null':String(v);
    for(const year of compared.rows){const tr=document.createElement('tr'),head=cell('th',year[0]);head.scope='row';tr.append(head);for(const id of input.countryIds){const g=compared.groups.find(v=>v.countryId===id&&v.year===year[0]);tr.append(cell('td',text(g.before)+' → '+text(g.after)+' · '+g.status))}rows.append(tr)}
    for(const [k,v] of [['Indicator',compared.profile.label],['Unit',compared.profile.unit],['Original raw SHA-256',compared.originalRawSHA256],['Current raw SHA-256',compared.currentRawSHA256],['Provider-reported last update',compared.currentProviderReportedMetadata.lastUpdated],['Original locally received at',compared.originalLocalFetchedAt],['Locally received at',compared.currentLocalFetchedAt],['Source URL',f.url],['Coverage',compared.currentCoverage.received+' of '+compared.currentCoverage.expected+' observations']])evidence.append(cell('dt',k),cell('dd',v));
    reviewBox.hidden=false;say('Read-only comparison of all '+compared.currentCoverage.expected+' observations. No values have changed in the chart.');return;
   }
   const issued=await session.previewNew({request:input,rawBytes:bytes,responseURL:f.url,fetchedAt:f.fetchedAt,scope:snapshot.scope,current:()=>current(snapshot,t,input)});
   if(!current(snapshot,t,input))throw Error('Current guarded source or chart changed during review.');
   review={issued,snapshot,epoch:t,input,fetchedAt:issued.source.localFetchedAt,endpoint:f.url};const data=issued.source;$('knownWBApplyControls').hidden=false;tableHeaders(data.headers,false);
   for(const row of data.rows){const tr=document.createElement('tr');for(let i=0;i<row.length;i++){const td=cell(i===0?'th':'td',row[i]===null?'Reported null':String(row[i]));if(i===0)td.scope='row';tr.append(td)}rows.append(tr)}
   const items=[['Indicator',data.profile.label],['Unit',data.profile.unit],['Coverage',data.coverage.received+' of '+data.coverage.expected+' observations · '+data.coverage.numeric+' numeric · '+data.coverage.reportedNull+' reported null'],['Provider-reported last update',data.providerReportedMetadata.lastUpdated],['Provider-reported source ID',data.providerReportedMetadata.sourceId],['Locally received at',data.localFetchedAt],['Raw response SHA-256',data.rawSHA256],['Source URL',f.url]];
   for(const [k,v] of items)evidence.append(cell('dt',k),cell('dd',v));
   approved.disabled=data.coverage.numeric===0;reviewBox.hidden=false;say(data.coverage.numeric===0?'No reported numeric value. No chart can be created.':'Review all '+data.coverage.expected+' observations before replacing the selected chart.');approved.focus({preventScroll:true});
  }catch(error){if(epoch===t&&dialog.open){clear();say(controller.signal.aborted?'Source request cancelled. No chart changed.':error.message||'Source review refused. No chart changed.')}}finally{if(epoch===t){pending=null;fetchButton.disabled=!select.checked||!normalized(readSelection())}}
 };
 approved.onchange=()=>{confirm.disabled=!review||!approved.checked||approved.disabled;};
 confirm.onclick=()=>{
  const r=review;if(!r||!approved.checked||approved.disabled||!current(r.snapshot,r.epoch,r.input)){clear();say('Review expired. Request the source again. No chart changed.');return;}
  const data=r.issued.source;applying=true;let result;
  try{result=apply(r.snapshot,{source:data,endpoint:r.endpoint,fetchedAt:r.fetchedAt});if(!result)throw Error('Chart could not be replaced. No source binding created.');}
  catch(error){say(error.message);clear();return}finally{applying=false}
  try{const binding=session.bindCreated({review:r.issued,chart:result.chart,scope:result.scope,approved:true,current:result.current});bound={session,binding,scope:result.scope,chart:result.chart,current:result.current,request:r.input};close();notice('World Bank '+data.request.title+' chart created from the reviewed response. Undo restores the previous chart.')}
  catch(error){bound=null;clear();say('Chart created, but the session source binding is unavailable. No automatic refresh was enabled.')}
 };
 function onStateChange(){if(applying)return;bound=null;if(dialog.open)reset('Current chart changed; review cancelled. No source data was applied.',true)}
 return Object.freeze({onStateChange,close});
}
const api=Object.freeze({mount,fetchFixed,fetchSelected});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ChartformWorldBankReviewUI=api;
})(globalThis);
