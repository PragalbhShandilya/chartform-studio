// Read-only mixed local snapshot coverage; existing strict multi-slot proofs are reused unchanged.
// Each assigned card owns real physical slots; never pad a group or infer a file match.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports,CSV=common?require('./snapshot-coverage.js'):root.ChartformSnapshotCoverage,Calc=common?require('./snapshot-coverage-calculated.js'):root.ChartformCalculatedSnapshotCoverage;
const fail=m=>{throw Error(m)},own=(v,k)=>Object.hasOwn(v,k);
const fields=(v,keys)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
const dense=(v,n)=>Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length===n&&Reflect.ownKeys(v).length===n+1&&Array.from({length:n},(_,i)=>Object.getOwnPropertyDescriptor(v,String(i))).every(d=>d?.enumerable&&own(d,'value'));
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const safe=(v,max)=>typeof v==='string'&&v.length>0&&v.length<=max&&v.trim()===v&&/[^\p{White_Space}\p{M}\u2800]/u.test(v)&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v)&&!/^[=+@-]|[{}]{2}/.test(v);
const asyncPrototype=Object.getPrototypeOf(async function(){}),nativeRead=Blob.prototype.arrayBuffer,nativeName=Object.getOwnPropertyDescriptor(File.prototype,'name').get,nativeSize=Object.getOwnPropertyDescriptor(Blob.prototype,'size').get;
const latest=new WeakMap(),results=new WeakMap();
// Retain exact object identities as well as the ordinary own descriptors and
// primitive data content. Do not freeze, mutate, or return any live project.
function capture(v){
 let count=300000,budget=48*1024*1024;const refs=[],descriptors=[],ancestors=new Set();
 function word(x){budget-=x.length;if(budget<0)fail('Coverage review content exceeds the local limit.');return x.length+':'+x}
 function walk(x,depth){
  if(--count<0||depth>56)fail('Coverage review content exceeds the local limit.');
  if(x===null)return 'n';if(x===undefined)return 'u';if(typeof x==='boolean')return x?'t':'f';if(typeof x==='string')return 's'+word(x);
  if(typeof x==='number'&&Number.isFinite(x)&&!Object.is(x,-0))return 'd'+word(String(x));
  if(x instanceof File){const f=fileIdentity(x);if(!f)fail('Invalid local file.');refs.push(x);descriptors.push([File.prototype]);return 'F'+word(f.name)+word(String(f.size))}
  if(!x||typeof x!=='object'||ancestors.has(x))fail('Coverage review needs ordinary local project data.');
  const array=Array.isArray(x),keys=Reflect.ownKeys(x),proto=Object.getPrototypeOf(x);
  if(array?x.length>1500||!dense(x,x.length):proto!==Object.prototype||keys.some(k=>typeof k!=='string'))fail('Coverage review needs ordinary local project data.');
  refs.push(x);ancestors.add(x);const ordinary=array?keys.filter(k=>k!=='length'):keys;
  const signature=[proto,...ordinary.map(k=>{const d=Object.getOwnPropertyDescriptor(x,k);if(!d?.enumerable||!own(d,'value'))fail('Coverage review needs ordinary explicit fields.');return [k,d.enumerable,d.writable,d.configurable,d.value]})];
  descriptors.push(signature);
  const out=(array?'a':'o')+word(String(ordinary.length))+ordinary.map((k,i)=>word(k)+walk(signature[i+1][4],depth+1)).join('');
  ancestors.delete(x);return out
 }
 const bytes=walk(v,0);return {bytes,refs,descriptors}
}
function unchanged(v,w){
 try{const a=capture(v);return a.bytes===w.bytes&&a.refs.length===w.refs.length&&a.refs.every((x,i)=>x===w.refs[i])&&a.descriptors.every((list,i)=>list.length===w.descriptors[i].length&&list.every((d,j)=>j===0?d===w.descriptors[i][j]:d.every((e,k)=>Object.is(e,w.descriptors[i][j][k]))))}catch{return false}
}


const scales=[1,1000,1000000,1000000000];
function fileIdentity(file){try{
 if(Object.getPrototypeOf(file)!==File.prototype||file.arrayBuffer!==nativeRead||['name','size','arrayBuffer','slice'].some(k=>own(file,k)))return null;
 const name=nativeName.call(file),size=nativeSize.call(file),csv=/^.+\.csv$/i.test(name),xlsx=/^.+\.xlsx$/i.test(name);
 return safe(name,255)&&Number.isSafeInteger(size)&&((csv&&size>0&&size<=1048576)||(xlsx&&size>=22&&size<=2*1024*1024))?{name,size,kind:csv?'csv':'calculated'}:null
}catch{return null}}
function profile(p){
 const a=p.queryAudit,k=[];
 if(a?.longPivot||p.source==='Reviewed local CSV pivot')k.push('grouped');
 if(a?.wideReport||p.source==='Reviewed local wide CSV snapshot')k.push('wide');
 if(a?.calculatedWorksheet||p.source==='Reviewed local calculation snapshot')k.push('calculated');
 return k.length>1?'ambiguous':k[0]||'none'
}
function valid(slides,scope,cards,assignments,current){
 if(!dense(slides,slides.length)||slides.length<2||slides.length>100||slides.some(s=>!fields(s,['name','hidden','project'])||typeof s.name!=='string'||s.name.length>180||typeof s.hidden!=='boolean'||!s.project||Object.getPrototypeOf(s.project)!==Object.prototype||s.hidden!==(s.project.skipPresentation===true))||new Set(slides.map(s=>s.project)).size!==slides.length||!dense(scope,scope.length)||scope.length<2||scope.length>10||new Set(scope).size!==scope.length||scope.some(i=>!Number.isSafeInteger(i)||Object.is(i,-0)||i<0||i>=slides.length||slides[i].hidden)||!dense(cards,cards.length)||cards.length>5||!dense(assignments,scope.length)||typeof current!=='function'||Object.getPrototypeOf(current)===asyncPrototype)fail('Invalid scope or source assignment.');
 for(const card of cards){
  if(!fields(card,['id','kind','file','declaration'])||typeof card.id!=='string'||!/^[a-zA-Z0-9_-]{1,40}$/.test(card.id)||!['csv','calculated'].includes(card.kind)||fileIdentity(card.file)?.kind!==card.kind)fail('Invalid source card.');
  const d=card.declaration;
  if(card.kind==='csv'){
   if(!fields(d,['period','unit','scale','confirmed'])||!safe(d.period,160)||!safe(d.unit,160)||!(d.scale===null||scales.includes(d.scale))||d.confirmed!==true)fail('Confirm intended CSV basis.');
  }else if(!fields(d,['sourceB','sourceC','period','unit','scale','confirmed'])||!safe(d.sourceB,100)||!safe(d.sourceC,100)||d.sourceB===d.sourceC||!/^(?:FY)?[1-9]\d{3}(?:-Q[1-4])?$/.test(d.period)||!['USD','EUR','GBP','INR'].includes(d.unit)||!scales.includes(d.scale)||d.confirmed!==true)fail('Confirm intended calculated basis.');
 }
 if(new Set(cards.map(c=>c.id)).size!==cards.length||new Set(cards.map(c=>c.file)).size!==cards.length||assignments.some(a=>!fields(a,['index','cardId'])||!scope.includes(a.index)||!(a.cardId===null||cards.some(c=>c.id===a.cardId)))||new Set(assignments.map(a=>a.index)).size!==scope.length||cards.some(c=>!assignments.some(a=>a.cardId===c.id)))fail('Use exactly one explicit assignment or Unassigned per selected slot.');
}
const held=()=>freeze({status:'held',canApply:false,reason:'Exact mixed snapshot coverage is unavailable. Reopen the current report and source assignments.'});
function intact(e){try{return latest.get(e.slides)===e&&unchanged(e.input,e.witness)}catch{return false}}
function checked(e){if(!intact(e))return false;let yes=false;try{yes=e.current()}catch{return false}return yes===true&&intact(e)}
function guard(e){if(!checked(e))fail('Current report or source assignments changed.')}
function empty(s,index,cardId,p,status,reason){return {index,slide:index+1,title:safe(s.name,180)?s.name:'Untitled slide',cardId,profile:p,status,reason,bytes:'unknown',name:p==='calculated'?'not-recorded':'unknown',period:'unknown',unit:'unknown',scale:p==='grouped'?'not-recorded':'unknown',audit:'not-reviewed',recomputation:'not-reviewed',recorded:null,coverage:null}}
function adapt(r,p,card){
 const out={...r,cardId:card.id,profile:p};
 if(card.kind==='csv'){
  out.unit=r.recorded?(r.recorded.unit===card.declaration.unit?'match':'different'):'unknown';
  out.scale=p==='grouped'?'not-recorded':r.recorded?(card.declaration.scale===null?'not-declared':r.recorded.scale===card.declaration.scale?'match':'different'):'unknown';
  if(r.status==='verified'&&(out.unit==='different'||['different','not-declared'].includes(out.scale))){out.status='basis-mismatch';out.reason='Original CSV reconstructs exactly; declared unit or scale differs from intended basis or is not declared.'}
 }
 return out
}
async function reviewScope(slides,scope,cards,assignments,current,assignedSlots){
 if(slides&&typeof slides==='object')latest.delete(slides);
 try{
  const input=[slides,scope,cards,assignments],witness=capture(input);valid(slides,scope,cards,assignments,current);
  const e={slides,input,witness,current,children:[]};latest.set(slides,e);guard(e);
  const rows=new Map(),groups=new Map(cards.map(c=>[c.id,[]])),outCards=[];
  for(const index of scope){
   const s=slides[index],p=profile(s.project),id=assignments.find(a=>a.index===index).cardId,card=cards.find(c=>c.id===id);
   if(!card)rows.set(index,empty(s,index,null,p,'unassigned','No source card explicitly assigned.'));
   else if(p==='ambiguous')rows.set(index,empty(s,index,id,p,'unsupported','Multiple retained source profiles are ambiguous.'));
   else if(p==='none')rows.set(index,empty(s,index,id,p,'no-evidence','No eligible retained source profile.'));
   else if((p==='calculated')!==(card.kind==='calculated'))rows.set(index,empty(s,index,id,p,'wrong-profile','Assigned file type differs from retained source profile.'));
   else if(p==='wide'&&card.declaration.scale===null)rows.set(index,empty(s,index,id,p,'basis-required','Wide chart requires an explicitly declared intended scale.'));
   else groups.get(id).push(index)
  }
  for(const card of cards){
   const indices=groups.get(card.id),api=card.kind==='csv'?CSV:Calc,d=card.declaration;
   const intended={period:d.period,unit:d.unit,scale:d.scale,name:card.kind==='calculated'?'not-recorded':'unknown'};
   const cardOut={id:card.id,kind:card.kind,intended,status:'held',eligible:indices.length};
   outCards.push(cardOut);
   const put=(status,reason)=>indices.forEach(i=>rows.set(i,empty(slides[i],i,card.id,profile(slides[i].project),status,reason)));
   if(indices.length<(assignedSlots?1:2)||indices.length>(card.kind==='calculated'?5:10)){cardOut.status='held-scope';put('held-source-scope',assignedSlots?'This source proof needs at least one explicitly assigned eligible physical slot within its supported group limit.':'This source proof needs at least two genuine eligible physical slots within its supported group limit.');continue}
   // Distinct wrapper arrays retain exact same physical positions and graph references.
   // Underlying APIs use a per-array generation; this prevents cards superseding one another.
   const deck=slides.slice();
   let receipt;
   const single=assignedSlots&&indices.length===1,expectedKind=card.kind==='csv'?(single?'localGroupedAssignedSlotCoverage':'localGroupedSnapshotCoverage'):(single?'localCalculatedAssignedSlotCoverage':'localCalculatedSnapshotCoverage');
   try{receipt=await (single?api.reviewAssignedSlot(deck,indices[0],card.file,card.kind==='csv'?d.period:d,()=>checked(e)):api.review(deck,indices,card.file,card.kind==='csv'?d.period:d,()=>checked(e)))}catch{guard(e)}
   guard(e);
   if(!receipt||receipt.status!=='review-only'||receipt.kind!==expectedKind||receipt.canApply!==false||!api.isCurrent(receipt)){put('source-review-held','Exact assigned file could not be reviewed.');continue}
   e.children.push({api,receipt});
   if(receipt.rows.length!==indices.length||receipt.rows.some((r,n)=>r.index!==indices[n]))fail('Unexpected coverage scope.');
   cardOut.status='reviewed';cardOut.intended={...receipt.intended,unit:d.unit,scale:d.scale};
   if(assignedSlots&&card.kind==='csv')cardOut.intended.name='selected-not-shown';
   for(const row of receipt.rows)rows.set(row.index,adapt(row,profile(slides[row.index].project),card));
  }
  guard(e);if(e.children.some(x=>!x.api.isCurrent(x.receipt)))fail('Child evidence retired.');
  const ordered=scope.map(i=>rows.get(i));if(ordered.some(x=>!x))fail('Unexpected missing coverage row.');
  const visible=slides.filter(s=>!s.hidden).length;
  const result=freeze({kind:assignedSlots?'localMixedAssignedSnapshotCoverage':'localMixedSnapshotCoverage',canApply:false,status:'review-only',cards:outCards,scope:{included:ordered.length,excludedVisible:visible-ordered.length,excludedHidden:slides.length-visible},verified:ordered.filter(r=>r.status==='verified').length,rows:ordered,limitation:'Physical slot evidence only, not independent metrics, cross-source comparability, source authenticity, current truth, cache freshness or export authority. Grouped scale is not separately recorded; calculated filename is not recorded. No source values or inputs returned.'});
  results.set(result,e);return result
 }catch{return held()}
}
// Preserve the existing mounted min-two-card workflow until its explicit UI
// migration. New pure mixed review permits one genuine eligible slot per
// explicitly assigned card without changing the overall min-two report scope.
function review(slides,scope,cards,assignments,current){return reviewScope(slides,scope,cards,assignments,current,false)}
function reviewAssignedSources(slides,scope,cards,assignments,current){return reviewScope(slides,scope,cards,assignments,current,true)}
function isCurrent(result){const e=results.get(result);return !!e&&checked(e)&&e.children.every(x=>x.api.isCurrent(x.receipt))&&checked(e)}
const api=Object.freeze({review,reviewAssignedSources,isCurrent});
if(common)module.exports=api;else root.ChartformMixedSnapshotCoverage=api;
})(globalThis);
