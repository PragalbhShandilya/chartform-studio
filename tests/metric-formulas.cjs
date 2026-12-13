// Compare calculated metrics across Studio and saved documents, including incomplete rows and zero denominators.
const assert=require('node:assert/strict'),F=require('../metric-formulas.js'),I=require('../infographics.js');
const source={headers:['Quarter','Revenue','Cost','Opex'],rows:[['Q1',100,60,10],['Q2',200,130,20],['Q3',0,5,2],['Q4',150,null,15]]};
const profit='SUM([Revenue] - [Cost] - [Opex])',margin='100 * SUM([Revenue] - [Cost] - [Opex]) / SUM([Revenue])';
const snapshot=JSON.stringify(source);assert.equal(F.evaluate(profit,source).value,73);assert.ok(Math.abs(F.evaluate(margin,source).value-73/300*100)<1e-12);assert.equal(F.evaluate(margin,source).used,3);assert.equal(JSON.stringify(source),snapshot);
assert.equal(F.evaluate('SUM([Revenue]) - SUM([Cost]) - SUM([Opex])',source).value,73);assert.equal(F.evaluate('SUM([Revenue]) - SUM([Cost]) - SUM([Opex])',source,{completeRows:false}).value,208);
const fixed={...source,rows:source.rows.map((row,i)=>i===3?['Q4',150,90,15]:row)};assert.equal(F.evaluate(profit,fixed).value,118);assert.ok(Math.abs(F.evaluate(margin,fixed).value-118/450*100)<1e-12);
const reordered={headers:['Quarter','Opex','Revenue','Cost'],rows:fixed.rows.map(row=>[row[0],row[3],row[1],row[2]])};assert.equal(F.evaluate(profit,reordered).value,118);
const block={kind:'metric',operation:'formula',formula:margin,completeRows:true,metricFormat:'percent'};assert.equal(I.metricText(source,block),'24.33%');assert.equal(I.metricText(source,block,0),'30%');assert.equal(I.metricText(source,block,2),'—');assert.equal(I.metricText(source,block,3),'—');assert.match(I.metricNotes({...source,infographic:{blocks:[{...block,title:'Margin'}]}}).join(' '),/3 of 4/);
for(const [expression,expected] of [['2+3*4',14],['(2+3)*4',20],['-2 * -3',6],['10 − 4 × 2',2],['AVG([Revenue])',112.5],['MEDIAN([Revenue])',125],['COUNT([Cost])',3],['MIN([Cost])',5],['MAX([Revenue])',200],['FIRST([Revenue])',100],['LAST([Cost])',null],['ABS(SUM([Revenue]) - 1000)',550],['1/0',null],['1e308*1e308',null]])assert.equal(F.evaluate(expression,source).value,expected,expression);
assert.equal(F.evaluate('SUM([Cost])',{...source,rows:[['None',null,null,null]]}).value,null);assert.equal(F.evaluate('COUNT([Cost])',{...source,rows:[['None',null,null,null]]}).value,0);
for(const expression of ['alert(1)','Math.random()','SUM([Missing])','[Revenue] / [Cost]','SUM([Revenue]) ; evil()','SUM([Revenue]','1e309','1'.repeat(1001),'('.repeat(30)+'1'+')'.repeat(30)])assert.ok(F.evaluate(expression,source).error,expression);
assert.ok(F.evaluate('SUM([cost])',{headers:['Row','Cost','COST'],rows:[['A',1,2]]}).error);
const bracket={headers:['Row','Net [USD]'],rows:[['A',7]]};assert.equal(F.evaluate('SUM('+F.reference('Net [USD]')+')',bracket).value,7);
assert.equal(F.evaluate('PREVIOUS([Revenue])',source).value,0);
assert.equal(F.evaluate('PREVIOUS([Revenue])',{...source,rows:source.rows.slice(0,1)}).value,null);
assert.equal(F.evaluate('PREVIOUS([Revenue])',{...source,rows:[source.rows[0],['Q2',null,5,2],source.rows[2]]}).value,null);
console.log('Metric formulas passed: complete cohorts, nested arithmetic, zero/missing values, named columns, row filters, parser limits and non-executable input.');

const large={headers:['Row','Value'],rows:Array.from({length:200000},(_,i)=>['Row',i+1])};
for(const [fn,expected] of [['AVG',100000.5],['MIN',1],['MAX',200000]])assert.equal(F.evaluate(fn+'([Value])',large).value,expected);

// Exercise the standalone HTML click handler with the same saved document.
const vm=require('node:vm');
const reopened=JSON.parse(JSON.stringify({
 ...source,infographic:{format:'landscape',blocks:[{...block,id:'margin',title:'Margin'}]}
}));
reopened.infographic=I.normalize(reopened.infographic);
assert.equal(I.metricText(reopened,reopened.infographic.blocks[0]),'24.33%');
const card={dataset:{infoKpi:'margin',fullValue:'24.33%'},textContent:'24.33%'};
let click,keyDown;
const root={
 addEventListener:(event,handler)=>{if(event==='click')click=handler;else if(event==='keydown')keyDown=handler;},
 querySelector:()=>null,
 querySelectorAll:selector=>selector==='[data-info-kpi]'?[card]:[]
};
const script=I.exportRuntime(reopened);
vm.runInNewContext(script.slice('<script>'.length,-'</script>'.length),{
 document:{querySelector:()=>root}
});
const selectRow=index=>click({target:{
 closest:selector=>selector.startsWith('.markpoint')?{dataset:{chartRow:String(index)}}:null
}});
selectRow(0);
assert.equal(card.textContent,'30%');
selectRow(2);
assert.equal(card.textContent,'—');
selectRow(2);
assert.equal(card.textContent,'24.33%');
console.log('Saved formula and standalone HTML checks passed: full margin, row filter, zero denominator, reset.');

const extreme={headers:['Row','Value'],rows:[['A',1e308],['B',1e308],['C',-1e308]]};
assert.equal(F.evaluate('SUM([Value])',extreme).value,1e308);
assert.equal(F.evaluate('SUM([Value])',{...extreme,rows:extreme.rows.slice(0,2)}).value,null);

let prevented=false;
const keyTarget={closest:selector=>selector.startsWith('.markpoint')?{dataset:{chartRow:'0'}}:null};
keyDown({type:'keydown',key:'Enter',target:keyTarget,preventDefault:()=>{prevented=true;}});
assert.equal(card.textContent,'30%');
assert.equal(prevented,true);
keyDown({type:'keydown',key:'Escape',target:keyTarget,preventDefault:()=>{}});
assert.equal(card.textContent,'24.33%');
