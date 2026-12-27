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

// Supported large-data helpers must not use spread arguments. The chart
// project itself retains its documented 500-row editing limit.
{
 const {histogramBins:histogram,chartLinearFit:fit,chartBoxStatistics:box}=require('../statistics.js');
 const values=Array.from({length:250000},(_,i)=>i%4-2);
 const bins=histogram({histogramBinCount:3},values);
 assert.deepEqual(bins.bins.map(b=>b.count),[62500,62500,125000]);
 assert.equal(bins.included,250000);assert.equal(bins.excluded,0);
 const fixed=histogram({histogramBinCount:2,histogramMin:0,histogramMax:1},[null,NaN,Infinity,-1,0,1,2]);
 assert.equal(fixed.included,2);assert.equal(fixed.excluded,2);assert.deepEqual(fixed.bins.map(b=>b.count),[1,1]);
 const near=histogram({histogramBinCount:40},[1e16,1e16+2]);
 assert.deepEqual(near.bins,[{lower:1e16,upper:1e16+2,count:2}]);
 const extreme=histogram({histogramBinCount:4,histogramMin:-1e308,histogramMax:1e308},[-1e308,0,1e308]);
 assert.equal(extreme.fixed,true);assert.equal(extreme.included,3);
 assert.ok(extreme.bins.every(b=>Number.isFinite(b.lower)&&Number.isFinite(b.upper)&&b.lower<b.upper));
 assert.deepEqual(histogram({},[null,NaN,Infinity]).bins,[]);
 const pairs=Array.from({length:250000},(_,i)=>[i,i*7-2]);
 close(pearson(pairs),1);
 const regression=fit(pairs);assert.equal(regression.count,pairs.length);
 close(regression.start,-2);close(regression.end,249999*7-2);close(regression.slope,7);close(regression.rSquared,1);
 const mixed=[[null,9],[0,0],[1,null],[2,4],[NaN,0],[4,8],[5,Infinity]];
 close(pearson(mixed),1);
 const usable=fit(mixed);assert.equal(usable.count,3);close(usable.slope,2);close(usable.start,0);close(usable.end,8);
 assert.equal(pearson([[null,4],[0,0]]),null);
 assert.equal(fit([[null,4],[0,0]]),null);
 const tiny=fit([[0,1e-320],[1,2e-320],[2,3e-320]]);
 assert.equal(tiny.start,1e-320);assert.equal(tiny.end,3e-320);assert.equal(tiny.slope,1e-320);close(tiny.rSquared,1);
 const huge=fit([[-1e308,-1e308],[0,0],[1e308,1e308]]);
 assert.equal(huge.start,-1e308);assert.equal(huge.end,1e308);close(huge.slope,1);
 const independent=fit([[-1e308,1e308],[0,-1e308],[1e308,1e308]]);
 assert.equal(independent.slope,0);close(independent.rSquared,0);
 const fence=box([1,1,2,9,21,null]);assert.equal(fence.high,21);assert.deepEqual(fence.outliers,[]);assert.equal(fence.missing,1);
 assert.deepEqual(box([1,1,2,9,22]).outliers,[{value:22,index:4}]);
}
console.log('Large and extreme data checks passed: histogram bounds, true zeros, paired regression, inclusive box fences.');
