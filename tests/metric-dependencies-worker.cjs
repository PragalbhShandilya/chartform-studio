'use strict';
// Real isolated Node worker_threads executing the actual classic browser worker
// script and imports under a VM shim. This is NOT a mounted browser/UI test.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { Worker } = require('node:worker_threads');
const { bind } = require('../metric-dependencies.js');
const root = path.resolve(__dirname,'..');
const bootstrap = String.raw`
const {parentPort,workerData} = require('node:worker_threads'), fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const sandbox={TextEncoder,postMessage: data=>parentPort.postMessage(data)};
sandbox.self=sandbox;
const context=vm.createContext(sandbox);
sandbox.importScripts=(...files)=>{for(const request of files){
 const [name,version]=request.split('?v=');
 if(version&&require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(workerData.root,name))).digest('hex').slice(0,12)!==version)throw Error('Incorrect import version');
 if(!['./aggregate-arithmetic.js','./metric-formulas.js','./metric-dependencies.js'].includes(name))throw Error('Unexpected import');
 vm.runInContext(fs.readFileSync(path.join(workerData.root,name),'utf8'),context,{filename:name});
}};
vm.runInContext(fs.readFileSync(path.join(workerData.root,'metric-dependencies-worker.js'),'utf8'),context,{filename:'metric-dependencies-worker.js'});
parentPort.on('message',data=>sandbox.onmessage({data}));
`;
const makeWorker = () => new Worker(bootstrap,{eval:true,workerData:{root}});
function send(worker,value) {
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>finish(new Error('Worker timeout')),5000);
    const message=raw=>{try{assert.equal(typeof raw,'string');const parsed=JSON.parse(raw);assert.equal(JSON.stringify(parsed),raw);finish(null,parsed)}catch(e){finish(e)}};
    const error=e=>finish(e);
    const exit=code=>finish(new Error('Worker exited '+code));
    function finish(e,value){clearTimeout(timer);worker.off('message',message);worker.off('error',error);worker.off('exit',exit);e?reject(e):resolve(value)}
    worker.once('message',message);worker.once('error',error);worker.once('exit',exit);
    worker.postMessage(value);
  });
}
const clone = v => JSON.parse(JSON.stringify(v));
function sample() {
  const headers=['Month','Revenue','Cost'];
  const schema={scope:'shared',tableId:'table:income',revision:7,complete:true,rowCount:2,headers,
    fields:headers.slice(1).map(column=>({column,unit:'USD',scale:1,period:'2026'}))};
  const source={schema,rows:[['Jan',100,60],['Feb',200,null]]};
  const request={schema:clone(schema),target:'m:margin',definitions:[
    {id:'m:profit',name:'Gross profit',op:'sum',terms:[{index:1,column:'Revenue',sign:1},{index:2,column:'Cost',sign:-1}]},
    {id:'m:sales',name:'Revenue total',op:'sum',terms:[{index:1,column:'Revenue',sign:1}]},
    {id:'m:margin',name:'Gross margin',op:'percent',left:'m:profit',right:'m:sales'}
  ]};
  const owner={projectId:'project:demo',slideId:'slide:one',tableId:'table:income',planId:'plan:margin'};
  return {version:1,kind:'bind',owner,requestId:'request:001',revision:7,source,request};
}
const preview = m => ({...clone(m),kind:'preview'});
const cancel = m => ({version:1,kind:'cancel',owner:clone(m.owner),requestId:m.requestId,revision:m.revision});
const encode = v => JSON.stringify(v);
const expectHeld = (actual,reason) => assert.deepEqual(actual,{status:'held',canApply:false,reason});
const boundExpected = m => ({status:'bound',canApply:false,owner:m.owner,requestId:m.requestId,revision:m.revision});
function nodeAudit(m) {
  const b=bind(m.source,m.request);return b.status==='bound'?b.preview(m.source,m.request):b;
}
let passed=0;
async function run(fn) {
  const worker=makeWorker();
  try {await fn(worker);passed++}
  finally {await worker.terminate()}
}
async function positive(m,verify) {
  await run(async w=>{
    assert.deepEqual(await send(w,encode(m)),boundExpected(m));
    const actual=await send(w,encode(preview(m)));
    assert.deepEqual(actual,{status:'verified',canApply:false,owner:m.owner,requestId:m.requestId,revision:m.revision,audit:nodeAudit(m)});
    verify(actual.audit);
    expectHeld(await send(w,encode(preview(m))),'request-retired');
    expectHeld(await send(w,encode(m)),'request-retired');
  });
}
async function refused(input,reason){
  await run(async w=>{
    expectHeld(await send(w,input),reason);
    expectHeld(await send(w,encode(sample())),'request-retired');
  });
}
async function afterBind(change,reason) {
  await run(async w=>{
    const m=sample();
    assert.deepEqual(await send(w,encode(m)),boundExpected(m));
    const p=preview(m);const input=change(p,m);
    expectHeld(await send(w,typeof input==='string'?input:encode(input??p)),reason);
    expectHeld(await send(w,encode(preview(m))),'request-retired');
  });
}
(async()=>{
  await positive(sample(),a=>{
    assert.equal(a.used,1);assert.equal(a.total,2);assert.equal(a.chain.at(-1).display,'40');
    assert.equal(a.chain[1].display,'100');assert.equal(a.evidence[1].eligible,false);
    assert.equal(a.evidence[1].cells[1].value,null);
  });
  {const m=sample();m.source.rows[0][2]=0;await positive(m,a=>assert.equal(a.chain.at(-1).display,'100'))}
  {const m=sample();m.source.rows[0]=['Jan',100,100];await positive(m,a=>assert.equal(a.chain.at(-1).display,'0'))}
  {const m=sample();m.source.rows[1]=['Feb',-20,10];await positive(m,a=>{
    assert.equal(a.used,2);assert.equal(a.chain.at(-1).display,'12.5');
  })}
  {const m=sample();m.source.rows[0]=['Jan',1e100,0];m.source.rows[1]=['Feb',-1e100,null];await positive(m,a=>assert.equal(a.chain.at(-1).display,'100'))}
  {const m=sample();m.source.rows[0]=['Jan',1e100,1e-300];await positive(m,a=>assert.equal(a.chain.at(-1).display,'100'))}
  {const m=sample();m.source.rows=[['Jan',5,6],['Feb',5,6]];await positive(m,a=>assert.equal(a.chain.at(-1).display,'-20'))}
  {const m=sample();m.source.rows=Array.from({length:500},(_,i)=>['Row '+i,100,i%2===0?60:null]);m.source.schema.rowCount=m.request.schema.rowCount=500;await positive(m,a=>{assert.equal(a.used,250);assert.equal(a.evidence.length,500);assert.equal(a.chain.at(-1).display,'40')})}
  {const m=sample();m.source.rows[0][0]='Quote " and slash \\ and [ ]';await positive(m,a=>assert.equal(a.evidence[0].label,m.source.rows[0][0]))}
  // Bind rejects malformed or noncanonical ingress, no echo or evidence.
  const raw=encode(sample());
  for(const [input,reason] of [
    [null,'primitive-string-required'],[1,'primitive-string-required'],[{},'primitive-string-required'],[new String(raw),'primitive-string-required'],[[], 'primitive-string-required'],
    ['','input-size'],[' '.repeat(1024*1024+1),'input-size'],['é'.repeat(600000),'input-size'],
    ['{','invalid-json'],['"','invalid-json'],['null','invalid-envelope'],['[]','invalid-envelope'],
    ['['.repeat(17)+'0'+']'.repeat(17),'input-depth'],
    [' '+raw,'noncanonical-json'],[raw+'\n','noncanonical-json'],
    [raw.replace('"version":1','"version":1,"version":1'),'noncanonical-json'],
    [raw.replace('"unit":"USD"','"unit":"USD","unit":"USD"'),'noncanonical-json'],
    [raw.replace('"Jan",100,60','"Jan",100,-0'),'noncanonical-json'],
    [raw.replace('"Jan",100,60','"Jan",100,60.0'),'noncanonical-json'],
    [raw.replace('"Jan",100,60','"Jan",100,6e1'),'noncanonical-json'],
    [raw.replace('"Jan",100,60','"Jan",100,1e999'),'noncanonical-json'],
    [raw.replace('"Jan",100,60','"\\u004aan",100,60'),'noncanonical-json'],
    [raw.replace('"Jan",100,60','"Jan",100,NaN'),'invalid-json'],
    [raw.replace('"Jan",100,60','"Jan",100,undefined'),'invalid-json'],
    [raw.replace('"version":1,"kind":"bind"','"kind":"bind","version":1'),'noncanonical-envelope'],
    [raw.replace('"scope":"shared","tableId":"table:income"','"tableId":"table:income","scope":"shared"'),'noncanonical-envelope']
  ])await refused(input,reason);
  for(const [change,reason] of [
    [m=>m.extra=1,'invalid-record'],[m=>m.version=2,'invalid-version'],[m=>m.kind='apply','invalid-kind'],
    [m=>m.owner.other='x','invalid-record'],[m=>m.owner.projectId='project:CONFLICT','invalid-owner'],
    [m=>m.owner.tableId='table:elsewhere','source-owner-mismatch'],[m=>m.revision=8,'source-owner-mismatch'],
    [m=>m.revision=0,'invalid-revision'],[m=>m.revision=Number.MAX_SAFE_INTEGER+1,'invalid-revision'],[m=>m.requestId='','invalid-request'],
    [m=>m.source.extra=1,'invalid-record'],[m=>m.source.schema.extra=1,'invalid-record'],
    [m=>m.source.schema.complete=false,'invalid-source'],[m=>m.request.schema.revision=8,'source-mismatch'],
    [m=>m.source.rows[0][1]='100','invalid-cell'],[m=>m.source.rows[0].push(4),'invalid-list'],
    [m=>m.request.definitions[2].right='m:profit2','unknown-dependency'],
    [m=>m.request.definitions[2].left='m:margin','dependency-cycle']
  ]){const m=sample();change(m);await refused(encode(m),reason)}
  await refused(encode(preview(sample())),'not-bound');
  await refused(encode(cancel(sample())),'not-bound');
  // A valid bind can never be reused or switch owner/request/revision. Every
  // invalid terminal request retires the channel even if the old message returns.
  await afterBind((p,m)=>m,'duplicate-bind');
  await afterBind(p=>{p.owner.projectId='project:other';return p},'stale-context');
  await afterBind(p=>{p.owner.slideId='slide:other';return p},'stale-context');
  await afterBind(p=>{p.owner.planId='plan:other';return p},'stale-context');
  await afterBind(p=>{p.owner.tableId='table:elsewhere';p.source.schema.tableId=p.request.schema.tableId=p.owner.tableId;return p},'stale-context');
  await afterBind(p=>{p.requestId='request:002';return p},'stale-context');
  await afterBind(p=>{p.revision++;p.source.schema.revision=p.request.schema.revision=p.revision;return p},'stale-context');
  await afterBind(p=>{p.source.rows[1][1]=201;return p},'stale-input'); // excluded row changed
  await afterBind(p=>{p.source.rows[1][2]=0;return p},'stale-input'); // null→zero
  await afterBind(p=>{p.source.rows.reverse();return p},'stale-input');
  await afterBind(p=>{p.source.rows[0][0]='Jan2';return p},'stale-input');
  await afterBind(p=>{p.request.definitions[0].name='Contribution';return p},'stale-input');
  await afterBind(p=>{p.request.definitions[2].op='ratio';return p},'stale-input');
  await afterBind(p=>{p.request.definitions.reverse();return p},'stale-input');
  await afterBind(p=>{p.source.schema.fields.forEach(f=>f.period='2027');p.request.schema=clone(p.source.schema);return p},'stale-input');
  await afterBind(p=>{p.source.schema.fields[0].unit='GBP';p.request.schema=clone(p.source.schema);return p},'stale-input');
  await afterBind((p,m)=>cancel(m),'cancelled');
  await afterBind((p,m)=>{const c=cancel(m);c.requestId='request:002';return c},'stale-context');
  await afterBind(p=>encode(p)+' ','noncanonical-json');
  for(const [modify,reason] of [
    [m=>m.source.rows=[['Jan',null,60],['Feb',200,null]],'no-complete-rows'],
    [m=>m.source.rows=[['Jan',0,60],['Feb',200,null]],'zero-denominator']
  ]){const m=sample();modify(m);await run(async w=>{
    assert.deepEqual(await send(w,encode(m)),boundExpected(m));
    expectHeld(await send(w,encode(preview(m))),reason);expectHeld(await send(w,encode(preview(m))),'request-retired');
  })}
  // Browser receiver is exercised directly in a fresh VM realm to prove that
  // object/proxy/accessor coercion is not invoked (structured clone itself
  // cannot transfer a Proxy through a real worker channel).
  for(const expr of [
    'new Proxy({}, {get(){traps++;throw Error("trap")},ownKeys(){traps++;throw Error("trap")},getPrototypeOf(){traps++;throw Error("trap")}})',
    '({get toJSON(){traps++;throw Error("trap")},[Symbol.toPrimitive](){traps++;throw Error("trap")}})',
    'new String("anything")','new Proxy(function(){},{get(){traps++;throw Error("trap")}})'
  ]) {
    const ctx=vm.createContext({TextEncoder});
    for(const name of ['aggregate-arithmetic.js','metric-formulas.js','metric-dependencies.js'])
      vm.runInContext(fs.readFileSync(path.join(root,name),'utf8'),ctx,{filename:name});
    const reply=vm.runInContext('let traps=0; const hostile='+expr+'; const reply=MetricDependencyWorker(hostile); JSON.stringify({reply,traps})',ctx);
    const result=JSON.parse(reply);assert.equal(result.traps,0);
    expectHeld(JSON.parse(result.reply),'primitive-string-required');
    assert.equal(vm.runInContext('typeof bind',ctx),'undefined');
    assert.equal(vm.runInContext('typeof evaluate',ctx),'undefined');
    passed++;
  }
  console.log('PASS '+passed+' isolated Worker/VM cases; exact shared Node arithmetic, canonical primitive boundary, one-use owner/request/revision, 500 rows, stale excluded data/plan, no partial evidence; no mounted browser or network.');
})().catch(error=>{console.error(error);process.exitCode=1});
