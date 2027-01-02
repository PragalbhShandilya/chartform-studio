/* Review the actual serialized browser request. Scope resolution is independent;
 * dispatch sends only the exact approved body and never stores raw context. */
(function(root){
 'use strict';
 const tokens=new WeakMap(),reviews=new WeakSet(),projectGrants=new WeakSet(),pendingGrants=new WeakSet();
 const fail=()=>{throw new Error('Unknown request shape')};
 const array=value=>Array.isArray(value)?value:fail();
 const object=value=>value&&typeof value==='object'&&!Array.isArray(value)?value:fail();
 const count=value=>Number.isSafeInteger(value)&&value>=0?value:fail();
 const label=value=>typeof value==='string'&&value.length>0&&value.length<=240?value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'�'):fail();
 const known=(o,keys)=>{if(Object.keys(o).some(k=>!keys.includes(k)))fail();};
 const listCount=(o,k)=>Object.hasOwn(o,k)?array(o[k]).length:0;
 const status=(reason)=>{const result=Object.freeze({state:'review',summary:'Review needed',reason});reviews.add(result);return result;};
 const plural=(n,word)=>n+' '+word+(n===1?'':'s');
 const freeze=a=>Object.freeze(a);
 const SOURCE='Chartform AI service; its configured provider may receive this context';
 async function digest(body){
  if(typeof body!=='string'||body.length>10_000_000||!globalThis.crypto?.subtle)fail();
  const bytes=new TextEncoder().encode(body);
  return new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',bytes));
 }
 function same(a,b){return Boolean(a&&b&&a.length===b.length&&a.every((v,i)=>v===b[i]));}
 function summarize(p){
  object(p);known(p,['prompt','outputMode','destination','chart','conversation','conversationSummary','slides','datasets','reports','reportSlots','deckPart','image','referenceImageSize','referenceRegions','stream','meetingMapping','meetingNotes','meetingSlides','meetingRevision']);
  if(typeof p.prompt!=='string'||!p.prompt.trim()||(!p.meetingMapping&&!['new','current'].includes(p.destination)))fail();
  if(Object.hasOwn(p,'meetingMapping')&&p.meetingMapping!==true||Object.hasOwn(p,'meetingRevision')&&p.meetingRevision!==true||p.meetingMapping&&p.meetingRevision)fail();
  if(p.meetingMapping){
   known(p,['prompt','meetingMapping','meetingNotes','meetingSlides','stream']);
   if(!array(p.meetingNotes).length||!array(p.meetingSlides).length)fail();
   if(p.meetingNotes.some(note=>typeof note!=='string')||p.meetingSlides.some(slide=>!slide||typeof slide.title!=='string'||!Array.isArray(slide.panels)))fail();
  }else if(Object.hasOwn(p,'meetingNotes')||Object.hasOwn(p,'meetingSlides'))fail();
  if(p.meetingRevision&&(!p.chart||array(p.chart.rows).length||p.datasets||p.reports||p.image||p.slides?.length||p.conversation?.length||p.conversationSummary?.length))fail();
  if(Object.hasOwn(p,'outputMode')&&typeof p.outputMode!=='string')fail();
  if(Object.hasOwn(p,'stream')&&typeof p.stream!=='boolean')fail();
  const included=['Your message'],omitted=[],sourceLabels=[];
  if(p.meetingMapping)included.push('Meeting notes · '+plural(p.meetingNotes.length,'note')+', '+plural(p.meetingSlides.length,'slide label')+' with panel labels');
  if(p.meetingRevision)included.push('Meeting note excerpt in your message');
  const datasets=Object.hasOwn(p,'datasets')?array(p.datasets):[];
  let totalRows=0;
  for(const source of datasets){
   object(source);known(source,['id','name','columns','rowCount','rows','complete']);
   const name=label(source.name),columns=array(source.columns).length,rows=array(source.rows).length,total=count(source.rowCount);
   if(rows>total||typeof source.complete!=='boolean'||source.complete&&rows!==total)fail();
   if(source.rows.some(row=>!Array.isArray(row)))fail();
   totalRows+=rows;
   sourceLabels.push(name);
   included.push(name+' · '+plural(columns,'column heading')+', '+(rows?rows+' of '+total+' data rows':'row count '+total+'; no data rows'));
  }
  if(!datasets.length)omitted.push('Uploaded tables');
  const reports=Object.hasOwn(p,'reports')?array(p.reports):[];
  for(const report of reports){
   object(report);known(report,['name','sections']);const name=label(report.name),sections=array(report.sections).length;
   sourceLabels.push(name);included.push(name+' · '+plural(sections,'reference section')+' (extracted content)');
  }
  if(!reports.length)omitted.push('Reference documents');
  let chartRows=0;
  const chartIncluded=Object.hasOwn(p,'chart')&&p.chart!==null;
  if(chartIncluded){
   const chart=object(p.chart);chartRows=listCount(chart,'rows');const blocks=chart.infographic?listCount(object(chart.infographic),'blocks'):0;
   included.push('Current chart context · '+plural(chartRows,'data row')+', '+plural(blocks,'infographic block')+'; chart fields and appearance');
  }else if(Object.hasOwn(p,'chart')&&p.chart!==null)fail();
  else omitted.push('Current chart context');
  const slides=Object.hasOwn(p,'slides')?array(p.slides):[];
  if(slides.length){
   let siblingRows=0,activeRows=0,blocks=0;
   for(const slide of slides){
    object(slide);if(typeof slide.active!=='boolean')fail();
    const n=listCount(slide,'rows');
    if(slide.usesActiveChartRows===true&&(!slide.active||!chartIncluded||n))fail();
    if(slide.active)activeRows+=n;else siblingRows+=n;
    if(slide.infographic)blocks+=listCount(object(slide.infographic),'blocks');
   }
   included.push(plural(slides.filter(s=>s.active).length,'active slide')+', '+plural(slides.filter(s=>!s.active).length,'sibling slide')+' · slide context, '+plural(activeRows+siblingRows,'additional data row')+', '+plural(blocks,'infographic block'));
  }else omitted.push('Slide deck context');
  const messages=listCount(p,'conversation'),older=listCount(p,'conversationSummary');
  if(messages||older)included.push('Previous chat · '+plural(messages,'recent message')+', '+plural(older,'earlier excerpt'));
  else omitted.push('Previous chat messages');
  const image=Object.hasOwn(p,'image');
  if(image){if(typeof p.image!=='string'||!p.image.length)fail();included.push('Reference image'+(Object.hasOwn(p,'referenceRegions')?' and '+plural(listCount(p,'referenceRegions'),'region'):'')+(Object.hasOwn(p,'referenceImageSize')?' with image dimensions':''))}
  else{if(Object.hasOwn(p,'referenceRegions')||Object.hasOwn(p,'referenceImageSize'))fail();omitted.push('Reference image')}
  if(Object.hasOwn(p,'deckPart')){
   const d=object(p.deckPart);known(d,['number','total','brief','prior','first']);
   const prior=listCount(d,'prior'),first=d.first===null?0:listCount(object(d.first),'rows');
   included.push('In-progress deck context · '+plural(prior,'prior slide')+', '+plural(first,'first-slide data row')+'; deck instructions');
  }
  if(Object.hasOwn(p,'reportSlots'))included.push('Reference layout matching · '+plural(array(p.reportSlots).length,'slot'));
  let summary;
  if(included.length===1)summary='Message only';
  else if(datasets.length===1&&included.length===2)summary=sourceLabels[0]+' · '+(totalRows?plural(totalRows,'data row'):'no data rows');
  else if(reports.length===1&&included.length===2)summary=sourceLabels[0]+' · extracted reference';
  else if(p.meetingMapping||p.meetingRevision)summary=plural(included.length-1,'context item');
  else{
   const topics=[];
   if(chartIncluded)topics.push('chart');
   if(slides.length)topics.push(plural(slides.length,'slide'));
   if(messages||older)topics.push('chat history');
   if(datasets.length)topics.push(plural(datasets.length,'table'));
   if(reports.length)topics.push(plural(reports.length,'document'));
   if(image)topics.push('image');
   if(p.deckPart)topics.push('deck');
   if(p.reportSlots)topics.push('layout');
   summary=topics.join(', ');
  }
  return freeze({state:'prepared',summary,destination:SOURCE,included:freeze(included),omitted:freeze(omitted),canNarrow:Boolean(!p.meetingMapping&&!p.meetingRevision&&(messages||older||slides.length))});
 }
 /* A successful payload resolver must explicitly attest here, not a UI parser.
  * The opaque digest stays in module memory; nothing is printed or persisted. */
 async function prepare(body,{resolution}={}){
  if(resolution!=='resolved')return status('Resolve which data and context this request should use before sending.');
  try{
   if(typeof body!=='string'||body.length>10_000_000)fail();
   const manifest=summarize(JSON.parse(body)),fp=await digest(body);
   tokens.set(manifest,fp);return manifest;
  }catch{return status('Unable to verify this request’s data scope. Review the request before sending.')}
 }
 async function isFresh(manifest,currentBody){
  try{return same(tokens.get(manifest),await digest(currentBody));}catch{return false;}
 }
 async function checkFresh(manifest,currentBody){
  return await isFresh(manifest,currentBody)?manifest:status('The request has changed. Review its context again before sending.');
 }
 // Consent is scoped to an opaque, in-memory open-project identity. It is
 // never persisted, inferred from a prior request, or carried to a new project.
 const projectKeyValid=key=>key!==null&&typeof key==='object';
 const hasProjectConsent=key=>projectKeyValid(key)&&projectGrants.has(key);
 function revokeProjectConsent(key){if(projectKeyValid(key))projectGrants.delete(key);}
 function confirmProject(manifest,{signal,projectKey,current=()=>false,onGrant=()=>{}}={}){
  const liveScope=()=>{try{return tokens.has(manifest)&&projectKeyValid(projectKey)&&current()===true&&!signal?.aborted}catch{return false}};
  if(!liveScope())return Promise.resolve('cancel');
  if(hasProjectConsent(projectKey))return Promise.resolve('send');
  if(pendingGrants.has(projectKey))return Promise.resolve('cancel');
  const doc=globalThis.document;if(!doc?.body||typeof doc.createElement!=='function')return Promise.resolve('cancel');
  const make=(tag,text,klass)=>{const el=doc.createElement(tag);if(text!=null)el.textContent=text;if(klass)el.className=klass;return el};
  if(!doc.getElementById('cfProjectConsentStyle')){
   const css=make('style',`dialog.cfProjectConsent{box-sizing:border-box;width:min(408px,calc(100vw - 32px));max-height:calc(100dvh - 32px);overflow:auto;padding:18px;background:#202630;color:#e1e5ec;border:1px solid #626c79;border-radius:12px}dialog.cfProjectConsent::backdrop{background:rgba(0,0,0,.55)}.cfProjectConsent h2{font:650 17px/1.35 system-ui;margin:0 0 8px;color:inherit}.cfProjectConsent p{font:400 13px/1.5 system-ui;margin:0 0 8px;color:inherit}.cfProjectConsent .cfProjectConsentActions{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px;margin-top:12px}.cfProjectConsent button{min-height:44px;padding:8px 12px;font:600 13px/1.35 system-ui;border:1px solid #657184;border-radius:8px;color:inherit;background:#29313e;cursor:pointer}.cfProjectConsent button.cfProjectAllow{background:#e3e4fe;color:#16151d}.cfProjectConsent button:focus-visible{outline:2px solid #b6c8ff;outline-offset:2px}`);css.id='cfProjectConsentStyle';doc.head.append(css);
  }
  const dialog=make('dialog',null,'cfProjectConsent'),title=make('h2','Allow AI access to this project?');title.id='cfProjectConsentHeading';dialog.setAttribute('aria-labelledby',title.id);
  dialog.append(title,make('p','This request: '+manifest.summary),make('p','When you send a request, Chartform may send the relevant current slides, chart data, chat history, and selected files, images or notes to OpenAI.'),make('p','Your permission covers this open project and conversation, including future edits and selected attachments. It ends when you open another project or chat, reload, or revoke access in the Project or Recent chats menu. Unselected uploads and other projects are not authorized. Only approve if you have permission to share the project content.'));
  const actions=make('div',null,'cfProjectConsentActions'),cancel=make('button','Cancel'),allow=make('button','Allow for this project','cfProjectAllow');cancel.type=allow.type='button';actions.append(cancel,allow);dialog.append(actions);doc.body.append(dialog);pendingGrants.add(projectKey);
  return new Promise(resolve=>{let settled=false,timer=null,observer=null,markup=null;const previous=doc.activeElement;
   const live=()=>liveScope()&&dialog.isConnected&&dialog.open;
   const settle=choice=>{if(settled)return;settled=true;pendingGrants.delete(projectKey);clearInterval(timer);observer?.disconnect();signal?.removeEventListener?.('abort',abort);globalThis.removeEventListener?.('hashchange',abort);if(dialog.open)dialog.close();dialog.remove();if(previous?.isConnected)previous.focus?.({preventScroll:true});resolve(choice)};
   const abort=()=>settle('cancel');
   cancel.addEventListener('click',e=>{if(e.isTrusted)abort()});allow.addEventListener('click',e=>{if(!e.isTrusted)return;if(!live()||observer?.takeRecords().length||dialog.outerHTML!==markup){abort();return}projectGrants.add(projectKey);try{onGrant()}catch{}settle('send')});
   dialog.addEventListener('cancel',e=>{e.preventDefault();abort()});dialog.addEventListener('close',abort);
   signal?.addEventListener?.('abort',abort,{once:true});globalThis.addEventListener?.('hashchange',abort,{once:true});
   try{dialog.showModal();markup=dialog.outerHTML;observer=new MutationObserver(()=>abort());observer.observe(dialog,{attributes:true,subtree:true,childList:true,characterData:true});timer=setInterval(()=>{if(!live())abort()},100);if(!live()){abort();return}cancel.focus({preventScroll:true})}catch{abort()}
  });
 }
 function narrowedBody(body){
  const parsed=JSON.parse(body);
  parsed.slides=[];parsed.conversation=[];delete parsed.conversationSummary;
  return JSON.stringify(parsed);
 }
 // The caller supplies only the final immutable serialized browser body.
 // The supplied project review is an explicit, revocable session grant. The
 // exact resolved body and owner must still be verified on every request.
 async function dispatch(body,{resolution,signal,review=()=>Promise.resolve('cancel'),fetcher=globalThis.fetch,current=()=>true}={}){
  let preparedBody=body,forceReview=false;
  for(let attempt=0;attempt<2;attempt++){
   signal?.throwIfAborted?.();if(current()!==true)throw Object.assign(Error('AI request context changed. No request was sent.'),{name:'ContextCancelled'});
   const manifest=await prepare(preparedBody,{resolution});
   if(manifest.state!=='prepared'||current()!==true)throw Error('Unable to verify AI request context. No request was sent.');
   const choice=forceReview||manifest.included.length>1?await review(manifest,{signal}):'send';
   signal?.throwIfAborted?.();if(current()!==true)throw Object.assign(Error('AI request context changed. No request was sent.'),{name:'ContextCancelled'});
   if(choice==='narrow'&&manifest.canNarrow&&!forceReview){preparedBody=narrowedBody(preparedBody);forceReview=true;continue;}
   if(choice!=='send')throw Object.assign(Error('AI request cancelled before sending.'),{name:'ContextCancelled'});
   if((await checkFresh(manifest,preparedBody)).state!=='prepared')throw Object.assign(Error('AI request context changed. No request was sent.'),{name:'ContextCancelled'});
   signal?.throwIfAborted?.();if(current()!==true)throw Object.assign(Error('AI request context changed. No request was sent.'),{name:'ContextCancelled'});
   return fetcher('/api/chart',{method:'POST',headers:{'Content-Type':'application/json'},body:preparedBody,signal});
  }
  throw Error('AI request context needs another review. No request was sent.');
 }
 const api=freeze({prepare,isFresh,checkFresh,dispatch,confirmProject,hasProjectConsent,revokeProjectConsent});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ChartformContextPreview=api;
})(typeof globalThis!=='undefined'?globalThis:this);
