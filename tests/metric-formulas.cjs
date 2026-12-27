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

// Explicit, opt-in dimensional validation for multi-step metric cards.
const units=source.headers.slice(1).map(column=>({column,unit:'₹ crore',period:'FY26'}));
const typed={formulaUnits:units,completeRows:true,percent:true};
const marginResult=F.evaluate(margin,source,typed);
assert.equal(marginResult.error,null);
assert.equal(marginResult.used,3);
assert.deepEqual(marginResult.dimensions,{unit:[],period:'FY26'});
assert.ok(Math.abs(marginResult.value-73/300*100)<1e-12);
assert.deepEqual(F.evaluate(profit,source,{...typed,percent:false}).dimensions,{unit:[{name:'₹ crore',power:1}],period:'FY26'});
assert.match(F.evaluate(profit,source,typed).error,/percentage formula/);
const incompatible=units.map(entry=>entry.column==='Cost'?{...entry,unit:'₹ lakh'}:entry);
assert.match(F.evaluate(profit,source,{formulaUnits:incompatible}).error,/incompatible/);
const badPeriod=units.map(entry=>entry.column==='Cost'?{...entry,period:'FY25'}:entry);
assert.match(F.evaluate(profit,source,{formulaUnits:badPeriod}).error,/different reporting periods/);
assert.match(F.evaluate(profit,source,{formulaUnits:units.slice(0,2)}).error,/Confirm.*Opex/);
assert.match(F.evaluate(profit,source,{formulaUnits:[...units,units[0]]}).error,/unique/);
assert.equal(F.evaluate('100*SUM([Revenue])/SUM([Revenue])',source,typed).value,100);
assert.equal(F.evaluate('SUM([Revenue])/SUM([Revenue])',{...source,rows:[['Zero',0,0,0]]},typed).value,null);
assert.equal(F.evaluate('SUM([Revenue])',{...source,rows:[['Zero',0,null,null]]},{formulaUnits:units}).value,0);
assert.equal(F.evaluate('SUM([Revenue])',{...source,rows:[['Blank',null,0,0]]},{formulaUnits:units}).value,null);
const weighted={headers:['Region','Volume','Unit price'],rows:[['A',2,10],['B',0,30],['C',1,-2],['D',null,99]]};
const weightedUnits=[{column:'Volume',unit:'units',period:'FY26'},{column:'Unit price',unit:'₹/unit',period:'FY26'}];
const weightedMean=F.evaluate('SUM([Volume]*[Unit price])/SUM([Volume])',weighted,{formulaUnits:weightedUnits});
assert.equal(weightedMean.value,6);
assert.equal(weightedMean.used,3);
assert.deepEqual(weightedMean.dimensions.unit,[{name:'₹/unit',power:1}]);
// A zero denominator within a row must not silently combine a smaller
// numerator cohort with a larger denominator cohort.
const rowRatio='SUM([Cost]/[Revenue])/SUM([Opex])';
assert.match(F.evaluate(rowRatio,source,{formulaUnits:units}).error,/Invalid arithmetic in 1 source row/);
const legacy=F.evaluate(rowRatio,source);
assert.equal(legacy.invalidRows,1);
assert.equal(legacy.error,null);
assert.deepEqual(F.evaluate(profit,reordered,{formulaUnits:units}).dimensions.unit,[{name:'₹ crore',power:1}]);
assert.equal(F.evaluate(profit,reordered,{formulaUnits:units}).value,118);
const typedBlock={...block,id:'typed-margin',title:'Typed margin',formulaUnits:units};
const typedProject={...source,color:'#849cff',background:'#000000',type:'bar',title:'Typed metrics',infographic:{format:'landscape',blocks:[typedBlock]}};
const savedTyped=JSON.parse(JSON.stringify(typedProject));
savedTyped.infographic=I.normalize(savedTyped.infographic);
assert.deepEqual(savedTyped.infographic.blocks[0].formulaUnits,units);
assert.equal(I.metricText(savedTyped,savedTyped.infographic.blocks[0]),'24.33%');
assert.match(I.render(savedTyped,()=>'<svg/>'),/data-info-kpi="typed-margin" data-full-value="24.33%"/);
const badTyped={...savedTyped,infographic:{...savedTyped.infographic,blocks:[{...savedTyped.infographic.blocks[0],formulaUnits:incompatible}]}};
assert.equal(I.metricText(badTyped,badTyped.infographic.blocks[0]),'—');
assert.match(I.metricNotes(badTyped).join(' '),/incompatible/);
assert.match(I.render(badTyped,()=>'<svg/>'),/data-info-kpi="typed-margin" data-full-value="—"/);
assert.match(I.exportRuntime(badTyped),/"value":"—"/);
// Explicit malformed metadata must not be discarded into unchecked mode.
const badMetadata=I.normalize({format:'landscape',blocks:[{...typedBlock,formulaUnits:{}}]}).blocks[0];
assert.equal(I.metricText(source,badMetadata),'—');
const sourceRuntime=I.exportRuntime(savedTyped);
assert.match(sourceRuntime,/"value":"30%"/);
assert.match(sourceRuntime,/"value":"—"/);
console.log('Typed metric formula dimensions, period compatibility, invalid arithmetic, roundtrip, SVG and standalone HTML passed.');

// Imported panels with their own explicit tables must never use shared
// table indices to cross-filter an unrelated metric or vice versa.
const isolatedBlock={...typedBlock,id:'isolated-margin',localTable:{headers:source.headers,rows:[['Other',50,20,5]]}};
const independent={...savedTyped,infographic:{format:'landscape',blocks:[typedBlock,isolatedBlock,{id:'isolated-chart',kind:'chart',localTable:{headers:['Other','Amount'],rows:[['Unrelated A',999]]}}]}};
const independentSvg=I.render(independent,()=>'<svg/>');
assert.match(independentSvg,/data-info-local-table="true" data-info-id="isolated-margin"/);
assert.match(independentSvg,/data-info-kpi="isolated-margin" data-full-value="50%"/);
assert.match(independentSvg,/data-info-kpi="typed-margin" data-full-value="24.33%"/);
assert.doesNotMatch(I.metricNotes(independent).join(' '),/Typed margin.*uses 1 of 4/);
const runtime=I.exportRuntime(independent);
assert.doesNotMatch(runtime,/"isolated-margin":\[/,'Local metrics are not serialized into shared-row filtering payload');
const sharedCard={dataset:{infoKpi:'typed-margin',fullValue:'24.33%'},textContent:'24.33%'};
const localCard={dataset:{infoKpi:'isolated-margin',fullValue:'50%'},textContent:'50%',closest:selector=>selector==='[data-info-local-table]'?{}:null};
let independentClick;
const independentRoot={addEventListener:(event,fn)=>{if(event==='click')independentClick=fn},querySelector:()=>null,querySelectorAll:selector=>selector==='[data-info-kpi]'?[sharedCard,localCard]:[]};
vm.runInNewContext(runtime.slice(8,-9),{document:{querySelector:()=>independentRoot}});
const markEvent=local=>({target:{closest:selector=>selector.startsWith('.markpoint')?{dataset:{chartRow:'0'},closest:s=>local&&s==='[data-info-local-table]'?{}:null}:null}});
independentClick(markEvent(true));assert.equal(sharedCard.textContent,'24.33%');assert.equal(localCard.textContent,'50%');
independentClick(markEvent(false));assert.equal(sharedCard.textContent,'30%');assert.equal(localCard.textContent,'50%');
console.log('Independent local panel metrics cannot be cross-filtered using shared table row indices.');
