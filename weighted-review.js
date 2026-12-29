// Local, read-only evidence. Only the summary returns to chat. Labels and
// source strings always go through textContent, never HTML or navigation.
(function(root){
'use strict';
function summary(p){
 const s=p.declarations,r=p.results;
 const source=p.hasRowSources?p.linkedContributors+' of '+r.observed+' contributing rows have stored source links.':'No row sources supplied.';
 return 'Weighted mean of '+s.metric+' by '+s.weight+' is '+(r.displayApproximate?'approximately ':'')+r.display+' '+s.metricUnit+'. '+
  r.observed+' of '+r.cohortSize+' rows contributed. '+r.zeroWeights+' zero weights excluded. '+
  'Declared scope — '+s.metricCohort+', '+s.metricPeriod+'. Weights in '+s.weightUnit+' ('+s.weightKind+'). '+
  'Based on stored decimal values. Displays up to 12 significant digits. '+source;
}
function review(command,chart,signal,current,selector){
 if(signal?.aborted||!current())return Promise.resolve({kind:'stale'});
 return new Promise(resolve=>{
  const dialog=document.createElement('dialog');
  dialog.className='cfWeighted';dialog.setAttribute('aria-labelledby','cfWeightedTitle');
  dialog.innerHTML=`<style>
   dialog.cfWeighted{width:min(760px,94vw);padding:0;background:#202126;color:#f4f4f6;border:1px solid #62626e;border-radius:14px;max-height:90dvh;overflow:hidden}
   .cfWeighted[open]{display:flex;flex-direction:column}.cfWeighted section{padding:20px;overflow:auto;min-height:0;overflow-wrap:anywhere}
   .cfWeighted h2{font-size:19px;margin:0}.cfWeighted p{font-size:13px;line-height:1.5}
   .cfWeighted .pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}
   .cfWeighted fieldset{min-width:0;margin:0;border:1px solid #51535c;border-radius:10px;padding:12px}
   .cfWeighted legend{max-width:100%;font-weight:600}.cfWeighted label{display:block;font-size:13px;margin-top:8px}
   .cfWeighted :is(input[type=text],select){box-sizing:border-box;display:block;width:100%;margin-top:4px;min-height:35px;background:#15161b;color:inherit;border:1px solid #62626e;border-radius:7px;padding:6px}
   .cfWeighted input[type=checkbox]{width:16px;height:16px;vertical-align:middle;margin:0 4px 0 0}
   .cfWeighted footer{display:flex;justify-content:flex-end;gap:8px;padding:12px 20px;border-top:1px solid #51535c}
   .cfWeighted button{padding:8px 14px;border-radius:8px;min-height:36px}.cfWeighted button:disabled{opacity:.55}
   .cfWeighted [hidden]{display:none!important}.cfWeighted .scroll{overflow:auto;max-height:32vh}
   .cfWeighted table{width:100%;border-collapse:collapse;font-size:12px}.cfWeighted :is(td,th){padding:7px;text-align:left;border-bottom:1px solid #50525b;min-width:64px}
   .cfWeighted th{position:sticky;top:0;background:#27282f}.cfWeighted td:last-child{min-width:165px}
   @media(max-width:540px){.cfWeighted .pair{grid-template-columns:1fr}}
  </style><section>
   <h2 id="cfWeightedTitle">Weighted mean</h2>
   <p>All current rows · Each value is multiplied by its weight, then the sum is divided by total weight. Zero weights are excluded. Missing pairs and negative weights stop the calculation.</p>
   <div class="pair">
    <fieldset><legend data-w="metric"></legend>
     <label>Metric unit<input type="text" data-w="metricUnit" placeholder="Points" maxlength="120"></label>
     <label>Period<input type="text" data-w="metricPeriod" maxlength="120"></label>
     <label>Population<input type="text" data-w="metricCohort" maxlength="120"></label>
    </fieldset>
    <fieldset><legend data-w="weight"></legend>
     <label>Weight unit<input type="text" data-w="weightUnit" placeholder="Responses" maxlength="120"></label>
     <label>Period<input type="text" data-w="weightPeriod" maxlength="120"></label>
     <label>Population<input type="text" data-w="weightCohort" maxlength="120"></label>
    </fieldset>
   </div>
   <label>Weight type<select data-w="weightKind"><option value="">Choose a type</option><option value="count">Whole counts</option><option value="quantity">Nonnegative quantities</option></select></label>
   <label><input type="checkbox" data-w="confirm">I confirm each column uses one consistent unit and scale. Each row covers the same period and population for both columns.</label>
   <p role="status" data-w="status"></p>
   <div data-w="result" hidden><p data-w="exact"></p><div class="scroll" tabindex="0" role="region" aria-label="Original rows and stored source links"><table><thead><tr data-w="head"></tr></thead><tbody data-w="rows"></tbody></table></div></div>
  </section><footer><button type="button" data-w="cancel">Cancel</button><button type="button" data-w="calculate" disabled>Calculate</button><button type="button" data-w="done" hidden>Done</button></footer>`;
  const q=k=>dialog.querySelector('[data-w="'+k+'"]');
  q('metric').textContent='Metric · '+command.metric;q('weight').textContent='Weight · '+command.weight;
  const fields=['metricUnit','weightUnit','metricCohort','weightCohort','metricPeriod','weightPeriod','weightKind'];
  const declarations=()=>({metric:command.metric,weight:command.weight,confirmed:q('confirm').checked,...Object.fromEntries(fields.map(k=>[k,q(k).value]))});
  let finished=false,timer,proof=null;
  const finish=answer=>{
   if(finished)return;
   finished=true;clearInterval(timer);
   signal?.removeEventListener('abort',stale);window.removeEventListener('hashchange',stale);
   selector?.removeEventListener('change',stale);
   if(dialog.open)dialog.close();dialog.remove();resolve(answer);
  };
  const cancel=()=>finish({kind:'cancel'}),stale=()=>finish({kind:'stale'});
  function invalidate(reset){
   proof=null;q('result').hidden=true;q('done').hidden=true;q('calculate').hidden=false;
   q('head').replaceChildren();q('rows').replaceChildren();
   if(reset)q('confirm').checked=false;
   const s=declarations(),filled=fields.every(k=>s[k]&&s[k]===s[k].trim());
   const match=s.metricCohort===s.weightCohort&&s.metricPeriod===s.weightPeriod;
   q('calculate').disabled=!s.confirmed||!match||!filled;
   q('status').textContent=filled&&!match?'Both periods and populations must match exactly.':'';
  }
  for(const key of fields)q(key).addEventListener(key==='weightKind'?'change':'input',()=>invalidate(true));
  q('confirm').addEventListener('change',()=>invalidate(false));
  q('calculate').onclick=()=>{
   if(finished||!current())return stale();
   invalidate(false);
   if(q('calculate').disabled)return;
   const checked=root.ChartformAggregateCurrent.weightedCurrent(chart,declarations());
   if(!current())return stale();
   if(checked.status!=='verified'||checked.canApply!==false){
    q('status').textContent=({'negative-weight':'Weights cannot be negative.','missing-pair':'Every row needs both a metric value and a weight.','zero-total-weight':'At least one weight must be positive.','invalid-count':'Use safe whole numbers for counts.'})[checked.reason]||'The table or declarations could not be verified.';
    return;
   }
   proof=checked;
   const r=proof.results;
   q('status').textContent=summary(proof);
   const fraction=(a,b)=>b==='1'?a:a+' / '+b;
   q('exact').textContent='Exact mean from stored decimals · '+fraction(r.numerator,r.denominator)+' · Total weight · '+fraction(r.weightNumerator,r.weightDenominator)+'. Units are user declarations. Original spreadsheet precision and linked sources have not been independently verified.';
   const cell=(row,kind,value)=>{const n=document.createElement(kind);n.textContent=value===null?'Missing':String(value);row.append(n)};
   for(const h of ['Row',...proof.headers,'Included','Original row links'])cell(q('head'),'th',h);
   for(const e of proof.evidence){
    const tr=document.createElement('tr');
    for(const v of [e.originalRow+1,...e.row,e.contributes?'Yes':'Zero weight',e.sourceURLs?e.sourceURLs.join(' · ')||'None linked':'Not supplied'])cell(tr,'td',v);
    q('rows').append(tr);
   }
   q('result').hidden=false;q('done').hidden=false;q('calculate').hidden=true;q('done').focus();
  };
  q('cancel').onclick=cancel;
  q('done').onclick=()=>{
   if(!proof||!current()||signal?.aborted||JSON.stringify(proof.declarations)!==JSON.stringify(declarations()))return stale();
   finish({kind:'reviewed',message:summary(proof)});
  };
  dialog.addEventListener('cancel',e=>{e.preventDefault();cancel()});dialog.addEventListener('close',cancel);
  window.addEventListener('hashchange',stale);selector?.addEventListener('change',stale);signal?.addEventListener('abort',stale,{once:true});
  invalidate(true);
  document.body.append(dialog);dialog.showModal();q('metricUnit').focus();
  timer=setInterval(()=>{if(!current())stale()},250);
 });
}
root.ChartformWeightedReview=Object.freeze({review});
})(globalThis);
