'use strict';
const A=require('node:assert/strict'),S=require('../presenter-local-speech');let checks=0;
const test=async(n,fn)=>{await fn();checks++;console.log('PASS',n)};
function fake({initial='downloadable',installResult=true,installedStatus='available',gesture=true,current=true,secure=true,installMissing=false,installError,observer}={}){
 let available=initial,active=current,activated=gesture,release,installPending=false;const calls=[],states=[];
 class R{
 static available(o){calls.push(['available',structuredClone(o)]);return Promise.resolve(available)}
 static install(o){calls.push(['install',structuredClone(o)]);if(installError)throw Object.assign(Error('test'),{name:installError});if(installResult==='pending'){installPending=true;return new Promise(r=>release=(v)=>{available=installedStatus;installPending=false;r(v)})}available=installedStatus;return Promise.resolve(installResult)}
 constructor(){calls.push(['construct']);this._local=false}get processLocally(){return this._local}set processLocally(v){this._local=v}
 start(){calls.push(['start'])}stop(){}abort(){}
 }
 if(installMissing)delete R.install;
 const a=S.create({SpeechRecognition:R,secureContext:secure,current:()=>active,userActivation:()=>activated,onChange:s=>{states.push(s);observer?.(s,{setActive:v=>active=v,setGesture:v=>activated=v})}});
 return {a,calls,states,setActive:v=>active=v,setGesture:v=>activated=v,setAvailable:v=>available=v,release:v=>release(v),pending:()=>installPending};
}
const opts={langs:['en-IN'],processLocally:true,quality:'command'};
(async()=>{
 await test('no automatic download, no microphone before trusted preparation',async()=>{const f=fake();A.deepEqual(f.calls,[]);const s=await f.a.probe('en-IN');A.equal(s.status,'language-pack-required');A.equal(s.canPrepare,true);A.equal(s.canStart,false);A.deepEqual(f.calls,[['available',opts]]);await f.a.prepare({approved:false});f.setGesture(false);await f.a.prepare({approved:true});f.a.start({consent:true});A.deepEqual(f.calls,[['available',opts]])});
 await test('exact install options, re-probe, no auto microphone or transcript',async()=>{const f=fake();await f.a.probe('en-IN');const s=await f.a.prepare({approved:true});A.equal(s.status,'ready');A.equal(s.canPrepare,false);A.equal(s.transcript,'');A.deepEqual(f.calls,[['available',opts],['install',opts],['available',opts]]);await f.a.prepare({approved:true});A.equal(f.calls.length,3)});
 for(const [initial,expected] of [['available','ready'],['downloading','language-pack-downloading'],['unavailable','language-unavailable']])await test('do not prepare '+initial,async()=>{const f=fake({initial});A.equal((await f.a.probe('en-IN')).status,expected);await f.a.prepare({approved:true});A.equal(f.calls.length,1)});
 await test('missing install capability offers typed fallback only',async()=>{const f=fake({installMissing:true});const s=await f.a.probe('en-IN');A.equal(s.status,'language-pack-required');A.equal(s.canPrepare,false);await f.a.prepare({approved:true});A.equal(f.calls.length,1)});
 for(const installedStatus of ['downloadable','downloading','unavailable'])await test('reprobe truth '+installedStatus,async()=>{const f=fake({installedStatus});await f.a.probe('en-IN');const s=await f.a.prepare({approved:true});A.equal(s.canStart,false);A.equal(f.calls.length,3);A.equal(s.status,{downloadable:'language-pack-required',downloading:'language-pack-downloading',unavailable:'language-unavailable'}[installedStatus])});
 for(const v of [false,'true',undefined])await test('install result not literal true held '+v,async()=>{const f=fake({installResult:v===undefined?null:v});await f.a.probe('en-IN');A.equal((await f.a.prepare({approved:true})).status,'language-pack-prepare-failed');A.equal(f.calls.length,2)});
 for(const installError of ['NotAllowedError','SecurityError','AbortError'])await test('installation error '+installError,async()=>{const f=fake({installError});await f.a.probe('en-IN');A.equal((await f.a.prepare({approved:true})).status,installError==='AbortError'?'language-pack-prepare-failed':'policy-blocked');A.equal(f.calls.length,2)});
 await test('pending duplicate check/prepare/start held',async()=>{const f=fake({installResult:'pending'});await f.a.probe('en-IN');const pending=f.a.prepare({approved:true});A.equal(f.a.snapshot().status,'preparing-language');await f.a.prepare({approved:true});await f.a.probe('en-US');f.a.start({consent:true});A.equal(f.calls.length,2);f.release(true);A.equal((await pending).status,'ready');A.deepEqual(f.calls.at(-1),['available',opts])});
 await test('cancel and new locale retire original pending result',async()=>{const f=fake({installResult:'pending'});await f.a.probe('en-IN');const pending=f.a.prepare({approved:true});f.a.cancel();await f.a.probe('en-US');f.release(true);A.equal((await pending).language,'en-US');A.equal(f.a.snapshot().status,'language-pack-required');A.equal(f.calls.length,3)});
 await test('route change while install pending holds result without reprobe',async()=>{const f=fake({installResult:'pending'});await f.a.probe('en-IN');const pending=f.a.prepare({approved:true});f.setActive(false);f.release(true);A.equal((await pending).status,'inactive');A.equal(f.calls.length,2)});
 await test('activation lost or owner retired during render prevents install',async()=>{for(const mode of ['gesture','owner']){const f=fake({observer:(s,{setActive,setGesture})=>{if(s.status==='preparing-language')(mode==='gesture'?setGesture:setActive)(false)}});await f.a.probe('en-IN');A.equal((await f.a.prepare({approved:true})).status,mode==='gesture'?'cancelled':'inactive');A.equal(f.calls.length,1)}});
 console.log('PASS',checks,'explicit language preparation fake tests, zero real packs or microphones');
})().catch(e=>{console.error(e);process.exitCode=1});
