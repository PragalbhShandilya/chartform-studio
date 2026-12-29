'use strict';
const assert = require('node:assert/strict');
const { auditClaim } = require('../claim-audit.js');
assert.equal(typeof auditClaim, 'function');
let tests = 0;
const row = (key,value)=>({key,value});
const seq = (...values)=>values.map((v,i)=>row('K'+i,v));
const test=(label,fn)=>{try{fn(); tests++;}catch(error){console.error('FAIL',label);throw error;}};
const status=(label,rows,claim,expected)=>test(label,()=>{
  const result=auditClaim(rows,claim);
  assert.equal(result.status,expected);
  assert.equal(typeof result.reason,'string');
  assert.ok(result.evidence && typeof result.evidence==='object' && !Array.isArray(result.evidence));
});
const delta=(opts={})=>({kind:'change',from:'K0',to:'K1',mode:'absolute',expected:5,unit:'number',tolerance:0,...opts});
status('strict growth across zero and negatives',seq(-2,0,1),{kind:'strictlyIncreasing'},'supported');
status('growth tie not strict',seq(1,1,2),{kind:'strictlyIncreasing'},'contradicted');
status('growth dip',seq(1,3,2),{kind:'strictlyIncreasing'},'contradicted');
status('strict decline',seq(5,0,-3),{kind:'strictlyDecreasing'},'supported');
status('decline tie',seq(5,5,3),{kind:'strictlyDecreasing'},'contradicted');
status('zero flat',seq(0,0,0),{kind:'flat'},'supported');
status('flat with increase',seq(0,1,0),{kind:'flat'},'contradicted');
status('unique negative peak',seq(-8,-2,-4),{kind:'peak',key:'K1'},'supported');
status('peak wrong key',seq(-8,-2,-4),{kind:'peak',key:'K0'},'contradicted');
status('peak tie explicitly contradicted',seq(2,2,1),{kind:'peak',key:'K0'},'contradicted');
status('missing peak category',seq(2,1),{kind:'peak',key:'missing'},'unverifiable');
status('exact absolute change',seq(10,15),delta(),'supported');
status('absolute change false',seq(10,20),delta(),'contradicted');
status('negative absolute change',seq(10,5),delta({expected:-5}),'supported');
status('5 percentage point change',seq(10,15),delta({mode:'percentagePoints',unit:'percent'}),'supported');
status('percentage point with invalid unit',seq(10,15),delta({mode:'percentagePoints'}),'unverifiable');
status('percentage relative change independent of percent unit',seq(10,15),delta({mode:'relativePercent',expected:50}),'supported');
status('five percent not five percentage points',seq(10,15),delta({mode:'relativePercent',unit:'percent'}),'contradicted');
status('relative zero baseline held',seq(0,15),delta({mode:'relativePercent'}),'unverifiable');
status('relative negative baseline held',seq(-10,15),delta({mode:'relativePercent'}),'unverifiable');
status('relative zero target is valid',seq(10,0),delta({mode:'relativePercent',expected:-100}),'supported');
status('same category delta invalid',seq(10,15),delta({to:'K0'}),'unverifiable');
status('absent category delta invalid',seq(10,15),delta({from:'other'}),'unverifiable');
status('finite positive tolerance',seq(10,15.005),delta({tolerance:.01}),'supported');
status('above tolerance contradiction',seq(10,15.02),delta({tolerance:.01}),'contradicted');
status('tolerance out of bound',seq(10,15),delta({tolerance:.011}),'unverifiable');
status('negative tolerance',seq(10,15),delta({tolerance:-.001}),'unverifiable');
status('NaN tolerance',seq(10,15),delta({tolerance:NaN}),'unverifiable');
status('string tolerance',seq(10,15),delta({tolerance:'0'}),'unverifiable');
status('invalid expected nonfinite',seq(10,15),delta({expected:Infinity}),'unverifiable');
status('invalid mode',seq(10,15),delta({mode:'percent'}),'unverifiable');
status('invalid unit',seq(10,15),delta({unit:'USD'}),'unverifiable');
status('overflow absolute',seq(-Number.MAX_VALUE,Number.MAX_VALUE),delta(),'unverifiable');
status('overflow relative',seq(Number.MIN_VALUE,Number.MAX_VALUE),delta({mode:'relativePercent'}),'unverifiable');
status('no normalization of explicit chronology', [row('Mar',4),row('Jan',2)],{kind:'strictlyIncreasing'},'contradicted');
status('duplicate row keys', [row('same',1),row('same',2)],{kind:'strictlyIncreasing'},'unverifiable');
status('empty key', [row('',1),row('K1',2)],{kind:'flat'},'unverifiable');
status('whitespace key', [row(' K0',1),row('K1',2)],{kind:'flat'},'unverifiable');
status('undefined rows',undefined,{kind:'flat'},'unverifiable');
status('not array rows',{}, {kind:'flat'},'unverifiable');
status('empty rows',[],{kind:'flat'},'unverifiable');
status('one row',seq(1),{kind:'flat'},'unverifiable');
status('max 200 rows',seq(...Array.from({length:200},(_,i)=>i)),{kind:'strictlyIncreasing'},'supported');
status('above 200 rows',seq(...Array.from({length:201},(_,i)=>i)),{kind:'strictlyIncreasing'},'unverifiable');
status('sparse array',[row('K0',1),,row('K2',2)],{kind:'flat'},'unverifiable');
status('null row', [row('K0',1),null],{kind:'flat'},'unverifiable');
status('missing row value',[{key:'K0'}, row('K1',0)],{kind:'flat'},'unverifiable');
status('null value',seq(1,null),{kind:'flat'},'unverifiable');
status('string value',seq(1,'2'),{kind:'flat'},'unverifiable');
status('infinite value',seq(1,Infinity),{kind:'flat'},'unverifiable');
status('NaN value',seq(1,NaN),{kind:'flat'},'unverifiable');
status('extra row key', [{...row('K0',1),garbage:'x'},row('K1',2)],{kind:'flat'},'unverifiable');
status('extra claim key',seq(1,2),{kind:'strictlyIncreasing',foo:1},'unverifiable');
status('missing required claim field',seq(1,2),{kind:'peak'},'unverifiable');
status('unknown kind',seq(1,2),{kind:'average'},'unverifiable');
status('null claim',seq(1,2),null,'unverifiable');
status('row custom prototype',[Object.assign(Object.create({foo:1}),row('K0',1)),row('K1',2)],{kind:'flat'},'unverifiable');
status('claim custom prototype',seq(1,2),Object.assign(Object.create({foo:1}),{kind:'flat'}),'unverifiable');
status('symbol claim field rejected',seq(1,2),{kind:'flat',[Symbol('extra')]:1},'unverifiable');
status('symbol row field rejected',[{...row('K0',1),[Symbol('extra')]:1},row('K1',2)],{kind:'flat'},'unverifiable');
const extra=seq(1,2); extra.evidence='x';
status('extra array field rejected',extra,{kind:'flat'},'unverifiable');
test('own getter row property not invoked',()=>{
 let invoked=0; const r={key:'K0',get value(){invoked++;throw Error('not allowed');}};
 assert.equal(auditClaim([r,row('K1',2)],{kind:'flat'}).status,'unverifiable'); assert.equal(invoked,0);
});
test('own getter claim property not invoked',()=>{
 let invoked=0; const c={get kind(){invoked++;throw Error('not allowed');}};
 assert.equal(auditClaim(seq(1,2),c).status,'unverifiable'); assert.equal(invoked,0);
});
test('own getter array position not invoked',()=>{
 let invoked=0; const rows=seq(1,2); Object.defineProperty(rows,'0',{get(){invoked++;throw Error('not allowed');}});
 assert.equal(auditClaim(rows,{kind:'flat'}).status,'unverifiable'); assert.equal(invoked,0);
});
test('immutable caller-owned frozen inputs',()=>{
 const rows=Object.freeze(seq(10,15).map(Object.freeze)), claim=Object.freeze(delta());
 const result=auditClaim(rows,claim);
 assert.equal(result.status,'supported'); assert.deepEqual(rows,seq(10,15)); assert.deepEqual(claim,delta());
});
console.log('PASS independent claim audit',tests,'named cases');
// Evidence must comprise fresh source values, and preserve chronological order.
test('trend includes exact raw keys and values',()=>{
 const rows=[row('March',-0),row('January',-1),row('February',2)],r=auditClaim(rows,{kind:'strictlyIncreasing'});
 assert.deepEqual(r.evidence.sequence,rows); assert.notEqual(r.evidence.sequence,rows); assert.notEqual(r.evidence.sequence[0],rows[0]);
});
test('peak reports explicit tie and source values',()=>{
 const rows=seq(4,4,0),r=auditClaim(rows,{kind:'peak',key:'K0'});
 assert.deepEqual(r.evidence.peakKeys,['K0','K1']); assert.equal(r.evidence.max,4); assert.equal(r.evidence.value,4);
 assert.deepEqual(r.evidence.sequence,rows);
});
test('point vs percentage exact evidence',()=>{
 const rows=seq(10,15),r=auditClaim(rows,delta({mode:'percentagePoints',unit:'percent'}));
 assert.deepEqual(r.evidence.from,row('K0',10)); assert.deepEqual(r.evidence.to,row('K1',15)); assert.equal(r.evidence.actual,5);
 assert.equal(auditClaim(rows,delta({mode:'relativePercent',expected:50})).evidence.actual,50);
});
test('source category key is exact case sensitive',()=>{
 const rows=[row('North',2),row('north',3)];
 assert.equal(auditClaim(rows,{kind:'peak',key:'north'}).status,'supported');
});
test('dangerous category string is ordinary map key',()=>{
 const rows=[row('__proto__',0),row('constructor',1)];
 assert.equal(auditClaim(rows,{kind:'peak',key:'constructor'}).status,'supported');
});
test('invalid evidence never discloses unrelated raw object',()=>{
 const rows=[{key:'x',value:null,secret:'test only'},row('K1',1)];
 const r=auditClaim(rows,{kind:'flat'}); assert.equal(r.status,'unverifiable'); assert.equal(JSON.stringify(r).includes('test only'),false);
});
console.log('PASS independent claim audit with evidence', tests,'named cases');
