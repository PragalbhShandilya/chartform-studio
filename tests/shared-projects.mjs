// Run with node tests/shared-projects.mjs. Use a conditional in-memory object
// store so concurrent requests have to retry exactly like two separate Workers.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from '../hosting/worker.mjs';
const source=readFileSync('app.js','utf8');
const merge=Function('InfographicStudio',source.slice(source.indexOf('function mergeShared('),source.indexOf('(function sharing()'))+';return mergeShared')({maxBlocks:80});
const files=new Map(),env={BUCKET:{
 async get(key){const file=files.get(key);return file&&{etag:file.etag,json:async()=>JSON.parse(file.data)}},
 async put(key,data,{onlyIf}){if(files.get(key)?.etag!==onlyIf.etagMatches)return null;files.set(key,{data,etag:crypto.randomUUID()});return true},
 async delete(key){files.delete(key)}
}};
const origin='https://test.invalid',ids=Array.from({length:3},()=>crypto.randomUUID());
let room;
async function call(user,op,extra={},code=200){
 const headers={origin,'content-type':'application/json'};
 if(user>=0)Object.assign(headers,{'oai-authenticated-user-id':String(user),'oai-authenticated-user-full-name':['Maya','Jin','Sam'][user]});
 const result=await worker.fetch(new Request(origin+'/api/share',{method:'POST',headers,body:JSON.stringify({session:ids[user],room,op,...extra})}),env);
 const json=await result.json();assert.equal(result.status,code,JSON.stringify(json.error));return json;
}
const slides=[1,2].map(n=>({id:crypto.randomUUID(),project:{headers:['Month','Value'],rows:[['June',n],['July',3]]}}));
await call(-1,'create',{slides},401);
await call(0,'create',{slides:[{...slides[0],project:{...slides[0].project,title:'<script>'}}]},400);
const created=await call(0,'create',{slides});room=created.room;
await Promise.all([call(1,'join'),call(2,'join')]);
const people=await call(0,'sync',{revision:1,focus:slides[1].id});
assert.equal(new Set(Object.values(people.peers).map(p=>p.slot)).size,3);
assert.equal(people.peers[ids[0]].slot,created.peers[ids[0]].slot);
assert.equal(people.peers[ids[0]].focus,slides[1].id);
assert.deepEqual(Object.values(people.peers).filter(p=>p.focus===slides[0].id).map(p=>p.name).sort(),['Jin','Sam']);
const edits=[structuredClone(slides),structuredClone(slides)];
edits[0][0].project.rows[0][1]=40;edits[1][0].project.rows[1][1]=50;
const writes=await Promise.all(edits.map((s,i)=>call(i,'sync',{revision:1,slides:s})));
assert.equal(writes.filter(w=>w.accepted).length,1);
const loser=writes.findIndex(w=>!w.accepted);
const combined=merge(slides,edits[loser],writes[loser].slides);
assert.deepEqual(combined[0].project.rows,[['June',40],['July',50]]);
assert.equal((await call(loser,'sync',{revision:2,slides:combined})).revision,3);
assert.deepEqual((await call(2,'join')).slides,combined);
assert.throws(()=>merge(slides,edits[0],[...slides].reverse()));
assert.throws(()=>merge(3,10,11));
// Presence stays visible through a long conflict without saving either draft.
const clockBefore=Date.now;
Date.now=()=>clockBefore()+12000;
const pulse=await call(1,'presence',{focus:slides[1].id});
assert.equal(pulse.slides,undefined);
assert.equal(pulse.revision,3);
await call(1,'presence',{slides},400);
Date.now=()=>clockBefore()+19500;
const later=await call(0,'join');
assert.equal(later.peers[ids[1]].focus,slides[1].id);
assert.deepEqual(later.slides,combined);
Date.now=clockBefore;
await call(2,'join');
await call(1,'leave');assert.equal(Object.keys((await call(0,'join')).peers).length,2);
const now=Date.now;Date.now=()=>now()+20000;
assert.equal(Object.keys((await call(0,'join')).peers).length,1);Date.now=now;
await call(1,'stop',{},403);await call(0,'stop');await call(2,'sync',{revision:3,slides},404);
// Six simultaneous joins start from one stored revision. A five-try
// compare-and-set loop used to strand the last editor on the join dialog.
room=(await call(0,'create',{slides})).room;
const newcomers=Array.from({length:6},()=>crypto.randomUUID());
await Promise.all(newcomers.map((session,i)=>call(i+1,'join',{session})));
const afterBurst=await call(0,'sync',{revision:1,focus:slides[0].id});
assert.equal(afterBurst.revision,1);
assert.equal(new Set(Object.values(afterBurst.peers).map(p=>p.slot)).size,7);
const savedTag=[...files.values()][0].etag;
await Promise.all(newcomers.map((session,i)=>call(i+1,'join',{session})));
assert.equal([...files.values()][0].etag,savedTag,'Immediate rejoin should not rewrite unchanged presence');
await call(0,'stop');
console.log('Shared project concurrency, presence, conflict and revocation checks passed');

// The two Studio assistants can append separate annotations and edit different
// parts without the second response replacing the first editor's changes.
const a={id:'overlay-a'},b={id:'overlay-b'};
assert.deepEqual(merge({},{overlays:[a],partEdits:{a:{x:4}}},{overlays:[b],partEdits:{b:{y:7}}}),
 {overlays:[b,a],partEdits:{a:{x:4},b:{y:7}}});
assert.throws(()=>merge({title:'Old'},{title:'A'},{title:'B'}));
assert.throws(()=>merge({},{partEdits:{a:{x:1}}},{partEdits:{a:{x:2}}}));
const plan=Function('sameTableEntries',source.slice(source.indexOf('function studioEditSteps('),source.indexOf('async function previewStudioEdits('))+';return studioEditSteps')((a,b)=>JSON.stringify(a)===JSON.stringify(b));
const start={title:'Old',type:'bar',color:'#ffffff'};
const patch={title:'New',type:'line',color:'#111111',grid:true,overlays:[a]};
const steps=plan(start,patch);
assert.deepEqual(steps.map(s=>s.label),['Building the chart','Setting titles','Adjusting axes','Applying colours','Placing annotations']);
assert.equal(steps[0].frame.title,'Old');
assert.deepEqual(steps.at(-1).frame,{...start,...patch});
assert.equal(plan(start,start).length,0);
const blocks=Array.from({length:24},(_,i)=>({id:'panel-'+i}));
const pages=plan(start,{infographic:{blocks}});
assert.deepEqual(pages.map(s=>s.frame.infographic.blocks.length),[4,8,12,16,20,24]);
console.log('Studio preview sequence and simultaneous assistant changes passed');

// A live appearance request uses textStyles, not a new title string.
const appearance=plan(start,{textStyles:{title:{fontSize:31}},axisLabelSize:18,background:'#122441'});
assert.deepEqual(appearance.map(step=>step.label),['Setting titles','Adjusting axes','Applying colours']);
assert.equal(appearance[0].frame.textStyles.title.fontSize,31);
assert.equal(appearance[0].frame.background,undefined);
assert.equal(appearance[1].frame.axisLabelSize,18);

// Manual edits to the same chart as an AI request. Independent properties
// merge automatically. Choosing the shared title keeps the other changes.
const changedFields=new Set();
const oldChart={title:'Sales',overlays:[{id:'note',x:12}]};
const manual={title:'Manual',overlays:[{id:'note',x:17}]};
const proposed={title:'AI',overlays:[{id:'note',x:12},{id:'new'}]};
assert.throws(()=>merge(oldChart,proposed,manual));
assert.deepEqual(merge(oldChart,proposed,manual,changedFields),{title:'Manual',overlays:[{id:'note',x:17},{id:'new'}]});
assert.deepEqual([...changedFields],['title']);
const panel=(x,title)=>({infographic:{blocks:[{id:'headline',x,title}]}});
assert.deepEqual(merge(panel(3,'A'),panel(3,'B'),panel(10,'A')),panel(10,'B'));
assert.throws(()=>merge(panel(3,'A'),panel(3,'B'),panel(3,'C')));
assert.throws(()=>merge(panel(3,'A'),panel(3,'B'),{infographic:{blocks:[]}},new Set()));

// Rebase Undo and Redo on the peer's insertion even if the peer saved first.
for(const key of ['overlays','blocks']){
 const slide=(...items)=>({[key]:items});
 assert.deepEqual(merge(slide(a),slide(),slide(b,a)),slide(b));
 assert.deepEqual(merge(slide(a,b),slide(b),slide(a)),slide());
 assert.deepEqual(merge(slide(),slide(a),slide(b)),slide(b,a));
 assert.throws(()=>merge(slide(a,b),slide(b),slide({...a,x:5},b)));
 assert.throws(()=>merge(slide(a,b),slide(b,a),slide(a,{...b,y:7})));
}

// A single dialog may contain two colours. A choice for the first object
// must never apply to the second object just because the field name matches.
for(const key of ['overlays','blocks']){
 const frame=(c,d,x=2)=>[{id:'slide',project:{[key]:[{id:'A',color:c,x},{id:'B',color:d}]}}];
 const review=new Set();
 review.choose=({path})=>path.at(-2)==='A'?'mine':'theirs';
 const chosen=merge(frame('a','b'),frame('c','d'),frame('e','f',8),review);
 assert.deepEqual(chosen,frame('c','f',8));
}
const {default:layout}=await import('../infographics.js');
const narrow={kind:'text',width:46,height:260,autoSize:true,autoRotate:true,fontSize:24};
const short=layout.sizeTextBlock({...narrow,body:'Q1'});
const long=layout.sizeTextBlock({...short,body:'Annual revenue'});
assert.ok(long.height>short.height);
assert.equal(layout.fitTextBox(short,short.body).vertical,false);
assert.equal(layout.fitTextBox(long,long.body).vertical,true);
assert.equal(layout.fitTextBox({...long,rotation:12},long.body).vertical,false);
assert.equal(layout.fitTextBox({...long,autoRotate:false},long.body).vertical,false);
assert.equal(layout.sizeTextBlock({...long,body:'Q2'}).height,short.height);
assert.equal(layout.fitTextBox(narrow,'LongUnbrokenWord').rows.join(''),'LongUnbrokenWord');
console.log('Independent field choices and automatic text layout passed');
