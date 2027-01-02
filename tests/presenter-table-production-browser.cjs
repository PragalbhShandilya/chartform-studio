'use strict';
// Synthetic uploaded data, no provider/network/microphone. Test actual Studio → Presenter → recovery.
const assert=require('node:assert/strict'),path=require('node:path'),{spawn}=require('node:child_process'),{chromium,chromeBin}=require('./helpers/browser-env.cjs').resolveBrowser();
const csv=()=>{let lines=['Year,Region,Channel,Product,Revenue,Cost,Lead time'];for(let i=0;i<205;i++)lines.push(`2025,North,Online,${i<200?'A':'B'},${i<200?'1.10':'30.20'},2.33,${i<200?2:6}`);for(let i=0;i<205;i++)lines.push('2024,North,Online,A,2,4,5');for(let i=0;i<201;i++)lines.push('2025,West,Online,C,3,7,8');return Buffer.from(lines.join('\n'))};
(async()=>{let b,s;try{
 s=spawn('python3',['-B','-c','import sys;from pathlib import Path;from scripts import serve;s=serve.PreviewServer(0,Path.cwd(),(sys.executable,"-c","raise SystemExit(1)"),{});print(s.server_port,flush=True);s.serve_forever()'],{cwd:path.join(__dirname,'..'),stdio:['ignore','pipe','ignore']});let port=await new Promise(ok=>s.stdout.once('data',d=>ok(+d.toString().trim()))),base='http://127.0.0.1:'+port;
 b=await chromium.launch({headless:true,executablePath:chromeBin,args:['--disable-gpu','--disable-background-networking']});
 for(const width of [320,1440]){
 const ctx=await b.newContext({viewport:{width,height:width===320?568:900},reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[],requests=[];
 p.on('pageerror',e=>errors.push(String(e)));await ctx.route('**/*',r=>{const q=r.request(),u=new URL(q.url());if(u.origin===base&&u.pathname==='/api/status')return r.fulfill({json:{ready:false}});if(u.origin!==base||u.pathname.startsWith('/api/')){requests.push(q.method()+' '+u.href);return r.abort()}return r.continue()});
 await p.goto(base+'/#studio');await p.waitForFunction(()=>studioRecoveryReady&&!datasetRestoring&&window.ChartformPresenterTable);
 await p.evaluate(()=>{let c={...structuredClone(initial),title:'Synthetic Retail',type:'bar',motion:'none',headers:['Region','Sales'],rows:[['North',1],['West',2]],yTitle:'Sales',source:'Synthetic presentation'};openDeckProject({...c,deck:{active:0,slides:[null,{...c,title:'Second slide'}]}})});
 const q=id=>p.locator('#'+id);await q('datasetFiles').setInputFiles({name:'Orders.csv',mimeType:'text/csv',buffer:csv()});await p.waitForFunction(()=>datasetFiles.get('Orders.csv')?.tables?.length&&!datasetFiles.get('Orders.csv').pending&&recoveryFilesPending===0);
 await q('presentDeck').click();await q('deckShow').waitFor();const master=await p.evaluate(()=>JSON.stringify(slideDeck.map(s=>s.project)));const snap=()=>p.evaluate(()=>JSON.stringify(slideDeck.map(s=>s.project)));const open=async()=>{if(await q('showCommandPanel').isHidden()){await p.mouse.move(width/2,(width===320?568:900)-8);await q('showCommandToggle').click()}};
 const ask=async(t,expected)=>{await open();await q('showCommandInput').fill(t);await q('showCommandInput').press('Enter');await p.waitForFunction(re=>new RegExp(re).test($('showCommandStatus').textContent),expected,{timeout:7000}).catch(async e=>{throw Error(t+' expected '+expected+' got '+await q('showCommandStatus').textContent())});console.log(width,t,await q('showCommandStatus').textContent())};
 await p.evaluate(()=>{window.pageCalls=[];const old=datasetRequest;datasetRequest=(action,payload)=>{if(action==='view')pageCalls.push(payload.request.start);return old(action,payload)}});
 await ask('What was total revenue for online orders in the North in 2025?','371 across 205 rows');assert.deepEqual(await p.evaluate(()=>pageCalls),[0,200,400,600]);assert.equal(await snap(),master);
 await ask('What was total cost for those orders?','477\\.65 across 205 rows');
 await ask('What was total revenue for those orders?','371 across 205 rows');
 await ask('compare that with 2024','410 \\(205 rows\\).*Difference -39');
 await ask('Break that down by product','A 220, B 151');
 await ask('Chart that as a bar chart','Added to Presenter mode slides');assert.deepEqual(await p.evaluate(()=>showViewProject().rows),[['A',220],['B',151]]);
 await ask('Make the bars red','Added to Presenter mode slides');
 await ask('Make the bars blue','Added to Presenter mode slides');assert.equal(await snap(),master);
 await q('showCommandReset').click();assert.equal(await p.evaluate(()=>showViewProject().title),'Synthetic Retail');
 await p.mouse.move(width/2,(width===320?568:900)-8);await q('showClose').click();await q('deckShow').waitFor({state:'hidden'});
 const decks=await p.evaluate(()=>deckExportProjects().map(p=>({title:p.title,rows:p.rows,kind:p.presenterSlide,color:p.color})));assert.equal(decks.length,5);assert.equal(decks[0].title,'Synthetic Retail');assert.equal(decks[1].title,'Second slide');assert(decks.slice(2).every(p=>p.kind===true));assert.equal(decks[3].color,'#e95454');assert.equal(decks[4].color,'#3984ed');
 await p.reload();await p.waitForFunction(()=>studioRecoveryReady&&!datasetRestoring&&slideDeck.length===5);assert.deepEqual(await p.evaluate(()=>deckExportProjects().map(p=>({title:p.title,rows:p.rows,kind:p.presenterSlide,color:p.color}))),decks);
 // An unqualified request with two sources must not silently choose or pool.
 await q('datasetFiles').setInputFiles({name:'Mixed.csv',mimeType:'text/csv',buffer:Buffer.from('Year,Revenue,Region,Currency,Scale\n2025,120,US,USD,1\n2025,100,EU,EUR,1\n2025,2,US,USD,1000')});
 await p.waitForFunction(()=>datasetFiles.get('Mixed.csv')?.tables?.length&&!datasetFiles.get('Mixed.csv').pending&&recoveryFilesPending===0);
 // Existing repository-only synthetic fixture has two visible worksheets
 // and one hidden worksheet. Never expose its hidden sheet to Presenter.
 await q('datasetFiles').setInputFiles({name:'Quarterly.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:require('node:fs').readFileSync(path.join(__dirname,'fixtures','presenter-preflight-multi','base.xlsx'))});
 await p.waitForFunction(()=>datasetFiles.get('Quarterly.xlsx')?.tables?.length===3&&!datasetFiles.get('Quarterly.xlsx').pending&&recoveryFilesPending===0);
 assert.deepEqual(await p.evaluate(()=>datasetFiles.get('Quarterly.xlsx').tables.map(t=>t.presenterVisible)),[true,true,false]);
 await q('presentDeck').click();await q('deckShow').waitFor();const gateBefore=await p.evaluate(()=>JSON.stringify(deckExportProjects()));
 await ask('total revenue in 2025','Name one source first');
 await ask('From Quarterly.xlsx, total revenue in 2026','Name one source first');
 await ask('From Quarterly.xlsx · PrivateHidden, total revenue','Name one source first');
 await ask('From Quarterly.xlsx · All, total revenue in 2026','210 across 2 rows');
 await ask('What was total profit for those rows?','39 across 2 rows');
 await ask('From Quarterly.xlsx · FY2026, total revenue in UK','90 across 1 row');
 await ask('What was total profit for those rows?','15 across 1 row');
 await ask('From Mixed.csv, total revenue in 2025','different Currency');
 await ask('From Mixed.csv, Chart total revenue by region','different Currency');
 await ask('From Mixed.csv, total revenue where currency = USD and scale = 1','120 across 1 row');
 await ask('compare that with scale = 1000','different Scale');
 await ask('From Orders.csv, total revenue for online orders in North in 2025','371 across 205 rows');
 await p.evaluate(()=>{window.realFingerprint=datasetFiles.get('Orders.csv').fingerprint;datasetFiles.get('Orders.csv').fingerprint='test-changed'});
 await ask('What was total cost for those orders?','The source changed');
 await p.evaluate(()=>{datasetFiles.get('Orders.csv').fingerprint=realFingerprint;const old=datasetRequest;window.releaseRead=null;datasetRequest=(action,payload)=>{const pending=old(action,payload);if(action==='view'&&payload.path==='Orders.csv'){datasetRequest=old;return pending.then(out=>new Promise(resolve=>window.releaseRead=()=>resolve(out)))}return pending}});
 await q('showCommandInput').fill('From Orders.csv, total revenue for online orders in North in 2025');await q('showCommandInput').press('Enter');await p.waitForFunction(()=>typeof releaseRead==='function');
 await p.evaluate(()=>{datasetFiles.get('Orders.csv').fingerprint='test-changed-in-flight';releaseRead()});await p.waitForFunction(()=>$('showCommandStatus').textContent.includes('couldn’t verify the complete table'));
 await p.evaluate(()=>datasetFiles.get('Orders.csv').fingerprint=realFingerprint);
 assert.equal(await p.evaluate(()=>JSON.stringify(deckExportProjects())),gateBefore);assert.equal(await p.evaluate(()=>presenterEdits.copies.length),0);
 await p.mouse.move(width/2,(width===320?568:900)-8);await q('showClose').click();
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);console.log(width,'PASS actual uploaded dataset paging, cohort, exact comparisons, saved variants/recovery, source ambiguity, mixed units, stale/late source, no API/external traffic');await ctx.close();
 }
 }finally{if(b)await b.close();if(s)s.kill()}})().catch(e=>{console.error(e);process.exitCode=1});
