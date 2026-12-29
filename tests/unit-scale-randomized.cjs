'use strict';
const {deriveScaleCandidate}=require('../unit-scale-oracle.js');
let state=158694;const rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/2**32};
const scales=['units','thousands','millions','billions'];
for(let i=0;i<400;i++){
 const r=rand(),v0=r<.1?null:r<.2?0:(1+Math.floor(rand()*999999999))*10**(-320+Math.floor(rand()*410))*(rand()<.5?-1:1),v=Object.is(v0,-0)?0:v0;
 let src=scales[Math.floor(rand()*scales.length)],dst=scales[(scales.indexOf(src)+1+Math.floor(rand()*3))%scales.length];
 const spec={seriesIndex:1,metric:'A',sourceHeader:'A (USD '+src+')',targetHeader:'A (USD '+dst+')',sourceDimension:'USD',targetDimension:'USD',sourceScale:src,targetScale:dst,sourcePeriod:'P',targetPeriod:'P',declarationsConfirmed:true,missing:'preserve-null',signed:'preserve',arithmetic:'exact-canonical-decimal-no-rounding'};
 const result=deriveScaleCandidate({headers:['K',spec.sourceHeader],rows:[['X',v],['control',1]]},spec);
 if(result.status==='verified')console.log(JSON.stringify({v:v===null?null:String(v),src,dst,status:result.status,e:result.evidence[0],shift:result.factorPower10}));
 else console.log(JSON.stringify({v:v===null?null:String(v),src,dst,status:result.status,reason:result.reason}));
}
