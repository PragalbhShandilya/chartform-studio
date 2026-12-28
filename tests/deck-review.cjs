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

// Do not carry the previous slide number through a blank or a new heading.
// Explicitly numbered and contiguous shorthand commands are still supported.
const {parseMeeting,selectRevision}=require('../deck-review.js');
const meetingDeck=[{...structuredClone(base),grid:true},{...structuredClone(base),title:'Revenue bridge',grid:true}];
for(const separator of ['\n\n','\n']){
 const scoped=proposeMeeting('Slide 1: Title: Market overview for Q4'+separator+'Revenue bridge\nHide grid',meetingDeck);
 assert.equal(scoped.records[0].after.title,'Market overview for Q4');
 assert.equal(scoped.records[0].after.grid,true);
 assert.equal(scoped.records[1].after.grid,true);
 assert.deepEqual(scoped.unmapped.map(n=>n.line),['Revenue bridge','Hide grid']);
 assert.ok(scoped.unmapped.every(n=>n.canMap));
}
const explicit=proposeMeeting('Slide 1: Title: Market overview for Q4\nHide grid\n\n## Slide 2\n- Hide grid',meetingDeck);
assert.equal(explicit.records[0].after.grid,false);
assert.equal(explicit.records[1].after.grid,false);
assert.equal(explicit.unmapped.length,0);
assert.deepEqual(parseMeeting('All slides\nHide grid',meetingDeck).groups,[['Hide grid'],['Hide grid']]);
const oneSlide=proposeMeeting('Title: First\n\nRevenue bridge\nHide grid',[meetingDeck[0]]);
assert.equal(oneSlide.records[0].after.title,'First');assert.equal(oneSlide.records[0].after.grid,true);
assert.deepEqual(oneSlide.unmapped.map(n=>n.line),['Revenue bridge','Hide grid']);
assert.equal(proposeMeeting('\nTitle: First\nHide grid',[meetingDeck[0]]).records[0].after.grid,false);
const missingScope=proposeMeeting('Slide 9: Title: Bad\nHide grid\n\nSlide 2: Hide grid',meetingDeck);
assert.equal(missingScope.unmapped.length,2);assert.ok(missingScope.unmapped.every(n=>!n.canMap));assert.equal(missingScope.records[1].after.grid,false);

// Edits are final values, not a replay of dependent commands. No-op changes
// and repeated replacements do not produce false proposals or warnings.
const repeats=proposeMeeting('Slide 1: Title: New\nTitle: New\nTitle: FY25 sales\nReplace "FY25" with "FY26"\nReplace "FY25" with "FY26"',meetingDeck);
assert.equal(repeats.records[0].pending.length,0);
assert.equal(repeats.records[0].changes.length,2);
assert.ok(repeats.records[0].changes.every(c=>!Object.hasOwn(c,'noteLines')),'Manual review retains its existing provenance shape.');
const importedChain=proposeMeeting('Slide 1: Title: Draft\nTitle: Final',[meetingDeck[0]],{includeEvidence:true}).records[0];assert.deepEqual(importedChain.changes[0].noteLines,['Title: Draft','Title: Final']);assert.equal(importedChain.after.title,'Final');assert.equal(meetingDeck[0].title,'FY25 sales');assert(!Object.hasOwn(importedChain.after,'noteLines')); // title + unlocked overlay
assert.ok(repeats.records[0].changes.every(c=>c.before.includes('FY25')&&c.after.includes('FY26')));
const original=meetingDeck[0],manualLegend={...original,legendPositions:{Revenue:{x:120,y:30,size:14}}};
const reverted=proposeMeeting('Slide 1: Title: Temporary\nTitle: FY25 sales\nMove legend to bottom\nMove legend to top',[manualLegend]);
assert.equal(reverted.records[0].changes.length,0);
assert.deepEqual(reverted.records[0].after,manualLegend);
const reviewed=proposeMeeting('Slide 1: Replace "FY25" with "FY26"\nMove legend to bottom\nHide grid',[manualLegend]).records[0];
const onlyTitle=selectRevision(reviewed,new Set(reviewed.changes.filter(c=>c.path.join('.')==='title').map(c=>c.id)));
assert.equal(onlyTitle.after.title,'FY26 sales');
assert.deepEqual(onlyTitle.after.overlays,original.overlays);
assert.deepEqual(onlyTitle.after.legendPositions,manualLegend.legendPositions);
assert.equal(onlyTitle.after.legendPosition,'top');
assert.equal(onlyTitle.after.grid,true);
assert.deepEqual(onlyTitle.after.rows,original.rows);
assert.deepEqual(onlyTitle.after.sourceLinks,original.sourceLinks);
const onlyLegend=selectRevision(reviewed,new Set(reviewed.changes.filter(c=>c.path.join('.')==='legendPosition').map(c=>c.id)));
assert.equal(onlyLegend.after.legendPosition,'bottom');
assert.deepEqual(onlyLegend.after.legendPositions,{Revenue:{size:14}}); // paired side effect
assert.equal(onlyLegend.after.title,original.title);
const chained=proposeMeeting('Slide 1: Replace "FY25" with "FY26"\nReplace "FY26" with "FY27"',[manualLegend]).records[0];
assert.equal(chained.changes.length,2);
const onlyOverlay=selectRevision(chained,new Set(chained.changes.filter(c=>c.path[0]==='overlays').map(c=>c.id)));
assert.equal(onlyOverlay.after.title,original.title);
assert.equal(onlyOverlay.after.overlays[0].text,'FY27 {{hoverValue}}');
assert.deepEqual(onlyOverlay.after.overlays[1],original.overlays[1]);

const aiBase=proposeMeeting('Slide 1: Title: Explicit title\nSlide 1: Make the legend clearer',meetingDeck).records[0];
assert.throws(()=>interpretMeetingResult(aiBase,{chart:null,currentDataUse:'unchanged',appearanceEdits:[{blockId:'',field:'title',value:'Contradiction'}]}),/conflicts with an explicit/);
const aiSelection=interpretMeetingResult(aiBase,{chart:null,currentDataUse:'unchanged',appearanceEdits:[{blockId:'',field:'legendPosition',value:'bottom'}]});
assert.equal(aiSelection.changes.filter(c=>c.origin==='ai').length,1);
assert.equal(aiSelection.changes.filter(c=>c.origin==='explicit').length,1);
const localOnly=selectRevision(aiSelection,new Set(aiSelection.changes.filter(c=>c.origin==='explicit').map(c=>c.id)));
assert.equal(localOnly.after.title,'Explicit title');assert.equal(localOnly.after.legendPosition,'top');
// A correct clarification-only provider result is display-only, not a draft
// edit or resolution of the original ambiguous note.
const clarifyPlan=proposeMeeting('Slide 1: Title: Reviewed title\nSlide 1: Make the Q2 revenue number bigger.',meetingDeck),clarifyRecord=clarifyPlan.records[0];
const clarification={message:'Do you mean a larger label or a different value? Confirm the exact appearance target.',chart:null,dataOrigin:'clarification',currentDataUse:'unchanged',appearanceEdits:[],overlayEdits:[],pointStyleEdits:[],pointStylesOnly:false,sources:[],rowSources:[],datasetReferences:[],referenceSlides:[]};
const beforeClarify=structuredClone(clarifyRecord),clarified=interpretMeetingResult(clarifyRecord,clarification);
assert.deepEqual(clarified.changes,beforeClarify.changes);assert.deepEqual(clarified.before,beforeClarify.before);assert.deepEqual(clarified.after,beforeClarify.after);assert.deepEqual(clarifyRecord,beforeClarify);
assert.equal(clarified.clarification,clarification.message);assert.equal(clarified.interpretation,'');assert.equal(clarified.pending.length,beforeClarify.pending.length);assert.equal(clarified.pending[0].line,beforeClarify.pending[0].line);assert.equal(clarified.pending[0].canInterpret,false);assert.match(clarified.pending[0].reason,/Clarification needed/);
for(const bad of [{...clarification,chart:undefined},{...clarification,currentDataUse:'derived'},{...clarification,currentDataUse:undefined},{...clarification,dataOrigin:'web'},{...clarification,sources:[{title:'x'}]},{...clarification,rowSources:[['x']]},{...clarification,pointStylesOnly:true},{...clarification,overlayEdits:{}},{...clarification,datasetReferences:['x']},{...clarification,referenceSlides:['x']},{...clarification,rows:[['x',1]]},{...clarification,message:' '},{...clarification,message:'x'.repeat(401)},{...clarification,message:'x\u202ey'},{...clarification,message:'\uFE0F'},{...clarification,message:'\u034F'},{...clarification,message:'\u3164'},{...clarification,message:'?\u0301'},{...clarification,message:'Visible\uFE0F'}])assert.throws(()=>interpretMeetingResult(clarifyRecord,bad),/No safe appearance-only/);
assert.throws(()=>interpretMeetingResult({...clarifyRecord,pending:[]},clarification),/No safe appearance-only/);
for(const message of ['¿Qué gráfico?','कौन-सी श्रेणी?','Ποιο γράφημα;','<em>Confirm target.</em>'])assert.equal(interpretMeetingResult(clarifyRecord,{...clarification,message}).clarification,message);
assert.equal(clarifyRecord.pending[0].canInterpret,true);
// Provider-only text guard preserves a previously reviewed explicit edit and
// the exact unresolved note when any member of a mixed AI response is unsafe.
const textRecord=proposeMeeting('Slide 1: Move legend to bottom\nSlide 1: Make the heading clearer.',meetingDeck).records[0],textSnapshot=structuredClone(textRecord);
const aiText=value=>({chart:null,currentDataUse:'unchanged',message:'Heading proposal',appearanceEdits:[{blockId:'',field:'title',value}]});
for(const value of ['\u200b','\u3164','\u034f','\ufe0f','\u0301','\u2800',' \t\n','Revenue \u202e123','Revenue \u202a123','Revenue \u2066123\u2069','x\u0000y','x\u0085y','x\ud800y','x\ufdd0y','x\ufffdy']){
 assert.throws(()=>interpretMeetingResult(textRecord,{...aiText(value),appearanceEdits:[{blockId:'',field:'background',value:'#123456'},...aiText(value).appearanceEdits]}),/visually blank or contains unsafe characters/);
 assert.deepEqual(textRecord,textSnapshot);assert.equal(textRecord.pending[0].canInterpret,true);
}
for(const field of ['subtitle','xTitle','yTitle','secondaryTitle','body'])assert.throws(()=>interpretMeetingResult(textRecord,{...aiText('x'),appearanceEdits:[{blockId:'',field,value:'\u200b'}]}),/visually blank or contains unsafe characters/);
for(const value of ['','Revenue — revised','e\u0301vénements','क्\u200dषेत्र','می\u200cتوان','👩\u200d💻','—','العائدات \u200e2026']){
 const revised=interpretMeetingResult(textRecord,aiText(value));assert.equal(revised.after.title,value);assert.ok(revised.changes.some(c=>c.origin==='explicit'));assert.ok(revised.changes.some(c=>c.origin==='ai'));assert.deepEqual(textRecord,textSnapshot);
 const explicitOnly=selectRevision(revised,new Set(revised.changes.filter(c=>c.origin==='explicit').map(c=>c.id)));assert.equal(explicitOnly.after.title,textRecord.before.title);
}
const textPanel=proposeMeeting('Slide 1: Make commentary clearer.',[second]).records[0],bodyValue='خط أول\nFY25 {{hoverValue}} — 👩\u200d💻';
const bodyEdit=interpretMeetingResult(textPanel,{chart:null,currentDataUse:'unchanged',appearanceEdits:[{blockId:'text-a',field:'body',value:bodyValue}]});assert.equal(bodyEdit.after.infographic.blocks[0].body,bodyValue);assert.equal(textPanel.before.infographic.blocks[0].body,second.infographic.blocks[0].body);
console.log('Meeting review safety passed: blank/new headings never inherit slide scope, explicit shorthand survives, no-op chains collapse, individual final-field selection and AI conflicts are protected.');

// The first-time demo is deterministic, editable and does not mutate its foundation.
const {sampleMeeting}=require('../deck-review.js');
const sampleBase={overlays:[],motion:'none',referenceImage:''};
const sample=sampleMeeting(sampleBase),sampleAgain=sampleMeeting(sampleBase);
assert.deepEqual(sample,sampleAgain);
const {chartSeriesColor}=require('../category-layout.js');
assert.notEqual(chartSeriesColor(sample.projects[0],0),chartSeriesColor(sample.projects[0],1));
const samplePlan=proposeMeeting(sample.notes,sample.projects);
assert.equal(samplePlan.unmapped.length,0);
assert.deepEqual(samplePlan.records.map(r=>r.pending.length),[0,0]);
assert.deepEqual(samplePlan.records.map(r=>r.changes.length),[2,3]);
assert.equal(samplePlan.records[0].after.title,'Q4 revenue leads the year');
assert.equal(samplePlan.records[1].after.title,'Revenue mix by region');
assert.equal(samplePlan.records[0].after.dataLabels,true);
assert.equal(samplePlan.records[1].after.legendPosition,'bottom');
assert.equal(samplePlan.records[1].after.grid,false);
for(const [i,r] of samplePlan.records.entries())assert.deepEqual(r.after.rows,sample.projects[i].rows);
assert.deepEqual(sample.projects[1].rows[1],['South',0,8]);
assert.deepEqual(sample.projects[1].rows[2],['West',null,10]);
sample.projects[0].overlays.push({type:'text'});
assert.deepEqual(sample.projects[1].overlays,[]);
assert.deepEqual(sampleBase.overlays,[]);
console.log('Synthetic meeting demo passed: all five edits, source data, zero and missing values, independent slides.');
