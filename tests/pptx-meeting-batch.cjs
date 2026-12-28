'use strict';
const assert=require('node:assert/strict'),Meeting=require('../pptx-meeting-batch.js');
const make=(n,values=[5,8,10])=>({identity:{sha256:'a'.repeat(64),slideNumber:n,frameId:'9',slidePart:'ppt/slides/slide'+n+'.xml',chartPart:'ppt/charts/chart'+n+'.xml',workbookPart:'ppt/embeddings/chart'+n+'.xlsx'},title:{supported:true,text:'Old title '+n,kind:'slide',shapeId:'7'},series:[{id:'native',name:'Volume',formula:'Sheet1!B2:B4',categories:['Jan','Feb','Mar'],values,sourceErrors:[null,null,null]},{id:'other',name:'Plan',formula:'Sheet1!C2:C4',categories:['Jan','Feb','Mar'],values:[7,9,11],sourceErrors:[null,null,null]}],axisBounds:{min:0,max:100}});
const p1=make(1),p2=make(2,[6,9,11]),p3=make(3);
const series=plan=>({plan,mode:'seriesValues',seriesId:'native'}),title=plan=>({plan,mode:'title'});
const targets=[series(p1),series(p2),title(p3)],notes='Slide 2: Change Feb from 9 to 10.\n\nSlide 1: Change Feb from 8 to 7.\nSlide 3: Set title to "Updated".\nSlide 1: Set Jan to 0.';
const p=Meeting.propose(targets,notes);
assert.deepEqual(p.candidates.map(c=>[c.id,c.slideNumber,c.checked,c.before,c.after]),[['line-1',2,false,9,10],['line-3',1,false,8,7],['line-4',3,false,'Old title 3','Updated'],['line-5',1,false,5,0]]);
assert.ok(Object.isFrozen(p)&&Object.isFrozen(p.candidates[0].evidence)&&Object.isFrozen(p.targets[0].planSnapshot.series[0]));
for(const c of p.candidates){assert.equal(c.text.slice(c.evidence.start,c.evidence.end),c.evidence.literal);if(c.evidence.previous)assert.equal(c.text.slice(c.evidence.previous.start,c.evidence.previous.end),c.evidence.previous.literal)}
const ids=p.candidates.map(c=>c.id),drafts=Meeting.stageSelection(targets,notes,p,ids);
assert.deepEqual(drafts.map(d=>d.identity.slideNumber),[1,2,3]);assert.deepEqual(drafts[0].change.edits,[{rowIndex:1,expected:8,value:7},{rowIndex:0,expected:5,value:0}]);assert.equal(drafts[2].change.value,'Updated');assert.deepEqual(p1.series[0].values,[5,8,10]);
for(const bad of [ids.slice(0,-1),[...ids.slice(0,-1),ids[0]],[],[...ids.slice(0,-1),'line-2']])assert.throws(()=>Meeting.stageSelection(targets,notes,p,bad),/Approve every/);
assert.throws(()=>Meeting.stageSelection(targets,notes,{...p,candidates:p.candidates.map(c=>({...c,after:99}))},ids),/changed/);
// Same original SHA and visible candidate values are insufficient: an altered
// verified-plan formula, category, or title binding must invalidate approval.
for(const mutated of [
 {...p1,series:[{...p1.series[0],formula:'Sheet2!C2:C4'},p1.series[1]]},
 {...p1,series:[{...p1.series[0],categories:['Jan','Feb','Different']},p1.series[1]]},
 {...p1,axisBounds:{min:0,max:99}},
 {...p1,title:{...p1.title,shapeId:'999'}}
])assert.throws(()=>Meeting.stageSelection([series(mutated),series(p2),title(p3)],notes,p,ids),/changed/);
assert.throws(()=>Meeting.stageSelection([series(p1),series(p2),title({...p3,title:{...p3.title,shapeId:'999'}})],notes,p,ids),/changed/);
assert.notEqual(p.targets[0].planSnapshot,p1);
assert.throws(()=>Meeting.stageSelection([series(make(1,[5,8,12])),series(p2),title(p3)],notes.replace('Slide 1: Set Jan to 0.','Slide 1: Set Mar to 0.'),p,ids),/changed/);
assert.throws(()=>Meeting.stageSelection(targets,notes.replace('Updated','Another'),p,ids),/changed/);
assert.throws(()=>Meeting.stageSelection([series(make(1,[5,9,10])),series(p2),title(p3)],notes,p,ids),/Entire batch held/);
assert.throws(()=>Meeting.propose(targets,notes+'\n\ufeff'),/Line/);
for(const bad of ['Slide 1: Set Jan to 7.\nSlide 2:','Slide 1:\nSet Jan to 7.\nSlide 2: Set Jan to 9.','Slide 1: Set Jan to 7.\nSlide 02: Set Jan to 9.','Slide 1: Set Jan to 7.\nSet Jan to 9.','Slide 1: Set Jan to 7.\nSlide 3: Set Jan to 9.','Slide 1: Set Jan to 7.\nSlide 2: Set Jan to 9.\nLater: keep all values','Slide 1: Set Jan to 7.\nSlide 1: Set Jan to 9.\nSlide 2: Set Jan to 9.','Slide 1: Set Jan to 7.\nSlide 2: Change Feb from 8 to 0.','Slide 1: Set Jan to 7.\nSlide 2: Change Plan for Jan from 6 to 7.','Slide 1: Set Jan to 7.\nSlide 1: Set title to "Mixed".\nSlide 2: Set Jan to 9.','Slide 1: Set Jan to 7.\nSlide 2: Set Jan to 1e-324.','Slide 1: Set Jan to 7.\nSlide 2: Set Jan to 9.\u200b','Slide 1: Set Jan to 7.\nSlide 2: Set Mar to 7%.'])assert.throws(()=>Meeting.propose([series(p1),series(p2)],bad),/Line|Every/,bad);
const good='Slide 1: Set Jan to 7.\nSlide 2: Set Jan to 9.';
for(const bad of [[series(p1)],[series(p1),series(p1)],[series(p1),series({...p2,identity:{...p2.identity,sha256:'b'.repeat(64)}})],[series(p1),series({...p2,identity:{...p2.identity,workbookPart:p1.identity.workbookPart.toUpperCase()}})],[series(p1),series({...p2,identity:{...p2.identity,chartRelId:'rId2'}})],[series(p1),series({...p2,valueConstraint:'nonnegative-positive-total'})],[series(p1),series({...p2,series:[{...p2.series[0],categories:['Jan','Jan\u200b','Mar']},p2.series[1]]})]])assert.throws(()=>Meeting.propose(bad,good));
// Each top-level wrapper is part of the original line and frozen approval.
const bulletNotes='- Slide 2: Change Feb from 9 to 10.\n\n* Slide 1: Change Feb from 8 to 7.\n• Slide 3: Set title to "Updated".\nSlide 1: Set Jan to 0.';
const bullets=Meeting.propose(targets,bulletNotes),bulletIds=bullets.candidates.map(c=>c.id);
assert.deepEqual(bulletIds,ids);assert.deepEqual(Meeting.stageSelection(targets,bulletNotes,bullets,bulletIds),drafts);
for(const c of bullets.candidates){assert.equal(c.text,bulletNotes.split('\n')[c.line-1]);assert.equal(c.text.slice(c.evidence.start,c.evidence.end),c.evidence.literal);assert.equal(c.checked,false);if(c.evidence.previous)assert.equal(c.text.slice(c.evidence.previous.start,c.evidence.previous.end),c.evidence.previous.literal);assert.ok(Object.isFrozen(c.evidence));const clean=p.candidates.find(x=>x.id===c.id);const offset=/^[-*•] /u.test(c.text)?2:0;assert.equal(c.evidence.start,clean.evidence.start+offset);assert.equal(c.evidence.end,clean.evidence.end+offset);if(c.evidence.previous)assert.equal(c.evidence.previous.start,clean.evidence.previous.start+offset)}
assert.throws(()=>Meeting.stageSelection(targets,bulletNotes.replace('- Slide','* Slide'),bullets,bulletIds),/changed/);
const crlf=bulletNotes.replace(/\n/g,'\r\n'),crlfProposal=Meeting.propose(targets,crlf);assert.deepEqual(crlfProposal.candidates,bullets.candidates);assert.deepEqual(Meeting.stageSelection(targets,crlf,crlfProposal,bulletIds),drafts);assert.throws(()=>Meeting.stageSelection(targets,crlf,bullets,bulletIds),/changed/);
assert.throws(()=>Meeting.stageSelection(targets,bulletNotes.replace('from 9','from 8'),bullets,bulletIds),/Previous value|Entire batch/);
assert.throws(()=>Meeting.stageSelection(targets,bulletNotes,bullets,bulletIds.slice(1)),/Approve every/);
assert.throws(()=>Meeting.stageSelection([series({...p1,axisBounds:{min:0,max:99}}),series(p2),title(p3)],bulletNotes,bullets,bulletIds),/changed/);
for(const badLine of ['  - Slide 2: Set Jan to 9.','-  Slide 2: Set Jan to 9.','- * Slide 2: Set Jan to 9.','- - Slide 2: Set Jan to 9.','1. Slide 2: Set Jan to 9.','- [ ] Slide 2: Set Jan to 9.','– Slide 2: Set Jan to 9.','-\u00a0Slide 2: Set Jan to 9.','-\tSlide 2: Set Jan to 9.','- Slide 2: Set Jan to 9.\u200b','- Slide 2:','- Set Jan to 9.','- Slide 3: Set Jan to 9.','- Slide 2: Set title to "Mixed".','- Slide 2: Change Feb from 8 to 9.','- Slide 2: Set Jan to 7.\n• Slide 2: Set Jan to 9.','- Slide 2: Set Jan to 1e-324.'])assert.throws(()=>Meeting.propose([series(p1),series(p2)],'- Slide 1: Set Jan to 7.\n'+badLine),/Line|Every/,badLine);
assert.throws(()=>Meeting.propose([series(p1),series(p2)],'- Slide 1: Set Jan to 7.\n- Slide 2:\nSet Jan to 9.'),/Line/);
assert.throws(()=>Meeting.propose([series(p1),series(p2)],'- Slide 1: Set Jan to 7.'),/Every/);
// Quoted numeric calendar-year categories preserve explicit cross-slide scope.
const year=plan=>({...plan,series:plan.series.map(s=>({...s,categories:['2025','2026','2027']}))});
const yearTargets=[series(year(p1)),series(year(p2))],yearNotes='Slide 1: Change "2026" from 8 to 7.\nSlide 2: Change "2026" from 9 to 10.';
const yearProposal=Meeting.propose(yearTargets,yearNotes);assert.deepEqual(yearProposal.candidates.map(c=>[c.slideNumber,c.category,c.checked,c.before,c.after]),[[1,'2026',false,8,7],[2,'2026',false,9,10]]);
assert.deepEqual(Meeting.stageSelection(yearTargets,yearNotes,yearProposal,['line-1','line-2']).map(d=>d.change.edits),[[{rowIndex:1,expected:8,value:7}],[{rowIndex:1,expected:9,value:10}]]);
for(const bad of [yearNotes.replace('"2026"','2026'),yearNotes.replace('from 9','from 8'),yearNotes.replace('to 10','to 2027'),yearNotes+'\nSlide 2: Set "2026" to 9.'])assert.throws(()=>Meeting.propose(yearTargets,bad),/Entire batch held/,bad);
console.log('Explicit local multi-slide routing, exact prior values, unchecked all-selection approval, conflict/refusal and identity/package checks pass. No network, storage or writes.');
