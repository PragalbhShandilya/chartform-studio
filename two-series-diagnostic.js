(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports;
// Read-only metadata diagnosis. Upstream actual native preview proves source
// bytes, frame/series/cell exclusivity, General values and current mappings.
const ds=['chartUnit','sourceUnit','chartPeriod','sourcePeriod'];
const slotFields=['seriesName','sourceMetric',...ds];
const slot=(s,k)=>s+k[0].toUpperCase()+k.slice(1);
const recipeKeys=['kind','version','format','worksheetName','sourceKey',...['a','b'].flatMap(s=>slotFields.map(k=>slot(s,k)))];
const currentKeys=['originalSha','sourceSha','selectedSheet','series','headers','sourceKeys','sourceTypes','confirmation'];
const seriesKeys=['id','name','formula','keys','rangeSheet','rangeCells','verified'];
const unsafe=/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u;
const label=s=>typeof s==='string'&&s.length>0&&s.length<=160&&s===s.trim()&&!unsafe.test(s);
const near=s=>s.normalize('NFKC').toLowerCase(),sha=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const fail=code=>{throw Error(code)};
const equal=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
function obj(v,keys){
 if(!v||Object.getPrototypeOf(v)!==Object.prototype||Reflect.ownKeys(v).length!==keys.length)fail('invalid-shape');
 const out={};for(const k of keys){const d=Object.getOwnPropertyDescriptor(v,k);if(!d||!Object.hasOwn(d,'value'))fail('invalid-shape');out[k]=d.value;}return out;
}
function arr(v,max){
 if(!Array.isArray(v)||Object.getPrototypeOf(v)!==Array.prototype||v.length>max||Reflect.ownKeys(v).length!==v.length+1)fail('invalid-array');
 const out=[];for(let i=0;i<v.length;i++){const d=Object.getOwnPropertyDescriptor(v,String(i));if(!d||!Object.hasOwn(d,'value'))fail('invalid-array');out.push(d.value);}return out;
}
function uniqueLabels(list){return list.length>0&&list.every(label)&&new Set(list.map(near)).size===list.length;}
function declarations(x){return ds.every(k=>label(x[k]))&&x.chartUnit===x.sourceUnit&&x.chartPeriod===x.sourcePeriod;}
function cell(v){
 if(typeof v!=='string')return false;
 const m=/^([A-Z]{1,3})([1-9]\d{0,6})$/.exec(v);if(!m)return false;
 return [...m[1]].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0)<=16384&&Number(m[2])<=1048576;
}
function diagnose(recipe,current){
 try{
  const r=obj(recipe,recipeKeys),c=obj(current,currentKeys),issues=[];
  if(r.kind!=='chartform-native-two-series-recipe'||r.version!==1||r.format!=='xlsx-general'||recipeKeys.slice(3).some(k=>!label(r[k]))||!uniqueLabels([r.aSeriesName,r.bSeriesName])||!uniqueLabels([r.sourceKey,r.aSourceMetric,r.bSourceMetric]))fail('invalid-recipe');
  const hints=['a','b'].map(s=>Object.fromEntries(ds.map(k=>[k,r[slot(s,k)]])));
  if(!hints.every(declarations)||hints[0].chartUnit!==hints[1].chartUnit)fail('invalid-recipe-declarations');
  if(!sha(c.originalSha)||!sha(c.sourceSha)||!label(c.selectedSheet))fail('invalid-current-identity');
  if(c.selectedSheet!==r.worksheetName)issues.push('worksheet-mismatch');
  const series=arr(c.series,2).map(s=>obj(s,seriesKeys));
  if(series.length!==2)fail('series-count');
  for(let i=0;i<2;i++){
   const s=series[i];s.keys=arr(s.keys,500);s.rangeCells=arr(s.rangeCells,500);
   if(typeof s.id!=='string'||!/^\d+$/.test(s.id)||!label(s.name)||!label(s.formula)||!label(s.rangeSheet)||s.verified!==true)issues.push('slot-'+i+'-identity-unverified');
   if(s.name!==r[slot(['a','b'][i],'seriesName')])issues.push('slot-'+i+'-name-mismatch');
   if(!uniqueLabels(s.keys))issues.push('slot-'+i+'-category-invalid-or-ambiguous');
   if(s.rangeCells.length!==s.keys.length||!s.rangeCells.length||!s.rangeCells.every(cell)||new Set(s.rangeCells).size!==s.rangeCells.length)issues.push('slot-'+i+'-range-invalid-or-ambiguous');
  }
  const [a,b]=series;
  if(a.id===b.id||a.formula===b.formula)issues.push('native-series-not-distinct');
  if(!equal(a.keys,b.keys))issues.push('native-category-order-mismatch');
  if(a.rangeSheet!==b.rangeSheet)issues.push('embedded-worksheet-mismatch');
  else {const ac=new Set(a.rangeCells);if(b.rangeCells.some(v=>ac.has(v)))issues.push('embedded-cells-overlap');}
  const headers=arr(c.headers,32),source=arr(c.sourceKeys,500),types=arr(c.sourceTypes,500).map(x=>arr(x,32));
  const headersOK=uniqueLabels(headers);
  if(!headersOK)issues.push('headers-invalid-or-ambiguous');
  if(types.length!==source.length||types.some(x=>x.length!==headers.length||x.some(v=>typeof v!=='string')))issues.push('typed-source-shape-mismatch');
  else if(headersOK){
   for(const [name,type,code] of [[r.sourceKey,'text','source-key'],[r.aSourceMetric,'numeric','slot-0-metric'],[r.bSourceMetric,'numeric','slot-1-metric']]){
    const col=headers.indexOf(name);
    if(col<0)issues.push(code+'-missing');
    else if(types.some(t=>t[col]!==type))issues.push(code+'-wrong-type');
   }
  }
  if(!uniqueLabels(source))issues.push('source-category-invalid-or-ambiguous');
  else if(uniqueLabels(a.keys)){
   const aset=new Set(a.keys),ss=new Set(source);
   if(a.keys.some(k=>!ss.has(k)))issues.push('source-category-missing');
   if(source.some(k=>!aset.has(k)))issues.push('source-category-extra');
   const fold=new Map(a.keys.map(k=>[near(k),k]));
   if(source.some(k=>fold.has(near(k))&&fold.get(near(k))!==k))issues.push('source-category-near-collision');
  }
  const confirm=obj(c.confirmation,['confirmed','declarations']),fresh=arr(confirm.declarations,2).map(d=>obj(d,ds));
  if(confirm.confirmed!==true)issues.push('fresh-confirmation-required');
  if(fresh.length!==2)issues.push('fresh-declarations-count');
  else{
   fresh.forEach((x,i)=>{if(!declarations(x))issues.push('slot-'+i+'-fresh-declarations-mismatch')});
   if(fresh[0].chartUnit!==fresh[1].chartUnit)issues.push('fresh-axis-unit-mismatch');
  }
  return {status:issues.length?'held':'ready-to-attempt-verifier',canApply:false,issues};
 }catch(e){return {status:'held',canApply:false,issues:[typeof e?.message==='string'?e.message:'invalid-input']};}
}
const api=Object.freeze({diagnose});if(common)module.exports=api;else root.ChartformTwoSeriesDiagnostic=api;

})(globalThis);
