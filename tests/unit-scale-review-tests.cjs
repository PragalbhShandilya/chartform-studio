'use strict';
const assert=require('node:assert/strict'),{verifyScale,deriveScaleCandidate}=require('../unit-scale-oracle.js'),{planScaleProvenance}=require('../unit-scale-provenance.js'),fixtures=require('./unit-scale-fixtures.json');
const before={headers:['Month','Revenue (USD millions)','Cost (USD millions)'],rows:[['Jan',1.25,0.5],['Feb',-2,1],['Mar',0,0],['Apr',null,2],['May',3.125,null]]};
const spec={seriesIndex:1,metric:'Revenue',sourceHeader:'Revenue (USD millions)',targetHeader:'Revenue (USD thousands)',sourceDimension:'USD',targetDimension:'USD',sourceScale:'millions',targetScale:'thousands',sourcePeriod:'FY26',targetPeriod:'FY26',declarationsConfirmed:true,missing:'preserve-null',signed:'preserve',arithmetic:'exact-canonical-decimal-no-rounding'};
const expected={headers:['Month','Revenue (USD thousands)','Cost (USD millions)'],rows:before.rows.map((r,i)=>[r[0],[1250,-2000,0,null,3125][i],r[2]])};
let count=0;function test(name,fn){try{fn();count++}catch(e){console.error('FAIL',name);throw e}}
function hold(x,r){assert.equal(x.status,'held');assert.equal(x.canApply,false);assert.equal(Object.hasOwn(x,'expected'),false);if(r)assert.equal(x.reason,r)}
const v=(b=before,p=expected,s=spec)=>verifyScale(b,p,s);
for(const f of fixtures)test(f.name,()=>{const s={...spec,sourceScale:f.source,targetScale:f.target,sourceHeader:'Revenue (USD '+f.source+')',targetHeader:'Revenue (USD '+f.target+')'},b={headers:['Month',s.sourceHeader],rows:f.values.map((x,i)=>['K'+i,x])},p=deriveScaleCandidate(b,s);if(f.held){hold(p);return}assert.equal(p.status,'verified');assert.deepEqual(p.evidence.map(e=>e.canonicalAfter),f.expected.map(x=>x===null?null:String(Number(x))))});
test('exact declared factor and source values',()=>{const p=v();assert.equal(p.status,'verified');assert.equal(p.factorPower10,3);assert.deepEqual(p.expected,expected);assert.deepEqual(p.counts,{observed:4,missing:1,zeros:1});assert.deepEqual(p.rowOrder,[0,1,2,3,4]);assert.equal(p.canApply,false);assert.equal(p.tableOnly,true);assert.equal(p.evidence[1].value,-2000);assert.equal(p.evidence[3].reason,'missing')});
test('inverse factor exact',()=>{const p=deriveScaleCandidate(expected,{...spec,sourceHeader:spec.targetHeader,targetHeader:spec.sourceHeader,sourceScale:'thousands',targetScale:'millions'});assert.equal(p.status,'verified');assert.deepEqual(p.expected,before)});
test('count dimension exact allowed',()=>{const s={...spec,metric:'Users',sourceHeader:'Users (count thousands)',targetHeader:'Users (count units)',sourceDimension:'count',targetDimension:'count',sourceScale:'thousands',targetScale:'units'};const p=deriveScaleCandidate({headers:['Month',s.sourceHeader],rows:[['Jan',2]]},s);assert.equal(p.evidence[0].value,2000)});
test('nonrepresentable high significant value held',()=>{const p=deriveScaleCandidate({headers:before.headers,rows:[['Jan',1.2345678901234567,0]]},spec);if(p.status==='verified'){assert.equal(p.evidence[0].canonicalAfter,'1234.5678901234567')}else hold(p,'scaled-value-not-exactly-representable')});
test('immutable input and frozen proof',()=>{const b=JSON.parse(JSON.stringify(before)),p=JSON.parse(JSON.stringify(expected)),s={...spec},old=JSON.stringify({b,p,s}),r=v(b,p,s);assert.equal(JSON.stringify({b,p,s}),old);b.rows[0][1]=99;p.rows[0][1]=99;s.metric='X';assert.equal(r.expected.rows[0][1],1250);assert.equal(r.evidence[0].before,1.25);assert.ok(Object.isFrozen(r)&&Object.isFrozen(r.expected.rows[0])&&Object.isFrozen(r.evidence[0]))});
const change=(row,col,value)=>({...expected,rows:expected.rows.map((r,i)=>i===row?r.map((x,j)=>j===col?value:x):r)});
for(const [name,p,r] of [
 ['inverse factor',change(0,1,.00125),'scaled-value-mismatch'],
 ['label only no scaling',change(0,1,1.25),'scaled-value-mismatch'],
 ['negative lost',change(1,1,2000),'scaled-value-mismatch'],
 ['null converted zero',change(3,1,0),'scaled-value-mismatch'],
 ['zero converted null',change(2,1,null),'scaled-value-mismatch'],
 ['other Cost changed',change(0,2,500),'unrelated-original-cell-or-order-changed'],
 ['other null Cost changed',change(4,2,0),'unrelated-original-cell-or-order-changed'],
 ['wrong output currency',{...expected,headers:['Month','Revenue (EUR thousands)','Cost (USD millions)']},'header-or-row-count-mismatch'],
 ['old display scale',{...expected,headers:before.headers},'header-or-row-count-mismatch'],
 ['reordered rows',{...expected,rows:[expected.rows[1],expected.rows[0],...expected.rows.slice(2)]},'unrelated-original-cell-or-order-changed'],
 ['dropped category',{...expected,rows:expected.rows.slice(1)},'header-or-row-count-mismatch'],
 ['renamed unrelated column',{...expected,headers:['Month',spec.targetHeader,'Other']},'header-or-row-count-mismatch']
])test(name,()=>hold(v(before,p),r));
for(const [name,s,r] of [
 ['wrong selected index',{seriesIndex:2},'invalid-exact-series-scope'],
 ['category index',{seriesIndex:0,sourceHeader:'Month'},'invalid-exact-series-scope'],
 ['cross-currency conversion',{targetDimension:'EUR'},'matched-dimension-period-declarations-required'],
 ['different period',{targetPeriod:'FY25'},'matched-dimension-period-declarations-required'],
 ['unchecked units',{declarationsConfirmed:false},'matched-dimension-period-declarations-required'],
 ['conversion injected',{factor:1000},'invalid-object'],
 ['same scale',{targetScale:'millions'},'distinct-allowed-decimal-scales-required'],
 ['unknown scale',{targetScale:'crores'},'distinct-allowed-decimal-scales-required'],
 ['wrong target label',{targetHeader:'Revenue (USD billions)'},'explicit-exact-unit-header-required'],
 ['wrong source metric',{metric:'Cost'},'explicit-exact-unit-header-required'],
 ['rounding policy forced',{arithmetic:'rounded'},'explicit-scale-policy-required'],
 ['missing converted zero policy',{missing:'zero'},'explicit-scale-policy-required'],
 ['signed absolute policy',{signed:'absolute'},'explicit-scale-policy-required'],
])test(name,()=>hold(v(before,expected,{...spec,...s}),r));
test('negative zero original held',()=>hold(v({...before,rows:[['Jan',-0,1]]}),'invalid-cell'));
test('numeric string held',()=>hold(v({...before,rows:[['Jan','1',1]]}),'invalid-cell'));
test('sparse row held',()=>hold(v({...before,rows:[['Jan',,1]]}),'invalid-dense-array'));
test('getter never invoked',()=>{let n=0,b={...before};Object.defineProperty(b,'rows',{enumerable:true,get(){n++;return []}});hold(v(b));assert.equal(n,0)});
test('spec getter never invoked',()=>{let n=0,s={...spec};Object.defineProperty(s,'seriesIndex',{enumerable:true,get(){n++;return 1}});hold(v(before,expected,s));assert.equal(n,0)});
test('duplicate normalized source header held',()=>hold(v({...before,headers:['Month',spec.sourceHeader,spec.sourceHeader.toLowerCase()]}),'ambiguous-header'));
const project={...before,type:'bar',source:'Original',sourceNote:'Original USD million source',sourceRetrievedAt:'2026',webDataEdited:false,sourceLinks:[{url:'https://example.invalid/a',title:'A'}],sourceRows:[['https://example.invalid/a'],[],[],[],[]],dataBases:[1,2,3,4,5],categoryColorSlots:[4,3,9,8,0],pointColors:{'0:0':'#fff'},seriesColors:{'1':'#000'},legendNames:{'series:0':'Original Revenue'},legendStyles:{'series:1':{color:'#aaa'}},hiddenLegends:[]};
test('all original source/provenance evidence retained',()=>{const p=planScaleProvenance(project,expected,spec);assert.equal(p.status,'verified');assert.equal(p.tableOnly,true);const m=p.preservedOriginalMetadata;for(const key of Object.keys(m))if(Object.hasOwn(project,key))assert.deepEqual(m[key],project[key]);assert.equal(p.evidence[0].before,1.25);assert.equal(p.evidence[0].value,1250);assert.deepEqual(p.evidence[0].originalRowSourceURLs,project.sourceRows[0]);assert.equal(p.canApply,false);assert.match(p.sourceRowCoverage,/no independent converted-cell/);assert.match(p.visualScope,/stale axis labels/)});
test('missing row evidence not fabricated',()=>{const p=planScaleProvenance({...project,sourceRows:[]},expected,spec);assert.equal(p.status,'verified');assert.match(p.sourceRowCoverage,/no original row-level/);assert.equal(Object.hasOwn(p.evidence[0],'originalRowSourceURLs'),false)});
for(const [name,patch] of [
 ['source mapping incomplete',{sourceRows:[[]]}],['unknown source URL',{sourceRows:[['https://unknown.invalid'],[],[],[],[]]}],['duplicate source link',{sourceLinks:[{url:'x'},{url:'x'}]}],['bases incomplete',{dataBases:[1]}],['slots incomplete',{categoryColorSlots:[1]}],['point series invalid',{pointColors:{'0:2':'#fff'}}],['query audit',{queryAudit:{groups:[]}}],['overlay',{overlays:[{text:'evidence'}]}],['marker',{markers:[{index:0,note:'evidence'}]}],['motion',{motionElements:{x:1}}],['custom order',{categoryOrder:[1,0,2,3,4]}],['other panel',{_panelColumns:[0]}],['partial table',{rowCount:6}],['infographic',{infographic:{}}],['reference image',{referenceImage:'x'}],['source note invalid',{sourceNote:{}}]
])test(name,()=>hold(planScaleProvenance({...project,...patch},expected,spec)));
console.log('PASS '+count+' exact scale and original source/provenance checks. No mutation or provider.');
