// Local-only opt-in transcript input for the existing conversation drafts.
// No provider requests, submission, audio retention or automatic installation.
(function(root){
'use strict';
const controllers=new Map();
const message={
 idle:'Check local speech before speaking.',checking:'Checking local recognition support only…',ready:'Browser reports local speech ready.',
 'local-unsupported':'Local speech is not supported in this browser.','language-required':'No browser language is available. You can still type.','language-changed':'Browser language changed. Check support again.',
 'language-pack-required':'Local language not ready. Preparing may download the selected browser language pack.','preparing-language':'Preparing local language… No microphone is used. The browser may continue downloading after Cancel.','language-pack-prepare-failed':'Language preparation did not complete. Check support again or type instead.','language-pack-downloading':'The browser reports a language pack downloading. Check support again later or type instead.','language-unavailable':'This language is not available locally. Type instead.','policy-blocked':'Local speech is blocked by browser policy. Type instead.',
 starting:'Starting microphone. Stop or Cancel at any time.',listening:'Listening locally for one short utterance. Stop or Cancel at any time.',stopping:'Stopping microphone and waiting for final transcript…',
 'permission-blocked':'Microphone permission was blocked. Type instead.','service-blocked':'Local speech service was blocked. Type instead.','microphone-unavailable':'Microphone is unavailable. Type instead.','local-service-error':'Local recognition failed. No remote fallback is used. Type instead.','no-result':'No final speech result. Check support again or type.','ambiguous-result':'Ambiguous speech result. Check support again or type.',timeout:'Speech timed out. No transcript was retained.',cancelled:'Speech input cancelled. No transcript retained.',inactive:'The conversation or draft changed. Speech was cancelled.','display-error':'Voice controls could not display safely. Type instead.',review:'Add the transcript, then edit the selected words before sending.',consumed:'Transcript added to the typed draft, not sent.'
};
function mount({key,host,input,alternateInput,current,scope}){
 if(controllers.has(key)||!(host instanceof HTMLElement)||!(input instanceof HTMLTextAreaElement)||typeof current!=='function'||typeof scope!=='function')return;
 const inputs=[input];
 if(alternateInput instanceof HTMLTextAreaElement&&alternateInput!==input)inputs.push(alternateInput);
 const draft=()=>inputs.find(field=>field.form===host.closest('form'))||input;
 const prefix=key+'ConversationVoice';host.classList.add('conversation-voice-shell');
 host.innerHTML='<details><summary id="'+prefix+'Heading" aria-label="Dictate locally" title="Dictate locally"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11v1a7 7 0 0 0 14 0v-1M12 19v3m-3 0h6"/></svg><span class="cv-accessible-label">Dictate locally</span></summary><div class="conversation-voice-popover" aria-label="Local voice input"><header><strong>Dictate locally</strong><button type="button" data-cv="close" aria-label="Close voice input" title="Close voice input">×</button></header><p class="cv-privacy">Review your words before sending.</p><div class="conversation-voice-row cv-setup" data-cv="setup"><span data-cv="language" class="voice-browser-language"></span><button type="button" data-cv="check">Check support</button></div><p data-cv="status" tabindex="-1" role="status" aria-live="polite"></p><div class="cv-listening" data-cv="live" hidden><span class="local-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><span>Listening locally</span><output data-cv="elapsed" aria-label="Elapsed listening time" aria-live="off">0:00</output></div><button data-cv="prepare" type="button" hidden disabled>Prepare local language</button><label class="conversation-voice-consent" data-cv="consentRow" hidden><input data-cv="consent" type="checkbox" disabled>Allow one short microphone session</label><div data-cv="review" hidden><p data-cv="transcript" aria-label="Recognized transcript"></p></div><div class="conversation-voice-row cv-actions"><button data-cv="back" type="button" hidden>Back to draft</button><button data-cv="start" type="button" disabled hidden>Speak</button><button data-cv="stop" type="button" disabled hidden>Stop</button><button data-cv="cancel" type="button" disabled hidden>Cancel</button><button data-cv="use" hidden type="button"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4 10-10"/></svg> Use transcript</button></div></div></details>';
 const details=host.querySelector('details'),heading=host.querySelector('summary'),headingLabel=heading.querySelector('.cv-accessible-label'),popover=host.querySelector('.conversation-voice-popover'),q=name=>host.querySelector('[data-cv="'+name+'"]');details.id=prefix;
 const preferred=()=>root.ChartformPresenterLocalSpeech.preferredLanguage(navigator.languages,navigator.language);
 const topLayer=typeof popover.showPopover==='function'&&typeof popover.hidePopover==='function';if(topLayer)popover.setAttribute('popover','manual');
 let owner=null,frame=0,started=null,seconds=-1;
 // Keep all controls reachable when the software keyboard shrinks the
 // visible viewport. In very little space the sheet can cover the input.
 function place(){
  if(!details.open||!topLayer)return;
  const r=heading.getBoundingClientRect(),form=draft().closest('form')?.getBoundingClientRect()||r;
  const v=window.visualViewport,x=v?.offsetLeft||0,y=v?.offsetTop||0;
  const width=v?.width||innerWidth,height=v?.height||innerHeight;
  const w=Math.min(340,Math.max(0,width-24)),above=form.top-y-20,below=y+height-form.bottom-20;
  const overlay=Math.max(above,below)<200,up=above>=below;
  const room=overlay?height-24:up?above:below;
  Object.assign(popover.style,{
   width:w+'px',maxHeight:Math.max(0,Math.min(380,height-24,room))+'px',
   left:Math.max(x+12,Math.min(x+width-w-12,r.right-w+44))+'px',
   top:overlay?y+12+'px':up?'auto':Math.max(y+12,form.bottom+8)+'px',
   bottom:!overlay&&up?innerHeight-Math.min(y+height-12,form.top-8)+'px':'auto'
  });
 }
 let placing=0;
 function queuePlace(){
  if(details.open&&!placing)placing=requestAnimationFrame(()=>{placing=0;place()});
 }
 function openPopover(){if(topLayer&&!popover.matches(':popover-open'))try{popover.showPopover()}catch{}place()}
 function closePopover(){if(topLayer&&popover.matches(':popover-open'))try{popover.hidePopover()}catch{}}
 function elapsed(){if(started===null)return;const n=Math.floor(Math.max(0,performance.now()-started)/1000);if(n===seconds)return;seconds=n;q('elapsed').textContent=Math.floor(n/60)+':'+String(n%60).padStart(2,'0')}
 function allowed(){try{return current()===true&&document.visibilityState==='visible'&&details.open&&draft().isConnected&&!draft().disabled&&draft().getClientRects().length>0&&draft().form===host.closest('form')}catch{return false}}
 function match(o){try{const now=scope();return owner===o&&allowed()&&draft()===o.input&&draft().value===o.draft&&preferred()===o.language&&now.length===o.scope.length&&now.every((x,i)=>x===o.scope[i])}catch{return false}}
 function append(text){const field=draft();return field.value+(field.value?'\n':'')+text}
 function paint(s){
  const focused=document.activeElement;
  if(s.status==='idle'&&details.open&&!root.ChartformPresenterLocalSpeech?.supportsLocal({SpeechRecognition:root.SpeechRecognition,secureContext:root.isSecureContext}))s={...s,status:'local-unsupported'};
  const language=preferred();
  const unsupported=s.status==='local-unsupported';
  q('language').textContent=language?'Browser language: '+language:'No browser language';
  const active=['starting','listening','stopping'].includes(s.status),ready=s.canStart===true,review=s.canReview===true,preparing=s.status==='preparing-language',prepare=s.canPrepare===true;
  host.dataset.phase=s.status;
  q('status').textContent=s.status==='language-pack-required'&&!prepare?'Local language is not ready, and browser preparation is unavailable. Type instead.':message[s.status]||'Local speech unavailable. Type instead.';
  q('prepare').hidden=!prepare;q('prepare').disabled=!prepare;
  headingLabel.textContent=active?({starting:'Dictate locally · Starting',listening:'Dictate locally · Listening locally',stopping:'Dictate locally · Stopping'})[s.status]:'Dictate locally';heading.setAttribute('aria-label',headingLabel.textContent);host.toggleAttribute('data-listening',active);
  if(active&&started===null){started=performance.now();seconds=-1;elapsed()}if(!active){started=null;seconds=-1;q('elapsed').textContent='0:00'}q('live').hidden=!active;q('live').querySelector('span:nth-child(2)').textContent=s.status==='stopping'?'Finishing…':s.status==='starting'?'Starting…':'Listening locally';
  q('setup').hidden=unsupported||active||review;popover.querySelector('.cv-privacy').hidden=unsupported;q('back').hidden=!unsupported;q('consentRow').hidden=!ready;q('start').hidden=!ready;q('stop').hidden=!active;q('cancel').hidden=!(active||ready||review||preparing||s.status==='checking');
  q('check').disabled=!language||active||preparing||s.status==='checking';q('consent').disabled=!ready;if(!ready){q('consent').checked=false;if(owner)owner.consent=false;}
  q('start').disabled=!ready||!q('consent').checked||owner?.consent!==true;q('stop').disabled=!s.canStop;q('cancel').disabled=!(active||ready||review||preparing||s.status==='checking');
  q('use').hidden=!review;q('review').hidden=!review;q('transcript').textContent=review?s.transcript:'';
  q('use').disabled=!review||draft().maxLength<0||append(s.transcript).length>draft().maxLength;
  if(review&&q('use').disabled)q('status').textContent='The full transcript would exceed the draft limit. Nothing was added; type or shorten it manually.';
  if(details.open&&popover.contains(focused)&&focused.closest('[hidden]'))q('status').focus();
 }
 function clear(close=true,status='idle'){
  const old=owner;owner=null;if(frame)cancelAnimationFrame(frame);frame=0;old?.adapter.cancel();
  if(close){details.open=false;closePopover();}
  q('consent').checked=false;paint({status,canStart:false,canStop:false,canReview:false,transcript:''});
 }
 function watch(o){if(owner!==o)return;if(!match(o)){clear(false,preferred()!==o.language?'language-changed':'inactive');return}elapsed();frame=requestAnimationFrame(()=>watch(o))}
 details.addEventListener('toggle',()=>{if(details.open){paint({status:'idle',canStart:false,canStop:false,canReview:false,transcript:''});openPopover()}else{closePopover();clear(false)}});
 q('back').onclick=event=>{if(!(event instanceof Event)||event.isTrusted!==true||!allowed()||host.dataset.phase!=='local-unsupported')return;clear(true);draft().focus({preventScroll:true})};
 q('close').onclick=()=>{clear(true);heading.focus({preventScroll:true})};
 document.addEventListener('pointerdown',e=>{if(details.open&&!host.contains(e.target))clear(true)});
 window.addEventListener('resize',queuePlace);
 document.addEventListener('scroll',queuePlace,true);
 window.visualViewport?.addEventListener('resize',queuePlace);
 window.visualViewport?.addEventListener('scroll',queuePlace);
 details.addEventListener('keydown',event=>{if(event.key==='Escape'&&details.open){event.preventDefault();event.stopPropagation();clear(true);heading.focus({preventScroll:true})}});
 root.addEventListener('languagechange',()=>{if(details.open)clear(false,'language-changed')});
 q('check').onclick=event=>{
  if(!(event instanceof Event)||event.isTrusted!==true||!allowed())return;const language=preferred();if(!language)return;clear(false);
  const field=draft(),o={language,input:field,draft:field.value,scope:scope().slice(),adapter:null,consent:false};owner=o;
  o.adapter=root.ChartformPresenterLocalSpeech.create({SpeechRecognition:root.SpeechRecognition,secureContext:root.isSecureContext,current:()=>match(o),userActivation:()=>navigator.userActivation?.isActive===true,onChange:s=>{if(owner===o)paint(s)}});
  o.adapter.probe(language);watch(o);
 };
 q('prepare').onclick=event=>{if(event instanceof Event&&event.isTrusted===true&&owner&&match(owner))owner.adapter.prepare({approved:true})};
 // Require a trusted deliberate consent click, not a script inheriting transient user activation.
 q('consent').onclick=event=>{if(owner){owner.consent=event instanceof Event&&event.isTrusted===true&&q('consent').checked&&owner.adapter.snapshot().canStart;if(!owner.consent)q('consent').checked=false;paint(owner.adapter.snapshot())}};
 q('consent').onchange=()=>{if(owner){if(!q('consent').checked)owner.consent=false;if(!owner.consent)q('consent').checked=false;paint(owner.adapter.snapshot())}};
 q('start').onclick=event=>{if(event instanceof Event&&event.isTrusted===true&&owner?.consent===true&&match(owner)&&q('consent').checked)owner.adapter.start({consent:true})};
 q('stop').onclick=()=>owner?.adapter.stop();
 q('cancel').onclick=()=>clear(false,'cancelled');
 q('use').onclick=event=>{
  const o=owner;if(!(event instanceof Event)||event.isTrusted!==true||!o||!match(o))return;const field=draft(),text=o.adapter.snapshot().transcript,combined=append(text);
  if(field.maxLength<0||combined.length>field.maxLength)return;
  const transcript=o.adapter.takeTranscript({approved:true,transcript:text});if(transcript===null)return;
  clear(true,'consumed');field.value=combined;field.dispatchEvent(new Event('input',{bubbles:true}));field.focus({preventScroll:true});
  field.setSelectionRange(combined.length-transcript.length,combined.length);
 };
 for(const field of inputs){
  field.addEventListener('input',()=>{if(owner)clear(false,'inactive')});
  field.form?.addEventListener('submit',()=>clear(true),true);
 }
 controllers.set(key,()=>clear(true));clear(true);
}
function cancel(key){controllers.get(key)?.()}
function cancelAll(){controllers.forEach(fn=>fn())}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible')cancelAll()});root.addEventListener('pagehide',cancelAll);root.addEventListener('hashchange',cancelAll);
root.ChartformConversationLocalSpeech=Object.freeze({mount,cancel,cancelAll});
})(globalThis);
