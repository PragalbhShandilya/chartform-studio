// Hosted HTTP entry point. The browser can check readiness without receiving the secret used for the upstream request.
const requests=new Map();
export default {async fetch(request,env,ctx){
 const url=new URL(request.url),path=url.pathname;
 const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
 if(path==='/api/status')return json({ready:Boolean(env.OPENAI_API_KEY)});
 if(path==='/api/chart'){
  if(request.method!=='POST')return json({error:'Use POST'},405);
  const origin=request.headers.get('origin');if(origin&&origin!==url.origin)return json({error:'Request origin is not allowed'},403);
  // Throttle chart generation per user within this Worker instance.
  const owner=request.headers.get('oai-authenticated-user-id')||'protected-owner';
  const now=Date.now(),recent=(requests.get(owner)||[]).filter(time=>now-time<3600000);
  if(recent.length>=20)return json({error:'Please wait before sending more AI requests'},429);
  recent.push(now);requests.set(owner,recent);
  try{
   if(Number(request.headers.get('content-length'))>200000)return json({error:'Request is too large'},413);
   // Count incoming bytes even when the client omitted Content-Length.
   const reader=request.body?.getReader();let text='',size=0;const decoder=new TextDecoder();
   if(reader)while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>200000){await reader.cancel();return json({error:'Request is too large'},413);}text+=decoder.decode(value,{stream:true});}
   text+=decoder.decode();
   const body=JSON.parse(text),options={key:env.OPENAI_API_KEY,model:env.OPENAI_MODEL||'gpt-6-luna',signal:request.signal};
   // Forward progress immediately and finish with one result or error event.
   if(body.stream===true){
    const stream=new TransformStream(),writer=stream.writable.getWriter(),encoder=new TextEncoder();
    let closed=false;
    const send=(event,data)=>closed?Promise.resolve():writer.write(encoder.encode('event: '+event+'\ndata: '+JSON.stringify(data)+'\n\n')).catch(()=>{closed=true;});
    const task=(async()=>{try{
     const result=await generateChart(body,{...options,onProgress:progress=>send('progress',progress)});
     await send('done',result);
    }catch(error){await send('error',{error:error.name==='TimeoutError'?'AI timed out; please try again':error.message});}
    finally{closed=true;await writer.close().catch(()=>{});}})();
    ctx?.waitUntil(task);
    return new Response(stream.readable,{headers:{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store','X-Accel-Buffering':'no'}});
   }
   return json(await generateChart(body,options));
  }catch(error){return json({error:error.name==='TimeoutError'?'AI timed out; please try again':error.message},error.status||400);}
 }
 if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
 // Only serve paths included in the build-time client asset map.
 const asset=assets[path==='/'?'/index.html':path];if(!asset)return new Response('Not found',{status:404});
 return new Response(request.method==='HEAD'?null:asset.content,{headers:{'Content-Type':asset.type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'}});
}};
