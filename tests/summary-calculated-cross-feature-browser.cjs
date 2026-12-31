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
 const config=await p.evaluate(()=>JSON.stringify(state.portableExecutiveSummary));
 // A separate calculated chart is added after both bound summary sources.
 // Its insertion moves the summary itself but cannot change its bound slots.
 const XLSX=require('../vendor/xlsx.full.min.js');
 function workbook(rows,name){const w=XLSX.utils.book_new(),sheet=XLSX.utils.aoa_to_sheet([['Month','Revenue','Cost','Profit'],...rows]);rows.forEach((_,i)=>sheet['D'+(i+2)].f='B'+(i+2)+'-C'+(i+2));XLSX.utils.book_append_sheet(w,sheet,'Monthly');return {name,mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(XLSX.write(w,{type:'buffer',bookType:'xlsx',compression:true}))}}
 const orig=workbook([['Jan',100,60,40],['Feb',5,5,0],['Mar',-5,5,-10]],'original.xlsx'),fresh=workbook([['Jan',110,60,50],['Feb',5,5,0],['Mar',-8,5,-13]],'fresh.xlsx');
 const select=async index=>{await p.evaluate(i=>document.querySelector('#slideList').children[i].click(),index);await p.waitForFunction(i=>activeSlide===i,index)};
 await select(7);await p.evaluate(()=>selectStudioSection('data'));const c=id=>p.locator('#calcXlsx'+id);await p.locator('#openCalculatedXlsx').click();await c('File').setInputFiles(orig);await p.waitForFunction(()=>document.querySelector('#calcXlsxProfile').textContent.includes('Compatible SheetJS'));
 for(const [id,v] of Object.entries({A:'Month',B:'Revenue',C:'Cost',D:'Profit',RowsCount:'3',Period:'FY2026'}))await c(id).fill(v);for(const [id,v] of Object.entries({Currency:'USD',Scale:'1',Operation:'subtract'}))await c(id).selectOption(v);await c('Confirm').check();await c('Run').click();await c('Result').waitFor({state:'visible'});await c('CreateConfirm').check();await c('CreateSlide').click();await c('Dialog').waitFor({state:'hidden'});await p.waitForFunction(()=>activeSlide===8&&slideDeck.length===10&&state.queryAudit?.calculatedWorksheet);
 await select(9);await live(chart);assert.equal(await p.evaluate(()=>JSON.stringify(state.portableExecutiveSummary)),config);
 await select(8);await p.evaluate(()=>selectStudioSection('data'));const rdialog=p.locator('#calculatedRefreshDialog'),rq=k=>rdialog.locator('[data-'+k+']');await p.locator('#openCalculatedRefresh').click();await rq('old').setInputFiles(orig);await rq('fresh').setInputFiles(fresh);await rq('b').fill('Revenue');await rq('c').fill('Cost');await rq('period').fill('FY2027');await rq('basis-ack').check();await rq('review').click();await rq('preview').waitFor({state:'visible'});assert(await rq('apply').isDisabled());await rq('approve').check();await rq('period-ack').check();await rq('apply').click();await rdialog.waitFor({state:'detached'});await p.waitForFunction(()=>state.subtitle==='FY2027');assert.deepEqual(await p.evaluate(()=>state.rows),[['Jan',50],['Feb',0],['Mar',-13]]);
 // Refresh and its own chart history cannot stale an unrelated summary.
 await select(9);await live(chart);assert.equal(await p.evaluate(()=>JSON.stringify(state.portableExecutiveSummary)),config);await select(8);await p.locator('#undo').click();await p.waitForFunction(()=>state.subtitle==='FY2026');assert.deepEqual(await p.evaluate(()=>state.rows),[['Jan',40],['Feb',0],['Mar',-10]]);await select(9);await live(chart);await select(8);await p.locator('#redo').click();await p.waitForFunction(()=>state.subtitle==='FY2027');await select(9);await live(chart);
 // Full deck export remains held; explicitly ordinary calculated slide is still eligible.
 assert(await p.evaluate(()=>{try{ChartformDeck.getSlides();return false}catch(e){return /summary slide export/.test(e.message)}}));assert(await p.evaluate(()=>ChartformDeck.getSlides({indices:[8]}).length===1));
 // Changing bound project data always invalidates current summary, regardless of unrelated chart validity.
 await p.evaluate(()=>{slideDeck[0].project.rows[0][1]=121;render()});await held(chart);await select(8);assert.deepEqual(await p.evaluate(()=>state.rows),[['Jan',50],['Feb',0],['Mar',-13]]);
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);await ctx.close();console.log('PASS mounted '+width+'px integrated summary/calculated refresh: unrelated insertion and renewal, chart Undo/Redo, ordinary selection export and source mutation hold.');
 }
 }finally{await browser?.close();if(server&&server.exitCode===null){const done=new Promise(r=>server.once('exit',r));server.kill();await done}}})().catch(e=>{console.error(e);process.exitCode=1});
