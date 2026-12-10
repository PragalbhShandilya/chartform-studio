import assert from 'node:assert/strict';
import {validateChartResponse,validateInfographic,generateChart,ensureRequestedBlocks,applyRequestedMotion} from '../scripts/chart-ai.mjs';
const block={id:'headline',kind:'text',title:'Headline',body:'{{title}}',chartType:'bar',series:1,stat:'last',x:32,y:32,width:756,height:80,fontSize:40,animateChart:false,color:'#ffffff',fill:'#17191f'};
const infographic={format:'portrait',blocks:[block]};
const chart={title:'Report',subtitle:'Provided data',type:'bar',headers:['Region','Revenue'],rows:[['North',20]],color:'#849cff',background:'#000000',grid:true,legend:true,motion:'none',infographic};
assert.deepEqual(validateChartResponse({message:'Built',chart}).chart.infographic,infographic);
assert.throws(()=>validateInfographic({...infographic,blocks:[block,block]}),/invalid infographic block/);
assert.throws(()=>validateInfographic({...infographic,blocks:[{...block,x:Infinity}]}),/geometry/);
assert.throws(()=>validateInfographic({...infographic,blocks:[{...block,kind:'script'}]}),/block/);
let request;
await generateChart({prompt:'Compose my revenue infographic',outputMode:'infographic',chart,conversation:[]},{key:'test-only',fetcher:async(url,options)=>{request=JSON.parse(options.body);return new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({message:'Built',chart,dataOrigin:'provided',sources:[],rowSources:[]})}]}]}));}});
assert.match(request.instructions,/complete infographic/);assert.ok(request.text.format.schema.properties.chart.anyOf[1].properties.infographic);
assert.match(request.instructions,/use data-bound metrics or charts for figures and findings that can change when rows are edited/);
assert.match(request.instructions,/use supporting text for units, reporting period, subject, methodology or scope/i);
assert.match(request.instructions,/preserve verbatim text explicitly requested by the user/);
console.log('Infographic AI boundary checks passed: composed layout, geometry, block IDs and composition instructions.');

const cloudResponse={chart:{infographic:{blocks:[{kind:'chart',title:'Word cloud',width:500,height:400,series:0,fontSize:18}]}}};ensureRequestedBlocks(cloudResponse,'Recreate an editable word cloud');assert.equal(cloudResponse.chart.infographic.blocks[0].kind,'wordcloud');assert.equal(cloudResponse.chart.infographic.blocks[0].series,1);
const bounded=validateInfographic({...infographic,blocks:[{...block,x:700,y:1000,width:700,height:300}]});assert.ok(bounded.blocks[0].x+bounded.blocks[0].width<=804);assert.ok(bounded.blocks[0].y+bounded.blocks[0].height<=1036);
const namedBlock={...block,id:'profit',kind:'metric',series:2,primaryColumn:'Revenue',secondaryColumn:'Cost',secondarySeries:1,operation:'difference',stat:'sum'};
const bound=validateChartResponse({message:'Built',chart:{...chart,headers:['Region','Revenue','Cost'],rows:[['North',120,80]],infographic:{format:'portrait',blocks:[namedBlock]}}}).chart.infographic.blocks[0];
assert.equal(bound.series,1);assert.equal(bound.secondarySeries,2);
assert.throws(()=>validateChartResponse({message:'Built',chart:{...chart,infographic:{format:'portrait',blocks:[{...namedBlock,primaryColumn:'Invented'}]}}}),/unique data column/);
assert.throws(()=>validateChartResponse({message:'Built',chart:{...chart,infographic:{format:'portrait',blocks:[{...block,kind:'metric',series:8}]}}}),/missing data column/);
assert.throws(()=>validateInfographic({format:'portrait',blocks:[{...block,operation:'eval'}]}),/calculation/);
console.log('Named column binding checks passed: authoritative header names, missing columns and unsupported calculations.');
const reversed={...namedBlock,title:'Cost as % of Revenue',primaryColumn:'Revenue',secondaryColumn:'Cost',series:1,secondarySeries:2,operation:'percentage'};
const repaired=validateChartResponse({message:'Wrong figure 150%',chart:{...chart,headers:['Region','Revenue','Cost'],rows:[['North',120,80]],infographic:{format:'portrait',blocks:[reversed]}}});assert.equal(repaired.chart.infographic.blocks[0].series,2);assert.equal(repaired.chart.infographic.blocks[0].secondarySeries,1);assert.deepEqual(repaired.calculationCorrections,[{id:'profit'}]);
const otherNames=validateChartResponse({message:'Built',chart:{...chart,headers:['Group','Eligible','Converted'],rows:[['A',90,9]],infographic:{format:'portrait',blocks:[{...namedBlock,title:'Converted as a percentage of Eligible',primaryColumn:'Eligible',secondaryColumn:'Converted',operation:'value'}]}}});assert.equal(otherNames.chart.infographic.blocks[0].operation,'percentage');assert.equal(otherNames.chart.infographic.blocks[0].series,2);
console.log('Formula direction checks passed across financial and conversion column names.');

const motionResult={chart:{motion:'none',infographic:{blocks:[{kind:'chart',chartType:'bar',animateChart:false},{kind:'chart',chartType:'donut',animateChart:false}]}}};applyRequestedMotion(motionResult,'Create a financial infographic. Animate individual bars on click.');assert.equal(motionResult.chart.motion,'build');assert.equal(motionResult.chart.motionTrigger,'click');assert.equal(motionResult.chart.infographic.blocks[0].animateChart,true);assert.equal(motionResult.chart.infographic.blocks[1].animateChart,false);applyRequestedMotion(motionResult,"Don't animate the chart");assert.equal(motionResult.chart.motion,'none');
const preserve={chart:{motion:'none'}};applyRequestedMotion(preserve,'Build an infographic with four metrics and a chart');assert.equal(preserve.chart.motion,'none');
console.log('Requested animation checks passed: explicit enable, click trigger, mark support and disable.');
const formulaBlock={...block,id:'margin',kind:'metric',operation:'formula',formula:'100 * SUM([Revenue] - [Cost] - [Opex]) / SUM([Revenue])',metricFormat:'percent',completeRows:true,primaryColumn:'',secondaryColumn:''};
const formulaChart={...chart,headers:['Quarter','Revenue','Cost','Opex'],rows:[['Q1',100,60,10],['Q2',200,130,20],['Q3',0,5,2],['Q4',150,null,15]],infographic:{format:'portrait',blocks:[formulaBlock]}};
assert.equal(validateChartResponse({message:'Built',chart:formulaChart}).chart.infographic.blocks[0].formula,formulaBlock.formula);
assert.throws(()=>validateChartResponse({message:'Built',chart:{...formulaChart,infographic:{format:'portrait',blocks:[{...formulaBlock,formula:'73'}]}}}),/reference data columns/);
assert.throws(()=>validateChartResponse({message:'Built',chart:{...formulaChart,infographic:{format:'portrait',blocks:[{...formulaBlock,formula:'SUM([Missing])'}]}}}),/unique numeric column/);
assert.throws(()=>validateChartResponse({message:'Built',chart:{...formulaChart,infographic:{format:'portrait',blocks:[{...formulaBlock,formula:'[Revenue] - [Cost]'}]}}}),/aggregation/);
console.log('AI metric formula checks passed: linked source references and rejection of static or invalid expressions.');

const {default: studioInfographics}=await import('../infographics.js');
const expectedMaxBlocks=48;
const infographicSchema=request.text.format.schema.properties.chart.anyOf[1].properties.infographic.anyOf[1];
const denseBlocks=infographicSchema.properties.blocks;
assert.equal(denseBlocks.maxItems,expectedMaxBlocks);
assert.equal(studioInfographics.maxBlocks,expectedMaxBlocks);
assert.equal(denseBlocks.items.additionalProperties,false);
for(const key of ['crop','fontWeight','textAlign']){
 assert.ok(denseBlocks.items.required.includes(key));
 assert.deepEqual(denseBlocks.items.properties[key].anyOf[0],{type:'null'});
}
const cropSchema=denseBlocks.items.properties.crop.anyOf[1];
assert.equal(cropSchema.additionalProperties,false);
assert.deepEqual(cropSchema.required,['x','y','width','height']);
const sourceCrop={x:63,y:36,width:16,height:12};
const icon={...block,id:'source-icon',kind:'image',body:'reference',crop:sourceCrop,x:440,y:650,width:72,height:56,transparentBackground:true};
const dense={format:'portrait',blocks:[
 ...Array.from({length:47},(_,i)=>({...block,id:'text-'+i,body:'$4.5 M+',fontWeight:700,textAlign:'center'})),icon,
]};
const transmitted=validateInfographic(structuredClone(dense));
assert.equal(studioInfographics.normalize(transmitted).blocks.at(-1).id,'source-icon');
assert.equal(transmitted.blocks[0].body,'$4.5 M+');
assert.throws(()=>validateInfographic({format:'portrait',blocks:[...dense.blocks,{...block,id:'extra'}]}),/invalid infographic layout/);
for(const crop of [{...sourceCrop,x:90},{...sourceCrop,height:0},{...sourceCrop,width:'16'},[63,36,16,12]]){
 assert.throws(()=>validateInfographic({format:'portrait',blocks:[{...icon,crop}]}),/invalid reference image crop/);
}
assert.doesNotThrow(()=>validateInfographic({format:'portrait',blocks:[{...icon,crop:null}]}));
assert.throws(()=>validateInfographic({format:'portrait',blocks:[{...block,fontWeight:900}]}),/invalid infographic typography/);
const normalizedIcon=studioInfographics.normalize(transmitted).blocks.at(-1);
assert.deepEqual(normalizedIcon.crop,sourceCrop);
assert.equal(normalizedIcon.width,72);
const movedIcon={...normalizedIcon,x:90,y:640,width:84};
const cropMarkup=studioInfographics.render({...chart,referenceImage:'data:image/png;base64,dGVzdA==',
 infographic:{format:'portrait',blocks:[transmitted.blocks[0],movedIcon]}},()=>'<svg></svg>',{editable:true});
assert.match(cropMarkup,/x="90" y="640" width="84" height="56" viewBox="63 36 16 12"/);
assert.match(cropMarkup,/text-anchor="middle".*font-weight="700"[^>]*>\$4\.5 M\+<\/text>/);
assert.match(cropMarkup,/data-info-drag="source-icon"/);
console.log('Dense reference reconstruction preserves the 48th editable block, exact typography and independent source crops.');

const cards=Array.from({length:9},(_,index)=>{
 const x=35+(index%3)*250,y=175+Math.floor(index/3)*248;
 return [
  {...block,id:'card-'+index,kind:'shape',body:'',x,y,width:230,height:228},
  {...block,id:'figure-'+index,body:index===8?'HARBOR CITY':'$'+(index+1)+' M+',fontWeight:700,x:x+12,y:y+12,width:205,height:60},
  {...block,id:'caption-'+index,body:'Category '+(index+1),x:x+12,y:y+76,width:205,height:50,fontSize:16},
  {...icon,id:'icon-'+index,x:x+140,y:y+140},
 ];
}).flat();
const poster={...chart,title:'Nine cards',headers:['Value'],categoryLabel:'Category',rows:[],infographic:{format:'portrait',blocks:[
 {...block,body:'YEAR IN REVIEW'},...cards,{...block,id:'source-note',body:'SOURCE: PUBLISHER',y:955},
]}};
let posterRequest;
const recreatedPoster=await generateChart({prompt:'Recreate the reference as editable cards',image:'data:image/png;base64,dGVzdA==',outputMode:'infographic'},{
 key:'test-only',
 fetcher:async(_url,options)=>{
  posterRequest=JSON.parse(options.body);
  return new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',
   text:JSON.stringify({message:'Recreated nine cards.',chart:poster,dataOrigin:'provided',sources:[],rowSources:[]})}]}]}));
 },
});
assert.match(posterRequest.instructions,/can have rows:\[\]/);
assert.deepEqual(recreatedPoster.chart.headers,['Category','Value']);
assert.deepEqual(recreatedPoster.chart.rows,[]);
assert.equal(recreatedPoster.chart.infographic.blocks.length,38);
const posterSvg=studioInfographics.render({...recreatedPoster.chart,referenceImage:'data:image/png;base64,dGVzdA=='},()=>assert.fail('A static poster has no chart panels'));
assert.equal((posterSvg.match(/data-info-kind="shape"/g)||[]).length,9);
assert.match(posterSvg,/HARBOR CITY/);
assert.match(posterSvg,/SOURCE: PUBLISHER/);
const noData={...chart,rows:[]};
assert.throws(()=>validateChartResponse({message:'Empty chart',chart:{...noData,infographic:null}}),/No numerical values/);
for(const kind of ['metric','chart','flow','timeline','wordcloud']){
 assert.throws(()=>validateChartResponse({message:'Empty data panel',chart:{...noData,infographic:{format:'portrait',blocks:[{...block,kind}]}}}),/No numerical values/);
}
console.log('Image recreation accepts and renders static cards from an empty provider table while rejecting empty charts and data-bound panels.');


const energyTotal={...block,id:'energy-total',kind:'metric',title:'Annual total (MWh)',body:'',stat:'sum',y:125};
const energyScope={...block,id:'energy-scope',title:'Scope',body:'Quarterly electricity generation · 2025',fontSize:22,y:225};
const energyChart={...chart,title:'Electricity generation',subtitle:energyScope.body,headers:['Quarter','Generation (MWh)'],
 rows:[['Q1',18],['Q2',20],['Q3',22],['Q4',24]],infographic:{format:'portrait',blocks:[energyTotal,energyScope]}};
const energyResult=await generateChart({prompt:'Create an infographic showing quarterly electricity generation and the annual total',outputMode:'infographic',conversation:[]},{
 key:'test-only',
 fetcher:async()=>new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',
  text:JSON.stringify({message:'Annual total: 84 MWh.',chart:energyChart,dataOrigin:'provided',sources:[],rowSources:[]})}]}]}))
});
const editedEnergyRows=energyResult.chart.rows.map((row,index)=>index===0?['Q1',24]:row);
for(const [rows,total] of [[energyResult.chart.rows,'84'],[editedEnergyRows,'90']]){
 const markup=studioInfographics.render({...energyResult.chart,rows},()=>'<svg></svg>');
 assert.match(markup,new RegExp('data-full-value="'+total+'"'));
 assert.match(markup,/Quarterly electricity generation · 2025/);
 assert.doesNotMatch(markup,/Annual total: 84 MWh/);
}
const aiProject=validateChartResponse({message:'Built',chart:formulaChart}).chart;
const aiMargin=studioInfographics.normalize(aiProject.infographic).blocks[0];
const manualMargin={kind:'metric',operation:'formula',metricFormat:'percent',completeRows:true,
 formula:'(SUM([Revenue]) - SUM([Cost]) - SUM([Opex])) / SUM([Revenue]) * 100'};
for(const [rows,expected] of [
 [formulaChart.rows,'24.33%'],
 [formulaChart.rows.map((row,i)=>i===3?['Q4',150,90,15]:row),'26.22%']
]){
 assert.equal(studioInfographics.metricText({...aiProject,rows},aiMargin),expected);
 assert.equal(studioInfographics.metricText({...formulaChart,rows},manualMargin),expected);
}
console.log('AI response and manual Studio formulas agree before and after repairing the missing cost.');

const wrongProfit={...formulaBlock,id:'profit',title:'Operating profit',operation:'difference',metricFormat:'number',primaryColumn:'Revenue',secondaryColumn:'Cost'};
const repairedProfit=validateChartResponse(ensureRequestedBlocks({message:'Built',chart:{...formulaChart,infographic:{format:'portrait',blocks:[wrongProfit,formulaBlock]}}},'Build an infographic. Profit is Revenue minus Cost minus Opex.'));
assert.equal(studioInfographics.metricText(repairedProfit.chart,repairedProfit.chart.infographic.blocks[0]),'73');
assert.equal(studioInfographics.metricText(repairedProfit.chart,repairedProfit.chart.infographic.blocks[1]),'24.33%');

const pairPanel={...formulaBlock,id:'pair',kind:'chart',operation:'value',chartType:'bar',series:0,animateChart:true,chartColumns:['Revenue','Cost']};
const pairProject=validateChartResponse({message:'Built',chart:{...formulaChart,motion:'build',infographic:{format:'portrait',blocks:[pairPanel]}}}).chart;
const motionEngine=(await import('../motion-build.js')).default;
assert.deepEqual(pairProject.infographic.blocks[0].chartSeries,[1,2]);
const pairPlan=motionEngine.chartBuildPlan(pairProject);
assert.equal(pairPlan.tracks.length,7);
let panelHeaders;
const pairMarkup=studioInfographics.render(pairProject,mini=>{panelHeaders=mini.headers;return '<svg></svg>';});
assert.deepEqual(panelHeaders,['Quarter','Revenue','Cost']);
assert.doesNotMatch(pairMarkup,/>Opex</);
assert.equal(pairProject.headers.at(-1),'Opex');

for(const transparentBackground of [true,false])assert.equal(validateInfographic({format:'portrait',blocks:[{...block,transparentBackground}]}).blocks[0].transparentBackground,transparentBackground);
assert.throws(()=>validateInfographic({format:'portrait',blocks:[{...block,transparentBackground:'true'}]}),/background setting/);
console.log('AI element transparency preserves boolean settings and rejects invalid values.');
