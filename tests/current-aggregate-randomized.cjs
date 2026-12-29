'use strict';
const {calculateExact}=require('../aggregate-arithmetic.js');
let seed=0x34fa1;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32};
for(let trial=0;trial<200;trial++){
 const n=1+Math.floor(rand()*50),values=Array.from({length:n},()=>{const r=rand();if(r<.15)return null;if(r<.3)return 0;const magnitude=(1+Math.floor(rand()*999999))*10**(-320+Math.floor(rand()*415));return (rand()<.5?-1:1)*magnitude;});
 if(values.every(v=>v===null))values[0]=0;
 // Inputs in finite supported cap; exclude negative zero from the generator
 const clean=values.map(v=>Object.is(v,-0)?0:v);
 for(const op of ['sum','mean'])console.log(JSON.stringify({values:clean.map(v=>v===null?null:String(v)),op,result:calculateExact(clean,op)}));
}
