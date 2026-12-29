'use strict';
const assert=require('node:assert/strict'),{calculateExact:k}=require('../aggregate-arithmetic.js'),{aggregateCurrent:a}=require('../aggregate-current.js'),fixtures=require('./current-aggregate-fixtures.json');
let count=0;function test(name,fn){try{fn();count++}catch(e){console.error('FAIL',name);throw e}}
function hold(x,reason){assert.equal(x.status,'held');assert.equal(x.canApply,false);if(reason)assert.equal(x.reason,reason)}
for(const f of fixtures)test(f.name,()=>{
 const result=a({type:'bar',headers:f.headers,rows:f.rows},{metric:f.metric,operation:f.operation,scope:f.scope,unit:null,...(f.scope==='category'?{category:f.category}:{})});
 if(f.held){hold(result);return}
 const r=result.results, [n,d='1']=f.expected.split('/');
 assert.equal(r.numerator,n);assert.equal(r.denominator,d);assert.equal(r.observed,f.observed);assert.equal(r.missing,f.missing);assert.equal(r.zeros,f.zeros);assert.equal(result.canApply,false);
});
const raw=[['North',10,2],['West',null,3],['North',0,0],['South',20,null],['Zero',0,1]],c={type:'line',headers:['Region','Revenue','Cost'],rows:raw,sourceLinks:[{url:'https://x.invalid/source',title:'Synthetic'}],sourceRows:[['https://x.invalid/source'],[],[],['https://x.invalid/source'],[]]},s={metric:'Revenue',operation:'mean',scope:'all',unit:null};
test('known source associations partial only',()=>{const r=a(c,s);assert.equal(r.linkedRows,2);assert.equal(r.unlinkedRows,3);assert.equal(r.evidence[1].value,null);assert.deepEqual(r.evidence.map(x=>x.originalRow),[0,1,2,3,4]);assert.deepEqual(r.evidence[2].sourceURLs,[]);assert.match(r.sourceRowCoverage,/linked rows only/);assert.equal(r.results.display,'7.5')});
test('no source rows no inferred citation',()=>{const r=a({...c,sourceRows:[]},s);assert.match(r.sourceRowCoverage,/no row-level source claim/);assert.ok(!Object.hasOwn(r.evidence[0],'sourceURLs'));});
test('explicit empty source rows',()=>{const r=a({...c,sourceRows:[[],[],[],[],[]]},s);assert.match(r.sourceRowCoverage,/no-source-links/);assert.equal(r.linkedRows,0)});
test('exact category repeated contributions',()=>{const r=a(c,{...s,scope:'category',category:'North'});assert.deepEqual(r.evidence.map(x=>x.originalRow),[0,2]);assert.equal(r.results.display,'5')});
test('caller unit no inference',()=>{const r=a(c,{...s,unit:'USD millions'});assert.equal(r.unit,'USD millions');assert.match(r.unitBasis,/caller-declared/);assert.match(r.interpretation,/Unweighted/)});
test('sum rate warning',()=>assert.match(a(c,{...s,operation:'sum',unit:'%'}).interpretation,/no additivity or aggregate-rate claim/));
test('immutable inputs and frozen evidence',()=>{const p=JSON.parse(JSON.stringify(c)),r=a(p,s),before=JSON.stringify(p);assert.equal(JSON.stringify(p),before);p.rows[0][1]=99;p.sourceRows[0].pop();assert.equal(r.evidence[0].value,10);assert.equal(r.evidence[0].sourceURLs.length,1);assert.ok(Object.isFrozen(r)&&Object.isFrozen(r.evidence)&&Object.isFrozen(r.evidence[0].sourceURLs));});
for(const [name,patch,reason] of [
 ['partial count',{rowCount:6},'complete-ordinary-current-chart-required'],
 ['invalid category long',{rows:[['a'.repeat(121),1,2]]},'invalid-exact-chart-table'],
 ['truncated projection',{complete:false},'complete-ordinary-current-chart-required'],
 ['panel',{_panelRowOrder:[0,1]},'complete-ordinary-current-chart-required'],
 ['infographic',{infographic:{}},'complete-ordinary-current-chart-required'],
 ['not ordinary type',{type:'ohlc'},'complete-ordinary-current-chart-required'],
 ['source link malformed',{sourceLinks:[{title:'x'}]},'source-evidence-incomplete'],
 ['source link duplicate',{sourceLinks:[{url:'x'},{url:'x'}]},'source-evidence-incomplete'],
 ['incomplete row provenance',{sourceRows:[[]]},'source-evidence-incomplete'],
 ['unknown row link',{sourceRows:[['https://bad.invalid'],[],[],[],[]]},'source-evidence-unverified'],
 ['duplicate header exact',{headers:['Region','Revenue','Revenue']},'invalid-exact-chart-table'],
 ['duplicate header alias',{headers:['Region','Revenue','revenue']},'invalid-exact-chart-table'],
 ['invisible header',{headers:['Region','Revenue\u200b','Cost']},'invalid-exact-chart-table'],
 ['non-finite unrelated cell',{rows:[['K',1,Infinity]]},'invalid-data'],
 ['blank-like unrelated cell',{rows:[['K',1,'']]},'invalid-exact-chart-table'],
 ['ragged unrelated cell',{rows:[['K',1]]},'invalid-exact-chart-table'],
 ['raw negative zero',{rows:[['K',-0,1]]},'invalid-data'],
 ['abs number too large',{rows:[['K',1e101,1]]},'invalid-exact-chart-table'],
])test(name,()=>hold(a({...c,...patch},s),reason));
test('category case alias held',()=>hold(a({...c,rows:[['North',10,2],['north',0,1]],sourceRows:[]},{...s,scope:'category',category:'North'}),'category-label-ambiguous'));
test('metric case alias held',()=>hold(a(c,{...s,metric:'revenue'}),'choose-exact-unique-numeric-column'));
test('category numeric-column denied',()=>hold(a(c,{...s,metric:'Region'}),'choose-exact-unique-numeric-column'));
test('cross-series denied',()=>hold(a(c,{...s,metric:'Revenue and Cost'}),'choose-exact-unique-numeric-column'));
test('multiple metric keys denied',()=>hold(a(c,{...s,metric:['Revenue','Cost']}),'invalid-aggregate-declaration'));
test('weighted average denied',()=>hold(a(c,{...s,operation:'weighted mean'}),'invalid-aggregate-declaration'));
test('unsupported extra declaration denied',()=>hold(a(c,{...s,weights:'Cost'}),'invalid-aggregate-declaration'));
test('unknown group held',()=>hold(a(c,{...s,scope:'category',category:'East'}),'category-not-found'));
test('unicode category alias held',()=>hold(a({...c,rows:[['North',1,2],['Ｎorth',2,3]],sourceRows:[]},{...s,scope:'category',category:'North'}),'category-label-ambiguous'));
test('invalid source field accessor never invoked',()=>{let n=0,p={...c};Object.defineProperty(p,'sourceRows',{enumerable:true,get(){n++;return []}});hold(a(p,s));assert.equal(n,0)});
test('kernel dense accessor never invoked',()=>{let n=0,p=[1];Object.defineProperty(p,'0',{enumerable:true,get(){n++;return 3}});hold(k(p,'sum'),'invalid-cohort');assert.equal(n,0)});
test('kernel empty held',()=>hold(k([],'sum'),'invalid-cohort'));
test('kernel sparse held',()=>hold(k([1,,2],'sum'),'invalid-cohort'));
test('kernel undefined not missing',()=>hold(k([1,undefined],'sum'),'invalid-numeric-cell'));
test('kernel null all held',()=>hold(k([null,null],'sum'),'all-selected-values-missing'));
test('kernel negative zero held',()=>hold(k([-0],'sum'),'invalid-numeric-cell'));
test('kernel NaN held',()=>hold(k([NaN],'sum'),'invalid-numeric-cell'));
test('kernel excessive cohort held',()=>hold(k(Array(501).fill(1),'sum'),'invalid-cohort'));
test('kernel sum 500 cap exact',()=>{const r=k(Array(500).fill(1e100),'sum');assert.equal(r.numerator,'5'+'0'.repeat(102));assert.equal(r.display,'5e+102');assert.equal(r.displayApproximate,false);assert.equal(r.numericApproximationExact,true)});
test('kernel sum tiny no underflow',()=>{const r=k([5e-324],'sum');assert.equal(r.display,'5e-324');assert.equal(r.numericApproximation,5e-324);assert.equal(r.numericApproximationExact,true)});
test('kernel tiny mean underflow numeric held',()=>{const r=k([5e-324,0,0],'mean');assert.match(r.display,/^1\.66666666667e-324$/);assert.equal(r.numericApproximation,null);assert.equal(r.displayApproximate,true);assert.notEqual(r.numerator,'0')});
test('kernel tiny negative mean',()=>{const r=k([-5e-324,0,0],'mean');assert.equal(r.display,'-1.66666666667e-324');assert.equal(r.numericApproximation,null)});
test('kernel exact 0.1 canonical',()=>{const r=k([0.1,0.2],'sum');assert.equal(r.numerator,'3');assert.equal(r.denominator,'10');assert.equal(r.display,'0.3');assert.equal(r.numericApproximationExact,true)});
test('kernel repeating mean display',()=>{const r=k([1,0,0],'mean');assert.equal(r.display,'0.333333333333');assert.equal(r.displayApproximate,true);assert.equal(r.numericApproximationExact,false)});
test('kernel rounded magnitude carry',()=>{const r=k([9.99999999999999],'sum');assert.equal(r.display,'10');assert.equal(r.displayApproximate,true)});
test('kernel exact negative decimal',()=>{const r=k([-0.1,-0.2],'sum');assert.equal(r.display,'-0.3');assert.equal(r.numerator,'-3')});
test('kernel pure zero',()=>{const r=k([0,null,0],'mean');assert.equal(r.display,'0');assert.equal(r.observed,2);assert.equal(r.missing,1);assert.equal(r.zeros,2)});
test('kernel no caller mutation',()=>{const p=[1,null,0],r=k(p,'mean');assert.deepEqual(p,[1,null,0]);assert.ok(Object.isFrozen(r));});
console.log('PASS '+count+' exact aggregate kernel/scope assertions. No chart write, network, API or provider.');
