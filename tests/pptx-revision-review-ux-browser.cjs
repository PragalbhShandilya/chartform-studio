const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require('/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root=process.cwd(),types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json'};
(async()=>{let browser,server;try{
server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://127.0.0.1'),p=path.join(root,url.pathname==='/'?'index.html':url.pathname);if(!p.startsWith(root+'/'))throw Error('blocked');res.setHeader('Content-Type',types[path.extname(p)]||'application/octet-stream');res.end(await fs.readFile(p))}catch{res.statusCode=404;res.end()}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});const errors=[],api=[];
async function page(w,h){const ctx=await browser.newContext({viewport:{width:w,height:h},acceptDownloads:true});const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.pathname.startsWith('/api/')){api.push(u.pathname);return r.abort()}return u.origin===base?r.continue():r.abort()});await p.goto(base+'/?revise=pptx#studio');await p.waitForSelector('#pptxRevision[open]');return [ctx,p]}
const [fixtureCtx,fixturePage]=await page(1440,900);await fixturePage.addScriptTag({url:base+'/vendor/pptxgen.bundle.js'});const bytes=Buffer.from(await fixturePage.evaluate(async()=>{const g=new PptxGenJS();g.layout='LAYOUT_WIDE';for(let i=0;i<3;i++){let s=g.addSlide();if(i!==1){s.addText('Recurring revenue – synthetic report '+(i+1),{x:.4,y:.2,w:10,h:.5,fontSize:24});s.addText('Source: Original monthly workbook',{x:.4,y:.85,w:10,h:.3,fontSize:14})}s.addChart('bar',[{name:'Revenue',labels:['Jan','Feb','Mar'],values:[20+i,8+i,0]},{name:'Plan',labels:['Jan','Feb','Mar'],values:[30,40,50]}],{x:.4,y:1.3,w:12,h:5,barDir:'col',barGrouping:'clustered',chartColors:['3366AA','449988'],valAxisMinVal:0,valAxisMaxVal:100,...(i===1?{showTitle:true,title:'Native chart title'}:{})})}return Array.from(await g.write({outputType:'uint8array',compression:true}))}));await fixtureCtx.close();
const results=[];
for(const [w,h] of [[320,568],[400,300],[768,600],[1440,900]]){
 const [ctx,p]=await page(w,h),d=p.locator('#pptxRevision'),q=s=>d.locator(s);
 await q('input[type=file]:not([data-csv-file])').setInputFiles({name:'report-original.pptx',mimeType:'application/vnd.openxmlformats-officedocument.presentationml.presentation',buffer:bytes});
 await p.waitForFunction(()=>document.activeElement===document.querySelector('#pptxRevision [data-slide]'));
 assert.equal(await q('[data-slide]').inputValue(),'1');
 const feedback=q('[data-review-feedback]'),context=q('[data-review-context]'),review=q('[data-review]'),download=q('[data-download]');
 await review.click();assert.match(await feedback.textContent(),/different title/);assert.equal(await download.isDisabled(),true);
 await q('input[value=values]').check();assert.equal(await feedback.isVisible(),false);
 await review.click();assert.match(await feedback.textContent(),/Change at least one existing numeric value/);assert.equal(await download.isDisabled(),true);
 const error=await p.evaluate(()=>{const d=document.querySelector('#pptxRevision'),r=d.querySelector('[data-review-feedback]').getBoundingClientRect(),b=d.querySelector('.prBody').getBoundingClientRect();return {top:r.top,bottom:r.bottom,bodyTop:b.top,bodyBottom:b.bottom,visible:r.top>=b.top-1&&r.bottom<=b.bottom+1}});
 assert.ok(error.visible,JSON.stringify(error));assert.equal(await q('[role=status]').first().isVisible(),false);
 await q('input[data-row-index="1"]').fill('7');assert.equal(await feedback.isVisible(),false);await review.click();assert.equal(await download.isEnabled(),true);
 assert.match(await context.textContent(),/File: report-original.pptx · Slide 1 · Slide heading: Recurring revenue – synthetic report 1/);
 assert.match(await q('[data-review-list]').textContent(),/Revenue · Feb: 8 → 7/);
 const fits=await p.evaluate(()=>{const d=document.querySelector('#pptxRevision'),b=d.querySelector('.prBody'),r=d.getBoundingClientRect(),f=d.querySelector('footer').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1&&f.bottom<=innerHeight+1&&b.scrollWidth<=b.clientWidth+1});assert.ok(fits);
 await p.keyboard.press('Tab');await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement===document.querySelector('#pptxRevision [data-download]')),true);
 await q('[data-slide]').selectOption('2');await p.waitForFunction(()=>!document.querySelector('#pptxRevision [data-review]').disabled);assert.equal(await download.isDisabled(),true);assert.equal(await context.isVisible(),false);
 await q('input[value=values]').check();await q('input[data-row-index="1"]').fill('8');await review.click();assert.equal(await download.isEnabled(),true);assert.equal(await context.textContent(),'File: report-original.pptx · Slide 2');
 await q('[data-csv-panel] summary').click();await p.waitForFunction(()=>document.querySelector('#pptxRevision [data-csv-panel]').open&&!document.querySelector('#pptxRevision [data-csv-file]').disabled&&document.querySelector('#pptxRevision [data-batch-mode]').disabled);
 assert.equal(await q('[data-series]').isDisabled(),true);assert.equal(await q('[data-notes-input]').isDisabled(),true);assert.equal(await download.isDisabled(),true);
 await q('[data-csv-clear]').click();assert.equal(await p.evaluate(()=>document.activeElement===document.querySelector('#pptxRevision [data-csv-panel] summary')),true);
 results.push(w+'×'+h);await ctx.close();
}
assert.deepEqual(errors,[]);assert.deepEqual(api,[]);console.log('PASS revision review UX: current-load keyboard focus, visible adjacent feedback, no-op refusal, verified filename/slide heading, stale approval and source-mode lock, exact widths '+results.join(', '));

}finally{await browser?.close();server?.close()}})().catch(e=>{console.error(e);process.exitCode=1});
