// Browser only. Provider output is untrusted evidence, never a command.
// No provider, filesystem, UI, network or execution integration.
(function(root){
 'use strict';
 const common=typeof module!=='undefined'&&module.exports,Revision=common?require('./pptx-revise.js'):root.PptxRevision;
 const fail=m=>{throw Error(m)},own=(o,k)=>Object.hasOwn(o,k),plain=o=>!!o&&Object.getPrototypeOf(o)===Object.prototype;
 const exact=(o,keys)=>plain(o)&&Object.keys(o).length===keys.length&&keys.every(k=>own(o,k));
 const dense=(a,max,min=1)=>Array.isArray(a)&&a.length>=min&&a.length<=max&&Object.keys(a).length===a.length&&Array.from({length:a.length},(_,i)=>own(a,i)).every(Boolean);
 const freeze=o=>{if(o&&typeof o==='object'){Object.values(o).forEach(freeze);Object.freeze(o)}return o};
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),norm=s=>s.normalize('NFKC').toLowerCase();
 const unsafe=/[\p{Cc}\p{Cs}\p{Default_Ignorable_Code_Point}\p{Noncharacter_Code_Point}\ufffd\u2028\u2029\u2800]/u;
 const visible=s=>typeof s==='string'&&s.length>0&&s.length<=150&&s.trim()===s&&!unsafe.test(s)&&/[\p{L}\p{N}]/u.test(s);
 const token=String.raw`[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?`,esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const mention=(s,label)=>new RegExp('(?:^|[^\\p{L}\\p{N}\\p{M}_])'+esc(norm(label))+'(?=$|[^\\p{L}\\p{N}\\p{M}_])','u').test(norm(s));
 const reasons=['ambiguous','relative','missing','unsupported','conflict'];
 const lineKeys=['noteIndex','disposition','targetId','categorySpan','valueSpan','previousSpan','reason'];
 function prepare(plan,input){
  if(!exact(input,['seriesId','rowIndexes','notesText','sourceSha256'])||typeof input.seriesId!=='string'||!dense(input.rowIndexes,20)||new Set(input.rowIndexes).size!==input.rowIndexes.length||typeof input.notesText!=='string'||input.notesText.length>3000)fail('Choose a series, up to 20 categories and a short excerpt.');
  const id=plan?.identity;
  if(!plain(id)||plan.hidden!==undefined&&plan.hidden!==false||own(id,'chartRelId')||own(id,'kind')||own(plan,'valueConstraint')||!/^([a-f0-9]{64})$/.test(id.sha256)||input.sourceSha256!==id.sha256||!Number.isInteger(id.slideNumber)||id.slideNumber<1||id.slideNumber>30||!/^ppt\/slides\/[^/]+\.xml$/.test(id.slidePart)||!/^\d+$/.test(id.frameId)||!/^ppt\/charts\/[^/]+\.xml$/.test(id.chartPart)||!/^ppt\/embeddings\/[^/]+\.xlsx$/.test(id.workbookPart)||!dense(plan.series,100))fail('Choose a fresh verified ordinary visible native chart.');
  const all=plan.series;if(all.some(s=>!plain(s)||typeof s.id!=='string'||!visible(s.name)||!dense(s.categories,500)||!dense(s.values,500)||!dense(s.sourceErrors,500)||s.categories.length!==s.values.length||s.categories.length!==s.sourceErrors.length||s.categories.some(v=>typeof v!=='string')||s.values.some(v=>v!==null&&!Revision.validNativeNumber(v))||s.sourceErrors.some(v=>v!==null&&typeof v!=='string'))||new Set(all.map(s=>s.id)).size!==all.length)fail('Series identity or source rows are ambiguous.');
  const selected=all.find(s=>s.id===input.seriesId);if(!selected||all.filter(s=>norm(s.name)===norm(selected.name)).length!==1||typeof selected.formula!=='string')fail('Choose one verified native series.');
  const rows=input.rowIndexes.map((i,n)=>{const label=selected.categories[i];if(!Number.isInteger(i)||i<0||i>=selected.categories.length||!visible(label)||!/[\p{L}]/u.test(label)||selected.categories.filter(v=>norm(v)===norm(label)).length!==1||all.some(s=>norm(s.name)===norm(label))||selected.sourceErrors[i]!==null||!Revision.validNativeNumber(selected.values[i]))fail('Choose only distinct existing verified numeric categories with unambiguous text labels.');return {targetId:'t'+n,rowIndex:i,label,before:selected.values[i]}});
  const notes=input.notesText.split(/\r?\n/).map((text,index)=>({index,text})).filter(n=>n.text.trim());
  if(!dense(notes,15)||notes.some(n=>n.text.length>400||unsafe.test(n.text)||!/[\p{L}\p{N}]/u.test(n.text)))fail('Use 1–15 visible nonblank note lines, up to 400 characters each.');
  // Source identities, old data and unselected labels remain local. IDs are request-local.
  const payload={seriesLabel:selected.name,targets:rows.map(r=>({targetId:r.targetId,label:r.label})),notes};
  return freeze({plan:structuredClone(plan),input:structuredClone(input),rows,payload});
 }
 function span(line,s){if(!exact(s,['start','end'])||!Number.isInteger(s.start)||!Number.isInteger(s.end)||s.start<0||s.end<=s.start||s.end>line.length)fail('Invalid evidence span.');return line.slice(s.start,s.end)}
 function sameSpan(a,b){return a.start===b.start&&a.end===b.end}
 function capture(line,category){
  // A narrow affirmative whole-line grammar is deliberately independent of
  // the model. Arbitrary prose, negation, conflicting discussion and relative
  // calculations remain unresolved even if a model calls them affirmative.
  const c=esc(category),C='('+c+')',V='('+token+')',patterns=[
   [new RegExp('^For '+C+", let's settle on "+V+'\\.?$','du'),1,2,0],
   [new RegExp("^Let's use "+V+' for '+C+'\\.?$','du'),2,1,0],
   [new RegExp('^(?:Set|Change|Update) '+C+' to '+V+'\\.?$','du'),1,2,0],
   [new RegExp('^(?:Change|Update) '+C+' from '+V+' to '+V+'\\.?$','du'),1,3,2]
  ];
  const matches=patterns.flatMap(([re,c,v,o])=>{const m=re.exec(line);if(!m)return [];const ss=i=>({start:m.indices[i][0],end:m.indices[i][1]});return [{category:ss(c),value:ss(v),previous:o?ss(o):null}]});return matches.length===1?matches[0]:null;
 }
 function proposal(plan,input,session,response){
  const current=prepare(plan,input);if(!same(current,session))fail('Source, scope or note excerpt changed. Review again.');
  if(!exact(response,['dispositions'])||!dense(response.dispositions,15)||response.dispositions.length!==current.payload.notes.length)fail('Expected exactly one disposition per note.');
  const seen=new Set(),targets=new Set(),candidates=[],holds=[],selected=plan.series.find(s=>s.id===input.seriesId);
  for(const entry of response.dispositions){
   if(!exact(entry,lineKeys)||!Number.isInteger(entry.noteIndex)||seen.has(entry.noteIndex))fail('Malformed or duplicate note disposition.');seen.add(entry.noteIndex);
   const note=current.payload.notes.find(n=>n.index===entry.noteIndex);if(!note)fail('Unknown note index.');const line=note.text;
   const hold=reason=>holds.push({noteIndex:note.index,text:line,reason});
   if(entry.disposition==='hold'){if(entry.targetId!==null||entry.categorySpan!==null||entry.valueSpan!==null||entry.previousSpan!==null||!reasons.includes(entry.reason))fail('Invalid hold shape.');hold(entry.reason);continue}
   if(entry.disposition!=='candidate'||entry.reason!==null||typeof entry.targetId!=='string')fail('Invalid candidate shape.');
   const row=current.rows.find(r=>r.targetId===entry.targetId);if(!row)fail('Unknown local row target.');
   const category=span(line,entry.categorySpan),literal=span(line,entry.valueSpan),previous=entry.previousSpan===null?null:span(line,entry.previousSpan);
   if(category!==row.label)fail('Evidence does not name the exact selected target.');
   const grammar=capture(line,row.label);if(!grammar){hold('unsupported');continue}
   if(!sameSpan(grammar.category,entry.categorySpan)||!sameSpan(grammar.value,entry.valueSpan)||Boolean(grammar.previous)!==Boolean(entry.previousSpan)||grammar.previous&&!sameSpan(grammar.previous,entry.previousSpan))fail('Evidence must cover the complete category and numeric tokens.');
   if(targets.has(row.rowIndex)||selected.categories.some((c,i)=>i!==row.rowIndex&&visible(c)&&mention(line,c))||plan.series.some(s=>s.id!==selected.id&&mention(line,s.name))||current.payload.notes.some(n=>n.index!==note.index&&mention(n.text,row.label))){hold('conflict');continue}
   try{
    const value=Revision.parseNumericEdit(literal);if(previous!==null&&Revision.parseNumericEdit(previous)!==row.before)fail('Previous value does not match verified source.');
    const directive='Slide '+plan.identity.slideNumber+': Series '+JSON.stringify(selected.name)+', Category '+JSON.stringify(row.label)+', Value: '+String(value);
    const staged=Revision.stageNotes(plan,directive);targets.add(row.rowIndex);candidates.push({id:'n'+note.index,noteIndex:note.index,text:line,targetId:row.targetId,rowIndex:row.rowIndex,category:row.label,evidence:{category:structuredClone(entry.categorySpan),value:structuredClone(entry.valueSpan),previous:structuredClone(entry.previousSpan)},before:staged.report[0].before,after:staged.report[0].after,checked:false});
   }catch(error){hold(error.message)}
  }
  return freeze({candidates:candidates.sort((a,b)=>a.noteIndex-b.noteIndex),holds:holds.sort((a,b)=>a.noteIndex-b.noteIndex)});
 }
 function stageSelection(plan,input,session,response,review,approvals,whole){
  const fresh=proposal(plan,input,session,response);if(!same(fresh,review)||fresh.holds.length||!fresh.candidates.length||whole!==true||!dense(approvals,15)||approvals.length!==fresh.candidates.length)fail('Resolve every hold and approve every item and the complete review.');
  const ids=new Set();for(const a of approvals){const c=fresh.candidates.find(c=>c.id===a?.id);if(!exact(a,['id','targetId','value'])||!c||ids.has(a.id)||a.targetId!==c.targetId||a.value!==c.after)fail('Confirm each exact target and absolute value explicitly.');ids.add(a.id)}
  const selected=plan.series.find(s=>s.id===input.seriesId),directives=fresh.candidates.map(c=>'Slide '+plan.identity.slideNumber+': Series '+JSON.stringify(selected.name)+', Category '+JSON.stringify(c.category)+', Value: '+String(c.after));
  // Produces only the existing local draft; native file verification and a
  // separate original-copy workflow remain required by the production caller.
  return Revision.stageNotes(plan,directives.join('\n'));
 }
 const api=Object.freeze({prepare,proposal,stageSelection});if(common)module.exports=api;else root.PptxNativeAIEvidence=api;
})(globalThis);
