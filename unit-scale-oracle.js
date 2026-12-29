(function(root){
'use strict';
// Narrow read-only decimal prefix scaling of one explicitly selected series.
// Calculation is exact for canonical stored chart decimal number strings,
// not an original workbook lexical precision/independent source claim.
const fail=r=>{throw Error(r)},own=(o,k)=>Object.hasOwn(o,k);
const finite=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e100&&!Object.is(v,-0);
const label=v=>typeof v==='string'&&v.length>0&&v.length<=120&&v===v.trim()&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v);
const dimension=v=>typeof v==='string'&&/^(?:[A-Z]{3}|count)$/.test(v);
const near=v=>v.normalize('NFKC').toLowerCase();
const scales=Object.freeze({units:0,thousands:3,millions:6,billions:9});
function object(v,keys){if(!v||Object.getPrototypeOf(v)!==Object.prototype||Reflect.ownKeys(v).length!==keys.length)fail('invalid-object');return Object.fromEntries(keys.map(k=>{const d=Object.getOwnPropertyDescriptor(v,k);if(!d?.enumerable||!own(d,'value'))fail('invalid-object');return [k,d.value]}))}
function array(v,min,max){if(!Array.isArray(v)||Object.getPrototypeOf(v)!==Array.prototype||v.length<min||v.length>max||Reflect.ownKeys(v).length!==v.length+1)fail('invalid-dense-array');return Array.from({length:v.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(v,String(i));if(!d?.enumerable||!own(d,'value'))fail('invalid-dense-array');return d.value})}
function table(v){const o=object(v,['headers','rows']),headers=array(o.headers,2,9);if(!headers.every(label)||new Set(headers.map(near)).size!==headers.length)fail('ambiguous-header');const rows=array(o.rows,1,500).map(row=>{const r=array(row,headers.length,headers.length);if(!label(r[0])||r.slice(1).some(x=>x!==null&&!finite(x)))fail('invalid-cell');return r});return {headers,rows}}
function freeze(v){if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v}
function normalize(n,e){if(!n)return [0n,0];while(n%10n===0n){n/=10n;e++}return [n,e]}
function parts(v){
 if(!finite(v))fail('invalid-numeric-cell');
 const m=/^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(v));if(!m)fail('invalid-canonical-decimal');
 const f=m[3]||'',e=Number(m[4]||0)-f.length;if(!Number.isSafeInteger(e)||e< -340||e>100)fail('decimal-exponent-range');
 return normalize((m[1]?-1n:1n)*BigInt(m[2]+f),e);
}
function scaled(v,shift){
 if(v===null)return {value:null,reason:'missing',canonicalBefore:null,canonicalAfter:null};
 if(v===0)return {value:0,reason:'zero',canonicalBefore:'0',canonicalAfter:'0'};
 const [n,e]=parts(v),ex=e+shift,raw=n.toString()+'e'+ex,value=Number(raw);
 if(!finite(value)||value===0)fail('scaled-value-out-of-range-or-underflow');
 const [actualN,actualE]=parts(value),[exactN,exactE]=normalize(n,ex);
 if(actualN!==exactN||actualE!==exactE)fail('scaled-value-not-exactly-representable');
 return {value,reason:'scaled',canonicalBefore:String(v),canonicalAfter:String(value)};
}
const specKeys=['seriesIndex','metric','sourceHeader','targetHeader','sourceDimension','targetDimension','sourceScale','targetScale','sourcePeriod','targetPeriod','declarationsConfirmed','missing','signed','arithmetic'];
function prepare(before,spec){
 const a=table(before),s=object(spec,specKeys),i=s.seriesIndex;
 if(!Number.isSafeInteger(i)||i<1||i>=a.headers.length||!label(s.metric)||!label(s.sourceHeader)||!label(s.targetHeader)||a.headers[i]!==s.sourceHeader||a.headers.some((h,j)=>j!==i&&near(h)===near(s.targetHeader)))fail('invalid-exact-series-scope');
 if(!dimension(s.sourceDimension)||s.sourceDimension!==s.targetDimension||!label(s.sourcePeriod)||s.sourcePeriod!==s.targetPeriod||s.declarationsConfirmed!==true)fail('matched-dimension-period-declarations-required');
 if(typeof s.sourceScale!=='string'||typeof s.targetScale!=='string'||!own(scales,s.sourceScale)||!own(scales,s.targetScale)||s.sourceScale===s.targetScale)fail('distinct-allowed-decimal-scales-required');
 if(s.sourceHeader!==s.metric+' ('+s.sourceDimension+' '+s.sourceScale+')'||s.targetHeader!==s.metric+' ('+s.targetDimension+' '+s.targetScale+')')fail('explicit-exact-unit-header-required');
 if(s.missing!=='preserve-null'||s.signed!=='preserve'||s.arithmetic!=='exact-canonical-decimal-no-rounding')fail('explicit-scale-policy-required');
 const shift=scales[s.sourceScale]-scales[s.targetScale],evidence=a.rows.map((r,j)=>({originalRow:j,category:r[0],before:r[i],...scaled(r[i],shift)}));
 if(!evidence.some(x=>x.value!==null))fail('all-selected-values-missing');
 const expected={headers:a.headers.map((h,j)=>j===i?s.targetHeader:h),rows:a.rows.map((r,j)=>r.map((v,k)=>k===i?evidence[j].value:v))};
 return {a,s,shift,evidence,expected};
}
function verifyScale(before,proposed,spec){
 try{
  const {a,s,shift,evidence,expected}=prepare(before,spec),b=table(proposed),i=s.seriesIndex;
  if(b.headers.length!==a.headers.length||b.headers.some((h,j)=>h!==expected.headers[j])||b.rows.length!==a.rows.length)fail('header-or-row-count-mismatch');
  for(let j=0;j<b.rows.length;j++){
   if(b.rows[j].some((v,k)=>k!==i&&!Object.is(v,a.rows[j][k])))fail('unrelated-original-cell-or-order-changed');
   if(!Object.is(b.rows[j][i],evidence[j].value))fail('scaled-value-mismatch');
  }
  return freeze({status:'verified',canApply:false,tableOnly:true,spec:{...s},factorPower10:shift,rowOrder:a.rows.map((_,j)=>j),seriesIndex:i,expected,evidence,counts:{observed:evidence.filter(x=>x.value!==null).length,missing:evidence.filter(x=>x.value===null).length,zeros:evidence.filter(x=>x.before===0).length},unitBasis:'Same explicitly user-declared dimension and period; exact decimal prefix scaling only. No currency exchange or independent source verification.'});
 }catch(e){return freeze({status:'held',canApply:false,reason:e.message||'invalid-input'})}
}
function deriveScaleCandidate(before,spec){try{const {expected}=prepare(before,spec);return verifyScale(before,expected,spec)}catch(e){return freeze({status:'held',canApply:false,reason:e.message||'invalid-input'})}}
const api=Object.freeze({verifyScale,deriveScaleCandidate});
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ChartformUnitScaleOracle=api;
})(globalThis);
