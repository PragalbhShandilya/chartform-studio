'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{spawn,execFileSync}=require('node:child_process'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright'),{createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
const csv='Month,Scenario,Revenue,Unrelated\nJan,Actual,100,PRIVATE_UNUSED\nJan,Actual,20,PRIVATE_UNUSED\nJan,Plan,110,PRIVATE_UNUSED\nFeb,Actual,0,PRIVATE_UNUSED\nFeb,Plan,,PRIVATE_UNUSED\nMar,Actual,-5,PRIVATE_UNUSED',sha=createHash('sha256').update(csv).digest('hex'),fixture={name:'synthetic.csv',mimeType:'text/csv',buffer:Buffer.from(csv)};
const expected=[['Jan',120,110],['Feb',0,null],['Mar',-5,null]],base=[['North',10],['South',0]],other=[['West',70],['East',null]];
const project={projectName:'Pivot report fixture',title:'Original active',type:'bar',color:'#849cff',background:'#161820',headers:['Region','Original'],rows:base,source:'Original local',deck:{active:0,slides:[null,{projectName:'Pivot report fixture',title:'Sibling original',type:'line',color:'#849cff',background:'#161820',headers:['Region','Sibling'],rows:other,source:'Synthetic sibling'}]}};
(async()=>{let browser,server;try{
 server=spawn('python3',['-B','-c','import sys; from pathlib import Path; from scripts import serve; server=serve.PreviewServer(0,Path.cwd(),(sys.executable,"-c","raise SystemExit(1)"),{}); print(server.server_port,flush=True); server.serve_forever()'],{cwd:root,stdio:['ignore','pipe','ignore']});const port=await new Promise((ok,fail)=>{let d='';server.stdout.on('data',b=>{d+=b;if(d.includes('\n'))ok(Number(d.split('\n')[0]))});server.on('exit',fail)}),url='http://127.0.0.1:'+port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 for(const [width,height] of [[320,568],[1440,900]]){
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',acceptDownloads:true}),p=await ctx.newPage(),errors=[],external=[];try{
   p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===url&&u.pathname.startsWith('/api/')){if(u.pathname==='/api/status'&&r.request().method()==='GET')return r.fulfill({json:{ready:false}});external.push(u.href);return r.abort()}if(u.origin!==url){external.push(u.href);return r.abort()}return r.continue()});
   await p.goto(url+(width===320?'/?qa=isolated#studio':'/#studio'));await p.waitForFunction(()=>typeof ChartformLongDataPivotUI!=='undefined'&&studioRecoveryReady&&!datasetRestoring);
   await p.locator('#projectFile').setInputFiles({name:'report.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});await p.waitForFunction(()=>state.title==='Original active'&&slideDeck.length===2);
   // Establish real chart history before adding new slide; exact old history
   // must survive both add and dedicated Undo.
   await p.evaluate(()=>update({subtitle:'Original edit'}));
   const model=()=>p.evaluate(()=>({project:JSON.parse(JSON.stringify(state)),deck:JSON.parse(JSON.stringify(serializeSlideDeck())),active:activeSlide,version:explicitSortStateVersion,undo:JSON.parse(JSON.stringify(undoStack)),redo:JSON.parse(JSON.stringify(redoStack)),projectBytes:workspaceStorage().getItem('chartform-project'),recoveryBytes:sessionStorage.getItem('chartform-working-session')}));
   const old=await model();await p.evaluate(()=>window.pivotBefore={state,rows:state.rows,deck:slideDeck,entry:slideDeck[0],sibling:slideDeck[1],siblingProject:slideDeck[1].project,undo:undoStack[0]});
   const d=p.locator('#longPivotDialog');
   async function review(){
    await p.locator('#openLongPivot').click();await d.waitFor({state:'visible'});await d.locator('[data-file]').setInputFiles(fixture);
    await d.locator('[data-choices]').waitFor({state:'visible'});assert.ok(await d.locator('[data-review]').isDisabled());
    await d.locator('[data-category]').selectOption('0');await d.locator('[data-series]').selectOption('1');await d.locator('[data-metric]').selectOption('2');
    for(const [key,value] of [['unit','USD millions'],['period','FY2026 Q1'],['grain','One additive transaction']])await d.locator('[data-'+key+']').fill(value);
    await d.locator('[data-additive]').check();await d.locator('[data-review]').click();await d.locator('[data-preview]').waitFor({state:'visible'});
    assert.ok(await d.locator('[data-apply]').isDisabled());assert.match(await d.locator('[data-source]').textContent(),new RegExp(sha));
    assert.deepEqual(await d.locator('[data-grid] tbody tr').evaluateAll(rows=>rows.map(r=>[...r.cells].map(c=>c.textContent))),[['Jan','120','110'],['Feb','0','(blank)'],['Mar','-5','(blank)']]);
    assert.match(await d.locator('[data-coverage]').textContent(),/Blank only/);assert.match(await d.locator('[data-coverage]').textContent(),/Absent pair/);assert.doesNotMatch(await d.locator('[data-evidence]').textContent(),/PRIVATE_UNUSED/);
    assert.deepEqual(await model(),old);await d.locator('[data-approve]').check();assert.ok(!await d.locator('[data-apply]').isDisabled());
   }
   await review();await d.locator('[data-cancel]').click();await d.waitFor({state:'detached'});assert.deepEqual(await model(),old);
   await review();await d.locator('[data-unit]').evaluate(e=>{e.value='Altered'});await d.locator('[data-apply]').click();assert.ok(await d.locator('[data-apply]').isDisabled());assert.deepEqual(await model(),old);await d.locator('[data-cancel]').click();await d.waitFor({state:'detached'});
   await review();await p.evaluate(()=>workspaceStorage().setItem('chartform-project','external-tab-change'));await d.locator('[data-apply]').click();assert.ok(await d.locator('[data-apply]').isDisabled());assert.equal(await p.evaluate(()=>workspaceStorage().getItem('chartform-project')),'external-tab-change');await p.evaluate(bytes=>workspaceStorage().setItem('chartform-project',bytes),old.projectBytes);assert.deepEqual(await model(),old);await d.locator('[data-cancel]').click();await d.waitFor({state:'detached'});
   await review();await d.locator('[data-approve]').evaluate(e=>e.remove());await d.locator('[data-apply]').click();assert.ok(await d.locator('[data-apply]').isDisabled());assert.deepEqual(await model(),old);await d.locator('[data-cancel]').click();await d.waitFor({state:'detached'});
   await review();await p.evaluate(()=>{const prior=crypto.subtle.digest;window.pivotPriorDigest=prior;crypto.subtle.digest=async function(...args){window.pivotDigestPending=true;await new Promise(r=>window.pivotDigestContinue=r);return prior.apply(crypto.subtle,args)}});
   await d.locator('[data-apply]').click();await p.waitForFunction(()=>window.pivotDigestPending);await d.locator('[data-approve]').uncheck();await p.evaluate(()=>window.pivotDigestContinue());await p.waitForFunction(()=>/Review again before retrying/.test(document.querySelector('#longPivotDialog [role=status]').textContent));assert.deepEqual(await model(),old);await p.evaluate(()=>{crypto.subtle.digest=window.pivotPriorDigest});await d.locator('[data-cancel]').click();await d.waitFor({state:'detached'});
   // Inject a refusal, nested sibling mutation/throw, and actual recovery
   // persistence failure; no partial deck, history, source or storage change.
   if(width===1440)for(const fault of ['pre-render','false-before','throw-after-alias','persist-after']){
    await review();await p.evaluate(fault=>{window.pivotPriorShow=showSlide;window.pivotPriorPersist=persistStudioRecovery;window.pivotPriorSvg=svg;window.pivotObservedFault=null;svg=(...args)=>{if(fault==='pre-render'&&args[1]?.source==='Reviewed local CSV pivot'){window.pivotObservedFault=fault;window.pivotBefore.rows[0][1]=999;throw Error('synthetic pre-render fault')}return window.pivotPriorSvg(...args)};showSlide=(...args)=>{if(fault==='false-before'){window.pivotObservedFault=fault;window.pivotBefore.rows[0][1]=999;return false}const v=window.pivotPriorShow(...args);if(fault==='throw-after-alias'){window.pivotObservedFault=fault;window.pivotBefore.siblingProject.rows[0][1]=999;throw Error('synthetic after-install fault')}return v};persistStudioRecovery=(...args)=>{const v=window.pivotPriorPersist(...args);if(fault==='persist-after'&&state.source==='Reviewed local CSV pivot'){window.pivotObservedFault=fault;throw Error('synthetic persistence failure')}return v}},fault);
    await d.locator('[data-apply]').click();await p.waitForFunction(()=>/Review again before retrying/.test(document.querySelector('#longPivotDialog [role=status]').textContent));assert.equal(await p.evaluate(()=>window.pivotObservedFault),fault);assert.deepEqual(await model(),old);assert.equal(await p.evaluate(()=>state===window.pivotBefore.state&&state.rows===window.pivotBefore.rows&&slideDeck===window.pivotBefore.deck&&slideDeck[0]===window.pivotBefore.entry&&slideDeck[1]===window.pivotBefore.sibling&&undoStack[0]===window.pivotBefore.undo&&!mappedBrandLocalTransaction),true);
    await p.evaluate(()=>{showSlide=window.pivotPriorShow;persistStudioRecovery=window.pivotPriorPersist;svg=window.pivotPriorSvg});await d.locator('[data-cancel]').click();await d.waitFor({state:'detached'});
   }
   await review();await d.locator('[data-apply]').click();await p.waitForFunction(()=>slideDeck.length===3&&activeSlide===1);await d.waitFor({state:'detached'});const added=await model();assert.deepEqual(added.project.rows,expected);assert.deepEqual(added.project.headers,['Month','Actual','Plan']);assert.equal(added.project.queryAudit.longPivot.source.sha256,sha);assert.equal(added.project.queryAudit.longPivot.coverage.cells.find(c=>c.category==='Mar'&&c.series==='Plan').status,'absent');assert.doesNotMatch(JSON.stringify(added),/PRIVATE_UNUSED/);
   assert.deepEqual(added.project.queryAudit.longPivot.coverage.cells[0].recordOrdinals,[2,3]);assert.equal(await p.evaluate(()=>slideDeck[0].project===window.pivotBefore.state&&slideDeck[0].undo[0]===window.pivotBefore.undo&&slideDeck[2]===window.pivotBefore.sibling),true);assert.ok(await p.locator('#undoLongPivot').isVisible());assert.equal(await p.locator('#undoLongPivot').evaluate(e=>document.activeElement===e),true);assert.ok(await p.locator('#undo').isDisabled());
   await p.locator('#undoLongPivot').click();await p.waitForFunction(()=>slideDeck.length===2&&activeSlide===0);assert.deepEqual(await model(),old);assert.equal(await p.evaluate(()=>state===window.pivotBefore.state&&slideDeck===window.pivotBefore.deck&&undoStack[0]===window.pivotBefore.undo),true);assert.ok(!(await p.locator('#undoLongPivot').isVisible()));
   await review();await d.locator('[data-apply]').click();await p.waitForFunction(()=>slideDeck.length===3&&activeSlide===1);await d.waitFor({state:'detached'});
   if(width===1440){
    const beforeUndoFault=await model();await p.evaluate(()=>{window.pivotPriorRender=render;window.pivotUndoFault=null;render=()=>{if(state.title==='Original active'){window.pivotUndoFault='render';window.pivotBefore.rows[0][1]=999;throw Error('synthetic undo render fault')}return window.pivotPriorRender()}});
    await p.locator('#undoLongPivot').click();assert.equal(await p.evaluate(()=>window.pivotUndoFault),'render');assert.deepEqual(await model(),beforeUndoFault);await p.evaluate(()=>{render=window.pivotPriorRender});assert.ok(!(await p.locator('#undoLongPivot').isVisible()));
    await p.locator('#projectActionsButton').click();const [download]=await Promise.all([p.waitForEvent('download'),p.locator('#downloadProject').click()]);const saved=fs.readFileSync(await download.path());await download.delete();assert.doesNotMatch(saved.toString(),/PRIVATE_UNUSED/);const parsed=JSON.parse(saved);assert.equal(parsed.queryAudit.longPivot.source.sha256,sha);
    await p.evaluate(()=>window.beforeReopen=state);await p.locator('#projectFile').setInputFiles({name:'roundtrip.json',mimeType:'application/json',buffer:saved});await p.waitForFunction(()=>state!==window.beforeReopen);assert.deepEqual((await model()).project.rows,expected);assert.ok(!(await p.locator('#undoLongPivot').isVisible()));
    await p.locator('#export').click();const [deck]=await Promise.all([p.waitForEvent('download'),p.locator('button[data-export="pptx"]').click()]);const file=await deck.path();const proof=JSON.parse(execFileSync('python3',['-B','-c',`import zipfile,sys,json,re,xml.etree.ElementTree as E
with zipfile.ZipFile(sys.argv[1]) as z:
 out=[]
 for p in sorted(n for n in z.namelist() if re.fullmatch(r'ppt/charts/chart\\d+\\.xml',n)):
  root=E.fromstring(z.read(p));s=[]
  for v in root.findall('.//{*}ser'):
   n=[e.text for e in v.findall('.//{*}tx//{*}v')]
   cat=[e.text for e in v.findall('.//{*}cat//{*}pt/{*}v')]
   val=[e.text for e in v.findall('.//{*}val//{*}pt/{*}v')]
   s.append([n,cat,[float(x) if x else None for x in val]])
  out.append(s)
 print(json.dumps(out))`,file],{encoding:'utf8'}));await deck.delete();
    assert.equal(proof.length,3);assert.deepEqual(proof[1],[[['Actual'],['Jan','Feb','Mar'],[120,0,-5]],[['Plan'],['Jan','Feb','Mar'],[110,null,null]]]);
   }else{
    await p.locator('#ribbonChart').click();await p.locator('#slideCommands button').filter({hasText:/^Data$/}).click();await p.locator('#sheet input[data-row="1"][data-column="1"]').fill('88');await p.locator('#applySheet').click();await p.waitForFunction(()=>state.rows[0][1]===88);assert.ok(!(await p.locator('#undoLongPivot').isVisible()));assert.equal(await p.evaluate(()=>slideDeck[0].project.rows[0][1]),10);assert.equal(await p.evaluate(()=>slideDeck[2].project.rows[0][1]),70);assert.equal(await p.evaluate(()=>state.queryAudit),null);
   }
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS grouped slide '+width+'x'+height+' actual review, zero/blank/absent, source SHA/ordinal, old deck/history, dedicated Undo, '+(width===1440?'rollback matrix, roundtrip and three native PPTX charts':'normal edit invalidates dedicated Undo'));
  }finally{await ctx.close()}
 }
}finally{await browser?.close();if(server&&server.exitCode===null){const ended=new Promise(r=>server.once('exit',r));server.kill();await ended}}})().catch(e=>{console.error(e);process.exitCode=1});
