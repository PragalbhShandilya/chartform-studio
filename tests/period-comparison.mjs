// A plausible provider answer can still be for the wrong baseline. Pin the
// operands, numeric answer and absence of edits/requests across real turns.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {generateChart} from '../scripts/chart-ai.mjs';
import statistics from '../statistics.js';
import ChartformExplicitSort from '../explicit-sort.js';
import ChartformExplicitFilter from '../explicit-filter.js';
import ChartformExplicitAggregate from '../explicit-aggregate.js';
import ChartformRatioIntent from '../ratio-intent.js';
import ChartformUnitScaleIntent from '../unit-scale-intent.js';
import ChartformTwoSourceReconcile from '../two-source-reconcile.js';

const chart={title:'Sales',headers:['Month','Sales (USD)'],type:'bar',subtitle:'',
 rows:[['Jan 2026',150],['Dec 2025',120],['Jan 2025',100],['2026-02',180],['February 2025',90]],
 color:'#333333',background:'#ffffff',motion:'none',grid:true,legend:true};
const first='Calculate percent change in Sales from Dec 2025 to Jan 2026';
const correct='Actually, use Jan 2025 as the base instead.';
const yearly='What was YoY growth in Sales in Jan 2026?';
const monthly='Actually, use MoM instead.';
const wrong='Growth was 25% versus December.';
let calls=0,checked=0;
const options={key:'fixture',fetcher:async()=>{
 calls++;
 return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({
  message:wrong,dataOrigin:'conversation',chart:null,sources:[],rowSources:[]
 })}]}]});
}};
const turn=message=>[{role:'user',message},{role:'assistant',message:wrong}];
async function check(prompt,pattern,table=chart,past=[],origin='conversation'){
 const body={prompt,chart:table,conversation:past.flatMap(turn)};
 const original=structuredClone(body);
 const result=await generateChart(body,options);
 assert.equal(calls,0,prompt);
 assert.deepEqual(body,original);
 assert.equal(result.chart,null);
 assert.equal(result.dataOrigin,origin,prompt+' → '+result.message);
 assert.deepEqual(result.sources,[]);
 assert.deepEqual(result.rowSources,[]);
 assert.equal(result.appearanceEdits,undefined);
 assert.match(result.message,pattern);
 checked++;
}
const hold=(prompt,pattern,table,past)=>check(prompt,pattern,table,past,'clarification');
await check(first,/120 in Dec 2025 and 150 in Jan 2026.*is 25%/);
await check(correct,/100 in Jan 2025 and 150 in Jan 2026.*is 50%/,chart,[first]);
await check(yearly,/is 50%/);
await check(monthly,/is 25%/,chart,[yearly]);
await hold('What about Feb 2026?',/Which base period/,chart,[first]);
await hold('Actually, use January as the base.',/explicit year/,chart,[first]);
await hold('What about January?',/Include the year/,chart,[yearly]);
await hold('What about January 2026?',/Which series/,chart,['What was YoY growth in Expenses?']);
await check('What was the month-over-month growth for Sales in January 2026?',/is 25%/);
await check('And for February 2026?',/100 in Jan 2025 and 180 in 2026-02.*is 80%/,chart,[first,correct]);
await check('And for February 2026?',/is 20%/,chart,[first,correct,monthly]);
await check('What about YoY?',/is 100%/,chart,[yearly,monthly,'And for Feb 2026?']);
await check('Absolute instead.',/absolute change is 50 in the stored Sales \(USD\)/,chart,[first,correct]);
await check('Calculate year-over-year Sales growth for January 2026',/is 50%/);
await check('Calculate month-over-month growth in Sales for 2026-02',/is 20%/);
await check('What was YoY growth in Sales in 2026?',/is 50%/,{...chart,headers:['Year','Sales'],rows:[['2026',3],['2025',2]]});
const rate={...chart,headers:['Quarter','Margin (%)','Volume'],rows:[['2026 Q1',25,500],['Q1 2025',10,0],['Q4 2025',20,100]]};
const q='What was the quarter-over-quarter change in Margin for Q1 2026?';
await check(q,/5 percentage points.*is 25%/,rate);
await check('In percentage points?',/change is 15 pp/,rate,[q,'What about YoY?']);
await check('Percent instead',/is 150%/,rate,[q,'What about YoY?','In percentage points?']);
await check('Calculate QoQ percentage-point change in Margin for Q1 2026',/change is 5 pp/,{...rate,headers:['Quarter','Margin (fraction)'],rows:[['Q4 2025',.2],['Q1 2026',.25]]});
await check('Calculate YoY growth in Volume for Q1 2026',/starting value is zero/,rate);
const baseline=value=>({...chart,rows:[['2025-01',value],['Jan 2026',150]]});
await check(yearly,/starting value is negative/,baseline(-1));
await check(yearly,/is 200%/,baseline(50),[first]);
await check(correct,/is 200%/,baseline(50),[first]);
await hold(yearly,/missing or nonnumeric/,baseline(null));
await hold(yearly,/January 2025.*missing/,{...chart,rows:chart.rows.slice(0,2)});
await hold(yearly,/duplicate/,{...chart,rows:[...chart.rows,['January 2025',300]]});
await hold(yearly,/duplicate/,{...chart,rows:[...chart.rows,['2026-01',999]]});
await hold(yearly,/single time scale/,{...chart,rows:[...chart.rows,['2025',300]]});
await hold(yearly,/incomplete/,{...chart,rowCount:501});
await hold(yearly,/incomplete/,{...chart,rows:[...chart.rows,...Array.from({length:500},(_,i)=>[String(i),1])]});
await hold(yearly,/time column/,{...chart,headers:['Product','Sales']});
await hold('What was YoY growth in Sales for Jan?',/year/);
await hold('Calculate QoQ growth in Sales for Jan 2026',/interval/);
await hold('Calculate YoY growth for Q1 2026',/Which series/,rate);
await hold('Calculate YoY growth for Q1 2026',/Which series/,{...rate,headers:['Quarter','','Volume']});
await hold(q,/Which series/,{...rate,headers:['Quarter','Margin (%)','Margin (USD)']});
await hold('In percentage points?',/explicitly labelled/,chart,[yearly]);
await hold('Actually, use January 2026 as the base instead.',/different/,chart,[first]);
await hold(correct,/Which measure/,chart,[first,'Make the chart red']);
await hold(monthly,/Which measure/,chart,[]);
for(const other of [yearly.slice(0,-1)+' and then hide the legend','Chart YoY growth in Sales for January 2026','What about 2026?','Use red as the base','What was YoY growth on slide 3 in January 2026?']){
 assert.equal(statistics.chartPeriodAnswer(other,chart,[]),null,other);
}

// Execute the actual shared Studio / AI assistant with its browser-style
// history (the just-submitted user prompt is already in the array).
const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const ui={ChartformExplicitSort,ChartformExplicitFilter,ChartformExplicitAggregate,ChartformRatioIntent,ChartformUnitScaleIntent,ChartformTwoSourceReconcile,state:structuredClone(chart),chatHistory:[],datasetFiles:new Map(),slideDeck:[{},{}],activeSlide:0,
 requestedDeck:()=>null,isBlankAIConversation:()=>false,aiSlideDestination:()=>false,
 hasFormulaDrafts:()=>false,hasWorkingDataDraft:()=>false,editingInfoChart:null};
runInNewContext(readFileSync(new URL('../statistics.js',import.meta.url),'utf8')+'\n'+
 source.slice(source.indexOf('const comparisonTurns='),source.indexOf('function presentLocalChart('))+
 source.slice(source.indexOf('function requireAppliedChartDrafts('),source.indexOf('async function chartAssistant(')),ui);
async function ask(message,pattern){
 ui.chatHistory.push({role:'user',message});
 const answer=await ui.assistant(message);
 assert.match(answer,pattern);
 ui.chatHistory.push({role:'assistant',message:answer});
}
ui.datasetFiles.set('unrelated.xlsx',{tables:[]});
await ask(first,/is 25%/);
await ask('What about Feb 2026?',/Which base period/);
ui.datasetFiles.clear();
await ask('Percent instead',/Which base period/);
await ask(monthly,/is 20%/);
await ask(first,/is 25%/);
await ask(correct,/is 50%/);
ui.state.rows[2][1]=50;
await ask('What about YoY?',/is 200%/);
await ask(monthly,/is 25%/);
ui.activeSlide=1;
await ask(correct,/Which measure/);
await ask(monthly,/Which measure/);
await ask(yearly,/is 200%/);
ui.state.headers[1]='Sales (EUR)';
await ask(monthly,/Which measure/);
ui.editingInfoChart={blockId:'one'};
await ask(yearly,/is 200%/);
ui.editingInfoChart={blockId:'two'};
await ask(monthly,/Which measure/);
await ask(yearly,/is 200%/);
ui.chatHistory=structuredClone(ui.chatHistory);
await ask(monthly,/Which measure/);
ui.hasWorkingDataDraft=()=>true;
await assert.rejects(()=>ui.assistant(yearly),/pending spreadsheet edits/);
assert.deepEqual(chart.rows[2],['Jan 2025',100]);
console.log('PASS',checked,'hosted calculations and holds, shared assistant corrections, draft and scope guards, zero provider calls');
