// Hosted HTTP entry point. The browser can check readiness without receiving the secret used for the upstream request.
const requests=new Map();
// Sites supplies this identity after its own sign-in and access checks. An
// arbitrary direct Worker request is not independently authenticated here;
// never fall back to a shared identity or accept a user ID from the body.
// Opaque platform IDs must be a single nonempty token. Reject combined
// duplicate headers and control/whitespace characters; do not assume an ID prefix.
function validHostedAIUser(value){
 return typeof value==='string'&&value.length>0&&value.length<=512&&/^[^\s,\x00-\x1f\x7f-\x9f]+$/u.test(value);
}
function hostedAIUser(request){
 const value=request.headers.get('oai-authenticated-user-id');
 return validHostedAIUser(value)?value:null;
}
// Both readiness and direct POST use this default-deny capability gate.
// A test identity is the exact, separately verified Site-scoped platform ID,
// never an account ID guessed from metadata, a display email or a body claim.
function nativeMeetingAllowed(owner,env){
 if(!validHostedAIUser(owner))return false;
 if(env.NATIVE_MEETING_DRAFT_MODE==='enabled')return true;
 return env.NATIVE_MEETING_DRAFT_MODE==='owner-test'&&
  validHostedAIUser(env.NATIVE_MEETING_DRAFT_TEST_USER_ID)&&owner===env.NATIVE_MEETING_DRAFT_TEST_USER_ID;
}
// Count actual bytes before decoding or retaining another chunk. A declared
// Content-Length alone is not an allocation or trust boundary.
async function limitedText(request,limit,strict=false){
 if(Number(request.headers.get('content-length'))>limit)return null;
 const reader=request.body?.getReader(),decoder=new TextDecoder('utf-8',{fatal:strict,ignoreBOM:strict});let text='',size=0;
 if(reader)try{
  while(true){
   const {done,value}=await reader.read();if(done)break;
   size+=value.byteLength;
   if(size>limit){try{await reader.cancel()}catch{/* still refuse oversized input */}return null;}
   text+=decoder.decode(value,{stream:true});
  }
 }finally{reader.releaseLock()}
 return {text:text+decoder.decode(),size};
}
export default {async fetch(request,env,ctx){
 const url=new URL(request.url),path=url.pathname;
 const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
 if(path==='/api/transcribe')return transcribeVoice(request,env,json);
 if(path==='/api/share')return sharedProject(request,env,json);
 if(path==='/api/presenter-remote')return presenterRemote(request,hostedAIUser(request),env,json,limitedText);
 if(path==='/api/status'){
  const owner=hostedAIUser(request);
  if(!owner)return json({error:'Sign in to the Chartform workspace first'},401);
  const ready=Boolean(env.OPENAI_API_KEY);
  const status=json({ready,transcriptionReady:ready});
  if(env.OPENAI_API_KEY&&nativeMeetingAllowed(owner,env))status.headers.set('X-Chartform-Native-Draft','1');
  return status;
 }
 const nativeDraft=path==='/api/native-meeting-draft';
 if(path==='/api/chart'||nativeDraft){
  // Both operations spend the same per-user allowance. Native drafts must
  // also come from a browser on this origin with an exact JSON body.
  if(nativeDraft&&(request.headers.get('origin')!==url.origin||
    request.headers.get('content-type')!=='application/json'))return json({error:'Invalid draft origin or type'},403);
  if(request.method!=='POST')return json({error:'Use POST'},405);
  const origin=request.headers.get('origin');if(origin&&origin!==url.origin)return json({error:'Request origin is not allowed'},403);
  // Throttle chart generation per user within this Worker instance.
  const owner=hostedAIUser(request);
  if(!owner)return json({error:'Sign in to the Chartform workspace first'},401);
  if(nativeDraft&&!nativeMeetingAllowed(owner,env))return json({error:'Native meeting drafts are unavailable.'},403);
  if(!takeAIRequest(owner))return json({error:'Please wait before sending more AI requests'},429);
  try{
   const input=await limitedText(request,nativeDraft?32768:200000,nativeDraft);
   if(!input)return json({error:'Request is too large'},413);
   if(nativeDraft)return await nativeMeeting(input.text,env,request.signal,limitedText,json);
   const body=JSON.parse(input.text);
   if(body&&Object.hasOwn(body,'nativeMeetingInterpret'))return json({error:'Invalid chart request'},400);
   const options={key:env.OPENAI_API_KEY,model:env.OPENAI_MODEL||'gpt-6-luna',signal:request.signal};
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
  }catch(error){if(nativeDraft)return json({error:'Invalid draft request'},400);return json({error:error.name==='TimeoutError'?'AI timed out; please try again':error.message},error.status||400);}
 }
 if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
 // Only serve paths included in the build-time client asset map.
 const asset=assets[path==='/'?'/index.html':path];if(!asset)return new Response('Not found',{status:404});
 let payload=null;if(request.method!=='HEAD'){const decode=value=>{if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(value);const str=atob(value),bytes=new Uint8Array(str.length);for(let i=0;i<str.length;i++)bytes[i]=str.charCodeAt(i);return bytes};if(asset.gzip){const compressed=decode(asset.content);payload=new ReadableStream({start(controller){controller.enqueue(compressed);controller.close()}}).pipeThrough(new DecompressionStream('gzip'))}else payload=asset.binary?decode(asset.content):asset.content}
 return new Response(payload,{headers:{'Content-Type':asset.type+(asset.type.startsWith('text/')?'; charset=utf-8':''),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'}});
}};

function takeAIRequest(owner){
 const now=Date.now(),recent=(requests.get(owner)||[]).filter(time=>now-time<3600000);
 if(recent.length>=20)return false;
 recent.push(now);requests.set(owner,recent);
 return true;
}

// The audio stays request-local and uses the same trusted workspace identity
// and allowance as chart generation.
async function transcribeVoice(request,env,json){
 if(request.method!=='POST')return json({error:'Use POST'},405);
 if(request.headers.get('origin')!==new URL(request.url).origin||
    request.headers.get('X-Chartform-Voice')!=='consent')return json({error:'Transcription requires same-origin consent'},403);
 const owner=hostedAIUser(request);
 if(!owner)return json({error:'Sign in to the Chartform workspace first'},401);
 if(!env.OPENAI_API_KEY)return json({error:'Hosted transcription is unavailable'},503);
 const type=/^audio\/(webm|mp4|ogg)(?:\s*;\s*codecs\s*=\s*(?:"[a-z0-9., _-]+"|[a-z0-9._-]+))?$/i.exec(request.headers.get('content-type')||'');
 if(!type)return json({error:'Use WebM, MP4 or Ogg audio'},415);
 const limit=2*1024*1024;
 if(Number(request.headers.get('content-length'))>limit)return json({error:'Recording exceeds 2 MB'},413);
 if(!takeAIRequest(owner))return json({error:'Please wait before sending more AI requests'},429);
 const signal=AbortSignal.any([request.signal,AbortSignal.timeout(12000)]);
 const reader=request.body?.getReader();
 if(!reader)return json({error:'Recording is empty'},400);
 const cancel=()=>{reader.cancel().catch(()=>{});};
 const chunks=[];
 let size=0;
 try{
  signal.throwIfAborted();
  signal.addEventListener('abort',cancel,{once:true});
  while(true){
   const {done,value}=await reader.read();
   signal.throwIfAborted();
   if(done)break;
   size+=value.byteLength;
   if(size>limit){cancel();return json({error:'Recording exceeds 2 MB'},413);}
   chunks.push(value);
  }
 }catch{
  return json({error:'Recording could not be read'},signal.aborted?408:400);
 }finally{
  signal.removeEventListener('abort',cancel);
  reader.releaseLock();
 }
 if(!size)return json({error:'Recording is empty'},400);
 const format=type[1].toLowerCase(),form=new FormData();
 form.append('file',new Blob(chunks,{type:'audio/'+format}),'recording.'+format);
 form.append('model','gpt-transcribe');
 try{
  const response=await fetch('https://api.openai.com/v1/audio/transcriptions',{
   method:'POST',headers:{Authorization:'Bearer '+env.OPENAI_API_KEY},
   body:form,signal,redirect:'error'
  });
  if(response.ok){
   const payload=await limitedText(response,32768,true);
   signal.throwIfAborted();
   const text=payload&&JSON.parse(payload.text)?.text;
   if(typeof text==='string'&&text.trim()&&text.length<=12000)return json({text:text.trim()});
  }else{
   response.body?.cancel().catch(()=>{});
  }
 }catch{/* Provider errors may include sensitive details. */}
 return signal.aborted?json({error:'Transcription was interrupted'},408):
  json({error:'Recording could not be transcribed'},502);
}

// Links are capabilities scoped to people who already have access to this Site.
// Use the platform identity, never an editor name or owner flag supplied by a browser.
async function sharedProject(request,env,json){
 const user=hostedAIUser(request);
 if(!user)return json({error:'Sign in to the Chartform workspace first'},401);
 if(request.method!=='POST'||request.headers.get('origin')!==new URL(request.url).origin||
    request.headers.get('content-type')?.split(';')[0]!=='application/json')return json({error:'Invalid sharing request'},403);
 if(!env.BUCKET)return json({error:'Shared storage is unavailable'},503);
 const limit=8*1024*1024;
 let bounded;
 try{bounded=await limitedText(request,limit)}catch{return json({error:'Invalid sharing request'},400)}
 if(!bounded)return json({error:'Shared projects support up to 8 MB'},413);
 let input;
 try{input=JSON.parse(bounded.text)}catch{}
 const {op,session,slides,revision,focus}=input||{};
 const key=op==='create'?crypto.randomUUID():input?.room;
 const valid=id=>typeof id==='string'&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);
 if(!valid(key)||!valid(session)||!['create','join','sync','presence','leave','stop','frame','watch','aiFrame','cursor'].includes(op))return json({error:'Invalid sharing link'},400);
 if(op==='frame'||op==='watch'||op==='aiFrame'||op==='cursor'){
  if(!env.DB||!valid(focus)||!Number.isSafeInteger(revision)||bounded.size>(op==='aiFrame'?350000:24576))return json({error:'Invalid preview'},400);
  return motionRequest(input,user,env.DB,json);
 }
 if(op==='create'||slides!==undefined){
  if(!['create','sync'].includes(op)||!Array.isArray(slides)||!slides.length||slides.length>30||
    new Set(slides.map(s=>s?.id)).size!==slides.length||slides.some(s=>!valid(s?.id)||!Array.isArray(s.project?.rows)||!Array.isArray(s.project?.headers)||s.project.deck))
   return json({error:'Invalid slide data'},400);
  // Shared files must not carry executable markup or object prototype keys.
  const safe=(value,depth=0)=>depth<80&&(typeof value==='string'?!/(?:<\s*[a-z!/]|javascript\s*:|data:text\/html)/i.test(value):
   !value||typeof value!=='object'||Object.entries(value).every(([k,v])=>!['__proto__','constructor','prototype'].includes(k)&&safe(v,depth+1)));
  if(!safe(slides))return json({error:'Remove embedded markup before sharing'},400);
 }
 let name=request.headers.get('oai-authenticated-user-full-name');
 try{if(name&&request.headers.get('oai-authenticated-user-full-name-encoding')==='percent-encoded-utf-8')name=decodeURIComponent(name)}catch{name=null}
 name=(name||request.headers.get('oai-authenticated-user-email')?.split('@')[0]||'Editor').slice(0,45);
 const path='projects/'+key+'.json';
 // An ETag protects the read/modify/write cycle including revocation and presence.
 // A burst of joins can leave only one winner per round. Stagger retries
 // after conditional-write collisions, always rereading the latest revision.
 const attempts=op==='join'?9:5;
 for(let attempt=0;attempt<attempts;attempt++){
  if(attempt)await new Promise(resolve=>setTimeout(resolve,Math.floor(12+Math.random()*Math.min(320,24*2**attempt))));
  const file=op==='create'?null:await env.BUCKET.get(path);
  if(!file&&op!=='create')return json({error:'This shared project is no longer available'},404);
  const doc=file?await file.json():{owner:user,slides,revision:1,peers:{}};
  const owner=user===doc.owner;
  if(op==='stop'){
   if(!owner)return json({error:'Only the owner can stop sharing'},403);
   await env.BUCKET.delete(path);
   if(env.DB)await env.DB.prepare('DELETE FROM drag_previews WHERE room=?').bind(key).run();
   return json({stopped:true});
  }
  const now=Date.now();
  let dirty=false;
  for(const [id,p] of Object.entries(doc.peers))if(now-p.time>18000){delete doc.peers[id];dirty=true}
  // Joining without a focus is common on reload. Preserve an existing
  // session's slide and avoid writing the entire deck for a no-op join.
  const old=doc.peers[session],nextFocus=valid(focus)?focus:old?.focus||doc.slides[0].id;
  if(op==='leave'){delete doc.peers[session];dirty=!!old||dirty}
  else if(!old||old.focus!==nextFocus||now-old.time>=6000){
   if(!old&&Object.keys(doc.peers).length>=40)return json({error:'This project has 40 active editors'},409);
   // Allocate a room-wide colour slot once. Every viewer sees the same
   // editor colour, even when several tabs use the same display name.
   const slots=new Set(Object.values(doc.peers).map(peer=>peer.slot));
   let slot=old?.slot;
   if(!slot){slot=1;while(slots.has(slot))slot++}
   doc.peers[session]={name,slot,focus:nextFocus,time:now};dirty=true;
  }
  const accepted=op==='sync'&&slides!==undefined&&revision===doc.revision;
  if(accepted){doc.slides=slides;doc.revision++;dirty=true}
  if(dirty&&!await env.BUCKET.put(path,JSON.stringify(doc),{onlyIf:file?{etagMatches:file.etag}:{etagDoesNotMatch:'*'}}))continue;
  // A short lease prevents a preview request from granting membership.
  // An unavailable preview store must never block a slide save.
  let previews=Boolean(env.DB);
  if(env.DB)try{
   // A completed save replaces the author's preview with a short signal.
   // Peers can fetch text, undo and other edits on the next watch tick.
   if(accepted)await env.DB.prepare('UPDATE drag_previews SET geometry=NULL,revision=?,changed=? WHERE room=? AND editor=? AND member=? AND (revision IS NULL OR revision<?)').bind(doc.revision,now,key,session,user,doc.revision).run();
   if(op==='leave')await env.DB.prepare('DELETE FROM drag_previews WHERE room=? AND editor=? AND member=?').bind(key,session,user).run();
   else if(op==='join'||!old||old.time!==doc.peers[session].time){
    await env.DB.prepare('INSERT INTO drag_previews(room,editor,member,expires) VALUES(?,?,?,?) ON CONFLICT(room,editor) DO UPDATE SET expires=excluded.expires WHERE member=excluded.member').bind(key,session,user,now+18000).run();
    // Erase expired preview content on heartbeat even for long-lived sessions.
    if(old)await env.DB.prepare('UPDATE drag_previews SET geometry=NULL WHERE room=? AND editor=? AND changed<? AND geometry IS NOT NULL').bind(key,session,now-3200).run();
    if(!old)await env.DB.prepare('DELETE FROM drag_previews WHERE expires<?').bind(now).run();
   }
  }catch{previews=false}
  return json({room:key,owner,previews,revision:doc.revision,accepted,peers:doc.peers,
   slides:op==='join'||(op==='sync'&&!accepted&&revision!==doc.revision)?doc.slides:undefined});
 }
 return json({error:op==='join'?'This project is busy. Please join again.':'Busy saving changes, retrying'},503);
}

// The transient channel carries drag geometry or one rasterised Studio
// step per editor. Neither type of preview updates the saved document.
async function motionRequest({op,room,session,focus,revision,seq,frames,caption,picture,playback,point,cursors,keys,keyed,writing},user,db,json){
 const now=Date.now();
 // Pointer updates have a separate sequence from AI playback and drags.
 // A late move must not revive a cursor after the user leaves the canvas.
 if(op==='cursor'){
  if(!Number.isSafeInteger(seq)||seq<=0||!(point===null||Array.isArray(point)&&point.length===2&&
     point.every(n=>Number.isFinite(n)&&n>=0&&n<=1)))return json({error:'Invalid cursor'},400);
  const result=await db.prepare(`UPDATE drag_previews SET pointer=?
   WHERE room=? AND editor=? AND member=? AND expires>? AND COALESCE(json_extract(pointer,'$.seq'),0)<?`)
   .bind(JSON.stringify({seq,focus,point,now,writing:typeof writing==='string'?writing.slice(-160):undefined}),room,session,user,now,seq).run();
  return json({accepted:result.meta.changes===1});
 }
 if(op==='watch'){
  // Pointers are relative to a slide, not a particular saved revision.
  // Keep rendering them while a manual save advances the project revision.
  const result=await db.prepare(`SELECT p.editor,p.pointer,
   CASE WHEN (p.editor=? AND p.seq=?) OR p.slide<>? OR (p.revision<>? AND NOT (?=1 AND substr(p.geometry,1,1)='M')) OR p.changed<=?
    THEN NULL ELSE p.geometry END AS geometry,p.seq,p.changed,p.slide,p.revision FROM drag_previews p
   JOIN drag_previews me ON me.room=p.room AND me.editor=? AND me.member=? AND me.expires>?
   WHERE p.room=? AND p.editor<>? AND p.expires>? AND
   ((p.slide=? AND (p.revision=? OR (?=1 AND substr(p.geometry,1,1)='M')) AND p.changed>? AND p.geometry IS NOT NULL) OR (?=1 AND (p.pointer IS NOT NULL OR (p.geometry IS NULL AND p.changed>? AND p.revision>?))))`)
   .bind(typeof playback?.editor==='string'?playback.editor:'',Number.isSafeInteger(playback?.seq)?playback.seq:-1,
    focus,revision,keyed===true?1:0,now-3200,session,user,now,room,session,now,focus,revision,keyed===true?1:0,now-3200,cursors===true?1:0,now-2000,revision).all();
  const pointers=[];
  // Older clients only understand numeric geometry. Opt-in viewers receive
  // the latest step once, then just its sequence on subsequent polls.
  const moves=[],steps=[];
  for(const p of result.results){
   if(cursors===true&&p.pointer){
    const cursor=JSON.parse(p.pointer);
    if(cursor.focus===focus&&cursor.point&&cursor.now>now-9000)pointers.push({editor:p.editor,point:cursor.point,...(typeof cursor.writing==='string'&&cursor.now>now-2200?{writing:cursor.writing}:{})});
   }
   // Only bounded, identity-addressed motion survives another editor's save.
   // Legacy indices and raster previews still require the exact revision.
   if(p.slide===focus&&p.changed>now-2100&&p.geometry?.startsWith('M')){
    const motion=JSON.parse(p.geometry.slice(1));
    if(keyed===true||p.revision===revision)moves.push({editor:p.editor,seq:p.seq,...motion});
    continue;
   }
   if(p.slide!==focus||p.revision!==revision||p.changed<=now-3200||(!p.geometry&&p.seq!==playback?.seq))continue;
   if(p.geometry?.startsWith('[')){
    if(p.changed>now-2100)moves.push({editor:p.editor,seq:p.seq,frames:JSON.parse(p.geometry)});
   }else if(playback){
    const known=playback.editor===p.editor&&playback.seq===p.seq;
    steps.push({editor:p.editor,seq:p.seq,changed:p.changed,geometry:known?null:p.geometry});
   }
  }
  const saved=result.results.reduce((max,p)=>Math.max(max,p.revision||0),revision);
  // Bound the simultaneous raster payload. The client acknowledges up to three
  // sequences so only newly rendered steps cross the network.
  const pair=playback?.pair===true;
  const framesOut=steps.sort((a,b)=>b.changed-a.changed).slice(0,pair?(playback.triple===true?3:2):1).map(({editor,seq,changed,geometry})=>{
   const known=[playback.other,playback.third].some(step=>step?.editor===editor&&step.seq===seq);
   return {editor,seq,changed,...(geometry&&!known?JSON.parse(geometry):{})};
  });
  return json({moves,ai:pair?undefined:framesOut[0],steps:pair?framesOut:undefined,saved,pointers:cursors===true?pointers:undefined});
 }
 if(op==='aiFrame'){
  // Explicit raster allowlist: no URLs, SVG, user prompts or arbitrary HTML.
  if(!Number.isSafeInteger(seq)||seq<=0||typeof caption!=='string'||
   !/^[1-9]\d? \/ [1-9]\d? · [A-Za-z ]{1,48}$/.test(caption)||
   typeof picture!=='string'||!/^data:image\/(?:webp|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(picture))
   return json({error:'Invalid AI preview'},400);
  return writePreview(db,room,session,user,focus,revision,seq,now,JSON.stringify({caption,picture}),json);
 }
 const number=n=>Number.isFinite(n)&&Math.abs(n)<=100000;
 if(!Number.isSafeInteger(seq)||seq<=0||!Array.isArray(frames)||frames.length>128||
  !frames.every(row=>Array.isArray(row)&&[7,8,14].includes(row.length)&&row.every(number)&&Number.isInteger(row[0])&&row[0]>=0&&row[0]<50000))
  return json({error:'Invalid geometry'},400);
 if(keys!==undefined){
  if(!Array.isArray(keys)||!keys.length||keys.length!==frames.length||!keys.every(k=>typeof k==='string'&&k.length>0&&k.length<=120))
   return json({error:'Invalid preview targets'},400);
  return writePreview(db,room,session,user,focus,revision,seq,now,'M'+JSON.stringify({frames,keys}),json);
 }
 return writePreview(db,room,session,user,focus,revision,seq,now,frames.length?JSON.stringify(frames):null,json);
}
async function writePreview(db,room,session,user,focus,revision,seq,now,geometry,json){
 // Late requests cannot revive a cancelled drag or rewind a newer one.
 const result=await db.prepare(`UPDATE drag_previews SET slide=?,revision=?,seq=?,changed=?,geometry=?
  WHERE room=? AND editor=? AND member=? AND expires>? AND seq<?`)
  .bind(focus,revision,seq,now,geometry,room,session,user,now,seq).run();
 return json({accepted:result.meta.changes===1});
}
