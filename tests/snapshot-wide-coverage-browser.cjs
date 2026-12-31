'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{spawn}=require('node:child_process'),{createHash}=require('node:crypto'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright'),root=path.resolve(__dirname,'..');
const Wide=require('../wide-report.js'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),ui=fs.readFileSync(path.join(root,'long-data-pivot-ui.js'),'utf8');
const initial=Function('return '+app.slice(app.indexOf('const initial = {')+'const initial = '.length,app.indexOf('// Isolate QA,')).trim().replace(/;$/,''))();
const projectBuilder=Function('d','precision','initial','state','recoverableProject',ui.slice(ui.indexOf('function projectForWide('),ui.indexOf('function wideSvg('))+';return projectForWide(d,precision)');
const csv='\ufeffOrders,Quarter,Revenue,PrivateNotes\r\n-2,2024-Q4,0.125,"PRIVATE_SOURCE_SENTINEL\r\nMULTILINE"\r\n0,2025-Q1,0.00,PRIVATE_SOURCE_SENTINEL\r\n,2025-Q2,-0.05,PRIVATE_SOURCE_SENTINEL\r\n',sha=createHash('sha256').update(csv).digest('hex');
const upload=(text=csv,name='report.csv')=>({name,mimeType:'text/csv',buffer:Buffer.from(text)});
async function pair(period='FY2026'){
 const f=new File([csv],'report.csv'),c=await Wide.inspect(f),plan={category:{index:1,header:'Quarter'},metrics:[{index:2,header:'Revenue',chartType:'line',measure:'Revenue',unit:'USD',scale:1000000,cadence:'quarter',confirmed:true},{index:0,header:'Orders',chartType:'horizontal',measure:'Orders',unit:'count',scale:1,cadence:null,confirmed:true}],snapshot:'Synthetic monthly report',period,confirmed:true};
 const r=await Wide.preview(f,c,plan),d=await Wide.confirm(f,c,plan,r,{approvals:r.slides.map(s=>({slot:s.slot,metricIndex:s.mapping.metric.index,approved:true})),wholeApproved:true,current:()=>true});return d.drafts.map(x=>projectBuilder(x,d.precisionBasis,initial,{projectName:'Synthetic wide coverage'},()=>true));
}
(async()=>{let browser,server;try{
 const [a,b]=await pair(),[older]=await pair('FY2025'),wrong=structuredClone(a),moved=structuredClone(b);wrong.rows[0][1]=.25;moved.rows[0][1]=null;moved.rows[2][1]=-2;
 const manual={...structuredClone(initial),title:'Manual chart'},hidden={...structuredClone(initial),title:'Hidden chart',skipPresentation:true};
 const original={...a,deck:{active:0,slides:[null,b,older,wrong,moved,manual,hidden]}};
 server=spawn('python3',['-B','-c','import sys; from pathlib import Path; from scripts import serve; s=serve.PreviewServer(0,Path.cwd(),(sys.executable,"-c","raise SystemExit(1)"),{});print(s.server_port,flush=True);s.serve_forever()'],{cwd:root,stdio:['ignore','pipe','ignore']});const port=await new Promise((ok,fail)=>{let b='';server.stdout.on('data',s=>{b+=s;if(b.includes('\n'))ok(Number(b.trim()))});server.on('exit',fail)}),base='http://127.0.0.1:'+port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 for(const width of process.argv[2]?[Number(process.argv[2])]:[320,1440]){
 const ctx=await browser.newContext({viewport:{width,height:width===320?568:900},reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[],requests=[];p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(String(e)));
 await ctx.route('**/*',r=>{const req=r.request(),u=new URL(req.url());if(u.origin===base&&u.pathname==='/api/status'&&!u.search&&!u.hash&&req.method()==='GET'&&req.postData()===null)return r.fulfill({json:{ready:false}});if(u.origin!==base||u.pathname.startsWith('/api/')){requests.push(req.method()+' '+req.url());return r.abort()}return r.continue()});
 await p.goto(base+'/?qa=isolated#studio');await p.waitForFunction(()=>typeof ChartformSnapshotCoverageUI==='object'&&studioRecoveryReady&&!datasetRestoring);
 // Ordinary native portable deck loaded through the real project file path.
 await p.locator('#projectFile').setInputFiles({name:'synthetic-coverage.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(original))});await p.waitForFunction(()=>state.title==='Revenue'&&slideDeck.length===7);
 await p.locator('#ribbonReview').click();
 const snap=()=>p.evaluate(()=>({state:JSON.stringify(state),deck:JSON.stringify(serializeSlideDeck()),version:explicitSortStateVersion,undo:JSON.stringify(undoStack),redo:JSON.stringify(redoStack),active:activeSlide,raw:workspaceStorage().getItem('chartform-project'),recovery:sessionStorage.getItem('chartform-working-session')}));
 let before=await snap();await p.evaluate(()=>window.coverageRefs={state,rows:state.rows,deck:slideDeck,sibling:slideDeck[1],project:slideDeck[1].project});
 const d=p.locator('#snapshotCoverageDialog'),q=name=>d.locator('[data-'+name+']'),choices=d.locator('input[data-slide]');
 async function open(){await p.locator('#openSnapshotCoverage').click();await d.waitFor({state:'visible'});assert.equal(await choices.count(),6);assert.equal(await d.locator('[data-slide="7"]').count(),0);assert.equal(await q('check').isEnabled(),false)}
 async function choose(numbers=[1,2,3,4,5,6],source=upload(),period='FY2026'){await q('file').setInputFiles(source);await q('period').fill(period);for(const n of numbers)await d.locator('[data-slide="'+n+'"]').check();assert.equal(await q('check').isEnabled(),true)}
 const statuses=()=>q('rows').locator('article').evaluateAll(es=>es.map(e=>[Number(e.dataset.coverageSlide),e.dataset.coverageStatus]));
 async function check(expected){await q('check').click();await q('result').waitFor({state:'visible'});assert.deepEqual(await statuses(),expected);assert.deepEqual(await snap(),before);assert.equal(await p.evaluate(()=>state===coverageRefs.state&&state.rows===coverageRefs.rows&&slideDeck===coverageRefs.deck&&slideDeck[1]===coverageRefs.sibling&&slideDeck[1].project===coverageRefs.project),true)}
 const expected=[[1,'verified'],[2,'verified'],[3,'period-mismatch'],[4,'source-reconstruction-held'],[5,'source-reconstruction-held'],[6,'no-evidence']];
 await open();await choose();await check(expected);assert.match(await q('total').innerText(),/2 of 6/);assert.match(await q('count').innerText(),/6 selected · 0 other visible excluded · 1 hidden excluded/);assert.match(await q('intended').innerText(),new RegExp(sha));assert.match(await q('rows').innerText(),/original two-metric plan|Original plan|original plan/);
 const card=i=>q('rows').locator('[data-coverage-slide="'+i+'"]');
 for(const [i,counts] of [[1,'3 observed values · 1 zero values · 0 missing values'],[2,'2 observed values · 1 zero values · 1 missing values']]){
  assert.equal(await card(i).getAttribute('data-coverage-profile'),'wide-selected-metric');assert.match(await card(i).innerText(),/Verified selected metric/);assert((await card(i).innerText()).includes(counts));assert.match(await card(i).innerText(),/Decoded CSV records 2–4/);assert.doesNotMatch(await card(i).innerText(),/absent cells|all-blank cells/);
  await card(i).locator('summary').click();assert.match(await card(i).innerText(),i===1?/USD × 1,000,000.*category Quarter \(column 2\).*metric column 3/s:/count × 1.*category Quarter \(column 2\).*metric column 1/s);assert.doesNotMatch(await card(i).innerText(),i===1?/Orders/:/Revenue/);assert.deepEqual(await snap(),before);
 }
 assert.doesNotMatch(await d.innerText(),/PRIVATE_SOURCE_SENTINEL|PrivateNotes/);assert.doesNotMatch(await card(4).innerText(),/observed values/);assert.doesNotMatch(await card(5).innerText(),/observed values/);
 const bounds=await d.evaluate(e=>{const r=e.getBoundingClientRect(),b=e.querySelector('.snapshot-coverage-body');return [r.left,r.right,r.top,r.bottom,b.scrollWidth,b.clientWidth]});assert(bounds[0]>=0&&bounds[1]<=width+1&&bounds[2]>=0&&bounds[3]<=(width===320?568:900)+1&&bounds[4]<=bounds[5]+1,JSON.stringify(bounds));
 await q('file').setInputFiles(upload(csv,'renamed.csv'));assert(await q('result').isHidden());await check(expected.map(([i,s])=>[i,s==='verified'?'source-name-mismatch':s]));
 await q('file').setInputFiles(upload(csv.replace('-2,2024-Q4','-3,2024-Q4')));assert(await q('result').isHidden());await check(expected.map(([i,s])=>[i,i<=5?'different-source-bytes':s]));
 await q('period').fill('FY2025');assert(await q('result').isHidden());await q('file').setInputFiles(upload());await check(expected.map(([i,s])=>[i,i===1||i===2?'period-mismatch':i===3?'verified':s]));
 await q('close').click();await d.waitFor({state:'detached'});assert.deepEqual(await snap(),before);
 async function delay(){await p.evaluate(()=>{window.savedCoverage=ChartformSnapshotCoverage;window.coverageRelease=null;window.ChartformSnapshotCoverage={...savedCoverage,review:async(...args)=>{await new Promise(r=>window.coverageRelease=r);return savedCoverage.review(...args)}}})}
 async function pending(){await q('check').click();await p.waitForFunction(()=>typeof window.coverageRelease==='function');assert(await q('result').isHidden())}
 async function release(){await p.evaluate(()=>{window.coverageRelease();window.ChartformSnapshotCoverage=window.savedCoverage});await p.waitForTimeout(500)}
 // One selected wide slot can verify when another selected physical slide
 // is manual; no dependence on the other retained original wide metric.
 await open();await choose([1,6]);await check([[1,'verified'],[6,'no-evidence']]);assert.doesNotMatch(await d.innerText(),/Orders ·/);await q('close').click();
 await open();await choose([1,2]);await delay();await pending();await q('file').setInputFiles(upload(csv,'renamed.csv'));await release();assert(await q('result').isHidden());await check([[1,'source-name-mismatch'],[2,'source-name-mismatch']]);await q('close').click();
 await open();await choose([1,2]);await delay();await pending();await d.locator('[data-slide="2"]').uncheck();await release();assert(await q('result').isHidden());assert(!(await q('check').isEnabled()));await q('close').click();
 await open();await choose([1,2]);await delay();await pending();await p.evaluate(()=>{location.hash='#home';location.hash='#studio'});await release();assert(await q('result').isHidden());assert.match(await q('status').innerText(),/Deck or review scope changed/);await q('close').click();
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);await ctx.close();console.log('PASS actual mounted '+width+'px wide selected metric coverage: exact signed/zero/null, independent line/horizontal, coherent wrong value and moved null held, physical columns and stored basis, source/name/period mismatch, private fields excluded, stale file/scope/route, unchanged project/history/storage.');
 }
 }finally{await browser?.close();if(server&&server.exitCode===null){const done=new Promise(r=>server.once('exit',r));server.kill();await done}}})().catch(e=>{console.error(e);process.exitCode=1});
