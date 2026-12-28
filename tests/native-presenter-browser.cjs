// Browser-only native presentation regression. The optional YC project is an
// already-authored, synthetic local fixture; it is never written or uploaded.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path'),crypto=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root=path.resolve(__dirname,'..'),actual=process.env.CHARTFORM_YC_SYNTHETIC_PROJECT,hash=b=>crypto.createHash('sha256').update(b).digest('hex');
(async()=>{let browser,server;const actualSHA=actual&&hash(await fs.readFile(actual));try{
 server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost'),p=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!p.startsWith(root+'/'))throw Error('Path');res.setHeader('Content-Type',p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':'text/html');res.end(await fs.readFile(p))}catch{res.statusCode=404;res.end()}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 for(const width of (process.env.QA_WIDTH?[Number(process.env.QA_WIDTH)]:[390,1440])){
  const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:'no-preference'});try{
   const page=await ctx.newPage(),external=[],errors=[],real=actual&&width===1440;page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==base||u.pathname.startsWith('/api/')){external.push(u.href);return r.abort()}return r.continue()});
   await page.goto(base+'/?qa=isolated#studio');await page.waitForFunction(()=>typeof openDeckProject==='function'&&typeof state==='object');
   const load=async()=>{
    if(real){await page.locator('#projectFile').setInputFiles(actual);await page.waitForFunction(()=>ChartformDeck.getSlideCount()===12&&activeSlide===0&&state.title==='Chartform')}
    else await page.evaluate(()=>{const make=i=>({...structuredClone(initial),projectName:'Synthetic presenter',title:'Synthetic slide '+(i+1),type:'bar',headers:['Month','Value'],rows:[['Jan',20],['Feb',8],['Mar',30]],source:'Synthetic values only',skipPresentation:i===8,motion:i===10?'build':'none',motionTrigger:i===10?'click':'automatic'});openDeckProject({...make(0),deck:{active:0,slides:Array.from({length:12},(_,i)=>i?make(i):null)}})});
   };
   await load();const snap=()=>page.evaluate(()=>JSON.stringify(serializeDeckProject())),before=await snap(),count=()=>page.locator('#showCount').textContent(),text=()=>page.locator('#deckStage').textContent(),go=async(key,n,total)=>{await page.keyboard.press(key);assert.equal(await count(),n+' / '+total)},openScope=()=>page.locator('#presentOptions').click(),close=()=>page.locator('#showClose').click(),focus=()=>page.evaluate(()=>({id:document.activeElement.id,inside:document.querySelector('#deckShow').contains(document.activeElement)}));
   const selected=async indices=>{
    assert(await page.locator('#presentationAll').isChecked());await page.locator('#presentationSelected').check();assert.equal(await page.locator('#presentationSlideList input:checked').count(),0);assert(await page.locator('#startPresentationScope').isDisabled());
    for(const i of indices)await page.locator('#presentationSlideList input').nth(i).check();
    assert.match(await page.locator('#presentationScopeStatus').textContent(),new RegExp('Present '+indices.length+' of 12'));
    const bounds=await page.evaluate(()=>{const d=document.querySelector('#presentationScope'),l=document.querySelector('#presentationSlideList');return [d.scrollWidth,d.clientWidth,l.scrollWidth,l.clientWidth]});assert(bounds[0]<=bounds[1]+2&&bounds[2]<=bounds[3]+2,JSON.stringify(bounds));
   };
   const start=()=>page.locator('#startPresentationScope').click();
   // Cancel never changes the project; reopening always resets to All/none checked.
   await openScope();await selected([1]);await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('#presentationScope').open);assert.equal(await snap(),before);
   // Present exactly the eight core slides, no project skip flags altered.
   await openScope();await selected([0,1,2,3,4,5,6,7]);await start();assert.equal(await count(),'1 / 8');assert(await page.locator('#showBack').isDisabled());
   await go('ArrowRight',2,8);const mark=page.locator('#deckStage [data-chart-row]:visible').first();assert(await mark.count());await mark.hover();await mark.click();assert.equal(await count(),'2 / 8');assert((await focus()).inside);
   // Original bug: chart mark removed on PageDown and subsequent Space ignored.
   await go('PageDown',3,8);assert.equal((await focus()).id,'deckStage');await go('Space',4,8);await go('PageUp',3,8);await go('ArrowRight',4,8);
   if(real){const table=await page.locator('#deckStage [data-info-id="source-sheet"]').textContent();for(const word of ['Jan','Feb','Mar'])assert(table.includes(word))}
   // A focused control remains focused, not stolen by the canvas.
   await page.locator('#showForward').click();assert.equal(await count(),'5 / 8');assert.equal((await focus()).id,'showForward');
   await go('End',8,8);assert(await page.locator('#showForward').isDisabled());await go('ArrowRight',8,8);if(real)assert.match(await text(),/YC thesis|What we need|Chartform/i);
   await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('#deckShow').open&&document.querySelector('#deckStage').childElementCount===0);assert.equal(await snap(),before);assert.equal(await page.evaluate(()=>activeSlide),0);
   // Scope order is always deck order, not checking order. Existing hidden
   // slides are explicitly disabled and excluded from All.
   await openScope();const sequence=real?[10,1,8,9]:[10,1,9];await selected(sequence);if(!real)assert(await page.locator('#presentationSlideList input').nth(8).isDisabled());await start();assert.equal(await count(),'1 / '+sequence.length);assert.equal(await page.locator('#showCount').getAttribute('title'),'Original slide 2');
   await go('ArrowRight',2,sequence.length);assert.equal(await page.locator('#showCount').getAttribute('title'),real?'Original slide 9':'Original slide 10');
   if(real){const dashboard=await page.locator('#deckStage [data-info-id="variance"]').textContent();assert.match(dashboard,/-15|−15/);await go('ArrowRight',3,sequence.length)}
   if(real){
    const donut=page.locator('#deckStage [data-info-id="mix"]'),content=await donut.textContent();for(const v of ['100','50','30','20'])assert(content.includes(v));
    const mark=donut.locator('[data-chart-row]:visible').first(),hit=await mark.evaluate(el=>{const b=el.getBBox(),m=el.getScreenCTM();for(let x=1;x<10;x++)for(let y=1;y<10;y++){const local=new DOMPoint(b.x+b.width*x/10,b.y+b.height*y/10),p=local.matrixTransform(m);if(el.isPointInFill(local)&&document.elementFromPoint(p.x,p.y)===el)return [p.x,p.y]}return null});
    assert(hit);await page.mouse.move(...hit);await page.mouse.click(...hit);assert.equal(await count(),'3 / 4');
    await go('ArrowRight',4,4);assert.equal((await focus()).id,'deckStage');const motion=await page.evaluate(()=>({keyframes:(document.querySelector('#deckStage').innerHTML.match(/@keyframes/g)||[]).length,animations:document.querySelector('#deckStage').getAnimations({subtree:true}).length,marker:document.querySelector('#deckStage').textContent.includes('Review point'),axis:document.querySelector('#deckStage').textContent.includes('Index')}));assert(motion.keyframes>0&&motion.animations>0&&motion.marker&&motion.axis);
    console.log('Actual v5 donor native motion '+JSON.stringify(motion));
   }else{
    await go('ArrowRight',3,3);const build=await page.evaluate(()=>({steps:showPlan?.steps,step:showStep}));assert(build.steps>0&&build.step===0);for(let i=0;i<build.steps;i++)await go('Space',3,3);assert(await page.locator('#showForward').isDisabled());await go('ArrowLeft',3,3);assert.equal(await page.evaluate(()=>showStep),build.steps-1);
   }
   await close();assert.equal(await snap(),before);
   // A native close event is queued. Reopen twice in the same JavaScript task
   // to catch an older close event erasing the new scoped/direct presentation.
   await openScope();await selected([1,10]);await start();
   await page.evaluate(()=>{
    document.querySelector('#deckShow').close();openPresentationScope();
    document.querySelector('#presentationSelected').click();
    document.querySelector('#presentationSlideList input[value="10"]').click();
    document.querySelector('#startPresentationScope').click();
   });
   await page.waitForTimeout(75);
   assert.equal(await count(),'1 / 1');assert.equal(await page.locator('#showCount').getAttribute('title'),'Original slide 11');
   assert.equal(await page.evaluate(()=>showScopedProjects?.size),1);assert(await page.locator('#deckStage svg').count());assert.equal((await focus()).id,'deckStage');
   if(real)assert(await page.evaluate(()=>document.querySelector('#deckStage').textContent.includes('Review point')&&document.querySelector('#deckStage').getAnimations({subtree:true}).length>0));
   else assert(await page.evaluate(()=>showPlan?.steps>0));
   await page.evaluate(()=>{document.querySelector('#deckShow').close();startDeckShow(0)});await page.waitForTimeout(75);
   assert.equal(await count(),'1 / '+(real?12:11));assert(await page.locator('#deckStage svg').count());assert.equal(await page.evaluate(()=>showScopedProjects),null);assert.equal((await focus()).id,'deckStage');
   await go('ArrowRight',2,real?12:11);await close();
   await page.waitForFunction(()=>!document.querySelector('#deckShow').open&&document.querySelector('#deckStage').childElementCount===0&&showPlan===null&&showScopedProjects===null);
   assert.equal(await snap(),before);
   // Direct Present still starts on current editor slide; scoped All starts
   // from beginning. Closing never changes the current editor slide.
   await page.locator('#slideList button').nth(3).click();await page.locator('#presentDeck').click();assert.equal(await count(),'4 / '+(real?12:11));await close();assert.equal(await page.evaluate(()=>activeSlide),3);
   await openScope();assert(await page.locator('#presentationAll').isChecked());await start();assert.equal(await count(),'1 / '+(real?12:11));await go('End',real?12:11,real?12:11);await close();assert.equal(await page.evaluate(()=>activeSlide),3);
   // On the actual copy, use existing skip control to explicitly hide a slide;
   // scope chooser must not select it. Never save this copy over source.
   if(real){const thumb=page.locator('#slideList button').nth(8);await thumb.click({button:'right'});await page.locator('#skipSlide').click();assert.equal(await thumb.getAttribute('data-skipped'),'true');await openScope();await page.locator('#presentationSelected').check();assert(await page.locator('#presentationSlideList input').nth(8).isDisabled());assert.match(await page.locator('#presentationSlideList label').nth(8).textContent(),/skipped/);await page.locator('#presentationSlideList input').nth(7).check();await page.locator('#presentationSlideList input').nth(9).check();await start();assert.equal(await count(),'1 / 2');await go('ArrowRight',2,2);assert.equal(await page.locator('#showCount').getAttribute('title'),'Original slide 10');await close()}
   // A changed deck invalidates chooser rather than silently selecting a
   // different slide. Only the isolated copy is changed for this negative.
   await openScope();await selected([1]);await page.evaluate(()=>update({title:'Changed during scope review'}));await start();assert(await page.locator('#startPresentationScope').isDisabled());assert.match(await page.locator('#presentationScopeStatus').textContent(),/deck changed/i);assert(!(await page.locator('#deckShow').isVisible()));await page.keyboard.press('Escape');
   await load();assert.equal(await snap(),before);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
   console.log('PASS '+width+'px '+(real?'actual YC v5':'synthetic')+': native scoped 8/selected/All, hidden slide refusal, chart-mark→PageDown→Space focus, build/navigation/cancel, exact project reimport, no network.');
  }finally{await ctx.close()}
 }
 if(actual)assert.equal(hash(await fs.readFile(actual)),actualSHA);
}finally{await browser?.close();server?.closeAllConnections();await new Promise(r=>server?.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
