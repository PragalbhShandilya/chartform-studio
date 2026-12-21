// Arrange operates on editable slide objects. The original alignment controls
// still align to one another. These commands use the entire slide as a guide.
globalThis.StudioArrange=(()=>{
 let changingLock=false;
 // Compare only the lists touched by this edit. Match by ID so adding an
 // unrelated object or reordering siblings does not invalidate the lock.
 function blocked(project,patch){
  if(changingLock)return false;
  function changed(old,next){
   return old?.locked&&old!==next&&JSON.stringify(old)!==JSON.stringify(next);
  }
  function lost(before=[],after=[]){
   return before.some(item=>item.locked&&changed(item,after.find(other=>other.id===item.id)));
  }
  if('overlays' in patch&&lost(project.overlays,patch.overlays||[]))return true;
  if('infographic' in patch&&lost(project.infographic?.blocks,patch.infographic?.blocks))return true;
  if('readout' in patch)for(const [key,box] of Object.entries(project.readout?.boxes||{})){
   if(box.locked&&(!patch.readout?.enabled||changed(box,patch.readout.boxes?.[key])))return true;
  }
  return false;
 }
 function toggle(){
  const rows=groupSelection();
  if(!rows.length)return notice('Select a panel, shape, text box or group first');
  const locked=!rows.every(row=>row.item.locked);
  changingLock=true;
  try{update(groupPatch(rows,()=>({locked})))}finally{changingLock=false}
  selectTogether(rows);
  notice(locked?'Selection locked':'Selection unlocked');
 }
 // Intercept before the drag handlers can preview or broadcast a move.
 // A locked object remains selectable so it can always be unlocked.
 function intercept(e){
  if(motionPresentation||!chartExplorer.contains(e.target)||placementType)return;
  const node=e.target.closest('[data-info-id],[data-overlay],[data-readout-box]');
  const grip=e.target.closest('[data-group-action]');
  if(!node&&!grip)return;
  const all=groupRows(),row=node&&all.find(r=>r.key===chartObjectKey(node));
  const rows=grip?groupSelection():!row?[]:row.item.groupId&&!e.altKey?groupBranch(all,row.item.groupId):[row];
  if(!rows.some(r=>r.item.locked))return;
  e.preventDefault();e.stopImmediatePropagation();
  if(e.type==='pointerdown'){
   const extend=e.shiftKey||e.metaKey||e.ctrlKey;
   const chosen=new Map((extend?groupSelection():[]).map(r=>[r.key,r]));
   const remove=rows.every(r=>chosen.has(r.key));
   for(const r of rows)remove?chosen.delete(r.key):chosen.set(r.key,r);
   selectTogether([...chosen.values()]);
   notice('Selection locked');
  }
 }
 for(const type of ['pointerdown','click','dblclick','contextmenu'])window.addEventListener(type,intercept,true);

 // Collapse complete branches into rigid units. An individually selected
 // member of a nested group can still be positioned on its own.
 function units(all,rows){
  const keys=new Set(rows.map(r=>r.key)),sets=new Map();
  for(const row of rows){
   const key=groupPath(row).find(id=>groupBranch(all,id).every(r=>keys.has(r.key)))||row.key;
   if(!sets.has(key))sets.set(key,[]);
   sets.get(key).push(row);
  }
  return [...sets.values()];
 }
 // Placement uses visible rotated bounds. Equal gaps include both outer
 // margins, so two objects can already be spaced evenly across a slide.
 function positions(groups,mode,height){
  const horizontal=['left','center','right','horizontal'].includes(mode);
  const axis=horizontal?'x':'y',start=horizontal?'left':'top',end=horizontal?'right':'bottom';
  const distribute=mode==='horizontal'||mode==='vertical';
  const size=horizontal?820:height;
  const margin=horizontal?16:24;
  const room=size-2*margin,span=g=>g[end]-g[start];
  const gap=(room-groups.reduce((sum,g)=>sum+span(g),0))/(groups.length+1);
  if(distribute?gap<0:groups.some(g=>span(g)>room))return null;
  const moves=new Map();
  let cursor=margin+gap;
  for(const g of [...groups].sort((a,b)=>a[start]-b[start])){
   const at=distribute?cursor:mode===start?margin:mode===end?size-margin-span(g):(size-span(g))/2;
   for(const m of g.members)moves.set(m.key,{x:0,y:0,[axis]:at-g[start]});
   cursor+=span(g)+gap;
  }
  return moves;
 }
 function arrange(mode){
  const rows=groupSelection();
  if(!rows.length)return notice('Select a panel, shape, text box or group first');
  if(rows.some(r=>r.item.locked))return notice('Unlock the selection before arranging');
  const groups=units(groupRows(),rows).map(branch=>measureGroup(branch));
  if(groups.some(g=>!g))return notice('Select visible objects first');
  if(['horizontal','vertical'].includes(mode)&&groups.length<2)return notice('Select two or more objects or groups');
  const moves=positions(groups,mode,chartHeight(state));
  if(!moves)return notice('The selection needs more room between slide margins');
  update(movedObjectChanges(groups.flatMap(g=>g.members),moves));
  selectTogether(rows);
 }
 function options(select,actions){
  const group=document.createElement('optgroup');group.label='Relative to slide';
  for(const mode of ['left','center','right','top','middle','bottom','horizontal','vertical']){
   const id='slide-'+mode;
   const label=['horizontal','vertical'].includes(mode)?'Space across slide '+mode+'ly':'Slide '+mode;
   group.append(new Option(label,id));actions[id]=()=>arrange(mode);
  }
  select.append(group);
 }
 return {blocked,toggle,options,units,positions,arrange};
})();
