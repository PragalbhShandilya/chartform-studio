(function(root){
'use strict';
// Strict read-only one-column append proof. Canonical decimal rational per
// stored JS chart number (no original workbook lexical precision claim).
const fail=r=>{throw Error(r)},own=(o,k)=>Object.hasOwn(o,k);
const finite=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e100&&!Object.is(v,-0);
const valid=v=>typeof v==='string'&&v.length>0&&v.length<=120&&v===v.trim()&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v);
const near=v=>v.normalize('NFKC').toLowerCase();
function object(v,keys){if(!v||Object.getPrototypeOf(v)!==Object.prototype||Reflect.ownKeys(v).length!==keys.length)fail('invalid-object');return Object.fromEntries(keys.map(k=>{const d=Object.getOwnPropertyDescriptor(v,k);if(!d?.enumerable||!own(d,'value'))fail('invalid-object');return [k,d.value]}))}
function array(v,min,max){if(!Array.isArray(v)||Object.getPrototypeOf(v)!==Array.prototype||v.length<min||v.length>max||Reflect.ownKeys(v).length!==v.length+1)fail('invalid-dense-array');return Array.from({length:v.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(v,String(i));if(!d?.enumerable||!own(d,'value'))fail('invalid-dense-array');return d.value})}
function table(v,min,max){const o=object(v,['headers','rows']),headers=array(o.headers,min,max);if(!headers.every(valid)||new Set(headers.map(near)).size!==headers.length)fail('ambiguous-header');const rows=array(o.rows,1,500).map(row=>{const r=array(row,headers.length,headers.length);if(!valid(r[0])||r.slice(1).some(x=>x!==null&&!finite(x)))fail('invalid-cell');return r});return {headers,rows}}
function freeze(v){if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v}
const pow10=n=>{if(!Number.isSafeInteger(n)||n<0||n>1000)fail('exponent-range');return 10n**BigInt(n)},abs=n=>n<0n?-n:n;
function gcd(a,b){a=abs(a);b=abs(b);while(b)[a,b]=[b,a%b];return a}
function parts(v){
 if(!finite(v))fail('invalid-numeric-cell');
 const m=/^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(v));if(!m)fail('invalid-decimal');
 const f=m[3]||'',e=Number(m[4]||0)-f.length;if(!Number.isSafeInteger(e)||e< -340||e>100)fail('exponent-range');
 return [(m[1]?-1n:1n)*BigInt(m[2]+f),e];
}
function rational(v){let [n,e]=parts(v),d=1n;if(e>=0)n*=pow10(e);else d=pow10(-e);const g=gcd(n,d);return [n/g,d/g]}
function ratio(numerator,denominator,representation){
 if(numerator===null||denominator===null)return {value:null,reason:'missing-input',exact:null};
 if(denominator===0)return {value:null,reason:'zero-denominator',exact:null};
 if(numerator===0)return {value:0,reason:'zero-numerator',exact:{numerator:'0',denominator:'1'},rounded:false};
 let [a,b]=rational(numerator),[c,d]=rational(denominator),n=a*d*(representation==='percent'?100n:1n),q=b*c;
 if(q<0n){q=-q;n=-n}
 const g=gcd(n,q);n/=g;q/=g;
 if(abs(n)>q*pow10(100))fail('ratio-out-of-range');
 const m=abs(n);let exponent=String(m).length-String(q).length;
 if(exponent>=0?m<q*pow10(exponent):m*pow10(-exponent)<q)exponent--;
 const scale=14-exponent,x=scale>=0?m*pow10(scale):m,y=scale>=0?q:q*pow10(-scale);
 let rounded=x/y,rem=x%y;if(rem*2n>=y)rounded++;
 if(rounded>=pow10(15)){rounded/=10n;exponent++}
 const digits=rounded.toString(),sign=n<0n?'-':'',text=sign+digits[0]+(digits.length>1?'.'+digits.slice(1):'')+'e'+exponent;
 const value=Number(text);
 if(!finite(value)||value===0)fail('ratio-not-representable');
 // Ensure the submitted chart number has the exact rounded canonical decimal,
 // not an accidental subnormal value or extra binary rounding.
 let roundedN=(n<0n?-1n:1n)*rounded,roundedD=1n,exp=exponent-digits.length+1;
 if(exp>=0)roundedN*=pow10(exp);else roundedD=pow10(-exp);
 const [vn,vd]=rational(value);if(vn*roundedD!==roundedN*vd)fail('ratio-rounding-not-representable');
 return {value,reason:'computed',exact:{numerator:n.toString(),denominator:q.toString()},rounded:rem!==0n};
}
const specKeys=['numeratorIndex','numeratorHeader','denominatorIndex','denominatorHeader','outputHeader','representation','numeratorUnit','denominatorUnit','numeratorPeriod','denominatorPeriod','declarationsConfirmed','zeroDenominator','missing','signed','rounding'];
function prepare(before,spec){
 const a=table(before,3,8),s=object(spec,specKeys),n=s.numeratorIndex,d=s.denominatorIndex;
 if(!Number.isSafeInteger(n)||!Number.isSafeInteger(d)||n<1||d<1||n>=a.headers.length||d>=a.headers.length||n===d||a.headers[n]!==s.numeratorHeader||a.headers[d]!==s.denominatorHeader||!valid(s.outputHeader)||a.headers.some(h=>near(h)===near(s.outputHeader))||!['fraction','percent'].includes(s.representation))fail('invalid-exact-series-scope');
 if(s.representation==='percent'&&!s.outputHeader.endsWith('(%)')||s.representation==='fraction'&&!s.outputHeader.endsWith('(ratio)'))fail('explicit-output-unit-label-required');
 if(!valid(s.numeratorUnit)||s.numeratorUnit!==s.denominatorUnit||!valid(s.numeratorPeriod)||s.numeratorPeriod!==s.denominatorPeriod||s.declarationsConfirmed!==true)fail('matched-unit-period-declarations-required');
 if(s.missing!=='null'||s.zeroDenominator!=='null'||s.signed!=='preserve'||s.rounding!=='canonical-15-significant-half-away')fail('explicit-ratio-policy-required');
 const evidence=a.rows.map((r,i)=>({originalRow:i,category:r[0],numerator:r[n],denominator:r[d],...ratio(r[n],r[d],s.representation)}));
 if(!evidence.some(x=>x.value!==null))fail('all-ratios-undefined');
 return {a,s,evidence,expected:{headers:[...a.headers,s.outputHeader],rows:a.rows.map((r,i)=>[...r,evidence[i].value])}};
}
function verifyRatioAppend(before,proposed,spec){
 try{
  const {a,s,evidence,expected}=prepare(before,spec),b=table(proposed,4,9);
  if(b.headers.length!==expected.headers.length||b.headers.some((h,i)=>h!==expected.headers[i])||b.rows.length!==expected.rows.length)fail('exact-append-header-or-row-count-mismatch');
  for(let i=0;i<b.rows.length;i++){
   if(b.rows[i].slice(0,-1).some((v,j)=>!Object.is(v,a.rows[i][j])))fail('original-row-tuple-or-order-changed');
   if(!Object.is(b.rows[i].at(-1),evidence[i].value))fail('ratio-value-mismatch');
  }
  return freeze({status:'verified',canApply:false,spec:{...s},rowOrder:a.rows.map((_,i)=>i),existingColumnOrder:a.headers.slice(1).map((_,i)=>i+1),outputIndex:a.headers.length,expected,evidence,counts:{defined:evidence.filter(x=>x.value!==null).length,missing:evidence.filter(x=>x.reason==='missing-input').length,zeroDenominator:evidence.filter(x=>x.reason==='zero-denominator').length,numeratorZero:evidence.filter(x=>x.reason==='zero-numerator').length,negativeDenominator:evidence.filter(x=>x.denominator!==null&&x.denominator<0).length,rounded:evidence.filter(x=>x.rounded).length},unitBasis:'Equal explicit user declarations only; no unit conversion or independent verification. Signed row arithmetic, not a financial margin interpretation.'});
 }catch(e){return freeze({status:'held',canApply:false,reason:e.message||'invalid-input'})}
}
function deriveRatioCandidate(before,spec){try{const {expected}=prepare(before,spec);return verifyRatioAppend(before,expected,spec)}catch(e){return freeze({status:'held',canApply:false,reason:e.message||'invalid-input'})}}
const api=Object.freeze({verifyRatioAppend,deriveRatioCandidate});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ChartformRatioOracle=api;
})(globalThis);
