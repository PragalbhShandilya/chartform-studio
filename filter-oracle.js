(function(root){
'use strict';
// Explicit read-only subset proof; not generic natural-language filter logic.
const fail=code=>{throw Error(code)};
function obj(x,keys){
 if(!x||Object.getPrototypeOf(x)!==Object.prototype||Reflect.ownKeys(x).length!==keys.length)fail('invalid-object');
 const out={};for(const k of keys){const d=Object.getOwnPropertyDescriptor(x,k);if(!d||!Object.hasOwn(d,'value'))fail('invalid-object');out[k]=d.value;}return out;
}
function arr(x,min,max){
 if(!Array.isArray(x)||Object.getPrototypeOf(x)!==Array.prototype||x.length<min||x.length>max||Reflect.ownKeys(x).length!==x.length+1)fail('invalid-array');
 const out=[];for(let i=0;i<x.length;i++){const d=Object.getOwnPropertyDescriptor(x,String(i));if(!d||!Object.hasOwn(d,'value'))fail('invalid-array');out.push(d.value);}return out;
}
const text=s=>typeof s==='string'&&s.length<=120,header=s=>text(s)&&s.length>0;
const finite=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e100&&!Object.is(v,-0);
const same=(a,b)=>a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
function table(input,minRows){
 const x=obj(input,['headers','rows']),headers=arr(x.headers,2,9);
 if(!headers.every(header))fail('invalid-header');
 const rows=arr(x.rows,minRows,500).map(v=>{
  const r=arr(v,headers.length,headers.length);
  if(!text(r[0])||r.slice(1).some(v=>v!==null&&!finite(v)))fail('invalid-cell');
  return r;
 });
 return {headers,rows};
}
const comparisons=Object.freeze({gt:(x,y)=>x>y,gte:(x,y)=>x>=y,lt:(x,y)=>x<y,lte:(x,y)=>x<=y,eq:(x,y)=>Object.is(x,y),neq:(x,y)=>!Object.is(x,y)});
function verifyExplicitFilter(before,proposed,spec){
 try{
  const a=table(before,1),b=table(proposed,0);
  if(!same(a.headers,b.headers))fail('header-mismatch');
  const kind=Object.getOwnPropertyDescriptor(spec||{},'kind')?.value;
  let matches;
  if(kind==='numeric'){
   const s=obj(spec,['kind','columnIndex','operator','threshold','missing','order']);
   if(!Number.isSafeInteger(s.columnIndex)||s.columnIndex<1||s.columnIndex>=a.headers.length||typeof s.operator!=='string'||!Object.hasOwn(comparisons,s.operator)||!finite(s.threshold)||s.missing!=='exclude'||s.order!=='preserve')fail('invalid-filter-spec');
   matches=row=>row[s.columnIndex]!==null&&comparisons[s.operator](row[s.columnIndex],s.threshold);
  }else if(kind==='categories'){
   const s=obj(spec,['kind','categories','order']),values=arr(s.categories,1,500);
   if(s.order!=='preserve'||!values.every(header)||new Set(values).size!==values.length)fail('invalid-category-spec');
   const wanted=new Set(values),counts=new Map();
   for(const row of a.rows)if(wanted.has(row[0]))counts.set(row[0],(counts.get(row[0])||0)+1);
   if(values.some(v=>counts.get(v)!==1))fail('named-category-missing-or-ambiguous');
   matches=row=>wanted.has(row[0]);
  }else fail('invalid-filter-kind');
  const order=a.rows.flatMap((row,i)=>matches(row)?[i]:[]);
  if(!order.length)fail('empty-filter-result');
  if(!order.some(i=>a.rows[i].slice(1).some(v=>v!==null)))fail('no-numerical-result');
  if(order.length!==b.rows.length)fail('row-count-mismatch');
  if(b.rows.some((row,i)=>!same(row,a.rows[order[i]])))fail('full-row-filter-mismatch');
  return Object.freeze({status:order.length===a.rows.length?'verified-no-change':'verified',canApply:false,rowOrder:Object.freeze(order),columnOrder:Object.freeze(a.headers.slice(1).map((_,i)=>i))});
 }catch(e){return Object.freeze({status:'held',canApply:false,reason:typeof e?.message==='string'?e.message:'invalid-input'});}
}
const api=Object.freeze({verifyExplicitFilter});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ChartformFilterOracle=api;
})(globalThis);
