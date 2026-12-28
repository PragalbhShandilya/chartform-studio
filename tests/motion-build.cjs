// Check which marks join a build sequence, their order and the treatment of static elements.
const assert=require('node:assert/strict');
const {chartBuildPlan:plan,chartBuildFraction:frame,chartBuildDuration:duration,chartBuildMarkup:markup}=require('../motion-build.js');
const p={type:'bar',motion:'build',motionDuration:'1',headers:['Quarter','Sales','Plan'],rows:[['Q1',10,20],['Q2',-5,null]]};
const a=plan(p);assert.deepEqual(a.tracks.map(t=>t.key),['bar:0:0','bar:0:1','bar:1:0']);assert.equal(a.steps,3);assert.equal(duration(p),3);
assert.equal(frame(a.tracks[0],1/6,3),.5);assert.equal(frame(a.tracks[1],1/6,3),0);assert.equal(frame(a.tracks[0],1/3,3),1);
const b=plan({...p,motionElements:{'bar:0:0':{enabled:false}},motionElementOrder:['bar:1:0','bar:0:0','bar:0:1']});
assert.equal(b.steps,2);assert.equal(b.tracks[0].key,'bar:1:0');assert.equal(b.tracks[1].enabled,false);assert.equal(frame(b.tracks[1],0,2),1);
assert.equal(plan({...p,motionSequence:'together'}).steps,1);
const l=plan({...p,type:'line'});assert.deepEqual(l.tracks.map(t=>t.key),['line:0','line:1']);assert.equal(l.tracks[0].effect,'draw');
assert.equal(plan({...p,type:'pie'}).steps,0);
const half=markup('<rect/>',a,'bar:0:0',{axis:'y',base:200},1/6,false,[.5,.5],1);assert.ok(half.includes('translate(0 200) scale(1 0.5) translate(0 -200)'));
console.log('Motion build checks passed: per-element order, disabled/static elements, sequencing, simultaneous builds and baseline growth.');

const box={type:'box',headers:['Sample','Control','Variant','Empty'],rows:[[1,1,2,null],[2,2,3,null],[3,2,4,null],[4,3,5,null],[5,30,6,null],[6,null,7,null]]};
const tracks=['box:0','box-flags:0','box:1'];
assert.deepEqual(plan(box).tracks.map(track=>track.key),tracks);
assert.equal(plan(box).tracks[1].effect,'fade');
const panel={id:'distribution',kind:'chart',chartType:'box',title:'Response time',series:0,animateChart:true};
assert.deepEqual(plan({...box,infographic:{blocks:[panel]}}).tracks.map(track=>track.key),tracks.map(key=>'panel:distribution:'+key));
assert.deepEqual(plan({...box,infographic:{blocks:[{...panel,chartSeries:[2]}]}}).tracks.map(track=>track.key),['panel:distribution:box:0']);
assert.deepEqual(plan({...box,valueMin:'0',valueMax:'8'}).tracks.map(track=>track.key),['box:0','box:1']);
assert.deepEqual(plan({...box,valueMin:'25',valueMax:'35'}).tracks.map(track=>track.key),['box-flags:0']);
const bridge={type:'waterfall',headers:['Step','Change'],rows:[['Hiring',18],['Tools',null],['Savings',-11]],waterfallOpening:'100',waterfallTotal:true};
const bridgeKeys=['waterfall-opening','bar:0:0','bar:2:0','waterfall-total'];
assert.deepEqual(plan(bridge).tracks.map(track=>track.key),bridgeKeys);
assert.deepEqual(plan({...bridge,waterfallOpening:''}).tracks.map(track=>track.key),bridgeKeys.slice(1));
const bridgePanel={id:'budget',kind:'chart',title:'Budget',chartType:'waterfall',animateChart:true,chartOptions:{waterfallOpening:'200'}};
assert.deepEqual(plan({...bridge,waterfallOpening:'',infographic:{blocks:[bridgePanel]}}).tracks.map(track=>track.key),bridgeKeys.map(key=>'panel:budget:'+key));

// The cascade has three starts at 0, .14 and .28 seconds. Rendering,
// scrubbing and animated SVG must agree on the final instant.
{
 const {planMotionCues}=require('../motion-build.js');
 const project={...p,motionSequence:'cascade',motionDuration:'0.4'};
 const q=plan(project);
 assert.equal(duration(project),.68);
 assert.equal(frame(q.tracks[1],.1,q.steps),0);
 assert.ok(Math.abs(frame(q.tracks[1],.5,q.steps)-.5)<1e-8);
 assert.equal(frame(q.tracks[2],1,q.steps),1);
 assert.match(markup('x',q,q.tracks[1].key,{},null,true,[.5,.5],.4),/animation-delay:0.1399|animation-delay:0.14/);
 const edited=plan({...project,...planMotionCues(project,'3:fade,1:rise,*:off')});
 assert.equal(edited.steps,2);
 assert.equal(edited.tracks[0].key,q.tracks[2].key);
 assert.equal(edited.tracks[0].effect,'fade');
 assert.throws(()=>planMotionCues(project,'4:fade'));
 assert.throws(()=>planMotionCues(project,'2:draw'));
 assert.throws(()=>planMotionCues(project,'1:fade,1:rise'));
 assert.equal(duration({...project,motionTrigger:'click'}),1.2);
}

// Custom routes keep all geometry outside the artwork. The label must
// follow the same path as its mark, including while scrubbing backwards.
{
 const {motionRoute,motionOffset,planMotionCues}=require('../motion-build.js');
 const bar={...p,title:'Revenue',overlays:[{id:'overlay-abc',type:'arrow'}]};
 const slide={...p,infographic:{blocks:[{id:'headline',kind:'text',body:'Headline'},{id:'chart',kind:'chart',chartType:'bar'}]}};
 for(const [base,number,key] of [[bar,1,'bar:0:0'],[bar,4,'heading:title'],[bar,5,'overlay:overlay-abc'],[slide,1,'block:headline'],[slide,2,'block:chart']]){
  const patch=planMotionCues(base,number+':curve(-80 0;-40 -40;0 0),*:off');
  const build=plan({...base,...patch});
  assert.equal(build.steps,1);
  assert.equal(build.tracks[0].key,key);
  const draw=(t,geometry={})=>markup('content',build,key,geometry,t,false,[.5,.5],1);
  assert.match(draw(0),/translate\(-80 0\)/);
  assert.match(draw(.5),/translate\(-40 -40\)/);
  assert.match(draw(.5,{labelAt:.8}),/translate\(-40 -40\)/);
  assert.match(draw(1),/translate\(0 0\)/);
  assert.match(markup('content',build,key,{},null,true,[.5,.5],1),/@keyframes cf-route-0/);
  assert.deepEqual(plan(JSON.parse(JSON.stringify({...base,...patch}))).tracks[0].route,build.tracks[0].route);
 }
 const straight=motionRoute([[0,0],[30,0],[30,90]],true);
 assert.deepEqual(motionOffset(straight,.5),[30,30]);
 for(const bad of ['1:curve(0 0)','1:line(0 0;0 0)','1:line(0 0;2000 -1)','1:curve(x 0;0 0)'])
  assert.throws(()=>planMotionCues(p,bad));
}

// Regression cases from live AI generation on the two canvas types.
{
 const {planMotionCues,motionOffset}=require('../motion-build.js');
 const path=(script,prompt)=>plan({...p,...planMotionCues(p,'1:'+script+',*:off',prompt)}).tracks[0].route;
 const square=path('line(30 0;30 30;0 30;0 0)','square');
 for(const [i,pt] of [[0,0],[30,0],[30,30],[0,30],[0,0]].entries())assert.deepEqual(motionOffset(square,i/4),pt);
 const arc=path('curve(0 0;40 -30;0 0)','arc and return');
 assert.notDeepEqual(motionOffset(arc,.25),[20,-15]);
 assert.deepEqual(motionOffset(arc,.5),[40,-30]);
}

// Animated panel marks must use each panel local table, not the slide host table.
{
 const project={type:"bar",motion:"build",headers:["Host","Amount"],rows:[["H",1]],
  infographic:{blocks:[{id:"local",kind:"chart",chartType:"bar",animateChart:true,series:1,
    localTable:{headers:["Category","Value"],rows:[["A",10],["B",20],["C",30]]}},
    {id:"shared",kind:"chart",chartType:"bar",animateChart:true,series:1}]}};
 assert.deepEqual(plan(project).tracks.map(t=>t.key),[
  "panel:local:bar:0:0","panel:local:bar:1:0","panel:local:bar:2:0","panel:shared:bar:0:0"]);
 assert.equal(plan(project).steps,4);
}

// Render-local lookup must preserve first-match and track-number semantics
// without modifying or retaining a plan between renders.
{
 const {indexChartBuildPlanForRender:index}=require('../motion-build.js');
 const pathPlan=plan({...p,motionElements:{'bar:0:1':{enabled:true,effect:'path',points:[[0,0],[20,5],[0,0]],straight:true}},motionElementOrder:['bar:0:0','bar:0:1']});
 const duplicate={...pathPlan,tracks:[...pathPlan.tracks.slice(0,2),{...pathPlan.tracks[1],enabled:false,effect:'fade'},...pathPlan.tracks.slice(2)]};
 const snapshot=structuredClone(duplicate),indexed=index(duplicate);
 assert.notEqual(indexed,duplicate);assert.equal(indexed.tracks,duplicate.tracks);assert.equal(index(indexed),indexed);assert.notEqual(index(duplicate),indexed);assert.deepEqual(duplicate,snapshot);
 assert.deepEqual(Object.keys(indexed),Object.keys(duplicate));
 for(const animated of [false,true])for(const progress of [null,0,.35,1])for(const key of ['bar:0:0','bar:0:1','bar:1:0','missing']){
  const a=markup('<rect/>',duplicate,key,{x:3,y:5,width:10,height:20,base:25,labelAt:.8},progress,animated,[.5,.5],1),b=markup('<rect/>',indexed,key,{x:3,y:5,width:10,height:20,base:25,labelAt:.8},progress,animated,[.5,.5],1);
  assert.equal(a,b,key+' '+progress+' '+animated);
  if(key==='bar:0:1'&&animated)assert.match(b,/cf-route-1/);
 }
 assert.deepEqual(duplicate,snapshot);
 console.log('Render-local indexed build lookup preserves exact duplicate first-match, path index, missing/disabled mark and unchanged original plan.');
}
