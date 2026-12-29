'use strict';
const assert=require('node:assert/strict'),{spawn,spawnSync}=require('node:child_process'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root=path.resolve(__dirname,'..');
function pngFixture(tag='a'){
 const p=spawnSync('python3',['-B','-c',`import struct,zlib,sys
w,h=1000,500
chunk=lambda n,d:struct.pack('>I',len(d))+n+d+struct.pack('>I',zlib.crc32(n+d))
pixels=bytearray([245,245,245])*w*h
def put(x,y,c):
 if 0<=x<w and 0<=y<h:pixels[(y*w+x)*3:(y*w+x)*3+3]=bytes(c)
def line(a,b,c):
 x,y=a;u,v=b;n=max(abs(u-x),abs(v-y),1)
 for i in range(n+1):
  xx,yy=round(x+(u-x)*i/n),round(y+(v-y)*i/n)
  for dx in (-1,0,1):
   for dy in (-1,0,1):put(xx+dx,yy+dy,c)
for y in (50,125,250,375,450):line((80,y),(920,y),(160,160,160))
line((120,50),(120,450),(30,30,30))
for series,c in [([(250,125),(500,250),(750,375)],(28,80,210)), ([(250,188),(500,312),(750,188)],(178,56,105))]:
 for a,b in zip(series,series[1:]):line(a,b,c)
 for x,y in series:
  for dx in range(-5,6):
   for dy in range(-5,6):put(x+dx,y+dy,c)
raw=b''.join(b'\\0'+pixels[y*w*3:(y+1)*w*3] for y in range(h));sys.stdout.buffer.write(b'\\x89PNG\\r\\n\\x1a\\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(raw))+chunk(b'tEXt',b'Fixture\\0'+sys.argv[1].encode())+chunk(b'IEND',b''))`,tag]);
 assert.equal(p.status,0,p.stderr.toString());return p.stdout;
}
(async()=>{let browser,server;try{
 server=spawn('python3',['-B','-c','import sys; from pathlib import Path; from scripts import serve; s=serve.PreviewServer(0,Path.cwd(),(sys.executable,"-c","raise SystemExit(1)"),{}); print(s.server_port,flush=True); s.serve_forever()'],{cwd:root,stdio:['ignore','pipe','ignore']});
 const port=await new Promise((ok,fail)=>{let d='';server.stdout.on('data',b=>{d+=b;if(d.includes('\n'))ok(Number(d.split('\n')[0]))});server.on('exit',fail)}),base='http://127.0.0.1:'+port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 const png=pngFixture(),changed=pngFixture('b'),errors=[],external=[],results=[];assert(!png.equals(changed));
 for(const [width,height] of [[320,720],[1440,900]]){
  const ctx=await browser.newContext({viewport:{width,height}}),p=await ctx.newPage();p.setDefaultTimeout(15000);
  let downloads=0;p.on('download',()=>downloads++);p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==base||u.pathname.startsWith('/api/')){external.push(u.href);return r.abort()}return r.continue()});
  await p.goto(base+'/?qa=isolated#studio');await p.waitForFunction(()=>typeof ChartformScreenshotTwoSeriesDigitizer==='object'&&typeof state==='object');
  const reference='data:image/png;base64,'+png.toString('base64');
  await p.evaluate(ref=>applyState({...structuredClone(initial),projectName:'Original project',title:'Original chart',type:'bar',headers:['Region','Old value'],rows:[['Old',7]],source:'Recorded data',sourceLinks:[{url:'https://example.invalid/chart',title:'Synthetic'}],pointColors:{'0:0':'#aa3333'},referenceImage:ref,referenceName:'Stored reference.png'}),reference);
  const snapshot=()=>p.evaluate(()=>({state:JSON.parse(JSON.stringify(state)),undo:undoStack.length,version:explicitSortStateVersion}));
  const before=await snapshot(),field=(id,value)=>p.locator('#'+id).fill(value),hint=()=>p.locator('#traceHint').innerText();
  const choose=async(raw=png)=>{await p.locator('#imageFile').setInputFiles({name:'comparison.png',mimeType:'image/png',buffer:raw});await p.waitForFunction(()=>!document.querySelector('#traceInputs').disabled);assert(await p.locator('#trace').isVisible())};
  const click=async(x,y)=>{const el=p.locator('#imageArea img');await el.evaluate(e=>e.scrollIntoView({block:'center',inline:'center',behavior:'instant'}));const b=await el.boundingBox(),scale=Math.min(b.width/1000,b.height/500),w=1000*scale,h=500*scale;await p.mouse.click(Math.round(b.x+(b.width-w)/2+x*w),Math.round(b.y+(b.height-h)/2+y*h))};
  const describe=async(first=50,second=-50)=>{
   await p.locator('#traceType').selectOption('two-line');
   for(const [id,value] of Object.entries({traceTitle:'Estimated comparison',traceCategory:'Month',traceValue:'Actual',traceSecondSeries:'Plan',traceUnit:'USD',upper:String(first),lower:String(second)}))await field(id,value);
   for(const id of ['traceLinear','traceCategorical','traceSharedAxis'])await p.locator('#'+id).check();
   await click(.08,.1);await click(.92,.9);await click(.12,.25);await click(.12,.75);
  };
  const record=async(label,x,a,b)=>{await field('traceLabel',label);await click(x,.85);await click(x,a);await click(x,b)};
  const complete=async()=>{await record('Jan',.25,.25,.375);await record('Feb',.5,.5,.625);await record('Mar',.75,.75,.375)};
  const review=async()=>{await p.locator('#applyTrace').click();assert(await p.locator('#traceReview').isVisible(),await hint());assert(await p.locator('#confirmTrace').isDisabled());return p.evaluate(()=>structuredClone(traceReview))};
  const approve=()=>p.locator('#traceApprove').check();
  const unmodified=async()=>assert.deepEqual(await snapshot(),before);
  await choose();await describe();
  // Attempt an off-anchor or indistinguishable second point; never complete a row.
  await field('traceLabel','Jan');await click(.25,.85);
  await click(.30,.25);assert.match(await hint(),/two image pixels/);
  await click(.25,.25);await click(.25,.25);assert.match(await hint(),/too close vertically/);assert.equal(await p.evaluate(()=>traceSession.twoDraft.points.length),1);
  await click(.25,.375);await record('Feb',.5,.5,.625);
  await field('traceLabel','Ｊａｎ');await click(.75,.85);assert.match(await hint(),/unique explicit/);
  await record('Mar',.75,.75,.375);
  assert.equal(await p.locator('#traceLabels li').count(),3);
  // Undo final point, hold incomplete draft, then explicitly reselect it.
  await p.locator('#undoTracePoint').click();assert.equal(await p.evaluate(()=>traceSession.twoDraft.points.length),1);
  await p.locator('#applyTrace').click();assert(await p.locator('#traceReview').isHidden());assert.match(await hint(),/both visible series points/);
  await click(.75,.375);
  const first=await review();assert.equal(first.rows.length,3);assert.deepEqual(first.request.seriesHeaders,['Actual','Plan']);
  assert.equal(await p.locator('#traceReviewRows tr').count(),6);
  assert.match(await p.locator('#traceReviewHead').innerText(),/Category anchor/);
  assert.match(await p.locator('#traceReviewNotice').innerText(),/not a confidence interval/);
  const expected=[[50,25],[0,-25],[-50,25]];
  first.rows.forEach((row,i)=>row.slice(1).forEach((value,j)=>assert.ok(Math.abs(value-expected[i][j])<2.5,JSON.stringify(first.rows))));
  await unmodified();await approve();assert(await p.locator('#confirmTrace').isEnabled());
  await p.locator('#traceCancelReview').click();assert(await p.locator('#traceReview').isHidden());await unmodified();
  // Fresh review and resized image box revoke approval but preserve normalized points.
  await review();await approve();const count=await p.evaluate(()=>traceSession.twoCategories.length);
  await p.locator('#imageArea').evaluate(el=>el.style.width='90%');await p.waitForFunction(()=>document.querySelector('#traceReview').hidden);
  assert(await p.locator('#confirmTrace').isDisabled());assert.equal(await p.evaluate(()=>traceSession.twoCategories.length),count);await unmodified();
  await p.locator('#imageArea').evaluate(el=>el.style.removeProperty('width'));await p.waitForTimeout(100);await review();await approve();
  await field('traceSecondSeries','Forecast');assert(await p.locator('#traceReview').isHidden());assert.equal(await p.evaluate(()=>traceSession.twoCategories.length),0);await unmodified();
  await field('traceSecondSeries','Plan');await complete();await review();await approve();
  await p.locator('#traceApprove').evaluate(el=>el.checked=false);await p.locator('#confirmTrace').click();assert(await p.locator('#traceReview').isHidden());await unmodified();
  // Exact zero: calibrate first tick as zero and select the exact tick level.
  await choose();await describe(0,50);await complete();const zero=await review();assert.equal(zero.rows[0][1],0);
  await approve();await p.locator('#confirmTrace').click();const saved=await snapshot();
  assert.deepEqual(saved.state.rows,zero.rows);assert.deepEqual(saved.state.headers,['Month','Actual','Plan']);assert.equal(saved.state.type,'line');assert.equal(saved.undo,before.undo+1);
  assert.equal(saved.state.referenceImage,reference);assert.deepEqual(saved.state.sourceLinks,[]);assert.deepEqual(saved.state.pointColors,{});assert.match(saved.state.source,/approximate/);assert.equal(await p.evaluate(()=>traceSession),null);
  await p.evaluate(()=>undo());assert.deepEqual((await snapshot()).state,before.state);
  // Old review cannot survive a new file, mode or change of selected target.
  await choose();await describe();await complete();await review();await approve();await choose(changed);
  assert(await p.locator('#traceReview').isHidden());assert.equal(await p.locator('#traceType').inputValue(),'line');
  await describe();await complete();await review();await approve();await p.locator('#traceType').selectOption('line');
  assert(await p.locator('#traceReview').isHidden());assert.equal(await p.evaluate(()=>traceSession.marks.length),0);
  await p.locator('#traceType').selectOption('two-line');await describe();await complete();await review();await approve();
  await p.evaluate(()=>{location.hash='#data';showRoute();location.hash='#studio';showRoute()});
  assert.equal(await p.evaluate(()=>traceSession),null);assert(await p.locator('#traceReview').isHidden());assert.deepEqual((await snapshot()).state,before.state);
  await choose();await describe();await complete();await review();await approve();
  await p.locator('#imageArea img').evaluate(el=>el.src='data:image/png;base64,broken');await p.locator('#confirmTrace').click();assert(await p.locator('#traceReview').isHidden());assert.deepEqual((await snapshot()).state,before.state);
  // Actual selected-chart change also invalidates the complete old review.
  await choose();await describe();await complete();await review();await approve();
  await p.evaluate(()=>update({title:'Different current chart'}));assert.equal(await p.evaluate(()=>traceSession),null);assert(await p.locator('#traceReview').isHidden());assert.equal(await p.evaluate(()=>state.title),'Different current chart');await p.evaluate(()=>undo());
  assert.deepEqual((await snapshot()).state,before.state);assert.equal(downloads,0);
  results.push({width,rows:first.rows,exactZero:zero.rows[0][1],signed:true,reviewRows:6,undo:true,mapping:true,resize:true,staleImage:true,mode:true,target:true,overlapHeld:true,noDownload:true});
  await ctx.close();
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS mounted two-series screenshot trace 320/1440',JSON.stringify(results));
}finally{await browser?.close();if(server&&server.exitCode===null){const done=new Promise(r=>server.once('exit',r));server.kill();await done}}})().catch(e=>{console.error(e);process.exitCode=1});
