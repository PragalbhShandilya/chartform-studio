// Keep the personal collection separate from both deck history and the shared
// clipboard. One key per asset avoids rewriting other tabs' additions on save.
window.studioLibrary=(()=>{
 'use strict';
 const prefix='chartform-library-v1:';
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
