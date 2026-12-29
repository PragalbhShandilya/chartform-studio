(function(root){
'use strict';

// Immutable, local UI freshness binding only. The caller must independently
// derive and verify the source/original data and recompute canonical target
// and structured-claim hashes whenever selecting/changing anything.
// A matching snapshot is not authorization, authenticity or edit approval.
const fields=['originalSha','sourceSha','targetSha','worksheet','seriesId','keyColumn','valueColumn','unit','period','claimSha','requestEpoch','rows'];
const rowFields=['key','value','cell','raw'];
const data = d=>d && Object.hasOwn(d,'value');
const label = v=>typeof v==='string'&&v.length>0&&v.length<=500&&v===v.trim();
const sha = v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const finite = v=>typeof v==='number'&&Number.isFinite(v);
function readRecord(input, names) {
  if(input===null||typeof input!=='object'||Object.getPrototypeOf(input)!==Object.prototype) return null;
  const keys=Reflect.ownKeys(input);
  if(keys.length!==names.length||keys.some(key=>typeof key!=='string'||!names.includes(key)))return null;
  const out={};
  for(const key of names){
    const descriptor=Object.getOwnPropertyDescriptor(input,key);
    if(!data(descriptor))return null;
    out[key]=descriptor.value;
  }
  return out;
}
function captureClaimReview(input) {
  try {
    const f=readRecord(input,fields);
    if(!f||![f.originalSha,f.sourceSha,f.targetSha,f.claimSha].every(sha)||
      ![f.worksheet,f.seriesId,f.keyColumn,f.valueColumn,f.unit,f.period].every(label)||
      f.keyColumn===f.valueColumn||!Number.isSafeInteger(f.requestEpoch)||f.requestEpoch<0||Object.is(f.requestEpoch,-0)||
      !Array.isArray(f.rows)||Object.getPrototypeOf(f.rows)!==Array.prototype)return null;
    const len=Object.getOwnPropertyDescriptor(f.rows,'length');
    if(!data(len)||!Number.isInteger(len.value)||len.value<2||len.value>200||
      Reflect.ownKeys(f.rows).length!==len.value+1)return null;
    const rows=[],keys=new Set(),cells=new Set();
    for(let i=0;i<len.value;i++){
      const descriptor=Object.getOwnPropertyDescriptor(f.rows,String(i));
      if(!data(descriptor))return null;
      const r=readRecord(descriptor.value,rowFields);
      if(!r||!label(r.key)||!finite(r.value)||typeof r.cell!=='string'||!/^[A-Z]{1,3}[1-9]\d{0,6}$/.test(r.cell)||
        typeof r.raw!=='string'||!r.raw.length||r.raw.length>400||
        keys.has(r.key)||cells.has(r.cell))return null;
      keys.add(r.key);cells.add(r.cell);
      rows.push(Object.freeze({key:r.key,value:r.value,cell:r.cell,raw:r.raw}));
    }
    return Object.freeze({...f,rows:Object.freeze(rows)});
  }catch{return null;}
}
function isClaimReviewCurrent(saved,current) {
  const a=captureClaimReview(saved),b=captureClaimReview(current);
  if(!a||!b)return false;
  for(const key of fields)if(key!=='rows'&&!Object.is(a[key],b[key]))return false;
  if(a.rows.length!==b.rows.length)return false;
  return a.rows.every((row,i)=>rowFields.every(key=>Object.is(row[key],b.rows[i][key])));
}
const api=Object.freeze({captureClaimReview,isClaimReviewCurrent});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ChartformClaimReviewBinding=api;
})(globalThis);
