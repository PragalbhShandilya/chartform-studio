'use strict';
const assert=require('node:assert/strict'),{intent}=require('../unit-scale-intent.js');
const stage='..',Ratio=require(stage+'/ratio-intent'),Filter=require(stage+'/explicit-filter'),Sort=require(stage+'/explicit-sort'),Aggregate=require(stage+'/explicit-aggregate'),stats=require(stage+'/statistics');
const H=['Month','Revenue (USD millions)','Cost (USD millions)','Users (count thousands)'],chart={type:'bar',headers:H,rows:[['Jan',1.25,.5,3],['Feb',2,1,4]]};
let count=0;function test(name,fn){try{fn();count++}catch(e){console.error('FAIL',name);throw e}}
for(const [p,target,i] of [
 ['Convert "Revenue (USD millions)" to USD thousands','Revenue (USD thousands)',1],
 ['Convert Revenue (USD millions) to USD thousands.','Revenue (USD thousands)',1],
 ['Scale "Revenue (USD millions)" to USD units','Revenue (USD units)',1],
 ['Rescale "Users (count thousands)" to count units','Users (count units)',3],
 ['Rebase "Cost (USD millions)" to USD billions','Cost (USD billions)',2],
])test(p,()=>{const x=intent(p,H);assert.equal(x.kind,'scale-review');assert.equal(x.targetHeader,target);assert.equal(x.seriesIndex,i);assert.equal(x.requiresDeclarations,true);assert.equal(x.canApply,false)});
for(const p of [
 'Convert "Revenue (USD millions)" to EUR thousands','Convert "Revenue (USD millions)" to usd thousands','Convert "Revenue (USD millions)" to thousands','Convert "Revenue (USD millions)" to USD crores','Convert "Revenue (USD millions)" to USD millions','Convert "Revenue (USD million)" to USD thousands','Convert "revenue (USD millions)" to USD thousands','Convert Revenue to USD thousands','Convert "Revenue (USD millions)" to USD thousands and then delete Cost','Convert "Revenue (USD millions)" to USD thousands; remove Cost','Do not convert Revenue (USD millions) to USD thousands','Convert "Revenue (USD millions)" to USD thousands without changing numbers','Convert "Revenue (USD millions)" to USD hundreds','Convert "Revenue (USD millions)" from observed data to USD thousands',
])test(p,()=>assert.equal(intent(p,H).kind,'held'));
for(const p of [
 'What is a million in thousands?','Display Revenue in thousands without changing the numbers','Convert chart to bar','Format the labels in USD thousands','Sort "Revenue (USD millions)" descending','Filter "Revenue (USD millions)" > 1','What is the average "Revenue (USD millions)"?','What is the largest Revenue?','Convert "Revenue (USD millions)" using the uploaded workbook','Convert "Revenue (USD millions)" from data.csv',
])test(p,()=>assert.equal(intent(p,H).kind,'other'));
test('source collision exact',()=>assert.equal(intent('Convert "Revenue (USD millions)" to USD thousands',[...H,'Revenue (USD thousands)']).kind,'held'));
test('source alias ambiguous',()=>assert.equal(intent('Convert "Revenue (USD millions)" to USD thousands',[...H,'revenue (usd millions)']).kind,'held'));
test('header getter not invoked',()=>{let calls=0,h=['Month'];Object.defineProperty(h,1,{enumerable:true,get(){calls++;return H[1]}});assert.equal(intent('Convert "Revenue (USD millions)" to USD thousands',h).kind,'held');assert.equal(calls,0)});
test('known external source context wins',()=>assert.equal(intent('Convert "Revenue (USD millions)" to USD thousands',H,{externalScope:true}).kind,'other'));
test('actual Stage75 sort route unchanged',()=>assert.equal(Sort.intent('Sort "Revenue (USD millions)" descending',H).kind,'sort'));
test('actual Stage75 filter route unchanged',()=>assert.equal(Filter.intent('Filter "Revenue (USD millions)" > 1',H).kind,'filter'));
test('actual Stage75 aggregate route unchanged',()=>assert.equal(Aggregate.intent('What is the average "Revenue (USD millions)"?',H).kind,'aggregate'));
test('actual Stage75 rank route unchanged',()=>{const p='What is the maximum Revenue?';assert.equal(intent(p,H).kind,'other');assert.ok(stats.chartRankAnswer('What is the maximum Revenue?',{...chart,headers:['Month','Revenue','Cost','Users']},[]))});
test('actual Stage75 period route unchanged',()=>{const p='What is the absolute change in Revenue from Jan to Feb?';assert.equal(intent(p,H).kind,'other');assert.ok(stats.chartPeriodAnswer(p,{...chart,headers:['Month','Revenue','Cost','Users']},[]))});
test('actual Stage75 ratio route stays distinct',()=>{const p='Calculate Profit / Revenue as percent per row';assert.equal(intent(p,H).kind,'other');assert.equal(Ratio.intent(p,['Month','Profit','Revenue']).kind,'ratio-review')});
test('exact scale request does not hit ratio guard',()=>assert.equal(Ratio.intent('Convert "Revenue (USD millions)" to USD thousands',H).kind,'other'));
for(const p of ['Scale Revenue by 1000','Convert Revenue to EUR','Scale Revenue','Convert Revenue','Show scaled Revenue','Rebase Revenue to euros','Add converted column Revenue to USD thousands','Convert "Revenue (USD millions)" to USD thousands and remove Cost'])test(p,()=>assert.equal(intent(p,H).kind,'held'));
 for(const p of ['Convert "Revenue (USD millions)" to USD thousands using only forecast.xlsx','Convert "Revenue (USD millions)" to USD thousands using "forecast.xlsx"','Convert "Revenue (USD millions)" from slide 2','Convert chart to bar','Convert the Revenue chart into a line chart'])test(p,()=>assert.equal(intent(p,H).kind,'other'));
 console.log('PASS '+count+' scale intent and actual existing route checks.');
