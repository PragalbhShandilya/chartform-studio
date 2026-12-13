// Exercise incomplete input and undefined calculations so the UI can distinguish missing observations from real zeros.
const assert=require('node:assert/strict');
const {chartDataIssues:issues,chartPriceIssue:price}=require('../statistics.js');
const project={type:'normalized',rows:[['Zero',0,0],['Negative',-2,5],['Partial',10,null],['Valid',10,30]]};
const found=issues(project);assert.deepEqual(found.map(i=>[i.row,i.column]),[[0,1],[1,1],[2,2]]);assert.equal(found[2].severity,'warning');
assert.equal(issues({type:'normalized',rows:[['Valid',10,30]]}).length,0);
assert.equal(price(['Mon',10,12,9,11]),null);assert.equal(price(['Mon',10,9,8,11])[0],2);assert.equal(price(['Mon',10,12,11,11])[0],3);
assert.equal(price(['Mon',10,null,9,11])[0],2);
assert.equal(issues({type:'bubble',rows:[['bad',10,1],['2',null,2],['3',10,0]]}).length,3);
assert.equal(issues({type:'pie',rows:[['A',-1],['B',2]]})[0].column,1);
console.log('Data quality checks passed: undefined percentages, partial data, price ranges, missing prices, bubble coordinates and negative composition values.');
