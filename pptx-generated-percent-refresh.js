// Explicit local complete-cohort refresh for Chartform-generated one-slide percent PPTX.
// No general uploaded Office revision authority, no source conversion, no network/storage.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports,I=common?require('./pptx-import.js'):root.PptxImport,W=common?require('./pptx-native-workbook.js'):root.PptxNativeWorkbook,R=common?require('./pptx-revise.js'):root.PptxRevision,P=common?require('./pptx-generated-percent-inspect.js'):root.PptxGeneratedPercentInspect,S=common?require('./pptx-native-source.js'):root.PptxNativeSource;
const MiB=1048576,outerLimit=48*MiB,innerLimit=8*MiB,enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}),fail=m=>{throw Error(m)},own=(v,k)=>Object.hasOwn(v,k),eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),bytesEq=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]),hash=async b=>[...new Uint8Array(await root.crypto.subtle.digest('SHA-256',b))].map(v=>v.toString(16).padStart(2,'0')).join(''),freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const labels=['sheet','key','metric','chartMeasure','sourceMeasure','chartPeriod','sourcePeriod','storage','dimension','confirmFraction'],approved=['ids','confirmComplete','confirmFraction'];
const safe=s=>typeof s==='string'&&s.length>0&&s.length<=120&&s===s.trim()&&!/[\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(s),near=s=>s.normalize('NFKC').toLowerCase();
const verified=new WeakMap();
function ownRecord(v,keys){if(!v||Object.getPrototypeOf(v)!==Object.prototype||Reflect.ownKeys(v).length!==keys.length)fail('Choose exact own explicit review declarations');const out={};for(const k of keys){const d=Object.getOwnPropertyDescriptor(v,k);if(!d?.enumerable||!own(d,'value'))fail('Choose exact own explicit review declarations');out[k]=d.value}return out}
function declaration(v){
 const x=ownRecord(v,labels);if(labels.slice(0,7).some(k=>!safe(x[k]))||x.key===x.metric||x.chartMeasure!==x.sourceMeasure||x.chartPeriod!==x.sourcePeriod||x.storage!=='fraction'||x.dimension!=='ratio'||x.confirmFraction!==true)fail('Declare matching measure and period and explicitly confirm stored percentage fractions');return x;
}
function approvals(v,wanted){
 const x=ownRecord(v,approved);if(x.confirmComplete!==true||x.confirmFraction!==true)fail('Confirm all changes and stored fractions before download');return {ids:S.validateApprovalIds(x.ids,wanted,{requireAll:true}),ref:x.ids};
}
function fileCheck(f,max){if(!(f instanceof File))fail('Choose original local generated PPTX and local XLSX files');const size=Object.getOwnPropertyDescriptor(Blob.prototype,'size').get.call(f);if(size<22||size>max)fail('Choose bounded original local files');}
async function capture(f,bound){fileCheck(f,bound);return new Uint8Array(await Blob.prototype.arrayBuffer.call(f))}
function bounded(bytes,limit){const z=I.archive(bytes,limit),n=[...z.entries.keys()];if(new Set(n.map(x=>x.toLowerCase())).size!==n.length||[...z.entries.values()].reduce((a,v)=>a+v.size,0)>limit)fail('Ambiguous or oversized package');return z}
function exactKeys(a){const m=new Map(),aliases=new Set();for(const [i,k] of a.entries()){if(!safe(k)||aliases.has(near(k)))fail('Duplicate, near-colliding or invalid category');aliases.add(near(k));m.set(k,i)}return m}
function numeric(raw){const v=R.parseNumericEdit(raw);if(v===0&&raw.startsWith('-'))fail('Negative-zero source or target lexical value is unsupported');return v}
async function makeReview(target,source,bind,check){
 const proof=await P.inspect(new File([target],'original.pptx'));check();
 const catalog=await W.inspectPercentFraction(new File([source],'source.xlsx'));check();
 const matching=catalog.sheets.filter(s=>s.name===bind.sheet&&s.selectable);if(matching.length!==1)fail('Choose the exact verified visible percentage worksheet');
 const table=await W.readSelectedPercentFractionEvidence(new File([source],'source.xlsx'),matching[0],bind.metric);check();
 if(!eq(table.headers,[bind.key,bind.metric])||proof.headers[1]!==bind.metric||catalog.sourceSHA256!==table.selection.sourceSHA256)fail('Choose exact two source headers and the existing native series name');
 const before=proof.rows.map(r=>r[0]),sourceKeys=table.rows.map(r=>r[0]),old=exactKeys(before),incoming=exactKeys(sourceKeys);
 if(old.size!==incoming.size||before.some(k=>!incoming.has(k)))fail('Source must match the complete exact target category cohort; no renames, additions or omissions');
 const targetRaw=proof.cacheRaw,rows=before.map((category,index)=>{
  const i=incoming.get(category),e=table.formatEvidence[i],raw=table.rows[i][1],prior=numeric(targetRaw[index]),after=numeric(raw);
  if(after<proof.axis.min||after>proof.axis.max)fail('Source value exceeds the existing explicit native percentage axis bounds');
  return {id:'row-'+index,rowIndex:index,category,before:prior,after,beforeRaw:targetRaw[index],sourceRaw:raw,sourceRecord:e.sourceRecord,sourceColumn:e.sourceColumn,sourceCell:e.cellCoordinate,sourceNumberFormatId:e.numberFormatId,sourceStyleIndex:e.styleIndex,changed:after!==prior,checked:false};
 });
 const [targetSHA256,sourceSHA256]=await Promise.all([hash(target),hash(source)]);check();
 if(targetSHA256!==proof.outputSHA256||sourceSHA256!==catalog.sourceSHA256)fail('Source or target bytes changed during read');
 const changes=rows.filter(r=>r.changed);
 return {review:freeze({kind:'generated-native-percentage-refresh',targetSHA256,sourceSHA256,declaration:bind,target:{headers:proof.headers,format:proof.format,numberFormatId:proof.numberFormatId,axis:proof.axis,geometry:proof.geometry,styleSHA256:proof.styleSHA256},rows,summary:{matched:rows.length,changed:changes.length,unchanged:rows.length-changes.length},warnings:['Stored fractions, not percentage points. Display precision is unchanged; source and target formats may differ.','Measure and period are user declarations, not independently verified. Original title and all other content stay unchanged.']}),proof};
}
async function preview(targetFile,sourceFile,mapping){
 fileCheck(targetFile,25*MiB);fileCheck(sourceFile,2*MiB);
 const bind=declaration(mapping),check=()=>{if(!eq(bind,declaration(mapping)))fail('Review declarations changed; preview again')};
 const target=await capture(targetFile,25*MiB);check();const source=await capture(sourceFile,2*MiB);check();
 const {review}=await makeReview(target,source,bind,check);check();
 verified.set(review,{targetFile,sourceFile,mapping,bind,used:false});return review;
}
// Exact lexical patch, only the one inspected numeric cache and direct B cells.
// No XML serialization or markup rewrite: require every physical own leaf and
// original exact lexical value exactly once, preserve all unchanged raw text.
function patchChart(xml,proof,next){
 const blocks=[...xml.matchAll(/<c:numCache>[\s\S]*?<\/c:numCache>/g)];if(blocks.length!==1)fail('Unsupported generated numeric cache lexical envelope');
 const block=blocks[0],seen=[];const out=block[0].replace(/(<c:pt idx="(0|[1-9][0-9]*)"><c:v>)([^<]+)(<\/c:v><\/c:pt>)/g,(_,l,i,raw,r)=>{const n=Number(i);if(n!==seen.length||raw!==proof.cacheRaw[n])fail('Generated cache lexical witness differs');seen.push(n);return l+next[n]+r});
 if(seen.length!==next.length)fail('Incomplete generated numeric cache leaf witness');return xml.slice(0,block.index)+out+xml.slice(block.index+block[0].length);
}
function patchSheet(xml,proof,next){
 const seen=[];const out=xml.replace(/(<c r="B([1-9][0-9]*)" s="1"><v>)([^<]+)(<\/v><\/c>)/g,(_,l,i,raw,r)=>{const n=Number(i)-2;if(n!==seen.length||raw!==proof.embeddedRaw[n])fail('Generated worksheet lexical witness differs');seen.push(n);return l+next[n]+r});
 if(seen.length!==next.length)fail('Incomplete generated worksheet leaf witness');return out;
}
async function rewrite(bytes,changes,Zip,check){
 const z=await Zip.loadAsync(bytes);check();for(const [name,value] of changes){if(!z.file(name))fail('Verified generated part disappeared');z.file(name,value,{createFolders:false})}
 const data=await z.generateAsync({type:'uint8array',compression:'DEFLATE'});check();return data;
}
async function verifyArchive(original,output,changes,limit,check){
 const a=bounded(original,limit),b=bounded(output,limit),names=[...a.entries.keys()].sort();
 if(!eq(names,[...b.entries.keys()].sort())||[...changes.keys()].some(k=>!a.entries.has(k)))fail('Generated output package inventory changed');
 let unchanged=0;
 for(const n of names){
  if(n.endsWith('/')){if(a.entries.get(n).size!==0||b.entries.get(n).size!==0||changes.has(n))fail('Unexpected generated directory payload');unchanged++;continue}
  const old=await a.part(n,limit);check();const next=await b.part(n,limit);check();
  if(changes.has(n)){if(bytesEq(old,next)||!bytesEq(next,changes.get(n)))fail('Generated changed part failed exact read-back')}
  else {if(!bytesEq(old,next))fail('Unrelated generated package part changed');unchanged++}
 }
 return unchanged;
}
async function apply(targetFile,sourceFile,mapping,review,approval,Zip=root.JSZip){
 const issued=verified.get(review);if(!issued||issued.used||issued.targetFile!==targetFile||issued.sourceFile!==sourceFile||issued.mapping!==mapping)fail('Require the exact fresh issued review and original file selections');
 const wanted=review.rows.filter(r=>r.changed).map(r=>r.id);if(!wanted.length)fail('All stored values already match; no output is needed');
 const bind=declaration(mapping),a=approvals(approval,wanted);
 const check=()=>{const current=approvals(approval,wanted);if(!eq(bind,issued.bind)||!eq(bind,declaration(mapping))||!eq(current.ids,a.ids)||current.ref!==a.ref)fail('Approval or declarations changed; preview again')};
 check();if(!Zip||typeof Zip.loadAsync!=='function')fail('Local JSZip library required');issued.used=true;
 const target=await capture(targetFile,25*MiB);check();const source=await capture(sourceFile,2*MiB);check();
 const current=await makeReview(target,source,bind,check);check();if(!eq(current.review,review))fail('Source, target or full reviewed evidence changed');
 const proof=current.proof,next=review.rows.map(r=>r.changed?r.sourceRaw:r.beforeRaw),outer=bounded(target,outerLimit),names=[...outer.entries.keys()],cp=names.find(n=>/^ppt\/charts\/chart[1-9][0-9]*\.xml$/.test(n)),id=cp?.match(/chart([1-9][0-9]*)\.xml$/)?.[1],bp='ppt/embeddings/Microsoft_Excel_Worksheet'+id+'.xlsx',sh='xl/worksheets/sheet1.xml';
 if(!id||!outer.entries.has(bp))fail('No verified generated chart/workbook identity');
 const chart=await outer.part(cp,outerLimit);check();const book=await outer.part(bp,innerLimit);check();
 const sheet=await bounded(book,innerLimit).part(sh,innerLimit);check();
 const newChart=enc.encode(patchChart(dec.decode(chart),proof,next)),newSheet=enc.encode(patchSheet(dec.decode(sheet),proof,next)),innerChanges=new Map([[sh,newSheet]]);
 const newBook=await rewrite(book,innerChanges,Zip,check);check();
 const innerUnchanged=await verifyArchive(book,newBook,innerChanges,innerLimit,check);check();
 const outerChanges=new Map([[cp,newChart],[bp,newBook]]),result=await rewrite(target,outerChanges,Zip,check);check();
 const outerUnchanged=await verifyArchive(target,result,outerChanges,outerLimit,check);check();
 const file=new File([result],'chartform-reviewed-percentage.pptx',{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}),output=await P.inspect(file);check();
 if(!eq(output.rows,review.rows.map(r=>[r.category,r.after]))||!eq(output.cacheRaw,next)||!eq(output.embeddedRaw,next)||!eq(output.axis,proof.axis)||!eq(output.geometry,proof.geometry)||!eq(output.headers,proof.headers)||output.format!==proof.format||output.styleSHA256!==proof.styleSHA256||output.numberFormatId!==proof.numberFormatId)fail('Generated native result failed complete independent read-back');
 // Local File/Blob bytes are immutable, but exact original input hashes are
 // rechecked before returning. No external callbacks or unverified output.
 const rawTarget=await capture(targetFile,25*MiB);check();const rawSource=await capture(sourceFile,2*MiB);check();
 if(!bytesEq(target,rawTarget)||!bytesEq(source,rawSource))fail('Original file bytes changed');
 check();return Object.freeze({file,proof:output,manifest:freeze({targetSHA256:review.targetSHA256,sourceSHA256:review.sourceSHA256,outputSHA256:output.outputSHA256,changed:review.summary.changed,outerChanged:[cp,bp],innerChanged:[sh],outerUnchanged,innerUnchanged})});
}
const api=Object.freeze({preview,apply});if(common)module.exports=api;else root.PptxGeneratedPercentRefresh=api;
})(globalThis);
