import assert from 'node:assert/strict';
import {validateChartResponse,validateInfographic,generateChart,ensureRequestedBlocks} from '../scripts/chart-ai.mjs';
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
console.log('Infographic AI boundary checks passed: composed layout, geometry, block IDs and composition instructions.');

const cloudResponse={chart:{infographic:{blocks:[{kind:'chart',title:'Word cloud',width:500,height:400,series:0,fontSize:18}]}}};ensureRequestedBlocks(cloudResponse,'Recreate an editable word cloud');assert.equal(cloudResponse.chart.infographic.blocks[0].kind,'wordcloud');assert.equal(cloudResponse.chart.infographic.blocks[0].series,1);
const bounded=validateInfographic({...infographic,blocks:[{...block,x:700,y:1000,width:700,height:300}]});assert.ok(bounded.blocks[0].x+bounded.blocks[0].width<=804);assert.ok(bounded.blocks[0].y+bounded.blocks[0].height<=1036);
