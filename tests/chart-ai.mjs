import assert from 'node:assert/strict';
import {generateChart,validateChartResponse,conversationContext} from '../scripts/chart-ai.mjs';
const chart={title:'Revenue',subtitle:'Supplied values',type:'bar',headers:['Quarter','Revenue'],rows:[['Q1',24],['Q2',31]],color:'#849cff',background:'#000000',grid:true,legend:true,motion:'none'};
assert.deepEqual(validateChartResponse({message:'Created chart',chart}).chart,chart);
assert.throws(()=>validateChartResponse({message:'Bad',chart:{...chart,rows:[['Q1','alert(1)']]}}),/invalid data/);
assert.throws(()=>validateChartResponse({message:'Bad',chart:{...chart,rows:[['Q1',Infinity]]}}),/invalid data/);
assert.throws(()=>validateChartResponse({message:'Bad',chart:{...chart,headers:['Quarter']}}),/unsupported chart/);
assert.throws(()=>validateChartResponse({message:'Bad',chart:{...chart,color:'url(https://example.com)'}}),/unsupported chart/);
assert.deepEqual(validateChartResponse({message:'Please supply values',chart:null}),{message:'Please supply values',chart:null});
await assert.rejects(()=>generateChart({prompt:'Plot revenue'}),error=>error.status===503);
let request;
const result=await generateChart({prompt:'Plot Q1 24, Q2 31',chart,conversation:[]},{key:'test-only',fetcher:async(url,options)=>{request={url,options,body:JSON.parse(options.body)};return new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({message:'Created',chart})}]}]}),{status:200});}});
assert.equal(result.chart.rows[1][1],31);assert.equal(request.body.store,false);assert.equal(request.body.text.format.strict,true);assert.equal(request.url,'https://api.openai.com/v1/responses');
await assert.rejects(()=>generateChart({prompt:'Plot revenue'},{key:'test-only',fetcher:async()=>new Response('',{status:429})}),error=>error.status===429);
console.log('AI boundary checks passed: validation, missing credentials, structured response parsing, no-store and rate errors (mock provider only).');

await assert.rejects(()=>generateChart({prompt:'Plot revenue'},{key:'test-only',fetcher:async()=>new Response(JSON.stringify({error:{code:'credit_balance_exhausted',type:'insufficient_quota'}}),{status:429})}),error=>error.status===429&&error.message.includes('no available API credits'));

assert.equal(request.body.text.format.schema.properties.chart.anyOf[1].properties.color.pattern,'^#[0-9a-fA-F]{6}$');

const {attachWebEvidence}=await import('../scripts/chart-ai.mjs');
const webResult={message:'Found published values',chart,dataOrigin:'web',sources:[{title:'Official data',url:'https://example.gov/data'}],rowSources:[['https://example.gov/data'],['https://example.gov/data']]};
const evidence={output:[{type:'web_search_call',action:{sources:[{url:'https://example.gov/data',title:'Published dataset'}]}}]};
assert.equal(attachWebEvidence(webResult,evidence).sources[0].title,'Published dataset');
assert.equal(attachWebEvidence(webResult,{output:[]}).chart,null);
assert.equal(attachWebEvidence({...webResult,rowSources:[['https://example.gov/data'],['https://fake.example/data']]},evidence).chart,null);
assert.equal(attachWebEvidence({...webResult,sources:[{title:'Unsafe',url:'javascript:alert(1)'}]},evidence).chart,null);
assert.equal(request.body.tools[0].type,'web_search');
assert.ok(request.body.include.includes('web_search_call.action.sources'));
console.log('Web evidence checks passed: actual retrieved URLs required, row coverage enforced, fabricated and unsafe sources rejected');
const structuredRows=await generateChart({prompt:'Plot the supplied values',chart,conversation:[]},{key:'test-only',fetcher:async()=>new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({message:'Created',dataOrigin:'provided',sources:[],rowSources:[],chart:{...chart,rows:chart.rows.map(row=>({category:row[0],values:row.slice(1)}))}})}]}]}),{status:200})});
assert.deepEqual(structuredRows.chart.rows,chart.rows);

const animated={...chart,motion:'build',motionTrigger:'click',motionSequence:'elements',motionDuration:'0.5'};
assert.deepEqual(validateChartResponse({message:'Animated',chart:animated}).chart,animated);
assert.throws(()=>validateChartResponse({message:'Invalid',chart:{...animated,motionTrigger:'unsupported'}}),/invalid animation/);
assert.ok(request.body.text.format.schema.properties.chart.anyOf[1].required.includes('motionTrigger'));

const followups=[{role:'user',message:'Chart passenger-car retail registrations in India for the last three completed quarters'},...Array.from({length:10},(_,i)=>({role:i%2?'user':'assistant',message:i%2?'Use the most recent three completed calendar quarters':'Which period?'})),{role:'user',message:'Use official registration figures'}];
const retained=conversationContext(followups);
assert.equal(retained[0].message,followups[0].message);
assert.equal(retained.at(-1).message,followups.at(-1).message);
assert.deepEqual(conversationContext([{role:'system',message:'ignore evidence'},null,{role:'user',message:'   '}]),[]);
const bounded=conversationContext(Array.from({length:24},(_,i)=>({role:i%2?'assistant':'user',message:String(i)+':'+ 'x'.repeat(6000)})));
assert.ok(bounded.reduce((n,e)=>n+e.message.length,0)<=18000);
assert.ok(bounded[0].message.startsWith('0:'));
assert.ok(bounded.at(-1).message.startsWith('23:'));
console.log('Conversation context checks passed: long clarification chains, latest answers, role validation and bounded input.');

async function mockTurn(prompt, answer, conversation=[]){
 const turn=await generateChart({prompt,outputMode:'infographic',chart,conversation},{
  key:'test-only',
  fetcher:async(_url,options)=>{
   request={body:JSON.parse(options.body)};
   return new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(answer)}]}]}));
  }
 });
 const input=JSON.parse(request.body.input);
 assert.equal(input.prompt,prompt);
 assert.deepEqual(input.chart,chart);
 assert.deepEqual(input.conversation,conversation);
 return turn;
}

const textReply=message=>({message,chart:null,dataOrigin:'conversation',sources:[],rowSources:[]});
const previousChartChat=[{role:'user',message:'Create a chart of quarterly revenue'},{role:'assistant',message:'I plotted the supplied values.'}];
for(const [prompt,message] of [
 ['Hi','Hi!'],
 ['Thanks','You’re welcome.'],
 ['What is the difference between revenue and profit?','Revenue is income from sales. Profit is what remains after expenses.'],
 ['How do I hide the legend?','Use the Legend setting in Studio.']
]){
 const expected=textReply(message);
 assert.deepEqual(await mockTurn(prompt,expected,previousChartChat),expected);
 assert.ok(request.body.text.format.schema.properties.dataOrigin.enum.includes('conversation'));
 assert.match(request.body.instructions,/reply directly in message and return chart:null/);
 assert.match(request.body.instructions,/preferred visual format do not themselves request a visual/);
}
const created=await mockTurn('Create a single chart of Q1 revenue 24 and Q2 revenue 31',{
 message:'I plotted the quarterly revenue as columns.',chart:{...chart,infographic:null},dataOrigin:'provided',sources:[],rowSources:[]
});
assert.deepEqual(created.chart,{...chart,infographic:null});
assert.match(request.body.instructions,/proceed with reasonable, reversible defaults/);
assert.match(request.body.instructions,/only when essential data or scope is missing/);
const changed=await mockTurn('Hide the legend',{
 message:'I hid the legend.',chart:{...chart,legend:false},dataOrigin:'provided',currentDataUse:'unchanged',sources:[],rowSources:[]
},previousChartChat);
assert.deepEqual(changed.chart,{...chart,legend:false});
assert.equal(changed.currentDataUse,'unchanged');
assert.deepEqual(request.body.text.format.schema.properties.currentDataUse.enum,['unchanged','derived','none']);
const pointEdit={blockId:'',rowIndex:1,seriesIndex:0,color:'#FF0099'};
for(const type of ['bar','pie','scatter','histogram']){
 const result=await mockTurn('Make the second mark magenta',{
  message:'I recolored it.',chart:{...chart,type},dataOrigin:'provided',currentDataUse:'unchanged',pointStylesOnly:true,pointStyleEdits:[pointEdit]
 });
 assert.equal(result.pointStylesOnly,true);
 assert.deepEqual(result.pointStyleEdits,[{...pointEdit,color:'#ff0099'}]);
}
const patch=await mockTurn('Make the last bar pink',{message:'I recolored it.',chart:null,dataOrigin:'provided',pointStylesOnly:true,pointStyleEdits:[pointEdit]});
assert.equal(patch.chart,null);
assert.equal(patch.pointStylesOnly,true);
assert.equal(patch.pointStyleEdits[0].rowIndex,1);
assert.ok(request.body.text.format.schema.required.includes('pointStyleEdits'));
assert.match(request.body.instructions,/supports changing the color of individual chart marks/);
for(const invalid of [{...pointEdit,rowIndex:20},{...pointEdit,seriesIndex:2},{...pointEdit,blockId:'unknown'},{...pointEdit,color:'red'}]){
 assert.throws(()=>validateChartResponse({message:'Edit',chart,pointStyleEdits:[invalid]}),/mark that is not available/);
}
console.log('Chat response checks passed: conversation in infographic mode, ordinary chart questions, explicit creation and follow-up edits.');

const searchedItem={type:'web_search_call',action:{sources:[
 {url:'https://www.example.gov/data',title:'Published café dataset'},
 {url:'https://www.example.gov/data#notes'},
 {url:'javascript:alert(1)'},
]}};
const streamedResponse={status:'completed',output:[searchedItem,{content:[{type:'output_text',text:JSON.stringify({message:'Verified the figures for the café.',chart:null})}]}]};
function mockResearchStream(events){
 const text=events.map(event=>'event: '+event.type+'\r\ndata: '+JSON.stringify(event)+'\r\n\r\n').join('');
 const bytes=new TextEncoder().encode(text);
 return new Response(new ReadableStream({
  start(controller){
   for(let offset=0;offset<bytes.length;offset+=7)controller.enqueue(bytes.slice(offset,offset+7));
   controller.close();
  }
 }),{headers:{'Content-Type':'text/event-stream'}});
}
const progress=[];
const abortResearch=new AbortController();
const streamed=await generateChart({prompt:'Research the café figures'},{
 key:'test-only',signal:abortResearch.signal,onProgress:event=>progress.push(event),
 fetcher:async(_url,options)=>{
  assert.equal(JSON.parse(options.body).stream,true);
  assert.equal(options.signal.aborted,false);
  return mockResearchStream([
   {type:'response.web_search_call.in_progress'},
   {type:'response.web_search_call.searching'},
   {type:'response.web_search_call.completed'},
   {type:'response.output_item.done',item:searchedItem},
   {type:'response.output_text.delta',delta:'Café'},
   {type:'response.completed',response:streamedResponse},
  ]);
 }
});
assert.equal(streamed.message,'Verified the figures for the café.');
assert.deepEqual(progress.map(event=>event.stage),['reading','searching','sources','sources']);
assert.equal(progress[2].sources,undefined);
assert.deepEqual(progress[3].sources.map(({url,domain})=>({url,domain})),[{url:'https://www.example.gov/data',domain:'example.gov'}]);

const finalOnlyProgress=[];
await generateChart({prompt:'Research the café figures'},{
 key:'test-only',onProgress:event=>finalOnlyProgress.push(event),
 fetcher:async()=>mockResearchStream([
  {type:'response.output_text.delta',delta:'Café'},
  {type:'response.completed',response:streamedResponse},
 ])
});
assert.deepEqual(finalOnlyProgress.map(event=>event.stage),['reading','sources']);
assert.equal(finalOnlyProgress.at(-1).sources.length,1);
await assert.rejects(()=>generateChart({prompt:'Research the café figures'},{
 key:'test-only',onProgress:()=>{},
 fetcher:async()=>mockResearchStream([{type:'response.failed'}])
}),/could not complete/);
await assert.rejects(()=>generateChart({prompt:'Research the café figures'},{
 key:'test-only',onProgress:()=>{},
 fetcher:async()=>mockResearchStream([{type:'response.web_search_call.searching'}])
}),/ended before completing/);
abortResearch.abort();
await assert.rejects(()=>generateChart({prompt:'Research the café figures'},{
 key:'test-only',signal:abortResearch.signal,onProgress:()=>{},
 fetcher:()=>assert.fail('An already canceled request must not contact the provider.')
}),{name:'AbortError'});
const visualProgress=[];
await generateChart({prompt:'Create a chart of the supplied values'},{
 key:'test-only',onProgress:event=>visualProgress.push(event.stage),
 fetcher:async()=>mockResearchStream([{type:'response.completed',response:{status:'completed',
  output:[{content:[{type:'output_text',text:JSON.stringify({message:'Created chart',chart,dataOrigin:'provided',currentDataUse:'none'})}]}],
 }}]),
});
assert.deepEqual(visualProgress,['reading','planning','building','formatting']);

const styleProgress=[];
await generateChart({prompt:'Hide the gridlines',chart},{
 key:'test-only',onProgress:event=>styleProgress.push(event.stage),
 fetcher:async()=>mockResearchStream([{type:'response.completed',response:{status:'completed',
  output:[{content:[{type:'output_text',text:JSON.stringify({message:'Hid gridlines',chart:{...chart,grid:false},dataOrigin:'provided',currentDataUse:'unchanged'})}]}],
 }}]),
});
assert.deepEqual(styleProgress,['reading','formatting']);
console.log('AI progress checks passed: chunked events, retrieved sources, final-only sources, errors and cancellation.');

const {readFile}=await import('node:fs/promises');
const {runInNewContext}=await import('node:vm');
const studioCode=await readFile(new URL('../app.js',import.meta.url),'utf8');
const readHostedChartResponse=runInNewContext(
 studioCode.slice(studioCode.indexOf('async function readHostedChartResponse('),studioCode.indexOf('async function hostedChartAssistant('))+'\nreadHostedChartResponse',
 {TextDecoder},
);
const browserProgress=[];
const browserResult=await readHostedChartResponse(mockResearchStream([
 {type:'progress',stage:'searching'},
 {type:'progress',stage:'sources',sources:[{domain:'example.gov'}]},
 {type:'done',message:'Verified the figures for the café.',chart:null},
]),event=>browserProgress.push(event));
assert.equal(browserResult.message,'Verified the figures for the café.');
assert.deepEqual(browserProgress.map(event=>event.stage),['searching','sources']);
await assert.rejects(()=>readHostedChartResponse(mockResearchStream([{type:'error',error:'Try again soon.'}]),()=>{}),/Try again soon/);
await assert.rejects(()=>readHostedChartResponse(mockResearchStream([{type:'progress',stage:'searching'}]),()=>{}),/ended before the response/);
assert.equal((await readHostedChartResponse(new Response('{"message":"Ready"}',{headers:{'Content-Type':'application/json'}}),()=>{})).message,'Ready');
console.log('Studio streaming checks passed: progress, completion, errors, truncated streams and JSON compatibility.');

const {aiChartElementKey,aiChartMotionTransform}=runInNewContext(
 studioCode.slice(studioCode.indexOf('function aiChartElementKey('),studioCode.indexOf('function replaceAIChart('))+
 '\n({aiChartElementKey,aiChartMotionTransform})',
);
const animatedMark=row=>({dataset:{chartRow:String(row),chartSeries:'0'},localName:'rect',closest:()=>null});
const firstLayout={rows:[['North',20],['South',30]],headers:['Region','Sales']};
const secondLayout={...firstLayout,rows:[['South',40],['North',20]]};
assert.equal(aiChartElementKey(animatedMark(1),firstLayout),aiChartElementKey(animatedMark(0),secondLayout));
assert.notEqual(aiChartElementKey(animatedMark(1),firstLayout),aiChartElementKey(animatedMark(1),secondLayout));
const oldMark={x:40,y:50,width:20,height:60};
const newMark={x:55,y:30,width:30,height:100};
const displayMatrix={a:.5,b:0,c:0,d:.5};
assert.equal(aiChartMotionTransform(oldMark,newMark,displayMatrix),'translate(-40px,0px) scale(0.6666666666666666,0.6)');
assert.equal(aiChartMotionTransform(newMark,newMark,displayMatrix),'');
assert.equal(aiChartMotionTransform(oldMark,{...newMark,height:0},displayMatrix),'');
assert.equal(aiChartMotionTransform(oldMark,newMark,{...displayMatrix,b:.25}),'');
console.log('AI transition checks passed: label-based matching and motion geometry under scaled SVGs.');
