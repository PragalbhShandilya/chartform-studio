const assert=require('node:assert/strict');const {chartCategoryMove:move,chartDetachBar:detach,chartMergeBar:merge}=require('../category-layout.js');
const p={headers:['Region','Current','Previous'],rows:[['North',10,20],['South',30,40],['West',50,60]],pointColors:{'1:0':'#123456'},detachedLegends:{},markers:[{index:1,note:'South note'}],dataBases:['100','200','300'],motionElements:{'bar:1:0':{effect:'fade'}},motionElementOrder:['bar:1:0','bar:0:0'],legendNames:{'point:1:0':'Special'},legendPositions:{'point:1:0':{width:90}},hiddenLegends:['point:1:0'],queryAudit:{groups:[['North',2],['South',2],['West',2]]}};
const a=move(p,1,0);assert.deepEqual(a.rows.map(r=>r[0]),['South','North','West']);assert.equal(a.pointColors['0:0'],'#123456');assert.equal(a.markers[0].index,0);assert.equal(a.motionElementOrder[0],'bar:0:0');assert.equal(a.legendNames['point:0:0'],'Special');assert.deepEqual(a.dataBases,['200','100','300']);assert.deepEqual(a.queryAudit.groups[0],['South',2]);
const b=detach(p,1,0,3,'#abcdef');assert.equal(b.rows[1][1],null);assert.deepEqual(b.rows[3],['South · Current',30,null]);assert.equal(b.pointColors['3:0'],'#abcdef');assert.ok(b.detachedLegends['3:0']);assert.equal(b.legendPositions['point:3:0'].width,90);assert.equal(b.motionElements['bar:3:0'].effect,'fade');assert.equal(b.queryAudit,null);
for(let j=1;j<3;j++)assert.equal(b.rows.reduce((s,r)=>s+(r[j]||0),0),p.rows.reduce((s,r)=>s+r[j],0));
const restored=merge({...p,...b},3,0,1);assert.deepEqual(restored.rows,p.rows);assert.equal(Object.keys(restored.detachedLegends).length,0);assert.equal(restored.pointColors['1:0'],'#123456');
assert.equal(merge(p,0,0,1),null);
assert.deepEqual(p.rows[1],['South',30,40]);assert.equal(move(p,1,2),null);
console.log('Category layout checks passed: group ordering, metadata, independent bars, series-total conservation and no source mutation.');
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
