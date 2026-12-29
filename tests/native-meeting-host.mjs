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
const env={OPENAI_API_KEY:'synthetic',OPENAI_MODEL:'offline'};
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
 await status(503,body,{}, {},{});
 for(const bad of [
  {...context,slideNumber:1},{...context,sourceSha256:'x'},{...context,targets:[{...context.targets[0],before:5}]},
  {...context,notes:[{index:0,text:'a'.repeat(401)}]},{...context,targets:[{label:'Z',targetId:'t1'}]},
  {...context,targets:[...context.targets,{targetId:'t1',label:'FEBRUARY'}]}
 ])await status(400,JSON.stringify({nativeMeetingInterpret:true,context:bad}));
 await status(400,body.replace('{','{"stream":true,'));
 await status(400,body.replace('{','{"nativeMeetingInterpret":true,'));
 assert.equal(calls.length,0);
 const res=await send();assert.equal(res.status,200);assert.deepEqual(await res.json(),result);
 assert.equal(res.headers.get('cache-control'),'no-store');
 const [req]=calls;
 assert.deepEqual(Object.keys(req).sort(),['input','instructions','max_output_tokens','model','store','text']);
 assert.equal(req.store,false);assert.equal(req.model,'offline');assert.equal(req.text.format.strict,true);
 assert.deepEqual(JSON.parse(req.input),context);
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
function serve(){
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
  const res=await worker.fetch(request,env);
  out.writeHead(res.status,{...Object.fromEntries(res.headers),'content-security-policy':"default-src 'self' data: blob: 'unsafe-eval' 'unsafe-inline'; connect-src 'self'"});
  out.end(Buffer.from(await res.arrayBuffer()));
 });
 server.listen(19684,'127.0.0.1',()=>console.log('Synthetic Worker ready'));
}
if(process.argv.includes('--loopback'))serve();
else try{await run()}finally{globalThis.fetch=original}
