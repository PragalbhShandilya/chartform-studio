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
 tables.push(...Array.from({length:5},(_,i)=>({path:String(i),index:0,name:'Table '+i})));
 await assert.rejects(()=>scope.aiUploadedDatasetContext('Use uploaded files',signal,()=>{}),/six/);
 console.log('Uploaded AI context is explicit, waits for imports, includes both tables and enforces bounds.');
})().catch(error=>{console.error(error);process.exitCode=1});
