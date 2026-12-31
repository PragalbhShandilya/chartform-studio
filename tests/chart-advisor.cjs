'use strict';
const assert=require('node:assert/strict'),Advisor=require('../chart-advisor.js');
const source=(rows,headers=['Category','Revenue'],extra={})=>({chartId:'chart:one',revision:1,type:'bar',scope:'shared',complete:true,rowCount:rows.length,visible:true,static:true,singleAxis:true,filtered:false,visualOrder:'stored',headers,rows,source:{label:'Synthetic source',note:'Literal amounts',reference:'Synthetic reference'},...extra});
const req=(s,goal='comparison',extra={})=>({goal,series:s.headers.slice(1).map(header=>({header,measure:'Revenue',unit:'USD',scale:1000000,period:'Declared observations'})),cadence:null,whole:null,confirmed:true,...extra});
const whole={label:'All revenue segments',mutuallyExclusive:true,exhaustive:true};
const copy=x=>JSON.parse(JSON.stringify(x)),types=r=>r.options.map(v=>v.type);
let positives=0,holds=0;
function pass(s,d,expected){const before=JSON.stringify([s,d]),r=Advisor.review(s,d);assert.equal(r.status,'review-required',r.reason);assert.equal(r.canApply,false);assert.deepEqual(types(r),expected);assert.deepEqual(r.source,s);assert.deepEqual(r.declaration,d);assert.equal(JSON.stringify([s,d]),before);assert(Object.isFrozen(r)&&Object.isFrozen(r.source.rows)&&Object.isFrozen(r.source.rows[0])&&Object.isFrozen(r.options[0]));assert(!Object.isFrozen(s.rows));positives++;return r}
function held(s,d,reason){const r=Advisor.review(s,d);assert.equal(r.status,'held',reason);assert.equal(r.canApply,false);assert(!r.options&&!r.source&&!r.declaration);if(reason)assert.equal(r.reason,reason);holds++;return r}
let s=source([['South',0],['North',null],['East',-5]]),d=req(s),r=pass(s,d,['bar','horizontal']);assert.deepEqual(r.evidence,{observed:2,missing:1,observedZero:1,temporal:null,composition:null,order:'recorded-order-no-sort',coverage:'complete-declared-table-no-transformation',caveat:'These are suggestions, not a guarantee of best design or export fidelity.'});
r=pass(s,req(s,'ranking'),['horizontal','bar']);assert.match(r.evidence.caveat,/No ranking or sorting/);assert.deepEqual(r.source.rows,s.rows);
s=source([['Long explicit category description',10,0],['Short',null,7]],['Segment','Actual','Plan']);pass(s,req(s),['horizontal','bar']);
s=source(Array.from({length:100},(_,i)=>['Category '+i,i]));pass(s,req(s),['horizontal','bar']);
for(const [cadence,labels,format] of [['year',['2020','2021','2022'],'YYYY'],['quarter',['2024Q3','2024Q4','2025Q1'],'YYYYQn'],['quarter',['2024-Q4','2025-Q1'],'YYYY-Qn'],['month',['2024-11','2024-12','2025-01'],'YYYY-MM']]){
 s=source(labels.map((l,i)=>[l,i]));d=req(s,'time',{cadence});r=pass(s,d,['line','bar']);assert.deepEqual(r.evidence.temporal,{cadence,format,first:labels[0],last:labels.at(-1),count:labels.length});assert.equal(r.evidence.observedZero,1)
}
for(const [cadence,labels,reason] of [['year',['2020','2022'],'calendar-order-or-gap'],['year',['1899','1900'],'invalid-calendar-label'],['month',['2099-12','2100-01'],'invalid-calendar-label'],['year',['2021','2020'],'calendar-order-or-gap'],['year',['FY2024','FY2025'],'invalid-calendar-label'],['quarter',['2024Q3','2024Q5'],'invalid-calendar-label'],['quarter',['2024Q4','2025Q2'],'calendar-order-or-gap'],['quarter',['2024-Q4','2025Q1'],'mixed-calendar-format'],['quarter',['Q4 2024','Q1 2025'],'invalid-calendar-label'],['month',['2024-12','2025-02'],'calendar-order-or-gap'],['month',['2024-12','2025-13'],'invalid-calendar-label'],['month',['2024-1','2024-2'],'invalid-calendar-label'],['month',['Dec','Jan'],'invalid-calendar-label']]){
 s=source(labels.map(l=>[l,1]));held(s,req(s,'time',{cadence}),reason)
}
s=source([['2024',1,3],['2025',0,null]],['Year','Actual','Plan']);held(s,req(s,'time',{cadence:'year'}),'missing-temporal-observations');
s=source([['2024',1],['2025',2]]);held(s,req(s,'time'),'explicit-cadence-required');pass(s,req(s),['bar','horizontal']); // no implicit time inference
for(const count of [2,6,7,100]){
 s=source(Array.from({length:count},(_,i)=>['Part '+i,1]));r=pass(s,req(s,'composition',{whole:copy(whole)}),count<=6?['bar','pie','donut']:['bar']);assert.deepEqual(r.evidence.composition.totalStored,{numerator:String(count),denominator:'1'})
}
s=source([['A',0],['B',3]]);r=pass(s,req(s,'composition',{whole:copy(whole)}),['bar']);assert.equal(r.evidence.composition.zeroCategories,1);assert.match(r.excluded[0].reason,/no visible sector/);
s=source([['A',1e100],['B',1e100]]);r=pass(s,req(s,'composition',{whole:copy(whole)}),['bar','pie','donut']);assert.equal(BigInt(r.evidence.composition.totalStored.numerator),2n*10n**100n);
s=source([['A',1],['B',99]]);pass(s,req(s,'composition',{whole:copy(whole)}),['bar','pie','donut']);
s=source([['A',0.999],['B',99.001]]);r=pass(s,req(s,'composition',{whole:copy(whole)}),['bar']);assert.match(r.excluded[0].reason,/below 1%/);
s=source([['A',2.2250738585072014e-308],['B',1e100]]);r=pass(s,req(s,'composition',{whole:copy(whole)}),['bar']);
s=source([['A',0.1],['B',0.2]]);r=pass(s,req(s,'composition',{whole:copy(whole)}),['bar','pie','donut']);assert.deepEqual(r.evidence.composition.totalStored,{numerator:'3',denominator:'10'});
for(const [vals,reason] of [[[0,0],'nonpositive-composition-total'],[[1,-2],'negative-composition-observation'],[[0,null],'missing-composition-observations']]){s=source(vals.map((v,i)=>['Part '+i,v]));held(s,req(s,'composition',{whole:copy(whole)}),reason)}
s=source([['A',1],['B',2]]);held(s,req(s,'composition'),'explicit-whole-required');held(s,req(s,'composition',{whole:{...whole,exhaustive:false}}),'explicit-whole-required');held(s,req(s,'composition',{whole:{...whole,mutuallyExclusive:false}}),'explicit-whole-required');
s=source([['A',1,2],['B',2,3]],['Category','Actual','Plan']);held(s,req(s,'composition',{whole:copy(whole)}),'one-series-composition-required');
for(const change of [{unit:'EUR'},{measure:'Costs'},{scale:1},{period:'FY2025'},{header:'PLAN'}]){d=req(s);Object.assign(d.series[1],change);held(s,d,change.header?'series-identity-or-basis-mismatch':'incomparable-series-basis')}
for(const field of ['visible','static','singleAxis','complete']){s=source([['A',1],['B',2]],undefined,{[field]:false});held(s,req(s),'unsupported-chart-scope')}
for(const extra of [{filtered:true},{scope:'panel'},{visualOrder:'custom'},{type:'combo'}]){s=source([['A',1],['B',2]],undefined,extra);held(s,req(s),'unsupported-chart-scope')}
for(const [rows,reason] of [[[['A',1]],'unsupported-row-count'],[Array.from({length:101},(_,i)=>['P'+i,i]),'unsupported-row-count'],[[['A',null],['B',null]],'no-observed-values'],[[['A',1],['Ａ',2]],'ambiguous-category'],[[['A',1],['a',2]],'ambiguous-category'],[[['A',1],['A',2]],'ambiguous-category'],[[['A',1],['B',-0]],'invalid-cell'],[[['A',1],['B','2']],'invalid-cell'],[[['A',1],['B',Infinity]],'invalid-cell'],[[['A',1],['B',5e-324]],'invalid-cell'],[[['A',1],['B',1e101]],'invalid-cell'],[[['A',1],['B',undefined]],'invalid-cell']]){s=source(rows);held(s,req(s),reason)}
s=source([['A',null,1],['B',null,2]],['Category','Actual','Plan']);held(s,req(s),'series-without-observations');
s=source([['A',1],['B',2]],['Category','CATEGORY']);held(s,req(s),'ambiguous-header');
s=source([['A',1],['B',2]]);held(s,req(s,'comparison',{confirmed:false}),'explicit-declaration-required');
held({...s,rowCount:3},req(s),'incomplete-table');
let getter=0;const weird=copy(s);Object.defineProperty(weird.rows[0],'1',{enumerable:true,get(){getter++;return 1}});held(weird,req(weird),'invalid-row');assert.equal(getter,0);
const chooser=(type='bar',current=()=>true)=>({type,approved:true,current});
let choices=0;
function fresh(){const s=source([['A',1],['B',0]]),d=req(s),r=Advisor.review(s,d);return {s,d,r}}
function choiceHold(fn){const {s,d,r}=fresh();const v=fn(s,d,r);assert.equal(v.status,'held');assert.equal(v.canApply,false);assert(!v.choice&&!v.source);choices++}
let f=fresh();const confirmed=Advisor.confirmChoice(f.s,f.d,f.r,chooser());assert.equal(confirmed.status,'choice-reviewed');assert.equal(confirmed.canApply,false);assert.deepEqual(confirmed.choice,{type:'bar',chartId:'chart:one',revision:1});assert.deepEqual(confirmed.source,f.s);assert.equal(Advisor.confirmChoice(f.s,f.d,f.r,chooser()).status,'held');
choiceHold((s,d,r)=>Advisor.confirmChoice(copy(s),d,r,chooser()));
choiceHold((s,d,r)=>Advisor.confirmChoice(s,copy(d),r,chooser()));
choiceHold((s,d,r)=>Advisor.confirmChoice(s,d,copy(r),chooser()));
choiceHold((s,d,r)=>Advisor.confirmChoice(s,d,r,chooser('pie')));
choiceHold((s,d,r)=>Advisor.confirmChoice(s,d,r,{...chooser(),approved:false}));
choiceHold((s,d,r)=>Advisor.confirmChoice(s,d,r,chooser('bar',()=>false)));
choiceHold((s,d,r)=>Advisor.confirmChoice(s,d,r,chooser('bar',async()=>true)));
choiceHold((s,d,r)=>{s.rows[0][1]=9;return Advisor.confirmChoice(s,d,r,chooser())});
choiceHold((s,d,r)=>{s.rows[0]=copy(s.rows[0]);return Advisor.confirmChoice(s,d,r,chooser())});
choiceHold((s,d,r)=>{s.revision++;return Advisor.confirmChoice(s,d,r,chooser())});
choiceHold((s,d,r)=>Advisor.confirmChoice(s,d,r,chooser('bar',()=>{s.rows.reverse();return true})));
choiceHold((s,d,r)=>Advisor.confirmChoice(s,d,r,chooser('bar',()=>{d.series[0].unit='EUR';return true})));
choiceHold((s,d,r)=>{const o=chooser('bar',()=>{o.approved=false;return true});return Advisor.confirmChoice(s,d,r,o)});
console.log('Chart advisor pure PASS',positives,'positive reviews,',holds,'held requests,',choices,'held choices + one-shot replay. Exact zero/null/raw source and no transform or write.');
