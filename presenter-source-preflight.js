// Explicitly prepare ONE exact local source for the NEXT presenter instance.
// No storage, lookup, provider, chart mapping, mutation or source-truth claim.
(function(root){
'use strict';
const common=typeof module==='object'&&module.exports&&typeof require==='function',W=common?require('./pptx-native-workbook.js'):root.PptxNativeWorkbook,CSV=common?require('./pptx-native-source.js'):root.PptxNativeSource,proxy=common?require('node:util').types.isProxy:()=>false;
const check=(x,m)=>{if(!x)throw Error(m)},own=(v,k)=>Object.hasOwn(v,k),freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v},held=r=>Object.freeze({status:'held',reason:r,canApply:false,canExport:false}),eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),shaText=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v),object=v=>v&&typeof v==='object'&&!proxy(v);
const safe=(s,max=120)=>typeof s==='string'&&s.length>0&&s.length<=max&&s===s.trim()&&/[^\p{White_Space}\p{M}\u2800]/u.test(s)&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(s)&&!/^[-+=@]/.test(s),near=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
const nativeRead=Blob.prototype.arrayBuffer,nativeSize=Object.getOwnPropertyDescriptor(Blob.prototype,'size').get,nativeName=Object.getOwnPropertyDescriptor(File.prototype,'name').get;
function record(v,keys){check(object(v)&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length,'invalid-owner');return Object.fromEntries(keys.map(k=>{const d=Object.getOwnPropertyDescriptor(v,k);check(d?.enumerable&&own(d,'value'),'invalid-owner');return [k,d.value]}))}
function fileMeta(o){const f=o.file;check(object(f)&&Object.getPrototypeOf(f)===File.prototype&&!Reflect.ownKeys(f).some(k=>typeof k==='string')&&f.arrayBuffer===nativeRead,'exact-local-file-required');const name=nativeName.call(f),size=nativeSize.call(f),kind=/\.csv$/i.test(name)?'csv':/\.xlsx$/i.test(name)?'xlsx':null;check(kind===o.kind&&size>0&&size<=(kind==='csv'?1048576:2097152)&&((kind==='csv'&&o.sheet===null)||(kind==='xlsx'&&safe(o.sheet,31))),'unsupported-local-source');return {kind,size}}
function scope(owner){
 const o=record(owner(),['deck','witness','route','selection','file','kind','sheet','origin','expectedSHA256','session']);
 check(object(o.deck)&&typeof o.witness==='string'&&o.witness.length>0&&o.witness.length<=8*1024*1024&&['#studio','#ai'].includes(o.route)&&object(o.selection)&&Object.isFrozen(o.selection)&&(o.session===null||object(o.session)&&Object.isFrozen(o.session)),'invalid-owner');
 check((o.origin==='uploaded'&&shaText(o.expectedSHA256))||(o.origin==='chosen'&&o.expectedSHA256===null),'explicit-source-required');
 fileMeta(o);return o
}
function same(a,b){return ['deck','witness','route','selection','file','kind','sheet','origin','expectedSHA256'].every(k=>a[k]===b[k])}
async function sha(bytes){check(root.crypto?.subtle,'secure-hash-required');return [...new Uint8Array(await root.crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('')}
async function read(o,guard){
 guard();const meta=fileMeta(o),data=new Uint8Array(await nativeRead.call(o.file));guard();check(data.length===meta.size&&eq(fileMeta(o),meta),'changed-source');const rawSHA256=await sha(data);guard();if(o.origin==='uploaded')check(rawSHA256===o.expectedSHA256,'recovered-fingerprint-mismatch');
 let sheet=null,headers,rows;
 if(o.kind==='xlsx'){const native=new File([data],'source.xlsx'),inventory=await W.inspect(native);guard();check(inventory.sourceSHA256===rawSHA256,'changed-source');const choices=inventory.sheets.filter(s=>s.selectable&&s.name===o.sheet);check(choices.length===1,'visible-sheet-required');const selected=choices[0],table=await W.readSelectedGeneral(native,selected);guard();check(eq(table.selection,selected)&&selected.sourceSHA256===rawSHA256,'changed-sheet');sheet={name:selected.name,sheetId:selected.sheetId,relationshipId:selected.relationshipId,part:selected.part};headers=table.headers;rows=table.rows}
 else{const table=CSV.parseCSV(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(data));headers=table[0];rows=table.slice(1)}
 check(Array.isArray(headers)&&headers.length>=3&&headers.length<=32&&headers.every(h=>safe(h))&&new Set(headers.map(near)).size===headers.length&&Array.isArray(rows)&&rows.length>=1&&rows.length<=500&&rows.every(r=>Array.isArray(r)&&r.length===headers.length),'unsupported-source-schema');
 return freeze({status:'source-preflight-review',canApply:false,canExport:false,origin:o.origin,kind:meta.kind,size:meta.size,rawSHA256,sheet,rowCount:rows.length,columns:headers.map((header,i)=>({header,columnOrdinal:i+1})),rowBasis:o.kind==='xlsx'?'Physical General worksheet row, header = 1':'Decoded CSV record ordinal, header = 1',warning:'Local source prepared only. No chart match, units, period, completeness of a particular metric, or independently authenticated source is asserted.'})
}
const known=new Set(['invalid-owner','explicit-source-required','exact-local-file-required','unsupported-local-source','changed-source','recovered-fingerprint-mismatch','visible-sheet-required','changed-sheet','unsupported-source-schema','secure-hash-required','stale-preflight','clear-approval-required','next-presentation-required']);
const refusal=e=>held(known.has(e?.message)?e.message:'unsupported-or-unverified-source');
function create(owner){
 let generation=0,pending=null,armed=null;
 function close(){generation++;pending=null;armed=null}
 function guard(binding,ticket,session){return ()=>{check(ticket===generation,'stale-preflight');const now=scope(owner);check(same(binding,now)&&now.session===session&&ticket===generation,'stale-preflight')}}
 async function review(){close();const ticket=generation;try{const binding=scope(owner);check(binding.session===null,'next-presentation-required');const g=guard(binding,ticket,null),catalog=await read(binding,g);g();pending={binding,catalog,ticket};return catalog}catch(e){return refusal(e)}}
 async function arm(catalog,approval){
  const p=pending;pending=null;armed=null;generation++;const ticket=generation;
  try{check(p&&p.catalog===catalog&&p.ticket===ticket-1,'stale-preflight');const approved=()=>check(record(approval,['prepareNext']).prepareNext===true,'clear-approval-required'),g=guard(p.binding,ticket,null),live=()=>{g();approved();g()};live();const again=await read(p.binding,live);live();check(eq(again,catalog),'changed-source');armed={binding:p.binding,catalog,ticket};return freeze({status:'armed-for-next-presentation',canApply:false,canExport:false,rawSHA256:catalog.rawSHA256,sheet:catalog.sheet})}catch(e){return refusal(e)}
 }
 // Host-only handoff: consume once into the actual next presenter instance.
 // Return the VERY SAME File to its existing private source registry; do not serialize this result.
 async function claim(session){
  const a=armed;armed=null;pending=null;generation++;const ticket=generation;
  try{check(a&&a.ticket===ticket-1&&object(session)&&Object.isFrozen(session),'next-presentation-required');const g=guard(a.binding,ticket,session);g();const again=await read(a.binding,g);g();check(eq(again,a.catalog),'changed-source');return Object.freeze({status:'claimed-local-source',canApply:false,canExport:false,file:a.binding.file,sheet:a.binding.sheet,kind:a.binding.kind,rawSHA256:a.catalog.rawSHA256,session})}catch(e){return refusal(e)}
 }
 return Object.freeze({review,arm,claim,close})
}
const api=Object.freeze({create});if(common)module.exports=api;else root.ChartformPresenterSourcePreflight=api;
})(globalThis);
