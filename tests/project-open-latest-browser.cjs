'use strict';
// Browser-only synthetic JSON project file open races and whole-deck stale guards.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root=path.resolve(__dirname,'..');
(async()=>{let browser,server;try{
 server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost'),p=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!p.startsWith(root+path.sep))throw Error('Path');res.setHeader('Content-Type',p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':'text/html');res.end(await fs.readFile(p))}catch{res.statusCode=404;res.end()}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 for(const width of (process.env.QA_WIDTH?[Number(process.env.QA_WIDTH)]:[390,1440])){
  const c=await browser.newContext({viewport:{width,height:width<500?780:900}});try{
   const p=await c.newPage(),errors=[],external=[];p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==base||u.pathname.startsWith('/api/')){external.push(u.href);return r.abort()}return r.continue()});
   await p.goto(base+'/?qa=isolated#studio');await p.waitForFunction(()=>typeof openDeckProject==='function'&&typeof state==='object');
   const fixture=await p.evaluate(()=>{window.makeProject=(title,multi=true)=>{const make=(t,rows)=>({...structuredClone(initial),projectName:title,title:t,infographic:null,type:'bar',headers:['Month','Value'],rows,source:'Synthetic local QA',skipPresentation:false});const first=make(title,[['Jan',20],['Feb',8],['Mar',0]]);return multi?{...first,deck:{active:0,slides:[null,make(title+' sibling',[['Jan',4],['Feb',null],['Mar',7]])]}}:first};openDeckProject(makeProject('Current deck'));return Object.fromEntries(['A','B','C','D','Same A','Same B','Sibling stale','Active stale','Route stale','Legacy'].map(label=>[label,JSON.stringify(makeProject(label,label!=='Legacy'))]))});
   await p.evaluate(()=>{const original=File.prototype.text;window.fileGates=new Map();File.prototype.text=async function(){const text=await original.call(this);if(!this.name.endsWith('.json'))return text;let tag=this.name;try{tag=JSON.parse(text).title}catch{}await new Promise(resolve=>fileGates.set(tag,resolve));return text};window.releaseFile=tag=>{const gate=fileGates.get(tag);if(!gate)throw Error('Missing gate '+tag);fileGates.delete(tag);gate()}});
   const file=p.locator('#projectFile'),status=p.locator('#status'),snapshot=()=>p.evaluate(()=>JSON.stringify(serializeDeckProject())),title=()=>p.evaluate(()=>state.title);
   const waitTitle=t=>p.waitForFunction(t=>state.title===t,t);
   async function choose(tag,{name=tag+'.json',text=fixture[tag]}={}){await file.setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(text)});await p.waitForFunction(tag=>fileGates.has(tag),tag);assert.equal(await file.inputValue(),'')}
   async function release(tag){await p.evaluate(tag=>releaseFile(tag),tag);await p.waitForTimeout(80)}
   const before=await snapshot();
   // Older read resolves first; newest selection still owns opening.
   await choose('A');await choose('B');await release('A');assert.equal(await snapshot(),before);await release('B');await waitTitle('B');assert.equal(await status.textContent(),'Project opened');assert(await p.evaluate(()=>slideDeck.length===2&&slideDeck[1].project.title==='B sibling'&&slideDeck[1].project.rows[1][1]===null));
   // Newer read resolves first; an older valid or malformed result may not
   // overwrite successful status, picker, source, or the current deck.
   await choose('C');await choose('D');await release('D');await waitTitle('D');const d=await snapshot(),opened=await status.textContent();await release('C');assert.equal(await snapshot(),d);assert.equal(await status.textContent(),opened);
   await choose('old-malformed.json',{name:'old-malformed.json',text:'{invalid'});await choose('B');await release('B');await waitTitle('B');const b=await snapshot();await release('old-malformed.json');assert.equal(await snapshot(),b);assert.equal(await status.textContent(),'Project opened');
   await choose('old-malformed.json',{name:'old-malformed.json',text:'{bad'});await choose('D');await release('old-malformed.json');assert.equal(await snapshot(),b);assert.doesNotMatch(await status.textContent(),/JSON|Expected|Unexpected/i);await release('D');await waitTitle('D');
   // Identical file name is reselectable during an old read.
   await choose('Same A',{name:'same.json'});await choose('Same B',{name:'same.json'});await release('Same A');assert.equal(await title(),'D');await release('Same B');await waitTitle('Same B');
   // Real approved sibling-only meeting edit leaves active state ref equal;
   // a delayed project open must refuse rather than discard that edit.
   await p.evaluate(()=>{openDeckProject(makeProject('Current deck'));window.savedActiveRef=state});
   await choose('Sibling stale');await p.evaluate(()=>DeckReview.meeting());const dialog=p.locator('#meetingRevisions');await dialog.locator('textarea').fill('Slide 2: Title: Approved sibling while file reads');await dialog.locator('[data-review]').click();assert.equal(await dialog.locator('[data-edit-index]:checked').count(),1);await dialog.locator('[data-apply]').click();
   assert(await p.evaluate(()=>state===savedActiveRef&&slideDeck[1].project.title==='Approved sibling while file reads'));const afterSibling=await snapshot();await dialog.locator('[data-close]').click();await release('Sibling stale');assert.equal(await snapshot(),afterSibling);assert.match(await status.textContent(),/Review your current deck edits/);
   // Ordinary active change and navigation to a different route are stale too.
   await choose('Active stale');await p.evaluate(()=>update({title:'Active changed'}));const afterActive=await snapshot();await release('Active stale');assert.equal(await snapshot(),afterActive);assert.match(await status.textContent(),/Review your current deck edits/);
   await choose('Route stale');await p.evaluate(()=>history.replaceState(null,'','#ai'));await release('Route stale');assert.equal(await snapshot(),afterActive);assert.match(await p.locator('#aiStatus').textContent(),/Review your current deck edits/);await p.evaluate(()=>history.replaceState(null,'','#studio'));
   // A current malformed file still gives feedback; no accidental clearing.
   await choose('current-malformed.json',{name:'current-malformed.json',text:'{not valid'});await release('current-malformed.json');assert.equal(await snapshot(),afterActive);assert.notEqual(await status.textContent(),'Project opened');
   // Valid legacy single and current multi project still open exactly.
   await choose('Legacy');await release('Legacy');await waitTitle('Legacy');assert(await p.evaluate(()=>slideDeck.length===1&&state.rows[2][1]===0));
   await choose('B');await release('B');await waitTitle('B');assert.equal(await snapshot(),b);
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.equal(await p.evaluate(()=>fileGates.size),0);console.log('PASS '+width+' latest project file wins both orders, malformed old ignored, same-name retry, approved sibling-only stale guard, active/route stale, valid legacy/multi roundtrip, no external network.');
  }finally{await c.close()}
 }
 }finally{await browser?.close();server?.closeAllConnections();if(server)await new Promise(r=>server.close(r))}})().catch(error=>{console.error(error);process.exitCode=1});
