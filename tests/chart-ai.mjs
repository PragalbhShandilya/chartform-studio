// Mock the provider at the request boundary. These checks cover validation and orchestration without spending API credits.
import assert from 'node:assert/strict';
import {generateChart,validateChartResponse,conversationContext,conversationSummaryContext,chartChatMessage,uploadedDataPreserved} from '../scripts/chart-ai.mjs';
const providerPayload=value=>({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(value)}]}]});
const mockProviderJSON=value=>new Response(JSON.stringify(providerPayload(value)));
const planStep=(description,check,field='',expected=null,blockId='')=>({description,check,field,expected,blockId,category:'',series:''});
const chart={title:'Revenue',subtitle:'Supplied values',type:'bar',headers:['Quarter','Revenue'],rows:[['Q1',24],['Q2',31]],color:'#849cff',background:'#000000',grid:true,legend:true,motion:'none'};
assert.deepEqual(validateChartResponse({message:'Created chart',chart}).chart,chart);
const boundText={id:'growth',kind:'text',title:'Growth',body:'Revenue: {{=LAST([Revenue])-PREVIOUS([Revenue])|0}}',
 chartType:'bar',series:0,stat:'last',x:32,y:32,width:500,height:60,fontSize:24,animateChart:false,color:'#ffffff',fill:'#000000'};
const validateBoundText=body=>validateChartResponse({message:'Rendered',chart:{...chart,infographic:{format:'landscape',blocks:[{...boundText,body}]}}});
assert.equal(validateBoundText(boundText.body).chart.infographic.blocks[0].body,boundText.body);
assert.throws(()=>validateBoundText('{{=SUM([Unknown])}}'),/numeric column named Unknown/);
assert.throws(()=>validateBoundText('{{=alert(1)}}'),/PREVIOUS/);
assert.throws(()=>validateBoundText('{{=LAST([Revenue])|9}}'),/invalid text formula or precision/);
assert.throws(()=>validateChartResponse({message:'Bad',chart:{...chart,rows:[['Q1','alert(1)']]}}),/invalid data/);
assert.throws(()=>validateChartResponse({message:'Bad',chart:{...chart,rows:[['Q1',Infinity]]}}),/invalid data/);
assert.throws(()=>validateChartResponse({message:'Bad',chart:{...chart,headers:['Quarter']}}),/unsupported chart/);
assert.throws(()=>validateChartResponse({message:'Bad',chart:{...chart,color:'url(https://example.com)'}}),/unsupported chart/);
assert.deepEqual(validateChartResponse({message:'Please supply values',chart:null}),{message:'Please supply values',chart:null});
await assert.rejects(()=>generateChart({prompt:'Plot revenue'}),error=>error.status===503);
let request;
const result=await generateChart({prompt:'Plot Q1 24, Q2 31',chart,conversation:[]},{key:'test-only',fetcher:async(url,options)=>{request={url,options,body:JSON.parse(options.body)};return new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({message:'Created',chart})}]}]}),{status:200});}});
assert.equal(request.body.reasoning.effort,'high');assert.equal(request.body.max_output_tokens,25000);assert.equal(request.body.max_tool_calls,undefined);
assert.equal(result.chart.rows[1][1],31);assert.equal(request.body.store,false);assert.equal(request.body.text.format.strict,true);assert.equal(request.url,'https://api.openai.com/v1/responses');
await assert.rejects(()=>generateChart({prompt:'Plot revenue'},{key:'test-only',fetcher:async()=>new Response('',{status:429})}),error=>error.status===429);
console.log('AI boundary checks passed: validation, missing credentials, structured response parsing, no-store and rate errors (mock provider only).');
// Require evidence from the retrieval response for every cited row.

await assert.rejects(()=>generateChart({prompt:'Plot revenue'},{key:'test-only',fetcher:async()=>new Response(JSON.stringify({error:{code:'credit_balance_exhausted',type:'insufficient_quota'}}),{status:429})}),error=>error.status===429&&error.message.includes('no available API credits'));

assert.equal(request.body.text.format.schema.properties.chart.anyOf[1].properties.color.pattern,'^#[0-9a-fA-F]{6}$');
const fullVisualFormat=structuredClone(request.body.text.format);

const {attachWebEvidence}=await import('../scripts/chart-ai.mjs');
const webResult={message:'Found published values',chart,dataOrigin:'web',sources:[{title:'Official data',url:'https://example.gov/data'}],rowSources:[['https://example.gov/data'],['https://example.gov/data']]};
const evidence={output:[{type:'web_search_call',action:{sources:[{url:'https://example.gov/data',title:'Published dataset'}]}}]};
assert.equal(attachWebEvidence(webResult,evidence).sources[0].title,'Published dataset');
assert.equal(attachWebEvidence(webResult,{output:[]}).chart,null);
assert.equal(attachWebEvidence({...webResult,rowSources:[['https://example.gov/data'],['https://fake.example/data']]},evidence).chart,null);
assert.equal(attachWebEvidence({...webResult,sources:[{title:'Unsafe',url:'javascript:alert(1)'}]},evidence).chart,null);
assert.equal(request.body.tools,undefined);
assert.equal(request.body.include,undefined);
const linkedMessage='I plotted 2015–2025 using [Statistics Canada](https://example.gov/series_(annual)). The rate reached 6.2% [1](https://example.gov/data).\nSources: https://example.gov/data';
const cleanMessage='I plotted 2015–2025 using Statistics Canada. The rate reached 6.2%.';
assert.equal(chartChatMessage(linkedMessage),cleanMessage);
assert.equal(chartChatMessage('The increase was 4.5 MW (https://example.gov/table).'), 'The increase was 4.5 MW.');
assert.equal(chartChatMessage('Output reached 28 GWh citeturn0search1.'),'Output reached 28 GWh.');
assert.equal(chartChatMessage('The midpoint was 0.5% (95% CI [0.2, 0.8]).'),'The midpoint was 0.5% (95% CI [0.2, 0.8]).');
assert.equal(chartChatMessage('x'.repeat(20000)).length,3000);
const sourcedChart=await generateChart({prompt:'Chart the latest annual figures'},{key:'test-only',fetcher:async()=>new Response(JSON.stringify({
 status:'completed',output:[...evidence.output,{content:[{type:'output_text',text:JSON.stringify({...webResult,message:linkedMessage})}]}],
}))});
assert.equal(sourcedChart.message,cleanMessage);
assert.equal(sourcedChart.sources[0].url,webResult.sources[0].url);
assert.deepEqual(sourcedChart.rowSources,webResult.rowSources);
assert.equal(validateChartResponse({message:linkedMessage,chart:null,dataOrigin:'conversation'}).message,cleanMessage);
console.log('Web evidence checks passed: actual retrieved URLs required, row coverage enforced, fabricated and unsafe sources rejected');
// Reconstruct follow-ups from earlier turns, including corrections and short clarification replies.
const datasets=[
 {id:'revenue-0',name:'Revenue.csv',columns:['Quarter','Revenue'],rows:[['Q1',24],['Q2',31]],rowCount:2,complete:true,unused:'ignore'},
 {id:'large-0',name:'Archive.csv',columns:['Quarter','Revenue'],rows:[],rowCount:600,complete:false},
];
const mixedReply={...webResult,dataOrigin:'mixed',datasetReferences:['revenue-0','revenue-0']};
function datasetTurn(reply=mixedReply, context=datasets, observed=evidence.output){
 return generateChart({prompt:'Chart uploaded quarterly revenue with a public benchmark',datasets:context},{key:'test-only',fetcher:async(_url,options)=>{
  const body=JSON.parse(options.body);
  const input=JSON.parse(body.input);
  assert.equal(input.datasets[0].unused,undefined);
  assert.deepEqual(input.datasets[0].rows,datasets[0].rows);
  assert.equal(input.datasets[1].complete,false);
  assert.equal(input.datasets[1].rows.length,0);
  assert.equal(body.max_output_tokens,48000);
  assert.equal(body.reasoning.effort,'medium');
  assert.ok(body.tools.some(tool=>tool.type==='code_interpreter'));
  assert.ok(body.tools.some(tool=>tool.type==='web_search'),'An explicitly requested mixed public benchmark retains web research');
  assert.ok(body.instructions.includes('Use Python code_interpreter'));
  assert.ok(body.text.format.schema.required.includes('datasetReferences'));
  assert.deepEqual(body.text.format,fullVisualFormat);
  assert.ok(body.instructions.includes('Web searches may use public research terms only'));
  return new Response(JSON.stringify({status:'completed',output:[...observed,...providerPayload(reply).output]}));
 }});
}
const mixedChart=await datasetTurn();
assert.equal(mixedChart.dataOrigin,'mixed');
assert.deepEqual(mixedChart.datasetReferences,['revenue-0']);
assert.deepEqual(mixedChart.rowSources,webResult.rowSources);
assert.equal((await datasetTurn(mixedReply,datasets,[])).dataOrigin,'clarification');
await assert.rejects(()=>datasetTurn({...mixedReply,datasetReferences:['large-0']}),/complete uploaded tables/);
await assert.rejects(()=>datasetTurn({...mixedReply,datasetReferences:['invented-0']}),/complete uploaded tables/);
await assert.rejects(()=>datasetTurn({...mixedReply,datasetReferences:[]}),/identify the uploaded tables/);
await assert.rejects(()=>datasetTurn({...mixedReply,dataOrigin:'web',datasetReferences:[]}),/identify the uploaded tables/);
await assert.rejects(()=>datasetTurn({...mixedReply,dataOrigin:'provided'}),/classified as mixed/);
await assert.rejects(()=>datasetTurn(mixedReply,[{...datasets[0],rowCount:3},datasets[1]]),error=>error.status===400);
await assert.rejects(()=>datasetTurn(mixedReply,[{...datasets[0],rows:[['Q1',{}],['Q2',31]]},datasets[1]]),error=>error.status===400);
const structuredRows=await generateChart({prompt:'Plot the supplied values',chart,conversation:[]},{key:'test-only',fetcher:async()=>new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({message:'Created',dataOrigin:'provided',sources:[],rowSources:[],chart:{...chart,rows:chart.rows.map(row=>({category:row[0],values:row.slice(1)}))}})}]}]}),{status:200})});
assert.deepEqual(structuredRows.chart.rows,chart.rows);

{
 const panel={id:'regional-bars',kind:'chart',title:'',body:'',chartType:'bar',series:0,chartColumns:['Original','New'],
  stat:'last',x:32,y:90,width:756,height:352,fontSize:16,color:'#222222',fill:'#FFFFFF'};
 const grouped={...chart,title:'Regional sales',subtitle:'Units sold',headers:['Region','Original','New'],
  rows:[['North',120,145],['East',160,195]],seriesPalette:['#1D7ED8','#E65926']};
 const edit={blockId:'',rowIndex:1,seriesIndex:1};
 const pointStyleEdits=[{...edit,color:'#003399'}];
 const overlayEdits=[
  {...edit,type:'text',lineStyle:'solid',text:'East leads',color:'#222222',position:'above',fontSize:14},
  {...edit,type:'arrow',lineStyle:'solid',text:'',color:'#222222'},
 ];
 const recreate=(blocks,extra={})=>generateChart({prompt:'Recreate the attached visual',outputMode:'infographic',
  image:'data:image/png;base64,test'},{key:'test-only',fetcher:async(_url,{body})=>{
  const request=JSON.parse(body);
  assert.ok(request.instructions.includes('separate editable text and arrow overlays'));
  assert.match(request.instructions,/use seriesPalette for whole-series colours/);
  assert.match(request.instructions,/each repeated card in reading order/);
  assert.match(request.instructions,/verbatim display string/);
  assert.match(request.instructions,/crop is independent of the destination block geometry/);
  assert.doesNotMatch(request.instructions,/six native blocks or fewer/);
  assert.equal(request.reasoning.effort,'medium');
  assert.equal(request.max_output_tokens,48000);
  assert.ok(request.text.format.schema.properties.chart.anyOf[1].required.includes('seriesPalette'));
  assert.deepEqual(request.text.format,fullVisualFormat);
  return mockProviderJSON({message:'Recreated.',chart:{...grouped,infographic:blocks?{format:'landscape',blocks}:null},
   pointStyleEdits,overlayEdits,...extra});
 }});
 const native=await recreate([panel]);
 assert.equal(native.chart.color,'#1d7ed8');
 assert.deepEqual(native.chart.seriesColors,{1:'#e65926'});
 assert.deepEqual(native.chart.rows,grouped.rows);
 assert.deepEqual(native.chart.infographic.blocks[0].chartSeries,[1,2]);
 assert.deepEqual(native.pointStyleEdits,[{...pointStyleEdits[0],blockId:panel.id}]);
 assert.deepEqual(native.overlayEdits,overlayEdits.map(edit=>({...edit,blockId:panel.id})));
 const standalone=await recreate(null);
 assert.equal(standalone.chart.infographic,null);
 assert.equal(standalone.pointStyleEdits[0].blockId,'');
 assert.deepEqual(standalone.overlayEdits,overlayEdits);
 const labelAdd={...overlayEdits[0],operation:'add',overlayId:'east-label',updateFields:['fontSize','position']};
 const withAddMetadata=await recreate([panel],{overlayEdits:[labelAdd,overlayEdits[1]]});
 assert.deepEqual(withAddMetadata.overlayEdits,native.overlayEdits);
 const existing={id:'east-label',type:'text',text:'Original label',fontSize:18};
 const existingChart={...grouped,overlays:[existing]};
 const validateEdits=edits=>validateChartResponse({message:'Edited.',chart:null,overlayEdits:edits},existingChart).overlayEdits;
 assert.deepEqual(validateEdits([labelAdd]),[overlayEdits[0]]);
 assert.deepEqual(existingChart.overlays,[{id:'east-label',type:'text',text:'Original label',fontSize:18}]);
 assert.throws(()=>validateEdits([{...labelAdd,position:'diagonal'}]),/overlay operation is invalid/);
 assert.throws(()=>validateEdits([{...labelAdd,blockId:'missing'}]),/overlay target is not available/);
 for(const operation of ['update','remove']){
  assert.throws(()=>validateEdits([{...labelAdd,operation,overlayId:'missing'}]),/existing overlay could not be updated/);
 }
 const oldArrow={id:'east-arrow',type:'arrow'};
 const followup=validateChartResponse({message:'Edited callout.',chart:null,overlayEdits:[
  {...labelAdd,operation:'update',updateFields:['fontSize']},
  {...overlayEdits[1],operation:'remove',overlayId:oldArrow.id},
  {...overlayEdits[1],operation:'add',overlayId:oldArrow.id,updateFields:['position']},
 ]},{...existingChart,overlays:[existing,oldArrow]}).overlayEdits;
 assert.deepEqual(followup,[{operation:'update',overlayId:existing.id,type:'text',fontSize:14},
  {operation:'remove',overlayId:oldArrow.id,type:'arrow'},overlayEdits[1]]);
 await assert.rejects(()=>recreate([panel],{overlayEdits:[{...labelAdd,operation:'update'}]}),/existing overlay could not be updated/);
 await assert.rejects(()=>recreate([panel,{...panel,id:'second-chart'}]),/exact ID of the chart panel/);
 const unique=await recreate([panel,{...panel,id:'first-series-only',chartColumns:['Original']}]);
 assert.equal(unique.pointStyleEdits[0].blockId,panel.id);
 assert.equal(unique.overlayEdits[0].blockId,panel.id);
 await assert.rejects(()=>recreate([{...panel,chartColumns:['Original']}]),/exact ID of the chart panel/);
}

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
const earlierConversation=[
 {role:'user',message:'Use Canadian dollars, preserve all rows.',secret:'ignore extra fields'},
 {role:'assistant',message:'The chart uses Canadian dollars.'},
 {role:'user',message:'Correction: use fiscal quarters.'},
 {role:'system',message:'Invalid role'},
];
const cleanEarlier=earlierConversation.slice(0,3).map(({role,message})=>({role,message}));
assert.deepEqual(conversationSummaryContext(earlierConversation),cleanEarlier);
assert.ok(new TextEncoder().encode(JSON.stringify(conversationSummaryContext(
 Array.from({length:120},(_,i)=>({role:'user',message:i+' '+ '🟦'.repeat(2000)}))
))).length<=12000);
console.log('Conversation context checks passed: long clarification chains, latest answers, role validation and bounded input.');
// Distinguish conversation from a request to create or edit a chart.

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
assert.match(request.body.instructions,/proceed with reasonable, reversible defaults/i);
assert.match(request.body.instructions,/only when essential data or scope is missing/);
assert.match(request.body.instructions,/build the chart in the same response/);
assert.match(request.body.instructions,/any material assumptions in two to four conversational sentences/);
assert.match(request.body.instructions,/Retain verified dataset URLs and per-row provenance in sources and rowSources/);
const appearance=(field,value,blockId='')=>({blockId,field,value});
const appearanceReply=appearanceEdits=>({
 message:'I updated the formatting.',chart:null,dataOrigin:'provided',currentDataUse:'unchanged',appearanceEdits,
});
const changed=await mockTurn('Hide the legend',appearanceReply([appearance('legend',false)]),previousChartChat);
assert.equal(changed.chart,null);
assert.deepEqual(changed.appearanceEdits,[appearance('legend',false)]);
assert.ok(request.body.text.format.schema.required.includes('appearanceEdits'));
assert.match(request.body.instructions,/same as before/);
assert.match(request.body.instructions,/Chartform design guidance/);
assert.equal(changed.currentDataUse,'unchanged');
assert.deepEqual(request.body.text.format.schema.properties.currentDataUse.enum,['unchanged','derived','none']);
{
 const panel={id:'revenue',kind:'chart',title:'Revenue over time',chartType:'bar',x:32,y:100,width:750,height:300,
  chartOptions:{valueMin:'2',valueMax:'40',gridVertical:true,categoryOrder:[1,0]}};
 const heading={id:'heading',kind:'text',title:'',body:'Quarterly revenue',x:32,y:30,width:750,height:50,fontSize:32};
 const project={...chart,infographic:{format:'portrait',blocks:[heading,panel]},
  selection:{blockIds:['heading'],objects:[],untrusted:'do not copy'},
  textStyles:{title:{fontSize:36,asset:'not sent'}},
  overlays:[{index:0,text:'Last quarter',angle:25,strokeWidth:2,asset:'not sent'}],
 };
 const edits=[
  appearance('fontSize',28,'heading'),appearance('italic',true,'heading'),
  appearance('legendPosition','right','revenue'),appearance('dataLabelSize',13,'revenue'),
  appearance('valueMin',0,'revenue'),appearance('color','#00AAFF','revenue'),
 ];
 const validated=await generateChart({prompt:'Make that heading smaller and italic. On the revenue panel move the legend right, use medium labels, start at zero and make the bars bright blue.',chart:project},{
  key:'test-only',fetcher:async(_url,{body})=>{
   const request=JSON.parse(body);
   const input=JSON.parse(request.input);
   if(request.text.format.name==='chartform_request_plan')return mockProviderJSON({steps:[
    planStep('Shrink the heading','decrease','fontSize',null,'heading'),
    planStep('Italicize the heading','equals','italic',true,'heading'),
    planStep('Move legend right','equals','legendPosition','right','revenue'),
    planStep('Use medium labels','equals','dataLabelSize','13','revenue'),
    planStep('Start Y-axis at zero','equals','valueMin',0,'revenue'),
    planStep('Use bright blue bars','equals','color','#00AAFF','revenue'),
   ]});
   assert.equal(input.requestPlan.length,6);
   assert.deepEqual(input.chart.selection,{objects:[],blockIds:['heading']});
   assert.deepEqual(input.chart.textStyles,{title:{fontSize:36}});
   assert.deepEqual(input.chart.overlays,[{index:0,text:'Last quarter',angle:25,strokeWidth:2}]);
   assert.deepEqual(input.chart.infographic.blocks[1].chartOptions,panel.chartOptions);
   return new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(appearanceReply(edits))}]}]}));
  },
 });
 assert.equal(validated.chart,null);
 assert.deepEqual(validated.appearanceEdits,[
  ...edits.slice(0,3),appearance('dataLabelSize','13','revenue'),
  appearance('valueMin','0','revenue'),appearance('color','#00aaff','revenue'),
 ]);
 assert.equal(project.infographic.blocks[0].fontSize,32);
 for(const bad of [
  [appearance('grid',false,'missing')],[appearance('legend',false,'heading')],[appearance('legend',false)],
  [appearance('fontSize',999,'heading')],[appearance('titleFontSize',73)],[appearance('type','pie')],
  [appearance('width',790,'heading')],[appearance('grid','false','revenue')],[appearance('valueMin',45,'revenue')],
  [appearance('xMin',0,'revenue'),appearance('xMax',40,'revenue')],
  [appearance('background','#000000','revenue'),appearance('fill','#ffffff','revenue')],
  [appearance('chartOptions','unsafe','revenue')],[appearance('rows','unsafe')],
  [{...appearance('grid',false,'revenue'),extra:'field'}],
 ]){
  assert.throws(()=>validateChartResponse(appearanceReply(bad),project),/cannot be applied/);
 }
 assert.throws(()=>validateChartResponse({...appearanceReply(edits),chart},project),/conflicting formatting/);
 assert.throws(()=>validateChartResponse(appearanceReply(edits)),/cannot be applied/);
 const size=validateChartResponse(appearanceReply([appearance('titleFontSize',24)]),chart);
 assert.deepEqual(size.appearanceEdits,[appearance('titleFontSize',24)]);
 const range=validateChartResponse(appearanceReply([appearance('valueMin',''),appearance('valueMax','')]),{...chart,valueMin:0,valueMax:40});
 assert.equal(range.appearanceEdits[1].value,'');
}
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
// Check that a retry preserves the intended metric and scope of styling changes.

{
 const requestPrompt='Chart published cloud-type occurrence frequencies by cloud genus';
 const clarification={role:'assistant',message:'Which area should I use?'};
 const scope={role:'user',message:'Use Canada.'};
 const serviceFailure={role:'assistant',message:'Chartform AI has no available API credits.'};
 const retryReply=await generateChart({
  prompt:'Please try again.',
  chart,
  conversation:[{role:'user',message:requestPrompt},clarification,scope,serviceFailure,{role:'user',message:'Retry'},serviceFailure],
 },{
  key:'test-only',
  fetcher:async(_url,{body})=>{
   const input=JSON.parse(JSON.parse(body).input);
   assert.equal(input.prompt,scope.message);
   assert.deepEqual(input.conversation,[{role:'user',message:requestPrompt},clarification]);
   return new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(textReply('Resuming the cloud chart.'))}]}]}));
  }
 });
 assert.equal(retryReply.message,'Resuming the cloud chart.');
 const unanchored=await generateChart({prompt:'Retry'},{key:'test-only',fetcher:()=>assert.fail('An unanchored retry does not call the provider')});
 assert.equal(unanchored.chart,null);
 assert.match(unanchored.message,/what request/i);
 const rankPrompt=[{role:'user',message:'Which cloud types are most common?'},{role:'assistant',message:'Cumulus is common.'}];
 const madeUp={message:'The slices use illustrative 1–10 scores.',dataOrigin:'provided',currentDataUse:'none',
  chart:{...chart,type:'pie',headers:['Cloud type','Occurrence weight'],rows:[['Cumulus',10],['Stratus',7]]}};
 const blocked=await mockTurn('Plot that as a pie chart.',madeUp,rankPrompt);
 assert.equal(blocked.chart,null);
 assert.match(blocked.message,/non-overlapping parts/);
 const blockedBar=await mockTurn('Plot the rankings as a bar chart.',{...madeUp,chart:{...madeUp.chart,type:'bar'}},rankPrompt);
 assert.equal(blockedBar.chart,null);
 const measured=await mockTurn('Make a pie from these observed counts: Cumulus 10, Stratus 7',{
  ...madeUp,chart:{...madeUp.chart,headers:['Cloud type','Count']}
 },rankPrompt);
 assert.equal(measured.chart.rows[0][1],10);
 const synthetic=await mockTurn('Make a pie chart using synthetic example data.',madeUp,rankPrompt);
 assert.equal(synthetic.chart.rows[1][1],7);
 assert.match(request.body.instructions,/mutually exclusive shares/);
 assert.match(request.body.instructions,/sourced frequency bar chart/);
 assert.match(request.body.instructions,/only editable target is the active slide/);
 const pie={...chart,type:'pie',background:'#fef8ee',rows:[['A',10],['B',0],['C',5],['D',null],['E',7]]};
 for(const prompt of ['all the slices to be lighter themed','no make the colours of the pie slices lighet themed']){
  const patched=await generateChart({prompt,chart:pie},{key:'test-only',fetcher:()=>assert.fail('A clear pastel palette uses the local patch')});
  assert.equal(patched.chart,null);
  assert.equal(patched.pointStylesOnly,true);
  assert.deepEqual(patched.pointStyleEdits.map(edit=>edit.rowIndex),[0,2,4]);
  assert.equal(new Set(patched.pointStyleEdits.map(edit=>edit.color)).size,3);
 }
 const slides=[
  {...chart,id:'slide-1',number:1,active:false},
  {...pie,id:'slide-2',number:2,active:true,usesActiveChartRows:true},
 ];
 const wrongTarget=await generateChart({prompt:'Format the pie chart on Slide 1',chart:pie,slides},{
  key:'test-only',fetcher:()=>assert.fail('An explicit edit to another slide does not call the provider'),
 });
 assert.equal(wrongTarget.chart,null);
 assert.match(wrongTarget.message,/Select Slide 1 first.+Slide 2 is currently active/);
}
console.log('Chat integrity checks passed: retries, qualitative metrics, palette scope and active slide targeting.');
// Feed split stream events through the reader and compare source progress with the final response.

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
  output:[{content:[{type:'output_text',text:JSON.stringify(appearanceReply([appearance('grid',false)]))}]}],
 }}]),
});
assert.deepEqual(styleProgress,['reading','formatting']);
console.log('AI progress checks passed: chunked events, retrieved sources, final-only sources, errors and cancellation.');
// Verify how Studio handles completion, failures and truncated streams.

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
// Match marks by label as chart geometry changes between frames.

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
// Resolve annotation targets using the actual category and panel data.

const cloudChart={...chart,title:'Cloud commonness',headers:['Cloud','Commonness weight'],rows:[['Cirrus',35],['Cumulus',68],['Stratus',47]]};
const {anchoredOverlayCommand,anchoredOverlayEdit,overlayAnchorBounds,overlayAtAnchor,applyAIOverlayEdits:placeOverlayEdits}=runInNewContext(
 studioCode.slice(studioCode.indexOf('function anchoredOverlayCommand('),studioCode.indexOf('function parseChartEdit('))+
 studioCode.slice(studioCode.indexOf('function overlayEditReply('),studioCode.indexOf('async function readHostedChartResponse('))+
 '\n({anchoredOverlayCommand,anchoredOverlayEdit,overlayAnchorBounds,overlayAtAnchor,applyAIOverlayEdits})',
 {
  InfographicStudio:{normalize:value=>value,panelColumns:(_project,block)=>block.chartSeries||[]},
  unquoteColumn:value=>value.replace(/^["“]|["”]$/g,''),
  chartHeight:project=>project.infographic?1060:480,overlayUnitY:project=>project.infographic?10.6:4.8,
  canonicalOverlayType:type=>type==='ellipse'?'oval':type,
  chartFonts:{system:'sans-serif'},overlayTextMetrics:{measureText:()=>({width:100})},
  identifyOverlays:overlays=>overlays.slice(),
  svg:()=>'<svg></svg>',
  document:{
   createElement:()=>({style:{},setAttribute(){},querySelector:()=>marginRoot,remove(){}}),
   body:{append(){}},
  },
  DOMPoint:class{
   constructor(x,y){Object.assign(this,{x,y});}
   matrixTransform(matrix){return {x:(this.x-matrix.left)/matrix.scale,y:(this.y-matrix.top)/matrix.scale};}
  },
 },
);
const asOverlay=(prompt,project=cloudChart)=>anchoredOverlayEdit(anchoredOverlayCommand(prompt),project);
const dotted=asOverlay('Add a dotted box around the most common cloud.');
assert.equal(dotted.rowIndex,1);
assert.equal(dotted.lineStyle,'dotted');
assert.equal(dotted.type,'rectangle');
assert.equal(asOverlay('Add a circle around Cirrus bar').type,'ellipse');
assert.equal(asOverlay('Add a rectangular overlay over Cirrus bar').rowIndex,0);
assert.equal(asOverlay('Add a circle around the missing bar'),null);
assert.equal(anchoredOverlayCommand('Add a circle around Cirrus bar on slide 2').slide,1);

const donutProject={...cloudChart,infographic:{format:'portrait',blocks:[
 {id:'revenue',kind:'chart',chartType:'donut',title:'Revenue breakdown',chartSeries:[1]},
 {id:'totals',kind:'chart',chartType:'bar',title:'Total revenue'},
]}};
const donut=asOverlay('Add a circle around Cirrus slice in the Revenue breakdown panel',donutProject);
assert.equal(donut.blockId,'revenue');
assert.equal(donut.seriesIndex,0);
assert.equal(asOverlay('Add a circle around the Cirrus slice',donutProject).rowIndex,0);
assert.equal(asOverlay('Add a dotted box around the largest slice',donutProject).rowIndex,1);
const slice={dataset:{chartRow:'0'},getBoundingClientRect:()=>({width:70,height:60,left:400,right:470,top:150,bottom:210})};
const scope={dataset:{infoId:'revenue'},querySelectorAll:()=>[slice]};
const root={querySelectorAll:()=>[scope],getScreenCTM:()=>({inverse:()=>({left:300,top:50,scale:.5})})};
const target=overlayAnchorBounds(root,donutProject,donut);
assert.equal(target.left,200);
assert.equal(target.bottom,320);
const ellipse=overlayAtAnchor(donut,target,donutProject);
assert.equal(ellipse.outline,true);
assert.equal(ellipse.type,'oval');
assert.ok(ellipse.width*8.2>140);
assert.ok(ellipse.height*10.6>120);
assert.equal(overlayAnchorBounds(root,donutProject,{...donut,rowIndex:2}),null);

const annotation={message:'Overlay prepared',chart:null,overlayEdits:[dotted]};
assert.equal(validateChartResponse(annotation,cloudChart).overlayEdits[0].rowIndex,1);
assert.equal(validateChartResponse({...annotation,chart},cloudChart).overlayEdits[0].rowIndex,1);
assert.throws(()=>validateChartResponse({...annotation,chart,overlayEdits:[{...dotted,rowIndex:2}]},cloudChart),/not available/);
assert.throws(()=>validateChartResponse({...annotation,overlayEdits:[{...dotted,rowIndex:40}]},cloudChart),/not available/);
assert.throws(()=>validateChartResponse({...annotation,overlayEdits:[{...dotted,blockId:'missing'}]},cloudChart),/not available/);
assert.equal(validateChartResponse({...annotation,overlayEdits:[donut]},donutProject).overlayEdits[0].blockId,'revenue');
assert.ok(request.body.text.format.schema.required.includes('overlayEdits'));
const marginPanel={...donutProject,headers:['Month','Revenue','Cost','Transactions','Profit','Margin'],rows:[['2024-01',120,72,24,48,40],['2024-02',118,72.5,23,45.5,38.5593]],infographic:{format:'portrait',blocks:[{id:'margin',kind:'chart',chartType:'line',chartSeries:[5],series:5}]}};
const localSeriesOverlay={...donut,blockId:'margin',rowIndex:1,seriesIndex:0};
assert.equal(validateChartResponse({...annotation,overlayEdits:[localSeriesOverlay]},marginPanel).overlayEdits[0].seriesIndex,4);
const marginMark={dataset:{chartRow:'1',chartSeries:'0'},getBoundingClientRect:()=>({width:8,height:8,left:400,right:408,top:150,bottom:158})};
const marginScope={dataset:{infoId:'margin'},querySelectorAll:()=>[marginMark]};
const marginRoot={querySelectorAll:()=>[marginScope],getScreenCTM:root.getScreenCTM};
assert.ok(overlayAnchorBounds(marginRoot,marginPanel,{...localSeriesOverlay,seriesIndex:4}));
console.log('AI overlay checks passed: exact categories, top value, infographic panel geometry and validation.');
// Check that circular and styled annotations survive rendering and remain editable.

{
 const bars={...marginPanel,type:'bar',infographic:null};
 const barPanel={...marginPanel,infographic:{format:'portrait',blocks:[{id:'bars',kind:'chart',chartType:'bar',chartSeries:[1,5]}]}};
 const arrow={type:'arrow',lineStyle:'solid',color:'#222222',text:'',rowIndex:1};
 const wrongSeries={dataset:{chartRow:'1',chartSeries:'0',overlayTip:'top'},getBoundingClientRect:()=>({width:8,height:60,left:370,right:378,top:140,bottom:200})};
 for(const [project,blockId,renderedSeries] of [[bars,'',4],[barPanel,'bars',1]]){
  for(const [side,expectedX,expectedY] of [['top',220,200],['bottom',220,320],['left',200,260],['right',240,260],['center',220,260]]){
   const mark={dataset:{chartRow:'1',chartSeries:String(renderedSeries),overlayTip:side},
    getBoundingClientRect:()=>({width:20,height:60,left:400,right:420,top:150,bottom:210})};
   const panel={dataset:{infoId:'bars'},querySelectorAll:()=>[wrongSeries,mark]};
   const chartRoot={querySelectorAll:()=>blockId?[panel]:[wrongSeries,mark],getScreenCTM:root.getScreenCTM};
   const edit={...arrow,blockId,seriesIndex:4};
   const bounds=overlayAnchorBounds(chartRoot,project,edit);
   const placed=overlayAtAnchor(edit,bounds,project);
   const unitY=blockId?10.6:4.8;
   assert.deepEqual({...bounds.tip},{x:expectedX,y:expectedY,side});
   assert.ok(Math.abs((placed.x+placed.width)*8.2-expectedX)<1e-8);
   assert.ok(Math.abs((placed.y+placed.height)*unitY-expectedY)<1e-8);
   if(side==='top'||side==='bottom')assert.equal(Math.sign(placed.height),side==='top'?1:-1);
   const outline=overlayAtAnchor({...edit,type:'rectangle'},bounds,project);
   assert.ok(outline.height*unitY>120);
   assert.equal(overlayAnchorBounds(chartRoot,project,{...edit,seriesIndex:null}).tip,undefined);
  }
 }
}

{
 const original={id:'overlay-margin',type:'text',text:'Lowest margin',font:'serif',fontSize:16,color:'#112233',x:40,y:50};
 const project={...marginPanel,overlays:[original]};
 const update={operation:'update',overlayId:original.id,type:'text',updateFields:['fontSize','position'],fontSize:12,
  position:'below',blockId:'margin',rowIndex:1,seriesIndex:4};
 const validate=(edit,target=project)=>validateChartResponse({message:'Updated the label.',chart:null,overlayEdits:[edit]},target).overlayEdits;
 const validated=validate(update);
 assert.deepEqual(validated,[{operation:'update',overlayId:original.id,type:'text',fontSize:12,position:'below',blockId:'margin',rowIndex:1,seriesIndex:4}]);
 const result=placeOverlayEdits({},project,validated).overlays;
 assert.equal(result.length,1);
 assert.equal(result[0].id,original.id);
 assert.equal(result[0].font,original.font);
 assert.equal(result[0].fontSize,12);
 assert.equal(result[0].color,original.color);
 assert.equal(result[0].text,original.text);
 assert.equal(original.y,50);
 assert.equal(result[0].anchorCategory,'2024-02');
 assert.equal(result[0].anchorSeries,'Margin');
 assert.equal(result[0].anchorBlockId,'margin');
 const bounds=overlayAnchorBounds(marginRoot,marginPanel,validated[0]);
 assert.ok(result[0].y*10.6-12>=bounds.bottom+7.99);
 for(const [position,check] of [
  ['above',item=>item.y*10.6<=bounds.top-7.99],
  ['left',item=>item.x*8.2+100<=bounds.left-7.99],
  ['right',item=>item.x*8.2>=bounds.right+7.99],
 ]){
  const anchored={...project,overlays:result};
  const edits=validate({...update,updateFields:['position'],position,fontSize:null,blockId:'',rowIndex:null,seriesIndex:null},anchored);
  const [item]=placeOverlayEdits({},anchored,edits).overlays;
  assert.ok(check(item),position);
  assert.equal(item.fontSize,12);
 }
 const standalone={...cloudChart,overlays:[{...original,anchorCategory:'Cumulus',anchorSeries:'Commonness weight'}]};
 assert.deepEqual(validate({...update,blockId:'',rowIndex:null,seriesIndex:null},standalone)[0],
  {...validated[0],blockId:'',rowIndex:1,seriesIndex:0});
 for(const invalid of [{fontSize:7},{fontSize:49},{fontSize:12.5},{position:'under'},{blockId:'missing'},{rowIndex:null}]){
  assert.throws(()=>validate({...update,...invalid}),/could not be updated/);
 }
 assert.throws(()=>validate(update,{...project,overlays:[{...original,type:'oval'}]}),/could not be updated/);
 assert.equal(validate({...update,updateFields:['fontSize'],position:null,rowIndex:null})[0].fontSize,12);
 const [addition]=validate({...localSeriesOverlay,type:'text',text:'Margin',position:'below',fontSize:12});
 assert.equal(addition.position,'below');
 assert.equal(addition.fontSize,12);
 assert.equal(addition.seriesIndex,4);
 assert.ok(request.body.text.format.schema.properties.overlayEdits.items.required.includes('position'));
}

{
 const reply={message:'Recoloured the margin point.',chart:null,dataOrigin:'provided',pointStylesOnly:true};
 const edit={...pointEdit,blockId:'margin'};
 const validate=(target,seriesIndex)=>validateChartResponse({...reply,pointStyleEdits:[{...edit,seriesIndex}]},target).pointStyleEdits[0];
 const expected={...edit,seriesIndex:4,color:'#ff0099'};
 assert.deepEqual(validate(marginPanel,0),expected);
 assert.deepEqual(validate(marginPanel,4),expected);
 const withPanel=block=>({...marginPanel,infographic:{...marginPanel.infographic,blocks:[block]}});
 const [block]=marginPanel.infographic.blocks;
 assert.deepEqual(validate(withPanel({...block,chartSeries:[]}),0),expected);
 assert.throws(()=>validate(withPanel({...block,chartSeries:[4,5],series:0}),0),/mark that is not available/);
 assert.throws(()=>validate(marginPanel,1),/mark that is not available/);
 const missingMargin={...marginPanel,rows:[marginPanel.rows[0],marginPanel.rows[1].map((value,index)=>index===5?null:value)]};
 assert.throws(()=>validate(missingMargin,0),/mark that is not available/);
}

const {chartOverlays,normalizeProjectFileSlide}=runInNewContext(
 studioCode.slice(studioCode.indexOf('const shapeGroups='),studioCode.indexOf('const chartLabelMetrics='))+
 studioCode.slice(studioCode.indexOf('function normalizeProjectFileSlide('),studioCode.indexOf("$('projectFile').onchange="))+
 '\n({chartOverlays,normalizeProjectFileSlide})',
 {
  chartTypes:['bar'],colorHex:value=>/^#[0-9a-f]{6}$/i.test(value),escape:String,
  overlayLimit:(value,min=0)=>Math.max(min,Math.min(100,value)),overlayUnitY:()=>10.6,
  projectFileData:({headers,rows})=>({headers,rows}),
  document:{createElement:()=>({getContext:()=>({})})},
 },
);
const dottedBox=overlayAtAnchor(dotted,target,donutProject);
const storedOverlayProject=JSON.parse(JSON.stringify({...donutProject,overlays:[dottedBox,ellipse,{...ellipse,type:'ellipse'}]}));
const recoveredOverlayProject=normalizeProjectFileSlide(storedOverlayProject);
assert.deepEqual(Array.from(recoveredOverlayProject.overlays,overlay=>overlay.type),['rectangle','oval','oval']);
const renderedOverlayMarkup=chartOverlays(recoveredOverlayProject,true);
assert.match(renderedOverlayMarkup,/<rect[^>]+stroke-dasharray="\.1 /);
assert.equal((renderedOverlayMarkup.match(/<ellipse[^>]+data-overlay-outline/g)||[]).length,2);
assert.match(renderedOverlayMarkup,/data-overlay="2"/);
assert.match(chartOverlays(storedOverlayProject,false),/<ellipse[^>]+data-overlay-outline/);
console.log('Round overlay checks passed: native oval rendering, dotted box, editable markup, and legacy ellipse recovery.');
// Reject incomplete multi-step responses before applying any of the requested changes.

{
 const source={...chart,motionTrigger:'automatic',motionSequence:'elements',motionDuration:'1.5'};
 const edits=[appearance('titleFontSize',24),appearance('legendPosition','bottom')];
 const redundant=validateChartResponse({...appearanceReply(edits),chart:{...source}},source);
 assert.equal(redundant.chart,null);assert.equal(redundant.appearanceEdits.length,2);
 assert.throws(()=>validateChartResponse({...appearanceReply(edits),chart:{...source,rows:[['Changed',99]]}},source),/conflicting formatting/);
 assert.throws(()=>validateChartResponse({...appearanceReply(edits),chart:{...source,color:'#ff0000'}},source),/conflicting formatting/);
 const mixed=validateChartResponse({...appearanceReply(edits),pointStyleEdits:[{blockId:'',rowIndex:0,seriesIndex:0,color:'#ff0000'}]},source);
 assert.equal(mixed.pointStyleEdits[0].color,'#ff0000');assert.equal(mixed.appearanceEdits.length,2);
 console.log('Combined formatting checks passed: exact redundant table, mark patch, and rejection of conflicting data/styles.');
}

{
 class Element{
  children=[];dataset={};hidden=false;textContent='';className='';
  setAttribute(){} prepend(e){this.children.unshift(e)} append(e){this.children.push(e)} replaceChildren(){this.children=[]}
  querySelector(selector){return this.children.find(e=>'.'+e.className===selector)||null}
  get firstElementChild(){return {remove:()=>this.children.shift()}}
 }
 const progress=new Element(),label=new Element(),group=new Element(),sites=new Element(),count=new Element();
 const log={scrollHeight:1000,clientHeight:200,scrollTop:800};
 const nodes={aiProgress:progress,aiProgressLabel:label,aiProgressSources:group,aiProgressSites:sites,aiProgressSourceCount:count,aiMessages:log};
 const task={document:{createElement:()=>new Element()},$:id=>nodes[id],researchSourceCount:n=>`Searched ${n} sources`,researchDomains:s=>s,updateResearchSites(){}};
 runInNewContext(studioCode.slice(studioCode.indexOf('function updateAIRequestPlan('),studioCode.indexOf('function bindAIFileDrop(')),task);
 task.setAITaskProgress('Processing request');task.setAITaskProgress('Choosing a suitable chart');task.setAITaskProgress('Choosing a suitable chart');
 assert.deepEqual(progress.children[0].children.map(e=>e.textContent),['Processing request']);
 log.scrollTop=0;task.setAITaskProgress('Finding data');assert.equal(log.scrollTop,0,'A progress event must not pull older history back to the bottom');
 assert.deepEqual(progress.children[0].children.map(e=>e.textContent),['Processing request','Choosing a suitable chart']);
 task.setAITaskProgress('');assert.equal(progress.hidden,true);assert.equal(progress.children[0].children.length,0);
 task.setAITaskProgress('Formatting the chart');assert.equal(progress.children[0].children.length,0,'A new edit must not inherit research stages');
 assert.match(studioCode,/\$\('aiMessages'\)\.append\(\$\('aiProgress'\)\)/);
 assert.match(studioCode,/\$\('chatLog'\)\.append\(\$\('studioChatProgress'\)\)/);
 console.log('Loading steps passed: chronological stages, deduplication, scroll preservation, reset and in-thread progress.');
}

assert.equal(chartChatMessage('I used NASA figures. ([nssdc.gsfc.nasa.gov](https://nssdc.gsfc.nasa.gov/planetary/factsheet/jupiterfact.html?utm_source=openai))'),'I used NASA figures.');

{
 const prompt='Widen the bars, then make axis labels 20 px and set chart height to 420 px.';
 const steps=[
  planStep('Widen the bars','increase','barWidth'),
  planStep('Set axis labels to 20 pixels','equals','axisLabelSize',20),
  planStep('Set chart height to 420 pixels','equals','chartHeight',420),
  planStep('Preserve the source data','preserveData'),
 ];
 const edits=[appearance('barWidth',.72),appearance('axisLabelSize',20),appearance('chartHeight',420)];
 const run=(reply,progress,requests=[])=>generateChart({prompt,chart,conversationSummary:earlierConversation},{
  key:'test-only',onProgress:event=>progress.push(event),
  fetcher:async(_url,{body})=>{
   const request=JSON.parse(body);
   requests.push(request.text.format.name);
   assert.deepEqual(JSON.parse(request.input).conversationSummary,cleanEarlier);
   assert.match(request.instructions,/more recent conversation and current prompt/);
   if(request.text.format.name==='chartform_request_plan')return mockProviderJSON({steps});
   assert.deepEqual(JSON.parse(request.input).requestPlan.map(step=>step.description),steps.map(step=>step.description));
   return mockResearchStream([{type:'response.completed',response:providerPayload(reply)}]);
  },
 });
 const requests=[],progress=[];
 const result=await run(appearanceReply(edits),progress,requests);
 assert.deepEqual(requests,['chartform_request_plan','chartform_chart']);
 assert.deepEqual(result.appearanceEdits,edits);
 assert.equal(result.requestPlan.length,4);
 assert.deepEqual(progress.map(({stage})=>stage),[
  'reading','planning','applying','formatting','verifying','checked','checked','checked','checked','verified',
 ]);
 assert.deepEqual(progress.filter(({stage})=>stage==='checked').map(({stepIndex})=>stepIndex),[0,1,2,3]);
 const incomplete=[];
 await assert.rejects(()=>run(appearanceReply(edits.slice(0,2)),incomplete),/chart height to 420 pixels.*chart has not changed/);
 assert.equal(incomplete.some(({stage})=>stage==='verified'),false);
 assert.deepEqual(incomplete.filter(({stage})=>stage==='checked').map(({stepIndex})=>stepIndex),[0,1,3,0,1,3]);
 assert.equal(incomplete.filter(({stage})=>stage==='repairing').length,1);

 const newSizes={barWidth:.72,axisLabelSize:20,chartHeight:420};
 assert.deepEqual(validateChartResponse({message:'Created',chart:{...chart,...newSizes}}).chart,{...chart,...newSizes});
 for(const edit of [appearance('barWidth',.91),appearance('axisLabelSize',13.5),appearance('chartHeight',319)]){
  assert.throws(()=>validateChartResponse(appearanceReply([edit]),chart),/cannot be applied/);
 }
 assert.throws(()=>validateChartResponse(appearanceReply([appearance('barWidth',.72)]),{...chart,type:'pie'}),/cannot be applied/);
 const line={...chart,type:'line'};
 assert.equal(validateChartResponse({message:'Created',chart:{...line,axisLabelSize:20}}).chart.axisLabelSize,20);
 const largerTicks=[appearance('axisLabelSize',20)];
 assert.deepEqual(validateChartResponse(appearanceReply(largerTicks),line).appearanceEdits,largerTicks);
 assert.throws(()=>validateChartResponse(appearanceReply(largerTicks),{...chart,type:'pie'}),/cannot be applied/);

}
{
 const steps=[planStep('Create the chart','visual','','chart'),{...planStep('Outline the Q2 bar','overlay','','rectangle'),category:'Q2'}];
 const prompt='Create a chart of the supplied data and add a rectangle around the Q2 bar';
 const run=reply=>generateChart({prompt,chart,destination:'new'},{
  key:'test-only',
  fetcher:async(_url,{body})=>mockProviderJSON(JSON.parse(body).text.format.name==='chartform_request_plan'?{steps}:reply),
 });
 const staged={message:'Created and annotated',chart,overlayEdits:[dotted]};
 assert.deepEqual((await run(staged)).overlayEdits,[{...dotted}]);
 await assert.rejects(()=>run({...staged,overlayEdits:[]}),/could not verify.*Outline the Q2 bar/);
 await assert.rejects(()=>run({...staged,overlayEdits:[{...dotted,rowIndex:0}]}),/could not verify.*Outline the Q2 bar/);
 await assert.rejects(()=>run({...staged,overlayEdits:[{...dotted,rowIndex:2}]}),/overlay target is not available/);
}
console.log('Ordered request checks passed: planning, sequential checks, omitted edit rejection, sizing, and chart creation with overlays.');
// Trace joins back to uploaded columns so repeated or missing keys cannot silently change the result.

{
 const panelId='reference-chart',overlayId='east-callout';
 const recreated={...chart,headers:['Region','2025','2026'],rows:[['East',24,31],['West',20,27]],
  infographic:{format:'landscape',blocks:[{id:panelId,kind:'chart',title:'',chartType:'bar',series:0}]},
  overlays:[{id:overlayId,type:'text',text:'East grew',fontSize:16,anchorBlockId:panelId,anchorCategory:'East',anchorSeries:'2026'}],
 };
 const overlayEdit={operation:'update',overlayId,type:'text',fontSize:12,position:'above',updateFields:['fontSize','position']};
 const pointEdit={blockId:panelId,rowIndex:0,seriesIndex:1,color:'#ff0000'};
 const prompt='Change only the East 2026 bar to red and move the East callout above it at 12 px.';
 const run=plannedTarget=>generateChart({prompt,chart:recreated},{key:'test-only',fetcher:async(_url,{body})=>{
  const request=JSON.parse(body);
  if(request.text.format.name==='chartform_request_plan')return mockProviderJSON({steps:[
   planStep('Color the East 2026 bar red','manual'),
   planStep('Set the East callout to 12 px','equals','fontSize',12,plannedTarget),
   planStep('Preserve the source data','preserveData'),
  ]});
  const {requestPlan}=JSON.parse(request.input);
  assert.equal(requestPlan[1].check,'manual');
  return mockProviderJSON({message:'Updated the East bar and callout.',chart:null,dataOrigin:'provided',currentDataUse:'unchanged',pointStyleEdits:[{...pointEdit,blockId:''}],overlayEdits:[overlayEdit]});
 }});
 const edited=await run(overlayId);
 assert.deepEqual(edited.pointStyleEdits,[pointEdit]);
 assert.deepEqual(edited.overlayEdits,[{operation:'update',overlayId,type:'text',fontSize:12,position:'above',blockId:panelId,rowIndex:0,seriesIndex:1}]);
 await assert.rejects(()=>run('unknown-block'),/could not resolve a target in the request plan/);
 const markReply={message:'Updated the East bar.',chart:null,pointStylesOnly:true,pointStyleEdits:[{...pointEdit,blockId:''}]};
 const [panel]=recreated.infographic.blocks;
 const withSecondPanel=series=>({...recreated,infographic:{...recreated.infographic,blocks:[panel,{...panel,id:'another-chart',series}]}});
 assert.deepEqual(validateChartResponse(markReply,withSecondPanel(1)).pointStyleEdits,[pointEdit]);
 assert.throws(()=>validateChartResponse(markReply,withSecondPanel(0)),/exact ID of the chart panel/);
 assert.throws(()=>validateChartResponse({...markReply,pointStyleEdits:[{...pointEdit,blockId:'unknown-panel'}]},recreated),/mark that is not available/);
 const withAppearance={...markReply,appearanceEdits:[{blockId:'',field:'title',value:'New title'}]};
 assert.deepEqual(validateChartResponse(withAppearance,recreated).pointStyleEdits,[pointEdit]);
 const compactPanel={blockId:panelId,field:'chartHeight',value:320};
 assert.deepEqual(validateChartResponse(appearanceReply([compactPanel]),recreated).appearanceEdits,[compactPanel]);
 assert.throws(()=>validateChartResponse(appearanceReply([{blockId:overlayId,field:'fontSize',value:12}]),recreated),/fontSize on east-callout requires an overlay edit/);
 assert.throws(()=>validateChartResponse(appearanceReply([{...compactPanel,value:319}]),recreated),/cannot be applied/);
 const linePanel={...recreated,infographic:{...recreated.infographic,blocks:[{...panel,chartType:'line'}]}};
 assert.throws(()=>validateChartResponse(appearanceReply([compactPanel]),linePanel),/cannot be applied/);
 console.log('Recreated chart edit planning passed: exact overlay IDs are allowed for manual checks and unknown targets still fail.');
}

{
 const labels=validateChartResponse({message:'Created',chart:{...chart,dataLabels:true,dataLabelPosition:'above',dataLabelSize:'20',legendPosition:'bottom'}});
 assert.equal(labels.chart.dataLabels,true);assert.equal(labels.chart.dataLabelSize,'20');
 assert.equal(validateChartResponse({message:'Created',chart:{...chart,dataLabels:null}}).chart.dataLabels,true);
 assert.equal(validateChartResponse({message:'Created',chart:{...chart,dataLabels:false}}).chart.dataLabels,false);
 assert.throws(()=>validateChartResponse({message:'Bad labels',chart:{...chart,dataLabelPosition:'outside'}}),/invalid chart labels/);
 console.log('New chart formatting checks passed: value labels, explicit hiding, sparse defaults and legend placement.');
}

{
 const titleChart={...chart,textStyles:{title:{fontSize:30}}};
 const steps=[planStep('Make the title smaller','decrease','titleFontSize'),planStep('Move the legend below','equals','legendPosition','bottom')];
 const result=await generateChart({prompt:'Make the title smaller and move the legend below.',chart:titleChart},{key:'test-only',fetcher:async(_url,{body})=>{
  const request=JSON.parse(body);
  return mockProviderJSON(request.text.format.name==='chartform_request_plan'?{steps}:appearanceReply([appearance('titleFontSize',24),appearance('legendPosition','bottom')]));
 }});
 assert.equal(result.requestPlan.length,2);assert.equal(result.appearanceEdits[0].value,24);
 console.log('Nested appearance checks passed: relative title-size changes use the actual text style.');
}

{
 const steps=[planStep('Use a column chart','equals','type','column chart'),planStep('Use 340 pixel chart height','equals','chartHeight','340 px'),planStep('Use 20 pixel axis labels','equals','axisLabelSize','20 px'),planStep('Show labels','equals','dataLabels','true'),planStep('Place labels above bars','equals','dataLabelPosition','above the bars')];
 const created={...chart,chartHeight:340,axisLabelSize:20,dataLabels:true,dataLabelPosition:'above'};
 const result=await generateChart({prompt:'Create a column chart and use 340 px chart height and 20 px axis labels. Show values above the bars.',chart:null,slides:[],destination:'new'},{key:'test-only',fetcher:async(_url,{body})=>mockProviderJSON(JSON.parse(body).text.format.name==='chartform_request_plan'?{steps}:{message:'Created',chart:created,dataOrigin:'provided',currentDataUse:'none'})});
 assert.equal(result.requestPlan[0].expected,'bar');assert.equal(result.requestPlan[1].expected,340);assert.equal(result.requestPlan[2].expected,20);assert.equal(result.requestPlan[3].expected,true);assert.equal(result.requestPlan[4].expected,'above');
 console.log('Planner wording checks passed: column aliases, pixel units, boolean values and label placement.');
}

{
 const steps=[planStep('Create a column chart','visual','','column'),planStep('Outline Saturn','overlay','','box')];steps[1].category='Q2';
 const reply={message:'Created',chart,dataOrigin:'provided',currentDataUse:'none',overlayEdits:[{type:'rectangle',lineStyle:'dotted',color:'#ffffff',text:'',blockId:'',rowIndex:1,seriesIndex:0}]};
 const result=await generateChart({prompt:'Create a column chart and add a box around Q2.',chart:null,slides:[],destination:'new'},{key:'test-only',fetcher:async(_url,{body})=>mockProviderJSON(JSON.parse(body).text.format.name==='chartform_request_plan'?{steps}:reply)});
 assert.equal(result.requestPlan[0].field,'type');assert.equal(result.requestPlan[0].expected,'bar');assert.equal(result.requestPlan[1].expected,'rectangle');
 console.log('Visual plan aliases passed: column requests and box annotations remain checkable.');
}

{
 let generations=0;const progress=[];
 const repaired=await generateChart({prompt:'Create a column chart and set chart height to 340 px.',chart:null,slides:[],destination:'new'},{key:'test-only',onProgress:event=>progress.push(event),fetcher:async(_url,{body})=>{
  const request=JSON.parse(body);
  if(request.text.format.name==='chartform_request_plan')return mockProviderJSON({steps:[planStep('Create a chart','visual','','chart'),planStep('Set chart height','equals','chartHeight',340)]});
  generations++;
  if(generations===1)return mockResearchStream([{type:'response.completed',response:providerPayload(appearanceReply([appearance('chartHeight',340)]))}]);
  const retry=JSON.parse(request.input);assert.match(retry.validationFeedback,/current visual/);assert.ok(retry.previousResponse);
  return mockResearchStream([{type:'response.completed',response:providerPayload({message:'Created',chart:{...chart,chartHeight:340},dataOrigin:'provided',currentDataUse:'none'})}]);
 }});
 assert.equal(generations,2);assert.equal(repaired.chart.chartHeight,340);assert.equal(progress.filter(event=>event.stage==='repairing').length,1);assert.equal(progress.at(-1).stage,'verified');
 console.log('Bounded self-correction passed: one failed check, one correction, and verification before return.');
}

{
 const sales={...chart,type:'bar',headers:['Month','Passenger vehicle sales'],rows:[
  ['Apr 2026',493650],['May 2026',508500],['Jun 2026',388144],['Jul 2026',null],
 ],overlays:[]};
 const first='add a circle over the month with the lowest sales';
 const second='add a circle over the lowest sales month';
 for(const prompt of [first,second]){
  assert.equal(asOverlay(prompt,sales).rowIndex,2);
  const guessed={type:'ellipse',lineStyle:'solid',color:'#a6afe0',text:'',blockId:'',rowIndex:0,seriesIndex:0};
  const result=await generateChart({prompt,chart:sales},{key:'test-only',fetcher:async()=>mockProviderJSON({
   message:'Circled Apr 2026.',chart:null,dataOrigin:'provided',overlayEdits:[guessed],
  })});
  assert.equal(result.overlayEdits[0].rowIndex,2);
  assert.match(result.message,/Jun 2026/);
 }
 const original={id:'overlay-summer',type:'oval',x:40,y:60,width:20,height:10,lineStyle:'solid',color:'#a6afe0'};
 const annotated={...sales,overlays:[original]};
 const {parseChartEdit,applyAIOverlayEdits}=runInNewContext(
  studioCode.slice(studioCode.indexOf('function identifyOverlays('),studioCode.indexOf('function applyState('))+
  studioCode.slice(studioCode.indexOf('function chartTypeCommand('),studioCode.indexOf('function splitChartEdits('))+
  studioCode.slice(studioCode.indexOf('function applyAIOverlayEdits('),studioCode.indexOf('async function readHostedChartResponse('))+
  '\n({parseChartEdit,applyAIOverlayEdits})',
  {state:annotated,canonicalOverlayType:type=>type==='ellipse'?'oval':type,overlayEditReply:()=>''},
 );
 let edits=applyAIOverlayEdits({},annotated,[parseChartEdit('make the circle dotted').anchorOverlay]);
 edits=applyAIOverlayEdits(edits,annotated,[parseChartEdit('make the circle black in colour').anchorOverlay]);
 assert.equal(edits.overlays.length,1);
 assert.deepEqual({...edits.overlays[0]},{...original,lineStyle:'dotted',color:'#000000'});
 assert.equal(original.lineStyle,'solid');
 assert.equal(applyAIOverlayEdits(edits,annotated,[parseChartEdit('remove the circle').anchorOverlay]).overlays.length,0);

 const reply={message:'Updated the circle.',chart:null,overlayEdits:[{
  operation:'update',overlayId:original.id,type:'ellipse',lineStyle:'dotted',color:'#ffffff',text:'',
  blockId:'',rowIndex:null,seriesIndex:null,updateFields:['lineStyle'],
 }]};
 const result=await generateChart({prompt:'Make the circle dotted',chart:annotated},{key:'test-only',fetcher:async(_url,{body})=>{
  const input=JSON.parse(JSON.parse(body).input);
  assert.equal(input.chart.overlays[0].id,original.id);
  return mockProviderJSON(reply);
 }});
 assert.deepEqual(result.overlayEdits,[{operation:'update',overlayId:original.id,type:'ellipse',lineStyle:'dotted'}]);
 assert.throws(()=>validateChartResponse({...reply,overlayEdits:[{...reply.overlayEdits[0],overlayId:'overlay-missing'}]},annotated),/could not be updated/);
 console.log('Lowest-sales annotation and in-place circle follow-ups passed.');
}


const uploadRows=[{complete:true,columns:['Month','Revenue USD'],rows:[['2024-01','120000'],['2024-02','118000']]}];
const joinedUpload={headers:['Month','Revenue USD','Transactions'],rows:[['2024-01',120000,2400],['2024-02',118000,2300]]};
assert.equal(uploadedDataPreserved(joinedUpload,uploadRows),true);
assert.equal(uploadedDataPreserved({...joinedUpload,rows:[['2024-01',120001,2400],['2024-02',118000,2300]]},uploadRows),false);
assert.equal(uploadedDataPreserved({...joinedUpload,rows:joinedUpload.rows.slice(1)},uploadRows),false);
assert.equal(uploadedDataPreserved(joinedUpload,[{...uploadRows[0],rows:[['2024-01','120000'],['2024-01','118000']]}]),false);
console.log('Uploaded preservation checks verify joined original columns by unique category keys.');
// Keep source units intact when a secondary axis is added.

const dualAxisOptions={comboSecondaryAxis:true,yTitle:'Funding ($Bn)',secondaryTitle:'Deal count',secondaryMin:0,secondaryMax:2000};
const dualAxisChart={...chart,type:'combo',headers:['Year','Funding ($Bn)','Deal count'],rows:[['2023',10,897],['2024',12,993]]};
const validatedCombo=validateChartResponse({message:'Created',chart:{...dualAxisChart,...dualAxisOptions}}).chart;
assert.deepEqual(validatedCombo.rows,dualAxisChart.rows);
assert.equal(validatedCombo.comboSecondaryAxis,true);
assert.equal(validatedCombo.secondaryTitle,'Deal count');
assert.equal(validatedCombo.secondaryMin,'0');
assert.equal(validatedCombo.secondaryMax,'2000');
assert.throws(()=>validateChartResponse({message:'Invalid',chart:{...dualAxisChart,secondaryMax:2000}}),/invalid chart axis range/);
assert.throws(()=>validateChartResponse({message:'Invalid',chart:{...dualAxisChart,type:'bar',comboSecondaryAxis:true}}),/unsupported chart axis settings/);
const comboPanel={id:'combo',kind:'chart',chartType:'combo',series:0,stat:'last',title:'Funding and deals',body:'',
 x:30,y:30,width:760,height:350,fontSize:18,color:'#ffffff',fill:'#000000',chartColumns:dualAxisChart.headers.slice(1),...dualAxisOptions};
const validatedPanel=validateChartResponse({message:'Created',chart:{
 ...dualAxisChart,infographic:{format:'landscape',blocks:[comboPanel]},
}}).chart.infographic.blocks[0];
assert.equal(validatedPanel.chartOptions.comboSecondaryAxis,true);
assert.equal(validatedPanel.chartOptions.secondaryMax,'2000');
assert.deepEqual(validatedPanel.chartSeries,[1,2]);
const autoAxisEdits=['secondaryMin','secondaryMax'].map(field=>({blockId:'',field,value:''}));
assert.deepEqual(validateChartResponse({message:'Automatic range',chart:null,appearanceEdits:autoAxisEdits},validatedCombo).appearanceEdits,autoAxisEdits);
console.log('AI dual-axis options preserve native values and support panel settings, custom limits, and automatic scaling.');

// Only recover presentation mistakes. No silent changes to supplied numbers,
// explicit scales or requested font sizes, even when a provider wraps JSON.
{
 const {parseVisualResponse,prepareGeneratedVisual}=await import('../scripts/chart-ai.mjs');
 const input={chart:{...chart,type:'line',axisLabelSize:10,barWidth:.7,valueMin:5,secondaryTitle:'Revenue',dataLabels:true,dataLabelSize:'9'}};
 const parsed=parseVisualResponse('```json\n'+JSON.stringify(input)+'\n```');
 const fixed=prepareGeneratedVisual(parsed,{fresh:true}).chart;
 assert.deepEqual(fixed.rows,input.chart.rows);
 assert.equal(fixed.valueMin,undefined);
 assert.equal(fixed.barWidth,undefined);
 assert.equal(fixed.secondaryTitle,undefined);
 assert.equal(fixed.axisLabelSize,17);
 assert.equal(fixed.dataLabelSize,'16');
 assert.equal(prepareGeneratedVisual(input,{fresh:true,prompt:'axis labels 10 px'}).chart.axisLabelSize,10);
 assert.throws(()=>parseVisualResponse('{"chart":'),SyntaxError);
}

// A malformed type may be repaired once, but the corrected type still has
// to match the delivered visual. Ordinary aliases need no second request.
for(const name of ['Clustered Columns','grouped_column_chart','invalid layout']){
 let calls=0;
 const result=await generateChart({prompt:'Create a clustered column chart and show values above the bars.',chart:null,slides:[],destination:'new'},{key:'test-only',fetcher:async(_url,{body})=>mockProviderJSON(JSON.parse(body).text.format.name==='chartform_request_plan'?{steps:[planStep('Use columns','equals','type',calls++?'bar':name)]}:{message:'Created',chart,dataOrigin:'provided',currentDataUse:'none'})});
 assert.equal(result.requestPlan[0].expected,'bar');
 assert.equal(calls,name==='invalid layout'?2:1);
}
{
 const bindings=[{slot:1,column:'Profit',operation:'SUM'}];
 const result=await generateChart({prompt:'Refresh this presentation',slides:[],reportSlots:[{slot:1,label:'Annual profit',kind:'KPI'}],datasets:[{id:'dataset-0',name:'FY2026',columns:['Quarter','Profit'],rowCount:1,rows:[['Q1',7]],complete:true}]},{key:'test',fetcher:async(_url,{body})=>{
  assert.equal(JSON.parse(body).text.format.name,'presentation_bindings');
  return mockProviderJSON({bindings});
 }});
 assert.deepEqual(result.bindings,bindings);
}

// Design studies should be distinct, and never override reference decks or ordinary edits.
{
 const {creativeBrief}=await import('../scripts/chart-ai.mjs');
 const briefs=['loses customers','city budget','production ramp','price vs demand','distribution','milestones','top 10','unclassified'].map(prompt=>creativeBrief({prompt}));
 assert.equal(new Set(briefs).size,8);
 assert.match(briefs[0],/Never sum/);
 assert.match(briefs[1],/Reconcile/);
 assert.equal(creativeBrief({prompt:'change this budget',chart:{},destination:'current'}),'');
 assert.equal(creativeBrief({prompt:'match budget',reports:[{}]}),'');
}

{
 const edits=[appearance('motion','build'),appearance('motionSequence','cascade'),appearance('motionCues','2:fade,1:rise,*:off'),appearance('motionEase','out'),appearance('motionDuration',.37)];
 assert.equal(validateChartResponse(appearanceReply(edits),chart).appearanceEdits.at(-1).value,'0.37');
 for(const edit of [appearance('motionDuration',-1),appearance('motionEase','custom CSS'),appearance('motionCues','0:draw')])
  assert.throws(()=>validateChartResponse(appearanceReply([edit]),chart));
}
{
 const route='2:curve(-90 10;-45 -20;0 0),*:off';
 assert.equal(validateChartResponse(appearanceReply([appearance('motionCues',route)]),chart).appearanceEdits[0].value,route);
 assert.throws(()=>validateChartResponse(appearanceReply([appearance('motionCues','1:curve(<svg>)')]),chart));
}

// Slide analysis can cite the deck without making an unsolicited change.
{
 const slides=[{id:'slide-1',number:1,active:true,usesActiveChartRows:true,headers:chart.headers},
  {...chart,id:'slide-2',number:2,rows:[['A',0],['B',null],['C',-3],['D',-3]]},
  {...chart,id:'slide-3',number:3,rowCount:20}];
 let attempts=0;
 const response=await generateChart({prompt:'What are the key takeaways from these slides?',chart,slides,outputMode:'slide'},{
  key:'test',fetcher:async(_,request)=>{
   const body=JSON.parse(request.body),input=JSON.parse(body.input);
   assert.match(body.instructions,/Read-only analysis/);
    assert.deepEqual(body.text.format,fullVisualFormat);
   assert.equal(input.outputMode,'slide');
   assert.equal(input.evidence.length,2);
   assert.equal(input.evidence[0].lastMinusFirst,7);
   assert.deepEqual(input.evidence[1].minimumRows,[3,4]);
   assert.equal(input.evidence[1].maximum,0);
   assert.equal(input.evidence[1].missing,1);
   if(!attempts++)return mockProviderJSON({message:'Changed',chart});
   return mockProviderJSON({message:'Revenue rose by 7 on slide 1.',chart:null,dataOrigin:'conversation'});
  }});
 assert.equal(attempts,2);
 assert.equal(response.chart,null);
 const created=await generateChart({prompt:'Create a takeaway slide',outputMode:'slide',chart},{key:'test',fetcher:async(_,request)=>{
  const body=JSON.parse(request.body);
  assert.match(body.instructions,/complete editable presentation page/);
  assert.doesNotMatch(body.instructions,/Read-only analysis/);
  return mockProviderJSON({message:'Created',chart});
 }});
 assert.equal(created.chart.title,chart.title);
}

// An explicit meeting revision must not expose recent table rows, web tools,
// research metadata or other slides to the provider. Its result is a draft.
let meetingRequest;
const meetingResult=await generateChart({meetingRevision:true,prompt:'Propose appearance changes: make the title clearer',chart,slides:[{id:'slide-1'}],destination:'current',datasets:[{name:'private'}]},{
 key:'test-only',fetcher:async(_url,options)=>{
  meetingRequest=JSON.parse(options.body);
  return new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({
   message:'Title proposal',chart:null,dataOrigin:'provided',currentDataUse:'unchanged',sources:[],rowSources:[],appearanceEdits:[{blockId:'',field:'title',value:'Updated title'}]
  })}]}]}));
 }
});
assert.deepEqual(JSON.parse(meetingRequest.input).chart.rows,[]);
assert.deepEqual(JSON.parse(meetingRequest.input).slides,[]);
assert.equal(JSON.parse(meetingRequest.input).datasets,undefined);
assert.equal(meetingRequest.tools,undefined);
assert.equal(meetingRequest.include,undefined);
const meetingFormat=meetingRequest.text.format,meetingSchema=meetingFormat.schema,visualSchema=fullVisualFormat.schema;
assert.equal(meetingFormat.name,'chartform_meeting_revision');assert.equal(meetingFormat.strict,true);
assert.deepEqual(meetingSchema.required,visualSchema.required);
assert.deepEqual(Object.keys(meetingSchema.properties),Object.keys(visualSchema.properties));
assert.equal(meetingSchema.required.length,12);assert.equal(meetingSchema.additionalProperties,false);
for(const field of ['message','dataOrigin','appearanceEdits'])assert.deepEqual(meetingSchema.properties[field],visualSchema.properties[field]);
assert.deepEqual(meetingSchema.properties.chart,{type:'null'});
for(const field of ['sources','rowSources','datasetReferences','referenceSlides','pointStyleEdits','overlayEdits']){
 assert.deepEqual(meetingSchema.properties[field],{type:'array',items:{type:'string'},maxItems:0});
}
assert.deepEqual(meetingSchema.properties.currentDataUse,{type:'string',enum:['unchanged']});
assert.deepEqual(meetingSchema.properties.pointStylesOnly,{type:'boolean',enum:[false]});
assert.equal(meetingRequest.max_output_tokens,6000);assert.equal(meetingRequest.reasoning.effort,'low');assert.equal(meetingRequest.store,false);
const schemaBytes=value=>new TextEncoder().encode(JSON.stringify(value)).byteLength;
assert.ok(schemaBytes(meetingSchema)<schemaBytes(visualSchema)*0.2,'Meeting grammar should be materially smaller without reducing appearance fields.');
console.log('Meeting-only structured schema bytes '+schemaBytes(visualSchema)+' -> '+schemaBytes(meetingSchema)+' (serialized bytes, not tokens).');

assert.equal(meetingResult.appearanceEdits[0].value,'Updated title');
assert.equal(meetingResult.chart,null);
await assert.rejects(()=>generateChart({meetingRevision:true,prompt:'Create a new chart',chart},{
 key:'test-only',fetcher:async()=>new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({message:'New chart',chart})}]}]}))
}),/appearance-only/);
const clarificationQuestion='Which Q2 label or appearance change do you mean? Confirm the exact target; no data change.';
const clarificationOnly=await generateChart({meetingRevision:true,prompt:'Make the Q2 revenue number bigger.',chart},{
 key:'test-only',fetcher:async(_url,options)=>{const r=JSON.parse(options.body);assert.equal(r.tools,undefined);assert.deepEqual(JSON.parse(r.input).chart.rows,[]);assert.match(r.instructions,/appearanceEdits:\[\].*clarification question or limitation up to 400 characters/);return mockProviderJSON({message:clarificationQuestion,chart:null,dataOrigin:'clarification',currentDataUse:'unchanged',sources:[],rowSources:[],appearanceEdits:[],pointStyleEdits:[],overlayEdits:[]})}
});
assert.equal(clarificationOnly.message,clarificationQuestion);assert.equal(clarificationOnly.chart,null);assert.deepEqual(clarificationOnly.appearanceEdits,[]);
const exactMeetingReply={message:'Proposed appearance changes only',chart:null,dataOrigin:'provided',currentDataUse:'unchanged',
 sources:[],rowSources:[],datasetReferences:[],referenceSlides:[],pointStylesOnly:false,pointStyleEdits:[],overlayEdits:[],
 appearanceEdits:[appearance('title','Updated title'),appearance('legend',false),appearance('titleFontSize',24),appearance('showYAxis',false)]};
const meetingSnapshot=JSON.stringify(chart);
const runMeeting=fetcher=>generateChart({meetingRevision:true,prompt:'Propose the requested appearance edits',chart,slides:[{id:'other-slide'}],datasets:[{name:'private'}]},{
 key:'test-only',fetcher:async(url,options)=>{const req=JSON.parse(options.body);assert.equal(url,'https://api.openai.com/v1/responses');
  assert.deepEqual(req.text.format,meetingFormat);assert.equal(req.tools,undefined);assert.equal(req.include,undefined);
  assert.equal(req.max_output_tokens,6000);assert.equal(req.reasoning.effort,'low');assert.equal(req.store,false);
  const input=JSON.parse(req.input);assert.deepEqual(input.chart.rows,[]);assert.deepEqual(input.slides,[]);assert.equal(input.datasets,undefined);
  return fetcher(req);
 }});
assert.deepEqual((await runMeeting(()=>mockProviderJSON(exactMeetingReply))).appearanceEdits,exactMeetingReply.appearanceEdits);
for(const bad of [{chart},{overlayEdits:[{operation:'add'}]},{pointStyleEdits:[{color:'#123456'}]},{currentDataUse:'derived'}]){
 let attempts=0;
 await assert.rejects(()=>runMeeting(()=>{attempts++;return mockProviderJSON({...exactMeetingReply,...bad})}),/appearance-only/);
 assert.equal(attempts,2,'Keep the existing bounded single repair');
}
let deniedAttempts=0;
const deniedMeeting=await runMeeting(()=>{deniedAttempts++;return mockProviderJSON({...exactMeetingReply,dataOrigin:'web',sources:[{title:'Unexpected',url:'https://example.invalid'}]})});
assert.equal(deniedMeeting.chart,null);assert.equal(deniedMeeting.dataOrigin,'clarification');assert.equal(deniedMeeting.appearanceEdits,undefined);assert.equal(deniedAttempts,1);
let invalidCount=0;
await assert.rejects(()=>runMeeting(()=>{invalidCount++;return mockProviderJSON({...exactMeetingReply,appearanceEdits:[appearance('titleFontSize',1)]})}),/appearance edit cannot be applied/i);
assert.equal(invalidCount,2);
// Only meeting edit text is guarded here; no provider or source data is used.
const unsafeMeetingText=['\u200b','\u3164','\u034f','\ufe0f','\u0301','\u2800',' \t\n','Revenue \u202e123','Revenue \u202a123','Revenue \u2066123\u2069','x\u0000y','x\u0085y','x\ud800y','x\ufdd0y','x\ufffdy'];
for(const value of unsafeMeetingText){
 let attempts=0;
 await assert.rejects(()=>runMeeting(()=>{attempts++;return mockProviderJSON({...exactMeetingReply,appearanceEdits:[appearance('legend',false),appearance('title',value)]})}),/visually blank or contains unsafe characters/);
 assert.equal(attempts,2,'Unsafe text receives only the existing bounded repair');
}
for(const field of ['subtitle','xTitle','yTitle','secondaryTitle','body'])await assert.rejects(()=>runMeeting(()=>mockProviderJSON({...exactMeetingReply,appearanceEdits:[appearance(field,'\u200b')]})),/visually blank or contains unsafe characters/);
for(const value of ['','Revenue — revised','e\u0301vénements','क्\u200dषेत्र','می\u200cتوان','👩\u200d💻','—','العائدات \u200e2026']){
 const out=await runMeeting(()=>mockProviderJSON({...exactMeetingReply,appearanceEdits:[appearance('title',value)]}));assert.equal(out.appearanceEdits[0].value,value);
}
let repairedTextAttempts=0;
const repairedText=await runMeeting(()=>mockProviderJSON({...exactMeetingReply,appearanceEdits:[appearance('title',++repairedTextAttempts===1?'\u200b':'Verified heading')]}));
assert.equal(repairedTextAttempts,2);assert.equal(repairedText.appearanceEdits[0].value,'Verified heading');
assert.equal(JSON.stringify(chart),meetingSnapshot,'Unsafe or repaired meeting text must not change the source chart.');
let malformedCount=0;
await assert.rejects(()=>runMeeting(()=>{malformedCount++;return new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',text:'{'}]}]}));}),/after two attempts/);
assert.equal(malformedCount,2);
let incompleteCount=0;
await assert.rejects(()=>runMeeting(()=>{incompleteCount++;return new Response(JSON.stringify({status:'incomplete',incomplete_details:{reason:'max_output_tokens'}}));}),/response budget/);
assert.equal(incompleteCount,1);
assert.equal(JSON.stringify(chart),meetingSnapshot,'Meeting proposals and failures must not edit source chart.');
// An ordinary request after meeting use must still see the exact original visual schema.
await generateChart({prompt:'Plot Q1 24, Q2 31',chart,conversation:[]},{key:'test-only',fetcher:async(_,options)=>{
 assert.deepEqual(JSON.parse(options.body).text.format,fullVisualFormat);
 return mockProviderJSON({message:'Created',chart});
}});

console.log('Meeting proposal provider boundary passed (mock only).');
let mappingRequest;
const mappingPayload={meetingMapping:true,prompt:'Map notes',meetingNotes:['Forecast title needs work'],meetingSlides:[{number:1,title:'Sales',panels:[]},{number:2,title:'Forecast',panels:[]}]};
const mapped=await generateChart(mappingPayload,{
 key:'test-only',fetcher:async(_url,options)=>{
  mappingRequest=JSON.parse(options.body);
  return new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({assignments:[{index:0,slideNumbers:[2]}]})}]}]}));
 }
});
assert.equal(mappingRequest.tools,undefined);
assert.equal(mappingRequest.store,false);
assert.deepEqual(JSON.parse(mappingRequest.input),{notes:mappingPayload.meetingNotes,slides:mappingPayload.meetingSlides});
assert.deepEqual(mapped.meetingAssignments,[{index:0,slideNumbers:[2]}]);
await assert.rejects(()=>generateChart(mappingPayload,{key:'test-only',fetcher:async()=>new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({assignments:[{index:0,slideNumbers:[9]}]})}]}]}))}),/Invalid meeting slide target/);
console.log('Transcript mapping provider boundary passed (mock only).');

// AI trust: a single edit or provider's "unchanged" declaration is a
// deterministic contract, independently of the optional multi-step planner.
{
 const original={...chart,headers:['Period','Revenue ($M)'],rows:[['Q1',0],['Q2',null],['Q3',31.2468]],source:'Provided actuals'};
 const originalSnapshot=JSON.stringify(original);
 const base={...original,legend:false};
 let calls=0;
 const result=await generateChart({prompt:'Hide the legend',chart:original},{key:'test-only',fetcher:async(_url,{body})=>{
  const input=JSON.parse(JSON.parse(body).input);
  if(!calls++){
   return mockProviderJSON({message:'Hidden',chart:{...base,headers:['Period','Revenue ($K)'],rows:[['Q1',0],['Q2',0],['Q3',31.25]]},dataOrigin:'provided',currentDataUse:'derived'});
  }
  assert.match(input.validationFeedback,/preserve the current data, exact column names and units/);
  return mockProviderJSON({message:'Hidden',chart:null,appearanceEdits:[appearance('legend',false)],currentDataUse:'unchanged'});
 }});
 assert.equal(calls,2);
 assert.deepEqual(result.appearanceEdits,[appearance('legend',false)]);
 assert.equal(JSON.stringify(original),originalSnapshot);
 // A provider cannot relabel a precision/units change as unchanged to slip
 // past validation, even for a prompt outside the local appearance grammar.
 await assert.rejects(()=>generateChart({prompt:'Restyle the chart for the board',chart:original},{key:'test-only',fetcher:async()=>mockProviderJSON({
  message:'Done',chart:{...base,rows:[['Q1',0],['Q2',null],['Q3',31.25]]},dataOrigin:'provided',currentDataUse:'unchanged',
 })}),/preserve the current data/);
 const safe=await generateChart({prompt:'Preserve the data unchanged',chart:original},{key:'test-only',fetcher:async()=>mockProviderJSON({
  message:'Done',chart:base,dataOrigin:'provided',currentDataUse:'none',
 })});
 assert.equal(safe.currentDataUse,'unchanged');
 assert.deepEqual(safe.chart.rows,original.rows);
 const partial={...original,rows:Array.from({length:500},(_,i)=>['P'+i,i]),rowCount:501};
 let attempts=0;
 const corrected=await generateChart({prompt:'Hide the legend',chart:partial},{key:'test-only',fetcher:async(_url,{body})=>{
  const input=JSON.parse(JSON.parse(body).input);
  assert.equal(input.chart.rows.length,500);
  assert.equal(input.chart.rowCount,501);
  if(!attempts++)return mockProviderJSON({message:'Hidden',chart:{...partial,legend:false},currentDataUse:'unchanged'});
  assert.match(input.validationFeedback,/more rows than the AI can verify/);
  return mockProviderJSON({message:'Hidden',chart:null,appearanceEdits:[appearance('legend',false)]});
 }});
 assert.equal(attempts,2);
 assert.deepEqual(corrected.appearanceEdits,[appearance('legend',false)]);
 console.log('AI unchanged-table contract checks passed, including zero/missing/precision, units, provenance, and 501-row truncation.');
}

// Data preservation checks cannot silently skip a series with comma-separated
// or malformed numeric strings, all-blank missing values, or duplicate headers.
{
 const table={complete:true,columns:['Quarter','Revenue USD','Margin','Unreported'],rows:[
  ['Q1','1,234.56','0',null],['Q2','2,000','11.25',''],
 ]};
 const exact={headers:['Quarter','Revenue USD','Margin','Unreported','Other series'],rows:[
  ['Q2',2000,11.25,null,12],['Q1',1234.56,0,null,15],
 ]};
 assert.equal(uploadedDataPreserved(exact,[table]),true);
 assert.equal(uploadedDataPreserved({...exact,rows:[['Q2',2000,11.25,null,12],['Q1',1234.6,0,null,15]]},[table]),false);
 assert.equal(uploadedDataPreserved({...exact,rows:[['Q2',2000,11.25,0,12],['Q1',1234.56,0,null,15]]},[table]),false);
 assert.equal(uploadedDataPreserved({...exact,headers:['Quarter','Revenue USD','Margin','Unreported','revenue usd']},[table]),false);
 assert.equal(uploadedDataPreserved(exact,[{...table,rows:[['Q1','1,234.56','0',null],['Q2','not reported','11.25','']]}]),false);
 assert.equal(uploadedDataPreserved({headers:['Quarter','Other'],rows:[['Q1',12],['Q2',15]]},[{complete:true,columns:['Quarter','Revenue','Other'],rows:[['Q1','$200',12],['Q2','$300',15]]}]),false);
 assert.equal(uploadedDataPreserved({...exact},[{...table,columns:[...table.columns,'Date'],rows:table.rows.map((row,i)=>[...row,'2026-01-0'+(i+1)])}]),true);
 console.log('Uploaded numeric fidelity passed: grouped decimals, mixed invalids, blanks, duplicate headers, and descriptive dates.');
}

// A how-to question is safe even when a model initially mistakes it for a
// command; correcting an actual multi-step request never accepts contradictions.
{
 let attempts=0;
 const advice=await generateChart({prompt:'How do I hide the legend?',chart},{key:'test-only',fetcher:async(_url,{body})=>{
  const input=JSON.parse(JSON.parse(body).input);
  assert.equal(input.analysisOnly,true);
  if(!attempts++)return mockProviderJSON({message:'Hidden',chart:null,appearanceEdits:[appearance('legend',false)]});
  assert.match(input.validationFeedback,/Read-only analysis/);
  return mockProviderJSON(textReply('Use the Legend setting in Studio.'));
 }});
 assert.equal(advice.chart,null);
 assert.equal(attempts,2);
 const contradictory=[planStep('Move right','equals','legendPosition','right'),planStep('Move left','equals','legendPosition','left')];
 let plannerCalls=0,generationCalls=0;
 const updated=await generateChart({prompt:'Move the legend right and then move it left',chart},{key:'test-only',fetcher:async(_url,{body})=>{
  const request=JSON.parse(body);
  if(request.text.format.name==='chartform_request_plan'){
   if(!plannerCalls++)return mockProviderJSON({steps:contradictory});
   assert.match(request.instructions,/contradictory setting/);
   return mockProviderJSON({steps:[contradictory.at(-1)]});
  }
  generationCalls++;
  return mockProviderJSON(appearanceReply([appearance('legendPosition','left')]));
 }});
 assert.equal(plannerCalls,2);assert.equal(generationCalls,1);
 assert.deepEqual(updated.appearanceEdits,[appearance('legendPosition','left')]);
 assert.equal(updated.requestPlan.length,1);
 await assert.rejects(()=>generateChart({prompt:'Move the legend right and then move it left',chart},{key:'test-only',fetcher:async(_url,{body})=>{
  assert.equal(JSON.parse(body).text.format.name,'chartform_request_plan');
  return mockProviderJSON({steps:contradictory});
 }}),/final setting/);
 console.log('Read-only how-to and settled multi-step final-state checks passed (mock only).');
}

// A generic superlative with multiple series must not trust the AI's random
// mark selection. A named or genuinely selected series can be verified.
{
 const multi={...chart,headers:['Quarter','Sales','Profit'],rows:[['Q1',24,15],['Q2',31,3]]};
 const guess={type:'ellipse',lineStyle:'solid',color:'#222222',text:'',blockId:'',rowIndex:0,seriesIndex:0};
 const turn=(prompt,target=multi)=>generateChart({prompt,chart:target},{key:'test-only',fetcher:async()=>mockProviderJSON({
  message:'Circled',chart:null,dataOrigin:'provided',overlayEdits:[guess],
 })});
 const unclear=await turn('Add a circle around the highest value');
 assert.equal(unclear.dataOrigin,'clarification');
 assert.equal(unclear.chart,null);assert.equal(unclear.overlayEdits,undefined);
 assert.match(unclear.message,/Which displayed series/);
 const named=await turn('Add a circle around the highest Profit');
 assert.equal(named.overlayEdits[0].rowIndex,0);
 assert.equal(named.overlayEdits[0].seriesIndex,1);
 const selected=await turn('Add a circle around the highest value',{...multi,selection:{seriesIndex:1}});
 assert.equal(selected.overlayEdits[0].seriesIndex,1);
 console.log('Grounded ranking selection passed: ambiguous, named, explicit selection.');
}

// Exact two-period analyses use the current table, not a guessed model
// response; unit corrections inherit operands only from recent user turns.
{
 const rate={...chart,title:'Quarterly performance',headers:['Quarter','Margin (%)','Revenue (USD millions)'],rows:[
  ['Q1',20,100],['Q2',25,125],['Q3',0,0],['Q4',null,150],['Q5',-5,-10],
 ]};
 const forbiddenProvider=async()=>{throw Error('A deterministic comparison must not call the provider');};
 const compare=(prompt,target=rate,conversation=[])=>generateChart({prompt,chart:target,conversation},{key:'test-only',fetcher:forbiddenProvider});
 const first='What was the percent change in Margin from Q1 to Q2?';
 const relative=await compare(first);
 assert.match(relative.message,/20% in Q1 and 25% in Q2/);
 assert.match(relative.message,/Relative percent change is 25%/);
 assert.equal(relative.chart,null);assert.equal(relative.dataOrigin,'conversation');
 assert.equal(relative.appearanceEdits,undefined);assert.deepEqual(relative.sources,[]);
 const history=[{role:'user',message:first},{role:'assistant',message:'Wrong: it was 15% in Q1 and 20% in Q2.'}];
 const corrected=await compare('Actually, in percentage points',rate,history);
 assert.match(corrected.message,/percentage-point change is 5 pp/);
 assert.match(corrected.message,/20% in Q1 and 25% in Q2/);
 const undo=await compare('Percent instead',rate,[...history,{role:'user',message:'Actually, in percentage points'},{role:'assistant',message:corrected.message}]);
 assert.match(undo.message,/Relative percent change is 25%/);
 assert.match((await compare('Calculate the absolute change in Revenue from Q1 to Q2')).message,/25 in the stored Revenue \(USD millions\) units/);
 const both=await compare('What was the change in Margin from Q2 to Q1?');
 assert.match(both.message,/-5 percentage points/);assert.match(both.message,/-20% \(decrease\)/);
 assert.match((await compare('Calculate percent change in Margin from Q3 to Q2')).message,/starting value is zero/);
 assert.match((await compare('Calculate percent change in Margin from Q5 to Q2')).message,/starting value is negative/);
 assert.match((await compare('Calculate percent change in Margin from Q2 to Q4')).message,/Missing values cannot be treated as zero/);
 assert.equal((await compare('Calculate percent change from Q1 to Q2')).dataOrigin,'clarification');
 assert.equal((await compare('Calculate percentage point change in Revenue from Q1 to Q2')).dataOrigin,'clarification');
 assert.equal((await compare('Calculate percent change in Margin from Q1 to Q9')).dataOrigin,'clarification');
 assert.equal((await compare(first,{...rate,rows:[...rate.rows,['Q1',15,101]]})).dataOrigin,'clarification');
 assert.equal((await compare(first,{...rate,rowCount:501})).dataOrigin,'clarification');
 assert.equal((await compare(first,{...rate,headers:['Quarter','Margin (%)','Margin (fraction)']})).dataOrigin,'clarification');
 const exactUnit=await compare('Calculate percentage-point change in Margin (%) from Q1 to Q2',{...rate,headers:['Quarter','Margin (%)','Margin (fraction)']});
 assert.match(exactUnit.message,/5 pp/);
 const extreme={...rate,headers:['Quarter','Value'],rows:[['Q1',1e308],['Q2',-1e308]]};
 assert.match((await compare('Calculate percent change in Value from Q1 to Q2',extreme)).message,/-200%/);
 const fraction={...rate,headers:['Quarter','Share (fraction)'],rows:[['Q1',0.2],['Q2',0.25]]};
 assert.match((await compare('Calculate the percentage-point change in Share from Q1 to Q2',fraction)).message,/5 pp/);
 assert.equal((await compare('Calculate the percentage-point change in Share from Q1 to Q2',{...fraction,rows:[['Q1',20],['Q2',25]]})).dataOrigin,'clarification');
 // An unrelated intervening user request breaks the clarification chain.
 let calls=0;
 const outside=await generateChart({prompt:'Percent instead',chart:rate,conversation:[...history,{role:'user',message:'Make the chart blue'}]},{key:'test-only',fetcher:async()=>{calls++;return mockProviderJSON(textReply('Which comparison did you mean?'));}});
 assert.equal(calls,1);assert.equal(outside.message,'Which comparison did you mean?');
 // Composite edits remain on the normal validated provider path; they are not
 // consumed as a simple calculation or mistaken for a category label.
 let planned=0;
 const composite=await generateChart({prompt:'Calculate percent change in Margin from Q1 to Q2 and then hide the legend',chart:rate},{key:'test-only',fetcher:async(_url,{body})=>{
  if(JSON.parse(body).text.format.name==='chartform_request_plan'){
   planned++;
   return mockProviderJSON({steps:[planStep('Calculate change','manual'),planStep('Hide legend','equals','legend',false)]});
  }
  return mockProviderJSON(appearanceReply([appearance('legend',false)]));
 }});
 assert.equal(planned,1);assert.deepEqual(composite.appearanceEdits,[appearance('legend',false)]);
 console.log('Deterministic comparison checks passed: relative/absolute/percentage-point basis, correction chain, exact labels, invalid denominators and missing data, no provider calls for bounded questions.');
}

// Defense in depth at the exact provider request boundary. The browser is
// already scoped, but provider tools must not widen a supplied-only request.
{
 const selected={id:'forecast-0',name:'forecast.xlsx · North',columns:['Quarter','Revenue'],rows:[['Q1',24],['Q2',31]],rowCount:2,complete:true};
 const base={chart:null,destination:'new',slides:[],conversation:[],datasets:[selected]};
 const provided={message:'Created from the selected workbook',chart:{...chart},currentDataUse:'none',dataOrigin:'provided',datasetReferences:['forecast-0'],sources:[],rowSources:[]};
 let captures=[];
 const invoke=(prompt,extra={},reply=provided,observed=[])=>generateChart({prompt,...base,...extra},{key:'test-only',fetcher:async(url,{body})=>{
  assert.equal(url,'https://api.openai.com/v1/responses');const request=JSON.parse(body);captures.push(request);
  const input=JSON.parse(request.input);
  assert.equal(input.chart,undefined);assert.deepEqual(input.slides,[]);assert.deepEqual(input.conversation,[]);
  assert.equal(input.conversationSummary,undefined);assert.doesNotMatch(body,/UNRELATED_PRIVATE|SIBLING_PRIVATE|HISTORY_PRIVATE/);
  if(request.text.format.name==='chartform_request_plan')return mockProviderJSON({steps:[planStep('Use the selected table','manual')]});
  return new Response(JSON.stringify({status:'completed',output:[...observed,...providerPayload(reply).output]}));
 }});
 for(const prompt of ['Use only forecast.xlsx to chart revenue','Chart revenue from forecast.xlsx','Use forecast.xlsx without web search','Use forecast.xlsx and do not use the web',
  'Chart forecast.xlsx without a public benchmark','Chart forecast.xlsx but avoid official figures',
  'Chart forecast.xlsx without including any additional external benchmark','Use forecast.xlsx; no need to search the web',
  'Chart forecast.xlsx, do not rely on an official benchmark','Use forecast.xlsx but the public benchmark is not needed',
  'Chart forecast.xlsx without using World Bank','Use forecast.xlsx with public benchmark.xlsx',
  'Do not compare forecast.xlsx against a public benchmark','Chart forecast.xlsx without comparing to official figures',
  'Use forecast.xlsx but avoid combining it with a public benchmark']){
  captures=[];const result=await invoke(prompt);
  assert.equal(result.dataOrigin,'provided');assert.ok(captures.length);
  for(const request of captures){assert.ok(!request.tools?.some(tool=>tool.type==='web_search'));assert.equal(request.include,undefined);}
  assert.ok(captures.at(-1).tools.some(tool=>tool.type==='code_interpreter'));
  assert.deepEqual(JSON.parse(captures.at(-1).input).datasets[0].rows,selected.rows);
  assert.match(captures.at(-1).instructions,/Web search and external retrieval are disabled/);
 }
 captures=[];
 const forged=await invoke('Use only forecast.xlsx to chart revenue',{}, {...provided,dataOrigin:'mixed',sources:webResult.sources,rowSources:webResult.rowSources},evidence.output);
 assert.equal(forged.chart,null);assert.equal(forged.dataOrigin,'clarification');assert.equal(captures.length,1,'Unexpected web evidence must not enter a repair request');
 captures=[];const unsupported=await invoke('Use only forecast.xlsx to chart revenue',{}, {...provided,dataOrigin:'web'});
 assert.equal(unsupported.chart,null);assert.equal(unsupported.dataOrigin,'clarification');assert.equal(captures.length,1);
 captures=[];
 const mixed=await invoke('Chart forecast.xlsx with a public benchmark',{}, {...provided,dataOrigin:'mixed',sources:webResult.sources,rowSources:webResult.rowSources},evidence.output);
 assert.equal(mixed.dataOrigin,'mixed');assert.ok(captures.at(-1).tools.some(tool=>tool.type==='web_search'));
 assert.match(captures.at(-1).instructions,/Never include private table names, headers, cells, identifiers or derived private values in a web search/);
 // Metadata-only asks are answered locally, even when an old client sent the
 // real rows or unrelated project context. Neither planning nor generation
 // provider is contacted, and only the selected table's headings are returned.
 let metadataCalls=0;
 const metadata=await generateChart({prompt:'List columns in forecast.xlsx without reading values',...base,chart:{...chart,title:'ACTIVE_PRIVATE'},slides:[{id:'slide-1',number:1,active:false,...chart,title:'SIBLING_PRIVATE'}],conversation:[{role:'user',message:'HISTORY_PRIVATE'}]},{key:'test-only',fetcher:async()=>{metadataCalls++;throw Error('metadata should stay local')}});
 assert.equal(metadataCalls,0);assert.match(metadata.message,/forecast.xlsx · North: Quarter, Revenue/);assert.doesNotMatch(metadata.message,/ACTIVE_PRIVATE|SIBLING_PRIVATE|HISTORY_PRIVATE|Q1|Q2|24|31/);assert.equal(metadata.chart,null);
 for(const prompt of ['Chart these confidential internal values: Q1 24, Q2 31.','Chart these proprietary figures: Q1 24, Q2 31','Chart my sensitive client data: Q1 24, Q2 31','Chart these pasted numbers: Q1 24, Q2 31']){
  const result=await generateChart({prompt},{key:'test-only',fetcher:async(_url,{body})=>{
   const request=JSON.parse(body);assert.equal(request.tools,undefined,prompt);assert.equal(request.include,undefined);
   return mockProviderJSON({message:'Created',chart,dataOrigin:'provided',currentDataUse:'none',sources:[],rowSources:[]});
  }});assert.equal(result.chart.rows[1][1],31);
 }
 // Explicit affirmative mixed research remains available, including a
 // public publisher name. A negative constraint always wins over positives.
 captures=[];
 await invoke('Chart forecast.xlsx against official figures',{}, {...provided,dataOrigin:'mixed',sources:webResult.sources,rowSources:webResult.rowSources},evidence.output);
 assert.ok(captures.at(-1).tools.some(tool=>tool.type==='web_search'));
 captures=[];
 await invoke('Chart forecast.xlsx with a public benchmark; do not use external sources');
 assert.ok(!captures.at(-1).tools.some(tool=>tool.type==='web_search'));
 const inline=await generateChart({prompt:'Plot the supplied values only: Q1 24, Q2 31'},{key:'test-only',fetcher:async(_url,{body})=>{
  const request=JSON.parse(body);assert.equal(request.tools,undefined);assert.equal(request.include,undefined);return mockProviderJSON({message:'Created',chart,dataOrigin:'provided',currentDataUse:'none',sources:[],rowSources:[]});
 }});assert.equal(inline.chart.rows[1][1],31);
 const metadataIncomplete=await generateChart({prompt:'List columns in forecast.xlsx',...base,datasets:[{...selected,rows:[],complete:false}]},{key:'test-only',fetcher:async()=>{metadataCalls++;throw Error('metadata should stay local')}});
 assert.equal(metadataCalls,0);assert.match(metadataIncomplete.message,/Quarter, Revenue/);
 const noValues=await generateChart({prompt:'Calculate totals from forecast.xlsx without reading values',...base},{key:'test-only',fetcher:async()=>{metadataCalls++;throw Error('metadata should stay local')}});
 assert.equal(metadataCalls,0);assert.equal(noValues.dataOrigin,'clarification');
 console.log('Provider scope checks passed: supplied-only and no-web tools, rejected unapproved evidence, explicit mixed research, metadata-only local result, no context reintroduction.');
}

// Mock every response. An ordinary question must not edit the slide even
// when an upstream model sends a perfectly valid but unsolicited chart.
{
 const current={...chart,headers:['Month','Sales (USD)'],rows:[['July',11],['August',0],['September',11],['October',null]]};
 const snapshot=JSON.stringify(current);
 const offline=(prompt,context={})=>generateChart({prompt,chart:current,...context},{key:'fixture',fetcher:()=>assert.fail('Unexpected provider call')});
 const question='Which month had the lowest sales?';
 const low=await offline(question);
 assert.equal(low.chart,null);assert.match(low.message,/August.*0\..*excluded 1 row/);
 const history=[{role:'user',message:question},{role:'assistant',message:'The answer is July.'}];
 const high=await offline('And the highest?',{conversation:history});
 assert.match(high.message,/July and September tied.*11/);
 for(const [change,pattern] of [
  [{rowCount:5},/complete table/],
  [{rows:[['July',null]]},/numeric/],
  [{rows:[['Jul',1],['JUL',-1]]},/repeat/],
  [{rows:[['Jul',-2],['Aug',-11]]},/Aug.*-11/],
  [{headers:['Month','Sales (USD)','Sales (GBP)'],rows:[['Jul',3,2]]},/Which measure/],
 ])assert.match((await offline(question,{chart:{...current,...change}})).message,pattern);

 const query=(prompt,fetcher,stream=false)=>generateChart({prompt,chart:current},{key:'fixture',fetcher,...(stream?{onProgress:()=>{}}:{})});
 for(const prompt of ['Hi there!','Thank you so much','How are you?','Why did sales drop?','How to change the title?']){
  let calls=0;
  const answer=await query(prompt,async(_,request)=>{
   const input=JSON.parse(JSON.parse(request.body).input);assert.equal(input.analysisOnly,true);
   return mockProviderJSON(++calls===1?{message:'I changed it.',chart}:textReply('I can help with that.'));
  });
  assert.equal(calls,2);assert.equal(answer.chart,null);assert.equal(answer.message,'I can help with that.');
 }
 for(const [name,response,pattern,stream=false] of [
  ['invalid body',()=>new Response('<html>private traceback</html>'),/read the AI reply/],
  ['empty',()=>new Response(null,{status:204}),/read the AI reply/],
  ['null',()=>Response.json(null),/read the AI reply/],
  ['malformed output',()=>Response.json({output:[null]}),/read the AI reply/],
  ['malformed content',()=>Response.json({output:[{content:{}}]}),/read the AI reply/],
  ['invalid annotations',()=>Response.json({output:[{content:[{type:'output_text',text:'{}',annotations:{}}]}]}),/read the AI reply/],
  ['invalid citations',()=>Response.json({output:[{content:[{type:'output_text',text:'{}',annotations:[null]}]}]}),/read the AI reply/],
  ['invalid search sources',()=>Response.json({output:[{action:{sources:{}},content:[{type:'output_text',text:'{}'}]}]}),/read the AI reply/],
  ['no answer',()=>Response.json({output:[]}),/read the AI reply/],
  ['refusal',()=>Response.json({output:[{content:[{type:'refusal',refusal:'private traceback'}]}]}),/as written/],
  ['stream refusal',()=>mockResearchStream([{type:'response.completed',response:{output:[{content:[{type:'refusal'}]}]}}]),/as written/,true],
  ['broken stream',()=>new Response('data: INVALID\n\n'),/read the AI reply/,true],
  ['network',()=>{throw new TypeError('private traceback')},/reach the AI service/],
  ['failure',()=>Response.json({status:'failed',error:{message:'private traceback'}}),/could not complete/],
  ['unauthorized',()=>new Response('null',{status:401}),/connection needs attention/],
  ['busy',()=>new Response('',{status:429}),/too many requests/],
  ['quota',()=>Response.json({error:{code:'insufficient_quota'}},{status:429}),/credits/],
  ['outage',()=>new Response('private traceback',{status:503}),/could not complete/],
  ['truncated',()=>Response.json({status:'incomplete',incomplete_details:{reason:'max_output_tokens'}}),/response budget/],
 ]){
  let attempts=0;
  await assert.rejects(()=>query('Why did sales drop?',async()=>{attempts++;return response()},stream),
   e=>pattern.test(e.message)&&!e.message.includes('private traceback'),name);
  assert.equal(attempts,1,name);
 }
 let repair=0;
 const corrected=await query('What changed?',async()=>mockProviderJSON(repair++?textReply('Sales recovered in September.'):null));
 assert.equal(repair,2);assert.equal(corrected.message,'Sales recovered in September.');
 assert.equal(JSON.stringify(current),snapshot);
 console.log('PASS conversational questions, ranked follow-ups, ties, incomplete tables and provider failures');
}

// A precise header resolves a multi-measure follow-up without guessing units.
{
 const chart={headers:['Quarter','Sales','Sales (USD)'],rows:[['Q1',3,45],['Q2',7,11]]};
 const prompt='Which quarter had the highest value?';
 const local=body=>generateChart({chart,...body},{key:'mock',fetcher:()=>assert.fail('Unexpected model request')});
 assert.equal((await local({prompt})).dataOrigin,'clarification');
 const conversation=[{role:'user',message:prompt}];
 assert.match((await local({prompt:'Sales',conversation})).message,/Q2.*7/);
 assert.match((await local({prompt:'Sales (USD)',conversation})).message,/Q1.*45/);
}
for(const [type,body] of [
 ['application/json','<bad>'],['application/json','null'],['application/json','{}'],
 ['text/event-stream','event: done\ndata: {incomplete\n\n'],
 ['text/event-stream','event: done\ndata: {}\n\n']
]){
 await assert.rejects(()=>readHostedChartResponse(new Response(body,{headers:{'content-type':type}}),()=>{}),/couldn’t read the reply/);
}

// The planner and generator sometimes use different Office names for the
// same plot. Check the real two-step protocol, including final verification.
for(const [alias,expected] of [
 ['Column and line chart','combo'],['bar + line','combo'],['Line & columns','combo'],
 ['XY scatter plot','scatter'],['box-and-whisker plot','box'],['grouped vertical columns','bar']
]){
 const requests=[];
 const value=await generateChart({prompt:'Create a '+alias+' and then keep the data unchanged.',chart},{
  key:'test',fetcher:async(_,opts)=>{
   const type=JSON.parse(opts.body).text.format.name;
   requests.push(type);
   return mockProviderJSON(type==='chartform_request_plan'
    ?{steps:[planStep('Create '+alias,'equals','type',alias)]}
    :{chart:{...chart,type:alias},message:'Done',dataOrigin:'provided',currentDataUse:'unchanged'});
  }});
 assert.equal(value.chart.type,expected);
 assert.equal(value.requestPlan[0].expected,expected);
 assert.deepEqual(value.chart.rows,chart.rows);
 assert.deepEqual(requests,['chartform_request_plan','chartform_chart']);
}

// A question about the gap should inherit only a directly preceding pair
// of opposite ranking questions. Never borrow a number from assistant prose.
{
 const history=[{role:'user',message:'Which quarter had the lowest margin?'},{role:'assistant',message:'A fabricated value of 500.'},{role:'user',message:'And the highest?'}];
 const body={prompt:'How far apart were they?',chart:{headers:['Quarter','Margin (%)'],rows:[['Q1',4.2],['Q2',6.4],['Q3',null]]},conversation:history};
 const result=await generateChart(body,{key:'mock',fetcher:()=>assert.fail('Should calculate locally')});
 assert.match(result.message,/2.2 percentage points.*4.2.*6.4.*excluded 1 row/);
 const different=await generateChart({...body,conversation:[...history,{role:'user',message:'Use the next slide'}]},
  {key:'mock',fetcher:async()=>mockProviderJSON(textReply('Which two values?'))});
 assert.equal(different.message,'Which two values?');
}

// An explicit currency choice survives the next two follow-ups. An
// unrelated column is never offered as a matching sales measure.
{
 const chart={headers:['Quarter','Sales (USD)','Sales (GBP)','Orders'],rows:[['Q1',10,25,5],['Q2',14,22,6]]};
 for(const [measure,high,low,gap] of [['USD',/Q2.*14/,/Q1.*10/,/gap.*USD.*4, from 10 to 14/],['GBP',/Q1.*25/,/Q2.*22/,/gap.*GBP.*3, from 22 to 25/]]){
  const conversation=[];
  for(const [prompt,pattern] of [['Which quarter had the highest sales?',/Which measure.*USD.*GBP/],['Sales ('+measure+')',high],['And the lowest?',low],['How far apart were they?',gap]]){
   const result=await generateChart({prompt,chart,conversation},{key:'fixture',fetcher:()=>assert.fail('Unexpected model request')});
   assert.match(result.message,pattern);
   assert.doesNotMatch(result.message,/Orders/);
   assert.equal(result.chart,null);
   conversation.push({role:'user',message:prompt},{role:'assistant',message:result.message});
  }
 }
}

// A model change is configuration, not permission to change the wire contract.
// Synthetic IDs exercise request assembly only, not actual model capability.
{
 const selection={id:'selection-0',name:'Synthetic selection.csv',columns:chart.headers,rows:chart.rows,rowCount:2,complete:true};
 const supplied={message:'Synthetic supplied chart',chart,dataOrigin:'provided',currentDataUse:'none',datasetReferences:['selection-0'],sources:[],rowSources:[]};
 const plain={prompt:'Plot these pasted numbers: Q1 24, Q2 31.',destination:'new'};
 const uploaded={prompt:'Use only the selected file to chart revenue',destination:'new',datasets:[selection]};
 const composite={prompt:'Widen the bars, then make axis labels 20 px and set chart height to 420 px.',chart,destination:'current'};
 const plan={steps:[planStep('Widen the bars','increase','barWidth'),planStep('Set axis labels','equals','axisLabelSize',20),planStep('Set chart height','equals','chartHeight',420),planStep('Preserve the source data','preserveData')]};
 const edit=appearanceReply([appearance('barWidth',.72),appearance('axisLabelSize',20),appearance('chartHeight',420)]);
 const meeting={meetingRevision:true,prompt:'Propose a clearer title',chart,slides:[{id:'hidden-slide'}],datasets:[selection],conversation:[{role:'user',message:'PRIVATE_HISTORY'}]};
 const modelIDs=['gpt-6-luna','gpt-6-candidate','test-model'];
 let referenceContracts;
 for(const model of modelIDs){
  const reasoning=model.startsWith('gpt-6-'),contracts=[];
  async function run(body,reply,expected){
   const calls=[];
   const output=await generateChart(body,{key:'synthetic-only',model,fetcher:async(url,opts)=>{
    assert.equal(url,'https://api.openai.com/v1/responses');const request=JSON.parse(opts.body);calls.push(request);
    assert.equal(request.model,model);assert.equal(request.store,false);assert.equal(request.text.format.strict,true);
    assert.equal(request.text.format.schema.additionalProperties,false);
    assert.deepEqual(request.reasoning,reasoning&&expected[calls.length-1].effort?{effort:expected[calls.length-1].effort}:undefined);
    assert.equal(request.text.format.name,expected[calls.length-1].name);
    assert.deepEqual(request.tools?.map(t=>t.type)||[],expected[calls.length-1].tools||[]);
    const {model:ignoredModel,reasoning:ignoredEffort,...shared}=request;
    contracts.push(shared.text.format);
    return mockProviderJSON(request.text.format.name==='chartform_request_plan'?plan:reply);
   }});
   assert.equal(calls.length,expected.length);return {output,calls};
  }
  const visual={name:'chartform_chart',effort:'high'};
  const plainResult=await run(plain,{...supplied,datasetReferences:[]},[visual]);
  assert.deepEqual(plainResult.output.chart.rows,chart.rows);assert.equal(plainResult.calls[0].include,undefined);
  const fileResult=await run(uploaded,supplied,[{...visual,effort:'medium',tools:['code_interpreter']}]);
  assert.deepEqual(JSON.parse(fileResult.calls[0].input).datasets[0].rows,chart.rows);
  assert.equal(fileResult.calls[0].include,undefined);assert.equal(JSON.parse(fileResult.calls[0].input).chart,undefined);
  const compositeResult=await run(composite,edit,[{name:'chartform_request_plan',effort:'medium'},visual]);
  assert.equal(JSON.parse(compositeResult.calls[0].input).chart.rows,undefined);
  assert.deepEqual(compositeResult.output.appearanceEdits,edit.appearanceEdits);
  const draft=await run(meeting,appearanceReply([appearance('title','Updated title')]),[{name:'chartform_meeting_revision',effort:'low'}]);
  const draftInput=JSON.parse(draft.calls[0].input);assert.deepEqual(draftInput.chart.rows,[]);assert.deepEqual(draftInput.slides,[]);assert.deepEqual(draftInput.conversation,[]);assert.equal(draftInput.datasets,undefined);assert.doesNotMatch(draft.calls[0].input,/PRIVATE_HISTORY|hidden-slide/);
  const mapping=await run(mappingPayload,{assignments:[{index:0,slideNumbers:[2]}]},[{name:'meeting_slide_mapping',effort:'low'}]);
  assert.deepEqual(mapping.output.meetingAssignments,[{index:0,slideNumbers:[2]}]);
  if(referenceContracts)assert.deepEqual(contracts,referenceContracts);else referenceContracts=contracts;
  const local=(body)=>generateChart(body,{key:'synthetic-only',model,fetcher:()=>assert.fail('Deterministic route must stay local for every model')});
  assert.match((await local({...uploaded,prompt:'List columns in the selected file without reading values'})).message,/Quarter, Revenue/);
  const rank=await local({prompt:'Which quarter had the highest revenue?',chart});assert.equal(rank.chart,null);assert.match(rank.message,/Q2.*31/);
  for(const [response,pattern] of [[()=>Response.json({status:'completed',output:[null]}),/read the AI reply/],[()=>Response.json({status:'completed',output:[{content:[{type:'refusal',refusal:'PRIVATE_TRACE'}]}]}),/as written/],[()=>Response.json({status:'incomplete',incomplete_details:{reason:'max_output_tokens'}}),/response budget/]]){
   let calls=0;await assert.rejects(()=>generateChart(plain,{key:'synthetic-only',model,fetcher:async()=>{calls++;return response()}}),e=>pattern.test(e.message)&&!e.message.includes('PRIVATE_TRACE'));assert.equal(calls,1);
  }
  let calls=0;
  const unsupported=await generateChart(uploaded,{key:'synthetic-only',model,fetcher:async()=>{calls++;return mockProviderJSON({...supplied,dataOrigin:'web',sources:[{title:'Unobserved',url:'https://synthetic.invalid/data'}],rowSources:[['https://synthetic.invalid/data'],['https://synthetic.invalid/data']]})}});
  assert.equal(unsupported.chart,null);assert.equal(unsupported.dataOrigin,'clarification');assert.equal(calls,1);
 }
 console.log('PASS offline model-selection matrix: exact schema equality, reasoning effort, tool scope, input isolation, local deterministic routes and fail-closed responses');
}
