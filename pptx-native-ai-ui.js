// An optional, isolated branch of the native PowerPoint review. No access
// to Studio state, chat, workbook uploads or the native download handler.
(function(root){
 'use strict';
 const Evidence=root.PptxNativeAIEvidence;
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 function mount(modal,anchor,scope){
  const panel=document.createElement('details');
  panel.hidden=true;
  panel.dataset.amPanel='';
  panel.innerHTML=`
   <summary>Draft value changes from notes with AI</summary>
   <style>
    #pptxRevision [data-am-panel] :is(pre,label){white-space:pre-wrap;overflow-wrap:anywhere}
    #pptxRevision [data-am-panel] input[type=checkbox]{width:auto;margin:0 8px 0 0}
    #pptxRevision [data-am-panel] :is(pre,[data-am-rows]){max-height:26vh;overflow:auto;background:#121216;padding:10px;border-radius:8px}
    #pptxRevision [data-am-panel] [hidden]{display:none!important}
   </style>
   <p data-am-target></p>
   <p>Choose up to 20 categories. Use one absolute value per line, such as “Set February to 21.” Questions and relative changes need clarification.</p>
   <div data-am-rows></div>
   <label>Meeting excerpt<textarea data-am-notes maxlength="3000" rows="4" autocomplete="off" spellcheck="false"></textarea></label>
   <button type="button" data-am-prepare>Review what to send</button>
   <section data-am-consent hidden>
    <strong>Chartform AI → OpenAI Responses API</strong>
    <p>Only the labels, note lines and temporary IDs shown here will be sent. This includes any private details you type. The PowerPoint, workbook, existing values and previous chats stay local.</p>
    <pre data-am-context></pre>
    <button type="button" data-am-send>Send this excerpt to OpenAI</button>
   </section>
   <p data-am-status role="status" aria-live="polite"></p>
   <section data-am-review hidden>
    <div data-am-holds></div><div data-am-candidates></div>
    <label><input type="checkbox" data-am-whole>Approve the complete draft</label>
    <button type="button" data-am-stage disabled>Stage local draft</button>
    <pre data-am-draft hidden></pre>
   </section>
   <button type="button" data-am-cancel>Cancel and clear</button>`;
  anchor.after(panel);
  const q=name=>panel.querySelector('[data-am-'+name+']');
  const notes=q('notes'),whole=q('whole'),stage=q('stage'),rows=q('rows');
  let enabled=false,bound=null,turn=null,approval=0;
  // Readiness is a same-origin GET with no project input. The static site
  // and the ordinary development server cannot enable this integration.
  if(!location.hostname.endsWith('github.io')){
   fetch('/api/status',{redirect:'error',mode:'same-origin',referrerPolicy:'no-referrer'})
    .then(r=>{enabled=r.ok&&r.headers.get('X-Chartform-Native-Draft')==='1';sync()})
    .catch(()=>{enabled=false;sync()});
  }
  function clearDraft(){
   approval++;
   q('draft').textContent='';q('draft').hidden=true;
   whole.checked=false;stage.disabled=true;
  }
  function reset(message=''){
   const old=turn;turn=null;old?.controller.abort();
   clearDraft();whole.disabled=true;
   q('consent').hidden=q('review').hidden=true;
   q('context').textContent='';q('candidates').replaceChildren();q('holds').replaceChildren();
   q('send').disabled=true;q('prepare').disabled=false;q('status').textContent=message;
  }
  function dismiss(){
   reset();bound=null;panel.open=false;notes.value='';
   rows.replaceChildren();q('target').textContent='';
  }
  function matches(a,b){
   return !!a&&!!b&&a.file===b.file&&a.plan===b.plan&&a.series===b.series&&a.version===b.version;
  }
  function sync(){
   const next=enabled&&scope();
   if(bound&&!matches(bound,next))dismiss();
   panel.hidden=!next;
  }
  function checkBox(parent,text){
   const label=document.createElement('label'),box=document.createElement('input');
   box.type='checkbox';label.append(box,document.createTextNode(text));parent.append(label);
   return box;
  }
  panel.ontoggle=()=>{
   if(!panel.open){dismiss();return}
   sync();if(panel.hidden){dismiss();return}
   bound=scope();
   const s=bound.series;
   q('target').textContent='Slide '+bound.plan.identity.slideNumber+' · '+s.name+' · original chart values';
   rows.replaceChildren();
   s.categories.forEach((label,i)=>{
    const box=checkBox(rows,label);
    box.value=String(i);box.disabled=!!s.sourceErrors[i]||s.values[i]===null;
   });
  };
  // Snapshot equality alone misses switching away and back during a read.
  // Invalidate on each event, including parent dialog dismissal and
  // coalesced <details> transitions. Abort is not relied on for correctness.
  function external(e){
   if(!panel.contains(e.target)&&bound){
    if(e.type!=='click'||e.target.closest('button,summary'))dismiss();
   }
  }
  for(const event of ['input','change','click'])modal.addEventListener(event,external,true);
  modal.addEventListener('cancel',dismiss);
  const observer=new MutationObserver(records=>{
   if(records.some(r=>r.oldValue!==null&&r.target===panel||r.target===modal||
     r.target!==panel&&modal.contains(r.target)&&bound))dismiss();
  });
  observer.observe(modal,{attributes:true,attributeOldValue:true,subtree:true,attributeFilter:['open']});
  modal.addEventListener('close',()=>{observer.disconnect();dismiss()},{once:true});
  q('cancel').onclick=()=>{
   reset('Cancelled. No draft is staged.');notes.value='';
   for(const box of rows.querySelectorAll('input'))box.checked=false;
  };
  notes.oninput=notes.onchange=rows.oninput=rows.onchange=()=>reset();
  const indexes=()=>Array.from(rows.querySelectorAll('input:checked'),box=>Number(box.value));
  function guard(t){
   if(!t||turn!==t||!modal.isConnected||!panel.isConnected||!panel.open||panel.hidden||
      !matches(t.scope,scope())||t.controller.signal.aborted||t.text!==notes.value||!same(t.indexes,indexes()))
    throw Error('Selection changed. Review the excerpt again.');
  }
  async function current(t){
   guard(t);
   const plan=await root.PptxRevision.preview(t.scope.file,t.scope.plan.identity.slideNumber);
   guard(t);
   if(!same(plan,t.scope.plan))throw Error('The original has changed. Reopen it before reviewing.');
   const input={seriesId:t.scope.series.id,rowIndexes:t.indexes,notesText:t.text,sourceSha256:plan.identity.sha256};
   const session=Evidence.prepare(plan,input);
   if(t.session&&!same(session,t.session))throw Error('The review is no longer current.');
   return session;
  }
  function fail(t,error){if(turn===t)reset(error.message||'Review the original again.')}
  q('prepare').onclick=async()=>{
   reset();if(!bound)return;
   const t=turn={controller:new AbortController(),scope:bound,indexes:indexes(),text:notes.value};
   q('prepare').disabled=true;
   try{
    t.session=await current(t);guard(t);
    t.body=JSON.stringify({nativeMeetingInterpret:true,context:t.session.payload});
    q('context').textContent=JSON.stringify(t.session.payload,null,2);
    q('consent').hidden=false;q('send').disabled=false;
    q('status').textContent='Nothing sent yet.';
   }catch(e){fail(t,e)}
  };
  q('send').onclick=async()=>{
   const t=turn;
   if(!t?.body||t.sent||q('consent').hidden||q('send').disabled)return;
   t.sent=true;q('send').disabled=true;
   try{
    await current(t);guard(t);
    if(q('consent').hidden||q('context').textContent!==JSON.stringify(t.session.payload,null,2))
     throw Error('The preview changed. Review the excerpt again.');
    q('status').textContent='Checking the excerpt…';
    // Same-origin POSTs must retain Origin in WebKit. Limit Referer to
    // the origin itself so paths, query strings and project IDs stay local.
    const res=await fetch('/api/native-meeting-draft',{method:'POST',redirect:'error',mode:'same-origin',
     referrerPolicy:'origin',headers:{'Content-Type':'application/json'},body:t.body,signal:t.controller.signal});
    if(!res.ok)throw Error(res.status===429?'Please wait before trying again.':'No draft was returned. Review the excerpt and try again.');
    const response=await res.json();
    const {plan,input}=await current(t);guard(t);
    t.review=Evidence.proposal(plan,input,t.session,response);t.response=response;
    q('consent').hidden=true;q('context').textContent='';q('review').hidden=false;
    const held=t.review.holds.length>0;
    q('status').textContent=held?'Resolve all held lines before staging.':'Check each change against the original.';
    for(const h of t.review.holds){
     const p=document.createElement('p');p.textContent='Held ('+h.reason+') — '+h.text;q('holds').append(p);
    }
    t.boxes=t.review.candidates.map(c=>{
     const box=checkBox(q('candidates'),c.category+' · '+c.before+' → '+c.after+'\n'+c.text);
     box.disabled=held;
     box.onchange=()=>{clearDraft();whole.disabled=held||!t.boxes.every(b=>b.checked);q('status').textContent=held?'Resolve all held lines.':'Check each change against the original.'};
     return box;
    });
   }catch(e){fail(t,e)}
  };
  whole.onchange=()=>{
   approval++;q('draft').hidden=true;q('draft').textContent='';
   stage.disabled=whole.disabled||!whole.checked;q('status').textContent='Check each change against the original.';
  };
  stage.onclick=async()=>{
   const t=turn,version=approval;
   if(!t?.review||stage.disabled)return;
   stage.disabled=true;
   try{
    const {plan,input}=await current(t);guard(t);
    if(approval!==version||!whole.checked||whole.disabled||!t.boxes.every(b=>b.checked&&!b.disabled))
     throw Error('Approvals changed. Review the draft again.');
    const approved=t.review.candidates.map(c=>({id:c.id,targetId:c.targetId,value:c.after}));
    const draft=Evidence.stageSelection(plan,input,t.session,t.response,t.review,approved,true);
    // Keep this draft separate from all existing copy/download controls.
    q('draft').textContent=draft.report.map(r=>r.series+' · '+r.category+' · '+r.before+' → '+r.after).join('\n');
    q('draft').hidden=false;
    q('status').textContent='Local draft only. No presentation or manual edits changed.';
   }catch(e){fail(t,e)}
  };
  return {sync,dismiss};
 }
 root.PptxNativeAIUI=Object.freeze({mount});
})(globalThis);
