import assert from 'node:assert/strict';
import worker from '../hosting/worker.mjs';

const origin='https://synthetic.invalid';
const env={OPENAI_API_KEY:'synthetic-test-placeholder'};
const audio=new Uint8Array([0x1a,0x45,0xdf,0xa3,0xff]);
const headers={
 origin,
 'oai-authenticated-user-id':'synthetic-voice',
 'x-chartform-voice':'consent',
 'content-type':'audio/webm;codecs=opus'
};
const make=(overrides={},body=audio,options={})=>new Request(origin+'/api/transcribe',{
 method:'POST',headers:{...headers,...overrides},body,duplex:'half',...options
});
const send=(overrides,body,options)=>worker.fetch(make(overrides,body,options),env);
const getStatus=config=>worker.fetch(new Request(origin+'/api/status',{headers}),config);
let calls=0,provider=()=>Response.json({text:'  Revenue by year  ',languages:[{code:'en'}]});
const originalFetch=globalThis.fetch;
globalThis.fetch=async(url,{method,headers,body,signal,redirect})=>{
 calls++;
 assert.equal(url,'https://api.openai.com/v1/audio/transcriptions');
 assert.equal(method,'POST');
 assert.deepEqual(headers,{Authorization:'Bearer '+env.OPENAI_API_KEY});
 assert.equal(redirect,'error');
 assert.equal(body.get('model'),'gpt-transcribe');
 assert.deepEqual([...body.keys()],['file','model']);
 const file=body.get('file');
 assert.match(file.name,/^recording\.(webm|mp4|ogg)$/);
 assert.equal(file.type,'audio/'+file.name.split('.')[1]);
 assert.deepEqual(new Uint8Array(await file.arrayBuffer()),audio);
 return provider(signal);
};

try{
 assert.deepEqual(await (await getStatus(env)).json(),{ready:true,transcriptionReady:true});
 assert.deepEqual(await (await getStatus({})).json(),{ready:false,transcriptionReady:false});
 assert.equal((await worker.fetch(new Request(origin+'/api/status'),env)).status,401);
 assert.equal((await worker.fetch(new Request(origin+'/api/transcribe'),env)).status,405);
 for(const [overrides,want] of [
  [{'oai-authenticated-user-id':''},401],
  [{'oai-authenticated-user-id':'first, second'},401],
  [{origin:''},403],
  [{origin:'https://elsewhere.invalid'},403],
  [{'x-chartform-voice':''},403],
  [{'x-chartform-voice':'consent, consent'},403],
  [{'content-type':'application/json'},415],
  [{'content-type':'audio/ogg; injected=yes'},415],
  [{'content-type':'audio/mp4, audio/ogg'},415],
  [{'content-length':String(2*1024*1024+1)},413]
 ]){
  const request=make(overrides);
  assert.equal((await worker.fetch(request,env)).status,want);
  assert.equal(request.bodyUsed,false);
 }
 assert.equal((await worker.fetch(make(),{})).status,503);
 assert.equal((await send({},new Uint8Array())).status,400);
 const oversized=new ReadableStream({start(controller){
  controller.enqueue(new Uint8Array(2*1024*1024));
  controller.enqueue(new Uint8Array(1));
  controller.close();
 }});
 assert.equal((await send({'content-length':'1'},oversized)).status,413);
 const stalled=new ReadableStream();
 const uploadAbort=new AbortController();
 const uploading=send({},stalled,{signal:uploadAbort.signal});
 uploadAbort.abort();
 assert.equal((await uploading).status,408);
 assert.equal(calls,0);

 for(const type of ['audio/webm;codecs=opus','audio/mp4; codecs="mp4a.40.2"','Audio/Ogg;codecs=opus']){
  const result=await send({'content-type':type});
  assert.equal(result.status,200);
  assert.equal(result.headers.get('Cache-Control'),'no-store');
  assert.deepEqual(await result.json(),{text:'Revenue by year'});
 }
 for(const fixture of [
  ()=>new Response('private provider detail',{status:429}),
  ()=>new Response('private invalid JSON'),
  ()=>Response.json({text:' '.repeat(10)}),
  ()=>Response.json({text:'x'.repeat(33000)})
 ]){
  provider=fixture;
  const result=await send();
  assert.equal(result.status,502);
  assert.deepEqual(await result.json(),{error:'Recording could not be transcribed'});
 }
 const abort=new AbortController();
 provider=signal=>{
  assert.equal(signal.aborted,false);
  return new Promise((resolve,reject)=>{
   signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
   abort.abort();
  });
 };
 assert.equal((await send({},audio,{signal:abort.signal})).status,408);

 provider=()=>Response.json({text:'Test'});
 const quotaHeaders={'oai-authenticated-user-id':'synthetic-quota'};
 const chart=await worker.fetch(new Request(origin+'/api/chart',{
  method:'POST',headers:{...headers,...quotaHeaders},body:'invalid json'
 }),env);
 assert.equal(chart.status,400);
 for(let i=0;i<19;i++)assert.equal((await send(quotaHeaders)).status,200);
 assert.equal((await send(quotaHeaders)).status,429);
 assert.equal((await send({'oai-authenticated-user-id':'another-user'})).status,200);
 assert.equal(calls,28);
}finally{
 globalThis.fetch=originalFetch;
}
console.log('Hosted transcription mock tests passed');
