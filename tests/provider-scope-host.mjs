// Exercise the actual bundled hosting Worker and Node bridge. Provider calls
// are intercepted in-process or via a synthetic fetch preloader; never network.
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,copyFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {generateChart} from '../scripts/chart-ai.mjs';
const tmp=mkdtempSync(join(tmpdir(),'chartform-provider-scope-'));
const chart={title:'Forecast',subtitle:'Synthetic',type:'bar',headers:['Quarter','Revenue'],rows:[['Q1',24],['Q2',31]],color:'#849cff',background:'#000000',grid:true,legend:true,motion:'none'};
const dataset={id:'forecast-0',name:'forecast.xlsx · North',columns:chart.headers,rows:chart.rows,rowCount:2,complete:true};
const scoped={prompt:'Use only forecast.xlsx to chart revenue',destination:'new',chart:null,slides:[],conversation:[],datasets:[dataset]};
const provided={message:'Synthetic workbook chart',chart,dataOrigin:'provided',currentDataUse:'none',datasetReferences:['forecast-0'],sources:[],rowSources:[]};
const webSource='https://example.gov/public-data';
const publicResult={message:'Synthetic public chart',chart,dataOrigin:'web',currentDataUse:'none',datasetReferences:[],sources:[{title:'Public data',url:webSource}],rowSources:chart.rows.map(()=>[webSource])};
const evidence={type:'web_search_call',action:{sources:[{url:webSource,title:'Public data'}]}};
const response=(value,observed=[])=>({status:'completed',output:[...observed,{content:[{type:'output_text',text:JSON.stringify(value)}]}]});
const originalFetch=globalThis.fetch;
let captures=[],reply=provided,observed=[];
try{
 execFileSync('python3',['-B','scripts/build_host.py','--output-dir',tmp]);
 const modulePath=join(tmp,'server/index.mjs');copyFileSync(join(tmp,'server/index.js'),modulePath);
 const {default:worker}=await import(pathToFileURL(modulePath));
 globalThis.fetch=async(url,{body})=>{
  assert.equal(url,'https://api.openai.com/v1/responses');
  const request=JSON.parse(body);captures.push(request);
  const result=response(reply,observed);
  return request.stream?new Response('data: '+JSON.stringify({type:'response.completed',response:result})+'\n\n',{headers:{'Content-Type':'text/event-stream'}}):new Response(JSON.stringify(result));
 };
 const invoke=async payload=>{
  const request=new Request('https://synthetic.invalid/api/chart',{method:'POST',headers:{'Content-Type':'application/json','Origin':'https://synthetic.invalid','oai-authenticated-user-id':'synthetic-only'},body:JSON.stringify(payload)});
  const result=await worker.fetch(request,{OPENAI_API_KEY:'test-only',OPENAI_MODEL:'test-model'},{waitUntil:task=>task.catch(()=>{})});
  assert.equal(result.status,200);assert.equal(result.headers.get('Cache-Control'),'no-store');
  return payload.stream?await result.text():await result.json();
 };
 // The signed-in identity header is supplied by the Sites dispatch in
 // production. Here only synthetic platform identities are injected. Missing,
 // empty and ambiguous header values fail before body processing or provider
 // work, even for metadata-only and streaming requests.
 const env={OPENAI_API_KEY:'test-only',OPENAI_MODEL:'test-model'};
 const authRequest=async(path,body,header,method='POST')=>{
  const headers={'Content-Type':'application/json','Origin':'https://synthetic.invalid'};
  if(header!==undefined)headers['oai-authenticated-user-id']=header;
  return worker.fetch(new Request('https://synthetic.invalid'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
 };
 for(const header of [undefined,'','   ','two users','a,b','a'.repeat(513)]){
  for(const body of [scoped,{...scoped,stream:true},{...scoped,prompt:'List columns in forecast.xlsx'}, {...scoped,userId:'synthetic-only'}]){
   const response=await authRequest('/api/chart',body,header);assert.equal(response.status,401);
   assert.equal(response.headers.get('Cache-Control'),'no-store');assert.deepEqual(await response.json(),{error:'Sign in to the Chartform workspace first'});
  }
  const status=await authRequest('/api/status',undefined,header,'GET');assert.equal(status.status,401);assert.equal((await status.json()).ready,undefined);
 }
 const duplicateHeaders=new Headers({'oai-authenticated-user-id':'synthetic-first'});duplicateHeaders.append('oai-authenticated-user-id','synthetic-second');
 const duplicateRequest=new Request('https://synthetic.invalid/api/chart',{method:'POST',headers:duplicateHeaders,body:JSON.stringify(scoped)});
 assert.equal((await worker.fetch(duplicateRequest,env)).status,401);assert.equal(duplicateRequest.bodyUsed,false);
 const unreadRequest=new Request('https://synthetic.invalid/api/chart',{method:'POST',body:JSON.stringify({...scoped,prompt:'List columns in forecast.xlsx'})});
 assert.equal((await worker.fetch(unreadRequest,env)).status,401);assert.equal(unreadRequest.bodyUsed,false);
 assert.deepEqual(captures,[],'Missing or malformed identity must never reach the provider or metadata handler');
 const status=await authRequest('/api/status',undefined,'synthetic-only','GET');assert.equal(status.status,200);assert.deepEqual(await status.json(),{ready:true,transcriptionReady:true});
 // Rejected requests did not consume any signed-in rate budget. Existing
 // origin and body length checks remain ahead of provider execution.
 const otherOrigin=await worker.fetch(new Request('https://synthetic.invalid/api/chart',{method:'POST',headers:{origin:'https://elsewhere.invalid','oai-authenticated-user-id':'synthetic-only'},body:JSON.stringify(scoped)}),env);assert.equal(otherOrigin.status,403);
 const tooLarge=await worker.fetch(new Request('https://synthetic.invalid/api/chart',{method:'POST',headers:{'oai-authenticated-user-id':'synthetic-only','content-length':'200001'},body:'{}'}),env);assert.equal(tooLarge.status,413);
 assert.equal((await invoke(scoped)).dataOrigin,'provided');
 assert.deepEqual(JSON.parse(captures[0].input).datasets,[dataset]);assert.equal(JSON.parse(captures[0].input).chart,undefined);
 assert.ok(!captures[0].tools.some(tool=>tool.type==='web_search'));assert.equal(captures[0].include,undefined);
 assert.equal(captures[0].store,false);
 const stream=await invoke({...scoped,stream:true});assert.match(stream,/event: done/);assert.match(stream,/Synthetic workbook chart/);assert.doesNotMatch(stream,/event: error/);
 assert.ok(!captures[1].tools.some(tool=>tool.type==='web_search'));
 // Independently reproduced cases: deny research before recognizing the
 // public benchmark/official-figures terms, and treat inline private data as
 // private despite the absence of a structured uploaded dataset.
 for(const prompt of ['Chart forecast.xlsx without a public benchmark','Chart forecast.xlsx but avoid official figures']){
  const result=await invoke({...scoped,prompt});assert.equal(result.dataOrigin,'provided');
  assert.ok(!captures.at(-1).tools.some(tool=>tool.type==='web_search'));assert.equal(captures.at(-1).include,undefined);
 }
 const inlinePrivate={prompt:'Chart these confidential internal values: Q1 24, Q2 31.',destination:'new',chart:null,slides:[],conversation:[]};
 reply={...provided,datasetReferences:[]};assert.equal((await invoke(inlinePrivate)).dataOrigin,'provided');
 assert.equal(captures.at(-1).tools,undefined);assert.equal(captures.at(-1).include,undefined);reply=provided;

 const before=captures.length;const metadata=await invoke({...scoped,prompt:'List columns in forecast.xlsx without reading values'});
 assert.match(metadata.message,/Quarter, Revenue/);assert.equal(captures.length,before);
 reply={...provided,dataOrigin:'mixed',sources:publicResult.sources,rowSources:publicResult.rowSources};observed=[evidence];
 const denied=await invoke(scoped);assert.equal(denied.dataOrigin,'clarification');assert.equal(denied.chart,null);
 const mixed=await invoke({...scoped,prompt:'Chart forecast.xlsx with a public benchmark'});assert.equal(mixed.dataOrigin,'mixed');assert.ok(captures.at(-1).tools.some(tool=>tool.type==='web_search'));
 reply=publicResult;const publicChart=await invoke({prompt:'Chart the public population statistics',destination:'new',chart:null,slides:[],conversation:[]});assert.equal(publicChart.dataOrigin,'web');assert.ok(captures.at(-1).tools.some(tool=>tool.type==='web_search'));
 // A meeting appearance-only request must use the smaller, exact schema
 // in the compiled hosted Worker as well as the source module.
 const meeting={meetingRevision:true,prompt:'Propose a clearer title',chart,slides:[{id:'other-slide'}],datasets:[dataset],conversation:[{role:'user',message:'Private previous message'}]};
 reply={message:'Title proposal',chart:null,dataOrigin:'provided',currentDataUse:'unchanged',sources:[],rowSources:[],datasetReferences:[],referenceSlides:[],pointStylesOnly:false,pointStyleEdits:[],overlayEdits:[],
  appearanceEdits:[{blockId:'',field:'title',value:'Updated title'}]};
 observed=[];
 let directRequest;
 const directMeeting=await generateChart(meeting,{key:'test-only',model:'test-model',fetcher:async(url,{body})=>{
  assert.equal(url,'https://api.openai.com/v1/responses');directRequest=JSON.parse(body);return new Response(JSON.stringify(response(reply)));
 }});
 const hostedMeeting=await invoke(meeting);
 assert.deepEqual(hostedMeeting,directMeeting);assert.deepEqual(captures.at(-1),directRequest);
 const meetingFormat=directRequest.text.format,fullFormat=captures[0].text.format;
 assert.equal(meetingFormat.name,'chartform_meeting_revision');assert.equal(meetingFormat.strict,true);
 assert.deepEqual(meetingFormat.schema.required,fullFormat.schema.required);
 assert.deepEqual(meetingFormat.schema.properties.appearanceEdits,fullFormat.schema.properties.appearanceEdits);
 assert.equal(meetingFormat.schema.properties.chart.type,'null');assert.equal(meetingFormat.schema.properties.sources.maxItems,0);
 assert.equal(meetingFormat.schema.properties.overlayEdits.maxItems,0);
 assert.equal(directRequest.tools,undefined);assert.equal(directRequest.include,undefined);assert.equal(directRequest.store,false);
 assert.deepEqual(JSON.parse(directRequest.input).chart.rows,[]);assert.deepEqual(JSON.parse(directRequest.input).slides,[]);
 assert.equal(JSON.parse(directRequest.input).datasets,undefined);assert.deepEqual(JSON.parse(directRequest.input).conversation,[]);
 const meetingStream=await invoke({...meeting,stream:true});assert.match(meetingStream,/event: done/);assert.match(meetingStream,/Updated title/);assert.doesNotMatch(meetingStream,/event: error/);
 assert.deepEqual(captures.at(-1).text.format,meetingFormat);
 assert.ok(!JSON.stringify(captures.at(-1)).includes('Private previous message'));
 // Same actual bridge file that Python starts, in a fresh process with only a
 // test provider key; an injected mock fetch makes external calls impossible.
 const bridge=(payload,expectCall,model='test-model')=>{
  const expectedDatasets=payload.datasets,fixture=expectedDatasets?provided:{...provided,datasetReferences:[]};
  const code=`import assert from 'node:assert/strict';globalThis.fetch=async(url,opts)=>{assert.equal(url,'https://api.openai.com/v1/responses');assert.equal(${expectCall},true,'Unexpected provider call');const body=JSON.parse(opts.body),input=JSON.parse(body.input);assert.equal(body.model,${JSON.stringify(model)});assert.deepEqual(body.reasoning,${JSON.stringify(model.startsWith('gpt-6-')?{effort:expectedDatasets?'medium':'high'}:null)}||undefined);assert.equal(body.store,false);assert.equal(body.text.format.strict,true);assert.ok(!body.tools?.some(t=>t.type==='web_search'));assert.equal(body.include,undefined);assert.deepEqual(input.datasets,${JSON.stringify(expectedDatasets)});return new Response(${JSON.stringify(JSON.stringify(response(fixture)))})};`;
  const preload='data:text/javascript,'+encodeURIComponent(code);
  const run=spawnSync(process.execPath,['--import',preload,'scripts/ai_bridge.mjs'],{encoding:'utf8',input:JSON.stringify(payload),env:{OPENAI_API_KEY:'test-only',OPENAI_MODEL:model,PATH:process.env.PATH}});
  assert.equal(run.status,0);assert.equal(run.stderr,'');const output=JSON.parse(run.stdout.trim().split('\n').at(-1));assert.equal(output.event,'done');return output.data;
 };
 // Compare the actual configured Worker request for synthetic reasoning-capable IDs.
 // Use isolated fake identities; never read model or credential values from the environment.
 reply=provided;observed=[];
 let configuredContract;
 for(const model of ['gpt-6-luna','gpt-6-candidate']){
  const request=new Request('https://synthetic.invalid/api/chart',{method:'POST',headers:{'Content-Type':'application/json','Origin':'https://synthetic.invalid','oai-authenticated-user-id':'model-'+model},body:JSON.stringify({...scoped,stream:true})});
  const response=await worker.fetch(request,{OPENAI_API_KEY:'test-only',OPENAI_MODEL:model},{waitUntil:task=>task.catch(()=>{})});
  assert.equal(response.status,200);const stream=await response.text();assert.match(stream,/event: done/);assert.doesNotMatch(stream,/event: error/);
  const {model:selectedModel,...contract}=captures.at(-1);assert.equal(selectedModel,model);assert.deepEqual(contract.reasoning,{effort:'medium'});assert.equal(contract.store,false);assert.equal(contract.text.format.strict,true);
  assert.deepEqual(contract.tools.map(t=>t.type),['code_interpreter']);assert.equal(contract.include,undefined);assert.deepEqual(JSON.parse(contract.input).datasets,[dataset]);
  if(configuredContract)assert.deepEqual(contract,configuredContract);else configuredContract=contract;
  assert.equal(bridge(scoped,true,model).dataOrigin,'provided');
  assert.match(bridge({...scoped,prompt:'List columns in forecast.xlsx without reading values'},false,model).message,/Quarter, Revenue/);
 }
 assert.equal(bridge(scoped,true).dataOrigin,'provided');
 for(const prompt of ['Chart forecast.xlsx without a public benchmark','Chart forecast.xlsx but avoid official figures'])assert.equal(bridge({...scoped,prompt},true).dataOrigin,'provided');
 assert.equal(bridge(inlinePrivate,true).dataOrigin,'provided');
 assert.match(bridge({...scoped,prompt:'List columns in forecast.xlsx without reading values'},false).message,/Quarter, Revenue/);
 console.log('PASS: production bundled Worker and Node bridge: exact scoped model payload, streaming/nonstreaming, metadata stays local, unapproved evidence denied, explicit mixed and public-only tools, no network.');
}finally{globalThis.fetch=originalFetch;rmSync(tmp,{recursive:true,force:true})}
