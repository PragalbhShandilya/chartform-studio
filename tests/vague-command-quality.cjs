'use strict';
const A=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const s=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const chunk=(a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)+1));
const c={indicators:[[/\bgdp\b/i],[/inflation|consumer price/i],[/unemployment/i],[/population/i],[/life expectancy/i]],countries:[[/\bindia\b/i],[/\bchina\b/i],[/\b(us|usa|united states)\b/i],[/\bcanada\b/i]],canonicalOverlayType:x=>x==='ellipse'?'oval':x};
vm.createContext(c);vm.runInContext(chunk('function vagueCommandClarification(','function preferredAIFormat('),c);
const decide=(s,o={})=>c.vagueCommandClarification(s,{selected:new Set(),...o});
const chart={blank:false,uploaded:false},blank={blank:true,uploaded:false},data={blank:true,uploaded:true};
const asks=[
 ['Create a chart',blank,/What should the chart show/],['Please make me a line chart',blank,/What should the chart show/],['Can you plot?',blank,/What should the chart show/],['Make an infographic',blank,/What should/],
 ['Create a presentation',blank,/What should the presentation cover/],['Make a new slide',chart,/What should the presentation cover/],['Update this slide',chart,/What would you like to change/],['Make it better',chart,/layout, colours, labels or data/],['Make it clearer',chart,/layout, colours, labels or data/],['Make this clearer',blank,/create or improve/],['Make this chart clearer',chart,/layout, colours, labels or data/],['Make it look clearer',chart,/layout, colours, labels or data/],['Make it look better',chart,/layout/],['Polish the chart',chart,/layout/],['Fix it',blank,/create or improve/],
 ['Same as before',chart,/Which earlier chart/],['Do it again',chart,/Which earlier chart/],['Use the same as before',chart,/Which earlier chart/],['Change the title to',chart,/new text/],['Rename the x-axis title',chart,/new text/],['Change the primary color to',chart,/Which colour/],['Delete it',chart,/Which specific/],['Clear everything',chart,/Which specific/],
 ['Chart revenue',blank,/source or values/],['Chart sales',data,/group/],['Plot profit',chart,/group/],['Chart my data',blank,/Upload a file or paste/],['Plot our spreadsheet',data,/metric and grouping/],['Chart revenue from my Excel file',blank,/Which file/],['Chart growth for India',chart,/Which kind/],
 ['Chart India GDP using World Bank',chart,/year or year range/],['Chart GDP from World Bank',blank,/country or region/],['Chart India using World Bank',blank,/indicator/],['Chart India GDP and inflation using World Bank',chart,/indicator/],
 ['Delete the circle',{...chart,overlays:[{type:'oval'},{type:'oval'}]},/Which circle/],['Make the arrow red',{...chart,overlays:[{type:'arrow'},{type:'arrow'}]},/Which arrow/],['Remove the overlay',{...chart,overlays:[]},/existing overlay/],['Remove the rectangle',{...chart,overlays:[{type:'rectangle'},{type:'rectangle'}],selected:new Set(['overlay:0','overlay:1'])},/Which rectangle/]
];
for(const [p,o,pattern] of asks){const reply=decide(p,o);A.match(reply,pattern,p);A.equal((reply.match(/\?/g)||[]).length,1,p);A(reply.length<=150,p);}
const exact=[
 'Bar chart: North 15, South 28','Chart revenue: North $1,200.50, South -$850','Chart Canada unemployment from 2020 to 2023 using World Bank','Chart Singapore GDP in 2020 using World Bank','Chart Canada poverty in 2020 using World Bank','Chart Canada monthly unemployment in 2020 using World Bank','Chart revenue by region using my data','Show the legend','Hide value labels','Make it a line chart','Change the title to “Operating Profit”','Change the title to “Make it clearer”','Make the chart clearer using bigger labels','Set the primary color to #ff0000','Add a circle','Undo','Summarize this chart','What was the highest revenue?','Chart sum of Revenue by Region','Filter to North only','Sort by Revenue descending','Convert to millions','Compute revenue minus cost','What is Revenue in US for 2026?','Create a 4-slide presentation on regional revenue','Create a new slide using Slide 1','Replicate the layout of Slide 3','How do I change gridlines?','Change the chart font to Arial','Delete the circle on Slide 3'
];
for(const p of exact)A.equal(decide(p,chart),'',p);
A.equal(decide('Delete the circle',{...chart,overlays:[{type:'oval',id:'one'}]}),'');A.equal(decide('Make the arrow red',{...chart,overlays:[{type:'arrow'},{type:'arrow'}],selected:new Set(['overlay:1'])}),'');
const ordinary={type:'bar',headers:['Region','Revenue'],rows:[['CA',25.5],['UK',0]]};
A.equal(decide('Show me the numbers',{...chart,project:ordinary}),'Would you like value labels on the chart, or the chart’s data table?');
for(const q of ['Do not show me the numbers','Show me the numbers; Hide legend','Change the title to “Show me the numbers”','Show me the numbers to two decimals','Show the numbers'])A.equal(decide(q,{...chart,project:ordinary}),'',q);
for(const o of [{...blank,project:ordinary},{...chart,project:{...ordinary,type:'pie'}},{...chart,project:{...ordinary,infographic:{}}},{...chart,project:{...ordinary,complete:false}},{...chart,project:{...ordinary,portableExecutiveSummary:{}}},{...chart,project:ordinary,editing:true},{...chart,project:{...ordinary,_panelRowOrder:[0,1]}},{...chart,project:{...ordinary,rowCount:20}}])A.equal(decide('Show me the numbers',o),'');
A.equal(c.vagueFollowupPlan('Show me the numbers','Would you like value labels on the chart, or the chart’s data table?'),null);
const conflicting=c.conflictingChartEdit;
A.equal(conflicting([{changes:{legend:true}},{changes:{legend:false}}]),'legend');A.equal(conflicting([{changes:{title:'A'}},{changes:{title:'B'}}]),'title');A.equal(conflicting([{changes:{type:'line'}},{changes:{type:'bar'}}]),'type');A.equal(conflicting([{changes:{grid:true}},{changes:{legend:false}},{changes:{grid:true}}]),'');
A.equal(conflicting([{changes:{readout:{mode:'year'}}},{changes:{readout:{mode:'previous'}}}]),'');
// Use the exact assistant entry point with fail-on-fallback and independent
// explicit intent sentinels; ensure clarifications short-circuit before deck,
// source lookup or chart preparation, not merely that a helper returns a string.
const other={intent:()=>({kind:'other'})};
Object.assign(c,{state:{headers:['Region','Revenue'],overlays:[]},isBlankAIConversation:()=>c.blank,datasetFiles:new Map(),selectedChartObjects:new Set(),ChartformTwoSourceReconcile:{requested:()=>false},ChartformExplicitFilter:other,ChartformExplicitAggregate:other,ChartformExplicitSort:other,ChartformRatioIntent:other,ChartformUnitScaleIntent:other,requestedDeck:()=>A.fail('Unexpected deck planning'),chartAssistant:()=>A.fail('Unexpected chart or provider path'),hostedChartAssistant:()=>A.fail('Unexpected hosted provider'),chartGuidanceQuestion:()=>false});
vm.runInContext(chunk('async function assistant(','function presentLocalChart('),c);
(async()=>{for(const [p,o,pattern] of asks){c.blank=o.blank;c.state.overlays=o.overlays||[];c.selectedChartObjects=o.selected||new Set();c.datasetFiles=o.uploaded?new Map([['Synthetic',{tables:[]}]]):new Map();A.match(await c.assistant(p,undefined,()=>{},false),pattern,p);}
 let count=0;c.ChartformExplicitAggregate={intent:()=>({kind:'hold'})};c.explicitAggregateAssistant=()=>{count++;return 'Exact-route refusal'};A.equal(await c.assistant('Chart revenue',undefined,()=>{},false),'Exact-route refusal');A.equal(count,1);
 console.log('PASS '+asks.length+' vague decisions before provider/deck/mutation; '+exact.length+' explicit controls, unique object selection and scalar conflict');})().catch(e=>{console.error(e);process.exitCode=1});
