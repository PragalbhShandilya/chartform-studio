// Studio review tools. Only the explicitly listed copy fields are writable.
// In particular, replacements never touch datasets, image bytes, formulas,
// object identities, animations, speaker notes or {{live bindings}}.
(() => {
 'use strict';
 const labels={title:'Title',subtitle:'Subtitle',xTitle:'Horizontal axis',yTitle:'Vertical axis',secondaryTitle:'Right axis'};
 const limits={xTitle:90,yTitle:48,secondaryTitle:48};
 function fields(slide){
  const out=[];
  function add(owner,key,label,limit=limits[key]||Infinity,locked=owner?.locked){
   if(typeof owner?.[key]==='string'&&owner[key])out.push({owner,key,label,limit,locked});
  }
  for(const [key,label] of Object.entries(labels))add(slide,key,label);
  for(const block of slide.infographic?.blocks||[]){
   add(block,'title','Panel title',180);
   if(block.kind==='text')add(block,'body','Text',2000);
   if(block.kind==='chart')for(const key of ['subtitle','xTitle','yTitle','secondaryTitle'])add(block.chartOptions,key,labels[key],limits[key],block.locked);
  }
  for(const item of slide.overlays||[])if(item.type==='text')add(item,'text','Text box',100);
  for(const item of Object.values(slide.readout?.boxes||{}))add(item,'text','Live caption');
  return out;
 }
 function pattern(query,exact){
  return new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),exact?'gu':'giu');
 }
 function scan(project,re,replacement,write=false){
  const hits=[];
  for(const {owner,key,label,limit,locked} of fields(project)){
   const value=owner[key]; let count=0;
   const text=value.split(/(\{\{[\s\S]*?\}\})/g).map((part,i)=>i%2?part:part.replace(re,match=>{
    count++;return replacement??match;
   })).join('');
   if(!count)continue;
   const reason=locked?'Locked':text.length>limit?'Too long':'';
   hits.push({label,value,count,reason,changed:!reason&&text!==value});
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
 if(typeof document==='undefined'){module.exports={pattern,scan,issues,replaceSlides};return}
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
 window.DeckReview={open};
})();
