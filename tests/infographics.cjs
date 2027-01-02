// Exercise native layouts, calculations, interaction and export. Reuse the same examples to catch differences across views.
const assert=require('node:assert/strict'),vm=require('node:vm');
const I=require('../infographics.js'),M=require('../motion-build.js');
const initial={title:'Revenue',subtitle:'Illustrative data',headers:['Quarter','Actual','Plan'],rows:[['Q1',24,27],['Q2',31,31],['Q3',29,34],['Q4',42,38]],type:'line',color:'#849cff',background:'#000000',motion:'none'};
{
 const funding='[Funding Amount ($ BN)]',deals='[Deal Count]';
 const change=column=>'100*(LAST('+column+')-PREVIOUS('+column+'))/PREVIOUS('+column+')';
 const body='{{title}}: TO ${{=LAST('+funding+')|0}} BN+ IN 2024\nFunding growth {{='+change(funding)+'|0}}%\nDeal growth {{='+change(deals)+'|0}}%';
 const project={...initial,title:'Funding',headers:['Year','Funding Amount ($ BN)','Deal Count'],rows:[['2023',10,895],['2024',12,993]],
  infographic:{format:'landscape',blocks:[{id:'coverage',kind:'text',body,width:760,height:110,fontSize:20}]}};
 const markup=I.render(project,()=>'<svg/>');
 assert.match(markup,/Funding: TO \$12 BN\+ IN 2024/);
 assert.match(markup,/Funding growth 20%/);
 assert.match(markup,/Deal growth 11%/);
 const updated={...project,rows:[project.rows[0],['2024',24,1800]]};
 for(const options of [{editable:true},{}]){
  const rendered=I.render(updated,()=>'<svg/>',options);
  assert.match(rendered,/Funding: TO \$24 BN\+ IN 2024/);
  assert.match(rendered,/Funding growth 140%/);
  assert.match(rendered,/Deal growth 101%/);
 }
 const edgeBody='Literal {{unknown}} · ${{=LAST('+funding+')}} · {{=LAST([Missing])}} · {{=alert(1)}} · {{=LAST('+funding+')|9}} · {{='+change(funding)+'|0}}';
 const edge={...project,rows:[['2023',0,895],['2024',12.345,993]],infographic:{...project.infographic,blocks:[{...project.infographic.blocks[0],body:edgeBody}]}};
 assert.match(I.render(edge,()=>'<svg\/>'),/Literal \{\{unknown\}\} · \$12\.35 · — · — · — · —/);
 assert.match(I.render({...project,rows:[]},()=>'<svg/>'),/Funding growth —%/);
}
for(const [name] of I.galleryPresets){const p=I.example(name,initial),copy=JSON.stringify(p);const markup=I.render(p,()=>'<svg width="820" height="480" viewBox="0 0 820 480"></svg>');assert.ok(markup.startsWith('<svg'));assert.ok(markup.includes('data-infographic="true"'));assert.equal(JSON.stringify(p),copy);assert.ok(!/NaN|Infinity|undefined/.test(markup));}
{
 const customColor='#cf12ab';
 const project={...initial,headers:['Source','Destination'],rows:[['North',8],['South',12]],
  infographic:{format:'landscape',blocks:[
   {id:'dates',kind:'timeline',series:1,chartOptions:{pointColors:{'1:0':customColor}}},
   {id:'flows',kind:'flow',x:430,width:340,chartOptions:{pointColors:{'1:0':customColor}}}
  ]}};
 const markup=I.render(project,()=>'<svg/>');
 assert.match(markup,/<circle[^>]*data-chart-row="1"[^>]*fill="#cf12ab"/);
 assert.match(markup,/<path class="markpoint info-flow-link"[^>]*data-chart-row="1"[^>]*stroke="#cf12ab"/);
 assert.doesNotMatch(markup,/<(?:circle|path)[^>]*data-chart-row="0"[^>]*(?:fill|stroke)="#cf12ab"/);
}
{
 const story=I.example('timeline',initial);
 const {timeline,trend,latest,notes}=Object.fromEntries(story.infographic.blocks.map(block=>[block.id,block]));
 assert.ok(trend.width>timeline.width*1.8);
 assert.equal(trend.y,timeline.y);
 assert.equal(trend.x-(timeline.x+timeline.width),latest.y-(trend.y+trend.height));
 assert.equal(notes.y-(latest.y+latest.height),latest.y-(trend.y+trend.height));
 for(const panel of [latest,notes]){
  assert.equal(panel.x,trend.x);
  assert.equal(panel.x+panel.width,trend.x+trend.width);
 }
 assert.equal(notes.y+notes.height,timeline.y+timeline.height);
 assert.deepEqual(story.rows,initial.rows);
}
{
// Run the gallery and local template selector against the same catalogue.
const app=require('node:fs').readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const catalog=app.slice(app.indexOf('const templateGroups='),app.indexOf('function openTemplateProject('));
let opened=null;
const fixture={
 InfographicStudio:I,initial,editingInfoChart:null,
 hasFormulaDrafts:()=>false,hasWorkingDataDraft:()=>false,
 openTemplateProject:project=>{opened=project;}
};
const context=vm.createContext(fixture);
vm.runInContext(catalog,context);
const chartNames=vm.runInContext('templateEntries.map(entry=>entry[2])',context);
assert.equal(chartNames.length,49);
assert.equal(I.galleryPresets.length,22);
assert.equal(new Set([...chartNames,...I.galleryPresets.map(entry=>entry[1])].map(name=>name.toLowerCase())).size,71);
for(const name of I.galleryPresets.slice(I.presets.length).map(entry=>entry[0])){
 const project=I.example(name,initial);
 assert.ok(project.rows.every(row=>row.length===project.headers.length));
 for(const metric of project.infographic.blocks.filter(block=>block.kind==='metric'))assert.ok(Number.isFinite(I.metric(project,metric)),name);
}
assert.match(vm.runInContext('startGalleryTemplate("  “reservoir levels over time”  ")',context),/Opened/);
assert.equal(opened.title,'Reservoir levels over time');
assert.equal(opened.type,'line');
assert.match(vm.runInContext('startGalleryTemplate("Solar output and sunlight")',context),/Opened/);
assert.equal(opened.title,'Solar output and sunlight');
assert.equal(opened.infographic.blocks.find(block=>block.kind==='chart').chartType,'scatter');
const selected=opened;
assert.match(vm.runInContext('startGalleryTemplate("missing name")',context),/couldn’t find/);
fixture.hasWorkingDataDraft=()=>true;
assert.match(vm.runInContext('startGalleryTemplate("Solar output and sunlight")',context),/pending spreadsheet/);
assert.equal(opened,selected);
console.log('Gallery catalog and local assistant checks passed: 49 charts, 22 infographics, bound metrics and draft protection.');
}

{
const solar=I.example('solar-weather',initial);
const render=project=>I.render(project,()=>'<svg/>');
assert.match(render(solar),/>Pearson r = 0\.99<.*>8 paired observations · full sample</);
const rendered=render(solar);
assert.match(rendered,/data-info-title-scope="overall".*>Daily average \(kWh\)<.*>Selected day \(kWh\)</);
const custom=structuredClone(solar);
custom.infographic.blocks.find(b=>b.id==='average').title='Array energy';
assert.match(render(custom),/>Array energy</);
assert.doesNotMatch(render(custom),/data-info-title-scope="overall"><g/);
for(const exported of [false,true]){
 const handlers={};
 const mark={dataset:{chartRow:'0'},classList:{toggle(){}},getAttribute:()=>null};
 const title={scope:'overall',setAttribute(name,value){
  assert.equal(name,'data-info-title-scope');
  this.scope=value;
 }};
 const value=rendered.match(/data-info-kpi="average" data-full-value="([^"]+)"/)[1];
 const kpi={dataset:{infoKpi:'average',fullValue:value},textContent:value,
  parentElement:{querySelector:selector=>selector==='[data-info-title-scope]'?title:null}};
 const root={
  addEventListener:(name,callback)=>{handlers[name]=callback;},
  querySelectorAll:selector=>selector==='[data-info-kpi]'?[kpi]:[mark],
  querySelector:()=>null
 };
 if(exported)vm.runInNewContext(I.exportRuntime(solar).slice(8,-9),{document:{querySelector:()=>root}});
 else I.interactions(root,solar);
 const click=reset=>handlers.click({target:{closest:selector=>selector==='[data-info-reset]'?(reset?{}:null):mark}});
 assert.deepEqual([title.scope,kpi.textContent],['overall','25.13']);
 click(false);
 assert.deepEqual([title.scope,kpi.textContent],['selected','9']);
 click(true);
 assert.deepEqual([title.scope,kpi.textContent],['overall','25.13']);
 click(false);
 click(false);
 assert.deepEqual([title.scope,kpi.textContent],['overall','25.13']);
}

const edited=JSON.parse(JSON.stringify(solar));
edited.rows=[['0',9],['1',6],['2',3],['',15],['bad',12],['4',null]];
assert.match(render(edited),/>Pearson r = -1<.*>3 paired observations · full sample</);
assert.match(render({...edited,rows:[['1',2],['2',2]]}),/Undefined \(constant Y values\)/);
assert.match(render({...edited,rows:[['1',0],['',17]]}),/Undefined \(needs two pairs\)<.*>1 paired observation · full sample</);
edited.infographic.blocks.find(b=>b.id==='correlation').body='Field notes';
assert.match(render(edited),/>Field notes</);
assert.doesNotMatch(render(edited),/Pearson r/);
}

// Check budget calculations before and after reopening a saved copy.
const budget=I.example('budget',initial);
const actualBlock=budget.infographic.blocks.find(b=>b.id==='actual');
const budgetBlock=budget.infographic.blocks.find(b=>b.id==='budget');
const varianceBlock=budget.infographic.blocks.find(b=>b.id==='variance');
const budgetChart=budget.infographic.blocks.find(b=>b.id==='budget-comparison');
assert.deepEqual([budget.motion,budget.motionTrigger,budget.motionSequence],['build','click','elements']);
assert.deepEqual([budgetChart.chartType,budgetChart.animateChart,I.panelColumns(budget,budgetChart)],['bar',true,[1,2]]);
const budgetTracks=M.chartBuildPlan(budget).tracks.filter(track=>track.key.startsWith('panel:budget-comparison:'));
assert.equal(budgetTracks.length,budget.rows.length*2);
assert.ok(budgetTracks.every(track=>track.enabled&&track.kind==='bar'));
assert.deepEqual([actualBlock,budgetBlock,varianceBlock].map(b=>I.metricText(budget,b)),['507','495','+12']);
assert.equal(I.metricText(budget,varianceBlock,1),'-12');
const budgetWithMissingValues={...budget,rows:[...budget.rows,['Actual only',90,null],['Budget only',null,100]]};
assert.deepEqual([actualBlock,budgetBlock,varianceBlock].map(b=>I.metricText(budgetWithMissingValues,b)),['597','595','+12']);
assert.equal(I.metricText(budgetWithMissingValues,varianceBlock,5),'—');
assert.ok(I.metricNotes(budgetWithMissingValues).some(note=>note.startsWith('Variance uses 5 of 7')));
const activeBudget={...initial,headers:['Team','Budget','Forecast','Actuals'],rows:[['Support',120,150,134]]};
const activeBudgetLayout=I.resultLayout('budget',activeBudget);
assert.deepEqual(activeBudgetLayout.blocks.filter(b=>b.kind==='metric').map(b=>I.metricText(activeBudget,b)),['134','120','+14']);
assert.deepEqual(I.panelColumns(activeBudget,activeBudgetLayout.blocks.find(b=>b.kind==='chart')),[3,1]);
assert.match(I.render(budget,()=>'<svg/>'),/data-info-kpi="variance" data-full-value="\+12"/);
const renderDriver=project=>I.render(project,()=>'<svg/>').split('data-info-id="budget-driver"')[1].split('</g>')[0];
assert.match(renderDriver(budget),/>Largest positive variance: Product \(\+22\)</);
assert.match(renderDriver(budgetWithMissingValues),/>Largest positive variance: Product \(\+22\)</);
assert.match(renderDriver({...activeBudget,infographic:activeBudgetLayout}),/>Largest positive variance: Support \(\+14\)</);
const reopenedBudget=JSON.parse(JSON.stringify(budget));
reopenedBudget.rows[0][1]=169;
assert.match(renderDriver(reopenedBudget),/>Largest positive variance: Operations \(\+39\)</);
assert.match(renderDriver({...budget,rows:[['Operations',152,130],['Product',122,100]]}),/>Largest positive variance: Operations, Product \(\+22 each\)</);
assert.match(renderDriver({...budget,rows:[['Below',4,10],['Even',10,10]]}),/>No positive variance</);
assert.match(renderDriver({...budget,rows:[['Missing',100,null]]}),/>No categories with both values</);
assert.match(renderDriver({...budget,rows:[['<script>{{subtitle}}</script>',11,10]]}),/&lt;script&gt;\{\{subtitle\}\}&lt;\/script&gt;/);
const renderCoverage=project=>I.render(project,()=>'<svg/>').split('data-info-id="budget-note"')[1].split('</g>')[0];
assert.match(renderCoverage(budget),/>Variance = Actual − Budget for categories with both values\.</);
assert.match(renderCoverage(budgetWithMissingValues),/>Variance uses 5 of 7 categories\. Missing actual \(Budget only\) · budget \(Actual only\)</);
const incompleteBudget={...activeBudget,infographic:activeBudgetLayout,rows:[
 ['Paired zero',0,15,0],['No actual',120,80,null],['<More actual>',0,80,undefined],
 ['<No budget>',null,80,20],['',null,80,null]
]};
const incompleteCoverage=renderCoverage(incompleteBudget);
assert.match(incompleteCoverage,/>Variance uses 1 of 5 categories\. Missing actual \(No actual \+1\) · budget \(&lt;No budget&gt;\) · both \(Row 5\)</);
assert.match(incompleteCoverage,/<title>Variance uses 1 of 5 categories\. Missing Actuals: No actual, &lt;More actual&gt;\. Missing Budget: &lt;No budget&gt;\. Missing both values: Row 5\.<\/title>/);
assert.match(renderCoverage({...incompleteBudget,rows:[['Extremely long department name',null,80,20]]}),
 />Variance uses 0 of 1 categories\. Missing budget \(Extremely long…\)</);
const legacyBudget=JSON.parse(JSON.stringify(budgetWithMissingValues));
Object.assign(legacyBudget.infographic.blocks.find(b=>b.id==='budget-note'),{
 body:'Variance = Actual − Budget for categories with both values.',series:1,secondarySeries:2
});
assert.equal(renderCoverage(legacyBudget),renderCoverage(budgetWithMissingValues));
legacyBudget.infographic.blocks.find(b=>b.id==='budget-note').body='Reviewed with Finance';
assert.match(renderCoverage(legacyBudget),/>Reviewed with Finance</);
const fundraiser=I.example('fundraising-run',initial);
const gap=fundraiser.infographic.blocks.find(block=>block.id==='goal-gap');
assert.equal(I.metric(fundraiser,gap),1150);
assert.equal(I.metric(fundraiser,gap,0),20200);
assert.equal(I.metric({...fundraiser,rows:[['Week 1',27000,25000]]},gap),-2000);
assert.equal(I.metric({...fundraiser,rows:[['Week 1',27000,null]]},gap),null);
{
 const intake=I.example('program-intake',initial);
 const note=intake.infographic.blocks.find(b=>b.id==='intake-drop-off');
 const applicants=intake.infographic.blocks.find(b=>b.id==='applied');
 const conversion=intake.infographic.blocks.find(b=>b.id==='conversion');
 const snapshot=rows=>({...intake,rows});
 const render=(project=intake)=>I.render(project,()=>'<svg/>');
 assert.deepEqual([intake.motion,intake.motionTrigger,intake.motionSequence],['build','click','elements']);
 const plan=M.chartBuildPlan(intake);
 const stages=plan.tracks.filter(track=>track.key.startsWith('panel:stages:funnel:'));
 assert.deepEqual(stages.map(track=>track.name),intake.rows.map(row=>'People at each stage · '+row[0]));
 assert.ok(plan.tracks.find(track=>track.key==='block:intake-drop-off').step>stages.at(-1).step);
 assert.match(render(),/<title>Largest drop-off by count: Applied → Eligible 198 people · 41\.25% of the prior stage Full cohort\.<\/title>/);
 const edited=snapshot([['Applied',100],['Eligible',90],['Invited',50],['Accepted',20],['Enrolled',0]]);
 assert.match(render(edited),/<title>Largest drop-off by count: Eligible → Invited 40 people · 44\.44%/);
 assert.match(render(snapshot([['A',20],['B',10],['C',0]])),/10 people · 50% of the prior stage · First of 2 tied transitions/);
 const partial=snapshot([['A',70],['B',null],['C',30],['D',24],['E',-1],['F',10],['G',11],['H',null]]);
 assert.match(render(partial),/<title>Largest drop-off by count: C → D 6 people · 20% of the prior stage Compared 1 of 7 transitions\./);
 assert.equal(I.metric(partial,applicants),70);
 assert.equal(I.metric(partial,conversion),null);
 const missingMiddle=snapshot([['Applied',100],['Eligible',120],['Invited',null],['Enrolled',20]]);
 assert.equal(I.metric(missingMiddle,applicants),100);
 assert.equal(I.metric(missingMiddle,conversion),20);
 assert.match(render(snapshot([['A',15],['B',null],['C',3.5],['D',0]])),/Drop-off unavailable/);
 assert.match(render(snapshot([['A',15],['B',15],['C',15]])),/No drop-off in comparable stages/);
 assert.match(render(snapshot([['<A>',1],['B',0]])),/&lt;A&gt; → B 1 person · 100%/);
 note.body='Facilitator notes';
 assert.match(render(),/>Facilitator notes</);
 assert.doesNotMatch(render(),/198 people/);
}
const clinic=I.example('clinic-wait-times',initial);
const recordedWaits=clinic.infographic.blocks.find(block=>block.id==='recorded-waits');
assert.equal(I.metric(clinic,recordedWaits),16);
assert.equal(I.metric({...clinic,rows:[['Visit 1',0],['Visit 2',null]]},recordedWaits),1);
const medianWait=clinic.infographic.blocks.find(block=>block.id==='median-wait');
assert.equal(I.metric(clinic,medianWait),12);
assert.equal(I.metric({...clinic,rows:[['Visit 1',0],['Visit 2',null],['Visit 3',10]]},medianWait),5);
const reliability=I.example('service-reliability',initial);
const weighted=reliability.infographic.blocks.find(block=>block.id==='weighted-recovery');
assert.equal(I.metricText(reliability,weighted),'39.45');
assert.equal(I.metricText({...reliability,rows:[['Jan',2,10],['Feb',8,null]]},weighted),'10');
assert.match(I.render(reliability,()=>'<svg/>'),/49 incidents included/);
assert.match(I.render({...reliability,rows:[['Jan',2,10],['Feb',8,null]]},()=>'<svg/>'),/2 incidents included.*1 of 2 months/);
const commuter=I.example('commuter-modes',initial);
assert.match(I.render(commuter,()=>'<svg/>'),/Leading mode: Rail.*39\.25%/);
assert.match(I.render({...commuter,rows:[['Rail',2],['Bus',2],['Walk',null]]},()=>'<svg/>'),/Joint leaders: Rail,.*Bus/);
const food=I.example('food-rescue',initial);
const renderFood=project=>I.render(project,()=>'<svg/>');
assert.deepEqual([food.motion,food.motionTrigger,food.motionSequence],['build','click','elements']);
assert.match(renderFood(food),/data-info-kpi="total" data-full-value="1,698"/);
assert.match(renderFood(food),/>Leading source: Supermarkets<.*>670 kg · 39\.46% of recorded weight</);
const editedFood={...food,rows:[['Farms',300],['Restaurants',300],['Events',0],['Bakeries',null]]};
assert.match(renderFood(editedFood),/>Joint leaders: Farms, Restaurants<.*>300 kg · 50% of recorded weight each</);
assert.match(renderFood(editedFood),/Weights recorded for 3 of 4 sources\. Blanks are excluded\./);
assert.match(renderFood({...food,rows:[['Unknown',null],['Events',0]]}),/No positive weight recorded\./);
assert.match(renderFood({...food,rows:[['Events',-1],['Farms',4]]}),/Recovered weights must be nonnegative\./);
const foodTracks=M.chartBuildPlan(editedFood).tracks;
assert.deepEqual(foodTracks.filter(track=>track.key.startsWith('panel:weights:')).map(track=>track.name),
 ['Kilograms by source · Farms · Kilograms','Kilograms by source · Restaurants · Kilograms','Kilograms by source · Events · Kilograms']);
assert.ok(foodTracks.some(track=>track.key==='block:sources'&&track.name==='Share of recovered weight'));
const foodWeights=editedFood.infographic.blocks.find(block=>block.id==='weights');
assert.equal(I.metricText(editedFood,editedFood.infographic.blocks.find(block=>block.id==='total'),3),'—');
const renderedFoodPanels=[];
I.render(editedFood,mini=>{renderedFoodPanels.push(mini);return '<svg/>';},{buildPlan:M.chartBuildPlan(editedFood)});
assert.ok(renderedFoodPanels.some(mini=>mini.type===foodWeights.chartType&&mini._motionKeyPrefix==='panel:weights:'));
const trails=I.example('trail-visits',initial);
assert.match(I.render(trails,()=>'<svg/>'),/Peak: Ridge in Jun · 489 entries/);
assert.match(I.render({...trails,rows:[['Mar',10,null,10]]},()=>'<svg/>'),/Joint peak: Ridge in Mar and Meadow in Mar · 10 entries each/);
assert.match(I.render({...trails,rows:[['Mar',10,10,10]]},()=>'<svg/>'),/Ridge in Mar and Creek in Mar \+ 1 more/);
// Use multi-stage cohorts to check progression through the pipeline.
const pipeline={...initial,headers:['Cohort','Entered','Screened','Interviewed','Offered','Hired'],rows:[['A',100,80,50,20,10],['B',50,40,10,5,2]]};
const review=I.resultLayout('conversion',pipeline),metrics=review.blocks.filter(b=>b.kind==='metric');
assert.deepEqual(metrics.map(b=>I.metric(pipeline,b)),[150,80,40,8]);
assert.deepEqual(I.panelColumns(pipeline,review.blocks.find(b=>b.kind==='chart')),[1,2,3,4,5]);
assert.equal(I.resultLayout('conversion',{...pipeline,headers:['Cohort','Entered']}).blocks.filter(b=>b.kind==='metric').length,1);
const downstream=I.layout('conversion',pipeline.headers,3);
assert.deepEqual(downstream.blocks.filter(b=>b.kind==='metric').map(b=>b.title),['Interviewed','Offered / Interviewed','Hired / Interviewed']);
assert.equal(I.metric(pipeline,downstream.blocks.find(b=>b.id==='volume')),60);
assert.deepEqual(I.panelColumns(pipeline,downstream.blocks.find(b=>b.kind==='chart')),[1,2,3,4,5]);
const renderRate=(doc,rows,id)=>I.render({...pipeline,rows,infographic:doc},()=>'<svg/>')
 .split('data-info-id="'+id+'"')[1].split('</g>')[0];
const completeRate=renderRate(review,pipeline.rows,'rate-1');
assert.match(completeRate,/data-full-value="80%"/);
assert.match(completeRate,/>Overall base: 150</);
assert.doesNotMatch(completeRate,/of 2 cohorts/);
const partialRows=[pipeline.rows[0],['B',50,null,10,5,2]];
const partialRate=renderRate(review,partialRows,'rate-1');
assert.match(partialRate,/data-full-value="80%"/);
assert.match(partialRate,/>Overall base: 100</);
assert.match(partialRate,/>1 of 2 cohorts</);
assert.match(renderRate(review,partialRows,'rate-2'),/>Overall base: 150</);
assert.match(renderRate(downstream,pipeline.rows,'rate-1'),/>Overall base: 60</);
assert.match(renderRate(review,[['A',0,0]],'rate-1'),/>Overall base: 0</);
// Exercise the same cohort transitions through the Studio and serialized HTML runtime.
for(const exported of [false,true]){
 const project={...pipeline,rows:[...partialRows,['Zero',0,0],['C',25,10]],infographic:review};
 const rendered=renderRate(review,project.rows,'rate-1');
 const readText=attribute=>rendered.match(new RegExp(attribute+'="[^"]*" data-full-value="([^"]*)"'))[1];
 const element=value=>({textContent:value,dataset:{fullValue:value}});
 const base=element(readText('data-info-base')),coverage=element(readText('data-info-coverage'));
 const kpi=element(readText('data-info-kpi'));
 kpi.dataset.infoKpi='rate-1';
 kpi.parentElement={querySelector:selector=>({
  '[data-info-base]':base,'[data-info-coverage]':coverage
 })[selector]};
 const label=element(''),reset={setAttribute(name,value){this[name]=value;}},listeners={};
 const marks=project.rows.map((_,index)=>({
  dataset:{chartRow:String(index)},classList:{toggle(){}},getAttribute:()=>null
 }));
 const root={
  addEventListener:(name,callback)=>{listeners[name]=callback;},
  querySelectorAll:selector=>selector==='[data-info-kpi]'?[kpi]:marks,
  querySelector:selector=>selector==='[data-info-reset]'?reset:label
 };
 if(exported)vm.runInNewContext(I.exportRuntime(project).slice(8,-9),{document:{querySelector:()=>root}});
 else I.interactions(root,project);
 const click=index=>listeners.click({target:{closest:selector=>selector==='[data-info-reset]'?(index===null?reset:null):marks[index]}});
 const check=(value,baseText,coverageText,status)=>assert.deepEqual(
  [kpi.textContent,base.textContent,coverage.textContent,label.textContent],
  [value,baseText,coverageText,status]
 );
 check('72%','Overall base: 125','3 of 4 cohorts','');
 click(0);
 check('80%','Selected base: 100','','Selected: A');
 click(1);
 check('—','Selected base: —','0 of 1 cohort','Selected: B');
 click(2);
 check('—','Selected base: 0','','Selected: Zero');
 click(null);
 check('72%','Overall base: 125','3 of 4 cohorts','');
 assert.equal(reset.visibility,'hidden');
 click(3);
 check('40%','Selected base: 25','','Selected: C');
 click(3);
 check('72%','Overall base: 125','3 of 4 cohorts','');
}
const mix=I.example('mix',initial);assert.equal(I.metric(mix,mix.infographic.blocks.find(b=>b.id==='metric-a')),100);
const flow=I.example('flow',initial);assert.equal(I.metric(flow,flow.infographic.blocks.find(b=>b.id==='revenue')),100);assert.equal(I.metric(flow,flow.infographic.blocks.find(b=>b.id==='profit')),35);
const flows=I.flow(flow,740,410);assert.equal((flows.match(/info-flow-link/g)||[]).length,6);assert.ok(!flows.includes('do not reconcile'));
assert.match(I.flow({...flow,rows:[...flow.rows,['Net income',1,null,null,null,null]]},740,410),/non-circular/);
assert.match(I.flow({...flow,rows:[['Same',1]],headers:['Source','Same']},740,410),/self-loops/);
assert.match(I.flow({...flow,rows:[['Products',-1,null,null,null,null]]},740,410),/nonnegative/);
const broken=structuredClone(flow);broken.rows[2][2]=30;assert.match(I.flow(broken,740,410),/do not reconcile/);
assert.equal(flow.motion,'build');
assert.equal(flow.motionTrigger,'click');
assert.equal(flow.motionSequence,'elements');
const flowPlan=M.chartBuildPlan(flow),flowTracks=flowPlan.tracks.filter(track=>track.key.startsWith('flow:'));
assert.deepEqual(flowTracks.map(track=>track.name),['Products → Revenue','Services → Revenue','Revenue → Cost of revenue','Revenue → Gross profit','Gross profit → Operating costs','Gross profit → Net income']);
assert.equal(new Set(flowTracks.map(track=>track.step)).size,6);
const flowBlock=flow.infographic.blocks.find(block=>block.kind==='flow');
assert.ok(!flowPlan.tracks.some(track=>track.key==='block:'+flowBlock.id));
const renderFlow=(project,plan,progress,animated=false)=>I.render(project,()=>'<svg/>',{progress,animated,buildPlan:plan,buildMarkup:M.chartBuildMarkup});
const flowWipes=markup=>[...markup.matchAll(/class="build-wipe"[^>]* width="([^"]*)"/g)].map(match=>Number(match[1]));
assert.ok(flowWipes(renderFlow(flow,flowPlan,0)).every(width=>width===0));
assert.deepEqual(flowWipes(renderFlow(flow,flowPlan,(flowTracks[0].step+1)/flowPlan.steps)).map(width=>width>0),[true,false,false,false,false,false]);
assert.equal(flowWipes(renderFlow(flow,flowPlan,null)).filter(width=>width>0).length,6);
assert.equal((renderFlow(flow,flowPlan,null,true).match(/animation-name:cf-build-draw/g)||[]).length,6);
assert.match(renderFlow(broken,M.chartBuildPlan(broken),0),/do not reconcile/);
const cyclic={...flow,rows:[...flow.rows,['Net income',1,null,null,null,null]]};
assert.ok(!M.chartBuildPlan(cyclic).tracks.some(track=>track.key.startsWith('flow:')));
const customizedFlow={...flow,motionElementOrder:[flowTracks[1].key],motionElements:{[flowTracks[0].key]:{enabled:false},[flowTracks[1].key]:{effect:'fade'}}};
const customizedPlan=M.chartBuildPlan(customizedFlow);
assert.equal(customizedPlan.tracks[0].key,flowTracks[1].key);
assert.match(renderFlow(customizedFlow,customizedPlan,0),new RegExp('data-build-key="'+flowTracks[1].key+'" data-build-effect="fade" opacity="0"'));
assert.ok(!renderFlow(customizedFlow,customizedPlan,0).includes('data-build-key="'+flowTracks[0].key+'"'));
const rate={...initial,rows:[['A',0],['B',10]]};assert.equal(I.metric(rate,{series:1,stat:'growth'}),null);rate.rows[0][1]=-5;assert.equal(I.metric(rate,{series:1,stat:'growth'}),null);
assert.equal(I.metric({...initial,rows:[['A',null]]},{series:1,stat:'average'}),null);
const malicious=I.normalize({format:'portrait',blocks:[{id:'<img>',kind:'text',body:'<script>alert(1)</script>',x:-100,y:Infinity,width:900,height:5000,color:'url(evil)',chartOptions:{color:'" onload="alert(1)',unknown:'bad',grid:false}}]});
assert.equal(malicious.blocks[0].color,'#f5f5f5');assert.equal(malicious.blocks[0].chartOptions.color,undefined);assert.equal(malicious.blocks[0].chartOptions.grid,false);assert.equal(malicious.blocks[0].x,0);assert.equal(malicious.blocks[0].width,820);assert.ok(malicious.blocks[0].y+malicious.blocks[0].height<=1060);
const text=I.render({...initial,infographic:malicious},()=>'<svg/>');assert.ok(!text.includes('<script>alert'));assert.ok(text.includes('&lt;script&gt;'));
const transparentProject={...initial,background:'#162738',infographic:I.layout('scorecard')};
const canvasBackdrop=/<\/style><rect width="820" height="\d+" fill="#162738"\/>/;
const opaqueCanvas=I.render(transparentProject,()=>'<svg/>');
const transparentCanvas=I.render({...transparentProject,transparentBackground:true},()=>'<svg/>');
assert.match(opaqueCanvas,canvasBackdrop);
assert.doesNotMatch(transparentCanvas,canvasBackdrop);
assert.match(transparentCanvas,/data-info-id=/);
const blockKinds=['metric','chart','flow','timeline','wordcloud','text','image','shape'];
const backgroundProject={...transparentProject,infographic:{format:'portrait',blocks:blockKinds.map((kind,index)=>({
 id:kind,kind,title:kind,body:'Block text',x:32,y:24+index*110,width:350,height:100,fill:'#213547',color:'#fedcba',transparentBackground:false
}))}};
const blockPreviews=[];
const renderBackdrops=(project,editable=false)=>I.render(project,mini=>{
 blockPreviews.push(mini);
 return '<svg width="820" height="480" viewBox="0 0 820 480"><text>Chart content</text></svg>';
},{editable});
const opaqueBlocks=renderBackdrops(backgroundProject);
assert.equal(opaqueBlocks.match(/data-info-background/g).length,blockKinds.length);
// Separate page transparency from individual block fills.
const transparentBlocks={...backgroundProject,infographic:{
 ...backgroundProject.infographic,blocks:backgroundProject.infographic.blocks.map(block=>({...block,transparentBackground:true}))
}};
const transparentBlocksSvg=renderBackdrops(transparentBlocks);
assert.doesNotMatch(transparentBlocksSvg,/data-info-background|pointer-events="all"/);
assert.match(transparentBlocksSvg,/Chart content/);
assert.match(transparentBlocksSvg,/Block text/);
assert.match(transparentBlocksSvg,/<rect[^>]*fill="none" stroke="#fedcba"/);
assert.deepEqual(blockPreviews.map(mini=>mini.transparentBackground),[false,true]);
assert.equal(renderBackdrops(transparentBlocks,true).match(/pointer-events="all"/g).length,blockKinds.length);
assert.equal(I.normalize(transparentBlocks.infographic).blocks[0].fill,'#213547');
assert.equal(I.normalize({blocks:[{id:'legacy',kind:'metric'}]}).blocks[0].transparentBackground,false);
assert.equal(I.normalize({blocks:[{id:'legacy',kind:'text'}]}).blocks[0].transparentBackground,true);
for(const [name] of I.galleryPresets){
 const example=I.example(name,initial);
 assert.equal(example.transparentBackground,true,name);
 assert.ok(example.infographic.blocks.every(block=>block.kind==='shape'||block.transparentBackground),name);
}
const doc=I.example('report',initial);doc.motion='build';doc.infographic.blocks.find(b=>b.id==='trend').animateChart=true;const plan=M.chartBuildPlan(doc);assert.ok(plan.tracks.some(t=>t.key==='panel:trend:line:0'));assert.ok(plan.tracks.some(t=>t.key==='panel:trend:line:1'));assert.equal(plan.steps,7);assert.ok(!plan.tracks.some(t=>t.key==='block:subtitle'||t.key==='block:context'));
const disabled={...doc,motionElements:{'panel:trend:line:0':{enabled:false}}};assert.equal(M.chartBuildPlan(disabled).steps,6);
const nasty={...doc,rows:[['</script><img onerror=evil>',1,2]]};const runtime=I.exportRuntime(nasty);assert.ok(!runtime.includes('</script><img'));let listener,label={textContent:'',setAttribute(){}};vm.runInNewContext(runtime.slice(8,-9),{document:{querySelector:()=>({addEventListener:(name,callback)=>listener=callback,querySelectorAll:()=>[],querySelector:()=>label})}});listener({target:{closest:selector=>selector.includes('data-info-reset')?null:{dataset:{chartRow:'0'}}}});assert.equal(label.textContent,'Selected: '+nasty.rows[0][0]);
console.log('Infographic checks passed: templates, arithmetic, flow reconciliation, validation, nested builds and safe interactive exports.');
// Inspect the packed words and their individual visibility and styles.
const cloudProject=I.example('wordcloud',{headers:['Word','Weight'],rows:[]});
const cloudBlock=cloudProject.infographic.blocks.find(b=>b.kind==='wordcloud');
const words=I.cloud(cloudProject,cloudBlock);
assert.equal(words.length,12);
assert.equal(words[0].word,'Onboarding');
assert.ok(words[0].size>words.at(-1).size);
const styled=I.normalize({...cloudProject.infographic,blocks:[{...cloudBlock,wordStyles:[{word:'Onboarding',dx:20,dy:10,color:'#ff0000',size:0,rotation:20},{word:'Setup',hidden:true}]}]}).blocks[0];
assert.equal(styled.wordStyles[0].size,0);
assert.equal(I.cloud(cloudProject,styled).some(w=>w.word==='Setup'),false);
assert.equal(I.cloud(cloudProject,styled)[0].color,'#ff0000');
const withoutLeader={...cloudBlock,wordStyles:[{word:'Onboarding',hidden:true}]};
const visibleWords=I.cloud(cloudProject,withoutLeader);
assert.equal(visibleWords[0].word,'Setup');
assert.equal(visibleWords[0].size,words[0].size);
assert.deepEqual(visibleWords.map(w=>[w.word,w.x,w.y,w.size]),I.cloud({...cloudProject,rows:cloudProject.rows.slice(1)},cloudBlock).map(w=>[w.word,w.x,w.y,w.size]));
assert.equal(I.cloud({...cloudProject,rows:[['Zero',0],['Missing',null],['Negative',-2]]},cloudBlock).length,0);
console.log('Word cloud checks passed: packing, weights, per-word styles, hidden words and missing values.');
// Exercise discovery and empty states in the template gallery.
{
const app=require('node:fs').readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const filterCode=app.slice(app.indexOf('function templateKeywords('),app.indexOf('function updateTemplateSearch('));
const cardCode=app.slice(app.indexOf('function infographicCard('),app.indexOf('function editInfoChart('));
const section={};
const controls={
 templateFilter:{value:'distribution'},templateSearch:{value:'survey frequency'},
 templateCards:{dataset:{},children:[{dataset:{purpose:'distribution',search:'histogram frequency'}}],closest:()=>section},
 moreTemplates:{},templateCount:{classList:{toggle(name,active){this[name]=active}}},templateResultStatus:{},clearTemplateFilters:{}
};
const element=()=>({dataset:{},setAttribute(){},append(){},innerHTML:''});
const ctx=vm.createContext({$:id=>controls[id],document:{createElement:element},InfographicStudio:I,initial,svg:()=>'<svg/>'});
vm.runInContext(filterCode+cardCode+'const catalog=new Map();renderInfographicTemplates(catalog);$("templateCards").children.push(...catalog.values());filterTemplateLibrary();',ctx);
const shown=()=>controls.templateCards.children.filter(card=>!card.hidden);
assert.equal(shown().length,1);
assert.match(shown()[0].dataset.search,/word cloud.*product feedback/);
assert.equal(controls.templateResultStatus.textContent,'1 template');
assert.equal(controls.templateCount.textContent,'Matching templates');
assert.ok(controls.templateCards.children[0].hidden);
const filter=()=>vm.runInContext('filterTemplateLibrary()',ctx);
controls.templateSearch.value='unmatched term';
filter();
assert.equal(section.hidden,true);
assert.equal(controls.templateCount.classList['is-empty'],true);
assert.equal(controls.templateCount.textContent,'No matching templates');
assert.equal(controls.templateResultStatus.textContent,'No matching templates');
controls.templateFilter.value='all';
controls.templateSearch.value='';
filter();
assert.equal(shown().length,12);
assert.equal(controls.moreTemplates.hidden,false);
assert.equal(controls.templateCount.textContent,'Featured slides');
assert.match(controls.templateResultStatus.textContent,/^Featured slides · 12 of \d+$/);
controls.templateCards.dataset.limit='24';filter();
assert.equal(controls.templateCount.textContent,'Slide templates');
assert.match(controls.templateResultStatus.textContent,/^Slide templates · \d+ of \d+$/);
controls.templateCards.dataset.limit='12';filter();
controls.templateSearch.value='staff feedback';
filter();
assert.equal(shown().length,1);
controls.templateCards.dataset.limit='24';
controls.templateSearch.value='';
filter();
assert.equal(shown().length,23);
assert.equal(controls.moreTemplates.hidden,true);
console.log('Gallery filtering passed for combined search, pagination and empty state.');
// Use paired financial columns to distinguish ratios of totals from row averages.
}
{
const finance={headers:['Region','Revenue','Cost'],rows:[['North',120,80],['South',90,60],['West',150,95],['East',110,75]]};
const profit={series:1,secondarySeries:2,operation:'difference',stat:'sum'};
assert.equal(I.metric(finance,profit),160);assert.equal(I.metric(finance,profit,2),55);
assert.equal(I.metric({...finance,rows:[['One',120,null],['Two',90,60]]},profit),30);
assert.equal(I.metric(finance,{...profit,operation:'addition'}),780);
const conversion={headers:['Group','Converted','Eligible'],rows:[['Small',1,2],['Large',9,90]]};
const rate={series:1,secondarySeries:2,operation:'percentage',stat:'sum'};
assert.ok(Math.abs(I.metric(conversion,rate)-10/92*100)<1e-12);assert.equal(I.metricText(conversion,rate),'10.87%');assert.equal(I.metricText(conversion,rate,0),'50%');
assert.equal(I.metric({...conversion,rows:[['Zero',2,0]]},rate),null);
assert.equal(I.metric({...conversion,rows:[['Missing',null,4],['Zero',null,0]]},rate),null);
assert.equal(I.metric({...conversion,rows:[['Huge',1e308,1e308],['Huge 2',1e308,1e308]]},{...rate,operation:'ratio'}),1);
assert.equal(I.metric({...finance,rows:[['Overflow',1e308,-1e308]]},profit),null);
assert.equal(I.metric(finance,{...profit,operation:'value',series:8}),null);
const changedFinance={...finance,rows:finance.rows.map(row=>row[0]==='North'?[row[0],130,row[2]]:row)};assert.equal(I.metric(changedFinance,profit),170);
console.log('Two-column metric checks passed: complete pairs, differences, ratios of totals, zero bases, selected rows and extreme values.');

}
{
const gaps={headers:['Quarter','Revenue','Cost'],rows:[['Q1',10,3],['Q2',null,2]],infographic:{blocks:[{kind:'metric',id:'latest',title:'Latest',series:1,stat:'last'},{kind:'metric',id:'profit',title:'Profit',series:1,secondarySeries:2,operation:'difference',stat:'sum'}]}};
assert.equal(I.metric(gaps,gaps.infographic.blocks[0]),null);assert.equal(I.metric(gaps,gaps.infographic.blocks[1]),7);assert.equal(I.metric({...gaps,rows:[['Q1',null,3],['Q2',20,4]]},{series:1,stat:'growth'}),null);assert.match(I.metricNotes(gaps).join(' '),/endpoint is missing Revenue/);assert.match(I.metricNotes(gaps).join(' '),/1 of 2 rows/);
}
{
const score=I.example('scorecard',initial),values=score.infographic.blocks.filter(b=>b.kind==='metric').map(b=>I.metricText(score,b));assert.deepEqual(values,['470','310','160','65.96%']);
const customized=I.layout('scorecard',['Group','Orders','Returns']);assert.equal(customized.blocks.find(b=>b.id==='percentage').title,'Returns as % of Orders');
}
{
const p=I.example('scorecard',initial),calls=[];const rendered=I.render(p,()=>'<svg width="820" height="480" viewBox="0 0 820 480"></svg>',{categoryColor:(project,index,series)=>{calls.push([index,series]);return '#abcdef';}});assert.match(rendered,/viewBox="250 106 320 320"/);assert.deepEqual(calls,[[0,0],[1,0],[2,0],[3,0]]);assert.ok(rendered.includes('font-size="12"'));
const many={...p,rows:Array.from({length:30},(_,i)=>['Category '+i,i+1,1])};assert.match(I.render(many,()=>'<svg width="820" height="480" viewBox="0 0 820 480"></svg>'),/more categories/);
}

const crowded=I.example('wordcloud',initial);
crowded.rows=Array.from({length:80},(_,i)=>['Crowded word '+i,100-i]);
crowded.motion='build';
const crowdedBlock=crowded.infographic.blocks.find(b=>b.kind==='wordcloud');
crowdedBlock.width=180;
crowdedBlock.height=130;
const normalizedCloud=I.normalize(crowded.infographic).blocks.find(b=>b.id===crowdedBlock.id);
const crowdedPlaced=I.cloud(crowded,normalizedCloud);
assert.ok(crowdedPlaced.length>0&&crowdedPlaced.length<crowded.rows.length);
assert.deepEqual(M.chartBuildPlan(crowded).tracks.filter(t=>t.key.startsWith('word:')).map(t=>t.key),
 crowdedPlaced.map(w=>'word:'+crowdedBlock.id+':'+w.index));

const actualTarget={headers:['Region','Actual','Target'],rows:[['East',null,50],['North',100,120],['West',40,null]],queryAudit:{compare:true,operation:'sum'}};
const actualTargetLayout=I.resultLayout('comparison',actualTarget);
assert.equal(actualTargetLayout.format,'landscape');
assert.deepEqual(actualTargetLayout.blocks.filter(b=>b.kind==='metric').map(b=>I.metric(actualTarget,b)),[140,170,-30,-20]);
assert.equal(actualTargetLayout.blocks.filter(b=>b.kind==='chart').length,1);

{
 const app=require('node:fs').readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
 const read=(start,end)=>app.slice(app.indexOf(start),app.indexOf(end));
 const fixture={...initial,projectName:'Linked panel test',headers:['Quarter','Cost','Actual','Plan'],
  rows:[['Q1',8,24,27],['Q2',9,null,31],['Q3',11,33,34]],
  pointColors:{'0:0':'#ffffff'},
  infographic:I.normalize({blocks:[
   {kind:'chart',id:'other',title:'Cost',series:1,chartOptions:{color:'#0000ff'}},
   {kind:'chart',id:'edit',title:'Actual and plan',series:0,chartSeries:[3,2],chartOptions:{
    overlays:[{id:'overlay-panel-line',kind:'line',x:20,y:40}],markers:[{index:0,text:'Start'}],gridColor:'#ffffff',
    textStyles:{xTitle:{fill:'#000000'}},pointColors:{'0:0':'#009999'}
   }},
   {kind:'metric',id:'calculation',title:'Balance',operation:'formula',formula:'SUM([Actual]) - SUM([Cost])'}
  ]})};
 const messages={},history=[{title:'Before the infographic'}],redo=[{title:'A later step'}];
 const scopeHooks={annotation:0,advisor:0,bridge:0,waterfall:0,quantity:0,ratio:0,linked:0,calculated:0,undo:0};
 const context=vm.createContext({
  InfographicStudio:I,MetricFormulas:require('../metric-formulas.js'),...require('../category-layout.js'),state:fixture,
  knownWorldBankReview:null,traceSession:null,explicitSortStateVersion:0, // Match unmounted UI and initial version state.
  linkedMetricScopeEpoch:0,mappedBrandLocalTransaction:false,
  invalidateComparisonAnnotation(){scopeHooks.annotation++},invalidateChartAdvisor(){scopeHooks.advisor++},
  ChartformVarianceBridgeUI:{invalidate(){scopeHooks.bridge++}},ChartformVarianceWaterfallUI:{invalidate(){scopeHooks.waterfall++}},
  ChartformQuantityPriceRefreshUI:{invalidate(){scopeHooks.quantity++}},ChartformSameUnitRatioRefreshUI:{invalidate(){scopeHooks.ratio++}},
  linkedMetricReview:{onScopeChange(){scopeHooks.linked++}},calculatedXlsxReview:{onScopeChange(){scopeHooks.calculated++}},
  ChartformLongDataPivotUI:{invalidateUndo(){scopeHooks.undo++}},
  undoStack:[...history],redoStack:[...redo],editingInfoChart:null,selectedInfoBlocks:new Set(),
  $:id=>messages[id]??={textContent:''},
  stopPlayback(){},render(){},persistStudioRecovery(){},localStorage:{setItem(){}},crypto:require('node:crypto').webcrypto,
  selectStudioSection(section){messages.section=section},
  hasFormulaDrafts:()=>false,hasWorkingDataDraft:()=>!!context.sheetDraft,
  clearSheetDraft(){context.sheetDraft=null},
  notice(text){messages.notice=text},sheetNotice(text){messages.sheet=text}
 });
 vm.runInContext([
  read('function invalidateLinkedMetricScope(){','let state=freshStudioProject()'),
  read('function parseSeriesValue(', 'const summaryColumns='),
  read('function sheetData(', "let baseRows="),
  'const sheetAddress=(row,column)=>String.fromCharCode(65+column)+(row+1);',
  read('function infoChartPanel(', 'function openInfoWordContext(')
 ].join('\n'),context);
 const plain=value=>JSON.parse(JSON.stringify(value));
 const run=code=>vm.runInContext(code,context);
 const scoped=()=>{const epoch=context.linkedMetricScopeEpoch;assert.ok(epoch>0);assert.ok(Object.values(scopeHooks).every(v=>v===epoch),'every real scope invalidation hook follows applyState epoch');return epoch};
 const open=()=>{const prior=context.linkedMetricScopeEpoch;const result=run("editInfoChart('edit')");assert.equal(scoped(),prior+1,'opening an infographic panel invalidates linked scope');return result};
 open();
 assert.deepEqual(plain(context.state.headers),['Quarter','Plan','Actual']);
 assert.equal(run('undo()'),false,'embedded undo cannot leave the panel editor');
 context.state={...context.state,title:'Revised panel',type:'line',color:'#aabbcc',xTitle:'Quarterly results'};
 context.sheetDraft=[['Quarter','Plan','Actual'],['Q1','28','25'],['Q2','32',''],['Q3','','35']];
 const recovered=plain({state:context.state,editingInfoChart:context.editingInfoChart,sheetDraft:context.sheetDraft});
 Object.assign(context,recovered);
 const beforeFinish=context.linkedMetricScopeEpoch;
 assert.equal(run('finishInfoChartEdit()'),true);
 assert.equal(scoped(),beforeFinish+1,'committing panel invalidates linked scope');
 assert.equal(context.editingInfoChart,null);
 assert.equal(context.sheetDraft,null);
 assert.deepEqual(plain(context.state.rows),[['Q1',8,25,28],['Q2',9,null,32],['Q3',11,35,null]]);
 assert.deepEqual(plain(context.state.headers),fixture.headers);
 assert.deepEqual([...context.selectedInfoBlocks],['edit']);
 assert.equal(messages.section,'infographicPanel');
 const [other,panel,metric]=context.state.infographic.blocks;
 assert.deepEqual(plain(other),fixture.infographic.blocks[0]);
 assert.deepEqual(plain(metric),fixture.infographic.blocks[2]);
 assert.deepEqual(plain(context.state.pointColors),fixture.pointColors);
 assert.deepEqual(plain(panel.chartSeries),[3,2]);
 assert.equal(panel.title,'Revised panel');
 assert.equal(panel.chartType,'line');
 assert.equal(panel.chartOptions.color,'#aabbcc');
 assert.equal(panel.chartOptions.xTitle,'Quarterly results');
 for(const key of ['overlays','markers','gridColor','textStyles','pointColors']){
  assert.deepEqual(plain(panel.chartOptions[key]),fixture.infographic.blocks[1].chartOptions[key]);
 }
 assert.equal(context.undoStack.length,2);
 const beforeUndo=context.linkedMetricScopeEpoch;assert.equal(run('undo()'),true);assert.equal(scoped(),beforeUndo+1,'undo invalidates linked scope');
 assert.deepEqual(plain(context.state),fixture);
 const beforeRedo=context.linkedMetricScopeEpoch;assert.equal(run('redo()'),true);assert.equal(scoped(),beforeRedo+1,'redo invalidates linked scope');
 assert.equal(context.state.infographic.blocks[1].title,'Revised panel');
 run('undo()');

 open();
 const draft=context.state;
 context.sheetDraft=[['Quarter','Plan','Actual'],['Q1','28','invalid'],['Q2','32',''],['Q3','','35']];
 const beforeRefusal=context.linkedMetricScopeEpoch;assert.equal(run('finishInfoChartEdit()'),false);assert.equal(scoped(),beforeRefusal,'refused edit preserves linked scope');
 assert.equal(context.state,draft);
 assert.ok(context.sheetDraft);
 assert.match(messages.infoSaveChartStatus.textContent,/C2.*numbers or blank/);
 context.sheetDraft=[['Quarter','Plan','Actual'],['Q1','28','25'],['Q3','','35']];
 assert.equal(run('finishInfoChartEdit()'),false);
 assert.equal(context.state,draft);
 assert.match(messages.infoSaveChartStatus.textContent,/categories or the size/);
 assert.equal(run('finishInfoChartEdit(true)'),true);
 assert.equal(context.sheetDraft,null);
 assert.deepEqual(plain(context.state),fixture);
 assert.deepEqual(plain(context.undoStack),history);
 assert.equal(context.redoStack.length,1);

 open();
 context.sheetDraft=[['Quarter','Plan','Actual] gross'],['Q1','27','24'],['Q2','31',''],['Q3','34','33']];
 assert.equal(run('finishInfoChartEdit()'),true);
 assert.equal(context.state.headers[2],'Actual] gross');
 assert.equal(context.state.infographic.blocks[2].formula,'SUM([Actual]] gross]) - SUM([Cost])');
 assert.equal(I.metric(context.state,context.state.infographic.blocks[2]),38);
 run('undo()');

 open();
 context.sheetDraft=[['Quarter','Plan','Actual'],['Q1','21','24'],['Q2','31',''],['Q3','34','33']];
 run("$('applySheet').onclick()");
 assert.equal(context.sheetDraft,null);
 assert.equal(context.state.rows[0][1],21);
 assert.equal(context.editingInfoChart.project.rows[0][3],27);
 assert.equal(run('finishInfoChartEdit()'),true);
 assert.equal(context.state.rows[0][3],21);
 assert.equal(run('undo()'),true);

 open();
 context.state={...context.state,type:'pie'};
 const oldColors=context.state.rows.map((_,i)=>context.chartPointColor(context.state,i,0));
 run('update(chartCategoryMove(state, 0, 3))');
 assert.equal(run('finishInfoChartEdit()'),true);
 assert.deepEqual(plain(context.state.rows),fixture.rows);
 assert.deepEqual(plain(context.state.infographic.blocks[0]),fixture.infographic.blocks[0]);
 assert.deepEqual(plain(context.state.infographic.blocks[1].chartOptions.categoryOrder),[1,2,0]);
 let exportedPanel;
 I.render(context.state,panel=>{
  if(panel.type==='pie')exportedPanel=panel;
  return '<svg width="820" height="480" viewBox="0 0 820 480"></svg>';
 });
 assert.deepEqual(plain(exportedPanel.rows.map(row=>row[0])),['Q2','Q3','Q1']);
 assert.deepEqual(plain(exportedPanel.rows.map((_,i)=>context.chartPointColor(exportedPanel,i,0))),[oldColors[1],oldColors[2],oldColors[0]]);
 open();
 assert.deepEqual(plain(context.state.rows.map(row=>row[0])),['Q2','Q3','Q1']);
 assert.equal(run('finishInfoChartEdit(true)'),true);
 assert.equal(run('undo()'),true);
 assert.deepEqual(plain(context.state),fixture);

 open();
 context.state={...context.state,type:'box'};
 run('update(chartSeriesMove(state, 0, 1))');
 assert.equal(run('finishInfoChartEdit()'),true);
 assert.deepEqual(plain(context.state.rows),fixture.rows);
 assert.deepEqual(plain(context.state.headers),fixture.headers);
 assert.deepEqual(plain(context.state.infographic.blocks[1].chartSeries),[2,3]);
 open();
 assert.deepEqual(plain(context.state.headers),['Quarter','Actual','Plan']);
 assert.equal(context.state.pointColors['0:1'],'#009999');
 assert.equal(run('finishInfoChartEdit(true)'),true);
 assert.equal(run('undo()'),true);

 open();
 const before=plain(context.editingInfoChart.history);
 assert.equal(run('finishInfoChartEdit()'),true);
 assert.deepEqual(plain(context.state),fixture);
 assert.deepEqual(plain(context.undoStack),before);
}

console.log('Embedded chart save checks passed: linked drafts, style and formula preservation, recovery, validation, undo and discard.');

// Trace colours back to the original series after a panel reorders its categories.

{
 const project={...initial,infographic:{format:'portrait',blocks:[
  {kind:'shape',id:'shape',x:30,y:40,width:120,height:70},
  {kind:'chart',id:'panel',x:200,y:30,width:350,height:180,chartSeries:[2],
   chartOptions:{categoryOrder:[2,0,1,3]}},
 ]},pointColors:{'2:1':'#048abc'}};
 const {chartCategoryOrder,chartPanelData}=require('../category-layout.js');
 const app=require('node:fs').readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
 const readColor=vm.runInNewContext(app.slice(app.indexOf('function infoMarkColor('),app.indexOf('function openInfoContext('))+'; infoMarkColor',
  {chartCategoryOrder,chartPanelData,InfographicStudio:I,colorHex:value=>/^#[0-9a-f]{6}$/i.test(value)});
 const point=readColor(project,project.infographic.blocks[1],{dataset:{chartRow:'2',chartSeries:'0'},getAttribute:()=> '#048abc'});
 assert.equal(point.key,'0:0');
 assert.equal(point.colors['0:0'],'#048abc');

 const listeners={},attributes={},changes=[],selection=new Set(['shape']);
 let captured,placing=false;
 const root={getScreenCTM:()=>({inverse:()=>({})}),querySelector:()=>null};
 const group={dataset:{infoId:'shape'},setAttribute:(key,value)=>attributes[key]=value,removeAttribute:key=>delete attributes[key]};
 const target=selector=>({closest:key=>key==='[data-info-id]'?group:key===selector?{}:null});
 const container={
  addEventListener:(name,callback)=>listeners[name]=callback,
  querySelector:selector=>selector===':scope > svg'?root:group,
  setPointerCapture:id=>captured=id,
  hasPointerCapture:id=>captured===id,
  releasePointerCapture:()=>captured=null
 };
 const dispatch=(name,node,x=0,y=0,extra={})=>listeners[name]({
  target:node,clientX:x,clientY:y,pointerId:1,button:0,
  preventDefault(){},stopImmediatePropagation(){},...extra
 });
 global.DOMPoint=class{constructor(x,y){Object.assign(this,{x,y});}matrixTransform(){return this;}};
 try{
  I.bindEditor(container,{project:()=>project,isPlacingOverlay:()=>placing,selection:()=>selection,
   select:(id,multiple)=>multiple&&selection.has(id)?selection.delete(id):selection.add(id),
   change:(id,value)=>changes.push({id,value})});
  const body=target();
  dispatch('pointerdown',body);
  dispatch('pointermove',body,1);
  assert.equal(captured,undefined);
  dispatch('pointermove',body,31,8,{shiftKey:true});
  assert.equal(attributes.transform,'translate(31 8)');
  dispatch('pointercancel',body);
  assert.equal(attributes.transform,undefined);
  assert.equal(changes.length,0);
  dispatch('pointerdown',body);
  dispatch('pointermove',body,31,8,{shiftKey:true});
  dispatch('pointerup',body);
  assert.deepEqual(changes,[{id:'shape',value:{x:61,y:48}}]);
  placing=true;
  dispatch('pointerdown',body);
  dispatch('pointermove',body,31,8);
  dispatch('pointerup',body);
  assert.equal(changes.length,1);
  placing=false;
  dispatch('pointerdown',body,0,0,{shiftKey:true});
  dispatch('pointermove',body,31,8);
  assert.equal(selection.size,0);
  assert.equal(changes.length,1);
 }finally{delete global.DOMPoint;}
}

// Signed rankings keep bar length independent of the second measure.
{
 const project={...initial,rows:[['North',8,2],['South',-4,7]],infographic:I.normalize({format:'portrait',blocks:[{id:'rank',kind:'chart',chartType:'horizontal',chartSeries:[1,2],x:20,y:40,width:740,height:400,chartOptions:{divergingProfile:true,profileCurrency:true}}]})};
 const render=()=>I.render(project,()=>assert.fail('Expected native ranking'));
 const before=render();
 for(const label of ['North','South','8 ▲','4 ▼','$7 BN'])assert.ok(before.includes(label),label);
 project.rows[1][1]=5;
 assert.ok(render().includes('5 ▲'));
}

// The independent valuation is a label. It never controls the direction of the bar.
{
 const project={...initial,rows:[['A',-2,7],['B',5,1]],infographic:{format:'portrait',blocks:[{id:'rank',kind:'chart',chartType:'horizontal',chartSeries:[1,2],x:40,y:70,width:740,height:80,chartOptions:{divergingProfile:true,profileLogos:true,profileCurrency:true}},
 {id:'logo',kind:'image',body:'reference',x:420,y:75,width:60,height:30}]}};
 const draw=()=>I.render(project,()=>assert.fail());
 assert.match(draw(),/fill="#ed2027"/);
 project.rows[0][2]=12;
 assert.match(draw(),/fill="#ed2027"/);
 project.rows[0][1]=2;
 assert.doesNotMatch(draw(),/fill="#ed2027"/);
 assert.equal(project.infographic.blocks[1].x,420);
 project.infographic.blocks[0].chartOptions.pointColors={'0:0':'#782dea'};
 assert.match(draw(),/#782dea/);
}

// A summary donut and a detail bar chart share a table, but no categories.
{
 const project={...initial,headers:['Source','Overall','Detail'],rows:[['Thermal',70,null],['Renewable',30,null],['Solar',null,20],['Wind',null,10]],
  infographic:{format:'portrait',blocks:[
   {id:'mix',kind:'chart',chartType:'donut',series:1},
   {id:'detail',kind:'chart',chartType:'horizontal',series:2,chartOptions:{pointColors:{'2:0':'#ff5522'}}}
  ]}};
 const panels=[];
 const markup=I.render(project,mini=>{panels.push(mini);return '<svg><rect data-chart-row="0"/></svg>'});
 assert.deepEqual(panels.map(p=>p.rows.map(r=>r[0])),[['Thermal','Renewable'],['Solar','Wind']]);
 assert.equal(panels[1].pointColors['0:0'],'#ff5522');
 assert.match(markup,/data-chart-row="2"/);
 assert.equal(project.rows.length,4);
}

// A wide ring can reserve a readable numeric key instead of printing long
// labels over small slices. Its source table must not be reordered.
{
 const data={...initial,aiComposition:true,rows:[['One',90],['Two',10]],headers:['Category','Share'],infographic:{format:'portrait',blocks:[
 {kind:'chart',chartType:'donut',series:1,id:'parts',width:740,height:330,chartOptions:{dataLabels:true,dataLabelContent:'categoryShare',legendPosition:'right'}}
 ]}};
 const out=I.render(data,mini=>{assert.equal(mini.dataLabels,false);return '<svg width="820" height="480" viewBox="0 0 820 480"></svg>'});
 assert.match(out,/90%/);
 assert.match(out,/10%/);
 assert.match(out,/256 116 308 308/);
 assert.equal(data.infographic.blocks[0].chartOptions.dataLabels,true);
}

// Live text fields use the same spreadsheet coordinates in Studio and Present.
// Test zero baselines, alternate measures, uncertain years and escaped labels.
{
 const data={headers:['Date','Sales','Costs'],rows:[['Q1 ’24',8,0],['Q4 ’24',12,5],['Q1 ’25',16,10]],decimals:2};
 const before=JSON.stringify(data);
 assert.equal(I.hoverText('{{hoverLabel}} {{hoverSeries}} {{hoverValue}} {{hoverChange}} {{hoverYear}}',data),'Q1 ’25 Sales 16 ↑ 33.33% ↑ 100%');
 assert.equal(I.hoverText('{{hoverSeries}} {{hoverValue}} {{hoverChange}}',data,1,2),'Costs 5 —');
 assert.equal(I.hoverText('{{hoverLabel}} {{hoverValue}}',data,0,1,{label:'Bin',value:0}),'Bin 0');
 assert.equal(I.hoverText('{{hoverYear}}',data,0),'—');
 assert.equal(JSON.stringify(data),before);
 const doc={...initial,rows:[['<unsafe>',12,24]],infographic:{format:'landscape',blocks:[{id:'caption',kind:'text',body:'{{hoverLabel}} {{hoverValue}}',width:600,height:80,fontSize:20}]}};
 const rendered=I.render(doc,()=>'<svg/>');
 assert.match(rendered,/data-hover-template=/);
 assert.match(rendered,/&lt;unsafe&gt; 12/);
 assert.doesNotMatch(rendered,/<unsafe>/);
}
{
 const project={...initial,aiComposition:true,infographic:{format:'landscape',blocks:[{id:'headline',kind:'text',title:initial.title,body:'',width:720,height:46}]}};
 assert.match(I.render(project,()=>''),/>Revenue<\/text>/);
}

// A cached SmartArt drawing can mix transparency, gradients and picture fills.
// Round-trip through the same normalizer as a saved, reopened project.
{
 const ellipse={kind:'shape',shapeType:'ellipse',width:150,height:150,y:30,fill:'#ff9900',transparentBackground:false};
 const doc=I.normalize({format:'landscape',blocks:[
  {...ellipse,x:30,fillOpacity:.5},
  {...ellipse,x:110,gradient:{angle:45,stops:[{pos:0,color:'#01C3CC',opacity:1},{pos:1,color:'#7D2AE7',opacity:.75},{pos:1,color:'url(unsafe)'}]}},
  {kind:'image',imageClip:'circle',asset:'data:image/png;base64,AAAA',x:30,y:130,width:150,height:150}
 ]});
 const svg=I.render({...initial,infographic:I.normalize(JSON.parse(JSON.stringify(doc)))},()=> '');
 assert.match(svg,/fill-opacity="0.5"/);
 assert.match(svg,/stop-color="#7D2AE7" stop-opacity="0.75"/);
 assert.match(svg,/clipPath/);
 assert.doesNotMatch(svg,/unsafe/);
}

// A PowerPoint group becomes editable children with their own rotation.
{
 const infographic=I.normalize({format:'landscape',blocks:['shape','text','image'].map((kind,i)=>({kind,body:'Revenue',x:50+200*i,y:80,width:100,height:50,rotation:-12}))});
 const svg=I.render({...initial,infographic},()=> '');
 for(const x of [100,300,500])assert.ok(svg.includes('rotate(-12 '+x+' 105)'));
}
{
 const clipAt=x=>I.render({...initial,infographic:{format:'landscape',blocks:[{id:'photo',kind:'image',asset:'data:image/png;base64,AAAA',imageClip:'circle',x,y:80,width:120,height:120}]}},()=> '').match(/clipPath id="([^"]+)"/)[1];
 assert.notEqual(clipAt(40),clipAt(45));
}

// Rapid scrubbing must cancel a previous animation. Reduced motion and
// Instant still update the text, without scheduling any visual effect.
{
 const src=require('fs').readFileSync('app.js','utf8');
 let reduced=false,cancelled=0;
 const calls=[],node={style:{},animate(frames,options){calls.push(options.duration);return {cancel(){cancelled++}}}};
 const ctx={window:{matchMedia:()=>({matches:reduced})}};
 vm.runInNewContext(src.slice(src.indexOf('const liveEffects='),src.indexOf('const liveTemplates=')),ctx);
 for(const liveEffect of ['rise','slide','fade','pulse','none'])ctx.animateLive(node,{liveEffect,liveSpeed:'120'});
 assert.deepEqual(calls,[120,120,120,120]);assert.equal(cancelled,4);
 reduced=true;ctx.animateLive(node,{});assert.equal(calls.length,4);
}
{
 const src=require('fs').readFileSync('app.js','utf8');
 const ctx={matchMedia:()=>({matches:false})};
 vm.runInNewContext(src.slice(src.indexOf('const entranceAnimations='),src.indexOf("$('trySlide').onclick")),ctx);
 const frames=[],node={animate(f,o){frames.push([f[0],o.duration]);return {cancel(){}}}};
 for(const slideEffect of ['push','zoom','fade','wipe','none'])ctx.slideEntrance(node,{slideEffect,slideSpeed:'700'},-1);
 assert.equal(frames.length,4);assert.equal(frames[0][0].transform,'translateX(-8%)');assert.equal(frames[3][1],700);
}
