const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');

const app=readFileSync(join(__dirname,'../app.js'),'utf8');
const section=(start,end)=>app.slice(app.indexOf(start),app.indexOf(end));
const axislessTypes=['pie','donut','radar','radarFilled','treemap','funnel','box'];
const context=vm.createContext({
 axislessTypes,priceChartTypes:[],chartFonts:{system:'sans-serif'},
 chartLabelMetrics:{measureText:text=>({width:text.length*6})},
 escape:String,colorHex:()=>false,pointColor:()=> '#1597a5',seriesColor:()=> '#1597a5',
 chartNumber:String,chartBuildPlan:()=>({steps:0,tracks:[]}),motionKey:()=>[.5,.5],
 valueRangeTypes:()=>false,hasNumericScatter:()=>false,editableGridMarkup:value=>value,
 dataLabelLayer:()=>'',categoryBaseLayer:()=>'',chartNoteLayer:()=>'',chartOverlays:()=>'',
});
vm.runInContext(section('function elementPlacement(','const selectedChartObjects=')+
 section('function svg(','const indicators='),context);

const project={
 type:'pie',title:'Cloud types by commonness',subtitle:'Cloud identification guide',legend:true,
 background:'#000000',headers:['Cloud type','Commonness'],
 rows:[['Cumulus',3],['Stratocumulus',9],['Stratus',4],['Altocumulus',6],['Altostratus',10],
  ['Nimbostratus',5],['Cirrus',24],['Cirrostratus',24],['Deep Convection',14]],
};
const layout=context.chartLegendLayout;
const plot=(chart,legend)=>context.chartPlotBounds(chart,legend,'','');
const geometry=(chart,legend)=>context.roundChartGeometry(chart.type,plot(chart,legend));
const topLegend=layout(project);
assert.equal(new Set(topLegend.boxes.map(box=>box.y)).size,2);
assert.equal(topLegend.boxes.length,9);
const pie=context.svg(-1,project);
const path=pie.match(/class="markpoint"[^>]* d="M([^ ]+) ([^ ]+) L[^ ]+ ([^ ]+) A([^ ]+)/);
assert.ok(path,'Expected the first pie slice to start at twelve o’clock');
assert.ok(Number(path[3])>topLegend.bounds.bottom);
assert.equal(Number(path[2])-Number(path[4]),Number(path[3]));

for(const position of ['left','right','bottom']){
 const chart={...project,type:'donut',legendPosition:position};
 const legend=layout(chart),{cx,cy,r}=geometry(chart,legend);
 if(position==='left')assert.ok(cx-r>legend.bounds.right);
 else if(position==='right')assert.ok(cx+r<legend.bounds.left);
 else assert.ok(cy+r<legend.bounds.top);
}

const wide={...project,legendPositions:{'category:0':{x:274,y:280,width:165},'category:1':{width:48}},
 legendNames:{'category:1':'A very long renamed legend entry for testing line wrapping'}};
const custom=layout(wide);
const manual=custom.boxes.find(box=>box.id==='category:0');
assert.deepEqual([manual.x,manual.y,manual.width],[274,280,165]);
assert.ok(custom.bounds.bottom<manual.y);
assert.match(context.chartLegendLayer(wide,false,custom),/<title>A very long renamed legend entry/);
const crowded=layout({...project,rows:Array.from({length:120},(_,i)=>['Another long category label '+i,1])});
assert.ok(crowded.omitted>0);
assert.match(context.chartLegendLayer(project,false,crowded),/\+\d+ more/);
assert.ok(crowded.bounds.bottom<250);

const single={...project,type:'donut',legendPosition:'bottom',rows:[['Cloud',10]]};
const circle=context.svg(-1,single).match(/class="markpoint"[^>]* cy="([^"]+)" r="([^"]+)"[^>]*stroke-width="([^"]+)"/);
assert.ok(circle);
assert.ok(Number(circle[1])+Number(circle[2])+Number(circle[3])/2<layout(single).bounds.top);

console.log('Legend layout checks passed: wrapped cloud pie, all positions, recorded manual coordinates, overflow and donut geometry.');

const commonness=layout({...project,type:'bar',headers:['Cloud type','Commonness weight']});
assert.equal(commonness.boxes[0].lines.length,1,'Automatic series legends should fit their natural label width');
assert.ok(plot({...project,type:'bar'},commonness).top>commonness.bounds.bottom);
