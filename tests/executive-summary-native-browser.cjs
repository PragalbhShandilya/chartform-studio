'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright'),{createHash}=require('node:crypto'),Pivot=require('../long-data-pivot.js'),Wide=require('../wide-report.js'),Summary=require('../executive-summary.js');
const root=path.resolve(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),ui=fs.readFileSync(path.join(root,'long-data-pivot-ui.js'),'utf8');
const initial=Function('return '+app.slice(app.indexOf('const initial = {')+'const initial = '.length,app.indexOf('// Isolate QA,')).trim().replace(/;$/,''))();
const groupedBuilder=Function('d','initial','state','recoverableProject',ui.slice(ui.indexOf('function projectFor(d)'),ui.indexOf('let lastAdd=null;'))+';return projectFor(d)');
const wideBuilder=Function('d','precision','initial','state','recoverableProject',ui.slice(ui.indexOf('function projectForWide('),ui.indexOf('function wideSvg('))+';return projectForWide(d,precision)');
const groupedCsv='Month,Scenario,Revenue,Notes\nJan,Actual,100,PRIVATE_SENTINEL\nJan,Actual,20,PRIVATE_SENTINEL\nJan,Plan,110,PRIVATE_SENTINEL\nFeb,Actual,0,PRIVATE_SENTINEL\nFeb,Plan,,PRIVATE_SENTINEL\nMar,Actual,-5,PRIVATE_SENTINEL';
const wideCsv='Orders,Quarter,Revenue,Notes\n-2,2024-Q4,.1,PRIVATE_SENTINEL\n0,2025-Q1,.3,PRIVATE_SENTINEL\n,2025-Q2,-.05,PRIVATE_SENTINEL';
const hash=s=>createHash('sha256').update(s).digest('hex');
async function grouped(raw=groupedCsv){const f=new File([raw],'grouped.csv'),c=await Pivot.inspect(f),m={categoryIndex:0,categoryHeader:'Month',seriesIndex:1,seriesHeader:'Scenario',metricIndex:2,metricHeader:'Revenue',unit:'USD millions',period:'FY2026',rowGrain:'One additive record',additiveRowsConfirmed:true,chartType:'bar'},r=await Pivot.preview(f,c,m),d=await Pivot.confirm(f,c,m,r,{approved:true,current:()=>true});return groupedBuilder(d,initial,{projectName:'Synthetic'},()=>true)}
async function wide(raw=wideCsv){const f=new File([raw],'wide.csv'),c=await Wide.inspect(f),m={category:{index:1,header:'Quarter'},metrics:[{index:2,header:'Revenue',chartType:'line',measure:'Revenue',unit:'USD',scale:1000000,cadence:'quarter',confirmed:true},{index:0,header:'Orders',chartType:'horizontal',measure:'Orders',unit:'count',scale:1,cadence:null,confirmed:true}],snapshot:'Synthetic quarter report',period:'FY2027',confirmed:true},r=await Wide.preview(f,c,m),d=await Wide.confirm(f,c,m,r,{wholeApproved:true,approvals:r.slides.map(s=>({slot:s.slot,metricIndex:s.mapping.metric.index,approved:true})),current:()=>true});return d.drafts.map(x=>wideBuilder(x,d.precisionBasis,initial,{projectName:'Synthetic'},()=>true))}
(async()=>{let browser,server;try{
 const a=await grouped(),[b,c]=await wide(wideCsv.replace('-.05,PRIVATE_SENTINEL','0.123456789012345,PRIVATE_SENTINEL')),tampered=structuredClone(a),ambiguous=structuredClone(a),hidden={...structuredClone(initial),title:'Hidden private chart',skipPresentation:true},manual={...structuredClone(initial),title:'Unrelated manual chart'},unselected={...structuredClone(initial),title:'Unselected different chart'};
 tampered.title='Tampered record';tampered.rows[0][1]=121;ambiguous.title='Ambiguous retained chart';ambiguous.rows[1][0]='jan';
 const original={...a,deck:{active:0,slides:[null,manual,b,c,tampered,ambiguous,hidden,unselected]}};
 server=spawn('python3',['-B','-c','import sys; from pathlib import Path; from scripts import serve; s=serve.PreviewServer(0,Path.cwd(),(sys.executable,"-c","raise SystemExit(1)"),{});print(s.server_port,flush=True);s.serve_forever()'],{cwd:root,stdio:['ignore','pipe','ignore']});const port=await new Promise((ok,fail)=>{let b='';server.stdout.on('data',s=>{b+=s;if(b.includes('\n'))ok(Number(b.trim()))});server.on('exit',fail)}),base='http://127.0.0.1:'+port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 for(const width of process.argv[2]?[Number(process.argv[2])]:[320,1440]){
 const ctx=await browser.newContext({viewport:{width,height:width===320?568:900},reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[],requests=[];p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(String(e)));
 await ctx.route('**/*',r=>{const req=r.request(),u=new URL(req.url());if(u.origin===base&&u.pathname==='/api/status'&&!u.search&&!u.hash&&req.method()==='GET'&&req.postData()===null)return r.fulfill({json:{ready:false}});if(u.origin!==base||u.pathname.startsWith('/api/')){requests.push(req.method()+' '+req.url());return r.abort()}return r.continue()});
 await p.goto(base+'/?qa=isolated#studio');await p.waitForFunction(()=>typeof ChartformExecutiveSummaryUI==='object'&&studioRecoveryReady&&!datasetRestoring);
 // Ordinary native portable deck loaded through the real project file path.
 await p.locator('#projectFile').setInputFiles({name:'synthetic-coverage.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(original))});await p.waitForFunction(()=>state.title==='Sum Revenue by Month'&&slideDeck.length===8);
 await p.locator('#ribbonReview').click();
 const snap=()=>p.evaluate(()=>({state:JSON.stringify(state),deck:JSON.stringify(serializeSlideDeck()),version:explicitSortStateVersion,undo:JSON.stringify(undoStack),redo:JSON.stringify(redoStack),active:activeSlide,raw:workspaceStorage().getItem('chartform-project'),recovery:sessionStorage.getItem('chartform-working-session')}));
 const before=await snap();await p.evaluate(()=>window.executiveRefs={state,rows:state.rows,deck:slideDeck,sibling:slideDeck[2],project:slideDeck[2].project});
 const open=p.locator('#openExecutiveSummaryDraft'),d=p.locator('#executiveSummaryDialog'),q=n=>d.locator('[data-'+n+']'),slot=i=>d.locator('[data-fact-slot="'+i+'"]'),field=(i,n)=>slot(i).locator('[data-'+n+']');
 async function start(){await open.click();await d.waitFor();assert(await q('review').isDisabled());assert.equal(await field(0,'slide').locator('option[value="6"]').count(),0)}
 async function choose(i,slide,series,first,last=null){
  await field(i,'slide').selectOption(String(slide));await field(i,'mode').selectOption(last===null?'reported-value':'absolute-change');await field(i,'series').selectOption(String(series));await field(i,'first').selectOption(String(first));if(last!==null)await field(i,'last').selectOption(String(last));await field(i,'confirm').check();
 }

 async function add(){
  await start();await choose(0,0,1,0);await choose(1,2,1,0,1);
  await q('review').click();await q('result').waitFor({state:'visible'});
  assert(await q('add').isDisabled());await q('confirm-add').check();assert(await q('add').isEnabled());await q('add').click();
  await d.waitFor({state:'detached',timeout:6000}).catch(async e=>{throw Error('Add did not complete: '+await q('status').innerText())});
  await p.waitForFunction(()=>state.title==='Executive summary'&&slideDeck.length===9&&activeSlide===8);
 }
 const chart=p.locator('#chart svg'),stage=p.locator('#deckStage svg');
 async function live(chart){assert.equal(await chart.getAttribute('data-native-summary-status'),'resolved');const t=(await chart.locator('.summary-live text').allTextContents()).join(' ');assert.match(t,/120 "USD millions"/);assert.match(t,/changed by \+0\.2 "USD"/);assert.doesNotMatch(t,/PRIVATE_SENTINEL|Notes/)}
 async function held(chart){assert.equal(await chart.getAttribute('data-native-summary-status'),'needs-review');const t=await chart.textContent();assert.match(t,/NEEDS REVIEW/);assert.doesNotMatch(t,/120 "USD|\+0\.2/)}
 await add();await live(chart);
 const after=await snap(),saved=await p.evaluate(()=>JSON.stringify(serializeDeckProject()));
 const native=JSON.parse(after.state);assert(native.portableExecutiveSummary);assert.doesNotMatch(JSON.stringify(native.portableExecutiveSummary),/sentences|storedValue|numerator|denominator|PRIVATE_SENTINEL/);
 assert.equal(JSON.parse(after.deck).slides.length,9);
 assert.equal(await p.evaluate(()=>slideDeck[0].project===executiveRefs.state&&slideDeck[2]===executiveRefs.sibling&&slideDeck[2].project===executiveRefs.project),true);
 await p.locator('#undoLongPivot').click();await p.waitForFunction(()=>slideDeck.length===8&&activeSlide===0);assert.deepEqual(await snap(),before);
 await add();await live(chart);
 await p.locator('#presentDeck').click();await p.locator('#deckShow').waitFor();await live(stage);await p.emulateMedia({media:'print'});assert.equal(await stage.locator('.summary-live').evaluate(e=>getComputedStyle(e).display),'none');assert.notEqual(await stage.locator('.summary-print').evaluate(e=>getComputedStyle(e).display),'none');await p.emulateMedia({media:'screen'});await p.locator('#showClose').click();
 await p.evaluate(()=>window.preReopen=state);await p.locator('#projectFile').setInputFiles({name:'summary-native.json',mimeType:'application/json',buffer:Buffer.from(saved)});await p.waitForFunction(()=>state!==window.preReopen&&state.title==='Executive summary'&&slideDeck.length===9);await live(chart);
 await p.reload();await p.waitForFunction(()=>studioRecoveryReady&&!datasetRestoring&&state.title==='Executive summary');await live(chart);
 const generic=await p.evaluate(()=>svg(-1,state));assert.match(generic,/preview-only/);assert.doesNotMatch(generic,/120 "USD|\+0\.2/);
 assert.equal(await p.evaluate(async()=>{const s={project:state};for(const method of ['powerPoint','pdf','metricAuditWorkbook'])try{await ChartformDeckExport[method]([s],'Held');return false}catch(e){if(e.code!=='EXECUTIVE_SUMMARY_EXPORT')return false}return true}),true);
 assert.equal(await p.evaluate(()=>ChartformDeck.getSlides({indices:[0,2]}).length),2);
 // Selected chart mutation, no old text even if exact config stays persisted.
 await p.evaluate(()=>{slideDeck[0].project.rows[0][1]=121;render()});await held(chart);
 await p.locator('#presentDeck').click();await p.locator('#deckShow').waitFor();await held(stage);await p.locator('#showClose').click();
 assert.equal(await p.evaluate(()=>{try{ChartformDeck.getSlides();return false}catch(e){return /summary slide export/.test(e.message)}}),true);
 await p.locator('#export').click();assert(!await p.locator('#exports').isVisible());
 async function reopenVariant(fn){const obj=JSON.parse(saved);fn(obj);await p.evaluate(()=>window.preReopen=state);await p.locator('#projectFile').setInputFiles({name:'summary-variant.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(obj))});await p.waitForFunction(()=>state!==window.preReopen&&state.title==='Executive summary');await held(chart)}
 await reopenVariant(o=>{o.portableExecutiveSummary.bindings[0].fact.basis.unit='USD'});
 await p.reload();await p.waitForFunction(()=>studioRecoveryReady&&!datasetRestoring&&state.title==='Executive summary');await held(chart);
 await reopenVariant(o=>{[o.deck.slides[0],o.deck.slides[1]]=[o.deck.slides[1],o.deck.slides[0]]});
 await reopenVariant(o=>{const dup=structuredClone(o.deck.slides[0]);dup.comparisonChartId='chart:rev-other';o.deck.slides.push(dup)});

 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);await ctx.close();console.log('PASS mounted '+width+'px native summary: exact append, guarded whole deck Undo, portable reopen, stale no numbers in editor/presenter and unsupported export held.');
 }
 }finally{await browser?.close();if(server&&server.exitCode===null){const done=new Promise(r=>server.once('exit',r));server.kill();await done}}})().catch(e=>{console.error(e);process.exitCode=1});
