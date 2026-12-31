// Isolated scrolling showcase regression, no user data/provider or live demo requests.
'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs/promises'),http=require('node:http'),{chromium,chromeBin}=require('./helpers/browser-env.cjs').resolveBrowser();
const root=path.resolve(__dirname,'..'),mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.png':'image/png'};
const chapters=['Start with an idea','Bring your data','Edit and inspect','Build a report','Recreate a chart','Review source and basis','Refresh native PowerPoint','Review meeting changes','Answer live questions','Remake the live chart','Show an audience view','Keep a follow-up','Export the slides'];
const sampleEvidence={4:/Manual trace.*Approximate values.*no automatic OCR/s,5:/Regional results\.xlsx.*USD · millions.*confirm before applying/s,6:/120 → 130.*Separate copy.*compare stored values read-only.*reuse mapping labels with fresh review/s,7:/FY2025 results → FY2026 results.*approve each change/s,8:/What is Profit in North for FY2026\?.*40.*USD millions/s,9:/Revenue · original.*Profit · temporary.*distinct reviewed grouped \/ multi-sheet \/ subtraction scopes/s,10:/Presenter · private review.*Audience · after approval.*Separate Audience Review \+ Show/s,11:/Keep.*Editable chart.*Exact editable table.*East.*35.*Reattach exact original workbook/s};
(async()=>{let server,browser;try{
 server=http.createServer(async(req,res)=>{try{const pathname=new URL(req.url,'http://localhost').pathname,p=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));if(!p.startsWith(root+path.sep)||pathname.startsWith('/api/'))throw Error('blocked');res.setHeader('Content-Type',mime[path.extname(p)]||'application/octet-stream');res.end(await fs.readFile(p))}catch{res.statusCode=404;res.end('Not found')}});await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:chromeBin,args:['--disable-gpu','--disable-background-networking','--disable-component-update']});
 const configs=process.argv[2]==='320'?[[320,568,'no-preference']]:process.argv[2]==='1440'?[[1440,900,'no-preference']]:[[320,568,'no-preference'],[1440,900,'no-preference'],[390,844,'reduce'],[400,300,'no-preference']];
 for(const [width,height,reducedMotion] of configs){const ctx=await browser.newContext({viewport:{width,height},reducedMotion}),p=await ctx.newPage(),errors=[],blocked=[];p.on('pageerror',e=>errors.push(String(e)));await ctx.addInitScript(()=>{const proto=CanvasRenderingContext2D.prototype,reset=proto.clearRect,text=proto.fillText,box=proto.roundRect;window.scrollCinemaTrace={draws:0,labels:[],boxes:[]};const active=x=>x.canvas.classList.contains('film-chart');proto.clearRect=function(...a){if(active(this)){scrollCinemaTrace.draws++;scrollCinemaTrace.labels=[];scrollCinemaTrace.boxes=[]}return reset.apply(this,a)};proto.fillText=function(value,x,y,...a){if(active(this)){const t=this.getTransform(),px=t.a*x+t.c*y+t.e,py=t.b*x+t.d*y+t.f;const m=this.measureText(String(value)),corners=[[x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent],[x+m.actualBoundingBoxRight,y-m.actualBoundingBoxDescent],[x-m.actualBoundingBoxLeft,y+m.actualBoundingBoxDescent],[x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent]].map(([xx,yy])=>[t.a*xx+t.c*yy+t.e,t.b*xx+t.d*yy+t.f]);scrollCinemaTrace.labels.push({value:String(value),x:px,y:py,w:this.canvas.width,h:this.canvas.height,alpha:this.globalAlpha,rect:[Math.min(...corners.map(c=>c[0])),Math.min(...corners.map(c=>c[1])),Math.max(...corners.map(c=>c[0])),Math.max(...corners.map(c=>c[1]))]})}return text.call(this,value,x,y,...a)};proto.roundRect=function(x,y,w,h,...args){if(active(this))scrollCinemaTrace.boxes.push([x,y,w,h]);return box.call(this,x,y,w,h,...args)}});await ctx.route('**/*',r=>{const req=r.request(),u=new URL(req.url());if(u.origin===base&&u.pathname==='/api/status'&&req.method()==='GET'&&!req.postData())return r.fulfill({json:{ready:false}});if(u.origin!==base||u.pathname.startsWith('/api/')){blocked.push(req.method()+' '+u.href);return r.abort()}return r.continue()});await p.goto(base);const sequence=p.locator('#homeScrollSequence'),rail=sequence.locator('.story-rail button'),heading=sequence.locator('#scrollStoryHeading');await rail.first().waitFor();assert.equal(await sequence.locator('.scroll-scene').count(),chapters.length);assert.deepEqual(await rail.evaluateAll(es=>es.map(x=>x.getAttribute('aria-label'))),chapters);const still=reducedMotion==='reduce'||height<=480;
 for(let i=0;i<chapters.length;i++){const button=rail.nth(i);await button.focus();await button.press('Enter');await p.waitForFunction(n=>{const seq=document.querySelector('#homeScrollSequence'),button=seq.querySelectorAll('.story-rail button')[n];if(seq.dataset.chapter!==String(n)||button?.getAttribute('aria-pressed')!=='true')return false;if(!seq.classList.contains('scroll-animated'))return true;const stage=seq.querySelector('.home-scroll-stage'),top=scrollY+seq.getBoundingClientRect().top-(parseFloat(getComputedStyle(stage).top)||0),target=top+(seq.offsetHeight-stage.offsetHeight)*(n+.58)/seq.querySelectorAll('.story-rail button').length;return Math.abs(scrollY-target)<3},i);assert.equal(await heading.textContent(),chapters[i]);assert.equal(await button.getAttribute('aria-pressed'),'true');assert.equal(await sequence.locator('.story-rail button[aria-pressed=true]').count(),1);assert.equal(await sequence.locator('.scroll-scene[data-active]').count(),1);const scene=sequence.locator('.scroll-scene[data-active]');
  const desc=await button.getAttribute('aria-description');assert(desc);if(i===3){assert.match(desc,/atomically refresh.*exact table.*illustrative hosted roles/);assert.match(await sequence.locator('#homeScrollDescription').innerText(),/refresh two reviewed Excel charts and their exact table together/)}if(i===6){assert.match(desc,/120 to 130.*separate copy.*read-only.*mapping labels only.*fresh review/);assert.match(await sequence.locator('#homeScrollDescription').innerText(),/Compare stored values read-only; reuse mapping labels with fresh review/)}
  if(still){
   await scene.waitFor({state:'visible'});
   if(i in sampleEvidence)assert.match(await scene.innerText(),sampleEvidence[i]);
   if(i===3)assert.match(await scene.innerText(),/Analyst · Reviewer \(example\) · shared report review · invited hosted workspace/);
   if(i===11){
    assert.deepEqual(await scene.locator('.feature-panel').last().locator('.feature-line').evaluateAll(rows=>rows.map(row=>[row.querySelector('span').textContent,row.querySelector('b').textContent])),[['North','40'],['South','30'],['West','55'],['East','35']]);
    assert.deepEqual(await scene.locator('.feature-bars b').allTextContents(),['40','30','55','35']);
   }
   const d=await scene.evaluate(e=>{const r=e.getBoundingClientRect();return {l:r.left,r:r.right,w:e.clientWidth,sw:e.scrollWidth,h:e.clientHeight,sh:e.scrollHeight}});
   assert(d.sw<=d.w+2&&d.sh<=d.h+2&&d.l>=-1&&d.r<=width+1,JSON.stringify({i,width,d}));
  }else{
   assert(await scene.isHidden());
   assert(await sequence.locator('.film-chart').isVisible());
  }
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 }
 if(!still){const natural=async(i,fraction=.5)=>{await p.evaluate(({i,fraction,n})=>{const seq=document.querySelector('#homeScrollSequence'),stage=seq.querySelector('.home-scroll-stage'),top=scrollY+seq.getBoundingClientRect().top-(parseFloat(getComputedStyle(stage).top)||0),distance=seq.offsetHeight-stage.offsetHeight;window.scrollTo({top:top+distance*(i+fraction)/n,behavior:'instant'})},{i,fraction,n:chapters.length});await p.waitForFunction(i=>document.querySelector('#homeScrollSequence').dataset.chapter===String(i),i);await p.waitForTimeout(140);assert.equal(await heading.textContent(),chapters[i]);return p.evaluate(()=>structuredClone(scrollCinemaTrace))};
 const checkFrame=(trace,expected)=>{
  assert(trace.draws>0);
  assert(trace.labels.every(x=>[x.x,x.y,x.w,x.h,x.alpha].every(Number.isFinite)));
  assert(trace.boxes.length>0&&trace.boxes.every(a=>a.every(Number.isFinite)&&a[2]>0&&a[3]>0));
  for(const label of expected){
   const found=trace.labels.find(x=>x.value===label&&x.alpha>.1);
   assert(found&&found.x>=0&&found.x<=found.w&&found.y>=0&&found.y<=found.h,JSON.stringify({label,trace}));
  }
 };
 checkFrame(await natural(0),['Compare regional sales and costs']);checkFrame(await natural(1),['Regional sales','Revenue','Cost','120','90','150','110','80','60','95','75']);checkFrame(await natural(2,.65),['Regional sales','West','150']);checkFrame(await natural(3,.25),['Revenue by region','Total cost','470','310']);const roleFrame=await natural(3,.75);checkFrame(roleFrame,['Analyst (example)','Reviewer (example)']);const [analyst,reviewer]=['Analyst (example)','Reviewer (example)'].map(v=>roleFrame.labels.find(l=>l.value===v&&l.alpha>.1));for(const role of [analyst,reviewer])assert(role.rect.every(Number.isFinite)&&role.rect[0]>=0&&role.rect[1]>=0&&role.rect[2]<=role.w&&role.rect[3]<=role.h,JSON.stringify(role));assert(analyst.rect[2]<=reviewer.rect[0]||reviewer.rect[2]<=analyst.rect[0]||analyst.rect[3]<=reviewer.rect[1]||reviewer.rect[3]<=analyst.rect[1],JSON.stringify({analyst,reviewer}));assert.match(await sequence.locator('.scroll-story-description').textContent(),/invited shared workspace \(hosted only; illustrative roles\)/i);
 const frames=[
  ['Manual trace','Approximate values','120','90','150','110'],
  ['Regional results.xlsx','FY2026','USD · millions','120'],
  ['120 → 130','Separate copy','130'],
  ['FY2025 results → FY2026 results','Slide 2'],
  ['What is Profit in North for FY2026?','40','USD millions · FY2026'],
  ['Profit','Temporary view','40','30','55','35'],
  ['Audience · after approval','40','Same-device display'],
  ['Keep  →  Reattach  →  Review','Editable chart','Exact table'],
  ['PowerPoint     /     PDF','Profit by region']
 ];
 for(const [offset,words] of frames.entries()){
  const i=offset+4,trace=await natural(i,.58);
  checkFrame(trace,words);
  const ink=trace.labels.filter(l=>l.alpha>.1);
  if(i===10)assert(!ink.some(l=>/xlsx|What is/.test(l.value)));
  if(i===11)for(const val of ['North','South','West','East','40','30','55','35'])assert.equal(ink.filter(l=>l.value===val).length,2);
  const bounds=await sequence.evaluate(e=>{
   const canvas=e.querySelector('.film-chart'),r=canvas.getBoundingClientRect(),scale=canvas.height/r.height;
   return [(e.querySelector('.scroll-story-description').getBoundingClientRect().bottom-r.top)*scale,(e.querySelector('.story-rail').getBoundingClientRect().top-r.top)*scale];
  });
  for(const {rect:[l,t,r,b],w,value} of ink)assert(l>=-1&&r<=w+1&&t>=bounds[0]-2&&b<=bounds[1]+2,JSON.stringify({i,value,width,l,t,r,b,bounds}));
 }
 const settledCopy=await natural(6,.78);checkFrame(settledCopy,['120 → 130','Compare versions · Reuse mapping','130']);assert(!settledCopy.labels.some(x=>x.value==='Separate copy'&&x.alpha>.1));checkFrame(await natural(6,.58),frames[2]);
 checkFrame(await natural(11,.58),frames[7]);
 checkFrame(await natural(7,.58),frames[3]);
 checkFrame(await natural(1),['Regional sales','Revenue','Cost','120','90','150','110']);await p.waitForTimeout(250);const draws=await p.evaluate(()=>scrollCinemaTrace.draws);await p.waitForTimeout(450);assert.equal(await p.evaluate(()=>scrollCinemaTrace.draws),draws,'idle showcase should not draw');}
 // Scrub backwards, so a review/opener never sticks to the final chapter.
 await rail.nth(8).focus();await rail.nth(8).press('Enter');await p.waitForFunction(()=>document.querySelector('#homeScrollSequence').dataset.chapter==='8');if(still)assert.match(await sequence.locator('.scroll-scene[data-active]').innerText(),/What is Profit in North/);else await p.waitForFunction(()=>scrollCinemaTrace.labels.some(l=>l.alpha>.1&&l.value.includes('What is Profit in North')));assert(!/real microphone|always listening|automatic capture|all observed periods|arbitrary formulas/i.test(await sequence.innerText()));assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);console.log('PASS scrolling showcase',width,height,reducedMotion,chapters.length,'ordered/keyboard, canvas and reduced-motion parity');await ctx.close()}
 }finally{await browser?.close();if(server)await new Promise(ok=>server.close(ok))}})().catch(e=>{console.error(e);process.exitCode=1});
