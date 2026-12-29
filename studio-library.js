// Reusable chart brand profiles intentionally capture appearance, never data,
// labels, source links, chart construction, layout, or locked objects.
window.StudioBrand=(()=>{
 'use strict';
 const fonts=['system','arial','verdana','trebuchet','georgia','times','courier'];
 const supported=['line','step','area','combo','bar','horizontal','stacked','lollipop','normalized','radar','radarFilled'];
 const hex=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const hasKeys=v=>v&&Object.keys(v).length>0;
 function clean(profile){
  const name=typeof profile?.name==='string'?profile.name.trim().slice(0,80):'';
  const {background,chartFont,palette}=profile||{};
  if(!name)throw Error('Enter a brand profile name.');
  if(!fonts.includes(chartFont)||!hex(background)||!Array.isArray(palette)||palette.length!==8||!palette.every(hex))throw Error('Use a valid background, chart font and eight series colours.');
  return {name,background:background.toLowerCase(),chartFont,palette:palette.map(c=>c.toLowerCase())};
 }
 function capture(project,resolve){
  if(reason(project))throw Error('Start from a plain chart, without special colour rules or locked objects, to capture a brand.');
  return clean({name:'New chart brand',background:project.background,chartFont:project.chartFont||'system',palette:Array.from({length:8},(_,i)=>resolve(project,i))});
 }
 function reason(project){
  if(!project||project.infographic)return 'Infographic or multi-object slide; not changed.';
  if(!supported.includes(project.type))return 'Chart uses a special palette or unsupported type.';
  if(project.transparentBackground||project.referenceImage)return 'Transparent or reference-backed chart; not changed.';
  if(project.locked||(project.overlays||[]).some(x=>x.locked)||Object.values(project.readout?.boxes||{}).some(x=>x.locked))return 'Locked chart object; not changed.';
  if(project.keepInk||project.signMarks||hasKeys(project.colourRules)||hasKeys(project.pointColors))return 'Custom point, conditional or sign colours; not changed.';
  if(!Array.isArray(project.headers)||project.headers.length<2||project.headers.length>9)return 'Unsupported series structure.';
  return '';
 }
 function luminance(color){
  const s=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  return .2126*s[0]+.7152*s[1]+.0722*s[2];
 }
 function lowContrast(background,palette){
  const b=luminance(background);return palette.some(c=>{const p=luminance(c);return (Math.max(b,p)+.05)/(Math.min(b,p)+.05)<3;});
 }
 // Colour order deliberately follows displayed series order, not the name or
 // numeric meaning of a series. Conditional/manual mark encoding is skipped.
 function plan(projects,profile,resolve,indices=projects.map((_,i)=>i)){
  const brand=clean(profile);
  return [...new Set(indices)].filter(i=>Number.isInteger(i)&&i>=0&&i<projects.length).sort((a,b)=>a-b).map(index=>{
   const before=projects[index],skip=reason(before);
   if(skip)return {index,before,reason:skip};
   const count=before.headers.length-1,palette=brand.palette.slice(0,count),seriesColors={...(before.seriesColors||{})};
   const patch={};
   if(String(before.background).toLowerCase()!==brand.background)patch.background=brand.background;
   if((before.chartFont||'system')!==brand.chartFont)patch.chartFont=brand.chartFont;
   if(String(resolve(before,0)).toLowerCase()!==palette[0])patch.color=palette[0];
   for(let i=1;i<count;i++)if(String(resolve(before,i)).toLowerCase()!==palette[i])seriesColors[i]=palette[i];
   if(!equal(seriesColors,before.seriesColors||{}))patch.seriesColors=seriesColors;
   if(!Object.keys(patch).length)return {index,before,reason:'Already uses this brand.'};
   return {index,before,after:{...before,...patch},fields:Object.keys(patch),warning:lowContrast(brand.background,palette)?'Some palette colours have low contrast on this background. Review visuals before applying.':''};
  });
 }
 function assertFresh(records,projects,check=()=>{}){
  const seen=new Set();
  for(const r of records){
   if(!r.after||seen.has(r.index)||!equal(r.before,projects[r.index]))throw Error('Deck changed. Preview the brand again.');
   seen.add(r.index);check(r.before,r.after);
  }
 }
 return {fonts,supported,clean,capture,reason,plan,assertFresh};
})();
// Keep the personal collection separate from both deck history and the shared
// clipboard. One key per asset avoids rewriting other tabs' additions on save.
window.studioLibrary=(()=>{
 'use strict';
 const prefix='chartform-library-v1:',brandPrefix='chartform-brand-v1:';
 const brand=window.StudioBrand;
 const clean=text=>String(text??'').trim().slice(0,80);
 function entries(){
  const storage=workspaceStorage(),items=[];
  for(let i=0;i<storage.length;i++){
   const key=storage.key(i);
   if(!key?.startsWith(prefix))continue;
   // A damaged entry should not make the entire collection inaccessible.
   try{
    const record=JSON.parse(storage.getItem(key));
    if(record?.name&&(record.clip?.slide||record.clip?.members?.length))items.push({...record,key});
   }catch{}
  }
  return items.sort((a,b)=>b.created-a.created);
 }
 function persist(item,name){
  const label=clean(name);
  if(!label)throw Error('Enter a name');
  const {key=prefix+crypto.randomUUID(),created=Date.now(),clip}=item;
  workspaceStorage().setItem(key,JSON.stringify({name:label,created,clip}));
 }
 function capture(kind){
  if(kind==='slide')return slideSnapshot(state);
  const clip=copySlideObjects();
  if(!clip)throw Error('Select objects on the slide first');
  return {...clip,kind:'group',background:state.background,format:state.infographic?.format};
 }
 // A group preview renders only its selected objects on a temporary canvas.
 // No second copy of the source slide or its unrelated layers is stored.
 function preview(clip){
  if(clip.slide)return clip.slide;
  const blocks=[],overlays=[];
  for(const m of clip.members){
   if(m.info)blocks.push(m.item);
   else if(!m.live)overlays.push(m.item);
  }
  return {...initial,background:clip.background,headers:clip.headers.length?clip.headers:initial.headers,
   rows:clip.rows.length?clip.rows:initial.rows,readout:clip.readout,infographic:{format:clip.format||'landscape',blocks},overlays};
 }
 function insert(clip){
  if(clip.slide&&slideDeck.length>=maxProjectSlides)throw Error('This project has reached its slide limit');
  if(!prepareSlideChange())return;
  if(clip.slide)addProjectSlides([{...structuredClone(clip.slide),projectName:state.projectName}]);
  else pasteSlideObjects(clip);
 }
 let dialog,list,status,editor;
 const urls=[];
 function release(){while(urls.length)URL.revokeObjectURL(urls.pop())}
 function run(fn){
  status.textContent='';
  try{fn()}catch(e){
   status.textContent=e.name==='QuotaExceededError'?'Library storage is full. Remove an item to free space.':e.message;
  }
 }
 function element(parent,tag,text){
  const el=document.createElement(tag);
  if(text!==undefined)el.textContent=text;
  parent.append(el);return el;
 }
 function action(parent,label,fn){
  const btn=element(parent,'button',label);
  btn.type='button';btn.onclick=()=>run(fn);
  return btn;
 }
 function edit(item,name,remove=false){
  editor.replaceChildren();
  if(remove){
   element(editor,'span','Remove “'+item.name+'” from this library?');
   action(editor,'Remove',()=>{workspaceStorage().removeItem(item.key);refresh()}).focus();
  }else{
   const input=element(editor,'input');
   input.setAttribute('aria-label','Library item name');
   input.value=clean(name);input.maxLength=80;input.required=true;
   const save=action(editor,'Save',()=>{persist(item,input.value);refresh()});
   input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();save.click()}};
   input.focus();input.select();
  }
  action(editor,'Cancel',()=>editor.replaceChildren());
 }
 function refresh(){
  release();list.replaceChildren();editor.replaceChildren();
  const items=entries();
  if(!items.length)element(list,'p','Save a slide or a selected group to reuse it in another project on this browser.');
  for(const item of items){
   const {clip,name}=item;
   const row=element(list,'article');
   try{
    const url=URL.createObjectURL(new Blob([svg(-1,preview(clip))],{type:'image/svg+xml'}));
    urls.push(url);
    const img=element(row,'img');img.alt='';img.src=url;
   }catch{element(row,'span','Preview unavailable')}
   const label=element(row,'div');
   element(label,'strong',name);
   element(label,'small',clip.slide?'Slide':'Group · '+clip.members.length+' objects');
   const buttons=element(row,'footer');
   action(buttons,'Insert',()=>{
    if(clip.slide&&slideDeck.length>=maxProjectSlides)throw Error('This project has reached its slide limit');
    dialog.close();insert(clip);
   });
   // Keep the insert action visible. Only one item's management menu
   // can be expanded, and opening it doesn't reflow the thumbnail list.
   const options=element(buttons,'div');options.className='itemMenu';options.popover='auto';
   const more=action(buttons,'•••',()=>{});more.setAttribute('aria-label','Options for '+name);
   more.popoverTargetElement=options;
   options.addEventListener('toggle',()=>{
    if(!options.matches(':popover-open'))return;
    const r=more.getBoundingClientRect();
    options.style.left=Math.max(6,r.right-options.offsetWidth)+'px';
    options.style.top=(r.bottom+options.offsetHeight+8<innerHeight?r.bottom+4:r.top-options.offsetHeight-4)+'px';
   });
   action(options,'Rename',()=>{options.hidePopover();edit(item,name)});
   action(options,'Remove',()=>{options.hidePopover();edit(item,name,true)});
  }
 }
 // Chart brand profiles are saved separately from reusable slides and styles.
 function brands(){
  const storage=workspaceStorage(),items=[];
  for(let i=0;i<storage.length;i++){
   const key=storage.key(i);if(!key?.startsWith(brandPrefix))continue;
   try{items.push({key,...brand.clean(JSON.parse(storage.getItem(key)))});}catch{}
  }
  return items.sort((a,b)=>a.name.localeCompare(b.name));
 }
 function saveBrand(profile,key){
  const record=brand.clean(profile),items=brands();
  if(items.some(x=>x.key!==key&&x.name.toLowerCase()===record.name.toLowerCase()))throw Error('A profile with that name already exists.');
  if(!key&&items.length>=30)throw Error('This library supports up to 30 chart brands.');
  workspaceStorage().setItem(key||brandPrefix+crypto.randomUUID(),JSON.stringify(record));
 }
 const currentDeck=()=>slideDeck.map((s,i)=>i===activeSlide?state:s.project);
 // Validate all selected slides before writing any. Keep the regular per-slide
 // history and a reversible whole-deck operation local to this dialog.
 function applyBrandRecords(records){
  if(!records.length)return 0;
  brand.assertFresh(records,currentDeck(),(before,after)=>{
   if(globalThis.StudioArrange?.blocked(before,after))throw Error('A locked object would change.');
   svg(-1,after);
  });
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
 // Local mapped batches are transactional. The positional adapter above
 // retains its original behavior. All risky render/install work is synchronous.
 let lastMappedBrandUndo=null;
 const keysOf=Object.getOwnPropertyDescriptors;
 const exactArray=(a,b)=>a===b||Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((value,i)=>Object.is(value,b[i]));
 function descriptorEqual(a,b){return !!a&&!!b&&a.enumerable===b.enumerable&&a.configurable===b.configurable&&('value' in a?'value' in b&&a.writable===b.writable&&Object.is(a.value,b.value):!('value' in b)&&a.get===b.get&&a.set===b.set);}
 function matchesOwn(object,descriptors,except=[]){
  const actual=keysOf(object),keys=Reflect.ownKeys(descriptors).filter(k=>!except.includes(k)),now=Reflect.ownKeys(actual).filter(k=>!except.includes(k));
  return keys.length===now.length&&keys.every(k=>Object.hasOwn(actual,k)&&descriptorEqual(actual[k],descriptors[k]));
 }
 function restoreOwn(object,descriptors){
  for(const key of Reflect.ownKeys(object))if(!Object.hasOwn(descriptors,key)&&!Reflect.deleteProperty(object,key))throw Error('Could not restore a changed object field.');
  Object.defineProperties(object,descriptors);
 }
 function captureMappedSnapshot(records){
  if(!studioRecoveryReady)throw Error('Wait for local project recovery to finish.');
  const graph=new Map(),shallow=new Map();
  function visit(value){
   if(!value||typeof value!=='object'||graph.has(value))return;
   if(graph.size>=150000)throw Error('Mapped chart rollback exceeds the bounded local review size.');
   const proto=Object.getPrototypeOf(value);if(proto!==Object.prototype&&proto!==Array.prototype)throw Error('Mapped chart rollback requires ordinary project objects.');
   const descriptors=keysOf(value);graph.set(value,descriptors);
   for(const d of Object.values(descriptors))if('value' in d)visit(d.value);else throw Error('Mapped chart rollback requires ordinary data fields.');
  }
  const capture=value=>{if(value&&typeof value==='object'&&!shallow.has(value))shallow.set(value,keysOf(value));};
  visit(state);for(const r of records)visit(r.before);
  capture(slideDeck);capture(undoStack);capture(redoStack);capture(slideRange);capture(lastBrandBatch);
  for(const entry of slideDeck){capture(entry);capture(entry.undo);capture(entry.redo);}
  const store=workspaceStorage(),recovery=sessionStorage;
  return {state,deck:slideDeck,entries:slideDeck.slice(),active:activeSlide,range:slideRange,anchor:rangeAnchor,version:explicitSortStateVersion,baseline,removed:removedSlide,
   undo:undoStack.slice(),redo:redoStack.slice(),previousBatch:lastBrandBatch,previousMappedUndo:lastMappedBrandUndo,failedRecovery:recoveryStorageFailed,graph,shallow,
   store,recovery,projectBytes:store.getItem('chartform-project'),recoveryBytes:recovery.getItem('chartform-working-session')};
 }
 function mappedSnapshotIntact(t){
  return state===t.state&&slideDeck===t.deck&&activeSlide===t.active&&slideRange===t.range&&rangeAnchor===t.anchor&&explicitSortStateVersion===t.version&&baseline===t.baseline&&removedSlide===t.removed&&lastBrandBatch===t.previousBatch&&lastMappedBrandUndo===t.previousMappedUndo&&recoveryStorageFailed===t.failedRecovery&&
   [...t.graph,...t.shallow].every(([object,d])=>matchesOwn(object,d))&&t.store.getItem('chartform-project')===t.projectBytes&&t.recovery.getItem('chartform-working-session')===t.recoveryBytes;
 }
 function restoreMappedSnapshot(t){
  for(const [object,d] of [...t.graph].reverse())restoreOwn(object,d);
  for(const [object,d] of [...t.shallow].reverse())restoreOwn(object,d);
  state=t.state;slideDeck=t.deck;activeSlide=t.active;slideRange=t.range;rangeAnchor=t.anchor;explicitSortStateVersion=t.version;baseline=t.baseline;removedSlide=t.removed;
  lastBrandBatch=t.previousBatch;lastMappedBrandUndo=t.previousMappedUndo;recoveryStorageFailed=t.failedRecovery;
  function bytes(store,key,value){if(store.getItem(key)===value)return;if(value===null)store.removeItem(key);else store.setItem(key,value);}
  bytes(t.store,'chartform-project',t.projectBytes);bytes(t.recovery,'chartform-working-session',t.recoveryBytes);
 }
 function mappedUndoWitness(batch){
  return {batch,deck:slideDeck,entries:slideDeck.slice(),projects:currentDeck(),active:activeSlide,selection:chosenSlides().slice(),version:explicitSortStateVersion,
   rows:batch.map(r=>({record:r,index:r.index,before:r.before,after:r.after,beforeBytes:JSON.stringify(r.before),afterBytes:JSON.stringify(r.after)}))};
 }
 function mappedUndoCurrent(w){
  return lastMappedBrandUndo===w&&lastBrandBatch===w.batch&&brandDialog.open&&mappedBrandEditsReady()&&slideDeck===w.deck&&exactArray(slideDeck,w.entries)&&exactArray(currentDeck(),w.projects)&&activeSlide===w.active&&explicitSortStateVersion===w.version&&exactArray(chosenSlides(),w.selection)&&
   w.batch.length===w.rows.length&&w.rows.every((r,i)=>w.batch[i]===r.record&&r.record.index===r.index&&r.record.before===r.before&&r.record.after===r.after&&JSON.stringify(r.before)===r.beforeBytes&&JSON.stringify(r.after)===r.afterBytes);
 }
 function applyMappedBrandRecords(records,current,nextBatch){
  if(mappedBrandLocalTransaction||!records.length||!current())throw Error('The mapped chart or approval changed. Review again.');
  const t=captureMappedSnapshot(records);
  const expectedBytes=records.map(r=>JSON.stringify(r.after));
  const active=records.find(r=>r.index===t.active),nextState=active?active.after:t.state;
  const siblings=records.filter(r=>r.index!==t.active).map(r=>({record:r,entry:t.deck[r.index],undo:[...(t.deck[r.index].undo||[]),r.before].slice(-40),redo:[]}));
  const expectedUndo=active?[...t.undo,active.before].slice(-40):t.undo,expectedRedo=active?[]:t.redo;
  const postValid=()=>state===nextState&&explicitSortStateVersion===t.version+1&&slideDeck===t.deck&&exactArray(slideDeck,t.entries)&&activeSlide===t.active&&slideRange===t.range&&rangeAnchor===t.anchor&&baseline===t.baseline&&removedSlide===t.removed&&
   exactArray(undoStack,expectedUndo)&&exactArray(redoStack,expectedRedo)&&records.every((r,i)=>currentDeck()[r.index]===r.after&&JSON.stringify(r.after)===expectedBytes[i])&&
   [...t.graph].every(([object,d])=>matchesOwn(object,d))&&
   t.entries.every(entry=>{const change=siblings.find(x=>x.entry===entry);return change?entry.project===change.record.after&&entry.undo===change.undo&&entry.redo===change.redo&&matchesOwn(entry,t.shallow.get(entry),['project','undo','redo']):matchesOwn(entry,t.shallow.get(entry));})&&
   [...t.shallow].every(([object,d])=>object===undoStack||object===redoStack||t.entries.includes(object)||matchesOwn(object,d));
  try{
   brand.assertFresh(records,currentDeck(),(before,after)=>{
    if(globalThis.StudioArrange?.blocked(before,after))throw Error('A locked object would change.');
    svg(-1,after);
   });
   if(!current()||!mappedSnapshotIntact(t)||records.some(r=>currentDeck()[r.index]!==r.before))throw Error('Current mapped chart changed during preflight.');
   mappedBrandLocalTransaction=true;
   for(const {record,entry,undo,redo} of siblings){entry.project=record.after;entry.undo=undo;entry.redo=redo;}
   undoStack.splice(0,undoStack.length,...expectedUndo);
   // The normal installer validates/renders state and increments the epoch,
   // but the scoped gate prevents any publication or intermediate persistence.
   if(applyState(nextState,!active)===false||!postValid())throw Error('The mapped chart installation was refused.');
   if(t.store.getItem('chartform-project')!==t.projectBytes||t.recovery.getItem('chartform-working-session')!==t.recoveryBytes)throw Error('Unexpected intermediate project persistence.');
   mappedBrandLocalTransaction=false;
   const bytes=JSON.stringify(state);t.store.setItem('chartform-project',bytes);
   if(t.store.getItem('chartform-project')!==bytes)throw Error('Mapped project was not saved locally.');
   persistStudioRecovery();
   const recovered=StudioRecovery.readSession(),sameJSON=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
   if(recoveryStorageFailed||!recovered||!sameJSON(recovered.project,state)||!sameJSON(recovered.deck,serializeSlideDeck())||!sameJSON(recovered.undo,undoStack)||!sameJSON(recovered.redo,redoStack)||!postValid())throw Error('Mapped deck recovery was not saved exactly.');
   lastBrandBatch=nextBatch;lastMappedBrandUndo=nextBatch?mappedUndoWitness(nextBatch):null;
   return records.length;
  }catch(error){
   // Restore the original objects/arrays in place, not cloned substitutes.
   // Rendering may fail again; it is not allowed to change the restored data.
   mappedBrandLocalTransaction=true;
   try{
    restoreMappedSnapshot(t);
    try{render()}catch{}
    restoreMappedSnapshot(t);
    if(!mappedSnapshotIntact(t))throw Error('Could not verify the prior snapshot.');
   }catch{throw Error('Mapped brand failed; the previous local chart/history or recovery could not be fully verified.');}
   throw Error('Mapped brand not applied; previous chart and history restored. '+(error.message||'Local installation failed.'));
  }finally{mappedBrandLocalTransaction=false;}
 }
 let brandDialog,brandEditor,brandList,brandReview,brandStatus,brandInput,lastBrandBatch;
 function brandRun(fn){brandStatus.textContent='';try{fn()}catch(e){brandStatus.textContent=e.message||'Could not save the chart brand.'}}
 function brandAction(parent,label,fn){const button=element(parent,'button',label);button.type='button';button.onclick=()=>brandRun(fn);return button;}
 function blankBrandEditor(){mappedBrandSession=null;releaseBrand();brandEditor.replaceChildren();brandReview.replaceChildren()}
 function brandSwatches(parent,palette,kind='Series'){
  const group=element(parent,'div');group.className='brand-swatches';
  palette.forEach((c,i)=>{const swatch=element(group,'span');swatch.style.background=c;swatch.title=kind+' '+(i+1)+': '+c;});
 }
 function brandEdit(profile,key){
  blankBrandEditor();
  const form=element(brandEditor,'form');form.className='brand-form';
  const heading=element(form,'h3',key?'Edit chart brand':'Save chart brand');
  heading.style.margin='0';
  function input(label,type,value){const l=element(form,'label',label),el=element(l,'input');el.type=type;el.value=value;return el;}
  const name=input('Profile name','text',profile.name);name.maxLength=80;name.required=true;
  const font=element(element(form,'label','Chart font'),'select');
  for(const f of brand.fonts){const el=element(font,'option',f[0].toUpperCase()+f.slice(1));el.value=f;}
  font.value=profile.chartFont;
  const background=input('Background','color',profile.background);
  const palette=element(form,'fieldset');element(palette,'legend','Chart series colours · by displayed order');
  const swatches=profile.palette.map((c,i)=>{const l=element(palette,'label',String(i+1)),el=element(l,'input');el.type='color';el.value=c;el.setAttribute('aria-label','Series '+(i+1)+' colour');return el});
  const controls=element(form,'footer');
  const save=brandAction(controls,'Save',()=>{});save.type='submit';save.onclick=null;
  brandAction(controls,'Cancel',blankBrandEditor);
  form.onsubmit=e=>{e.preventDefault();brandRun(()=>{saveBrand({name:name.value,chartFont:font.value,background:background.value,palette:swatches.map(x=>x.value)},key);blankBrandEditor();brandRefresh();brandStatus.textContent='Chart brand saved.'})};
  name.focus();name.select();
 }
 const brandUrls=[];
 function releaseBrand(){while(brandUrls.length)URL.revokeObjectURL(brandUrls.pop())}
 function picture(parent,project,label){
  const figure=element(parent,'figure'),img=element(figure,'img');img.alt=label;
  const url=URL.createObjectURL(new Blob([svg(-1,project)],{type:'image/svg+xml'}));brandUrls.push(url);img.src=url;
  element(figure,'figcaption',label);
 }
 function reviewBrand(profile,scope='current'){
  blankBrandEditor();releaseBrand();
  const header=element(brandReview,'header');element(header,'h3','Preview · '+profile.name);
  const scopeSelect=element(header,'select');scopeSelect.setAttribute('aria-label','Brand application scope');
  for(const [value,label] of [['current','Current slide'],['selected','Selected slides'],['all','All slides']]){const o=element(scopeSelect,'option',label);o.value=value}scopeSelect.value=scope;
  scopeSelect.onchange=()=>brandRun(()=>reviewBrand(profile,scopeSelect.value));
  const projects=currentDeck(),indices=scope==='all'?projects.map((_,i)=>i):scope==='selected'?chosenSlides():[activeSlide];
  const rows=brand.plan(projects,profile,chartSeriesColor,indices),selected=new Set(rows.filter(r=>r.after).map(r=>r.index));
  element(brandReview,'p','Changes only the chart palette, background and default font. Data, sources, chart types and explicit text styles stay unchanged. Special chart palettes and locked or manually colour-coded charts are skipped.');
  const list=element(brandReview,'div');list.className='brand-preview-list';
  for(const r of rows){
   const row=element(list,'article');row.className='brand-preview';
   const label=element(row,'label');
   if(r.after){const tick=element(label,'input');tick.type='checkbox';tick.checked=true;tick.onchange=()=>{tick.checked?selected.add(r.index):selected.delete(r.index);updateApply()};}
   element(label,'strong','Slide '+(r.index+1)+' · '+(r.before.title||'Untitled'));
   if(r.reason){element(row,'small',r.reason);continue;}
   if(r.warning)element(row,'small',r.warning).className='brand-warning';
   const images=element(row,'div');images.className='brand-comparison';
   picture(images,r.before,'Before');picture(images,r.after,'After');
  }
  const controls=element(brandReview,'footer');
  const apply=brandAction(controls,'Apply',()=>{
   if(!prepareSlideChange())throw Error('Finish pending chart edits before applying a brand.');
   const chosen=rows.filter(r=>r.after&&selected.has(r.index));
   const count=applyBrandRecords(chosen);lastBrandBatch=chosen.map(r=>({index:r.index,before:r.after,after:r.before}));lastMappedBrandUndo=null;
   releaseBrand();blankBrandEditor();brandRefresh();brandStatus.textContent='Brand applied to '+count+' slide'+(count===1?'':'s')+'.';
  });
  brandAction(controls,'Cancel',()=>{releaseBrand();blankBrandEditor()});
  function updateApply(){apply.disabled=!selected.size;apply.textContent='Apply to '+selected.size+' slide'+(selected.size===1?'':'s')}
  updateApply();
 }
 // This optional workflow maps existing physical columns only. The saved
 // profile remains unchanged and the mapping never leaves this open dialog.
 let mappedBrandSession=null;
 function mappedBrandReason(project){
  const held=brand.reason(project);if(held)return held;
  if(!['bar','horizontal','line'].includes(project.type)||project.motion!=='none'||project.columnDepth||project.comboSecondaryAxis||project.skipPresentation)return 'Map colours only on visible static ordinary single-axis line or bar charts.';
  return '';
 }
 function mappedBrandEditsReady(){return location.hash==='#studio'&&!new URLSearchParams(location.search).has('room')&&!assistantRequest&&!editingInfoChart&&!hasWorkingDataDraft()&&!hasFormulaDrafts()&&($('projectName').value.trim()||'Untitled project')===state.projectName;}
 function reviewMappedBrand(item){
  blankBrandEditor();
  if(!mappedBrandEditsReady())throw Error('Use a local unshared chart and finish pending chart edits before mapping a brand.');
  const storage=workspaceStorage(),raw=storage.getItem(item.key);
  if(!raw)throw Error('The saved brand changed. Reopen the library.');
  const profile=brand.clean(JSON.parse(raw));
  if(JSON.stringify(profile)!==JSON.stringify(brand.clean(item)))throw Error('The saved brand changed. Reopen the library.');
  const deck=slideDeck,entries=deck.slice(),projects=currentDeck(),active=activeSlide,epoch=explicitSortStateVersion,selection=chosenSlides().slice();
  const indices=[...selection].sort((a,b)=>a-b);
  if(!indices.length||new Set(indices).size!==indices.length||indices.some(i=>!Number.isInteger(i)||i<0||i>=projects.length))throw Error('Select exact slides again.');
  const session={profile,raw,key:item.key,storage,deck,entries,projects,active,epoch,selection,indices,rows:[],review:null,request:null};
  mappedBrandSession=session;
  const header=element(brandReview,'header');element(header,'h3','Map series colours · '+profile.name);
  element(brandReview,'p','Choose one distinct palette slot for every physical series on each selected slide. Mapping names are shown for review only; they are not saved in the profile.');
  brandSwatches(brandReview,profile.palette,'Slot');
  const list=element(brandReview,'div');list.className='brand-preview-list brand-map-list';
  for(const index of indices){
   const project=projects[index],row=element(list,'article');row.className='brand-preview';
   element(row,'strong','Slide '+(index+1)+' · '+(project.title||'Untitled'));
   const held=mappedBrandReason(project),entry={index,project,controls:[],held};
   session.rows.push(entry);
   if(held){element(row,'small',held+' Close this review and select supported charts.');continue;}
   const grid=element(row,'div');grid.className='brand-map-grid';
   project.headers.slice(1).forEach((name,j)=>{
    const label=element(grid,'label');element(label,'span','Series '+(j+1)+' · '+name);
    const select=element(label,'select');select.dataset.mappedSlot='true';select.dataset.mappedSlide=String(index);select.dataset.mappedColumn=String(j+1);
    select.setAttribute('aria-label','Slide '+(index+1)+' series '+(j+1)+' '+name+' palette slot');
    const blank=element(select,'option','Choose slot');blank.value='';
    profile.palette.forEach((color,k)=>{const option=element(select,'option','Slot '+(k+1)+' · '+color);option.value=String(k+1)});
    const swatch=element(label,'span');swatch.className='brand-map-swatch';swatch.setAttribute('aria-hidden','true');
    entry.controls.push({column:j+1,header:name,select,swatch});
    select.onchange=()=>brandRun(()=>{clearProof();swatch.style.background=profile.palette[Number(select.value)-1]||'transparent';ready()});
   });
  }
  const hint=element(brandReview,'p');hint.dataset.mappedHint='true';
  const controls=element(brandReview,'footer'),preview=brandAction(controls,'Review mapped colours',()=>buildProof());preview.dataset.mappedPreview='true';
  brandAction(controls,'Cancel',blankBrandEditor);
  const results=element(brandReview,'div');results.dataset.mappedResults='true';
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  function baseCurrent(){
   return mappedBrandSession===session&&brandDialog.open&&location.hash==='#studio'&&workspaceStorage()===storage&&storage.getItem(session.key)===raw&&
    slideDeck===deck&&slideDeck.length===entries.length&&slideDeck.every((entry,i)=>entry===entries[i])&&activeSlide===active&&explicitSortStateVersion===epoch&&
    same(chosenSlides(),selection)&&currentDeck().every((project,i)=>project===projects[i])&&mappedBrandEditsReady();
  }
  function controlsConnected(){return session.rows.every(r=>r.controls.every(c=>c.select.isConnected&&brandReview.contains(c.select)));}
  function choices(){return session.rows.map(row=>({index:row.index,project:row.project,series:row.controls.map(c=>({column:c.column,header:c.header,slot:Number(c.select.value)}))}));}
  function ready(){
   const held=session.rows.some(r=>r.held);
   const complete=!held&&session.rows.every(r=>r.controls.length>0&&r.controls.every(c=>/^[1-8]$/.test(c.select.value))&&new Set(r.controls.map(c=>c.select.value)).size===r.controls.length&&new Set(r.controls.map(c=>profile.palette[Number(c.select.value)-1])).size===r.controls.length);
   preview.disabled=!complete;
   hint.textContent=held?'This selection contains a held chart. Close this review and change the selected slides.':complete?'All series mapped. Review the expected changes.':'Choose one distinct slot and colour for every series; nothing is inferred.';
   return complete;
  }
  function clearProof(){
   if(mappedBrandSession!==session)return;
   session.review=null;session.request=null;releaseBrand();results.replaceChildren();
  }
  function buildProof(){
   clearProof();
   if(!baseCurrent()||!controlsConnected())throw Error('The selected slides, mapping controls or saved profile changed. Start a new mapping.');
   if(!ready())throw Error('Choose a complete distinct mapping for every selected chart.');
   const request={deckSize:projects.length,profile,targets:choices()};
   const mappingSnapshot=JSON.stringify(request.targets.map(t=>t.series));
   try{
    const review=ChartformStudioBrandMapping.preview(request);session.request=request;session.review=review;
    element(results,'h3','Review mapped chart colours');
    element(results,'p','Review each changed slide, then approve the complete mapping. Unchanged charts require no approval.');
    const checkboxes=[],cards=element(results,'div');cards.className='brand-preview-list';
    for(const record of review.records){
     const card=element(cards,'article');card.className='brand-preview';
     const label=element(card,'label');
     if(record.after){const checkbox=element(label,'input');checkbox.type='checkbox';checkbox.checked=false;checkbox.dataset.mappedApproval=String(record.index);checkboxes.push({index:record.index,checkbox});}
     element(label,'strong','Slide '+(record.index+1)+' · '+(record.before.title||'Untitled'));
     for(const c of record.series)element(card,'small','Series '+c.column+' · '+c.header+' → slot '+c.slot+' · '+c.color);
     if(record.warning)element(card,'small',record.warning).className='brand-warning';
     if(record.reason){element(card,'small',record.reason);continue;}
     const comparison=element(card,'div');comparison.className='brand-comparison';
     picture(comparison,record.before,'Before');picture(comparison,record.after,'After');
    }
    const wholeLabel=element(results,'label');wholeLabel.className='brand-map-whole';
    const whole=element(wholeLabel,'input');whole.type='checkbox';whole.checked=false;whole.dataset.mappedWhole='true';
    element(wholeLabel,'span','Approve the whole mapped brand change on all reviewed changed slides.');
    const apply=brandAction(element(results,'footer'),'Apply mapped colours',()=>{
     try{
      const approved=checkboxes.filter(c=>c.checkbox.checked).map(c=>c.index);
      const current=()=>baseCurrent()&&session.request===request&&session.review===review&&controlsConnected()&&whole.isConnected&&brandReview.contains(whole)&&whole.checked&&checkboxes.every(c=>c.checkbox.isConnected&&brandReview.contains(c.checkbox))&&
       choices().every((t,i)=>t.project===request.targets[i].project)&&JSON.stringify(choices().map(t=>t.series))===mappingSnapshot&&
       same(checkboxes.filter(c=>c.checkbox.checked).map(c=>c.index),approved)&&same(approved,review.changedIndices);
      if(!current())throw Error('The selection, mapping, profile or approval changed. Review again.');
      const draft=ChartformStudioBrandMapping.confirm(request,review,{approved:whole.checked,approvedTargets:approved,current});
      if(!current())throw Error('The selection, mapping, profile or approval changed. Review again.');
      const reverse=draft.records.map(r=>({index:r.index,before:r.after,after:r.before}));
      const count=applyMappedBrandRecords(draft.records,current,reverse);
      blankBrandEditor();brandRefresh();brandStatus.textContent='Mapped brand applied to '+count+' slide'+(count===1?'':'s')+'.';
     }catch(error){clearProof();throw error;}
    });apply.dataset.mappedApply='true';
    function approvalState(){
     const complete=checkboxes.length>0&&checkboxes.every(c=>c.checkbox.checked);
     whole.disabled=!complete;if(!complete)whole.checked=false;
     apply.disabled=!complete||!whole.checked;
    }
    for(const {checkbox} of checkboxes)checkbox.onchange=approvalState;
    whole.onchange=approvalState;approvalState();
   }catch(error){clearProof();throw error;}
  }
  ready();
 }
 function brandRefresh(){
  brandList.replaceChildren();const items=brands();
  if(!items.length)element(brandList,'p','No saved chart brands. Style a chart, then save its colours and font as a reusable profile.');
  for(const item of items){
   const row=element(brandList,'article');
   const summary=element(row,'div');element(summary,'strong',item.name);element(summary,'small',item.chartFont+' · '+item.background);brandSwatches(summary,item.palette);
   const controls=element(row,'footer');
   brandAction(controls,'Preview',()=>brandRun(()=>reviewBrand(item,chosenSlides().length>1?'selected':'current')));
   brandAction(controls,'Map series colours',()=>reviewMappedBrand(item));
   brandAction(controls,'Edit',()=>brandRun(()=>brandEdit(item,item.key)));
   brandAction(controls,'Export',()=>brandRun(()=>download(JSON.stringify({format:'chartform-chart-brand',version:1,profile:brand.clean(item)},null,2),'application/json','json',item.name+' brand')));
   brandAction(controls,'Remove',()=>brandRun(()=>{
    blankBrandEditor();const line=element(brandEditor,'p','Remove “'+item.name+'” from this browser?');
    brandAction(brandEditor,'Remove profile',()=>brandRun(()=>{workspaceStorage().removeItem(item.key);blankBrandEditor();brandRefresh();brandStatus.textContent='Chart brand removed.'}));
    brandAction(brandEditor,'Cancel',blankBrandEditor);
   }));
  }
  const undo=brandDialog.querySelector('[data-brand-undo]');
  undo.disabled=!lastBrandBatch?.length;undo.toggleAttribute('data-mapped-undo',!!lastMappedBrandUndo);
 }
 function setupBrands(){
  brandDialog=element(document.body,'dialog');brandDialog.id='studioBrands';brandDialog.setAttribute('aria-label','Chart brand profiles');
  brandDialog.onclose=()=>{if(brandDialog.open)return;blankBrandEditor();brandList.replaceChildren();};
  element(brandDialog,'style',`
   #studioBrands{width:min(820px,94vw);max-height:90dvh;overflow:auto;padding:20px;color:#fff;background:#171719;border:1px solid #38383e;border-radius:18px}
   #studioBrands :is(header,article,footer,nav){display:flex;gap:8px;align-items:center;flex-wrap:wrap}#studioBrands header{justify-content:space-between}#studioBrands h2,#studioBrands h3{margin:0}#studioBrands h2{font-size:19px}#studioBrands h3{font-size:16px}
   #studioBrands button,#studioBrands select{font-size:13px;padding:7px 12px;min-height:34px}#studioBrands p,#studioBrands small{color:#b2b2bc;font-size:13px;line-height:1.45}#studioBrands article{padding:12px 0;border-top:1px solid #ffffff1f}#studioBrands article div:first-child{flex:1;min-width:120px;overflow-wrap:anywhere}#studioBrands article small{display:block}
   #studioBrands .brand-swatches{display:flex;gap:3px;margin:7px 0}#studioBrands .brand-swatches span{display:inline-block;width:24px;height:16px;border-radius:4px;border:1px solid #ffffff30}
   #studioBrands .brand-form{display:grid;gap:12px;padding:12px 0}#studioBrands .brand-form label{display:flex;gap:8px;align-items:center;font-size:13px}#studioBrands .brand-form>label input[type=text]{flex:1;min-width:80px}#studioBrands fieldset{display:flex;gap:8px;flex-wrap:wrap;min-width:0;border:1px solid #ffffff22;padding:10px;border-radius:8px}#studioBrands input[type=color]{width:43px;height:33px;padding:3px;flex:none}#studioBrands .brand-preview-list{max-height:46dvh;overflow:auto}#studioBrands .brand-preview{display:block}#studioBrands .brand-preview input[type=checkbox]{width:auto;flex:0 0 auto;margin:0}#studioBrands .brand-preview>label{display:flex;align-items:center;gap:7px;overflow-wrap:anywhere}#studioBrands .brand-comparison{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:8px}#studioBrands figure{margin:0;text-align:center;min-width:0}#studioBrands figure img{width:100%;max-height:210px;object-fit:contain;background:#09090a;border:1px solid #ffffff20;border-radius:6px}#studioBrands figcaption{font-size:11px;color:#b2b2bc;margin-top:4px}#studioBrands [role=status],#studioBrands .brand-warning{color:#ffb399}#studioBrands footer>button:first-child{background:#fff;color:#111}#studioBrands footer>button:disabled{opacity:.5}#studioBrands nav{margin:15px 0}#studioBrands #brandEdit:empty,#studioBrands #brandReview:empty{display:none}#studioBrands #brandEdit,#studioBrands #brandReview{padding:12px 0;border-top:1px solid #ffffff22}
   #studioBrands .brand-map-grid{display:grid;gap:6px;margin:8px 0;width:100%;min-width:0}#studioBrands .brand-map-grid label{display:flex;align-items:center;gap:6px;flex-wrap:wrap;overflow-wrap:anywhere}#studioBrands .brand-map-grid label span:first-child{flex:1;min-width:100px}#studioBrands .brand-map-grid select{max-width:100%;min-width:0}#studioBrands .brand-map-swatch{width:18px;height:18px;border:1px solid #ffffff44;border-radius:3px;flex:none}#studioBrands .brand-map-whole{display:flex;gap:7px;align-items:flex-start;margin:10px 0;overflow-wrap:anywhere}#studioBrands .brand-map-whole input{width:auto;flex:none}
   @media(max-width:500px){#studioBrands{padding:12px}#studioBrands .brand-preview-list{max-height:40dvh}#studioBrands article footer{width:100%}}
  `);
  const header=element(brandDialog,'header');element(header,'h2','Chart brand profiles');brandAction(header,'×',()=>brandDialog.close()).setAttribute('aria-label','Close brand profiles');
  element(brandDialog,'p','Apply a reusable font, background and series palette to existing charts. Profiles are stored on this browser only.');
  const bar=element(brandDialog,'nav');
  brandAction(bar,'Save current chart as brand',()=>brandRun(()=>brandEdit(brand.capture(state,chartSeriesColor))));
  brandInput=element(bar,'input');brandInput.type='file';brandInput.accept='.json,application/json';brandInput.hidden=true;
  brandAction(bar,'Import profile',()=>brandInput.click());
  brandInput.onchange=async()=>{const file=brandInput.files[0];if(!file)return;try{if(file.size>8000)throw Error('Choose a brand profile smaller than 8 KB.');const pack=JSON.parse(await file.text());if(pack.format!=='chartform-chart-brand'||pack.version!==1)throw Error('Choose a Chartform chart brand JSON.');brandRun(()=>brandEdit(brand.clean(pack.profile)));}catch(e){brandStatus.textContent=e.message}finally{brandInput.value=''}};
  const undo=brandAction(bar,'Undo last brand application',()=>brandRun(()=>{if(!lastBrandBatch?.length)return;let count;if(lastMappedBrandUndo){const witness=lastMappedBrandUndo,current=()=>undo.isConnected&&brandDialog.contains(undo)&&mappedUndoCurrent(witness);if(!current())throw Error('Mapped brand undo held: the current chart, title draft or selection changed.');count=applyMappedBrandRecords(lastBrandBatch,current,null);}else{if(!prepareSlideChange())throw Error('Finish pending edits before undoing a brand.');count=applyBrandRecords(lastBrandBatch);lastBrandBatch=null;}blankBrandEditor();brandRefresh();brandStatus.textContent='Undid brand on '+count+' slides.'}));undo.dataset.brandUndo='true';
  brandEditor=element(brandDialog,'section');brandEditor.id='brandEdit';brandReview=element(brandDialog,'section');brandReview.id='brandReview';brandStatus=element(brandDialog,'div');brandStatus.setAttribute('role','status');brandList=element(brandDialog,'div');
 }
 function openBrands(){if(!prepareSlideChange())return;if(!brandDialog)setupBrands();brandDialog.showModal();brandRun(brandRefresh)}
 function setup(){
  dialog=element(document.body,'dialog');dialog.id='studioLibrary';
  dialog.setAttribute('aria-label','My library');
  dialog.onclose=()=>{release();list.replaceChildren();editor.replaceChildren()};
  element(dialog,'style',`
   #studioLibrary{width:min(740px,94vw);padding:20px;color:#fff;background:#171719;border:1px solid #38383e;border-radius:18px}
   #studioLibrary :is(header,article,footer,section,nav){display:flex;gap:8px;align-items:center;flex-wrap:wrap}
   #studioLibrary header{justify-content:space-between;margin-bottom:12px}
   #studioLibrary h2{margin:0;font-size:19px}
   #studioLibrary button{font-size:13px;padding:7px 12px;min-height:34px}
   #studioLibrary :is(input,article div,section span){flex:1;min-width:120px;overflow-wrap:anywhere}
   #studioLibrary section:not(:empty){padding:12px 0}
   #studioLibrary article{padding:14px 0;border-top:1px solid #ffffff1f;gap:14px}
   #studioLibrary img{width:120px;height:78px;object-fit:contain;background:#09090a;border-radius:6px}
   #studioLibrary small{display:block;margin-top:5px;color:#b2b2bc}
   #studioLibrary [role=status]{color:#ffb399;margin-top:12px}
   #studioLibrary .library-items{max-height:50dvh;overflow:auto}
   #studioLibrary .itemMenu{position:fixed;inset:auto;margin:0;padding:5px;min-width:132px;background:#202029;border:1px solid #ffffff22;border-radius:10px}
   #studioLibrary .itemMenu button{display:block;width:100%;text-align:left;background:none;border:0;justify-content:flex-start}
   #studioLibrary .itemMenu button:hover{background:#ffffff0d}
   #studioLibrary .itemMenu button:last-child{color:#ffaaa8}
   #studioLibrary footer>button:first-child{color:#111;background:#fff}
  `);
  const header=element(dialog,'header');
  element(header,'h2','My library');
  action(header,'×',()=>dialog.close()).setAttribute('aria-label','Close library');
  const bar=element(dialog,'nav');
  action(bar,'Save slide',()=>edit({clip:capture('slide')},state.title||'Saved slide'));
  action(bar,'Save selection',()=>edit({clip:capture('group')},(state.title||'Slide')+' group')).id='saveLibrarySelection';
  action(bar,'Chart brands',()=>{dialog.close();openBrands()});
  editor=element(dialog,'section');
  status=element(dialog,'div');status.setAttribute('role','status');
  list=element(dialog,'div');list.className='library-items';
  list.onscroll=()=>list.querySelector(':popover-open')?.hidePopover();
 }
 function open(){
  if(!prepareSlideChange())return;
  if(!dialog)setup();
  document.getElementById('saveLibrarySelection').disabled=!groupSelection().length;
  dialog.showModal();run(refresh);
 }
 return {open};
})();
