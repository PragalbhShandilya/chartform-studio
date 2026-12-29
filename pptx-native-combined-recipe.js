(function(root){
'use strict';
// Metadata-only recipe and read-only normalized current-scope diagnostic.
// No native/source data values, coordinates, formulas, note text, units,
// periods, files, identities, hashes or approvals are persisted in recipe.
const fail=r=>{throw Error(r)},own=(v,k)=>Object.hasOwn(v,k);
const near=s=>s.normalize('NFKC').toLowerCase();
const label=s=>typeof s==='string'&&s.length>0&&s.length<=120&&s===s.trim()&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(s);
const calloutLabel=s=>label(s)&&!/[—:(){}]/.test(s)&&/[^\p{White_Space}\p{M}\u2800]/u.test(s);
const max=8192;
function freeze(v){if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v}
function obj(v,keys,nullablePrototype=false){
 const proto=v&&Object.getPrototypeOf(v);
 if(!v||typeof v!=='object'||Array.isArray(v)||proto!==Object.prototype&&!(nullablePrototype&&proto===null)||Reflect.ownKeys(v).length!==keys.length)fail('invalid-object-shape');
 return Object.fromEntries(keys.map(k=>{const d=Object.getOwnPropertyDescriptor(v,k);if(!d?.enumerable||!own(d,'value'))fail('invalid-object-shape');return [k,d.value]}));
}
const unique=v=>v.every(label)&&new Set(v.map(near)).size===v.length;
const kind='chartform-native-unchanged-second-callout-recipe',format='xlsx-general',scope='same-slide-chart-body',mode='unchanged-second-series',template='metric-category-value-unit-period-v1';
const hints=['worksheetName','sourceKey','primarySeriesName','primarySourceMetric','coverageSeriesName','coverageSourceMetric','category'];
const keys=['kind','version','format','scope','mode','template',...hints];
function validate(value){
 const x=obj(value,keys,true);
 if(x.kind!==kind||x.version!==1||x.format!==format||x.scope!==scope||x.mode!==mode||x.template!==template)fail('unsupported-recipe-schema');
 if(!hints.every(k=>label(x[k]))||!['primarySeriesName','primarySourceMetric','coverageSeriesName','coverageSourceMetric','category'].every(k=>calloutLabel(x[k]))||!unique([x.primarySeriesName,x.coverageSeriesName])||!unique([x.sourceKey,x.primarySourceMetric,x.coverageSourceMetric]))fail('ambiguous-or-invalid-recipe-label');
 return freeze(x);
}
function create(explicitHints){return validate({kind,version:1,format,scope,mode,template,...obj(explicitHints,hints)})}
function serialize(value){return JSON.stringify(validate(value),null,2)+'\n'}
function parse(text){
 if(typeof text!=='string'||!text.length||text.length>max||new TextEncoder().encode(text).length>max)fail('recipe-size-or-encoding');
 let i=0;const ws=()=>{while(/[ \r\n\t]/.test(text[i]||'\0'))i++},expect=c=>{ws();if(text[i++]!==c)fail('malformed-recipe-json')};
 function string(){
  ws();const start=i;
  if(text[i++]!=='"')fail('recipe-string-required');
  for(;i<text.length;i++){const c=text[i];if(c==='\\'){i++;continue}if(c==='"'){i++;try{return JSON.parse(text.slice(start,i))}catch{fail('malformed-recipe-json-string')}}}
  fail('malformed-recipe-json-string');
 }
 const out=Object.create(null);expect('{');ws();
 if(text[i]!=='}')while(true){
  const k=string();if(!keys.includes(k)||own(out,k))fail('unknown-or-duplicate-recipe-key');expect(':');ws();
  if(k==='version'){if(text[i++]!=='1')fail('unsupported-recipe-version');out[k]=1;}else out[k]=string();
  ws();if(text[i]!==',')break;i++;
 }
 expect('}');ws();if(i!==text.length)fail('malformed-trailing-recipe-json');
 return validate(out);
}

async function readFile(file){
 if(!file||typeof file.name!=='string'||!/\.json$/i.test(file.name)||!Number.isInteger(file.size)||file.size<2||file.size>max)fail('Choose a local JSON recipe up to 8 KiB.');
 const bytes=new Uint8Array(await file.arrayBuffer());if(bytes.length!==file.size||bytes.length>max)fail('Recipe file size changed.');
 let content;try{content=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)}catch{fail('Recipe must use valid UTF-8 JSON.')}return parse(content)
}
// Exact explicitly selected current label scope, never automatic mapping.
// Only the existing native engine verifies file bytes, physical identity,
// worksheet cohort, current values, fixed body and unchanged second series.
function selectedHints(input){
 if(!input||!input.chart||!input.body||!input.secondMapping||!Number.isSafeInteger(input.chart.identity?.slideNumber)||input.chart.identity.slideNumber<1||typeof input.chart.identity.slidePart!=='string'||!/^ppt\/slides\/slide[1-9][0-9]*\.xml$/.test(input.chart.identity.slidePart)||typeof input.mapping?.seriesId!=='string'||!input.mapping.seriesId||typeof input.secondMapping.seriesId!=='string'||!input.secondMapping.seriesId||input.chart.identity?.slideNumber!==input.body.identity?.slideNumber||input.chart.identity?.slidePart!==input.body.identity?.slidePart||input.selection?.selectable!==true||input.mapping?.sourceKey!==input.secondMapping.sourceKey||input.mapping?.seriesId===input.secondMapping.seriesId||input.narrative?.template!==template)fail('Choose explicit same-slide chart and body, with unchanged second series.');
 return create({worksheetName:input.selection.name,sourceKey:input.mapping.sourceKey,primarySeriesName:input.mapping.seriesName,primarySourceMetric:input.mapping.sourceMetric,coverageSeriesName:input.secondMapping.seriesName,coverageSourceMetric:input.secondMapping.sourceMetric,category:input.narrative.category});
}
function match(input,recipe){const selected=selectedHints(input),r=validate(recipe);if(keys.some(k=>selected[k]!==r[k]))fail('Selected current labels do not match the recipe. Re-select the exact worksheet, series, metrics and category or explicitly clear the recipe.');return true}
async function save(pptx,xlsx,input,reviewed,opts){
 const target=structuredClone(input),proof=structuredClone(reviewed),recipe=selectedHints(target),engine=root.PptxNativeSourceChartBody?.withUnchangedSecond;
 if(!engine||!proof?.candidates?.length||proof.candidates.some(c=>c.checked!==false)||proof.candidates.filter(c=>c.kind==='unchangedSeries').length!==1)fail('Save only from a fresh verified unchanged-second review.');
 const current=await engine.preview(pptx,xlsx,target,opts);
 if(JSON.stringify(current)!==JSON.stringify(proof))fail('Current exact preview changed; review again before saving.');
 return recipe;
}
const api=Object.freeze({create,validate,parse,serialize,readFile,selectedHints,match,save});
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PptxNativeCombinedRecipe=api;
})(globalThis);
