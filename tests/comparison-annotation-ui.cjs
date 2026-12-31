'use strict';
const assert=require('node:assert/strict'),UI=require('../comparison-annotation-ui.js'),core=require('../comparison-annotation.js');
const id='chart:one',basis={seriesHeader:'Revenue',measure:'Revenue',unit:'USD',scale:1000000,axisLabel:'USD millions'};
const p={type:'bar',motion:'none',points:true,headers:['Month','Revenue'],rows:[['Jan',100],['Mar',130]],source:'Synthetic local',yTitle:'USD millions',background:'#161820'};
const spec={from:{category:'Jan',seriesHeader:'Revenue'},to:{category:'Mar',seriesHeader:'Revenue'},mode:'absolute',basis,declarationsConfirmed:true};
const source=UI.source(p,basis,id),review=core.reviewCreation(source,spec);assert.equal(review.status,'review-required');const binding=core.confirmCreation(source,spec,review,{approved:true,current:()=>true}).binding;
const bound={...p,comparisonAnnotation:binding,comparisonChartId:id,comparisonAnnotationSource:p.source};
const available=UI.evaluation(bound);assert.equal(available.status,'available');assert.match(available.renderEvidence.plainTextLabel,/Δ \+30 USD × 1,000,000/);
const plot={left:100,right:780,top:176,bottom:433},marks=new Map([['0:0',{x:240,y:330}],['1:0',{x:600,y:260}]]);
const bracket=UI.bracket(available,marks,plot,'#fff');assert.match(bracket,/M240 330V156H600V260/);assert.match(bracket,/cx="240" cy="330"/);assert.match(bracket,/cx="600" cy="260"/);
const svg='<svg width="820" height="480" viewBox="0 0 820 480">'+bracket+'</svg>';
const footer=UI.footer(svg,bound,available);assert.match(footer,/height="524" viewBox="0 0 820 524"/);assert.match(footer,/data-comparison-footer="available"/);assert.match(footer,/Jan → Mar · Revenue/);assert.match(footer,/Declared Revenue \/ USD × 1,000,000/);
assert.match(UI.footer(svg,{...bound,transparentBackground:true},available),/width="820" height="44" fill="none"/);
for(const patch of [{motion:'fade'},{comparisonFiltered:true},{_comparisonDraft:true},{comparisonIdentityConflict:true},{type:'pie'},{valueMin:0},{valueMax:'50'},{yTitle:'EUR millions'},{source:'Other file'},{comparisonChartId:'chart:other'},{rows:[['Jan',100],['Mar',null]]},{headers:['Month','REVENUE']},{rows:[['Jan',100],['JAN',130]]},{categoryOrder:[0,1]},{overlays:[{}]},{queryAudit:{}},{showYAxis:false},{infographic:{}},{chartFrame:{x:1}}]){
 const bad={...bound,...patch};const result=UI.evaluation(bad);assert.equal(result.status,'unavailable',JSON.stringify(patch));assert.equal(UI.bracket(result,marks,plot,'#fff'),'');const held=UI.footer('<svg width="820" height="480" viewBox="0 0 820 480"></svg>',bad,result);assert.match(held,/data-comparison-footer="unavailable"/);assert.doesNotMatch(held,/\+30/);
}
for(const bad of [new Map(),new Map([['0:0',{x:240,y:100}],['1:0',{x:600,y:260}]]),new Map([['0:0',{x:240,y:330}],['1:0',{x:242,y:260}]])])assert.equal(UI.bracket(available,bad,plot,'#fff'),'');
assert.equal(UI.bracket(available,marks,{...plot,right:260},'#fff'),'');
assert.equal(UI.footer(svg,p,{status:'not-bound'}),svg);
console.log('PASS local comparison annotation adapter: exact geometry, 20 scope/identity/current-data holds, transparent footer and no stale numeric text');
