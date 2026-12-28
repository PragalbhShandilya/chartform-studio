// Explicit per-line slide routing for local meeting notes. This proposes and
// stages drafts only; the native batch engine verifies the original file and
// makes a single atomic copy. No provider, storage, file I/O or UI.
(function(root){
 'use strict';
 const common=typeof module!=='undefined'&&module.exports;
 const Local=common?require('./pptx-meeting-local.js'):root.PptxMeetingLocal;
 const fail=message=>{throw Error(message)};
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const freeze=value=>{if(value&&typeof value==='object'){for(const item of Object.values(value))freeze(item);Object.freeze(value)}return value};
 const unsafe=/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u;
 const visible=value=>typeof value==='string'&&value.length>0&&!unsafe.test(value);
 function route(targets,notesText){
  if(!Local||!Array.isArray(targets)||targets.length<2||targets.length>3)fail('Select two or three distinct verified native chart slides.');
  if(typeof notesText!=='string'||notesText.length>12000)fail('Enter explicit numbered slide instructions, up to 12,000 characters.');
  const lines=notesText.split(/\r?\n/).map((text,i)=>({text,line:i+1,id:'line-'+(i+1)})).filter(x=>!/^ *$/.test(x.text));
  if(!lines.length||lines.length>30||lines.reduce((n,l)=>n+l.text.length,0)>6000)fail('Use 1–30 short nonblank instructions, at most 6,000 characters.');
  const bySlide=new Map(),owned=new Set(),hashes=new Set();
  for(const target of targets){
   const plan=target?.plan,identity=plan?.identity,number=identity?.slideNumber;
   if(!identity||!Number.isInteger(number)||number<1||number>30||!/^[a-f0-9]{64}$/.test(identity.sha256)||Object.hasOwn(identity,'chartRelId')||identity.kind||plan.valueConstraint||!Array.isArray(plan.series)||!plan.series.length)fail('Choose ordinary single-chart slides from one original presentation.');
   if(bySlide.has(number))fail('Choose distinct slide targets.');
   hashes.add(identity.sha256);
   for(const part of [identity.slidePart,identity.chartPart,identity.workbookPart]){
    if(!visible(part)||owned.has(part.toLowerCase()))fail('Shared or ambiguous target package parts.');
    owned.add(part.toLowerCase());
   }
   const mode=target.mode;
   if(!['title','seriesValues'].includes(mode))fail('Choose one title or one series per slide.');
   if(mode==='title'&&(target.seriesId!=null||target.rowIndexes!=null))fail('Choose only a title on its selected slide.');
   if(mode==='title'&&(!plan.title?.supported||!visible(plan.title.text)))fail('Choose a visibly unambiguous title.');
   if(mode==='seriesValues'){
    if(typeof target.seriesId!=='string'||!target.seriesId)fail('Choose an exact series on each selected slide.');
    if(plan.series.some(s=>!visible(s.name)||!Array.isArray(s.categories)||s.categories.some(v=>!visible(v))))fail('Chart labels are missing or visually ambiguous.');
   }
   const input={mode,...(mode==='seriesValues'?{seriesId:target.seriesId,...(target.rowIndexes==null?{}:{rowIndexes:structuredClone(target.rowIndexes)})}:{})};
   bySlide.set(number,{plan,input,lines:[]});
  }
  if(hashes.size!==1)fail('All targets must share the same original presentation.');
  for(const line of lines){
   // A single top-level list wrapper may precede a complete explicit directive.
   // No indentation, nested/numbered/checklist bullets or implicit headings.
   // Keep the original raw line; the existing exact grammar sees only content.
   const wrapper=/^[-*•] (?=(?:Slide|slide) )/u.exec(line.text),offset=wrapper?.[0].length||0;
   line.directiveText=line.text.slice(offset);line.evidenceOffset=offset;
   const match=/^ *(?:Slide|slide) ([1-9]\d*): +\S.* *$/.exec(line.directiveText);
   if(!match||line.text.length>400||unsafe.test(line.text))fail('Line '+line.line+': explicitly name the slide and a complete instruction; nothing was staged.');
   const group=bySlide.get(Number(match[1]));
   if(!group)fail('Line '+line.line+': instruction names an unselected slide; nothing was staged.');
   group.lines.push(line);
  }
  if([...bySlide.values()].some(g=>!g.lines.length))fail('Every chosen slide needs an explicit instruction.');
  return [...bySlide.values()].sort((a,b)=>a.plan.identity.slideNumber-b.plan.identity.slideNumber);
 }
 function build(targets,notesText){
  const groups=route(targets,notesText),candidates=[];
  for(const group of groups){
   const input={...group.input,notesText:group.lines.map(l=>l.directiveText).join('\n')};
   const proposal=Local.propose(group.plan,input);
   if(proposal.unresolved.length||proposal.candidates.length!==group.lines.length){
    const unresolved=proposal.unresolved[0],line=unresolved?group.lines[unresolved.line-1]?.line:group.lines[0].line;
    fail('Line '+line+': '+(unresolved?.reason||'Unresolved instruction.')+' Entire batch held.');
   }
   group.local={input,proposal};
   for(const c of proposal.candidates){
    const line=group.lines[c.line-1];
    const evidence=structuredClone(c.evidence),offset=line.evidenceOffset;
    evidence.start+=offset;evidence.end+=offset;
    if(evidence.previous){evidence.previous.start+=offset;evidence.previous.end+=offset}
    if(line.text.slice(evidence.start,evidence.end)!==evidence.literal||evidence.previous&&line.text.slice(evidence.previous.start,evidence.previous.end)!==evidence.previous.literal)fail('Original note evidence changed; nothing was staged.');
    candidates.push({...structuredClone(c),id:line.id,line:line.line,text:line.text,evidence,slideNumber:group.plan.identity.slideNumber,checked:false});
   }
  }
  return {groups,proposal:freeze({notesText,targets:groups.map(g=>({identity:structuredClone(g.plan.identity),planSnapshot:structuredClone(g.plan),input:g.local.input})),candidates:candidates.sort((a,b)=>a.line-b.line)})};
 }
 function propose(targets,notesText){return build(targets,notesText).proposal}
 function stageSelection(targets,notesText,proposal,selectedIds){
  const current=build(targets,notesText);
  if(!proposal||!eq(current.proposal,proposal))fail('Original plan or proposal changed; review again.');
  if(!Array.isArray(selectedIds)||selectedIds.length!==current.proposal.candidates.length||new Set(selectedIds).size!==selectedIds.length||current.proposal.candidates.some(c=>!selectedIds.includes(c.id)))fail('Approve every distinct proposed change before staging the complete batch.');
  return current.groups.map(g=>Local.stageSelection(g.plan,g.local.input,g.local.proposal,g.local.proposal.candidates.map(c=>c.id)));
 }
 const api=Object.freeze({propose,stageSelection});if(common)module.exports=api;else root.PptxMeetingBatch=api;
})(globalThis);
