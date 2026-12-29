(function(root){
'use strict';
// Exact arithmetic of Number.toString canonical decimals, *not* original source
// lexical precision or exact IEEE-754 binary rational. No chart write permission.
const own=(x,k)=>Object.hasOwn(x,k),fail=r=>{throw Error(r)};
const pow10=n=>{if(!Number.isSafeInteger(n)||n<0||n>900)fail('decimal-exponent-range');return 10n**BigInt(n)};
const abs=v=>v<0n?-v:v;
function gcd(a,b){a=abs(a);b=abs(b);while(b)[a,b]=[b,a%b];return a}
function parts(v,max=1e100){
 if(typeof v!=='number'||!Number.isFinite(v)||Object.is(v,-0)||Math.abs(v)>max)fail('invalid-numeric-cell');
 const m=/^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(v));
 if(!m)fail('invalid-canonical-decimal');
 const f=m[3]||'',exp=Number(m[4]||0)-f.length;
 if(!Number.isSafeInteger(exp)||exp< -340||exp>103)fail('decimal-exponent-range');
 return {coefficient:(m[1]?-1n:1n)*BigInt(m[2]+f),exp};
}
function rational(p){
 let n=p.coefficient,d=1n;if(p.exp>=0)n*=pow10(p.exp);else d=pow10(-p.exp);
 const g=gcd(n,d);return [n/g,d/g];
}
// Round to 12 significant decimal digits directly on the exact rational.
// No BigInt-to-Number numerator overflow and no silent subnormal underflow.
function displayRational(n,d){
 if(!n)return {display:'0',displayApproximate:false,numericApproximation:0,numericApproximationExact:true};
 const negative=n<0n,a=abs(n);
 let e=String(a).length-String(d).length;
 if(e>=0?a<d*pow10(e):a*pow10(-e)<d)e--;
 const scale=11-e,x=scale>=0?a*pow10(scale):a,y=scale>=0?d:d*pow10(-scale);
 let q=x/y;const rem=x%y;if(rem*2n>=y)q++;
 if(q>=pow10(12)){q/=10n;e++}
 const digits=q.toString().replace(/0+$/,'');
 let display;
 if(e>=-6&&e<=11){
  if(e<0)display='0.'+'0'.repeat(-e-1)+digits;
  else if(digits.length<=e+1)display=digits+'0'.repeat(e+1-digits.length);
  else display=digits.slice(0,e+1)+'.'+digits.slice(e+1);
 }else display=digits[0]+(digits.length>1?'.'+digits.slice(1):'')+'e'+(e>=0?'+':'')+e;
 if(negative)display='-'+display;
 const v=Number(display);
 const numericApproximation=Number.isFinite(v)&&v!==0?v:null;
 let numericApproximationExact=false;
 // Summed output may straddle input cap; compare its own canonical decimal.
 // This does not assert exact IEEE-754 rational representability.
 if(numericApproximation!==null){
  const [vn,vd]=rational(parts(numericApproximation,5.01e102));
  numericApproximationExact=vn*d===n*vd;
 }
 return {display,displayApproximate:rem!==0n,numericApproximation,numericApproximationExact};
}
function calculateExact(values,operation){
 try{
  if(!['sum','mean'].includes(operation)||!Array.isArray(values)||Object.getPrototypeOf(values)!==Array.prototype||values.length<1||values.length>500||Reflect.ownKeys(values).length!==values.length+1)fail('invalid-cohort');
  let missing=0,zeros=0;const p=[];
  for(let i=0;i<values.length;i++){
   const d=Object.getOwnPropertyDescriptor(values,String(i));
   if(!d||!own(d,'value')||!d.enumerable)fail('invalid-cohort');
   const v=d.value;if(v===null){missing++;continue}
   const part=parts(v);p.push(part);if(v===0)zeros++;
  }
  if(!p.length)fail('all-selected-values-missing');
  const e=Math.min(...p.map(v=>v.exp)),coefficient=p.reduce((a,v)=>a+v.coefficient*pow10(v.exp-e),0n);
  let n=coefficient,d=1n;if(e>=0)n*=pow10(e);else d=pow10(-e);
  if(operation==='mean')d*=BigInt(p.length);
  const g=gcd(n,d);n/=g;d/=g;
  return Object.freeze({status:'verified',canApply:false,operation,observed:p.length,missing,zeros,cohortSize:values.length,numerator:n.toString(),denominator:d.toString(),...displayRational(n,d),precisionBasis:'Exact rational of canonical stored decimal number strings; display rounds to 12 significant digits.'});
 }catch(e){return Object.freeze({status:'held',canApply:false,reason:e.message||'invalid-cohort'})}
}
// Multiply the canonical decimal coefficients before summing. Intermediate
// products can be smaller than Number.MIN_VALUE or too large to represent
// precisely as Numbers. Align at one decimal exponent for each sum.
function calculateWeightedExact(values,weights,kind){
 try{
  if(!['count','quantity'].includes(kind))fail('declare-weight-kind');
  const dense=a=>Array.isArray(a)&&Object.getPrototypeOf(a)===Array.prototype&&a.length>=1&&a.length<=500&&Reflect.ownKeys(a).length===a.length+1;
  if(!dense(values)||!dense(weights)||values.length!==weights.length)fail('invalid-cohort');
  function cell(a,i){
   const d=Object.getOwnPropertyDescriptor(a,String(i));
   if(!d?.enumerable||!own(d,'value'))fail('invalid-cohort');
   if(d.value===null)fail('missing-pair');
   return parts(d.value);
  }
  const products=[],positive=[];
  for(let i=0;i<values.length;i++){
   const value=cell(values,i),weight=cell(weights,i);
   if(weight.coefficient<0n)fail('negative-weight');
   if(kind==='count'&&!Number.isSafeInteger(weights[i]))fail('invalid-count');
   if(weight.coefficient===0n)continue;
   positive.push(weight);
   products.push({coefficient:value.coefficient*weight.coefficient,exp:value.exp+weight.exp});
  }
  if(!positive.length)fail('zero-total-weight');
  const sum=list=>{
   const exp=Math.min(...list.map(x=>x.exp));
   return {exp,coefficient:list.reduce((s,x)=>s+x.coefficient*pow10(x.exp-exp),0n)};
  };
  const product=sum(products),weight=sum(positive);
  const [wn,wd]=rational(weight);
  const [pn,pd]=rational(product);
  const g=gcd(pn*wd,pd*wn),n=pn*wd/g,d=pd*wn/g;
  return Object.freeze({status:'verified',operation:'weightedMean',canApply:false,
   numerator:String(n),denominator:String(d),weightNumerator:String(wn),weightDenominator:String(wd),
   observed:positive.length,zeroWeights:values.length-positive.length,cohortSize:values.length,
   ...displayRational(n,d)});
 }catch(e){return Object.freeze({status:'held',canApply:false,reason:e.message||'invalid-cohort'})}
}
const api=Object.freeze({calculateExact,calculateWeightedExact});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ChartformAggregateArithmetic=api;
})(globalThis);
