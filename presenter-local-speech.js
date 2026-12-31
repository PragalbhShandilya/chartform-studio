// Local-only single-utterance adapter. Inject browser capabilities; never auto-discover, auto-install, stream or start speech.
(function(root){
'use strict';
const stateOf=(status,language='',text='',canPrepare=false)=>Object.freeze({status,language,transcript:status==='review'?text:'',canPrepare,canStart:status==='ready',canStop:status==='starting'||status==='listening',canReview:status==='review',typedFallback:true});
const locale=x=>{if(typeof x!=='string'||x.length>35)return false;try{return Intl.getCanonicalLocales(x).length===1&&Intl.getCanonicalLocales(x)[0]===x}catch{return false}};
// Browser preference only, not speech-language detection. Never probe/install here.
function preferredLanguage(languages,language){
 const choices=Array.isArray(languages)?languages.slice(0,32):[];choices.push(language);
 for(const value of choices){if(typeof value!=='string'||value.length>35)continue;
  try{const normalized=Intl.getCanonicalLocales(value);if(normalized.length===1&&locale(normalized[0]))return normalized[0]}catch{}
 }
 return '';
}
function localInterface(C){try{const d=Object.getOwnPropertyDescriptor(C?.prototype,'processLocally');return typeof C==='function'&&typeof d?.get==='function'&&typeof d?.set==='function'&&typeof C.available==='function'}catch{return false}}
// Static interface shape only: never construct a recognizer, probe availability,
// install a pack, or ask for microphone access from this check.
function supportsLocal({SpeechRecognition:C,secureContext=false}={}){return secureContext===true&&localInterface(C)}
function installSupported(C){try{return typeof C?.install==='function'}catch{return false}}
const options=language=>({langs:[language],processLocally:true,quality:'command'});
function currentText(e){try{if(e.resultIndex!==0||e.results?.length!==1)return null;const r=e.results[0];if(r?.isFinal!==true)return r?.isFinal===false?undefined:null;if(r.length!==1||typeof r[0]?.transcript!=='string')return null;const t=r[0].transcript.trim();return t.length>=1&&t.length<=400&&!/[\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(t)?t:null}catch{return null}}
const errorStatus=code=>{const map={'not-allowed':'permission-blocked','service-not-allowed':'service-blocked','audio-capture':'microphone-unavailable','language-not-supported':'language-unavailable','no-speech':'no-result','aborted':'cancelled','network':'local-service-error'};return typeof code==='string'&&Object.hasOwn(map,code)?map[code]:'local-service-error'};
function create({SpeechRecognition:C,secureContext=false,current=()=>false,userActivation=()=>false,onChange=()=>{},setTimer=setTimeout,clearTimer=clearTimeout}={}){
 let state=stateOf('idle'),epoch=0,recognition=null,timer=null,language='',pending='',ready=false;
 const live=()=>{try{return current()===true}catch{return false}},activated=()=>{try{return userActivation()===true}catch{return false}};
 function noTimer(){if(timer!==null){try{clearTimer(timer)}catch{}timer=null}}
 function retire(abort=true){const r=recognition;recognition=null;noTimer();pending='';ready=false;if(r){for(const k of ['onstart','onresult','onerror','onend','onnomatch'])try{r[k]=null}catch{}if(abort)try{r.abort()}catch{}}}
 function publish(status,text=''){state=stateOf(status,language,text,status==='language-pack-required'&&installSupported(C));try{onChange(state);return true}catch{epoch++;retire();state=stateOf('display-error',language);return false}}
 function finish(status,text='',abort=true){epoch++;retire(abort);publish(status,text)}
 function cancel(){finish('cancelled');return state}
 async function probe(lang){
  if(recognition||state.status==='preparing-language')return state;epoch++;retire();language=locale(lang)?lang:'';const ticket=epoch;
  if(!live())return publish('inactive'),state;
  if(secureContext!==true||!localInterface(C))return publish('local-unsupported'),state;
  if(!language)return publish('language-required'),state;
  return checkAvailability(ticket);
 }
 async function checkAvailability(ticket){
  if(!publish('checking')||ticket!==epoch)return state;
  if(!live())return finish('inactive'),state;
  let result;try{result=await C.available(options(language))}catch(e){if(ticket===epoch)publish(live()?(e?.name==='NotAllowedError'||e?.name==='SecurityError'?'policy-blocked':'local-service-error'):'inactive');return state}
  if(ticket!==epoch)return state;if(!live())return finish('inactive'),state;
  const statuses={available:'ready',downloadable:'language-pack-required',downloading:'language-pack-downloading',unavailable:'language-unavailable'};
  ready=result==='available';publish(typeof result==='string'&&Object.hasOwn(statuses,result)?statuses[result]:'local-service-error');return state
 }
 // Installation is separate from microphone consent; the UI must supply
 // a trusted user click and this adapter must still own the exact locale.
 async function prepare({approved=false}={}){
  if(state.status!=='language-pack-required'||state.canPrepare!==true||!installSupported(C)||!localInterface(C)||secureContext!==true)return state;
  if(!live())return finish('inactive'),state;
  if(approved!==true||!activated())return state;
  const ticket=++epoch,chosen=language;ready=false;
  if(!publish('preparing-language')||ticket!==epoch)return state;
  if(!live())return finish('inactive'),state;
  if(!activated())return finish('cancelled'),state;
  let installed;
  try{installed=await C.install(options(chosen))}catch(e){
   if(ticket!==epoch)return state;if(!live()||language!==chosen)return finish('inactive'),state;
   publish(e?.name==='NotAllowedError'||e?.name==='SecurityError'?'policy-blocked':'language-pack-prepare-failed');return state;
  }
  if(ticket!==epoch)return state;if(!live()||language!==chosen)return finish('inactive'),state;
  if(installed!==true)return publish('language-pack-prepare-failed'),state;
  return checkAvailability(ticket);
 }
 function start({consent=false}={}){
  // Must be called synchronously from the explicit user's activation after a separate read-only readiness probe.
  if(recognition||!ready||state.status!=='ready')return state;
  if(!live())return finish('inactive'),state;
  if(consent!==true||!activated())return state;
  ready=false;const ticket=++epoch;
  try{
   if(secureContext!==true||!localInterface(C))return finish('local-unsupported'),state;
   const r=new C();recognition=r;r.processLocally=true;r.lang=language;r.continuous=false;r.interimResults=false;r.maxAlternatives=1;
   if(r.processLocally!==true||r.lang!==language||r.continuous!==false||r.interimResults!==false||r.maxAlternatives!==1||typeof r.start!=='function'||typeof r.stop!=='function'||typeof r.abort!=='function')return finish('local-unsupported'),state;
   const owned=()=>epoch===ticket&&recognition===r;
   const check=()=>{if(!owned())return false;if(!live()){finish('inactive');return false}if(r.processLocally!==true){finish('local-unsupported');return false}return true};
   r.onstart=()=>{if(check()&&state.status==='starting')publish('listening')};
   r.onerror=e=>{if(check())finish(errorStatus(e?.error))};
   r.onnomatch=()=>{if(check())finish('no-result')};
   r.onresult=e=>{if(!check())return;const text=currentText(e);if(text===undefined)return;if(text===null||pending)return finish('ambiguous-result');pending=text;requestStop()};
   r.onend=()=>{if(!check())return;const text=pending;finish(text?'review':'no-result',text,false)};
   if(!publish('starting')||!check()||state.status!=='starting'||!activated())return finish('cancelled'),state;
   timer=setTimer(()=>{if(check())finish('timeout')},12000);
   if(!check()||state.status!=='starting'||!activated())return finish('cancelled'),state;
   r.start();return state
  }catch(e){if(epoch===ticket)finish(e?.name==='NotAllowedError'||e?.name==='SecurityError'?'permission-blocked':'local-service-error');return state}
 }
 function requestStop(){const r=recognition,ticket=epoch;if(!r||state.status==='stopping')return state;if(!live())return finish('inactive'),state;
  if(!publish('stopping')||recognition!==r||epoch!==ticket)return state;
  noTimer();try{timer=setTimer(()=>{if(recognition===r&&epoch===ticket)finish('timeout')},2000);r.stop()}catch{if(recognition===r)finish('local-service-error')}return state
 }
 function takeTranscript({approved=false,transcript=''}={}){
  if(state.status!=='review'||approved!==true||transcript!==state.transcript||!live()||!activated()){if(!live())finish('inactive');return null}
  const result=state.transcript;finish('consumed');return result
 }
 return Object.freeze({probe,prepare,start,stop:requestStop,cancel,snapshot:()=>state,takeTranscript});
}
const api=Object.freeze({create,supportsLocal,preferredLanguage});if(typeof module==='object'&&module.exports)module.exports=api;else root.ChartformPresenterLocalSpeech=api;
})(globalThis);
