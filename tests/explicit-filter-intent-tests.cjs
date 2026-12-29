'use strict';
const assert=require('node:assert/strict'),F=require('../explicit-filter.js'),helpers=require('../category-layout.js');
const src=require('node:fs').readFileSync(require.resolve('../category-layout.js'),'utf8');helpers.chartRemapRows=new Function(src.slice(src.indexOf('function chartRemapRows('),src.indexOf('// Move a category as one unit'))+';return chartRemapRows')();
const h=['Month','Revenue','Cost'],rows=[['Zero',0,91],['Tie',5,72],['Missing',null,43],['Tie',5,66],['Negative',-3,10]];
const sourceLinks=[{url:'https://example.invalid/a'}];
const p={type:'bar',headers:h,rows,sourceLinks,sourceRows:rows.map(()=>[sourceLinks[0].url]),dataBases:[1,2,3,4,5],categoryColorSlots:[10,11,12,13,14],pointColors:{'0:0':'blue','1:0':'green'},markers:[{index:3,note:'retained'}],comparisonFrom:0,comparisonTo:3};
let n=0;for(const [s,o] of [['>','gt'],['>=','gte'],['<','lt'],['<=','lte'],['=','eq'],['==','eq'],['!=','neq']]){const v=F.intent('Filter Revenue '+s+' 0',h);assert.equal(v.kind,'filter');assert.equal(v.spec.operator,o);n++}
for(const t of ['Filter revenue > 0','Filter Month > 0','Filter Revenue','Filter Revenue > 0 and Cost < 10','Do not filter Revenue > 0','Filter Revenue > 0 then sort Cost descending','Filter Revenue > NaN','Filter Revenue > -0','Filter Revenue > 1e3','Filter Revenue > 1234567890123456','Show only rows with Revenue > 0','Keep only Revenue > 0','How to filter Revenue > 0?','Filter "Revenue" > 0 and hide legend']){assert.equal(F.intent(t,h).kind,'held',t);n++}
for(const t of ['Sort Revenue ascending','What is the growth from January to February?','Change chart colour to blue']){assert.equal(F.intent(t,h).kind,'other');n++}
assert.equal(F.intent('Filter Revenue > 0',['Month','Revenue','Revenue']).kind,'held');n++;
const plan=(q,txt='Filter Revenue >= 0')=>F.plan(q,F.intent(txt,q.headers),helpers);const v=plan(p);
assert.deepEqual(v.proof.rowOrder,[0,1,3]);assert.deepEqual(v.patch.rows,[rows[0],rows[1],rows[3]]);assert.deepEqual(v.patch.categoryColorSlots,[10,11,13]);assert.deepEqual(v.patch.sourceRows,[p.sourceRows[0],p.sourceRows[1],p.sourceRows[3]]);assert.deepEqual(v.patch.dataBases,[1,2,4]);assert.deepEqual(v.patch.markers,[{index:2,note:'retained'}]);assert.equal(v.patch.comparisonTo,2);assert.deepEqual(v.patch.pointColors,p.pointColors);assert.deepEqual(p.rows,rows);n++;
for(const extra of [{sourceRows:[[]]},{pointColors:{'2:0':'blue'}},{markers:[{index:4,note:'dropped'}]},{markers:[{index:0,note:'positioned',labelX:10}]},{comparisonFrom:4},{overlays:[{id:'x'}]},{queryAudit:{}},{manualInk:{'0:0':'blue'}},{categoryOrder:[1,0,2,3,4]},{legendPositions:{'series:0':{x:2}}},{detachedLegends:{'1:0':{a:1}}},{legendNames:{'category:4':'Dropped'}},{type:'pie'}]){assert.throws(()=>plan({...p,...extra}),undefined,JSON.stringify(extra));n++}
assert.throws(()=>plan(p,'Filter Revenue > 99'),/no matching rows/);n++;
const noChange=plan({...p,rows:[['Zero',0,91],['Tie',5,72]],sourceRows:[],dataBases:[],categoryColorSlots:[],markers:[],comparisonTo:null},'Filter Revenue >= 0');assert.equal(noChange.patch,null);n++;
console.log(n+' explicit filter intent, subset and refusal tests PASS');
