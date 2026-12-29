// Reviewed one-table long-to-wide reporting transformation. Local strict CSV,
// no automatic mapping, AI, storage, network, or target mutation.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports;
const Source=common?require('./pptx-native-source.js'):root.PptxNativeSource,Revision=common?require('./pptx-revise.js'):root.PptxRevision,Arithmetic=common?require('./aggregate-arithmetic.js'):root.ChartformAggregateArithmetic;
const fail=m=>{throw Error(m)},own=(v,k)=>Object.hasOwn(v,k);
const fields=(v,keys)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const near=v=>v.normalize('NFKC').toLowerCase();
const safe=(v,max=120)=>typeof v==='string'&&v.length>0&&v.length<=max&&v.trim()===v&&/[^\p{White_Space}\p{M}\u2800]/u.test(v)&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v)&&!/^[=+@-]|[{}]{2}/.test(v);
const catalogs=new WeakMap(),reviews=new WeakMap(),maxBytes=1048576;
// Use the genuine immutable File/Blob bytes, never a caller-replaceable
// file-reader callback or shadowed metadata during confirmation.
const nativeRead=Blob.prototype.arrayBuffer,nativeName=Object.getOwnPropertyDescriptor(File.prototype,'name').get,nativeSize=Object.getOwnPropertyDescriptor(Blob.prototype,'size').get;
function identity(file){
 if(!(file instanceof File)||Object.getPrototypeOf(file)!==File.prototype||['name','size','arrayBuffer'].some(k=>own(file,k))||file.arrayBuffer!==nativeRead)fail('Choose an unmodified local CSV File.');
 const name=nativeName.call(file),size=nativeSize.call(file);
 if(!/^.+\.csv$/i.test(name)||!Number.isSafeInteger(size)||size<1||size>maxBytes||!root.crypto?.subtle)fail('Choose a local CSV file up to 1 MiB.');
 return {name,size};
}
function matchesIdentity(file,catalog){try{const v=identity(file);return v.name===catalog.name&&v.size===catalog.size}catch{return false}}
async function capture(file){
 const {name,size}=identity(file),raw=await nativeRead.call(file);
 if(!(raw instanceof ArrayBuffer)||raw.byteLength!==size||!matchesIdentity(file,{name,size}))fail('CSV file identity changed.');
 const bytes=new Uint8Array(raw).slice(),sha256=[...new Uint8Array(await root.crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
 if(!matchesIdentity(file,{name,size}))fail('CSV file identity changed.');
 return {name,size,bytes,sha256};
}
function parse(capture){
 let text;try{text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(capture.bytes)}catch{fail('Invalid UTF-8 CSV.')}
 const records=Source.parseCSV(text),headers=records[0];
 if(headers.length<3||headers.some(h=>!safe(h))||new Set(headers.map(near)).size!==headers.length)fail('Choose at least three exact, distinct, safe CSV headers.');
 return {headers,rows:records.slice(1),bom:text.startsWith('\ufeff')};
}
function sameFile(f,b){return f.name===b.name&&f.size===b.size&&f.sha256===b.sha256;}
async function inspect(file){
 const c=await capture(file),t=parse(c),catalog=freeze({kind:'longCsvCatalog',name:c.name,size:c.size,sha256:c.sha256,bom:t.bom,headers:t.headers,rowCount:t.rows.length});
 catalogs.set(catalog,{file});return catalog;
}
const mappingFields=['categoryIndex','categoryHeader','seriesIndex','seriesHeader','metricIndex','metricHeader','unit','period','rowGrain','additiveRowsConfirmed','chartType'];
function mapSnapshot(m,headers){
 if(!fields(m,mappingFields)||m.additiveRowsConfirmed!==true||!['bar','horizontal','line'].includes(m.chartType)||![m.unit,m.period,m.rowGrain].every(v=>safe(v,160)))fail('Declare the unit, reporting period and additive row grain; explicitly confirm summing rows.');
 const pairs=[[m.categoryIndex,m.categoryHeader],[m.seriesIndex,m.seriesHeader],[m.metricIndex,m.metricHeader]];
 if(pairs.some(([i,h])=>!Number.isSafeInteger(i)||Object.is(i,-0)||i<0||i>=headers.length||headers[i]!==h)||new Set(pairs.map(p=>p[0])).size!==3)fail('Choose three distinct exact physical category, series and metric columns.');
 return Object.fromEntries(mappingFields.map(k=>[k,m[k]]));
}
function exactly(m,s,headers){try{return JSON.stringify(mapSnapshot(m,headers))===JSON.stringify(s)}catch{return false}}
function exactMetric(raw){
 if(raw==='')return null;
 if(/^-[0.]+(?:[eE][+-]?\d+)?$/.test(raw))fail('Negative zero is held; use an explicit zero.');
 return Revision.parseNumericEdit(raw);
}
function exactChartSum(values){
 const result=Arithmetic.calculateExact(values,'sum');
 if(result.status!=='verified')fail('Cannot verify exact sum: '+result.reason);
 const n=BigInt(result.numerator),d=BigInt(result.denominator);let rest=d,a=0,b=0;
 while(rest%2n===0n){rest/=2n;a++}
 while(rest%5n===0n){rest/=5n;b++}
 if(rest!==1n)fail('Unsupported nondecimal sum.');
 const exponent=Math.max(a,b);
 let coefficient=n*(10n**BigInt(exponent)/d),shift=-exponent;
 while(coefficient!==0n&&coefficient%10n===0n){coefficient/=10n;shift++}
 const value=Revision.parseNumericEdit(String(coefficient)+'e'+shift);
 const witness=Arithmetic.calculateExact([value],'sum');
 if(witness.status!=='verified'||BigInt(witness.numerator)*d!==n*BigInt(witness.denominator))fail('Exact sum does not fit a supported 15-significant-digit chart number; no rounding is inferred.');
 return {value,numerator:result.numerator,denominator:result.denominator};
}
function build(catalog,t,m){
 const categories=new Map(),series=new Map(),categoryAliases=new Map(),seriesAliases=new Map(),cells=new Map(),evidence=[];
 const insert=(label,values,aliases,limit,scope)=>{
  if(!safe(label))fail('Blank, unsafe or untrimmed '+scope+' label.');
  const alias=near(label);if(aliases.has(alias)&&aliases.get(alias)!==label)fail('Case/NFKC-ambiguous '+scope+' label.');
  if(!values.has(label)){if(values.size>=limit)fail('Too many '+scope+' labels; no truncation.');values.set(label,values.size);aliases.set(alias,label)}
  return values.get(label);
 };
 for(const [i,row] of t.rows.entries()){
  if(row.some((v,j)=>j!==m.metricIndex&&/^\s*[=+@-]/.test(v)))fail('Formula-like nonmetric text held.');
  const category=row[m.categoryIndex],seriesLabel=row[m.seriesIndex],rawMetric=row[m.metricIndex];
  const ci=insert(category,categories,categoryAliases,100,'category'),si=insert(seriesLabel,series,seriesAliases,8,'series'),value=exactMetric(rawMetric),key=ci+':'+si;
  if(!cells.has(key))cells.set(key,[]);
  const entry={record:i+2,locator:'Decoded CSV record ordinal, not physical line',category,series:seriesLabel,rawMetric,value,categoryColumn:m.categoryIndex+1,seriesColumn:m.seriesIndex+1,metricColumn:m.metricIndex+1};
  cells.get(key).push(entry);evidence.push(entry);
 }
 if(series.size<2)fail('Choose a series column with 2–8 distinct labels.');
 const labels=[...series.keys()];
 if(labels.some(label=>near(label)===near(m.categoryHeader)))fail('Series labels collide with the output category header.');
 const auditCells=[],rows=[];let numericRows=0,blankRows=0,absentCells=0,blankCells=0;
 for(const [category,ci] of categories){
  const row=[category];
  for(const [label,si] of series){
   const records=cells.get(ci+':'+si)||[],values=records.map(r=>r.value),observed=values.filter(v=>v!==null).length,blanks=values.length-observed;
   let result=null,status='absent';
   if(records.length){if(observed){result=exactChartSum(values);status='observed'}else{status='all-blank';blankCells++}}
   else absentCells++;
   numericRows+=observed;blankRows+=blanks;row.push(result?.value??null);
   auditCells.push({category,series:label,status,records:records.length,numeric:observed,blank:blanks,zero:values.filter(v=>v===0).length,recordOrdinals:records.map(r=>r.record),value:result?.value??null,exactSum:result?{numerator:result.numerator,denominator:result.denominator}:null});
  }
  rows.push(row);
 }
 if(!numericRows||numericRows+blankRows!==t.rows.length)fail('No complete observed numeric cohort.');
 return freeze({kind:'reviewedLongCsvPivot',source:{name:catalog.name,sha256:catalog.sha256,size:catalog.size,bom:catalog.bom,rowCount:t.rows.length},mapping:m,headers:[m.categoryHeader,...labels],rows,evidence,audit:{numericRows,blankRows,absentCells,blankCells,cells:auditCells},canApply:false,precisionBasis:'Exact sums of canonical stored decimal number strings; chart values must represent that sum without rounding and within the supported 15-significant-digit normal range. User declares row grain, period and unit.'});
}
async function preview(file,catalog,mapping){
 const reference=catalogs.get(catalog);
 if(!reference||reference.file!==file||!matchesIdentity(file,catalog))fail('Review the current exact local CSV first.');
 const m=mapSnapshot(mapping,catalog.headers),c=await capture(file);
 if(!sameFile(c,catalog)||!exactly(mapping,m,catalog.headers))fail('CSV bytes or mapping changed. Review again.');
 const t=parse(c),review=build(catalog,t,m);
 reviews.set(review,{file,catalog,mapping,m,used:false});return review;
}
const asyncPrototype=Object.getPrototypeOf(async function(){});
async function confirm(file,catalog,mapping,review,options){
 const entry=reviews.get(review);
 const valid=()=>entry&&!entry.used&&entry.file===file&&entry.catalog===catalog&&entry.mapping===mapping&&matchesIdentity(file,catalog)&&exactly(mapping,entry.m,catalog.headers)&&fields(options,['approved','current'])&&options.approved===true&&typeof options.current==='function'&&Object.getPrototypeOf(options.current)!==asyncPrototype;
 if(!valid())fail('Review the complete current source and explicitly approve again.');
 const current=options.current,c=await capture(file);
 if(!sameFile(c,catalog)||!valid()||options.current!==current)fail('Current source, mapping or approval changed. Review again.');
 // No caller-owned callbacks after this final check. The eventual UI must
 // separately witness target and source-selection controls before one commit.
 let isCurrent=false;try{isCurrent=current()}catch{fail('Current review is unavailable. Review again.')}
 if(isCurrent!==true||!valid()||options.current!==current)fail('Current source, mapping, approval or target changed. Review again.');
 entry.used=true;
 return freeze({kind:'confirmedLongCsvPivotDraft',source:review.source,mapping:review.mapping,headers:review.headers,rows:review.rows,audit:review.audit,precisionBasis:review.precisionBasis});
}
const api=Object.freeze({inspect,preview,confirm});
if(common)module.exports=api;else root.ChartformLongDataPivot=api;
})(globalThis);
