// Decode fixtures/excel-dates.xlsx.b64 as a workbook to test spreadsheet date handling without a live upload.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..');let reply;
const context=vm.createContext({Intl,ArrayBuffer,Uint8Array,self:{postMessage:value=>{reply=JSON.parse(JSON.stringify(value))}}});
context.importScripts=url=>{assert.match(url,/^\.\/vendor\/xlsx\.full\.min\.js\?v=/);vm.runInContext(fs.readFileSync(path.join(root,'vendor/xlsx.full.min.js'),'utf8'),context)};
vm.runInContext(fs.readFileSync(path.join(root,'datasets-worker.js'),'utf8'),context);
async function send(action,extra={}){reply=null;await context.self.onmessage({data:{id:1,action,...extra}});if(reply.error)throw Error(reply.error);return reply.result}
function binaryFile(name,buffer){return {name,size:buffer.length,arrayBuffer:async()=>buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength)}}
(async()=>{
 // Independent OOXML fixture: date-styled numbers, currency, percentages,
 // a cached formula, an uncached formula, and a second worksheet.
 const buffer=Buffer.from(fs.readFileSync(path.join(__dirname,'fixtures/excel-dates.xlsx.b64'),'utf8').trim(),'base64');
 const loaded=await send('load',{path:'audit.xlsx',file:binaryFile('audit.xlsx',buffer)});
 assert.equal(loaded.tables.length,2);assert.equal(loaded.tables[0].count,4);assert.equal(loaded.tables[0].dateCount,4);
 assert.match(loaded.tables[0].notices[0],/1 formula result is unavailable/);
 const preview=await send('view',{path:'audit.xlsx',request:{table:0}});
 assert.deepEqual(preview.rows[0],['2024-01-01',100,.2,10]);assert.equal(preview.rows[1][1],200);assert.equal(preview.rows[3][1],'');
 const excel=await send('query',{request:{operation:'sum',measure:'Revenue',group:'Date',tableSources:[{path:'audit.xlsx',table:0}]}});
 assert.deepEqual(excel.rows,[['2024-01-01',100],['2024-02-01',200],['2024-03-01',300]]);assert.equal(excel.audit.missingMeasure,1);assert.equal(excel.audit.usedRows,3);
 const csv='Date,Revenue,Rate,Base\n2024-01-01,100,0.2,10\n2024-02-01,200,0.25,20\n2024-03-01,300,0.3,30\n2024-04-01,,0.35,40';
 await send('load',{path:'audit.csv',file:{name:'audit.csv',size:csv.length,text:async()=>csv}});
 const text=await send('query',{request:{operation:'sum',measure:'Revenue',group:'Date',tableSources:[{path:'audit.csv',table:0}]}});
 assert.deepEqual(excel.rows,text.rows);assert.deepEqual(excel.audit.groups,text.audit.groups);
 const forecast=await send('query',{request:{operation:'sum',measure:'Revenue',group:'Date',tableSources:[{path:'audit.xlsx',table:1}]}});assert.deepEqual(forecast.rows,[['2024-01-01',120],['2024-02-01',220],['2024-03-01',330]]);
 const sheet={A1:{t:'n',v:0,z:'yyyy-mm-dd'},A2:{t:'n',v:45292.5,z:'yyyy-mm-dd hh:mm:ss'},B1:{t:'n',v:2.5,z:'[h]:mm'},B2:{t:'n',v:.2,z:'0%'},B3:{t:'n',v:45292,z:'General'}};
 context.testSheet=sheet;vm.runInContext("normalizeExcelSheet(testSheet,{Workbook:{WBProps:{date1904:true}}},'Dates')",context);
 assert.equal(sheet.A1.v,'1904-01-01');assert.equal(sheet.B1.v,2.5);assert.equal(sheet.B2.v,.2);assert.equal(sheet.B3.v,45292);assert.match(sheet.A2.v,/T12:00:00\.000$/);
 console.log('Excel import passed: equivalent CSV, dates, raw currency/percentages, cached and missing formulas, worksheet scope, 1904 epoch and durations; TZ='+process.env.TZ);
})().catch(error=>{console.error(error);process.exitCode=1});
