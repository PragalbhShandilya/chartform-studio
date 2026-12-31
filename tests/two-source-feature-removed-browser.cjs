'use strict';
// Former local two-file reconciliation UI is retired. Core numerical evidence
// and every separately named chart/table review remain available.
const A=require('node:assert/strict'),path=require('node:path'),{spawn}=require('node:child_process'),{chromium,chromeBin}=require('./helpers/browser-env.cjs').resolveBrowser();
const root=path.resolve(__dirname,'..');
(async()=>{let browser,server;try{
 server=spawn('python3',['-B','-c','import sys; from pathlib import Path; from scripts import serve; server=serve.PreviewServer(0,Path.cwd(),(sys.executable,"-c","raise SystemExit(1)"),{}); print(server.server_port,flush=True); server.serve_forever()'],{cwd:root,stdio:['ignore','pipe','ignore']});
 const port=await new Promise((ok,fail)=>{const t=setTimeout(()=>fail(Error('server startup')),12000);server.once('exit',()=>{clearTimeout(t);fail(Error('server exited'))});server.stdout.once('data',b=>{clearTimeout(t);ok(Number(String(b).trim()))})}),base='http://127.0.0.1:'+port;
 browser=await chromium.launch({executablePath:chromeBin,headless:true,args:['--disable-gpu','--disable-background-networking']});
 for(const width of process.argv[2]?[Number(process.argv[2])]:[320,1440]){
  const ctx=await browser.newContext({viewport:{width,height:width===320?720:900}}),p=await ctx.newPage(),requests=[],errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  await ctx.route('**/*',r=>{const req=r.request(),u=new URL(req.url());if(u.origin===base&&u.pathname==='/api/status'&&req.method()==='GET'&&!req.postData())return r.fulfill({json:{ready:false}});if(u.origin!==base||u.pathname.startsWith('/api/')){requests.push(req.method()+' '+u.pathname);return r.abort()}return r.continue()});
  for(const route of ['#ai','#studio']){
   await p.goto(base+'/?reconcile=1'+route);
   await p.waitForFunction(()=>typeof studioRecoveryReady!=='undefined'&&studioRecoveryReady&&!datasetRestoring);
   A.equal(await p.locator('#openTwoSourceAI,#openTwoSourceStudio,dialog.cfReconcile').count(),0);
   A.equal(await p.evaluate(()=>typeof ChartformTwoSourceReview),'undefined');
   A.equal(await p.evaluate(()=>typeof ChartformTwoSourceReconcile),'object');
   A.equal(await p.locator('script[src*="two-source-review-ui"]').count(),0);
   A.equal((await p.request.get(base+'/two-source-review-ui.js')).status(),404);
   const snap=()=>p.evaluate(()=>JSON.stringify([serializeDeckProject(),undoStack,redoStack])),before=await snap();
   if(route==='#ai'){
    A(await p.locator('#aiPrompt').isVisible());await p.locator('#aiPrompt').fill('Reconcile these two files and show mismatches');await p.locator('#aiForm').evaluate(f=>f.requestSubmit());
   }else{
    await p.evaluate(()=>{selectStudioSection('data');setChatOpen(true)});
    for(const id of ['openSourceRefresh','openKnownWorldBank','openExcelMiniReport','openExcelMiniReportRefresh'])A.equal(await p.locator('#'+id).count(),1,id);
    await p.locator('#prompt').fill('Reconcile these two files and show mismatches');await p.locator('#promptForm').evaluate(f=>f.requestSubmit());
   }
   await p.waitForFunction(()=>!assistantRequest&&chatHistory.at(-1)?.message?.includes('Local file reconciliation is no longer available.'));
   A.match(await p.evaluate(()=>chatHistory.at(-1).message),/No data was sent to AI/);
   A.equal(await snap(),before);A.equal(await p.locator('dialog.cfReconcile').count(),0);
  }
  await p.goto(base+'/#intro');await p.waitForFunction(()=>!document.getElementById('homeView').hidden);
  const faq=p.locator('details').filter({hasText:'Can I check data before presenting?'});
  A(!/Reconcile two local CSV/.test(await faq.textContent()));A.match(await faq.textContent(),/Review repeated facts/);
  A.deepEqual(errors,[]);A.deepEqual(requests,[]);await ctx.close();console.log('PASS retired local reconciliation UI and explicit no-provider route refusal, retained source/report/QA',width)
 }
}finally{await browser?.close();if(server&&server.exitCode===null){const done=new Promise(ok=>server.once('exit',ok));server.kill();await done}}})().catch(e=>{console.error(e);process.exitCode=1});
