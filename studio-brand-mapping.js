// Explicit session-only brand series mapping. The portable profile and
// positional StudioBrand behavior remain unchanged. No storage or network.
(function(root){
'use strict';
const fail=m=>{throw Error(m)},own=(v,k)=>Object.hasOwn(v,k);
const fields=(v,keys)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
const dense=(a,max)=>Array.isArray(a)&&Object.getPrototypeOf(a)===Array.prototype&&a.length<=max&&Reflect.ownKeys(a).length===a.length+1&&Array.from({length:a.length},(_,i)=>Object.getOwnPropertyDescriptor(a,String(i))).every(d=>d?.enumerable&&own(d,'value'));
const plain=v=>v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===Object.keys(v).length&&Object.keys(v).every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
const hex=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
const safe=(v,max=120)=>typeof v==='string'&&v.length>0&&v.length<=max&&v===v.trim()&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v)&&/[^\p{White_Space}\p{M}\u2800]/u.test(v);
const norm=v=>v.normalize('NFKC').toLowerCase();
const hasKeys=v=>v&&Object.keys(v).length>0;
function evidence(value){
 const references=[],budget={nodes:500000,chars:12000000};
 function token(text){if((budget.chars-=text.length)<0)fail('Mapped brand evidence exceeds the local review limit.');return text;}
 function walk(v,depth=0){
  if(--budget.nodes<0||depth>32)fail('Mapped brand evidence exceeds the local review limit.');
  if(v===undefined)return token('u');
  if(v===null||typeof v==='boolean')return token(JSON.stringify(v));
  if(typeof v==='number'&&Number.isFinite(v))return token(Object.is(v,-0)?'-0':JSON.stringify(v));
  if(typeof v==='string'){if(v.length>2000000)fail('Mapped brand text exceeds the local review limit.');return token(JSON.stringify(v));}
  if(dense(v,10000)){references.push(v);return token('[')+v.map(x=>walk(x,depth+1)).join(',')+token(']');}
  if(plain(v)){references.push(v);return token('{')+Object.keys(v).sort().map(k=>token(JSON.stringify(k))+':'+walk(v[k],depth+1)).join(',')+token('}');}
  fail('Unsupported or ambiguous mapped brand evidence.');
 }
 return {text:walk(value),references};
}
function unchanged(value,witness){
 const next=evidence(value);
 return next.text===witness.text&&next.references.length===witness.references.length&&next.references.every((ref,i)=>ref===witness.references[i]);
}
function luminance(color){
 const s=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return .2126*s[0]+.7152*s[1]+.0722*s[2];
}
function contrastWarning(background,colors){
 const b=luminance(background);
 return colors.some(c=>{const p=luminance(c);return (Math.max(b,p)+.05)/(Math.min(b,p)+.05)<3;})?'Some mapped palette colours have low contrast. Review visuals before applying.':'';
}
function create(brand,resolve){
 if(!brand||typeof brand.reason!=='function'||typeof brand.clean!=='function'||typeof resolve!=='function')fail('Chart brand and series colour helpers are required.');
 const reason=brand.reason,clean=brand.clean,fonts=Array.from(brand.fonts||[]),issued=new WeakMap(),asyncPrototype=Object.getPrototypeOf(async function(){});
 function normalizeProfile(profile){
  if(!fields(profile,['name','background','chartFont','palette'])||!safe(profile.name,80)||!fonts.includes(profile.chartFont)||!hex(profile.background)||!dense(profile.palette,8)||profile.palette.length!==8||!profile.palette.every(hex))fail('Use an exact existing style-only brand profile.');
  const normalized=clean(profile);
  return {name:normalized.name,background:normalized.background,chartFont:normalized.chartFont,palette:Array.from(normalized.palette)};
 }
 function mappedChart(project){
  if(!plain(project))fail('Choose an exact current ordinary chart project.');
  const held=reason(project);if(held)fail(held);
  if(!['bar','horizontal','line'].includes(project.type)||project.motion!=='none'||project.columnDepth||project.comboSecondaryAxis||project.skipPresentation)fail('Map colours only on visible static ordinary single-axis line or bar charts.');
  if(hasKeys(project.partEdits)||hasKeys(project.legendNames)||hasKeys(project.hiddenLegends)||hasKeys(project.detachedLegends))fail('Charts with separate part edits, renamed, hidden or detached legends are held.');
  if(project.chartFrame&&((project.chartFrame.x??0)!==0||(project.chartFrame.y??0)!==0||(project.chartFrame.scale??1)!==1||(project.chartFrame.scaleY??1)!==1)||[project.valueMin,project.valueMax].some(v=>v!==undefined&&v!==null&&v!==''))fail('Custom chart frames or explicit axis limits are held.');
  if(!dense(project.headers,9)||project.headers.length<2||project.headers.some(h=>!safe(h))||new Set(project.headers.map(norm)).size!==project.headers.length)fail('Chart headers must be exact and uniquely distinguishable under case and NFKC normalization.');
  if(!dense(project.rows,500)||!project.rows.length||project.rows.some(row=>!dense(row,9)||row.length!==project.headers.length||typeof row[0]!=='string'&&typeof row[0]!=='number'||row.slice(1).some(v=>v!==null&&!(typeof v==='number'&&Number.isFinite(v)))))fail('Choose a bounded ordinary chart with complete typed rows.');
  if(!hex(project.background)||!hex(project.color)||!fonts.includes(project.chartFont||'system')||project.seriesColors!==undefined&&(!plain(project.seriesColors)||Object.entries(project.seriesColors).some(([k,v])=>!/^[1-7]$/.test(k)||!hex(v))))fail('Current chart palette or font is unsupported.');
 }
 function build(request){
  if(!fields(request,['deckSize','profile','targets'])||!Number.isInteger(request.deckSize)||request.deckSize<1||request.deckSize>30||!dense(request.targets,30)||request.targets.length<1)fail('Choose a bounded deck and explicit selected chart mappings.');
  const profile=normalizeProfile(request.profile),records=[];let prior=-1;
  for(const target of request.targets){
   if(!fields(target,['index','project','series'])||!Number.isInteger(target.index)||target.index<=prior||target.index>=request.deckSize)fail('Choose unique current slides in deck order.');
   prior=target.index;
   const before=target.project;mappedChart(before);
   const count=before.headers.length-1;
   if(!dense(target.series,8)||target.series.length!==count)fail('Explicitly map each present physical series exactly once.');
   const usedSlots=new Set(),usedColors=new Set(),colors=[];
   for(const [j,item] of target.series.entries()){
    if(!fields(item,['column','header','slot'])||item.column!==j+1||item.header!==before.headers[j+1]||!Number.isInteger(item.slot)||item.slot<1||item.slot>8||usedSlots.has(item.slot))fail('Choose the exact physical column/header and a distinct palette slot for every series.');
    const color=profile.palette[item.slot-1];
    if(usedColors.has(color))fail('Mapped series colours must also be distinct.');
    usedSlots.add(item.slot);usedColors.add(color);colors.push(color);
   }
   const patch={},seriesColors={...(before.seriesColors||{})};
   if(before.background.toLowerCase()!==profile.background)patch.background=profile.background;
   if((before.chartFont||'system')!==profile.chartFont)patch.chartFont=profile.chartFont;
   for(let i=0;i<count;i++){
    const visible=resolve(before,i);if(!hex(visible))fail('The existing visible series colour is unavailable.');
    if(visible.toLowerCase()!==colors[i]){if(i===0)patch.color=colors[i];else seriesColors[i]=colors[i];}
   }
   if(evidence(seriesColors).text!==evidence(before.seriesColors||{}).text)patch.seriesColors=seriesColors;
   const fieldsChanged=Object.keys(patch),warning=contrastWarning(profile.background,colors);
   records.push({index:target.index,before,after:fieldsChanged.length?{...before,...patch}:null,fields:fieldsChanged,warning,reason:fieldsChanged.length?'':'Already uses these mapped colours and brand.',series:target.series.map((item,j)=>({...item,color:colors[j]}))});
  }
  return {kind:'mappedChartBrandReview',records,canApply:false,changedIndices:records.filter(r=>r.after).map(r=>r.index)};
 }
 function preview(request){
  const inputWitness=evidence(request),review=build(request),reviewWitness=evidence(review);
  if(!unchanged(request,inputWitness))fail('Chart or mapping changed during review.');
  issued.set(review,{request,inputWitness,reviewWitness});return review;
 }
 function confirm(request,review,options){
  const approvalError='Explicitly approve every changed slide and the whole current mapping with a synchronous current check.';
  const staleError='The chart, profile, mapping, reviewed data or approval changed. Preview again.';
  const token=issued.get(review);if(!token||token.request!==request)fail(staleError);
  issued.delete(review); // one-shot review, even if a confirmation is refused
  if(!fields(options,['approved','approvedTargets','current'])||options.approved!==true||!dense(options.approvedTargets,30)||typeof options.current!=='function'||Object.getPrototypeOf(options.current)===asyncPrototype)fail(approvalError);
  const current=options.current,approvalWitness=evidence(options.approvedTargets);
  function fresh(){
   if(!fields(options,['approved','approvedTargets','current'])||options.approved!==true||options.current!==current||!unchanged(options.approvedTargets,approvalWitness)||!unchanged(request,token.inputWitness)||!unchanged(review,token.reviewWitness))fail(staleError);
  }
  fresh();
  const derived=build(request);
  if(evidence(derived).text!==token.reviewWitness.text)fail(staleError);
  if(!derived.changedIndices.length||evidence(derived.changedIndices).text!==approvalWitness.text)fail(approvalError);
  function check(){fresh();let result;try{result=current()}catch{fail(approvalError)}finally{fresh()}if(result!==true)fail(approvalError);}
  check();check();
  // Only normal brand adapter records leave the new module. No series-header
  // mapping is inserted into a project, a portable profile, or an export.
  return {kind:'reviewedMappedBrandDraft',records:derived.records.filter(r=>r.after).map(({index,before,after,fields,warning})=>({index,before,after,fields,warning}))};
 }
 return Object.freeze({preview,confirm});
}
if(typeof module!=='undefined'&&module.exports)module.exports={create};else root.ChartformStudioBrandMapping=create(root.StudioBrand,root.chartSeriesColor);
})(globalThis);
