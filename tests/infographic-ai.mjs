// Validate AI layouts at the boundary between model output and the native infographic renderer.
import assert from 'node:assert/strict';
import {validateChartResponse,validateInfographic,generateChart,ensureRequestedBlocks,applyRequestedMotion,referenceAssetSnaps,referenceRegionContext} from '../scripts/chart-ai.mjs';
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
// Resolve series by header before checking formula direction and animation options.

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
// Stress a dense image reconstruction near the editable block limit.

const {default: studioInfographics}=await import('../infographics.js');
const expectedMaxBlocks=80;
const infographicSchema=request.text.format.schema.properties.chart.anyOf[1].properties.infographic.anyOf[1];
const denseBlocks=infographicSchema.properties.blocks;
assert.equal(denseBlocks.maxItems,expectedMaxBlocks);
assert.equal(studioInfographics.maxBlocks,expectedMaxBlocks);
assert.equal(denseBlocks.items.additionalProperties,false);
for(const key of ['crop','fontFamily','fontWeight','textAlign']){
 assert.ok(denseBlocks.items.required.includes(key));
 assert.deepEqual(denseBlocks.items.properties[key].anyOf[0],{type:'null'});
}
const cropSchema=denseBlocks.items.properties.crop.anyOf[1];
assert.equal(cropSchema.additionalProperties,false);
assert.deepEqual(cropSchema.required,['x','y','width','height']);
const sourceCrop={x:63,y:36,width:16,height:12};
const icon={...block,id:'source-icon',kind:'image',body:'reference',crop:sourceCrop,x:440,y:650,width:72,height:56,transparentBackground:true};
const dense={format:'portrait',blocks:[
 ...Array.from({length:expectedMaxBlocks-1},(_,i)=>({...block,id:'text-'+i,body:'$4.5 M+',fontWeight:700,textAlign:'center'})),icon,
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
assert.equal(studioInfographics.normalize({format:'portrait',blocks:[{...block,fontFamily:'unknown'}]}).blocks[0].fontFamily,undefined);
assert.throws(()=>validateInfographic({format:'portrait',blocks:[{...block,fontFamily:'unknown'}]}),/invalid infographic font/);
assert.throws(()=>validateInfographic({format:'portrait',blocks:[{...icon,fontFamily:'condensed'}]}),/invalid infographic font/);
const withFont=validateInfographic({format:'portrait',blocks:[{...block,fontFamily:'condensed',body:'FUNDING IN 2024',width:400,height:38,fontSize:48}]});
assert.equal(studioInfographics.normalize(JSON.parse(JSON.stringify(withFont))).blocks[0].fontFamily,'condensed');
const fontMarkup=studioInfographics.render({...chart,infographic:withFont},()=>assert.fail('Static text has no chart panels'));
assert.match(fontMarkup,/<style>@font-face\{font-family:'Chartform Condensed';src:url\(data:font\/ttf;base64,AAEAAA/);
assert.match(fontMarkup,/font-family="Chartform Condensed,Impact,Haettenschweiler,sans-serif"[^>]*><text[^>]*font-size="48"[^>]*>FUNDING IN 2024<\/text>/);
const tightHeadline={...withFont,blocks:[{...withFont.blocks[0],body:'INDIAN STARTUP FUNDING:',width:400,height:38,fontSize:48}]};
const tightHeadlineSvg=studioInfographics.render({...chart,infographic:tightHeadline},()=> '');
assert.match(tightHeadlineSvg,/font-size="48"[^>]*>INDIAN STARTUP FUNDING:<\/text>/);
const longWord={...withFont,blocks:[{...withFont.blocks[0],body:'BENGALURU',width:100,height:38,fontSize:48}]};
const longWordSvg=studioInfographics.render({...chart,infographic:longWord},()=> '');
const fittedSize=Number(longWordSvg.match(/<text[^>]*font-size="([^"]+)/)[1]);
assert.ok(fittedSize*3.537<=84,'A long condensed word must fit its actual glyph advances');
const defaultFontMarkup=studioInfographics.render(chart,()=>assert.fail('Static text has no chart panels'));
assert.doesNotMatch(defaultFontMarkup,/@font-face|Chartform Condensed/);
const roundPhoto={...icon,id:'round-photo',imageClip:'circle'};
const roundPage=validateInfographic({format:'portrait',blocks:[roundPhoto]});
assert.equal(studioInfographics.normalize(roundPage).blocks[0].imageClip,'circle');
assert.match(studioInfographics.render({...chart,referenceImage:'data:image/png;base64,dGVzdA==',infographic:roundPage},()=>''),/<clipPath id="info-image-clip-round-photo-[0-9-]+"><ellipse/);
assert.throws(()=>validateInfographic({format:'portrait',blocks:[{...roundPhoto,imageClip:'star'}]}),/invalid image clip/);
const normalizedIcon=studioInfographics.normalize(transmitted).blocks.at(-1);
assert.deepEqual(normalizedIcon.crop,sourceCrop);
assert.equal(normalizedIcon.width,72);
const movedIcon={...normalizedIcon,x:90,y:640,width:84};
const cropMarkup=studioInfographics.render({...chart,referenceImage:'data:image/png;base64,dGVzdA==',
 infographic:{format:'portrait',blocks:[transmitted.blocks[0],movedIcon]}},()=>'<svg></svg>',{editable:true});
assert.match(cropMarkup,/x="90" y="640" width="84" height="56" viewBox="63 36 16 12"/);
assert.match(cropMarkup,/text-anchor="middle".*font-weight="700"[^>]*>\$4\.5 M\+<\/text>/);
assert.match(cropMarkup,/data-info-drag="source-icon"/);
console.log('Dense reference reconstruction preserves the 80th editable block, exact typography and independent source crops.');
// Allow a poster with static text and no data rows.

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
// Compare source percentages with positions on the destination canvas.

const sourceBounds={x:60,y:45,width:10,height:8};
const completeBounds={x:60,y:44,width:11,height:9};
const sourceRegions=[{id:1,...completeBounds},{id:1,...sourceBounds},{id:2,...completeBounds,x:95},{id:3,x:4,y:5,width:2,height:2,edge:true}];
const sourceCard={...cards[0],x:40,y:30,width:35,height:24,crop:null};
const sourceIcon={...icon,...sourceBounds,crop:null};
const sourcePoster={...poster,infographic:{format:'square',blocks:[sourceCard,sourceIcon]}};
const geometryRequests=[];
const mappedPoster=await generateChart({
 prompt:'Recreate the attached infographic',image:'data:image/png;base64,dGVzdA==',
 referenceImageSize:{width:1000,height:1400},referenceRegions:sourceRegions,outputMode:'infographic',
},{
 key:'test-only',
 fetcher:async(_url,options)=>{
  const request=JSON.parse(options.body);
  geometryRequests.push(request);
  const chart=geometryRequests.length===1?{...sourcePoster,infographic:{...sourcePoster.infographic,
   blocks:[sourceCard,{...sourceIcon,x:95}],
  }}:sourcePoster;
  return new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',
   text:JSON.stringify({message:'Recreated.',chart,dataOrigin:'provided',sources:[],rowSources:[]})}]}]}));
 },
});
assert.equal(geometryRequests.length,2);
const referenceContext=JSON.parse(geometryRequests[0].input[0].content[0].text);
assert.deepEqual(referenceContext.referenceLayout,{width:1000,height:1400,format:'portrait'});
assert.deepEqual(referenceContext.referenceRegions,[sourceRegions[0]]);
const blockGeometrySchema=geometryRequests[0].text.format.schema.properties.chart.anyOf[1].properties.infographic.anyOf[1].properties.blocks.items;
assert.deepEqual(blockGeometrySchema.anyOf[0].properties.width,{type:'number',minimum:0,maximum:100});
for(const variant of blockGeometrySchema.anyOf){
 assert.deepEqual(Object.keys(variant.properties),variant.required);
 assert.equal(Object.hasOwn(variant.properties,'stroke'),variant.properties.kind.enum[0]==='shape');
 assert.ok(Object.values(variant.properties).every(Boolean));
}
assert.match(JSON.parse(geometryRequests[1].input[0].content[0].text).validationFeedback,/Invalid source image bounds/);
assert.equal(mappedPoster.chart.infographic.format,'portrait');
const [mappedCard,mappedIcon]=mappedPoster.chart.infographic.blocks;
assert.deepEqual(mappedIcon.crop,completeBounds);
const scale=(1060-48)/1400;
assert.ok(Math.abs(mappedCard.y-(24+420*scale))<1e-8);
assert.ok(Math.abs(mappedIcon.x-((820-1000*scale)/2+600*scale))<1e-8);
assert.ok(Math.abs(mappedIcon.width/mappedIcon.height-110/126)<1e-8);
assert.ok(Math.abs(mappedCard.fontSize-sourceCard.fontSize*scale)<1e-8);
assert.equal(sourceIcon.crop,null);
assert.equal(referenceAssetSnaps([sourceIcon,{...sourceIcon}],sourceRegions.slice(0,1)).size,0);
assert.equal(referenceAssetSnaps([sourceIcon],[sourceRegions[0],{id:2,x:65,y:44,width:11,height:9}]).size,0);
assert.equal(referenceAssetSnaps([{...sourceIcon,kind:'text'}],sourceRegions.slice(0,1)).size,0);
assert.equal(referenceAssetSnaps([sourceIcon],[{id:2,x:90,y:44,width:9,height:9}]).size,0);
const logo={...sourceIcon,x:80,y:3,width:10,height:6};
const digit={id:4,x:88,y:4,width:3,height:4,edge:true};
assert.deepEqual(referenceAssetSnaps([logo],referenceRegionContext([digit])).get(logo),{x:80,y:3,width:11.5,height:6});
assert.equal(referenceAssetSnaps([logo,{kind:'text',x:90,y:4,width:3,height:4}],[digit]).size,0);
assert.equal(referenceAssetSnaps([logo],[digit,{...digit,id:5,y:3}]).size,0);
assert.equal(studioInfographics.normalize({format:'portrait',blocks:[{...sourceIcon,width:24,height:16}]}).blocks[0].width,24);
console.log('Reference geometry uses a uniform source-to-canvas transform, and invalid source bounds receive a repair pass.');
// Match Studio calculations when the model supplies incomplete metric settings.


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
// Treat transparency as a boolean, including an explicit false.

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
// Carry vector styling through the response validator.

const outlinedFrame={...block,id:'frame',kind:'shape',shapeType:'rectangle',x:40,y:40,width:720,height:900,
 transparentBackground:true,stroke:'#771833',strokeWidth:1.25,cornerRadius:0};
const divider={...outlinedFrame,id:'divider',shapeType:'line',x:84,y:160,width:620,height:1,cornerRadius:null,strokeWidth:.75};
const verticalRule={...divider,id:'rule',x:112,y:180,width:1,height:75};
const thinStrip={...outlinedFrame,id:'thin-strip',x:84,y:200,width:620,height:1,transparentBackground:false,strokeWidth:0,fill:'#B6AEA5'};
const thinStripPage=validateInfographic({format:'portrait',blocks:[thinStrip]});
assert.equal(studioInfographics.normalize(thinStripPage).blocks[0].height,1);
assert.match(studioInfographics.render({...chart,rows:[],infographic:thinStripPage},()=>''),/width="620" height="1"/);
const ellipse={...outlinedFrame,id:'ellipse',shapeType:'ellipse',x:50,y:250,width:160,height:80,cornerRadius:null};
const quarter={...outlinedFrame,id:'quarter',shapeType:'quarterCircle',x:340,y:250,width:90,height:90,
 transparentBackground:false,fill:'#771833',strokeWidth:0,cornerRadius:null};
const shapes={format:'portrait',blocks:[outlinedFrame,divider,verticalRule,ellipse,quarter]};
const savedShapes=JSON.parse(JSON.stringify(validateInfographic(structuredClone(shapes))));
assert.equal(studioInfographics.normalize(savedShapes).blocks[1].height,1);
assert.equal(studioInfographics.normalize(savedShapes).blocks[2].width,1);
const shapeSvg=studioInfographics.render({...chart,rows:[],infographic:savedShapes},()=>assert.fail('No chart panels'));
assert.match(shapeSvg,/<rect x="40" y="40" width="720" height="900" rx="0" data-info-shape="rectangle" fill="none" stroke="#771833" stroke-width="1.25"\/>/);
assert.match(shapeSvg,/<line x1="84" y1="160.5" x2="704" y2="160.5" data-info-shape="line" fill="none" stroke="#771833" stroke-width="0.75"\/>/);
assert.match(shapeSvg,/<line x1="112.5" y1="180" x2="112.5" y2="255"/);
assert.match(shapeSvg,/<ellipse cx="130" cy="290" rx="80" ry="40" data-info-shape="ellipse"/);
assert.match(shapeSvg,/<path d="M430,250 A90,90 0 0 0 340,340 H430 Z" data-info-background="" data-info-shape="quarterCircle" fill="#771833"\/>/);
for(const invalid of [{shapeType:'star'},{stroke:'url(foo)'},{strokeWidth:25},{cornerRadius:-1},{kind:'text'}]){
 assert.throws(()=>validateInfographic({format:'portrait',blocks:[{...outlinedFrame,...invalid}]}),/invalid infographic shape styling/);
}
for(const key of ['shapeType','stroke','strokeWidth','cornerRadius']){
 assert.ok(denseBlocks.items.required.includes(key));
 assert.deepEqual(denseBlocks.items.properties[key].anyOf[0],{type:'null'});
}
assert.deepEqual(denseBlocks.items.properties.shapeType.anyOf[1].enum,studioInfographics.shapeTypes);
console.log('Native vector frame, hairline, ellipse and quarter-circle styles survive validation and project export.');

const outsideRoundProject={...chart,rows:[['A',60],['B',40]],headers:['Category','Value'],legend:false,infographic:{format:'portrait',blocks:[{...block,id:'outside-round',kind:'chart',chartType:'donut',title:'',height:400,chartOptions:{dataLabels:true,dataLabelPosition:'outsideEnd',dataLabelContent:'categoryShare',legend:false}}]}};
const outsideRoundSvg=studioInfographics.render(outsideRoundProject,mini=>{assert.equal(mini.dataLabelContent,'categoryShare');return '<svg width="820" height="480" viewBox="0 0 820 480"><text>Outside labels</text></svg>';});
assert.doesNotMatch(outsideRoundSvg,/viewBox="250 106 320 320"/);
assert.match(outsideRoundSvg,/viewBox="20 84 790 396"/);

// Reference-only settings must survive provider schema, validation and native rendering.
{
 const fields=kind=>blockGeometrySchema.anyOf.find(v=>v.properties.kind.enum[0]===kind).properties;
 for(const [kind,keys] of Object.entries({chart:['splitScale','profileLogos'],flow:['flowSpread'],table:['tableCentered','tableAltFirst']})){
  for(const key of keys)assert.equal(fields(kind)[key].type,'boolean');
 }
 const caption={...block,body:'{{cell:0:1:2}}%',fontSize:136,width:550,height:190};
 const data={...chart,headers:['Owner','Stake'],rows:[['A',20.13]],infographic:{format:'portrait',blocks:[caption]}};
 const result=validateChartResponse({message:'Drawn',chart:structuredClone(data)},null,{imageRecreation:true}).chart;
 const draw=()=>studioInfographics.render(result,()=>assert.fail());
 assert.match(draw(),/20\.13%/);
 result.rows[0][1]=8;
 assert.match(draw(),/8\.00%/);
 result.rows=[];
 assert.doesNotMatch(draw(),/8\.00%/);
 caption.body='{{cell:20:1:2}}%';
 assert.throws(()=>validateChartResponse({message:'Drawn',chart:data},null,{imageRecreation:true}),/Invalid linked caption/);
}

// A native data table or ranking must remain visible after editing the values.
{
 const {checkReferenceLayers,bindInfographicColumns}=await import('../scripts/chart-ai.mjs');
 const chart={headers:['Company','Before','After'],rows:[['A',100,125],['B',-3,5],['C',3,4],['D',-4,3]],infographic:{blocks:[]}};
 const table={kind:'table',x:20,y:30,width:600,height:420,tableHideFirstColumnText:true};
 chart.infographic.blocks=[table];
 checkReferenceLayers(chart);
 assert.equal(table.tableHideFirstColumnText,false);
 chart.infographic.blocks.push(...Array.from({length:4},()=>({kind:'text',body:'25',x:330,y:120,width:80,height:30})));
 assert.throws(()=>checkReferenceLayers(chart),/duplicate static/);
 chart.infographic.blocks=Array.from({length:4},()=>({kind:'shape',shapeType:'rectangle',width:120,height:20}));
 assert.throws(()=>checkReferenceLayers(chart),/no native marks/);
 const panel={kind:'chart',chartType:'bar',series:0,chartColumns:['Before','After'],changeBadges:[{rowIndex:0,percent:25}]};
 chart.infographic.blocks=[panel];
 bindInfographicColumns(chart);
 assert.deepEqual(panel.chartOptions.changeBadges,[{category:'A',before:100,after:125,percent:25}]);
 panel.changeBadges.push({rowIndex:0,percent:25});
 assert.throws(()=>bindInfographicColumns(chart),/distinct numeric row/);
}

// A disabled optional axis is harmless on a bar chart. Active secondary axes still require combo charts.
{
 const ordinary={...chart,type:'bar',comboSecondaryAxis:false,secondaryTitle:'',secondaryMin:null,secondaryMax:null};
 const result=validateChartResponse({message:'Drawn',chart:ordinary});
 assert.equal(result.chart.comboSecondaryAxis,undefined);
 assert.throws(()=>validateChartResponse({message:'Drawn',chart:{...ordinary,secondaryMin:0}}),/secondaryMin/);
}

// Blind reread keeps the first values, flags uncertainty and avoids a paid call for small diagrams.
{
 const {auditReferenceNumbers}=await import('../scripts/chart-ai.mjs');
 const rows=Array.from({length:10},(_,i)=>['Firm '+i,11.59+i]);
 const result={chart:{headers:['Name','Market cap'],rows},message:'Recreated.'};
 let calls=0,blind;
 const fetcher=async(url,options)=>{
  calls++;blind=!options.body.includes('11.59');
  const values=rows.map(([,v],i)=>[i===0?11.5:v]);
  return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({values})}]}]});
 };
 await auditReferenceNumbers(result,'test-image',{fetcher});
 assert.ok(blind);
 assert.match(result.message,/Firm 0 .*11.59 vs 11.5/);
 assert.equal(rows[0][1],11.59);
 await auditReferenceNumbers({chart:{rows:[]}},'test-image',{fetcher});
 assert.equal(calls,1);
}

// A redundant font on the generation total used to lose an entire researched visual.
{
 const blocks=[{...block,id:'generation-total',kind:'metric',fontFamily:'condensed'},
  {...block,id:'heading',fontFamily:'condensed',y:120}];
 const generated=validateChartResponse({message:'Built',chart:{...chart,infographic:{...infographic,blocks}}}).chart;
 assert.equal(generated.infographic.blocks[0].fontFamily,undefined);
 assert.equal(generated.infographic.blocks[1].fontFamily,'condensed');
 assert.deepEqual(generated.rows,chart.rows);
}

// Shared model schema can return rotation:0 on a non-rotatable block.
{
 const {prepareGeneratedVisual}=await import('../scripts/chart-ai.mjs');
 const result=prepareGeneratedVisual({message:'Budget',chart:{...chart,infographic:{...infographic,blocks:[
  {...block,id:'heading',rotation:15},{...block,id:'budget',kind:'chart',rotation:0,y:130}
 ]}}},{fresh:true});
 const [heading,panel]=validateChartResponse(result).chart.infographic.blocks;
 assert.equal(heading.rotation,15);
 assert.equal(panel.rotation,undefined);
}
