// Actual isolated Studio browser: compare current source with the previous
// unconditional inspector rebuild, using only synthetic chart data.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
(async()=>{let server,browser;try{
 const current=await fs.readFile(path.join(root,'app.js'),'utf8');
 let baseline=current.replace('let renderedMotionTracks=null;\n','').replace(/const list=\$\('elementMotionList'\);\n if\(!building\)\{if\(list\.childElementCount\)list\.replaceChildren\(\);renderedMotionTracks=null;return;\}[\s\S]*?renderedMotionTracks=plan\.tracks;list\.replaceChildren\(\);/,"const list=$('elementMotionList');list.replaceChildren();\n if(!building)return;");
 baseline=baseline.replace(/effect\.value=track\.effect;effect\.onchange=\(\)=>\{[\s\S]*?\n  \};/,"effect.value=track.effect;effect.onchange=()=>effect.value==='path'?editMotionPath(track):update({motionElements:{...state.motionElements,[track.key]:{...state.motionElements?.[track.key],effect:effect.value}}});");
 assert.notEqual(current,baseline);
 server=http.createServer(async(q,s)=>{try{const p=new URL(q.url,'http://localhost').pathname,f=path.resolve(root,'.'+(p==='/'?'/index.html':p));if(!f.startsWith(root+'/'))throw Error('Path');s.setHeader('Content-Type',p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':'text/html');s.end(await fs.readFile(f))}catch{s.statusCode=404;s.end()}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 const outcomes=[],blocked=[],errors=[];
 for(const [n,k] of [[12,3],[500,8]])for(const changed of [false,true,false,true]){
  const ctx=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  try{const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==url||u.pathname.startsWith('/api/')){blocked.push(u.href);return route.abort()}return u.pathname==='/app.js'?route.fulfill({contentType:'application/javascript',body:changed?current:baseline}):route.continue()});await p.goto(url+'/#studio');await p.waitForFunction(()=>typeof update==='function');
  const result=await p.evaluate(async([n,k])=>{
   openDeckProject({...structuredClone(initial),title:'Synthetic',type:'bar',motion:'build',headers:['Category',...Array.from({length:k},(_,i)=>'Series '+i)],rows:Array.from({length:n},(_,i)=>['Row '+i,...Array.from({length:k},(_,j)=>(i+j)%17===0?null:(i*37+j*11)%200-80)])});
   if(document.querySelector('#studioView').classList.contains('inspector-collapsed'))document.querySelector('#toggleInspector').click();
   selectStudioSection('animationPanel');
   const list=document.querySelector('#elementMotionList'),snap=async()=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify({chart:document.querySelector('#chart').innerHTML,list:list.innerHTML,controls:[...list.querySelectorAll('input,select,button')].map(x=>[x.checked??null,x.value,x.disabled,x.getAttribute('aria-label')]),estimate:document.querySelector('#elementMotionEstimate').textContent,plan:chartBuildPlan(state,true),saved:JSON.stringify(state),animated:svg(-1,state,true)}))))).map(x=>x.toString(16).padStart(2,'0')).join(''),stats=[];
   for(let i=0;i<3;i++){update({title:'Warm '+i});await new Promise(r=>requestAnimationFrame(r))}
   const first=list.firstElementChild,focus=first.querySelector('input');focus.focus();const focusSupported=document.activeElement===focus,times=[];
   for(let i=0;i<8;i++){const t=performance.now();update({title:'Edit '+i,color:i%2?'#225588':'#335577'});times.push(performance.now()-t);await new Promise(r=>requestAnimationFrame(r))}
   const retained=first===list.firstElementChild,focusRetained=document.activeElement===focus,count=list.children.length;stats.push(await snap());
   const oldInput=list.querySelector('input');const headers=state.headers.slice();headers[1]='Renamed series';update({headers});const invalidated=oldInput!==list.querySelector('input')&&!oldInput.isConnected;stats.push(await snap());
   const newInput=list.querySelector('input'),rows=state.rows.map(r=>r.slice());rows[1][1]+=1;update({rows});const sameTrackAfterValue=newInput===list.querySelector('input');list.querySelector('input').click();stats.push(await snap());
   list.querySelector('select').value='fade';list.querySelector('select').dispatchEvent(new Event('change'));stats.push(await snap());list.querySelector('button[aria-label$="later"]').click();stats.push(await snap());undo();stats.push(await snap());
   const previous=JSON.stringify(state),pathSelect=list.querySelector('select'),pathEffect=pathSelect.value;
   const startPath=()=>{const field=list.querySelector('select');field.value='path';field.dispatchEvent(new Event('change'));return document.querySelector('.path-editor[open]')};
   const closePath=startPath();closePath.querySelector('header button').click();await new Promise(r=>setTimeout(r,30));
   const cancelOk=JSON.stringify(state)===previous&&list.querySelector('select').value===pathEffect&&!document.querySelector('.path-editor'),cancelRetained=pathSelect===list.querySelector('select');stats.push(await snap());
   const applyPath=startPath();applyPath.querySelector('footer button.primary').click();await new Promise(r=>setTimeout(r,30));
   const appliedPath=list.querySelector('select').value==='path'&&chartBuildPlan(state,true).tracks[0].effect==='path'&&!document.querySelector('.path-editor');stats.push(await snap());
   update({motion:'none'});const cleared=list.children.length===0;update({motion:'build'});stats.push(await snap());
   return {times,count,retained,focusSupported,focusRetained,invalidated,sameTrackAfterValue,cleared,cancelOk,cancelRetained,appliedPath,stats};
  },[n,k]);
  const escapeBefore=await p.evaluate(()=>{const field=[...document.querySelectorAll('#elementMotionList select')].find(x=>x.value!=='path'),value=field.value;window.escapeField=field;field.value='path';field.dispatchEvent(new Event('change'));return {before:JSON.stringify(state),value,label:field.getAttribute('aria-label')}});
  await p.waitForSelector('.path-editor[open]');await p.keyboard.press('Escape');await p.waitForFunction(()=>!document.querySelector('.path-editor'));
  const escaped=await p.evaluate(x=>{const field=[...document.querySelectorAll('#elementMotionList select')].find(s=>s.getAttribute('aria-label')===x.label);return {matches:JSON.stringify(state)===x.before&&field?.value===x.value,retained:field===window.escapeField}},escapeBefore);assert.equal(escaped.matches,true);assert.equal(escaped.retained,changed);
  const sorted=result.times.slice().sort((a,b)=>a-b),{stats,times,...other}=result;outcomes.push({n,k,changed,median:(sorted[3]+sorted[4])/2,...other,hashes:stats});
  }finally{await ctx.close()}
 }
 for(const n of [12,500]){const group=outcomes.filter(x=>x.n===n);for(const x of group){assert.deepEqual(x.hashes,group[0].hashes);assert.ok(x.cleared&&x.invalidated&&x.focusSupported&&x.cancelOk&&x.appliedPath);assert.equal(x.cancelRetained,x.changed);assert.equal(x.retained,x.changed);assert.equal(x.focusRetained,x.changed);assert.equal(x.sameTrackAfterValue,x.changed)}}
 assert.deepEqual(blocked,[]);assert.deepEqual(errors,[]);
 console.log(JSON.stringify(outcomes.map(({hashes,...x})=>x)));console.log('PASS actual SVG, saved state, animated SVG, control DOM/options/order/labels, focus, fresh series binding, track actions, Undo, mode toggle; no network.');
}finally{await browser?.close();server?.closeAllConnections();server?.close()}})().catch(e=>{console.error(e);process.exitCode=1});
