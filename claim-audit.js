(function(root){
'use strict';

// Review-only deterministic claim audit. This accepts explicitly selected,
// chronological source rows, not prose or an inferred chronology. Feed it
// parsed, trusted data objects. Descriptor validation avoids property getters;
// JavaScript Proxy reflection is not a sandbox for hostile executable objects.
const result = (status, reason, evidence = {}) => ({status, reason, evidence});
const held = (reason, evidence) => result('unverifiable', reason, evidence);
const dataDescriptor = descriptor => descriptor && Object.hasOwn(descriptor, 'value');

function exactOwnData(object, fields) {
  if (object === null || typeof object !== 'object' || Object.getPrototypeOf(object) !== Object.prototype) return null;
  const names = Reflect.ownKeys(object);
  if (names.length !== fields.length || names.some(name => typeof name !== 'string' || !fields.includes(name))) return null;
  const values = Object.create(null);
  for (const field of fields) {
    const descriptor = Object.getOwnPropertyDescriptor(object, field);
    if (!dataDescriptor(descriptor)) return null;
    values[field] = descriptor.value;
  }
  return values;
}

const validKey = key => typeof key === 'string' && key.length > 0 && key === key.trim();
const finite = value => typeof value === 'number' && Number.isFinite(value);

function copyRows(rows) {
  if (!Array.isArray(rows) || Object.getPrototypeOf(rows) !== Array.prototype) return null;
  const length = Object.getOwnPropertyDescriptor(rows, 'length');
  if (!dataDescriptor(length) || !Number.isInteger(length.value) || length.value < 2 || length.value > 200) return null;
  if (Reflect.ownKeys(rows).length !== length.value + 1) return null;
  const sequence = [], byKey = new Map();
  for (let i = 0; i < length.value; i++) {
    const descriptor = Object.getOwnPropertyDescriptor(rows, String(i));
    if (!dataDescriptor(descriptor)) return null;
    const row = exactOwnData(descriptor.value, ['key','value']);
    if (!row || !validKey(row.key) || !finite(row.value) || byKey.has(row.key)) return null;
    const copy = {key:row.key,value:row.value};
    sequence.push(copy);
    byKey.set(copy.key, copy.value);
  }
  return {sequence,byKey};
}

function auditClaim(rows, claim) {
  try {
    const source = copyRows(rows);
    if (!source) return held('source-rows-invalid');
    if (claim === null || typeof claim !== 'object' || Object.getPrototypeOf(claim) !== Object.prototype) return held('claim-invalid');
    const kind = Object.getOwnPropertyDescriptor(claim,'kind');
    if (!dataDescriptor(kind) || typeof kind.value !== 'string') return held('claim-kind-invalid');
    const {sequence,byKey} = source;
    switch (kind.value) {
      case 'strictlyIncreasing':
      case 'strictlyDecreasing':
      case 'flat': {
        const fields = exactOwnData(claim,['kind']);
        if (!fields) return held('claim-fields-invalid');
        const check = fields.kind === 'strictlyIncreasing' ? (a,b) => b>a
          : fields.kind === 'strictlyDecreasing' ? (a,b) => b<a
          : (a,b) => b===a;
        const verified = sequence.slice(1).every((row,i) => check(sequence[i].value,row.value));
        return result(verified?'supported':'contradicted',verified?'trend-matches':'trend-not-matched',{sequence});
      }
      case 'peak': {
        const fields = exactOwnData(claim,['kind','key']);
        if (!fields || !validKey(fields.key)) return held('claim-fields-invalid');
        if (!byKey.has(fields.key)) return held('peak-key-not-found');
        let max = sequence[0].value;
        for (const {value} of sequence) if (value > max) max = value;
        const peakKeys = sequence.filter(row => row.value === max).map(row => row.key);
        const verified = peakKeys.length === 1 && peakKeys[0] === fields.key;
        return result(verified?'supported':'contradicted',verified?'unique-peak-matches':'not-unique-peak',
          {key:fields.key,value:byKey.get(fields.key),max,peakKeys,sequence});
      }
      case 'change': {
        const fields = exactOwnData(claim,['kind','from','to','mode','expected','unit','tolerance']);
        if (!fields || !validKey(fields.from) || !validKey(fields.to) || fields.from === fields.to ||
            !['absolute','relativePercent','percentagePoints'].includes(fields.mode) ||
            !['number','percent'].includes(fields.unit) ||
            !finite(fields.expected) || !finite(fields.tolerance) || fields.tolerance < 0 || fields.tolerance > 0.01 ||
            (fields.mode === 'percentagePoints' && fields.unit !== 'percent')) return held('claim-fields-invalid');
        if (!byKey.has(fields.from) || !byKey.has(fields.to)) return held('change-key-not-found');
        const from = {key:fields.from,value:byKey.get(fields.from)};
        const to = {key:fields.to,value:byKey.get(fields.to)};
        const evidence = {from,to,mode:fields.mode,unit:fields.unit,expected:fields.expected,tolerance:fields.tolerance};
        if (fields.mode === 'relativePercent' && from.value <= 0) return held('relative-baseline-not-positive',evidence);
        const absolute = to.value - from.value;
        if (!finite(absolute)) return held('change-arithmetic-nonfinite',evidence);
        const actual = fields.mode === 'relativePercent' ? (absolute / from.value)*100 : absolute;
        if (!finite(actual)) return held('change-arithmetic-nonfinite',evidence);
        const diff = Math.abs(actual-fields.expected);
        if (!finite(diff)) return held('comparison-arithmetic-nonfinite',{...evidence,actual});
        const verified = diff <= fields.tolerance;
        return result(verified?'supported':'contradicted',verified?'change-matches':'change-not-matched',
          {...evidence,actual,diff});
      }
      default: return held('claim-kind-unsupported');
    }
  } catch {
    // Do not leak an input object's thrown message or pass untrusted objects back.
    return held('input-inspection-failed');
  }
}
const api=Object.freeze({auditClaim});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ChartformClaimAudit=api;
})(globalThis);
