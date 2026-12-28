'use strict';
const assert=require('node:assert/strict'),Local=require('../pptx-meeting-local.js');
const plan={identity:{sha256:'a'.repeat(64),slideNumber:1,frameId:'9',chartPart:'ppt/charts/chart1.xml',workbookPart:'ppt/embeddings/chart1.xlsx'},title:{supported:true,text:'Old title',kind:'slide',shapeId:'7'},series:[{id:'native',name:'Volume',formula:'Sheet1!B2:B5',categories:['Jan','Feb','Mar','Apr'],values:[5,8,null,10],sourceErrors:[null,null,null,'unsupported precision']},{id:'other',name:'Plan',formula:'Sheet1!C2:C5',categories:['Jan','Feb','Mar','Apr'],values:[7,9,11,12],sourceErrors:[null,null,null,null]}],axisBounds:{min:0,max:100}};
const input=notesText=>({mode:'seriesValues',seriesId:'native',notesText});
const title=notesText=>({mode:'title',notesText});
let i=input('For Jan, make the Volume 0.\nSet Feb to 7.\nChange the layout.'),p=Local.propose(plan,i);
assert.deepEqual(p.candidates.map(c=>[c.checked,c.rowIndex,c.before,c.after,c.evidence.literal]),[[false,0,5,0,'0'],[false,1,8,7,'7']]);assert.equal(p.unresolved.length,1);for(const c of p.candidates)assert.equal(c.text.slice(c.evidence.start,c.evidence.end),c.evidence.literal);
assert.throws(()=>Local.stageSelection(plan,i,p,[]),/at least one/);assert.throws(()=>Local.stageSelection(plan,i,p,['n0','n1']),/Acknowledge/);assert.throws(()=>Local.stageSelection(plan,i,p,['n2'],{acknowledgeOthers:true}),/supported suggestions/);
let draft=Local.stageSelection(plan,i,p,['n0','n1'],{acknowledgeOthers:true});assert.deepEqual(draft.change.edits,[{rowIndex:0,expected:5,value:0},{rowIndex:1,expected:8,value:7}]);assert.deepEqual(plan.series[0].values,[5,8,null,10]);assert.equal(draft.identity.frameId,'9');
assert.throws(()=>Local.stageSelection(plan,{...i,notesText:i.notesText+'\nSet Jan to 3.'},p,['n0'],{acknowledgeOthers:true}),/changed/);
assert.throws(()=>Local.stageSelection({...plan,identity:{...plan.identity,frameId:'10'}},i,p,['n0'],{acknowledgeOthers:true}),/changed/);
assert.throws(()=>Local.stageSelection(plan,i,{...p,candidates:p.candidates.map(c=>({...c,after:99}))},['n0'],{acknowledgeOthers:true}),/changed/);
i=title('Set title to "Q4 outlook".');p=Local.propose(plan,i);assert.deepEqual(p.candidates.map(c=>[c.checked,c.before,c.after,c.evidence.literal]),[[false,'Old title','Q4 outlook','Q4 outlook']]);assert.equal(Local.stageSelection(plan,i,p,['n0']).change.value,'Q4 outlook');
i=title('Rename the title to “Q4 Δ”.');p=Local.propose(plan,i);assert.equal(p.candidates[0].after,'Q4 Δ');assert.equal(p.candidates[0].text.slice(p.candidates[0].evidence.start,p.candidates[0].evidence.end),'Q4 Δ');
for(const raw of ["Don't set Jan to 7.",'Do not set Jan to 7.','Should Jan be 7?','Increase Jan by 7.','Set Jan to 7%.','Set Jan to $7.','Set Jan to 7 and hide the grid.','Slide 2: Set Jan to 7.','Set Jan from 4 to 7.','Set Jan to 3e-324.','Set Jan to 0.10000000000000001.','Set Jan to 5.','Set Jan to 101.','Set Mar to 7.','Set Apr to 7.','Set Plan for Jan to 7.']){
 p=Local.propose(plan,input(raw));assert.equal(p.candidates.length,0,raw);assert.equal(p.unresolved.length,1,raw);
}
for(const raw of ['Set Jan to 7.\nSet Jan to 9.','Set Jan to 7.\nMaybe jan should stay 5.','Set Jan to 7.\nDo not change Jan.','Slide 2:\nSet Jan to 7.','Revenue bridge\nSet Jan to 7.','Set Plan for Feb to 4.\nSet Jan to 7.','Plan:\nSlide 1: Set Feb to 7.','Slide #2.\nSet Feb to 7.','Slide 02.\nSet Feb to 7.','Slide two.\nSet Feb to 7.','Series Revenue.\nSet Feb to 7.','Revenue bridge.\nSet Feb to 7.','Plan:\nSlide 2:\nSlide 1: Set Feb to 7.','Revenue bridge.\nSlide 1: Set Feb to 7.','Slide #2.\nFor Feb, make the Volume 7.','For chart 2:\nSet Feb to 7.','For the next chart:\nSet Feb to 7.','For the Revenue chart:\nSet Feb to 7.','For chart 2.\nSet Feb to 7.','Chart2:\nSet Feb to 7.','For charts 2 and 3:\nSet Feb to 7.','Change layout:\nSet Feb to 7.','For the next clip:\nSet Feb to 7.','For chart 2:\nSlide 1: For Feb, make the Volume 7.']){
 p=Local.propose(plan,input(raw));assert.equal(p.candidates.length,0,raw);assert.equal(p.unresolved.length,raw.split('\n').length,raw);
}
p=Local.propose(plan,input('Slide 2:\nSet Jan to 7.\nSlide 1: Set Feb to 7.'));assert.equal(p.candidates.length,1);assert.equal(p.candidates[0].category,'Feb');assert.equal(p.unresolved.length,2);
p=Local.propose(plan,input('Slide 2:\nFor Feb, make the Volume 7.'));assert.equal(p.candidates.length,0);assert.equal(p.unresolved.length,2);
p=Local.propose(plan,input('Plan:\nSlide 1: For Feb, make the Volume 7.'));assert.equal(p.candidates.length,0);
p=Local.propose(plan,input('Series Plan:\nSlide 1: For Feb, make the Volume 7.'));assert.equal(p.candidates.length,1);assert.equal(p.candidates[0].category,'Feb');
p=Local.propose(plan,input('Revenue bridge.\nSlide 1: For Feb, make the Volume 7.'));assert.equal(p.candidates.length,0);assert.match(p.unresolved[1].reason,/fresh clean excerpt/);
p=Local.propose(plan,input('Change layout:\nSlide 1: For Feb, make the Volume 7.'));assert.equal(p.candidates.length,0);
p=Local.propose(plan,input('For the next chart:\nSlide 1: For Feb, make the Volume 7.'));assert.equal(p.candidates.length,0);assert.match(p.unresolved[1].reason,/fresh clean excerpt/);
p=Local.propose(plan,input('Change to Revenue bridge.\nSet Feb to 7.'));assert.equal(p.candidates.length,0);assert.match(p.unresolved[1].reason,/fresh clean excerpt/);
for(const before of ['Please switch to the second graph.','Update the other graph.','Please use the second visual.','Please leave this question for discussion.']){
 p=Local.propose(plan,input(before+'\nSet Feb to 7.'));assert.equal(p.candidates.length,0,before);assert.match(p.unresolved[1].reason,/fresh clean excerpt/);
 p=Local.propose(plan,title(before+'\nSet title to "New".'));assert.equal(p.candidates.length,0,before);assert.match(p.unresolved[1].reason,/fresh clean excerpt/);
}

p=Local.propose(plan,input('Set Jan to 0.\nChange to Revenue bridge.\nSet Feb to 7.'));assert.equal(p.candidates.length,1);assert.equal(p.candidates[0].checked,false);assert.equal(p.candidates[0].category,'Jan');assert.equal(p.unresolved.length,2);assert.throws(()=>Local.stageSelection(plan,input('Set Jan to 0.\nChange to Revenue bridge.\nSet Feb to 7.'),p,['n0']),/Acknowledge/);
p=Local.propose(plan,input('Plan:\nSlide #2.\nSeries Volume:\nSet Feb to 7.'));assert.equal(p.candidates.length,0);
p=Local.propose(plan,input('Plan:\nSlide #2.\nSlide 1: Series Volume:\nSet Feb to 7.'));assert.equal(p.candidates.length,0);
p=Local.propose(plan,input('Series Plan:\nSlide 2:\nSlide 1: Series Volume:\nSet Feb to 7.'));assert.equal(p.candidates.length,1);assert.equal(p.candidates[0].category,'Feb');
p=Local.propose(plan,input('Series Revenue.\nSlide 1: Set Feb to 7.'));assert.equal(p.candidates.length,0);
p=Local.propose(plan,input('Series Revenue.\nSeries Volume:\nSet Feb to 7.'));assert.equal(p.candidates.length,0);
p=Local.propose(plan,input('Slide #2. Plan.\nFor Feb, make the Volume 7.'));assert.equal(p.candidates.length,0);
const overlap={...plan,series:[{...plan.series[0],categories:['Volume share','Feb','Mar','Apr']},plan.series[1]]};
p=Local.propose(overlap,input('Plan:\nSet Volume share to 7.'));assert.equal(p.candidates.length,0);assert.match(p.unresolved[1].reason,/fresh clean excerpt/);
p=Local.propose(overlap,input('Plan:\nSlide 1: Set Volume share to 7.'));assert.equal(p.candidates.length,0);
p=Local.propose(overlap,input('Plan:\nFor Volume share, make the Volume 7.'));assert.equal(p.candidates.length,0);
p=Local.propose(overlap,input('Series Plan:\nSet Volume share to 7.'));assert.equal(p.candidates.length,0);assert.match(p.unresolved[1].reason,/selected series/);
p=Local.propose(overlap,input('Series Plan:\nFor Volume share, make the Volume 7.'));assert.equal(p.candidates.length,1);assert.equal(p.candidates[0].category,'Volume share');

p=Local.propose(plan,input('Slide 2:\nSlide 1: For Feb, make the Volume 7.'));assert.equal(p.candidates.length,1);assert.equal(p.candidates[0].category,'Feb');
p=Local.propose(plan,input('Set Plan for Jan to 4.\nFor Feb, make the Volume 7.'));assert.equal(p.candidates.length,0);
for(const raw of ['Do not set title to "New".','Set title to "Old title".','Set title to "New" and hide grid.','Set title to "New".\nMaybe title should remain.','Slide 2:\nSet title to "New".','Slide #2.\nSet title to "New".','Series Plan.\nSet title to "New".','Slide 02.\nSet title to "New".','Revenue bridge.\nSet title to "New".','For the next chart:\nSet title to "New".','For chart 2:\nSlide 1: Set title to "New".','For the Revenue chart.\nSet title to "New".']){
 p=Local.propose(plan,title(raw));assert.equal(p.candidates.length,0,raw);
}
p=Local.propose(plan,{...input('Set Jan to 0.\nSet Feb to 7.'),rowIndexes:[1]});assert.equal(p.candidates.length,0);
p=Local.propose(plan,{...input('Set Feb to 7.\nSet Jan to 0.'),rowIndexes:[1]});assert.equal(p.candidates.length,1);assert.equal(p.candidates[0].category,'Feb');
p=Local.propose({...plan,series:[{...plan.series[0],categories:['Jan','jan','Feb','Apr']},plan.series[1]]},input('Set Jan to 7.'));assert.equal(p.candidates.length,0);
for(const raw of ['Change Feb from 8 to 7.','Set Feb from 8.0 to 7.','Update Volume for Feb from 8e0 to 7.','Slide 1: Change Volume in Feb from 8 to 7.']){
 i=input(raw);p=Local.propose(plan,i);assert.equal(p.candidates.length,1,raw);const c=p.candidates[0];assert.equal(c.checked,false);assert.equal(c.before,8);assert.equal(c.after,7);assert.equal(c.text.slice(c.evidence.previous.start,c.evidence.previous.end),c.evidence.previous.literal);assert.equal(c.text.slice(c.evidence.start,c.evidence.end),c.evidence.literal);assert.deepEqual(Local.stageSelection(plan,i,p,[c.id]).change.edits,[{rowIndex:1,expected:8,value:7}]);
}
for(const raw of ['Change Feb from 9 to 7.','Change Feb from 8.0000000000000001 to 7.','Change Feb from 8 to 0.10000000000000001.','Change Feb from 8% to 7%.','Change Feb from $8 to $7.','Change Feb from 8 by 7.','Change Feb from 8 to 8.','Change Feb from 8 to 101.','Change Feb from 8 to 3e-324.','Change Mar from 0 to 7.','Change Apr from 10 to 7.','Change Plan for Feb from 8 to 7.','Slide 2: Change Feb from 8 to 7.','For chart 2:\nChange Feb from 8 to 7.','Change Feb from 8 to 7.\nSet Feb to 9.']){
 p=Local.propose(plan,input(raw));assert.equal(p.candidates.length,0,raw);
}
i=input('Change Feb from 8 to 7.');p=Local.propose(plan,i);assert.throws(()=>Local.stageSelection({...plan,series:[{...plan.series[0],values:[5,9,null,10]},plan.series[1]]},i,p,['n0']),/changed/);
p=Local.propose({...plan,series:[{...plan.series[0],values:[0,8,null,10]},plan.series[1]],axisBounds:{min:-100,max:100}},input('Change Jan from 0 to -2.5.'));assert.equal(p.candidates[0].after,-2.5);
p=Local.propose(plan,input('Make Jan 0.\nSet Feb to 7e0.'));assert.deepEqual(p.candidates.map(c=>c.after),[0,7]);
p=Local.propose({...plan,axisBounds:{min:-100,max:100}},input('Change Jan to -2.5.'));assert.equal(p.candidates[0].after,-2.5);
p=Local.propose(plan,input('Set Jan to 7.\nSet Feb to 8.'));assert.equal(p.candidates.length,1);assert.equal(p.unresolved.length,1);
assert.throws(()=>Local.propose(plan,{...input('Set Jan to 7.'),seriesId:'missing'}),/one verified/);
assert.throws(()=>Local.propose(plan,input(Array(31).fill('Set Jan to 7.').join('\n'))),/1–30/);
assert.throws(()=>Local.propose({...plan,title:{supported:false}},title('Set title to "New".')),/supported title/);
// Annual board-deck categories are numeric strings, not unscoped number values.
const yearPlan={...plan,series:plan.series.map((s,j)=>({...s,categories:['2025','2026','2027','2028']}))};
for(const raw of ['Change "2026" from 8 to 7.','Slide 1: Update Volume for “2026” from 8e0 to 7.','Set "2026" to 7.']){
 i=input(raw);p=Local.propose(yearPlan,i);assert.equal(p.candidates.length,1,raw);const c=p.candidates[0];assert.equal(c.category,'2026');assert.equal(c.checked,false);assert.equal(c.text.slice(c.evidence.start,c.evidence.end),'7');if(c.evidence.previous)assert.equal(c.text.slice(c.evidence.previous.start,c.evidence.previous.end),c.evidence.previous.literal);assert.deepEqual(Local.stageSelection(yearPlan,i,p,[c.id]).change.edits,[{rowIndex:1,expected:8,value:7}]);
}
for(const raw of ['Change 2026 from 8 to 7.','Set 2026 to 7.','Change "2026" from 9 to 7.','Change "2026" from 8 to 2027.','Change "2026" from 8 to 8.','Change "2026" from 8 to 101.','Change "2026" from 8 to 7%.','Change "2026" from 8 to 7.\nSet "2026" to 9.','Change "2026" from 8 to 7.\nMaybe 2026 should stay.','Change "2027" from 0 to 7.','Change "2028" from 10 to 7.','Change Plan for "2026" from 8 to 7.','Slide 2: Change "2026" from 8 to 7.']){
 p=Local.propose(yearPlan,input(raw));assert.equal(p.candidates.length,0,raw);
}
for(const name of ['1800','2100','26','2.026e3','2026.0','２０２６']){
 const changed={...yearPlan,series:[{...yearPlan.series[0],categories:['2025',name,'2027','2028']},yearPlan.series[1]]};p=Local.propose(changed,input('Change "'+name+'" from 8 to 7.'));assert.equal(p.candidates.length,0,name);
}
for(const categories of [['2026','2026','2027','2028'],['２０２６','2026','2027','2028']]){
 p=Local.propose({...yearPlan,series:[{...yearPlan.series[0],categories},yearPlan.series[1]]},input('Change "2026" from 8 to 7.'));assert.equal(p.candidates.length,0);
}
i=input('Change "2026" from 8 to 7.');p=Local.propose(yearPlan,i);assert.throws(()=>Local.stageSelection({...yearPlan,series:[{...yearPlan.series[0],values:[5,9,null,10]},yearPlan.series[1]]},i,p,['n0']),/changed/);
// Relative requests remain unsupported. The diagnostic asks for an approved
// absolute target without interpreting the percentage or changing scope.
for(const note of ['Increase Feb by 10%.','Slide 1: Reduce Feb by 2.','Change Feb by 10%.']){
 p=Local.propose(plan,input(note+'\nSet Jan to 0.'));assert.equal(p.candidates.length,0);assert.match(p.unresolved[0].reason,/approved final value/);assert.match(p.unresolved[1].reason,/fresh clean excerpt/);
}
p=Local.propose(plan,input('Slide 2: Increase Feb by 10%.'));assert.doesNotMatch(p.unresolved[0].reason,/Relative changes/);
console.log('Local natural meeting suggestions pass: exact title/series evidence, 0/decimals/exponents, unchecked selective draft, source/frame/input staleness, conflicts/scope/heading, unsupported/negation/no-op/precision, blank and source locks. No network, provider, UI or source writes.');
