// Simulate multiple workbooks and earlier messages to check when a prompt needs uploaded tables.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const tables=[{path:'file-a',index:0,name:'Financials'},{path:'file-b',index:0,name:'Transactions'}];
let imported=0,read=0,expectedCount=2;
const chatHistory=[];
const scope=vm.createContext({chatHistory,datasetChartTables:()=>tables,waitForDatasetImports:async()=>imported++,datasetRequest:async(action,{request})=>{assert.equal(action,'aiContext');assert.equal(request.tables.length,expectedCount);read++;return [{id:'dataset-0',complete:true}];}});
vm.runInContext(source.slice(source.indexOf('async function aiUploadedDatasetContext('),source.indexOf('function aiRequestPayload(')),scope);
(async()=>{
 const signal=new AbortController().signal,progress=[];
 assert.equal((await scope.aiUploadedDatasetContext('Hi',signal,s=>progress.push(s))).length,0);assert.equal(read,0);
 const context=await scope.aiUploadedDatasetContext('Join both uploaded CSV files and research CPI',signal,s=>progress.push(s));
 assert.equal(context[0].id,'dataset-0');assert.equal(read,1);assert.equal(imported,1);assert.equal(progress[0],'Reading uploaded datasets');
 expectedCount=1;await scope.aiUploadedDatasetContext('Use Financials for a chart',signal,()=>{});assert.equal(read,2);
 chatHistory.push({role:'user',message:'Use Financials for a chart'},{role:'assistant',message:'Failed.'},{role:'user',message:'Retry'});
 await scope.aiUploadedDatasetContext('Retry',signal,()=>{});assert.equal(read,3);
 await scope.aiUploadedDatasetContext('Use only Financials to update all charts and both totals',signal,()=>{});
 expectedCount=2;
 await scope.aiUploadedDatasetContext('Compare Financials with all uploaded spreadsheets',signal,()=>{});
 tables.push(...Array.from({length:5},(_,i)=>({path:String(i),index:0,name:'Table '+i})));
 await assert.rejects(()=>scope.aiUploadedDatasetContext('Use uploaded files',signal,()=>{}),/six/);
 console.log('Uploaded AI context is explicit, waits for imports, includes both tables and enforces bounds.');
})().catch(error=>{console.error(error);process.exitCode=1});

// Report requests should use only the documents the user referenced.
// A slide edit in an existing deck must never start a second deck.
{
 const refs=new Map([['prior.pptx',{report:[{text:'Prior figures'}]}],['other.docx',{report:[{text:'Unrelated'}]}]]);
 const env=vm.createContext({datasetFiles:refs,maxProjectSlides:30});
 vm.runInContext(source.slice(source.indexOf('function reportContext('),source.indexOf('function enqueueDatasets('))+
 source.slice(source.indexOf('function requestedDeck('),source.indexOf('function addLiveCaption(')),env);
 assert.equal(env.reportContext('Use uploaded spreadsheets').length,0);
 assert.equal(env.reportContext('Compare prior.pptx with the current spreadsheet').length,1);
 assert.equal(env.requestedDeck('Build a three-slide presentation').count,3);
 assert.equal(env.requestedDeck('Create a deck. Slide 1: columns. Slide 2: infographic.').count,2);
 assert.equal(env.requestedDeck('Make a new slide in this deck'),null);
 assert.equal(env.requestedDeck('How can I create a presentation?'),null);
 assert.throws(()=>env.requestedDeck('Create 32 slides'),/30/);
}
