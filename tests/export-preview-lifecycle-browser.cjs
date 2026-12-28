// Synthetic browser regression: preview lifetime must never revoke a user download.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path'),crypto=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root=path.resolve(__dirname,'..'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
(async()=>{let browser,server;try{
 server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost'),p=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));if(!p.startsWith(root+'/'))throw Error('Path');res.setHeader('Content-Type',p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':'text/html');res.end(await fs.readFile(p))}catch{res.statusCode=404;res.end()}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 const errors=[],external=[],results=[];
 for(const [label,n,k] of [['small',12,3],['moderate',500,8]]){
  const ctx=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true});
  try{
   const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(()=>{const create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);window.auditBlobs=new Map();URL.createObjectURL=x=>{const u=create(x);auditBlobs.set(u,x.size);return u};URL.revokeObjectURL=u=>{auditBlobs.delete(u);return revoke(u)}});
   await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==base||u.pathname.startsWith('/api/')){external.push(u.href);return r.abort()}return r.continue()});
   await page.goto(base+'/?qa=isolated#studio');await page.waitForFunction(()=>typeof openDeckProject==='function'&&typeof state==='object');
   await page.evaluate(([n,k])=>openDeckProject({...structuredClone(initial),projectName:'Synthetic audit',title:'Synthetic export',type:'bar',motion:'build',headers:['Category',...Array.from({length:k},(_,i)=>'Series '+i)],rows:Array.from({length:n},(_,i)=>['Row '+i,...Array.from({length:k},(_,j)=>(i+j)%17===0?null:(i*37+j*11)%200-80)])}),[n,k]);
   const open=()=>page.evaluate(()=>document.querySelector('#export').click());
   const snapshot=()=>page.evaluate(async()=>{
    const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('');
    const project=exportAppearance(state),expected=[svg(-1,project),svg(-1,project,true)],links=[...document.querySelectorAll('#exports a[data-export]')];
    return {urls:links.map(a=>a.href),sizes:links.map(a=>auditBlobs.get(a.href)),nodes:document.querySelector('#exportPreviewGraphic').querySelectorAll('*').length,expected:await Promise.all(expected.map(x=>sha(new TextEncoder().encode(x)))),actual:await Promise.all(links.map(async a=>sha(await (await fetch(a.href)).arrayBuffer())))};
   });
   const released=async urls=>{
    await page.waitForFunction(()=>!document.querySelector('#exports').open&&document.querySelector('#exportPreviewGraphic').childElementCount===0);
    const result=await page.evaluate(async urls=>({liveBytes:urls.reduce((n,u)=>n+(auditBlobs.get(u)||0),0),nodes:document.querySelector('#exportPreviewGraphic').querySelectorAll('*').length,replay:!!document.querySelector('#replayExportMotion').onclick,links:[...document.querySelectorAll('#exports a[data-export]')].map(a=>({href:a.hasAttribute('href'),handler:!!a.onclick})),fetchable:await Promise.all(urls.map(async u=>{try{await fetch(u);return true}catch{return false}}))}),urls);
    assert.deepEqual(result,{liveBytes:0,nodes:0,replay:false,links:[{href:false,handler:false},{href:false,handler:false}],fetchable:urls.map(()=>false)});
   };
   await open();const first=await snapshot();assert.deepEqual(first.actual,first.expected);assert(first.nodes>0&&first.sizes.every(n=>n>0));
   // Close while replay is active, using native Escape cancel.
   await page.evaluate(()=>{document.querySelector('#replayExportMotion').closest('details').open=true;document.querySelector('#replayExportMotion').click()});await page.keyboard.press('Escape');await released(first.urls);
   // A queued close from the old preview cannot tear down a freshly reopened preview.
   await open();const second=await snapshot();
   await page.evaluate(()=>{document.querySelector('#exports').close();document.querySelector('#export').click()});await page.waitForTimeout(60);
   const third=await snapshot();assert.deepEqual(third.actual,first.actual);assert(third.urls.every(u=>!second.urls.includes(u)));assert.equal(await page.evaluate(urls=>urls.every(u=>!auditBlobs.has(u)),second.urls),true);
   // Transparency refresh invalidates old preview bytes, not the live chart.
   await page.locator('#transparentExport').check();const transparent=await snapshot();assert.deepEqual(transparent.actual,transparent.expected);assert.equal(await page.evaluate(urls=>urls.every(u=>!auditBlobs.has(u)),third.urls),true);
   await page.locator('#transparentExport').uncheck();const previous=await snapshot();assert.deepEqual(previous.actual,first.actual);
   for(const [i,format] of ['svg','animated.svg'].entries()){
    const before=i===0?previous:await snapshot(),dPromise=page.waitForEvent('download');
    await page.evaluate(format=>{document.querySelector('a[data-export="'+format+'"]').click();document.querySelector('#exports').close()},format);
    const item=await dPromise;assert.equal(item.suggestedFilename(),'synthetic-export.'+format);assert.equal(hash(await fs.readFile(await item.path())),first.actual[i]);
    await released(before.urls);
    if(i===0)await open();
   }
   // On a fresh open PNG export is independent of preview resources, too.
   if(label==='small'){
    await open();const pngBefore=await snapshot(),dPromise=page.waitForEvent('download');
    await page.locator('#exports button[data-export="png"]').click();const item=await dPromise;
    assert.equal(item.suggestedFilename(),'synthetic-export.png');assert.equal((await fs.readFile(await item.path())).subarray(0,8).toString('hex'),'89504e470d0a1a0a');await released(pngBefore.urls);
   }
   results.push({fixture:label,previewBlobBytes:first.sizes.reduce((a,b)=>a+b,0),previewNodes:first.nodes,afterClosePreviewBlobBytes:0,afterCloseNodes:0,hashes:first.actual});
  }finally{await ctx.close()}
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log(JSON.stringify(results));console.log('PASS export preview lifecycle, repeat/reset/reopen, animation Escape, transparent refresh, actual SVG/animated SVG/PNG downloads, exact output, zero hidden preview resources and no network.');
}finally{await browser?.close();server?.closeAllConnections();await new Promise(r=>server?.close(r))}})().catch(e=>{console.error(e);process.exitCode=1});
