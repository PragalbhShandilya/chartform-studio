import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {generateChart,slideConversationContext} from '../scripts/chart-ai.mjs';
const base={title:'Revenue',subtitle:'USD',type:'bar',headers:['Region','Revenue'],rows:[['North',1.234567],['South',28]],color:'#849cff',background:'#000000',grid:true,legend:true,motion:'none',source:'Project data',infographic:null};
const first={...base,secret:'never transmit',referenceImage:'data:image/png;base64,private'};
const second={...base,title:'Costs',rows:[['North',8],['South',12]]};
const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('function preferredAIFormat('),source.indexOf('async function assistant('));
const deck=[{project:first},{}];
const context={state:second,slideDeck:deck,activeSlide:1,editingInfoChart:null,maxProjectSlides:30,chatHistory:[],TextEncoder,structuredClone,initial:base,
 $:()=>({value:'new-chart'}),currentSlideProject:()=>context.state,requireAppliedChartDrafts(){},update(changes){context.state={...context.state,...changes}},
 addProjectSlides(projects){deck.push(...projects.map(project=>({project})));context.state=projects[0];}};
vm.createContext(context);vm.runInContext(code,context);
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
assert.equal(slideConversationContext([{...payload.slides[0],id:'fake'}]).length,0);
console.log('Cross-slide AI checks passed: source context, precision, asset exclusion, new-slide isolation and validated references.');
