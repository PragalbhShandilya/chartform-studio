// Actual compiled Worker, synthetic in-memory storage only. No network/provider.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,copyFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const temp=mkdtempSync(join(tmpdir(),'chartform-share-body-'));
const previousFetch=globalThis.fetch;
const MiB=1024*1024,limit=8*MiB,origin='https://synthetic.invalid',encode=new TextEncoder();
let reads=0,writes=0;
const files=new Map(),env={BUCKET:{
 async get(key){reads++;const file=files.get(key);return file&&{etag:file.etag,json:async()=>JSON.parse(file.data)}},
 async put(key,data,{onlyIf}){writes++;const old=files.get(key);if(old?onlyIf?.etagMatches!==old.etag:onlyIf?.etagDoesNotMatch!=='*')return null;files.set(key,{data,etag:crypto.randomUUID()});return true},
 async delete(key){files.delete(key)}
}};
const auth='synthetic-owner',session=crypto.randomUUID();
const slides=[{id:crypto.randomUUID(),project:{headers:['Month','Value'],rows:[['Jan',1],['Feb',2]],title:'Synthetic € 資料'}}];
const create=JSON.stringify({op:'create',session,slides});
const headers=(user=auth,extra={})=>({origin,'content-type':'application/json',...(user===null?{}:{'oai-authenticated-user-id':user}),...extra});
const make=(body,user=auth,extra={})=>new Request(origin+'/api/share',{method:'POST',headers:headers(user,extra),body,...(body instanceof ReadableStream?{duplex:'half'}:{})});
function streamChunks(chunks){
 let pulls=0,cancelled=false,delivered=0,index=0;
 const stream=new ReadableStream({pull(controller){pulls++;if(index===chunks.length){controller.close();return}const chunk=chunks[index++];delivered+=chunk.byteLength;controller.enqueue(chunk)},cancel(){cancelled=true}});
 return {stream,stats:()=>({pulls,cancelled,delivered})};
}
try{
 execFileSync('python3',['-B','scripts/build_host.py','--output-dir',temp]);
 const modulePath=join(temp,'server/index.mjs');copyFileSync(join(temp,'server/index.js'),modulePath);
 const {default:worker}=await import(pathToFileURL(modulePath));
 globalThis.fetch=()=>{throw Error('Unexpected network/provider request')};
 const invoke=async(request,status,error)=>{const result=await worker.fetch(request,env);assert.equal(result.status,status);assert.equal(result.headers.get('Cache-Control'),'no-store');const value=await result.json();if(error)assert.equal(value.error,error);return value};
 for(const id of [null,'','  ','two users','a,b','a'.repeat(513)]){
  const source=streamChunks([encode.encode(create)]),request=make(source.stream,id);
  await invoke(request,401,'Sign in to the Chartform workspace first');assert.equal(request.bodyUsed,false);assert.equal(reads,0);assert.equal(writes,0);
 }
 const combined=new Headers(headers());combined.append('oai-authenticated-user-id','another');
 const duplicate=new Request(origin+'/api/share',{method:'POST',headers:combined,body:create});await invoke(duplicate,401);assert.equal(duplicate.bodyUsed,false);
 const otherOrigin=make(create,auth,{origin:'https://elsewhere.invalid'});await invoke(otherOrigin,403);assert.equal(otherOrigin.bodyUsed,false);
 const declared=make(create,auth,{'content-length':String(limit+1)});await invoke(declared,413,'Shared projects support up to 8 MB');assert.equal(declared.bodyUsed,false);assert.equal(reads,0);assert.equal(writes,0);
 // Neither absent nor forged smaller lengths can make an oversized stream
 // consume its entire body. A ReadableStream may prefetch one chunk.
 for(const extra of [{},{'content-length':'1'},{'content-length':String(limit)}]){
  const source=streamChunks(Array.from({length:12},()=>new Uint8Array(MiB).fill(32))),request=make(source.stream,auth,extra);
  await invoke(request,413,'Shared projects support up to 8 MB');const stats=source.stats();
  assert.equal(stats.cancelled,true);assert.ok(stats.pulls<=10,JSON.stringify(stats));assert.ok(stats.delivered<12*MiB,JSON.stringify(stats));assert.equal(reads,0);assert.equal(writes,0);
  console.log('Oversized sharing body cancelled early:',stats.pulls,'pulls,',stats.delivered,'bytes supplied');
 }
 // Exact 8MiB is accepted: valid JSON followed by whitespace and a UTF-8
 // title split across chunk boundaries; limit is bytes, never characters.
 const raw=encode.encode(create),padded=new Uint8Array(limit);padded.fill(32);padded.set(raw);
 const multibyte=raw.indexOf(0xe2);assert.ok(multibyte>=0);
 const src=streamChunks([padded.slice(0,multibyte+1),padded.slice(multibyte+1,MiB),...Array.from({length:7},(_,i)=>padded.subarray((i+1)*MiB,(i+2)*MiB))]);
 const created=await invoke(make(src.stream,auth,{'content-length':String(limit)}),200);assert.equal(created.owner,true);assert.equal(created.revision,1);assert.equal(src.stats().cancelled,false);assert.equal(src.stats().delivered,limit);assert.equal(writes,1);
 const room=created.room,peer=crypto.randomUUID(),joined=await invoke(make(JSON.stringify({op:'join',room,session:peer}),'synthetic-peer'),200);assert.deepEqual(joined.slides,slides);assert.equal(joined.owner,false);
 // A false lower length under the actual cap does not alter valid JSON.
 const synced=await invoke(make(JSON.stringify({op:'sync',room,session,revision:1,slides}),auth,{'content-length':'1'}),200);assert.equal(synced.accepted,true);assert.equal(synced.revision,2);
 // A valid JSON prefix at exact size+1 must still be rejected, not partially parsed.
 const oneByteOver=streamChunks([padded,new Uint8Array([32]),encode.encode('unused')]);const priorWrites=writes;await invoke(make(oneByteOver.stream),413);assert.equal(oneByteOver.stats().cancelled,true);assert.equal(writes,priorWrites);
 await invoke(make(JSON.stringify({op:'stop',room,session:peer}),'synthetic-peer'),403);await invoke(make(JSON.stringify({op:'stop',room,session})),200);assert.equal(files.size,0);
 console.log('PASS: actual compiled sharing Worker strict identity, no pre-auth body consumption, declared/streamed bounds, UTF-8 exact boundary, conditional storage and revocation; no network.');
}finally{globalThis.fetch=previousFetch;rmSync(temp,{recursive:true,force:true})}
