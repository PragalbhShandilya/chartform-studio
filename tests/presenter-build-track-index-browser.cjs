const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path'),crypto=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root=path.resolve(__dirname,'..'), fixture=process.env.CHARTFORM_YC_SYNTHETIC_PROJECT;
(async()=>{let browser,server;const digest=crypto.createHash('sha256').update(await fs.readFile(fixture)).digest('hex');try{
 server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost'),p=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!p.startsWith(root+'/'))throw Error('Path');res.setHeader('Content-Type',p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':'text/html');res.end(await fs.readFile(p))}catch{res.statusCode=404;res.end()}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'}),external=[],errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==base||u.pathname.startsWith('/api/')){external.push(u.href);return r.abort()}return r.continue()});await page.goto(base+'/?qa=isolated#studio');await page.waitForFunction(()=>typeof openDeckProject==='function'&&typeof state==='object');await page.locator('#projectFile').setInputFiles(fixture);await page.waitForFunction(()=>ChartformDeck.getSlideCount()===12&&activeSlide===0);
 const result=await page.evaluate(async()=>{
  const before=JSON.stringify(serializeDeckProject()),fastRender=renderSlideSvg;
  const replacement=(text,from,to)=>{if(!text.includes(from))throw Error('Missing exact replacement '+from);return text.replace(from,to)};
  // Reconstruct only the original Stage29 callsites. The unchanged markup
  // fallback uses its original linear first-match search when no map exists.
  let render=fastRender.toString();
  render=replacement(render,'animating?indexChartBuildPlanForRender(preparedBuildPlan||stateSnapshot._globalBuildPlan||chartBuildPlan(stateSnapshot)):null','animating?(preparedBuildPlan||stateSnapshot._globalBuildPlan||chartBuildPlan(stateSnapshot)):null');
  render=replacement(render,"buildPlan:stateSnapshot.motion==='build'?indexChartBuildPlanForRender(extrasPlan||preparedBuildPlan||chartBuildPlan(stateSnapshot)):(extrasPlan||preparedBuildPlan||chartBuildPlan(stateSnapshot)),",'buildPlan:extrasPlan||preparedBuildPlan||chartBuildPlan(stateSnapshot),');
  const oldRender=Function('return ('+render+')')();
  const select=fast=>{renderSlideSvg=fast?fastRender:oldRender};
  const actual=slideDeck[10].project;
  const synth=(n,m)=>({...structuredClone(initial),title:'Synthetic '+n+' × '+m,type:'bar',motion:'build',motionTrigger:'automatic',motionDuration:'0.5',motionSequence:'cascade',dataLabels:true,headers:['Category',...Array.from({length:m},(_,i)=>'Series '+i)],rows:Array.from({length:n},(_,i)=>['Row '+i,...Array.from({length:m},(_,j)=>(i+j)%17===0?null:(i*37+j*11)%200-80)]),motionElements:{'bar:1:0':{enabled:true,effect:'path',points:[[0,0],[20,5],[0,0]],straight:true},'bar:1:1':{enabled:false}},motionElementOrder:['bar:1:0','bar:1:1']});
  const fixtures=[['v5 slide 11',actual],['12×3',synth(12,3)],['200×8',synth(200,8)],['500×8',synth(500,8)]];
  const stats=a=>{const z=a.slice().sort((x,y)=>x-y);return {median:+((z[Math.floor((z.length-1)/2)]+z[Math.ceil((z.length-1)/2)])/2).toFixed(2),p95:+z[Math.ceil(z.length*.95)-1].toFixed(2),n:z.length}};
  const time=fn=>{const t=performance.now();fn();return performance.now()-t};
  const results=[];
  startDeckShow(10);
  for(const [name,p] of fixtures){
   // Render-specific exact equality: animation, static output, partial reveal,
   // reduced-motion emulation (static path), markers and sampled custom paths.
   let markupBytes=0;
   for(const [animated,progress] of [[true,null],[false,null],[false,0],[false,.35],[false,1]]){select(false);const a=svg(-1,p,animated,progress,false);select(true);const b=svg(-1,p,animated,progress,false);if(a!==b)throw Error('SVG parity '+name+' '+animated+' '+progress);if(animated)markupBytes=new TextEncoder().encode(a).length}
   for(let i=0;i<3;i++){select(false);svg(-1,p,true,null,false);select(true);svg(-1,p,true,null,false)}
   const renderTimes=[[],[]];for(let i=0;i<20;i++)for(const fast of (i%2?[true,false]:[false,true])){select(fast);renderTimes[Number(fast)].push(time(()=>svg(-1,p,true,null,false)))}
   // Actual presenter navigation path. The dialog remains open and current
   // project is in a temporary scoped reference; same source object each run.
   showOrder=[0];showScopedProjects=new Map([[0,p]]);showing=0;
   const dom=()=>{drawSlide(0);deckStage.firstElementChild.getBoundingClientRect()};
   for(let i=0;i<2;i++){select(false);dom();select(true);dom()}
   const domTimes=[[],[]];for(let i=0;i<10;i++)for(const fast of (i%2?[true,false]:[false,true])){select(fast);domTimes[Number(fast)].push(time(dom))}
   results.push({name,tracks:chartBuildPlan(p).tracks.length,marks:deckStage.querySelectorAll('[data-build-key]').length,nodes:deckStage.querySelectorAll('*').length,markupBytes,render:{baseline:stats(renderTimes[0]),indexed:stats(renderTimes[1])},drawAndLayout:{baseline:stats(domTimes[0]),indexed:stats(domTimes[1])}});
   deckStage.replaceChildren();
  }
  // Compare actual click build step state and comparison readout/marker
  // in the presenter (not just strings returned by the SVG renderer).
  const interactive={...synth(12,3),motionTrigger:'click',markers:[{index:2,note:'Synthetic marker',fontSize:17,color:'#AE642F'}],readout:{...initial.readout,enabled:true,mode:'none',category:'Row 2'}};
  showOrder=[0];showScopedProjects=new Map([[0,interactive]]);
  const steps=fast=>{select(fast);drawSlide(0);const outputs=[{step:showStep,svg:deckStage.innerHTML}];for(let i=0;i<3;i++){stepShow(1);outputs.push({step:showStep,svg:deckStage.innerHTML})}stepShow(-1);outputs.push({step:showStep,svg:deckStage.innerHTML});return outputs};
  const a=steps(false),b=steps(true);if(JSON.stringify(a)!==JSON.stringify(b)||a[3].step!==3||b[4].step!==2||!b[0].svg.includes('Synthetic marker')||!b[0].svg.includes('data-value-readout'))throw Error('Click step/marker/readout parity failed');
  deckDialog.close();select(true);return {results,exactProject:JSON.stringify(serializeDeckProject())===before,stepParity:true};
 });
 assert.equal(result.exactProject,true);assert.equal(result.stepParity,true);
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.evaluate(()=>{startDeckShow(10);if(deckStage.getAnimations({subtree:true}).length!==0)throw Error('Reduced motion animated unexpectedly');if(!deckStage.textContent.includes('Review point'))throw Error('Marker lost in reduced motion');deckDialog.close()});
 assert.deepEqual(external,[]);assert.deepEqual(errors,[]);assert.equal(crypto.createHash('sha256').update(await fs.readFile(fixture)).digest('hex'),digest);console.log(JSON.stringify(result,null,2));
 }finally{await browser?.close();server?.closeAllConnections();await new Promise(r=>server?.close(r))}})().catch(e=>{console.error(e);process.exitCode=1});
