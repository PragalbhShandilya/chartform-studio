'use strict';
const assert=require('node:assert/strict'),UI=require('../chart-advisor-ui.js');
const p={type:'bar',headers:['Month','Revenue'],rows:[['Jan',0],['Feb',20]],motion:'none',points:true,legend:false,xTitle:'Month',yTitle:'Revenue (USD)',source:'Synthetic data',sourceNote:'Values',link:''};
assert(UI.eligible(p));assert.deepEqual(UI.plan(p,'line').patch,{type:'line'});
assert.deepEqual(UI.plan(p,'horizontal').patch,{type:'horizontal',xTitle:'Revenue (USD)',yTitle:'Month'});
assert.deepEqual(UI.plan(p,'pie').patch,{type:'pie',xTitle:'',yTitle:'',legend:true});
assert.deepEqual(UI.plan({...p,type:'horizontal',xTitle:'Revenue',yTitle:'Month'},'line').patch,{type:'line',xTitle:'Month',yTitle:'Revenue'});
assert.deepEqual(UI.plan(p,'bar').patch,{});
assert.equal(UI.plan({...p,xTitle:'a'.repeat(49)},'horizontal'),null);
const q={...p,type:'pie',xTitle:'',yTitle:''};assert.deepEqual(UI.plan(q,'bar').patch,{type:'bar'});
assert.equal(UI.plan({...p,headers:['Month','Revenue','Orders']},'pie'),null);
for(const patch of [{comparisonAnnotation:{}},{comparisonFiltered:true},{queryAudit:{}},{motion:'fade'},{columnDepth:true},{comboSecondaryAxis:true},{referenceImage:'a'},{pointColors:{'0:0':'#ff0000'}},{chartFrame:{x:1}},{showYAxis:false},{dataLabelContent:'share'},{valueMin:0},{overlays:[{}]},{markers:[{}]},{readout:{enabled:true}},{categoryOrder:[1,0]},{webDataEdited:true},{type:'pie',headers:['Month','Revenue','Orders']}]){
 const bad={...p,...patch};assert(!UI.eligible(bad));assert.equal(UI.plan(bad,'line'),null)
}
assert.equal(UI.source(p,'chart:local',2).rows,p.rows);
console.log('PASS narrow chart advisor actual-owner appearance adapter, axis semantics and explicit circular legend/title changes; unsupported/custom scope held.');
