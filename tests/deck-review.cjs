const assert=require('node:assert/strict');
const {scan,pattern,issues,replaceSlides}=require('../deck-review.js');
const p={title:'Profit ($)',overlays:[{type:'text',text:'Profit {{Profit}}'},{type:'text',text:'Profit',locked:true}],rows:[['Profit',3]],infographic:{blocks:[
 {kind:'text',body:'Profit',x:12,y:12,width:130,height:75},
 {kind:'text',body:'Profit',x:44,y:18,width:120,height:90},
 {kind:'image',body:'Profit',x:790,y:24,width:70,height:30}
]}};
const q=pattern('profit',false);
assert.equal(scan(p,pattern('($)',true)).length,1);
assert.equal(scan(p,pattern('profit',true)).length,0);
assert.equal(scan(p,q).length,5);
global.chartHeight=()=>460;
global.overlayPlacementBox=()=>null;
assert.equal(issues(p).length,2);
global.slideDeck=[{}, {project:structuredClone(p),redo:[{}]}];
global.state=p;global.activeSlide=0;
global.update=project=>global.state=project;
assert.equal(replaceSlides(q,'$1'),2);
assert.equal(state.title,'$1 ($)');
assert.equal(state.overlays[0].text,'$1 {{Profit}}');
assert.equal(state.overlays[1].text,'Profit');
assert.equal(state.infographic.blocks[2].body,'Profit');
assert.equal(state.rows[0][0],'Profit');
assert.equal(slideDeck[1].undo[0].title,'Profit ($)');
assert.equal(slideDeck[1].project.title,'$1 ($)');
assert.deepEqual(slideDeck[1].redo,[]);
console.log('Deck review passed for literal matches, protected fields, history, geometry and cross-slide replacements.');
// Editing a reused layout must not write to siblings with the same copy.
const sibling=structuredClone(slideDeck[1]);
assert.equal(replaceSlides(pattern('$1',true),'Gross profit',0),1);
assert.equal(state.title,'Gross profit ($)');
assert.deepEqual(slideDeck[1],sibling);
