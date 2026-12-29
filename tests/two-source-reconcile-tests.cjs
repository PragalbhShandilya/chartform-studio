'use strict';
const assert=require('node:assert/strict'),{inspect,capture,review,requested}=require('../two-source-reconcile.js'),fixtures=require('./two-source-reconcile-fixtures.json');
const {left,right}=fixtures,spec={leftId:'alpha-0',rightId:'beta-0',leftKey:'Account',rightKey:'Account',leftMetric:'Revenue',rightMetric:'Revenue',leftKeyDefinition:'Account ID',rightKeyDefinition:'Account ID',leftMeasureDefinition:'Revenue',rightMeasureDefinition:'Revenue',leftUnit:'USD millions',rightUnit:'USD millions',leftPeriod:'FY26',rightPeriod:'FY26',confirmed:true,missing:'distinct',equality:'exact-canonical',order:'left-then-right-only'};
let count=0;function t(name,fn){try{fn();count++}catch(e){console.error('FAIL',name);throw e}}
function held(x,r){assert.equal(x.status,'held');assert.equal(x.canApply,false);assert.equal(x.canMerge,false);assert.ok(!Object.hasOwn(x,'rows'));if(r)assert.equal(x.reason,r)}
function changeTable(table,row,col,value){return {...table,rows:table.rows.map((r,i)=>i===row?r.map((x,j)=>j===col?value:x):r)}}
t('full explicit union witness exact counts',()=>{const r=inspect(left,right,spec);assert.equal(r.status,'verified-read-only');assert.deepEqual(r.rows.map(x=>({...x,difference:x.difference?.display??null})),fixtures.expectedRows);assert.deepEqual(r.counts,{match:2,conflict:1,'left-value-missing':1,'right-value-missing':1,'both-values-missing':1,'left-key-only':1,'right-key-only':1});assert.equal(r.canApply,false);assert.equal(r.canMerge,false);assert.equal(r.tableEvidence.left.rowCount,7);assert.equal(r.tableEvidence.right.metricIndex,1)});
t('both missing not match',()=>{let r=inspect(left,right,spec).rows.find(x=>x.key==='H');assert.equal(r.status,'both-values-missing');assert.equal(r.leftRow,6);assert.equal(r.rightRow,6);assert.equal(r.difference,null)});
t('unmatched key with missing existing cell distinct from absent key',()=>{const x=inspect(changeTable(left,5,1,null),right,spec).rows.find(x=>x.key==='G');assert.equal(x.status,'left-key-only');assert.equal(x.leftValue,null);assert.equal(x.leftRow,5);assert.equal(x.rightRow,null)});
t('zero vs missing distinct',()=>{let r=inspect(left,right,spec).rows.find(x=>x.key==='B');assert.equal(r.leftValue,null);assert.equal(r.rightValue,0);assert.equal(r.status,'left-value-missing')});
t('signed exact equality and signed delta',()=>{let r=inspect(left,changeTable(right,0,1,-7),spec).rows.find(x=>x.key==='D');assert.equal(r.status,'conflict');assert.equal(r.difference.numerator,'-2');assert.equal(r.difference.denominator,'1')});
t('exact decimal difference 0.1 to0.3',()=>{let r=inspect(changeTable(left,0,1,.1),changeTable(right,2,1,.3),spec).rows.find(x=>x.key==='A');assert.equal(r.difference.numerator,'1');assert.equal(r.difference.denominator,'5');assert.equal(r.difference.display,'0.2')});
t('exact difference beyond input bound but finite',()=>{let r=inspect(changeTable(left,0,1,-1e100),changeTable(right,2,1,1e100),spec).rows.find(x=>x.key==='A');assert.equal(r.difference.display,'2e+100');assert.equal(r.difference.displayApproximate,false)});
t('tiny difference remains honest',()=>{let r=inspect(changeTable(left,0,1,0),changeTable(right,2,1,5e-324),spec).rows.find(x=>x.key==='A');assert.equal(r.status,'conflict');assert.equal(r.difference.display,'5e-324')});
t('cross-label explicit mappings',()=>{const l={...left,columns:['Customer ID','Turnover']},r={...right,columns:['Acct','Sales']};const x=inspect(l,r,{...spec,leftKey:'Customer ID',rightKey:'Acct',leftMetric:'Turnover',rightMetric:'Sales'});assert.equal(x.status,'verified-read-only');assert.equal(x.rows[0].status,'conflict')});
t('no common keys explicit full coverage',()=>{const r={...right,rows:right.rows.map((v,i)=>['X'+i,v[1]])};const x=inspect(left,r,spec);assert.equal(x.rows.length,14);assert.equal(x.counts['left-key-only'],7);assert.equal(x.counts['right-key-only'],7)});
t('input immutable and evidence frozen independent',()=>{const a=JSON.parse(JSON.stringify(left)),b=JSON.parse(JSON.stringify(right)),s={...spec},before=JSON.stringify({a,b,s}),r=inspect(a,b,s);assert.equal(JSON.stringify({a,b,s}),before);a.rows[0][1]=999;b.rows[2][1]=999;s.leftUnit='EUR';assert.equal(r.rows[0].leftValue,10);assert.equal(r.rows[0].rightValue,11);assert.equal(r.comparisonSpec.leftUnit,'USD millions');assert.ok(Object.isFrozen(r)&&Object.isFrozen(r.rows)&&Object.isFrozen(r.rows[0].difference))});
for(const [name,a,b,s,reason] of [
 ['same table ID',left,{...right,id:'alpha-0'},spec,'two-distinct-explicit-table-identities-required'],
 ['ambiguous table names',left,{...right,name:'alpha.csv'},spec,'two-distinct-explicit-table-identities-required'],
 ['wrong explicit ID',left,right,{...spec,leftId:'other-0'},'two-distinct-explicit-table-identities-required'],
 ['left duplicate key',{...left,rows:[...left.rows,['A',11]],rowCount:8},right,spec,'left-duplicate-exact-key'],
 ['right duplicate key',left,{...right,rows:[...right.rows,['A',11]],rowCount:8},spec,'right-duplicate-exact-key'],
 ['duplicate identical same value',left,{...right,rows:[...right.rows,['A',11]],rowCount:8},spec,'right-duplicate-exact-key'],
 ['left alias same table',{...left,rows:[...left.rows,['a',10]],rowCount:8},right,spec,'left-ambiguous-key-alias'],
 ['right alias cross table',left,changeTable(right,2,0,'a'),spec,'cross-table-key-alias-ambiguous'],
 ['NFKC alias cross table',left,changeTable(right,2,0,'Ａ'),spec,'cross-table-key-alias-ambiguous'],
 ['trailing space key',changeTable(left,0,0,'A '),right,spec,'left-invalid-text-key'],
 ['blank key',changeTable(left,0,0,''),right,spec,'left-invalid-text-key'],
 ['numeric key',changeTable(left,0,0,1),right,spec,'left-invalid-text-key'],
 ['missing key',changeTable(left,0,0,null),right,spec,'left-invalid-text-key'],
 ['numeric string selected',left,changeTable(right,2,1,'11'),spec,'right-metric-not-typed-number-or-null'],
 ['boolean selected',left,changeTable(right,2,1,true),spec,'right-metric-not-typed-number-or-null'],
 ['blank selected',left,changeTable(right,2,1,''),spec,'right-metric-not-typed-number-or-null'],
 ['negative zero selected',changeTable(left,0,1,-0),right,spec,'invalid-table-cell'],
 ['nonfinite selected',changeTable(left,0,1,Infinity),right,spec,'invalid-table-cell'],
 ['source partial',{...left,complete:false},right,spec,'complete-selected-table-required'],
 ['source count wrong',{...left,rowCount:8},right,spec,'incomplete-table-rows'],
 ['source incomplete scope',{...left,rows:[]},right,spec,'invalid-dense-array'],
 ['ambiguous column alias',{...left,columns:['Account','account']},right,spec,'ambiguous-column-labels'],
 ['wrong metric case',left,right,{...spec,leftMetric:'revenue'},'left-exact-column-missing'],
 ['same key and metric',left,right,{...spec,leftMetric:'Account'},'left-exact-column-missing'],
 ['key meaning mismatch',left,right,{...spec,rightKeyDefinition:'Region'},'matching-confirmed-key-measure-unit-period-required'],
 ['measure meaning mismatch',left,right,{...spec,rightMeasureDefinition:'Cost'},'matching-confirmed-key-measure-unit-period-required'],
 ['currency mismatch',left,right,{...spec,rightUnit:'EUR millions'},'matching-confirmed-key-measure-unit-period-required'],
 ['scale mismatch',left,right,{...spec,rightUnit:'USD thousands'},'matching-confirmed-key-measure-unit-period-required'],
 ['period mismatch',left,right,{...spec,rightPeriod:'FY25'},'matching-confirmed-key-measure-unit-period-required'],
 ['not confirmed',left,right,{...spec,confirmed:false},'matching-confirmed-key-measure-unit-period-required'],
 ['missing declaration',left,right,{...spec,leftUnit:''},'invalid-explicit-declarations'],
 ['implicit tolerance',left,right,{...spec,tolerance:1},'invalid-object'],
 ['wrong missing policy',left,right,{...spec,missing:'zero'},'explicit-comparison-policy-required'],
 ['wrong merge policy',left,right,{...spec,order:'sort-and-merge'},'explicit-comparison-policy-required'],
])t(name,()=>held(inspect(a,b,s),reason));
t('table getter never invoked',()=>{let n=0,l={...left};Object.defineProperty(l,'rows',{enumerable:true,get(){n++;return []}});held(inspect(l,right,spec));assert.equal(n,0)});
t('sparse table row rejected',()=>held(inspect({...left,rows:[['A',,],...left.rows.slice(1)]},right,spec),'invalid-dense-array'));
t('fresh receipt exact',()=>{const r=capture(left,right,spec);assert.equal(review(left,right,spec,r).status,'verified-read-only');assert.equal(r.canApply,false)});
t('same-length changed source values stale receipt',()=>{const r=capture(left,right,spec);held(review(left,changeTable(right,2,1,12),spec,r),'stale-table-or-declaration-snapshot')});
t('same-length changed source labels stale receipt',()=>{const r=capture(left,right,spec);held(review({...left,name:'Gamma.csv'},right,spec,r),'stale-table-or-declaration-snapshot')});
t('source reorder stale receipt',()=>{const r=capture(left,right,spec),a={...left,rows:[left.rows[1],left.rows[0],...left.rows.slice(2)]};held(review(a,right,spec,r),'stale-table-or-declaration-snapshot')});
t('changed declaration stale receipt',()=>{const r=capture(left,right,spec),s={...spec,leftPeriod:'FY27',rightPeriod:'FY27'};held(review(left,right,s,r),'stale-table-or-declaration-snapshot')});
t('injected receipt merge flag refused',()=>{const r=capture(left,right,spec);held(review(left,right,spec,{...r,canApply:true}),'stale-table-or-declaration-snapshot')});
// Independent corrected local-model edge fixtures; do not coerce worker
// strings or inferred source metadata. Literal text keys 001 and 1 are distinct.
t('literal leading-zero keys are distinct, not numeric aliases',()=>{const l={...left,rows:[['001',100]],rowCount:1},r={...right,rows:[['1',100]],rowCount:1},x=inspect(l,r,spec);assert.deepEqual(x.rows.map(e=>[e.key,e.status]),[['001','left-key-only'],['1','right-key-only']]);});
t('numeric-looking key typed number held, not coerced',()=>{const l={...left,rows:[['001',100]],rowCount:1},r={...right,rows:[[1,100]],rowCount:1};held(inspect(l,r,spec),'right-invalid-text-key')});
t('worker CSV lexical numeric string held',()=>{const l={...left,rows:[['001','100.00']],rowCount:1},r={...right,rows:[['001',100]],rowCount:1};held(inspect(l,r,spec),'left-metric-not-typed-number-or-null')});
t('worker blank empty string held not zero or null',()=>{const l={...left,rows:[['A','']],rowCount:1},r={...right,rows:[['A',0]],rowCount:1};held(inspect(l,r,spec),'left-metric-not-typed-number-or-null')});
t('formula error/unavailable text held not missing',()=>{const l={...left,rows:[['A','#VALUE!']],rowCount:1},r={...right,rows:[['A',null]],rowCount:1};held(inspect(l,r,spec),'left-metric-not-typed-number-or-null')});
t('date-normalized text held not numeric serial conflict',()=>{const l={...left,rows:[['A',45321]],rowCount:1},r={...right,rows:[['A','2023-10-01']],rowCount:1};held(inspect(l,r,spec),'right-metric-not-typed-number-or-null')});
t('right-only key null still exists',()=>{const l={...left,rows:[['A',0]],rowCount:1},r={...right,rows:[['B',null]],rowCount:1},x=inspect(l,r,spec);assert.equal(x.rows[1].status,'right-key-only');assert.equal(x.rows[1].rightRow,0);assert.equal(x.rows[1].rightValue,null);assert.equal(x.rows[1].leftRow,null)});
t('literal typed 0 numeric data and leading-zero key match',()=>{const l={...left,rows:[['001',0]],rowCount:1},r={...right,rows:[['001',0]],rowCount:1};assert.equal(inspect(l,r,spec).rows[0].status,'match')});
t('equal numerics but unequal declared period held not conflict',()=>{const l={...left,rows:[['A',100]],rowCount:1},r={...right,rows:[['A',100]],rowCount:1};held(inspect(l,r,{...spec,rightPeriod:'FY27'}),'matching-confirmed-key-measure-unit-period-required')});
for(const prompt of ['Reconcile two local files','Reconcile Actual vs Plan by account','Compare both uploaded workbooks for discrepancies','Find mismatches in CSV sources'])t('local reconciliation route '+prompt,()=>assert.equal(requested(prompt),true));
for(const prompt of ['Calculate Profit / Revenue as percent per row','Sort Revenue descending','Convert Revenue to USD thousands','Compare sales between January and February','Calculate sum of Revenue','Explain what reconciliation means','Show me two charts'])t('unrelated route '+prompt,()=>assert.equal(requested(prompt),false));
console.log('PASS '+count+' exact explicit two-source reconciliation and stale receipt assertions. No merge/apply/provider.');
