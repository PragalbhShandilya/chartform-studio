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

const {proposeMeeting,interpretMeetingResult,applyRevisionDeck}=require('../deck-review.js');
const base={
 title:'FY25 sales',subtitle:'{{hoverValue}} units',type:'bar',headers:['Year','Revenue'],rows:[['2025',0],['2026',null]],
 source:'verified',sourceLinks:[{url:'https://example.com'}],motion:'build',legend:true,legendPosition:'top',
 overlays:[{id:'overlay-1',type:'text',text:'FY25 {{hoverValue}}'},{id:'overlay-2',type:'text',text:'Never replace',locked:true}],
};
const second={...structuredClone(base),title:'Forecast',infographic:{format:'landscape',blocks:[
 {id:'text-a',kind:'text',title:'Commentary',body:'FY25 {{hoverValue}}',fontSize:20},
 {id:'metric',kind:'metric',title:'Revenue',formula:'SUM([Revenue])',locked:true},
 {id:'image',kind:'image',body:'reference',asset:'data:image/png;base64,aabb'}
]}};
const originals=structuredClone([base,second]);
const plan=proposeMeeting('General note\nSlide 1: Title: FY26 sales\nMove legend to bottom\nHide grid\nSlide 2: Set title size to 32\nAll slides: Replace "FY25" with "FY26"\nSlide 9: Title: Invalid\nSlide 2: We agreed commentary needs stronger hierarchy.', originals);
assert.equal(plan.unmapped.length,2);
assert.equal(plan.records[0].after.title,'FY26 sales');
assert.equal(plan.records[0].after.legendPosition,'bottom');
assert.equal(plan.records[0].after.grid,false);
assert.equal(plan.records[1].after.textStyles.title.fontSize,32);
assert.equal(plan.records[1].after.infographic.blocks[0].body,'FY26 {{hoverValue}}');
assert.deepEqual(plan.records[1].after.infographic.blocks.slice(1),second.infographic.blocks.slice(1));
assert.equal(plan.records[1].pending[0].canInterpret,true);
assert.deepEqual(originals,[base,second]);
for(let i=0;i<originals.length;i++){
 for(const key of ['rows','headers','source','sourceLinks','motion'])assert.deepEqual(plan.records[i].after[key],originals[i][key]);
}
const protectedPlan=proposeMeeting('Slide 1: Replace "Never replace" with "bad"\nSlide 2: Subtitle: stripped binding',originals);
assert.equal(protectedPlan.records[0].changes.length,0);
assert.equal(protectedPlan.records[1].changes.length,0);
assert.equal(protectedPlan.records[0].pending[0].canInterpret,false);
assert.equal(protectedPlan.records[1].pending[0].canInterpret,false);
assert.throws(()=>proposeMeeting('x'.repeat(24001),originals),/24,000/);
const result=interpretMeetingResult(plan.records[1],{chart:null,currentDataUse:'unchanged',message:'Make commentary larger',appearanceEdits:[{blockId:'text-a',field:'fontSize',value:26}]});
assert.equal(result.after.infographic.blocks[0].fontSize,26);
assert.equal(result.pending[0].canInterpret,false);
assert.throws(()=>interpretMeetingResult(plan.records[1],{chart:{rows:[]},appearanceEdits:[{blockId:'text-a',field:'fontSize',value:26}]}),/appearance-only/);
assert.throws(()=>interpretMeetingResult(plan.records[1],{chart:null,appearanceEdits:[{blockId:'metric',field:'title',value:'bad'}]}),/locked/);
assert.throws(()=>interpretMeetingResult(plan.records[1],{chart:null,appearanceEdits:[{blockId:'text-a',field:'body',value:'bad'}]}),/bindings/);
assert.throws(()=>interpretMeetingResult(plan.records[1],{chart:null,appearanceEdits:[{blockId:'',field:'rows',value:'bad'}]}),/applicable/);
assert.throws(()=>interpretMeetingResult(plan.records[1],{chart:null,appearanceEdits:[{blockId:'text-a',field:'fontSize',value:26},{blockId:'text-a',field:'fontSize',value:30}]}),/Conflicting/);
global.slideDeck=[{}, {project:originals[1],undo:[],redo:[{}]}];global.state=originals[0];global.activeSlide=0;
global.undoStack=[];global.applyState=next=>global.state=next;
global.svg=()=>'<svg/>';
const batch=[plan.records[0],result];
assert.equal(applyRevisionDeck(batch),2);
assert.deepEqual(state.rows,originals[0].rows);
assert.equal(state.title,'FY26 sales');
assert.equal(slideDeck[1].project.infographic.blocks[0].fontSize,26);
assert.deepEqual(slideDeck[1].undo,[originals[1]]);
assert.deepEqual(undoStack,[originals[0]]);
const inverse=batch.map(r=>({index:r.index,before:r.after,after:r.before}));
assert.equal(applyRevisionDeck(inverse),2);
assert.deepEqual(state,originals[0]);
assert.deepEqual(slideDeck[1].project,originals[1]);
// A stale second slide must not allow the first slide to be modified.
slideDeck[1].project={...originals[1],title:'Already edited'};
assert.throws(()=>applyRevisionDeck(batch),/Deck changed/);
assert.deepEqual(state,originals[0]);
console.log('Meeting revisions passed: scope, notes, review-only, protection, AI patch validation, stale transaction and batch Undo.');
const {mapUnassigned}=require('../deck-review.js');
const transcript=proposeMeeting('Jill: can our forecast slide have a stronger title?\nMark: remove the grid in sales.\nSlide 9: Title: wrong',originals);
assert.equal(transcript.unmapped.filter(n=>n.canMap).length,2);
const eligible=transcript.unmapped.filter(n=>n.canMap);
const mapped=mapUnassigned(transcript,eligible,[{index:0,slideNumbers:[2]}]);
assert.equal(mapped.records[1].pending[0].line,eligible[0].line);
assert.equal(mapped.unmapped.length,2);
assert.equal(transcript.records[1].pending.length,0);
assert.throws(()=>mapUnassigned(transcript,eligible,[{index:0,slideNumbers:[3]}]),/Invalid slide mapping/);
assert.throws(()=>mapUnassigned(transcript,eligible,[{index:0,slideNumbers:[1]},{index:0,slideNumbers:[2]}]),/Invalid slide mapping/);
console.log('Transcript mapping transfers only original notes to validated slide numbers.');
assert.equal(proposeMeeting('Slide 1: Replace "FY25" with "{{hoverValue}}"',originals).records[0].changes.length,0);
assert.equal(proposeMeeting('Slide 1: Title: Broken {{',originals).records[0].changes.length,0);
