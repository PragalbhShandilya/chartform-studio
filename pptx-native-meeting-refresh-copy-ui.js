// Dedicated local original-copy review. The existing read-only planner and
// its UI remain separate; no workspace graph, provider or file overwrite.
(function(root){
'use strict';
const route='meeting-copy';
const onRoute=()=>location.search==='?revise='+route && location.hash==='#studio';
document.getElementById('copyPptxMeetingPlan')?.addEventListener('click',()=>{
  document.getElementById('projectActions')?.hidePopover();
  const url=new URL(location.href);
  url.search='?revise='+route;
  url.hash='studio';
  root.open(url.href,'_blank','noopener,noreferrer');
});
if(!onRoute())return;

const d=document.createElement('dialog');
d.id='meetingNativeCopyReview';
d.className='known-wb-dialog wide-report-dialog';
d.setAttribute('aria-labelledby','meetingNativeCopyTitle');
// Constant markup only. File-derived content is inserted as plain text below.
d.innerHTML=`<style>
#meetingNativeCopyReview{width:min(814px,calc(100vw - 24px));padding:clamp(12px,3vw,24px);background:#17171a;color:#f6f6f8;border:1px solid #393940;border-radius:18px;font-size:14px;line-height:1.45;gap:14px}
#meetingNativeCopyReview::backdrop{background:#000a}
#meetingNativeCopyReview :is(header,footer,.mrPair){display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
#meetingNativeCopyReview header{align-items:flex-start}
#meetingNativeCopyReview :is(h2,h3,p){margin:0;letter-spacing:normal}
#meetingNativeCopyReview h2{font-size:clamp(18px,3vw,22px);font-weight:600}
#meetingNativeCopyReview h3,#meetingNativeCopyReview legend{font-size:15px;font-weight:600;color:white;padding:0}
#meetingNativeCopyReview :is(p,small,summary){color:#c0c0c9;font-size:13px}
#meetingNativeCopyReview fieldset,#meetingNativeCopyReview section{min-width:0;margin:0 0 18px;padding:0;border:0}
#meetingNativeCopyReview legend{margin-bottom:8px}
#meetingNativeCopyReview :is(button,select,input,textarea){box-sizing:border-box;min-width:0;max-width:100%;height:auto;font:inherit;border-radius:9px;padding:9px 11px;background:#25252b;color:inherit;border:1px solid #414149}
#meetingNativeCopyReview :is(select,input,textarea){display:block;margin-top:5px;width:100%;background:#101012}
#meetingNativeCopyReview :is(select,button,summary,input[type=file]){cursor:pointer}
#meetingNativeCopyReview select{appearance:auto;background-image:none}
#meetingNativeCopyReview input[type=file]{font-size:13px;padding:7px}
#meetingNativeCopyReview textarea{resize:vertical;min-height:112px;white-space:pre-wrap}
#meetingNativeCopyReview [data-mr=close]{font-size:22px;line-height:1;width:36px;flex:none;padding:6px}
#meetingNativeCopyReview :is([data-mr=review],[data-mr=download]){color:#111;background:white;font-weight:600;flex:none}
#meetingNativeCopyReview :disabled{opacity:.56;cursor:default}
#meetingNativeCopyReview .mrGrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:8px 0}
#meetingNativeCopyReview .mrTwo{grid-template-columns:repeat(2,minmax(0,1fr))}
#meetingNativeCopyReview label{min-width:0;font-size:13px;color:#e5e5eb}
#meetingNativeCopyReview .mrCheck{display:flex;align-items:flex-start;gap:9px;margin-top:13px}
#meetingNativeCopyReview input[type=checkbox]{appearance:auto;width:16px;height:16px;flex:none;padding:0;margin:2px 0}
#meetingNativeCopyReview summary{margin:9px 0;text-decoration:underline;text-underline-offset:3px}
#meetingNativeCopyReview pre{white-space:pre-wrap;overflow-wrap:anywhere;color:#eee;font:13px/1.5 ui-monospace,monospace}
#meetingNativeCopyReview footer{border-top:1px solid #38383e;padding-top:12px}
#meetingNativeCopyReview [data-mr=status]{font-size:13px}
#meetingNativeCopyReview [data-mr=status][data-hold]{color:#ffd298}
#meetingNativeCopyReview article{background:#222227;border-radius:11px;margin:10px 0;padding:13px}
#meetingNativeCopyReview article p{margin-top:5px}
#meetingNativeCopyReview .mrRow{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(0,1fr);gap:6px;align-items:baseline;padding:10px 0;border-top:1px solid #393941;font-variant-numeric:tabular-nums}
#meetingNativeCopyReview .mrRow small{text-align:right}
#meetingNativeCopyReview .mrRow b{font-weight:600}
#meetingNativeCopyReview [data-ledger=lines]{max-height: min(48vh,430px);overflow:auto;overscroll-behavior:contain;scrollbar-gutter:stable;padding:2px;outline:none}
#meetingNativeCopyReview [data-ledger=lines]:focus-visible{outline:2px solid #849cff}
#meetingNativeCopyReview [data-ledger=lines] article{margin:6px 0;padding:10px;overflow-wrap:anywhere}
#meetingNativeCopyReview [data-ledger=lines] pre{margin:6px 0;overflow-wrap:anywhere;white-space:pre-wrap}
#meetingNativeCopyReview [data-ledger=lines] textarea{min-height:76px}
#meetingNativeCopyReview [data-ledger=lines] details{margin:4px 0}
#meetingNativeCopyReview [data-ledger=lines] input[type=checkbox]{margin-top:4px}
#meetingNativeCopyReview [data-ledger=excerpt] pre{border:1px solid #414149;border-radius:8px;padding:10px}
#meetingNativeCopyReview [data-ledger=review],#meetingNativeCopyReview [data-ledger=use]{font-weight:600}
#meetingNativeCopyReview [data-ledger=lines] [data-ledger-status=held],#meetingNativeCopyReview [data-ledger=lines] [data-ledger-status=conflict]{color:#ffd298}
#meetingNativeCopyReview [data-mr=result] code{font-size:12px;overflow-wrap:anywhere;white-space:pre-wrap}
@media(max-width:620px){
 #meetingNativeCopyReview .mrGrid{grid-template-columns:1fr}
 #meetingNativeCopyReview footer{display:grid;gap:8px}
 #meetingNativeCopyReview footer .mrPair{flex-wrap:wrap}
 #meetingNativeCopyReview .mrRow{grid-template-columns:1fr 1fr}
 #meetingNativeCopyReview .mrRow small{grid-column:1/-1;text-align:left}
 #meetingNativeCopyReview :is(select,input[type=text],textarea){font-size:16px}
}
</style>
<header><div><h2 id="meetingNativeCopyTitle">Revise cover, chart &amp; callout</h2>
<p>Use one original, one local workbook and three exact instructions. Review every change before downloading one separate PowerPoint copy.</p></div>
<button data-mr="close" type="button" aria-label="Close copy review">×</button></header>
<div class="wide-report-body">
<fieldset><legend>Original files</legend>
<div class="mrGrid mrTwo">
<label>PowerPoint · up to 8 MiB<input data-mr="deck" type="file" accept=".pptx"><small data-mr="deckHint"></small></label>
<label>Excel · up to 2 MiB<input data-mr="workbook" type="file" accept=".xlsx"><small data-mr="workbookHint"></small></label>
</div></fieldset>
<fieldset><legend>Meeting notes</legend>
<p>Use exactly three instructions. The slide numbers, names and periods must match your files.</p>
<details><summary>See the required wording</summary><pre>Slide 1: Change title from "FY2025 results" to "FY2026 results".
Slide 2: Refresh "Revenue" from sheet "Monthly" by "Month" in USD millions for FY2026.
Slide 3: Update the "Mar" callout using slide 2 (FY2025 to FY2026).</pre>
<p>The original callout in this example must read “Revenue — Mar: 5 USD millions (FY2025)” if March was 5. The new figure must come from Excel.</p></details>
<div class="mrGrid mrTwo">
<label>Notes source<select data-mr="mode"><option value="file">Upload a file</option><option value="paste">Paste text</option><option value="ledger-file">Full minutes file</option><option value="ledger-paste">Full minutes paste</option></select></label>
<label data-mr="fileBox"><span data-mr="fileLabel">UTF-8 text · up to 6,000 characters</span><input type="file" data-mr="notes" accept=".txt,.md"></label></div>
<label hidden data-mr="pasteBox"><span data-mr="pasteLabel">Paste all three instructions · up to 6,000 characters</span><textarea data-mr="paste" spellcheck="false" autocomplete="off"></textarea></label>
</fieldset>
<fieldset><legend>Slide targets</legend>
<p>Choose three different visible slides. The cover and callout must each have a single supported text target.</p>
<div class="mrGrid">
<label>Cover title<select data-mr="titleSlide"></select></label>
<label>Single-series chart<select data-mr="chartSlide"></select></label>
<label>Body callout<select data-mr="bodySlide"></select></label>
</div></fieldset>
<fieldset><legend>Workbook and reporting period</legend>
<p>Use a values-only worksheet with two columns, General numbers and one row per chart category. Up to 200 rows.</p>
<div class="mrGrid">
<label>Worksheet<select data-mr="sheet"></select></label>
<label>Column A · category<select data-mr="key"></select></label>
<label>Column B · metric<select data-mr="metric"></select></label>
</div>
<div class="mrGrid mrTwo">
<label>Chart and Excel currency<select data-mr="currency"></select></label>
<label>Chart and Excel scale<select data-mr="scale"></select></label>
<label>Original period<input data-mr="oldPeriod" type="text" placeholder="FY2025" autocomplete="off"></label>
<label>New period in Excel<input data-mr="period" type="text" placeholder="FY2026" autocomplete="off"></label>
</div>
<label class="mrCheck"><input type="checkbox" data-mr="confirmed">I checked the periods and verified that the chart and workbook use the same currency and scale.</label>
</fieldset>
<section data-ledger="panel" hidden aria-labelledby="meetingLedgerHeading">
<h3 id="meetingLedgerHeading" tabindex="-1">Review meeting lines</h3>
<p>Choose what belongs in this copy. Unsupported lines are not interpreted. Rewrite using the exact supported wording.</p>
<p data-ledger="source" style="overflow-wrap:anywhere"></p><p data-ledger="count" role="status" aria-live="polite"></p>
<div data-ledger="lines" tabindex="0" role="region" aria-label="Original physical meeting lines"></div>
<label class="mrCheck"><input type="checkbox" data-ledger="all">I confirmed every nonblank line for this copy.</label>
<label class="mrCheck"><input type="checkbox" data-ledger="authored">I confirm the final literal instructions and separately authored wording.</label>
<button type="button" data-ledger="review" disabled>Review excerpt</button>
<section data-ledger="excerpt" hidden aria-labelledby="meetingLedgerExcerptTitle"><h3 id="meetingLedgerExcerptTitle" tabindex="-1">Reviewed instruction excerpt</h3><div data-ledger="excerptContent"></div><button type="button" data-ledger="use" disabled>Use reviewed excerpt</button></section>
</section>
<p data-ledger="handoff" hidden role="status"></p>
<section data-mr="result" tabindex="-1" aria-label="Proposed changes" hidden></section>
</div>
<footer><div data-mr="status" role="status" aria-live="polite"></div><div class="mrPair"><button type="button" data-mr="cancel" hidden>Cancel</button><button data-mr="review" type="button">Review changes</button><button type="button" data-mr="download" hidden disabled>Download verified copy</button></div></footer>`;

const q=name=>d.querySelector('[data-mr="'+name+'"]');
const lq=name=>d.querySelector('[data-ledger="'+name+'"]');const fullMode=()=>['ledger-file','ledger-paste'].includes(q('mode').value),pastedMode=()=>['paste','ledger-paste'].includes(q('mode').value);
const controls=Array.from(d.querySelectorAll('select[data-mr],input[data-mr],textarea[data-mr],button[data-mr]'));
const slots=['titleSlide','chartSlide','bodySlide'];
const output=q('result'),status=q('status'),confirmBasis=q('confirmed');
function options(name,items){
  const select=q(name);
  select.replaceChildren(new Option('Choose…',''));
  for(const item of items)select.add(new Option(item.label??item,item.value??item));
  select.disabled=!items.length;
}
for(const key of [...slots,'sheet'])options(key,[]);
options('key',['Month','Region','Product','Category']);
options('metric',['Revenue','Cost','Sales','Profit','Expenses','Net income','Operating income','Gross profit']);
options('currency',['USD','EUR','GBP','INR']);
options('scale',['units','thousands','millions','billions']);

const owner={state,deck:slideDeck,entry:slideDeck[activeSlide],slide:activeSlide,version:explicitSortStateVersion};
const project=crypto.randomUUID(),controller=new AbortController();
let closed=false,revision=1,interval,job=null,receipt=null,copying=false,copySignature=null,downloadURL=null,reviewer=null,zipLoad=null,ledgerAPI=null,ledgerSnapshot=null,ledgerDraft=null,ledgerPlan=null,ledgerBusy=false,ledgerApproval=null,ledgerDecisionSignature=null,ledgerSerial=0;
const catalogs={deck:null,workbook:null},tickets={deck:0,workbook:0};
function live(){
  return !closed && d.open && d.isConnected && onRoute() && controls.every(el=>d.contains(el)) &&
    owner.state===state && owner.deck===slideDeck && owner.slide===activeSlide && owner.entry===slideDeck[activeSlide] &&
    owner.version===explicitSortStateVersion && !editingInfoChart && !assistantRequest && !hasFormulaDrafts() && !hasWorkingDataDraft();
}
function selected(key){const files=q(key).files;return files?.length===1?files[0]:null}
function signature(){return JSON.stringify(controls.map(el=>el.type==='checkbox'?el.checked:el.value))}
function current(snapshot){
  return live() && snapshot.revision===revision && snapshot.signature===signature() &&
    snapshot.deck===selected('deck') && snapshot.workbook===selected('workbook') &&
    snapshot.noteFile===selected('notes') && catalogs.deck===snapshot.deck && catalogs.workbook===snapshot.workbook;
}
// The dedicated copy reviewer receives a private current File binding. A
// local vendor script is loaded only after the user explicitly starts review.
function localZip(){if(root.JSZip)return Promise.resolve(root.JSZip);if(!zipLoad)zipLoad=new Promise((ok,no)=>{const src=document.querySelector('script[data-pptx-src]')?.dataset.pptxSrc;if(!src)return no(Error('Local PPTX library unavailable.'));const url=new URL(src,location.href);if(url.origin!==location.origin)return no(Error('Local PPTX library unavailable.'));const script=document.createElement('script');script.src=url.href;script.onload=()=>{script.remove();root.JSZip?ok(root.JSZip):no(Error('Local PPTX library unavailable.'))};script.onerror=()=>{script.remove();no(Error('Local PPTX library unavailable.'))};document.head.append(script)}).catch(e=>{zipLoad=null;throw e});return zipLoad}
function readOwner(){const snapshot=job||receipt?.snapshot;if(!snapshot||!current(snapshot)||copying&&JSON.stringify(selectedApproval())!==copySignature)throw Error('Review changed');const {deck,workbook,notes,scope}=snapshot;return {deck,workbook,notes,scope}}
function selectedApproval(){const checks=[...output.querySelectorAll('[data-copy-id]')];return {approveAll:output.querySelector('[data-copy=whole]')?.checked===true,approveUnchanged:output.querySelector('[data-copy=unchanged]')?.checked===true,approveOtherText:output.querySelector('[data-copy=other]')?.checked===true,selectedIds:checks.filter(x=>x.checked).map(x=>x.dataset.copyId)}}
function ready(){const a=selectedApproval(),ids=receipt?.plan.candidates.map(x=>x.id)||[];return !!receipt&&!copying&&!job&&current(receipt.snapshot)&&a.approveAll&&a.approveUnchanged&&a.approveOtherText&&ids.length===a.selectedIds.length&&ids.every((id,i)=>id===a.selectedIds[i])}
function syncApproval(){q('download').disabled=!ready()}
function message(text,hold=false){
  status.textContent=text;
  status.toggleAttribute('data-hold',hold);
}
function ledgerDecisions(){if(!ledgerDraft)return [];return ledgerDraft.lines.filter(x=>x.status!=='blank').map(line=>{const row=lq('lines').querySelector('[data-ledger-line="'+line.line+'"]'),act=row?.querySelector('[data-ledger-action]')?.value;return {line:line.line,action:act||'',authored:act==='rewrite'?row.querySelector('[data-ledger-authored]').value:null,confirmed:row?.querySelector('[data-ledger-confirm]')?.checked===true}})}
function ledgerCurrent(){return !!ledgerSnapshot&&fullMode()&&current(ledgerSnapshot)}
function ledgerSync(){const choices=ledgerDecisions(),remaining=choices.filter(c=>!c.action||!c.confirmed||c.action==='rewrite'&&!c.authored.trim()).length;const conflict=ledgerDraft?.lines.filter(x=>x.conflict).length||0;
 lq('count').textContent=ledgerDraft?remaining+' of '+choices.length+' nonblank lines need decisions'+(conflict?' · '+conflict+' conflicting target lines':''):'';
 lq('review').disabled=ledgerBusy||!ledgerCurrent()||!ledgerDraft||!!ledgerPlan||!!remaining||!lq('all').checked||!lq('authored').checked;
 lq('use').disabled=ledgerBusy||!ledgerPlan||!ledgerCurrent()||!ledgerAPI?.isCurrent(ledgerPlan)||JSON.stringify(choices)!==ledgerDecisionSignature||!lq('all').checked||!lq('authored').checked;
}
function retireLedger(){ledgerSerial++;if(ledgerApproval){ledgerApproval.confirmAllDispositions=false;ledgerApproval.confirmAuthoredExcerpt=false}ledgerAPI?.cancel();ledgerAPI=ledgerSnapshot=ledgerDraft=ledgerPlan=ledgerApproval=ledgerDecisionSignature=null;ledgerBusy=false;lq('panel').hidden=true;lq('lines').replaceChildren();lq('excerpt').hidden=true;lq('excerptContent').replaceChildren();lq('all').checked=lq('authored').checked=false;lq('use').disabled=lq('review').disabled=true;lq('count').textContent=lq('source').textContent='';}
function syncNoteMode(){const full=fullMode(),pasted=pastedMode();q('fileBox').hidden=pasted;q('pasteBox').hidden=!pasted;q('fileLabel').textContent=full?'Full UTF-8 notes · up to 64 KiB / 100 lines':'UTF-8 text · up to 6,000 characters';q('pasteLabel').textContent=full?'Paste full minutes · up to 64 KiB / 100 lines':'Paste all three instructions · up to 6,000 characters';q('review').textContent=full?'Read meeting lines':'Review changes'}
function invalidate(text='Selections changed. Review again.',hold=false){
  revision++;retireLedger();lq('handoff').hidden=true;lq('handoff').textContent='';
  reviewer?.cancel();
  reviewer=null;copying=false;copySignature=null;job=receipt=null;
  q('download').hidden=true;q('download').disabled=true;
  output.hidden=true;
  output.replaceChildren();
  confirmBasis.checked=false;
  q('cancel').hidden=true;
  q('review').textContent=fullMode()?'Read meeting lines':'Review changes';
  q('review').disabled=false;
  message(text,hold);
}
function clearCatalog(key){
  tickets[key]++;
  catalogs[key]=null;
  for(const name of key==='deck'?slots:['sheet'])options(name,[]);
  q(key+'Hint').textContent='';
}
async function load(key){
  clearCatalog(key);
  const ticket=tickets[key],file=selected(key),hint=q(key+'Hint'),deck=key==='deck';
  if(!file)return;
  const fresh=()=>live() && tickets[key]===ticket && selected(key)===file;
  hint.textContent='Reading locally…';
  try{
    if(!file.size || file.size>(deck?8:2)*1024*1024 || !(deck?/\.pptx$/i:/\.xlsx$/i).test(file.name))throw Error();
    if(deck){
      const {slides}=await PptxImport.inspect(file,{visibleOnly:true});
      if(!fresh())return;
      const choices=slides.filter(x=>!x.hidden&&Number.isInteger(x.index)&&x.index>=1&&x.index<=30&&!/^Hidden in original|^Invalid slide visibility/.test(x.error||''));
      const charts=choices.filter(x=>x.project&&!x.project.skipPresentation&&x.project.headers?.length===2);
      if(!charts.length || choices.length<3)throw Error();
      const target=x=>({label:'Slide '+x.index+(x.title?' · '+x.title:''),value:String(x.index)});
      options('chartSlide',charts.map(target));
      for(const k of ['titleSlide','bodySlide'])options(k,choices.filter(x=>!x.project&&x.nativeFrameCount===0).map(target));
      hint.textContent=slides.length+' slides · eligibility checked during review';
    }else{
      const {sheets}=await PptxNativeWorkbook.inspect(file);
      if(!fresh())return;
      const visible=sheets.filter(x=>x.selectable);
      if(!visible.length)throw Error();
      options('sheet',visible.map(x=>x.name));
      hint.textContent=visible.length+' visible worksheet'+(visible.length===1?'':'s');
    }
    catalogs[key]=file;
  }catch{
    if(fresh())hint.textContent=deck?'Use a PPTX with 3–30 slides and a supported native chart.':'Choose an XLSX with a visible worksheet.';
  }
}

function append(parent,tag,text){
  const el=document.createElement(tag);
  if(text!==undefined)el.textContent=text;
  parent.append(el);
  return el;
}
function show(review,snapshot){
  const plan=review.proof,{source,scope}=plan,actions=review.candidates,title=actions[0],callout=actions.at(-1);
  const fragment=document.createDocumentFragment();
  append(fragment,'h3','Proposed changes · '+actions.length);
  append(fragment,'p',scope.oldPeriod+' → '+scope.sourcePeriod+' · '+scope.chartUnit+' · '+scope.sheet);
  function approval(parent,id,label){const wrap=append(parent,'label');wrap.className='mrCheck';const check=append(wrap,'input');check.type='checkbox';if(id.startsWith('gate:'))check.dataset.copy=id.slice(5);else check.dataset.copyId=id;append(wrap,'span',label)}
  function textChange(action,name){
    const block=append(fragment,'article');
    append(block,'strong','Slide '+action.target.slideNumber+' · '+name);
    append(block,'p','Before · '+action.before);
    append(block,'div','After · '+action.after);
    append(block,'p','Shape '+action.target.shapeId+' · note line '+action.evidence.line+
      (action.sourceCell?' · Excel '+action.sourceCell+' → chart '+action.targetCell:''));
    approval(block,action.id,'Approve this '+name.toLowerCase()+' change');
  }
  textChange(title,'Cover');
  const chart=append(fragment,'article');
  append(chart,'strong','Slide '+source.frame.slideNumber+' · '+scope.metric+' in '+scope.chartUnit);
  append(chart,'p',source.summary.changed+' changed · '+source.summary.unchanged+' unchanged · frame '+
    source.frame.frameId+' · note line '+actions[1].evidence.line);
  append(chart,'p','Excel '+scope.sheet+' → embedded '+source.mapping.formula);
  for(const row of source.rows){
    const line=append(chart,'div');
    line.className='mrRow';
    append(line,'span',row.category);
    const unchanged=row.before===row.after;
    append(line,unchanged?'span':'b',unchanged?row.before+' · unchanged':row.before+' → '+row.after);
    append(line,'small','Excel '+row.sourceCell+' → chart '+row.targetCell);
    if(!unchanged)approval(chart,actions.find(x=>x.kind==='seriesValue'&&x.rowIndex===row.rowIndex).id,'Approve '+row.category+' value change');
  }
  textChange(callout,'Callout');
  const gates=append(fragment,'article');append(gates,'h3','Confirm the whole separate copy');
  append(gates,'p','Existing slide geometry is preserved. This review does not check rendered fit, overlaps or automatically reflow text. Review the resulting slides in PowerPoint or presentation view.');
  approval(gates,'gate:unchanged','I reviewed the unchanged source rows.');
  approval(gates,'gate:other','I understand all other original text and layout are retained unchanged.');
  approval(gates,'gate:whole','Approve the complete separate PowerPoint copy.');
  const details=append(fragment,'details');
  append(details,'summary','Check instructions, label evidence and SHA-256');
  for(const action of [title,actions[1],callout]){
    append(details,'p','Line '+action.evidence.line+' · '+action.evidence.raw);
  }
  for(const label of source.labels){
    const role={valAx:'Value axis',catAx:'Category axis',chart:'Chart title',slideText:'Slide text'}[label.role];
    append(details,'p',role+' · '+label.text+(label.basis==='matching'?' · matches units':' · no unit stated'));
  }
  append(details,'p',source.identity.chartPart+' · series '+source.mapping.seriesId+' · '+source.identity.workbookPart);
  for(const key of ['deck','workbook','notes']){
    append(details,'p',({deck:'Original PowerPoint SHA-256',workbook:'Workbook SHA-256',notes:'Notes SHA-256'})[key]);
    append(details,'code',plan.hashes[key]);
  }
  append(details,'p','Review fingerprint');
  append(details,'code',plan.witness);
  output.replaceChildren(fragment);
  output.hidden=false;
  output.focus({preventScroll:true});
  output.scrollIntoView({block:'start'});
}
function explain(reason){
  if(reason==='chart-basis'||reason==='chart-label-structure')return 'Check the chart titles, units, number formats and source note. Use plain labels with the same full currency and scale.';
  if(reason==='basis')return 'Use two increasing periods such as FY2025 and FY2026.';
  if(reason==='title-mismatch')return 'The original title must match the note exactly and start with the original period.';
  if(reason.startsWith('callout')||reason==='body-scope')return 'Check the callout wording, old value and reporting period. Choose a single body paragraph for a category that changed.';
  if(reason.includes('instruction')||reason==='incomplete-notes'||reason==='unselected-slide')return 'Check all three instructions against the example, selected slides, worksheet and periods.';
  if(['series-mismatch','source-schema','schema','coverage'].includes(reason))return 'Check column A, column B and the series name. Each chart category must appear exactly once.';
  return 'Couldn’t verify all three targets. Check native placeholders, plain chart labels, exact note wording and values-only General cells.';
}
function showLedger(draft){const box=lq('lines');box.replaceChildren();const fragment=document.createDocumentFragment();
 for(const line of draft.lines){const row=append(fragment,'article');row.dataset.ledgerLine=line.line;const badge=append(row,'strong','Line '+line.line+' · '+(line.status==='blank'?'Blank':line.conflict?'Conflicting target':line.status==='candidate-literal'?'Literal candidate':'Unresolved'));badge.dataset.ledgerStatus=line.conflict?'conflict':line.status;append(row,'pre',line.raw);
  const evidence=append(row,'details');append(evidence,'summary','Original byte evidence');append(evidence,'p','UTF-8 bytes ['+line.byteStart+', '+line.byteEnd+') · '+line.lineEnding+' · next byte '+line.nextByteStart);
  if(line.status==='blank')continue;
  const label=append(row,'label','Disposition for line '+line.line),sel=append(label,'select');sel.dataset.ledgerAction='';sel.add(new Option('Choose…',''));if(line.status==='candidate-literal'&&!line.conflict)sel.add(new Option('Include verbatim','include'));sel.add(new Option('Not an instruction for this copy','ignore'));sel.add(new Option('Write a new literal instruction','rewrite'));
  const wrap=append(row,'label','New user-authored instruction for line '+line.line);wrap.dataset.ledgerRewrite='';wrap.hidden=true;const authored=append(wrap,'textarea');authored.dataset.ledgerAuthored='';authored.maxLength=400;authored.spellcheck=false;authored.autocomplete='off';
  const confirm=append(row,'label');confirm.className='mrCheck';const cb=append(confirm,'input');cb.type='checkbox';cb.dataset.ledgerConfirm='';cb.disabled=true;append(confirm,'span','Confirm this line’s disposition');
 }
 box.append(fragment);lq('source').textContent='Original notes SHA-256 '+draft.source.rawSHA256+' · '+draft.source.size+' UTF-8 bytes · '+(draft.source.bomBytes?'Initial BOM preserved':'No BOM');lq('panel').hidden=false;lq('excerpt').hidden=true;lq('all').checked=lq('authored').checked=false;ledgerSync();
}
async function readLedger(snapshot){
 retireLedger();ledgerSnapshot=snapshot;const token=ledgerSerial,origin=document.activeElement;ledgerBusy=true;q('review').disabled=true;q('cancel').hidden=false;message('Reading exact original meeting lines locally…');
 try{await localZip();if(token!==ledgerSerial||!ledgerCurrent())return;
  const owner=()=>{if(token!==ledgerSerial||!ledgerCurrent())throw Error('stale-ledger');return {session:project,revision:snapshot.revision,notes:snapshot.notes,deck:snapshot.deck,workbook:snapshot.workbook,scope:snapshot.scope}};
  ledgerAPI=root.ChartformMeetingActionLedger.createSession(owner);const draft=await ledgerAPI.preview();if(token!==ledgerSerial||!ledgerCurrent())return;
  ledgerBusy=false;q('review').disabled=false;q('cancel').hidden=true;
  if(draft.status!=='review-required-ledger')return invalidate('Held: choose bounded UTF-8 minutes and the exact verified native scope.',true);
  ledgerDraft=draft;showLedger(draft);message('Classify every nonblank line. No instructions have been applied.');if(document.activeElement===origin){d.querySelector('#meetingLedgerHeading').focus({preventScroll:true});lq('panel').scrollIntoView({block:'start'})}
 }catch{if(token===ledgerSerial)invalidate('Meeting lines could not be verified.',true)}
}
async function reviewLedger(event){
 if(!event.isTrusted||lq('review').disabled||ledgerBusy||!ledgerCurrent())return;
 const token=ledgerSerial,snapshot=ledgerSnapshot,choices=ledgerDecisions(),sig=JSON.stringify(choices),origin=document.activeElement;ledgerApproval={confirmAllDispositions:lq('all').checked,confirmAuthoredExcerpt:lq('authored').checked};ledgerBusy=true;q('review').disabled=true;q('cancel').hidden=false;ledgerSync();message('Checking reviewed excerpt against the original and Excel…');
 try{const plan=await ledgerAPI.review(ledgerDraft,choices,ledgerApproval);if(token!==ledgerSerial||ledgerSnapshot!==snapshot||!ledgerCurrent())return;ledgerBusy=false;q('review').disabled=false;q('cancel').hidden=true;
  if(plan.status!=='reviewed-instruction-excerpt'||sig!==JSON.stringify(ledgerDecisions())||!lq('all').checked||!lq('authored').checked||!ledgerAPI.isCurrent(plan))return invalidate('Held: re-read the minutes and resolve every line using the exact supported instructions. No changes made.',true);
  ledgerPlan=plan;ledgerDecisionSignature=sig;const box=lq('excerptContent');box.replaceChildren();append(box,'p','Original notes SHA-256 '+plan.source.rawSHA256+' · '+(plan.source.bomBytes?'BOM preserved':'No BOM'));append(box,'pre',plan.excerpt);append(box,'p','Reviewed excerpt SHA-256 '+plan.excerptSHA256);
  for(const x of plan.selected)append(box,'p','Original line '+x.line+' · bytes ['+x.byteStart+', '+x.byteEnd+') · '+(x.origin==='user-authored'?'New user-authored wording':'Verbatim'));
  append(box,'p','This is an excerpt, not approval to change or export. The native copy needs a fresh review.');lq('excerpt').hidden=false;ledgerSync();message('Reviewed excerpt ready. No copy has been created.');if(document.activeElement===origin){d.querySelector('#meetingLedgerExcerptTitle').focus({preventScroll:true});lq('excerpt').scrollIntoView({block:'start'})}
 }catch{if(token===ledgerSerial)invalidate('Excerpt verification failed. No changes made.',true)}
}
function useLedger(event){if(!event.isTrusted||lq('use').disabled||!ledgerCurrent()||!ledgerPlan||!ledgerAPI?.isCurrent(ledgerPlan)||JSON.stringify(ledgerDecisions())!==ledgerDecisionSignature||!lq('all').checked||!lq('authored').checked)return;const {excerpt,source,excerptSHA256}=ledgerPlan;
 // Deliberate handoff only; retire transcript, create an ordinary native
 // paste draft with a new monotonic revision and no prior approvals.
 invalidate('Reviewed excerpt inserted. Confirm the basis and review the three files again.');
 q('mode').value='paste';q('notes').value='';q('paste').value=excerpt;syncNoteMode();lq('handoff').textContent='Original notes SHA-256 '+source.rawSHA256+' · reviewed excerpt SHA-256 '+excerptSHA256+' · no copy approval.';lq('handoff').hidden=false;q('paste').focus({preventScroll:true});q('paste').scrollIntoView({block:'center'});
}
function ledgerChanged(event){const el=event.target,row=el.closest('[data-ledger-line]');if(!row&&!el.matches('[data-ledger=all],[data-ledger=authored]'))return false;
 if(ledgerBusy||ledgerPlan){invalidate('Meeting decisions changed. Read the original lines again.');return true}
 if(row){const act=row.querySelector('[data-ledger-action]'),cb=row.querySelector('[data-ledger-confirm]'),auth=row.querySelector('[data-ledger-rewrite]');if(act&&cb&&auth){if(el===act){auth.hidden=act.value!=='rewrite';if(auth.hidden)auth.querySelector('textarea').value='';cb.checked=false;cb.disabled=!act.value}else if(el.matches('[data-ledger-authored]'))cb.checked=false;lq('all').checked=lq('authored').checked=false}}
 ledgerSync();return true
}
async function review(){
  if(!live()||job||ledgerBusy)return;
  const v=k=>q(k).value;
  const deck=selected('deck'),workbook=selected('workbook'),noteFile=selected('notes');
  const pasted=pastedMode(),full=fullMode();
  const stop=text=>message(text,true);
  if(!deck||!workbook||deck!==catalogs.deck||workbook!==catalogs.workbook)return stop('Choose a supported PowerPoint and Excel file first.');
  if(pasted?(!v('paste').trim()||(full?new TextEncoder().encode(v('paste')).length>65536:v('paste').length>6000)):!noteFile)return stop(full?'Provide bounded TXT/MD full minutes, up to 64 KiB.':'Provide a TXT or MD file or paste up to 6,000 characters.');
  if(!slots.every(v)||new Set(slots.map(v)).size!==3)return stop('Choose a distinct slide for each target.');
  if(!['sheet','key','metric','currency','scale','oldPeriod','period'].every(v))return stop('Complete the worksheet, units and periods.');
  if(!confirmBasis.checked)return stop('Check the currency, scale and periods against both files.');
  const unit=v('currency')+' '+v('scale');
  const scope=JSON.stringify({project,revision,titleSlide:Number(v('titleSlide')),chartSlide:Number(v('chartSlide')),
    bodySlide:Number(v('bodySlide')),sheet:v('sheet'),metric:v('metric'),key:v('key'),chartUnit:unit,sourceUnit:unit,
    oldPeriod:v('oldPeriod'),chartPeriod:v('period'),sourcePeriod:v('period'),confirmed:true});
  reviewer?.cancel();reviewer=null;
  const snapshot={deck,workbook,noteFile,notes:pasted?new File([v('paste')],'pasted-notes.txt'):noteFile,
    signature:signature(),revision,scope};
  if(full){readLedger(snapshot);return}
  job=snapshot;receipt=null;
  output.hidden=true;output.replaceChildren();
  q('review').disabled=true;q('cancel').hidden=false;
  message('Verifying the three files and all chart rows…');
  try{
    const Zip=await localZip();if(job!==snapshot||!current(snapshot))return;
    reviewer=root.PptxNativeMeetingRefreshCopy.createCopyReviewer(readOwner,{JSZip:Zip});
    const plan=await reviewer.preview();
    if(job!==snapshot)return;
    if(!current(snapshot))return invalidate();
    if(plan.status!=='review-required')return invalidate(explain(plan.reason),true);
    show(plan,snapshot);
    receipt={plan,snapshot};
    job=null;
    q('cancel').hidden=true;
    q('review').disabled=false;
    q('review').textContent='Recheck files';
    q('download').hidden=false;syncApproval();
    message('Review every change and approve the separate copy. Originals unchanged.');
  }catch{if(job===snapshot)invalidate('Review unavailable. No changes made.',true)}
}

async function download(){
  if(!ready()||!reviewer)return;
  const receiptNow=receipt,snapshot=receiptNow.snapshot,approved=selectedApproval(),signature=JSON.stringify(approved),api=reviewer;
  copying=true;copySignature=signature;job=snapshot;q('review').disabled=true;q('download').disabled=true;q('cancel').hidden=false;
  message('Verifying all four native package parts before copying…');
  const fresh=()=>job===snapshot&&receipt===receiptNow&&copying&&current(snapshot)&&JSON.stringify(selectedApproval())===signature;
  try{const copy=await api.revise(receiptNow.plan,approved);if(!fresh())return;if(copy.status!=='revised'||!copy.file)return invalidate('Could not verify the exact copy. Originals unchanged.',true);
    const url=URL.createObjectURL(copy.file);downloadURL=url;try{if(!fresh())return;const a=document.createElement('a');a.href=url;a.download='chartform-revised-meeting-cover-chart-callout.pptx';a.click()}finally{setTimeout(()=>{URL.revokeObjectURL(url);if(downloadURL===url)downloadURL=null},30000)}
    invalidate('One verified separate PowerPoint copy downloaded. Review slide fit in presentation view. Originals unchanged.');
  }catch{if(job===snapshot)invalidate('Copy unavailable. Originals unchanged.',true)}
}
// Any edit retires the entire result, even when a later edit restores the
// previous value. Identity comparisons also catch silent FileList swaps.
function changed(event){
  const el=event.target,key=el.dataset.mr;if(ledgerChanged(event))return;
  if(el.matches('[data-copy-id],[data-copy]')){if(copying)invalidate('Approval changed. Review again.');else syncApproval();return;}
  if(!el.matches('input,select,textarea'))return;
  if(key==='confirmed'){
    if(!confirmBasis.checked)invalidate('Verify the basis before reviewing.');
    else message('Ready to check the selected files.');
    return;
  }
  const previous=!!job||!!receipt;
  invalidate(previous?'Selections changed. Review again.':'');
  if(key==='mode'){
    q('notes').value=q('paste').value='';syncNoteMode();
  }
  if(key==='deck'||key==='workbook'){
    if(event.type==='change')load(key);
    else clearCatalog(key);
  }
}
function sync(){
  if(!live())return close();
  for(const key of ['deck','workbook'])if(catalogs[key]&&catalogs[key]!==selected(key)){
    clearCatalog(key);invalidate('File changed. Select it again.',true);
  }
  if(ledgerSnapshot&&!ledgerCurrent())invalidate('Meeting source changed. Read the original lines again.',true);
  if((job&&!current(job))||(receipt&&!current(receipt.snapshot))||(copying&&JSON.stringify(selectedApproval())!==copySignature))invalidate();
}
function close(){
  if(closed)return;
  closed=true;
  clearInterval(interval);
  controller.abort();
  invalidate('');
  for(const el of controls)if(el.matches('input,textarea'))el.value='';
  if(d.open)d.close();
  d.remove();
}
lq('review').onclick=reviewLedger;lq('use').onclick=useLedger;q('close').onclick=close;
q('cancel').onclick=()=>invalidate('Cancelled. No changes made.');
q('review').onclick=()=>{sync();if(!closed)review()};
q('download').onclick=()=>{sync();if(!closed)download()};
for(const type of ['input','change'])d.addEventListener(type,changed);
d.addEventListener('cancel',e=>{
  if(e.target===d){e.preventDefault();close()}
  else if(e.target.type==='file'){invalidate('File choice cancelled.');const key=e.target.dataset.mr;if(key==='deck'||key==='workbook')load(key)}
},true);
d.addEventListener('close',close);
for(const type of ['keydown','keyup','copy','cut','paste','drop','dragover']){
  d.addEventListener(type,e=>{
    e.stopPropagation();
    if(type==='drop'||type==='dragover')e.preventDefault();
  });
}
for(const type of ['pagehide','hashchange','popstate'])root.addEventListener(type,close,{signal:controller.signal});
root.navigation?.addEventListener('navigate',event=>{if(downloadURL&&event.destination?.url===downloadURL&&onRoute())return;close()},{signal:controller.signal});
document.body.append(d);
d.showModal();
q('deck').focus();
interval=setInterval(sync,150);
})(globalThis);
