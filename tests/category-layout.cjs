// Follow category identity through a reorder. A mark should keep its colour and source even when labels repeat.
const assert=require('node:assert/strict');const {chartCategoryMove:move,chartDetachBar:detach,chartMergeBar:merge}=require('../category-layout.js');
const p={headers:['Region','Current','Previous'],rows:[['North',10,20],['South',30,40],['West',50,60]],pointColors:{'1:0':'#123456'},detachedLegends:{},markers:[{index:1,note:'South note'}],dataBases:['100','200','300'],motionElements:{'bar:1:0':{effect:'fade'}},motionElementOrder:['bar:1:0','bar:0:0'],legendNames:{'point:1:0':'Special'},legendPositions:{'point:1:0':{width:90}},hiddenLegends:['point:1:0'],queryAudit:{groups:[['North',2],['South',2],['West',2]]}};
const a=move(p,1,0);assert.deepEqual(a.rows.map(r=>r[0]),['South','North','West']);assert.equal(a.pointColors['0:0'],'#123456');assert.equal(a.markers[0].index,0);assert.equal(a.motionElementOrder[0],'bar:0:0');assert.equal(a.legendNames['point:0:0'],'Special');assert.deepEqual(a.dataBases,['200','100','300']);assert.deepEqual(a.queryAudit.groups[0],['South',2]);
const b=detach(p,1,0,3,'#abcdef');assert.equal(b.rows[1][1],null);assert.deepEqual(b.rows[3],['South · Current',30,null]);assert.equal(b.pointColors['3:0'],'#abcdef');assert.ok(b.detachedLegends['3:0']);assert.equal(b.legendPositions['point:3:0'].width,90);assert.equal(b.motionElements['bar:3:0'].effect,'fade');assert.equal(b.queryAudit,null);
for(let j=1;j<3;j++)assert.equal(b.rows.reduce((s,r)=>s+(r[j]||0),0),p.rows.reduce((s,r)=>s+r[j],0));
const restored=merge({...p,...b},3,0,1);assert.deepEqual(restored.rows,p.rows);assert.equal(Object.keys(restored.detachedLegends).length,0);assert.equal(restored.pointColors['1:0'],'#123456');
assert.equal(merge(p,0,0,1),null);
assert.deepEqual(p.rows[1],['South',30,40]);assert.equal(move(p,1,2),null);
console.log('Category layout checks passed: group ordering, metadata, independent bars, series-total conservation and no source mutation.');
// Track provenance through distribution changes.
const {chartSeriesMove}=require('../category-layout.js');
const cited={...p,color:'#112233',seriesColors:['#112233','#445566'],sourceLinks:[{title:'Source',url:'https://example.com'}],sourceRows:[['north'],['south'],['west']],sourceRetrievedAt:'2026-12-01',webDataEdited:false};
const swapped=chartSeriesMove(cited,0,1);
assert.deepEqual(swapped.headers,['Region','Previous','Current']);
assert.deepEqual(swapped.rows[1],['South',40,30]);
assert.equal(swapped.pointColors['1:1'],'#123456');
assert.equal(swapped.legendNames['point:1:1'],'Special');
assert.equal(swapped.motionElements['bar:1:1'].effect,'fade');
assert.equal(swapped.color,'#445566');assert.equal(swapped.seriesColors[1],'#112233');
assert.deepEqual(swapped.sourceRows,cited.sourceRows);
assert.deepEqual(chartSeriesMove({...cited,...swapped},1,0).rows,p.rows);
assert.equal(chartSeriesMove(cited,0,0),null);assert.equal(chartSeriesMove(cited,-1,1),null);
assert.deepEqual(move(cited,1,0).sourceRows,[['south'],['north'],['west']]);
assert.deepEqual(cited.rows,p.rows);
console.log('Distribution ordering and source provenance checks passed');
// Check custom colours when incoming category names are ambiguous.

assert.equal(move({...p,comparisonFrom:1,comparisonTo:2},1,0).comparisonFrom,0);
assert.equal(move({...p,comparisonFrom:1,comparisonTo:2},1,0).comparisonTo,2);

const {chartPointColor:pointColor,chartSeriesColor:seriesColor,chartSheetColorChanges}=require('../category-layout.js');
const repeated={color:'#849cff',headers:['Category','Actual','Plan'],rows:[['Same',14,5],['Same',23,9],['Other',16,null]],pointColors:{'1:0':'#d3ee22','2:1':'#987654'}};
for(const type of ['pie','donut','treemap','funnel','radar','radarFilled','bar','line','waterfall','heatmap','candlestick']){
 const original={...repeated,type};
 const reordered={...original,...move(original,0,3)};
 assert.deepEqual(reordered.rows.map(row=>row[1]),[23,16,14]);
 for(const [target,source] of [1,2,0].entries()){
  assert.equal(pointColor(reordered,target,0),pointColor(original,source,0),type);
  assert.equal(pointColor(reordered,target,1),pointColor(original,source,1),type);
 }
 assert.equal(reordered.pointColors['0:0'],'#d3ee22');
 assert.equal(Object.keys(reordered.pointColors).length,2);
}
const pie={...repeated,type:'pie'};
const reordered={...pie,...move(pie,0,3)};
const inserted=[['New category',15,null],...reordered.rows];
const expanded={...reordered,rows:inserted,...chartSheetColorChanges(reordered,inserted,reordered.headers)};
assert.deepEqual(expanded.rows.slice(1).map((_,i)=>pointColor(expanded,i+1,0)),reordered.rows.map((_,i)=>pointColor(reordered,i,0)));
assert.equal(expanded.pointColors['1:0'],'#d3ee22');
assert.equal(pointColor(expanded,0,0),'#9956bc');
for(const type of ['box','candlestick','ohlc','line','bar']){
 const original={...repeated,type};
 const reordered={...original,...chartSeriesMove(original,1,0)};
 assert.equal(seriesColor(reordered,0),seriesColor(original,1),type);
 assert.equal(seriesColor(reordered,1),seriesColor(original,0),type);
 assert.equal(pointColor(reordered,1,1),'#d3ee22');
}
console.log('Reordered marks retain palette slots and custom colors through duplicate categories, inserted rows and series moves.');

const {chartTablePermutation,chartPermutationColors,chartPermutationPanel,chartPanelData}=require('../category-layout.js');
const table={...pie,headers:['Category','Actual','Actual'],categoryColorSlots:[0,2,1]};
const order=[2,0,1];
const sortedRows=order.map(index=>[table.rows[index][0],table.rows[index][2],table.rows[index][1]]);
const permutation=chartTablePermutation(table,sortedRows,table.headers);
assert.deepEqual(permutation.columnOrder,[1,0]);
assert.deepEqual(permutation.rowOrder,order);
const styles=chartPermutationColors(table,permutation,{color:table.color});
const sorted={...table,rows:sortedRows,...styles};
for(const [target,source] of order.entries()){
 for(const [column,old] of [1,0].entries()){
  assert.equal(pointColor(sorted,target,column),pointColor(table,source,old));
 }
}
assert.equal(chartTablePermutation(table,sortedRows.map((row,i)=>i===1?[row[0],-1,row[2]]:row),table.headers),null);
const panel={kind:'chart',chartType:'pie',chartSeries:[1],chartOptions:{categoryOrder:[1,0,2],pointColors:{'0:0':'#a1b2c3'}}};
const remapped=chartPermutationPanel(table,panel,panel,permutation);
assert.deepEqual(remapped.chartSeries,[2]);
assert.deepEqual(remapped.chartOptions.categoryOrder,[2,1,0]);
const oldPanel={type:'pie',...chartPanelData(table,panel,panel.chartSeries)};
const newPanel={type:'pie',...chartPanelData(sorted,remapped,remapped.chartSeries)};
assert.deepEqual(oldPanel.rows,newPanel.rows);
assert.deepEqual(oldPanel.rows.map((_,i)=>pointColor(oldPanel,i,0)),newPanel.rows.map((_,i)=>pointColor(newPanel,i,0)));
const ties={...table,headers:['Category','Actual','Actual','Anchor'],rows:[['Same',1,2,10],['Same',2,1,20],['Other',3,3,30]]};
const tiedRows=[['Same',1,2,20],['Other',3,3,30],['Same',2,1,10]];
const tiedPermutation=chartTablePermutation(ties,tiedRows,ties.headers);
assert.deepEqual(tiedPermutation.columnOrder,[1,0,2]);
assert.deepEqual(tiedPermutation.rowOrder,[1,2,0]);

// Conditional colours are derived, so editing data and clearing a rule leave
// the original manual colours intact, even in reordered infographic panels.
{
 const {colourSnapshot}=require('../category-layout.js');
 const red='#dc3232',green='#18a777';
 const source={rows:[['A',-2,2],['B',0,null],['C',3,0]],pointColors:{'0:0':'#999999'},colourRules:[
  {column:1,op:'lt',a:0,color:red},{column:0,op:'between',a:-3,b:2,color:green}
 ]};
 assert.deepEqual(colourSnapshot(source).pointColors,{'0:0':red,'0:1':green,'1:0':green,'2:1':green});
 assert.equal(colourSnapshot({...source,keepInk:true}).pointColors['0:0'],'#999999');
 assert.equal(colourSnapshot(source,[2,1]).pointColors['0:0'],green);
 source.rows[0][1]=1;
 assert.equal(colourSnapshot(source).pointColors['0:0'],green);
 assert.deepEqual(source.pointColors,{'0:0':'#999999'});
}

// The reorder used by the actual box-plot drag and keyboard controls must
// preserve data-bound options, summary mark identity and the analysis audit.
{
 const input={type:'box',color:'#112233',headers:['Region','Actual','Plan'],
  rows:[['North',-2,null],['South',0,9],['West',16,5]],
  pointColors:{'-1:0':'#aa0000','-1:1':'#00aa00','1:0':'#123456'},
  colourRules:[{column:1,op:'lt',a:0,color:'#ff0000'},{column:2,op:'gte',a:0,color:'#00ff00'},{column:0,op:'eq',a:0,color:'#000000'}],
  labelColumn:2,queryAudit:{columns:['Region','Actual','Plan'],groups:[['North',3,0],['South',2,7],['West',1,4]],sources:['actual.csv','plan.csv'],inputRows:17},sourceNote:'Verified input'};
 const before=JSON.stringify(input);
 const change=chartSeriesMove(input,0,1),moved={...input,...change};
 assert.deepEqual(moved.headers,['Region','Plan','Actual']);
 assert.deepEqual(moved.rows,[['North',null,-2],['South',9,0],['West',5,16]]);
 assert.equal(moved.pointColors['-1:0'],'#00aa00');assert.equal(moved.pointColors['-1:1'],'#aa0000');
 assert.equal(moved.pointColors['1:1'],'#123456');assert.equal(moved.labelColumn,1);
 assert.deepEqual(moved.colourRules.map(r=>r.column),[2,1,0]);
 assert.deepEqual(moved.queryAudit.columns,moved.headers);
 assert.deepEqual(moved.queryAudit.groups,[['North',0,3],['South',7,2],['West',4,1]]);
 assert.equal(moved.queryAudit.inputRows,17);
 assert.deepEqual(moved.queryAudit.sources,input.queryAudit.sources);
 const restored={...moved,...chartSeriesMove(moved,1,0)};
 for(const key of ['headers','rows','labelColumn','colourRules','pointColors','queryAudit'])assert.deepEqual(restored[key],input[key]);
 const permutation=chartTablePermutation(input,[moved.rows[1],moved.rows[2],moved.rows[0]],moved.headers);
 const combined=chartPermutationColors(input,permutation,{});
 assert.deepEqual(combined.queryAudit.groups,[['South',7,2],['West',4,1],['North',0,3]]);
 assert.equal(combined.labelColumn,1);assert.deepEqual(combined.colourRules.map(r=>r.column),[2,1,0]);
 const explicit={colourRules:[{column:0,op:'eq',a:1,color:'#abcdef'}],labelColumn:0};
 const explicitChanges=chartPermutationColors(input,permutation,explicit);
 assert.ok(!Object.hasOwn(explicitChanges,'colourRules')&&!Object.hasOwn(explicitChanges,'labelColumn'));
 assert.equal(chartSeriesMove({...input,queryAudit:{...input.queryAudit,groups:[['Not North',3,0],['South',2,7],['West',1,4]]}},0,1).queryAudit,null);
 assert.equal(chartSheetColorChanges(input,[...input.rows,['East',1,2]],input.headers).pointColors['-1:0'],'#aa0000');
 const block={kind:'chart',chartType:'box',chartSeries:[2,1]};
 const panelData=chartPanelData(input,block,[2,1]);
 assert.equal(panelData.pointColors['-1:0'],'#00aa00');assert.equal(panelData.pointColors['-1:1'],'#aa0000');
 assert.equal(JSON.stringify(input),before);
}
console.log('Series binding, box-summary styling and validated audit counts follow reorders.');
