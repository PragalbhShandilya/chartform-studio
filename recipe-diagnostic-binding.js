(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports;
// Pure stale-result guard. Hashes and epoch must be independently computed by
// the caller from exact verified current files, selectors and snapshots.
const hashes=['originalSha','sourceSha','recipeSha','selectionSha','mappingSha','metadataSha','confirmationSha'];
const keys=[...hashes,'epoch','mode'];
function invalid(){throw Error('INVALID_BINDING')}
function captureBinding(input){
  if(!input||Object.getPrototypeOf(input)!==Object.prototype||Reflect.ownKeys(input).length!==keys.length)invalid();
  const result={};
  for(const key of keys){
    const d=Object.getOwnPropertyDescriptor(input,key);
    if(!d||!Object.hasOwn(d,'value'))invalid();
    const v=d.value;
    if(hashes.includes(key)){
      if(typeof v!=='string'||!/^[a-f0-9]{64}$/.test(v))invalid();
    }else if(key==='epoch'){
      if(!Number.isSafeInteger(v)||v<0||Object.is(v,-0))invalid();
    }else if(v!=='xlsx-recipe-diagnostic')invalid();
    result[key]=v;
  }
  return Object.freeze(result);
}
function isCurrent(captured,current){
  try{
    const a=captureBinding(captured),b=captureBinding(current);
    return keys.every(k=>Object.is(a[k],b[k]));
  }catch{return false;}
}
const api=Object.freeze({captureBinding,isCurrent});if(common)module.exports=api;else root.ChartformRecipeDiagnosticBinding=api;

})(globalThis);
