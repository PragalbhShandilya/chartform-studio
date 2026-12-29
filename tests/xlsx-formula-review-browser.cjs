'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root=path.resolve(__dirname,'..'),fixture=path.join(root,'tests/fixtures/excel-formula-minimal.xlsx');
const XLSX=require('../vendor/xlsx.full.min.js');
function generated(rows) {
 const wb=XLSX.utils.book_new(),ws=XLSX.utils.aoa_to_sheet([['Month','Revenue','Cost','Profit'],...rows]);
 rows.forEach((_,i)=>ws['D'+(i+2)].f='B'+(i+2)+'-C'+(i+2));XLSX.utils.book_append_sheet(wb,ws,'Monthly');
 return {name:'synthetic.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(XLSX.write(wb,{type:'buffer',bookType:'xlsx',compression:true}))}
}
(async()=>{let browser,server;try{
 server=spawn('python3',['-B','-c','import sys; from pathlib import Path; from scripts import serve; s=serve.PreviewServer(0,Path.cwd(),(sys.executable,"-c","raise SystemExit(1)"),{});print(s.server_port,flush=True);s.serve_forever()'],{cwd:root,stdio:['ignore','pipe','ignore']});
 const port=await new Promise((resolve,reject)=>{let b='';server.stdout.on('data',v=>{b+=v;if(b.includes('\n'))resolve(Number(b.split('\n')[0]))});server.on('exit',reject)}),base='http://127.0.0.1:'+port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 const errors=[],external=[],api=[],results=[];
 for(const [width,height] of [[320,568],[1440,900]]){
  const ctx=await browser.newContext({viewport:{width,height}}),p=await ctx.newPage();p.setDefaultTimeout(14000);
  p.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin===base&&u.pathname==='/api/status'&&r.request().method()==='GET'&&!r.request().postData())return r.fulfill({json:{ready:false}});
    if(u.origin!==base){external.push(u.origin);return r.abort()}if(u.pathname.startsWith('/api/')){api.push(u.pathname);return r.abort()}return r.continue()});
  await p.goto(base+'/?qa=isolated#studio');await p.waitForFunction(()=>typeof ChartformCalculatedWorksheetReview==='object'&&typeof applyState==='function');
  const loc=id=>p.locator('#'+id),c=id=>loc('calcXlsx'+id);
  const seed=()=>p.evaluate(()=>{applyState({...structuredClone(initial),type:'line',title:'Synthetic review',headers:['Month','Revenue','Cost'],rows:[['Jan',100,60],['Feb',200,null]],source:'Local synthetic',projectName:'Local synthetic',sourceLinks:[],sourceRows:[],queryAudit:null,overlays:[]});selectStudioSection('data')});
  const snapshot=()=>p.evaluate(()=>({state:JSON.parse(JSON.stringify(state)),undo:undoStack.map(v=>JSON.stringify(v)),redo:redoStack.map(v=>JSON.stringify(v)),version:explicitSortStateVersion,storage:workspaceStorage().getItem('chartform-project'),recovery:sessionStorage.getItem('chartform-working-session')}));
  const open=async()=>{await loc('openCalculatedXlsx').click();await c('Dialog').waitFor({state:'visible'});assert(await c('Run').isDisabled());assert(await c('Result').isHidden())};
  const close=async()=>{await c('Close').click();await c('Dialog').waitFor({state:'hidden'});assert(await c('Result').isHidden())};
  const choose=async(file,profile='Compatible desktop Excel General workbook')=>{await c('File').setInputFiles(file);await p.waitForFunction(profile=>document.querySelector('#calcXlsxProfile').textContent.includes(profile),profile);assert(!await c('Confirm').isChecked())};
  const declare=async(rows='3',scale='1000000')=>{for(const [id,value] of Object.entries({A:'Month',B:'Revenue',C:'Cost',D:'Profit',RowsCount:rows,Period:'FY2026'}))await c(id).fill(value);for(const [id,value] of Object.entries({Currency:'USD',Scale:scale,Operation:'subtract'}))await c(id).selectOption(value);assert(await c('Run').isDisabled());await c('Confirm').check();assert(await c('Run').isEnabled())};
  const run=async()=>{await c('Run').click();await c('Result').waitFor({state:'visible'})};
  const deferPreview=()=>p.evaluate(()=>{const orig=Worker.prototype.postMessage;window.__calcOrig=orig;window.__calcLate=null;Worker.prototype.postMessage=function(raw,...rest){if(typeof raw==='string'&&JSON.parse(raw).kind==='preview'){window.__calcLate={worker:this,raw};return}return orig.call(this,raw,...rest)}});
  const waitDeferred=()=>p.waitForFunction(()=>window.__calcLate!==null);
  const release=()=>p.evaluate(()=>{const t=window.__calcLate,original=window.__calcOrig;Worker.prototype.postMessage=original;delete window.__calcLate;delete window.__calcOrig;if(t)original.call(t.worker,t.raw)});
  await seed();const before=await snapshot();await open();
  const dims=await c('Dialog').evaluate(e=>{const r=e.getBoundingClientRect();return [r.left,r.right,r.top,r.bottom,e.scrollWidth,e.clientWidth]});
  assert(dims[0]>=0&&dims[1]<=width+1&&dims[2]>=0&&dims[3]<=height+1&&dims[4]<=dims[5]+1,JSON.stringify(dims));
  await choose(fixture);await declare();await run();
  assert.match(await c('Basis').innerText(),/3 of 3 rows agree · USD × 1,000,000/);
  const rows=await c('Rows').locator('tr').allTextContents();assert.equal(rows.length,3);
  assert(rows[0].includes('B2: 100')&&rows[0].includes('C2: 60')&&rows[0].includes('D2: B2-C2')&&rows[0].endsWith('4040'));
  assert(rows[1].includes('D3: B3-C3')&&rows[1].endsWith('0.050.05'));assert(rows[2].endsWith('-3.75-3.75'));
  assert.deepEqual(await snapshot(),before);
  // Existing native import must still decline the calculated source.
  assert(await p.evaluate(async()=>{try{await PptxNativeWorkbook.inspect(document.querySelector('#calcXlsxFile').files[0]);return false}catch{return true}}));
  await c('Period').fill('FY2025');assert(await c('Result').isHidden());assert(!await c('Confirm').isChecked());await close();
  // Optional local-only originating synthetic file. No file path or metadata is logged.
  if(process.env.CHARTFORM_NATIVE_FORMULA_TEST_FILE){await open();await choose(process.env.CHARTFORM_NATIVE_FORMULA_TEST_FILE);await declare();await run();
   assert.deepEqual(await c('Rows').locator('tr').allTextContents(),rows);assert(!/(Users\/|absPath|creator|uidLastSave|documentId|private\/tmp\/)/i.test(await c('Result').innerText()));await close()}
  // Stale calculated cache and incomplete declared row count hold with no evidence.
  await open();await choose(generated([['Jan',100,60,45]]),'Compatible SheetJS General workbook');await declare('1','1');await c('Run').click();
  await p.waitForFunction(()=>document.querySelector('#calcXlsxStatus').textContent.includes('stored result disagrees'));assert(await c('Result').isHidden());assert.equal(await c('Rows').locator('tr').count(),0);await close();
  await open();await choose(fixture);await declare('2','1');await c('Run').click();await p.waitForFunction(()=>document.querySelector('#calcXlsxStatus').textContent.includes('held'));assert(await c('Result').isHidden());await close();
  await open();await choose(fixture);await declare();await deferPreview();await c('Run').click();await waitDeferred();await c('Period').fill('FY2025');await release();assert(await c('Result').isHidden());assert(!await c('Confirm').isChecked());await close();
  await open();await choose(fixture);await declare();await deferPreview();await c('Run').click();await waitDeferred();await close();await release();assert(await c('Result').isHidden());
  await open();await choose(fixture);await declare();await deferPreview();await c('Run').click();await waitDeferred();
  await choose(generated([['Jan',25,5,20]]),'Compatible SheetJS General workbook');await release();assert(await c('Result').isHidden());assert(!await c('Confirm').isChecked());await declare('1','1');await run();assert.equal(await c('Rows').locator('tr').count(),1);assert.match(await c('Rows').innerText(),/20/);await close();
  await open();await choose(fixture);await declare();await deferPreview();await c('Run').click();await waitDeferred();
  await p.evaluate(()=>{document.querySelector('#calcXlsxConfirm').checked=false});await release();await p.waitForFunction(()=>document.querySelector('#calcXlsxStatus').textContent.includes('No result'));assert(await c('Result').isHidden());await close();

  await open();await choose(fixture);await declare();await deferPreview();await c('Run').click();await waitDeferred();
  await p.evaluate(()=>update({title:'New workspace'}));await c('Dialog').waitFor({state:'hidden'});await release();assert(await c('Result').isHidden());
  await seed();await open();await choose(fixture);await declare();await deferPreview();await c('Run').click();await waitDeferred();
  await p.evaluate(()=>{location.hash='#data'});await c('Dialog').waitFor({state:'hidden'});await p.evaluate(()=>{location.hash='#studio';selectStudioSection('data')});await release();assert(await c('Result').isHidden());
  await seed();await open();await choose(fixture);await declare();await deferPreview();await c('Run').click();await waitDeferred();await p.evaluate(()=>{state.rows[0][1]=101});await release();await c('Dialog').waitFor({state:'hidden'});assert(await c('Result').isHidden());
  results.push({width,results:[40,.05,-3.75],originatingWorkbook:!!process.env.CHARTFORM_NATIVE_FORMULA_TEST_FILE,oldReaderHeld:true,staleCacheAndScopeHeld:true,readOnly:true});await ctx.close()
 }
 assert.deepEqual(external,[]);assert.deepEqual(api,[]);assert.deepEqual(errors,[]);
 console.log('PASS actual mounted calculated Excel review',JSON.stringify(results));
 }finally{if(browser)await browser.close();if(server)server.kill()}})().catch(e=>{console.error(e.message);process.exitCode=1});
