// Simulate static and hosted deployments to check which prompts can run locally and which need the AI service.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8');
const layout=require('../category-layout.js');
const gate=require('../ai-context-preview.js');
const code=source.slice(source.indexOf('async function interpret('),source.indexOf('async function worldBankChart('));
const context={chartTypeNames:'line|bar',chartTypeFor:type=>type.toLowerCase(),indicators:[[/unemployment/i,'test']],countries:[[/Canada/i,'CAN','Canada']],worldBankChart:async()=>({connector:'World Bank'}),AbortSignal,Date};
vm.createContext(context);vm.runInContext(code,context);
(async()=>{
 for(const request of ['Chart Canada unemployment in 2020 using Statistics Canada','Chart Canada unemployment in 2020','Chart Canada monthly unemployment in 2020 using World Bank','Chart Canada unemployment in 2020, not World Bank','What was Canada unemployment in 2020 according to the World Bank?','What is the sum: North 15, South 28'])await assert.rejects(()=>context.interpret(request),/source-aware/);
 assert.equal((await context.interpret('Chart Canada unemployment from 2020 to 2023 using World Bank')).connector,'World Bank');
 const supplied=await context.interpret('Bar chart: North 15, South 28');assert.equal(supplied.rows[1][1],28);
 const project={type:'bar',rows:[['North',15],['South',28]],headers:['Region','Sales'],legend:true,infographic:null};
 const updates=[];
 const responses=[];
 const workflow={
  ChartformContextPreview:{dispatch:(body,options)=>gate.dispatch(body,{...options,review:async()=> 'send'})},
  ChartformTwoSourceReconcile:require('../two-source-reconcile.js'),ChartformExplicitFilter:require('../explicit-filter.js'),ChartformExplicitAggregate:require('../explicit-aggregate.js'),ChartformExplicitSort:require('../explicit-sort.js'),ChartformRatioIntent:require('../ratio-intent.js'),ChartformUnitScaleIntent:require('../unit-scale-intent.js'),
  ...context,...require("../statistics.js"),state:project,structuredClone,chartNumber:String,aiHasResult:true,editingInfoChart:false,chatHistory:[],olderAIConversation:[],draft:true,
  TextEncoder,...layout,InfographicStudio:{panelColumns:(_,block)=>block.chartSeries||[]},activeSlide:0,slideDeck:[{}],currentSlideProject:()=>workflow.state,
  $:()=>({value:'infographic'}),hasFormulaDrafts:()=>workflow.draft,hasWorkingDataDraft:()=>false,
  parseDatasetPrompt:()=>null,datasetChartTables:()=>[],datasetFiles:new Map(),waitForDatasetImports:async()=>{},mergeInfographicAssets:infographic=>infographic,location:{hostname:'example.com'},
  fetch:async(_url,options)=>{
   const {prompt}=JSON.parse(options.body);
   const reply=responses.shift();
   assert.equal(prompt,reply.prompt);
   return new Response(JSON.stringify(reply.result),{headers:{'content-type':'application/json'}});
  },
  undoStack:[],applyState:next=>{updates.push(next);workflow.state=next;}
 };
 vm.createContext(workflow);
 vm.runInContext(source.slice(source.indexOf('function sameTableEntries('),source.indexOf('function chartHistoryHint('))+source.match(/function unquoteColumn[^\n]+/)[0]+'\n'+code+source.slice(source.indexOf('function uploadedSourcePrompt('),source.indexOf('function enqueueDatasets('))+source.slice(source.indexOf('function requestedDecimalPlaces('),source.indexOf("for(const id of ['aiContextChoice','studioContextChoice'])"))+source.slice(source.indexOf('function clearAIContextChoices('),source.indexOf('const docks=')),workflow);
 // No provider reply is queued. Small talk stays local, even with a draft.
 assert.equal(await workflow.assistant('Hi'),'Hi! What would you like to know about this slide?');
 assert.equal(await workflow.assistant('Thanks!'),'You’re welcome!');
 assert.equal(workflow.state,project);
 for(const [prompt,message] of [['What is a bar chart?','A bar chart compares categories.'],
  ['How do I hide the legend?', 'Select the legend to edit it.'],
  ['How can I turn my table into a pipeline slide?', 'Use stage counts in separate columns.']]){
  responses.push({prompt,result:{message,chart:null,dataOrigin:'conversation'}});
  assert.equal(await workflow.assistant(prompt),message);
  assert.equal(workflow.state,project);
 }
 assert.equal(updates.length,0);
 const how='How can I create a pipeline slide from my table?';
 responses.push({prompt:how,result:{message:'I made the slide.',chart:{...project,title:'Unwanted'}}});
 assert.match(await workflow.assistant(how),/left your work unchanged/);
 assert.equal(updates.length,0);
 const prompt='Create a single chart of regional sales';
 const chart={...project,title:'Regional sales'};
 responses.push({prompt,result:{message:'I created the chart.',chart,dataOrigin:'provided'}});
 await assert.rejects(()=>workflow.assistant(prompt),/pending formula edits/);
 assert.equal(updates.length,0);
 workflow.draft=false;
 assert.match(await workflow.assistant('Which region had the lowest sales?'),/North.*15/);
 assert.equal(workflow.state,project);
 responses.push({prompt,result:{message:'I created the chart.',chart,dataOrigin:'provided'}});
 assert.equal(await workflow.assistant(prompt),'I created the chart.');
 assert.equal(workflow.state.title,'Regional sales');
 assert.equal(workflow.state.infographic,null);
 assert.equal(await workflow.assistant('Hide the legend'),'Hid the legend.');
 assert.equal(workflow.state.legend,false);
 assert.equal(workflow.state.infographic,null);
 assert.equal(updates.length,2);
 workflow.$=()=>({value:'chart'});
 workflow.state={...workflow.state,infographic:{format:'landscape',blocks:[]}};
 await workflow.assistant('Bar chart: North 15, South 28');
 assert.equal(workflow.state.infographic,null,'Single-chart creation clears a previous blank infographic');
 assert.equal(workflow.state.rows[1][1],28);

 // The initial explanation, summary and rank follow-up must agree, including
 // when two regions share the peak and another is an explicit zero.
 vm.runInContext(source.slice(source.indexOf('function summarize()'),source.indexOf('function requestedDecimalPlaces(')),workflow);
 const tied=await workflow.assistant('Bar chart: North 120, South 0, East 155, West 155');
 assert.match(tied,/East and West tied.*155/);
 const original=JSON.stringify(workflow.state);
 assert.match(await workflow.assistant('Summarize this chart'),/155 in East and West/);
 assert.match(await workflow.assistant('Which category had the highest value?'),/East and West tied for the highest value at 155/);
 assert.equal(JSON.stringify(workflow.state),original);
 const shared=workflow.explainCreatedChart({...workflow.state,rows:[['A',-3],['B',-3],['C',null],['D',-6]]},true);
 assert.match(shared,/A and B tied.*-3/);
 const many=workflow.explainCreatedChart({...workflow.state,rows:Array.from({length:60},(_,i)=>['Item '+i,0])},true);
 assert.match(many,/60 categories.*tied.*0/);
 assert.ok(many.length<200);

 // These go through the same local entry point as the AI composer.
 // No provider reply is queued, so a hosted fallback fails the test.
 await workflow.assistant('Chart revenue: North $1,200.50, South -$850');
 assert.deepEqual(JSON.parse(JSON.stringify(workflow.state.rows)),[['North',1200.5],['South',-850]]);
 assert.equal(workflow.state.headers[1],'revenue ($)');
 assert.equal(workflow.state.yTitle,'$');
 await workflow.assistant('Line chart: Jan 12.5%, Feb 0%, Mar -3%');
 assert.equal(workflow.state.rows[0][1],12.5);
 assert.equal(workflow.state.rows[2][1],-3);
 assert.equal(workflow.state.yTitle,'%');
 assert.equal(workflow.state.type,'line');
 assert.equal((await context.interpret('Chart sales: East 1,250; West 2,000')).rows[1][1],2000);
 for(const prompt of ['Chart sales: East $10, West €20','Chart sales: East 10%, West 20','Chart sales: East 12,34, West 20']){
  await assert.rejects(()=>context.interpret(prompt),/source-aware/);
 }

 const originalLink={title:'Original publisher',url:'https://example.com/original'};
 const retrievedAt='2026-11-30T12:00:00.000Z';
 const originalRows=[['North',15.1234],['South',28]];
// Track row citations as the user filters or replaces the chart data.
 const originalRowSources=originalRows.map(()=>[originalLink.url]);
 const researched={...project,rows:originalRows,title:'Regional sales',source:'Web-sourced data',
  sourceLinks:[originalLink],sourceRows:originalRowSources,sourceRetrievedAt:retrievedAt,link:originalLink.url,
  sourceNote:'Source: Original publisher',webDataEdited:false};
 workflow.state=researched;
 await workflow.assistant('Hide the legend');
 assert.equal(workflow.state.sourceLinks[0],originalLink);
 workflow.update({rows:originalRows.map(row=>[...row])});
 assert.equal(workflow.state.sourceRows,originalRowSources,'Copied identical rows retain row evidence');
 const editPrompt='Restyle the chart as a blue area chart with a concise title';
 responses.push({prompt:editPrompt,result:{message:'I updated the design.',dataOrigin:'provided',currentDataUse:'unchanged',
  chart:{...project,title:'Sales',type:'area',color:'#3366aa',decimals:1}}});
 await workflow.assistant(editPrompt);
 assert.equal(workflow.state.title,'Sales');
 assert.equal(workflow.state.type,'area');
 assert.equal(workflow.state.color,'#3366aa');
 assert.equal(workflow.state.rows[0][1],15.1234,'Formatting retains full precision and ignores re-serialized values');
 assert.equal(workflow.state.sourceRetrievedAt,retrievedAt);
 assert.equal(workflow.state.sourceRows,originalRowSources);
 assert.equal(workflow.state.sourceNote,researched.sourceNote);
 assert.equal(workflow.state.webDataEdited,false);
 workflow.update({rows:[['North',19],['South',28]]});
 assert.equal(workflow.state.sourceLinks[0],originalLink);
 assert.equal(workflow.state.webDataEdited,true);
 assert.equal(workflow.state.sourceRows.length,0);
 workflow.state=researched;
 // Since the reviewed local filter/sort gates, fuzzy category filtering and
 // non-explicit pie reordering are held before any provider request. Preserve
 // the exact project and row links instead of expecting speculative AI edits.
 const filterPrompt='Show only the northern region in the existing data';
 assert.match(await workflow.assistant(filterPrompt),/one exact current numeric header and comparison/);
 assert.equal(workflow.state,researched);
 assert.equal(workflow.state.sourceRows,originalRowSources);
 assert.equal(workflow.state.webDataEdited,false);
 const sortingPrompt='Sort pie slices clockwise from low to high';
 const sorting={...researched,type:'pie',color:'#2468ac',rows:[['North',30],['North',12],['Other',20]],pointColors:{'1:0':'#9966cc'},
  sourceRows:[['north30'],['north12'],['other20']]};
 workflow.state=sorting;
 assert.match(await workflow.assistant(sortingPrompt),/one exact current numeric column and direction/);
 assert.equal(workflow.state,sorting);
 assert.deepEqual(workflow.state.sourceRows,sorting.sourceRows);
 assert.equal(workflow.state.webDataEdited,false);
 workflow.state=researched;
 const replacementPrompt='Create a new revenue chart using the values in my message';
 responses.push({prompt:replacementPrompt,result:{message:'I used the new figures.',dataOrigin:'provided',currentDataUse:'none',
  chart:{...project,rows:workflow.state.rows}}});
 await workflow.assistant(replacementPrompt);
 assert.equal(workflow.state.sourceLinks.length,0,'New data can coincide with the previous rows');
 assert.equal(workflow.state.sourceRetrievedAt,'');
 assert.equal(workflow.state.webDataEdited,false);
 workflow.state=researched;
 await workflow.assistant('Bar chart: North 10, South 12');
 assert.equal(workflow.state.sourceLinks.length,0,'Local pasted values replace the dataset');
 assert.equal(workflow.state.sourceRetrievedAt,'');
 workflow.state=researched;
 const newLink={title:'New publisher',url:'https://example.com/replacement'};
 const researchPrompt='Chart official regional population in 2024';
 responses.push({prompt:researchPrompt,result:{message:'I used the new publisher.',dataOrigin:'web',currentDataUse:'none',
  sources:[newLink],rowSources:[[newLink.url]],chart:{...project,rows:[['North',10000]]}}});
 await workflow.assistant(researchPrompt);
 assert.equal(workflow.state.sourceLinks[0].url,newLink.url);
 assert.equal(workflow.state.sourceRows[0][0],newLink.url);
 assert.equal(workflow.state.webDataEdited,false);

 workflow.state={...researched,color:'#112233',pointColors:{'0:0':'#008080'}};
 await workflow.assistant('Make South bar red');
 assert.equal(workflow.state.color,'#112233');
 assert.equal(workflow.state.pointColors['0:0'],'#008080');
 assert.equal(workflow.state.pointColors['1:0'],'#ff0000');
 assert.equal(workflow.state.sourceRows,originalRowSources);
 const piePrompt='Recolor the slice representing South';
 workflow.state={...workflow.state,type:'pie'};
 responses.push({prompt:piePrompt,result:{message:'I recolored the slice.',dataOrigin:'provided',currentDataUse:'unchanged',pointStylesOnly:true,
  pointStyleEdits:[{blockId:'',rowIndex:1,seriesIndex:0,color:'#ff00ff'}],chart:null}});
 await workflow.assistant(piePrompt);
 assert.equal(workflow.state.type,'pie','A mark-only reply cannot change chart type');
 assert.equal(workflow.state.color,'#112233','A mark-only reply cannot change the base color');
 assert.equal(workflow.state.pointColors['0:0'],'#008080');
 assert.equal(workflow.state.pointColors['1:0'],'#ff00ff');
// Route appearance changes to the matching panel and mark.
 const panels={...workflow.state,headers:['Region','Sales','Expenses'],rows:[['North',1,2],['South',3,4]],
  pointColors:{'0:1':'#ff9900'},infographic:{blocks:[
   {id:'a',kind:'chart',chartSeries:[2],chartOptions:{categoryOrder:[1,0]}},
   {id:'b',kind:'chart',chartSeries:[1]}, {id:'milestones',kind:'timeline'}, {id:'words',kind:'wordcloud',wordStyles:[{word:'North',size:33}]}
  ]}};
 const panelEdit=workflow.applyPointStyleEdits({},panels,[
  {blockId:'a',rowIndex:1,seriesIndex:1,color:'#0033ff'},
  {blockId:'milestones',rowIndex:1,seriesIndex:0,color:'#0033ff'},
  {blockId:'words',rowIndex:0,seriesIndex:0,color:'#0033ff'}
 ]);
 const edits=panelEdit.infographic.blocks;
 assert.equal(edits[0].chartOptions.pointColors['0:0'],'#0033ff','Panel mark keys use panel order and local series positions');
 assert.equal(edits[0].chartOptions.pointColors['1:0'],'#ff9900','Editing one mark retains other inherited mark colors');
 assert.equal(edits[1],panels.infographic.blocks[1]);
 assert.equal(edits[2].chartOptions.pointColors['1:0'],'#0033ff');
 assert.equal(edits[3].wordStyles[0].size,33);
 assert.equal(edits[3].wordStyles[0].color,'#0033ff');
 assert.throws(()=>workflow.applyPointStyleEdits({},panels,[{blockId:'a',rowIndex:1,seriesIndex:0,color:'#0033ff'}]),/no longer in this chart panel/);

 // Entering Chartform AI from Studio must retain the chart even when its title and source match the example.
 workflow.initial={...project,title:'Example',source:'Illustrative dataset',color:'#849cff'};
 workflow.freshStudioProject=()=>({...workflow.initial,type:"bar",columnDepth:true});
 const studioChart={...workflow.initial,color:'#112233'};
 workflow.aiHasResult=false;
 for(const hash of ['#studio','#ai']){
  workflow.location={hostname:'example.github.io',hash};
  workflow.state={...studioChart};
  assert.equal(await workflow.assistant('Hide the legend; Make South bar red'),'Hid the legend. I changed the color of the South mark.');
  assert.equal(workflow.state.legend,false);
  assert.equal(workflow.state.pointColors['1:0'],'#ff0000');
  assert.equal(workflow.state.rows,studioChart.rows);
 }
 workflow.location={hostname:'example.com',hash:'#ai'};
 const hostedPrompt='Give the chart a clearer headline and move its legend underneath';
 responses.push({prompt:hostedPrompt,result:{message:'I updated the chart.',dataOrigin:'provided',chart:null,
  appearanceEdits:[{blockId:'',field:'title',value:'Sales by region'},{blockId:'',field:'legendPosition',value:'bottom'}]}});
 assert.equal(workflow.aiRequestPayload(hostedPrompt,false).chart.color,'#112233');
 assert.equal(await workflow.assistant(hostedPrompt),'I updated the chart.');
 assert.equal(workflow.state.title,'Sales by region');
 assert.equal(workflow.state.legendPosition,'bottom');
 assert.equal(workflow.state.rows,studioChart.rows);

 workflow.state=structuredClone(workflow.initial);
 const blankChart=workflow.state;
 assert.equal(workflow.aiRequestPayload('Chart regional sales',false).chart,null);
 for(const prompt of ['Hide the legend; Show data labels','Summarize this chart','Turn this into an infographic']){
  assert.match(await workflow.assistant(prompt),/Create or open a chart first/);
  assert.equal(workflow.state,blankChart);
 }

 // The Studio welcome slide uses a dollar-millions readout. A new local
 // chart must never inherit its units, even when started from the AI page.
 workflow.initial={...workflow.initial,readout:null,columnDepth:false,showYAxis:true};
 workflow.freshStudioProject=()=>({...workflow.initial,readout:{enabled:true,prefix:'$',suffix:'M'},columnDepth:true,showYAxis:false});
 for(const hash of ['#ai','#studio']){
  workflow.location.hash=hash;
  workflow.state={...workflow.freshStudioProject(),projectName:'Planning'};
  await workflow.assistant('Line chart: Jan 12.5%, Feb 0%, Mar -3%');
  assert.equal(workflow.state.readout,null);
  assert.equal(workflow.state.showYAxis,true);
  assert.equal(workflow.state.columnDepth,false);
  assert.equal(workflow.state.yTitle,'%');
  assert.equal(workflow.state.projectName,'Planning');
 }

 console.log('Public routing passed: explicit publisher and frequency are preserved; local supplied values, text-only replies, explicit creation and edits still work.');
})().catch(error=>{console.error(error);process.exitCode=1;});
