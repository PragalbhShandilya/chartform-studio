// Exercise the original provider boundary and both browser assistant paths.
// Every fixture is synthetic. The deliberately wrong response must be unreachable.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {execFileSync} from 'node:child_process';
import {generateChart} from '../scripts/chart-ai.mjs';
import statistics from '../statistics.js';

const chart={type:'bar',headers:['Year','Revenue (USD millions)'],
 rows:[['2020',100],['2021',110],['2022',121],['2023',133.1]],
 sourceLinks:[{url:'https://synthetic.invalid/table'}],sourceRows:[[],[],[],['https://synthetic.invalid/table']]};
const short='Calculate CAGR in Revenue from 2020 to 2023';
const long='What was the compound annual growth rate of Revenue from 2020 to 2023?';
const cumulative='Calculate percent change in Revenue from 2020 to 2023';
let calls=0,checks=0;
const options={key:'synthetic-only',fetcher:async()=>{
 calls++;
 return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({
  message:'CAGR is 33.1%.',dataOrigin:'conversation',chart:null,sources:[],rowSources:[]
 })}]}]});
}};
async function check(prompt,table,origin='conversation',extra={}){
 const body={prompt,chart:table,conversation:[{role:'assistant',message:'Previously estimated CAGR at 33.1%.'}],...extra};
 const snapshot=structuredClone(body);
 const result=await generateChart(body,options);
 assert.equal(calls,0,prompt);assert.deepEqual(body,snapshot);
 assert.equal(result.dataOrigin,origin,prompt+' → '+result.message);
 assert.deepEqual(result,{chart:null,message:result.message,dataOrigin:origin,sources:[],rowSources:[]});
 checks++;
 return result.message;
}
for(const prompt of [short,long,short+' without using the web',short+', no web search','CAGR of "Revenue (USD millions)" between 2020 and 2023']){
 const result=await check(prompt,chart);
 assert.match(result,/Revenue \(USD millions\).*100 in 2020.*133\.1 in 2023.*3 elapsed years.*approximately 10%/);
 assert.ok(result.includes('^(1 / 3)'));
}
assert.match(await check(cumulative,chart),/Relative percent change is 33\.1%/);
const unsorted={type:'line',headers:['Calendar Year','Revenue'],rows:[['2023',133.1],['2020',100]]};
assert.match(await check(short,unsorted),/approximately 10%/);
assert.match(await check(short,{...unsorted,rows:[['2023',133.1],['2022',null],['2020',100]]}),/approximately 10%/);
for(const bad of [null,{complete:false},{partial:true},{truncated:true},{rowCount:5},{rowCount:3},{usesActiveChartRows:true},{_panelColumns:[1]},{infographic:{}},
 {headers:['Month','Revenue']},{headers:['Fiscal Year','Revenue']},{headers:['Region','Revenue']},
 {headers:['Year','Revenue (USD)','Revenue (EUR)'],rows:[['2020',10,100],['2023',20,30]]},
 {headers:['Year','Revenue','Ｒevenue'],rows:[['2020',10,100],['2023',20,30]]},
 {headers:['Year','Revenue (%)']},{headers:['Year','Revenue (USD/EUR)']},{headers:['Year','Revenue (USD and EUR)']},
 {rows:[['2020',1],['2023',1],['2020',1]]},{rows:[...chart.rows,['2021',110]]},
 {rows:[...chart.rows,['Jan 2022',50]]},{rows:[...chart.rows,['2024','50']]},{rows:[...chart.rows,['2024',NaN]]},
 {rows:[...chart.rows,['2024',1,2]]},{rows:[...chart.rows,['2024']]},
 {rows:Array.from({length:501},(_,i)=>[String(2000+i),100])},
 ...[null,0,-1,Infinity,'100'].map(x=>({rows:[['2020',x],['2023',100]]})),
 ...[null,-1,Infinity,'100'].map(x=>({rows:[['2020',100],['2023',x]]}))
])await check(short,bad===null?null:{...chart,...bad},'clarification');
for(const prompt of ['Calculate CAGR from 2020 to 2023','Calculate CAGR of Revenue to 2023','Calculate CAGR of Revenue from 2020',
 'Calculate CAGR in Revenue from 2023 to 2020','Calculate CAGR in Revenue from 2020 to 2020','Calculate CAGR in Revenue from 2019 to 2023',
 'Calculate CAGR in Revenue from FY2020 to FY2023','Calculate CAGR of Revenue from Q1 2020 to Q1 2023',
 'Calculate CAGR in Revenue from Jan 2020 to Jan 2023','Now CAGR instead','Do not search the web. '+short,'What was annual growth in Revenue in 2023?',
 'What is the annual growth of Revenue in 2023?','Calculate annual growth of Revenue in 2023','Compute annual growth for Revenue in 2023','What was annual growth of Revenue in 2023, no web search?',
 short+' and hide the legend',short+' in EUR',short+' then add a column','Calculate CAGR in Income from 2020 to 2023'])
 await check(prompt,chart,'clarification');
await check(short,chart,'clarification',{destination:'new'});
for(const text of [short+' using World Bank data',short+' from "regional results.xlsx"',short+' using uploaded spreadsheet, no web search',short+' using forecast.xlsx, no web search','Do not search the web. '+short+' using forecast.xlsx',short+' using World Bank data, no web search','Search the web for CAGR of GDP',
 'Rename the title to "CAGR"','Make the chart red','What does CAGR mean?','Calculate percent change in Revenue from 2020 to 2023'])
 assert.equal(statistics.chartCagrAnswer(text,chart),null,text);

// An explicit research scope should still reach its existing handler.
let researchCalls=0;
const outside=await generateChart({prompt:short+' using World Bank data',chart},{key:'synthetic-only',fetcher:async()=>{
 researchCalls++;
 return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({
  message:'Separate research scope.',dataOrigin:'clarification',chart:null,sources:[],rowSources:[]
 })}]}]});
}});
assert.equal(researchCalls,1);assert.equal(outside.message,'Separate research scope.');
// A no-web restriction does not erase the explicit file context. The existing
// provider-scope boundary preserves only the approved synthetic workbook.
const approved={id:'forecast-0',name:'forecast.xlsx · Approved sheet',columns:['Year','Revenue'],rows:[['2020',50],['2023',400]],rowCount:2,complete:true};
const uploaded={prompt:short+' using only forecast.xlsx, no web search',chart:null,destination:'current',datasets:[approved],slides:[],conversation:[]};
let fileCalls=0;
const fileResult=await generateChart(uploaded,{key:'synthetic-only',fetcher:async(url,{body})=>{
 assert.equal(url,'https://api.openai.com/v1/responses');fileCalls++;
 const request=JSON.parse(body);assert.ok(!request.tools?.some(tool=>tool.type==='web_search'));
 const input=JSON.parse(request.input);assert.deepEqual(input.datasets,[approved]);assert.equal(input.chart,undefined);
 return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({message:'Separate uploaded scope.',dataOrigin:'conversation',chart:null,sources:[],rowSources:[]})}]}]});
}});
assert.ok(fileCalls>0);assert.equal(fileResult.message,'Separate uploaded scope.');


// Independently evaluate the actual stored binary64 endpoints, not the
// rounded strings shown in chat. Decimal guard digits cover extreme ratios.
const inputs=[[100,133.1,3],[100,110,2],[100,81,2],[100,1e6,2],[100,1e12,2],[17,17,22],[17,0,10],
 [1,1+Number.EPSILON,4],[1,1-Number.EPSILON/2,4],[1e100,1.0000000000000002e100,4],[1e-100,9.999999999999999e-101,4],
 [1,1+Number.EPSILON,199],[1e-100,1e100,100],[1e100,1e-100,100],[1e-100,1e100,1],
 [1e300,1e-300,1],[1e-300,1e300,1],[1e-300,1e300,300],[1e300,1e-300,300],[1,1e-14,1],
 [Number.MIN_VALUE,Number.MIN_VALUE*2,2],[Number.MAX_VALUE/2,Number.MAX_VALUE,2]];
const expected=JSON.parse(execFileSync('python3',['-B','-c',`
import sys, json, math
from decimal import Decimal as D, localcontext
answers=[]
with localcontext() as ctx:
 ctx.prec=750
 for a,b,n in json.load(sys.stdin):
  v=float(((D.from_float(float(b))/D.from_float(float(a)))**(D(1)/n)-1)*100)
  answers.append(v if math.isfinite(v) else None)
print(json.dumps(answers))`],{input:JSON.stringify(inputs)}));
for(const [i,[a,b,n]] of inputs.entries()){
 const table={...unsorted,rows:[['1900',a],[String(1900+n),b]]};
 const answer=await check('Calculate CAGR of Revenue from 1900 to '+(1900+n),table,expected[i]===null?'clarification':'conversation');
 if(expected[i]===null){assert.match(answer,/precision/);continue}
 if(b>0&&Number(expected[i].toPrecision(12))===-100){assert.match(answer,/above −100%.*positive/);continue}
 const shown=Number(answer.match(/CAGR is (?:approximately )?([+\-.\de]+)%/)[1]);
 assert.equal(Math.sign(shown),Math.sign(b-a));
 assert.ok(Math.abs(shown-expected[i])<=5.1e-12*Math.abs(expected[i]),answer);
 if(b===0||a===b)assert.doesNotMatch(answer,/approximately/);
}

// Execute the real entry functions with the page's shared statistics script.
// No provider, edit, persistence or rendering API is supplied to this VM.
const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const block=(start,end)=>{const i=source.indexOf(start),j=source.indexOf(end,i);assert.ok(i>=0&&j>i);return source.slice(i,j)};
// Mirror the real initial local slide owner and in-memory chat history. The
// mounted assistant reads them before considering yearly/local calculations.
const ui={state:structuredClone(chart),slideDeck:[{}],activeSlide:0,chatHistory:[],editingInfoChart:null,datasetFiles:new Map([['unrelated.xlsx',{}]]),isBlankAIConversation:()=>false,
 hasFormulaDrafts:()=>false,hasWorkingDataDraft:()=>false,location:{hash:'#studio'}};
runInNewContext(readFileSync(new URL('../statistics.js',import.meta.url),'utf8')+'\n'+
 block('function localCagr(','function presentLocalChart(')+block('function requireAppliedChartDrafts(','async function chartAssistant(')+
 block('async function hostedChartAssistant(','const docks='),ui);
for(const route of ['#studio','#ai']){
 ui.location.hash=route;
 for(const gate of [ui.assistant,ui.hostedChartAssistant]){
  const ask=prompt=>gate(prompt,undefined,undefined,...(gate===ui.assistant?[false]:[ui.state,false]));
  assert.match(await ask(short),/approximately 10%/);
  assert.match(await ask(long),/approximately 10%/);
  assert.match(await ask(short+', no web search'),/approximately 10%/);
  for(const p of ['What is the annual growth of Revenue in 2023?','Calculate annual growth of Revenue in 2023','Compute annual growth for Revenue in 2023'])assert.match(await ask(p),/year-over-year change or CAGR/);
  assert.match(await ask('Now CAGR instead'),/Name one/);
  assert.match(await ask(short+' and hide the legend'),/separately/);
  assert.deepEqual(ui.state,chart);
  ui.state.rows[3][1]=800;
  assert.match(await ask(short),/approximately 100%/);
  ui.state=structuredClone(chart);
  ui.hasWorkingDataDraft=()=>true;
  await assert.rejects(()=>ask(short),/pending spreadsheet/);
  ui.hasWorkingDataDraft=()=>false;
 }
}
assert.match(await ui.hostedChartAssistant(short,null,null,structuredClone(chart),false),/Select an existing/);
assert.equal(calls,0);
console.log('PASS',checks,'mock-boundary cases,',inputs.length,'independent Decimal comparisons and both browser gates in VM. Zero provider calls for in-scope calculations and holds. Intercepted explicit external and scoped uploaded controls.');
