'use strict';
// Actual pointer navigation and spreadsheet Apply, independent local panel and
// desktop inspector. No forced click, external service, or customer data.
const assert=require('node:assert/strict'),path=require('node:path'),{spawn}=require('node:child_process'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root=path.resolve(__dirname,'..');
const host=[['North',30],['South',0],['West',null]],local=[['Jan',20],['Feb',0],['Mar',null]],sibling=[['A',60],['B',null]];
(async()=>{let browser,server;try{
 server=spawn('python3',['-B','-c','import sys; from pathlib import Path; from scripts import serve; server=serve.PreviewServer(0,Path.cwd(),(sys.executable,"-c","raise SystemExit(1)"),{}); print(server.server_port,flush=True); server.serve_forever()'],{cwd:root,stdio:['ignore','pipe','ignore']});
 const port=await new Promise((ok,fail)=>{let d='';server.stdout.on('data',b=>{d+=b;if(d.includes('\n'))ok(Number(d.split('\n')[0]))});server.on('exit',fail)}),base='http://127.0.0.1:'+port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 for(const [width,height] of [[320,568],[390,844],[650,900],[1440,900]]){
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[],network=[];
  try{
   p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===base&&u.pathname.startsWith('/api/')){if(u.pathname==='/api/status'&&r.request().method()==='GET')return r.fulfill({json:{ready:false}});network.push(u.href);return r.abort()}if(u.origin!==base){network.push(u.href);return r.abort()}return r.continue()});
   await p.goto(base+'/?qa=isolated#studio');await p.waitForFunction(()=>typeof studioRecoveryReady!=='undefined'&&studioRecoveryReady);
   const collapsed=()=>p.evaluate(()=>$('studioView').classList.contains('inspector-collapsed')),rows=()=>p.evaluate(()=>structuredClone(state.rows));
   const ribbon=name=>p.locator('#slideCommands button').filter({hasText:new RegExp('^'+name+'$')});
   const model=()=>p.evaluate(()=>({rows:structuredClone(state.rows),undo:undoStack.length,redo:redoStack.length,draft:hasWorkingDataDraft()}));
   const openProject=async(isPanel)=>{await p.locator('#projectFile').setInputFiles({name:'mobile-data.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({projectName:'Mobile data fixture',title:isPanel?'Dashboard fixture':'Ordinary fixture',type:'bar',color:'#849cff',background:'#161820',headers:['Region','Revenue'],rows:host,source:'Synthetic only',...(isPanel?{infographic:{format:'landscape',blocks:[{id:'one',kind:'chart',title:'Panel one',chartType:'bar',series:0,x:20,y:40,width:360,height:290,localTable:{headers:['Month','Revenue'],rows:local}},{id:'two',kind:'chart',title:'Panel two',chartType:'line',series:0,x:430,y:40,width:360,height:190,localTable:{headers:['Area','Plan'],rows:sibling}},{id:'shared',kind:'chart',title:'Host panel',chartType:'bar',series:0,x:430,y:240,width:360,height:190}]}}:{})}))});await p.waitForFunction(title=>state.title===title,isPanel?'Dashboard fixture':'Ordinary fixture');};
   const inspect=async()=>{await p.locator('#ribbonChart').click();await ribbon('Titles').click();assert.equal(await collapsed(),false);};
   const navigate=async(tab='chart')=>{if(tab==='home')await p.locator('#ribbonHome').click();await ribbon('Data').click();assert.equal(await collapsed(),width<=980);if(width<=980){assert.equal(await p.evaluate(()=>document.activeElement.id),'dataHeading');assert.equal(await p.locator('#data').isVisible(),true)}};
   const cell=p.locator('#sheet input[data-row="1"][data-column="1"]');
   const physicalApply=async()=>{await p.locator('#applySheet').scrollIntoViewIfNeeded();await p.locator('#applySheet').click()};
   const expected=(source,n)=>[[source[0][0],n],...source.slice(1)];
   await openProject(false);await inspect();await navigate('chart');await cell.click();await cell.fill('42');
   assert.deepEqual(await rows(),host);assert.equal((await model()).draft,true);
   // Reopening tools must not auto-close until an intentional Data action or
   // sheet focus, and navigation must not apply/discard the pending draft.
   await inspect();await navigate('home');assert.equal(await cell.inputValue(),'42');assert.deepEqual(await rows(),host);
   const before=await model();await physicalApply();await p.waitForFunction(()=>state.rows[0][1]===42);
   assert.deepEqual(await rows(),expected(host,42));assert.equal((await model()).undo,before.undo+1);assert.equal((await model()).draft,false);
   await p.locator('#undo').click();assert.deepEqual(await rows(),host);await p.locator('#redo').click();assert.deepEqual(await rows(),expected(host,42));
   await inspect();await p.locator('#ribbonChart').focus();await cell.focus();assert.equal(await collapsed(),width<=980,JSON.stringify(await p.evaluate(()=>({active:document.activeElement.outerHTML.slice(0,200),classes:$('studioView').className,hidden:$('data').hidden}))));assert.equal(await cell.evaluate(e=>e===document.activeElement),true);assert.deepEqual(await rows(),expected(host,42));
   await openProject(true);await p.locator('#ribbonHome').click();await ribbon('Layout').click();await p.locator('#infoBlockSelect').selectOption('one');await p.locator('#infoEditChart').click();await p.waitForFunction(()=>editingInfoChart!==null);assert.deepEqual(await rows(),local);
   await inspect();await navigate('chart');await cell.click();await cell.fill('51');assert.deepEqual(await rows(),local);await inspect();await navigate('home');assert.equal(await cell.inputValue(),'51');await physicalApply();await p.waitForFunction(()=>state.rows[0][1]===51);assert.deepEqual(await rows(),expected(local,51));
   await p.locator('#infoReturn').click();await p.waitForFunction(()=>editingInfoChart===null);const deckRows=()=>p.evaluate(()=>({host:structuredClone(state.rows),one:structuredClone(state.infographic.blocks.find(b=>b.id==='one').localTable.rows),two:structuredClone(state.infographic.blocks.find(b=>b.id==='two').localTable.rows)}));assert.deepEqual(await deckRows(),{host,one:expected(local,51),two:sibling});
   await p.locator('#undo').click();assert.deepEqual(await deckRows(),{host,one:local,two:sibling});await p.locator('#redo').click();assert.deepEqual(await deckRows(),{host,one:expected(local,51),two:sibling});
   await p.locator('#ribbonHome').click();await ribbon('Layout').click();await p.locator('#infoBlockSelect').selectOption('shared');await p.locator('#infoEditChart').click();await p.waitForFunction(()=>editingInfoChart!==null);assert.deepEqual(await rows(),host);
   await inspect();await navigate('chart');await cell.click();await cell.fill('35');await physicalApply();await p.waitForFunction(()=>state.rows[0][1]===35);assert.deepEqual(await rows(),expected(host,35));
   await p.locator('#infoReturn').click();await p.waitForFunction(()=>editingInfoChart===null);assert.deepEqual(await deckRows(),{host:expected(host,35),one:expected(local,51),two:sibling});
   await p.locator('#undo').click();assert.deepEqual(await deckRows(),{host,one:expected(local,51),two:sibling});await p.locator('#redo').click();assert.deepEqual(await deckRows(),{host:expected(host,35),one:expected(local,51),two:sibling});
   assert.deepEqual(errors,[]);assert.deepEqual(network,[]);console.log('PASS '+width+'x'+height+' ordinary / independent / shared panel: physical Data, Apply, draft and Undo/Redo, sibling and desktop inspector');
  }finally{await ctx.close()}
 }
}finally{await browser?.close();if(server&&server.exitCode===null){const x=new Promise(r=>server.once('exit',r));server.kill();await x}}})().catch(e=>{console.error(e);process.exitCode=1});
