// Session-only explicit local Excel worksheet registry. No project, storage,
// rendering, value queries or provider API. Keep registry instance private.
(function(root){
'use strict';
const common=typeof module==='object'&&!!module.exports,W=common?require('./pptx-native-workbook.js'):root.PptxNativeWorkbook,proxy=common?require('node:util').types.isProxy:()=>false;
const reasons=new Set(['closed-session','inactive-session','changed-session','stale-session','explicit-selection-required','explicit-attachment-required','explicit-existing-source-required','stale-attachment','stale-selection','duplicate-workbook-worksheet','registry-capacity','exact-local-file-required','strict-xlsx-required','exact-visible-sheet-required','source-bytes-changed','complete-general-table-required','ambiguous-column-header','unsupported-source-schema','source-proof-changed','exact-metric-header-required','invalid-pair-owner','stale-pair-selection','explicit-source-pair-required','distinct-original-workbooks-required','pair-revision-moved-backward','pair-revision-required']);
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
// Opt-in pair scope is independent of the single active selection. The private
// owner binds exact visible chart and deliberate selector changes.
function pairSignature(v){let count=0,chars=0;const seen=new Set();function walk(x,depth){check(++count<=50000&&depth<=40,'invalid-pair-owner');if(x===null||typeof x==='boolean')return x;if(typeof x==='string'){chars+=x.length;check(chars<=1000000,'invalid-pair-owner');return x}if(typeof x==='number'){check(Number.isFinite(x)&&!Object.is(x,-0),'invalid-pair-owner');return x}check(x&&typeof x==='object'&&!proxy(x)&&!seen.has(x),'invalid-pair-owner');seen.add(x);let result;if(Array.isArray(x)){check(Object.getPrototypeOf(x)===Array.prototype&&Reflect.ownKeys(x).length===x.length+1,'invalid-pair-owner');result=Array.from({length:x.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(x,i);check(d?.enumerable&&Object.hasOwn(d,'value'),'invalid-pair-owner');return walk(d.value,depth+1)})}else{const keys=Reflect.ownKeys(x);check(Object.getPrototypeOf(x)===Object.prototype&&keys.every(k=>typeof k==='string'&&Object.getOwnPropertyDescriptor(x,k)?.enumerable&&Object.hasOwn(Object.getOwnPropertyDescriptor(x,k),'value')),'invalid-pair-owner');result=Object.fromEntries(keys.map(k=>[k,walk(Object.getOwnPropertyDescriptor(x,k).value,depth+1)]))}seen.delete(x);return result}check(v&&typeof v==='object'&&!Array.isArray(v),'invalid-pair-owner');return JSON.stringify(walk(v,0))}
function createRegistry(owner,bindActive,pairConfig){
 check(typeof owner==='function'&&typeof bindActive==='function','private-session-owner-required');const paired=pairConfig!==undefined;check(!paired||plain(pairConfig,['owner','bindPair'])&&typeof pairConfig.owner==='function'&&typeof pairConfig.bindPair==='function','invalid-pair-owner');const pairOwner=paired?pairConfig.owner:null;let pair=null,pairGeneration=0,pairHigh=null;let closed=false,session=null,lastRevision=0,generation=0,attachmentRevision=0,next=0,active=null;const entries=new Map(),max=6,maxBytes=12*1024*1024;
 function close(){closed=true;generation++;attachmentRevision++;active=null;retirePair();pairHigh=null;entries.clear()}
 function scope(){check(!closed,'closed-session');let s;try{s=owner()}catch{close();throw Error('inactive-session')}if(!plain(s,['session','revision','active'])||!literal(s.session,80)||!Number.isSafeInteger(s.revision)||s.revision<1||s.active!==true){close();throw Error('inactive-session')}if(session===null)session=s.session;if(s.session!==session||s.revision<lastRevision){close();throw Error('changed-session')}if(lastRevision&&s.revision!==lastRevision)retire();lastRevision=s.revision;return {...s}}
 function retire(){generation++;attachmentRevision++;active=null;retirePair()}
 function retirePair(){if(paired){pairGeneration++;pair=null}}
 function guard(s,t,grant,fields){return ()=>{const live=scope();check(t===generation&&same(s,live),'stale-session');if(grant)check(plain(grant,fields)&&grant.confirmed===true,'explicit-selection-required')}}
 // The consumer captures this closure privately. There is no raw getter on
 // returned command/catalog API; no copy of worksheet bytes is retained.
 const readActive=()=>{try{scope();if(!active||!entries.has(active.handle))return null;return Object.freeze({session,attachmentRevision,file:active.file,sheet:active.handle.sheet})}catch{return null}};
 function pairScope(s){check(paired,'invalid-pair-owner');const x=pairOwner();check(plain(x,['session','chartRevision','chart','selectionRevision','active'])&&x.session===s.session&&x.active===true&&Number.isSafeInteger(x.chartRevision)&&x.chartRevision>=1&&Number.isSafeInteger(x.selectionRevision)&&x.selectionRevision>=1,'invalid-pair-owner');const signature=pairSignature(x.chart);check(Number.isSafeInteger(x.chart.physicalSlide)&&x.chart.physicalSlide>=1&&x.chart.physicalSlide<=500&&x.chart.visible===true,'invalid-pair-owner');const o={...x,signature};if(pairHigh){check(o.chartRevision>=pairHigh.chartRevision&&o.selectionRevision>=pairHigh.selectionRevision,'pair-revision-moved-backward');if(o.chartRevision===pairHigh.chartRevision)check(o.chart===pairHigh.chart&&o.signature===pairHigh.signature,'pair-revision-required')}pairHigh=o;return o}
 const samePair=(a,b)=>a.session===b.session&&a.chartRevision===b.chartRevision&&a.chart===b.chart&&a.signature===b.signature&&a.selectionRevision===b.selectionRevision;
 const pairMember=(h,e)=>!!e&&entries.get(h)===e&&e.handle===h&&e.file;
 function pairLive(p){const s=scope(),o=pairScope(s);check(pairGeneration===p.token&&generation===p.generation&&same(p.scope,s)&&samePair(p.owner,o)&&pairMember(p.ha,p.ea)&&pairMember(p.hb,p.eb)&&p.ea.file!==p.eb.file&&p.ha.rawSHA256!==p.hb.rawSHA256,'stale-pair-selection');return o}
 const readPair=()=>{try{if(!pair)return null;const p=pair;pairLive(p);return pair===p?p.lease:null}catch{retirePair();return null}};
 async function selectPair(grant){retirePair();const token=pairGeneration;try{const s=scope(),o=pairScope(s),fields=['sourceA','sourceB','confirmed'];check(plain(grant,fields)&&grant.confirmed===true&&grant.sourceA!==grant.sourceB&&entries.has(grant.sourceA)&&entries.has(grant.sourceB),'explicit-source-pair-required');const ha=grant.sourceA,hb=grant.sourceB,ea=entries.get(ha),eb=entries.get(hb);check(ea.file!==eb.file&&ha.rawSHA256!==hb.rawSHA256,'distinct-original-workbooks-required');const draft={scope:s,owner:o,token:pairGeneration,generation,ha,hb,ea,eb},g=()=>{pairLive(draft);check(plain(grant,fields)&&grant.confirmed===true&&grant.sourceA===ha&&grant.sourceB===hb,'stale-pair-selection')};g();for(const [h,e] of [[ha,ea],[hb,eb]]){const proof=await prove(e.file,h.sheet,g);g();const {status,label,canShow,canApply,canExport,...prior}=h;check(equal(proof,prior),'source-proof-changed')}g();const lease=Object.freeze({session,pairRevision:pairGeneration,chartRevision:o.chartRevision,chart:o.chart,sourceA:Object.freeze({file:ea.file,sheet:ha.sheet,attachmentRevision:pairGeneration}),sourceB:Object.freeze({file:eb.file,sheet:hb.sheet,attachmentRevision:pairGeneration})});pair={...draft,lease};return freeze({status:'selected-source-pair',sourceA:ha,sourceB:hb,pairRevision:pairGeneration,canShow:false,canApply:false,canExport:false})}catch(e){if(token===pairGeneration)retirePair();return held(e?.message)}}
 scope();bindActive(readActive);if(paired)pairConfig.bindPair(readPair);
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
 return Object.freeze({attach,select,list,candidates,remove,retire,close,...(paired?{selectPair,retirePair}:{})})
}
const api=Object.freeze({createRegistry});if(common)module.exports=api;else root.ChartformPresenterSourceRegistry=api;
})(globalThis);
