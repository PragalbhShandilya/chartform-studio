'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const isolate=(start,end)=>app.slice(app.indexOf(start),app.indexOf(end,app.indexOf(start)));
const command=isolate('function monthlyLabelCommand(','// Exact annotation of two existing month marks');
const months='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov'.split(' ');
const values=[100,110,110,99,100,105,145,140,142,150,120];
const original={type:'bar',headers:['Month','Revenue'],rows:months.map((m,i)=>[m+' 2026',values[i]]),
 overlays:[{id:'overlay-kept',type:'text',text:'Independent note',x:2,y:12,fontSize:13}]};
let writes=0,attached=0,refuse=false,missing=-1,draft=false;
const context=vm.createContext({
 state:structuredClone(original),
 requireAppliedChartDrafts(){if(draft)throw Error('Unapplied draft');},
 document:{createElement:()=>({setAttribute(){},style:{},querySelector(){return {};},remove(){attached--;}}),
  body:{append(){attached++;}}},
 svg:()=>'<svg/>',
 identifyOverlays:overlays=>overlays.slice(),
 overlayAnchorBounds(_root,project,{rowIndex}){
  const x=75+rowIndex*63,y=420-project.rows[rowIndex][1]*2;
  if(rowIndex===missing)return null;
  return {left:x-15,right:x+15,top:y,bottom:420,tip:{x,y,side:'top'},
   obstacles:[{left:x-15,right:x+15,top:y,bottom:420}]};
 },
 overlayUnitY:()=>5,chartHeight:()=>500,canonicalOverlayType:t=>t,centeredShape:()=>false,
 overlayTextMetrics:{measureText:text=>({width:text.length*8})},chartFonts:{system:'system-ui'},
 update(patch){if(refuse)return false;writes++;assert.deepEqual(Object.keys(patch),['overlays']);
  context.state={...context.state,...patch};}
});
vm.runInContext(isolate('function overlayTextWidth(','function applyAIOverlayEdits(')+command+
 isolate('function monthlyAnnotationLabel(','// Preflight real chart mark geometry'),context);
const amount='add values of changes between the months for all changes';
const percent='make it % change - green for positive, red for negative';
const run=prompt=>context.monthlyLabelCommand(prompt,context.state);
const checked=(message,fn)=>{const prior=writes,before=JSON.stringify(context.state);assert.throws(fn,message);
 assert.equal(writes,prior);assert.equal(JSON.stringify(context.state),before);assert.equal(attached,0);};
const overlays=()=>Array.from(context.state.overlays);
assert.equal(run('Add the October arrow'),null);
checked(/Add the monthly/,()=>run(percent));
assert.match(run(amount),/10 month-over-month/);
assert.deepEqual(overlays().slice(1).map(o=>o.text),['+10','0','-11','+1','+5','+40','-5','+2','+8','-30']);
assert.deepEqual(context.state.rows,original.rows);
assert.deepEqual(overlays()[0],original.overlays[0]);
assert.match(run(percent),/10 month-over-month/);
const labels=overlays().slice(1),boxes=labels.map(o=>context.overlayPlacementBox(o,context.state));
assert.deepEqual(labels.map(o=>o.text),['+10%','0%','-10%','+1.01%','+5%','+38.10%','-3.45%','+1.43%','+5.63%','-20%'].map(t=>t.replace(/^(\D+\d+)%$/,'$1.00%')));
assert.deepEqual(labels.slice(0,3).map(o=>o.color),['#13885d','#64748b','#e34b50']);
assert.ok(boxes.every((a,i)=>boxes.slice(0,i).every(b=>a.right+4<=b.left||b.right+4<=a.left||a.bottom+4<=b.top||b.bottom+4<=a.top)));
assert.deepEqual(labels.map(o=>o.anchorCategory),months.slice(1).map(m=>m+' 2026'));
context.structuredClone=structuredClone;
const plan=q=>context.monthlyLabeledPlan(q,context.monthlyAnnotationIntent(q),context.state);
assert.equal(plan('add a dotted box around the highest % change').end,6);
assert.equal(plan('add an arrow showing the drop from October to November').start,9);
assert.deepEqual(context.state.rows,original.rows);
assert.equal(attached,0);

for(const [alter,message,prompt] of [
 [p=>p.rows[1][0]='Mar 2026',/consecutive/,amount],
 [p=>p.rows[1][0]='Feb',/year format/,amount],
 [p=>p.rows.reverse(),/chronological/,amount],
 [p=>p.rows[1][1]=null,/numeric value/,amount],
 [p=>p.rows[1][1]='110',/numeric value/,amount],
 [p=>p.rows[0][1]=0,/above zero/,percent],
 [p=>p.rows[0][1]=-5,/above zero/,percent],
 [p=>p.rows[1][1]=2e6,/too large/,amount],
 [p=>p.rowCount=12,/complete/,amount],
 [p=>p.locked=true,/unlocked/,amount],
 [p=>p.headers.push('Costs'),/one numeric series/,amount]
]){
 context.state=structuredClone(original);alter(context.state);checked(message,()=>run(prompt));
}
context.state=structuredClone(original);run(amount);
context.state.overlays[1].text='+99';checked(/don’t match/,()=>run(percent));
context.state=structuredClone(original);
draft=true;checked(/Unapplied draft/,()=>run(amount));draft=false;
missing=9;checked(/Show each month/,()=>run(amount));missing=-1;
refuse=true;checked(/locked/,()=>run(amount));refuse=false;
assert.throws(()=>context.monthlyLabelCommand(amount,original),/complete unlocked/);
context.state={...structuredClone(original),type:'line'};
assert.match(run(amount),/Added 10/);
assert.match(run(percent),/Added 10/);
console.log('PASS monthly labels and percentage follow-up, source untouched, anchored nonoverlapping labels, July and October targets, fail-closed edits');

// Follow the same UI command sequence using independent synthetic sales.
context.state={...structuredClone(original),title:'Monthly sales',type:'line'};
context.chartTickSize=()=>13;
context.update=patch=>{context.state={...context.state,...patch}};
vm.runInContext(isolate('function monthlyChartFollowUp(','function monthlyLabelCommand('),context);
const ask=(prompt,history=[])=>context.monthlyChartFollowUp(prompt,context.state,history);
ask('mkae it a bar chart');
assert.equal(context.state.type,'bar');
ask('lable june as well');
assert.equal(context.state.axisMonthLabel,'Jun 2026');
const june={type:'text',text:'105',anchorSeries:'Revenue',anchorCategory:'Jun 2026',id:'overlay-june'};
context.state.overlays.push(june);
const correct='not the value i meant the June label is not visible in the axis - add that';
ask(correct);
assert.ok(overlays().includes(june));
ask(correct,[{role:'assistant',message:'I added an editable label next to Jun 2026.'}]);
assert.ok(!overlays().includes(june));
ask('June 2026 is still not visible');
assert.ok(context.state.axisMonthUnderline);
ask('highlight the highest sales month to red');
assert.equal(context.state.pointColors['9:0'],'#dc3545');
run(amount);run(percent);
const verified=plan('add a dotted box around the highest % change');
assert.equal(verified.displayLabel,'+38.10%');
context.state.overlays.push({type:'rectangle',lineStyle:'dotted',anchorCategory:'Jul 2026',anchorSeries:'Revenue'});
assert.equal(plan('include 38.10 in the dotted box').end,6);
assert.throws(()=>plan('include 38.11 in the dotted box'));
assert.deepEqual(context.state.rows,original.rows);
console.log('PASS axis correction, peak, rounded reference and wrong value refusal');
