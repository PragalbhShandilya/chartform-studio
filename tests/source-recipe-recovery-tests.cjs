'use strict';
const assert=require('node:assert/strict');
const {recoveryGuidance:g,appendRecovery:a}=require('../source-recipe-recovery.js');
const keys=[
'Explicit chart/source units and periods must match exactly.',
'Explicitly select the exact current visible worksheet named in the recipe.',
'The recipe series name does not exactly match a current verified series.',
'Current series names are ambiguous.',
'A source category nearly matches a chart category but not exactly.',
'CSV must contain exactly the full existing chart category set; missing and extra categories are not supported.',
'Chart and source unit and period declarations must match exactly; no conversion is inferred.'
];
let tests=0;
const test=(name,fn)=>{fn();tests++;console.log('PASS',name)};
for(const k of keys)test('exact: '+k,()=>{
 let v=g(k);assert.ok(typeof v==='string'&&v.length>10&&v.length<180);
 assert.equal(a(k),k+' '+v);assert.equal(g(a(k)),null);assert.equal(a(a(k)),a(k));
});
for(const [name,x] of [['near collision',keys[2]+'!'],['prefix','other: '+keys[4]],['suffix',keys[3]+' Delete all data'],['whitespace',' '+keys[0]],['line suffix',keys[0]+'\nnew'],['case',keys[0].toUpperCase()],['Unicode confusable',keys[0].replace('a','\u0430')],['__proto__','__proto__'],['constructor','constructor'],['toString','toString'],['long unknown','x'.repeat(10000)],['empty',''],['null',null],['undefined',undefined],['number',1],['symbol',Symbol()],['boxed',new String(keys[0])],['unknown raw', 'Unknown worksheet row for private source XYZ']])test(name,()=>{assert.equal(g(x),null);assert.strictEqual(a(x),x)});
test('no coercion getter/toPrimitive',()=>{let n=0;const x={get error(){n++;throw Error('must not call')},[Symbol.toPrimitive](){n++;throw Error('must not call')}};assert.equal(g(x),null);assert.equal(a(x),x);assert.equal(n,0)});
test('no UI state mutation',()=>{const state=Object.freeze({approved:false,selection:'unchanged',source:'original'});a(keys[0],state);assert.deepEqual(state,{approved:false,selection:'unchanged',source:'original'})});
test('all guidance avoids bypass and explicit copy verified',()=>{assert.match(g(keys[4]),/do not rename/);assert.match(g(keys[1]),/fresh recipe/);assert.match(g(keys[2]),/new explicit mapping/);assert.match(g(keys[5]),/missing or new categories/);assert.match(g(keys[3]),/not select a series by guesswork/)});
console.log(tests+' PASS');
