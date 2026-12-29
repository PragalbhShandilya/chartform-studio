(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports;
// Diagnostic over current verified metadata only, not a replacement validator.
const fields=['kind','version','format','seriesName','sourceKey','sourceMetric','chartUnit','sourceUnit','chartPeriod','sourcePeriod','worksheetName'];
const currentFields=['originalSha','sourceSha','selectedSheet','visibleSheets','seriesNames','headers','chartCategories','sourceCategories','confirmation'];
const declarationFields=['confirmed','chartUnit','sourceUnit','chartPeriod','sourcePeriod'];
const unsafe=/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u;
const label=s=>typeof s==='string'&&s.length>=1&&s.length<=160&&s===s.trim()&&!unsafe.test(s);
const near=s=>s.normalize('NFKC').toLowerCase();
const sha=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
function plain(x,keys){
  if(!x||Object.getPrototypeOf(x)!==Object.prototype||Reflect.ownKeys(x).length!==keys.length)throw Error('invalid-shape');
  const copy={};
  for(const k of keys){const d=Object.getOwnPropertyDescriptor(x,k);if(!d||!Object.hasOwn(d,'value'))throw Error('invalid-shape');copy[k]=d.value;}
  return copy;
}
function dense(x,max){
  if(!Array.isArray(x)||Object.getPrototypeOf(x)!==Array.prototype||x.length>max||Reflect.ownKeys(x).length!==x.length+1)throw Error('invalid-array');
  const out=[];
  for(let i=0;i<x.length;i++){const d=Object.getOwnPropertyDescriptor(x,String(i));if(!d||!Object.hasOwn(d,'value'))throw Error('invalid-array');out.push(d.value)}
  return out;
}
function inspectLabels(list,scope,issues){
  if(!list.length||list.some(x=>!label(x))){issues.push(scope+'-invalid-labels');return false;}
  const exact=new Set(),canonical=new Set();
  for(const l of list){
    const n=near(l);
    if(exact.has(l)){issues.push(scope+'-duplicate-labels');return false}
    if(canonical.has(n)){issues.push(scope+'-near-collision');return false}
    exact.add(l);canonical.add(n);
  }
  return true;
}
function recipeDiagnostic(recipe,current){
  try{
    const r=plain(recipe,fields),c=plain(current,currentFields),d=plain(c.confirmation,declarationFields);
    if(r.kind!=='chartform-native-source-recipe'||r.version!==1||r.format!=='xlsx'||fields.slice(3).some(k=>!label(r[k]))||r.chartUnit!==r.sourceUnit||r.chartPeriod!==r.sourcePeriod||near(r.sourceKey)===near(r.sourceMetric))throw Error('invalid-recipe');
    if(!sha(c.originalSha)||!sha(c.sourceSha)||!label(c.selectedSheet))throw Error('invalid-current-identity');
    const sheets=dense(c.visibleSheets,500),series=dense(c.seriesNames,500),headers=dense(c.headers,32),chart=dense(c.chartCategories,500),source=dense(c.sourceCategories,500),issues=[];
    const sheetsOK=inspectLabels(sheets,'worksheet',issues),seriesOK=inspectLabels(series,'series',issues),headersOK=inspectLabels(headers,'header',issues),chartOK=inspectLabels(chart,'chart-categories',issues),sourceOK=inspectLabels(source,'source-categories',issues);
    if(sheetsOK&&(!sheets.includes(r.worksheetName)||c.selectedSheet!==r.worksheetName))issues.push('worksheet-selection-mismatch');
    if(seriesOK&&!series.includes(r.seriesName))issues.push('series-missing');
    if(headersOK){if(!headers.includes(r.sourceKey))issues.push('source-key-header-missing');if(!headers.includes(r.sourceMetric))issues.push('source-metric-header-missing');}
    let missingCategories=[],extraCategories=[];
    if(chartOK&&sourceOK){
      const cs=new Set(chart),ss=new Set(source);
      missingCategories=chart.filter(x=>!ss.has(x));extraCategories=source.filter(x=>!cs.has(x));
      const canonicalChart=new Map(chart.map(x=>[near(x),x]));
      if(source.some(x=>canonicalChart.has(near(x))&&canonicalChart.get(near(x))!==x))issues.push('cross-category-near-collision');
      if(missingCategories.length)issues.push('current-source-missing-categories');
      if(extraCategories.length)issues.push('current-source-extra-categories');
    }
    let declarationsChanged=null;
    if(d.confirmed!==true||declarationFields.slice(1).some(k=>!label(d[k])))issues.push('fresh-declarations-unconfirmed');
    else if(d.chartUnit!==d.sourceUnit||d.chartPeriod!==d.sourcePeriod)issues.push('fresh-declarations-mismatch');
    else declarationsChanged=declarationFields.slice(1).some(k=>d[k]!==r[k]);
    return {status:issues.length?'held':'ready-to-attempt-verifier',canApply:false,originalSha:c.originalSha,sourceSha:c.sourceSha,issues,missingCategories,extraCategories,declarationsChanged};
  }catch(e){return {status:'held',canApply:false,issues:[typeof e?.message==='string'?e.message:'invalid-input']};}
}
const api=Object.freeze({recipeDiagnostic});if(common)module.exports=api;else root.ChartformRecipeDiagnostic=api;

})(globalThis);
