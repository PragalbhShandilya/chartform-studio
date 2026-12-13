// Exercise changes between two observations, especially rates, missing values and nonpositive baselines.
const assert=require('node:assert/strict');
const {chartPointComparison:compare}=require('../statistics.js');
assert.deepEqual(compare(20,25,'percent'),{from:20,to:25,difference:5,relative:25,rate:true});
const fractional=compare(.2,.25,'fraction');assert.equal(fractional.difference,5);assert.equal(fractional.relative,25);assert.equal(fractional.from,20);
assert.deepEqual(compare(0,10),{from:0,to:10,difference:10,relative:null,rate:false});
assert.equal(compare(-10,-5).relative,null);assert.equal(compare(-10,-5).difference,5);
assert.deepEqual(compare(null,5),{from:null,to:5,difference:null,relative:null,rate:false});
assert.equal(compare(1e308,-1e308).difference,null);assert.equal(compare(1e308,-1e308).relative,-200);
assert.equal(compare(5e-324,1e308).relative,null);assert.equal(compare(42,42).relative,0);
assert.equal(compare(30,20,'percent').difference,-10);
console.log('Point comparisons passed: rate units, zero/negative bases, missing values and overflow');
