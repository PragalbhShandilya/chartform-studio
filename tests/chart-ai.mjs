import assert from 'node:assert/strict';
import {generateChart,validateChartResponse} from '../scripts/chart-ai.mjs';
const chart={title:'Revenue',subtitle:'Supplied values',type:'bar',headers:['Quarter','Revenue'],rows:[['Q1',24],['Q2',31]],color:'#849cff',background:'#000000',grid:true,legend:true,motion:'none'};
assert.deepEqual(validateChartResponse({message:'Created chart',chart}).chart,chart);
assert.throws(()=>validateChartResponse({message:'Bad',chart:{...chart,rows:[['Q1','alert(1)']]}}),/invalid data/);
assert.throws(()=>validateChartResponse({message:'Bad',chart:{...chart,rows:[['Q1',Infinity]]}}),/invalid data/);
assert.throws(()=>validateChartResponse({message:'Bad',chart:{...chart,headers:['Quarter']}}),/unsupported chart/);
assert.throws(()=>validateChartResponse({message:'Bad',chart:{...chart,color:'url(https://example.com)'}}),/unsupported chart/);
assert.deepEqual(validateChartResponse({message:'Please supply values',chart:null}),{message:'Please supply values',chart:null});
await assert.rejects(()=>generateChart({prompt:'Plot revenue'}),error=>error.status===503);
let request;
const result=await generateChart({prompt:'Plot Q1 24, Q2 31',chart,conversation:[]},{key:'test-only',fetcher:async(url,options)=>{request={url,options,body:JSON.parse(options.body)};return new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({message:'Created',chart})}]}]}),{status:200});}});
assert.equal(result.chart.rows[1][1],31);assert.equal(request.body.store,false);assert.equal(request.body.text.format.strict,true);assert.equal(request.url,'https://api.openai.com/v1/responses');
await assert.rejects(()=>generateChart({prompt:'Plot revenue'},{key:'test-only',fetcher:async()=>new Response('',{status:429})}),error=>error.status===429);
console.log('AI boundary checks passed: validation, missing credentials, structured response parsing, no-store and rate errors (mock provider only).');

await assert.rejects(()=>generateChart({prompt:'Plot revenue'},{key:'test-only',fetcher:async()=>new Response(JSON.stringify({error:{code:'credit_balance_exhausted',type:'insufficient_quota'}}),{status:429})}),error=>error.status===429&&error.message.includes('no available API credits'));

assert.equal(request.body.text.format.schema.properties.chart.anyOf[1].properties.color.pattern,'^#[0-9a-fA-F]{6}$');
