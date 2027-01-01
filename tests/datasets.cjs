// Compare worker results with the main thread and exercise the prompt parser that chooses an aggregation.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function worker(){
 let reply;const context=vm.createContext({Intl,TextEncoder,self:{postMessage:value=>{reply=JSON.parse(JSON.stringify(value))}}});
 vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../datasets-worker.js'),'utf8'),context);
 return async function request(action,extra={}){reply=null;await context.self.onmessage({data:{id:1,action,...extra}});if(reply.error)throw Error(reply.error);return reply.result};
}
async function load(send,path,text){await send('load',{path,file:{name:path,size:text.length,text:async()=>text}})}
(async()=>{
 const send=worker();
 // Paginate the same order, then change the query, direction and file.
 // Ties retain source order and blanks stay last in both directions.
 const path='pages.csv';
 const page=request=>send('view',{path,request});
 const records=Array.from({length:405},(_,i)=>'Item '+i+','+(i%2?'East':'West')+','+(i%5));
 await load(send,path,['Name,Region,Amount',...records,'Empty,West,'].join('\n'));
 const filtered={search:' West ',sortColumn:2};
 const firstPage=await page(filtered);
 const secondPage=await page({...filtered,start:200});
 assert.equal(firstPage.count,204);
 assert.equal(firstPage.total,406);
 assert.equal(secondPage.rows.length,4);
 const expected=Array.from({length:203},(_,i)=>i*2).sort((a,b)=>a%5-b%5).map(i=>i+1);
 assert.deepEqual(firstPage.rowNumbers.concat(secondPage.rowNumbers),[...expected,406]);
 assert.deepEqual(await page(filtered),firstPage);
 assert.deepEqual((await page({...filtered,sortDescending:true,start:200})).rowNumbers,[381,391,401,406]);
 assert.equal((await page({...filtered,search:'East'})).count,202);
 assert.equal((await page({sortColumn:0})).rows[3][0],'Item 2');
 assert.equal((await page({start:400})).rowNumbers[0],401);
 assert.deepEqual((await page({search:'missing'})).rows,[]);
 await page(filtered);
 await load(send,path,'Name,Region,Amount\nNew,West,2\nOther,West,10');
 assert.deepEqual((await page(filtered)).rowNumbers,[1,2]);
 await send('remove',{path});
 await assert.rejects(()=>page(filtered),/unavailable/);
 await load(send,'sales.csv','Customer ID,Sales\nC1,100\nC1,\nC2,50\nC2,150\nC3,200\nC4,80\nC5,90');
 await load(send,'regions.csv','Customer ID,Region\nC1,North\nC2,South\nC3,North\nC5,');
 const ai=await send('aiContext',{request:{tables:[{path:'sales.csv',table:0},{path:'regions.csv',table:0}]}});
 assert.equal(ai.length,2);assert.equal(ai[0].complete,true);assert.equal(ai[0].rowCount,7);assert.equal(ai[0].rows[0][1],'100');assert.equal(ai[1].rows[3][1],'');
 const columnsOnly=await send('aiContext',{request:{tables:[{path:'sales.csv',table:0},{path:'regions.csv',table:0}],metadataOnly:true}});
 assert.deepEqual(columnsOnly.map(({columns,rows,complete})=>({columns,rows,complete})),[
  {columns:['Customer ID','Sales'],rows:[],complete:false},{columns:['Customer ID','Region'],rows:[],complete:false}
 ]);
 const q={operation:'average',measure:'Sales',group:'Region',join:'Customer ID'};
 const a=await send('query',{request:q});assert.deepEqual(a.rows,[['North',150],['South',100]]);
 assert.deepEqual(a.audit.groups,[['North',2],['South',2]]);
 assert.deepEqual([a.audit.inputRows,a.audit.usedRows,a.audit.missingMeasure,a.audit.missingGroup,a.audit.unmatched],[7,4,1,1,1]);
 await load(send,'regions.csv','Customer ID,Region\nC1,North\nC1,South');
 await assert.rejects(()=>send('query',{request:q}),/duplicate key/);
 const compare=worker();
 await load(compare,'period-a.csv','Region,Sales\nNorth,10\nNorth,30\nSouth,');
 await load(compare,'period-b.csv','Region,Sales\nNorth,100\nSouth,50\nSouth,150');
 const b=await compare('query',{request:{operation:'average',measure:'Sales',group:'Region',compare:true}});
 assert.deepEqual(b.rows,[['North',20,100],['South',null,100]]);assert.deepEqual(b.audit.groups,[['North',2,1],['South',0,2]]);
 const countValues=await compare('query',{request:{operation:'count',measure:'Sales',group:'Region'}});
 assert.deepEqual(countValues.rows,[['North',3],['South',2]]);
 const countRows=await compare('query',{request:{operation:'count',measure:'rows',group:'Region'}});
 assert.deepEqual(countRows.rows,[['North',3],['South',3]]);
 const pooled=await compare('query',{request:{operation:'average',measure:'Sales',group:'Region'}});
 assert.ok(Math.abs(pooled.rows[0][1]-140/3)<1e-12);assert.equal(pooled.audit.usedRows,5);assert.equal(pooled.audit.missingMeasure,1);
 const sum=worker();await load(sum,'cancellation.csv','Region,Sales\nAll,10000000000000000\nAll,1\nAll,-10000000000000000');
 assert.equal((await sum('query',{request:{operation:'sum',measure:'Sales',group:'Region'}})).rows[0][1],1);
 const scoped=await compare('query',{request:{operation:'average',measure:'Sales',group:'Region',tableSources:[{path:'period-a.csv',table:0}]}});
 assert.deepEqual(scoped.rows,[['North',20]]);assert.equal(scoped.audit.inputRows,3);assert.deepEqual(scoped.sources,['period-a.csv']);
 await assert.rejects(()=>compare('query',{request:{operation:'sum',measure:'Sales',group:'Region',tableSources:[{path:'missing.csv',table:0}]}}),/unavailable/);
 await assert.rejects(()=>compare('query',{request:{operation:'sum',measure:'Sales',group:'Region',tableSources:[]}}),/at least one/);
 const deduplicated=await compare('query',{request:{operation:'sum',measure:'Sales',group:'Region',tableSources:[{path:'period-a.csv',table:0},{path:'period-a.csv',table:0}]}});assert.equal(deduplicated.audit.inputRows,3);
 const namedRows=worker();await load(namedRows,'rows.csv','Region,Rows\nNorth,1\nNorth,');
 assert.equal((await namedRows('query',{request:{operation:'count',measure:'Rows',group:'Region',countRows:false}})).rows[0][1],1);
 assert.equal((await namedRows('query',{request:{operation:'count',measure:'Rows',group:'Region',countRows:true}})).rows[0][1],2);
 const regional=worker();
 await load(regional,'actual.csv','Site,Amount\nA,70\nB,30\nC,40\nZ,10');
 await load(regional,'target.csv','Site,Amount\nA,80\nB,40\nD,50');
 await load(regional,'regions.csv','Site,Region\nA,North\nB,North\nC,West\nD,East');
 const regionalRequest={operation:'sum',measure:'Amount',group:'Region',join:'Site'};
 const app=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
 const parser=app.slice(app.indexOf('function unquoteColumn('),app.indexOf('function datasetRevisionAppearance('));
 const versionHint=vm.runInNewContext(app.slice(app.indexOf('function datasetRecipeVersionNotice('),app.indexOf('function renderAnalysisSources('))+'datasetRecipeVersionNotice');
 const original={path:'same.csv',table:0,fingerprint:'a'.repeat(64)},record={recipe:{tableSources:[original]}},fresh={path:'same.csv',index:0,fingerprint:'b'.repeat(64),pending:false};
 assert.match(versionHint(record,[fresh]),/same-name file differs/);
 for(const [audit,tables] of [[null,[fresh]],[{},[fresh]],[{recipe:{tableSources:[{...original,fingerprint:'invalid'}]}},[fresh]],[record,[]],[record,[{...fresh,pending:true}]],[record,[{...fresh,path:'other.csv'}]],[record,[{...fresh,index:1}]],[record,[{...fresh,fingerprint:'invalid'}]],[record,[{...fresh,fingerprint:original.fingerprint}]],[record,[fresh,{...fresh,path:'original-copy.csv',fingerprint:original.fingerprint}]],[record,[fresh,{...fresh,path:'copy1.csv',fingerprint:original.fingerprint},{...fresh,path:'copy2.csv',fingerprint:original.fingerprint}]]])assert.equal(versionHint(audit,tables),'');
 assert.match(versionHint(record,[fresh,{...fresh,path:'copy.csv',fingerprint:original.fingerprint,pending:true}]),/same-name file differs/);

 const parsed=vm.runInNewContext(parser+'parseDatasetPrompt("compare sum Amount by Region joining on Site")',{chartTypes:['bar']});
 assert.equal(parsed.limit,null,'typed unlimited requests retain a canonical no-limit witness');
 const oldUndefined={...parsed,limit:undefined};
 assert.deepEqual(await regional('query',{request:oldUndefined}),await regional('query',{request:parsed}));
 const noLimit=vm.runInNewContext(parser+'parseDatasetPrompt("sum Amount by Site")',{chartTypes:['bar']});
 assert.equal(JSON.parse(JSON.stringify(noLimit)).limit,null);
 assert.equal(noLimit.explicitAcross,undefined);
 for(const suffix of ['across datasets','across the files','across all tables','across all datasets']){const parsed=vm.runInNewContext(parser+'parseDatasetPrompt('+JSON.stringify('sum Amount by Site '+suffix+' top 2')+')',{chartTypes:['bar']});assert.equal(parsed.explicitAcross,true);assert.equal(parsed.group,'Site');assert.equal(parsed.limit,2);}
 const unsupportedNamed=vm.runInNewContext(parser+'parseDatasetPrompt("sum Amount by Site using only actual.csv")',{chartTypes:['bar']});assert.equal(unsupportedNamed.explicitAcross,undefined);assert.equal(unsupportedNamed.group,'Site using only actual.csv');
 const explicit=vm.runInNewContext(parser+'parseDatasetPrompt("sum Amount by Site top 2")',{chartTypes:['bar']});
 assert.equal(explicit.limit,2);
 const full=await regional('query',{request:{...noLimit,tableSources:[{path:'actual.csv',table:0}]}});
 assert.deepEqual(full,await regional('query',{request:{...noLimit,limit:undefined,tableSources:[{path:'actual.csv',table:0}]}}));
 const limited=await regional('query',{request:{...explicit,tableSources:[{path:'actual.csv',table:0}]}});
 assert.equal(limited.rows.length,2);assert.equal(limited.omitted,2);assert.equal(full.rows.length,4);
 const joined=await regional('query',{request:parsed});
 assert.deepEqual(joined.rows,[['East',null,50],['North',100,120],['West',40,null]]);
 assert.deepEqual([joined.audit.inputRows,joined.audit.usedRows,joined.audit.unmatched],[7,6,1]);
 assert.deepEqual(joined.audit.groups,[['East',0,1],['North',2,2],['West',1,0]]);
 for(const [i,path] of ['actual.csv','target.csv'].entries()){
  const single=await regional('query',{request:{...regionalRequest,tableSources:[{path,table:0},{path:'regions.csv',table:0}]}});
  assert.deepEqual(single.rows,joined.rows.filter(row=>row[i+1]!==null).map(row=>[row[0],row[i+1]]));
 }
 assert.deepEqual(joined.sourceTables.map(source=>source.path),['actual.csv','target.csv','regions.csv']);
 await load(regional,'new-actual.csv','Site,Amount\nA,999');
 const reused=await regional('query',{request:{...parsed,tableSources:joined.sourceTables}});
 assert.deepEqual(reused.rows,joined.rows);
 const large=worker();
 const lines=['Region,Amount'];for(let i=0;i<80000;i++)lines.push((i%211?['North','South','East','West'][i%4]:'')+','+(i%97?i%100+1:'NA'));
 await load(large,'large.csv',lines.join('\n'));await load(large,'control.csv','Region,Amount\nNorth,10000');
 const metadata=await large('aiContext',{request:{tables:[{path:'large.csv',table:0}]}});
 assert.equal(metadata[0].rowCount,80000);assert.equal(metadata[0].complete,false);assert.deepEqual(metadata[0].rows,[]);
 const largeResult=await large('query',{request:{operation:'average',measure:'Amount',group:'Region',tableSources:[{path:'large.csv',table:0}]}});
 assert.deepEqual(largeResult.rows,[['East',50.994923857868024],['North',48.99695416010965],['South',49.99005076142132],['West',51.99979695431472]]);
 assert.deepEqual([largeResult.audit.inputRows,largeResult.audit.usedRows,largeResult.audit.missingMeasure,largeResult.audit.missingGroup],[80000,78799,821,380]);
 console.log('Dataset checks passed: joins, exclusion counts, duplicate lookup protection, missing comparison groups, pooled average, cancellation, explicit sources and 80,000-row fixture.');
})().catch(e=>{console.error(e);process.exitCode=1});
