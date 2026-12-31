'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process'),Bridge=require('../variance-bridge.js'),Pivot=require('../long-data-pivot.js');
const copy=structuredClone,yes=()=>true,source=(rows,headers=['Region','FY2026','FY2027'],extra={})=>({chartId:'chart:bridge',revision:1,type:'bar',scope:'shared',complete:true,rowCount:rows.length,visible:true,static:true,singleAxis:true,filtered:false,visualOrder:'stored',headers,rows,source:{label:'Synthetic only',note:'Unverified source metadata PRIVATE_SENTINEL',reference:'Private reference not displayed'},...extra});
const req=(s)=>({from:{header:s.headers[1],measure:'Revenue',unit:'USD',scale:1000000,period:'FY2026'},to:{header:s.headers[2],measure:'Revenue',unit:'USD',scale:1000000,period:'FY2027'},partition:{categoryHeader:s.headers[0],wholeLabel:'All declared regions',additive:true,mutuallyExclusive:true,exhaustive:true},confirmed:true});
const num=x=>[x.numerator,x.denominator],run=(s,d=req(s),current=yes)=>Bridge.review(s,d,current);
let positives=0,holds=0,intents=0;
function pass(s,d=req(s),current=yes){const before=JSON.stringify([s,d]),r=run(s,d,current);assert.equal(r.status,'review-required',r.reason);assert.equal(r.canApply,false);assert(Bridge.isCurrent(r));assert.equal(JSON.stringify([s,d]),before);assert(!Object.isFrozen(s.rows));assert(Object.isFrozen(r.rows[0].delta));assert(!JSON.stringify(r).includes('PRIVATE_SENTINEL'));assert(r.summary.reconcilesExactly);positives++;return r}
function hold(r,reason){assert.equal(r.status,'held',JSON.stringify(r));assert.deepEqual(Object.keys(r).sort(),['canApply','reason','status']);if(reason)assert.equal(r.reason,reason);holds++}
(async()=>{
 const s=source([['North',100,130],['South',50,20],['East',0,30],['West',-10,-40],['Flat',0,0]]),d=req(s),r=pass(s,d);
 assert.deepEqual([r.summary.baseline,r.summary.current,r.summary.net,r.summary.positiveOffset,r.summary.negativeOffset].map(num),[['140','1'],['140','1'],['0','1'],['60','1'],['-60','1']]);
 assert.deepEqual(r.rows.map(x=>num(x.delta)),[['30','1'],['-30','1'],['30','1'],['-30','1'],['0','1']]);assert.deepEqual(r.largestPositive.map(x=>x.category),['North','East']);assert.deepEqual(r.largestNegative.map(x=>x.category),['South','West']);
 assert.equal(r.summary.direction,'unchanged');assert.deepEqual([r.summary.increased,r.summary.decreased,r.summary.unchanged],[2,2,1]);assert.equal(r.rows[4].baseline.value,0);assert.equal(r.rows[0].current.columnIndex,2);
 const confirmed=Bridge.confirm(s,d,r,{approved:true,current:yes});assert.equal(confirmed.status,'confirmed-read-only');assert(Bridge.isCurrent(confirmed));assert(!Bridge.isCurrent(r));hold(Bridge.confirm(s,d,r,{approved:true,current:yes}),'exact-review-required');
 let v=source([['A',.1,.3],['B',-.3,-.1],['C',.2,.1]]),z=pass(v);assert.deepEqual(z.rows.map(x=>num(x.delta)),[['1','5'],['1','5'],['-1','10']]);assert.deepEqual(num(z.summary.net),['3','10']);assert.deepEqual(z.largestPositive.map(x=>x.category),['A','B']);
 v=source([['A',1e90,1e90],['B',0,1]]);z=pass(v);assert.equal(z.summary.net.display,'1');assert(z.summary.current.displayApproximate);assert.equal(z.summary.current.numerator,(10n**90n+1n).toString());
 v=source([['A',-10,-20],['B',-1,0]],undefined,{type:'horizontal'});z=pass(v);assert.equal(z.summary.direction,'decrease');assert.deepEqual(num(z.summary.net),['-9','1']);
 v=source([['A',1,1],['B',-2,-2]]);z=pass(v);assert.deepEqual(z.largestPositive,[]);assert.deepEqual(z.largestNegative,[]);assert.equal(z.summary.unchanged,2);
 v=source([['A',5,2],['B',-4,-1]]);const reversed=req(v);[reversed.from,reversed.to]=[reversed.to,reversed.from];z=pass(v,reversed);assert.equal(z.rows[0].baseline.columnIndex,2);assert.deepEqual(z.rows.map(x=>num(x.delta)),[['3','1'],['-3','1']]);assert.equal(z.basis.from.period,'FY2027');assert.equal(z.basis.to.period,'FY2026');
 // Actual reviewed local CSV pivot producer, including exact physical periods
 // and additive category partition. Source adapter copies only the exact table.
 const f=new File(['Region,Period,Revenue\nNorth,FY2026,100\nNorth,FY2027,130\nWest,FY2026,-10\nWest,FY2027,-40\nEast,FY2026,0\nEast,FY2027,20'],'synthetic.csv'),catalog=await Pivot.inspect(f),mapping={categoryIndex:0,categoryHeader:'Region',seriesIndex:1,seriesHeader:'Period',metricIndex:2,metricHeader:'Revenue',unit:'USD',period:'Two declared periods',rowGrain:'One additive region-period observation',additiveRowsConfirmed:true,chartType:'bar'},preview=await Pivot.preview(f,catalog,mapping),produced=await Pivot.confirm(f,catalog,mapping,preview,{approved:true,current:yes});
 v=source(copy(produced.rows),copy(produced.headers));z=pass(v);assert.deepEqual(num(z.summary.net),['20','1']);assert.deepEqual(z.rows.map(x=>num(x.delta)),[['30','1'],['-30','1'],['20','1']]);assert.deepEqual(z.largestPositive.map(x=>x.category),['North']);assert.deepEqual(z.largestNegative.map(x=>x.category),['West']);
 for(const [mut,reason] of [
  [s=>s.complete=false,'unsupported-chart-scope'],[s=>s.filtered=true,'unsupported-chart-scope'],[s=>s.static=false,'unsupported-chart-scope'],[s=>s.singleAxis=false,'unsupported-chart-scope'],[s=>s.visible=false,'unsupported-chart-scope'],[s=>s.type='line','unsupported-chart-scope'],[s=>s.scope='panel','unsupported-chart-scope'],[s=>s.visualOrder='sorted','unsupported-chart-scope'],
  [s=>s.rowCount=3,'incomplete-table'],[s=>s.rowCount=1,'unsupported-row-count'],[s=>s.rows[0][1]=null,'missing-or-invalid-numeric-cell'],[s=>s.rows[0][2]=NaN,'missing-or-invalid-numeric-cell'],[s=>s.rows[0][1]=-0,'missing-or-invalid-numeric-cell'],[s=>s.rows[0][1]=5e-324,'missing-or-invalid-numeric-cell'],[s=>s.rows[0][2]=1e101,'missing-or-invalid-numeric-cell'],[s=>s.rows[0][1]='5','missing-or-invalid-numeric-cell'],[s=>s.rows[0][0]='Ｂ','ambiguous-category'],[s=>s.rows[0][0]='b','ambiguous-category'],[s=>s.headers[2]='ＦＹ２０２６','ambiguous-header'],[s=>s.headers.push('Other'),'exact-three-headers-required'],[s=>s.rows[0].push(9),'invalid-row'],[s=>s.source.note='bad\ncontrol','invalid-source-metadata']
 ]){v=source([['A',1,2],['B',2,3]]);mut(v);hold(run(v),reason)}
 for(const [mut,reason] of [[d=>d.confirmed=false,'explicit-declaration-required'],[d=>d.from.header='fy2026','exact-header-required'],[d=>d.to.header=d.from.header,'distinct-header-and-period-required'],[d=>d.to.period=d.from.period,'distinct-header-and-period-required'],[d=>d.to.period='fy2026','distinct-header-and-period-required'],[d=>d.to.unit='EUR','incomparable-basis'],[d=>d.from.scale=1,'incomparable-basis'],[d=>d.to.measure='Profit','incomparable-basis'],[d=>d.from.unit='percent','invalid-basis'],[d=>d.partition.additive=false,'explicit-additive-partition-required'],[d=>d.partition.exhaustive=false,'explicit-additive-partition-required'],[d=>d.partition.mutuallyExclusive=false,'explicit-additive-partition-required'],[d=>d.partition.categoryHeader='region','explicit-additive-partition-required'],[d=>d.extra=true,'invalid-declaration']]){
  v=source([['A',1,2],['B',2,3]]);const x=req(v);mut(x);hold(run(v,x),reason)
 }
 v=source([['A',1e100,-1e100],['B',0,0]]);hold(run(v),'exact-result-out-of-range');
 v=source([['A',1e100,1e100],['B',1e100,1e100]]);hold(run(v),'exact-result-out-of-range');
 v=source([['A',2.2250738585072014e-308,2.225073858507202e-308],['B',0,0]]);hold(run(v),'exact-result-out-of-range');
 let getter=0;v=source([['A',1,2],['B',2,3]]);Object.defineProperty(v.rows[0],'1',{enumerable:true,get(){getter++;return 1}});hold(run(v),'invalid-row');assert.equal(getter,0);
 const fresh=(owner=yes)=>{const s=source([['A',1,2],['B',2,3]]),d=req(s),r=pass(s,d,owner);return{s,d,r,owner}};
 let x=fresh();hold(Bridge.confirm(x.s,x.d,x.r,{approved:false,current:yes}),'explicit-approval-required');hold(Bridge.confirm(x.s,x.d,x.r,{approved:true,current:yes}),'exact-review-required');
 x=fresh();hold(Bridge.confirm(x.s,x.d,copy(x.r),{approved:true,current:yes}),'exact-review-required');
 x=fresh();x.s.rows[0][1]=9;assert(!Bridge.isCurrent(x.r));hold(Bridge.confirm(x.s,x.d,x.r,{approved:true,current:yes}),'stale-review');
 x=fresh();x.s.rows[0]=copy(x.s.rows[0]);hold(Bridge.confirm(x.s,x.d,x.r,{approved:true,current:yes}),'stale-review');
 x=fresh();x.d.from=copy(x.d.from);hold(Bridge.confirm(x.s,x.d,x.r,{approved:true,current:yes}),'stale-review');
 x=fresh();const newer=run(x.s,x.d);assert(Bridge.isCurrent(newer));hold(Bridge.confirm(x.s,x.d,x.r,{approved:true,current:yes}),'stale-review');
 let active=true;x=fresh(()=>active);active=false;hold(Bridge.confirm(x.s,x.d,x.r,{approved:true,current:x.owner}),'stale-review');
 let opts=null;const callback=()=>{if(opts)opts.approved=false;return true};x=fresh(callback);opts={approved:true,current:callback};hold(Bridge.confirm(x.s,x.d,x.r,opts),'stale-review');
 v=source([['A',1,2],['B',2,3]]);hold(run(v,req(v),async()=>true),'current-owner-required');hold(run(v,req(v),()=>false),'stale-review');
 const h=['Region','FY2026','FY2027'];for(const [prompt,kind] of [
  ['decompose change from "FY2026" to "FY2027" by category','variance-bridge-review'],['Please break down the change from "FY2027" to "FY2026" by category.','variance-bridge-review'],
  ['decompose change from "fy2026" to "FY2027" by category','held'],['decompose change from "Region" to "FY2027" by category','held'],['decompose change from "FY2026" to "FY2026" by category','held'],['decompose change from "FY2026" to "FY2027" by category; delete a slide','held'],['What drove the revenue change?','held'],['do not decompose change from "FY2026" to "FY2027" by category','held'],['explain percentage change from "FY2026" to "FY2027" by category','held'],['decompose change from "FY2026" to "FY2027" by category from uploaded workbook','other'],['Make the chart red','other'],['What is the total revenue?','other']
 ]){assert.equal(Bridge.intent(prompt,h).kind,kind,prompt);intents++}assert.equal(Bridge.intent('decompose change from "FY2026" to "FY2027" by category',h,{externalScope:true}).kind,'other');
 // Independent Python Fraction oracle, deterministic synthetic decimal tables.
 let seed=12345;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed},cases=[];
 for(let k=0;k<300;k++){
  const rows=Array.from({length:2+rnd()%10},(_,i)=>['R'+i,(rnd()%20001-10000)/10**(rnd()%4),(rnd()%20001-10000)/10**(rnd()%4)]),s=source(rows),r=run(s,req(s));assert.equal(r.status,'review-required',JSON.stringify(r));
  cases.push({rows:rows.map(row=>[row[0],String(row[1]),String(row[2])]),summary:Object.fromEntries(['baseline','current','net','positiveOffset','negativeOffset'].map(k=>[k,num(r.summary[k])])),delta:r.rows.map(x=>num(x.delta)),positive:r.largestPositive.map(x=>x.rowIndex),negative:r.largestNegative.map(x=>x.rowIndex)})
 }
 const py=spawnSync('python3',['-B','-c',`import json,sys
from fractions import Fraction as F
def t(x): return [str(x.numerator),str(x.denominator)]
for c in json.load(sys.stdin):
 a=[F(x[1]) for x in c['rows']];b=[F(x[2]) for x in c['rows']];d=[y-x for x,y in zip(a,b)]
 assert [t(x) for x in d]==c['delta']
 assert c['summary']==dict(baseline=t(sum(a)),current=t(sum(b)),net=t(sum(d)),positiveOffset=t(sum(x for x in d if x>0)),negativeOffset=t(sum(x for x in d if x<0)))
 assert c['positive']==[i for i,x in enumerate(d) if x>0 and x==max(d)]
 assert c['negative']==[i for i,x in enumerate(d) if x<0 and x==min(d)]
print('300 Python Fraction tables exact')`],{input:JSON.stringify(cases),encoding:'utf8'});assert.equal(py.status,0,py.stderr);console.log(py.stdout.trim());console.log('PASS variance bridge',positives,'positive reviews',holds,'holds',intents,'intent cases; exact ties, signed zero offsets, actual grouped producer, stale/one-shot, no mutation');
})().catch(e=>{console.error(e);process.exitCode=1});
