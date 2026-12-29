// Download the real HTML through the existing public local AI page, then reopen
// the standalone file without a server/network. Uses a single headless browser.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path'),os=require('node:os'),{pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root=path.resolve(__dirname,'..');
const attack='</script><img src=x onerror="globalThis.__explorerPwned=1">';
const fixture={title:'Synthetic chart '+attack,headers:['Category','Actual','Plan'],rows:[['Q1',0,null],['Q1',-12.3456789,2],[attack,null,3]],source:'Synthetic source',sourceLinks:[{url:'https://example.invalid/chart',title:'Synthetic origin'}],motion:'none',points:false,dataLabels:false};
(async()=>{let browser,server,files;try{
 files=await fs.mkdtemp(path.join(os.tmpdir(),'chartform-point-explorer-'));
 server=http.createServer(async(req,res)=>{try{
  const url=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
  if(!file.startsWith(root+'/'))throw Error('Path');
  res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(await fs.readFile(file));
 }catch{res.statusCode=404;res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 const errors=[],external=[],statusChecks=[],results=[];
 const origin=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true});
 const studio=await origin.newPage();studio.on('pageerror',e=>errors.push(e.message));
 await studio.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===base&&u.pathname==='/api/status'&&r.request().method()==='GET'){statusChecks.push(u.pathname);return r.abort()}if(u.origin!==base||u.pathname.startsWith('/api/')){external.push(u.href);return r.abort()}return r.continue()});
 await studio.goto(base+'/?qa=isolated#ai');await studio.waitForFunction(()=>typeof exportHtml==='function'&&typeof state==='object');
 async function save(type,opts={}){
  await studio.evaluate(p=>{applyState({...structuredClone(initial),...p});aiHasResult=true;renderAIChart()}, {...fixture,type,...opts});
  const actions=studio.locator('#aiShareChart');await actions.waitFor({state:'visible'});if(!await actions.evaluate(el=>el.open))await actions.locator('summary').click();
  const button=studio.locator('#aiDownloadHtml');await button.waitFor({state:'visible'});
  const d=studio.waitForEvent('download');await button.click();const item=await d;
  const outfile=path.join(files,type+Object.keys(opts).join('-')+'.html');await item.saveAs(outfile);
  return {file:outfile,html:await fs.readFile(outfile,'utf8')};
 }
 const supplied={};
 for(const type of ['bar','horizontal','line'])supplied[type]=await save(type);
 const excluded=[await save('pie'),await save('bar',{columnDepth:true}),await save('line',{motion:'fade'}),await save('line',{motion:'build',motionTrigger:'click'})];
 for(const {html} of excluded)assert.doesNotMatch(html,/data-chart-explorer/);
 for(const [type,{file,html}] of Object.entries(supplied)){
  assert.match(html,/data-chart-explorer/);assert.doesNotMatch(html,/<img src=x onerror=/);
  for(const [width,height,mobile] of [[1440,900,false],[320,568,true]]){
   const ctx=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,offline:true,acceptDownloads:true});
   try{
    const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url())});
    await page.goto(pathToFileURL(file).href);
    const explorer=page.locator('[data-chart-explorer]'),readout=explorer.locator('[data-explorer-readout]'),status=explorer.locator('[data-explorer-live]');
    await explorer.waitFor({state:'visible'});
    assert.equal(await page.evaluate(()=>globalThis.__explorerPwned===undefined),true);
    assert.equal(await page.locator('img[src=x]').count(),0);
    const data=page.locator('main > details').filter({has:page.locator('[data-chart-data-search]')});
    await data.locator(':scope > summary').click();
    const table=data.locator('[data-chart-data-search]'),actualHead=table.locator('[data-sort-column="1"]');
    await actualHead.click();
    const find=table.locator('input[type=search]');await find.fill('Q1');
    const visibleRows=await table.locator('tbody tr:visible').count();assert.equal(visibleRows,2);
    await explorer.focus();
    assert.match(await readout.textContent(),/Q1 \(category 1 of 3\).*Actual.* · 0$/);
    assert.equal(await page.locator('#graphic [data-chart-row="0"][data-chart-series="0"].html-chart-point-active').count(),1);
    await page.keyboard.press(type==='horizontal'?'ArrowRight':'ArrowDown');
    assert.match(await readout.textContent(),/category 1 of 3.*Plan.*Missing value/);
    assert.equal(await page.locator('#graphic .html-chart-point-active').count(),0);
    await page.keyboard.press(type==='horizontal'?'ArrowDown':'ArrowRight');
    assert.match(await readout.textContent(),/category 2 of 3.*Plan.* · 2$/);
    await page.keyboard.press(type==='horizontal'?'ArrowLeft':'ArrowUp');
    assert.match(await readout.textContent(),/category 2 of 3.*Actual.*-12\.3456789$/);
    const previous=await readout.textContent();
    await find.focus();await page.keyboard.press('ArrowRight');assert.equal(await readout.textContent(),previous);
    const mark=page.locator('#graphic [data-chart-row="2"][data-chart-series="1"]');
    if(mobile)await mark.tap();else await mark.hover();
    assert.equal(await readout.textContent(),attack+' (category 3 of 3) · Plan (series 2 of 2) · 3');
    assert.equal(await mark.evaluate(el=>el.classList.contains('html-chart-point-active')),true);
    const geometry=await page.evaluate(()=>({innerWidth,scrollWidth:document.documentElement.scrollWidth,explorer:document.querySelector('[data-chart-explorer]').getBoundingClientRect().width}));
    assert.ok(geometry.scrollWidth<=width+1,JSON.stringify(geometry));
    if(mobile)assert.equal(await status.textContent(),await readout.textContent());
    await explorer.focus();assert.equal(await status.textContent(),await readout.textContent());await page.keyboard.press('Escape');
    assert.equal(await page.locator('#graphic .html-chart-point-active').count(),0);
    await explorer.focus();await page.keyboard.press('ArrowLeft');assert.match(await readout.textContent(),/category 1 of 3.*Actual.* · 0$/);
    // CSV table still works independently and filter/sort do not change point identity.
    const d=page.waitForEvent('download');await table.locator('[data-download-visible]').click();const csv=await fs.readFile(await (await d).path(),'utf8');
    assert.match(csv,/"Q1","0",""/);assert.match(csv,/"Q1","-12\.3456789","2"/);
    assert.doesNotMatch(csv,/<img/);
    results.push({type,width,offline:true,duplicate:true,zero:true,missing:true,keyboard:true,pointer:mobile?'tap':'hover',geometry});
   }finally{await ctx.close()}
  }
 }
 await origin.close();assert.deepEqual(external,[]);assert.deepEqual(errors,[]);console.log(JSON.stringify({results,blockedLocalStatusChecks:statusChecks.length}));console.log('PASS existing HTML UI downloads, standalone offline local files, 3 chart types × 2 viewports, no network/errors, excluded exports, table CSV unaffected.');
}finally{await browser?.close();server?.closeAllConnections();if(server)await new Promise(r=>server.close(r));if(files)await fs.rm(files,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1});
