'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{spawn}=require('node:child_process'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root=path.resolve(__dirname,'..');
(async()=>{let browser,server;try{
 server=spawn('python3',['-B','-c','import sys; from pathlib import Path; from scripts import serve; server=serve.PreviewServer(0,Path.cwd(),(sys.executable,"-c","raise SystemExit(1)"),{}); print(server.server_port,flush=True); server.serve_forever()'],{cwd:root,stdio:['ignore','pipe','ignore']});
 const port=await new Promise((ok,fail)=>{let data='';server.stdout.on('data',b=>{data+=b;if(data.includes('\n'))ok(Number(data.split('\n')[0]))});server.on('exit',fail)}),base='http://127.0.0.1:'+port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 const errors=[],external=[],provider=[],readiness=[];
 const chart={title:'Synthetic current Sales',headers:['Month','Sales (USD)'],type:'bar',subtitle:'Current synthetic values',rows:[['Jan 2026',150],['Dec 2025',120],['Jan 2025',100],['2026-02',180],['February 2025',90]],color:'#336699',background:'#111111',source:'Synthetic current table',sourceNote:'Local exact data',sourceLinks:[],sourceRows:[]};
 const rate={...chart,headers:['Quarter','Margin (%)','Volume'],rows:[['2026 Q1',25,500],['Q1 2025',10,0],['Q4 2025',20,100]]};
 async function page(w,h,route){const c=await browser.newContext({viewport:{width:w,height:h},reducedMotion:'reduce'}),p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===base&&u.pathname==='/api/status'&&!u.search&&!u.hash&&r.request().method()==='GET'&&!r.request().postData()){readiness.push(u.pathname);return r.fulfill({json:{ready:false}})}if(u.origin===base&&u.pathname.startsWith('/api/')){provider.push({path:u.pathname,method:r.request().method(),body:r.request().postData()});return r.fulfill({json:{dataOrigin:'conversation',chart:null,sources:[],rowSources:[],message:'SYNTHETIC explicit uploaded scope response'}})}if(u.origin!==base){external.push(u.origin);return r.abort()}return r.continue()});await p.goto(base+'/?qa=isolated'+route);await p.waitForFunction(()=>typeof chartPeriodAnswer==='function'&&typeof localComparison==='function');return [c,p]}
 const seed=(p,table)=>p.evaluate(table=>{applyState({...structuredClone(initial),...table});aiHasResult=true;if(location.hash==='#ai')renderAIChart();return true},table);
 const snap=p=>p.evaluate(()=>({state:JSON.parse(JSON.stringify(state)),undo:undoStack.length,version:explicitSortStateVersion,activeSlide}));
 const submit=async(p,route,text)=>{if(route==='#studio'){await p.evaluate(()=>setChatOpen(true));await p.locator('#prompt').fill(text);await p.locator('#promptForm').evaluate(f=>f.requestSubmit())}else{await p.locator('#aiPrompt').fill(text);await p.locator('#aiForm').evaluate(f=>f.requestSubmit())}};
 const settled=p=>p.waitForFunction(()=>!assistantRequest);
 async function ask(p,route,text,pattern){const before=await snap(p),requests=provider.length;await submit(p,route,text);await settled(p);const reply=await p.evaluate(()=>chatHistory.at(-1));assert.equal(reply.role,'assistant',JSON.stringify(reply));assert.match(reply.message,pattern,text+' => '+reply.message);assert.deepEqual(await snap(p),before,'read-only '+text);assert.equal(provider.length,requests,'no provider '+text);return reply.message}
 const first='Calculate percent change in Sales from Dec 2025 to Jan 2026',correct='Actually, use Jan 2025 as the base instead.',yearly='What was YoY growth in Sales in Jan 2026?',monthly='Actually, use MoM instead.';
 for(const [w,h,route] of [[320,568,'#ai'],[1440,900,'#studio']]){
  const [c,p]=await page(w,h,route);await seed(p,chart);
  await p.evaluate(()=>{datasetFiles.set('unrelated.xlsx',{pending:false,tables:[{name:'unrelated.xlsx · PRIVATE_DATASET',count:1,columns:['PRIVATE_HEADER']}],status:'Synthetic unrelated dataset'});datasetFiles.set('forecast.xlsx',{pending:false,tables:[{name:'forecast.xlsx · Approved sheet',count:1,columns:['Period','Sales']}],status:'Synthetic approved dataset'});window.arithmeticDatasetReads=[];datasetRequest=async(action,{request})=>{if(action!=='aiContext')throw Error('Unexpected synthetic worker call');window.arithmeticDatasetReads.push(request);return request.tables.map((t,i)=>({id:'dataset-'+i,name:datasetFiles.get(t.path).tables[t.table].name,columns:['Period','Sales'],rows:[['2026-01',4242]],rowCount:1,complete:true}))}});
  await ask(p,route,first,/120 in Dec 2025 and 150 in Jan 2026.*is 25%/);await ask(p,route,correct,/100 in Jan 2025 and 150 in Jan 2026.*is 50%/);
  await p.evaluate(()=>update({rows:state.rows.map(r=>r[0]==='Jan 2025'?[r[0],50]:r)}));
  await ask(p,route,'What about YoY?',/50 in Jan 2025 and 150 in Jan 2026.*is 200%/);await ask(p,route,monthly,/is 25%/);await ask(p,route,'And for February 2026?',/150 in Jan 2026 and 180 in 2026-02.*is 20%/);
  assert.equal(await p.evaluate(()=>window.arithmeticDatasetReads.length),0,'unrelated inventory not read');
  // Explicit named uploaded request follows existing exact outbound scope and
  // requires the data-context review. Only approved synthetic dataset sent.
  if(w===320){
   const count=provider.length;await submit(p,route,'Calculate YoY growth in Sales for Jan 2026 using only forecast.xlsx');
   const review=p.locator('dialog.cfScopeReview[open],section.cfScopeReview,section.cfScopeInline');await review.waitFor();assert.match(await review.textContent(),/forecast.xlsx/);assert.doesNotMatch(await review.textContent(),/PRIVATE_DATASET|PRIVATE_HEADER|4242/);assert.equal(provider.length,count);
   await review.getByRole('button',{name:'Send to AI',exact:true}).click();await settled(p);assert.equal(provider.length,count+1);const sent=JSON.parse(provider.at(-1).body);assert.deepEqual(sent.datasets.map(t=>t.name),['forecast.xlsx · Approved sheet']);assert.doesNotMatch(provider.at(-1).body,/unrelated.xlsx|PRIVATE_DATASET|PRIVATE_HEADER/);assert.equal(sent.chart,null);assert.equal(await p.evaluate(()=>chatHistory.at(-1).message),'SYNTHETIC explicit uploaded scope response');
  }
  await seed(p,chart);await ask(p,route,yearly,/is 50%/);
  await seed(p,{...chart,rows:[...chart.rows,['January 2025',300]]});await ask(p,route,yearly,/duplicate/);
  await seed(p,{...chart,rows:[['Jan 2026',150],['Dec 2025',120]]});await ask(p,route,yearly,/January 2025.*missing/);
  await seed(p,{...chart,rows:[['Jan 2026',150],['Jan 2025',null]]});await ask(p,route,yearly,/missing or nonnumeric/);
  await seed(p,{...chart,headers:['Product','Sales'],rows:[['A',150],['B',120]]});await ask(p,route,yearly,/time column/);
  await seed(p,{...chart,headers:['Month','Sales (USD)','Sales (EUR)'],rows:chart.rows.map(r=>[...r,r[1]])});await ask(p,route,yearly,/Which series/);
  await seed(p,rate);const q='What was the quarter-over-quarter change in Margin for Q1 2026?';await ask(p,route,q,/5 percentage points.*is 25%/);await ask(p,route,'What about YoY?',/15 percentage points.*is 150%/);await ask(p,route,'In percentage points?',/change is 15 pp/);await ask(p,route,'Percent instead',/is 150%/);await ask(p,route,'Calculate YoY growth in Volume for Q1 2026',/starting value is zero/);
  // Same header and date labels but different physical slide. Earlier user
  // comparison context cannot authorize a baseline correction on this slide.
  await p.evaluate(chart=>{installSlideDeck({active:0,slides:[{project:{...structuredClone(initial),...chart}},{project:{...structuredClone(initial),...chart,rows:chart.rows.map(r=>[r[0],r[1]*2])}}]});showSlide(0);aiHasResult=true;if(location.hash==='#ai')renderAIChart()},chart);
  await ask(p,route,first,/is 25%/);await p.evaluate(()=>{storeCurrentSlide();showSlide(1);if(location.hash==='#ai')renderAIChart()});
  await ask(p,route,correct,/Which measure and ending period/);await ask(p,route,monthly,/Which measure and ending period/);await ask(p,route,yearly,/is 50%/);
  await c.close();console.log('PASS actual '+route+' '+w+'x'+h+' current arithmetic: calendar/correction/cadence, mixed units, ambiguous/missing, unrelated uploads and stale slide');
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.equal(provider.length,1);assert.equal(provider[0].path,'/api/chart');assert.equal(provider[0].method,'POST');console.log('PASS local calculations made no provider calls; one explicit approved uploaded scope to loopback mock only, readiness GETs '+readiness.length);
 }finally{await browser?.close();if(server&&server.exitCode===null){const e=new Promise(r=>server.once('exit',r));server.kill();await e}}})().catch(e=>{console.error(e);process.exitCode=1});
