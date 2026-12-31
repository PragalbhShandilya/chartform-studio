// Local-only read-only meeting transcript ledger. Lexical hints only, then
// independent existing native triplet planner verifies the reviewed excerpt.
(function(root){
'use strict';
const common=typeof module==='object'&&!!module.exports,Plan=common?require('./pptx-meeting-refresh-plan.js'):root.PptxMeetingRefreshPlan,proxy=common?require('node:util').types.isProxy:()=>false;
const check=(v,r)=>{if(!v)throw Error(r)},own=(v,k)=>Object.hasOwn(v,k),eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x)}return x};
const fields=(v,keys)=>v&&typeof v==='object'&&!proxy(v)&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
const dense=v=>Array.isArray(v)&&!proxy(v)&&Object.getPrototypeOf(v)===Array.prototype&&Reflect.ownKeys(v).length===v.length+1&&Array.from({length:v.length},(_,i)=>Object.getOwnPropertyDescriptor(v,String(i))).every(d=>d?.enumerable&&own(d,'value'));
const held=r=>freeze({status:'held',canApply:false,canExport:false,canCopy:false,aiVerified:false,reason:typeof r==='string'&&/^[a-z][a-z0-9-]{0,80}$/.test(r)?r:'ledger-unverified'});
const noAuthority=()=>({canApply:false,canExport:false,canCopy:false,aiVerified:false});
const readNative=Blob.prototype.arrayBuffer,sizeNative=Object.getOwnPropertyDescriptor(Blob.prototype,'size').get,nameNative=Object.getOwnPropertyDescriptor(File.prototype,'name').get;
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
async function hash(bytes){return [...new Uint8Array(await root.crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('')}
function fileMeta(file,pattern,max){check(file&&!proxy(file)&&Object.getPrototypeOf(file)===File.prototype&&!Reflect.ownKeys(file).some(k=>typeof k==='string')&&file.arrayBuffer===readNative,'exact-local-file-required');const size=sizeNative.call(file);check(Number.isSafeInteger(size)&&size>0&&size<=max&&pattern.test(nameNative.call(file)),'bounded-local-file-required');return size}
const scopeKeys=['project','revision','titleSlide','chartSlide','bodySlide','sheet','metric','key','chartUnit','sourceUnit','oldPeriod','chartPeriod','sourcePeriod','confirmed'];
function capture(owner){const o=owner();check(fields(o,['session','revision','notes','deck','workbook','scope'])&&typeof o.session==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(o.session)&&Number.isSafeInteger(o.revision)&&o.revision>0&&typeof o.scope==='string'&&o.scope.length<=4096,'exact-ledger-owner-required');
 const s=JSON.parse(o.scope),slots=[s?.titleSlide,s?.chartSlide,s?.bodySlide];check(fields(s,scopeKeys)&&JSON.stringify(s)===o.scope&&typeof s.project==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(s.project)&&s.revision===o.revision&&new Set(slots).size===3&&slots.every(n=>Number.isInteger(n)&&n>=1&&n<=30)&&s.confirmed===true,'exact-reviewed-target-scope-required');
 check(typeof s.chartUnit==='string'&&s.chartUnit===s.sourceUnit&&/^(?:USD|EUR|GBP|INR) (?:units|thousands|millions|billions)$/.test(s.chartUnit)&&s.chartPeriod===s.sourcePeriod&&[s.oldPeriod,s.chartPeriod].every(p=>typeof p==='string'&&/^FY[1-9]\d{3}$/.test(p))&&Number(s.chartPeriod.slice(2))>Number(s.oldPeriod.slice(2))&&typeof s.sheet==='string'&&/^[A-Za-z][A-Za-z0-9 _-]{0,30}$/.test(s.sheet)&&s.sheet.trim()===s.sheet&&['Month','Region','Product','Category'].includes(s.key)&&['Revenue','Cost','Sales','Profit','Expenses','Net income','Operating income','Gross profit'].includes(s.metric),'exact-reviewed-target-scope-required');
 fileMeta(o.notes,/\.(?:txt|md)$/i,65536);fileMeta(o.deck,/\.pptx$/i,8388608);fileMeta(o.workbook,/\.xlsx$/i,2097152);return {...o,s}}
const same=(a,b)=>['session','revision','notes','deck','workbook','scope'].every(k=>a[k]===b[k]);
const safe=t=>typeof t==='string'&&t.length<=400&&t===t.trim()&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(t);
// Exact existing native triplet wording only. A lexical candidate is not
// independently valid until the unchanged planner verifies the full excerpt.
function classify(raw,s){const prefix=/^(?:[-*•] )?Slide ([1-9]\d?):(?: |$)/u.exec(raw),slide=prefix?Number(prefix[1]):null,kind=slide===s.titleSlide?'title':slide===s.chartSlide?'chart':slide===s.bodySlide?'body':null;
 const h={slideNumber:slide,target:kind,status:'held',reason:'unresolved-line'};
 if(/^\p{White_Space}*$/u.test(raw))return {...h,status:'blank',reason:null};
 if(!kind||!safe(raw))return h;
 const m=/^(?:[-*•] )?Slide ([1-9]\d?): (.{1,360})$/u.exec(raw);if(!m)return h;const cmd=m[2];
 let ok=false;
 if(kind==='chart')ok=cmd==='Refresh "'+s.metric+'" from sheet "'+s.sheet+'" by "'+s.key+'" in '+s.sourceUnit+' for '+s.sourcePeriod+'.';
 if(kind==='title'){const a=/^Change title from "([^"]{1,150})" to "([^"]{1,150})"\.$/u.exec(cmd);ok=!!a&&a[1].startsWith(s.oldPeriod+' ')&&/^[\p{L}][\p{L}\p{M} &-]*$/u.test(a[1].slice(s.oldPeriod.length+1))&&a[2]===s.chartPeriod+a[1].slice(s.oldPeriod.length)}
 if(kind==='body'){const a=/^Update the "([\p{L}\p{N}][\p{L}\p{M}\p{N} &-]{0,79})" callout using slide ([1-9]\d?) \((FY\d{4}) to (FY\d{4})\)\.$/u.exec(cmd);ok=!!a&&a[1]===a[1].trim()&&Number(a[2])===s.chartSlide&&a[3]===s.oldPeriod&&a[4]===s.chartPeriod}
 return ok?{slideNumber:slide,target:kind,status:'candidate-literal',reason:null}:h;
}
async function rawFile(f,pattern,max,guard){guard();const size=fileMeta(f,pattern,max),bytes=new Uint8Array(await readNative.call(f));guard();check(bytes.length===size,'stale-ledger-file');const sha=await hash(bytes);guard();return {bytes,size,sha}}
async function bind(o,guard){const notes=await rawFile(o.notes,/\.(?:txt|md)$/i,65536,guard),deck=await rawFile(o.deck,/\.pptx$/i,8388608,guard),workbook=await rawFile(o.workbook,/\.xlsx$/i,2097152,guard);return {notes,deckSHA:deck.sha,workbookSHA:workbook.sha}}
function physical(bytes,s){const bom=bytes.length>=3&&bytes[0]===239&&bytes[1]===187&&bytes[2]===191?3:0,lines=[];let start=bom,idx=1;
 for(let i=bom;i<=bytes.length;i++){if(i!==bytes.length&&bytes[i]!==10)continue;if(i===bytes.length&&i===start&&lines.length)break;
  const cr=i<bytes.length&&i>start&&bytes[i-1]===13,end=cr?i-1:i,next=i<bytes.length?i+1:i,raw=decoder.decode(bytes.slice(start,end));check(raw.length<=2000&&!raw.includes('\r')&&idx<=100,'bounded-physical-lines-required');
  lines.push({line:idx++,byteStart:start,byteEnd:end,nextByteStart:next,lineEnding:i===bytes.length?'none':cr?'CRLF':'LF',raw,...classify(raw,s)});start=next
 }
 check(lines.length>0&&lines.some(x=>x.status!=='blank'),'nonblank-ledger-required');
 const counts={};for(const l of lines)if(l.target)counts[l.target]=(counts[l.target]||0)+1;
 return {bomBytes:bom,lines:lines.map(l=>({...l,conflict:!!l.target&&counts[l.target]>1}))};
}
function decisionData(ledger,choices,s){check(dense(choices),'explicit-every-line-disposition-required');const nonblank=ledger.lines.filter(x=>x.status!=='blank');check(choices.length===nonblank.length,'explicit-every-line-disposition-required');const entries=[],selected=[],targets=new Set();
 for(let i=0;i<nonblank.length;i++){const l=nonblank[i],c=choices[i];check(fields(c,['line','action','authored','confirmed'])&&c.line===l.line&&c.confirmed===true&&['include','ignore','rewrite'].includes(c.action),'explicit-every-line-disposition-required');
  if(c.action==='ignore'){check(c.authored===null,'explicit-ignore-required');entries.push({...c});continue}
  const authored=c.action==='rewrite';check(authored?typeof c.authored==='string'&&safe(c.authored)&&!c.authored.includes('\n'):c.authored===null&&l.status==='candidate-literal'&&!l.conflict,'explicit-final-instruction-required');
  const literal=authored?c.authored:l.raw,tag=classify(literal,s);check(tag.status==='candidate-literal'&&(!l.target||tag.target===l.target)&&!targets.has(tag.target),'exact-distinct-final-instructions-required');targets.add(tag.target);
  selected.push({line:l.line,byteStart:l.byteStart,byteEnd:l.byteEnd,origin:authored?'user-authored':'verbatim',target:tag.target,literal});entries.push({...c});
 }
 check(targets.size===3&&['title','chart','body'].every(x=>targets.has(x)),'complete-three-instruction-excerpt-required');
 // If multiple explicit lines target one role, a verbatim winner is never
 // accepted. Even a final authored line must clearly cite that target's line.
 for(const l of nonblank.filter(x=>x.conflict))check(selected.some(v=>v.target===l.target&&v.origin==='user-authored'&&nonblank.some(n=>n.line===v.line&&n.target===l.target)),'explicit-conflict-resolution-required');
 return {entries,selected,excerpt:selected.map(x=>x.literal).join('\n')};
}
function createSession(owner){check(typeof owner==='function'&&Plan?.createReviewer,'existing-native-planner-required');let generation=0,high=null,receipt=null,result=null;
 function live(o,token){check(generation===token,'stale-ledger');const n=capture(owner);check(same(o,n)&&generation===token,'stale-ledger');return n}
 function monotonic(o){if(high&&high.session===o.session){check(o.revision>=high.revision,'ledger-revision-required');if(o.revision===high.revision)check(same(o,high),'ledger-revision-required')}high=o}
 function retire(){generation++;receipt=result=null}
 function failure(token,e){if(token===generation)retire();return held(e?.message)}
 async function preview(){retire();const token=generation;try{const o=capture(owner);monotonic(o);const g=()=>live(o,token),b=await bind(o,g),p=physical(b.notes.bytes,o.s);g();const draft=freeze({status:'review-required-ledger',...noAuthority(),source:{rawSHA256:b.notes.sha,size:b.notes.size,bomBytes:p.bomBytes},nativeScope:{originalSHA256:b.deckSHA,workbookSHA256:b.workbookSHA,titleSlide:o.s.titleSlide,chartSlide:o.s.chartSlide,bodySlide:o.s.bodySlide},lines:p.lines,limitations:['Lexical candidates only; no instruction or number inferred.','Every nonblank line requires a deliberate disposition for this copy.','A revised excerpt is user-authored evidence, not authority to change a deck.']});receipt={o,binding:draft.nativeScope,draft};return draft}catch(e){return failure(token,e)}}
 async function review(draft,choices,approval){const saved=receipt;retire();const token=generation;try{check(saved&&saved.draft===draft&&fields(approval,['confirmAllDispositions','confirmAuthoredExcerpt'])&&approval.confirmAllDispositions===true&&approval.confirmAuthoredExcerpt===true,'fresh-ledger-review-required');const d=decisionData(draft,choices,saved.o.s),sig=JSON.stringify(d);const g=()=>{live(saved.o,token);check(fields(approval,['confirmAllDispositions','confirmAuthoredExcerpt'])&&approval.confirmAllDispositions===true&&approval.confirmAuthoredExcerpt===true&&JSON.stringify(decisionData(draft,choices,saved.o.s))===sig,'ledger-approval-withdrawn')};
  const b=await bind(saved.o,g);check(b.notes.sha===draft.source.rawSHA256&&b.notes.size===draft.source.size&&b.deckSHA===draft.nativeScope.originalSHA256&&b.workbookSHA===draft.nativeScope.workbookSHA256&&eq(physical(b.notes.bytes,saved.o.s).lines,draft.lines),'fresh-ledger-proof-differs');
  const excerptBytes=encoder.encode(d.excerpt),excerptSHA=await hash(excerptBytes);g();const excerptFile=new File([excerptBytes],'reviewed-excerpt.txt',{type:'text/plain'}),nativeOwner=()=>{g();return {deck:saved.o.deck,workbook:saved.o.workbook,notes:excerptFile,scope:saved.o.scope}},planner=Plan.createReviewer(nativeOwner);
  let native;try{native=await planner.preview();g();check(native.status==='review-required'&&native.hashes.deck===b.deckSHA&&native.hashes.workbook===b.workbookSHA&&native.hashes.notes===excerptSHA,'existing-native-planner-held')}finally{planner.cancel()}
  const latest=await bind(saved.o,g);g();check(latest.notes.sha===b.notes.sha&&latest.deckSHA===b.deckSHA&&latest.workbookSHA===b.workbookSHA,'fresh-ledger-proof-differs');
  const plan=freeze({status:'reviewed-instruction-excerpt',...noAuthority(),source:draft.source,nativeScope:draft.nativeScope,dispositions:d.entries,selected:d.selected,excerpt:d.excerpt,excerptSHA256:excerptSHA,limitations:['Explicit user-reviewed excerpt, not interpretation of the complete conversation.','Existing local triplet planner verified the excerpt against the selected inputs; no native review receipt, output or copy authority.','The native revision route must freshly reopen original, workbook and excerpt then obtain independent approval.']});result={o:saved.o,token,plan};return plan
 }catch(e){return failure(token,e)}}
 function isCurrent(plan){try{check(result?.plan===plan,'stale-ledger');live(result.o,result.token);return true}catch{if(result?.plan===plan)retire();return false}}
 return freeze({preview,review,isCurrent,retire,cancel:retire,close:retire});
}
const api=Object.freeze({createSession});if(common)module.exports=api;else root.ChartformMeetingActionLedger=api;
})(globalThis);
