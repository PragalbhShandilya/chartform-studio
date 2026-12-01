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
 console.log('Dataset checks passed: joins, exclusion counts, duplicate lookup protection, missing comparison groups, pooled average and cancellation.');
})().catch(e=>{console.error(e);process.exitCode=1});
