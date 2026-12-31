// Dedicated local review. Do not hand these files or notes to Studio, the
// hosted assistant or any of the native copy/approval controllers.
(function(root){
'use strict';
const route='meeting-plan';
const onRoute=()=>location.search==='?revise='+route && location.hash==='#studio';
document.getElementById('reviewPptxMeetingPlan')?.addEventListener('click',()=>{
  document.getElementById('projectActions')?.hidePopover();
  const url=new URL(location.href);
  url.search='?revise='+route;
  url.hash='studio';
  root.open(url.href,'_blank','noopener,noreferrer');
});
if(!onRoute())return;

const d=document.createElement('dialog');
d.id='meetingRefreshReview';
d.className='known-wb-dialog wide-report-dialog';
d.setAttribute('aria-labelledby','meetingRefreshTitle');
// Constant markup only. File-derived content is inserted as plain text below.
d.innerHTML=`<style>
#meetingRefreshReview{width:min(814px,calc(100vw - 24px));padding:clamp(12px,3vw,24px);background:#17171a;color:#f6f6f8;border:1px solid #393940;border-radius:18px;font-size:14px;line-height:1.45;gap:14px}
#meetingRefreshReview::backdrop{background:#000a}
#meetingRefreshReview :is(header,footer,.mrPair){display:flex;align-items:center;justify-content:space-between;gap:12px}
#meetingRefreshReview header{align-items:flex-start}
#meetingRefreshReview :is(h2,h3,p){margin:0;letter-spacing:normal}
#meetingRefreshReview h2{font-size:clamp(18px,3vw,22px);font-weight:600}
#meetingRefreshReview h3,#meetingRefreshReview legend{font-size:15px;font-weight:600;color:white;padding:0}
#meetingRefreshReview :is(p,small,summary){color:#c0c0c9;font-size:13px}
#meetingRefreshReview fieldset,#meetingRefreshReview section{min-width:0;margin:0 0 18px;padding:0;border:0}
#meetingRefreshReview legend{margin-bottom:8px}
#meetingRefreshReview :is(button,select,input,textarea){box-sizing:border-box;min-width:0;max-width:100%;height:auto;font:inherit;border-radius:9px;padding:9px 11px;background:#25252b;color:inherit;border:1px solid #414149}
#meetingRefreshReview :is(select,input,textarea){display:block;margin-top:5px;width:100%;background:#101012}
#meetingRefreshReview :is(select,button,summary,input[type=file]){cursor:pointer}
#meetingRefreshReview select{appearance:auto;background-image:none}
#meetingRefreshReview input[type=file]{font-size:13px;padding:7px}
#meetingRefreshReview textarea{resize:vertical;min-height:112px;white-space:pre-wrap}
#meetingRefreshReview [data-mr=close]{font-size:22px;line-height:1;width:36px;flex:none;padding:6px}
#meetingRefreshReview [data-mr=review]{color:#111;background:white;font-weight:600;flex:none}
#meetingRefreshReview :disabled{opacity:.56;cursor:default}
#meetingRefreshReview .mrGrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:8px 0}
#meetingRefreshReview .mrTwo{grid-template-columns:repeat(2,minmax(0,1fr))}
#meetingRefreshReview label{min-width:0;font-size:13px;color:#e5e5eb}
#meetingRefreshReview .mrCheck{display:flex;align-items:flex-start;gap:9px;margin-top:13px}
#meetingRefreshReview input[type=checkbox]{appearance:auto;width:16px;height:16px;flex:none;padding:0;margin:2px 0}
#meetingRefreshReview summary{margin:9px 0;text-decoration:underline;text-underline-offset:3px}
#meetingRefreshReview pre{white-space:pre-wrap;overflow-wrap:anywhere;color:#eee;font:13px/1.5 ui-monospace,monospace}
#meetingRefreshReview footer{border-top:1px solid #38383e;padding-top:12px}
#meetingRefreshReview [data-mr=status]{font-size:13px}
#meetingRefreshReview [data-mr=status][data-hold]{color:#ffd298}
#meetingRefreshReview article{background:#222227;border-radius:11px;margin:10px 0;padding:13px}
#meetingRefreshReview article p{margin-top:5px}
#meetingRefreshReview .mrRow{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(0,1fr);gap:6px;align-items:baseline;padding:10px 0;border-top:1px solid #393941;font-variant-numeric:tabular-nums}
#meetingRefreshReview .mrRow small{text-align:right}
#meetingRefreshReview .mrRow b{font-weight:600}
#meetingRefreshReview [data-mr=result] code{font-size:12px;overflow-wrap:anywhere;white-space:pre-wrap}
@media(max-width:620px){
 #meetingRefreshReview .mrGrid{grid-template-columns:1fr}
 #meetingRefreshReview footer{display:grid;gap:8px}
 #meetingRefreshReview .mrRow{grid-template-columns:1fr 1fr}
 #meetingRefreshReview .mrRow small{grid-column:1/-1;text-align:left}
 #meetingRefreshReview :is(select,input[type=text],textarea){font-size:16px}
}
</style>
<header><div><h2 id="meetingRefreshTitle">Review meeting changes</h2>
<p>Compare a cover, chart and callout locally. This preview can’t edit or export files.</p></div>
<button data-mr="close" type="button" aria-label="Close review">×</button></header>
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
<label>Notes source<select data-mr="mode"><option value="file">Upload a file</option><option value="paste">Paste text</option></select></label>
<label data-mr="fileBox">UTF-8 text · up to 6,000 characters<input type="file" data-mr="notes" accept=".txt,.md"></label></div>
<label hidden data-mr="pasteBox">Paste all three instructions · up to 6,000 characters<textarea data-mr="paste" spellcheck="false" autocomplete="off"></textarea></label>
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
<section data-mr="result" tabindex="-1" aria-label="Proposed changes" hidden></section>
</div>
<footer><div data-mr="status" role="status" aria-live="polite"></div><div class="mrPair"><button type="button" data-mr="cancel" hidden>Cancel</button><button data-mr="review" type="button">Review changes</button></div></footer>`;

const q=name=>d.querySelector('[data-mr="'+name+'"]');
const controls=Array.from(d.querySelectorAll('select,input,textarea,button'));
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
let closed=false,revision=1,interval,job=null,receipt=null;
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
// The planner sees only a privately constructed state and genuine File inputs.
// The pasted File is created once per plan and reused for the final recheck.
const reviewer=PptxMeetingRefreshPlan.createReviewer(()=>{
  if(!job || !current(job))throw Error('Review changed');
  const {deck,workbook,notes,scope}=job;
  return {deck,workbook,notes,scope};
});
function message(text,hold=false){
  status.textContent=text;
  status.toggleAttribute('data-hold',hold);
}
function invalidate(text='Selections changed. Review again.',hold=false){
  revision++;
  reviewer.cancel();
  job=receipt=null;
  output.hidden=true;
  output.replaceChildren();
  confirmBasis.checked=false;
  q('cancel').hidden=true;
  q('review').textContent='Review changes';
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
function show(plan,snapshot){
  const {source,actions,scope}=plan,title=actions[0],callout=actions.at(-1);
  const fragment=document.createDocumentFragment();
  append(fragment,'h3','Proposed changes · '+actions.length);
  append(fragment,'p',scope.oldPeriod+' → '+scope.sourcePeriod+' · '+scope.chartUnit+' · '+scope.sheet);
  function textChange(action,name){
    const block=append(fragment,'article');
    append(block,'strong','Slide '+action.target.slideNumber+' · '+name);
    append(block,'p','Before · '+action.before);
    append(block,'div','After · '+action.after);
    append(block,'p','Shape '+action.target.shapeId+' · note line '+action.evidence.line+
      (action.sourceCell?' · Excel '+action.sourceCell+' → chart '+action.targetCell:''));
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
  }
  textChange(callout,'Callout');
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
async function review(){
  if(!live()||job)return;
  const v=k=>q(k).value;
  const deck=selected('deck'),workbook=selected('workbook'),noteFile=selected('notes');
  const pasted=v('mode')==='paste';
  const stop=text=>message(text,true);
  if(!deck||!workbook||deck!==catalogs.deck||workbook!==catalogs.workbook)return stop('Choose a supported PowerPoint and Excel file first.');
  if(pasted?(!v('paste').trim()||v('paste').length>6000):!noteFile)return stop('Provide a TXT or MD file or paste up to 6,000 characters.');
  if(!slots.every(v)||new Set(slots.map(v)).size!==3)return stop('Choose a distinct slide for each target.');
  if(!['sheet','key','metric','currency','scale','oldPeriod','period'].every(v))return stop('Complete the worksheet, units and periods.');
  if(!confirmBasis.checked)return stop('Check the currency, scale and periods against both files.');
  const unit=v('currency')+' '+v('scale');
  const scope=JSON.stringify({project,revision,titleSlide:Number(v('titleSlide')),chartSlide:Number(v('chartSlide')),
    bodySlide:Number(v('bodySlide')),sheet:v('sheet'),metric:v('metric'),key:v('key'),chartUnit:unit,sourceUnit:unit,
    oldPeriod:v('oldPeriod'),chartPeriod:v('period'),sourcePeriod:v('period'),confirmed:true});
  const prior=receipt, priorAlive=!!prior&&current(prior.snapshot);
  const snapshot={deck,workbook,noteFile,notes:pasted?(priorAlive?prior.snapshot.notes:new File([v('paste')],'pasted-notes.txt')):noteFile,
    signature:signature(),revision,scope};
  job=snapshot;receipt=null;
  output.hidden=true;output.replaceChildren();
  q('review').disabled=true;q('cancel').hidden=false;
  message('Verifying the three files and all chart rows…');
  try{
    let plan=priorAlive?await reviewer.recheck(prior.plan):await reviewer.preview();
    if(job!==snapshot)return;
    if(!current(snapshot))return invalidate();
    if(plan.status!=='review-required')return invalidate(explain(plan.reason),true);
    if(!priorAlive){
      plan=await reviewer.recheck(plan);
      if(job!==snapshot)return;
      if(!current(snapshot)||plan.status!=='review-required')return invalidate('Files or scope changed. Start a fresh review.',true);
    }
    show(plan,snapshot);
    receipt={plan,snapshot};
    job=null;
    q('cancel').hidden=true;
    q('review').disabled=false;
    q('review').textContent='Recheck files';
    message('Review only · originals unchanged');
  }catch{if(job===snapshot)invalidate('Review unavailable. No changes made.',true)}
}

// Any edit retires the entire result, even when a later edit restores the
// previous value. Identity comparisons also catch silent FileList swaps.
function changed(event){
  const el=event.target,key=el.dataset.mr;
  if(!el.matches('input,select,textarea'))return;
  if(key==='confirmed'){
    if(!confirmBasis.checked)invalidate('Verify the basis before reviewing.');
    else message('Ready to check the selected files.');
    return;
  }
  const previous=!!job||!!receipt;
  invalidate(previous?'Selections changed. Review again.':'');
  if(key==='mode'){
    q('notes').value=q('paste').value='';
    q('fileBox').hidden=el.value!=='file';
    q('pasteBox').hidden=el.value!=='paste';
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
  if((job&&!current(job))||(receipt&&!current(receipt.snapshot)))invalidate();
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
q('close').onclick=close;
q('cancel').onclick=()=>invalidate('Cancelled. No changes made.');
q('review').onclick=()=>{sync();if(!closed)review()};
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
root.navigation?.addEventListener('navigate',close,{signal:controller.signal});
document.body.append(d);
d.showModal();
q('deck').focus();
interval=setInterval(sync,150);
})(globalThis);
