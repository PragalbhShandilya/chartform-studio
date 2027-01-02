const assert=require('node:assert/strict');
const {prepare,isFresh,checkFresh,dispatch}=require('../ai-context-preview.js');
const fixture={
 prompt:'SECRET PROMPT',outputMode:'chart',destination:'new',chart:null,conversation:[],slides:[]
};
const make=(patch={})=>JSON.stringify({...fixture,...patch});
const ready=body=>prepare(body,{resolution:'resolved'});
const safe=manifest=>assert.doesNotMatch(JSON.stringify(manifest),/SECRET|fingerprint|digest|[A-Fa-f0-9]{64}/);
(async()=>{
 const only=make({datasets:[{id:'dataset-0',name:'Synthetic workbook.xlsx · Forecast',columns:['SECRET COLUMN'],rows:[[123,'SECRET CELL']],rowCount:2,complete:false}]});
 const scoped=await ready(only);assert.equal(scoped.state,'prepared');assert.match(scoped.summary,/Forecast · 1 data row/);assert.match(scoped.included[1],/1 of 2 data rows/);assert.ok(scoped.omitted.includes('Current chart context'));assert.ok(scoped.omitted.includes('Previous chat messages'));safe(scoped);
 const metadata=await ready(make({datasets:[{id:'dataset-0',name:'Book.xlsx · Forecast',columns:['SECRET COLUMN'],rows:[],rowCount:8,complete:false}]}));
 assert.match(metadata.summary,/no data rows/);assert.match(metadata.included[1],/row count 8; no data rows/);safe(metadata);
 const ordinary=await ready(make({destination:'current',chart:{title:'SECRET CURRENT',rows:[[7]],infographic:{blocks:[{title:'SECRET BLOCK'}]}},slides:[{active:true,usesActiveChartRows:true},{active:false,title:'SECRET SIBLING',rows:[[8],[9]],infographic:{blocks:[]} }],conversation:[{role:'user',message:'SECRET OLD'}],conversationSummary:[{role:'assistant',message:'SECRET SUMMARY'}],reports:[{name:'Reference.pptx',sections:[{text:'SECRET REPORT'}]}]}));
 assert.match(ordinary.included.join(' '),/Current chart context · 1 data row, 1 infographic block/);assert.match(ordinary.included.join(' '),/1 active slide, 1 sibling slide · slide context, 2 additional data rows/);assert.match(ordinary.included.join(' '),/1 recent message, 1 earlier excerpt/);assert.match(ordinary.included.join(' '),/Reference.pptx · 1 reference section/);safe(ordinary);
 const message=await ready(make());assert.equal(message.summary,'Message only');assert.equal(message.included.length,1);safe(message);
 const reference=await ready(make({reports:[{name:'Sample.pptx',sections:[{text:'SECRET REPORT'}]}],deckPart:{number:2,total:3,brief:'SECRET BRIEF',prior:['SECRET PRIOR'],first:{headers:['SECRET HEADER'],rows:[[9]]}}}));
 assert.match(reference.included.join(' '),/In-progress deck context · 1 prior slide, 1 first-slide data row/);safe(reference);
 const image=await ready(make({image:'SECRET IMAGE',referenceImageSize:{width:24,height:24},referenceRegions:[{label:'SECRET REGION'}]}));
 assert.match(image.included.join(' '),/Reference image and 1 region with image dimensions/);safe(image);
 for(const bad of [await prepare(only),await prepare(only,{resolution:'conflict'}),await ready(make({surprise:'SECRET'})),await ready(make({datasets:[{name:'bad',columns:[],rows:[[1]],rowCount:0,complete:true}]})),await ready('bad json'),await ready(make({chart:'SECRET'})),await ready(make({referenceRegions:[]}))]){
  assert.equal(bad.state,'review');safe(bad);assert.equal(await isFresh(bad,only),false);
 }
 assert.equal(await isFresh(scoped,only),true);assert.equal(await isFresh(scoped,only.replace('123','124')),false);
 assert.equal((await checkFresh(scoped,only)).state,'prepared');assert.equal((await checkFresh(scoped,only.replace('SECRET PROMPT','new'))).state,'review');
 assert.equal(await isFresh({...scoped},only),false);assert(Object.isFrozen(scoped)&&Object.isFrozen(scoped.included)&&Object.isFrozen(scoped.omitted));
 const sent=[],reviews=[];
 assert.equal((await prepare(only,{resolution:'resolved'})).state,'prepared');
 assert.equal(await dispatch(only,{resolution:'resolved',fetcher:async()=>assert.fail('No project consent')} ).then(()=>false,e=>e.name==='ContextCancelled'),true);
 assert.equal(await require('../ai-context-preview.js').confirmProject(scoped,{projectKey:{},current:()=>true}), 'cancel');
 const fetcher=async(url,options)=>{assert.equal(url,'/api/chart');sent.push(options.body);return {ok:true}};
 const gate=(body,review,options={})=>dispatch(body,{resolution:'resolved',fetcher,review,...options});
 await gate(only,async manifest=>{reviews.push(manifest);safe(manifest);return 'send'});
 assert.equal(sent[0],only);assert.equal(reviews.length,1);
 await assert.rejects(()=>gate(only,async()=> 'cancel'),/cancelled before sending/);assert.equal(sent.length,1);
 await assert.rejects(()=>gate(make({surprise:'SECRET'}),async()=>{throw Error('should not review')}),/Unable to verify/);assert.equal(sent.length,1);
 await assert.rejects(()=>gate(only,async()=> 'send',{resolution:'conflict'}),/Unable to verify/);assert.equal(sent.length,1);
 const controller=new AbortController();
 await assert.rejects(()=>gate(only,async()=>{controller.abort();return 'send'},{signal:controller.signal}),error=>error.name==='AbortError');assert.equal(sent.length,1);
 // The user action narrows context, then explicitly reviews the new exact
 // request body. The initial body is never sent by the narrower choice.
 const full=make({destination:'current',chart:{rows:[[7]],title:'SECRET CURRENT'},slides:[{active:false,rows:[[8]]}],conversation:[{role:'user',message:'SECRET HISTORY'}],conversationSummary:[{role:'assistant',message:'SECRET EARLIER'}]});
 let passes=0;
 await gate(full,async manifest=>{safe(manifest);passes++;assert.equal(manifest.canNarrow,passes===1);return passes===1?'narrow':'send'});
 const narrower=JSON.parse(sent[1]);assert.deepEqual(narrower.chart,JSON.parse(full).chart);assert.deepEqual(narrower.slides,[]);assert.deepEqual(narrower.conversation,[]);assert.equal(narrower.conversationSummary,undefined);assert.equal(passes,2);
 await assert.rejects(()=>gate(full,async manifest=>manifest.canNarrow?'narrow':'cancel'),/cancelled before sending/);assert.equal(sent.length,2);
 await gate(make(),async()=>{throw Error('Message-only requests should not ask again')});assert.equal(sent[2],make());
 const mapping=JSON.stringify({prompt:'Map notes',meetingMapping:true,meetingNotes:['SECRET NOTE'],meetingSlides:[{number:1,title:'SECRET TITLE',panels:['SECRET PANEL']}],stream:true});
 await gate(mapping,async manifest=>{safe(manifest);assert.match(manifest.included.join(' '),/Meeting notes · 1 note, 1 slide label/);return 'send'});assert.equal(sent[3],mapping);
 const revision=make({meetingRevision:true,chart:{rows:[],title:'SECRET TITLE'},prompt:'SECRET NOTE'});
 await gate(revision,async manifest=>{safe(manifest);assert.ok(manifest.included.includes('Meeting note excerpt in your message'));return 'send'});assert.equal(sent[4],revision);
 await assert.rejects(()=>gate(make({meetingRevision:true,chart:{rows:[[1]]}}),async()=> 'send'),/Unable to verify/);assert.equal(sent.length,5);
 let current=false;await assert.rejects(()=>gate(only,async()=>{assert.fail('stale owner must not review')},{current:()=>current}),/context changed/);assert.equal(sent.length,5);
 current=true;await assert.rejects(()=>gate(only,async()=>{current=false;return 'send'},{current:()=>current}),/context changed/);assert.equal(sent.length,5);
 let calls=0;await assert.rejects(()=>gate(make(),async()=>{assert.fail('message only has no review')},{current:()=>++calls<4}),/context changed/);assert.equal(sent.length,5);
 console.log('PASS: frozen exact-body dispatch, cancel/abort/unknown scope, explicit second review for narrower context, message-only, meeting mapping and revision.');
 console.log('PASS: prepared ONLY/metadata/ordinary deck/history/reference/image/message, no raw values or prompts, unknown/conflict, stale digest, immutable safe manifest.');
})().catch(e=>{console.error(e);process.exitCode=1});
