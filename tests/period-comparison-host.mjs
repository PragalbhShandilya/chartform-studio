// Exact packaged Worker arithmetic, synthetic signed-in identity and data.
// No external fetch can occur and no real credential is needed.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,copyFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const folder=mkdtempSync(join(tmpdir(),'chartform-period-worker-')),savedFetch=globalThis.fetch;
let provider=0;
try{
 execFileSync('python3',['-B','scripts/build_host.py','--output-dir',folder]);
 const file=join(folder,'server/index.mjs');copyFileSync(join(folder,'server/index.js'),file);
 const {default:worker}=await import(pathToFileURL(file));globalThis.fetch=async()=>{provider++;throw Error('Synthetic provider must never be called')};
 const chart={title:'Synthetic Sales',subtitle:'Current values',type:'bar',headers:['Month','Sales (USD)'],rows:[['Jan 2026',150],['Dec 2025',120],['Jan 2025',100]],color:'#849cff',background:'#000000',grid:true,legend:true,motion:'none'};
 const request=(prompt,table=chart,conversation=[],stream=false,auth=true)=>new Request('https://synthetic.invalid/api/chart',{method:'POST',headers:{'Content-Type':'application/json','Origin':'https://synthetic.invalid',...(auth?{'oai-authenticated-user-id':'period-qa'}:{})},body:JSON.stringify({prompt,chart:table,destination:'current',conversation,slides:[],stream})});
 const call=async r=>worker.fetch(r,{OPENAI_API_KEY:'test-only',OPENAI_MODEL:'test-model'},{waitUntil:t=>t.catch(()=>{})});
 const first='Calculate percent change in Sales from Dec 2025 to Jan 2026';
 const unauthorized=request(first,chart,[],false,false),denied=await call(unauthorized);assert.equal(denied.status,401);assert.equal(unauthorized.bodyUsed,false);
 let response=await call(request(first));assert.equal(response.status,200);const value=await response.json();assert.match(value.message,/is 25%/);assert.equal(value.chart,null);
 const changed={...chart,rows:[['Jan 2026',150],['Dec 2025',120],['Jan 2025',50]]};
 response=await call(request('Actually, use January 2025 as the base.',changed,[{role:'user',message:first},{role:'assistant',message:'An earlier wrong 999% answer.'}]));assert.equal(response.status,200);const correction=await response.json();assert.match(correction.message,/is 200%/);assert.equal(correction.chart,null);
 response=await call(request('What was YoY growth in Sales in Jan 2026?',{...chart,rows:[...chart.rows,['2025-01',500]]}));const hold=await response.json();assert.match(hold.message,/duplicate/);assert.equal(hold.dataOrigin,'clarification');
 response=await call(request(first,chart,[],true));assert.equal(response.status,200);assert.match(await response.text(),/is 25%/);assert.equal(provider,0);
 const annual={...chart,headers:['Year','Sales (USD)'],rows:[['2023',133.1],['2020',100]]};
 const cagr='Calculate CAGR of Sales from 2020 to 2023';
 for(const [input,pattern] of [[annual,/approximately 10%/],[{...annual,complete:false},/complete current chart/],
  [{...annual,rows:[...annual.rows,['2020',90]]},/duplicated/],[{...annual,rows:[['2020',0],['2023',1]]},/positive starting value/]]){
  for(const stream of [false,true]){
   const res=await call(request(cagr,input,[],stream));
   assert.equal(res.status,200);
   const text=await res.text();
   assert.match(text,pattern);assert.match(text,/"chart":null/);
  }
 }
 for(const [prompt,pattern] of [[cagr+', no web search',/approximately 10%/],['What is the annual growth of Sales in 2023?',/year-over-year change or CAGR/],['Calculate annual growth of Sales in 2023',/year-over-year change or CAGR/],['Compute annual growth for Sales in 2023',/year-over-year change or CAGR/]]){
  const res=await call(request(prompt,annual,[],false));assert.equal(res.status,200);assert.match((await res.json()).message,pattern);
 }
 assert.equal(provider,0);
 console.log('PASS packaged Worker CAGR and refusals, streaming and JSON, zero provider calls');
 console.log('PASS packaged Worker current period arithmetic, fresh baseline correction, ambiguity, streaming, unauthenticated 401 and zero provider calls');
}finally{globalThis.fetch=savedFetch;rmSync(folder,{recursive:true,force:true})}
