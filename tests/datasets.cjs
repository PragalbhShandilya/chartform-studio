const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function worker(){
 let reply;const context=vm.createContext({Intl,self:{postMessage:value=>{reply=JSON.parse(JSON.stringify(value))}}});
 vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../datasets-worker.js'),'utf8'),context);
 return async function request(action,extra={}){reply=null;await context.self.onmessage({data:{id:1,action,...extra}});if(reply.error)throw Error(reply.error);return reply.result};
}
async function load(send,path,text){await send('load',{path,file:{name:path,size:text.length,text:async()=>text}})}
(async()=>{
 const send=worker();
 await load(send,'sales.csv','Customer ID,Sales\nC1,100\nC1,\nC2,50\nC2,150\nC3,200\nC4,80\nC5,90');
 await load(send,'regions.csv','Customer ID,Region\nC1,North\nC2,South\nC3,North\nC5,');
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
 const large=worker();
 const lines=['Region,Amount'];for(let i=0;i<80000;i++)lines.push((i%211?['North','South','East','West'][i%4]:'')+','+(i%97?i%100+1:'NA'));
 await load(large,'large.csv',lines.join('\n'));await load(large,'control.csv','Region,Amount\nNorth,10000');
 const largeResult=await large('query',{request:{operation:'average',measure:'Amount',group:'Region',tableSources:[{path:'large.csv',table:0}]}});
 assert.deepEqual(largeResult.rows,[['East',50.994923857868024],['North',48.99695416010965],['South',49.99005076142132],['West',51.99979695431472]]);
 assert.deepEqual([largeResult.audit.inputRows,largeResult.audit.usedRows,largeResult.audit.missingMeasure,largeResult.audit.missingGroup],[80000,78799,821,380]);
 console.log('Dataset checks passed: joins, exclusion counts, duplicate lookup protection, missing comparison groups, pooled average, cancellation, explicit sources and 80,000-row fixture.');
})().catch(e=>{console.error(e);process.exitCode=1});
