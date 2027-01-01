// Deterministic laziness/fidelity check. Optional benchmark exercises the
// actual source SVG renderer and scrubber control code in an isolated VM.
const assert=require('node:assert/strict'),{readFileSync}=require('node:fs'),{join}=require('node:path'),vm=require('node:vm');
const InfographicStudio=require('../infographics.js');
const read=name=>readFileSync(join(__dirname,'..',name),'utf8'),current=read('app.js');
const old=current.replace("(state.motion==='build'?chartBuildPlan(state):null);","chartBuildPlan(state);").replace("const plan=state.motion==='build'?(motionRequest!==null&&motionSurface?.build||chartBuildPlan(state)):null;","const plan=motionRequest!==null&&motionSurface?.build||chartBuildPlan(state);").replace("if(plan){\n  const units=plan.tracks.find(t=>t.enabled)?.units;","if(state.motion==='build'){\n  const units=plan.tracks.find(t=>t.enabled)?.units;");
assert.notEqual(old,current,'Baseline simulates previous unconditional plan allocation');
function harness(app){
 const section=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return app.slice(i,j)};
 const controls={},metrics={measureText:t=>({width:t.length*7})};
 const context=vm.createContext({InfographicStudio,URL,document:{createElement:()=>({getContext:()=>metrics})},DOMPoint:class{constructor(x,y){this.x=x;this.y=y}matrixTransform(transform){return transform(this.x,this.y)}},
  $:id=>controls[id]??={textContent:'',replaceChildren(){this.textContent=''}},renderBuildCue:(node,plan,completed)=>{node.textContent=completed+'/'+plan.steps},
  motionRequest:null,motionSurface:null,motionPresentation:false,motionPosition:0,counts:{plan:0}});
 vm.runInContext([
  read('statistics.js'),read('category-layout.js'),read('motion-build.js'),
  section('const chartNumberFormats=','function stored('),
  section('const axislessTypes=','function notice('),section('function motionKey(','function drawMotionCurve('),section('const shapeGroups=','function openNoteContext('),
  section('function chartHeight(','const selectedChartObjects='),section('const categoryReorderTypes=','const indicators='),section('function unverifiedAIDataNotice(','function aiChartSourceChanges('),section('function safeChartSources(','function fillSourceLinks('),section('const overlayLimit=','function selectChartOverlay('),
  section('function waterfallBalances(','function chartValuesWithRunningBalance('),section('function applyPointStyleEdits(','function applyAIOverlayEdits('),
  section('const templateGroups=','function openTemplateProject('),section('function setMotionPosition(','function pauseMotion('),
  'const buildBefore=chartBuildPlan;chartBuildPlan=(...args)=>{counts.plan++;return buildBefore(...args)};'
 ].join('\n'),context);
 const {initial,templates}=vm.runInContext('({initial,templates:templateEntries.map(projectFromTemplate)})',context);
 return {context,controls,initial,templates,render(project,animated=false,progress=null,editable=true){return context.svg(-1,project,animated,progress,editable)},position(project,value){context.state=project;context.setMotionPosition(value);return JSON.stringify(controls)}};
}
const base=harness(old),fast=harness(current);
const heavy={...fast.initial,title:'Synthetic 500×8 chart',type:'bar',motion:'none',headers:['Category',...Array.from({length:8},(_,i)=>'Series '+i)],rows:Array.from({length:500},(_,i)=>['Row '+i,...Array.from({length:8},(_,j)=>(i+j)%17===0?null:(i*37+j*11)%200-80)])};
base.context.counts.plan=fast.context.counts.plan=0;
assert.equal(fast.render(heavy),base.render(heavy));
assert.equal(base.context.counts.plan,1);assert.equal(fast.context.counts.plan,0);
base.context.counts.plan=fast.context.counts.plan=0;
assert.equal(fast.position(heavy,100),base.position(heavy,100));
assert.equal(base.context.counts.plan,1);assert.equal(fast.context.counts.plan,0);
const fixtures=[...fast.templates,...InfographicStudio.galleryPresets.map(([id])=>InfographicStudio.example(id,fast.initial))];
for(const project of fixtures){
 for(const motion of ['none','fade','stagger','reveal','build']){
  const p={...project,motion};
  for(const [animated,progress] of [[false,null],[true,null],[false,.35]])assert.equal(fast.render(p,animated,progress),base.render(p,animated,progress),project.title+' '+motion+' '+animated+' '+progress);
 }
}
// Compare exact current indexed renderer with the prior non-indexed
// callsites, using the same chart/motion functions and no simulated output.
const nonIndexedApp=current.replace('animating?indexChartBuildPlanForRender(preparedBuildPlan||stateSnapshot._globalBuildPlan||chartBuildPlan(stateSnapshot)):null','animating?(preparedBuildPlan||stateSnapshot._globalBuildPlan||chartBuildPlan(stateSnapshot)):null').replace("buildPlan:stateSnapshot.motion==='build'?indexChartBuildPlanForRender(extrasPlan||preparedBuildPlan||chartBuildPlan(stateSnapshot)):(extrasPlan||preparedBuildPlan||chartBuildPlan(stateSnapshot)),",'buildPlan:extrasPlan||preparedBuildPlan||chartBuildPlan(stateSnapshot),');
assert.notEqual(nonIndexedApp,current);
const nonIndexed=harness(nonIndexedApp),indexed=harness(current);
for(const project of fixtures){const p={...project,motion:'build'};for(const editable of [true,false])for(const [animated,progress] of [[false,null],[true,null],[false,0],[false,.35],[false,1]])assert.equal(indexed.render(p,animated,progress,editable),nonIndexed.render(p,animated,progress,editable),project.title+' '+editable+' '+animated+' '+progress)}
const marked={...heavy,headers:heavy.headers.slice(0,3),rows:heavy.rows.slice(0,12).map(r=>r.slice(0,3)),type:'combo',motion:'build',motionSequence:'cascade',motionElements:{'bar:1:0':{effect:'path',points:[[0,0],[20,-7],[0,0]],straight:true},'line:1':{enabled:false}},markers:[{index:2,note:'Synthetic marker',fontSize:17,color:'#AE642F'}],readout:{...fast.initial.readout,enabled:true,mode:'none',category:'Row 2'}};
for(const [animated,progress] of [[true,null],[false,null],[false,0],[false,.35],[false,1]]) assert.equal(indexed.render(marked,animated,progress,false),nonIndexed.render(marked,animated,progress,false));
assert.match(indexed.render(marked,true,null,false),/Synthetic marker/);assert.match(indexed.render(marked,true,null,false),/data-value-readout/);
console.log('Indexed actual SVG byte parity across '+fixtures.length+' templates, editor/presenter, animated/static/partial and custom paths/markers/readout.');
// Exercise the warning branch using the actual renderer and exact source-link
// filter. Safe prior links are references only; credential-bearing URLs do not
// produce that qualifier. The old motion baseline still matches byte-for-byte.
const sourceCreditFixture={...heavy,headers:['Category','Revenue'],rows:[['A',7],['B',0]],source:'AI-derived data',sourceLinks:[{url:'https://reference.invalid/series',title:'Synthetic reference'}]};
for(const [project,pattern] of [[sourceCreditFixture,/AI-derived data.*Verify calculations before use.*Original sources are references only/],[{...sourceCreditFixture,source:'Unverified AI-generated data',sourceLinks:[]},/Unverified AI-generated data.*Verify values before use/]]){const actual=fast.render(project);assert.match(actual,pattern);assert.equal(actual,base.render(project));}
const unsafeReference={...sourceCreditFixture,sourceLinks:[{url:'https://synthetic:fixture@reference.invalid/series',title:'Synthetic credential link'}]};const unsafeMarkup=fast.render(unsafeReference);assert.match(unsafeMarkup,/AI-derived data.*Verify calculations before use/);assert.doesNotMatch(unsafeMarkup,/Original sources are references only/);assert.equal(unsafeMarkup,base.render(unsafeReference));
const typical={...heavy,title:'Synthetic 12×3 chart',headers:heavy.headers.slice(0,4),rows:heavy.rows.slice(0,12).map(row=>row.slice(0,4))};
assert.equal(fast.render(typical),base.render(typical));
const animated={...typical,motion:'build',motionSequence:'cascade',motionDuration:'.7',motionElements:{'bar:0:1':{enabled:false}}};
for(const sequence of ['cascade','together','elements'])for(const trigger of ['automatic','click']){
 const p={...animated,motionSequence:sequence,motionTrigger:trigger};
 assert.deepEqual(JSON.parse(JSON.stringify(fast.context.chartBuildPlan(p))),JSON.parse(JSON.stringify(base.context.chartBuildPlan(p))));
 for(const value of [0,20,50,100])assert.equal(fast.position(p,value),base.position(p,value),sequence+' '+trigger+' '+value);
}
console.log('Actual chart SVG and motion controls identical across '+fixtures.length+' chart/infographic templates and 5 motion modes; non-build plan allocations eliminated.');
if(process.env.CHARTFORM_PERF==='1'){
 const elapsed=fn=>{const start=process.hrtime.bigint();fn();return Number(process.hrtime.bigint()-start)/1e6};
 const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
 for(const [label,project] of [['500×8',heavy],['12×3',typical]]){
  const cycle=h=>{h.render(project);h.position(project,100);h.position(project,100)};
  for(let i=0;i<8;i++){cycle(base);cycle(fast)}
  const a=[],b=[];
  for(let i=0;i<40;i++){
   if(i%2){a.push(elapsed(()=>cycle(base)));b.push(elapsed(()=>cycle(fast)))}
   else{b.push(elapsed(()=>cycle(fast)));a.push(elapsed(()=>cycle(base)))}
  }
  const before=median(a),after=median(b);
  console.log(JSON.stringify({synthetic:label+' mixed signs/nulls, actual static SVG + two motion control updates',runs:40,baselineMs:before,optimizedMs:after,improvementPercent:100*(before-after)/before}));
 }
}
