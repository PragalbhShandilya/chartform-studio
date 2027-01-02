// Two separate browser contexts, actual production bundle and an in-memory DB. Fake local speech only.
'use strict';
const assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite'),{execFileSync}=require('node:child_process'),{mkdtempSync,copyFileSync,readFileSync,rmSync}=require('node:fs'),{tmpdir}=require('node:os'),{join}=require('node:path'),{pathToFileURL}=require('node:url'),{createServer}=require('node:http'),{chromium,chromeBin}=require('./helpers/browser-env.cjs').resolveBrowser();
const tmp=mkdtempSync(join(tmpdir(),'chartform-remote-browser-')),db=new DatabaseSync(':memory:');
db.exec(readFileSync('drizzle/0002_presenter_remote.sql','utf8'));
const DB={prepare(sql){const s=db.prepare(sql);return {bind(...args){return {async first(){return s.get(...args)??null},async run(){return s.run(...args)}}}}}};
(async()=>{let browser,server;try{
 execFileSync('python3',['-B','scripts/build_host.py','--output-dir',tmp]);const mod=join(tmp,'server/index.mjs');copyFileSync(join(tmp,'server/index.js'),mod);const {default:worker}=await import(pathToFileURL(mod));let base,errors=[],network=[],remoteBodies=[];
 server=createServer(async(req,res)=>{try{
  const chunks=[];for await(const c of req)chunks.push(c);const body=Buffer.concat(chunks),headers=new Headers();for(const [k,v] of Object.entries(req.headers))if(v)headers.set(k,Array.isArray(v)?v.join(', '):v);
  headers.set('oai-authenticated-user-id','synthetic-owner');if(req.url.startsWith('/api/presenter-remote')){const parsed=JSON.parse(body);remoteBodies.push({op:parsed.op,keys:Object.keys(parsed).sort()})}
  if(req.url.startsWith('/api/')&&!req.url.startsWith('/api/presenter-remote')&&!req.url.startsWith('/api/status')){network.push(req.url);res.writeHead(403);res.end();return}
  const r=await worker.fetch(new Request(base+req.url,{method:req.method,headers,...(req.method==='GET'||req.method==='HEAD'?{}:{body})}),{DB});
  res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))
 }catch(e){errors.push(String(e));res.writeHead(500);res.end('synthetic server failed')}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:chromeBin,headless:true,args:['--disable-gpu','--disable-background-networking']});
 const desk=await browser.newContext({viewport:{width:1440,height:900},locale:'en-IN',reducedMotion:'reduce'}),phone=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'en-IN',reducedMotion:'reduce'});
 for(const ctx of [desk,phone])await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==base){network.push(u.origin);return route.abort()}return route.continue()});
 await desk.addInitScript(()=>{window.phoneVoiceCalls=[];window.phoneVoiceInstances=[];class Fake{static available(o){phoneVoiceCalls.push(['available',o]);return Promise.resolve('available')}constructor(){this._local=false;phoneVoiceInstances.push(this);phoneVoiceCalls.push(['construct'])}get processLocally(){return this._local}set processLocally(v){this._local=v}start(){phoneVoiceCalls.push(['start',this.processLocally]);this.onstart?.()}abort(){phoneVoiceCalls.push(['abort'])}}Object.defineProperty(window,'SpeechRecognition',{value:Fake,configurable:true})});
 const p=await desk.newPage(),m=await phone.newPage();for(const [name,page] of [['desktop',p],['phone',m]]){page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(name+': '+String(e)))}
 await p.goto(base+'/?qa=isolated#studio');await p.waitForFunction(()=>typeof ChartformSmartPointerUI==='object'&&studioRecoveryReady&&!datasetRestoring);
 await p.evaluate(()=>{const c={...structuredClone(initial),title:'Synthetic North',type:'bar',motion:'none',headers:['Area','Revenue'],rows:[['North',12],['South',20]],source:'Synthetic'};openDeckProject({...c,deck:{active:0,slides:[null,{...c,title:'Synthetic South'}]}})});
 const q=id=>p.locator('#'+id),r=id=>m.locator('#'+id);
 await q('presentDeck').click();await q('deckShow').waitFor();
 const original=await p.evaluate(()=>JSON.stringify({deck:serializeSlideDeck(),state,undo:undoStack,redo:redoStack,raw:workspaceStorage().getItem('chartform-project')}));
 await p.mouse.move(710,892);await q('showAudienceToggle').click();await q('showPhoneRemoteToggle').click();await q('showPhoneRemoteCreate').click();
 await q('showPhoneRemoteLink').waitFor({state:'visible'});const link=await q('showPhoneRemoteLink').inputValue();assert.match(link,/presenter-remote\.html#[a-f0-9.-]+$/);assert.equal(db.prepare('SELECT COUNT(*) n FROM presenter_remotes').get().n,1);
 await m.goto(link);await r('remoteConnect').waitFor({state:'visible'});assert(!new URL(m.url()).hash);await r('remoteConnect').click();await r('remoteControls').waitFor({state:'visible'});
 await p.waitForFunction(()=>$('showPhoneRemoteBadge').textContent==='Phone connected');assert(await q('showPhoneRemoteLink').isHidden());assert.equal(await r('remoteSlide').innerText(),'1 / 2');
 const bound=await r('remoteControls').boundingBox();assert(bound.x>=0&&bound.x+bound.width<=390+1,JSON.stringify(bound));
 await r('remoteNext').click();await p.waitForFunction(()=>$('showCount').textContent==='2 / 2');await m.waitForFunction(()=>document.getElementById('remoteSlide').textContent==='2 / 2');assert(await r('remoteNext').isEnabled());assert(await p.locator('#showForward').isDisabled());await r('remotePrevious').click();await p.waitForFunction(()=>$('showCount').textContent==='1 / 2');
 await r('remoteAI').click();await q('showCommandPanel').waitFor({state:'visible'});assert.equal(await q('showCommandInput').inputValue(),'');await m.waitForFunction(()=>document.getElementById('remoteAI').getAttribute('aria-pressed')==='true');
 await r('remoteAI').click();await q('showCommandPanel').waitFor({state:'hidden'});await m.waitForFunction(()=>document.getElementById('remoteAI').getAttribute('aria-pressed')==='false');
 await r('remoteSmart').click();await p.waitForFunction(()=>$('showSmartPointerStatus').textContent.includes('Phone requests Smart Pointer'));assert.deepEqual(await p.evaluate(()=>phoneVoiceCalls),[]);
 // A trusted local gesture starts the synthetic recognizer; the phone may stop it.
 await p.mouse.move(710,892);await q('showSmartPointer').click();await p.waitForFunction(()=>$('showSmartPointerStatus').textContent.includes('Ready.'));
 await q('showSmartPointer').click();await m.waitForFunction(()=>document.getElementById('remoteSmart').getAttribute('aria-pressed')==='true');
 await r('remoteSmart').click();await p.waitForFunction(()=>!ChartformSmartPointerUI.active());assert.deepEqual(await p.evaluate(()=>phoneVoiceCalls.map(x=>x[0])),['available','construct','start','abort']);
 await m.waitForFunction(()=>document.getElementById('remoteSmart').getAttribute('aria-pressed')==='false');assert.equal(await p.evaluate(()=>JSON.stringify({deck:serializeSlideDeck(),state,undo:undoStack,redo:redoStack,raw:workspaceStorage().getItem('chartform-project')})),original);
 // A true device-side disconnect retires the hosted session.
 await r('remoteDisconnect').click();await r('remoteControls').waitFor({state:'hidden'});await q('showPhoneRemoteBadge').waitFor({state:'hidden'});assert.equal(db.prepare('SELECT COUNT(*) n FROM presenter_remotes').get().n,0);
 // Re-opening the consumed link cannot pair again.
 await m.goto(link);await r('remoteConnect').click();await m.waitForFunction(()=>document.getElementById('remoteStatus').textContent.includes('expired'));assert(await r('remoteControls').isHidden());
 await q('showClose').click();assert.deepEqual(network,[]);assert.deepEqual(errors,[]);for(const b of remoteBodies)assert(b.keys.every(k=>['op','state','id','token','action'].includes(k)));
 console.log('Two-browser hosted remote: one-time link, phone navigation, AI toggle, local-only microphone start, phone stop, replay refusal, disconnect, no deck writes or external requests passed.');
 await desk.close();await phone.close();
}finally{if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));db.close();rmSync(tmp,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1});
