'use strict';
const A=require('node:assert/strict'),path=require('node:path');
const {spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..'),{chromium,chromeBin}=require('./helpers/browser-env.cjs').resolveBrowser();
const widths=process.argv.slice(2).map(Number);
(async()=>{let browser,server;try{
 server=spawn('python3',['-B','-c','from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler;s=ThreadingHTTPServer(("127.0.0.1",0),SimpleHTTPRequestHandler);print(s.server_port,flush=True);s.serve_forever()'],{cwd:root,stdio:['ignore','pipe','ignore']});
 const port=await new Promise((ok,no)=>{server.stdout.once('data',x=>ok(+x.toString()));server.once('exit',no)}),base='http://127.0.0.1:'+port;
 browser=await chromium.launch({headless:true,executablePath:chromeBin,args:['--disable-gpu','--disable-background-networking']});
 for(const width of widths.length?widths:[320,768,1440]){
  const ctx=await browser.newContext({viewport:{width,height:width<521?568:900},reducedMotion:'reduce'}),errors=[],requests=[];
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(String(e)));
  await ctx.addInitScript(()=>{window.voiceCalls=0;Object.defineProperty(window,'SpeechRecognition',{value:undefined,configurable:true});Object.defineProperty(window,'webkitSpeechRecognition',{value:undefined,configurable:true});if(navigator.mediaDevices)Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:()=>{voiceCalls++;throw Error('Never actual microphone')},configurable:true})});
  await ctx.route('**/*',r=>{const q=r.request(),u=new URL(q.url());if(u.origin===base&&u.pathname==='/api/status')return r.fulfill({json:{ready:false}});if(u.origin!==base||u.pathname.startsWith('/api/')){requests.push(q.method()+' '+u.href);return r.abort()}return r.continue()});
  const c=id=>p.locator('#'+id),filename='FY2026_Q4_very_long_dataset_export_for_regional_comparison_and_reconciliation.csv',report='Prior_report_with_long_reference_filename.txt';
  await p.goto(base+'/#studio');await p.waitForFunction(()=>studioRecoveryReady&&!datasetRestoring);
  if(!await c('datasetsDock').isVisible()){await c('canvasViewOptions').evaluate(e=>e.showPopover());await c('toggleDatasets').click();}
  await c('datasetsDock').scrollIntoViewIfNeeded();
  await c('datasetFiles').setInputFiles([{name:filename,mimeType:'text/csv',buffer:Buffer.from('Region,Revenue\n'+Array.from({length:205},(_,i)=>'Region '+i+','+i).join('\n'))},{name:report,mimeType:'text/plain',buffer:Buffer.from('Synthetic project note used to check a non-tabular dataset row.')}]);
  await p.waitForFunction(({filename,report})=>datasetFiles.get(filename)?.tables?.length&&datasetFiles.get(report)?.report?.length&&!datasetFiles.get(filename).pending&&!datasetFiles.get(report).pending,{filename,report});
  const row=c('datasetList').locator('li').filter({hasText:filename}),ref=c('datasetList').locator('li').filter({hasText:report});
  A.equal(await row.count(),1);A.equal(await ref.count(),1);
  const within=async loc=>{const box=await loc.boundingBox();A(box&&box.x>=-1&&box.x+box.width<=width+1,JSON.stringify({width,box}));return box};
  const verify=async()=>{
   await within(c('datasetsDock'));await within(c('datasetPanel'));await within(row);await within(ref);
   const title=await within(row.locator('.dataset-file-label')),button=await within(row.locator('.dataset-create-chart')),menu=await within(row.locator('summary'));
   A(title.height>20);A(menu.width>=(width<=520?44:36)-1&&menu.height>=(width<=520?44:36)-1);
   if(width>520)A(title.x+title.width<=button.x+1&&button.x+button.width<=menu.x+1);
   else A(title.y+title.height<=button.y+1&&title.x+title.width<=menu.x+1);
   A(await ref.locator('summary').isVisible());
  };
  await verify();await row.locator('summary').click();const actions=row.locator('.floating-actions');await actions.getByRole('button',{name:'Show columns'}).click();A.match(await row.locator('.dataset-columns').innerText(),/Region, Revenue/);await within(row.locator('.dataset-columns'));await row.locator('summary').click();await actions.getByRole('button',{name:'Hide columns'}).click();A(await row.locator('.dataset-columns').isHidden());
  await row.getByRole('button',{name:'Create chart',exact:true}).click();A(await c('datasetChartDialog').isVisible());await c('closeDatasetChart').click();
  await row.locator('summary').click();await within(actions);await actions.getByRole('button',{name:'View dataset'}).click();await c('datasetViewer').waitFor({state:'visible'});await p.waitForFunction(()=>document.getElementById('datasetTable').querySelectorAll('tbody tr').length===200);
  await within(c('datasetViewer'));await within(c('datasetSheet'));await within(c('datasetSearch'));A.match(await c('datasetPage').innerText(),/1–200 of 205 rows/);
  await c('datasetNext').click();await p.waitForFunction(()=>document.querySelectorAll('#datasetTable tbody tr').length===5);A.match(await c('datasetPage').innerText(),/201–205 of 205 rows/);
  await c('datasetSearch').fill('Region 204');await p.waitForFunction(()=>document.querySelectorAll('#datasetTable tbody tr').length===1&&document.getElementById('datasetPage').textContent.includes('1–1 of 1'));A.match(await c('datasetTable').innerText(),/Region 204/);await c('closeDatasetViewer').click();
  await ref.locator('summary').click();await ref.getByRole('button',{name:'View reference'}).click();A.match(await ref.locator('.dataset-columns').innerText(),/Synthetic project note/);await within(ref.locator('.dataset-columns'));
  A.deepEqual(errors,[]);A.deepEqual(requests,[]);A.equal(await p.evaluate(()=>voiceCalls),0);console.log('PASS',width,'dataset upload, long filename/control layout, columns, chart chooser, full worksheet paging/search, reference');await ctx.close();
 }
}finally{await browser?.close();server?.kill();}})().catch(e=>{console.error(e);process.exitCode=1});
