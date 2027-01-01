// Use funding amounts and deal counts to catch accidental conversion between the two vertical scales.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const InfographicStudio=require('../infographics.js');
const statistics=require('../statistics.js');
const {categoryTickIndices,categoryTickLines}=require('../category-layout.js');

const app=readFileSync(join(__dirname,'../app.js'),'utf8');
const section=(start,end)=>app.slice(app.indexOf(start),app.indexOf(end));
const controls={applySheet:{}};
const context=vm.createContext({
 URL, ...statistics,InfographicStudio,categoryTickLines,categoryTickIndices,
 axislessTypes:['pie','donut','radar','radarFilled','treemap','funnel','box'],
 priceChartTypes:[],chartFonts:{system:'sans-serif'},chartLabelMetrics:{measureText:text=>({width:text.length*6})},
 escape:String,colorHex:()=>false,pointColor:()=> '#1597a5',seriesColor:()=> '#1597a5',
 chartNumber:(value,project,notation)=>new Intl.NumberFormat('en',{notation}).format(value),
 chartBuildPlan:()=>({steps:0,tracks:[]}),chartBuildMarkup:()=>{},chartBuildCss:"",motionKey:()=>[.5,.5],
 valueRangeTypes:()=>true,hasNumericScatter:()=>false,editableGridMarkup:value=>value,
 chartNoteLayer:()=>'',chartOverlays:()=>'',barDragBinding:()=>'',categoryDragBinding:()=>'',
 $:id=>controls[id]??={focus(){}},editingInfoChart:null,clearSheetDraft(){},
 selectStudioSection(){},notice(){},sheetNotice(message){assert.fail(message)},
 location:{hash:'#data'},chartSheetColorChanges:()=>({}),
 update(changes){context.state={...context.state,...changes}},
});
vm.runInContext(section('function heatmapLabelInk(','function editableGridMarkup(')+
 section('function chartHeight(','function elementPlacement(')+section('function elementPlacement(','const selectedChartObjects=')+
 section('function chartLineColorRuns(','const indicators=')+
 section('function unverifiedAIDataNotice(','function aiChartSourceChanges(')+section('function safeChartSources(','function fillSourceLinks(')+
 section('function waterfallBalances(','function chartValuesWithRunningBalance(')+
 section('function parseSeriesValue(','function identifyOverlays(')+
 section('function sheetData(','let baseRows='),context);

const funding=[5,9,5,13,12,13,12,42,25,10,12];
const deals=[376,983,1045,996,832,812,953,1584,1517,897,993];
const headers=['Year','Funding ($Bn)','Deal count'];
const rows=funding.map((value,index)=>[String(2014+index),value,deals[index]]);
const options={comboSecondaryAxis:true,yTitle:headers[1],secondaryTitle:headers[2]};
const chart={type:'combo',title:'India startup funding and deals',background:'#000000',legend:true,points:true,headers,rows};
const panel=InfographicStudio.normalize({format:'landscape',blocks:[{
 id:'funding',kind:'chart',chartType:'combo',series:0,title:chart.title,
 x:25,y:25,width:770,height:410,chartOptions:options,
}]});
assert.equal(panel.blocks[0].chartOptions.comboSecondaryAxis,true);

function inspect(project){
 const markup=context.svg(-1,project);
 const domain=key=>markup.match(new RegExp('data-'+key+'="([^"]+)"'))?.[1].split(',').map(Number);
 const bar=markup.match(/<rect class="markpoint" data-chart-row="10" data-chart-series="0"[^>]* height="([^"]+)"/);
 const dot=markup.match(/<circle class="markpoint" data-chart-row="10" data-chart-series="1"[^>]* cy="([^"]+)"/);
 const line=markup.match(/<path class="series-path"[^>]* d="([^"]+)"/);
 assert.ok(bar&&dot&&line,'Expected the 2024 bar and deal-count line');
 assert.ok(markup.includes('data-secondary-tick=""'));
 assert.ok(markup.includes('>Funding ($Bn)</text>'));
 assert.ok(markup.includes('>Deal count</text>'));
 return {markup,barHeight:Number(bar[1]),line:line[1],left:domain('domain'),right:domain('secondary-domain')};
}
function editCell(column,value){
 const {headers,rows}=context.state;
 context.sheetDraft=[headers,...rows.map(row=>row.map(String))];
 context.sheetDraft.at(-1)[column]=String(value);
 controls.applySheet.onclick();
}
for(const project of [{...chart,...options},{...chart,infographic:panel}]){
 context.state=project;
 const before=inspect(context.state);
 assert.deepEqual(before.left,[0,50]);
 assert.deepEqual(before.right,[0,1600]);
 assert.match(before.markup,/<title>2021 · Deal count: 1584<\/title>/);
 assert.deepEqual(Array.from(context.state.rows.at(-1)),['2024',12,993]);

 editCell(1,24);
 const higherFunding=inspect(context.state);
 assert.equal(higherFunding.barHeight,before.barHeight*2);
 assert.equal(higherFunding.line,before.line);
 assert.deepEqual(higherFunding.left,before.left);
 assert.deepEqual(higherFunding.right,before.right);
 assert.deepEqual(Array.from(context.state.rows.at(-1)),['2024',24,993]);
 assert.ok(higherFunding.markup.includes('<title>2024 · Funding ($Bn): 24</title>'));

 editCell(2,1800);
 const moreDeals=inspect(context.state);
 assert.deepEqual(moreDeals.left,before.left);
 assert.ok(moreDeals.right[1]>=1800&&moreDeals.right[1]>before.right[1]);
 assert.equal(moreDeals.barHeight,higherFunding.barHeight);
 assert.ok(moreDeals.line!==higherFunding.line);
 assert.deepEqual(Array.from(context.state.rows.at(-1)),['2024',24,1800]);
 assert.match(moreDeals.markup,/<title>2024 · Deal count: 1800<\/title>/);
}
const fixed=inspect({...chart,...options,valueMin:'0',valueMax:'60',secondaryMin:'0',secondaryMax:'2500'});
assert.deepEqual(fixed.left,[0,60]);
assert.deepEqual(fixed.right,[0,2500]);
assert.doesNotMatch(context.svg(-1,{...chart,...options,legend:false,showYAxis:false}),/data-secondary-tick|>Deal count<\/text>/);
assert.doesNotMatch(context.svg(-1,chart),/data-secondary-domain/);
console.log('Funding columns and deal-count line keep independent scales and native data after chart and infographic spreadsheet edits.');
