'use strict';
const {deriveRatioCandidate}=require('../ratio-oracle.js');let seed=123456789;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32};
const spec={numeratorIndex:1,numeratorHeader:'A',denominatorIndex:2,denominatorHeader:'B',outputHeader:'R (%)',representation:'percent',numeratorUnit:'U',denominatorUnit:'U',numeratorPeriod:'P',denominatorPeriod:'P',declarationsConfirmed:true,zeroDenominator:'null',missing:'null',signed:'preserve',rounding:'canonical-15-significant-half-away'};
const val=()=>{let r=rand(),v=r<.1?null:r<.2?0:(1+Math.floor(rand()*999999))*10**(-300+Math.floor(rand()*390))*(rand()<.5?-1:1);return Object.is(v,-0)?0:v};
for(let i=0;i<300;i++){
 const a=val(),b=val();
 for(const rep of ['percent','fraction']){
  const s={...spec,representation:rep,outputHeader:rep==='percent'?'R (%)':'R (ratio)'},result=deriveRatioCandidate({headers:['K','A','B'],rows:[['X',a,b],['control',1,1]]},s);
  if(result.status==='verified'){const e=result.evidence[0];console.log(JSON.stringify({a:a===null?null:String(a),b:b===null?null:String(b),rep,status:result.status,e:{...e,value:e.value===null?null:String(e.value)}}));}
  else console.log(JSON.stringify({a:a===null?null:String(a),b:b===null?null:String(b),rep,status:result.status,reason:result.reason}));
 }
}
