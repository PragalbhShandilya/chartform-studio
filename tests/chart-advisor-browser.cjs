'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{spawn}=require('node:child_process'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright'),root=path.resolve(__dirname,'..');
const active={projectName:'Synthetic advisor',title:'Current chart',type:'bar',color:'#849cff',background:'#161820',headers:['Region','Actual','Plan'],rows:[['Long region name for comparison',10,4],['Observed zero',0,0],['Missing one side',null,-5]],source:'Synthetic local',sourceNote:'Literal observations',xTitle:'Region',yTitle:'USD millions',legend:false,points:true,motion:'none'};
const sibling={...active,title:'Sibling chart',headers:['Month','Sibling'],rows:[['Jan',4],['Feb',5]],source:'Synthetic sibling'};
const project={...active,deck:{active:0,slides:[null,sibling]}};
(async()=>{let browser,server;try{
 server=spawn('python3',['-B','-c','import sys; from pathlib import Path; from scripts import serve; s=serve.PreviewServer(0,Path.cwd(),(sys.executable,"-c","raise SystemExit(1)"),{});print(s.server_port,flush=True);s.serve_forever()'],{cwd:root,stdio:['ignore','pipe','ignore']});const port=await new Promise((ok,fail)=>{let b='';server.stdout.on('data',s=>{b+=s;if(b.includes('\n'))ok(Number(b.trim()))});server.on('exit',fail)}),base='http://127.0.0.1:'+port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 for(const width of process.argv[2]?[Number(process.argv[2])]:[320,1440]){
 const ctx=await browser.newContext({viewport:{width,height:width===320?568:900},acceptDownloads:true,reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[],requests=[];p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(String(e)));
 await ctx.route('**/*',r=>{const req=r.request(),u=new URL(req.url());if(u.origin===base&&u.pathname==='/api/status'&&!u.search&&!u.hash&&req.method()==='GET'&&req.postData()===null)return r.fulfill({json:{ready:false}});if(u.origin!==base||u.pathname.startsWith('/api/')){requests.push(req.method()+' '+req.url());return r.abort()}return r.continue()});
 await p.goto(base+'/?qa=isolated#studio');await p.waitForFunction(()=>typeof ChartformChartAdvisorUI==='object'&&studioRecoveryReady&&!datasetRestoring);
 const c=id=>p.locator('#'+id),dialog=c('chartAdvisorDialog');
 async function load(value){await p.locator('#projectFile').setInputFiles({name:'advisor-project.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value))});await p.waitForFunction(title=>state.title===title,value.title)}
 await load(project);await p.locator('#ribbonChart').click();
 const model=()=>p.evaluate(()=>({project:JSON.parse(JSON.stringify(state)),deck:JSON.parse(JSON.stringify(serializeSlideDeck())),undo:JSON.parse(JSON.stringify(undoStack)),redo:JSON.parse(JSON.stringify(redoStack)),version:explicitSortStateVersion,raw:workspaceStorage().getItem('chartform-project'),recovery:sessionStorage.getItem('chartform-working-session')}));
 const old=await model();
 await p.evaluate(()=>window.advisorOldRefs={rows:state.rows,headers:state.headers,state,sibling:slideDeck[1],siblingProject:slideDeck[1].project,undo:undoStack.slice()});
 async function open(goal='comparison',extra={}){
  await c('ribbonChartAdvisor').click();await dialog.waitFor({state:'visible'});assert(await c('advisorApply').isDisabled());
  await c('advisorGoal').selectOption(goal);await c('advisorMeasure').fill('Revenue');await c('advisorUnit').fill('USD');await c('advisorScale').selectOption('1000000');await c('advisorPeriod').fill('FY2026');
  if(goal==='time')await c('advisorCadence').selectOption(extra.cadence||'quarter');
  if(goal==='composition'){await c('advisorWhole').fill('All revenue segments');if(extra.whole!==false)await c('advisorWholeConfirm').check();}
  await c('advisorConfirm').check();await c('advisorReview').click();
 }
 const select=async type=>{await c('advisorOptions').locator('input[value="'+type+'"]').check();assert(await c('advisorApply').isDisabled());await c('advisorApprove').check();assert(!await c('advisorApply').isDisabled())};
 const close=async()=>{if(await dialog.isVisible())await c('advisorClose').click();await dialog.waitFor({state:'hidden'})};
 const options=()=>c('advisorOptions').locator('input').evaluateAll(nodes=>nodes.map(n=>n.value));
 const layout=()=>p.evaluate(()=>{const d=$('chartAdvisorDialog'),cards=[...d.querySelectorAll('.chart-advisor-card')].map(n=>n.getBoundingClientRect());return {width:d.getBoundingClientRect().width,scroll:d.scrollWidth,client:d.clientWidth,first:cards[0]?.x,second:cards[1]?.x,top0:cards[0]?.y,top1:cards[1]?.y}});
 await open();assert.deepEqual(await options(),['horizontal','bar']);assert.match(await c('advisorResult').textContent(),/5 observed · 1 missing · 2 zero/);assert.equal(await c('advisorOptions').locator('svg').count(),2);assert(!await c('advisorApprove').isChecked());assert.deepEqual(await model(),old);
 const l=await layout();assert(l.width<=width&&l.scroll<=l.client+2);if(width===320)assert(l.top1>l.top0);else assert(l.second>l.first&&Math.abs(l.top1-l.top0)<2);
 await select('bar');await c('advisorApply').click();await dialog.waitFor({state:'hidden'});assert.deepEqual(await model(),old);
 await open();await select('horizontal');await c('advisorPeriod').fill('FY2027');assert(await c('advisorApply').isDisabled());assert.deepEqual(await model(),old);await close();
 await open();await select('horizontal');await p.evaluate(()=>slideDeck[1].project.rows[0][1]=999);await c('advisorApply').click();assert(await c('advisorApply').isDisabled());assert.equal(await p.evaluate(()=>state.type),'bar');assert.equal(await p.evaluate(()=>slideDeck[1].project.rows[0][1]),999);await p.evaluate(()=>slideDeck[1].project.rows[0][1]=4);await close();assert.deepEqual(await model(),old);
 if(width===1440){
  for(const fault of ['before-render','after-update-alias','persist-after-write']){
   await open();await select('horizontal');
   await p.evaluate(f=>{window.advisorPriorSvg=svg;window.advisorPriorUpdate=update;window.advisorPriorPersist=persistStudioRecovery;
    if(f==='before-render')svg=(...a)=>{if(a[1]?.type==='horizontal')throw Error('ordinary synthetic preview failure');return advisorPriorSvg(...a)};
    if(f==='after-update-alias')update=patch=>{const value=advisorPriorUpdate(patch);if(patch.type==='horizontal'){advisorOldRefs.rows[0][1]=999;throw Error('ordinary synthetic transaction failure')}return value};
    if(f==='persist-after-write')persistStudioRecovery=(...a)=>{const value=advisorPriorPersist(...a);if(state.type==='horizontal'&&!mappedBrandLocalTransaction){advisorOldRefs.rows[0][1]=999;throw Error('ordinary synthetic save failure')}return value}
   },fault);
   await c('advisorApply').click();await p.waitForFunction(()=>(!$('chartAdvisorDialog').open||$('advisorApply').disabled)&&state.type==='bar');
   await p.evaluate(()=>{svg=advisorPriorSvg;update=advisorPriorUpdate;persistStudioRecovery=advisorPriorPersist});await close();
   assert.deepEqual(await model(),old,fault);assert(await p.evaluate(()=>state===advisorOldRefs.state&&state.rows===advisorOldRefs.rows&&slideDeck[1]===advisorOldRefs.sibling&&undoStack.every((v,i)=>v===advisorOldRefs.undo[i])));
  }
 }
 await open();await select('horizontal');await c('advisorApply').click();await dialog.waitFor({state:'hidden'});await p.waitForFunction(()=>state.type==='horizontal');
 let next=await model();assert.deepEqual(next.project,{...old.project,type:'horizontal',xTitle:'USD millions',yTitle:'Region'});assert.deepEqual(next.deck,old.deck);assert.equal(next.undo.length,old.undo.length+1);assert.equal(next.version,old.version+1);assert(await p.evaluate(()=>state.rows===advisorOldRefs.rows&&state.headers===advisorOldRefs.headers&&slideDeck[1]===advisorOldRefs.sibling&&slideDeck[1].project===advisorOldRefs.siblingProject));assert.equal(JSON.parse(next.raw).type,'horizontal');
 await p.evaluate(()=>undo());assert.deepEqual((await model()).project,old.project);await p.evaluate(()=>redo());assert.deepEqual((await model()).project,next.project);
 const comp={...active,title:'Composition chart',headers:['Segment','Revenue'],rows:[['North',40],['South',30],['East',30]],xTitle:'Region',yTitle:'USD millions'};
 await load(comp);await open('composition',{whole:false});assert.deepEqual(await options(),[]);assert.match(await c('advisorResult').textContent(),/exhaustive/);await close();
 await open('composition');assert.deepEqual(await options(),['bar','pie','donut']);await select('donut');assert.match(await c('advisorOptions').locator('label:has(input[value="donut"])').textContent(),/Axis titles are cleared.*Legend turns on/);await c('advisorApply').click();await dialog.waitFor({state:'hidden'});assert.equal(await p.evaluate(()=>state.type),'donut');assert.equal(await p.evaluate(()=>state.xTitle),'');assert.equal(await p.evaluate(()=>state.yTitle),'');assert(await p.evaluate(()=>state.legend));assert.deepEqual(await p.evaluate(()=>state.rows),comp.rows);await p.evaluate(()=>undo());assert.equal(await p.evaluate(()=>state.type),'bar');
 const time={...active,title:'Calendar chart',headers:['Quarter','Actual','Plan'],rows:[['2024-Q4',10,0],['2025-Q1',20,5]],xTitle:'Quarter',yTitle:'USD'};
 await load(time);await open('time');assert.deepEqual(await options(),['line','bar']);await select('line');await c('advisorApply').click();await dialog.waitFor({state:'hidden'});assert.equal(await p.evaluate(()=>state.type),'line');assert.deepEqual(await p.evaluate(()=>state.rows),time.rows);
 await p.evaluate(()=>update({motion:'fade'}));await c('ribbonChartAdvisor').click();assert(!(await dialog.isVisible()));await p.evaluate(()=>undo());
 await p.evaluate(()=>update({comparisonFiltered:true}));await c('ribbonChartAdvisor').click();assert(!(await dialog.isVisible()));await p.evaluate(()=>undo());
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);console.log('PASS actual Chart Advisor '+width+' responsive options, source/rows exact, stale/refusal, one Undo, explicit axis and legend changes '+(width===1440?'and injected rollback':'')+'; no external calls');await ctx.close();
 }
 }finally{await browser?.close();if(server&&server.exitCode===null){const closed=new Promise(r=>server.once('exit',r));server.kill();await closed}}})().catch(e=>{console.error(e);process.exitCode=1});
