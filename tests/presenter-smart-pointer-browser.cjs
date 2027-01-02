// Synthetic local speech only. No microphone, external traffic or AI calls.
'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{spawn}=require('node:child_process'),{chromium,chromeBin}=require('./helpers/browser-env.cjs').resolveBrowser();
const {match}=require('../presenter-smart-pointer.js');
require('./presenter-smart-pointer-navigation.cjs');
const target=(label,kind='text')=>({label,kind,node:{}});
const north=target('North','mark'),south=target('South','mark'),profit=target('Operating profit'),generic=target('the'),textNorth=target('North');
assert.equal(match('Revenue is up in North',[north,south,profit]),north);
assert.equal(match('North then South',[north,south]),south);
assert.equal(match('profit increased',[north,profit]),profit);
assert.equal(match('the chart',[generic]),null);
assert.equal(match('North',[north,target('North','mark')]),null);
assert.equal(match('North',[north,textNorth]),north);
assert.equal(match('southeast',[south]),null);
const y=target('2025','mark');assert.equal(match('in 2025',[y,south]),y);
const west=target('West','mark'),westRevenue={...west,label:'West Revenue'},westCost={...target('West','mark'),label:'West Cost'};const revenueWest={...westRevenue,label:'Revenue West'};assert.equal(match('Revenue in West',[westRevenue,westCost,revenueWest]),revenueWest);
assert.equal(match('North',[north,target('North','mark'),textNorth]),textNorth);
(async()=>{let browser,server;try{
 server=spawn('python3',['-B','-c','from pathlib import Path; from scripts import serve; import sys; s=serve.PreviewServer(0,Path.cwd(),(sys.executable,"-c","raise SystemExit(1)"),{});print(s.server_port,flush=True);s.serve_forever()'],{cwd:path.resolve(__dirname,'..'),stdio:['ignore','pipe','ignore']});
 const port=await new Promise((ok,no)=>{let x='';server.stdout.on('data',s=>{x+=s;if(x.includes('\n'))ok(Number(x.trim()))});server.on('exit',no)}),base='http://127.0.0.1:'+port;
 browser=await chromium.launch({executablePath:chromeBin,headless:true,args:['--disable-gpu','--disable-background-networking']});
 for(const [width,motion] of [[320,'reduce'],[1440,'reduce'],[1440,'no-preference']]){
  const ctx=await browser.newContext({locale:'en-IN',viewport:{width,height:width===320?568:900},reducedMotion:motion}),p=await ctx.newPage(),requests=[],errors=[];
  p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(String(e)));
  await ctx.addInitScript(()=>{window.pointerCalls=[];window.pointerRecognizers=[];window.pointerAvailability='available';class Fake{
   static available(o){pointerCalls.push(['available',structuredClone(o)]);return Promise.resolve(pointerAvailability)}
   static install(){throw Error('unexpected install')}
   constructor(){this._local=false;pointerRecognizers.push(this);pointerCalls.push(['construct'])}
   get processLocally(){return this._local}set processLocally(v){this._local=v}
   start(){pointerCalls.push(['start',this.processLocally,this.lang,this.continuous,this.interimResults,this.maxAlternatives]);this.onstart?.()}
   abort(){pointerCalls.push(['abort'])}
  }Object.defineProperty(window,'SpeechRecognition',{value:Fake,configurable:true});window.pointerSpeech=(text,i=0,confidence=undefined,final=true)=>{const instance=pointerRecognizers.at(-1),next=Array.from({length:i+1},()=>({isFinal:false}));next[i]=Object.assign([{transcript:text,confidence}],{isFinal:final});instance.onresult?.({resultIndex:i,results:next})}});
  await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===base&&u.pathname==='/api/status'&&!u.search&&req.method()==='GET'&&req.postData()===null)return route.fulfill({json:{ready:false}});if(u.origin!==base||u.pathname.startsWith('/api/')){requests.push(req.method()+' '+u.href);return route.abort()}return route.continue()});
  await p.goto(base+'/?qa=isolated#studio');await p.waitForFunction(()=>typeof ChartformSmartPointer==='object'&&studioRecoveryReady&&!datasetRestoring);
  await p.evaluate(()=>{const c={...structuredClone(initial),title:'Operating profit',subtitle:'Annual results',type:'bar',headers:['Region','Profit'],rows:[['North',12],['South',20]],source:'Synthetic source',xTitle:'Region',yTitle:'Profit'};openDeckProject({...c,deck:{active:0,slides:[null,{...c,title:'Market coverage',rows:[['West',10],['East',15]]},{...c,title:'Third slide',rows:[['External',7]]}]}})});
  const q=id=>p.locator('#'+id),snap=()=>p.evaluate(()=>JSON.stringify({state,deck:serializeSlideDeck(),undo:undoStack,redo:redoStack,raw:workspaceStorage().getItem('chartform-project')})),calls=()=>p.evaluate(()=>pointerCalls.slice()),markup=()=>q('deckStage').evaluate(e=>e.innerHTML);
  await q('presentDeck').click();await q('deckShow').waitFor();const before=await snap();const source=await markup();
  assert.equal(await p.evaluate(()=>ChartformSmartPointerUI.active()),false);
  assert.equal(await p.evaluate(()=>ChartformSmartPointerUI.remoteRequest()),'local-start-required');
  assert.match(await q('showSmartPointerStatus').textContent(),/Phone requests Smart Pointer/);assert.deepEqual(await calls(),[]);
  assert.deepEqual(await calls(),[]);assert(await q('showSmartPointerOverlay').isHidden());
  await q('showSmartPointer').evaluate(e=>e.click());assert.deepEqual(await calls(),[]);
  const click=async()=>{await p.mouse.move(width/2,(width===320?568:900)-8);await q('showSmartPointer').click()};
  await p.evaluate(()=>pointerAvailability='downloadable');await click();await p.waitForFunction(()=>$('showSmartPointerStatus').textContent.includes('not ready'));assert.equal((await calls()).filter(x=>x[0]==='construct').length,0);
  await p.evaluate(()=>pointerAvailability='available');await click();await p.waitForFunction(()=>$('showSmartPointerStatus').textContent.includes('Ready.'));assert.equal((await calls()).filter(x=>x[0]==='construct').length,0);
  await click();assert.equal(await q('showSmartPointer').getAttribute('aria-pressed'),'true');assert.deepEqual((await calls()).at(-1),['start',true,'en-IN',true,false,1]);
  await p.evaluate(()=>pointerSpeech('North',0));assert(await q('showSmartPointerOverlay').isVisible());assert.equal(await q('showSmartPointerOverlay').locator('ellipse').count(),1);assert.equal(await q('showSmartPointerOverlay').locator('animateMotion').count(),motion==='reduce'?0:1);if(motion!=='reduce')assert.equal(await q('showSmartPointerOverlay').locator('ellipse').evaluate(e=>getComputedStyle(e).animationName),'smart-pointer-draw');
  const shape=await q('showSmartPointerOverlay').locator('ellipse').evaluate(e=>{const b=e.getBoundingClientRect();return {left:b.left,top:b.top,right:b.right,bottom:b.bottom}});assert(shape.left>=-7&&shape.top>=-7&&shape.right<=width+7&&shape.bottom<=(width===320?568:900)+7,JSON.stringify(shape));
  assert.equal(await markup(),source);assert.equal(await snap(),before);
  await p.evaluate(()=>pointerSpeech('Operating profit',1));assert.equal(await q('showSmartPointerOverlay').locator('path').count(),1);
  await p.evaluate(()=>pointerSpeech('nothing identifiable',2));assert(await q('showSmartPointerOverlay').isHidden());
  await p.evaluate(()=>pointerSpeech('South',3));assert(await q('showSmartPointerOverlay').isVisible());await q('showForward').click();assert(await q('showSmartPointerOverlay').isHidden());
  await p.evaluate(()=>pointerSpeech('West',4));assert(await q('showSmartPointerOverlay').isHidden());await p.evaluate(()=>{pointerRecognizers.at(-1).onspeechstart();pointerSpeech('West',5)});assert(await q('showSmartPointerOverlay').isVisible());
  let seq=6;const count=()=>q('showCount').textContent();
  const initialCount=await count();
  const utter=async(text,confidence=.95,final=true)=>{await p.evaluate(([text,i,confidence,final])=>{pointerRecognizers.at(-1).onspeechstart();pointerSpeech(text,i,confidence,final)},[text,seq++,confidence,final]);};
  for(const text of ['The next slide shows profit','Do not go to the next slide','Next slide','When we go to the next slide','“Go to the next slide”','Go to the next slide, maybe later']){await utter(text);assert.equal(await count(),initialCount,text)}
  await utter('Next slide, please',.1);assert.equal(await count(),initialCount);
  await utter('Next slide, please',.95,false);assert.equal(await count(),initialCount);
  await utter("Let's move to the next slide");const advanced=await count();assert.notEqual(advanced,initialCount);assert(await q('showSmartPointerOverlay').isHidden());
  await p.evaluate(i=>{pointerRecognizers.at(-1).onspeechstart();pointerSpeech("Go back one slide",i,.95)},seq-1);assert.equal(await count(),advanced);
  // A non-replayed late final without a new speech start cannot navigate.
  await p.evaluate(i=>{pointerSpeech("Go back one slide",i,.95)},seq++);assert.equal(await count(),advanced);
  await utter("Go back one slide");assert.equal(await count(),initialCount);
  await utter("Next slide, please");assert.equal(await count(),advanced);
  await utter("Next slide, please");assert.equal(await count(),advanced);
  await utter("Go back one slide");assert.equal(await count(),initialCount);
  assert.equal(await snap(),before);
  assert.equal(await p.evaluate(()=>ChartformSmartPointerUI.active()),true);
  assert.equal(await p.evaluate(()=>ChartformSmartPointerUI.remoteRequest()),'stopped');
  assert.equal(await p.evaluate(()=>ChartformSmartPointerUI.active()),false);
  assert.equal((await calls()).at(-1)[0],'abort');
  assert(await q('showSmartPointerOverlay').isHidden());assert.equal(await q('showSmartPointer').getAttribute('aria-pressed'),'false');
  await click();await p.waitForFunction(()=>$('showSmartPointerStatus').textContent.includes('Ready.'));await click();await p.evaluate(()=>pointerSpeech('East',0));assert(await q('showSmartPointerOverlay').isVisible());await p.keyboard.press('Escape');assert(await q('deckShow').evaluate(e=>e.open));assert(await q('showSmartPointerOverlay').isHidden());
  await click();await p.waitForFunction(()=>$('showSmartPointerStatus').textContent.includes('Ready.'));await click();await q('showCommandToggle').click();assert.equal(await q('showSmartPointer').getAttribute('aria-pressed'),'false');
  const originalType=await p.evaluate(()=>showCommandMaster().type);await q('showCommandInput').fill('switch to a line chart');await q('showCommandInput').press('Enter');assert.equal(await p.evaluate(()=>showViewProject().type),'line');assert.equal(await p.evaluate(()=>showCommandMaster().type),originalType);await q('showCommandReset').click();assert.equal(await p.evaluate(()=>showViewProject().type),originalType);
  await q('showClose').click();assert(await q('showSmartPointerOverlay').isHidden());
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);console.log(width+'px '+motion+': local speech only; circle, underline, ambiguity, slide change, cancel and no document/network mutation passed');await ctx.close();
 }
}finally{if(browser)await browser.close();if(server)server.kill()}})().catch(e=>{console.error(e);process.exitCode=1});
