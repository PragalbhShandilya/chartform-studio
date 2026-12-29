// Read-only single-series XLSX recipe diagnostic. Existing revision and recipe
// validators remain authoritative; there is no staging or export API here.
(function(root){
 'use strict';
 const common=typeof module!=='undefined'&&module.exports,Revision=common?require('./pptx-revise.js'):root.PptxRevision,Workbook=common?require('./pptx-native-workbook.js'):root.PptxNativeWorkbook,Recipe=common?require('./pptx-native-recipe.js'):root.PptxNativeRecipe,Diagnostic=common?require('./recipe-diagnostic.js'):root.ChartformRecipeDiagnostic,Binding=common?require('./recipe-diagnostic-binding.js'):root.ChartformRecipeDiagnosticBinding;
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),fail=m=>{throw Error(m)},MiB=1024*1024,enc=new TextEncoder();
 const hash=async b=>[...new Uint8Array(await root.crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join(''),digest=v=>hash(enc.encode(JSON.stringify(v)));
 async function capture(f,ext,limit){if(!f||typeof f.name!=='string'||!f.name.toLowerCase().endsWith(ext)||!Number.isSafeInteger(f.size)||f.size<1||f.size>limit)fail('Choose the exact current PPTX and XLSX within 8 MiB / 2 MiB.');const b=await f.arrayBuffer();if(!(b instanceof ArrayBuffer)||b.byteLength!==f.size)fail('Local file size changed.');return {file:new File([b],'diagnostic'+ext),sha:await hash(b)}}
 async function inspect(originalFile,sourceFile,expectedPlan,loadedRecipe,request){
  const expected=structuredClone(expectedPlan),recipe=Recipe.parse(Recipe.serialize(loadedRecipe)),r=structuredClone(request),epoch=r.epoch,selection=r.selection,mapping=r.mapping,confirmation=r.confirmation;
  if(recipe.format!=='xlsx'||!Number.isSafeInteger(epoch)||epoch<0||!selection?.selectable||expected.hidden||expected.identity?.kind||expected.valueConstraint||Object.hasOwn(expected.identity||{},'chartRelId'))fail('Choose an ordinary visible native chart and a strict XLSX recipe.');
  const [original,source]=await Promise.all([capture(originalFile,'.pptx',8*MiB),capture(sourceFile,'.xlsx',2*MiB)]);
  if(original.sha!==expected.identity.sha256||source.sha!==selection.sourceSHA256)fail('Original or source changed. Choose the current files again.');
  const plan=await Revision.preview(original.file,expected.identity.slideNumber);
  if(!same(plan,expected))fail('Original native chart changed. Choose the current slide again.');
  const catalog=await Revision.listChartFrames(original.file,plan.identity.slideNumber),frame=catalog.frames[0];
  if(catalog.hidden||catalog.frames.length!==1||!frame?.supported||frame.chartType||!frame.geometry||!same(Object.fromEntries(Object.entries(frame.identity).filter(([k])=>k!=='chartRelId')),plan.identity))fail('Choose one exact ordinary visible native chart frame.');
  const series=plan.series.find(s=>s.id===mapping.seriesId&&s.name===mapping.seriesName&&s.formula===mapping.formula);
  if(!series||!series.categories.length||series.categories.length>100||series.values.length!==series.categories.length||series.sourceErrors.some(e=>e!==null)||series.values.some(v=>!Revision.validNativeNumber(v)||Object.is(v,-0)))fail('Choose a current verified series with 1–100 finite existing categories.');
  const physical=await Revision.verifyUnchangedSeriesCells(original.file,plan.identity,{seriesId:series.id,seriesName:series.name,formula:series.formula});
  if(!same(physical.identity,plan.identity)||physical.verifiedRows!==series.categories.length)fail('Current physical native series proof differs.');
  const sheets=await Workbook.inspect(source.file),table=await Workbook.readSelected(source.file,selection);
  if(sheets.sourceSHA256!==source.sha||!same(table.selection,selection)||!same(sheets,r.catalog))fail('Current workbook or sheet identity changed.');
  const k=table.headers.indexOf(recipe.sourceKey),v=table.headers.indexOf(recipe.sourceMetric),keyAvailable=k>=0,metricAvailable=v>=0;
  const current={originalSha:original.sha,sourceSha:source.sha,selectedSheet:selection.name,visibleSheets:sheets.sheets.filter(s=>s.selectable).map(s=>s.name),seriesNames:plan.series.map(s=>s.name),headers:table.headers,chartCategories:series.categories,sourceCategories:keyAvailable?table.rows.map(row=>row[k]):[],confirmation};
  const checked=Diagnostic.recipeDiagnostic(recipe,current),issues=checked.issues.filter(x=>keyAvailable||x!=='source-categories-invalid-labels');
  if(series.name!==recipe.seriesName)issues.push('selected-series-mismatch');
  if(mapping.sourceKey!==recipe.sourceKey||mapping.sourceMetric!==recipe.sourceMetric)issues.push('current-column-mapping-unconfirmed');
  if(keyAvailable&&table.types.some(row=>row[k]!=='text'))issues.push('category-column-not-text');
  if(metricAvailable&&table.types.some(row=>row[v]!=='numeric'))issues.push('metric-column-not-numeric');
  if(metricAvailable&&table.types.every(row=>row[v]==='numeric')){try{for(const row of table.rows)Revision.parseNumericEdit(row[v])}catch{issues.push('metric-value-unsupported')}}
  let refusal=null,strictVerified=false;
  if(!issues.length&&checked.status==='ready-to-attempt-verifier'){
   try{const verified=await Recipe.preview(plan,source.file,recipe,confirmation,selection);if(!same(verified.mapping,mapping)||verified.proposal.sourceSHA256!==source.sha||!same(verified.proposal.selection,selection)||verified.proposal.precisionMode)fail('Exact current recipe verification changed.');strictVerified=true}catch(e){refusal=String(e?.message||'Current strict preview refused.');issues.push('strict-preview-refused')}
  }
  const binding=Binding.captureBinding({originalSha:original.sha,sourceSha:source.sha,recipeSha:await digest(recipe),selectionSha:await digest(selection),mappingSha:await digest({mapping,identity:plan.identity,physical}),metadataSha:await digest({current,table}),confirmationSha:await digest(confirmation),epoch,mode:'xlsx-recipe-diagnostic'});
  // Re-read both original File objects to reject even a changed read under an
  // asynchronous synthetic source (ordinary browser File objects are immutable).
  const [freshOriginal,freshSource]=await Promise.all([capture(originalFile,'.pptx',8*MiB),capture(sourceFile,'.xlsx',2*MiB)]);
  const currentBinding=Binding.captureBinding({...binding,originalSha:freshOriginal.sha,sourceSha:freshSource.sha});
  if(!Binding.isCurrent(binding,currentBinding))fail('Local file bytes changed during the diagnostic.');
  const exactCategoryScope=series.name===recipe.seriesName&&selection.name===recipe.worksheetName&&keyAvailable;
  return Object.freeze({status:strictVerified?'strict-preview-verified':'held',canApply:false,issues:[...new Set(issues)],missingCategories:exactCategoryScope?checked.missingCategories||[]:[],extraCategories:exactCategoryScope?checked.extraCategories||[]:[],declarationsChanged:checked.declarationsChanged??null,refusal,binding,seriesName:series.name,worksheetName:selection.name,chartCategoryCount:series.categories.length,sourceRowCount:table.rows.length});
 }
 const api=Object.freeze({inspect});if(common)module.exports=api;else root.PptxRecipeCompatibility=api;
})(globalThis);
