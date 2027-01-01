const assert=require('node:assert/strict');
const Refresh=require('../source-refresh.js');
const meta={Revenue:{unit:'₹ crore',period:'FY26'},Margin:{unit:'%',period:'FY26'}};
const project={headers:['Region','Sales','Margin'],rows:[['North',100,10],['West',40,null],['South',0,-5]],
 title:'Regional results',subtitle:'FY26 · ₹ crore and %',color:'#123456',background:'#000000',type:'combo',comboSecondaryAxis:true,secondaryTitle:'Margin (%)',
 seriesColors:{1:'#654321'},pointColors:{'0:0':'#abcdef','1:1':'#fedcba'},colourRules:[{column:2,op:'lt',value:0,color:'#ff0000'}],
 categoryColorSlots:[4,2,7],categoryOrder:[2,0,1],markers:[{index:0,label:'North'}],legendNames:{'category:0':'Northern region'},
 overlays:[{text:'Annotation'}],motionElements:{'bar:0:0':{duration:2}},motionElementOrder:['bar:0:0'],dataBases:[10,5,0],
 sourceLinks:[{title:'Previous source',url:'https://example.invalid/old'}],sourceRows:[['old'],['old'],['old']],sourceRetrievedAt:'2026-12-01',webDataEdited:false,sourceNote:'Published data',queryAudit:{columns:['Region','Sales','Margin'],groups:[['North',10,10],['West',5,0],['South',1,1]],recipe:{operation:'sum'}}};
const source={headers:['Margin','Region ID','Revenue','Ignore'],rows:[[0,'East',-25,'ignored'],[-5,'South',0,'ignored'],[null,'North',120,'ignored']],columnMeta:meta};
const binding={chartKey:'Region',sourceKey:'Region ID',metrics:[{chart:'Sales',source:'Revenue',unit:'₹ crore',period:'FY26'},{chart:'Margin',source:'Margin',unit:'%',period:'FY26'}]};
const copy=JSON.stringify(project),sourceCopy=JSON.stringify(source);
assert.throws(()=>Refresh.preview(project,source,binding),/does not contain/);
assert.throws(()=>Refresh.preview(project,source,{...binding,missing:'retain'}),/new key/);
const plan=Refresh.preview(project,source,{...binding,missing:'blank',added:'append'});
assert.deepEqual(plan.changes.rows,[['North',120,null],['West',null,null],['South',0,-5],['East',-25,0]]);
assert.deepEqual(plan.summary,{matched:2,changedCells:3,absent:1,appended:1,ignored:0});
assert.deepEqual(plan.diff.map(x=>[x.key,x.status]),[['North','updated'],['West','missing-blank'],['East','appended']]);
assert.deepEqual(plan.diff[0].cells,[{metric:'Sales',before:100,after:120},{metric:'Margin',before:10,after:null}]);
assert.deepEqual(plan.changes.categoryColorSlots,[4,2,7,0]);
assert.deepEqual(plan.changes.dataBases,[null,null,0,null]);
assert.equal(plan.changes.queryAudit,null);
assert.deepEqual(plan.changes.sourceRows,[]);
assert.equal(plan.changes.webDataEdited,true);
assert.equal(plan.changes.sourceRetrievedAt,project.sourceRetrievedAt);
assert.ok(plan.warnings.some(w=>/historical|references/.test(w)));
const next={...project,...Refresh.apply(project,plan)};
for(const k of ['title','subtitle','color','background','comboSecondaryAxis','secondaryTitle','seriesColors','pointColors','colourRules','categoryOrder','markers','legendNames','motionElements','motionElementOrder','overlays','headers'])assert.deepEqual(next[k],project[k],k);
assert.equal(JSON.stringify(project),copy);
assert.equal(JSON.stringify(source),sourceCopy);
assert.ok(Object.isFrozen(plan.changes.rows[0]));
assert.throws(()=>Refresh.apply({...project,title:'Edited while preview open'},plan),/invalid or the chart changed/);
assert.throws(()=>Refresh.apply(project,JSON.parse(JSON.stringify(plan))),/invalid/);
const patch=Refresh.apply(project,plan);patch.rows[0][1]=999;
assert.equal(Refresh.apply(project,plan).rows[0][1],120);
const retain=Refresh.preview(project,source,{...binding,missing:'retain',added:'ignore',metrics:[binding.metrics[0]]});
assert.deepEqual(retain.changes.rows,[['North',120,10],['West',40,null],['South',0,-5]]);
assert.ok(retain.warnings.some(w=>/Only selected/.test(w)));
const same={headers:source.headers,rows:project.rows.map(row=>[row[2],row[0],row[1],null]).reverse(),columnMeta:meta};
const noOp=Refresh.preview(project,same,binding);
assert.equal(noOp.changed,false);
assert.deepEqual(Refresh.apply(project,noOp),{});
assert.equal(noOp.summary.matched,3);
const malformed=(rows,headers=source.headers,columnMeta=meta)=>Refresh.preview(project,{headers,rows,columnMeta},{...binding,missing:'retain',added:'append'});
assert.throws(()=>malformed([...source.rows,source.rows[0]]),/duplicate key/);
assert.throws(()=>malformed([...source.rows,[1,' NORTH ',2,null]]),/ambiguous keys/i);
assert.throws(()=>malformed([[1,' north ',2,null]]),/ambiguous key across/i);
assert.throws(()=>malformed([[1,'',2,null]]),/blank or non-text/);
assert.throws(()=>malformed([[1,12,2,null]]),/blank or non-text/);
assert.throws(()=>malformed([[1,'North','120',null]]),/finite number/);
assert.throws(()=>malformed([[1,'North',undefined,null]]),/finite number/);
assert.throws(()=>malformed([[1,'North',Infinity,null]]),/finite number/);
assert.throws(()=>malformed([[1,'North',120]]),/inconsistent/);
assert.throws(()=>malformed(source.rows,['Margin','Region ID','Revenue','Revenue']),/missing or ambiguous/);
assert.throws(()=>malformed(source.rows,source.headers,{...meta,Revenue:{unit:'₹ lakh',period:'FY26'}}),/unit differs/);
assert.throws(()=>malformed(source.rows,source.headers,{...meta,Revenue:{unit:'₹ crore',period:'FY27'}}),/period differs/);
assert.throws(()=>malformed(source.rows,source.headers,{}),/unconfirmed/);
assert.throws(()=>Refresh.preview({...project,rows:[...project.rows,['North',0,1]]},source,binding),/duplicate key/);
assert.throws(()=>Refresh.preview(project,source,{...binding,metrics:[binding.metrics[0],binding.metrics[0]]}),/one-to-one/);
assert.throws(()=>Refresh.preview(project,source,{...binding,chartKey:'Sales'}),/category column/);
const full={...project,rows:Array.from({length:500},(_,i)=>['Key '+i,i,null])};
assert.throws(()=>Refresh.preview(full,source,{...binding,missing:'retain',added:'append'}),/500-row limit/);
console.log('Stable-key refresh previews, metadata validation, style preservation and safe apply passed.');
// Actual Studio update/undo and SVG renderer, using an isolated state. No
// newly registered UI exists yet; exercise the exact integration transaction.
const vm=require('node:vm'),{readFileSync}=require('node:fs'),{join}=require('node:path');
const read=name=>readFileSync(join(__dirname,'..',name),'utf8'),app=read('app.js');
const section=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return app.slice(i,j)};
const InfographicStudio=require('../infographics.js');
const context=vm.createContext({InfographicStudio,URL,document:{createElement:()=>({getContext:()=>({measureText:t=>({width:t.length*7})})})},notice(){},undoStack:[],redoStack:[]});
vm.runInContext([
 read('statistics.js'),read('category-layout.js'),read('motion-build.js'),
 section('const chartNumberFormats=', 'function stored('),
 section('const axislessTypes=', 'function notice('),
 section('function motionKey(', 'function drawMotionCurve('),
 section('const shapeGroups=', 'function openNoteContext('),
 section('function chartHeight(', 'const selectedChartObjects='),
 section('const categoryReorderTypes=', 'const indicators='),
 section('function unverifiedAIDataNotice(', 'function aiChartSourceChanges('),
 section('function safeChartSources(', 'function fillSourceLinks('),
 section('const overlayLimit=', 'function selectChartOverlay('),
 section('function waterfallBalances(', 'function chartValuesWithRunningBalance('),
 section('function sameTableEntries(', 'function redo(')
].join('\n'),context);
context.applyState=function(next){context.state=next};
const initial=vm.runInContext('initial',context);
context.state={...initial,...project,overlays:[],markers:[],colourRules:[],motionElements:{},motionElementOrder:[]};
const oldState=context.state,uiPlan=Refresh.preview(context.state,source,{...binding,missing:'blank',added:'append'});
context.update(Refresh.apply(context.state,uiPlan));
assert.equal(context.undoStack.length,1);
assert.deepEqual(context.state.rows,plan.changes.rows);
assert.deepEqual(context.state.pointColors,oldState.pointColors);
assert.deepEqual(context.state.categoryColorSlots,plan.changes.categoryColorSlots);
const markup=context.svg(-1,context.state,false,null,true);
assert.match(markup,/^<svg\b/);
for(const [,value] of markup.matchAll(/\b(?:d|points|x|y|cx|cy|r|width|height|transform|viewBox|data-plot)="([^"]*)"/g))assert.doesNotMatch(value,/NaN|Infinity|undefined/);
for(const term of ['North','West','South','East','Margin'])assert.ok(markup.includes(term),term);
assert.match(markup,/<title>North · Sales: 120<\/title>/);
assert.match(markup,/<title>East · Sales: -25<\/title>/);
assert.match(markup,/<title>East · Margin: 0<\/title>/);
assert.doesNotMatch(markup,/<title>West · Sales: 0<\/title>/);
assert.ok(context.undo());
assert.equal(context.state,oldState);
console.log('Actual Studio update/undo and combo SVG rendering passed.');

// Refresh an existing independent panel without mixing any host observation,
// other panel, or inherited host data into its local chart.
const local={id:'local',kind:'chart',chartType:'bar',title:'Local sales',series:0,localTable:{headers:['Region','Sales','Margin'],rows:project.rows},chartOptions:{pointColors:{'0:0':'#abc123'},categoryColorSlots:[4,2,7],categoryOrder:[2,0,1],dataBases:[0,10,5],markers:[{index:1,note:'North'}]}};
const sibling={id:'sibling',kind:'metric',title:'Shared metric',series:1};
const host={...project,headers:['Country','Population'],rows:[['A',999],['B',888]],infographic:{format:'landscape',blocks:[local,sibling]}};
const originalHost=JSON.stringify(host);
const panelPlan=Refresh.previewPanel(host,'local',source,{...binding,missing:'blank',added:'append'});
const patchPanel=Refresh.applyPanel(host,panelPlan);
assert.deepEqual(patchPanel.localTable.rows,plan.changes.rows);
assert.deepEqual(patchPanel.localTable.headers,local.localTable.headers);
assert.deepEqual(patchPanel.chartOptions.pointColors,local.chartOptions.pointColors);
assert.deepEqual(patchPanel.chartOptions.categoryColorSlots,[4,2,7,0]);
assert.deepEqual(patchPanel.chartOptions.categoryOrder,[2,0,1]);
assert.deepEqual(patchPanel.chartOptions.dataBases,[0,null,null,null]);
assert.deepEqual(patchPanel.chartOptions.markers,local.chartOptions.markers);
assert.equal(JSON.stringify(host),originalHost);
assert.throws(()=>Refresh.applyPanel({...host,title:'Edited'},panelPlan),/invalid or the slide changed/);
assert.throws(()=>Refresh.previewPanel(host,'sibling',source,binding),/independent category/);
assert.throws(()=>Refresh.previewPanel({...host,infographic:{blocks:[{...local,locked:true}]}},'local',source,binding),/Unlock/);
assert.throws(()=>Refresh.previewPanel({...host,infographic:{blocks:[{...local,chartType:'scatter'}]}},'local',source,binding),/independent category/);
const independent={...host,infographic:{...host.infographic,blocks:[{...local,...patchPanel},sibling]}};
const saved=JSON.parse(JSON.stringify(independent));
saved.infographic=InfographicStudio.normalize(saved.infographic);
assert.deepEqual(saved.infographic.blocks[0].localTable.rows,patchPanel.localTable.rows);
assert.deepEqual(saved.rows,host.rows);
const independentMarkup=InfographicStudio.render({...initial,...saved},chart=>context.svg(-1,chart,false,null,true));
for(const term of ['North · Sales: 120','South · Sales: 0','East · Sales: -25'])assert.ok(independentMarkup.includes(term),term);
assert.doesNotMatch(independentMarkup,/West · Sales: 0/);
assert.match(independentMarkup,/data-info-local-table="true" data-info-id="local"/);
console.log('Independent panel refresh preserves host, local appearance, row order, values, provenance and roundtrip SVG.');

// Detach exactly the mapped series, without changing shared chart geometry,
// local evidence, other panels, or the source table. The real SVG renderer
// must agree; a future renderer change that alters the slide fails closed.
const publication={title:'Synthetic source',url:'https://example.invalid/source'};
const sharedBlock={id:'shared-chart',kind:'chart',chartType:'combo',title:'Current margin',chartSeries:[1,2],series:0,x:32,y:32,width:430,height:250,chartOptions:{color:'#123456',seriesColors:{1:'#654321'},pointColors:{'0:0':'#abcdef'},categoryColorSlots:[4,2,7],comboSecondaryAxis:true}};
const detachHost={...initial,headers:['Region','Sales','Margin','Unrelated'],rows:[['North',100,10,999],['West',40,null,888],['South',0,-5,777]],source:'Published example',sourceLinks:[publication],sourceRows:Array.from({length:3},()=>[publication.url]),sourceRetrievedAt:'2026-12-01',sourceNote:'Synthetic published source',infographic:{format:'landscape',blocks:[sharedBlock,{id:'other-metric',kind:'metric',series:3,title:'Unrelated total',stat:'sum'}]}};
const renderDetach=model=>InfographicStudio.render(model,chart=>context.svg(-1,chart,false,null,true));
const beforeDetach=JSON.stringify(detachHost);
const detachPlan=Refresh.previewDetach(detachHost,'shared-chart',renderDetach);
const detached=Refresh.applyDetach(detachHost,detachPlan);
assert.deepEqual(detached.localTable.headers,['Region','Sales','Margin']);
assert.deepEqual(detached.localTable.rows,[['North',100,10],['West',40,null],['South',0,-5]]);
assert.deepEqual(detached.localTable.sourceLinks,[publication]);
assert.deepEqual(detached.localTable.sourceRows,[]);
assert.equal(detached.localTable.webDataEdited,true);
assert.deepEqual(detached.chartSeries,[1,2]);
assert.deepEqual(detached.chartOptions.pointColors,sharedBlock.chartOptions.pointColors);
assert.equal(JSON.stringify(detachHost),beforeDetach);
assert.throws(()=>Refresh.applyDetach({...detachHost,title:'Other'},detachPlan),/slide changed/);
assert.throws(()=>Refresh.previewDetach(detachHost,'shared-chart',()=>Math.random().toString()),/rendered appearance/);
const afterDetach={...detachHost,infographic:{...detachHost.infographic,blocks:[{...sharedBlock,...detached},detachHost.infographic.blocks[1]]}};
afterDetach.infographic=InfographicStudio.normalize(afterDetach.infographic);
assert.deepEqual(afterDetach.infographic.blocks[0].localTable.sourceLinks,[publication]);
assert.deepEqual(afterDetach.rows,detachHost.rows);
const allHost={...detachHost,headers:['Region','Sales','Margin'],rows:detachHost.rows.map(row=>row.slice(0,3)),infographic:{format:'landscape',blocks:[sharedBlock]}};
const allPlan=Refresh.previewDetach(allHost,'shared-chart',renderDetach);
assert.deepEqual(allPlan.blockChanges.localTable.sourceRows,allHost.sourceRows);
assert.equal(allPlan.blockChanges.localTable.webDataEdited,false);
assert.throws(()=>Refresh.previewDetach({...detachHost,motion:'build'},'shared-chart',renderDetach),/active build/);
const unrelatedRows={...detachHost,headers:['Region','Sales','Unrelated'],rows:[['A',10,null],['B',null,20]],infographic:{format:'landscape',blocks:[{...sharedBlock,chartType:'bar',chartSeries:[1],chartOptions:{}},{...sharedBlock,id:'second-chart',chartType:'bar',chartSeries:[2],chartOptions:{},x:480}]}};
assert.throws(()=>Refresh.previewDetach(unrelatedRows,'shared-chart',renderDetach),/rendered appearance/);
const later=Refresh.previewPanel({...afterDetach,infographic:{...afterDetach.infographic,blocks:[{...afterDetach.infographic.blocks[0],localTable:{...allPlan.blockChanges.localTable}},afterDetach.infographic.blocks[1]]}},'shared-chart',source,{...binding,missing:'blank',added:'append'});
assert.deepEqual(later.panelChanges.localTable.sourceLinks,[publication]);
assert.deepEqual(later.panelChanges.localTable.sourceRows,[]);
assert.equal(later.panelChanges.localTable.webDataEdited,true);
console.log('Shared panel detachment proves exact render equality, selected columns, local citations and safe failure for changed geometry.');
