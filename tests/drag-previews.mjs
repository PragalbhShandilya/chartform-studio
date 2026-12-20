// Run with Node 22.13+ or 24. Exercise the same migration and SQL used by
// the hosted Worker, without requiring a live project or credentials.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import worker from '../hosting/worker.mjs';
const db=new DatabaseSync(':memory:');
db.exec(readFileSync('drizzle/0000_drag_previews.sql','utf8'));
db.exec(readFileSync('drizzle/0001_canvas_cursor.sql','utf8'));
const DB={prepare(sql){
 const statement=db.prepare(sql);
 return {bind:(...args)=>({run:()=>({meta:statement.run(...args)}),all:()=>({results:statement.all(...args)})})}
}};
const store=new Map(),env={DB,BUCKET:{
 async put(k,data){store.set(k,data);return true},
 async get(k){if(store.has(k))return {etag:'test',json:()=>JSON.parse(store.get(k))}},
 async delete(k){store.delete(k)}
}};
const origin='https://test.invalid',a=crypto.randomUUID(),b=crypto.randomUUID(),focus=crypto.randomUUID();
let room;
async function call(session,op,options={},status=200,user=session){
 const res=await worker.fetch(new Request(origin+'/api/share',{method:'POST',
  headers:{origin,'content-type':'application/json','oai-authenticated-user-id':user},
  body:JSON.stringify({op,room,session,revision:1,focus,...options})}),env);
 assert.equal(res.status,status);return res.json();
}
const slides=[{id:focus,project:{headers:['Month','Value'],rows:[['May',1]]}}];
room=(await call(a,'create',{slides})).room;
await call(b,'join');
const send=(seq,frames,user=a)=>call(a,'frame',{seq,frames},200,user);
const read=async(options={})=>(await call(b,'watch',options)).moves;
const drag=[[0,1,0,0,1,34,56]],resize=[[1,1.4,0,0,1.8,-10,-5]];
assert.equal((await send(1,drag)).accepted,true);
assert.deepEqual((await read())[0].frames,drag);
assert.deepEqual(await read({focus:crypto.randomUUID()}),[]);
assert.deepEqual(await read({revision:2}),[]);
assert.deepEqual((await call(a,'watch')).moves,[]);
assert.equal((await send(2,resize)).accepted,true);
assert.equal((await send(1,drag)).accepted,false);
assert.equal((await send(3,drag,b)).accepted,false);
assert.deepEqual((await read())[0].frames,resize);
await call(a,'frame',{seq:3,frames:[[0,'<svg>',0,0,1,0,0]]},400);
await send(4,[]);assert.deepEqual(await read(),[]);
assert.equal((await send(3,drag)).accepted,false);
await send(5,drag);
const now=Date.now;Date.now=()=>now()+2500;
assert.deepEqual(await read(),[]);Date.now=now;
// Exercise both types of AI steps with different editor identities. The
// viewer receives the image once, and only a sequence number on repeat.
const picture='data:image/webp;base64,UklGRg==';
const frame=(seq,caption,extra={})=>call(a,'aiFrame',{seq,caption,picture,...extra});
const watch=async(options={})=>(await call(b,'watch',{playback:{},...options})).ai;
assert.equal((await frame(6,'1 / 2 · Setting titles')).accepted,true);
assert.equal((await watch()).picture,picture);
assert.equal((await watch({playback:{editor:a,seq:6}})).picture,undefined);
assert.equal((await watch({playback:{editor:a,seq:6}})).seq,6);
assert.equal(await watch({revision:2}),undefined);
assert.equal(await watch({focus:crypto.randomUUID()}),undefined);
assert.equal((await call(b,'watch')).ai,undefined);
assert.equal((await call(a,'watch',{playback:{}})).ai,undefined);
assert.equal((await call(b,'watch',{playback:{}},200,a)).ai,undefined);
assert.equal((await frame(7,'2 / 2 · Arranging panels')).accepted,true);
assert.equal((await watch()).caption,'2 / 2 · Arranging panels');
assert.equal((await frame(6,'1 / 2 · Setting titles')).accepted,false);
await call(a,'aiFrame',{seq:8,caption:'1 / 2 · Setting titles',picture:'data:image/svg+xml;base64,abcd'},400);
await call(a,'aiFrame',{seq:8,caption:'<script>',picture},400);
await send(9,[]);
assert.equal((await frame(8,'2 / 2 · Arranging panels')).accepted,false);
assert.equal(await watch(),undefined);
await frame(10,'1 / 1 · Applying colours');
Date.now=()=>now()+3500;
assert.equal(await watch(),undefined);Date.now=now;
// A pointer can move independently of the AI and geometry sequences.
const cursor=(seq,point,user=a)=>call(a,'cursor',{seq,point},200,user);
const positions=async(extra={})=>(await call(b,'watch',{cursors:true,...extra})).pointers;
assert.equal((await cursor(1,[.15,.8])).accepted,true);
assert.deepEqual(await positions(),[{editor:a,point:[.15,.8]}]);
assert.equal((await watch()).caption,'1 / 1 · Applying colours');
assert.deepEqual(await positions({focus:crypto.randomUUID()}),[]);
assert.equal((await cursor(2,[0,1],b)).accepted,false);
assert.deepEqual((await call(b,'watch',{cursors:true},200,a)).pointers,[]);
await call(a,'cursor',{seq:2,point:[-1,2]},400);
assert.equal((await cursor(3,null)).accepted,true);
assert.equal((await cursor(2,[0,0])).accepted,false);
assert.deepEqual(await positions(),[]);
await call(a,'cursor',{seq:4,point:[1,0],writing:'Draft'});
assert.equal((await positions())[0].writing,'Draft');
Date.now=()=>now()+2500;
assert.deepEqual(await positions(),[{editor:a,point:[1,0]}]);
Date.now=()=>now()+9400;
assert.deepEqual(await positions(),[]);Date.now=now;
const saved=await call(b,'join');
assert.deepEqual(saved.slides,slides);assert.equal(saved.revision,1);
// Two assistants on one slide. Acknowledge pictures independently.
const c=crypto.randomUUID();
await call(c,'join');
await frame(11,'1 / 2 · Setting titles');
await call(b,'aiFrame',{seq:12,caption:'1 / 2 · Applying colours',picture});
const pair=async playback=>(await call(c,'watch',{playback:{pair:true,...playback}})).steps;
assert.equal((await pair()).filter(x=>x.picture).length,2);
const ack={editor:a,seq:11,other:{editor:b,seq:12}};
assert.equal((await pair(ack)).filter(x=>x.picture).length,0);
await frame(13,'2 / 2 · Formatting labels');
assert.deepEqual((await pair(ack)).filter(x=>x.picture).map(x=>x.editor),[a]);
// Older clients keep the pair limit. The lab can watch all three.
const d=crypto.randomUUID();
await call(d,'join');
await call(d,'aiFrame',{seq:1,caption:'1 / 2 · Editing text',picture});
assert.equal((await pair()).length,2);
assert.equal((await pair({triple:true})).filter(x=>x.picture).length,3);
assert.equal((await pair({triple:true,editor:a,seq:13,other:ack.other,third:{editor:d,seq:1}})).filter(x=>x.picture).length,0);
// A release advances the revision during the other person's gesture.
await call(b,'frame',{seq:14,frames:resize,keys:['b:headline']});
await call(b,'frame',{seq:15,frames:resize,keys:[]},400);
assert.equal((await call(a,'sync',{slides})).accepted,true);
assert.equal((await call(c,'watch',{cursors:true})).saved,2);
assert.deepEqual((await call(c,'watch',{revision:2})).moves,[]);
assert.deepEqual(((await call(c,'watch',{revision:2,keyed:true})).moves)[0].keys,['b:headline']);
assert.deepEqual((await call(c,'watch',{revision:2,keyed:true,focus:crypto.randomUUID()})).moves,[]);
await call(a,'stop');
assert.equal((await send(11,drag)).accepted,false);
assert.equal((await cursor(5,[.5,.5])).accepted,false);
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM drag_previews').get().n,0);
db.close();
console.log('Motion packets, stale/cancelled frames, isolation and revocation passed');
