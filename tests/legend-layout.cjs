// Inspect rendered geometry to catch collisions between labels, keys and the plot at different sizes.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const InfographicStudio=require('../infographics.js');
const statistics=require('../statistics.js');
const {categoryTickIndices,categoryTickLines}=require('../category-layout.js');

const app=readFileSync(join(__dirname,'../app.js'),'utf8');
const section=(start,end)=>app.slice(app.indexOf(start),app.indexOf(end));
const axislessTypes=['pie','donut','radar','radarFilled','treemap','funnel','box'];
const context=vm.createContext({
 URL, ...statistics,InfographicStudio,categoryTickLines,categoryTickIndices,barDragBinding:()=>'',categoryDragBinding:()=>'',
 axislessTypes,priceChartTypes:[],chartFonts:{system:'sans-serif'},
 chartLabelMetrics:{measureText:text=>({width:text.length*6})},
 escape:String,colorHex:()=>false,pointColor:()=> '#1597a5',seriesColor:()=> '#1597a5',
 chartNumber:(value,project,notation)=>new Intl.NumberFormat('en',{notation}).format(value),chartBuildPlan:()=>({steps:0,tracks:[]}),motionKey:()=>[.5,.5],
 valueRangeTypes:()=>false,hasNumericScatter:()=>false,editableGridMarkup:value=>value,
 chartNoteLayer:()=>'',chartOverlays:()=>'',
});
vm.runInContext(section('function heatmapLabelInk(','function editableGridMarkup(')+
 section('function chartHeight(','function elementPlacement(')+section('function elementPlacement(','const selectedChartObjects=')+
 section('function chartLineColorRuns(','const indicators=')+
 section('function unverifiedAIDataNotice(','function aiChartSourceChanges(')+section('function safeChartSources(','function fillSourceLinks(')+
 section('function waterfallBalances(','function chartValuesWithRunningBalance('),context);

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
// Check readability with few observations and substantial unused plot space.

const commonness=layout({...project,type:'bar',headers:['Cloud type','Commonness weight']});
assert.equal(commonness.boxes[0].lines.length,1,'Automatic series legends should fit their natural label width');
assert.ok(plot({...project,type:'bar'},commonness).top>commonness.bounds.bottom);


const planets={
 type:'bar',title:'Equatorial radius of Jupiter and Saturn',subtitle:'Radius in kilometres',legend:false,
 grid:true,gridVertical:false,dataLabels:true,background:'#000000',color:'#1597a5',
 headers:['Planet','Equatorial radius (km)'],rows:[['Jupiter',69911],['Saturn',58232]],
 sourceNote:'Source: NASA',sourceLinks:[{title:'NASA'}]
};
const markup=context.svg(-1,planets);
assert.match(markup,/viewBox="0 0 820 360"/);
assert.match(markup,/data-chart-edit="xAxis"[^>]*font-size="16"[^>]*><title>Jupiter<\/title>/);
assert.match(markup,/class="data-label"[^>]*font-size="16"[^>]*>69,911<\/text>/);
assert.match(markup,/<text x="34" y="353"[^>]*>Source: NASA<\/text>/);
const bars=[...markup.matchAll(/class="markpoint"[^>]*x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/g)];
assert.equal(bars.length,2);
assert.ok(Number(bars[0][3])>180);
assert.ok(Number(bars[0][2])<Number(bars[1][2]),'The higher value must produce the taller column');
assert.equal(Number(bars[0][2])+Number(bars[0][4]),Number(bars[1][2])+Number(bars[1][4]));
assert.deepEqual(planets.rows,[['Jupiter',69911],['Saturn',58232]]);

const edited={...planets,barWidth:.28,axisLabelSize:20,chartHeight:320,xTitle:'Planet',yTitle:'Equatorial radius (km)'};
const updated=context.svg(-1,edited);
assert.match(updated,/viewBox="0 0 820 320"/);
assert.match(updated,/data-chart-edit="xAxis"[^>]*font-size="20"/);
assert.ok(Number(updated.match(/class="markpoint"[^>]*width="([^"]+)"/)[1])<100);
assert.match(context.svg(-1,{...edited,showBases:true,dataBases:[44,23]}),/viewBox="0 0 820 392".*M34 320H786/);
const horizontal=context.svg(-1,{...edited,type:'horizontal'});
assert.match(horizontal,/data-chart-edit="yAxis"[^>]*font-size="20"[^>]*><title>Jupiter<\/title>/);
const horizontalPlot=horizontal.match(/data-plot="([^"]+)"/)[1].split(',').map(Number);
assert.ok(Math.abs(Number(horizontal.match(/class="markpoint"[^>]*height="([^"]+)"/)[1])-(horizontalPlot[3]-horizontalPlot[1])*.28/2)<.001);
assert.ok(Number(context.svg(-1,{...planets,type:'horizontal'}).match(/class="markpoint"[^>]*height="([^"]+)"/)[1])>18);
const dense=context.svg(-1,{...planets,rows:Array.from({length:9},(_,i)=>['Category '+i,i+1])});
assert.match(dense,/viewBox="0 0 820 480"/);
assert.equal(Number(dense.match(/class="markpoint"[^>]*width="([^"]+)"/)[1]),53);
assert.equal(context.chartCanvasHeight({...edited,elementPositions:{subtitle:{y:448}}}),470);
assert.equal(context.chartCanvasHeight({...edited,chartHeight:'invalid'}),360);
assert.deepEqual(InfographicStudio.chartOptions(edited),{subtitle:'Radius in kilometres',
 barWidth:.28,axisLabelSize:20,chartHeight:320,legend:false,grid:true,gridVertical:false,dataLabels:true,
 xTitle:'Planet',yTitle:'Equatorial radius (km)',color:'#1597a5',background:'#000000'
});
const panel={...planets,infographic:{format:'landscape',blocks:[{
 id:'planets',kind:'chart',chartType:'bar',series:1,title:'Radii',x:25,y:25,width:720,height:360,
 chartOptions:{barWidth:.28,axisLabelSize:20,chartHeight:320,legend:false}
}]}};
const panelMarkup=InfographicStudio.render(panel,mini=>context.svg(-1,mini));
assert.match(panelMarkup,/<svg x="33" y="61"[^>]*width="704" height="316" viewBox="20 84 790 236"/);
assert.match(panelMarkup,/data-chart-edit="xAxis"[^>]*font-size="20"[^>]*><title>Jupiter<\/title>/);
const compactBlock={...panel.infographic.blocks[0],title:'',series:0,
 chartOptions:{chartHeight:320,legend:true,legendPosition:'top',compactPanel:true}};
const compactPanel={...panel,headers:['Planet','Radius','Comparison'],rows:[['Jupiter',69911,60000],['Saturn',58232,50000]],
 infographic:{format:'landscape',blocks:[compactBlock]}};
assert.equal(InfographicStudio.normalize(compactPanel.infographic).blocks[0].chartOptions.compactPanel,true);
const compactMarkup=InfographicStudio.render(compactPanel,mini=>context.svg(-1,mini));
assert.match(compactMarkup,/<svg x="33" y="52"[^>]*width="704" height="325" viewBox="20 84 790 236" preserveAspectRatio="xMidYMin meet"/);
assert.match(compactMarkup,/<title>Comparison<\/title>/);
const adaptiveBlock={...compactBlock,chartOptions:{...compactBlock.chartOptions,chartHeight:undefined}};
const adaptivePanel={...compactPanel,infographic:{...compactPanel.infographic,blocks:[adaptiveBlock]}};
const renderAdaptive=project=>InfographicStudio.render(project,mini=>context.svg(-1,mini));
const adaptiveMarkup=renderAdaptive(adaptivePanel);
assert.match(adaptiveMarkup,/<svg x="33" y="52"[^>]*width="704" height="325" viewBox="20 84 790 365" preserveAspectRatio="xMidYMin meet"/);
const chartViewport=markup=>markup.match(/<svg x="33" y="52"[^>]*>/)[0];
assert.equal(chartViewport(renderAdaptive({...adaptivePanel,overlays:[{anchorBlockId:adaptiveBlock.id}]})),chartViewport(adaptiveMarkup));
const manualPanel={...compactPanel,infographic:{...compactPanel.infographic,blocks:[{...compactBlock,
 chartOptions:{...compactBlock.chartOptions,legendPositions:{'series:0':{x:34,y:70}}}}]}};
assert.match(InfographicStudio.render(manualPanel,mini=>context.svg(-1,mini)),/<svg x="33" y="61"[^>]*viewBox="20 0 790 320"/);
console.log('Sparse bars fit the canvas with wider marks and readable labels across chart and panel renders.');

const fourCategories={...planets,rows:[['North',120],['South',75],['East',160],['West',95]],headers:['Region','Units sold']};
assert.equal(context.chartTickSize(fourCategories),16);
assert.equal(context.chartTickSize({...fourCategories,axisLabelSize:18}),18);
const fourMarkup=context.svg(-1,fourCategories);
assert.match(fourMarkup,/<text[^>]*font-size="16"[^>]*>[\s\S]*?North/);
console.log('Four-category image recreations use readable axis labels and preserve explicit sizes.');
// Size the plot using the embedded panel rather than the outer page.
const signedBars={...fourCategories,headers:['Region','Original','New'],rows:[['North',120,-145],['East',-160,195]]};
for(const [type,positive,negative] of [['bar','top','bottom'],['horizontal','right','left'],['stacked','top','bottom'],['combo','top','bottom']]){
 const output=context.svg(-1,{...signedBars,type});
 assert.match(output,new RegExp('data-chart-row="0" data-chart-series="0" data-overlay-tip="'+positive+'"'));
 assert.match(output,new RegExp('data-chart-row="1" data-chart-series="0" data-overlay-tip="'+negative+'"'));
}

const trendPanel={...panel,infographic:{format:'landscape',blocks:[{
 id:'trend',kind:'chart',chartType:'line',series:1,title:'Trend',x:25,y:25,width:740,height:257,
 chartOptions:{legend:false}
}]}};
const trendMarkup=InfographicStudio.render(trendPanel,mini=>context.svg(-1,mini));
assert.match(trendMarkup,/<svg x="33" y="61"[^>]*width="724" height="213" viewBox="20 84 790 232"/);
assert.match(trendMarkup,/data-chart-edit="xAxis"[^>]*font-size="16"[^>]*><title>Jupiter<\/title>/);
for(const type of ['line','heatmap','histogram','waterfall','box']){
 const output=context.svg(-1,{...planets,type,axisLabelSize:22});
 assert.match(output,/font-size="22"[^>]*data-chart-edit="yAxis"|data-chart-edit="yAxis"[^>]*font-size="22"/,type);
}
console.log('Wide chart panels fit their plot to the panel aspect ratio and Cartesian axis ticks honor explicit sizes.');
// Route circular labels outside the slices and verify the corresponding leader lines.

const callouts={
 ...project,type:'donut',legend:false,dataLabels:true,dataLabelPosition:'outsideEnd',
 dataLabelContent:'share',dataLabelSize:16,rows:[['Alpha',30],['Beta',19],['Gamma',13],
  ['Delta',12],['Epsilon',8],['Zeta',5],['Eta',4],['Theta',3],['Iota',2],
  ['Kappa',1.5],['Lambda',1.5],['Mu',1],['Unobserved',0]],
};
const calloutLayout=context.svg(-1,callouts);
const decodeLeaders=markup=>[...markup.matchAll(/data-round-label-row="(\d+)"><polyline[^>]*points="([^"]+)"[^>]*\/><text[^>]*x="([^"]+)" y="([^"]+)" text-anchor="([^"]+)"[^>]*><title>([^<]+)<\/title>/g)]
 .map(([,row,points,x,y,side,label])=>({row:Number(row),points:points.split(' ').map(pair=>pair.split(',').map(Number)),x:Number(x),y:Number(y),side,label}));
const leaders=decodeLeaders(calloutLayout);
assert.equal(leaders.length,12);
assert.equal(leaders.find(leader=>leader.row===0).label,'30%');
assert.match(calloutLayout,/class="data-label"[^>]*font-size="16"/);
assert.equal((calloutLayout.match(/class="markpoint"/g)||[]).length,12);
for(const side of ['start','end']){
 const lane=leaders.filter(leader=>leader.side===side).sort((a,b)=>a.y-b.y);
 assert.ok(lane.length>0);
 assert.ok(lane.every((leader,i)=>i===0||leader.y-lane[i-1].y>=21));
 assert.ok(lane.every(leader=>leader.points.length===3&&leader.points.flat().every(Number.isFinite)));
}
const resized=[...callouts.rows];resized[0]=['Alpha',60];
assert.notEqual(decodeLeaders(context.svg(-1,{...callouts,rows:resized})).find(leader=>leader.row===0).label,'30%');
assert.notEqual(decodeLeaders(context.svg(-1,{...callouts,rows:resized})).find(leader=>leader.row===0).points[0][1],leaders.find(leader=>leader.row===0).points[0][1]);
assert.doesNotMatch(context.svg(-1,{...callouts,dataLabelPosition:'center'}),/round-label-leader/);
assert.equal(decodeLeaders(context.svg(-1,{...callouts,type:'pie',dataLabelContent:'categoryValue'})).find(leader=>leader.row===0).label,'Alpha · 30');
console.log('Round chart outside labels use collision lanes, live values and native leader paths.');

const categoryShares=decodeLeaders(context.svg(-1,{...callouts,dataLabelContent:'categoryShare'}));
assert.equal(categoryShares.find(leader=>leader.row===0).label,'Alpha · 30%');
const quarterTurn={...callouts,type:'pie',roundStartAngle:90,rows:[['Left',1],['Right',1]]};
const rotatedMarkup=context.svg(-1,quarterTurn);
const rotatedStart=rotatedMarkup.match(/class="markpoint"[^>]* d="M([^ ]+) ([^ ]+) L([^ ]+) ([^ ]+) A/);
assert.ok(rotatedStart);
assert.ok(Number(rotatedStart[3])>Number(rotatedStart[1]),'90 degrees starts at three o’clock');
assert.equal(Number(rotatedStart[4]),Number(rotatedStart[2]));
const centreless={...single,donutCenterLabel:'none',donutHoleRatio:.67};
const ring=context.svg(-1,centreless);
assert.doesNotMatch(ring,/data-donut-total/);
assert.match(context.svg(-1,single),/data-donut-total/);
const [,mid,thickness]=ring.match(/class="markpoint"[^>]* r="([^"]+)"[^>]*stroke-width="([^"]+)"/).map(Number);
assert.ok(Math.abs((mid-thickness/2)/(mid+thickness/2)-.67)<1e-6);
console.log('Round chart styling preserves custom hole radius, start angle, centre label and category share.');
// Check label rotation and contrast when neighbouring columns compete for space.

const paired={...project,type:'bar',legend:false,background:'#ffffff',dataLabels:true,dataLabelRotation:'auto',dataLabelDensity:'all',
 headers:['Category','Previous','Current'],rows:[['One',2061,2648],['Two',2062,2531],['Three',629,805],
 ['Four',663,759],['Five',122,194],['Six',142,270],['Seven',21,225]]};
context.pointColor=(_project,_row,series)=>series===0?'#f9e391':'#9a1026';
const autoColumns=context.svg(-1,paired);
const labelsByValue=markup=>Object.fromEntries([...markup.matchAll(/<text class="data-label"([^>]*)>([^<]+)<\/text>/g)].map(([,attrs,label])=>[label,attrs]));
const autoLabels=labelsByValue(autoColumns);
assert.match(autoLabels['2,648'],/transform="rotate\(-90 [^"]+\)"/);
assert.match(autoLabels['2,648'],/fill="#ffffff" stroke="none"/);
assert.match(autoLabels['2,061'],/fill="#000000" stroke="none"/);
assert.doesNotMatch(autoLabels['21'],/transform=/);
assert.match(autoLabels['21'],/fill="#202020"/);
assert.doesNotMatch(labelsByValue(context.svg(-1,{...paired,dataLabelRotation:'none'}))['2,648'],/transform=/);
assert.match(labelsByValue(context.svg(-1,{...paired,dataLabelRotation:'vertical'}))['21'],/transform="rotate\(-90 /);
const amended={...paired,rows:[...paired.rows.slice(0,-1),['Seven',2400,225]]};
const amendedLabels=labelsByValue(context.svg(-1,amended));
assert.equal(amendedLabels['21'],undefined);
assert.match(amendedLabels['2,400'],/transform="rotate\(-90 /);
console.log('Paired columns use data-bound vertical labels with contrast and horizontal fallback on short bars.');

// Real ranking labels must stay readable in the preview, in Studio and on export.
{
 const names=['Burj Khalifa — Dubai','Menara Merdeka Maybank — Kuala Lumpur','Shanghai Tower — Shanghai','Makkah Royal Clock Tower — Mecca','Ping An Finance Center — Shenzhen','Lotte World Tower — Seoul','One World Trade Center — New York City','Guangzhou CTF Finance Centre — Guangzhou','Tianjin CTF Finance Centre — Tianjin','CITIC Tower — Beijing'];
 const ranking={...planets,type:'horizontal',headers:['Building','Height (m)'],rows:names.map((name,i)=>[name,[828,679,632,601,599,555,541,530,530,528][i]]),axisLabelSize:15};
 const output=context.svg(-1,ranking);
 for(const name of names)assert.ok(output.includes('>'+name+'</tspan>'),name);
 assert.equal((output.match(/class="markpoint"/g)||[]).length,10);
 assert.deepEqual(Array.from(context.rankedLabelLines(names[1],ranking,15,160,36)),['Menara Merdeka Maybank','Kuala Lumpur']);
 assert.ok(context.chartPlotBounds(ranking,layout(ranking),'','').left<=416);
 // Larger system typography with a vertical axis title previously lost three names.
 const oldMeasure=context.chartLabelMetrics.measureText;
 context.chartLabelMetrics.measureText=text=>({width:text.length*8.5});
 const large=context.svg(-1,{...ranking,axisLabelSize:16,chartHeight:450,yTitle:'Height (m)'});
 for(const name of names)assert.ok(large.includes('>'+name+'</tspan>'),name);
 context.chartLabelMetrics.measureText=oldMeasure;
}

// Axis title positions are absolute SVG coordinates. Export keeps the positions
// and the vertical rotation but omits editor-only drag targets.
{
 const buildings={...planets,type:'horizontal',headers:['Building','Height (m)'],rows:[['Burj Khalifa',828],['Shanghai Tower',632]],
  xTitle:'Metres',yTitle:'Height (m)',elementPositions:{xTitle:{x:370,y:329},yTitle:{x:51,y:204}}};
 const markup=context.svg(-1,buildings,false,null,true);
 assert.match(markup,/data-chart-element="yTitle" data-axis-title="yAxis" data-position-x="51" data-position-y="204"/);
 assert.match(markup,/data-chart-element="xTitle" data-axis-title="xAxis" data-position-x="370" data-position-y="329"/);
 const exported=context.svg(-1,buildings);
 assert.match(exported,/rotate\(-90 51 204\)/);
 assert.doesNotMatch(exported,/data-axis-title/);
}

// One narrow FY tick previously broke into "FY201" and "7".
{
 const fiscal={...planets,aiComposition:true,type:'bar',axisLabelSize:16,
  headers:['Year','Revenue'],rows:Array.from({length:10},(_,i)=>['FY'+(2017+i),i+10])};
 const markup=context.svg(-1,fiscal);
 for(const [year] of fiscal.rows)assert.ok(markup.includes('>'+year+'</tspan>'));
}

// A shallow embedded plot still needs the physical unit on its value axis.
{
 const narrow={...planets,type:'bar',_panelChartHeight:340,_fluidPanel:true,axisLabelSize:18,
  yTitle:'Installed capacity (MW)'};
 const markup=context.svg(-1,narrow);
 assert.ok(markup.includes('(MW)</text>'));
}

// A ranking must retain a visible category for each bar as it grows.
{
 const airports={...planets,aiComposition:true,type:'horizontal',headers:['Airport','Passengers'],axisLabelSize:13,
  rows:Array.from({length:25},(_,i)=>['Airport '+(i+1),100-i]),dataLabelPosition:'outsideEnd',dataLabels:true,dataLabelSize:'16'};
 const html=context.svg(-1,airports);
 assert.equal((html.match(/<title>Airport \d+<\/title>/g)||[]).length,25);
 assert.equal((html.match(/class="data-label"/g)||[]).length,25);
 assert.ok(context.chartCanvasHeight(airports)>800);
 const tiles=context.svg(-1,{...airports,type:'treemap',dataLabelPosition:'center',dataLabelContent:'categoryValue',rows:airports.rows.slice(0,8)});
 assert.ok(tiles.includes('>Airport 1</text>'));
}
