// Run the actual Worker behind a synthetic platform identity. No SDK,
// environment credentials, browser session or provider calls are required.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,copyFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import http from 'node:http';
const tmp=mkdtempSync(join(tmpdir(),'chartform-evidence-'));
const origin='https://synthetic.invalid',path='/api/native-meeting-draft';
const baseEnv={OPENAI_API_KEY:'synthetic',OPENAI_MODEL:'offline'};
const env={...baseEnv,NATIVE_MEETING_DRAFT_MODE:'enabled'};
const headers={'content-type':'application/json',origin,'oai-authenticated-user-id':'fixture'};
const context={seriesLabel:'Revenue',targets:[{targetId:'t0',label:'February'}],notes:[{index:0,text:'Set February to 21.'}]};
const body=JSON.stringify({nativeMeetingInterpret:true,context});
const candidate={noteIndex:0,disposition:'candidate',targetId:'t0',categorySpan:{start:4,end:12},valueSpan:{start:16,end:18},previousSpan:null,reason:null};
const result={dispositions:[candidate]};
const complete=evidence=>({status:'completed',output:[{type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text:JSON.stringify(evidence)}]}]});
let stub=()=>complete(result),calls=[],worker;
const original=globalThis.fetch;
try{
 execFileSync('python3',['-B','scripts/build_host.py','--output-dir',tmp]);
 const entry=join(tmp,'server/index.mjs');copyFileSync(join(tmp,'server/index.js'),entry);
 worker=(await import(pathToFileURL(entry))).default;
}finally{rmSync(tmp,{recursive:true,force:true})}
globalThis.fetch=async(url,opts)=>{
 assert.equal(url,'https://api.openai.com/v1/responses');
 assert.equal(opts.redirect,'error');
 const req=JSON.parse(opts.body);calls.push(req);
 const output=stub(req,opts);
 return output instanceof Response?output:Response.json(output);
};
async function run(){
 const send=(content=body,over={},options={},config=env)=>worker.fetch(new Request(origin+path,
  {method:'POST',headers:{...headers,...over},body:content,...options}),config);
 const status=async(want,...args)=>assert.equal((await send(...args)).status,want);
 for(const identity of ['','a,b','test user'])await status(401,body,{'oai-authenticated-user-id':identity});
 for(const o of ['','null','https://other.invalid'])await status(403,body,{origin:o});
 await status(403,body,{'content-type':'text/plain'});
 await status(413,'ê'.repeat(17000));
 await status(413,body,{'content-length':'32769'});
 await status(400,new Uint8Array([255,255]));
 await status(503,body,{}, {},{NATIVE_MEETING_DRAFT_MODE:'enabled'});
 for(const bad of [
  {...context,slideNumber:1},{...context,sourceSha256:'x'},{...context,targets:[{...context.targets[0],before:5}]},
  {...context,notes:[{index:0,text:'a'.repeat(401)}]},{...context,targets:[{label:'Z',targetId:'t1'}]},
  {...context,targets:[...context.targets,{targetId:'t1',label:'FEBRUARY'}]}
 ])await status(400,JSON.stringify({nativeMeetingInterpret:true,context:bad}));
 await status(400,body.replace('{','{"stream":true,'));
 await status(400,body.replace('{','{"nativeMeetingInterpret":true,'));
 assert.equal(calls.length,0);
 // No capability advertisement or provider request until expressly enabled.
 const readiness=(config,identity='fixture')=>worker.fetch(new Request(origin+'/api/status',{headers:{'oai-authenticated-user-id':identity}}),config);
 async function checkReadiness(config,identity,shown,ready=true){
  const r=await readiness(config,identity);assert.equal(r.status,200);
  assert.deepEqual(await r.json(),{ready,transcriptionReady:ready});
  assert.equal(r.headers.get('X-Chartform-Native-Draft'),shown?'1':null);
 }
 for(const mode of [undefined,'','off','unknown','ENABLED',' enabled ']){
  const config={...baseEnv,NATIVE_MEETING_DRAFT_MODE:mode};
  await checkReadiness(config,'fixture',false);
  await status(403,body,{}, {},config);
 }
 const ownerTest={...baseEnv,NATIVE_MEETING_DRAFT_MODE:'owner-test',NATIVE_MEETING_DRAFT_TEST_USER_ID:'owner-fixture'};
 const ownerHeader={'oai-authenticated-user-id':'owner-fixture'};
 for(const id of [undefined,'','owner-fixture,other','owner fixture',' owner-fixture','other']){
  const config={...ownerTest,NATIVE_MEETING_DRAFT_TEST_USER_ID:id};
  await checkReadiness(config,'owner-fixture',false);
  await status(403,body,ownerHeader,{},config);
 }
 for(const id of ['','owner-fixture,other','owner fixture']){
  assert.equal((await readiness(ownerTest,id)).status,401);
  await status(401,body,{'oai-authenticated-user-id':id},{},ownerTest);
 }
 await checkReadiness(ownerTest,'owner-fixture',true);
 await checkReadiness(ownerTest,'nonowner-fixture',false);
 await checkReadiness({...ownerTest,OPENAI_API_KEY:undefined},'owner-fixture',false,false);
 // Neither a display identity nor a body claim can authorize a nonowner.
 for(let i=0;i<21;i++)await status(403,JSON.stringify({nativeMeetingInterpret:true,owner:'owner-fixture',context}),
  {'oai-authenticated-user-id':'nonowner-fixture','oai-authenticated-user-email':'owner-fixture@example.invalid'},{},ownerTest);
 // Rejected drafts did not exhaust the existing chart allowance.
 const ordinary=await worker.fetch(new Request(origin+'/api/chart',{method:'POST',headers:{...headers,'oai-authenticated-user-id':'nonowner-fixture'},body}),ownerTest);
 assert.equal(ordinary.status,400);
 await status(403,body,{...ownerHeader,origin:'https://other.invalid'},{},ownerTest);
 await status(403,body,{...ownerHeader,'content-type':'text/plain'},{},ownerTest);
 assert.equal(calls.length,0);
 const ownerRes=await send(body,ownerHeader,{},ownerTest);assert.equal(ownerRes.status,200);assert.deepEqual(await ownerRes.json(),result);
 assert.equal(calls.length,1);
 // Enabled mode is restricted to authenticated visitors; status without key stays ordinary not-ready.
 await checkReadiness(env,'fixture',true);
 await checkReadiness({...env,OPENAI_API_KEY:undefined},'fixture',false,false);
 console.log('PASS native meeting capability: default off; readiness + POST owner-test exact identity, malformed/other/body claims refused; denied drafts do not consume ordinary allowance');
 const res=await send();assert.equal(res.status,200);assert.deepEqual(await res.json(),result);
 assert.equal(res.headers.get('cache-control'),'no-store');
 const req=calls.at(-1);
 assert.deepEqual(Object.keys(req).sort(),['input','instructions','max_output_tokens','model','store','text']);
 assert.equal(req.store,false);assert.equal(req.model,'offline');assert.equal(req.text.format.strict,true);
 assert.deepEqual(JSON.parse(req.input),context);
 // Native meeting uses a separate strict schema without reasoning or tools.
 for(const model of ['gpt-6-luna','gpt-6-candidate']){
  const r=await send(body,{'oai-authenticated-user-id':'model-'+model},{},{...env,OPENAI_MODEL:model});
  assert.equal(r.status,200);assert.deepEqual(await r.json(),result);
  assert.deepEqual(calls.at(-1),{...req,model});
 }
 const isolated={'oai-authenticated-user-id':'synthetic-b'};
 for(const bad of [
  complete({dispositions:[{...candidate,value:777}]}),
  complete({dispositions:[{...candidate,targetId:'t8'}]}),
  complete({dispositions:[{...candidate,categorySpan:{start:4,end:8}}]}),
  complete({dispositions:[candidate,candidate]}),
  complete({...result,action:'download'}),{...complete(result),status:'incomplete'},
  {status:'completed',output:[...complete(result).output,{type:'web_search_call'}]},
  {status:'completed',output:[{type:'message',role:'assistant',status:'completed',content:[{type:'refusal'}]}]},
  new Response('sensitive internal error',{status:500}),new Response('x'.repeat(65537))
 ]){
  stub=()=>bad;const rejected=await send(body,isolated);
  assert.equal(rejected.status,502);assert.doesNotMatch(await rejected.text(),/sensitive|February|777/);
 }
 const ac=new AbortController();
 stub=()=>{ac.abort();return complete(result)};
 await status(504,body,isolated,{signal:ac.signal});
 // Use the existing chart endpoint to consume an allowance. A separate
 // native route must not grant a fresh quota for the same identity.
 const quota={...headers,'oai-authenticated-user-id':'quota'};
 const before=calls.length;
 for(let i=0;i<20;i++){
  const r=await worker.fetch(new Request(origin+'/api/chart',{method:'POST',headers:quota,body}),env);
  assert.equal(r.status,400);
 }
 await status(429,body,quota);assert.equal(calls.length,before);
 console.log('PASS bundled Worker identity, origin, shared rate limit, size, canonical consent, isolated provider, abort, schema and refusal checks');
}
// Optional loopback adapter for the mounted WebKit test. Only fixed synthetic
// examples are recognized. No network forwarding, cookies or file logging.
function serve(config=env){
 stub=req=>{
  const c=JSON.parse(req.input);
  assert.equal(c.seriesLabel,'Revenue');
  assert.deepEqual(c.targets,[{targetId:'t0',label:'February'}]);
  return complete({dispositions:c.notes.map(({text,index})=>{
   const span=s=>({start:text.indexOf(s),end:text.indexOf(s)+s.length});
   if(text==='Maybe leave it unchanged')return {noteIndex:index,disposition:'hold',reason:'ambiguous',targetId:null,categorySpan:null,valueSpan:null,previousSpan:null};
   return {...candidate,noteIndex:index,categorySpan:span('February'),valueSpan:span('21')};
  })});
 };
 const base='http://127.0.0.1:19684';
 const server=http.createServer(async(r,out)=>{
  if(r.method==='POST')assert.equal(r.headers.referer,base+'/');
  if(r.headers.host!=='127.0.0.1:19684'||!['/api/status',path].includes(r.url)&&r.method!=='GET'){out.writeHead(403);out.end();return}
  const chunks=[];for await(const chunk of r)chunks.push(chunk);
  const request=new Request(base+r.url,{method:r.method,headers:{...r.headers,'oai-authenticated-user-id':'wk-test'},body:chunks.length?Buffer.concat(chunks):undefined});
  const res=await worker.fetch(request,config);
  out.writeHead(res.status,{...Object.fromEntries(res.headers),'content-security-policy':"default-src 'self' data: blob: 'unsafe-eval' 'unsafe-inline'; connect-src 'self'"});
  out.end(Buffer.from(await res.arrayBuffer()));
 });
 server.listen(19684,'127.0.0.1',()=>console.log('Synthetic Worker ready'));
}
if(process.argv.includes('--loopback'))serve();
else if(process.argv.includes('--loopback-off'))serve(baseEnv);
else try{await run()}finally{globalThis.fetch=original}
