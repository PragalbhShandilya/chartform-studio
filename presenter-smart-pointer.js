// Smart Pointer: local speaker-driven visual overlay. No model calls, transcript storage or slide mutation.
(function(root){
'use strict';
const norm=s=>String(s??'').normalize('NFKD').replace(/\p{M}/gu,'').replace(/\bU\.S\./gi,'US').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
const filler=new Set('a an and are as at be by can chart could data do for from has have here how i in is it its of on or our please point see slide so that the these this those to us was we were what when which with would you your'.split(' '));
const meaningful=t=>t.length>=2&&(!filler.has(t)&&/\p{L}/u.test(t)||/^(?:19|20|21)\d{2}$/.test(t));
function match(spoken,candidates){
 const words=norm(spoken).slice(-120).filter(t=>!filler.has(t)||t==='us');if(!words.length)return null;
 let best=null,tied=false;
 for(const c of candidates.slice(0,1200)){
  const label=norm(c.label).filter(t=>!filler.has(t)||t==='us');if(!label.length||label.length>18||!label.some(meaningful)&&label.join(' ')!=='us')continue;
  let found=-1;for(let i=0;i<=words.length-label.length;i++)if(label.every((w,j)=>w===words[i+j]))found=i+label.length-1;
  // Exact phrases outrank partial mentions. A partial mention must be distinctive.
  let score=found>=0?100+label.length*5+(c.kind==='mark'?2:0):0;
  if(found<0&&label.length>1){for(let i=0;i<words.length;i++)if(meaningful(words[i])&&label.includes(words[i])){found=i;score=10+(c.kind==='mark'?1:0)}}
  if(found<0)continue;
  // For equivalent spans, prefer the more specific match and actual chart mark.
  const rank=[score>=100?1:0,found,score];
  const cmp=best?rank[0]-best.rank[0]||rank[1]-best.rank[1]||rank[2]-best.rank[2]:1;
  if(cmp>0){best={c,rank};tied=false}else if(cmp===0&&c.node!==best.c.node)tied=true;
 }
 if(best&&!tied)return best.c;
 if(best&&tied&&best.c.kind==='mark'){const same=candidates.filter(c=>c.kind==='text'&&norm(c.label).join(' ')===norm(best.c.label).join(' '));if(same.length===1)return same[0]}
 return null;
}
// Interpret only a complete, immediate navigation request; never search
// narration for keywords. Quoted, conditional, negative, future or mixed
// utterances consequently fail closed. A separate wake word is optional.
function slideIntent(value){
 if(typeof value!=='string'||value.length>180||/[\p{Cc}\p{Cf}\p{Cs}"“”«»‘]/u.test(value))return null;
 let phrase=value.normalize('NFKC').replace(/’/g,"'").trim().toLowerCase().replace(/\s+/gu,' ');
 const addressed=/^(?:hey )?chart\s*form(?:,\s*|\s+)/.test(phrase);
 if(addressed)phrase=phrase.replace(/^(?:hey )?chart\s*form(?:,\s*|\s+)/,'');
 // Only sentence-final punctuation and a single optional courtesy comma
 // are accepted. Never strip internal punctuation, quotation marks or words.
 const question=phrase.endsWith('?');
 phrase=phrase.replace(/[.!?]$/,'').trim();
 const courtesy=/,? please$/.test(phrase)||phrase.startsWith('please ');
 phrase=phrase.replace(/^please\s+/,'').replace(/,? please$/,'');
 const immediate=/\bnow$/.test(phrase)||phrase.startsWith('now ');
 phrase=phrase.replace(/^now,?\s+/,'').replace(/ now$/,'');
 // A short noun phrase is ambiguous unless addressed or expressly directed.
 if(!question&&(addressed||courtesy||immediate)){
  if(/^(?:the )?next slide$/.test(phrase))return 1;
  if(/^(?:the )?(?:previous|prior) slide$/.test(phrase))return -1;
 }
 const polite=/^(?:can|could|would|will) you /.test(phrase)||/^(?:can|could) we /.test(phrase);
 if(question&&!polite)return null;
 phrase=phrase.replace(/^(?:(?:can|could|would|will) you |(?:can|could) we |let(?:'s| us) )/,'');
 // Direct imperatives and proposals that specify exactly one neighbouring
 // slide. Preserve the regular Presenter arrow's build/slide semantics.
 if(/^(?:(?:go|move|advance|proceed|switch|jump|move on|go on) (?:to |onto )?(?:the )?next slide|(?:go|move|advance) (?:forward )?(?:one|a|1) slide|(?:show|take) (?:me |us )?(?:to )?(?:the )?next slide)$/.test(phrase))return 1;
 if(/^(?:(?:go|move|return|switch|jump|go back|move back) (?:to |onto )?(?:the )?(?:previous|prior) slide|(?:go|move) back (?:one|a|1) slide|(?:show|take) (?:me |us )?(?:back )?(?:to )?(?:the )?(?:previous|prior) slide|take (?:me|us) back (?:one|a|1) slide)$/.test(phrase))return -1;
 return null;
}
const api=Object.freeze({match,norm,slideIntent});
if(typeof module==='object'&&module.exports){module.exports=api;return}
root.ChartformSmartPointer=api;
const dialog=document.getElementById('deckShow'),stage=document.getElementById('deckStage'),button=document.getElementById('showSmartPointer'),overlay=document.getElementById('showSmartPointerOverlay'),status=document.getElementById('showSmartPointerStatus');
if(!dialog||!stage||!button||!overlay||!status)return;
const ns='http://www.w3.org/2000/svg',svg=(name,attrs)=>{const e=document.createElementNS(ns,name);for(const [k,v]of Object.entries(attrs))e.setAttribute(k,String(v));return e};
let r=null,phase='off',epoch=0,sessionTimer=null,eraseTimer=null,activeNode=null,activeKind=null,slide=null,armed=false,navArmed=false,locale='',lastFinal=-1;
const readyContext=()=>dialog.open&&!dialog.classList.contains('rehearsing')&&document.visibilityState==='visible'&&['#studio','#ai'].includes(location.hash)&&stage.firstElementChild?.localName==='svg';
const preferred=()=>root.ChartformPresenterLocalSpeech?.preferredLanguage(navigator.languages,navigator.language)||'';
const eligible=()=>root.ChartformPresenterLocalSpeech?.supportsLocal({SpeechRecognition:root.SpeechRecognition,secureContext:root.isSecureContext})===true;
const trusted=e=>e.isTrusted===true&&navigator.userActivation?.isActive===true;
function clear(){
 if(eraseTimer!==null)clearTimeout(eraseTimer);eraseTimer=null;activeNode=null;activeKind=null;
 overlay.setAttribute('hidden','');overlay.replaceChildren();
}
function paint(next,text=''){
 phase=next;button.setAttribute('aria-pressed',String(next==='listening'||next==='starting'));
 const label=next==='ready'?'Start smart pointer (local microphone)':next==='listening'||next==='starting'?'Stop smart pointer':next==='checking'?'Cancel smart pointer check':'Smart pointer';
 button.setAttribute('aria-label',label);button.title=label;
 dialog.classList.toggle('smart-pointer-active',next==='listening'||next==='starting'||next==='ready'||next==='checking');
 status.textContent=text;status.hidden=!text;
}
function stop(message=''){
 epoch++;if(sessionTimer!==null)clearTimeout(sessionTimer);sessionTimer=null;
 const old=r;r=null;if(old){for(const k of ['onstart','onresult','onerror','onend','onnomatch','onspeechstart','onspeechend'])try{old[k]=null}catch{}try{old.abort()}catch{}}
 slide=null;armed=false;navArmed=false;lastFinal=-1;clear();paint('off',message);
}
// External presentation controls may stop the local recognizer, but a remote
// request never obtains local activation, checks speech or starts listening.
root.ChartformSmartPointerUI=Object.freeze({
 active:()=>phase==='listening'||phase==='starting',
 remoteRequest(){
  if(phase!=='off'){stop();return 'stopped'}
  if(!readyContext())return 'unavailable';
  paint('off','Phone requests Smart Pointer. Select its icon here to start the local microphone.');
  return 'local-start-required';
 }
});
function live(node){
 if(!node?.isConnected||!stage.contains(node))return null;
 for(let e=node;e&&e!==stage;e=e.parentElement){const s=getComputedStyle(e);if(s.display==='none'||s.visibility!=='visible'||Number(s.opacity)<=0.01||e.hasAttribute('hidden'))return null}
 const b=node.getBoundingClientRect(),s=stage.getBoundingClientRect();
 const left=Math.max(b.left,s.left,0),right=Math.min(b.right,s.right,innerWidth),top=Math.max(b.top,s.top,0),bottom=Math.min(b.bottom,s.bottom,innerHeight);
 return right-left>=1&&bottom-top>=1?{left,right,top,bottom,width:right-left,height:bottom-top}:null;
}
function visibleText(el){let value='';for(const n of el.childNodes)if(n.nodeType===3)value+=n.textContent;else if(n.nodeType===1&&n.localName==='tspan')value+=' '+n.textContent;return value.trim()}
function targets(){
 const result=[],s=stage.firstElementChild;if(!s||s.localName!=='svg')return result;
 // A chart mark's own accessible title begins with its displayed category.
 for(const node of s.querySelectorAll('[data-chart-row],[data-hover-label]')){
  if(result.length>=700)break;if(!live(node))continue;
  const title=node.getAttribute('data-hover-label')||Array.from(node.children).find(n=>n.localName==='title')?.textContent||'';
  const parts=title.split(/\s+·\s+/),label=parts[0].split(/:\s*/)[0].trim();
  if(label&&label.length<=100){result.push({node,label,kind:'mark'});const series=parts[1]?.split(/:\s*/)[0]?.trim();if(series&&series.length<=70&&norm(series).some(meaningful)){result.push({node,label:label+' '+series,kind:'mark'},{node,label:series+' '+label,kind:'mark'})}}
 }
 for(const node of s.querySelectorAll('text')){
  if(result.length>=1200)break;if(!live(node)||node.closest('defs,clipPath,mask,pattern,symbol'))continue;
  const label=visibleText(node);if(label&&label.length<=150)result.push({node,label,kind:'text'});
 }
 return result;
}
function render(){
 if(!activeNode||!readyContext()||stage.firstElementChild!==slide){clear();return}
 const b=live(activeNode);if(!b){clear();return}
 const viewport=overlay.getBoundingClientRect(),x=b.left-viewport.left,y=b.top-viewport.top,w=b.width,h=b.height;
 const pad=5,midX=x+w/2,midY=y+h/2;
 const underline=activeKind==='text'&&w>40,rx=Math.max(9,w/2+pad),ry=Math.max(9,h/2+pad),line='M '+(x-pad)+' '+(y+h+3)+' Q '+midX+' '+(y+h+7)+' '+(x+w+pad)+' '+(y+h+3);
 const shape=underline?svg('path',{d:line}):svg('ellipse',{cx:midX,cy:midY,rx,ry});
 shape.setAttribute('pathLength','1');shape.classList.add('smart-pointer-trace');overlay.replaceChildren(shape);
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches){const orbit='M '+(midX+rx)+' '+midY+' A '+rx+' '+ry+' 0 1 1 '+(midX-rx)+' '+midY+' A '+rx+' '+ry+' 0 1 1 '+(midX+rx)+' '+midY;const head=svg('circle',{r:3.5,class:'smart-pointer-head'});head.append(svg('animateMotion',{path:underline?line:orbit,dur:'.42s',fill:'freeze'}));overlay.append(head)}
 overlay.removeAttribute('hidden');
}
function show(c){
 clear();if(!c)return;activeNode=c.node;activeKind=c.kind;overlay.removeAttribute('hidden');render();
 if(activeNode)eraseTimer=setTimeout(clear,3500);
}
function checkSlide(){const next=stage.firstElementChild;if(next!==slide){slide=next;armed=false;navArmed=false;clear()}}
const watcher=new MutationObserver(checkSlide);watcher.observe(stage,{childList:true});
async function probe(){
 if(!readyContext()||!eligible()){stop('On-device speech unavailable. Use the manual pointer.');return}
 const lang=preferred(),C=root.SpeechRecognition;if(!lang){stop('No local speech language available.');return}
 const ticket=++epoch;paint('checking','Checking local speech…');
 let v;try{v=await C.available({langs:[lang],processLocally:true,quality:'dictation'})}catch{v='unavailable'}
 if(ticket!==epoch)return;
 if(!readyContext()||!eligible()||preferred()!==lang){stop();return}
 if(v!=='available'){stop('Local speech is not ready. Use the manual pointer.');return}
 locale=lang;paint('ready','Ready. Click again to start local microphone.');
}
function start(){
 if(phase!=='ready'||!readyContext()||!eligible()||preferred()!==locale){stop();return}
 const ticket=++epoch;const C=root.SpeechRecognition;
 try{
  const recognition=new C();r=recognition;recognition.processLocally=true;recognition.lang=locale;recognition.continuous=true;recognition.interimResults=false;recognition.maxAlternatives=1;
  if(recognition.processLocally!==true||recognition.lang!==locale||recognition.continuous!==true||recognition.interimResults!==false||recognition.maxAlternatives!==1||typeof recognition.start!=='function'||typeof recognition.abort!=='function'){stop('Local speech unavailable.');return}
  slide=stage.firstElementChild;armed=true;navArmed=false;lastFinal=-1;
  const current=()=>{if(ticket!==epoch||r!==recognition)return false;if(!readyContext()||recognition.processLocally!==true||preferred()!==locale){stop();return false}checkSlide();return true};
  recognition.onstart=()=>{if(current())paint('listening','Smart pointer · listening locally. Say “Next slide, please” to navigate.')};
  recognition.onspeechstart=()=>{if(current()&&phase==='listening'){armed=true;navArmed=true}};
  recognition.onresult=event=>{
   if(!current()||phase!=='listening')return;
   const results=event.results,index=event.resultIndex;if(!results||!Number.isInteger(index)||index<0||index>=results.length||results.length>10000)return;
   if(index<=lastFinal){navArmed=false}
   const first=Math.max(index,lastFinal+1),single=results.length===first+1;
   let transcript='',confidence,finals=0;for(let i=first;i<results.length;i++){
    const item=results[i];if(item?.isFinal!==true)continue;
    lastFinal=i;finals++;const value=item.length===1?item[0]?.transcript:null;
    if(typeof value!=='string'||value.length>1000||/[\p{Cc}\p{Cf}\p{Cs}]/u.test(value))continue;
    transcript=value;confidence=item[0]?.confidence;
   }
   // One fresh speech-start + singleton confirmed final per navigation.
   // Disarm on any final, even rejected speech, to avoid acting on fragments
   // of the same utterance or a final replayed after a slide/build change.
   const mayNavigate=navArmed&&single&&finals===1&&(confidence===undefined||Number.isFinite(confidence)&&confidence>=.55&&confidence<=1);
   if(finals)navArmed=false;
   if(!armed||!transcript)return;
   const direction=mayNavigate?slideIntent(transcript):null;
   if(direction!==null){
    const arrow=document.getElementById(direction===1?'showForward':'showBack');
    // Avoid navigation behind active Presenter panels or nested dialogs.
    if(!readyContext()||dialog.querySelector('dialog[open]')||!document.getElementById('showCommandPanel')?.hidden||!document.getElementById('showAudiencePanel')?.hidden)return;
    armed=false;clear();
    if(arrow&&!arrow.disabled&&!arrow.hidden){arrow.click();checkSlide();paint('listening',(direction===1?'Advanced':'Returned')+' · listening locally')}
    else paint('listening','Presentation boundary · listening locally');
    return;
   }
   show(match(transcript,targets()));
  };
  recognition.onerror=()=>{if(current())stop('Local speech stopped. Use the manual pointer or try again.')};
  recognition.onend=()=>{if(ticket===epoch&&r===recognition)stop('Smart pointer stopped. Click to restart.')};
  paint('starting','Starting local microphone…');
  sessionTimer=setTimeout(()=>{if(ticket===epoch)stop('Smart pointer session ended. Click to restart.')},30*60*1000);
  recognition.start();
 }catch{stop('Local microphone unavailable. Use the manual pointer.')}
}
button.addEventListener('click',e=>{if(!trusted(e))return;if(phase==='ready')start();else if(phase!=='off')stop();else probe()});
for(const id of ['showCommandToggle','showLaser','showAudienceToggle'])document.getElementById(id)?.addEventListener('click',()=>{if(phase!=='off')stop()},true);
dialog.addEventListener('keydown',e=>{if(e.key==='Escape'&&phase!=='off'){e.preventDefault();e.stopImmediatePropagation();stop();button.focus({preventScroll:true})}},true);
dialog.addEventListener('close',()=>{if(!dialog.open)stop()});
dialog.addEventListener('cancel',()=>stop());
root.addEventListener('hashchange',()=>stop());root.addEventListener('pagehide',()=>stop());
root.addEventListener('languagechange',()=>stop());document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible')stop()});
root.addEventListener('resize',()=>clear());document.addEventListener('fullscreenchange',()=>clear());
document.getElementById('showClose')?.addEventListener('click',()=>stop(),true);
})(globalThis);
