// Exercise the real draw calls without a browser, network or raster library.
// Browser QA is still required for glyph metrics, CSS and keyboard navigation.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const source=app.slice(app.indexOf('function drawReportCinema('),app.indexOf('function initHomeScrollStory('));
const expected=[
 ['Compare regional sales and costs'],
 ['Regional sales','Revenue','Cost','120','90','150','110'],
 ['Regional sales','West','150'],
 ['Revenue by region','Total cost','470','310'],
 ['Manual trace','Approximate values','120','90','150','110'],
 ['Regional results.xlsx','FY2026','USD · millions','North','120'],
 ['120 → 130','130','Separate copy'],
 ['FY2026 results','Slide 2','FY2025 results → FY2026 results'],
 ['What is Profit in North for FY2026?','40','USD millions · FY2026','Regional results.xlsx'],
 ['Profit','Temporary view','40','30','55','35'],
 ['Audience · after approval','North · Profit','40','USD millions · FY2026'],
 ['Editable chart','Exact table','Keep  →  Reattach  →  Review'],
 ['Profit by region','PowerPoint     /     PDF']
];
const count=expected.length;
for(const [width,height] of [[320,568],[390,844],[400,300],[768,600],[1440,900],[1710,960]]){
 let top=0,draws=0,stack=0,trace=[],labels=[];
 const check=(...args)=>args.forEach(x=>assert(Number.isFinite(x)));
 const paint=(...values)=>{check(...values);return {addColorStop(f){assert(f>=0&&f<=1)}}};
 const ctx=new Proxy({
  clearRect(){draws++;trace=[];labels=[]},
  save(){stack++},restore(){assert(stack-->0)},
  createLinearGradient:paint,createRadialGradient:paint,
  measureText(value){return {width:String(value).length*16}},
  fillText(value,x,y){
   check(x,y);trace.push([String(value),x,y,this.globalAlpha]);
   if(this.globalAlpha>.1)labels.push(String(value));
  },
  roundRect(...v){check(...v);assert(v[2]>0&&v[3]>0);trace.push(v)}
 },{
  get(target,key){return target[key]??((...args)=>check(...args.filter(v=>typeof v==='number')))},
  set(target,key,val){if(key==='globalAlpha')assert(val>=0&&val<=1);target[key]=val;return true}
 });
 const canvas={getContext:()=>ctx,setAttribute(){}};
 const stage={clientWidth:width,clientHeight:height,append(){},getBoundingClientRect:()=>({top,bottom:top+height})};
 const make=vm.runInNewContext(source+';createHomeCinema',{document:{createElement:()=>canvas},devicePixelRatio:2,innerHeight:height,Path2D:class{}});
 const render=make(stage,count);
 render(.5,true);assert.equal(draws,0);
 if(height<=480)continue;
 const at=t=>{render(t/count,false);assert.equal(stack,0);return labels};
 const snapshots=expected.map((items,i)=>{
  const frame=at(i+.58);
  for(const word of items)assert(frame.includes(word),JSON.stringify({i,word,frame}));
  if(i===10)assert(!frame.some(s=>s.includes('xlsx')||s.includes('What is')));
  if(i===9||i===11){
   for(const value of ['40','30','55','35'])assert.equal(frame.filter(s=>s===value).length,i===9?1:2);
   assert(!frame.includes('130'));
  }
  const before=draws;at(i+.58);assert.equal(draws,before);
  return JSON.stringify(trace);
 });
 assert(at(6.58).includes('Separate copy'));const settled=at(6.78);assert(settled.includes('Compare versions · Reuse mapping')&&!settled.includes('Separate copy'));assert(at(6.58).includes('Separate copy'));
 const review=at(3.75);
 assert(review.includes('Analyst (example)')&&review.includes('Reviewer (example)'));
 assert(at(7.21).includes('FY2025 results'));
 const privateReview=at(10.17);
 assert(privateReview.includes('Review  →  Show')&&!privateReview.includes('40'));
 assert(at(9.13).includes('120'));
 for(let i=0;i<=count*80;i++){
  const t=i/80,visible=at(t);
  assert(trace.length>0,'missing foreground at '+t);
  if(t<1.5){
   assert(!(visible.includes('Compare regional sales and costs')&&visible.includes('Regional sales')),'two captions at '+t);
  }
  if(t>=2.5&&t<3.5){
   const readout=trace.find(row=>/·   Revenue/.test(row[0]));
   if(readout)assert(readout[2]<=280,'readout extends into navigation');
  }
  if(t>=10&&t<11)assert(!visible.some(s=>/xlsx|What is/.test(s)),'private text in audience scene');
 }
 for(let i=count-1;i>=0;i--){at(i+.58);assert.equal(JSON.stringify(trace),snapshots[i])}
 const before=draws;top=-height;at(8.5);top=height;at(7.5);assert.equal(draws,before);
 assert(canvas.width<=Math.ceil(width*1.25));
}
console.log('PASS 13 chapters, source and audience labels, reverse scrub, finite geometry, idle / offscreen / still guards');
