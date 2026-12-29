'use strict';
const assert=require('node:assert/strict'),R=require('../pptx-native-combined-recipe.js');
const hints={worksheetName:'Data',sourceKey:'Category',primarySeriesName:'Actual',primarySourceMetric:'Actual',coverageSeriesName:'Plan',coverageSourceMetric:'Plan',category:'Mar'},recipe=R.create(hints);
const scope={chart:{identity:{slideNumber:1,slidePart:'ppt/slides/slide1.xml'}},body:{identity:{slideNumber:1,slidePart:'ppt/slides/slide1.xml'}},selection:{name:'Data',selectable:true},mapping:{seriesId:'0',seriesName:'Actual',sourceKey:'Category',sourceMetric:'Actual'},secondMapping:{seriesId:'1',seriesName:'Plan',sourceKey:'Category',sourceMetric:'Plan'},narrative:{template:'metric-category-value-unit-period-v1',category:'Mar'}};
let n=0;const yes=f=>{f();n++},deny=f=>yes(()=>assert.throws(f)),held=async f=>{await assert.rejects(f);n++};
(async()=>{
 yes(()=>assert.deepEqual(R.parse(R.serialize(recipe)),recipe));yes(()=>assert.equal(Object.isFrozen(recipe),true));yes(()=>assert.equal(Object.keys(recipe).length,13));
 yes(()=>assert.deepEqual(R.selectedHints(scope),recipe));yes(()=>assert.equal(R.match(scope,recipe),true));
 for(const key of ['values','bodyText','oldPeriod','newPeriod','unit','sourceSHA256','sourceFile','approval','shapeId','formula','geometry','sourceRows','seriesId'])deny(()=>R.validate({...recipe,[key]:'x'}));
 for(const bad of [' ','','Actual\u200b','Actual\n','a'.repeat(121),'\u2800'])deny(()=>R.create({...hints,primarySeriesName:bad}));
 for(const bad of [{coverageSourceMetric:'actual'},{sourceKey:'PLAN'},{coverageSeriesName:'Ａｃｔｕａｌ'},{category:'Mar: 6'},{category:'Mar — X'},{category:'Mar (X)'},{category:'Mar{X}'}])deny(()=>R.create({...hints,...bad}));
 for(const bad of ['\ufeff'+R.serialize(recipe),R.serialize(recipe)+'{}',R.serialize(recipe).replace('"version": 1,','"version": 1,"version":1,'),R.serialize(recipe).replace('"version": 1,','"version": 1,"oldPeriod":"old",'),R.serialize(recipe).replace('"version": 1','"version": 1.0'),R.serialize(recipe).replace('"version": 1','"version": 2'),' '.repeat(8193),'null','[]','{}'])deny(()=>R.parse(bad));
 let touched=false;const accessor={...hints};Object.defineProperty(accessor,'category',{enumerable:true,get(){touched=true;return 'Mar'}});deny(()=>R.create(accessor));yes(()=>assert(!touched));
 for(const changed of [{...scope,selection:{name:'Other',selectable:true}},{...scope,body:{identity:{slideNumber:2,slidePart:'ppt/slides/slide2.xml'}}},{...scope,body:{identity:{slideNumber:1,slidePart:'other'}}},{...scope,secondMapping:{...scope.secondMapping,seriesId:'0'}},{...scope,secondMapping:{...scope.secondMapping,sourceKey:'Other'}},{...scope,secondMapping:{...scope.secondMapping,seriesName:'Actual'}},{...scope,narrative:{...scope.narrative,category:'Apr'}},{...scope,secondMapping:null}])deny(()=>R.match(changed,recipe));
 const blob=new Blob([R.serialize(recipe)]);Object.defineProperty(blob,'name',{value:'recipe.json'});assert.deepEqual(await R.readFile(blob),recipe);n++;
 const invalid=new Blob([Uint8Array.from([255,254,1])]);Object.defineProperty(invalid,'name',{value:'recipe.json'});await held(()=>R.readFile(invalid));await held(()=>R.readFile({name:'bad.xlsx',size:20,arrayBuffer:async()=>new ArrayBuffer(20)}));await held(()=>R.readFile({name:'bad.json',size:20,arrayBuffer:async()=>new ArrayBuffer(21)}));
 // Mocked adapter calls only: the real browser test executes the actual
 // existing engine on exact source/native inputs with full output proof.
 const proof={candidates:[{kind:'seriesValue',checked:false},{kind:'unchangedSeries',checked:false},{kind:'body',checked:false}]};let calls=0;
 globalThis.PptxNativeSourceChartBody={withUnchangedSecond:{preview:async(a,b,t)=>{assert.equal(a,'pptx');assert.equal(b,'xlsx');assert.deepEqual(t,scope);calls++;return structuredClone(proof)}}};
 assert.deepEqual(await R.save('pptx','xlsx',scope,proof,{}),recipe);n++;assert.equal(calls,1);
 await held(()=>R.save('pptx','xlsx',scope,{candidates:[{kind:'unchangedSeries',checked:true}]},{}));assert.equal(calls,1);
 await held(()=>R.save('pptx','xlsx',scope,{candidates:[{kind:'seriesValue',checked:false}]},{}));assert.equal(calls,1);
 await held(()=>R.save('pptx','xlsx',scope,{...proof,stale:true},{}));assert.equal(calls,2);
 console.log('PASS '+n+' strict metadata, exact scope, UTF8/size, no approval and authoritative-preview adapter assertions');
})().catch(e=>{console.error(e);process.exitCode=1});
