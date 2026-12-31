// Separate explicit creation, independent of the read-only bridge receipt.
(function(root){
'use strict';
const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=String(text);return n},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),near=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
const safe=(s,max)=>typeof s==='string'&&s.length>0&&s.length<=max&&s.trim()===s&&/[^\p{White_Space}\p{M}\u2800]/u.test(s)&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(s)&&!/^[=+@-]|[{}]{2}/.test(s);
const reasons={'waterfall-row-count':'Choose 2–7 stored categories.','waterfall-category-label':'Use short unique category labels (15 characters max), not opening or closing labels.','waterfall-label-range':'Use shorter exact measure, header, period or whole labels.','waterfall-precision-unrepresentable':'An exact contribution cannot be represented by this waterfall without rounding. Use the read-only Category change bridge instead.','waterfall-running-balance-drift':'A running balance or rendered change would drift from exact arithmetic. Nothing added. Use the read-only Category change bridge instead.','waterfall-numeric-range':'An opening, contribution or running balance exceeds the supported range or exact numeric precision. Nothing added.','waterfall-geometry-range':'A nonzero step is too small relative to the chart span. Use the read-only bridge instead.','missing-or-invalid-numeric-cell':'Each category needs two observed numeric values. Missing values are not zero.'};
let active=null;
function open(){
 if(active)return;
 const creator=root.ChartformVarianceWaterfall,controller=root.ChartformLongDataPivotUI;
 let scope;try{if(!creator||!controller)throw Error();scope=controller.captureVarianceWaterfall()}catch{notice('Select one eligible local two-series chart.');return}
 const d=document.createElement('dialog');d.id='varianceWaterfallDialog';d.className='known-wb-dialog snapshot-coverage-dialog variance-bridge-dialog';d.setAttribute('aria-labelledby','varianceWaterfallTitle');
 d.innerHTML='<header class="comparison-header"><h2 id="varianceWaterfallTitle">Create change waterfall</h2><button type="button" data-vw-close>Close</button></header><div class="snapshot-coverage-body"><p>Add one editable waterfall from the current stored chart. The original chart stays unchanged.</p><fieldset><legend>1. Select exact columns and periods</legend><div class="snapshot-source-fields"><label>Baseline column<select data-vw-from><option value="">Choose column</option></select></label><label>Current column<select data-vw-to><option value="">Choose column</option></select></label><label>Baseline reporting period<input data-vw-from-period maxlength="30"></label><label>Current reporting period<input data-vw-to-period maxlength="30"></label></div></fieldset><fieldset><legend>2. Declare the additive measure and chart</legend><div class="snapshot-source-fields"><label>Shared measure<input data-vw-measure maxlength="40"></label><label>Shared unit<select data-vw-unit><option value="">Choose unit</option><option>USD</option><option>EUR</option><option>GBP</option><option>INR</option><option>count</option><option>units</option></select></label><label>Stored scale<select data-vw-scale><option value="">Choose scale</option><option value="1">1</option><option value="1000">1,000</option><option value="1000000">1,000,000</option><option value="1000000000">1,000,000,000</option></select></label><label>Whole being compared<input data-vw-whole maxlength="60"></label><label>New chart title<input data-vw-title maxlength="100"></label></div><label class="wide-check"><input type="checkbox" data-vw-additive>Amounts are additive, not rates or averages.</label><label class="wide-check"><input type="checkbox" data-vw-exclusive>Categories do not overlap.</label><label class="wide-check"><input type="checkbox" data-vw-exhaustive>Categories cover the whole in both periods.</label><label class="wide-check"><input type="checkbox" data-vw-confirm>Confirm the exact columns, basis and new chart title.</label></fieldset><p data-vw-status role="status">Choose both columns and confirm the declaration.</p><button type="button" data-vw-review class="primary" disabled>Review waterfall values</button><section data-vw-result hidden aria-label="Exact waterfall review"><h3 data-vw-preview-title></h3><p data-vw-basis></p><div class="variance-bridge-summary" data-vw-summary></div><div class="variance-bridge-table"><table><caption>Signed category contributions in stored row order</caption><thead><tr><th scope="col">Stored row</th><th scope="col">Category</th><th scope="col">Change</th></tr></thead><tbody data-vw-rows></tbody></table></div><p class="export-option-hint">Exact running totals and changes only; unsupported rounding or very small steps are held. No source-file verification, causality or relative shares. Present and edit in Chartform; PowerPoint is drawing-only, not an editable native waterfall.</p><label class="wide-check"><input type="checkbox" data-vw-approve>Approve one new editable waterfall from these exact reviewed values.</label><button type="button" data-vw-add class="primary" disabled>Add reviewed waterfall</button></section></div>';
 const q=k=>d.querySelector('[data-vw-'+k+']'),status=q('status'),review=q('review'),result=q('result'),approval=q('approve'),add=q('add'),summary=q('summary'),rows=q('rows'),title=q('preview-title'),basis=q('basis'),confirm=q('confirm'),fields=['from','to','from-period','to-period','measure','unit','scale','whole','title','additive','exclusive','exhaustive','confirm'].map(q),controls=[...fields,status,review,result,approval,add,summary,rows,title,basis],route=location.href;
 let closed=false,stale=false,epoch=0,pending=null,receipt=null,inflight=null,timer=null;
 for(const k of ['from','to'])for(const h of scope.headers.slice(1))q(k).add(new Option(h,h));
 function owner(){try{return !closed&&!stale&&active?.dialog===d&&d.open&&d.isConnected&&location.href===route&&controls.every(n=>n.isConnected&&d.contains(n))&&controller.varianceWaterfallCurrent(scope.token)}catch{return false}}
 function plan(){
  const from=q('from').value,to=q('to').value,fp=q('from-period').value,tp=q('to-period').value,measure=q('measure').value,unit=q('unit').value,scale=Number(q('scale').value),whole=q('whole').value,name=q('title').value;
  if(!scope.headers.slice(1).includes(from)||!scope.headers.slice(1).includes(to)||from===to||!safe(fp,30)||!safe(tp,30)||near(fp)===near(tp)||!safe(measure,40)||!safe(whole,60)||!safe(name,100)||!['USD','EUR','GBP','INR','count','units'].includes(unit)||![1,1000,1000000,1000000000].includes(scale)||!q('additive').checked||!q('exclusive').checked||!q('exhaustive').checked||!confirm.checked)return null;
  return {spec:{from:{header:from,measure,unit,scale,period:fp},to:{header:to,measure,unit,scale,period:tp},partition:{categoryHeader:scope.headers[0],wholeLabel:whole,additive:true,mutuallyExclusive:true,exhaustive:true},confirmed:true},input:{title:name,confirmed:true}}
 }
 const exact=j=>owner()&&scope===j.scope&&epoch===j.epoch&&same(plan(),j.plan);
 function clear(){receipt=null;result.hidden=true;summary.replaceChildren();rows.replaceChildren();title.textContent=basis.textContent='';approval.checked=false;add.disabled=true}
 function sync(){
  if(!owner()){if(!inflight)expire();return}
  if(pending&&!exact(pending)||receipt&&!exact(receipt.job)){invalidate('The current declaration changed. Confirm and review again.');return}
  review.disabled=!!pending||!!inflight||!plan();add.disabled=!!pending||!!inflight||!receipt||!approval.checked||!exact(receipt.job)||!creator.isCurrent(receipt.result)
 }
 function invalidate(msg='Confirm the current columns and declaration.',reconfirm=true){
  epoch++;pending=null;clear();if(reconfirm)confirm.checked=false;status.textContent=msg;if(!stale&&!closed)sync()
 }
 function expire(){
  if(stale||closed)return;stale=true;epoch++;pending=null;clear();review.disabled=true;for(const field of fields)field.disabled=true;status.textContent='The current chart or creation scope changed. Close and reopen Create change waterfall.'
 }
 function draw(r,j){
  const b=r.basis,s=j.plan.spec;
  if(r.kind!=='varianceWaterfallCreationReview'||r.status!=='review-required'||r.canApply!==false||r.title!==j.plan.input.title||b.fromHeader!==s.from.header||b.toHeader!==s.to.header||b.fromPeriod!==s.from.period||b.toPeriod!==s.to.period||b.measure!==s.from.measure||b.unit!==s.from.unit||b.scale!==s.from.scale||b.rowCount!==r.rows.length||r.rows.length<2||r.rows.length>7||!Number.isFinite(r.opening)||!Number.isFinite(r.closing))throw Error();
  title.textContent=r.title;basis.textContent=b.measure+' · '+b.unit+' × '+b.scale.toLocaleString('en-US')+' · '+b.fromPeriod+' → '+b.toPeriod+' · '+b.wholeLabel+' (declared basis)';
  summary.replaceChildren();for(const [name,value] of [['Opening balance',r.opening],['Closing total',r.closing]]){const card=el('article','');card.className='snapshot-status-card';const n=el('span',String(value));n.className='variance-number';card.append(el('h4',name),n);summary.append(card)}
  rows.replaceChildren();for(const [index,row] of r.rows.entries()){const tr=document.createElement('tr');tr.dataset.vwRow=String(index+1);for(const [name,value] of [['Stored row',index+1],['Category',row[0]],['Change',row[1]]]){const td=el('td',value);td.dataset.label=name;tr.append(td)}rows.append(tr)}
  approval.checked=false;result.hidden=false;
 }
 review.onclick=async()=>{
  if(review.disabled||!owner())return;invalidate('Checking exact running balances and contributions…',false);
  const j={scope,epoch,plan:plan()};j.current=()=>exact(j)&&(pending===j||receipt?.job===j)&&(inflight!==j||approval.checked);pending=j;sync();
  try{await new Promise(resolve=>setTimeout(resolve,0));if(pending!==j||!exact(j))return;const r=controller.reviewVarianceWaterfall(scope.token,j.plan.spec,j.plan.input,j.current);if(pending!==j||!exact(j))return;
   if(r.status!=='review-required'){status.textContent=reasons[r.reason]||'Held: the current chart or exact declaration is unsupported.';return}
   draw(r,j);receipt={job:j,result:r};status.textContent='Review the exact opening, signed steps and closing total. Approve to add one chart.'
  }catch{if(pending===j&&owner()){clear();status.textContent='Held: exact waterfall review unavailable.'}}
  finally{if(pending===j){pending=null;sync()}}
 };
 add.onclick=async()=>{
  if(add.disabled||!receipt||!approval.checked)return;
  const {job:j,result:r}=receipt;inflight=j;status.textContent='Rechecking the exact scope and approval before adding…';sync();
  try{const ok=await controller.addVarianceWaterfall(j.scope.token,j.plan.spec,j.plan.input,r,j.current);if(ok!==true)throw Error();close();notice('Editable change waterfall added. Undo restores the previous deck.')}
  catch{
   if(closed||stale)return;
   if(!owner()){expire();return}
   // A failed proof consumes its token. Recover only the unchanged exact
   // source after rollback, never the old proof or the old approval.
   if(inflight===j){try{scope=controller.captureVarianceWaterfall()}catch{expire();return}invalidate('Held: waterfall not added. Confirm and review again.')}
  }finally{if(inflight===j){inflight=null;if(!closed&&!stale)sync()}}
 };
 function close(){if(closed)return;closed=true;epoch++;pending=inflight=null;clear();clearInterval(timer);root.removeEventListener('hashchange',expire);root.removeEventListener('popstate',expire);active=null;if(d.open)d.close();d.remove()}
 active={dialog:d,expire};document.body.append(d);d.showModal();
 for(const f of fields)f.addEventListener(f.tagName==='SELECT'||f.type==='checkbox'?'change':'input',()=>invalidate(undefined,f!==confirm));
 approval.addEventListener('change',()=>{if(inflight&&!approval.checked)invalidate('Approval changed. Confirm and review again.');else sync()});
 q('close').onclick=close;d.addEventListener('cancel',e=>{if(e.target===d){e.preventDefault();close()}});d.addEventListener('close',close);root.addEventListener('hashchange',expire);root.addEventListener('popstate',expire);timer=setInterval(sync,150);sync();q('from').focus()
}
root.ChartformVarianceWaterfallUI=Object.freeze({open,invalidate:()=>active?.expire()});
if(typeof renderVarianceWaterfallSnapshot==='function')renderVarianceWaterfallSnapshot();
})(globalThis);
