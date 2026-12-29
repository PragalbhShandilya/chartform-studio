'use strict';
const assert=require('node:assert/strict');
const {captureBinding:c,isCurrent:s}=require('../recipe-diagnostic-binding.js');
const hash=n=>n.toString(16).repeat(64);
const b=(x={})=>({originalSha:hash(1),sourceSha:hash(2),recipeSha:hash(3),selectionSha:hash(4),mappingSha:hash(5),metadataSha:hash(6),confirmationSha:hash(7),epoch:0,mode:'xlsx-recipe-diagnostic',...x});
let n=0;
function test(name,fn){fn();n++;console.log('PASS',name)}
function reject(x){assert.throws(()=>c(x),{message:'INVALID_BINDING'});assert.equal(s(b(),x),false);assert.equal(s(x,b()),false)}
test('zero epoch valid',()=>{const x=b(),y=c(x);assert.deepEqual(y,x);assert.notStrictEqual(y,x);assert.ok(Object.isFrozen(y));assert.equal(Object.isFrozen(x),false);assert.equal(s(y,x),true)});
test('positive epoch valid',()=>assert.equal(s(c(b({epoch:1})),b({epoch:1})),true));
test('max safe epoch',()=>assert.equal(s(b({epoch:Number.MAX_SAFE_INTEGER}),b({epoch:Number.MAX_SAFE_INTEGER})),true));
test('key order irrelevant',()=>assert.ok(s(b(),Object.fromEntries(Object.entries(b()).reverse()))));
for(const key of Object.keys(b()).filter(k=>k.endsWith('Sha'))){
  test('stale '+key,()=>assert.equal(s(c(b()),b({[key]:hash(9)})),false));
  test('invalid uppercase '+key,()=>reject(b({[key]:'A'.repeat(64)})));
}
for(const [name,v] of [['-0',-0],['negative',-1],['float',1.25],['unsafe',Number.MAX_SAFE_INTEGER+1],['string','1'],['NaN',NaN],['infinite',Infinity],['null',null],['undefined',undefined],['bigint',1n]])test('bad epoch '+name,()=>reject(b({epoch:v})));
test('stale epoch increment',()=>assert.equal(s(b(),b({epoch:1})),false));
test('different mode',()=>reject(b({mode:'manual'})));
test('mode uppercase',()=>reject(b({mode:'XLSX-RECIPE-DIAGNOSTIC'})));
test('unknown property',()=>reject(b({approval:true})));
test('symbol property',()=>reject({...b(),[Symbol()]:1}));
test('hidden extra',()=>{const x=b();Object.defineProperty(x,'secret',{value:'x'});reject(x)});
test('missing field',()=>{const x=b();delete x.sourceSha;reject(x)});
test('substituted field',()=>{const x=b();delete x.sourceSha;x.unknown=hash(2);reject(x)});
test('custom prototype',()=>reject(Object.assign(Object.create({}),b())));
test('null prototype',()=>reject(Object.assign(Object.create(null),b())));
test('inherited field',()=>{const x=Object.create({sourceSha:hash(2)});Object.assign(x,b());delete x.sourceSha;reject(x)});
test('null input',()=>reject(null));
test('array input',()=>reject([]));
test('numeric input',()=>reject(1));
test('short hash',()=>reject(b({recipeSha:'a'.repeat(63)})));
test('long hash',()=>reject(b({recipeSha:'a'.repeat(65)})));
test('nonhex hash',()=>reject(b({recipeSha:'g'.repeat(64)})));
test('boxed hash rejected',()=>reject(b({sourceSha:new String(hash(2))})));
test('hash whitespace',()=>reject(b({sourceSha:' '+hash(2)})));
test('getter not evaluated',()=>{let called=0;const x=b();Object.defineProperty(x,'epoch',{get(){called++;return 0}});reject(x);assert.equal(called,0)});
test('setter-only not evaluated',()=>{let called=0;const x=b();Object.defineProperty(x,'sourceSha',{set(v){called++}});reject(x);assert.equal(called,0)});
test('malformed captured not accepted even with valid current',()=>assert.equal(s({sourceSha:hash(2)},b()),false));
test('source change cannot mutate frozen captured',()=>{const x=b(),old=c(x);x.sourceSha=hash(9);assert.equal(old.sourceSha,hash(2));assert.equal(s(old,x),false)});
test('stale metadata after recompute',()=>{const old=c(b());assert.ok(s(old,b()));assert.equal(s(old,b({metadataSha:hash(9),epoch:1})),false)});
test('fixed schema output never approval, storage or file access',()=>assert.deepEqual(Object.keys(c(b())),Object.keys(b())));
console.log(n+' PASS');
