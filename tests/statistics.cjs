// Use small samples with known answers to check quartiles, outliers and edge cases with little variation.
const assert=require('node:assert/strict');
const {chartSeriesStatistics:stats,chartPearsonCorrelation:pearson}=require('../statistics.js');
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<=Math.max(1,Math.abs(expected))*1e-12,`${actual} != ${expected}`);
const a=stats([1,2,3,4,100,null]);
assert.equal(a.count,5);assert.equal(a.missing,1);close(a.mean,22);
assert.equal(a.q1,2);assert.equal(a.median,3);assert.equal(a.q3,4);close(a.sd,Math.sqrt(1902.5));
assert.equal(stats([null,null]).mean,null);assert.equal(stats([5]).sd,null);
assert.equal(stats([0,0]).sd,0);assert.equal(stats([1,2,3,4]).q1,1.75);
close(stats([1e308,1e308]).mean,1e308);assert.equal(stats([-1e308,1e308]).mean,0);
assert.ok(Number.isFinite(stats([-1e308,1e308]).sd));
assert.equal(pearson([[2,1],[2,3]]),null);
assert.equal(pearson([[2,1],[3,1]]),null);
assert.equal(pearson([]),null);
close(pearson([[-1,1],[0,-2],[1,1]]),0);
close(pearson([[-1e308,1e-320],[0,5e-321],[1e308,0]]),-1);
close(pearson([[1e15,1e15],[1e15+1,1e15+1],[1e15+2,1e15+2]]),1);
console.log('Statistics checks passed: quartiles, missing/singleton/constant series, outlier, extreme finite values.');
