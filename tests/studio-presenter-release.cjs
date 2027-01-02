const assert=require('node:assert/strict');
const {chartDataQuestion:ask,chartTakeaway:insight}=require('../statistics.js');
const {chartBuildPlan:plan}=require('../motion-build.js');
const {answer}=require('../presenter-chart-command.js');
const chart={type:'bar',labelColumn:0,headers:['Year','CSAT (%)'],rows:[['2023',73.35],['2024',79.4],['2025',70.32]]};
const before=JSON.stringify(chart),csv=[];
assert.match(ask('Give me the data summary',chart),/mean 74.356667, median 73.35/);
assert.match(ask('Compare 2024 and 2025',chart,csv),/-9.08 percentage points/);
assert.deepEqual(csv[0].slice(0,5),['CSAT (%)','2024',79.4,'2025',70.32]);
assert.match(insight(chart).message,/9.08 percentage points lower.+lowest/);
for(const rows of [[['A',null],['B',2]],[['A',1],['A',2]]])assert.equal(insight({...chart,rows}),null);
assert.match(ask('compare A and B',{...chart,rows:[['A',0],['B',2]]}),/relative change unavailable/);
assert.equal(ask('average',{...chart,rows:[['A','1']]}),null);
assert.equal(ask('average',{...chart,complete:false}),null);
assert.equal(ask('average for May in France',chart),null);
assert.match(answer({...chart,headers:['Region','Revenue','Count'],rows:[['East',3,0]]},'Compare Revenue and Count in East').text,/same metric/);
assert.equal(JSON.stringify(chart),before);
// The last item starts only after both simultaneous cues have finished.
const build=plan({...chart,motion:'build',motionTrigger:'click',rows:[...chart.rows,['2026',77]],motionElements:{
 'bar:0:0':{begin:'click',seconds:.6,delay:.2},'bar:1:0':{begin:'with',seconds:.2},
 'bar:2:0':{begin:'after',seconds:.2},'bar:3:0':{begin:'click',seconds:.5}
}});
assert.deepEqual(build.tracks.map(t=>t.start),[.2,.2,.4,.8]);
assert.deepEqual(build.stops,[0,.8/1.3,1]);
console.log('PASS summaries, comparison CSV, units, takeaways and overlapping animation groups');
