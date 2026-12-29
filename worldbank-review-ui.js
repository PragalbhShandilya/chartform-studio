// Explicit fixed, observed-scope World Bank review only. No automatic requests,
// arbitrary destinations, proxy, persisted binding, or edits before approval.
(function(root){
'use strict';
const q=Object.freeze({countryIds:Object.freeze(['IND','USA']),indicatorId:'SP.POP.TOTL',startYear:2020,endYear:2022}),max=1024*1024;
async function fetchFixed({signal,fetcher=root.fetch}={}){
 const {endpoint}=root.ChartformObservedWorldBankScope.request(q),controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000),abort=()=>controller.abort();
 if(signal?.aborted)controller.abort();else signal?.addEventListener('abort',abort,{once:true});
 let reader;try{
  if(controller.signal.aborted)throw Error('Source request cancelled or timed out.');
  const response=await fetcher(endpoint,{method:'GET',mode:'cors',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:controller.signal});
  if(controller.signal.aborted)throw Error('Source request cancelled or timed out.');
  if(!response.ok||response.status!==200||response.redirected!==false||response.url!==endpoint||!/^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?\s*$/i.test(response.headers.get('content-type')||''))throw Error('Expected one direct JSON response from the fixed World Bank source.');
  const length=response.headers.get('content-length');
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>max))throw Error('Source response exceeds the permitted size.');
  if(!response.body?.getReader)throw Error('Bounded streaming response is unavailable.');
  reader=response.body.getReader();const chunks=[];let size=0;
  for(;;){const result=await reader.read();if(controller.signal.aborted)throw Error('Source request cancelled or timed out.');if(result.done)break;if(!(result.value instanceof Uint8Array)||size+result.value.byteLength>max){controller.abort();throw Error('Source response exceeds 1 MiB.')}size+=result.value.byteLength;chunks.push(result.value.slice())}
  const bytes=new Uint8Array(size);let offset=0;for(const v of chunks){bytes.set(v,offset);offset+=v.length}
  return {bytes,url:endpoint,fetchedAt:new Date().toISOString()};
 }finally{clearTimeout(timeout);signal?.removeEventListener('abort',abort);if(reader){try{reader.cancel().catch(()=>{})}catch{}try{reader.releaseLock()}catch{}}}
}
function mount({capture,isCurrent,apply,notice}){
 const $=id=>document.getElementById(id),dialog=$('knownWorldBankDialog'),status=$('knownWBStatus'),reviewBox=$('knownWBReview'),rows=$('knownWBRows'),evidence=$('knownWBEvidence'),fetchButton=$('knownWBFetch'),confirm=$('knownWBConfirm'),approved=$('knownWBApprove'),select=$('knownWBSelection');let epoch=0,pending=null,review=null,bound=null,applying=false,session=null,mode='new';
 const say=text=>{status.textContent=text;};
 function clear(){review=null;reviewBox.hidden=true;rows.replaceChildren();evidence.replaceChildren();approved.checked=false;confirm.disabled=true;}
 function reset(message='',close=false){epoch++;pending?.abort();pending=null;clear();select.checked=false;fetchButton.disabled=true;if(message)say(message);else say('');if(close&&dialog.open)dialog.close();}
 function open(){reset();if(bound&&!bound.current())bound=null;mode=bound?'refresh':'new';if(!bound)session=root.ChartformKnownWorldBank.createSession();dialog.showModal();say(bound?'This exact newly created chart has a current session source binding. Confirm the fixed selection to review differences (read-only).':'Confirm the fixed source selection to request its data.');select.focus();}
 function close(){reset('',true)}
 function current(s,t){return dialog.open&&epoch===t&&isCurrent(s)&&select.checked}
 function cell(tag,text){const e=document.createElement(tag);e.textContent=text;return e}
 select.onchange=()=>{if(pending)pending.abort();pending=null;epoch++;clear();fetchButton.disabled=!select.checked;say(select.checked?'Ready to request the fixed source.':'Confirm the fixed source selection.');};
 $('openKnownWorldBank').onclick=open;$('knownWBClose').onclick=close;$('knownWBCancel').onclick=close;
 dialog.oncancel=e=>{e.preventDefault();close()};dialog.onclose=()=>{if(!dialog.open)reset()};
 fetchButton.onclick=async()=>{
  if(!select.checked||pending)return;clear();let snapshot;const t=++epoch;
  try{snapshot=capture(t)}catch(error){say(error.message);return}
  const controller=new AbortController();pending=controller;fetchButton.disabled=true;say('Requesting the exact fixed source…');
  try{
   const f=await fetchFixed({signal:controller.signal});if(!current(snapshot,t))throw Error('Current chart or source selection changed; request the preview again.');
   // Same private immutable byte snapshot for literal source guard + issued review.
   const bytes=f.bytes.slice(),validated=await root.ChartformObservedWorldBankScope.validate(q,bytes,f.url,f.fetchedAt);if(!current(snapshot,t))throw Error('Current chart changed during source review.');
   // Both routes use this exact private byte snapshot. No unguarded broad
   // parser/session method is exposed as a UI action.
   if(mode==='refresh'){
    const b=bound;if(!b||!b.current())throw Error('Current source binding expired.');
    const compared=await b.session.previewRefresh({binding:b.binding,chart:b.chart,scope:b.scope,rawBytes:bytes,responseURL:f.url,current:()=>current(snapshot,t)&&bound===b&&b.current(),approvedReviewOnly:true});
    if(!current(snapshot,t)||!b.current()||compared.currentRawSHA256!==validated.rawSHA256)throw Error('Current guarded source or bound chart changed during review.');
    review=null;$('knownWBApplyControls').hidden=true;$('knownWBIndiaHeading').textContent='India · before → new';$('knownWBUSAHeading').textContent='United States · before → new';
    const text=v=>v===null?'Reported null':String(v);
    for(const year of compared.rows){const tr=document.createElement('tr'),head=cell('th',year[0]);head.scope='row';tr.append(head);for(const id of ['IND','USA']){const g=compared.groups.find(v=>v.countryId===id&&v.year===year[0]);tr.append(cell('td',text(g.before)+' → '+text(g.after)+' · '+g.status))}rows.append(tr)}
    for(const [k,v] of [['Original raw SHA-256',compared.originalRawSHA256],['Current raw SHA-256',compared.currentRawSHA256],['Provider-reported last update',validated.providerReportedMetadata.lastUpdated],['Locally received at',f.fetchedAt],['Fixed source URL',f.url],['Coverage',validated.coverage.received+' of '+validated.coverage.expected+' observations']])evidence.append(cell('dt',k),cell('dd',v));
    reviewBox.hidden=false;say('Read-only comparison of all six observations. No values have changed in the chart.');return;
   }
   const issued=await session.previewNew({request:q,rawBytes:bytes,responseURL:f.url,scope:snapshot.scope,current:()=>current(snapshot,t)});
   if(!current(snapshot,t)||issued.source.rawSHA256!==validated.rawSHA256)throw Error('Current guarded source or chart changed during review.');
   review={issued,snapshot,epoch:t,fetchedAt:f.fetchedAt,endpoint:f.url};const data=issued.source;$('knownWBApplyControls').hidden=false;$('knownWBIndiaHeading').textContent='India';$('knownWBUSAHeading').textContent='United States';
   for(const row of data.rows){const tr=document.createElement('tr');for(let i=0;i<row.length;i++){const td=cell(i===0?'th':'td',row[i]===null?'Reported null':String(row[i]));if(i===0)td.scope='row';tr.append(td)}rows.append(tr)}
   const items=[['Coverage',data.coverage.received+' of '+data.coverage.expected+' observations · '+data.coverage.numeric+' numeric · '+data.coverage.reportedNull+' reported null'],['Provider-reported last update',data.providerReportedMetadata.lastUpdated??'Not reported'],['Provider-reported source ID',data.providerReportedMetadata.sourceId],['Locally received at',f.fetchedAt],['Raw response SHA-256',data.rawSHA256],['Fixed source URL',f.url]];
   for(const [k,v] of items){evidence.append(cell('dt',k),cell('dd',v))}
   approved.disabled=data.coverage.numeric===0;reviewBox.hidden=false;say(data.coverage.numeric===0?'No reported numeric value. No chart can be created.':'Review all six observations before replacing the selected chart.');approved.focus({preventScroll:true});
  }catch(error){if(epoch===t&&dialog.open){clear();say(controller.signal.aborted?'Source request cancelled. No chart changed.':error.message||'Source review refused. No chart changed.')}}
  finally{if(epoch===t){pending=null;fetchButton.disabled=!select.checked}}
 };
 approved.onchange=()=>{confirm.disabled=!review||!approved.checked||approved.disabled;};
 confirm.onclick=()=>{
  const r=review;if(!r||!approved.checked||approved.disabled||!current(r.snapshot,r.epoch)){clear();say('Review expired. Request the source again. No chart changed.');return;}
  const data=r.issued.source;applying=true;let result;
  try{result=apply(r.snapshot,{source:data,endpoint:r.endpoint,fetchedAt:r.fetchedAt});if(!result)throw Error('Chart could not be replaced. No source binding created.');}
  catch(error){say(error.message);clear();return}
  finally{applying=false}
  // Chart creation has already been explicitly approved; a later binding
  // failure never pretends that the successful chart update did not happen.
  try{const binding=session.bindCreated({review:r.issued,chart:result.chart,scope:result.scope,approved:true,current:result.current});bound={session,binding,scope:result.scope,chart:result.chart,current:result.current};close();notice('World Bank population chart created from the reviewed response. Undo restores the previous chart.')}
  catch(error){bound=null;clear();say('Chart created, but the session source binding is unavailable. No automatic refresh was enabled.')}
 };
 function onStateChange(){if(applying)return;bound=null;if(dialog.open)reset('Current chart changed; review cancelled. No source data was applied.',true)}
 return Object.freeze({onStateChange,close});
}
const api=Object.freeze({mount,fetchFixed});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ChartformWorldBankReviewUI=api;
})(globalThis);
