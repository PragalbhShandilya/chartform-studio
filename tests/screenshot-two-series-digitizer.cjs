'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),D=require('../screenshot-two-series-digitizer.js'),S=require('../screenshot-digitizer.js');
let n=0;
const pass=fn=>{fn();n++},no=(fn,label)=>{assert.throws(fn,undefined,label);n++},copy=structuredClone;
const sample={image:{sha256:'a'.repeat(64),epoch:1,width:1000,height:500},scope:{slideId:'slide_1',projectRevision:2,requestEpoch:3,target:'ordinary-chart'},plot:{left:.1,right:.9,top:.1,bottom:.9},axis:{linearConfirmed:true,ticks:[{point:{x:.1,y:.25},value:50},{point:{x:.1,y:.75},value:-50}],barEndpointConfirmed:false},chartType:'line',title:'Actual versus plan',categoryHeader:'Month',axisUnit:'USD',seriesHeaders:['Actual','Plan'],categoricalConfirmed:true,sharedAxisConfirmed:true,categories:[{label:'Jan',anchor:{x:.25,y:.9},points:[{x:.251,y:.25},{x:.249,y:.375}]},{label:'Feb',anchor:{x:.5,y:.9},points:[{x:.5,y:.5},{x:.5015,y:.625}]},{label:'Mar',anchor:{x:.75,y:.9},points:[{x:.749,y:.75},{x:.751,y:.375}]}]};
let review;
pass(()=>{review=D.preview(sample);assert.deepEqual(review.rows,[['Jan',50,25],['Feb',0,-25],['Mar',-50,25]]);assert.equal(review.canApply,false);assert(Object.isFrozen(review)&&Object.isFrozen(review.witnesses[0].series[0]));assert.equal(review.witnesses[0].series[0].approximateValuePerImagePixel,.4);assert.equal(review.witnesses[1].series[1].seriesHeader,'Plan');assert.deepEqual(review.witnesses[0].anchor,sample.categories[0].anchor);assert.match(review.warning,/five significant digits/);assert.match(review.warning,/not a confidence interval/)});
pass(()=>{const original=copy(sample),r=D.confirm(sample,review,{approved:true,current:()=>true});assert.deepEqual(r.patch.headers,['Month','Actual','Plan']);assert.deepEqual(r.patch.rows,review.rows);assert.equal(r.patch.type,'line');assert.equal(r.estimated,true);assert.deepEqual(r.scope,sample.scope);assert.match(r.patch.source,/approximate/);assert.deepEqual(sample,original)});
pass(()=>{const x=copy(sample);x.axis.ticks.reverse();assert.deepEqual(D.preview(x).rows,review.rows)});
pass(()=>{const x=copy(sample);x.axis.ticks[0].value=-50;x.axis.ticks[1].value=50;assert.deepEqual(D.preview(x).rows,[['Jan',-50,-25],['Feb',0,25],['Mar',50,-25]])});
pass(()=>{const x=copy(sample);x.categories[0].points[0].x=.252;x.categories[0].points[1].x=.248;assert.deepEqual(D.preview(x).rows,review.rows)});
pass(()=>{const x=copy(sample);x.axis.ticks[0].value=1234567;x.categories[0].points[0].y=.333333;const r=D.preview(x);assert.equal(r.witnesses[0].series[0].estimate,Number(r.witnesses[0].series[0].unroundedEstimate.toPrecision(5)));assert.equal(r.rows[0][1],r.witnesses[0].series[0].estimate)});
pass(()=>{const x=copy(sample);x.categories=Array.from({length:100},(_,i)=>{const x=.15+i*.7/99;return {label:'Row '+i,anchor:{x,y:.9},points:[{x,y:.25},{x,y:.75}]}});const r=D.preview(x);assert.equal(r.rows.length,100);assert.equal(D.confirm(x,r,{approved:true,current:()=>true}).patch.rows.length,100)});
pass(()=>{for(const [j,name] of sample.seriesHeaders.entries()){const exact=S.preview({image:sample.image,scope:sample.scope,plot:sample.plot,axis:sample.axis,chartType:'line',title:sample.title,categoryHeader:sample.categoryHeader,valueHeader:name,axisUnit:sample.axisUnit,points:sample.categories.map(row=>({label:row.label,point:row.points[j]}))});assert.deepEqual(review.rows.map(row=>[row[0],row[j+1]]),exact.rows);assert.deepEqual(review.witnesses.map(row=>{const {seriesIndex,seriesHeader,...w}=row.series[j];return w}),exact.witnesses)}});
const invalid=[
 x=>delete x.seriesHeaders[0],x=>x.seriesHeaders.pop(),x=>x.seriesHeaders.push('Other'),x=>x.seriesHeaders[1]='actual',x=>x.seriesHeaders[1]='Ａｃｔｕａｌ',x=>x.seriesHeaders[1]='Month',x=>x.seriesHeaders[1]=' Plan',x=>x.seriesHeaders[1]='Plan\u200b',
 x=>x.categoricalConfirmed=false,x=>x.sharedAxisConfirmed=false,x=>x.axis.linearConfirmed=false,x=>x.axis.barEndpointConfirmed=true,x=>x.chartType='bar',x=>x.chartType='horizontal',x=>x.scope.target='panel',
 x=>x.categories.pop()&&x.categories.pop(),x=>x.categories=Array.from({length:101},()=>copy(x.categories[0])),x=>delete x.categories[1],x=>x.categories[1].label='jan',x=>x.categories[1].label='Ｊａｎ',x=>x.categories.reverse(),x=>x.categories[1].anchor.x=x.categories[0].anchor.x,
 x=>x.categories[0].anchor.x=.09,x=>x.categories[0].anchor.y=.95,
 x=>x.categories[0].points.pop(),x=>x.categories[0].points[1]=null,x=>delete x.categories[0].points[1],x=>x.categories[0].points[1].x=.253,x=>x.categories[0].points[0].x=.247,
 x=>x.categories[0].points[0].y=.24,x=>x.categories[2].points[1].y=.76,x=>x.categories[0].points[1].x=.09,
 x=>x.categories[0].points[1]=copy(x.categories[0].points[0]),x=>x.categories[0].points[1].y=.254,x=>x.categories[0].points[1].y=.252,
 x=>x.categories[0].points[1].y=NaN,x=>x.categories[0].points[1].y=-0,x=>x.categories[0].points[1].x=Infinity,
 x=>x.categories[0].anchor.extra=true,x=>x.categories[0].points[0].data='secret',x=>x.extra=true,x=>x.axis.ticks[0].value=x.axis.ticks[1].value,x=>x.axis.ticks[1].point.y=.25,x=>x.image.sha256='bad',x=>x.image.width=0,x=>x.plot.right=x.plot.left,x=>x.scope.requestEpoch=-1,
 x=>{x.categories[1].anchor.x=.254;x.categories[1].points=[{x:.254,y:.5},{x:.254,y:.625}]}
];
for(const [i,mut] of invalid.entries()){const x=copy(sample);mut(x);no(()=>D.preview(x),'invalid '+i)}
for(const mut of [x=>x.image.sha256='b'.repeat(64),x=>x.image.epoch++,x=>x.scope.slideId='slide_2',x=>x.scope.projectRevision++,x=>x.scope.requestEpoch++,x=>x.plot.left=.05,x=>x.axis.ticks[0].value=75,x=>x.seriesHeaders.reverse(),x=>x.categories[0].label='Other',x=>x.categories[0].anchor.y=.85,x=>x.categories[0].points[1].y=.4]){const x=copy(sample);mut(x);no(()=>D.confirm(x,review,{approved:true,current:()=>true}),'stale evidence')};
for(const mut of [r=>r.rows[0][1]=99,r=>r.witnesses[0].series[1].seriesHeader='Other',r=>r.witnesses[1].series[0].normalizedPoint.y=.9,r=>r.request.seriesHeaders.reverse(),r=>r.extra=true]){const r=copy(review);mut(r);no(()=>D.confirm(sample,r,{approved:true,current:()=>true}),'forged review')};
no(()=>D.confirm(sample,review,{approved:false,current:()=>true}),'no approval');
no(()=>D.confirm(sample,review,{approved:true,current:()=>false}),'stale current');
let calls=0;no(()=>D.confirm(sample,review,{approved:true,current:()=>++calls===1}),'stale mid-confirm');
let invoked=0;const getter=copy(sample);Object.defineProperty(getter.categories[0].points[1],'y',{enumerable:true,get(){invoked++;return .375}});no(()=>D.preview(getter),'accessor');assert.equal(invoked,0);
pass(()=>{new Function('module','require',fs.readFileSync(require.resolve('../screenshot-digitizer.js'),'utf8'))(undefined,undefined);new Function('module','require',fs.readFileSync(require.resolve('../screenshot-two-series-digitizer.js'),'utf8'))(undefined,undefined);assert.deepEqual(global.ChartformScreenshotTwoSeriesDigitizer.preview(sample),review)});
// Caller-supplied current() must not change input, review or approval
// before the draft is returned, even on the FINAL successful callback.
for(const at of [1,2])for(const [label,mut] of [
 ['project revision',(x)=>x.scope.projectRevision++],['image epoch',(x)=>x.image.epoch++],['series point',(x)=>x.categories[0].points[0].y=.28],
 ['review row',(x,r)=>r.rows[0][1]=99],['review witness',(x,r)=>r.witnesses[0].series[0].estimate=99],
 ['equal input identity',(x)=>x.scope=copy(x.scope)],['equal point identity',(x)=>x.categories[0].points[0]=copy(x.categories[0].points[0])],
 ['equal review identity',(x,r)=>r.rows[0]=copy(r.rows[0])],['equal witness identity',(x,r)=>r.witnesses=copy(r.witnesses)],
 ['approval false',(x,r,o)=>o.approved=false],['callback changed',(x,r,o)=>o.current=()=>true],['extra option',(x,r,o)=>o.stale=false],
 ['retyped approval',(x,r,o)=>Object.defineProperty(o,'approved',{enumerable:false,value:true})]
]){
 const x=copy(sample),r=copy(review);let count=0;
 const options={approved:true,current:()=>{if(++count===at)mut(x,r,options);return true}};
 no(()=>D.confirm(x,r,options),label+' callback '+at);assert.equal(count,at);
}
pass(()=>{const x=copy(sample),r=copy(review);let count=0;const opts={approved:true,current:()=>{count++;return true}};assert.deepEqual(D.confirm(x,r,opts).patch.rows,review.rows);assert.equal(count,2);assert.deepEqual(x,sample);assert.deepEqual(r,review);assert.equal(opts.approved,true)});
no(()=>D.confirm(sample,review,{approved:true,current:()=>{throw Error('failed callback')}}),'callback throws');
let asyncCalled=0;no(()=>D.confirm(sample,review,{approved:true,current:async()=>{asyncCalled++;return true}}),'async current rejected before invocation');assert.equal(asyncCalled,0);
no(()=>D.confirm(sample,review,{approved:true,current:()=>Promise.resolve(true)}),'Promise-returning callback rejected');
no(()=>D.confirm(sample,review,{approved:true,current:()=>1}),'only literal true accepted');
no(()=>D.confirm(sample,review,{approved:true,current:()=>true,extra:true}),'extra approval option');
let optGetter=0;const badOpts={current:()=>true};Object.defineProperty(badOpts,'approved',{enumerable:true,get(){optGetter++;return true}});no(()=>D.confirm(sample,review,badOpts),'option getter');assert.equal(optGetter,0);
let callbackGetter=0;no(()=>{const x=copy(sample),r=copy(review);D.confirm(x,r,{approved:true,current:()=>{Object.defineProperty(x.categories[0].points[0],'y',{enumerable:true,get(){callbackGetter++;return .25}});return true}})},'callback injects accessor');assert.equal(callbackGetter,0);
console.log(n+' complete two-series manual estimates, exact legacy arithmetic, geometry/ambiguity, evidence and stale/refusal checks PASS');
