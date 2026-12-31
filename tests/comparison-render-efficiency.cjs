'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const core=require('../comparison-annotation.js'),UI=require('../comparison-annotation-ui.js'),InfographicStudio=require('../infographics.js');
// Reuse the existing actual SVG renderer VM harness rather than a simulated
// chart. Production annotation dependencies are loaded in the same context.
const harnessSrc=fs.readFileSync(path.join(__dirname,'static-render-performance.cjs'),'utf8');
const setup=harnessSrc.slice(0,harnessSrc.indexOf('const base=harness(old)')).replace("read('statistics.js'),read('category-layout.js'),read('motion-build.js'),","read('statistics.js'),read('category-layout.js'),read('motion-build.js'),read('aggregate-arithmetic.js'),read('comparison-annotation.js'),read('comparison-annotation-ui.js'),");
const {harness,current}=new Function('require','__dirname',setup+'\nreturn {harness,current};')(require,__dirname);
const fast=harness(current);
const baselinePath=process.env.CHARTFORM_RENDER_BASELINE_APP;
const base=baselinePath?harness(fs.readFileSync(baselinePath,'utf8')):null;
const inside=(h,p)=>vm.runInContext('JSON.parse('+JSON.stringify(JSON.stringify(p))+')',h.context);
const plain=p=>JSON.parse(JSON.stringify(p));
const original=fast.context.ChartformComparisonAnnotationUI;
let evaluations=0,markCounts=[],lastResult=null,bracketResults=[],footerResults=[];
fast.context.ChartformComparisonAnnotationUI=Object.freeze({...original,
 evaluation(p){evaluations++;const r=original.evaluation(p);lastResult=r;return r},
 bracket(result,marks,...rest){markCounts.push(marks.size);bracketResults.push(result);return original.bracket(result,marks,...rest)},
 footer(markup,p,result){footerResults.push(result);return original.footer(markup,p,result)}
});
function reset(){evaluations=0;markCounts=[];lastResult=null;bracketResults=[];footerResults=[]}
function render(p,{bound=false,available=false,geometry=available,editable=false,compare=true}={}){
 reset();const local=inside(fast,p);let callback=null;
 const out=fast.context.svg(-1,local,false,null,editable,null,result=>{callback=result});
 if(bound){
  assert.equal(evaluations,1,p.title);
  assert.equal(footerResults.length,1);assert.equal(footerResults[0],lastResult);assert.equal(callback,lastResult);assert(Object.isFrozen(callback));
  if(geometry){assert.deepEqual(markCounts,[2],p.title);assert.equal(bracketResults[0],lastResult)}else assert.equal(markCounts.length,0,p.title);
  assert.equal(out.includes('data-bound-comparison="available"'),available,p.title);
  assert.match(out,new RegExp('data-comparison-footer="'+(available?'available':'unavailable')+'"'));
 }else{assert.equal(evaluations,0,p.title);assert.equal(markCounts.length,0);assert.equal(footerResults.length,0);assert.equal(callback,null);}
 if(base&&compare)assert.equal(out,base.render(inside(base,p),false,null,editable),p.title+' baseline byte parity');
 return out
}
const initial=plain(fast.initial);
const ordinary={...initial,title:'Synthetic exact comparison',type:'bar',motion:'none',source:'Synthetic local',yTitle:'USD millions',legend:true,points:true,headers:['Month','Revenue','Orders'],rows:[['Jan',100,4],['Feb',0,0],['Mar',130,8]]};
function bind(p,mode='absolute',from=p.rows[0][0],to=p.rows.at(-1)[0],series=p.headers[1]){
 const basis={seriesHeader:series,measure:'Revenue',unit:'USD',scale:1000000,axisLabel:p.yTitle},spec={from:{category:from,seriesHeader:series},to:{category:to,seriesHeader:series},mode,basis,declarationsConfirmed:true},id='chart:benchmark';
 const src=UI.source(p,basis,id),review=core.reviewCreation(src,spec);assert.equal(review.status,'review-required',review.reason);
 return {...p,comparisonChartId:id,comparisonAnnotationSource:p.source,comparisonAnnotation:review.bindingPreview}
}
const bar=bind(ordinary),line=bind({...ordinary,type:'line',title:'Line comparison'},'relativePercent');
for(const p of [bar,line])for(const editable of [true,false])render(p,{bound:true,available:true,editable});
const reordered={...bar,headers:['Month','Orders','Revenue'],rows:bar.rows.slice().reverse().map(r=>[r[0],r[2],r[1]])};
render(reordered,{bound:true,available:true});
render({...bar,transparentBackground:true},{bound:true,available:true});
render({...bar,rows:[['Jan',100,4],['Feb',0,0],['Mar',90,8]]},{bound:true,available:true});
render({...bar,rows:[['Jan',100,4],['Feb',0,0],['Mar',0,8]]},{bound:true,available:true});
for(const patch of [{source:'Different synthetic source'},{yTitle:'EUR millions'},{motion:'fade'},{type:'horizontal'},{valueMin:'0',valueMax:'50'},{comparisonFiltered:true},{_comparisonDraft:true},{comparisonIdentityConflict:true},{showYAxis:false},{showXAxis:false},{columnDepth:true},{chartFrame:{x:10,y:0,scale:1}},{queryAudit:{}},{categoryOrder:[0,1,2]},{colourRules:[{id:'synthetic',series:0,color:'#aa3300'}]},{rows:[['Jan',100,4],['Feb',0,0],['Mar',null,8]]},{rows:[['Jan',100,4],['Feb',0,0],['MAR',130,8]]},{rows:[['Jan',100,4],['JAN',0,0],['Mar',130,8]]},{headers:['Month','REVENUE','Orders']},{comparisonChartId:'chart:different'},{comparisonAnnotation:{invalid:true}}]){
 render({...bar,...patch},{bound:true});
}
render({...line,points:false},{bound:true});
render({...line,rows:[['Jan',0,4],['Feb',0,0],['Mar',130,8]]},{bound:true});
const heavy={...ordinary,title:'Synthetic max 500×8',headers:['Category',...Array.from({length:8},(_,i)=>'Series '+i)],rows:Array.from({length:500},(_,i)=>['Row '+i,...Array.from({length:8},(_,j)=>(i*37+j*11)%200-80)])};
const typical={...heavy,title:'Synthetic 12×3',headers:heavy.headers.slice(0,4),rows:heavy.rows.slice(0,12).map(r=>r.slice(0,4))};
const crowded=bind(heavy,'absolute','Row 0','Row 1');
render(bind(heavy),{bound:true,available:true});render(bind(typical),{bound:true,available:true});render(crowded,{bound:true,available:false,geometry:true});
// Same object, modified data between two distinct renders. An old result
// must never be reused even when the owner ID/reference did not change.
const live=inside(fast,bar);reset();const first=fast.render(live,false,null,false);assert.match(first,/Δ \+30 USD/);assert.equal(evaluations,1);const prior=lastResult;
live.rows[2][1]=90;reset();const second=fast.render(live,false,null,false);assert.match(second,/Δ -10 USD/);assert.equal(evaluations,1);assert.notEqual(lastResult,prior);assert.deepEqual(markCounts,[2]);
live.rows[2][1]=null;reset();const third=fast.render(live,false,null,false);assert.equal(evaluations,1);assert.doesNotMatch(third,/data-bound-comparison="available"/);
const fixtures=[...fast.templates,...InfographicStudio.galleryPresets.map(([id])=>InfographicStudio.example(id,fast.initial))];
for(const p of fixtures)for(const editable of [true,false])render({...plain(p),motion:'none'},{editable});
console.log('PASS 71 templates × static editor/presenter ordinary '+(base?'exact baseline byte parity':'zero evaluator calls')+'; 30+ current bound/held exact cases, one frozen evaluation and at most two mark positions, no reuse across renders.');
if(process.env.CHARTFORM_COMPARISON_PERF==='1'){
 assert(base,'CHARTFORM_RENDER_BASELINE_APP required for performance comparison');
 fast.context.ChartformComparisonAnnotationUI=original; // No instrumentation in timing.
 const median=a=>[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)],summary=a=>({median:+median(a).toFixed(4),min:+Math.min(...a).toFixed(4),max:+Math.max(...a).toFixed(4)});
 const measure=(h,p,n)=>{let chars=0;const cpu=process.cpuUsage(),start=process.hrtime.bigint();for(let i=0;i<n;i++)chars+=h.render(p,false,null,false).length;const wall=Number(process.hrtime.bigint()-start)/1e6,u=process.cpuUsage(cpu);assert(chars>0);return {wall:wall/n,cpu:(u.user+u.system)/1000/n}};
 function compare(label,p,n){
  const bp=inside(base,p),fp=inside(fast,p);assert.equal(base.render(bp,false,null,false),fast.render(fp,false,null,false));
  for(let i=0;i<12;i++){base.render(bp,false,null,false);fast.render(fp,false,null,false)}
  const b=[],f=[];for(let i=0;i<9;i++){if(i%2){b.push(measure(base,bp,n));f.push(measure(fast,fp,n))}else{f.push(measure(fast,fp,n));b.push(measure(base,bp,n))}}
  const report={label,batches:9,rendersPerBatch:n,baselineWallMs:summary(b.map(x=>x.wall)),candidateWallMs:summary(f.map(x=>x.wall)),baselineCpuMs:summary(b.map(x=>x.cpu)),candidateCpuMs:summary(f.map(x=>x.cpu))};
  report.wallDeltaPercent=+(100*(report.candidateWallMs.median/report.baselineWallMs.median-1)).toFixed(2);report.cpuDeltaPercent=+(100*(report.candidateCpuMs.median/report.baselineCpuMs.median-1)).toFixed(2);console.log(JSON.stringify(report))
 }
 for(const [label,p,n] of [['ordinary 12×3 column',typical,80],['ordinary 12×3 line',{...typical,type:'line'},80],['ordinary 500×8 column',heavy,10],['bound 12×3 column',bind(typical),60],['bound 500×8 column',bind(heavy),6],['bound 12×3 line',bind({...typical,type:'line'}),60]])compare(label,p,n);
}
