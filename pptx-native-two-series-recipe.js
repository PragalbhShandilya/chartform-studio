// Strict, explicit local mapping hints for the two-series General XLSX lane.
// This adapter does not stage or approve edits and never persists source data.
(function(root){
 'use strict';
 const common=typeof module!=='undefined'&&module.exports;
 const Import=common?require('./pptx-import.js'):root.PptxImport;
 const Revision=common?require('./pptx-revise.js'):root.PptxRevision,Workbook=common?require('./pptx-native-workbook.js'):root.PptxNativeWorkbook,Two=common?require('./pptx-native-two-series-xlsx.js'):root.PptxNativeTwoSeriesXlsx;
 const kind='chartform-native-two-series-recipe',format='xlsx-general',max=8192;
 const declarations=['chartUnit','sourceUnit','chartPeriod','sourcePeriod'],slotFields=['seriesName','sourceMetric',...declarations],slots=['a','b'],slotKey=(slot,k)=>slot+k[0].toUpperCase()+k.slice(1);
 const keys=['kind','version','format','worksheetName','sourceKey',...slots.flatMap(slot=>slotFields.map(k=>slotKey(slot,k)))];
 const fail=m=>{throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),near=s=>s.normalize('NFKC').toLowerCase();
 const label=s=>typeof s==='string'&&s.length>0&&s.length<=160&&s===s.trim()&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(s);
 const exact=(x,allowed)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===allowed.length&&allowed.every(k=>Object.hasOwn(x,k));
 const freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x)}return x};
 function matching(x){return declarations.every(k=>label(x[k]))&&x.chartUnit===x.sourceUnit&&x.chartPeriod===x.sourcePeriod}
 const unique=list=>list.every(label)&&new Set(list.map(near)).size===list.length;
 function validate(x){
  if(!exact(x,keys)||x.kind!==kind||x.version!==1||x.format!==format)fail('Unsupported or invalid two-series General XLSX recipe schema.');
  if(!keys.filter(k=>!['kind','version','format'].includes(k)).every(k=>label(x[k]))||!unique([x.aSeriesName,x.bSeriesName])||!unique([x.sourceKey,x.aSourceMetric,x.bSourceMetric]))fail('Recipe requires distinct, exact safe series and column labels.');
  for(const slot of slots)if(!matching(Object.fromEntries(declarations.map(k=>[k,x[slotKey(slot,k)]]))))fail('Recipe requires matching chart/source unit and period declarations.');
  if(x.aChartUnit!==x.bChartUnit)fail('Recipe requires one compatible chart-axis unit.');
  return freeze(Object.fromEntries(keys.map(k=>[k,x[k]])));
 }
 function parse(text){
  if(typeof text!=='string'||!text.length||text.length>max||new TextEncoder().encode(text).length>max)fail('Recipe must be UTF-8 JSON up to 8 KiB.');
  let at=0;const ws=()=>{while(/[ \t\n\r]/.test(text[at]||'\0'))at++},expect=c=>{ws();if(text[at++]!==c)fail('Malformed recipe JSON.')};
  function string(){ws();const start=at;if(text[at++]!=='"')fail('Recipe JSON keys and labels must be strings.');for(;at<text.length;at++){const c=text[at];if(c==='\\'){at++;continue}if(c==='"'){at++;try{return JSON.parse(text.slice(start,at))}catch{fail('Malformed recipe JSON string.')}}}fail('Malformed recipe JSON string.')}
  const out=Object.create(null);expect('{');ws();
  if(text[at]!=='}')while(true){const key=string();if(!keys.includes(key)||Object.hasOwn(out,key))fail('Unknown or duplicate recipe JSON key.');expect(':');ws();let v;if(key==='version'){if(text[at++]!=='1')fail('Unsupported recipe version.');v=1}else v=string();out[key]=v;ws();if(text[at]!==',')break;at++}
  expect('}');ws();if(at!==text.length)fail('Malformed trailing recipe JSON.');return validate(out);
 }
 async function readFile(file){if(!file||typeof file.name!=='string'||!/\.json$/i.test(file.name)||!Number.isInteger(file.size)||file.size<2||file.size>max)fail('Choose a local JSON recipe up to 8 KiB.');const bytes=new Uint8Array(await file.arrayBuffer());if(bytes.length!==file.size||bytes.length>max)fail('Recipe file size changed.');let text;try{text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)}catch{fail('Recipe must use valid UTF-8 JSON.')}return parse(text)}
 const serialize=recipe=>JSON.stringify(validate(recipe),null,2)+'\n';
 function scopeOf(target){return {identity:target.identity,frameIdentity:target.frameIdentity,geometry:target.geometry,selection:target.selection,series:target.mappings.map(m=>({seriesId:m.seriesId,seriesName:m.seriesName,formula:m.formula}))}}
 // Resolve labels only against an already explicitly selected fresh scope.
 // No IDs from the recipe, no auto-selection. The engine still owns exact
 // eligibility, all lexical proofs, review and final approval.
 async function suggest(pptx,xlsx,input,recipe){
  const r=validate(structuredClone(recipe)),scope=structuredClone(input);
  if(!exact(scope,['identity','frameIdentity','geometry','selection','series'])||!Array.isArray(scope.series)||scope.series.length!==2||scope.series.some(s=>!exact(s,['seriesId','seriesName','formula']))||scope.series[0].seriesName!==r.aSeriesName||scope.series[1].seriesName!==r.bSeriesName||scope.selection?.name!==r.worksheetName||scope.selection.selectable!==true)fail('Explicitly choose the exact current worksheet and both named series in recipe slot order.');
  const [plan,catalog,table]=await Promise.all([Revision.preview(pptx,scope.identity?.slideNumber),Revision.listChartFrames(pptx,scope.identity?.slideNumber),Workbook.readSelectedGeneral(xlsx,scope.selection)]),frame=catalog.frames[0];
  if(catalog.frames.length!==1||!frame?.supported||frame.chartType||!frame.geometry||!frame.placement||plan.valueConstraint||!same(plan.identity,scope.identity)||!same(frame.identity,scope.frameIdentity)||!same(frame.geometry,scope.geometry)||!same(table.selection,scope.selection))fail('Current native frame, worksheet or original changed.');
  const pack=Import.archive(new Uint8Array(await pptx.arrayBuffer()),48*1024*1024),slide=await pack.xml(plan.identity.slidePart),visible=Import.slideVisible(slide);if(!visible||slide.getElementsByTagNameNS('*','chart').length!==1)fail('Choose one visible native chart frame.');
  if(!unique(plan.series.map(s=>s.name)))fail('Current native series names are ambiguous.');
  for(const s of scope.series){const found=plan.series.find(x=>x.name===s.seriesName&&x.id===s.seriesId&&x.formula===s.formula);if(!found||found.values.some((v,k)=>!Revision.validNativeNumber(v)||found.sourceErrors[k]!==null))fail('Choose two exact current source-verified native series.')}
  if(!unique(table.headers))fail('Current worksheet column labels are ambiguous.');
  const wanted=[[r.sourceKey,'text'],[r.aSourceMetric,'numeric'],[r.bSourceMetric,'numeric']];
  for(const [name,type] of wanted){const i=table.headers.indexOf(name);if(i<0||!table.types.every(row=>row[i]===type))fail('Recipe columns do not exactly match the current typed worksheet.')}
  return freeze({sourceKey:r.sourceKey,sourceMetrics:[r.aSourceMetric,r.bSourceMetric],warning:'Mapping labels only. Enter fresh units and periods for both series and confirm before preview; no cells selected.'});
 }
 async function preview(pptx,xlsx,input,recipe,confirmation){
  const scope=structuredClone(input),r=validate(structuredClone(recipe)),c=structuredClone(confirmation);
  if(!exact(c,['confirmed','declarations'])||c.confirmed!==true||!Array.isArray(c.declarations)||c.declarations.length!==2||c.declarations.some(d=>!exact(d,declarations)||!matching(d))||c.declarations[0].chartUnit!==c.declarations[1].chartUnit)fail('Freshly confirm both series units, periods and shared axis unit.');
  const mapping=await suggest(pptx,xlsx,scope,r),{series,...base}=scope,target={...base,mappings:series.map((s,i)=>({...s,sourceKey:mapping.sourceKey,sourceMetric:mapping.sourceMetrics[i],...c.declarations[i]}))};
  const proposal=await Two.preview(pptx,xlsx,target);
  return freeze({target,proposal});
 }
 async function create(pptx,xlsx,input,reviewed){
  if(input&&Object.hasOwn(input,'sourceNumberMode'))fail('Saved two-series recipes require the default General source mode.');
  const target=structuredClone(input),proof=structuredClone(reviewed),current=await Two.preview(pptx,xlsx,target);
  if(!same(proof,current)||current.candidates.some(c=>c.checked!==false))fail('Save recipe only from the complete current freshly verified preview.');
  const scope=scopeOf(target),out={kind,version:1,format,worksheetName:target.selection.name,sourceKey:target.mappings[0].sourceKey};
  for(const [i,slot] of slots.entries())for(const key of slotFields)out[slotKey(slot,key)]=target.mappings[i][key];
  const r=validate(out);await suggest(pptx,xlsx,scope,r);const final=await Two.preview(pptx,xlsx,target);if(!same(final,current))fail('Source or original changed while saving recipe.');return r;
 }
 const api=Object.freeze({create,serialize,parse,readFile,suggest,preview});if(common)module.exports=api;else root.PptxNativeTwoSeriesRecipe=api;
})(globalThis);
