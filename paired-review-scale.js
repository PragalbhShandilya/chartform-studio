(function(root){
'use strict';

// Review-only shared linear axis for a single verified metric in two snapshots.
// No inferred scale, chart mutation, unit conversion, or rendering. The caller
// must provide parsed plain data and establish source/physical chart identity.
// Descriptor reads avoid invoking normal own getters, not hostile Proxy traps.
const held = reason => ({status:'held',reason});
const ownData = descriptor => descriptor && Object.hasOwn(descriptor,'value');
const label = value => typeof value === 'string' && value.length > 0 && value === value.trim();
const finite = value => typeof value === 'number' && Number.isFinite(value);
function rowsToMap(rows) {
  if (!Array.isArray(rows) || Object.getPrototypeOf(rows) !== Array.prototype) return null;
  const length = Object.getOwnPropertyDescriptor(rows,'length');
  if (!ownData(length) || length.value < 1 || length.value > 200 || !Number.isInteger(length.value)) return null;
  if (Reflect.ownKeys(rows).length !== length.value + 1) return null;
  const map = new Map();
  for (let i=0;i<length.value;i++) {
    const rd=Object.getOwnPropertyDescriptor(rows,String(i));
    if (!ownData(rd)) return null;
    const row=rd.value;
    if (row===null || typeof row!=='object' || Object.getPrototypeOf(row)!==Object.prototype) return null;
    const fields=Reflect.ownKeys(row);
    if (fields.length!==2 || !fields.includes('key') || !fields.includes('value')) return null;
    const kd=Object.getOwnPropertyDescriptor(row,'key'),vd=Object.getOwnPropertyDescriptor(row,'value');
    if (!ownData(kd) || !ownData(vd) || !label(kd.value) || !finite(vd.value) || map.has(kd.value)) return null;
    map.set(kd.value,vd.value);
  }
  return map;
}
function pairedPlotDomain(before, after, unitBefore, unitAfter, includeZero) {
  try {
    if (!label(unitBefore) || !label(unitAfter) || unitBefore !== unitAfter) return held('units-incompatible');
    if (typeof includeZero !== 'boolean') return held('zero-baseline-policy-unset');
    const beforeMap=rowsToMap(before),afterMap=rowsToMap(after);
    if (!beforeMap || !afterMap) return held('input-rows-invalid');
    if (beforeMap.size!==afterMap.size) return held('key-sets-differ');
    for (const key of beforeMap.keys()) if (!afterMap.has(key)) return held('key-sets-differ');
    let min=Infinity,max=-Infinity;
    for(const [key,b] of beforeMap) {
      const a=afterMap.get(key);
      min=Math.min(min,b,a); max=Math.max(max,b,a);
    }
    if(includeZero) {min=Math.min(min,0); max=Math.max(max,0);}
    const span=max-min;
    if(!finite(min)||!finite(max)||!finite(span)||span<0) return held('domain-arithmetic-nonfinite');
    const marks=[];
    for(const [key,b] of beforeMap) {
      const a=afterMap.get(key);
      const beforeFraction=span===0?null:(b-min)/span;
      const afterFraction=span===0?null:(a-min)/span;
      if(span!==0 && (![beforeFraction,afterFraction].every(v=>finite(v)&&v>=0&&v<=1))) return held('fraction-arithmetic-invalid');
      marks.push({key,before:b,after:a,beforeFraction,afterFraction,changed:b!==a});
    }
    return {status:span===0?'flat':'ready',domain:[min,max],marks,unit:unitBefore};
  } catch {return held('input-inspection-failed');}
}
const api=Object.freeze({pairedPlotDomain});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ChartformPairedReviewScale=api;
})(globalThis);
