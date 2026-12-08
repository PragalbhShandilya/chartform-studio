const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8');
const code=source.slice(source.indexOf('async function interpret('),source.indexOf('async function worldBankChart('));
const context={chartTypeNames:'line|bar',chartTypeFor:type=>type,indicators:[[/unemployment/i,'test']],countries:[[/Canada/i,'CAN','Canada']],worldBankChart:async()=>({connector:'World Bank'}),AbortSignal,Date};
vm.createContext(context);vm.runInContext(code,context);
(async()=>{
 for(const request of ['Chart Canada unemployment in 2020 using Statistics Canada','Chart Canada unemployment in 2020','Chart Canada monthly unemployment in 2020 using World Bank','Chart Canada unemployment in 2020, not World Bank','What was Canada unemployment in 2020 according to the World Bank?','What is the sum: North 15, South 28'])await assert.rejects(()=>context.interpret(request),/source-aware/);
 assert.equal((await context.interpret('Chart Canada unemployment from 2020 to 2023 using World Bank')).connector,'World Bank');
 const supplied=await context.interpret('Bar chart: North 15, South 28');assert.equal(supplied.rows[1][1],28);
 const project={type:'bar',rows:[['North',15],['South',28]],headers:['Region','Sales'],legend:true,infographic:null};
 const updates=[];
 const responses=[];
 const workflow={
  ...context,state:project,editingInfoChart:false,chatHistory:[],draft:true,
  TextEncoder,activeSlide:0,slideDeck:[{}],currentSlideProject:()=>workflow.state,
  $:()=>({value:'infographic'}),hasFormulaDrafts:()=>workflow.draft,hasWorkingDataDraft:()=>false,
  parseDatasetPrompt:()=>null,mergeInfographicAssets:infographic=>infographic,location:{hostname:'example.com'},
  fetch:async(_url,options)=>{
   const {prompt}=JSON.parse(options.body);
   const reply=responses.shift();
   assert.equal(prompt,reply.prompt);
   return new Response(JSON.stringify(reply.result),{headers:{'content-type':'application/json'}});
  },
  update:changes=>{updates.push(changes);workflow.state={...workflow.state,...changes};}
 };
 vm.createContext(workflow);
 vm.runInContext(code+source.slice(source.indexOf('function requestedDecimalPlaces('),source.indexOf('const docks=')),workflow);
 for(const [prompt,message] of [['Hi','Hi!'],['What is a bar chart?','A bar chart compares categories.']]){
  responses.push({prompt,result:{message,chart:null,dataOrigin:'conversation'}});
  assert.equal(await workflow.assistant(prompt),message);
  assert.equal(workflow.state,project);
 }
 assert.equal(updates.length,0);
 const prompt='Create a single chart of regional sales';
 const chart={...project,title:'Regional sales'};
 responses.push({prompt,result:{message:'I created the chart.',chart,dataOrigin:'provided'}});
 await assert.rejects(()=>workflow.assistant(prompt),/pending formula edits/);
 assert.equal(updates.length,0);
 workflow.draft=false;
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

 console.log('Public routing passed: explicit publisher and frequency are preserved; local supplied values, text-only replies, explicit creation and edits still work.');
})().catch(error=>{console.error(error);process.exitCode=1;});
