'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Advisor=require('../chart-advisor.js');
const harnessText=fs.readFileSync(path.join(__dirname,'static-render-performance.cjs'),'utf8');
const {harness,current}=new Function('require','__dirname',harnessText.slice(0,harnessText.indexOf('const base=harness(old)'))+'\nreturn {harness,current}')(require,__dirname);
const h=harness(current),initial=JSON.parse(JSON.stringify(h.initial));
function review(rows,headers,goal,extra={}){
 const source={chartId:'chart:actual-render',revision:1,type:'bar',scope:'shared',complete:true,rowCount:rows.length,visible:true,static:true,singleAxis:true,filtered:false,visualOrder:'stored',headers,rows,source:{label:'Synthetic local table',note:'Raw observations',reference:'Local synthetic fixture'}};
 const request={goal,series:headers.slice(1).map(header=>({header,measure:'Revenue',unit:'USD',scale:1,period:'Explicit observations'})),cadence:null,whole:null,confirmed:true,...extra};
 return Advisor.review(source,request)
}
function verify(result,expected){
 assert.equal(result.status,'review-required',result.reason);assert.deepEqual(result.options.map(o=>o.type),expected);
 const snapshot=JSON.stringify(result.source);
 for(const {type} of result.options){
  const project={...initial,type,title:'Synthetic advisor option',subtitle:'',xTitle:'Category',yTitle:'USD',motion:'none',points:true,legend:true,headers:JSON.parse(JSON.stringify(result.source.headers)),rows:JSON.parse(JSON.stringify(result.source.rows)),source:result.source.source.label};
  const before=JSON.stringify(project),svg=h.render(project,false,null,false);
  const actual=[...svg.matchAll(/<(?:rect|circle|path|g)\b[^>]*class="markpoint"[^>]*data-chart-row="(\d+)"[^>]*>/g)].map(m=>[Number(m[1]),Number(m[0].match(/data-chart-series="(\d+)"/)?.[1]??0)]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const marks=project.rows.flatMap((row,i)=>row.slice(1).flatMap((value,j)=>value===null?[]:[[i,j]]));
  assert.deepEqual(actual,marks,type+' exact observed mark identities');
  assert.equal(JSON.stringify(project),before);assert.equal(JSON.stringify(result.source),snapshot);
 }
}
verify(review([['Long category name for comparison',10,4],['Observed zero',0,0],['Missing on one side',null,-5]],['Category','Actual','Plan'],'comparison'),['horizontal','bar']);
verify(review([['2024-Q3',10,4],['2024-Q4',0,5],['2025-Q1',20,0]],['Quarter','Actual','Plan'],'time',{cadence:'quarter'}),['line','bar']);
const whole={label:'All segments',mutuallyExclusive:true,exhaustive:true};
verify(review([['A',1],['B',2],['C',3],['D',4],['E',5],['F',85]],['Category','Revenue'],'composition',{whole}),['bar','pie','donut']);
verify(review([['A',0],['B',3]],['Category','Revenue'],'composition',{whole}),['bar']);
verify(review([['A',0.5],['B',99.5]],['Category','Revenue'],'composition',{whole}),['bar']);
verify(review(Array.from({length:7},(_,i)=>['Segment '+i,i+1]),['Category','Revenue'],'composition',{whole}),['bar']);
verify(review([['A',1e100],['B',1e100]],['Category','Revenue'],'composition',{whole}),['bar','pie','donut']);
console.log('PASS existing actual SVG renderer for all five recommended chart types and 13 option variants: literal observed mark indices, null omission, zero retention in rectangular bars, no source/row mutation. Not UI or native export proof.');
