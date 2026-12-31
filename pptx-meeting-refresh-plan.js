(function(root){
'use strict';
// Read-only bridge between literal meeting instructions and existing native
// inspection APIs. No writer, approval, external service or AI fallback.
// Node keeps native proxy rejection. The browser owner constructs its own
// plain state and canonical scope from controls, never caller-supplied objects.
// File/Blob prototype accessors below still require genuine native receivers.
const common=typeof module!=='undefined' && module.exports;
const isProxy=common?require('node:util').types.isProxy:()=>false;
const Notes=common?require('./pptx-meeting-local.js'):root.PptxMeetingLocal;
const Workbook=common?require('./pptx-native-workbook.js'):root.PptxNativeWorkbook;
const Revision=common?require('./pptx-revise.js'):root.PptxRevision;
const Mixed=common?require('./pptx-native-mixed.js'):root.PptxNativeMixed;
const Import=common?require('./pptx-import.js'):root.PptxImport;
const check = (ok,code) => { if (!ok) throw new Hold(code); };
class Hold extends Error {}
async function hash(bytes) {
  if(common)return require('node:crypto').createHash('sha256').update(bytes).digest('hex');
  const data=typeof bytes==='string'?new TextEncoder().encode(bytes):bytes;
  const sha=await crypto.subtle.digest('SHA-256',data);
  return Array.from(new Uint8Array(sha),b=>b.toString(16).padStart(2,'0')).join('');
}
const equal = (a,b) => JSON.stringify(a) === JSON.stringify(b);
function freeze(x) {
  if (x && typeof x === 'object') { Object.values(x).forEach(freeze); Object.freeze(x); }
  return x;
}
function exact(x,keys) {
  check(x && !isProxy(x) && Object.getPrototypeOf(x) === Object.prototype &&
    Reflect.ownKeys(x).length === keys.length,'scope');
  return Object.fromEntries(keys.map(k=>{
    const d=Object.getOwnPropertyDescriptor(x,k);
    check(d?.enumerable && Object.hasOwn(d,'value'),'scope');
    return [k,d.value];
  }));
}

// The owner supplies independent current selections and a monotonic revision.
// The note cannot select a different file, expand scope or confirm a basis.
function capture(read) {
  const state=exact(read(),['deck','workbook','notes','scope']);
  const raw=state.scope;
  check(typeof raw==='string' && raw.length<=4096,'scope');
  const parsed=JSON.parse(raw);
  check(JSON.stringify(parsed)===raw,'scope');
  const s=exact(parsed,['project','revision','titleSlide','chartSlide','bodySlide','sheet','metric','key',
    'chartUnit','sourceUnit','oldPeriod','chartPeriod','sourcePeriod','confirmed']);
  const slots=[s.titleSlide,s.chartSlide,s.bodySlide];
  check(typeof s.project==='string' && /^[a-zA-Z0-9_-]{1,64}$/.test(s.project) &&
    Number.isSafeInteger(s.revision) && s.revision>0 && new Set(slots).size===3 &&
    slots.every(n=>Number.isInteger(n)&&n>=1&&n<=30),'scope');
  check(s.confirmed===true && s.chartUnit===s.sourceUnit && typeof s.chartUnit==='string' &&
    /^(?:USD|EUR|GBP|INR) (?:units|thousands|millions|billions)$/.test(s.chartUnit) &&
    s.chartPeriod===s.sourcePeriod && [s.chartPeriod,s.oldPeriod].every(p=>typeof p==='string' && /^FY[1-9]\d{3}$/.test(p)) &&
    Number(s.chartPeriod.slice(2))>Number(s.oldPeriod.slice(2)),'basis');
  check(typeof s.sheet==='string' && /^[A-Za-z][A-Za-z0-9 _-]{0,30}$/.test(s.sheet) && s.sheet.trim()===s.sheet &&
    ['Month','Region','Product','Category'].includes(s.key) &&
    ['Revenue','Cost','Sales','Profit','Expenses','Net income','Operating income','Gross profit'].includes(s.metric),'schema');
  return {...state,s};
}
function sameOwner(a,b) {
  return ['deck','workbook','notes','scope'].every(key=>a[key]===b[key]);
}
const getName=Object.getOwnPropertyDescriptor(File.prototype,'name').get;
const getSize=Object.getOwnPropertyDescriptor(Blob.prototype,'size').get;
const arrayBuffer=Blob.prototype.arrayBuffer;
async function snapshot(f,extension,max) {
  check(f && !isProxy(f) && Object.getPrototypeOf(f)===File.prototype &&
    !Reflect.ownKeys(f).some(k=>typeof k==='string'),'file');
  const name=getName.call(f), size=getSize.call(f);
  check(size>0 && size<=max && extension.test(name),'file');
  const bytes=new Uint8Array(await arrayBuffer.call(f));
  check(bytes.length===size,'file');
  return {file:new File([bytes],name),sha:await hash(bytes)};
}
async function files(state) {
  const [deck,workbook,notes]=await Promise.all([
    snapshot(state.deck,/\.pptx$/i,8*1024*1024),
    snapshot(state.workbook,/\.xlsx$/i,2*1024*1024),
    snapshot(state.notes,/\.(?:txt|md)$/i,24003)
  ]);
  return {deck:deck.file,workbook:workbook.file,notes:notes.file,
    hashes:{deck:deck.sha,workbook:workbook.sha,notes:notes.sha}};
}

// Every nonblank line must be an explicit, independently scoped instruction.
// The only permitted title delta is a literal reporting-period substitution.
function instructions(text,s) {
  const lines=text.split('\n').map((raw,i)=>({raw,line:i+1})).filter(l=>l.raw.trim());
  check(lines.length===3,'incomplete-notes');
  const out={};
  for (const {raw,line} of lines) {
    const m=/^(?:[-*•] )?Slide ([1-9]\d?): (.{1,360})$/u.exec(raw);
    check(m,'instruction');
    const n=Number(m[1]), cmd=m[2], evidence={raw,line,slideNumber:n};
    if (n===s.chartSlide) {
      check(!out.chart && cmd==='Refresh "'+s.metric+'" from sheet "'+s.sheet+'" by "'+s.key+
        '" in '+s.sourceUnit+' for '+s.sourcePeriod+'.','refresh-instruction');
      out.chart=evidence;
    } else if (n===s.titleSlide) {
      const a=/^Change title from "([^"]{1,150})" to "([^"]{1,150})"\.$/u.exec(cmd);
      check(!out.title && a && a[1].startsWith(s.oldPeriod+' ') &&
        /^[\p{L}][\p{L}\p{M} &-]*$/u.test(a[1].slice(s.oldPeriod.length+1)) &&
        a[2]===s.chartPeriod+a[1].slice(s.oldPeriod.length),'title-instruction');
      out.title={...evidence,before:a[1],after:a[2]};
    } else if (n===s.bodySlide) {
      const a=/^Update the "([\p{L}\p{N}][\p{L}\p{M}\p{N} &-]{0,79})" callout using slide ([1-9]\d?) \((FY\d{4}) to (FY\d{4})\)\.$/u.exec(cmd);
      check(!out.body && a && a[1]===a[1].trim() && Number(a[2])===s.chartSlide &&
        a[3]===s.oldPeriod && a[4]===s.chartPeriod,'callout-instruction');
      out.body={...evidence,category:a[1]};
    } else check(false,'unselected-slide');
  }
  check(out.title && out.chart && out.body,'incomplete-notes');
  return out;
}

async function textTargets(deck,s,notes,deckSHA) {
  const cover=await Revision.previewSlideTitle(deck,s.titleSlide);
  check(!cover.hidden && cover.identity.sha256===deckSHA && cover.title.supported &&
    cover.title.text===notes.title.before,'title-mismatch');
  const catalog=await Revision.listSlideBodies(deck,s.bodySlide);
  check(!catalog.hidden && catalog.sha256===deckSHA && catalog.bodies.length===1 &&
    catalog.bodies[0].supported,'body-scope');
  const body=await Mixed.bodyTarget(deck,catalog.bodies[0].identity);
  return {cover,body};
}
async function sourceRows(deck,workbook,s,hashes) {
  const sheets=await Workbook.inspect(workbook);
  const selection=sheets.sheets.find(x=>x.name===s.sheet);
  check(sheets.sourceSHA256===hashes.workbook && selection?.selectable,'sheet');
  const table=await Workbook.readSelectedGeneral(workbook,selection);
  check(equal(table.headers,[s.key,s.metric]) && table.rows.length<=200 &&
    table.types.every(row=>equal(row,['text','numeric'])),'source-schema');

  const catalog=await Revision.listChartFrames(deck,s.chartSlide),frame=catalog.frames[0];
  check(!catalog.hidden && catalog.frames.length===1 && frame.supported &&
    frame.identity.sha256===hashes.deck,'chart-scope');
  // chartSeries verifies ownership, geometry, General cells and embedded
  // workbook/cache consistency. Separately prove the complete XLSX key set.
  const physical=await Mixed.chartSeries(deck,frame.identity,frame.geometry);
  const plan=await Revision.preview(deck,s.chartSlide), series=plan.series[0], native=physical.series[0];
  check(!plan.hidden && !plan.valueConstraint && plan.series.length===1 && physical.series.length===1 &&
    equal(plan.identity,physical.identity) && series.name===s.metric && native.name===s.metric &&
    series.id===native.id && series.formula===native.formula && equal(series.categories,native.categories) &&
    equal(series.values,native.values),'series-mismatch');
  const mapping={seriesId:series.id,seriesName:series.name,formula:series.formula,sourceKey:s.key,sourceMetric:s.metric,
    chartUnit:s.chartUnit,sourceUnit:s.sourceUnit,chartPeriod:s.chartPeriod,sourcePeriod:s.sourcePeriod};
  const {sourceProposal:p}=await Workbook.preview(plan,workbook,selection,mapping);
  check(p.summary.matched===table.rows.length && p.summary.changed===p.candidates.length &&
    p.summary.unchanged+p.summary.changed===p.summary.matched && p.candidates.length,'coverage');
  // Include unchanged rows too. Original chart order and physical source
  // record order are independent, so explicitly join them by exact key.
  const index=new Map(table.rows.map(([key,raw],i)=>[key,{record:i+2,raw}]));
  const rows=native.categories.map((category,i)=>{
    const {record,raw}=index.get(category), before=native.values[i], after=Revision.parseNumericEdit(raw);
    check(!Object.is(Number(raw),-0),'signed-zero');
    const targetCell=native.cells[i], delta=p.candidates.find(c=>c.rowIndex===i);
    check(targetCell && (before===after ? !delta : delta?.sourceRecord===record && delta.sourceColumn===2 &&
      delta.category===category && delta.before===before && delta.after===after && delta.raw===raw && !delta.checked),'coverage');
    return {category,rowIndex:i,targetCell,sourceCell:'B'+record,keyCell:'A'+record,raw,before,after};
  });
  return {selection,mapping,identity:plan.identity,frame:physical.frameIdentity,geometry:physical.geometry,
    bounds:physical.axisBounds,summary:p.summary,rows};
}

// A label can veto a confirmed basis, never establish or convert it. A
// currency symbol, partial unit, percentage, ratio or unrecognised phrase
// must not be mistaken for the absence of a label. Match the whole caption.
function basisLabel(text,s) {
  const label=text.trim().replace(/[ \u00a0\u202f]+/g,' ').toLowerCase();
  const unit=s.chartUnit.toLowerCase();
  const metric=s.metric.toLowerCase(),key=s.key.toLowerCase();
  const neutral=new Set(['value','values','amount','amounts','total','totals','period','year',
    'quarter','month','category','region','product','results','financial results','actuals',
    'reported','monthly','quarterly','annual','finance','finance team','internal','internal data',
    'company data','company filings','management accounts','workbook','excel','data',
    'figures','all figures','all amounts','all values',metric,key]);
  for (const prefix of ['monthly','quarterly','annual','reported','total','actual']) {
    neutral.add(prefix+' '+metric);
  }
  for (const by of ['period','year','quarter',key]) neutral.add(metric+' by '+by);
  const caption=label.replace(/^(?:sources?|data source|notes?) *: */,'');
  if (neutral.has(caption)) return 'neutral';
  for (const suffix of [unit,'in '+unit,'('+unit+')','['+unit+']']) {
    if (caption===suffix) return 'matching';
    if (caption.endsWith(suffix)) {
      const lead=caption.slice(0,-suffix.length);
      const prefix=lead.replace(/(?: *[:,–—-] *| +)$/,'');
      if (prefix!==lead && neutral.has(prefix)) return 'matching';
    }
  }
  check(false,'chart-basis');
}

// Inspect the verified physical parts, including every slide heading and
// source note. The ordinary importer can flatten runs or ignore a linked
// title. Neither a missing cached label nor a second title is safe here.
async function chartLabels(zip,identity,s) {
  const slide=await zip.xml(identity.slidePart), chart=await zip.xml(identity.chartPart);
  const C='http://schemas.openxmlformats.org/drawingml/2006/chart';
  const A='http://schemas.openxmlformats.org/drawingml/2006/main';
  const all=(node,name)=>Array.from(node.getElementsByTagNameNS('*',name));
  const verify=ok=>check(ok,'chart-label-structure');
  const labels=[];
  function record(node,role) {
    const paragraphs=all(node,'p'),texts=all(node,'t');
    verify(paragraphs.length===1 && paragraphs[0].namespaceURI===A && texts.length>0 &&
      !['fld','br','f','strRef','numRef','hlinkClick','hlinkMouseOver'].some(k=>all(node,k).length));
    for (const t of texts) verify(t.namespaceURI===A && !t.children.length &&
      t.parentElement.localName==='r' && t.parentElement.namespaceURI===A &&
      t.parentElement.parentElement===paragraphs[0]);
    const text=texts.map(n=>n.textContent).join('');
    labels.push({role,text,basis:basisLabel(text,s)});
    return texts.length;
  }
  const roles=new Set();
  let count=0;
  for (const title of all(chart,'title')) {
    const parent=title.parentElement,role=parent.localName;
    verify(title.namespaceURI===C && parent.namespaceURI===C && ['chart','catAx','valAx'].includes(role) &&
      !roles.has(role) && all(title,'rich').length===1);
    roles.add(role);
    count+=record(title,role);
  }
  verify(all(chart,'t').length===count);
  // Numeric data-label formats can add a unit independently of the axis.
  for (const fmt of all(chart,'numFmt')) {
    const codes=Array.from(fmt.attributes).filter(a=>a.localName==='formatCode');
    verify(fmt.namespaceURI===C && codes.length===1 && !codes[0].namespaceURI);
    check(/^(?:General|0(?:\.0+)?|#,##0(?:\.0+)?)$/i.test(codes[0].value),'chart-basis');
  }
  for (const body of all(slide,'txBody')) record(body,'slideText');
  return labels;
}

async function build(state,inputs) {
  const {s}=state,{deck,workbook,notes,hashes}=inputs;
  const lines=instructions(await Notes.readNoteFile(notes,6000),s);
  const {cover,body}=await textTargets(deck,s,lines,hashes.deck);
  const source=await sourceRows(deck,workbook,s,hashes);
  const selected=source.rows.find(r=>r.category===lines.body.category);
  check(selected && selected.before!==selected.after,'callout-source');
  const prefix=s.metric+' — '+selected.category+': ';
  const format=(v,period)=>prefix+String(v)+' '+s.chartUnit+' ('+period+')';
  const old=format(selected.before,s.oldPeriod), next=format(selected.after,s.sourcePeriod);
  check(body.target.text===old && next.length<=250,'callout-mismatch');

  const zip=Import.archive(new Uint8Array(await deck.arrayBuffer()),24*1024*1024);
  source.labels=await chartLabels(zip,source.identity,s);
  for (const [target,value] of [[cover,lines.title.after],[body,next]]) {
    const slide=await zip.xml(target.identity.slidePart);
    const group=Array.from(slide.getElementsByTagNameNS('*','spTree'));
    check(group.length===1,'text-scope');
    const root=Array.from(group[0].children).filter(n=>n.localName==='nvGrpSpPr');
    const props=root.length===1 ? Array.from(root[0].children).filter(n=>n.localName==='cNvPr') : [];
    check(props.length===1 && !Array.from(props[0].attributes).some(a=>a.localName.toLowerCase()==='hidden'),'text-visibility');
    const texts=Array.from(slide.getElementsByTagNameNS('*','txBody'));
    const own=texts.filter(t=>Array.from(t.parentElement.getElementsByTagNameNS('*','cNvPr'))
      .some(p=>p.getAttribute('id')===target.identity.shapeId));
    check(own.length===1 && !['noFill','alpha','alphaMod','alphaModFix','alphaOff']
      .some(k=>own[0].getElementsByTagNameNS('*',k).length),'text-visibility');
    check(!texts.some(t=>Array.from(t.getElementsByTagNameNS('*','t'),n=>n.textContent).join('').trim()===value),'duplicate-result');
  }
  const actions=[
    {kind:'slideTitle',checked:false,target:cover.identity,evidence:lines.title,before:cover.title.text,after:lines.title.after},
    ...source.rows.filter(r=>r.before!==r.after).map(r=>({kind:'seriesValue',checked:false,
      target:source.frame,seriesId:source.mapping.seriesId,formula:source.mapping.formula,evidence:lines.chart,...r})),
    {kind:'bodyText',checked:false,target:body.identity,placement:body.placement,evidence:lines.body,
      before:old,after:next,sourceCell:selected.sourceCell,targetCell:selected.targetCell,category:selected.category}
  ];
  const proof={schema:'native-meeting-refresh-v1',scope:s,hashes,source,actions};
  return freeze({status:'review-required',canApply:false,canExport:false,...proof,witness:await hash(JSON.stringify(proof))});
}

// A review belongs to one live owner and one exact set of File objects.
// Replacement, newer requests and any stale check retire the previous view.
function createReviewer(readCurrent) {
  let generation=0, active;
  async function run(recheck,prior) {
    const token=++generation, previous=active;
    active=null;
    try {
      const state=capture(readCurrent);
      if (recheck) check(previous && previous.result===prior && sameOwner(state,previous.state),'stale-review');
      const fresh=()=>check(sameOwner(state,capture(readCurrent)) && token===generation,'stale-input');
      const inputs=await files(state);
      fresh();
      const result=await build(state,inputs);
      fresh();
      const final=await files(state);
      fresh();
      check(equal(final.hashes,inputs.hashes) && (!recheck || result.witness===prior.witness),'stale-input');
      active={state,result};
      return result;
    } catch(e) {
      return Object.freeze({status:'held',canApply:false,canExport:false,reason:e instanceof Hold?e.message:'unverified-input'});
    }
  }
  return Object.freeze({preview:()=>run(false),recheck:result=>run(true,result),cancel(){generation++;active=null;}});
}
const api=Object.freeze({createReviewer});
if(common)module.exports=api;else root.PptxMeetingRefreshPlan=api;
})(globalThis);
