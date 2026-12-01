const assert=require('node:assert/strict');const {chartPointNudge:nudge}=require('../category-layout.js');
const p={type:'line',rows:[['North',20,10],['South',25,null]],pointColors:{'0:0':'#123456'},motionElements:{'bar:0:0':{effect:'rise'}},markers:[{index:0,note:'Keep'}]};
const moved=nudge(p,0,0,0,1);assert.deepEqual(moved.rows,[['North',21,10],['South',25,null]]);assert.equal(moved.pointColors,p.pointColors);assert.equal(moved.motionElements,p.motionElements);assert.equal(moved.markers,p.markers);assert.equal(p.rows[0][1],20);assert.equal(nudge(p,1,1,0,1),null);
assert.equal(nudge({...p,type:'pie'},0,0,0,-30).rows[0][1],0);
const finance={...p,type:'candlestick',rows:[['Monday',10,15,8,12]]};assert.deepEqual(nudge(finance,0,0,0,2).rows[0],['Monday',12,17,10,14]);assert.deepEqual(nudge({...finance,...nudge(finance,0,0,0,2)},0,0,0,-2).rows,finance.rows);
const bubble={...p,type:'bubble',rows:[['2',15,8]]};assert.deepEqual(nudge(bubble,0,0,1,2).rows,[['3',17,8]]);
assert.equal(nudge({...p,rows:[['Huge',Number.MAX_VALUE]]},0,0,0,Number.MAX_VALUE),null);assert.equal(nudge(p,0,0,NaN,0),null);
console.log('Keyboard value editing passed: identity, metadata, financial ranges, XY, composition bounds and overflow');
