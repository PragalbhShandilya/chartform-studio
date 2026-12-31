'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
require('./two-source-test-dom.cjs');
const Pivot=require('../long-data-pivot.js'),Wide=require('../wide-report.js'),X=require('../vendor/xlsx.full.min.js'),W=require('../xlsx-formula-review.js'),C=require('../xlsx-calculated-chart.js'),M=require('../snapshot-coverage-mixed.js');
const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8'),ui=fs.readFileSync(path.join(__dirname,'../long-data-pivot-ui.js'),'utf8'),initial=Function('return '+app.slice(app.indexOf('const initial = {')+'const initial = '.length,app.indexOf('// Isolate QA,')).trim().replace(/;$/,''))(),clone=structuredClone;
const file=(raw,name='report.csv')=>new File([raw],name),now=()=>true;
const projectBuilder=Function('d','initial','state','recoverableProject',ui.slice(ui.indexOf('function projectFor(d)'),ui.indexOf('let lastAdd=null;'))+';return projectFor(d)');
const oldCsv='Month,Scenario,Revenue\nJan,Actual,100\nJan,Actual,20\nJan,Plan,110\nFeb,Actual,0\nFeb,Plan,\nMar,Actual,-5';
const map=(overrides={})=>({categoryIndex:0,categoryHeader:'Month',seriesIndex:1,seriesHeader:'Scenario',metricIndex:2,metricHeader:'Revenue',unit:'USD millions',period:'2026 Q1',rowGrain:'One additive transaction',additiveRowsConfirmed:true,chartType:'bar',...overrides});
async function oldProject(){
 const f=file(oldCsv),c=await Pivot.inspect(f),m=map(),r=await Pivot.preview(f,c,m),d=await Pivot.confirm(f,c,m,r,{approved:true,current:now});
 const project=projectBuilder(d,initial,{projectName:'Management Report'},p=>Array.isArray(p.rows)&&p.rows.length===3);
 project.background='#181820';project.color='#2468cc';project.seriesColors={0:'#2468cc',1:'#cb7124'};project.pointColors={'1:0':'#ff1493'};project.chartFont='serif';project.grid=false;project.legendPosition='bottom';
 return project;
}

const wideBuilder=Function('d','precision','initial','state','recoverableProject',ui.slice(ui.indexOf('function projectForWide('),ui.indexOf('function wideSvg('))+';return projectForWide(d,precision)');
const wideCsv='\ufeffOrders,Quarter,Revenue,PrivateNotes\r\n-2,2024-Q4,0.125,"PRIVATE_UNUSED\r\nMULTILINE"\r\n0,2025-Q1,0.00,PRIVATE_UNUSED\r\n,2025-Q2,-0.05,PRIVATE_UNUSED\r\n';
const plan={category:{index:1,header:'Quarter'},metrics:[{index:2,header:'Revenue',chartType:'line',measure:'Revenue',unit:'USD',scale:1000000,cadence:'quarter',confirmed:true},{index:0,header:'Orders',chartType:'horizontal',measure:'Orders',unit:'count',scale:1,cadence:null,confirmed:true}],snapshot:'Synthetic monthly report',period:'2026Q1',confirmed:true};
async function pair(f=file(wideCsv)){const c=await Wide.inspect(f),r=await Wide.preview(f,c,plan),d=await Wide.confirm(f,c,plan,r,{wholeApproved:true,approvals:r.slides.map(s=>({slot:s.slot,metricIndex:s.mapping.metric.index,approved:true})),current:()=>true});return {r,d,projects:d.drafts.map(x=>wideBuilder(x,d.precisionBasis,initial,{projectName:'Synthetic'},()=>true))}}
const headers=['Month','Revenue','Cost','Profit'];
function synthetic(rows){const wb=X.utils.book_new(),ws=X.utils.aoa_to_sheet([headers,...rows]);rows.forEach((_,i)=>{const n=i+2;ws['D'+n].f='B'+n+'-C'+n});X.utils.book_append_sheet(wb,ws,'Monthly');return Buffer.from(X.write(wb,{type:'buffer',bookType:'xlsx',compression:true}))}
const xlsx=synthetic([['Jan',0,0,0],['Feb',1.25,.5,.75],['Mar',-4.5,.25,-4.75]]),sameD=synthetic([['Jan',2,2,0],['Feb',1.5,.75,.75],['Mar',-4,.75,-4.75]]);
async function project(f,period='FY2027',unit='USD',scale=1){
 const ins=await W.inspectReview(f),raw=JSON.stringify({selection:ins.selection,headers,fields:headers.slice(1).map(column=>({column,unit,scale,period})),rowCount:3,operation:'subtract'}),d=await C.projectReview(f,raw);
 return {...clone(initial),...clone(d.projection),type:'bar',motion:'none'};
}

const root=path.resolve(__dirname,'..');
const packet=(name,raw)=>({name,mimeType:name.endsWith('.xlsx')?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'text/csv',buffer:Buffer.from(raw)});
const nativeDir=process.env.CALCULATED_NATIVE_FIXTURES,book=nativeDir?fs.readFileSync(path.join(nativeDir,'subtract-old.xlsx')):xlsx,otherBook=nativeDir?fs.readFileSync(path.join(nativeDir,'same_D_new_bytes.xlsx')):sameD;
(async()=>{let browser,server;try{
 const g=await oldProject(),w=(await pair()).projects[0],x=await project(file(book,'private.xlsx')),ordinary={...clone(initial),title:'Ordinary chart',queryAudit:null},hidden={...clone(initial),skipPresentation:true,title:'PRIVATE_UNSELECTED'};
 const original={...g,deck:{active:0,slides:[null,clone(g),w,clone(w),x,clone(x),ordinary,hidden]}};
 server=spawn('python3',['-B','-c','import sys; from pathlib import Path; from scripts import serve; s=serve.PreviewServer(0,Path.cwd(),(sys.executable,"-c","raise SystemExit(1)"),{});print(s.server_port,flush=True);s.serve_forever()'],{cwd:root,stdio:['ignore','pipe','ignore']});
 const port=await new Promise((ok,fail)=>{let b='';server.stdout.on('data',s=>{b+=s;if(b.includes('\n'))ok(Number(b.trim()))});server.on('exit',code=>fail(Error('serve exited '+code)));server.on('error',fail);setTimeout(()=>fail(Error('serve port timeout')),10000).unref()}),base='http://127.0.0.1:'+port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 for(const width of process.argv[2]?[Number(process.argv[2])]:[320,1440]){
  const ctx=await browser.newContext({viewport:{width,height:width===320?568:900},reducedMotion:'reduce'}),page=await ctx.newPage(),errors=[],requests=[];page.setDefaultTimeout(20000);page.on('pageerror',x=>errors.push(String(x)));
  await ctx.route('**/*',r=>{const req=r.request(),u=new URL(req.url());if(u.origin===base&&u.pathname==='/api/status'&&!u.search&&!u.hash&&req.method()==='GET'&&req.postData()===null)return r.fulfill({json:{ready:false}});if(u.origin!==base||u.pathname.startsWith('/api/')){requests.push(req.method()+' '+req.url());return r.abort()}return r.continue()});
  await page.goto(base+'/?qa=isolated#studio');await page.waitForFunction(()=>typeof ChartformMixedSnapshotCoverageUI==='object'&&studioRecoveryReady&&!datasetRestoring);
  await page.locator('#projectFile').setInputFiles(packet('report.json',JSON.stringify(original)));await page.waitForFunction(()=>slideDeck.length===8);await page.locator('#ribbonReview').click();
  const snap=()=>page.evaluate(()=>({state:JSON.stringify(state),deck:JSON.stringify(serializeSlideDeck()),version:explicitSortStateVersion,undo:JSON.stringify(undoStack),redo:JSON.stringify(redoStack),active:activeSlide,raw:workspaceStorage().getItem('chartform-project'),recovery:sessionStorage.getItem('chartform-working-session')}));
  const before=await snap();await page.evaluate(()=>window.mixedRefs={state,rows:state.rows,deck:slideDeck,sibling:slideDeck[1],project:slideDeck[1].project});
  const open=page.locator('#openMixedSnapshotCoverage'),modal=page.locator('#mixedSnapshotCoverageDialog'),q=k=>modal.locator('[data-'+k+']'),box=i=>modal.locator('[data-slide="'+i+'"]'),assignment=i=>modal.locator('[data-assignment="'+i+'"]'),card=i=>modal.locator('[data-source-card="source-'+i+'"]'),f=(i,k)=>card(i).locator('[data-'+k+']');
  async function start(){await open.click();await modal.waitFor();assert(await q('check').isDisabled());assert.equal(await box(8).count(),0);assert.equal(await q('cards').locator('fieldset').count(),0);assert.equal(await q('rows').innerText(),'');assert.equal(await modal.locator('[data-apply],[data-export],[data-add]').count(),0)}
  async function fillCsv(i,raw,period,unit,scale='',name='report.csv'){await f(i,'file').setInputFiles(packet(name,raw));await f(i,'period').fill(period);await f(i,'unit').fill(unit);await f(i,'scale').selectOption(scale)}
  async function fillExcel(i,raw,name='private.xlsx'){await f(i,'file').setInputFiles(packet(name,raw));await f(i,'b').fill('Revenue');await f(i,'c').fill('Cost');await f(i,'period').fill('FY2027');await f(i,'unit').selectOption('USD');await f(i,'scale').selectOption('1')}
  async function confirm(){for(let i=1;i<=3;i++)if(await card(i).count())await f(i,'confirm').check()}
  async function prepare(){for(let i=1;i<=7;i++)await box(i).check();assert.deepEqual(await Promise.all(Array.from({length:7},(_,j)=>assignment(j+1).inputValue())),Array(7).fill(''));await q('add-csv').click();await q('add-csv').click();await q('add-excel').click();await fillCsv(1,oldCsv,'2026 Q1','USD millions');await fillCsv(2,wideCsv,'2026Q1','USD','1000000');await fillExcel(3,book);assert.equal(await assignment(1).locator('option[value=source-3]').count(),0);assert.equal(await assignment(5).locator('option[value=source-1]').count(),0);assert(await assignment(7).isDisabled());for(let i=1;i<=6;i++)await assignment(i).selectOption('source-'+Math.ceil(i/2));await confirm()}
  const good=['verified','verified','verified','verified','verified','verified','unassigned'];
  async function review(expected,exact=true){assert(await q('check').isEnabled(),await q('status').innerText());await q('check').click();await q('result').waitFor({state:'visible'});assert.deepEqual(await q('rows').locator('article').evaluateAll(x=>x.map(n=>n.dataset.coverageStatus)),expected);assert(!/PRIVATE_UNUSED|PrivateNotes|private.xlsx|PRIVATE_UNSELECTED|0\.75|-4\.75|B2-C2/.test(await q('result').innerText()));assert.match(await q('result').innerText(),/cross-source comparability/);if(exact){assert.deepEqual(await snap(),before);assert(await page.evaluate(()=>state===mixedRefs.state&&state.rows===mixedRefs.rows&&slideDeck===mixedRefs.deck&&slideDeck[1]===mixedRefs.sibling&&slideDeck[1].project===mixedRefs.project))}}
  async function close(){await q('close').click();await modal.waitFor({state:'detached'})}
  await start();
  assert(!await q('assigned-single').isChecked(),'legacy default');
  const nativePath=nativeDir?path.join(nativeDir,'subtract-old.xlsx'):null;
  await box(1).check();assert(await q('check').isDisabled(),'overall min two');
  await box(3).check();await box(5).check();
  await q('add-csv').click();await q('add-csv').click();await q('add-excel').click();
  await fillCsv(1,oldCsv,'2026 Q1','USD millions');await fillCsv(2,wideCsv,'2026Q1','USD','1000000');
  await fillExcel(3,book);
  for(const [i,cardId] of [[1,'source-1'],[3,'source-2'],[5,'source-3']])await assignment(i).selectOption(cardId);
  await confirm();
  assert.match(await f(1,'card-count').innerText(),/held: needs 2/);
  await review(['held-source-scope','held-source-scope','held-source-scope']);
  await q('assigned-single').check();assert(await q('result').isHidden());assert(!await f(1,'confirm').isChecked());assert.match(await f(1,'card-count').innerText(),/scope ready/);
  await confirm();await review(['verified','verified','verified']);assert.match(await q('total').innerText(),/3 of 3/);
  assert.match(await q('rows').locator('[data-coverage-slide="1"]').innerText(),/Scale\s+Not recorded/);assert.match(await q('rows').locator('[data-coverage-slide="5"]').innerText(),/Filename\s+Not recorded/);
  const bounds=await modal.evaluate(el=>{const r=el.getBoundingClientRect(),b=el.querySelector('.snapshot-coverage-body');return[r.left,r.right,r.top,r.bottom,b.scrollWidth,b.clientWidth]});assert(bounds[0]>=0&&bounds[1]<=width+1&&bounds[2]>=0&&bounds[3]<=(width===320?568:900)+1&&bounds[4]<=bounds[5]+1,JSON.stringify(bounds));
  // Multi plus singleton: physical slots only.
  await box(2).check();await assignment(2).selectOption('source-1');await confirm();await review(['verified','verified','verified','verified']);
  // Switch back to legacy without any stale opt-in receipt.
  await q('assigned-single').uncheck();assert(await q('result').isHidden());assert(!await f(1,'confirm').isChecked());await confirm();await review(['verified','verified','held-source-scope','held-source-scope']);
  await q('assigned-single').check();await confirm();await review(['verified','verified','verified','verified']);
  // Changing exact input or assignment invalidates all rows.
  await f(3,'file').setInputFiles(packet('private.xlsx',otherBook));assert(await q('result').isHidden());assert(!await f(3,'confirm').isChecked());await confirm();await review(['verified','verified','verified','different-source-bytes']);
  await f(3,'file').setInputFiles(nativePath||packet('private.xlsx',book));await confirm();await review(['verified','verified','verified','verified']);
  if(nativePath){
   await page.evaluate(()=>{window.assignedCancel=[];document.querySelector('#mixedSnapshotCoverageDialog').addEventListener('cancel',e=>assignedCancel.push([e.target.tagName,e.target.type,e.bubbles]),true)});
   await f(3,'file').setInputFiles(nativePath);await page.waitForFunction(()=>assignedCancel.some(x=>x[0]==='INPUT'&&x[1]==='file'&&x[2]));assert(await modal.isVisible());assert(await q('result').isHidden());assert(!await f(3,'confirm').isChecked());await confirm();await review(['verified','verified','verified','verified']);
  }
  // Silent DOM mode change must retire displayed receipt, not keep stale verdict.
  await q('assigned-single').evaluate(e=>e.checked=false);await q('result').waitFor({state:'hidden'});assert(!await f(1,'confirm').isChecked());await q('assigned-single').check();await confirm();await review(['verified','verified','verified','verified']);
  // Inject a late digest (real local proof) then flip mode; late result must not appear.
  await page.evaluate(()=>{window.assignedDigest=SubtleCrypto.prototype.digest;window.assignedResume=null;SubtleCrypto.prototype.digest=function(...args){if(!assignedResume)return new Promise((resolve,reject)=>{window.assignedResume=()=>assignedDigest.apply(this,args).then(resolve,reject)});return assignedDigest.apply(this,args)}});
  await q('check').click();await page.waitForFunction(()=>typeof assignedResume==='function');await q('assigned-single').uncheck();await page.evaluate(()=>{const resume=assignedResume;SubtleCrypto.prototype.digest=assignedDigest;resume();delete window.assignedResume;delete window.assignedDigest});await page.waitForTimeout(500);assert(await q('result').isHidden());assert.equal(await q('rows').innerText(),'');assert.deepEqual(await snap(),before);
  await q('assigned-single').check();await confirm();await review(['verified','verified','verified','verified']);
  await f(2,'remove').click();assert(await q('result').isHidden());assert.equal(await assignment(3).inputValue(),'');await confirm();await review(['verified','verified','unassigned','verified']);
  // Unused source card does not become silently assigned.
  await q('add-csv').click();assert(await q('check').isDisabled());await f(4,'remove').click();await confirm();await review(['verified','verified','unassigned','verified']);
  await close();await start();assert(!await q('assigned-single').isChecked(),'opt-in not retained');await close();
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);await ctx.close();console.log('PASS actual mounted mixed assigned-slot opt-in',width,'native='+!!nativeDir,'legacy min2, actual singleton grouped/wide/calculated, multi+single, mode and late digest invalidation, exact source/cancel/no mutation');
 }
}finally{await browser?.close();if(server&&server.exitCode===null){const done=new Promise(r=>server.once('exit',r));server.kill();await done}}})().catch(e=>{console.error(e);process.exitCode=1});
