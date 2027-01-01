'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{spawn}=require('node:child_process'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root=path.resolve(__dirname,'..');
(async()=>{let browser,server;try{
 server=spawn('python3',['-B','-c','import sys; from pathlib import Path; from scripts import serve; server=serve.PreviewServer(0,Path.cwd(),(sys.executable,"-c","raise SystemExit(1)"),{}); print(server.server_port,flush=True); server.serve_forever()'],{cwd:root,stdio:['ignore','pipe','ignore']});
 const port=await new Promise((ok,fail)=>{let data='';server.stdout.on('data',b=>{data+=b;if(data.includes('\n'))ok(Number(data.split('\n')[0]))});server.on('exit',fail)}),base='http://127.0.0.1:'+port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 const errors=[],external=[],provider=[],readiness=[];
 const chart={title:'Synthetic current Revenue',headers:['Region','Revenue','Cost'],type:'bar',subtitle:'Stored chart values',rows:[['North',10,2],['West',null,3],['North',0,0],['South',20,null],['Zero',0,1]],color:'#336699',background:'#111111',source:'Synthetic current table',sourceNote:'Local exact values',sourceLinks:[{title:'Synthetic local source',url:'https://example.invalid/source'}],sourceRows:[['https://example.invalid/source'],[],[],['https://example.invalid/source'],[]]};
 async function page(w,h,route){const c=await browser.newContext({viewport:{width:w,height:h},reducedMotion:'reduce'}),p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===base&&u.pathname==='/api/status'&&!u.search&&!u.hash&&r.request().method()==='GET'&&!r.request().postData()){readiness.push(u.pathname);return r.fulfill({json:{ready:false}})}if(u.origin===base&&u.pathname.startsWith('/api/')){provider.push({path:u.pathname,method:r.request().method(),body:r.request().postData()});return r.fulfill({json:{dataOrigin:'conversation',chart:null,sources:[],rowSources:[],message:'SYNTHETIC explicit uploaded scope response'}})}if(u.origin!==base){external.push(u.origin);return r.abort()}return r.continue()});await p.goto(base+'/?qa=isolated'+route);await p.waitForFunction(()=>typeof ChartformExplicitAggregate==='object'&&typeof explicitAggregateAssistant==='function');return [c,p]}
 const seed=(p,table)=>p.evaluate(table=>{applyState({...structuredClone(initial),...table});aiHasResult=true;if(location.hash==='#ai')renderAIChart();return true},table);
 const snap=p=>p.evaluate(()=>({state:JSON.parse(JSON.stringify(state)),undo:undoStack.length,version:explicitSortStateVersion,activeSlide}));
 const submit=async(p,route,text)=>{if(route==='#studio'){await p.evaluate(()=>setChatOpen(true));await p.locator('#prompt').fill(text);await p.locator('#promptForm').evaluate(f=>f.requestSubmit())}else{await p.locator('#aiPrompt').fill(text);await p.locator('#aiForm').evaluate(f=>f.requestSubmit())}};
 const settled=p=>p.waitForFunction(()=>!assistantRequest);
 async function ask(p,route,text,pattern){const before=await snap(p),requests=provider.length;await submit(p,route,text);await settled(p);const reply=await p.evaluate(()=>chatHistory.at(-1));assert.equal(reply.role,'assistant',JSON.stringify(reply));assert.match(reply.message,pattern,text+' => '+reply.message);assert.deepEqual(await snap(p),before,'read-only '+text);assert.equal(provider.length,requests,'no provider '+text);return reply.message}
 for(const [w,h,route] of [[320,568,'#ai'],[1440,900,'#studio']]){
  const [c,p]=await page(w,h,route);await seed(p,chart);
  await p.evaluate(()=>{datasetFiles.set('unrelated.xlsx',{pending:false,tables:[{name:'unrelated.xlsx · PRIVATE_DATASET',count:1,columns:['PRIVATE_HEADER']}],status:'Synthetic unrelated dataset'});datasetFiles.set('forecast.xlsx',{pending:false,tables:[{name:'forecast.xlsx · Approved sheet',count:1,columns:['Period','Revenue']}],status:'Synthetic approved dataset'});window.arithmeticDatasetReads=[];datasetRequest=async(action,{request})=>{if(action!=='aiContext')throw Error('Unexpected synthetic worker call');window.arithmeticDatasetReads.push(request);return request.tables.map((t,i)=>({id:'dataset-'+i,name:datasetFiles.get(t.path).tables[t.table].name,columns:['Period','Revenue'],rows:[['2026-01',4242]],rowCount:1,complete:true}))}});
  await ask(p,route,'What is the total Revenue?',/Arithmetic sum of Revenue for all current table rows: 30.*4 observed, 1 missing.*2 zero.*2 selected rows have existing source associations; 3 do not/);
  await ask(p,route,'What is the average Revenue?',/Unweighted arithmetic mean of Revenue.*7\.5.*4 observed, 1 missing.*2 zero/);
  await ask(p,route,'What is the total Revenue for North?',/category “North”.*10\. 2 observed, 0 missing.*1 zero/);
  await ask(p,route,'What is the average Revenue for North?',/category “North”.*5\. 2 observed/);
  await ask(p,route,'What is the average Revenue for Zero?',/category “Zero”.*0\. 1 observed, 0 missing.*1 zero/);
  await ask(p,route,'What is the total Revenue for West?',/All selected values are missing/);
  await ask(p,route,'What is the total Revenue and Cost together?',/Choose one exact current numeric column/);
  await ask(p,route,'What is the weighted average Revenue?',/weighted, rolling, or inferred scope is excluded/);
  await ask(p,route,'Do not calculate the total Revenue',/No aggregate was calculated/);
  await ask(p,route,'What is the total Revenue for East?',/No exact matching category/);
  assert.equal(await p.evaluate(()=>window.arithmeticDatasetReads.length),0,'unrelated inventory not read');
  // Re-evaluate after manual current data change, never reuse old results.
  await p.evaluate(()=>update({rows:state.rows.map((r,i)=>i===0?[r[0],100,r[2]]:r),sourceLinks:state.sourceLinks,sourceRows:state.sourceRows}));
  await ask(p,route,'What is the total Revenue?',/all current table rows: 120\./);
  if(w===320){
   const count=provider.length;await submit(p,route,'What is the total Revenue using only forecast.xlsx?');
   const review=p.locator('dialog.cfScopeReview[open],section.cfScopeReview,section.cfScopeInline');await review.waitFor();assert.match(await review.textContent(),/forecast.xlsx/);assert.doesNotMatch(await review.textContent(),/PRIVATE_DATASET|PRIVATE_HEADER|4242/);assert.equal(provider.length,count);
   await review.getByRole('button',{name:'Send to AI',exact:true}).click();await settled(p);assert.equal(provider.length,count+1);const sent=JSON.parse(provider.at(-1).body);assert.deepEqual(sent.datasets.map(t=>t.name),['forecast.xlsx · Approved sheet']);assert.doesNotMatch(provider.at(-1).body,/unrelated.xlsx|PRIVATE_DATASET|PRIVATE_HEADER/);assert.equal(sent.chart,null);assert.equal(await p.evaluate(()=>chatHistory.at(-1).message),'SYNTHETIC explicit uploaded scope response');
  }
  await seed(p,{...chart,headers:['Region','Revenue','revenue']});await ask(p,route,'What is the total Revenue?',/unique exact numeric header/);
  await seed(p,{...chart,rows:[...chart.rows,['north',4,2]],sourceRows:[]});await ask(p,route,'What is the total Revenue for North?',/ambiguous near-identical labels/);
  await seed(p,{...chart,rowCount:9});await ask(p,route,'What is the total Revenue?',/complete ordinary current chart/);
  await seed(p,{...chart,rows:[['A',0.1,0],['B',0.2,0],['C',0,0]],sourceRows:[]});await ask(p,route,'What is the total Revenue?',/0\.3\. 3 observed.*no row-level source evidence claimed/);
  await seed(p,{...chart,rows:[['A',1,0],['B',0,0],['C',0,0]],sourceRows:[]});await ask(p,route,'What is the average Revenue?',/approximately 0\.333333333333/);
  await seed(p,{...chart,rows:[['A',5e-324,0],...Array.from({length:49},(_,i)=>['B'+i,0,0])],sourceRows:[]});await ask(p,route,'What is the average Revenue?',/1e-325\./);
  // Stale in-flight response: submit actual form and switch physical chart in same JS task.
  await p.evaluate(chart=>{installSlideDeck({active:0,slides:[{project:{...structuredClone(initial),...chart}},{project:{...structuredClone(initial),...chart,title:'Different slide',rows:chart.rows.map(r=>[r[0],r[1]===null?null:r[1]*2,r[2]])}}]});showSlide(0);aiHasResult=true;if(location.hash==='#ai')renderAIChart()},chart);
  await ask(p,route,'What is the total Revenue?',/Slide 1.*30\./);
  await p.evaluate(route=>{const input=document.getElementById(route==='#ai'?'aiPrompt':'prompt');input.value='What is the total Revenue?';document.getElementById(route==='#ai'?'aiForm':'promptForm').requestSubmit();storeCurrentSlide();showSlide(1);if(location.hash==='#ai')renderAIChart()},route);
  await settled(p);assert.match(await p.evaluate(()=>chatHistory.at(-1).message),/current chart changed.*No aggregate was calculated/);
  await ask(p,route,'What is the total Revenue?',/Slide 2.*60\./);
  await c.close();console.log('PASS actual '+route+' '+w+'x'+h+' local aggregate: exact repeated group, zero and null, arithmetic precision, source coverage, held partial/ambiguous/compound, manual fresh and stale physical slide; no chart state/undo writes.');
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.equal(provider.length,1);assert.equal(provider[0].path,'/api/chart');assert.equal(provider[0].method,'POST');console.log('PASS local aggregates made no provider calls; one explicit approved uploaded scope to loopback mock only, readiness GETs '+readiness.length);
 }finally{await browser?.close();if(server&&server.exitCode===null){const e=new Promise(r=>server.once('exit',r));server.kill();await e}}})().catch(e=>{console.error(e);process.exitCode=1});
