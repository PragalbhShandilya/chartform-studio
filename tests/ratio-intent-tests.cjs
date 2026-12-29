'use strict';
const assert=require('node:assert/strict'),{intent}=require('../ratio-intent.js');
const stage='..',Filter=require(stage+'/explicit-filter'),Sort=require(stage+'/explicit-sort'),Aggregate=require(stage+'/explicit-aggregate'),stats=require(stage+'/statistics');
const H=['Month','Profit','Revenue','Revenue and Cost','Profit margin (%)'],chart={type:'bar',headers:H,rows:[['Jan',10,100,110,10],['Feb',0,50,50,0]]};
let count=0;function test(name,fn){try{fn();count++}catch(e){console.error('FAIL',name);throw e}}
for(const [prompt,rep,num,den] of [
 ['Calculate Profit / Revenue as percent per row','percent','Profit','Revenue'],
 ['Compute Profit divided by Revenue as fraction per row','fraction','Profit','Revenue'],
 ['Derive "Revenue and Cost" / Revenue as percentage for each current row','percent','Revenue and Cost','Revenue'],
 ['Calculate Profit / Revenue as ratio for each current row','fraction','Profit','Revenue']
])test(prompt,()=>{const x=intent(prompt,H);assert.equal(x.kind,'ratio-review');assert.equal(x.representation,rep);assert.equal(x.numeratorHeader,num);assert.equal(x.denominatorHeader,den);assert.equal(x.requiresDeclarations,true);assert.equal(x.canApply,false)});
for(const p of [
 'Add a new column named Profit margin (%) equal to Profit divided by Revenue times 100 for each current row.',
 'Calculate Profit / Revenue','Calculate Profit / Revenue as percent','Calculate profit margin for each row',
 'Calculate Profit / Revenue as percent per row then add to chart','Calculate Profit / Profit as fraction per row',
 'Calculate profit / Revenue as percent per row','Calculate Month / Revenue as percent per row',
 'Calculate Profit / Unknown as percent per row','Calculate Profit / Revenue as weighted percent per row',
 'Calculate Profit / Revenue as percent per row; delete old series','Do not calculate Profit / Revenue as percent per row',
 'Calculate Revenue and Cost / Profit as percent per row',
])test(p,()=>assert.equal(intent(p,H).kind,'held'));
for(const p of [
 'What is a profit margin?','What is the percentage change in Profit from Jan to Feb?','Explain margin in finance',
 'Sort Profit descending','Filter Revenue > 10','What is the average "Profit margin (%)"?',
 'What is the maximum Revenue?','Create a margin of error explanation','Calculate Profit / Revenue from data.csv',
 'Calculate Profit / Revenue using the uploaded file',
])test(p,()=>assert.equal(intent(p,H).kind,'other'));
test('actual Stage72 filter still recognized',()=>assert.equal(Filter.intent('Filter Revenue > 10',H).kind,'filter'));
test('actual Stage72 sort still recognized',()=>assert.equal(Sort.intent('Sort Profit descending',H).kind,'sort'));
test('actual Stage72 aggregate still recognized',()=>assert.equal(Aggregate.intent('What is the average "Profit margin (%)"?',H).kind,'aggregate'));
test('actual Stage72 period still recognized',()=>assert.ok(stats.chartPeriodAnswer('What is the percentage change in Revenue from Jan to Feb?',chart,[])));
test('actual Stage72 rank still recognized',()=>assert.ok(stats.chartRankAnswer('What is the maximum Revenue?',chart,[])));
test('known external named context stays separate',()=>assert.equal(intent('Calculate Profit / Revenue as percent per row',H,{externalScope:true}).kind,'other'));
test('ambiguous header alias held',()=>assert.equal(intent('Calculate Profit / Revenue as percent per row',['Month','Profit','profit','Revenue']).kind,'held'));
test('unsafe header getter not called',()=>{let calls=0,h=['Month','Profit'];Object.defineProperty(h,2,{enumerable:true,get(){calls++;return 'Revenue'}});assert.equal(intent('Calculate Profit / Revenue as percent per row',h).kind,'held');assert.equal(calls,0)});
for(const p of ['Show percentage labels','Show percentage data labels','Show fraction labels','Create a chart of percentage values'])test(p,()=>assert.equal(intent(p,H).kind,'other'));
for(const p of ['Calculate percentages for each row','Append a percentage column','Show profit margin'])test(p,()=>assert.equal(intent(p,H).kind,'held'));
console.log('PASS '+count+' prospective ratio intent and actual existing Stage72 route checks. No mounted feature, chart write, or provider.');
