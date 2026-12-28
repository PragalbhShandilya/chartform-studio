// Bounded, deterministic, local-only meeting-note suggestions for the existing
// original-PowerPoint revision preview. No provider, file I/O, UI or persistence.
(function(root){
 'use strict';
 const common=typeof module!=='undefined'&&module.exports;
 const Revision=common?require('./pptx-revise.js'):root.PptxRevision;
 const fail=message=>{throw Error(message)};
 const safeLine=value=>typeof value==='string'&&value.length>0&&value.length<=400&&!!value.trim()&&!/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069\ud800-\udfff\ufffe\uffff]/u.test(value);
 const label=value=>safeLine(value)&&value.length<=150&&value===value.trim();
 const normalize=value=>String(value).normalize('NFKC').toLowerCase();
 const numericToken=String.raw`[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?`,numericLabel=new RegExp('^'+numericToken+'$');
 const quotedYear=/^(?:19|20)[0-9]{2}$/;
 const escapeRegex=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const named=(value,quotedOnly=false)=>{const e=escapeRegex(value);return '(?:'+(quotedOnly?'':e+'|')+'"'+e+'"|“'+e+'”)'};
 const mentions=(text,value)=>[...text.matchAll(new RegExp(String.raw`(^|[^\p{L}\p{N}\p{M}_])`+escapeRegex(value)+String.raw`(?![\p{L}\p{N}\p{M}_])`,'gu'))].length;
 const mentionsNormalized=(text,value)=>mentions(normalize(text),normalize(value))>0;
 const freeze=value=>{if(value&&typeof value==='object'){for(const item of Object.values(value))freeze(item);Object.freeze(value)}return value};
 function localScope(plan,input){
  if(!Revision||!plan?.identity||!Number.isInteger(plan.identity.slideNumber)||plan.identity.slideNumber<1||plan.identity.slideNumber>30||typeof plan.identity.sha256!=='string')fail('Choose a verified original PowerPoint chart first.');
  const mode=input?.mode,notesText=input?.notesText;
  if(!['title','seriesValues'].includes(mode)||typeof notesText!=='string'||notesText.length>12000)fail('Choose one title or native series and a bounded note excerpt.');
  const notes=notesText.split(/\r?\n/).map((text,index)=>({id:'n'+index,line:index+1,text})).filter(note=>note.text.trim());
  if(!notes.length||notes.length>30||notes.reduce((n,note)=>n+note.text.length,0)>6000)fail('Use 1–30 short nonblank note lines, at most 6,000 characters.');
  const scope={slideNumber:plan.identity.slideNumber,mode,rows:[],otherSeries:[]};
  if(mode==='title'){
   if(!plan.title?.supported||input.seriesId!=null||input.rowIndexes?.length)fail('Choose one supported title without series targets.');
  }else{
   const all=plan.series||[],matches=all.filter(s=>s.id===input.seriesId);
   if(matches.length!==1)fail('Choose exactly one verified native series.');
   const series=matches[0];if(!label(series.name)||all.filter(s=>normalize(s.name)===normalize(series.name)).length!==1||!Array.isArray(series.categories)||!Array.isArray(series.values)||!Array.isArray(series.sourceErrors)||series.categories.length!==series.values.length||series.sourceErrors.length!==series.values.length)fail('Selected series or exact source verification is ambiguous.');
   const selected=input.rowIndexes??series.values.map((_,i)=>i);
   if(!Array.isArray(selected)||!selected.length||selected.length>500||new Set(selected).size!==selected.length||selected.some(i=>!Number.isInteger(i)||i<0||i>=series.values.length))fail('Choose distinct existing source rows.');
   const counts=new Map();for(const name of series.categories)if(label(name))counts.set(normalize(name),(counts.get(normalize(name))||0)+1);
   scope.seriesLabel=series.name;scope.seriesId=series.id;scope.otherSeries=all.filter(s=>s.id!==series.id&&label(s.name)).map(s=>s.name);
   // Keep all labels locally for conflict detection; only selected, exact,
   // unique, source-verified numeric rows may become suggested edits.
   scope.allLabels=series.categories.filter(label);
   scope.rows=selected.filter(i=>{const name=series.categories[i];return label(name)&&counts.get(normalize(name))===1&&(!numericLabel.test(normalize(name))||quotedYear.test(name))&&normalize(name)!==normalize(series.name)&&series.sourceErrors[i]===null&&Revision.validNativeNumber(series.values[i])}).map(i=>({rowIndex:i,label:series.categories[i],before:series.values[i]}));
   if(scope.rows.length>100)fail('Choose at most 100 eligible source rows.');
  }
  const canonical={mode,notesText,...(scope.mode==='seriesValues'?{seriesId:scope.seriesId,...(input.rowIndexes==null?{}:{rowIndexes:[...input.rowIndexes]})}:{})};
  return {scope,notes,canonical};
 }
 function matchesEvidence(scope,text){
  // Whole-line, affirmative, absolute replacements only. This grammar is
  // deterministic; no inference or interpretation of arbitrary prose.
  const prefix=' *(?:(?:Slide|slide) '+scope.slideNumber+': +)?',end='(?:\\.)? *$',options=[];
  const capture=(row,head,content,tail,explicitSeries=false)=>{
   const match=new RegExp('^('+prefix+head+')('+content+')'+tail+end,'u').exec(text);
   if(match){const literal=match[2],start=match[1].length;options.push({row,literal,start,end:start+literal.length,explicitSeries})}
  };
  const captureCompare=(row,head,explicitSeries=false)=>{
   // Both operands must be complete numeric tokens, and the previous
   // value's evidence is retained separately from the replacement.
   const match=new RegExp('^('+prefix+head+' +from +)('+numericToken+')( +to +)('+numericToken+')'+end,'u').exec(text);
   if(match){const oldStart=match[1].length,start=oldStart+match[2].length+match[3].length;options.push({row,literal:match[4],start,end:start+match[4].length,explicitSeries,previous:{literal:match[2],start:oldStart,end:oldStart+match[2].length}})}
  };
  const action='(?:[Ss]et|[Cc]hange|[Uu]pdate|[Mm]ake)';
  const compareAction='(?:[Ss]et|[Cc]hange|[Uu]pdate)';
  if(scope.mode==='title'){
   const head='(?:(?:[Ss]et|[Cc]hange|[Uu]pdate|[Rr]ename) +(?:the +)?[Tt]itle +to +|[Tt]itle: +)';
   capture(null,head+'"','[^"“”]+','"');capture(null,head+'“','[^"“”]+','”');
  }else{
   const series=named(scope.seriesLabel);
   for(const row of scope.rows){const category=named(row.label,quotedYear.test(row.label));
    capture(row,action+' +'+category+' +(?:to +|= +)',numericToken,'');
    captureCompare(row,compareAction+' +'+category);
    captureCompare(row,compareAction+' +'+series+' +(?:for|in) +'+category,true);
    capture(row,'[Mm]ake +'+category+' +',numericToken,'');
    capture(row,'[Ff]or +'+category+', +'+action+' +(?:the +)?'+series+' +(?:to +|= +)?',numericToken,'',true);
    capture(row,action+' +'+series+' +(?:for|in) +'+category+' +(?:to +|= +)',numericToken,'',true);
    capture(row,'[Ss]eries '+series+', +[Cc]ategory '+category+', +[Vv]alue: +',numericToken,'',true);
   }
  }
  const distinct=[...new Map(options.map(option=>[JSON.stringify(option),option])).values()];
  if(distinct.length!==1)return null;
  const option=distinct[0];
  if(scope.mode==='seriesValues'&&scope.allLabels.some(other=>mentions(text,other)!==(other===option.row.label?1:0)))return null;
  return option;
 }
 function propose(plan,input){
  const {scope,notes,canonical}=localScope(plan,input),candidates=[],unresolved=[];
  const hold=(note,reason)=>unresolved.push({id:note.id,line:note.line,text:note.text,reason});
  // Fail closed: only exact scope headings or an affirmative whole-line
  // replacement are understood. Any other nonempty line may be a chart
  // heading or scope change; hold all later suggestions until the person
  // supplies a clean excerpt. We cannot identify another chart from prose.
  let pendingSlide=false,pendingSeries=false,pendingChart=false;
  for(const note of notes){
   const text=note.text,valid=safeLine(text),explicit=/^ *(?:Slide|slide) +([1-9]\d*):/.exec(text);
   const selectedSlide=!!explicit&&Number(explicit[1])===scope.slideNumber;
   const rest=selectedSlide?text.slice(explicit[0].length):text;
   const slideHeading=/^ *(?:Slide|slide) +([1-9]\d*): *$/.exec(text);
   const seriesHeading=scope.mode==='seriesValues'?[scope.seriesLabel,...scope.otherSeries].filter(name=>new RegExp('^ *(?:Series|series) +'+named(name)+': *$','u').test(rest)):[];
   const evidence=valid?matchesEvidence(scope,text):null;
   const otherSeries=scope.otherSeries.some(name=>mentionsNormalized(text,name));
   if(!valid){pendingChart=true;hold(note,'Unresolved line; use a fresh, clearly scoped excerpt.');continue}
   if(!evidence){
    if(slideHeading){pendingSlide=Number(slideHeading[1])!==scope.slideNumber;hold(note,'Scope heading only; no change proposed.');continue}
    if(seriesHeading.length===1){
     if(selectedSlide)pendingSlide=false;
     pendingSeries=seriesHeading[0]!==scope.seriesLabel;
     hold(note,'Scope heading only; no change proposed.');continue
    }
    pendingChart=true;
    const relative=scope.mode==='seriesValues'&&(!explicit||selectedSlide)&&/^ *(?:increase|decrease|raise|lower|reduce|change|update) +.+ +by +.+$/i.test(rest);
    hold(note,relative?'Relative changes are not supported. Confirm the approved final value and name the exact category, e.g. Set "Category" to <number>.':'Unresolved instruction or scope; use a fresh excerpt for the intended chart.');continue;
   }
   if(otherSeries){pendingChart=true;hold(note,'Ambiguous series reference; use a fresh excerpt for the intended chart.');continue}
   if(selectedSlide)pendingSlide=false;
   if(evidence.explicitSeries)pendingSeries=false;
   if(pendingChart){hold(note,'Chart scope is unclear after an unresolved line; select the intended chart and use a fresh clean excerpt.');continue}
   if(pendingSlide||pendingSeries){hold(note,'Target scope is unclear after another heading; explicitly name the selected '+(pendingSlide&&pendingSeries?'slide and series':pendingSlide?'slide':'series')+'.');continue}
   const sameTarget=other=>scope.mode==='title'?/\btitle\b/i.test(other.text):mentionsNormalized(other.text,evidence.row.label);
   if(notes.some(other=>other.id!==note.id&&sameTarget(other))){hold(note,'Competing note mentions the same target; clarify which instruction to keep.');continue}
   try{
    const prefix='Slide '+scope.slideNumber+': ';
    let directive;
    if(scope.mode==='title'){
     if(!label(evidence.literal))fail('Enter a supported explicit title.');
     directive=prefix+'Title: '+JSON.stringify(evidence.literal);
    }else{
     const value=Revision.parseNumericEdit(evidence.literal);
     if(evidence.previous&&Revision.parseNumericEdit(evidence.previous.literal)!==evidence.row.before)fail('Previous value in the note does not exactly match the verified source cell.');
     directive=prefix+'Series '+JSON.stringify(scope.seriesLabel)+', Category '+JSON.stringify(evidence.row.label)+', Value: '+String(value);
    }
    const staged=Revision.stageNotes(plan,directive),edit=staged.report[0];
    candidates.push({id:note.id,line:note.line,text:note.text,checked:false,kind:scope.mode,...(evidence.row?{seriesId:scope.seriesId,category:evidence.row.label,rowIndex:evidence.row.rowIndex}:{}),evidence:{literal:evidence.literal,start:evidence.start,end:evidence.end,...(evidence.previous?{previous:evidence.previous}:{})},before:edit.before,after:edit.after,directive});
   }catch(error){hold(note,error.message)}
  }
  return freeze({identity:structuredClone(plan.identity),input:canonical,candidates,unresolved});
 }
 function stageSelection(plan,input,proposal,selectedIds,{acknowledgeOthers=false}={}){
  if(!proposal||!Array.isArray(selectedIds)||!selectedIds.length||new Set(selectedIds).size!==selectedIds.length)fail('Choose at least one distinct suggestion.');
  const current=propose(plan,input);
  if(JSON.stringify(current)!==JSON.stringify(proposal))fail('The source or proposal changed; review again.');
  if(selectedIds.some(id=>!current.candidates.some(c=>c.id===id)))fail('Choose only supported suggestions.');
  if((current.unresolved.length||selectedIds.length!==current.candidates.length)&&acknowledgeOthers!==true)fail('Acknowledge that other notes or suggestions will remain unchanged.');
  return Revision.stageNotes(plan,current.candidates.filter(c=>selectedIds.includes(c.id)).map(c=>c.directive).join('\n'));
 }
 // Local file intake does not parse notes or create a proposal.
 async function readNoteFile(file,maxChars){
  if(![6000,12000,24000].includes(maxChars)||!file||typeof file.name!=='string'||typeof file.arrayBuffer!=='function')fail('Choose a TXT or MD note excerpt.');
  const name=file.name.split(/[\\/]/).at(-1);
  if(!name||!/\.(txt|md)$/i.test(name))fail('Choose a TXT or MD note excerpt.');
  if(!Number.isSafeInteger(file.size)||file.size<1||file.size>maxChars*4+3)fail('Choose a note excerpt up to '+maxChars.toLocaleString('en-US')+' characters.');
  let bytes;try{bytes=await file.arrayBuffer()}catch{fail('Could not read this local note file.')}
  if(!(bytes instanceof ArrayBuffer)||bytes.byteLength!==file.size||bytes.byteLength>maxChars*4+3)fail('The note file changed or is too large.');
  let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{fail('Use a valid UTF-8 text file.')}
  return validateNoteText(text,maxChars);
 }
 function validateNoteText(text,maxChars){
  if(typeof text!=='string'||![6000,12000,24000].includes(maxChars))fail('Choose a valid local note excerpt.');
  text=text.replace(/\r\n/g,'\n');
  if(!text.trim()||text.length>maxChars)fail('Use a non-empty note excerpt up to '+maxChars.toLocaleString('en-US')+' characters.');
  if(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028\u2029\p{Default_Ignorable_Code_Point}\p{Noncharacter_Code_Point}\ufffd]/u.test(text))fail('Remove control or invisible characters from the note excerpt.');
  // Editable intake must not replace a useful excerpt with visually empty
  // Braille blanks or unattached combining marks. Native limits stay unchanged.
  if(maxChars===24000&&!text.replace(/[\p{White_Space}\p{M}\u2800]/gu,''))fail('Use a note excerpt with visible text.');
  return text
 }
 const api=Object.freeze({propose,stageSelection,readNoteFile,validateNoteText});if(common)module.exports=api;else root.PptxMeetingLocal=api;
})(globalThis);
