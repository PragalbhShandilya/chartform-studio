// Strict local CSV-to-native-chart refresh proposal. No UI, network, storage,
// workbook reconstruction or source overwrite. Explicit per-row approval only.
(function(root){
 'use strict';
 const common=typeof module!=='undefined'&&module.exports;
 const Revision=common?require('./pptx-revise.js'):root.PptxRevision;
 const fail=message=>{throw Error(message)};
 const maxBytes=1024*1024,maxRows=500,maxColumns=32,maxField=4096;
 // Invisible/format characters can make visually identical labels compare
 // differently; fail closed instead of normalizing them into another key.
 const unsafeLabel=/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u;
 const safeLabel=value=>typeof value==='string'&&value.length>0&&value.length<=160&&value===value.trim()&&!unsafeLabel.test(value);
 const near=value=>value.trim().normalize('NFKC').toLowerCase();
 const freeze=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value)}return value};
 // This hashes the exact input string encoded as UTF-8, including a leading
 // BOM. A file caller must decode raw bytes with fatal UTF-8 decoding and
 // ignoreBOM:true to preserve that marker, or label this a decoded-text hash.
 async function digest(text){
  if(!root.crypto?.subtle)fail('Secure SHA-256 is unavailable');
  return Array.from(new Uint8Array(await root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),n=>n.toString(16).padStart(2,'0')).join('');
 }
 // RFC-style comma quoting; preserve decoded lexical strings, including
 // whitespace. A closing quote may only precede delimiter, record end or EOF.
 // No trimming, numeric conversion, header invention or dropping empty rows.
 function parseCSV(input){
  if(typeof input!=='string'||!input.length||input.length>maxBytes||new TextEncoder().encode(input).length>maxBytes||/[\u0000\ud800-\udfff\ufffe\uffff]/u.test(input))fail('Use a valid UTF-8 CSV up to 1 MiB.');
  const text=input.startsWith('\ufeff')?input.slice(1):input;
  const records=[];let row=[],field='',mode='start',ended=false;
  const append=char=>{field+=char;if(field.length>maxField)fail('CSV field exceeds 4,096 characters.')};
  const pushField=()=>{row.push(field);if(row.length>maxColumns)fail('CSV exceeds 32 columns.');field='';mode='start'};
  const pushRow=()=>{pushField();records.push(row);if(records.length>maxRows+1)fail('CSV exceeds 500 data rows.');row=[]};
  for(let i=0;i<text.length;i++){
   const char=text[i];ended=false;
   if(mode==='quoted'){
    if(char==='"'){
     if(text[i+1]==='"'){append('"');i++}else mode='closed';
    }else append(char);
    continue;
   }
   if(char===','){pushField();continue}
   if(char==='\n'||char==='\r'){
    if(char==='\r'){if(text[i+1]!=='\n')fail('CSV contains a lone carriage return.');i++}
    pushRow();ended=true;continue;
   }
   if(mode==='closed')fail('Unexpected character after a CSV closing quote.');
   if(char==='"'){if(mode!=='start')fail('Unexpected quote inside an unquoted CSV field.');mode='quoted';continue}
   mode='plain';append(char);
  }
  if(mode==='quoted')fail('Unclosed quoted CSV field.');
  if(!ended)pushRow();
  if(records.length<2||records[0].length<2||records.some(r=>r.length!==records[0].length))fail('CSV must have one header and 1–500 rectangular data records with 2–32 columns.');
  return records;
 }
 function uniqueLabels(values,scope){
  const exact=new Map(),canonical=new Map();
  for(const [index,label] of values.entries()){
   if(!safeLabel(label))fail(scope+' contains a blank, invalid or untrimmed text label.');
   const key=near(label);
   if(exact.has(label)||canonical.has(key))fail(scope+' contains duplicate or near-colliding labels.');
   exact.set(label,index);canonical.set(key,label);
  }
  return {exact,canonical};
 }
 function chooseColumn(names,selection,scope){
  const index=names.exact.get(selection);
  if(index===undefined)fail('Choose an exact unique '+scope+' column.');
  return index;
 }
 function verifyMapping(mapping){
  const keys=['seriesId','seriesName','formula','sourceKey','sourceMetric','chartUnit','sourceUnit','chartPeriod','sourcePeriod'];
  if(!mapping||Object.keys(mapping).length!==keys.length||keys.some(key=>!Object.hasOwn(mapping,key)||!safeLabel(mapping[key])))fail('Choose an exact series, source columns and explicit unit/period declarations.');
  if(mapping.sourceKey===mapping.sourceMetric)fail('The category and metric columns must be different.');
  if(mapping.chartUnit!==mapping.sourceUnit||mapping.chartPeriod!==mapping.sourcePeriod)fail('Chart and source unit and period declarations must match exactly; no conversion is inferred.');
  return Object.fromEntries(keys.map(key=>[key,mapping[key]]));
 }
 function verifyPlan(plan,bind){
  if(plan?.hidden)fail('Hidden or invalid-visibility slides cannot be revised');
  const id=plan?.identity;
  if(!id||id.kind||Object.hasOwn(id,'chartRelId')||!/^[a-f0-9]{64}$/.test(id.sha256)||!Number.isInteger(id.slideNumber)||id.slideNumber<1||id.slideNumber>30||!['slidePart','frameId','chartPart','workbookPart'].every(key=>typeof id[key]==='string'&&id[key]))fail('Choose a verified ordinary native chart slide.');
  if(!Array.isArray(plan.series)||!plan.series.length)fail('Choose a verified native series.');
  uniqueLabels(plan.series.map(s=>s.name),'Native series names');
  if(plan.series.filter(s=>s.id===bind.seriesId).length!==1)fail('Native series identity is missing or ambiguous.');
  const series=plan.series.find(s=>s.id===bind.seriesId);
  if(series.name!==bind.seriesName||series.formula!==bind.formula||!Array.isArray(series.categories)||!Array.isArray(series.values)||!Array.isArray(series.sourceErrors)||!series.categories.length||series.categories.length>maxRows||series.categories.length!==series.values.length||series.values.length!==series.sourceErrors.length)fail('Native series identity or row verification changed.');
  if(series.values.some((v,i)=>!Revision.validNativeNumber(v)||series.sourceErrors[i]!==null))fail('This refresh requires every existing target value to be finite and source-verified; blanks or locked cells cannot be refreshed.');
  return series;
 }
 function validateCircular(plan,series,edits){
  if(plan.valueConstraint!=='nonnegative-positive-total')return;
  const values=series.values.slice();
  for(const edit of edits)values[edit.rowIndex]=edit.after;
  if(values.some(v=>v<0)||!values.some(v=>v>0))fail('Circular charts require nonnegative values and a positive total.');
 }
 async function preview(plan,csvText,mapping){
  if(!Revision)fail('Local native revision verifier unavailable.');
  const target=structuredClone(plan),bind=verifyMapping(structuredClone(mapping)),series=verifyPlan(target,bind);
  const [head,...rows]=parseCSV(csvText),headers=uniqueLabels(head,'CSV headers'),keyIndex=chooseColumn(headers,bind.sourceKey,'category'),metricIndex=chooseColumn(headers,bind.sourceMetric,'metric');
  const chart=uniqueLabels(series.categories,'Chart categories'),source=uniqueLabels(rows.map(row=>row[keyIndex]),'CSV category values');
  for(const [key,label] of source.canonical)if(chart.canonical.has(key)&&chart.canonical.get(key)!==label)fail('A source category nearly matches a chart category but not exactly.');
  if(rows.length!==series.categories.length||[...chart.exact.keys()].some(label=>!source.exact.has(label)))fail('CSV must contain exactly the full existing chart category set; missing and extra categories are not supported.');
  const candidates=[];let unchanged=0;
  for(const [rowIndex,category] of series.categories.entries()){
   const sourceIndex=source.exact.get(category),raw=rows[sourceIndex][metricIndex];let after;
   try{after=Revision.parseNumericEdit(raw)}catch(error){fail('CSV record '+(sourceIndex+2)+' / '+bind.sourceMetric+': '+error.message)}
   const before=series.values[rowIndex],bounds=target.axisBounds||{};
   if(Number.isFinite(bounds.min)&&after<bounds.min||Number.isFinite(bounds.max)&&after>bounds.max)fail('CSV value exceeds the original chart axis bounds.');
   if(after===before){unchanged++;continue}
   // sourceRecord is the logical, 1-based CSV record number including the
   // header; quoted fields may span physical lines.
   candidates.push({id:'row-'+rowIndex,checked:false,rowIndex,category,sourceRecord:sourceIndex+2,sourceColumn:metricIndex+1,sourceHeader:bind.sourceMetric,raw,before,after});
  }
  validateCircular(target,series,candidates);
  const [sourceSHA256,planSHA256]=await Promise.all([digest(csvText),digest(JSON.stringify(target))]);
  return freeze({identity:structuredClone(target.identity),sourceSHA256,planSHA256,mapping:bind,summary:{matched:rows.length,changed:candidates.length,unchanged},candidates,warnings:['Unit and period declarations are user-confirmed, not independently verified.','The original slide footnotes, source text and all unrelated content remain unchanged; review whether their wording is still accurate.']});
 }
 // A sparse array has a length but no own ID at every index. Array.some
 // skips holes, and Set treats one hole as a distinct undefined entry.
 // Validate own dense string choices before calculating omissions or drafts.
 function validateApprovalIds(ids,wanted=null,{requireAll=false,message=null}={}){
  const invalid=()=>fail(message||'Choose at least one distinct proposed cell.');
  if(!Array.isArray(ids)||!ids.length||ids.length>1500||Reflect.ownKeys(ids).length!==ids.length+1)invalid();
  const chosen=[],seen=new Set();for(let i=0;i<ids.length;i++){
   const own=Object.getOwnPropertyDescriptor(ids,String(i));if(!own||!Object.hasOwn(own,'value')||typeof own.value!=='string'||!own.value||seen.has(own.value))invalid();
   seen.add(own.value);chosen.push(own.value);
  }
  if(wanted!==null){
   if(!Array.isArray(wanted)||wanted.length>1500||Reflect.ownKeys(wanted).length!==wanted.length+1)invalid();
   const known=new Set();for(let i=0;i<wanted.length;i++){if(!Object.hasOwn(wanted,i)||typeof wanted[i]!=='string'||!wanted[i]||known.has(wanted[i]))invalid();known.add(wanted[i])}
   if(chosen.some(id=>!known.has(id)))fail(message||'Choose only proposed cells.');
   if(requireAll&&(chosen.length!==known.size||wanted.some(id=>!seen.has(id))))invalid();
  }else if(requireAll)invalid();
  return chosen;
 }
 async function stageSelection(plan,csvText,mapping,proposal,selectedIds,{acknowledgeOthers=false}={}){
  const selected=validateApprovalIds(selectedIds);if(selected.length>maxRows)fail('Choose at most 500 distinct proposed cells.');
  const target=structuredClone(plan),bound=structuredClone(mapping),reviewed=structuredClone(proposal);
  const current=await preview(target,csvText,bound);
  if(JSON.stringify(current)!==JSON.stringify(reviewed))fail('Chart, CSV, mapping or proposal changed; preview and review again.');
  validateApprovalIds(selected,current.candidates.map(c=>c.id));
  if(selected.length!==current.candidates.length&&acknowledgeOthers!==true)fail('Acknowledge that other proposed cells will remain unchanged.');
  const edits=current.candidates.filter(c=>selected.includes(c.id)),series=verifyPlan(target,current.mapping);
  validateCircular(target,series,edits);
  const prefix='Slide '+target.identity.slideNumber+': Series '+JSON.stringify(series.name)+', Category ';
  const staged=edits.map(c=>Revision.stageNotes(target,prefix+JSON.stringify(c.category)+', Value: '+String(c.after)));
  // Existing strict original-file stage verifier supplies exact expected
  // values and series/formula binding; actual revise rechecks package identity.
  // The existing revision report calls this field line. Here its number is
  // the logical CSV record; UI must not label it a physical line number.
  const first=staged[0];
  return {identity:first.identity,change:{...first.change,edits:staged.flatMap(s=>s.change.edits)},report:staged.flatMap((s,i)=>s.report.map(row=>({...row,line:edits[i].sourceRecord})))};
 }
 const api=Object.freeze({parseCSV,preview,stageSelection,validateApprovalIds});if(common)module.exports=api;else root.PptxNativeSource=api;
})(globalThis);
