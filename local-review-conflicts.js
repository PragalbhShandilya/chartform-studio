(function(root){
'use strict';
const SHA=/^[a-f0-9]{64}$/;
function fail(reason){throw new Error(reason);}
function exactObject(x,keys){
  if(!x||Object.getPrototypeOf(x)!==Object.prototype)fail('object-shape');
  let own=Reflect.ownKeys(x);
  if(own.length!==keys.length||keys.some(k=>!Object.hasOwn(x,k)))fail('unexpected-fields');
  const out={};
  for(const k of keys){const d=Object.getOwnPropertyDescriptor(x,k);if(!d||!Object.hasOwn(d,'value'))fail('accessor');out[k]=d.value;}
  return out;
}
function arrayValues(x,max){
  if(!Array.isArray(x)||Object.getPrototypeOf(x)!==Array.prototype)fail('array-shape');
  if(x.length<1||x.length>max||Reflect.ownKeys(x).length!==x.length+1)fail('array-size-or-shape');
  const out=[];
  for(let i=0;i<x.length;i++){const d=Object.getOwnPropertyDescriptor(x,String(i));if(!d||!Object.hasOwn(d,'value'))fail('array-hole-or-accessor');out.push(d.value);}
  return out;
}
function sha(x){return typeof x==='string'&&SHA.test(x);}
function validValue(kind,x){
  return kind==='number'?typeof x==='number'&&Number.isFinite(x)&&!Object.is(x,-0):
    kind==='text'&&typeof x==='string'&&x.length>=1&&x.length<=1000;
}
function normalizedParts(x,globalAliases){
  const parts=arrayValues(x,3),localAliases=new Set();
  for(const p of parts){
    if(typeof p!=='string'||p.length<1||p.length>500||!p.split('/').every(s=>s!=='.'&&s!=='..'&&/^[A-Za-z0-9_.\[\]-]+$/.test(s)))fail('unsafe-package-path');
    const lower=p.toLowerCase();
    if(localAliases.has(lower)||globalAliases.has(lower)&&globalAliases.get(lower)!==p)fail('package-path-alias');
    localAliases.add(lower);globalAliases.set(lower,p);
  }
  return parts.sort();
}
function sameParts(a,b){return a.length===b.length&&a.every((x,i)=>x===b[i]);}
function classifyLocalReviewConflicts(originalSha,workbook,notes){
  try{
    if(!sha(originalSha))fail('original-sha');
    const groups=[],byTarget=new Map(),globalAliases=new Map();
    for(const [lane,rows] of [['workbook',workbook],['notes',notes]]){
      const ids=new Set(),targets=new Set();
      for(const row of arrayValues(rows,200)){
        const v=exactObject(row,['id','originalSha','targetSha','kind','before','after','parts']);
        if(typeof v.id!=='string'||!v.id.length||v.id.length>160||v.id!==v.id.trim())fail('candidate-id');
        if(v.originalSha!==originalSha||!sha(v.targetSha))fail('candidate-identity');
        if(ids.has(v.id)||targets.has(v.targetSha))fail('duplicate-in-lane');
        ids.add(v.id);targets.add(v.targetSha);
        if(!validValue(v.kind,v.before)||!validValue(v.kind,v.after)||Object.is(v.before,v.after))fail('candidate-value');
        const parts=normalizedParts(v.parts,globalAliases);
        const proposal={lane,id:v.id,after:v.after};
        let g=byTarget.get(v.targetSha);
        if(!g){
          g={targetSha:v.targetSha,kind:v.kind,before:v.before,parts,proposals:[proposal],state:'unique',sharedParts:[],checked:false};
          byTarget.set(v.targetSha,g);groups.push(g);
        }else{
          if(g.kind!==v.kind||!Object.is(g.before,v.before)||!sameParts(g.parts,parts))fail('target-evidence-mismatch');
          g.proposals.push(proposal);g.state=Object.is(g.proposals[0].after,v.after)?'matching':'conflict';
        }
      }
    }
    for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++){
      const a=groups[i],b=groups[j];
      const cross=a.proposals.some(x=>b.proposals.some(y=>x.lane!==y.lane));
      if(!cross)continue;
      for(const p of a.parts)if(b.parts.includes(p)){a.sharedParts.push(p);b.sharedParts.push(p);}
    }
    for(const g of groups)g.sharedParts=[...new Set(g.sharedParts)].sort();
    return {status:'review',originalSha,groups,canMerge:false};
  }catch(e){return {status:'held',reason:typeof e?.message==='string'?e.message:'invalid-input'};}
}
const api=Object.freeze({classifyLocalReviewConflicts});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ChartformLocalReviewConflicts=api;
})(globalThis);
