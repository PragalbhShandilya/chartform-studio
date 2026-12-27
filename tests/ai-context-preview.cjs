const assert=require('node:assert/strict');
const {prepare,isFresh,checkFresh}=require('../prototypes/ai-context-preview.js');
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
 console.log('PASS: prepared ONLY/metadata/ordinary deck/history/reference/image/message, no raw values or prompts, unknown/conflict, stale digest, immutable safe manifest.');
})().catch(e=>{console.error(e);process.exitCode=1});
