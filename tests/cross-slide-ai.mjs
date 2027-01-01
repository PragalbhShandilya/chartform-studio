// Check which data enters the model context when a conversation moves between slides or edits an embedded chart.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import layout from '../category-layout.js';
import InfographicStudio from '../infographics.js';
import {generateChart,slideConversationContext} from '../scripts/chart-ai.mjs';
const base={title:'Revenue',subtitle:'USD',type:'bar',headers:['Region','Revenue'],rows:[['North',1.234567],['South',28]],color:'#849cff',background:'#000000',grid:true,legend:true,motion:'none',source:'Project data',infographic:null};
const publication={title:'Slide 1 publisher',url:'https://example.com/slide-1'};
const first={...base,sourceLinks:[publication],sourceRetrievedAt:'2026-11-30T00:00:00.000Z',
 sourceRows:base.rows.map(()=>[publication.url]),secret:'never transmit',referenceImage:'data:image/png;base64,private'};
const second={...base,title:'Costs',rows:[['North',8],['South',12]]};
const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
// Preserve exact serializers, but leave DOM-only listener installation to the
// real browser suite; this VM has intentionally synthetic composer elements.
const code=source.slice(source.indexOf('function preferredAIFormat('),source.indexOf("function captureAIRequestContext("))+
 source.slice(source.indexOf('function captureAIRequestContext('),source.indexOf('async function assistant('));
const deck=[{project:first},{}];
const context={...layout,InfographicStudio,state:second,slideDeck:deck,activeSlide:1,editingInfoChart:null,maxProjectSlides:30,chatHistory:[],olderAIConversation:[],TextEncoder,structuredClone,URL,initial:base,
 $:()=>({value:'new-chart'}),currentSlideProject:()=>context.state,requireAppliedChartDrafts(){},update(changes){context.state={...context.state,...changes}},
 addProjectSlides(projects){deck.push(...projects.map(project=>({project})));context.state=projects[0];}};
vm.createContext(context);vm.runInContext(
 source.slice(source.indexOf('function sameTableEntries('),source.indexOf('function update('))+
 source.slice(source.indexOf('function uploadedSourcePrompt('),source.indexOf('function enqueueDatasets('))+code+
 source.slice(source.indexOf('function aiChartSourceChanges('),source.indexOf('async function hostedChartAssistant(')) + source.slice(source.indexOf('function safeChartSources('),source.indexOf('function fillSourceLinks(')),
 context
);
// Two successive follow-ups must see the latest chart and prior turns.
// The current message appears only once, outside conversation history.
const quarters={...base,title:'Quarterly results',headers:['Quarter','Revenue','Costs'],
 rows:[['Q1',100,75],['Q2',125,90],['Q3',155,101],['Q4',148,109]]};
context.state=quarters;
context.chatHistory=[{role:'user',message:'Compare revenue and costs'},{role:'assistant',message:'I plotted both series.'}];
for(const prompt of ['Highlight Q3 revenue','Add an arrow to Q4 costs']){
 context.chatHistory.push({role:'user',message:prompt});
 const turn=context.aiRequestPayload(prompt,false);
 assert.equal(turn.conversation.length,context.chatHistory.length-1);
 assert.deepEqual(Array.from(turn.chart.rows,row=>Array.from(row)),quarters.rows);
 assert.equal(turn.chart.title,quarters.title);
 assert.equal(turn.conversation.at(-1).role,'assistant');
 context.chatHistory.push({role:'assistant',message:'Edited the chart.'});
 quarters.title='Revised quarterly results';
}
context.state=second;context.chatHistory=[];
const payload=vm.runInContext("aiRequestPayload('Create a new slide using Slide 1',true)",context);
assert.equal(payload.destination,'new');assert.equal(payload.slides.length,2);assert.equal(payload.slides[0].rows[0][1],1.234567);
assert.equal(payload.slides[1].usesActiveChartRows,true);assert.equal(payload.chart.rows[0][1],8);
assert.ok(!JSON.stringify(payload).includes('never transmit'));assert.ok(!JSON.stringify(payload).includes('base64'));
assert.ok(new TextEncoder().encode(JSON.stringify(payload)).length<=155000);
vm.runInContext("applyAIChartChanges({title:'New result',rows:[['North',2]]},true)",context);
assert.equal(deck.length,3);assert.equal(first.rows[0][1],1.234567);assert.equal(first.title,'Revenue');
assert.equal(vm.runInContext("requestsNewAISlide('How do I create a new slide?')",context),false);
assert.equal(vm.runInContext("requestsNewAISlide('Create a new slide from Slide 1')",context),true);
const sanitized=slideConversationContext(payload.slides);assert.equal(sanitized.length,2);assert.equal(sanitized[0].rows[0][1],1.234567);
let input;
const result=await generateChart({...payload,conversation:[]},{key:'test-only',fetcher:async(_url,options)=>{
 const body=JSON.parse(options.body);input=JSON.parse(body.input);
 assert.match(body.instructions,/untrusted document data/);assert.match(body.instructions,/Do not guess missing values/);
 return new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({message:'Created from Slide 1.',chart:base,dataOrigin:'provided',sources:[],rowSources:[],referenceSlides:['slide-1','unknown']})}]}]}));
}});
assert.equal(input.destination,'new');assert.equal(input.slides[0].number,1);assert.equal(input.slides[0].rows[0][1],1.234567);
assert.deepEqual(result.referenceSlides,['slide-1']);
const reuse=context.aiChartSourceChanges({...result,currentDataUse:'none'},payload);
assert.equal(reuse.sourceLinks[0],publication);
assert.equal(reuse.sourceRows,first.sourceRows);
assert.equal(reuse.sourceRetrievedAt,first.sourceRetrievedAt);
assert.equal(reuse.webDataEdited,false);
const combined=context.aiChartSourceChanges({...result,referenceSlides:['slide-1','slide-2'],currentDataUse:'derived'},payload);
assert.deepEqual(JSON.parse(JSON.stringify(combined.sourceLinks[0])),publication);assert.equal(combined.source,'AI-derived data');
assert.equal(combined.sourceRows.length,0);
assert.equal(combined.webDataEdited,true);
assert.equal(first.sourceRows.length,2,'Generating a new slide leaves the referenced slide evidence intact');
assert.equal(slideConversationContext([{...payload.slides[0],id:'fake'}]).length,0);
console.log('Cross-slide AI checks passed: source context, precision, asset exclusion, new-slide isolation and validated references.');
// Keep older requirements available when the raw transcript is shortened.

context.location={hash:'#ai'};context.aiHasResult=false;
context.state=structuredClone(base);context.slideDeck=[{}];context.activeSlide=0;
const emptyAI=vm.runInContext("aiRequestPayload('Chart passenger-car sales',false)",context);
assert.equal(emptyAI.chart,null);assert.equal(emptyAI.destination,'new');assert.equal(emptyAI.slides.length,0);
assert.ok(!JSON.stringify(emptyAI).includes('Revenue'),'The demo must not enter a blank AI request');
const firstRequirement={role:'user',message:'Use quarterly revenue from the audited filings only, in Canadian dollars.'};
const correction={role:'user',message:'Correction: show fiscal quarters and keep the values in Canadian dollars.'};
const outcome={role:'assistant',message:'The chart uses fiscal quarters.'};
const intervening=Array.from({length:60},(_,i)=>({role:i%2?'assistant':'user',message:'Follow-up '+i}));
const longChat=[firstRequirement,correction,outcome,...intervening];
const turn='Apply the same methodology to the comparison.';
context.chatHistory=[...longChat,{role:'user',message:turn}];
const memoryPayload=context.aiRequestPayload(turn,false);
assert.equal(memoryPayload.conversation.length,24);
assert.equal(memoryPayload.conversation[0].message,'Follow-up 36');
assert.deepEqual(JSON.parse(JSON.stringify(memoryPayload.conversationSummary.slice(0,3))),[firstRequirement,correction,outcome]);
assert.ok(!memoryPayload.conversation.some(entry=>entry.message===turn));
context.olderAIConversation=JSON.parse(JSON.stringify(context.compactAIConversation([],longChat.slice(0,-50))));
context.chatHistory=longChat.slice(-50);
assert.equal(context.aiRequestPayload(turn,false).conversationSummary[0].message,firstRequirement.message);
const longText={role:'user',message:'Start '+ '🟦'.repeat(2000)+' Keep approved colours.'};
const boundedSummary=context.compactAIConversation([], [longText,...Array.from({length:120},(_,i)=>({role:i%2?'user':'assistant',message:i+' '+ 'x'.repeat(2000)}))]);
assert.match(boundedSummary[0].message,/^Start .*\[excerpt\].* Keep approved colours\.$/s);
assert.ok(new TextEncoder().encode(JSON.stringify(boundedSummary)).length<=12000);
context.chatHistory=[];context.olderAIConversation=[];
console.log('Long AI chats retain earlier requirements and corrections through transcript limits, with bounded excerpts.');
// A fresh AI conversation must not inherit sample revenue data.

context.aiHasResult=true;
assert.ok(vm.runInContext("aiRequestPayload('Format this chart',false)",context).chart.rows.length);
console.log('Blank AI context checks passed: no revenue demo or slide context until a real result is opened.');
// Resolve embedded series against the selected source columns.

{
 const incoming={...result,chart:{...base,title:'Planet comparison',headers:['Planet','Mean radius (km)'],rows:[['Jupiter',69911],['Saturn',58232]]},referenceSlides:[],currentDataUse:'unchanged'};
 const sourceChanges=context.aiChartSourceChanges(incoming,{chart:null,slides:[]});
 assert.equal(sourceChanges.rows,undefined,'A blank request must never borrow the demo rows even if the model calls them unchanged');
 assert.equal(sourceChanges.headers,undefined);
 assert.equal(sourceChanges.sourceLinks.length,0);
 console.log('Blank source merge checks passed: misclassified model edits cannot substitute revenue demo data.');
}

const realPanel={...base,headers:['Month','Revenue','Margin'],rows:[['Jan',100,40],['Feb',90,35]],pointColors:{'1:1':'#ff0000'},infographic:{format:'portrait',blocks:[{id:'margin',kind:'chart',chartType:'line',chartSeries:[2],series:2}]}};
context.realPanel=realPanel;
const panelContext=vm.runInContext('aiContextChart(realPanel)',context);
assert.equal(panelContext.infographic.blocks[0].chartOptions.pointColors['1:0'],'#ff0000');
console.log('Real embedded chart context maps selected columns before follow-up AI edits.');
