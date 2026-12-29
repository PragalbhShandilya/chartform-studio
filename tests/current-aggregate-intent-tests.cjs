'use strict';
const assert=require('node:assert/strict'),{intent}=require('../explicit-aggregate.js'),{aggregateCurrent}=require('../aggregate-current.js');
const stats=require('../statistics.js'),Filter=require('../explicit-filter.js'),Sort=require('../explicit-sort.js');
const header=['Region','Revenue','Cost','Revenue and Cost','Revenue for North'],chart={type:'bar',headers:header,rows:[['North',10,2,12,10],['West',null,3,3,0],['North',0,0,0,0],['South',20,null,20,20],['Zero',0,1,1,0]]};
let count=0;
const test=(name,fn)=>{try{fn();count++}catch(e){console.error('FAIL',name);throw e}};
const aggregate=(p,operation,metric,category)=>test(p,()=>{const x=intent(p,header);assert.equal(x.kind,'aggregate');assert.equal(x.spec.metric,metric);assert.equal(x.spec.operation,operation);assert.equal(x.spec.unit,null);assert.equal(x.spec.scope,category?'category':'all');assert.equal(x.spec.category,category)});
for(const x of [
 ['What is the total Revenue?','sum','Revenue'],['Calculate the sum of Revenue','sum','Revenue'],['What is the average Revenue for North?','mean','Revenue','North'],['Compute the unweighted mean of Revenue','mean','Revenue'],['Tell me the arithmetic mean Revenue','mean','Revenue'],['Can you calculate the total Revenue?','sum','Revenue'],['What was the total Cost?','sum','Cost'],['What is the total "Revenue and Cost"?','sum','Revenue and Cost'],['What is the total "Revenue for North"?','sum','Revenue for North'],['What is the average "Revenue and Cost" for "North"?','mean','Revenue and Cost','North'],['What is the average Revenue for Zero?','mean','Revenue','Zero'],['What is the sum of Revenue for West?','sum','Revenue','West'],
])aggregate(...x);
for(const p of [
 'What is the average?','What is the total Revenue and Cost?','What is the weighted average Revenue?','What is the rolling average Revenue?','What is the total revenue?','What is the total Region?','What is the total Profit?','Calculate the total Revenue then update the chart','What is the total Revenue? Then sort','What is the total Revenue for North and West?','What is the total Revenue for North for East?','What is the total Revenue for "North" and "West"?','What is the total Revenue for North, excluding zero?','What is the total Revenue in 2026?','What is the total Revenue for North as a percentage?','Do not calculate the total Revenue','What is the total Revenue; add a chart','What is the total Revenue for "North" "West"?','What is the total Revenue for North????',
])test(p,()=>assert.equal(intent(p,header).kind,'held'));
for(const p of [
 'What is an average?','What does the total mean?','How do I calculate a mean?','total reset','Show a total revenue chart','Create a chart of total Revenue','Explain average revenue growth','What do you think about total value?','What is the total Revenue in the uploaded file?','What is the total Revenue from sales.csv?','Calculate mean Cost using the attached workbook',
])test(p,()=>assert.equal(intent(p,header).kind,'other'));
test('existing named source context wins',()=>assert.equal(intent('What is the total Revenue?',header,{externalScope:true}).kind,'other'));
test('literal quoted uploaded word not mistaken for external source',()=>{const h=['Region','Revenue from uploaded file'];assert.equal(intent('What is the total "Revenue from uploaded file"?',h).kind,'aggregate')});
test('actual Stage71 sort route remains',()=>{const p='Sort Revenue descending';assert.equal(intent(p,header).kind,'other');assert.equal(Sort.intent(p,header).kind,'sort')});
test('actual Stage71 filter route remains',()=>{const p='Filter Revenue > 10';assert.equal(intent(p,header).kind,'other');assert.equal(Filter.intent(p,header).kind,'filter')});
test('actual Stage71 rank route remains',()=>{const p='What is the maximum Revenue?';assert.equal(intent(p,header).kind,'other');assert.ok(stats.chartRankAnswer(p,chart,[]))});
test('actual Stage71 period route remains',()=>{const p='What is the absolute change in Revenue from Zero to South?';assert.equal(intent(p,header).kind,'other');assert.ok(stats.chartPeriodAnswer(p,chart,[]))});
test('duplicate header alias held before calculation',()=>assert.equal(intent('What is the total Revenue?',['Region','Revenue','revenue']).kind,'held'));
test('header getter not invoked',()=>{let n=0;const h=['Region'];Object.defineProperty(h,1,{enumerable:true,get(){n++;return 'Revenue'}});assert.equal(intent('What is the total Revenue?',h).kind,'held');assert.equal(n,0)});
test('calculation scope all missing held not route',()=>{const x=intent('What is the sum of Revenue for West?',header);assert.equal(x.kind,'aggregate');assert.equal(aggregateCurrent(chart,x.spec).reason,'all-selected-values-missing')});
test('calculation zero included not missing',()=>{const x=intent('What is the average Revenue for Zero?',header);const e=aggregateCurrent(chart,x.spec);assert.equal(e.status,'verified');assert.equal(e.results.display,'0');assert.equal(e.results.observed,1)});
test('partial current chart held after local intent',()=>{const x=intent('What is the total Revenue?',header);assert.equal(aggregateCurrent({...chart,rowCount:6},x.spec).reason,'complete-ordinary-current-chart-required')});
test('stale scope changed header held',()=>{const x=intent('What is the total Revenue?',header);assert.equal(aggregateCurrent({...chart,headers:['Region','Sales','Cost','Revenue and Cost','Revenue for North']},x.spec).reason,'choose-exact-unique-numeric-column')});
test('prospective stale row snapshot gate',()=>{const old=JSON.stringify(chart),current={...chart,rows:chart.rows.map((r,i)=>i?[...r]:['North',100,2,12,10])};assert.notEqual(JSON.stringify(current),old);/* Integration must recheck exact state/version and refuse obsolete answer. */});
console.log('PASS '+count+' prospective exact aggregate intent/routing checks (actual Stage71 existing routes included; snapshot gate fixture not mounted).');
