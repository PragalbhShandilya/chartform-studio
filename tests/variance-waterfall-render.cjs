'use strict';
// Pure adapter output passed to the existing real Chartform SVG renderer and
// native export fidelity classifier, without installing any slide or UI.
const assert=require('node:assert/strict'),path=require('node:path'),{spawn}=require('node:child_process'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright'),root=path.resolve(__dirname,'..');
(async()=>{let server,browser;try{
 server=spawn('python3',['-B','-c','import sys; from pathlib import Path; from scripts import serve; s=serve.PreviewServer(0,Path.cwd(),(sys.executable,"-c","raise SystemExit(1)"),{});print(s.server_port,flush=True);s.serve_forever()'],{cwd:root,stdio:['ignore','pipe','ignore']});const port=await new Promise((ok,fail)=>{let b='';server.stdout.on('data',s=>{b+=s;if(b.includes('\n'))ok(Number(b.trim()))});server.on('exit',fail)}),base='http://127.0.0.1:'+port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 const ctx=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[],requests=[];p.on('pageerror',e=>errors.push(String(e)));
 await ctx.route('**/*',r=>{const req=r.request(),u=new URL(req.url());if(u.origin===base&&u.pathname==='/api/status'&&req.method()==='GET')return r.fulfill({json:{ready:false}});if(u.origin!==base||u.pathname.startsWith('/api/')){requests.push(req.url());return r.abort()}return r.continue()});
 await p.goto(base+'/?qa=isolated#studio');await p.waitForFunction(()=>typeof ChartformVarianceBridge==='object'&&studioRecoveryReady&&!datasetRestoring);
 await p.addScriptTag({path:path.join(root,'variance-waterfall.js')});
 const result=await p.evaluate(async()=>{
  const W=ChartformVarianceWaterfall,owner=()=>true;
  const before=JSON.stringify({state,deck:serializeSlideDeck(),undo:undoStack,redo:redoStack,storage:workspaceStorage().getItem('chartform-project')});
  const mk=rows=>({chartId:'chart:waterfall',revision:1,type:'bar',scope:'shared',complete:true,rowCount:rows.length,visible:true,static:true,singleAxis:true,filtered:false,visualOrder:'stored',headers:['Region','Previous','Current'],rows,source:{label:'Private synthetic',note:'Private synthetic note',reference:''}});
  const spec={from:{header:'Previous',measure:'Revenue',unit:'USD',scale:1,period:'FY2026'},to:{header:'Current',measure:'Revenue',unit:'USD',scale:1,period:'FY2027'},partition:{categoryHeader:'Region',wholeLabel:'All regions',additive:true,mutuallyExclusive:true,exhaustive:true},confirmed:true},i={title:'Revenue change',confirmed:true};
  const results=[];
  for(const rows of [[['North',100,130],['South',50,20],['East',0,30],['West',-10,-40],['Flat',0,0]],[['A',1,2],['B',-1,-3]],[['A',.5,1.25],['B',-.5,-.25]],[['A',0,0],['B',0,0]]]){
   const s=mk(rows),r=W.review(s,spec,i,owner),d=await W.confirm(s,spec,i,r,{approved:true,current:owner});if(d.status!=='confirmed-chart-draft')throw Error(JSON.stringify(d));
   const {kind,status,canApply,chartType,...fields}=structuredClone(d),project={...structuredClone(initial),...fields,type:chartType,projectName:'Synthetic detached'};
   const xml=svg(-1,project),doc=new DOMParser().parseFromString(xml,'image/svg+xml');
   const mark=selector=>[...doc.querySelectorAll(selector)].map(e=>e.querySelector('title')?.textContent||e.getAttribute('aria-label')||e.textContent);
   const opening=mark('[data-waterfall-opening]'),closing=mark('[data-waterfall-total]'),changes=mark('[data-chart-row]');
   const fidelity=ChartformDeckExport.exportReview([{name:'Detached',project}]);
   const balances=waterfallBalances(project.rows,Number(project.waterfallOpening));
   const geometry=selector=>[...doc.querySelectorAll(selector)].map(el=>['x','y','width','height'].map(k=>Number(el.getAttribute(k))));
   results.push({opening,closing,changes,geometry:[...geometry('[data-waterfall-opening]'),...geometry('[data-chart-row]'),...geometry('[data-waterfall-total]')],balances:balances.map(x=>[x.from,x.to,x.to-x.from]),fidelity,proof:(await W.verifyRetained(project,owner)).status,hasParseError:!!doc.querySelector('parsererror')});
  }
  const after=JSON.stringify({state,deck:serializeSlideDeck(),undo:undoStack,redo:redoStack,storage:workspaceStorage().getItem('chartform-project')});
  return {results,unchanged:before===after}
 });
 assert(result.unchanged);assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 for(const [j,r] of result.results.entries()){
  assert.equal(r.hasParseError,false);assert.equal(r.proof,'retained-consistent');assert.equal(r.opening.length,1);assert.equal(r.closing.length,1);assert.equal(r.changes.length,j===0?5:2);assert.equal(r.fidelity.nativeCharts,0);assert.equal(r.fidelity.drawingVisuals,1);assert.match(JSON.stringify(r.fidelity),/drawing, not chart data/);
 }
 assert.match(result.results[0].opening[0],/Opening balance.*140/);assert.match(result.results[0].closing[0],/Closing total.*140/);
 const g=result.results[0].geometry;assert(g.every(v=>v.every(Number.isFinite)&&v[2]>0&&v[3]>0));assert(Math.abs(g[0][3]-g.at(-1)[3])<1e-8);assert(Math.abs(g[1][3]/g[0][3]-30/140)<1e-8);assert(Math.abs(g[1][3]-g[2][3])<1e-8);assert.equal(g[5][3],2);
 assert.deepEqual(result.results[0].balances,[[140,170,30],[170,140,-30],[140,170,30],[170,140,-30],[140,140,0]]);
 assert.match(result.results[0].changes[1],/South.*change.*-30.*running total.*140/);
 assert.deepEqual(result.results[2].balances,[[0,.75,.75],[.75,1,.25]]);
 assert.match(result.results[3].opening[0],/Opening balance.*0/);assert.match(result.results[3].closing[0],/Closing total.*0/);
 console.log('PASS real detached Chartform renderer 4 charts, exact opening/closing/step geometry and drawing-only PowerPoint classification; no project write, no external requests');
 }finally{await browser?.close();if(server&&server.exitCode===null){const closed=new Promise(r=>server.once('exit',r));server.kill();await closed}}})().catch(e=>{console.error(e);process.exitCode=1});
