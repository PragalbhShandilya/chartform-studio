(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports;
// One explicitly selected numeric data column, stable ties, missing last.
// This is a proposed sort-only proof, not the existing generic permutation.
const fail=code=>{throw Error(code)};
function object(x,keys){
 if(!x||Object.getPrototypeOf(x)!==Object.prototype||Reflect.ownKeys(x).length!==keys.length)fail('invalid-object');
 const out={};for(const k of keys){const d=Object.getOwnPropertyDescriptor(x,k);if(!d||!Object.hasOwn(d,'value'))fail('invalid-object');out[k]=d.value;}return out;
}
function array(x,min,max){
 if(!Array.isArray(x)||Object.getPrototypeOf(x)!==Array.prototype||x.length<min||x.length>max||Reflect.ownKeys(x).length!==x.length+1)fail('invalid-array');
 const out=[];for(let i=0;i<x.length;i++){const d=Object.getOwnPropertyDescriptor(x,String(i));if(!d||!Object.hasOwn(d,'value'))fail('invalid-array');out.push(d.value);}return out;
}
const header=s=>typeof s==='string'&&s.length>0&&s.length<=120;
const category=s=>typeof s==='string'&&s.length<=120;
const number=v=>v===null||typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e100&&!Object.is(v,-0);
const same=(a,b)=>a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
function table(input){
 const data=object(input,['headers','rows']),headers=array(data.headers,2,9);
 if(!headers.every(header))fail('invalid-header');
 const rows=array(data.rows,1,500).map(row=>{
  const r=array(row,headers.length,headers.length);
  if(!category(r[0])||!r.slice(1).every(number))fail('invalid-cell');
  return r;
 });
 return {headers,rows};
}
function verifyExplicitSort(before,proposed,spec){
 try{
  const a=table(before),b=table(proposed),s=object(spec,['columnIndex','direction','missing','ties']);
  if(!Number.isSafeInteger(s.columnIndex)||s.columnIndex<1||s.columnIndex>=a.headers.length||!['asc','desc'].includes(s.direction)||s.missing!=='last'||s.ties!=='stable')fail('invalid-sort-spec');
  if(!same(a.headers,b.headers))fail('header-mismatch');
  if(a.rows.length!==b.rows.length)fail('row-count-mismatch');
  const col=s.columnIndex,order=a.rows.map((_,i)=>i);
  order.sort((i,j)=>{
   const x=a.rows[i][col],y=a.rows[j][col];
   if(Object.is(x,y))return i-j;
   if(x===null)return 1;
   if(y===null)return -1;
   const cmp=x<y?-1:1;
   return s.direction==='asc'?cmp:-cmp;
  });
  if(b.rows.some((row,i)=>!same(row,a.rows[order[i]])))fail('full-row-sort-mismatch');
  const changed=order.some((old,i)=>old!==i);
  return Object.freeze({status:changed?'verified':'verified-no-change',canApply:false,rowOrder:Object.freeze(order),columnOrder:Object.freeze(a.headers.slice(1).map((_,i)=>i))});
 }catch(e){return Object.freeze({status:'held',canApply:false,reason:typeof e?.message==='string'?e.message:'invalid-input'});}
}
const api=Object.freeze({verifyExplicitSort});if(common)module.exports=api;else root.ChartformSortOracle=api;

})(globalThis);
