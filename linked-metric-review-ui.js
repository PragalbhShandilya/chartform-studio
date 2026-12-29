// Read-only matched-cohort financial review. The Studio owner provides its
// authoritative current chart; this module does not accept imported receipts.
(function(root){
'use strict';
const currencies=['USD','EUR','GBP','INR'],scales=[1,1000,1000000,1000000000];
const validPeriod=v=>typeof v==='string'&&/^(?:FY)?[1-9]\d{3}(?:-Q[1-4])?$/.test(v);
const validName=v=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=100;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fail=()=>{throw Error('Choose both amounts, matching monetary declarations and a ratio type. Confirm the source basis.')};
const modes=Object.freeze({'sum-1':[1],'sum-2':[2],'diff-1':[1,2],'diff-2':[2,1]});
function planEnvelope(scope,plan,owner,requestId,revision,kind){
 // scope is a newly constructed authoritative snapshot from Studio, not an
 // uploaded object. All sent arrays/records are constructed here explicitly.
 const h=scope.headers;
 if(h.length!==3||!currencies.includes(plan.unit)||!scales.includes(plan.scale)||!validPeriod(plan.period)||
  ![plan.leftName,plan.rightName,plan.resultName].every(validName)||!['ratio','percent'].includes(plan.resultOp)||
  !Object.hasOwn(modes,plan.leftMode)||!Object.hasOwn(modes,plan.rightMode)||plan.confirmed!==true)fail();
 const colIndices=[...modes[plan.leftMode],...modes[plan.rightMode]];
 if(new Set(colIndices).size!==2)throw Error('Reference both distinct source columns.');
 const schema=()=>({scope:'shared',tableId:owner.tableId,revision,complete:true,rowCount:scope.rows.length,
  headers:[h[0],h[1],h[2]],fields:[1,2].map(i=>({column:h[i],unit:plan.unit,scale:plan.scale,period:plan.period}))});
 const leaves=[['m:left',plan.leftName,plan.leftMode],['m:right',plan.rightName,plan.rightMode]].map(([id,name,mode])=>({
  id,name,op:'sum',terms:modes[mode].map((index,i)=>({index,column:h[index],sign:i?-1:1}))
 }));
 return {version:1,kind,owner:{projectId:owner.projectId,slideId:owner.slideId,tableId:owner.tableId,planId:owner.planId},
  requestId,revision,source:{schema:schema(),rows:scope.rows.map(r=>[r[0],r[1],r[2]])},
  request:{schema:schema(),target:'m:result',definitions:[...leaves,{id:'m:result',name:plan.resultName,op:plan.resultOp,left:'m:left',right:'m:right'}]}};
}
function receiptMatches(receipt,envelope,expected){
 return receipt&&receipt.status===expected&&receipt.canApply===false&&receipt.requestId===envelope.requestId&&
  receipt.revision===envelope.revision&&same(receipt.owner,envelope.owner)&&Object.keys(receipt).length===(expected==='bound'?5:6);
}
function auditMatches(a,envelope){
 const {source,request}=envelope;
 if(!a||a.status!=='verified'||a.canApply!==false||a.target!==request.target||!same(a.schema,source.schema)||
  !Array.isArray(a.chain)||a.chain.length!==3||!Array.isArray(a.evidence)||a.evidence.length!==source.rows.length||
  a.total!==source.rows.length||!Number.isSafeInteger(a.used)||a.used<1||a.used>a.total)return false;
 for(let i=0;i<a.chain.length;i++){
  const c=a.chain[i],def=request.definitions[i],relative=i===2;
  if(!c||!same(Object.fromEntries(Object.keys(def).map(k=>[k,c[k]])),def)||c.unit!==(relative?def.op:source.schema.fields[0].unit)||
   c.scale!==(relative?1:source.schema.fields[0].scale)||c.period!==source.schema.fields[0].period||typeof c.formula!=='string'||
   typeof c.display!=='string'||!/^[-+]?\d+(?:\.\d+)?(?:e[-+]?\d+)?$/.test(c.display)||
   typeof c.numerator!=='string'||!/^[-]?\d+$/.test(c.numerator)||typeof c.denominator!=='string'||!/^\d+$/.test(c.denominator)||c.denominator==='0'||
   typeof c.displayApproximate!=='boolean')return false;
 }
 let used=0;
 for(let i=0;i<a.evidence.length;i++){
  const e=a.evidence[i],r=source.rows[i],eligible=r[1]!==null&&r[2]!==null;
  if(!e||e.index!==i||e.label!==r[0]||e.eligible!==eligible||!same(e.cells,[1,2].map(index=>({index,column:source.schema.headers[index],value:r[index]}))))return false;
  if(eligible)used++;
 }
 return a.used===used&&typeof a.precisionBasis==='string';
}
function parseReceipt(raw){
 if(typeof raw!=='string'||!raw.length||raw.length>4*1024*1024||new TextEncoder().encode(raw).byteLength>4*1024*1024)throw Error('Invalid review reply');
 const receipt=JSON.parse(raw);
 if(JSON.stringify(receipt)!==raw||!receipt||typeof receipt!=='object'||Array.isArray(receipt))throw Error('Invalid review reply');
 return receipt;
}
const reasonText=Object.freeze({'currency-label':'An explicit currency label conflicts with the declaration.','scale-label':'An explicit scale label conflicts with the declaration.','period-label':'An explicit period label conflicts with the declaration.','exchange-rate-label':'Exchange rates are not monetary amounts.','relative-amount-label':'A relative metric cannot be treated as a monetary amount.','dimension-mismatch':'All source amounts must use one currency, scale and period.','no-complete-rows':'No row has both required values.','zero-denominator':'The matched denominator is zero.','ambiguous-name':'Give each metric a distinct name, different from the source column names.','ambiguous-header':'Source columns have ambiguous headers.','invalid-label':'A metric or source label is invalid.','result-out-of-range':'The exact result is outside the supported numeric range.','invalid-cell':'A source cell is outside the supported numeric range.'});
function displayMetricAmount(node){
 if(node.unit==='percent')return node.display+'%';
 if(node.unit==='ratio')return node.display;
 const scale={1000:'1,000',1000000:'1,000,000',1000000000:'1,000,000,000'}[node.scale];
 return node.display+' '+node.unit+(scale?' × '+scale+' (stored units)':'');
}
function mount({capture,isCurrent,notice,workerUrl}){
 const $=id=>document.getElementById(id),dialog=$('linkedMetricDialog'),form=$('linkedMetricForm'),review=$('linkedMetricResult'),status=$('linkedMetricStatus'),calculate=$('linkedMetricCalculate'),ack=$('linkedMetricConfirm');
 const fields=['linkedMetricCurrency','linkedMetricScale','linkedMetricPeriod','linkedMetricLeftName','linkedMetricLeftMode','linkedMetricRightName','linkedMetricRightMode','linkedMetricResultName','linkedMetricResultOp'];
 let serial=0,session=null,pending=null;
 const next=()=>{if(serial>=Number.MAX_SAFE_INTEGER)throw Error('Restart the workspace before reviewing again.');return ++serial};
 const token=()=>Array.from(root.crypto.getRandomValues(new Uint32Array(4)),v=>v.toString(16).padStart(8,'0')).join('');
 function clearView(){review.hidden=true;$('linkedMetricChain').replaceChildren();$('linkedMetricRows').replaceChildren();$('linkedMetricHeadings').replaceChildren();$('linkedMetricSummary').textContent='';$('linkedMetricBasis').textContent='';}
 function stop(){
  if(pending){const v=pending;pending=null;clearTimeout(v.timer);v.worker.onmessage=v.worker.onmessageerror=v.worker.onerror=null;v.worker.terminate()}
 }
 function readPlan(){return {unit:$(fields[0]).value,scale:Number($(fields[1]).value),period:$(fields[2]).value,leftName:$(fields[3]).value,leftMode:$(fields[4]).value,rightName:$(fields[5]).value,rightMode:$(fields[6]).value,resultName:$(fields[7]).value,resultOp:$(fields[8]).value,confirmed:ack.checked}}
 function build(scope,kind,job){return planEnvelope(scope.table,readPlan(),session.owner,job.requestId,job.revision,kind)}
 function ready(){
  if(!session||!dialog.open||pending||!isCurrent(session.scope))return false;
  try{build(session.scope,'bind',{requestId:'request:check',revision:serial||1});return true}catch{return false}
 }
 function updateButton(){calculate.disabled=!ready()}
 function invalidatePlan(changedField){
  stop();next();clearView();
  if(changedField)ack.checked=false;
  status.textContent='';updateButton();
 }
 function dismiss(){
  stop();next();clearView();ack.checked=false;session=null;calculate.disabled=true;status.textContent='';
  if(dialog.open)dialog.close();
 }
 function changedScope(){if(!session)return;dismiss();notice('Current chart changed; reopen Linked metric review to calculate again.')}
 const el=(tag,value)=>{const node=document.createElement(tag);node.textContent=String(value);return node};
 function chooseModes(h,id){
  const select=$(id);select.replaceChildren();
  for(const [v,label] of [['','Choose amount'],['sum-1','SUM '+h[1]],['sum-2','SUM '+h[2]],['diff-1','SUM ('+h[1]+' − '+h[2]+')'],['diff-2','SUM ('+h[2]+' − '+h[1]+')']]){const opt=el('option',label);opt.value=v;select.append(opt)}
 }
 function open(){
  if(session||dialog.open)dismiss();
  try{
   const scope=capture(),id=token();next();session={scope,owner:{projectId:'project:'+id,slideId:'slide:'+id+'-'+scope.index,tableId:'table:'+id,planId:'plan:'+id}};
   form.reset();chooseModes(scope.table.headers,fields[4]);chooseModes(scope.table.headers,fields[6]);
   $('linkedMetricScope').textContent=scope.table.headers[1]+' and '+scope.table.headers[2]+' · '+scope.table.rows.length+' stored rows';
   clearView();status.textContent='';dialog.showModal();updateButton();$(fields[0]).focus()
  }catch{session=null;notice('Linked metrics need one ordinary chart with exactly two numeric columns and no pending drafts.')}
 }
 function current(job,kind){
  if(!session||!dialog.open||pending!==job||job.session!==session||job.revision!==serial||!isCurrent(session.scope))throw Error('Chart or plan changed.');
  // Reconstruct both the authoritative source and plan again on each receipt.
  const fresh=capture(),candidate=build(fresh,kind,job);
  if(!same(candidate,{...job.envelope,kind}))throw Error('Chart or plan changed.');
  return candidate;
 }
 function render(a,env){
  const out=a.chain.at(-1),suffix=out.unit==='percent'?'%':'';
  $('linkedMetricSummary').textContent=out.name+': '+(out.displayApproximate?'≈ ':'')+out.display+suffix;
  $('linkedMetricBasis').textContent=a.used+' of '+a.total+' rows matched · '+(a.total-a.used)+' missing-input rows excluded · '+env.source.schema.fields[0].unit+' at scale '+env.source.schema.fields[0].scale+' · '+env.source.schema.fields[0].period+'. Both sums use the same eligible rows. '+a.precisionBasis;
  for(const node of a.chain){
   const result=displayMetricAmount(node);
   const row=document.createElement('li');row.append(el('strong',node.name+': '+(node.displayApproximate?'≈ ':'')+result),el('span',node.id+' = '+node.formula));$('linkedMetricChain').append(row)
  }
  for(const label of ['Row',...env.source.schema.headers,'Coverage'])$('linkedMetricHeadings').append(el('th',label));
  for(const e of a.evidence){
   const row=document.createElement('tr');row.append(el('td',e.index+1),el('td',e.label),...e.cells.map(c=>el('td',c.value===null?'Missing':c.value)),el('td',e.eligible?'Included':'Excluded · missing'));$('linkedMetricRows').append(row)
  }
  review.hidden=false;
 }
 function hold(job,message){
  if(pending!==job)return;
  stop();clearView();next();ack.checked=false;status.textContent=message;updateButton()
 }
 function run(){
  if(!ready())return;
  clearView();status.textContent='Calculating locally…';
  let job;
  try{
   const revision=next(),requestId='request:'+token(),envelope=build(capture(),'bind',{revision,requestId});
   const worker=new root.Worker(workerUrl);
   job={session,revision,requestId,envelope,worker,phase:'bound',timer:null};pending=job;calculate.disabled=true;
   job.timer=setTimeout(()=>hold(job,'Local calculation timed out. Check the declaration and retry.'),12000);
   worker.onerror=worker.onmessageerror=()=>hold(job,'Local calculation unavailable; no result was retained.');
   worker.onmessage=event=>{
    if(pending!==job||event.currentTarget!==worker)return;
    try{
     const fresh=current(job,job.phase==='bound'?'bind':'preview'),receipt=parseReceipt(event.data);
     if(receipt.status==='held'&&receipt.canApply===false&&Object.keys(receipt).length===3){
      hold(job,reasonText[receipt.reason]||'Calculation held. Check the source declarations and metric names.');return
     }
     if(job.phase==='bound'){
      if(!receiptMatches(receipt,fresh,'bound'))throw Error('Invalid binding');
      job.phase='verified';worker.postMessage(JSON.stringify(current(job,'preview')));return
     }
     if(!receiptMatches(receipt,fresh,'verified')||!auditMatches(receipt.audit,fresh))throw Error('Invalid audit');
     render(receipt.audit,fresh);stop();status.textContent='Read-only review. Nothing was applied or saved.';updateButton()
    }catch{hold(job,'Chart, plan or review changed; no result was retained.')}
   };
   worker.postMessage(JSON.stringify(envelope))
  }catch{
   if(job)hold(job,'Local calculation unavailable; no result was retained.');
   else{stop();clearView();ack.checked=false;status.textContent='Local calculation unavailable; no result was retained.';updateButton()}
  }
 }
 $('openLinkedMetric').addEventListener('click',open);
 $('linkedMetricClose').addEventListener('click',dismiss);
 dialog.addEventListener('cancel',event=>{event.preventDefault();dismiss()});
 dialog.addEventListener('close',()=>{if(!dialog.open&&session)dismiss()});
 form.addEventListener('submit',event=>{event.preventDefault();run()});
 for(const id of fields)for(const event of ['input','change'])$(id).addEventListener(event,()=>invalidatePlan(true));
 for(const event of ['input','change'])ack.addEventListener(event,()=>invalidatePlan(false));
 root.addEventListener('hashchange',changedScope);
 root.addEventListener('pagehide',changedScope);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)changedScope()});
 return Object.freeze({onScopeChange:changedScope});
}
if(typeof module!=='undefined'&&module.exports)module.exports=Object.freeze({planEnvelope,receiptMatches,auditMatches,parseReceipt,displayMetricAmount});
else root.ChartformLinkedMetricReview=Object.freeze({mount});
})(globalThis);
