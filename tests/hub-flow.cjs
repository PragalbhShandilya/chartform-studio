// Check how incoming and outgoing amounts share a scale and how edits affect the central flow diagram.
const assert=require('node:assert/strict');
const I=require('../infographics.js');

const block={id:'talent',kind:'flow',flowMode:'hub',flowHubLabel:'Amazon',flowNodeLabels:false,
 flowHiresColor:'#222e40',flowDeparturesColor:'#ff9900',transparentBackground:true,width:600,height:480};
const project={title:'Engineering talent flow',background:'#ffffff',headers:['Employer','Hires','Departures'],
 rows:[['Microsoft',180,449],['Meta',93,558],['Google',59,592],['Only hires',93,null],
  ['Only departures',null,88],['Neither',0,0],['<Unusable>',-15,Infinity],['<Test>',10,5]],
 infographic:{format:'portrait',blocks:[block]}};
const markup=data=>I.render(data,()=>'<svg/>');
const before=structuredClone(project);
const svg=markup(project);
assert.deepEqual(project,before);

const normalized=I.normalize(project.infographic).blocks[0];
for(const key of ['flowMode','flowHubLabel','flowNodeLabels','flowHiresColor','flowDeparturesColor'])assert.equal(normalized[key],block[key]);
assert.equal(I.normalize({blocks:[{...block,kind:'shape'}]}).blocks[0].flowMode,undefined);
assert.equal(I.normalize({blocks:[{...block,flowHiresColor:'url(bad)'}]}).blocks[0].flowHiresColor,'#232d3b');

const flow=I.flowData(project,normalized);
assert.deepEqual(flow.sides.map(side=>side.map(edge=>edge.row)),[[0,1,3,2,7],[2,1,0,4,7]]);
assert.equal(flow.edges.filter(edge=>edge.name==='Microsoft').length,2);
assert.deepEqual(flow.edges.filter(edge=>edge.name==='Microsoft').map(({source,target})=>[source,target]),
 [['Microsoft','Amazon'],['Amazon','Microsoft']]);
assert.match(svg,/<linearGradient.*stop-color="#222e40"/);
assert.match(svg,/<linearGradient.*stop-color="#ff9900"/);
assert.match(svg,/<title>Microsoft → Amazon: 180<\/title>/);
assert.match(svg,/<title>Amazon → Microsoft: 449<\/title>/);
assert.match(svg,/<title>&lt;Test&gt; → Amazon: 10<\/title>/);
assert.doesNotMatch(svg,/reconcile|Neither|Unusable|NaN|Infinity|undefined/);
assert.doesNotMatch(svg,/>Microsoft<title>/);

function thickness(markup,row,series){
 const path=markup.match(new RegExp('data-chart-row="'+row+'" data-chart-series="'+series+'" d="([^"]+)"'))[1];
 const [,top,bottom]=path.match(/,[\d.]+ ([\d.e+-]+) V([\d.e+-]+)/);
 return Number(bottom)-Number(top);
}
assert.ok(Math.abs(thickness(svg,0,0)/thickness(svg,0,1)-180/449)<1e-9);
const edited={...project,rows:project.rows.map((row,index)=>index===0?[row[0],200,row[2]]:row)};
assert.notEqual(markup(edited),svg);
assert.match(markup(edited),/<title>Microsoft → Amazon: 200<\/title>/);
assert.ok(Math.abs(thickness(markup(edited),0,0)/thickness(markup(edited),0,1)-200/449)<1e-9);

const recolored={...project,infographic:{format:'portrait',blocks:[{...block,flowNodeLabels:true,chartOptions:{pointColors:{'0:0':'#123456'}}}]}};
assert.match(markup(recolored),/data-chart-row="0" data-chart-series="0"[^>]*fill="#123456"/);
assert.match(markup(recolored),/>Microsoft<title>/);
assert.doesNotMatch(markup({...project,rows:[['Single direction',null,200]]}),/NaN|Infinity|data-info-hub/);
assert.match(markup({...project,rows:[['No observations',null,0]]}),/Add positive hires or departures/);
console.log('Native hub flow checks passed: directional data, gradients, shared scale, editable marks, safe labels, and immutability.');
