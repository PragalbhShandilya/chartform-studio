// Presentation preflight stays read-only. Studio owns all navigation.
(() => {
 'use strict';
 let dialog=null;
 function open({inspect,jump,openFacts}){
  dialog?.remove();
  const opener=document.activeElement;
  dialog=document.createElement('dialog');dialog.id='deckPreflight';
  dialog.setAttribute('aria-labelledby','deckPreflightTitle');
  dialog.innerHTML=`<style>
 #deckPreflight{box-sizing:border-box;width:min(620px,94vw);max-height:88dvh;padding:18px;color:#fafafa;background:#19191d;border:1px solid #404046;border-radius:18px;box-shadow:0 24px 70px #0008;overflow:auto}
 #deckPreflight::backdrop{background:#0008}
 #deckPreflight header,#deckPreflight .pfControls{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
 #deckPreflight header{justify-content:space-between;margin-bottom:12px}
 #deckPreflight h2{font-size:20px;margin:0}
 #deckPreflight h3{font-size:14px;margin:0;color:inherit}
 #deckPreflight p{margin:6px 0;line-height:1.45;font-size:13px;overflow-wrap:anywhere}
 #deckPreflight button,#deckPreflight select{font:inherit;font-size:13px;color:#eee;background:#2a2a31;border:1px solid #55555e;border-radius:8px;padding:8px 11px;min-height:38px;margin:0}
 #deckPreflight button:focus-visible,#deckPreflight select:focus-visible{outline:2px solid #c2b4ff;outline-offset:2px}
 #deckPreflight .pfControls{justify-content:space-between}
 #deckPreflight .pfControls label{display:flex;align-items:center;gap:8px;font-size:13px}
 #deckPreflight select{width:auto;max-width:100%}
 #deckPreflight .pfSummary{padding:11px 0;display:flex;gap:12px;flex-wrap:wrap;font-size:14px}
 #deckPreflight .pfWarning{color:#ffd18a}#deckPreflight .pfInfo{color:#c2b4ff}
 #deckPreflight ol{list-style:none;display:grid;gap:8px;padding:0;margin:0}
 #deckPreflight li{border:1px solid #404046;border-radius:10px;padding:11px;min-width:0}
 #deckPreflight .pfMeta{font-size:12px;color:#c8c7d1;margin-bottom:5px}
 #deckPreflight li button{margin-top:5px}
 #deckPreflight details{margin-top:14px;color:#bdbbc8;font-size:13px}
 #deckPreflight details ul{padding-left:19px}#deckPreflight details li{border:0;padding:3px 0;border-radius:0;line-height:1.4}
 @media(max-width:420px){#deckPreflight{padding:12px}#deckPreflight .pfControls{align-items:stretch}#deckPreflight .pfControls label{flex:1}#deckPreflight .pfControls label select{flex:1}}
 </style><header><h2 id="deckPreflightTitle">Deck preflight</h2><button type="button" data-close aria-label="Close preflight">×</button></header>
 <p>Review recorded data sources, units, slide boundaries and export limitations before sharing.</p>
 <div class="pfControls"><label>Export format <select><option value="pptx">PowerPoint</option><option value="pdf">PDF</option></select></label><button type="button" data-refresh>Check again</button><button type="button" data-facts>Review repeated facts</button></div>
 <div class="pfSummary" role="status" aria-live="polite"></div><p class="pfNavigation" role="status" hidden></p><ol aria-label="Preflight findings"></ol><p class="pfEmpty" hidden>No findings in the checks performed. This is not a validation of the deck.</p>
 <details><summary>What is checked and what is not</summary><ul></ul></details>`;
  document.body.append(dialog);
  const feedback=dialog.querySelector('.pfNavigation'),summary=dialog.querySelector('.pfSummary'),list=dialog.querySelector('ol'),empty=dialog.querySelector('.pfEmpty'),format=dialog.querySelector('select');
  const add=(parent,tag,copy,className)=>{const node=document.createElement(tag);node.textContent=copy;if(className)node.className=className;parent.append(node);return node};
  function render(){
   feedback.hidden=true;feedback.textContent='';
   let report;
   try{report=inspect(format.value)}catch{summary.textContent='Could not inspect this deck. Try again.';list.replaceChildren();empty.hidden=true;return}
   summary.replaceChildren();list.replaceChildren();
   add(summary,'span',report.checked.slides+' '+(report.checked.slides===1?'slide':'slides')+' checked');
   add(summary,'strong',report.summary.warning+' '+(report.summary.warning===1?'warning':'warnings'),'pfWarning');
   add(summary,'span',report.summary.info+' '+(report.summary.info===1?'advisory':'advisories'),'pfInfo');
   empty.hidden=report.issues.length!==0;
   for(const issue of report.issues){
    const item=add(list,'li','');item.dataset.issueId=issue.id;
    const place=issue.slideNumber===null?'Deck':'Slide '+issue.slideNumber+(issue.hidden?' (hidden)':'');
    const meta=add(item,'div','', 'pfMeta');add(meta,'strong',issue.severity==='warning'?'Warning':'Advisory',issue.severity==='warning'?'pfWarning':'pfInfo');meta.append(' · '+place);
    add(item,'h3',issue.message);add(item,'p',issue.action);
    if(issue.slideIndex!==null){
     const visit=add(item,'button','Go to slide '+issue.slideNumber+(issue.objectId.startsWith('block:')||issue.objectId.startsWith('overlay:')?' · select object':''));visit.type='button';
     visit.onclick=()=>{if(jump(issue))dialog.close();else{feedback.hidden=false;feedback.textContent='Cannot navigate safely. Finish or discard any edits, then check again.'}};
    }
   }
   const limits=dialog.querySelector('details ul');limits.replaceChildren();for(const message of report.limitations)add(limits,'li',message);
  }
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  const facts=dialog.querySelector('[data-facts]');facts.hidden=typeof openFacts!=='function';facts.onclick=()=>openFacts?.(dialog);
  dialog.querySelector('[data-refresh]').onclick=render;format.onchange=render;
  dialog.addEventListener('close',()=>{dialog.remove();if(opener?.isConnected&&document.activeElement===document.body)opener.focus()},{once:true});
  render();dialog.showModal();format.focus();
 }
 globalThis.ChartformDeckPreflightUI=Object.freeze({open});
})();
