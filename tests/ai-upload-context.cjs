// Test actual client preflight and outbound request serialization with
// synthetic data only. Never call a hosted AI provider.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const section=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end));
const fixtures=()=>new Map([
 ['forecast.xlsx',{tables:[{name:'forecast.xlsx · North',synthetic:'FORECAST_NORTH_100'},{name:'forecast.xlsx · South',synthetic:'FORECAST_SOUTH_200'}]}],
 ['unrelated.xlsx',{tables:[{name:'unrelated.xlsx · Confidential',synthetic:'UNRELATED_PRIVATE_77331'}]}],
 ['prior.pptx',{report:[{text:'Prior approved reference'}]}],
 ['other.docx',{report:[{text:'UNRELATED_REPORT_98211'}]}],
 ['a/Regional.csv',{tables:[{name:'a/Regional.csv',synthetic:'REGION_A_10'}]}],
 ['b/Regional.csv',{tables:[{name:'b/Regional.csv',synthetic:'REGION_B_20'}]}],
]);
function fixture(){
 const datasetFiles=fixtures(),chatHistory=[],calls=[],sent=[],progress=[];
 const signal=new AbortController().signal;
 const context=vm.createContext({
  datasetFiles,chatHistory,location:{hostname:'synthetic.local'},maxProjectSlides:30,
  state:{},slideDeck:[],editingInfoChart:false,
  requireAppliedChartDrafts:()=>{},isBlankAIConversation:()=>false,
  waitForDatasetImports:async()=>calls.push({type:'wait'}),
  datasetRequest:async(action,{request})=>{
   assert.equal(action,'aiContext');calls.push({type:'worker',refs:JSON.parse(JSON.stringify(request.tables))});
   return request.tables.map((ref,index)=>{
    const table=datasetFiles.get(ref.path).tables[ref.table];
    return {id:'dataset-'+index,name:table.name,columns:['Category','Value'],rows:[['Sample',table.synthetic]],rowCount:1,complete:true};
   });
  },
  // Intercept the actual request body before forwarding. Abort after capture,
  // so no chart state or real provider can be touched.
  fetch:async(url,options)=>{assert.equal(url,'/api/chart');sent.push(options.body);throw Error('SYNTHETIC_INTERCEPT');},
  aiRequestPayload:(prompt,newSlide,datasets)=>({prompt,chart:null,datasets,slides:[],destination:newSlide?'new':'current'}),
 });
 vm.runInContext(section('function uploadedSourcePrompt(','function enqueueDatasets(')+
  section('async function aiUploadedDatasetContext(','function compactAIConversation(')+
  section('async function generateAIDeck(','async function hostedChartAssistant('),context);
 // The full hosted assistant defines subsequent local functions. Extract just
 // its body through the next actual top-level function boundary.
 const start=source.indexOf('async function hostedChartAssistant(');
 const next=source.indexOf('\nconst docks=',start);
 vm.runInContext(source.slice(start,next),context);
 return {context,datasetFiles,chatHistory,calls,sent,progress,signal};
}
const normalize=value=>JSON.parse(JSON.stringify(value));
const paths=(f)=>f.calls.filter(call=>call.type==='worker').at(-1)?.refs;
(async()=>{
 const f=fixture(),{context,signal,progress,sent,datasetFiles,chatHistory}=f;
 const report=prompt=>normalize(context.reportContext(prompt));
 const data=async prompt=>normalize(await context.aiUploadedDatasetContext(prompt,signal,msg=>progress.push(msg)));
 assert.equal((await data('Hi')).length,0);
 assert.equal((await data('Create a chart of global inflation from https://example.org/latest.csv')).length,0);
 assert.equal(f.calls.length,0);
 assert.equal((await data('Use only forecast.xlsx for a chart')).length,2);
 assert.deepEqual(paths(f),[{path:'forecast.xlsx',table:0},{path:'forecast.xlsx',table:1}]);
 assert.equal((await data('Use forecast.xlsx sheet North')).length,1);
 assert.deepEqual(paths(f),[{path:'forecast.xlsx',table:0}]);
 assert.equal((await data('Use North sheet')).length,1);
 assert.deepEqual(paths(f),[{path:'forecast.xlsx',table:0}]);
 assert.equal((await data('Use forecast.xlsx · South')).length,1);
 assert.deepEqual(paths(f),[{path:'forecast.xlsx',table:1}]);
 assert.equal((await data('Use only a/Regional.csv')).length,1);
 assert.deepEqual(paths(f),[{path:'a/Regional.csv',table:0}]);
 await assert.rejects(()=>data('Use Regional.csv'),/matches more than one file/);
 await assert.rejects(()=>data('Use forecast.xlsx sheet Missing'),/requested worksheet/);
 await assert.rejects(()=>data('Use missing.xlsx'),/could not match a named upload/);
 await assert.rejects(()=>data('Use uploaded spreadsheets'),/Several uploads match/);
 const all=await data('Use all uploaded spreadsheets');
 assert.equal(all.length,5);
 assert.ok(all.every(item=>!item.name.endsWith('.pptx')));
 const filtered=await data('Use all uploaded CSV files');
 assert.deepEqual(filtered.map(item=>item.name),['a/Regional.csv','b/Regional.csv']);
 assert.equal((await data('Use only forecast.xlsx, update all charts and both totals')).length,2);
 assert.equal((await data('Use only forecast.xlsx, not unrelated.xlsx')).length,2);
 assert.equal((await data('Use all uploaded spreadsheets except unrelated.xlsx')).length,4);
 assert.deepEqual((await data('Use forecast.xlsx sheets North and South')).map(t=>t.name),['forecast.xlsx · North','forecast.xlsx · South']);
 await assert.rejects(()=>data('Use forecast.xlsx sheets North and Missing'),/requested worksheet/);
 await assert.rejects(()=>data('Use forecast.xlsx first sheet'),/exact worksheet/);
 assert.deepEqual((await data('Compare forecast.xlsx and unrelated.xlsx. Actually use only forecast.xlsx')).map(t=>t.name),['forecast.xlsx · North','forecast.xlsx · South']);
 await assert.rejects(()=>data('Use only forecast.xlsx. Also use unrelated.xlsx'),/then names a different source/);
 await assert.rejects(()=>data('Use all uploaded spreadsheets except missing worksheet'),/requested worksheet|identify the upload/);
 assert.deepEqual((await data('Use all uploaded CSV files and all uploaded reports')).map(t=>t.name),['a/Regional.csv','b/Regional.csv']);
 assert.deepEqual(report('Use all uploaded CSV files and all uploaded reports').map(t=>t.name),['prior.pptx','other.docx']);
 assert.deepEqual(await data('How do I use the uploaded spreadsheet?'),[]);
 const beforeDuplicate=datasetFiles.get('unrelated.xlsx').tables;
 datasetFiles.get('unrelated.xlsx').tables=[...beforeDuplicate,{name:'unrelated.xlsx · North',synthetic:'UNRELATED_NORTH'}];
 await assert.rejects(()=>data('Use North sheet'),/multiple uploads/);
 assert.deepEqual((await data('Use forecast.xlsx sheet North')).map(t=>t.name),['forecast.xlsx · North']);
 datasetFiles.get('unrelated.xlsx').tables=beforeDuplicate;
 datasetFiles.set('folder/December forecast.xlsx',{tables:[{name:'folder/December forecast.xlsx · Sales data',synthetic:'DEC_FORECAST'}]});
 assert.deepEqual((await data('Use only December forecast.xlsx sheet Sales data.')).map(t=>t.name),['folder/December forecast.xlsx · Sales data']);
 datasetFiles.delete('folder/December forecast.xlsx');
 await assert.rejects(()=>data('Use only forecast.xlsx and all uploaded spreadsheets'),/both “only” and “all”/);
 chatHistory.push({role:'user',message:'Use only forecast.xlsx sheet South'},{role:'assistant',message:'Failed.'},{role:'user',message:'Retry'});
 assert.equal((await data('Retry')).length,1);
 assert.deepEqual(paths(f),[{path:'forecast.xlsx',table:1}]);
 assert.deepEqual(report('Refresh prior.pptx using only forecast.xlsx').map(r=>r.name),['prior.pptx']);
 assert.deepEqual(report('Use all uploaded spreadsheets'),[]);
 assert.deepEqual(report('Use all uploaded reports').map(r=>r.name),['prior.pptx','other.docx']);
 await assert.rejects(()=>data('Refresh prior.pptx using the uploaded spreadsheets'),/Several uploads match/); // Explicit reference is not permission to transmit unrelated sheets.
 const reportOnly=await data('Refresh prior.pptx');
 assert.deepEqual(reportOnly,[]);
 // Exact P0 reproduction through actual browser orchestration and actual
 // /api/chart serialization boundary. No unrelated file metadata/value is sent.
 const prompt='Refresh prior.pptx using only forecast.xlsx';
 await assert.rejects(()=>context.hostedChartAssistant(prompt,signal,()=>{},null,false),/SYNTHETIC_INTERCEPT/);
 assert.equal(sent.length,1);
 const payload=JSON.parse(sent[0]);
 assert.deepEqual(payload.datasets.map(t=>t.name),['forecast.xlsx · North','forecast.xlsx · South']);
 assert.deepEqual(payload.reports.map(t=>t.name),['prior.pptx']);
 assert.match(sent[0],/FORECAST_NORTH_100/);
 assert.doesNotMatch(sent[0],/unrelated\.xlsx|Confidential|UNRELATED_PRIVATE_77331|other\.docx|UNRELATED_REPORT_98211|Regional\.csv/);
 // The multi-slide path uses the same resolver and no implicit spreadsheet
 // reference merely because a reference deck exists.
 await assert.rejects(()=>context.generateAIDeck('Create two slides from prior.pptx',{count:2,outline:[]},signal,()=>{}),/SYNTHETIC_INTERCEPT/);
 assert.deepEqual(JSON.parse(sent[1]).datasets,[]);
 assert.deepEqual(JSON.parse(sent[1]).reports.map(r=>r.name),['prior.pptx']);
 await assert.rejects(()=>context.generateAIDeck('Create two slides from prior.pptx using only forecast.xlsx sheet North',{count:2,outline:[]},signal,()=>{}),/SYNTHETIC_INTERCEPT/);
 assert.deepEqual(JSON.parse(sent[2]).datasets.map(t=>t.name),['forecast.xlsx · North']);
 assert.doesNotMatch(sent[2],/FORECAST_SOUTH_200|unrelated\.xlsx|UNRELATED_PRIVATE_77331|other\.docx/);
 // A failed/missing or ambiguous selection never reaches the hosted request.
 const count=sent.length;
 await assert.rejects(()=>context.hostedChartAssistant('Use Regional.csv',signal,()=>{},null,false),/matches more than one file/);
 await assert.rejects(()=>context.hostedChartAssistant('Use missing.xlsx',signal,()=>{},null,false),/could not match/);
 assert.equal(sent.length,count);
 datasetFiles.get('forecast.xlsx').importFailed=true;
 await assert.rejects(()=>data('Use forecast.xlsx'),/not ready or could not be read/);
 datasetFiles.get('forecast.xlsx').importFailed=false;
 datasetFiles.set('extra.csv',{tables:[{name:'extra.csv',synthetic:'EXTRA'}]});
 datasetFiles.set('extra2.csv',{tables:[{name:'extra2.csv',synthetic:'EXTRA2'}]});
 await assert.rejects(()=>data('Use all uploaded spreadsheets'),/six/);
 console.log('Uploaded AI pre-send privacy scope passes named workbooks/worksheets, exact paths, ambiguity, exclusion, explicit all, retries, reference separation, and actual intercepted request bytes.');
})().catch(error=>{console.error(error);process.exitCode=1});

// A slide edit in an existing deck must never start a second deck.
{
 const env=vm.createContext({maxProjectSlides:30});
 vm.runInContext(section('function requestedDeck(','function addLiveCaption('),env);
 assert.equal(env.requestedDeck('Build a three-slide presentation').count,3);
 assert.equal(env.requestedDeck('Create a deck. Slide 1: columns. Slide 2: infographic.').count,2);
 assert.equal(env.requestedDeck('Make a new slide in this deck'),null);
 assert.equal(env.requestedDeck('How can I create a presentation?'),null);
 assert.throws(()=>env.requestedDeck('Create 32 slides'),/30/);
}
