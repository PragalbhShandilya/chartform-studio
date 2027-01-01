// Hidden browser regression against the actual Chartform browser request path.
// All data and the /api/chart server are synthetic and loopback-only.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url))),profile=await fs.mkdtemp(path.join(os.tmpdir(),'chartform-gate-profile-'));
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'};
const sent=[];
const server=http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://127.0.0.1');
  if(url.pathname==='/api/chart'){
   const chunks=[];for await(const part of req)chunks.push(part);sent.push(Buffer.concat(chunks).toString());
   res.setHeader('Content-Type','application/json');res.end(JSON.stringify({message:'Synthetic acknowledgement',chart:null,dataOrigin:'conversation'}));return;
  }
  const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));
  if(!file.startsWith(root+path.sep))throw Error('Invalid path');
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(await fs.readFile(file));
 }catch{res.statusCode=404;res.end('Not found');}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const chrome=spawn(process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-extensions','--window-size=1440,900','about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function poll(fn,label){for(let n=0;n<150;n++){try{const value=await fn();if(value)return value}catch{}await sleep(100)}throw Error('Timed out: '+label)}
let ws,errors=[];
try{
 const port=(await poll(()=>fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8'),'Chrome')).split('\n')[0];
 const page=(await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json())).find(t=>t.type==='page');
 ws=new WebSocket(page.webSocketDebuggerUrl);let next=0;const pending=new Map();await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
 ws.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text)};
 const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++next;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
 const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
 await call('Runtime.enable');await call('Page.enable');await call('Page.navigate',{url:base+'/#ai'});
 await poll(()=>evaluate('typeof ChartformContextPreview!=="undefined" && typeof requestChartResult==="function"'),'Chartform ready');
 const payload={prompt:'SYNTHETIC_PROMPT_PRIVATE',destination:'current',outputMode:'chart',chart:{title:'SECRET_ACTIVE_TITLE',headers:['Category','SECRET_HEADER'],rows:[['SECRET_ACTIVE_VALUE',77331]]},slides:[{active:false,rows:[['SECRET_SIBLING',98765]],title:'SECRET_SIBLING_TITLE'}],conversation:[{role:'user',message:'SECRET_HISTORY'}],conversationSummary:[{role:'assistant',message:'SECRET_OLDER'}],datasets:[{id:'dataset-0',name:'Synthetic Forecast.xlsx · North',columns:['SECRET_HEADER'],rows:[['SECRET_CELL']],rowCount:1,complete:true}]};
 const start=async value=>evaluate(`(()=>{window.testResult=null;window.testRequest=new AbortController();requestChartResult(${JSON.stringify(value)},window.testRequest.signal,()=>{}).then(result=>window.testResult=result.message,error=>window.testResult=error.message);return true})()`);
 const modal=()=>evaluate('Boolean(document.querySelector("dialog.cfScopeReview[open]"))');
 const waitModal=()=>poll(modal,'context review dialog');
 const click=async label=>{const point=await evaluate(`(()=>{const b=Array.from(document.querySelectorAll('dialog.cfScopeReview[open] button')).find(button=>button.textContent===${JSON.stringify(label)});b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x:point.x,y:point.y,button:'left',clickCount:1});};
 const result=()=>poll(()=>evaluate('window.testResult'),'request settled');
 const reviewText=()=>evaluate('document.querySelector("dialog.cfScopeReview[open]").textContent');
 const escape=async()=>{for(const type of ['keyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});};
 await start(payload);await waitModal();assert.equal(sent.length,0);
 assert.equal(await evaluate('document.activeElement.textContent'),'Cancel');
 assert.match(await reviewText(),/Synthetic Forecast.xlsx · North/);assert.match(await reviewText(),/Previous chat/);assert.doesNotMatch(await reviewText(),/SECRET_|SYNTHETIC_PROMPT_PRIVATE|77331|98765/);
 await escape();assert.match(await result(),/cancelled/);assert.equal(sent.length,0);assert.equal(await modal(),false);
 await start(payload);await waitModal();await click('Send to AI');assert.equal(await result(),'Synthetic acknowledgement');assert.equal(sent[0],JSON.stringify({...payload,stream:true}));
 await start(payload);await waitModal();await click('Exclude existing slides & previous chat');await waitModal();assert.equal(sent.length,1);assert.doesNotMatch(await reviewText(),/Previous chat ·|sibling slide/);
 await click('Send to AI');assert.equal(await result(),'Synthetic acknowledgement');
 const narrowed=JSON.parse(sent[1]);assert.deepEqual(narrowed.chart,payload.chart);assert.deepEqual(narrowed.datasets,payload.datasets);assert.deepEqual(narrowed.slides,[]);assert.deepEqual(narrowed.conversation,[]);assert.equal(narrowed.conversationSummary,undefined);assert.doesNotMatch(sent[1],/SECRET_SIBLING|SECRET_HISTORY|SECRET_OLDER/);
 await start(payload);await waitModal();await evaluate('window.testRequest.abort()');assert.match(await result(),/abort/i);assert.equal(sent.length,2);assert.equal(await modal(),false);
 // Message-only dispatch does not show a confirmation modal.
 await start({prompt:'Hello',destination:'new',chart:null,slides:[],conversation:[]});assert.equal(await result(),'Synthetic acknowledgement');assert.equal(sent.length,3);assert.equal(await modal(),false);
 // Actual modal remains within the small viewport with scrollable content,
 // accessible controls and no leak into its rendered text.
 await call('Page.navigate',{url:base+'/#studio'});await poll(()=>evaluate('typeof ChartformContextPreview!=="undefined"&&document.querySelector("#studioView")&&!document.querySelector("#studioView").hidden'),'Studio');
 await call('Emulation.setDeviceMetricsOverride',{width:320,height:640,deviceScaleFactor:1,mobile:true});
 await start(payload);await waitModal();const bounds=await evaluate(`(()=>{const d=document.querySelector('dialog.cfScopeReview'),r=d.getBoundingClientRect();return {x:r.left,y:r.top,right:r.right,bottom:r.bottom,w:innerWidth,h:innerHeight,sw:d.scrollWidth,cw:d.clientWidth}})()`);assert.ok(bounds.x>=-1&&bounds.y>=-1&&bounds.right<=bounds.w+1&&bounds.bottom<=bounds.h+1&&bounds.sw<=bounds.cw+1,JSON.stringify(bounds));
 await click('Cancel');assert.match(await result(),/cancelled/);assert.equal(sent.length,3);assert.deepEqual(errors,[]);
 console.log('PASS: actual Chartform native modal on AI and Studio, cancel before send, exact frozen bytes, explicit narrower re-review, abort, message-only, 320px reflow, no secret in UI, loopback-only mock API.');
}finally{ws?.close();chrome.kill();await sleep(350);server.close();await fs.rm(profile,{recursive:true,force:true})}
