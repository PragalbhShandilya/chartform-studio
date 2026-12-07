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
 message:'I hid the legend.',chart:{...chart,legend:false},dataOrigin:'provided',sources:[],rowSources:[]
},previousChartChat);
assert.deepEqual(changed.chart,{...chart,legend:false});
console.log('Chat response checks passed: conversation in infographic mode, ordinary chart questions, explicit creation and follow-up edits.');
