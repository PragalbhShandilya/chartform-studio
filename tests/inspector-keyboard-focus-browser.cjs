// Synthetic, isolated browser test for keyboard focus return from Chart tools.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root=path.resolve(__dirname,'..');
(async()=>{let browser,server;try{
 server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost'),p=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));if(!p.startsWith(root+'/'))throw Error('Path');res.setHeader('Content-Type',p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':'text/html');res.end(await fs.readFile(p))}catch{res.statusCode=404;res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 for(const [width,height] of [[1440,900],[390,844]]){
  const ctx=await browser.newContext({viewport:{width,height}});try{
   const page=await ctx.newPage(),errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==base||u.pathname.startsWith('/api/')){external.push(u.href);return r.abort()}return r.continue()});
   const active=()=>page.evaluate(()=>({id:document.activeElement.id,label:document.activeElement.getAttribute('aria-label')||document.activeElement.textContent?.trim()}));
   const collapsed=()=>page.evaluate(()=>document.querySelector('#studioView').classList.contains('inspector-collapsed'));
   const press=key=>page.keyboard.press(key);
   const activate=async loc=>{await loc.focus();await press('Enter')};
   const ribbon=name=>page.locator('#slideCommands button').filter({hasText:new RegExp('^'+name+'$')});
   const close=page.getByRole('button',{name:'Close tools',exact:true});
   await page.goto(base+'/#templates');await activate(page.locator('#templateCards .template-card').filter({hasText:'Regional revenue mix'}).first());
   await page.waitForFunction(()=>location.hash==='#studio'&&!document.querySelector('#studioView').hidden);
   assert.equal((await active()).id,'studioHeading');
   await page.locator('#ribbonHome').focus();await press('ArrowRight');await press('ArrowRight');assert.equal((await active()).id,'ribbonChart');
   await activate(ribbon('Chart type'));await press('Tab');await press('Tab');await press('Enter');
   assert.equal(await page.evaluate(()=>state.type),'bar');assert.equal((await active()).label,'Chart type');
   async function closeTo(opener){
    assert.equal(await collapsed(),false);await activate(close);assert.equal(await collapsed(),true);assert.equal(await opener.evaluate(el=>document.activeElement===el),true);
   }
   await activate(ribbon('Titles'));await closeTo(ribbon('Titles'));
   await press('Tab');assert.equal((await active()).label,'Axes');
   await activate(ribbon('Axes'));await closeTo(ribbon('Axes'));
   // Opener replaced by another tab: selected tab survives as fallback.
   await activate(ribbon('Titles'));await page.locator('#ribbonChart').focus();await press('ArrowRight');
   const selected=page.locator('#slideRibbon [role=tab][aria-selected=true]');await closeTo(selected);
   // Ribbon collapse hides the opener without removing it.
   await activate(page.locator('#ribbonChart'));await activate(ribbon('Titles'));await activate(page.getByRole('button',{name:'Collapse ribbon',exact:true}));await closeTo(page.locator('#ribbonChart'));
   await activate(page.getByRole('button',{name:'Expand ribbon',exact:true}));
   // Pointer close must not force keyboard focus back to the opener.
   await activate(ribbon('Titles'));await close.click();assert.equal(await collapsed(),true);assert.equal(await ribbon('Titles').evaluate(el=>document.activeElement===el),false);
   // Closing the drawer via toggle or automatic workflow must not invoke the explicit restoration.
   const toggle=page.locator('#toggleInspector');await activate(ribbon('Titles'));await page.locator('#export').focus();
   await page.evaluate(()=>document.querySelector('#toggleInspector').click());assert.equal(await collapsed(),true);assert.equal((await active()).id,'export');
   await activate(page.locator('#export'));assert.equal((await active()).label,'Close export');await press('Escape');assert.equal((await active()).id,'export');
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
   console.log('PASS '+width+'x'+height+': template, chart type, Titles/Axes, removed and hidden opener fallback, pointer close, non-explicit toggle, export Escape');
  }finally{await ctx.close()}
 }
}finally{await browser?.close();server?.closeAllConnections();await new Promise(r=>server?.close(r))}})().catch(e=>{console.error(e);process.exitCode=1});
