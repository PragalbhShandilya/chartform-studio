// Portable mapping hints for a separate 4–5-slide General XLSX report.
// No staging, download, persistence, provider request or auto-target selection.
(function(root){
 'use strict';
 const common=typeof module!=='undefined'&&module.exports;
 const Import=common?require('./pptx-import.js'):root.PptxImport,Revision=common?require('./pptx-revise.js'):root.PptxRevision,Workbook=common?require('./pptx-native-workbook.js'):root.PptxNativeWorkbook,Large=common?require('./pptx-native-large-xlsx-batch.js'):root.PptxNativeLargeXlsxBatch;
 const kind='chartform-native-large-report-recipe',format='xlsx-general',max=32768,MiB=1024*1024;
 const declarations=['chartUnit','sourceUnit','chartPeriod','sourcePeriod'],fields=['slideTitle','seriesName','worksheetName','sourceKey','sourceMetric',...declarations],key=(n,k)=>'slot'+n+k[0].toUpperCase()+k.slice(1);
 const base=['kind','version','format','count'],keys=n=>[...base,...Array.from({length:n},(_,i)=>fields.map(k=>key(i+1,k))).flat()],allowed=keys(5);
 const fail=m=>{throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),near=s=>s.normalize('NFKC').toLowerCase();
 const label=s=>typeof s==='string'&&s.length>0&&s.length<=160&&s===s.trim()&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(s)&&/[^\p{White_Space}\p{M}\u2800]/u.test(s);
 const exact=(x,wanted)=>x&&typeof x==='object'&&!Array.isArray(x)&&Reflect.ownKeys(x).length===wanted.length&&wanted.every(k=>Object.hasOwn(Object.getOwnPropertyDescriptor(x,k)||{},'value'));
 const dense=(x,n)=>Array.isArray(x)&&x.length===n&&Reflect.ownKeys(x).length===n+1&&Array.from({length:n},(_,i)=>Object.getOwnPropertyDescriptor(x,String(i))).every(d=>d&&Object.hasOwn(d,'value'));
 const freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x)}return x};
 const matching=x=>declarations.every(k=>label(x[k]))&&x.chartUnit===x.sourceUnit&&x.chartPeriod===x.sourcePeriod;
 const unique=xs=>xs.every(label)&&new Set(xs.map(near)).size===xs.length;
 const slots=r=>Array.from({length:r.count},(_,i)=>Object.fromEntries(fields.map(k=>[k,r[key(i+1,k)]])));
 function validate(x){
  if(!x||![4,5].includes(Object.getOwnPropertyDescriptor(x,'count')?.value)||!exact(x,keys(x.count))||x.kind!==kind||x.version!==1||x.format!==format)fail('Unsupported or invalid larger-report recipe schema.');
  const s=slots(x);if(!s.every(v=>fields.every(k=>label(v[k]))&&matching(v)&&near(v.sourceKey)!==near(v.sourceMetric))||!unique(s.map(v=>v.slideTitle)))fail('Recipe requires distinct exact visible slide titles and safe matching labels, units and periods.');
  const out=Object.fromEntries(keys(x.count).map(k=>[k,x[k]]));if(new TextEncoder().encode(JSON.stringify(out,null,2)+'\n').length>max)fail('Recipe exceeds 32 KiB.');return freeze(out);
 }
 function parse(text){
  if(typeof text!=='string'||!text.length||text.length>max||new TextEncoder().encode(text).length>max)fail('Recipe must be UTF-8 JSON up to 32 KiB.');
  let at=0;const ws=()=>{while(/[ \t\n\r]/.test(text[at]||'\0'))at++},expect=c=>{ws();if(text[at++]!==c)fail('Malformed recipe JSON.')};
  function string(){ws();const start=at;if(text[at++]!=='"')fail('Recipe JSON keys and labels must be strings.');for(;at<text.length;at++){const c=text[at];if(c==='\\'){at++;continue}if(c==='"'){at++;try{return JSON.parse(text.slice(start,at))}catch{fail('Malformed recipe JSON string.')}}}fail('Malformed recipe JSON string.')}
  const out=Object.create(null);expect('{');ws();if(text[at]!=='}')while(true){const k=string();if(!allowed.includes(k)||Object.hasOwn(out,k))fail('Unknown or duplicate recipe JSON key.');expect(':');ws();let v;if(k==='version'||k==='count'){const c=text[at++];if(k==='version'?c!=='1':!['4','5'].includes(c))fail('Unsupported recipe version or target count.');v=Number(c)}else v=string();out[k]=v;ws();if(text[at]!==',')break;at++}
  expect('}');ws();if(at!==text.length)fail('Malformed trailing recipe JSON.');return validate(out);
 }
 async function readFile(file){if(!file||typeof file.name!=='string'||!/\.json$/i.test(file.name)||!Number.isSafeInteger(file.size)||file.size<2||file.size>max)fail('Choose a local JSON recipe up to 32 KiB.');const bytes=new Uint8Array(await file.arrayBuffer());if(bytes.length!==file.size||bytes.length>max)fail('Recipe file size changed.');let text;try{text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)}catch{fail('Recipe must use valid UTF-8 JSON.')}return parse(text)}
 const serialize=r=>JSON.stringify(validate(r),null,2)+'\n';
 const rawHash=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(n=>n.toString(16).padStart(2,'0')).join('');
 async function capture(file,ext,cap){if(!file||typeof file.name!=='string'||!file.name.toLowerCase().endsWith(ext)||!Number.isSafeInteger(file.size)||file.size<=0||file.size>cap||typeof file.arrayBuffer!=='function')fail('Choose a current original and workbook within the larger-report file limits.');const bytes=await file.arrayBuffer();if(!(bytes instanceof ArrayBuffer)||bytes.byteLength!==file.size||bytes.byteLength>cap)fail('File size changed. Choose again.');if(ext==='.pptx'){const zip=Import.archive(new Uint8Array(bytes),24*MiB),names=[...zip.entries.keys()];if(new Set(names.map(n=>n.toLowerCase())).size!==names.length||[...zip.entries.values()].reduce((n,e)=>n+e.size,0)>24*MiB)fail('Ambiguous or oversized original.')}return {file:new File([bytes],'selected'+ext),sha:await rawHash(bytes)}}
 const inputs=async(p,x)=>Promise.all([capture(p,'.pptx',8*MiB),capture(x,'.xlsx',2*MiB)]);
 async function fresh(p,x,o,s){const [a,b]=await inputs(p,x);if(a.sha!==o.sha||b.sha!==s.sha)fail('Original or source bytes changed during recipe verification. Select both again.')}
 const eligible=v=>v?.project&&!v.project.skipPresentation&&['bar','horizontal','line'].includes(v.project.type);
 function titleMatches(catalog,title,number){
  if(!label(title))fail('Choose an exact visible slide title.');
  const visible=catalog.slides.filter(eligible);if(!visible.every(v=>label(v.title)))fail('An eligible visible slide has an unsafe or invisible title; report recipes require clear target names.');const matches=visible.filter(v=>near(v.title)===near(title));
  if(matches.length!==1||matches[0].title!==title||matches[0].index!==number)fail('Current visible slide title is renamed, ambiguous or does not match this recipe slot.');
 }
 function scopeOf(t){return {identity:t.identity,selection:t.selection,series:{seriesId:t.mapping.seriesId,seriesName:t.mapping.seriesName,formula:t.mapping.formula}}}
 async function bind(original,source,scopes,r){
  if(!dense(scopes,r.count))fail('Explicitly select each current target in recipe slot order.');
  const catalog=await Import.inspect(original.file,{visibleOnly:true}),sourceList=await Workbook.inspect(source.file),names=sourceList.sheets.map(s=>s.name),result=[],seen=new Set();
  if(!unique(names))fail('Current workbook sheet labels are ambiguous.');
  if(sourceList.sourceSHA256!==source.sha)fail('Current workbook identity changed.');
  for(const [i,s] of slots(r).entries()){
   const t=scopes[i];if(!exact(t,['identity','selection','series'])||!exact(t.series,['seriesId','seriesName','formula'])||t.identity?.sha256!==original.sha||t.selection?.sourceSHA256!==source.sha||t.selection?.name!==s.worksheetName||t.selection?.selectable!==true||t.series.seriesName!==s.seriesName)fail('Explicitly choose the current exact worksheet and series for every recipe slot.');
   const n=t.identity.slideNumber;if(seen.has(n))fail('Choose distinct current slides.');seen.add(n);titleMatches(catalog,s.slideTitle,n);
   const plan=await Revision.preview(original.file,n),frames=await Revision.listChartFrames(original.file,n),frame=frames.frames[0];
   if(plan.hidden||frames.hidden||frames.frames.length!==1||!frame?.supported||!frame.geometry||!frame.placement||frame.chartType||!same(plan.identity,t.identity)||plan.valueConstraint)fail('Choose a current visible ordinary chart with verified placement.');
   const {chartRelId,...frameIdentity}=frame.identity;if(!same(frameIdentity,t.identity))fail('Current frame identity changed.');
   if(!unique(plan.series.map(x=>x.name)))fail('Current series names are ambiguous.');
   const series=plan.series.find(v=>v.name===t.series.seriesName&&v.id===t.series.seriesId&&v.formula===t.series.formula);
   if(!series||series.values.some((v,j)=>!Revision.validNativeNumber(v)||series.sourceErrors[j]!==null))fail('Choose the exact verified current series.');
   const table=await Workbook.readSelectedGeneral(source.file,t.selection);if(!unique(table.headers)||table.rows.length>200)fail('Current worksheet columns are ambiguous or exceed 200 matched rows.');
   for(const [name,type] of [[s.sourceKey,'text'],[s.sourceMetric,'numeric']]){const j=table.headers.indexOf(name);if(j<0||!table.types.every(row=>row[j]===type))fail('Recipe column does not exactly match the current typed worksheet.')}
   result.push({sourceKey:s.sourceKey,sourceMetric:s.sourceMetric});
  }
  return result;
 }
 // Inputs are explicit current selections; label suggestions never stage or approve.
 async function suggest(p,x,input,recipe){const r=validate(recipe);if(!dense(input,r.count))fail('Explicitly select all current recipe slots.');const scopes=structuredClone(input),[o,s]=await inputs(p,x),columns=await bind(o,s,scopes,r);await fresh(p,x,o,s);return freeze({columns,warning:'Mapping labels only. Confirm fresh matching units and periods separately for every target; no cells selected.'})}
 const unchecked=(proposal,coverage)=>proposal.candidates.length>0&&proposal.candidates.every(c=>c.checked===false)&&(!coverage||Array.isArray(proposal.unchangedTargets)&&proposal.unchangedTargets.every(t=>t.checked===false));
 const engine=coverage=>coverage?Large.withUnchanged:Large;
 async function previewMode(p,x,input,recipe,confirmation,coverage){
  const r=validate(recipe);if(!dense(input,r.count))fail('Explicitly select all current recipe slots.');const scopes=structuredClone(input);
  if(!dense(confirmation,r.count)||!confirmation.every(c=>exact(c,['confirmed',...declarations])&&c.confirmed===true&&matching(c)))fail('Freshly confirm matching units and periods for every report slot.');
  const confirmed=structuredClone(confirmation),[o,s]=await inputs(p,x),columns=await bind(o,s,scopes,r),targets=scopes.map((t,i)=>({identity:t.identity,selection:t.selection,declarationsConfirmed:true,mapping:{...t.series,...columns[i],...Object.fromEntries(declarations.map(k=>[k,confirmed[i][k]]))}})),proposal=await engine(coverage).preview(o.file,s.file,targets);
  if(proposal.originalSHA256!==o.sha||proposal.sourceSHA256!==s.sha||!unchecked(proposal,coverage))fail('Current report review differs or includes prior approval.');
  await fresh(p,x,o,s);return freeze({targets,proposal});
 }
 async function createMode(p,x,input,reviewed,coverage){
  if(!dense(input,input?.length)||![4,5].includes(input.length))fail('Choose four or five explicit current targets.');
  const targets=structuredClone(input),proof=structuredClone(reviewed),[o,s]=await inputs(p,x),current=await engine(coverage).preview(o.file,s.file,targets);
  if(!same(proof,current)||!unchecked(current,coverage))fail('Save only from a complete freshly verified unchecked review.');
  const catalog=await Import.inspect(o.file,{visibleOnly:true}),out={kind,version:1,format,count:targets.length};
  for(const [i,t] of targets.entries()){
   const resource=catalog.slides.find(v=>v.index===t.identity.slideNumber),slideTitle=resource?.title;titleMatches(catalog,slideTitle,t.identity.slideNumber);
   const value={slideTitle,worksheetName:t.selection.name,...t.mapping};
   for(const k of fields)out[key(i+1,k)]=value[k];
  }
  const r=validate(out);await bind(o,s,targets.map(scopeOf),r);await fresh(p,x,o,s);return r;
 }
 // Coverage is an explicit current-run choice, never a saved recipe preference.
 // Both modes rebind the same portable labels to fresh explicit scopes and
 // declarations. Only the existing strict coverage engine can verify no-ops.
 const preview=(p,x,input,r,confirmation)=>previewMode(p,x,input,r,confirmation,false);
 const create=(p,x,input,reviewed)=>createMode(p,x,input,reviewed,false);
 const withUnchanged=Object.freeze({preview:(p,x,input,r,confirmation)=>previewMode(p,x,input,r,confirmation,true),create:(p,x,input,reviewed)=>createMode(p,x,input,reviewed,true)});
 const api=Object.freeze({create,serialize,parse,readFile,suggest,preview,withUnchanged});if(common)module.exports=api;else root.PptxNativeLargeReportRecipe=api;
})(globalThis);
