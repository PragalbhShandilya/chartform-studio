'use strict';
// No model, network or browser required. Check exact arithmetic against a
// separately implemented rational oracle, then run both real routing gates.
const assert=require('node:assert/strict'),fs=require('node:fs'),{execFileSync}=require('node:child_process');
const {calculateWeightedExact:calculate}=require('../aggregate-arithmetic.js');
const current=require('../aggregate-current.js'),{intent}=require('../explicit-aggregate.js');
const chart={type:'bar',headers:['Region','Score','Responses','Other'],rows:[['East',10,1,8],['West',90,3,0],['West',-100,0,null]],
 sourceLinks:[{url:'https://example.test/a'},{url:'https://example.test/b'}],sourceRows:[['https://example.test/a'],[],['https://example.test/b']]};
const declarations={metricUnit:'points',weightUnit:'responses',metricPeriod:'FY26',weightPeriod:'FY26',metricCohort:'Clients',weightCohort:'Clients',weightKind:'count'};
const spec={metric:'Score',weight:'Responses',confirmed:true,...declarations};
const prompt='Calculate the weighted average of Score by Responses';
const evidence=current.weightedCurrent(chart,spec);
assert.equal(evidence.status,'verified');assert.equal(evidence.canApply,false);
assert.equal(evidence.results.display,'70');assert.equal(evidence.results.observed,2);
assert.equal(evidence.results.zeroWeights,1);assert.equal(evidence.linkedContributors,1);
assert.deepEqual(evidence.evidence.map(x=>x.row),chart.rows);
assert.deepEqual(evidence.evidence.map(x=>x.sourceURLs),chart.sourceRows);
assert.deepEqual(evidence.evidence.map(x=>x.originalRow),[0,1,2]);
assert.ok(Object.isFrozen(evidence.evidence[0].row)&&Object.isFrozen(evidence.declarations));
const original=structuredClone(chart);
assert.notEqual(evidence.evidence[0].row,chart.rows[0]);
for(const patch of [{weight:'Region'},{weight:'Score'},{metric:'score'},{confirmed:false},{metricPeriod:'FY25'},{weightCohort:'Retail'},
 {metricUnit:''},{weightUnit:' '},{weightKind:'unspecified'},{filter:'East'},{metricUnit:'USD\u200b'}]){
 assert.equal(current.weightedCurrent(chart,{...spec,...patch}).status,'held',JSON.stringify(patch));
}
const rows=(a,b)=>[['East',a,b,1]];
for(const patch of [{complete:0},{usesActiveChartRows:1},{webDataEdited:true},{type:'pie'},{infographic:{}},{rowCount:500},{complete:false},{_panelColumns:[1]},{usesActiveChartRows:true},
 {headers:['Region','Score','Responses','Ｓcore']},{rows:rows('10',1)},{rows:rows(10,-1)},{rows:rows(null,0)},{rows:rows(10,null)},{rows:rows(0,0)},
 {rows:rows(0,.5)},{rows:rows(0,1e16)},{rows:rows(-0,10)},{rows:rows(1,NaN)},{rows:rows(1,Infinity)},{rows:Array(2)},
 {rows:Array(501).fill(['East',1,2,null])},{sourceRows:[[]]},{sourceRows:[['unknown'],[],[]]},{sourceRows:[chart.sourceRows[0].concat(chart.sourceRows[0]),[],[]]}]){
 const result=current.weightedCurrent({...chart,...('rows' in patch?{sourceRows:[]}:{}),...patch},spec);
 assert.equal(result.status,'held',JSON.stringify(patch));assert.equal(result.results,undefined);
}
let access=0;
const hostile=structuredClone(chart);
Object.defineProperty(hostile.rows[1],1,{get(){access++;return 900}});
assert.equal(current.weightedSnapshot(hostile),null);assert.equal(access,0);
assert.equal(calculate([0,1],[2,1],'count').display,'0.333333333333');
assert.equal(calculate([0,1],[2,1],'count').displayApproximate,true);
assert.equal(calculate([1,0],[1,1],'quantity').displayApproximate,false);
assert.equal(calculate([1e100,-1e100],[1e100,1e100],'quantity').display,'0');
assert.equal(calculate([5e-324,0],[5e-324,1e100],'quantity').display,'2.5e-747');
assert.equal(calculate([0,0],[0,1],'count').display,'0');
let seed=278;
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32);
const cases=[[[10,90],[1,3]],[[.1,.2],[.3,.4]],[[1e100,-1e100,5e-324],[1e100,1e100,5e-324]]];
for(let i=0;i<100;i++){
 const n=i===0?500:1+Math.floor(random()*20);
 const numbers=signed=>Array.from({length:n},(_,j)=>!signed&&j&&random()<.2?0:
  Number((signed&&random()<.5?'-':'')+(1+Math.floor(random()*9999))+'e'+(Math.floor(random()*390)-300)));
 cases.push([numbers(true),numbers(false)]);
}
const python=`from fractions import Fraction as F
import sys,json
out=[]
for values,weights in json.load(sys.stdin):
 w=list(map(F,weights))
 total=sum(w)
 x=sum(a*b for a,b in zip(map(F,values),w))/total
 out.append(list(map(str,[x.numerator,x.denominator,total.numerator,total.denominator])))
print(json.dumps(out))`;
const expected=JSON.parse(execFileSync('python3',['-B','-c',python],{input:JSON.stringify(cases.map(c=>c.map(a=>a.map(String))))}));
cases.forEach(([v,w],i)=>{
 const r=calculate(v,w,'quantity');
 assert.equal(r.status,'verified');
 assert.deepEqual([r.numerator,r.denominator,r.weightNumerator,r.weightDenominator],expected[i]);
});
for(const text of [prompt,'What is a weighted mean of Score by Responses?','What is the average Score weighted by Responses?','Compute weighted mean of "Score" using "Responses"','weighted mean Score by Responses'])
 assert.deepEqual(intent(text,chart.headers),{kind:'weighted-review',metric:'Score',weight:'Responses',canApply:false});
for(const text of ['Weighted average Score','Calculate weighted mean of Region by Responses',prompt+' and Other',prompt+' for East',prompt+' then plot it',prompt+'; hide legend',
 'Calculate weighted average of Score by Score','Weighted mean of Score by responses','Do not calculate weighted mean of Score by Responses','What is the average Score weighted by Responses by Other?'])
 assert.equal(intent(text,chart.headers).kind,'held',text);
for(const text of ['Use data.xlsx to calculate the weighted mean of Score by Responses','Use "Customer Data.csv" to calculate weighted average of Score by Responses',prompt+' from data.xlsx',prompt+' in "FY data.csv"',prompt+' using the uploaded workbook','What is a weighted average?'])
 assert.equal(intent(text,chart.headers).kind,'other',text);
assert.equal(intent(prompt,chart.headers,{externalScope:true}).kind,'other');
assert.equal(intent('Calculate unweighted mean of Score',chart.headers).spec.operation,'mean');
assert.deepEqual(chart,original);
console.log('PASS 103 Fraction oracles, declared scope, invalid inputs, provenance and weighted routing');

// Minimal DOM fixture for dialog lifecycle. Run repository scripts in one
// realm so the plain-object guards see normal browser-like values.
let dialog;
class Element extends EventTarget{
 constructor(){super();this.value='';this.checked=false;this.children=[]}
 set innerHTML(html){this.fields=Object.fromEntries([...html.matchAll(/data-w="([^"]+)"/g)].map(m=>[m[1],new Element()]))}
 querySelector(s){return this.fields[s.split('"')[1]]}
 setAttribute(){} append(e){this.children.push(e)} replaceChildren(){this.children=[]}
 showModal(){this.open=true;dialog=this} close(){this.open=false} remove(){} focus(){}
}
global.window=new EventTarget();
global.document={createElement:()=>new Element(),body:new Element()};
global.ChartformAggregateCurrent=current;
require('../weighted-review.js');
const app=fs.readFileSync('app.js','utf8');
function code(start,end){const at=app.indexOf(start),to=app.indexOf(end,at+1);assert.ok(at>=0&&to>at);return app.slice(at,to)}
const selector=new Element();selector.value='current';
const env={ChartformExplicitAggregate:require('../explicit-aggregate.js'),ChartformExplicitFilter:require('../explicit-filter.js'),
 ChartformTwoSourceReconcile:require('../two-source-reconcile.js'),state:chart,slideDeck:[{},{}],activeSlide:0,explicitSortStateVersion:0,
 location:{hash:'#ai'},$:()=>selector,editingInfoChart:false,hasFormulaDrafts:()=>false,hasWorkingDataDraft:()=>false,
 isBlankAIConversation:()=>false,requireAppliedChartDrafts:()=>{},fetch:()=>assert.fail('Network not allowed')};
const handlers=new Function('env','with(env){'+code('async function explicitAggregateAssistant(','async function explicitRatioAssistant(')+
 code('async function assistant(','function presentLocalChart(')+code('async function hostedChartAssistant(','const docks=')+';return {assistant,hostedChartAssistant}}')(env);
const field=k=>dialog.fields[k];
function input(k,value){
 const f=field(k);f.value=value;f.dispatchEvent(new Event(k==='weightKind'?'change':'input'));
}
function fill(){
 assert.equal(field('calculate').disabled,true);
 for(const [k,v] of Object.entries(declarations))input(k,v);
 field('confirm').checked=true;field('confirm').dispatchEvent(new Event('change'));
 assert.equal(field('calculate').disabled,false);
 field('calculate').onclick();
}
(async()=>{
 for(const hash of ['#ai','#studio'])for(const gate of Object.values(handlers)){
  env.location.hash=hash;
  const task=gate(prompt,null,()=>{},...(gate===handlers.assistant?[false]:[chart,false]));
  assert.ok(dialog.open);fill();
  assert.equal(field('rows').children.length,3);
  assert.equal(field('rows').children[2].children.at(-1).textContent,chart.sourceRows[2][0]);
  assert.match(field('status').textContent,/is 70 points/);
  input('weightPeriod','FY24');assert.ok(field('result').hidden);assert.equal(field('rows').children.length,0);
  field('confirm').checked=true;field('confirm').dispatchEvent(new Event('change'));assert.ok(field('calculate').disabled);
  fill();field('done').onclick();
  const reply=await task;assert.match(reply,/is 70 points/);assert.doesNotMatch(reply,/https:/);
  assert.deepEqual(chart,original);assert.equal(dialog.open,false);
 }
 env.location.hash='#ai';
 for(const change of [
  ()=>env.state.rows[0][1]++,()=>env.state.sourceRows.reverse(),()=>env.state.sourceLinks[0].url+='changed',
  ()=>env.state.projectName='other',()=>env.state=structuredClone(chart),()=>env.slideDeck=[{},{}],()=>env.slideDeck[0]={},
  ()=>env.activeSlide++,()=>env.explicitSortStateVersion++,()=>env.location.hash='#studio',()=>env.editingInfoChart=true,
  ()=>selector.value='new',()=>window.dispatchEvent(new Event('hashchange')),()=>selector.dispatchEvent(new Event('change')),
  ()=>field('metricUnit').value='USD',controller=>controller.abort()
 ]){
  env.state=structuredClone(chart);env.activeSlide=0;env.location.hash='#ai';env.editingInfoChart=false;selector.value='current';
  const controller=new AbortController(),task=handlers.assistant(prompt,controller.signal,undefined,false);
  fill();change(controller);if(dialog.open)field('done').onclick();
  assert.match(await task,/changed/);assert.equal(dialog.open,false);
 }
 env.state=structuredClone(chart);env.state.rows[1][2]=0;env.state.rows[0][2]=0;
 const cancel=handlers.assistant(prompt,null,undefined,false);fill();
 assert.match(field('status').textContent,/positive/);assert.ok(field('done').hidden);
 field('cancel').onclick();assert.match(await cancel,/cancelled/);
 assert.match(await handlers.assistant(prompt,null,undefined,true),/No aggregate/);
 assert.match(await handlers.assistant(prompt+' and plot',null,undefined,false),/distinct weight/);
 console.log('PASS AI and Studio routing, review invalidation, cancellation and 16 stale-state checks');
})().catch(e=>{if(dialog?.open)field('cancel').onclick();console.error(e);process.exitCode=1});
