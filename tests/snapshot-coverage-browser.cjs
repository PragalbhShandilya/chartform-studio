'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{spawn}=require('node:child_process'),{createHash}=require('node:crypto'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright'),root=path.resolve(__dirname,'..');
const Pivot=require('../long-data-pivot.js'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),ui=fs.readFileSync(path.join(root,'long-data-pivot-ui.js'),'utf8');
const initial=Function('return '+app.slice(app.indexOf('const initial = {')+'const initial = '.length,app.indexOf('// Isolate QA,')).trim().replace(/;$/,''))();
const projectBuilder=Function('d','initial','state','recoverableProject',ui.slice(ui.indexOf('function projectFor(d)'),ui.indexOf('let lastAdd=null;'))+';return projectFor(d)');
const csv='Month,Scenario,Revenue,PrivateNote\nJan,Actual,100,PRIVATE_SOURCE_SENTINEL\nJan,Actual,20,PRIVATE_SOURCE_SENTINEL\nJan,Plan,110,PRIVATE_SOURCE_SENTINEL\nFeb,Actual,0,PRIVATE_SOURCE_SENTINEL\nFeb,Plan,,PRIVATE_SOURCE_SENTINEL\nMar,Actual,-5,PRIVATE_SOURCE_SENTINEL',sha=createHash('sha256').update(csv).digest('hex');
const upload=(text=csv,name='report.csv')=>({name,mimeType:'text/csv',buffer:Buffer.from(text)});
async function chart(title,period='FY2026'){
 const f=new File([csv],'report.csv'),c=await Pivot.inspect(f),m={categoryIndex:0,categoryHeader:'Month',seriesIndex:1,seriesHeader:'Scenario',metricIndex:2,metricHeader:'Revenue',unit:'USD millions',period,rowGrain:'Additive transaction',additiveRowsConfirmed:true,chartType:'bar'},r=await Pivot.preview(f,c,m),d=await Pivot.confirm(f,c,m,r,{approved:true,current:()=>true});
 return {...projectBuilder(d,initial,{projectName:'Synthetic coverage'},p=>Array.isArray(p.rows)),title};
}
(async()=>{let browser,server;try{
 const a=await chart('Current grouped A'),b=await chart('Current grouped B'),older=await chart('Prior declared period','FY2025'),wrong=await chart('Coherent wrong stored evidence');
 wrong.rows[0][1]=121;wrong.queryAudit.longPivot.coverage.cells[0].value=121;wrong.queryAudit.longPivot.coverage.cells[0].exactSum.numerator='121';
 const unaudited={...structuredClone(initial),title:'Manual chart'},wide={...structuredClone(initial),title:'Wide snapshot',queryAudit:{wideReport:{}}},nonchart={...structuredClone(initial),title:'Multi-element report',infographic:{format:'landscape',blocks:[]}},hidden={...structuredClone(initial),title:'Hidden chart',skipPresentation:true},other={...structuredClone(initial),title:'Excluded visible'};
 const original={...a,deck:{active:0,slides:[null,b,older,wrong,unaudited,wide,nonchart,hidden,other]}};
 server=spawn('python3',['-B','-c','import sys; from pathlib import Path; from scripts import serve; s=serve.PreviewServer(0,Path.cwd(),(sys.executable,"-c","raise SystemExit(1)"),{});print(s.server_port,flush=True);s.serve_forever()'],{cwd:root,stdio:['ignore','pipe','ignore']});const port=await new Promise((ok,fail)=>{let b='';server.stdout.on('data',s=>{b+=s;if(b.includes('\n'))ok(Number(b.trim()))});server.on('exit',fail)}),base='http://127.0.0.1:'+port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 for(const width of process.argv[2]?[Number(process.argv[2])]:[320,1440]){
 const ctx=await browser.newContext({viewport:{width,height:width===320?568:900},reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[],requests=[];p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(String(e)));
 await ctx.route('**/*',r=>{const req=r.request(),u=new URL(req.url());if(u.origin===base&&u.pathname==='/api/status'&&!u.search&&!u.hash&&req.method()==='GET'&&req.postData()===null)return r.fulfill({json:{ready:false}});if(u.origin!==base||u.pathname.startsWith('/api/')){requests.push(req.method()+' '+req.url());return r.abort()}return r.continue()});
 await p.goto(base+'/?qa=isolated#studio');await p.waitForFunction(()=>typeof ChartformSnapshotCoverageUI==='object'&&studioRecoveryReady&&!datasetRestoring);
 // Ordinary native portable deck loaded through the real project file path.
 await p.locator('#projectFile').setInputFiles({name:'synthetic-coverage.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(original))});await p.waitForFunction(()=>state.title==='Current grouped A'&&slideDeck.length===9);
 await p.locator('#ribbonReview').click();
 const snap=()=>p.evaluate(()=>({state:JSON.stringify(state),deck:JSON.stringify(serializeSlideDeck()),version:explicitSortStateVersion,undo:JSON.stringify(undoStack),redo:JSON.stringify(redoStack),active:activeSlide,raw:workspaceStorage().getItem('chartform-project'),recovery:sessionStorage.getItem('chartform-working-session')}));
 let before=await snap();await p.evaluate(()=>window.coverageRefs={state,rows:state.rows,deck:slideDeck,sibling:slideDeck[1],project:slideDeck[1].project});
 const d=p.locator('#snapshotCoverageDialog'),q=name=>d.locator('[data-'+name+']'),choices=d.locator('input[data-slide]');
 async function open(){await p.locator('#openSnapshotCoverage').click();await d.waitFor({state:'visible'});assert.equal(await choices.count(),8);assert.equal(await choices.filter({has:p.locator('[data-slide="8"]')}).count(),0);assert.equal(await q('check').isEnabled(),false)}
 async function choose(numbers=[1,2,3,4,5,6,7],source=upload(),period='FY2026'){await q('file').setInputFiles(source);await q('period').fill(period);for(const n of numbers)await d.locator('[data-slide="'+n+'"]').check();assert.equal(await q('check').isEnabled(),true)}
 const statuses=()=>q('rows').locator('article').evaluateAll(es=>es.map(e=>[Number(e.dataset.coverageSlide),e.dataset.coverageStatus]));
 async function check(expected){await q('check').click();await q('result').waitFor({state:'visible'});assert.deepEqual(await statuses(),expected);assert.deepEqual(await snap(),before);assert.equal(await p.evaluate(()=>state===coverageRefs.state&&state.rows===coverageRefs.rows&&slideDeck===coverageRefs.deck&&slideDeck[1]===coverageRefs.sibling&&slideDeck[1].project===coverageRefs.project),true)}
 const expected=[[1,'verified'],[2,'verified'],[3,'period-mismatch'],[4,'source-reconstruction-held'],[5,'no-evidence'],[6,'unsupported'],[7,'unsupported']];
 await open();await choose();await check(expected);assert.match(await q('total').innerText(),/2 of 7/);assert.match(await q('count').innerText(),/7 selected · 1 other visible excluded · 1 hidden excluded/);assert.match(await q('intended').innerText(),new RegExp(sha));assert.match(await q('rows').innerText(),/5 numeric records · 1 zero records · 1 blank records · 1 all-blank cells · 1 absent cells/);assert(!((await d.innerText()).includes('PRIVATE_SOURCE_SENTINEL')||(await d.innerText()).includes('PrivateNote')));assert(!await q('rows').locator('[data-coverage-slide="4"]').innerText().then(t=>t.includes('numeric records')));
 const bounds=await d.evaluate(e=>{const r=e.getBoundingClientRect(),b=e.querySelector('.snapshot-coverage-body');return [r.left,r.right,r.top,r.bottom,b.scrollWidth,b.clientWidth]});assert(bounds[0]>=0&&bounds[1]<=width+1&&bounds[2]>=0&&bounds[3]<=(width===320?568:900)+1&&bounds[4]<=bounds[5]+1,JSON.stringify(bounds));
 await q('file').setInputFiles(upload(csv,'renamed.csv'));assert(await q('result').isHidden());await check(expected.map(([i,s])=>[i,s==='verified'?'source-name-mismatch':s]));
 const lines=csv.split('\n');await q('file').setInputFiles(upload([lines[0],...lines.slice(1).reverse()].join('\n')));assert(await q('result').isHidden());await check(expected.map(([i,s])=>[i,i<=4?'different-source-bytes':s]));
 await q('period').fill('FY2025');assert(await q('result').isHidden());await q('file').setInputFiles(upload());await check(expected.map(([i,s])=>[i,i===1||i===2?'period-mismatch':i===3?'verified':s]));
 await q('close').click();await d.waitFor({state:'detached'});assert.deepEqual(await snap(),before);
 // Delay actual native file read: owner changes during asynchronous work
 // must remove old evidence and never display the late result. Browser test
 // wrapper delays the actual core entry, without altering strict File bytes.
 async function delay(){await p.evaluate(()=>{window.savedCoverage=ChartformSnapshotCoverage;window.coverageRelease=null;window.ChartformSnapshotCoverage={...savedCoverage,review:async(...args)=>{await new Promise(r=>window.coverageRelease=r);return savedCoverage.review(...args)}}})}
 async function pending(){await q('check').click();await p.waitForFunction(()=>typeof window.coverageRelease==='function');assert(await q('result').isHidden())}
 async function release(){await p.evaluate(()=>{window.coverageRelease();window.ChartformSnapshotCoverage=window.savedCoverage});await p.waitForTimeout(500)}
 await open();await choose([1,2]);await delay();await pending();await q('file').setInputFiles(upload(csv,'renamed.csv'));await release();assert(await q('result').isHidden());await check([[1,'source-name-mismatch'],[2,'source-name-mismatch']]);await q('close').click();
 await open();await choose([1,2]);await delay();await pending();await d.locator('[data-slide="2"]').uncheck();await release();assert(await q('result').isHidden());assert(!(await q('check').isEnabled()));await q('close').click();
 await open();await choose([1,2]);await delay();await pending();await q('close').click();await release();assert.equal(await d.count(),0);assert.deepEqual(await snap(),before);
 // Unselected sibling content changes invalidate even if scope is unchanged.
 await open();await choose([1,2]);await delay();await pending();await p.evaluate(()=>{slideDeck[8].project.title='Changed sibling'});await release();assert(await q('result').isHidden());assert.match(await q('status').innerText(),/Deck or review scope changed/);await q('close').click();
 // Route-away/back while pending invalidates the owning dialog, even with
 // current route restored by time the delayed result returns.
 await open();await choose([1,2]);await delay();await pending();await p.evaluate(()=>{location.hash='#home';location.hash='#studio'});await release();assert(await q('result').isHidden());assert.match(await q('status').innerText(),/Deck or review scope changed/);await q('close').click();
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);await ctx.close();console.log('PASS actual mounted '+width+'px grouped snapshot coverage: exact bytes/reconstruction, separate name/period mismatch, coherent wrong record held, no evidence and unsupported visible slides, hidden/excluded counts, private source fields omitted, no writes, late file/scope/close/sibling/route results suppressed.');
 }
 }finally{await browser?.close();if(server&&server.exitCode===null){const done=new Promise(r=>server.once('exit',r));server.kill();await done}}})().catch(e=>{console.error(e);process.exitCode=1});
