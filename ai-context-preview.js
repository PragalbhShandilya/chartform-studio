/* Review the actual serialized browser request. Scope resolution is independent;
 * dispatch sends only the exact approved body and never stores raw context. */
(function(root){
 'use strict';
 const tokens=new WeakMap(),reviews=new WeakSet();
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
 const css=`
.cfScope{box-sizing:border-box;min-width:0;margin:2px 0;color:#e1e5ec;font:500 12px/1.45 system-ui,sans-serif;border:1px solid #4f5867;border-radius:8px;background:#202630}
#chatPanel>.cfScope{flex:none;margin:0 10px 6px}#aiView .ai-chat-card>.cfScope{margin:0 0 6px}
.cfScope summary{min-height:32px;box-sizing:border-box;display:list-item;cursor:pointer;padding:6px 10px;color:#e1e5ec;overflow-wrap:anywhere}
.cfScope :is(summary,.scopeBody):focus-visible{outline:2px solid #b6c8ff;outline-offset:2px;border-radius:5px}
.cfScope .scopeBody{padding:1px 10px 10px;display:grid;gap:8px;overflow-wrap:anywhere;max-height:min(45vh,320px);overflow:auto}
.cfScope h4{margin:0;font:600 11px/1.35 system-ui,sans-serif;color:#b9c2d2}
.cfScope ul{padding-left:1.1rem;margin:3px 0 0;display:grid;gap:3px;font-weight:400}
.cfScope p{margin:0;color:#cdd5df;font-size:12px}.cfScope p.scopeWarn{color:#ffd6a0;font-weight:600}
@media(max-width:560px){.cfScope summary{min-height:40px;padding:10px}}
`;
 function render(host,manifest){
  const d=host.ownerDocument,make=(tag,copy,klass)=>{const el=d.createElement(tag);if(copy!=null)el.textContent=copy;if(klass)el.className=klass;return el};
  if(!d.getElementById('cfScopePrototypeStyle')){const style=make('style',css);style.id='cfScopePrototypeStyle';d.head.append(style);}
  const prior=host.previousElementSibling?.classList.contains('cfScope')?host.previousElementSibling:null;
  const element=make('details',null,'cfScope'),valid=tokens.has(manifest);
  element.open=prior?.open||!valid;
  const summary=make('summary','AI context · '+(valid?manifest.summary:'Review needed'));element.append(summary);
  const body=make('div',null,'scopeBody');body.tabIndex=0;body.setAttribute('role','region');body.setAttribute('aria-label','AI request context details');
  const addList=(title,entries)=>{if(!entries.length)return;const section=make('section'),heading=make('h4',title),list=make('ul');for(const text of entries)list.append(make('li',text));section.append(heading,list);body.append(section)};
  if(valid){body.append(make('p','Destination: '+manifest.destination));addList('Included in this browser request',manifest.included);addList('Not included in this browser request',manifest.omitted);}
  else body.append(make('p',reviews.has(manifest)?manifest.reason:'Resolve and verify request scope before sending.','scopeWarn'));
  body.append(make('p','This describes the browser request only.'));
  element.append(body);const focused=prior?.querySelector('summary')===d.activeElement;
  if(prior)prior.replaceWith(element);else host.before(element);
  if(focused)summary.focus();
  return element;
 }
 // Native modal only contains counts, selected names, and categories.
 // Cancel is the initial focus. No raw payload is ever attached to the DOM.
 function confirmContext(manifest,{signal,conversation}={}){
  const doc=globalThis.document;
  if(!doc?.body||typeof doc.createElement!=='function')throw Error('AI context review is unavailable. No request was sent.');
  if(signal?.aborted)signal.throwIfAborted();
  const make=(tag,copy,klass)=>{const element=doc.createElement(tag);if(copy!=null)element.textContent=copy;if(klass)element.className=klass;return element;};
  if(!doc.getElementById('cfScopeReviewStyle')){
   const style=make('style',css+`
.cfScopeReview{max-width:min(480px,calc(100vw - 32px));max-height:calc(100dvh - 32px);overflow:auto;box-sizing:border-box;padding:18px;color:#e1e5ec;background:#202630;border:1px solid #626c79;border-radius:12px}
.cfScopeReview::backdrop{background:rgba(0,0,0,.55)}.cfScopeReview h2{font:650 18px/1.35 system-ui,sans-serif;margin:0 0 6px;color:inherit}.cfScopeReview p,.cfScopeReview li{font:400 13px/1.45 system-ui,sans-serif;overflow-wrap:anywhere;margin:0}.cfScopeReview ul{padding-left:20px;display:grid;gap:5px;margin:8px 0 14px}.cfScopeReview .cfScopeControls{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:16px}.cfScopeReview button{min-height:36px;padding:7px 10px;font:600 12px/1.3 system-ui,sans-serif;border:1px solid #657184;border-radius:6px;color:#e1e5ec;background:#29313e;cursor:pointer}.cfScopeReview button.cfScopeSend{background:#e5e9ef;color:#141b25}.cfScopeReview button:focus-visible{outline:2px solid #b6c8ff;outline-offset:2px}.cfScopeReview details{font:400 12px/1.4 system-ui,sans-serif;margin:10px 0}.cfScopeReview summary{cursor:pointer}
`);style.id='cfScopeReviewStyle';doc.head.append(style);
  }
  // A chat request belongs in the thread, beside the message being sent.
  // Other workflows (for example a meeting review in its own dialog) keep
  // their existing modal. The exact request still waits for explicit Send.
  const log=conversation&&doc.getElementById(conversation);
  const inline=Boolean(log?.getClientRects().length&&!doc.querySelector('dialog[open]'));
  const dialog=make(inline?'section':'dialog',null,'cfScopeReview');
  const title=make(inline?'summary':'h2',inline?'Share with AI · '+manifest.summary:'Review AI context');
  title.id='cfScopeReviewHeading';dialog.setAttribute('aria-labelledby',title.id);
  const summary=make('p',manifest.destination),body=make('ul');
  for(const item of manifest.included)body.append(make('li',item));
  const omitted=make('details');omitted.append(make('summary','Not included'));
  const list=make('ul');for(const item of manifest.omitted)list.append(make('li',item));omitted.append(list);
  const controls=make('div',null,'cfScopeControls'),cancel=make('button','Cancel'),send=make('button','Send to AI','cfScopeSend');
  cancel.type=send.type='button';controls.append(cancel);
  const narrow=manifest.canNarrow?make('button','Exclude existing slides & previous chat'):null;
  if(narrow){narrow.type='button';controls.append(narrow);}
  controls.append(send);
  if(inline){
   const details=make('details');
   details.append(title,summary,body,omitted);
   if(narrow){details.append(narrow);narrow.className='cfScopeNarrow';}
   dialog.append(details,controls);
   log.append(dialog);
   log.scrollTop=log.scrollHeight;
  }else{
   dialog.append(title,summary,body,omitted,controls);
   doc.body.append(dialog);
  }
  return new Promise((resolve,reject)=>{
   let settled=false;const previous=doc.activeElement;
   const routeChanged=()=>settle('cancel');
   const escape=event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();settle('cancel');}};
   const settle=(choice,error)=>{
    if(settled)return;
    settled=true;
    if(inline){
     doc.removeEventListener('keydown',escape,true);
     globalThis.removeEventListener('hashchange',routeChanged);
    }
    signal?.removeEventListener?.('abort',aborted);
    if(dialog.open)dialog.close();
    dialog.remove();
    if(previous?.isConnected)previous.focus?.({preventScroll:true});
    if(error)reject(error);else resolve(choice);
   };
   const aborted=()=>settle('cancel',signal?.reason||Error('AI request stopped.'));
   cancel.onclick=e=>{if(e.isTrusted)settle('cancel')};send.onclick=e=>{if(e.isTrusted)settle('send')};if(narrow)narrow.onclick=e=>{if(e.isTrusted)settle('narrow')};
   dialog.addEventListener('cancel',event=>{event.preventDefault();settle('cancel')});dialog.addEventListener('close',()=>settle('cancel'));
   signal?.addEventListener?.('abort',aborted,{once:true});
   if(signal?.aborted){aborted();return;}
   try{
    if(inline){
     doc.addEventListener('keydown',escape,true);
     globalThis.addEventListener('hashchange',routeChanged,{once:true});
    }else dialog.showModal();
    cancel.focus({preventScroll:true});
   }catch{settle('cancel',Error('AI context review could not open. No request was sent.'));}
  });
 }
 // In a real composer, show extra context inline rather than raising a
 // modal. A trusted explicit approval still applies to this exact body only.
 function confirmInline(manifest,{signal,host,current=()=>false}={}){
  if(!tokens.has(manifest)||!host?.isConnected||typeof current!=='function'||!current()||signal?.aborted)return Promise.resolve('cancel');
  const doc=host.ownerDocument,make=(tag,text,klass)=>{const e=doc.createElement(tag);if(text!=null)e.textContent=text;if(klass)e.className=klass;return e};
  const box=make('section',null,'cfScopeInline');box.setAttribute('role','region');box.setAttribute('aria-label','Review included AI context');box.append(make('strong','Review included context'),make('p',manifest.destination));
  const included=make('ul');for(const item of manifest.included)included.append(make('li',item));box.append(included);
  const omitted=make('details');omitted.append(make('summary','Not included'));const list=make('ul');for(const item of manifest.omitted)list.append(make('li',item));omitted.append(list);box.append(omitted);
  const controls=make('div',null,'cfScopeInlineActions'),cancel=make('button','Cancel'),send=make('button','Send to AI');cancel.type=send.type='button';controls.append(cancel);
  const narrow=manifest.canNarrow?make('button','Exclude existing slides & previous chat'):null;if(narrow){narrow.type='button';controls.append(narrow)}controls.append(send);box.append(controls);host.before(box);
  return new Promise(resolve=>{let settled=false,timer=null,observer=null;const previous=doc.activeElement,settle=choice=>{if(settled)return;settled=true;clearInterval(timer);observer?.disconnect();signal?.removeEventListener?.('abort',abort);box.remove();if(previous?.isConnected)previous.focus?.({preventScroll:true});resolve(choice)},abort=()=>settle('cancel'),live=()=>{try{return tokens.has(manifest)&&box.isConnected&&host.isConnected&&box.nextElementSibling===host&&current()&&!signal?.aborted}catch{return false}};
   // Protect the reviewed visible text from DOM changes, including a changed
   // review summary before a genuine click.
   const exactMarkup=()=>{const copy=box.cloneNode(true);copy.querySelector('details').removeAttribute('open');return copy.outerHTML};const markup=exactMarkup();
   const changed=records=>records.some(r=>!(r.target===omitted&&r.type==='attributes'&&r.attributeName==='open'));
   observer=new MutationObserver(records=>{if(changed(records))settle('cancel')});observer.observe(box,{attributes:true,subtree:true,childList:true,characterData:true});
   const choose=(e,choice)=>{if(!e.isTrusted)return;if(!live()||changed(observer.takeRecords())||exactMarkup()!==markup){settle('cancel');return}settle(choice)};
   // Opening the accessibility disclosure does not alter scope, but the
   // exact visible manifest must still match after accounting for open.
   omitted.addEventListener('toggle',()=>{if(!live())settle('cancel')});
   cancel.addEventListener('click',e=>{if(e.isTrusted)settle('cancel')});send.addEventListener('click',e=>choose(e,'send'));if(narrow)narrow.addEventListener('click',e=>choose(e,'narrow'));
   box.addEventListener('keydown',e=>{if(e.key==='Escape'&&e.isTrusted){e.preventDefault();e.stopPropagation();settle('cancel')}});
   signal?.addEventListener?.('abort',abort,{once:true});timer=setInterval(()=>{if(!live())settle('cancel')},100);
   if(!live()){settle('cancel');return}cancel.focus({preventScroll:true});
  });
 }
 function narrowedBody(body){
  const parsed=JSON.parse(body);
  parsed.slides=[];parsed.conversation=[];delete parsed.conversationSummary;
  return JSON.stringify(parsed);
 }
 // The caller supplies only the final immutable serialized browser body.
 // A review decision never authorizes a different body or subsequent deck
 // request. A narrower choice produces another exact review, not auto-send.
 async function dispatch(body,{resolution,signal,review=confirmContext,fetcher=globalThis.fetch,current=()=>true}={}){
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
 const api=freeze({prepare,isFresh,checkFresh,render,dispatch,confirmInline});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ChartformContextPreview=api;
})(typeof globalThis!=='undefined'?globalThis:this);
