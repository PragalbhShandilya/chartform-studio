// Session-only explicit local Excel worksheet registry. No project, storage,
// rendering, value queries or provider API. Keep registry instance private.
(function(root){
'use strict';
const common=typeof module==='object'&&!!module.exports,W=common?require('./pptx-native-workbook.js'):root.PptxNativeWorkbook,proxy=common?require('node:util').types.isProxy:()=>false;
const reasons=new Set(['closed-session','inactive-session','changed-session','stale-session','explicit-selection-required','explicit-attachment-required','explicit-existing-source-required','stale-attachment','stale-selection','duplicate-workbook-worksheet','registry-capacity','exact-local-file-required','strict-xlsx-required','exact-visible-sheet-required','source-bytes-changed','complete-general-table-required','ambiguous-column-header','unsupported-source-schema','source-proof-changed','exact-metric-header-required']);
const check=(ok,r)=>{if(!ok)throw Error(r)},freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v},held=r=>freeze({status:'held',reason:reasons.has(r)?r:'unverified-source',canShow:false,canApply:false,canExport:false});
const plain=(v,keys)=>!!v&&!proxy(v)&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&Object.hasOwn(d,'value')});
const literal=(v,n=160)=>typeof v==='string'&&v.length>=1&&v.length<=n&&v===v.trim()&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v);
const name=Object.getOwnPropertyDescriptor(File.prototype,'name').get,size=Object.getOwnPropertyDescriptor(Blob.prototype,'size').get,read=Blob.prototype.arrayBuffer;
const same=(a,b)=>a.session===b.session&&a.revision===b.revision;
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function exactFile(f){check(f&&!proxy(f)&&Object.getPrototypeOf(f)===File.prototype&&f.arrayBuffer===read&&!Reflect.ownKeys(f).some(k=>typeof k==='string'),'exact-local-file-required');const n=size.call(f);check(/\.xlsx$/i.test(name.call(f))&&n>=22&&n<=2097152,'strict-xlsx-required');return n}
async function prove(file,sheet,guard){
 guard();const n=exactFile(file);check(literal(sheet,31),'exact-visible-sheet-required');
 const bytes=await read.call(file);guard();check(bytes.byteLength===n,'source-bytes-changed');
 const sha=Array.from(new Uint8Array(await root.crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');guard();
 const local=new File([bytes],'local.xlsx'),inventory=await W.inspect(local);guard();
 const m=inventory.sheets.filter(s=>s.selectable&&s.name===sheet);
 check(m.length===1&&inventory.sourceSHA256===sha,'exact-visible-sheet-required');
 const table=await W.readSelectedGeneral(local,m[0]);guard();
 check(equal(table.selection,m[0])&&table.selection.sourceSHA256===sha&&table.headers.length>=3&&table.headers.length<=32&&table.rows.length>=1&&table.rows.length<=500&&table.rows.every((r,i)=>r.length===table.headers.length&&table.types[i]?.length===r.length),'complete-general-table-required');
 const seen=new Set();const columns=table.headers.map((header,i)=>{check(literal(header)&&!seen.has(header.normalize('NFKC').toLowerCase()),'ambiguous-column-header');seen.add(header.normalize('NFKC').toLowerCase());return {columnOrdinal:i+1,header,numeric:table.types.every(r=>r[i]==='numeric'),text:table.types.every(r=>r[i]==='text')}});
 check(columns.some(c=>c.numeric)&&columns.some(c=>c.text),'unsupported-source-schema');
 return {sheet,rawSHA256:sha,size:n,rowCount:table.rows.length,columns,rowBasis:'Physical General worksheet row, header = 1'};
}
function createRegistry(owner,bindActive){
 check(typeof owner==='function'&&typeof bindActive==='function','private-session-owner-required');let closed=false,session=null,lastRevision=0,generation=0,attachmentRevision=0,next=0,active=null;const entries=new Map(),max=6,maxBytes=12*1024*1024;
 function close(){closed=true;generation++;attachmentRevision++;active=null;entries.clear()}
 function scope(){check(!closed,'closed-session');let s;try{s=owner()}catch{close();throw Error('inactive-session')}if(!plain(s,['session','revision','active'])||!literal(s.session,80)||!Number.isSafeInteger(s.revision)||s.revision<1||s.active!==true){close();throw Error('inactive-session')}if(session===null)session=s.session;if(s.session!==session||s.revision<lastRevision){close();throw Error('changed-session')}if(lastRevision&&s.revision!==lastRevision)retire();lastRevision=s.revision;return {...s}}
 function retire(){generation++;attachmentRevision++;active=null}
 function guard(s,t,grant,fields){return ()=>{const live=scope();check(t===generation&&same(s,live),'stale-session');if(grant)check(plain(grant,fields)&&grant.confirmed===true,'explicit-selection-required')}}
 // The consumer captures this closure privately. There is no raw getter on
 // returned command/catalog API; no copy of worksheet bytes is retained.
 const readActive=()=>{try{scope();if(!active||!entries.has(active.handle))return null;return Object.freeze({session,attachmentRevision,file:active.file,sheet:active.handle.sheet})}catch{return null}};
 scope();bindActive(readActive);
 async function attach(grant){
  retire();try{
   const s=scope(),t=generation,fields=['file','sheet','confirmed'];check(plain(grant,fields)&&grant.confirmed===true,'explicit-attachment-required');
   const {file,sheet}=grant,n=exactFile(file);check(entries.size<max&&[...entries.values()].reduce((sum,e)=>sum+e.handle.size,0)+n<=maxBytes,'registry-capacity');
   const base=guard(s,t,grant,fields),g=()=>{base();check(grant.file===file&&grant.sheet===sheet,'stale-attachment')};
   const proof=await prove(file,sheet,g);g();
   check(![...entries.keys()].some(h=>h.rawSHA256===proof.rawSHA256&&h.sheet===proof.sheet),'duplicate-workbook-worksheet');
   const h=freeze({status:'attached-source',label:'Source '+(++next),...proof,canShow:false,canApply:false,canExport:false});entries.set(h,{handle:h,file});return h
  }catch(e){return held(e?.message)}
 }
 async function select(grant){
  retire();try{
   const s=scope(),t=generation,fields=['source','confirmed'];check(plain(grant,fields)&&grant.confirmed===true&&entries.has(grant.source),'explicit-existing-source-required');const h=grant.source,e=entries.get(h);
   const base=guard(s,t,grant,fields),g=()=>{base();check(grant.source===h&&entries.get(h)===e,'stale-selection')};
   const proof=await prove(e.file,h.sheet,g);g();const {status,label,canShow,canApply,canExport,...prior}=h;check(equal(proof,prior),'source-proof-changed');active=e;
   return freeze({status:'selected-source',source:h,attachmentRevision,canShow:false,canApply:false,canExport:false})
  }catch(e){return held(e?.message)}
 }
 function list(){try{scope();return freeze([...entries.keys()])}catch{return freeze([])}}
 function candidates(header){try{scope();check(literal(header),'exact-metric-header-required');const sources=[...entries.keys()].filter(h=>h.columns.some(c=>c.header===header&&c.numeric));return freeze({status:sources.length===0?'not-found':sources.length===1?'one-candidate':'disambiguation-required',sources,requiresExplicitSelection:true,canShow:false,canApply:false,canExport:false})}catch(e){return held(e?.message)}}
 function remove(grant){retire();try{scope();check(plain(grant,['source','confirmed'])&&grant.confirmed===true&&entries.has(grant.source),'explicit-existing-source-required');entries.delete(grant.source);return freeze({status:'removed-source',canShow:false,canApply:false,canExport:false})}catch(e){return held(e?.message)}}
 return Object.freeze({attach,select,list,candidates,remove,retire,close})
}
const api=Object.freeze({createRegistry});if(common)module.exports=api;else root.ChartformPresenterSourceRegistry=api;
})(globalThis);
