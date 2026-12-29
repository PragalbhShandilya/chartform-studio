'use strict';
const assert=require('node:assert/strict'),{planEnvelope,receiptMatches,auditMatches,parseReceipt,displayMetricAmount}=require('../linked-metric-review-ui.js'),{bind}=require('../metric-dependencies.js');
const scope={headers:['Month','Revenue','Cost'],rows:[['Jan',100,60],['Feb',200,null]]},
 owner={projectId:'project:test',slideId:'slide:test',tableId:'table:test',planId:'plan:test'},
 plan={unit:'USD',scale:1000000,period:'FY2026',leftName:'Gross profit',leftMode:'diff-1',rightName:'Sales total',rightMode:'sum-1',resultName:'Gross margin',resultOp:'percent',confirmed:true};
const create=(p=plan,s=scope,kind='bind')=>planEnvelope(s,p,owner,'request:test',7,kind);
const env=create(),b=bind(env.source,env.request);
assert.equal(b.status,'bound');const audit=b.preview(env.source,env.request);
assert.equal(audit.used,1);assert.equal(audit.total,2);assert.equal(audit.chain[2].display,'40');assert.equal(audit.chain[1].display,'100');assert(auditMatches(audit,env));
assert.equal(displayMetricAmount(audit.chain[1]),'100 USD × 1,000,000 (stored units)');
assert.equal(displayMetricAmount({...audit.chain[1],scale:1}),'100 USD');
assert.equal(displayMetricAmount({...audit.chain[1],scale:1000}),'100 USD × 1,000 (stored units)');
assert.equal(displayMetricAmount({...audit.chain[1],scale:1000000000}),'100 USD × 1,000,000,000 (stored units)');
assert.equal(displayMetricAmount(audit.chain[2]),'40%');

assert.deepEqual(create(plan,scope,'preview'),{...env,kind:'preview'});
assert.notEqual(env.source.schema,env.request.schema);assert.notEqual(env.source.schema.headers,scope.headers);assert.notEqual(env.source.rows[0],scope.rows[0]);
const receipt={status:'verified',canApply:false,owner,requestId:'request:test',revision:7,audit};
assert(receiptMatches(receipt,env,'verified'));assert(!receiptMatches({...receipt,revision:8},env,'verified'));assert(!receiptMatches({...receipt,canApply:true},env,'verified'));assert(!receiptMatches({...receipt,owner:{...owner,slideId:'slide:bad'}},env,'verified'));assert(!receiptMatches({...receipt,extra:true},env,'verified'));
assert.deepEqual(parseReceipt(JSON.stringify(receipt)),receipt);for(const x of [undefined,receipt,new String('{}'),'{"a":1,"a":2}','{"a":-0}','{ "a":1 }','[]'])assert.throws(()=>parseReceipt(x));
const tamper=fn=>{const a=structuredClone(audit);fn(a);assert(!auditMatches(a,env))};
tamper(a=>a.used=2);tamper(a=>a.evidence[1].eligible=true);tamper(a=>a.evidence[1].cells[1].value=0);tamper(a=>a.schema.revision=8);tamper(a=>a.chain[1].terms[0].column='Cost');tamper(a=>a.chain[2].unit='ratio');tamper(a=>a.chain[2].display='NaN');tamper(a=>a.target='m:left');
for(const patch of [{unit:'JPY'},{scale:10000},{period:'FY26'},{confirmed:false},{leftMode:'sum-1',rightMode:'sum-1'},{leftName:''},{rightMode:'__proto__'},{resultOp:'add'}])assert.throws(()=>create({...plan,...patch}));
const r=create({...plan,resultOp:'ratio'}),ra=bind(r.source,r.request).preview(r.source,r.request);assert.equal(ra.chain[2].display,'0.4');assert(auditMatches(ra,r));assert.equal(displayMetricAmount(ra.chain[2]),'0.4');
console.log('Linked metric review envelope/audit tests passed; correct matched denominator and holds.');
