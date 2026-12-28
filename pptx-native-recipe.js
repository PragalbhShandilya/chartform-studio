// Explicit local binding templates only. Re-resolves against fresh verified
// chart/source, never persists, stages, approves, applies or downloads edits.
(function(root){
 'use strict';
 const common=typeof module!=='undefined'&&module.exports;
 const Source=common?require('./pptx-native-source.js'):root.PptxNativeSource;
 const Workbook=common?require('./pptx-native-workbook.js'):root.PptxNativeWorkbook;
 const max=8192,kind='chartform-native-source-recipe';
 const fail=m=>{throw Error(m)};
 const label=s=>typeof s==='string'&&s.length>0&&s.length<=160&&s===s.trim()&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(s);
 const near=s=>s.normalize('NFKC').toLowerCase();
 const keys=['kind','version','format','seriesName','sourceKey','sourceMetric','chartUnit','sourceUnit','chartPeriod','sourcePeriod'];
 const declarations=['chartUnit','sourceUnit','chartPeriod','sourcePeriod'];
 const mappingKeys=['seriesId','seriesName','formula','sourceKey','sourceMetric',...declarations];
 const validObject=(x,allowed)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===allowed.length&&allowed.every(k=>Object.hasOwn(x,k));
 const freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x)}return x};
 function matchingDeclarations(x){if(!declarations.every(k=>label(x[k]))||x.chartUnit!==x.sourceUnit||x.chartPeriod!==x.sourcePeriod)fail('Explicit chart/source units and periods must match exactly.');}
 function validate(x){
  if(!validObject(x,x?.format==='xlsx'?[...keys,'worksheetName']:keys)||x.kind!==kind||x.version!==1||!['csv','xlsx'].includes(x.format))fail('Unsupported or invalid local binding recipe schema.');
  if(!keys.filter(k=>!['kind','version','format'].includes(k)).every(k=>label(x[k]))||x.format==='xlsx'&&!label(x.worksheetName)||near(x.sourceKey)===near(x.sourceMetric))fail('Recipe requires unique, explicit, safe text labels.');
  matchingDeclarations(x);
  // Reconstruct only exact known properties, never carry source or approval data.
  return freeze(Object.fromEntries((x.format==='xlsx'?[...keys,'worksheetName']:keys).map(k=>[k,x[k]])));
 }
 // JSON.parse accepts duplicate keys, including escaped aliases. Tokenize only
 // this flat string/number schema; reject all arrays, objects and other types.
 function parse(text){
  if(typeof text!=='string'||!text.length||text.length>max||new TextEncoder().encode(text).length>max)fail('Recipe must be UTF-8 JSON up to 8 KiB.');
  let at=0;const ws=()=>{while(/[ \t\n\r]/.test(text[at]||'\0'))at++};
  const expect=c=>{ws();if(text[at++]!==c)fail('Malformed recipe JSON.')};
  function string(){
   ws();const start=at;if(text[at++]!=='"')fail('Recipe JSON keys and labels must be strings.');
   for(;at<text.length;at++){
    const c=text[at];if(c==='\\'){at++;continue}
    if(c==='"'){at++;try{return JSON.parse(text.slice(start,at))}catch{fail('Malformed recipe JSON string.')}}
   }
   fail('Malformed recipe JSON string.');
  }
  const out=Object.create(null);expect('{');ws();
  if(text[at]!=='}')while(true){
   const key=string();if(![...keys,'worksheetName'].includes(key)||Object.hasOwn(out,key))fail('Unknown or duplicate recipe JSON key.');
   expect(':');ws();let value;
   if(key==='version'){if(text[at++]!=='1')fail('Unsupported recipe version.');value=1}
   else value=string();
   out[key]=value;ws();if(text[at]!==',')break;at++;
  }
  expect('}');ws();if(at!==text.length)fail('Malformed trailing recipe JSON.');
  return validate(out);
 }
 async function readFile(file){
  if(!file||typeof file.name!=='string'||!/\.json$/i.test(file.name)||!Number.isInteger(file.size)||file.size<2||file.size>max)fail('Choose a local JSON recipe up to 8 KiB.');
  const bytes=new Uint8Array(await file.arrayBuffer());if(bytes.length!==file.size||bytes.length>max)fail('Recipe file size changed.');
  let text;try{text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)}catch{fail('Recipe must use valid UTF-8 JSON.')}
  return parse(text);
 }
 function create(format,mapping,selection=null){
  if(!['csv','xlsx'].includes(format)||!validObject(mapping,mappingKeys)||format==='csv'&&selection!==null||format==='xlsx'&&(!selection||selection.selectable!==true||!label(selection.name)))fail('Choose an explicit source binding.');
  const output={kind,version:1,format,seriesName:mapping.seriesName,sourceKey:mapping.sourceKey,sourceMetric:mapping.sourceMetric};
  for(const k of declarations)output[k]=mapping[k];
  if(format==='xlsx')output.worksheetName=selection.name;
  return validate(output);
 }
 function serialize(recipe){return JSON.stringify(validate(recipe),null,2)+'\n'}
 async function preview(plan,source,recipe,confirmation,selection=null){
  const r=validate(structuredClone(recipe)),target=structuredClone(plan),confirmed=structuredClone(confirmation),selected=structuredClone(selection);
  if(!validObject(confirmed,['confirmed',...declarations])||confirmed.confirmed!==true)fail('Freshly confirm both unit and period declarations for this source and chart.');
  matchingDeclarations(confirmed);
  // Template declarations are previous user hints. Fresh explicit declarations
  // may differ (for a later period) but must agree with each other exactly.
  const all=target?.series;if(!Array.isArray(all)||!all.length||all.some(s=>!label(s.name)))fail('Choose a current verified native chart series.');
  if(new Set(all.map(s=>near(s.name))).size!==all.length)fail('Current series names are ambiguous.');
  const series=all.find(s=>s.name===r.seriesName);
  if(!series||!label(series.id)||!label(series.formula))fail('The recipe series name does not exactly match a current verified series.');
  const mapping={seriesId:series.id,seriesName:series.name,formula:series.formula,sourceKey:r.sourceKey,sourceMetric:r.sourceMetric};
  for(const k of declarations)mapping[k]=confirmed[k];
  let proposal;
  if(r.format==='csv'){
   if(selected!==null||typeof source!=='string')fail('Choose a fresh CSV source, not a workbook.');
   proposal=await Source.preview(target,source,mapping);
  }else{
   if(!selected||selected.name!==r.worksheetName||!source||typeof source.name!=='string')fail('Explicitly select the exact current visible worksheet named in the recipe.');
   // Workbook.preview re-inspects the raw file, selected sheet identity and
   // typed values, including exact source SHA, not a name-only match.
   proposal=await Workbook.preview(target,source,selected,mapping);
  }
  return freeze({mapping,proposal,warning:'The recipe contains your mapping labels and declarations, not data or approval. Review the freshly generated changes; no cells have been selected.'});
 }
 const api=Object.freeze({create,serialize,parse,readFile,preview});if(common)module.exports=api;else root.PptxNativeRecipe=api;
})(globalThis);
