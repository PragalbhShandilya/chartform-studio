'use strict';
const assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const Core=require('../comparison-annotation.js');
const basis={seriesHeader:'Revenue',measure:'Sales revenue',unit:'USD',scale:1000000,axisLabel:'USD millions'};
const source=(from=100,to=130,patch={})=>({chartId:'chart:synthetic-income',revision:1,type:'bar',scope:'shared',complete:true,rowCount:3,visible:true,static:true,singleAxis:true,filtered:false,visualOrder:'stored',
 headers:['Month','Revenue','Orders'],rows:[['Jan',from,7],['Feb',80,3],['Mar',to,9]],basis:{...basis},...patch});
const spec=(mode='absolute',patch={})=>({from:{category:'Jan',seriesHeader:'Revenue'},to:{category:'Mar',seriesHeader:'Revenue'},mode,basis:{...basis},declarationsConfirmed:true,...patch});
let validCount=0,heldCount=0;
function unavailable(r,reason){assert.equal(r.status,'unavailable');assert.equal(r.canApply,false);assert.deepEqual(Object.keys(r).sort(),['canApply','reason','status']);assert(Object.isFrozen(r));if(reason)assert.equal(r.reason,reason);heldCount++}
function held(r,reason){assert.equal(r.status,'held');assert.equal(r.canApply,false);assert.deepEqual(Object.keys(r).sort(),['canApply','reason','status']);if(reason)assert.equal(r.reason,reason);heldCount++}
function frozen(v){if(v&&typeof v==='object'){assert(Object.isFrozen(v));Object.values(v).forEach(frozen)}}
function bind(s=source(),p=spec()){
 const review=Core.reviewCreation(s,p);assert.equal(review.status,'review-required',review.reason);assert.equal(review.canApply,false);frozen(review);
 const approved=Core.confirmCreation(s,p,review,{approved:true,current:()=>true});assert.equal(approved.status,'review-complete',approved.reason);assert.equal(approved.canApply,false);assert.deepEqual(Object.keys(approved).sort(),['binding','canApply','status']);frozen(approved);
 return {review,binding:approved.binding}
}
const A=bind().binding,P=bind(source(),spec('relativePercent')).binding;
const bindingFields=['kind','version','chartId','chartType','categoryHeader','from','to','mode','basis'].sort();
assert.deepEqual(Object.keys(A).sort(),bindingFields);
assert.deepEqual(JSON.parse(JSON.stringify(A)),A);
assert.doesNotMatch(JSON.stringify(A),/storedValue|rowIndex|headerIndex|seriesIndex|displayApproximate|plainTextLabel|revision|numerator|denominator/);
function value(s,b,n,d,display,approximate,expectedDirection){
 const r=Core.evaluate(s,b);assert.equal(r.status,'available',r.reason);assert.equal(r.canApply,false);frozen(r);
 assert.deepEqual(r.measurement.exact,{numerator:n,denominator:d});assert.equal(r.measurement.display,display);assert.equal(r.measurement.displayApproximate,approximate);assert.equal(r.measurement.direction,expectedDirection);
 assert.equal(r.measurement.representation,b.mode==='absolute'?'stored-unit-delta':'relative-percent');assert.equal(r.measurement.unit,b.mode==='absolute'?b.basis.unit:'%');assert.equal(r.measurement.scale,b.mode==='absolute'?b.basis.scale:1);
 assert.equal(r.renderEvidence.geometry,'requires-current-rendered-mark-positions');assert.equal(r.renderEvidence.chart.revision,s.revision);assert.deepEqual(r.renderEvidence.basis,b.basis);
 assert.equal(r.renderEvidence.from.category,b.from.category);assert.equal(r.renderEvidence.to.category,b.to.category);assert.equal(r.renderEvidence.from.seriesHeader,b.from.seriesHeader);assert.equal(r.renderEvidence.to.seriesHeader,b.to.seriesHeader);
 assert.equal(r.renderEvidence.from.storedValue,s.rows[r.renderEvidence.from.rowIndex][r.renderEvidence.from.headerIndex]);assert.equal(r.renderEvidence.to.storedValue,s.rows[r.renderEvidence.to.rowIndex][r.renderEvidence.to.headerIndex]);
 assert.equal(r.renderEvidence.from.canonicalStoredValue,String(r.renderEvidence.from.storedValue));assert.equal(r.renderEvidence.to.canonicalStoredValue,String(r.renderEvidence.to.storedValue));
 assert.equal(r.renderEvidence.from.seriesIndex,r.renderEvidence.from.headerIndex-1);assert.equal(r.renderEvidence.to.seriesIndex,r.renderEvidence.to.headerIndex-1);
 assert.equal(r.renderEvidence.plainTextLabel.includes('≈'),approximate);
 validCount++;return r
}
const r=value(source(),A,'30','1','30',false,'increase');
assert.equal(r.renderEvidence.plainTextLabel,'Δ +30 USD × 1,000,000 (stored units)');
assert.equal(value(source(),P,'30','1','30',false,'increase').renderEvidence.plainTextLabel,'Relative +30%');
const reordered=source(100,130,{revision:2,headers:['Month','Orders','Revenue'],rows:[['Mar',9,130],['Feb',3,80],['Jan',7,100]]});
const q=value(reordered,A,'30','1','30',false,'increase');assert.deepEqual([q.renderEvidence.from.rowIndex,q.renderEvidence.to.rowIndex,q.renderEvidence.from.headerIndex],[2,0,2]);
const changed=source(100,90,{revision:3});value(changed,A,'-10','1','-10',false,'decrease');value(changed,P,'-10','1','-10',false,'decrease');assert.equal(r.measurement.display,'30');assert.equal(Core.evaluate(changed,JSON.parse(JSON.stringify(A))).measurement.display,'-10');
value(source(-4.5,1.25),A,'23','4','5.75',false,'increase');
value(source(-1.25,-4.5),A,'-13','4','-3.25',false,'decrease');
value(source(0,25),A,'25','1','25',false,'increase');
value(source(0,0),A,'0','1','0',false,'unchanged');
value(source(100,0),P,'-100','1','-100',false,'decrease');
value(source(100,-25),P,'-125','1','-125',false,'decrease');
value(source(100,100),P,'0','1','0',false,'unchanged');
value(source(0.1,0.3),A,'1','5','0.2',false,'increase');
value(source(0.1,0.3),P,'200','1','200',false,'increase');
value(source(0.3,0.1),P,'-200','3','-66.6666666667',true,'decrease');
value(source(3,4),P,'100','3','33.3333333333',true,'increase');
value(source(0.000001,0),A,'-1','1000000','-0.000001',false,'decrease');
value(source(0.000001,0),P,'-100','1','-100',false,'decrease');
const fine=value(source(1e14,1e14+1),A,'1','1','1',false,'increase');assert.notEqual(fine.renderEvidence.from.canonicalStoredValue,fine.renderEvidence.to.canonicalStoredValue);
value(source(1e14,1e14+1),P,'1','1000000000000','1e-12',false,'increase');
value(source(0,0.123456789012345),A,'24691357802469','200000000000000','0.123456789012',true,'increase');
value(source(1e-307,2e-307),P,'100','1','100',false,'increase');
value(source(0,1e100),A,'1'+'0'.repeat(100),'1','1e+100',false,'increase');
value(source(0,2.2250738585072014e-308),A,'11125369292536007','5'+'0'.repeat(323),'2.22507385851e-308',true,'increase');
const line=source(100,130,{type:'line'});const lineBinding=bind(line).binding;value(line,lineBinding,'30','1','30',false,'increase');
const pb={seriesHeader:'Revenue',measure:'Rate',unit:'%',scale:1,axisLabel:'Percent stored values'};
const ps=source(5,10,{basis:pb}),pBinding=bind(ps,spec('absolute',{basis:{...pb}})).binding;
assert.equal(value(ps,pBinding,'5','1','5',false,'increase').renderEvidence.plainTextLabel,'Δ +5 % (stored units)');
for(const from of [0,-1,-100])unavailable(Core.evaluate(source(from,5),P),'nonpositive-relative-baseline');
unavailable(Core.evaluate(source(100,null),A),'missing-selected-value');
unavailable(Core.evaluate(source(null,130),P),'missing-selected-value');
unavailable(Core.evaluate(source(1e-307,1e100),P),'result-out-of-range');
unavailable(Core.evaluate(source(-1e100,1e100),A),'result-out-of-range');
unavailable(Core.evaluate(source(Number.MIN_VALUE,130),A),'invalid-cell');
unavailable(Core.evaluate(source(2.2250738585072014e-308,2.225073858507202e-308),A),'result-not-representable');
// Exact delta below the normal limit despite a rounded normal-looking label.
unavailable(Core.evaluate(source(4.450147717014403e-308,2.225073858507202e-308),A),'result-not-representable');
for(const v of [NaN,Infinity,-Infinity,1e101,-0,'100'])unavailable(Core.evaluate(source(v,130),A),'invalid-cell');
for(const patch of [{type:'horizontal'},{type:'normalized'},{type:'combo'},{type:'scatter'},{scope:'panel'},{complete:false},{visible:false},{static:false},{singleAxis:false},{filtered:true},{visualOrder:'custom'},{rowCount:4}])unavailable(Core.evaluate(source(100,130,patch),A));
unavailable(Core.evaluate(source(100,130,{chartId:'chart:different'}),A),'source-identity-mismatch');
unavailable(Core.evaluate(source(100,130,{type:'line'}),A),'source-identity-mismatch');
unavailable(Core.evaluate(source(100,130,{headers:['Quarter','Revenue','Orders']}),A),'source-identity-mismatch');
for(const patch of [{unit:'EUR'},{scale:1},{axisLabel:'USD'},{measure:'Margin'}])unavailable(Core.evaluate(source(100,130,{basis:{...basis,...patch}}),A),'source-basis-mismatch');
unavailable(Core.evaluate(source(100,130,{basis:{...basis,axisLabel:''}}),A),'invalid-basis');
unavailable(Core.evaluate(source(100,130,{headers:['Month','Orders','Profit'],basis:{...basis,seriesHeader:'Profit'}}),A),'source-basis-mismatch');
for(const rename of ['April','mar','Ｍａｒ'])unavailable(Core.evaluate(source(100,130,{rows:[['Jan',100,7],['Feb',80,3],[rename,130,9]]}),A),'anchor-missing');
for(const duplicate of ['Jan','jan','Ｊａｎ'])unavailable(Core.evaluate(source(100,130,{rows:[['Jan',100,7],[duplicate,80,3],['Mar',130,9]]}),A),'ambiguous-category');
for(const duplicate of ['Revenue','revenue','Ｒｅｖｅｎｕｅ'])unavailable(Core.evaluate(source(100,130,{headers:['Month','Revenue',duplicate]}),A),'ambiguous-header');
unavailable(Core.evaluate(source(100,130,{rows:[['Jan',100,7],['Fe\u202eb',80,3],['Mar',130,9]]}),A),'invalid-cell');
unavailable(Core.evaluate(source(100,130,{rows:[['Jan',100,7],['Feb',80,NaN],['Mar',130,9]]}),A),'invalid-cell');
unavailable(Core.evaluate(source(),{...A,previousValue:30}),'invalid-binding');
unavailable(Core.reviewCreation(source(),spec('absolute',{from:{category:'Jan',seriesHeader:'Revenue'},to:{category:'Jan',seriesHeader:'Revenue'}})),'distinct-same-series-points-required');
unavailable(Core.reviewCreation(source(),spec('absolute',{to:{category:'Mar',seriesHeader:'Orders'}})),'distinct-same-series-points-required');
unavailable(Core.reviewCreation(source(),spec('absolute',{declarationsConfirmed:false})),'explicit-declaration-required');
unavailable(Core.reviewCreation(source(),spec('absolute',{basis:{...basis,unit:'EUR'}})),'source-basis-mismatch');
assert.deepEqual(Core.evaluate({},null),{status:'not-bound',canApply:false,reason:'no-binding'});
// No accessor reads from ordinary typed records, no freezing live objects.
let calls=0;const getter=source();Object.defineProperty(getter,'rows',{get(){calls++;return []},enumerable:true});
unavailable(Core.reviewCreation(getter,spec()),'invalid-source');assert.equal(calls,0);
const sparse=source();delete sparse.rows[1];unavailable(Core.evaluate(sparse,A),'incomplete-chart');
const original=source(),request=spec(),before=structuredClone(original),draft=Core.reviewCreation(original,request);
assert.deepEqual(original,before);assert(!Object.isFrozen(original)&&!Object.isFrozen(original.rows)&&!Object.isFrozen(request.basis));
held(Core.confirmCreation(original,request,structuredClone(draft),{approved:true,current:()=>true}),'stale-creation-review');
held(Core.confirmCreation(original,request,draft,{approved:false,current:()=>true}),'explicit-current-approval-required');
assert.equal(Core.confirmCreation(original,request,draft,{approved:true,current:()=>true}).status,'review-complete');
held(Core.confirmCreation(original,request,draft,{approved:true,current:()=>true}),'stale-creation-review');
for(const edit of [s=>{s.rows.reverse();s.revision++},s=>{s.rows[2][1]=90},s=>{s.rows=structuredClone(s.rows)},s=>{s.revision++},s=>{s.basis.unit='EUR'}]){
 const s=source(),p=spec(),review=Core.reviewCreation(s,p);edit(s);held(Core.confirmCreation(s,p,review,{approved:true,current:()=>true}),'stale-creation-review');
}
const s=source(),p=spec(),preview=Core.reviewCreation(s,p);
held(Core.confirmCreation(s,p,preview,{approved:true,current:()=>{s.rows[2][1]=90;return true}}),'stale-creation-review');
const s2=source(),p2=spec(),rv=Core.reviewCreation(s2,p2);
held(Core.confirmCreation(structuredClone(s2),p2,rv,{approved:true,current:()=>true}),'stale-creation-review');
const s3=source(),p3=spec(),r3=Core.reviewCreation(s3,p3);p3.basis={...p3.basis};
held(Core.confirmCreation(s3,p3,r3,{approved:true,current:()=>true}),'stale-creation-review');
const s4=source(),p4=spec(),r4=Core.reviewCreation(s4,p4);held(Core.confirmCreation(s4,p4,r4,{approved:true,current:async()=>true}),'explicit-current-approval-required');
const s5=source(),p5=spec(),r5=Core.reviewCreation(s5,p5),opts={approved:true,current:()=>{opts.approved=false;return true}};
held(Core.confirmCreation(s5,p5,r5,opts),'stale-creation-review');
// Independent arithmetic oracle: exact canonical decimal fractions and
// ROUND_HALF_UP twelve-significant-digit display, not native binary subtraction.
let seed=20261230;function num(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return ((seed%2000001)-1000000)/1000}
const generated=[];
for(let i=0;i<100;i++){
 const base=Math.abs(num())||1,end=num();
 for(const binding of [A,P]){
  const result=Core.evaluate(source(base,end),binding);assert.equal(result.status,'available',result.reason);
  generated.push({from:String(base),to:String(end),mode:binding.mode,...result.measurement})
 }
}
const verify=spawnSync('python3',['-B','-c',[
 'from decimal import Decimal, localcontext, ROUND_HALF_UP',
 'from fractions import Fraction',
 'import json,sys',
 'cases=json.load(sys.stdin)',
 'for c in cases:',
 ' a,b=Fraction(c["from"]),Fraction(c["to"]); exact=b-a',
 ' if c["mode"]=="relativePercent": exact=exact/a*100',
 ' assert exact==Fraction(int(c["exact"]["numerator"]),int(c["exact"]["denominator"]))',
 ' assert (Fraction(c["display"])!=exact)==c["displayApproximate"]',
 ' with localcontext() as ctx:',
 '  ctx.prec=12;ctx.rounding=ROUND_HALF_UP;rounded=Decimal(exact.numerator)/Decimal(exact.denominator)',
 '  assert Decimal(c["display"])==rounded',
 'print(len(cases))'
].join('\n')],{input:JSON.stringify(generated)});
assert.equal(verify.status,0,verify.stderr.toString());assert.equal(verify.stdout.toString().trim(),'200');
console.log('Comparison annotation pure PASS',validCount,'explicit exact values,',heldCount,'unavailable/held, and 200 independent Fraction/Decimal arithmetic and display cases. No chart writes or saved numeric prose.');
