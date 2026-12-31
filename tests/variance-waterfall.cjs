'use strict';
const assert=require('node:assert/strict'),W=require('../variance-waterfall.js'),B=require('../variance-bridge.js'),A=require('../aggregate-arithmetic.js');
const yes=()=>true,source=(rows,headers=['Region','FY2026','FY2027'])=>({chartId:'chart:bridge',revision:1,type:'bar',scope:'shared',complete:true,rowCount:rows.length,visible:true,static:true,singleAxis:true,filtered:false,visualOrder:'stored',headers,rows,source:{label:'PRIVATE ORIGINAL LABEL',note:'PRIVATE ORIGINAL NOTE',reference:'PRIVATE ORIGINAL URL'}});
const spec=s=>({from:{header:s.headers[1],measure:'Revenue',unit:'USD',scale:1000000,period:'FY2026'},to:{header:s.headers[2],measure:'Revenue',unit:'USD',scale:1000000,period:'FY2027'},partition:{categoryHeader:s.headers[0],wholeLabel:'All regions',additive:true,mutuallyExclusive:true,exhaustive:true},confirmed:true});
const input=()=>({title:'Revenue change by region',confirmed:true}),copy=structuredClone,seed=()=>source([['North',100,130],['South',50,20],['East',0,30],['West',-10,-40],['Flat',0,0]]);
let positives=0,holds=0,retained=0;
function hold(r,reason){assert.equal(r.status,'held',JSON.stringify(r));assert.deepEqual(Object.keys(r).sort(),['canApply','reason','status']);if(reason)assert.equal(r.reason,reason);holds++}
async function pass(s,opening,closing,deltas,d=spec(s),x=input()){
 const before=JSON.stringify([s,d,x]),r=W.review(s,d,x,yes);
 assert.equal(r.status,'review-required',JSON.stringify(r));assert(W.isCurrent(r));assert.equal(r.opening,opening);assert.equal(r.closing,closing);assert.deepEqual(r.rows.map(v=>v[1]),deltas);assert(!JSON.stringify(r).includes('PRIVATE'));
 const v=await W.confirm(s,d,x,r,{approved:true,current:yes});assert.equal(v.status,'confirmed-chart-draft',JSON.stringify(v));assert.equal(v.waterfallOpening,String(opening));assert.equal(v.waterfallTotal,true);assert.deepEqual(v.rows,r.rows);assert.equal(v.chartType,'waterfall');assert(!JSON.stringify(v).includes('PRIVATE'));assert.equal(JSON.stringify([s,d,x]),before);assert(!Object.isFrozen(s.rows));assert(!W.isCurrent(r));assert.equal(v.queryAudit.varianceWaterfall.fromHeader,d.from.header);
 hold(await W.confirm(s,d,x,r,{approved:true,current:yes}),'exact-fresh-waterfall-review-required');
 let b=opening;for(const [,delta] of v.rows){const old=b;b+=delta;assert.equal(b-old,delta)}assert.equal(b,closing);
 const p=copy(v);delete p.kind;delete p.status;delete p.canApply;delete p.chartType;p.type='waterfall';assert.equal((await W.verifyRetained(p,yes)).status,'retained-consistent');retained++;positives++;return p
}
(async()=>{
 const p=await pass(seed(),140,140,[30,-30,30,-30,0]);
 await pass(source([['A',1,2],['B',-1,-3]]),0,-1,[1,-2]);
 await pass(source([['A',-10,-20],['B',-1,0]]),-11,-20,[-10,1]);
 await pass(source([['A',.5,1.25],['B',-.5,-.25]]),0,1,[.75,.25]);
 await pass(source([['A',0,0],['B',0,0]]),0,0,[0,0]);
 await pass(source([['A',5,5],['B',2,2]]),7,7,[0,0]);
 await pass(source([['A',1,0],['B',2,3]]),3,3,[-1,1]);
 const s=seed(),reversed=spec(s);[reversed.from,reversed.to]=[reversed.to,reversed.from];await pass(s,140,140,[-30,30,-30,30,0],reversed);
 await pass(source([['A',100000,200000],['B',-10000,-30000]]),90000,170000,[100000,-20000]);
 await pass(source([['A',.125,.375],['B',0,-.25],['C',0,.5]]),.125,.625,[.25,-.25,.5]);
 const refused=[
 [source([['A',0,.1],['B',0,.2]]),null],
 [source([['A',.1,.3],['B',.2,.4]]),null],
 [source([['A',1e90,1e90],['B',0,1]]),null],
 [source([['A',1e9,1e9],['B',0,1]]),'waterfall-geometry-range'],
 [source([['A',0,1e-9],['B',0,2e-9]]),'waterfall-precision-unrepresentable'],
 [source([['A',0,1e13],['B',0,2e13]]),'waterfall-numeric-range'],
 [source([['Opening balance',1,2],['B',0,3]]),'waterfall-category-label'],
 [source([['Closing total',1,2],['B',0,3]]),'waterfall-category-label'],
 [source([['Ｒecorded total',1,2],['B',0,3]]),'waterfall-category-label'],
 [source([['An excessively long category',1,2],['B',0,3]]),'waterfall-category-label'],
 [source([['A',1,2],['Ａ',0,3]]),'ambiguous-category'],
 [source([['A',null,2],['B',0,3]]),'missing-or-invalid-numeric-cell'],
 [source(Array.from({length:8},(_,i)=>['R'+i,i,i+1])),'waterfall-row-count'],
 [source([['A',0,1]]),'unsupported-row-count'],
 [source([['A',1,2],['B',0,3]],['Revenue change','FY2026','FY2027']),'waterfall-header-collision']
 ];
 for(const [v,reason] of refused)hold(W.review(v,spec(v),input(),yes),reason);
 for(const mut of [d=>d.from.period=d.to.period,d=>d.to.scale=1000,d=>d.partition.additive=false,d=>d.partition.mutuallyExclusive=false,d=>d.partition.exhaustive=false,d=>d.confirmed=false]){const s=seed(),d=spec(s);mut(d);hold(W.review(s,d,input(),yes))}
 for(const mut of [s=>s.visible=false,s=>s.filtered=true,s=>s.type='line',s=>s.static=false,s=>s.visualOrder='custom',s=>s.singleAxis=false]){const s=seed();mut(s);hold(W.review(s,spec(s),input(),yes))}
 for(const x of [null,{}, {title:'',confirmed:true},{title:'Test',confirmed:false},{title:'Test',confirmed:true,source:'injected'}]){const s=seed();hold(W.review(s,spec(s),x,yes),'explicit-waterfall-declaration-required')}
 for(const mut of [(s,d,x)=>s.rows[0][2]=131,(s,d,x)=>s.rows[0]=s.rows[0].slice(),(s,d,x)=>d.to.period='FY2028',(s,d,x)=>x.title='Changed',(s,d,x)=>s.source.note='Changed private']){const s=seed(),d=spec(s),x=input(),r=W.review(s,d,x,yes);mut(s,d,x);assert(!W.isCurrent(r));hold(await W.confirm(s,d,x,r,{approved:true,current:yes}),'current-waterfall-scope-changed')}
 {const s=seed(),d=spec(s),x=input(),r=W.review(s,d,x,yes);hold(await W.confirm(s,d,x,r,{approved:false,current:yes}),'explicit-waterfall-approval-required');hold(await W.confirm(s,d,x,r,{approved:true,current:yes}),'exact-fresh-waterfall-review-required')}
 {const s=seed(),d=spec(s),x=input(),r=W.review(s,d,x,yes);hold(await W.confirm(s,d,x,copy(r),{approved:true,current:yes}),'exact-fresh-waterfall-review-required')}
 {const s=seed(),d=spec(s),x=input(),r=W.review(s,d,x,yes),r2=W.review(s,d,x,yes);assert(!W.isCurrent(r));hold(await W.confirm(s,d,x,r,{approved:true,current:yes}),'current-waterfall-scope-changed');assert(W.isCurrent(r2))}
 {const s=seed(),d=spec(s),x=input(),read=B.review(s,d,yes),confirmed=B.confirm(s,d,read,{approved:true,current:yes});hold(await W.confirm(s,d,x,confirmed,{approved:true,current:yes}),'exact-fresh-waterfall-review-required')}
 {const s=seed(),d=spec(s),x=input();let alive=true;const current=()=>alive,r=W.review(s,d,x,current),pending=W.confirm(s,d,x,r,{approved:true,current});alive=false;hold(await pending,'current-waterfall-scope-changed')}
 for(const mut of [v=>v.title='Changed',v=>v.rows[0][1]++,v=>v.rows.reverse(),v=>v.waterfallOpening='141',v=>v.waterfallTotal=false,v=>v.yTitle='EUR',v=>v.subtitle='Changed',v=>v.decimals=2,v=>v.categoryOrder=[1,0],v=>v.comparisonFiltered=true,v=>v.queryAudit.varianceWaterfall.period='extra',v=>v.queryAudit.varianceWaterfall.scale=1,v=>v.queryAudit.varianceWaterfall.contentSHA256='0'.repeat(64),v=>v.sourceNote='Not reviewed',v=>v.sourceLinks=[{title:'injected',url:'https://example.com'}],v=>v.type='bar']){const v=copy(p);mut(v);hold(await W.verifyRetained(v,yes))}
 assert.equal((await W.verifyRetained(copy(p),yes)).status,'retained-consistent');
 console.log('PASS variance waterfall '+positives+' exact charts, '+holds+' holds/replays, '+retained+' retained round trips');
})().catch(e=>{console.error(e);process.exitCode=1});
