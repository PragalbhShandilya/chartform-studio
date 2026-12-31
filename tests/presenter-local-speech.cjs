'use strict';
const assert=require('node:assert/strict'),S=require('../presenter-local-speech');
function fake({availability='available',getter=true,secure=true,active=true,gesture=true,throwStart='',observerFail='',mutate}={}){
 const events=[],calls=[],timers=new Map(),instances=[];let seq=0,ready=availability,scope=active,activated=gesture;
 class R{
  static available(o){calls.push(['available',structuredClone(o)]);return typeof ready==='function'?ready():Promise.resolve(ready)}
  static install(){throw Error('Must never install')}
  constructor(){calls.push(['construct']);this._local=false;instances.push(this)}
  get processLocally(){return getter?this._local:false}
  set processLocally(v){calls.push(['local',v]);this._local=v}
  start(){calls.push(['start',this.processLocally,this.lang,this.continuous,this.interimResults,this.maxAlternatives]);if(throwStart)throw Object.assign(Error('fake'),{name:throwStart});this.onstart?.()}
  stop(){calls.push(['stop'])}
  abort(){calls.push(['abort'])}
 }
 if(mutate)mutate(R);
 const a=S.create({SpeechRecognition:R,secureContext:secure,current:()=>scope,userActivation:()=>activated,onChange:s=>{events.push(s);if(s.status===observerFail)throw Error('display failed')},setTimer:(cb,delay)=>{timers.set(++seq,{cb,delay});return seq},clearTimer:id=>timers.delete(id)});
 return {a,calls,events,timers,instances,last:()=>instances.at(-1),setActive:v=>scope=v,setGesture:v=>activated=v,setReady:v=>ready=v,fire(ms){for(const [id,t] of [...timers])if(t.delay===ms){timers.delete(id);t.cb()}},count:name=>calls.filter(c=>c[0]===name).length};
}
const result=(transcript='Hey Chartform, change this chart',isFinal=true)=>({resultIndex:0,results:[Object.assign([{transcript,confidence:.99}],{isFinal})]});
(async()=>{let pass=0;const test=async(name,fn)=>{await fn();pass++;console.log('PASS',name)};
await test('browser preferred language canonicalization only',()=>{
 for(const [languages,language,want] of [[['en-in','en-US'],'en-GB','en-IN'],[['hi-IN','en-US'],'en-US','hi-IN'],[['fr-CA'],'en-US','fr-CA'],[['not a locale','de-de'],'en-GB','de-DE'],[[],'en-gb','en-GB'],[['invalid locale'],undefined,''],[null,'','']]){
  assert.equal(S.preferredLanguage(languages,language),want);
 }
});
await test('static local interface capability is side effect free',()=>{
 const f=fake();let invoked=0;
 class Supported{constructor(){invoked++;throw Error('constructor')}static available(){invoked++;throw Error('probe')}static install(){invoked++;throw Error('install')}get processLocally(){invoked++;return true}set processLocally(v){invoked++}}
 class Legacy{constructor(){invoked++}}
 class NoAvailable{get processLocally(){invoked++;return true}set processLocally(v){invoked++}}
 class NoSetter{static available(){invoked++}get processLocally(){invoked++;return true}}
 for(const [C,secure,expected] of [[Supported,true,true],[Supported,false,false],[undefined,true,false],[Legacy,true,false],[NoAvailable,true,false],[NoSetter,true,false]]){
  assert.equal(S.supportsLocal({SpeechRecognition:C,secureContext:secure}),expected);
 }
 assert.equal(S.supportsLocal({webkitSpeechRecognition:Supported,secureContext:true}),false);
 assert.equal(invoked,0);assert.deepEqual(f.calls,[]);
});
await test('no background activity or permission request on creation',()=>{const f=fake();assert.deepEqual(f.calls,[]);assert.equal(f.a.snapshot().status,'idle');assert.equal(f.a.start({consent:true}).status,'idle')});
await test('exact local readiness only, no recognizer constructor',async()=>{const f=fake();assert.equal((await f.a.probe('en-IN')).status,'ready');assert.deepEqual(f.calls,[['available',{langs:['en-IN'],processLocally:true,quality:'command'}]]);assert.equal(f.count('start'),0)});
for(const [availability,status] of [['downloadable','language-pack-required'],['downloading','language-pack-downloading'],['unavailable','language-unavailable'],[true,'local-service-error'],['unknown','local-service-error'],['__proto__','local-service-error']])await test('readiness '+String(availability),async()=>{const f=fake({availability});assert.equal((await f.a.probe('en-IN')).status,status);assert.equal(f.a.start({consent:true}).status,status);assert.equal(f.count('construct'),0)});
await test('localized support not assumed from prefixed interface',async()=>{const f=fake({mutate:R=>delete R.prototype.processLocally});assert.equal((await f.a.probe('en-US')).status,'local-unsupported');assert.deepEqual(f.calls,[])});
await test('static available missing',async()=>{const f=fake({mutate:R=>delete R.available});assert.equal((await f.a.probe('en-US')).status,'local-unsupported');assert.deepEqual(f.calls,[])});
await test('insecure context blocks capability',async()=>{const f=fake({secure:false});assert.equal((await f.a.probe('en-US')).status,'local-unsupported');assert.deepEqual(f.calls,[])});
await test('language must be explicit canonical',async()=>{const f=fake();assert.equal((await f.a.probe('')).status,'language-required');assert.equal((await f.a.probe('EN-us')).status,'language-required');assert.deepEqual(f.calls,[])});
for(const [name,status] of [['NotAllowedError','policy-blocked'],['SecurityError','policy-blocked'],['AbortError','local-service-error']])await test('capability '+name,async()=>{const f=fake({availability:()=>Promise.reject(Object.assign(Error('no'),{name}))});assert.equal((await f.a.probe('en-US')).status,status);assert.equal(f.count('construct'),0)});
await test('late capability after cancel inert',async()=>{let release;const f=fake({availability:()=>new Promise(r=>release=r)});const p=f.a.probe('en-IN');f.a.cancel();release('available');assert.equal((await p).status,'cancelled');assert.equal(f.count('construct'),0)});
await test('route during capability check held',async()=>{let release;const f=fake({availability:()=>new Promise(r=>release=r)});const p=f.a.probe('en-IN');f.setActive(false);release('available');assert.equal((await p).status,'inactive')});
await test('explicit consent and current activation mandatory',async()=>{const f=fake({gesture:false});await f.a.probe('en-IN');f.a.start({consent:true});assert.equal(f.count('construct'),0);f.setGesture(true);f.a.start({consent:false});assert.equal(f.count('construct'),0);f.a.start({consent:true});assert.deepEqual(f.calls.at(-1),['start',true,'en-IN',false,false,1])});
await test('local flag must read back true before microphone start',async()=>{const f=fake({getter:false});await f.a.probe('en-IN');assert.equal(f.a.start({consent:true}).status,'local-unsupported');assert.equal(f.count('start'),0)});
await test('route before start blocks',async()=>{const f=fake();await f.a.probe('en-IN');f.setActive(false);assert.equal(f.a.start({consent:true}).status,'inactive');assert.equal(f.count('construct'),0)});
const listening=async(fields={})=>{const f=fake(fields);await f.a.probe('en-IN');f.a.start({consent:true});return f};
await test('one final transcript only after ended, explicit one-shot transfer',async()=>{const f=await listening(),r=f.last();assert.equal(f.a.snapshot().status,'listening');r.onresult(result('interim',false));assert.equal(f.a.snapshot().transcript,'');r.onresult(result());assert.equal(f.a.snapshot().status,'stopping');assert.equal(f.a.snapshot().transcript,'');assert.equal(f.count('stop'),1);r.onend();assert.equal(f.a.snapshot().status,'review');assert.equal(f.a.snapshot().transcript,'Hey Chartform, change this chart');assert.equal(f.a.takeTranscript({approved:false,transcript:f.a.snapshot().transcript}),null);assert.equal(f.a.takeTranscript({approved:true,transcript:'other'}),null);f.setGesture(false);assert.equal(f.a.takeTranscript({approved:true,transcript:f.a.snapshot().transcript}),null);f.setGesture(true);assert.equal(f.a.takeTranscript({approved:true,transcript:f.a.snapshot().transcript}),'Hey Chartform, change this chart');assert.equal(f.a.takeTranscript({approved:true,transcript:'Hey Chartform, change this chart'}),null);assert.equal(f.count('start'),1);assert.equal(f.timers.size,0)});
await test('explicit stop lets final result arrive',async()=>{const f=await listening(),r=f.last();f.a.stop();assert.equal(f.a.snapshot().status,'stopping');r.onresult(result('Next slide'));r.onend();assert.equal(f.a.snapshot().transcript,'Next slide');assert.equal(f.count('stop'),1)});
await test('no result at end',async()=>{const f=await listening();f.last().onend();assert.equal(f.a.snapshot().status,'no-result')});
await test('cancel aborts and late retained handlers inert',async()=>{const f=await listening(),r=f.last(),late=r.onresult,end=r.onend;f.a.cancel();late(result());end();assert.equal(f.a.snapshot().status,'cancelled');assert.equal(f.a.snapshot().transcript,'');assert.equal(f.count('abort'),1);assert.equal(f.timers.size,0)});
await test('route change during listening aborts on callback',async()=>{const f=await listening(),r=f.last();f.setActive(false);r.onresult(result());assert.equal(f.a.snapshot().status,'inactive');assert.equal(f.count('abort'),1)});
await test('late final after route cancellation cannot resurrect',async()=>{const f=await listening(),r=f.last(),late=r.onresult;f.setActive(false);f.a.cancel();late(result());assert.equal(f.a.snapshot().status,'cancelled')});
await test('route change after review blocks transcript',async()=>{const f=await listening(),r=f.last();r.onresult(result());r.onend();f.setActive(false);assert.equal(f.a.takeTranscript({approved:true,transcript:f.a.snapshot().transcript}),null);assert.equal(f.a.snapshot().status,'inactive')});
await test('one utterance timeout aborts without result',async()=>{const f=await listening(),r=f.last(),late=r.onresult;f.fire(12000);late(result());assert.equal(f.a.snapshot().status,'timeout');assert.equal(f.count('abort'),1);assert.equal(f.timers.size,0)});
await test('stopping timeout drops pending content',async()=>{const f=await listening(),r=f.last();r.onresult(result());f.fire(2000);assert.equal(f.a.snapshot().status,'timeout');assert.equal(f.a.snapshot().transcript,'');assert.equal(f.count('abort'),1)});
for(const [code,status] of [['not-allowed','permission-blocked'],['service-not-allowed','service-blocked'],['audio-capture','microphone-unavailable'],['language-not-supported','language-unavailable'],['network','local-service-error'],['aborted','cancelled'],['no-speech','no-result'],['__proto__','local-service-error']])await test('recognition error '+code,async()=>{const f=await listening();f.last().onerror({error:code});assert.equal(f.a.snapshot().status,status);assert.equal(f.a.snapshot().transcript,'');assert.equal(f.count('start'),1);assert.equal(f.count('abort'),1)});
await test('synchronous permission exception',async()=>{const f=await listening({throwStart:'NotAllowedError'});assert.equal(f.a.snapshot().status,'permission-blocked');assert.equal(f.count('abort'),1)});
await test('no remote retry after local flag changed',async()=>{const f=await listening(),r=f.last();r.processLocally=false;r.onresult(result());assert.equal(f.a.snapshot().status,'local-unsupported');assert.equal(f.count('abort'),1);assert.equal(f.count('start'),1)});
for(const bad of [result(''),result('x'.repeat(401)),result('hi\u200bthere'),{resultIndex:1,results:[]},{resultIndex:0,results:[Object.assign([{transcript:'a'},{transcript:'b'}],{isFinal:true})]}])await test('ambiguous or malformed result refused',async()=>{const f=await listening();f.last().onresult(bad);assert.equal(f.a.snapshot().status,'ambiguous-result');assert.equal(f.a.snapshot().transcript,'')});
await test('duplicate final result refused',async()=>{const f=await listening(),r=f.last();r.onresult(result('one'));r.onresult(result('two'));assert.equal(f.a.snapshot().status,'ambiguous-result');assert.equal(f.a.snapshot().transcript,'')});
await test('display failure prevents speech start',async()=>{const f=await listening({observerFail:'starting'});assert.equal(f.count('start'),0);assert.equal(f.count('abort'),1)});
await test('no automatic repeated start after completed capture',async()=>{const f=await listening(),r=f.last();r.onend();f.a.start({consent:true});assert.equal(f.count('start'),1)});
console.log(pass+' fake-event local-only speech checks passed; actual microphone starts: 0')})().catch(e=>{console.error(e);process.exitCode=1});
