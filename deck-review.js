// Studio review tools. Only the explicitly listed copy fields are writable.
// In particular, replacements never touch datasets, image bytes, formulas,
// object identities, animations, speaker notes or {{live bindings}}.
(() => {
 'use strict';
 const labels={title:'Title',subtitle:'Subtitle',xTitle:'Horizontal axis',yTitle:'Vertical axis',secondaryTitle:'Right axis'};
 const limits={xTitle:90,yTitle:48,secondaryTitle:48};
 function fields(slide){
  const out=[];
  function add(owner,key,label,limit=limits[key]||Infinity,locked=owner?.locked,path=[key]){
   if(typeof owner?.[key]==='string'&&owner[key])out.push({owner,key,label,limit,locked,path});
  }
  for(const [key,label] of Object.entries(labels))add(slide,key,label);
  for(const [i,block] of (slide.infographic?.blocks||[]).entries()){
   const path=['infographic','blocks',i],name=block.title||'Panel '+(i+1);
   add(block,'title','Panel title · '+name,180,block.locked,[...path,'title']);
   if(block.kind==='text')add(block,'body','Text · '+name,2000,block.locked,[...path,'body']);
   if(block.kind==='chart')for(const key of ['subtitle','xTitle','yTitle','secondaryTitle'])add(block.chartOptions,key,labels[key]+' · '+name,limits[key],block.locked,[...path,'chartOptions',key]);
  }
  for(const [i,item] of (slide.overlays||[]).entries())if(item.type==='text')add(item,'text','Text box '+(i+1),100,item.locked,['overlays',i,'text']);
  for(const [key,item] of Object.entries(slide.readout?.boxes||{}))add(item,'text','Live caption · '+key,Infinity,item.locked,['readout','boxes',key,'text']);
  return out;
 }
 function pattern(query,exact){
  return new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),exact?'gu':'giu');
 }
 function scan(project,re,replacement,write=false){
  const hits=[];
  for(const {owner,key,label,limit,locked,path} of fields(project)){
   const value=owner[key]; let count=0;
   const text=value.split(/(\{\{[\s\S]*?\}\})/g).map((part,i)=>i%2?part:part.replace(re,match=>{
    count++;return replacement??match;
   })).join('');
   if(!count)continue;
   const reason=locked?'Locked':text.length>limit?'Too long':'';
   hits.push({label,value,text,count,reason,path,changed:!reason&&text!==value});
   if(write&&!reason&&replacement!==undefined)owner[key]=text;
  }
  return hits;
 }
 // Each affected slide has its own Undo stack. Save every edited sibling
 // before repainting so recovery and collaborators see a single coherent deck.
 function replaceSlides(re,replacement,only=null){
  const changed=[];
  for(const [i,slide] of slideDeck.entries()){
   // Reusing a layout often means two slides have identical text. Apply
   // the same scope to the preview, write and undo history.
   if(only!==null&&i!==only)continue;
   const before=i===activeSlide?state:slide.project;
   const after=structuredClone(before);
   if(scan(after,re,replacement,true).some(hit=>hit.changed))changed.push({i,slide,before,after});
  }
  if(!changed.length)return 0;
  for(const {slide,before,after,i} of changed){
   if(i===activeSlide)continue;
   slide.undo=[...(slide.undo||[]),before].slice(-40);
   slide.redo=[];slide.project=after;
  }
  const current=changed.find(c=>c.i===activeSlide);
  if(current)update(current.after);
  else applyState(state,true);
  return changed.length;
 }
 // Rotations are measured around the centre of each panel. Use conservative
 // overlap thresholds because shapes and images often intentionally overlap.
 function issues(project){
  const height=chartHeight(project),boxes=[],warnings=[];
  for(const b of project.infographic?.blocks||[]){
   const angle=(b.rotation||0)*Math.PI/180,cos=Math.abs(Math.cos(angle)),sin=Math.abs(Math.sin(angle));
   const w=b.width*cos+b.height*sin,h=b.height*cos+b.width*sin;
   boxes.push({x:b.x+(b.width-w)/2,y:b.y+(b.height-h)/2,w,h,text:b.kind==='text',name:b.title||b.body||b.kind});
  }
  for(const o of project.overlays||[]){
   if(!o.opacity&&o.opacity===0)continue;
   const box=overlayPlacementBox(o,project);
   if(!box)continue;
   const text=o.type==='text';
   const w=text&&o.autoSize&&o.width?Math.abs(o.width*8.2):box.right-box.left;
   boxes.push({x:box.left,y:box.top,w,h:box.bottom-box.top,text,name:o.text||o.type});
  }
  for(const [i,a] of boxes.entries()){
   const excerpt=label=>label.length<=46?label:label.slice(0,45).replace(/\s+\S*$/,'')+'…';
   const name=excerpt(a.name);
   if(a.x< -1||a.y< -1||a.x+a.w>821||a.y+a.h>height+1)warnings.push('Check slide edge · '+name);
   for(const b of boxes.slice(0,i)){
    if(!a.text||!b.text)continue;
    const x=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x);
    const y=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);
    if(x>0&&y>0&&x*y>.18*Math.min(a.w*a.h,b.w*b.h))warnings.push('Possible text overlap · '+name+' / '+excerpt(b.name));
   }
  }
  return warnings;
 }

 // Stage explicit, text-only/appearance-only deck revisions. Data, formula
 // bindings, image assets, object identifiers and locked objects stay intact.
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const textLimits={title:150,subtitle:250,xTitle:90,yTitle:48,secondaryTitle:48,body:2000};
 const boolFields=['legend','grid','gridHorizontal','gridVertical','dataLabels','showXAxis','showYAxis','italic','underline'];
 const chartFields=['subtitle','xTitle','yTitle','secondaryTitle','color','background','legend','legendPosition','grid','gridHorizontal','gridVertical','dataLabels','showXAxis','showYAxis'];
 const textFields=['body','fontSize','fontWeight','italic','underline','textAlign','color','background'];
 const colors={black:'#000000',white:'#ffffff',red:'#db3b45',blue:'#3878d9',green:'#31976a',purple:'#7856c6',orange:'#e88b36',gray:'#72747d',grey:'#72747d'};
 const bind=text=>String(text??'').match(/\{\{[\s\S]*?\}\}/g)||[];
 const braceCount=text=>(String(text??'').match(/\{\{|\}\}/g)||[]).length;
 function unquote(value){return value.trim().replace(/^(?:"([\s\S]*)"|'([\s\S]*)'|“([\s\S]*)”)$/,(_,a,b,c)=>a??b??c)}
 function validRevision(field,value,limit){
  if(Object.hasOwn(textLimits,field)&&typeof value==='string'&&value.length<=(limit||textLimits[field])&&!/[\u0000-\u0008\u000b-\u001f]/.test(value))return value;
  if(['color','background'].includes(field)&&typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value))return value.toLowerCase();
  if(boolFields.includes(field)&&typeof value==='boolean')return value;
  if(field==='legendPosition'&&['top','bottom','left','right'].includes(value))return value;
  if(field==='textAlign'&&['left','center','right'].includes(value))return value;
  if(field==='fontWeight'&&[400,700].includes(value))return value;
  if(['fontSize','titleFontSize','subtitleFontSize'].includes(field)&&Number.isInteger(value)&&value>=8&&value<=88)return value;
  throw Error('Unsupported revision value for '+field+'.');
 }
 function editAppearance(project,edit){
  const {blockId='',field,value}=edit||{};
  if(typeof blockId!=='string'||typeof field!=='string')throw Error('Invalid target.');
  const block=blockId?project.infographic?.blocks?.find(b=>b.id===blockId):null;
  if(blockId&&!block)throw Error('Target panel not found.');
  if(block?.locked)throw Error('Target panel is locked.');
  if(block&&['image','shape'].includes(block.kind))throw Error('Image or shape requires manual review.');
  let owner=project,key=field,limit,path=[field];
  if(block){
   const base=['infographic','blocks',project.infographic.blocks.indexOf(block)];
   if(field==='title'){owner=block;limit=180;path=[...base,field]}
   else if(block.kind==='chart'&&chartFields.includes(field)){owner=block.chartOptions??(block.chartOptions={});path=[...base,'chartOptions',field]}
   else if(block.kind==='text'&&textFields.includes(field)){owner=block;if(field==='background')key='fill';path=[...base,key]}
   else throw Error('Property does not apply to this panel.');
  }else{
   if(!['title','subtitle','titleFontSize','subtitleFontSize','background'].includes(field)&&(!chartFields.includes(field)||project.infographic))throw Error('Choose an applicable chart or text panel.');
   if(['titleFontSize','subtitleFontSize'].includes(field)){
    const heading=field==='titleFontSize'?'title':'subtitle';
    project.textStyles??={};owner=project.textStyles[heading]??(project.textStyles[heading]={});key='fontSize';path=['textStyles',heading,key];
   }
  }
  const next=validRevision(field,value,limit),old=owner[key];
  if(Object.hasOwn(textLimits,field)&&(!equal(bind(old),bind(next))||braceCount(old)!==braceCount(next)))throw Error('Live bindings must remain unchanged.');
  if(next===old)return null;
  const sidePaths=[];
  if(field==='legendPosition'&&owner.legendPositions){
   owner.legendPositions=Object.fromEntries(Object.entries(owner.legendPositions).map(([id,{x,y,...rest}])=>[id,rest]));
   sidePaths.push([...path.slice(0,-1),'legendPositions']);
  }
  owner[key]=next;
  return {label:(block?(block.title||block.kind)+' · ':'')+(labels[field]||({color:'Chart colour',background:'Background',legend:'Legend',legendPosition:'Legend position',grid:'Gridlines',gridHorizontal:'Horizontal gridlines',gridVertical:'Vertical gridlines',dataLabels:'Data labels',showXAxis:'Horizontal axis',showYAxis:'Vertical axis',titleFontSize:'Title font size',subtitleFontSize:'Subtitle font size',fontSize:'Font size',fontWeight:'Font weight',textAlign:'Text alignment',body:'Text',italic:'Italic',underline:'Underline'})[field]||field),before:old,after:next,path,sidePaths};
 }
 function localDirective(line){
  let m;
  if((m=line.match(/^(?:(?:change|set|rename|revise)\s+(?:the\s+)?)?(title|subtitle|x[- ]axis title|y[- ]axis title|right axis title)\s*(?:to\s+|:\s*|=\s*)(.+)$/i))){
   const field=({'x-axis title':'xTitle','x axis title':'xTitle','y-axis title':'yTitle','y axis title':'yTitle','right axis title':'secondaryTitle'})[m[1].toLowerCase()]||m[1].toLowerCase();
   return {field,value:unquote(m[2])};
  }
  if((m=line.match(/^replace\s+["“]([^"”]+)["”]\s+with\s+["“]([^"”]*)["”][.!]?$/i)))return {find:m[1],replacement:m[2]};
  if((m=line.match(/^(show|hide|enable|disable|remove)\s+(?:the\s+)?(legend|grid(?:lines)?|data labels|x[- ]axis|y[- ]axis)[.!]?$/i)))return {field:({legend:'legend',grid:'grid',gridlines:'grid','data labels':'dataLabels','x-axis':'showXAxis','x axis':'showXAxis','y-axis':'showYAxis','y axis':'showYAxis'})[m[2].toLowerCase()],value:/^(show|enable)$/i.test(m[1])};
  if((m=line.match(/^(?:move|set)\s+(?:the\s+)?legend\s+(?:to\s+)?(?:the\s+)?(top|bottom|left|right)[.!]?$/i)))return {field:'legendPosition',value:m[1].toLowerCase()};
  if((m=line.match(/^(?:change|set)\s+(?:the\s+)?(chart colou?r|background)\s+to\s+(#[0-9a-f]{6}|[a-z]+)[.!]?$/i))){
   const value=colors[m[2].toLowerCase()]||m[2];
   if(/^#[0-9a-f]{6}$/i.test(value))return {field:/background/i.test(m[1])?'background':'color',value};
  }
  if((m=line.match(/^(?:set|change)\s+(?:the\s+)?(title|subtitle)\s+(?:font )?size\s+to\s+(\d+)\s*(?:px)?[.!]?$/i)))return {field:m[1].toLowerCase()+'FontSize',value:Number(m[2])};
  return null;
 }
 function parseMeeting(text,projects){
  if(typeof text!=='string'||!text.trim()||text.length>24000)throw Error('Enter 1–24,000 characters of notes.');
  const groups=projects.map(()=>[]),unmapped=[];
  let targets=projects.length===1?[0]:[],invalidScope=false,started=false;
  // Keep paragraph boundaries. Only contiguous,
  // recognizable shorthand inherits the previous explicit slide target.
  // An unlabelled heading or natural-language sentence cannot silently
  // carry that old target into a new topic.
  const lines=text.split(/\r?\n/).map(l=>l.trim().replace(/^[-*•]\s+/,'').replace(/^#{1,6}\s+/,''));
  if(lines.filter(Boolean).length>150)throw Error('Use up to 150 note lines.');
  function resetScope(){targets=projects.length===1&&!started?[0]:[];invalidScope=false}
  for(let line of lines){
   if(!line){resetScope();continue}
   started=true;
   const m=line.match(/^(?:slide\s*#?(\d+)|(all slides|every slide))\s*(?::|—|–|-)\s*(.*)$/i),heading=line.match(/^(?:slide\s*#?(\d+)|(all slides|every slide))\s*$/i);
   const explicit=m||heading;
   if(explicit){
    const n=Number(explicit[1]);
    targets=explicit[2]?projects.map((_,i)=>i):Number.isInteger(n)&&n>=1&&n<=projects.length?[n-1]:[];
    invalidScope=!targets.length;
    line=m?.[3]||'';
    if(invalidScope&&!line)unmapped.push({line:explicit[0],reason:'Slide number not found',canMap:false});
    if(!line)continue;
   }else if(targets.length&&!localDirective(line)){
    targets=[];invalidScope=false;
   }
   if(!targets.length){unmapped.push({line,reason:invalidScope?'Slide number not found':'No slide specified',canMap:!invalidScope});continue}
   for(const i of targets)groups[i].push(line);
  }
  if(groups.reduce((n,lines)=>n+lines.length,0)>240)throw Error('Split this review into smaller batches (up to 240 slide instructions).');
  return {groups,unmapped};
 }
 // Every review item represents a final value at one existing editable
 // field. Chained commands collapse to the net change from the original,
 // so individual selection never replays dependent text substitutions.
 const pathValue=(project,path)=>path.reduce((owner,key)=>owner?.[key],project);
 const pathId=path=>JSON.stringify(path);
 function setPath(project,path,value){
  if(!path.length||path.some(key=>['__proto__','prototype','constructor'].includes(String(key))))throw Error('Invalid review field.');
  let owner=project;
  for(const key of path.slice(0,-1)){
   if(owner[key]==null)owner[key]={};
   owner=owner[key];
  }
  const key=path.at(-1);
  if(value===undefined)delete owner[key];else owner[key]=structuredClone(value);
 }
 function selectRevision(record,ids){
  const changes=record.changes.filter(change=>ids.has(change.id)),after=structuredClone(record.before);
  for(const change of changes){
   setPath(after,change.path,change.after);
   for(const path of change.sidePaths||[])setPath(after,path,pathValue(record.after,path));
  }
  return {...record,after,changes};
 }
 function netRevisions(before,after,candidates){
  const byPath=new Map();
  for(const candidate of candidates){
   const id=pathId(candidate.path),old=byPath.get(id),sidePaths=new Map();
   for(const path of [...(old?.sidePaths||[]),...(candidate.sidePaths||[])])sidePaths.set(pathId(path),path);
   byPath.set(id,{...candidate,id,sidePaths:[...sidePaths.values()]});
  }
  const changes=[...byPath.values()].map(change=>({...change,before:pathValue(before,change.path),after:pathValue(after,change.path)})).filter(change=>!equal(change.before,change.after));
  // Drop incidental changes attached to net-zero edits (e.g. a legend
  // moved back to its original position) and any temporary containers.
  return selectRevision({before,after,changes},new Set(changes.map(change=>change.id)));
 }
 function proposeMeeting(text,projects){
  const {groups,unmapped}=parseMeeting(text,projects);
  const records=projects.map((before,index)=>{
   let after=structuredClone(before);
   const candidates=[],pending=[],successfulReplacements=new Set();
   for(const line of groups[index]){
    const d=localDirective(line);
    try{
     if(!d)throw Error('Needs interpretation');
     const candidate=structuredClone(after),changes=[];
     if('find' in d){
      if(braceCount(d.find)||braceCount(d.replacement))throw Error('Live bindings must remain unchanged.');
      const signature=JSON.stringify(d),re=pattern(d.find,true),hits=scan(candidate,re,d.replacement);
      if(!hits.length&&successfulReplacements.has(signature))continue;
      if(!hits.length)throw Error('Text not found');
      if(hits.some(hit=>hit.reason))throw Error('Protected or oversized text');
      scan(candidate,re,d.replacement,true);
      for(const hit of hits.filter(hit=>hit.changed))changes.push({label:hit.label,before:hit.value,after:hit.text,path:hit.path,sidePaths:[]});
      successfulReplacements.add(signature);
     }else{
      const change=editAppearance(candidate,d);
      if(change)changes.push(change);
     }
     if(changes.length){after=candidate;candidates.push(...changes.map(change=>({...change,origin:'explicit'})))}
    }catch(error){pending.push({line,reason:error.message,canInterpret:!d})}
   }
   return {...netRevisions(before,after,candidates),index,pending};
  });
  return {records,unmapped};
 }
 // Defensive mirror of the meeting-only server guard. Nonempty invisible
 // text and bidi embedding/override/isolate controls cannot be reviewed
 // meaningfully; legitimate joiners/marks in visible text are preserved.
 function safeMeetingEditText(value){
  return typeof value==='string'&&(value===''||(!/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\p{Cs}\p{Noncharacter_Code_Point}\ufffd]/u.test(value)&&/[^\p{White_Space}\p{Default_Ignorable_Code_Point}\p{M}\u2800]/u.test(value)));
 }
 // A provider response is also untrusted. Accept only explicit whitelisted
 // appearance operations, never a replacement chart or data/overlay changes.
 function interpretMeetingResult(record,result){
  if(!result||result.chart||result.overlayEdits?.length||result.pointStyleEdits?.length||!Array.isArray(result.appearanceEdits)||result.appearanceEdits.length>24)throw Error('No safe appearance-only revisions returned.');
  if(!result.appearanceEdits.length){
   // A clarification is display-only, never a proposed edit. Require the
   // explicit no-data/no-edit payload, and do not resolve any source note.
   const allowed=new Set(['message','chart','currentDataUse','dataOrigin','appearanceEdits','overlayEdits','pointStyleEdits','pointStylesOnly','sources','rowSources','datasetReferences','referenceSlides']);
   const empty=key=>!Object.hasOwn(result,key)||Array.isArray(result[key])&&result[key].length===0;
   const message=typeof result.message==='string'?result.message.trim():'';
   if(result.chart!==null||result.currentDataUse!=='unchanged'||Object.keys(result).some(key=>!allowed.has(key))||
      Object.hasOwn(result,'dataOrigin')&&!['provided','clarification','conversation'].includes(result.dataOrigin)||
      Object.hasOwn(result,'pointStylesOnly')&&result.pointStylesOnly!==false||
      !['overlayEdits','pointStyleEdits','sources','rowSources','datasetReferences','referenceSlides'].every(empty)||
      !message||result.message.length>400||!/[\p{L}\p{N}]/u.test(message)||/[\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(result.message)||
      !record.pending.some(p=>p.canInterpret))throw Error('No safe appearance-only revisions or clarification returned.');
   return {...record,pending:record.pending.map(p=>p.canInterpret?{...p,reason:'Clarification needed — revise the note and review again.',canInterpret:false}:p),interpretation:'',clarification:message};
  }
  if(result.currentDataUse&&result.currentDataUse!=='unchanged')throw Error('Data changes require manual review.');
  if(result.appearanceEdits.some(edit=>Object.hasOwn(textLimits,edit?.field)&&!safeMeetingEditText(edit.value)))throw Error('AI text revision is visually blank or contains unsafe characters. Revise the note and review again.');
  const candidate=structuredClone(record.after),changes=[],seen=new Set();
  for(const edit of result.appearanceEdits){
   const key=edit.blockId+'\0'+edit.field;
   if(seen.has(key))throw Error('Conflicting revisions.');
   seen.add(key);
   const change=editAppearance(candidate,edit);
   if(change){
    if(record.changes.some(existing=>equal(existing.path,change.path)))throw Error('AI proposal conflicts with an explicit reviewed change.');
    changes.push({...change,origin:'ai'});
   }
  }
  if(!changes.length)throw Error('No changes to review.');
  // Keep the unresolved lines visible: the model cannot prove each was
  // addressed, and the user must inspect the proposed before/after values.
  return {...record,...netRevisions(record.before,candidate,[...record.changes,...changes]),pending:record.pending.map(p=>p.canInterpret?{...p,reason:'AI suggestion below — verify',canInterpret:false}:p),interpretation:typeof result.message==='string'?result.message.slice(0,400):''};
 }

 // Use the exact original note lines; model output may nominate slide
 // numbers, never inject a replacement instruction.
 function mapUnassigned(plan,eligible,assignments){
  if(!Array.isArray(assignments)||assignments.length>eligible.length)throw Error('Invalid slide mapping.');
  const seen=new Set(),records=plan.records.map(r=>({...r,pending:[...r.pending]})),mapped=new Set();
  for(const entry of assignments){
   if(!entry||!Number.isInteger(entry.index)||entry.index<0||entry.index>=eligible.length||seen.has(entry.index)||!Array.isArray(entry.slideNumbers)||!entry.slideNumbers.length||
      new Set(entry.slideNumbers).size!==entry.slideNumbers.length||entry.slideNumbers.some(n=>!Number.isInteger(n)||n<1||n>records.length))throw Error('Invalid slide mapping.');
   seen.add(entry.index);
   const note=eligible[entry.index];mapped.add(note);
   for(const number of entry.slideNumbers)records[number-1].pending.push({line:note.line,reason:'AI mapped here — verify the target',canInterpret:true});
  }
  return {...plan,records,unmapped:plan.unmapped.filter(note=>!mapped.has(note))};
 }
 function deckSnapshot(){return slideDeck.map((s,i)=>i===activeSlide?state:s.project)}
 function sameDeck(snapshot){const now=deckSnapshot();return now.length===snapshot.length&&now.every((p,i)=>equal(p,snapshot[i]))}
 function applyRevisionDeck(records){
  if(!records.length)return 0;
  for(const {index,before,after} of records){
   if(!equal(index===activeSlide?state:slideDeck[index]?.project,before))throw Error('Deck changed. Review again.');
   if(globalThis.StudioArrange?.blocked(before,after))throw Error('A locked object would change.');
   svg(-1,after);
  }
  // Validate every candidate before modifying any slide. Retain ordinary
  // per-slide undo and one explicit whole-deck undo in the revision dialog.
  for(const {index,before,after} of records){
   if(index===activeSlide)continue;
   const slide=slideDeck[index];
   slide.undo=[...(slide.undo||[]),before].slice(-40);slide.redo=[];slide.project=after;
  }
  const current=records.find(r=>r.index===activeSlide);
  if(current){undoStack.push(state);if(undoStack.length>40)undoStack.shift();applyState(current.after)}
  else applyState(state,true);
  return records.length;
 }
 // Keep the demo deterministic, with actual editable data and explicit local directives.
 function sampleMeeting(base={}){
  const shared={...structuredClone(base),projectName:'Meeting revisions · Sample',source:'Synthetic example',link:'',subtitle:'Illustrative data · USD millions',type:'bar',background:'#131923',color:'#7f9cff',seriesColors:{1:'#67c9ac'},legend:true,legendPosition:'top',grid:true,dataLabels:false,decimals:0};
  const first={...structuredClone(shared),title:'Quarterly revenue',headers:['Quarter','Actual','Plan'],rows:[['Q1',18,20],['Q2',24,25],['Q3',31,30],['Q4',35,34]]};
  const second={...structuredClone(shared),title:'Revenue by region',headers:['Region','New sales','Renewals'],rows:[['North',18,12],['South',0,8],['West',null,10],['East',14,6]]};
  const notes='Slide 1: Title: Q4 revenue leads the year\nShow data labels\n\nSlide 2: Title: Revenue mix by region\nMove legend to bottom\nHide grid';
  return {projects:[first,second],notes};
 }
 function demoURL(){const url=new URL(location.href);url.search='';url.searchParams.set('demo','meeting');url.hash='studio';return url.href}
 function openDemo(){window.open(demoURL(),'_blank','noopener,noreferrer')}
 const demoMode=typeof location!=='undefined'&&new URLSearchParams(location.search).get('demo')==='meeting';
 let lastMeetingBatch=null;
 function meeting({sampleNotes=''}={}){
  if(!prepareSlideChange())return;
  dialog?.remove();
  dialog=document.createElement('dialog');dialog.id='meetingRevisions';dialog.setAttribute('aria-label','Meeting revisions');
  dialog.innerHTML='<style>'+
  '#meetingRevisions{box-sizing:border-box;width:min(700px,94vw);max-height:90dvh;padding:22px;color:#fafafa;background:#19191d;border:1px solid #404046;border-radius:18px;box-shadow:0 24px 70px #0008;overflow:auto}'+
  '#meetingRevisions::backdrop{background:#0008}#meetingRevisions header,#meetingRevisions footer,#meetingRevisions .mrRow{display:flex;align-items:center;flex-wrap:wrap;gap:9px;margin:0 0 12px}'+
  '#meetingRevisions h2{font-size:19px;margin:0;line-height:1.3}#meetingRevisions textarea{width:100%;min-height:140px;max-height:34vh;resize:vertical;box-sizing:border-box;padding:12px;color:#f4f4f7;background:#111115;border:1px solid #404046;border-radius:10px;font:inherit;font-size:13px}'+
  '#meetingRevisions .mrSample{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;background:#272733;border:1px solid #414151;border-radius:10px;margin:10px 0 14px}#meetingRevisions .mrSample span{font-size:12px;line-height:1.4;color:#d7d2e5}#meetingRevisions .mrSample a{font-size:13px;font-weight:600;color:#e6deff;white-space:nowrap;text-decoration:underline;text-underline-offset:3px}'+
  '#meetingRevisions button{min-height:36px;margin:0;border:1px solid #46464e;border-radius:9px;padding:7px 13px;font:inherit;font-size:13px;color:#eee;background:#2a2a31}#meetingRevisions button:hover:not(:disabled){border-color:#c2b4ff}#meetingRevisions .mrPrimary{background:#e6deff;color:#17131d}#meetingRevisions button:disabled{opacity:.45}'+
  '#meetingRevisions input[type=file]{width:100%;margin-bottom:8px;font-size:13px;color:#dbdbe0}#meetingRevisions small,#meetingRevisions p{display:block;font-size:13px;line-height:1.45;color:#bdbbc8;margin:8px 0}#meetingRevisions .mrResults{display:grid;gap:8px;max-height:35vh;overflow:auto}'+
  '#meetingRevisions article{padding:12px;background:#24242a;border:1px solid #383840;border-radius:10px;overflow-wrap:anywhere}#meetingRevisions article label{display:flex;align-items:center;gap:8px;font-weight:600;font-size:13px;margin-bottom:8px}#meetingRevisions article input[type=checkbox]{width:auto;margin:0;flex:0 0 auto}#meetingRevisions article .mrEdit{align-items:flex-start;font-weight:400;padding-left:12px;margin:6px 0;gap:8px}#meetingRevisions .mrEdit span{min-width:0;overflow-wrap:anywhere}#meetingRevisions article div{font-size:13px;line-height:1.5;margin:5px 0}#meetingRevisions .mrPending{color:#e5c497}#meetingRevisions footer{position:sticky;bottom:0;margin:15px 0 -9px;padding:10px 0 9px;justify-content:flex-end;background:#19191d;border-top:1px solid #383840}#meetingRevisions [hidden]{display:none!important}</style>'+
  '<header><h2>Meeting revisions</h2><button data-close style="margin-left:auto" aria-label="Close">×</button></header>'+
  (demoMode?'<div class="mrSample"><span>Synthetic deck · No AI calls · Download to keep</span></div>':'<div class="mrSample"><span>Try the workflow without changing your current deck.</span><a data-demo target="_blank" rel="noopener noreferrer">Open sample ↗</a></div>')+
  '<p>Upload or paste notes. TXT/MD: up to 24,000 characters; review after loading. Number each slide; blank lines or unnumbered headings end a slide’s group. This review changes text and appearance, not chart data.</p>'+
  '<input type="file" accept=".txt,.md,.docx,text/plain,text/markdown" aria-label="Upload meeting notes">'+
  '<small data-upload-status role="status" hidden></small>'+
  '<textarea aria-label="Meeting notes" maxlength="24000" placeholder="Slide 1: Title: Market overview&#10;Slide 2: Move legend to bottom&#10;All slides: Replace &quot;FY25&quot; with &quot;FY26&quot;"></textarea>'+
  '<div class="mrRow"><button data-review>Review changes</button><button data-ai hidden>Interpret remaining notes with AI</button><button data-undo hidden>Undo last revisions</button></div>'+
  '<small data-disclosure hidden></small><small role="status"></small><div class="mrResults"></div>'+
  '<footer><button data-close-bottom>Cancel</button><button data-apply class="mrPrimary" disabled>Apply selected edits</button></footer>';
  document.body.append(dialog);
  const box=dialog,notes=box.querySelector('textarea'),file=box.querySelector('input[type=file]'),list=box.querySelector('.mrResults'),status=box.querySelector('small[role=status]:not([data-upload-status])'),uploadStatus=box.querySelector('[data-upload-status]');
  const demoLink=box.querySelector('[data-demo]');if(demoLink)demoLink.href=demoURL();
  const apply=box.querySelector('[data-apply]'),review=box.querySelector('[data-review]'),ai=box.querySelector('[data-ai]'),disclosure=box.querySelector('[data-disclosure]'),undoButton=box.querySelector('[data-undo]');
  let plan=null,snapshot=null,selected=new Set(),controller=null,uploadId=0,lastError='',pendingTextUpload=null,importedText=false;
  const close=()=>box.close();
  const syncUndo=()=>{undoButton.hidden=!lastMeetingBatch;undoButton.disabled=!lastMeetingBatch||!sameDeck(lastMeetingBatch.expected)};
  function invalidate(){
   controller?.abort();controller=null;plan=null;snapshot=null;lastError='';selected.clear();list.replaceChildren();apply.disabled=true;review.disabled=!!pendingTextUpload;ai.hidden=disclosure.hidden=true;status.textContent='';syncUndo();
  }
  function text(parent,label,value,klass=''){const node=document.createElement('div');node.className=klass;node.textContent=label+value;parent.append(node)}
  function choiceKey(record,change){return record.index+'|'+change.id}
  const displayValue=value=>typeof value==='boolean'?(value?'On':'Off'):String(value??'—');
  function syncSelection(){
   if(!plan)return;
   let count=0,chosen=0;
   for(const record of plan.records){
    const edits=record.changes,ids=edits.map(change=>choiceKey(record,change)),selectedCount=ids.filter(id=>selected.has(id)).length;
    count+=edits.length;chosen+=selectedCount;
    const master=list.querySelector('[data-slide-index="'+record.index+'"]');
    if(master){master.checked=edits.length>0&&selectedCount===edits.length;master.indeterminate=selectedCount>0&&selectedCount<edits.length}
   }
   const unresolved=plan.records.reduce((n,r)=>n+r.pending.length,plan.unmapped.length);
   status.textContent=chosen+' of '+count+(count===1?' edit':' edits')+' selected · '+unresolved+(unresolved===1?' note':' notes')+' to review'+(lastError?' · '+lastError:'');
   apply.disabled=!chosen||!!controller;
  }
  function draw(){
   list.replaceChildren();if(!plan)return;
   const aiAvailable=!demoMode&&!location.hostname.endsWith('github.io');
   const valid=new Set(plan.records.flatMap(record=>record.changes.map(change=>choiceKey(record,change))));
   selected=new Set([...selected].filter(id=>valid.has(id)));
   for(const record of plan.records){
    if(!record.changes.length&&!record.pending.length)continue;
    const card=document.createElement('article'),label=document.createElement('label'),check=document.createElement('input');
    check.type='checkbox';check.dataset.slideIndex=record.index;check.disabled=!record.changes.length||!!controller;
    label.append(check,document.createTextNode('Slide '+(record.index+1)+' · '+(record.before.title||'Untitled')));
    check.onchange=()=>{
     for(const change of record.changes){const id=choiceKey(record,change);if(check.checked)selected.add(id);else selected.delete(id)}
     for(const control of card.querySelectorAll('[data-edit-index]'))control.checked=check.checked;
     syncSelection();
    };
    card.append(label);
    for(const [i,change] of record.changes.entries()){
     const editLabel=document.createElement('label'),control=document.createElement('input'),copy=document.createElement('span'),id=choiceKey(record,change);
     editLabel.className='mrEdit';control.type='checkbox';control.dataset.editIndex=i;control.checked=selected.has(id);control.disabled=!!controller;
     copy.textContent=(change.origin==='ai'?'AI · ':'')+change.label+': '+displayValue(change.before)+' → '+displayValue(change.after);
     control.onchange=()=>{if(control.checked)selected.add(id);else selected.delete(id);syncSelection()};
     editLabel.append(control,copy);card.append(editLabel);
    }
    for(const pending of record.pending)text(card,'Needs review: ',pending.line+' · '+pending.reason,'mrPending');
    if(!aiAvailable&&record.pending.some(p=>p.canInterpret))text(card,'Try: ','Rewrite with an exact title, text replacement, legend/grid/label or formatting instruction. Edit data in Studio.','mrPending');
    if(record.clarification)text(card,'AI clarification: ',record.clarification,'mrPending');
    if(record.interpretation)text(card,'AI suggestion: ',record.interpretation);
    list.append(card);
   }
   if(plan.unmapped.length){
    const card=document.createElement('article');text(card,'Unassigned notes: ',aiAvailable&&plan.unmapped.some(n=>n.canMap)?'Enter slide numbers or use AI mapping.':'Enter exact slide numbers and supported text or appearance changes.','mrPending');
    for(const item of plan.unmapped)text(card,'• ',item.line+' · '+item.reason,'mrPending');
    list.append(card);
   }
   const pending=plan.records.filter(r=>r.pending.some(p=>p.canInterpret));
   const unassigned=plan.unmapped.filter(n=>n.canMap);
   ai.hidden=disclosure.hidden=(!pending.length&&!unassigned.length)||!aiAvailable;
   ai.disabled=!!controller||pending.length>6||unassigned.length>50||unassigned.some(n=>n.line.length>1200)||unassigned.map(n=>n.line).join('\n').length>12000;
   disclosure.textContent=ai.disabled&&!controller?'Review up to six AI-targeted slides or 50 short unassigned notes per batch.':'AI sends slide labels, unresolved notes and targeted slide text/appearance to the configured provider. No table values or web research. AI edits start unselected.';
   review.disabled=!!controller;syncSelection();syncUndo();
  }
  function reviewNotes(){
   if(pendingTextUpload||!prepareSlideChange())return;
   uploadMessage('');
   try{snapshot=structuredClone(deckSnapshot());lastError='';plan=proposeMeeting(notes.value,snapshot);selected=new Set(importedText?[]:plan.records.flatMap(record=>record.changes.map(change=>choiceKey(record,change))));draw()}
   catch(error){invalidate();status.textContent=error.message}
  }
  function uploadMessage(message){uploadStatus.textContent=message;uploadStatus.hidden=!message}
  function stopUpload(){uploadId++;pendingTextUpload=null;uploadMessage('')}
  const currentDialog=()=>box.isConnected&&box.open&&dialog===box;
  notes.oninput=()=>{stopUpload();invalidate()};
  file.onchange=async()=>{
   const chosen=file.files[0];if(!chosen)return;
   stopUpload();const id=uploadId;
   const plainText=/\.(txt|md)$/i.test(chosen.name);
   if(plainText){
    // Local text intake never parses, selects, applies or sends notes. A
    // replacement invalidates only the now-stale unapplied review.
    file.value='';invalidate();
    const before=notes.value,refs=deckSnapshot(),slide=activeSlide,route=location.hash;
    let deck;try{deck=structuredClone(refs)}catch{uploadMessage('Could not read the current deck. Review your slides and try again.');return}
    const read={id};pendingTextUpload=read;review.disabled=true;uploadMessage('Reading local TXT/MD notes…');
    const current=()=>currentDialog()&&pendingTextUpload===read&&uploadId===id&&notes.value===before;
    const sameSource=()=>location.hash===route&&activeSlide===slide&&deckSnapshot().every((p,i)=>p===refs[i])&&sameDeck(deck);
    try{
     const value=await PptxMeetingLocal.readNoteFile(chosen,24000);
     if(!current())return;
     if(!sameSource()){uploadMessage('The deck changed while reading. Choose the notes again.');return}
     pendingTextUpload=null;notes.value=value;importedText=true;invalidate();
     uploadMessage('Notes loaded. Edit them, then choose Review changes. No edits selected.');
     if(document.activeElement===file||document.activeElement===document.body)notes.focus();
    }catch(error){if(current())uploadMessage(sameSource()?error.message:'The deck changed while reading. Choose the notes again.')}
    finally{if(currentDialog()&&pendingTextUpload===read){pendingTextUpload=null;review.disabled=false}}
    return
   }
   if(!/\.docx$/i.test(chosen.name)){file.value='';invalidate();uploadMessage('Choose TXT, MD or DOCX.');return}
   // Preserve the established DOCX extraction and review workflow.
   importedText=false;invalidate();notes.value='';status.textContent='Reading notes…';
   try{
    const sections=await readReport(chosen);
    if(!currentDialog()||id!==uploadId)return;
    const value=sections.map(item=>item.text).join('\n\n');
    if(value.length>24000)throw Error('Use a note excerpt up to 24,000 characters.');
    notes.value=value;invalidate();reviewNotes();
   }catch(error){if(currentDialog()&&id===uploadId)status.textContent=error.message}
  };
  review.onclick=reviewNotes;
  ai.onclick=async()=>{
   if(!plan||!sameDeck(snapshot)||!prepareSlideChange()){status.textContent='Deck changed. Review again.';return}
   const eligible=plan.unmapped.filter(n=>n.canMap);
   const request=new AbortController();controller=request;lastError='';draw();
   try{
    if(eligible.length){
     status.textContent='Mapping transcript notes to slides…';
     const mapped=await requestChartResult({prompt:'Map unassigned meeting notes to existing slide labels',meetingMapping:true,meetingNotes:eligible.map(n=>n.line),
      meetingSlides:snapshot.map((p,i)=>({number:i+1,title:String(p.title||'').slice(0,150),panels:(p.infographic?.blocks||[]).slice(0,24).map(b=>String(b.title||b.kind).slice(0,180))}))},request.signal,()=>{});
     request.signal.throwIfAborted();
     if(!sameDeck(snapshot))throw Error('Deck changed. Review again.');
     plan=mapUnassigned(plan,eligible,mapped.meetingAssignments);
    }
    const work=plan.records.filter(r=>r.pending.some(p=>p.canInterpret));
    if(work.length>6){lastError='Use up to six AI-targeted slides per batch.';return}
    for(let i=0;i<work.length;i++){
     request.signal.throwIfAborted();
     const record=work[i],lines=record.pending.filter(p=>p.canInterpret).map(p=>p.line);
     const chart=aiContextChart(record.after);chart.rowCount=chart.rows.length;chart.rows=[];delete chart.selection;delete chart.source;
     const brief=lines.join('\n');
     if(brief.length>4800){record.pending.forEach(p=>{if(p.canInterpret)p.reason='Use a shorter note excerpt'});continue}
     status.textContent='Interpreting slide '+(record.index+1)+' ('+(i+1)+'/'+work.length+')…';
     try{
      const result=await requestChartResult({prompt:'Propose only incremental text or formatting appearance edits for the current slide from the following meeting notes. No web research, data changes, new charts, shapes or overlays. If ambiguous, ask for clarification. Notes:\n'+brief,chart,slides:[],destination:'current',outputMode:'slide',meetingRevision:true},request.signal,()=>{});
      request.signal.throwIfAborted();
      if(!sameDeck(snapshot))throw Error('Deck changed. Review again.');
      const interpreted=interpretMeetingResult(record,result);plan.records[record.index]=interpreted;
     }catch(error){
      if(request.signal.aborted)throw error;
      record.pending.forEach(p=>{if(p.canInterpret)p.reason=error.message.slice(0,180)});
     }
    }
   }catch(error){if(!request.signal.aborted)lastError=error.message}
   finally{if(controller===request){controller=null;draw()}}
  };
  apply.onclick=()=>{
   if(!plan||!selected.size||!prepareSlideChange())return;
   if(!sameDeck(snapshot)){status.textContent='Deck changed. Review again.';apply.disabled=true;return}
   const records=plan.records.map(record=>selectRevision(record,new Set(record.changes.filter(change=>selected.has(choiceKey(record,change))).map(change=>change.id)))).filter(record=>record.changes.length);
   try{
    const count=applyRevisionDeck(records),expected=structuredClone(deckSnapshot());
    lastMeetingBatch={expected,records:records.map(r=>({index:r.index,before:expected[r.index],after:r.before}))};
    invalidate();status.textContent='Updated '+count+' slide'+(count===1?'':'s')+'.';syncUndo();
   }catch(error){status.textContent=error.message}
  };
  undoButton.onclick=()=>{
   if(!lastMeetingBatch||!prepareSlideChange()||!sameDeck(lastMeetingBatch.expected)){status.textContent='Deck changed. Use individual slide Undo.';return}
   try{applyRevisionDeck(lastMeetingBatch.records);lastMeetingBatch=null;stopUpload();invalidate();status.textContent='Revisions undone.'}
   catch(error){status.textContent=error.message}
  };
  box.querySelector('[data-close]').onclick=box.querySelector('[data-close-bottom]').onclick=close;
  box.onclose=()=>{stopUpload();controller?.abort();box.remove()};
  syncUndo();box.showModal();
  if(sampleNotes){notes.value=sampleNotes;reviewNotes();review.focus()}else notes.focus();
 }

 if(typeof document==='undefined'){module.exports={pattern,scan,issues,replaceSlides,parseMeeting,proposeMeeting,interpretMeetingResult,editAppearance,applyRevisionDeck,mapUnassigned,selectRevision,sampleMeeting};return}
 let dialog;
 function open(mode='find'){
  if(!prepareSlideChange())return;
  dialog?.remove();
  dialog=document.createElement('dialog');
  dialog.id='deckReview';
  dialog.setAttribute('aria-label','Review slides');
  dialog.innerHTML=`<style>
  #deckReview{width:min(540px,94vw);padding:20px;color:#fafafa;background:#19191d;border:1px solid #404046;border-radius:19px;box-shadow:0 24px 70px #0008}
  #deckReview::backdrop{background:#0008}
  #deckReview header,#deckReview footer,#deckReview .drLine{display:flex;align-items:center;gap:8px;margin:0 0 12px;flex-wrap:wrap}
  #deckReview button,#deckReview input{margin:0;min-height:34px;font:inherit;font-size:13px;border-radius:9px;padding:7px 11px}
  #deckReview button{color:#eee;background:#2a2a31;border:1px solid #42424b}
  #deckReview button:hover{border-color:#c2b4ff}
  #deckReview button[aria-pressed=true],#deckReview .drApply{color:#111;background:#e6deff}
  #deckReview input[type=text]{flex:1;min-width:115px;background:#111115;color:white}
  #deckReview select{width:auto;min-height:36px;padding:6px 28px 6px 10px;font-size:13px}
  #deckReview label{display:flex;align-items:center;gap:6px}
  #deckReview input[type=checkbox]{width:auto}
  #deckReview [hidden]{display:none!important}
  #deckReview .drResults{overflow:auto;max-height:45vh;display:grid;gap:6px}
  #deckReview .drResults button{display:block;text-align:left;white-space:normal;height:auto;line-height:1.5;overflow-wrap:anywhere}
  #deckReview small{display:block;color:#bdbbc8;margin:8px 0}
  </style>
  <header><button data-find>Find &amp; replace</button><button data-layout>Check layout</button><button style="margin-left:auto" aria-label="Close">×</button></header>
  <section>
  <div class="drLine"><input type="text" maxlength="250" placeholder="Find text" aria-label="Find text"><select aria-label="Search scope"><option value="deck">All slides</option><option value="current">This slide</option></select></div>
  <div class="drLine"><label><input type="checkbox">Match case</label></div>
  <footer><input type="text" maxlength="250" placeholder="Replace with" aria-label="Replace with"><button class="drApply" disabled>Replace all</button></footer>
  </section><small role="status"></small><div class="drResults"></div>`;
  document.body.append(dialog);
  const [find,layout,close,apply]=dialog.querySelectorAll('button');
  const [query,exact,replacement]=dialog.querySelectorAll('input');
  const scope=dialog.querySelector('select');
  scope.hidden=slideDeck.length===1;
  const list=dialog.querySelector('.drResults'),status=dialog.querySelector('small');
  let reviewed=[];
  function render(){
   const check=mode==='layout';
   apply.textContent=scope.value==='current'?'Replace here':'Replace all';
   find.setAttribute('aria-pressed',String(!check));layout.setAttribute('aria-pressed',String(check));
   dialog.querySelector('section').hidden=check;
   list.replaceChildren();apply.disabled=true;
   reviewed=slideDeck.map((s,i)=>i===activeSlide?state:s.project);
   if(!check&&!query.value){status.textContent='';return}
   const re=check?null:pattern(query.value,exact.checked);
   let total=0,writable=0;
   reviewed.forEach((project,i)=>{
    if(!check&&scope.value==='current'&&i!==activeSlide)return;
    const matches=check?issues(project):scan(project,re,replacement.value);
    if(!matches.length)return;
    const row=document.createElement('button');
    row.textContent='Slide '+(i+1)+' · '+(project.title||'Untitled');
    for(const hit of matches.slice(0,5)){
     const line=document.createElement('div');
     if(check)line.textContent=hit;
     else{
      const x=Math.max(0,hit.value.search(re)-32);
      line.textContent=hit.label+(hit.reason?' ('+hit.reason+')':'')+' · '+(x?'…':'')+hit.value.slice(x,x+110);
     }
     row.append(line);
    }
    if(matches.length>5)row.append('+'+(matches.length-5)+' more');
    total+=check?matches.length:matches.reduce((sum,m)=>sum+m.count,0);
    if(!check)writable+=matches.reduce((sum,m)=>sum+(m.reason?0:m.count),0);
    row.onclick=()=>{
     if(!unchanged()||!prepareSlideChange())return;
     dialog.close();storeCurrentSlide();showSlide(i);
    };
    list.append(row);
   });
   apply.disabled=!writable;
   status.textContent=check?(total?total+(total===1?' possible layout issue':' possible layout issues'):'No overlaps or edge issues detected'):
    total+(total===1?' match on ':' matches on ')+list.childElementCount+(list.childElementCount===1?' slide':' slides')+(writable<total?' · '+(total-writable)+' protected':'');
  }
  function unchanged(){
   if(slideDeck.length===reviewed.length&&reviewed.every((p,i)=>p===(i===activeSlide?state:slideDeck[i].project)))return true;
   render();status.textContent='Slides changed. Review the updated matches.';return false;
  }
  apply.onclick=()=>{
   if(!query.value||!unchanged()||!prepareSlideChange())return;
   const count=replaceSlides(pattern(query.value,exact.checked),replacement.value,scope.value==='current'?activeSlide:null);
   render();status.textContent='Updated '+count+(count===1?' slide':' slides');
  };
  close.onclick=()=>dialog.close();
  find.onclick=()=>{mode='find';render();query.focus()};
  layout.onclick=()=>{mode='layout';render()};
  dialog.oninput=render;
  scope.onchange=render;
  // Use the same dialog for the keyboard shortcut and ribbon. Keep Enter
  // in search non-destructive: it visits the first matching slide.
  query.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();list.firstElementChild?.click()}};
  dialog.onclose=event=>event.target.remove();
  render();dialog.showModal();if(mode==='find')query.focus();
 }
 window.DeckReview={open,meeting,openDemo};
 // Only initialize a fresh isolated demo tab. A reload must restore the user's
 // ongoing demo edits, not replace them with the original sample.
 if(demoMode&&!recoveredStudio&&location.hash==='#studio'){
  const {projects,notes}=sampleMeeting(initial);
  openDeckProject({...projects[0],deck:{active:0,slides:[null,projects[1]]}});
  meeting({sampleNotes:notes});
 }
})();
