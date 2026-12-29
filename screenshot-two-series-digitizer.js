// Review-only two-series screenshot tracing. Reuses the exact existing single
// series linear calibration engine, without modifying its behavior.
(function(root){
'use strict';
const legacy=typeof module!=='undefined'&&module.exports?require('./screenshot-digitizer.js'):root.ChartformScreenshotDigitizer;
const fail=message=>{throw Error(message)},own=(v,k)=>Object.hasOwn(v,k);
const fields=(v,keys)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
const dense=(v,limit)=>Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length<=limit&&Reflect.ownKeys(v).length===v.length+1&&Array.from({length:v.length},(_,i)=>Object.getOwnPropertyDescriptor(v,String(i))).every(d=>d?.enumerable&&own(d,'value'));
function canonical(v,depth=0,budget={left:20000}){
 if(--budget.left<0||depth>12)fail('Two-series evidence exceeds review bounds.');
 if(v===null||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)&&!Object.is(v,-0)||typeof v==='string'&&v.length<=2000)return JSON.stringify(v);
 if(dense(v,200))return '['+v.map(x=>canonical(x,depth+1,budget)).join(',')+']';
 if(v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===Object.keys(v).length&&Object.keys(v).every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')}))return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k],depth+1,budget)).join(',')+'}';
 fail('Unsupported or ambiguous two-series digitizer evidence.');
}
const clone=v=>{canonical(v);return structuredClone(v)};
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const unit=v=>typeof v==='number'&&Number.isFinite(v)&&!Object.is(v,-0)&&v>=0&&v<=1;
const point=v=>fields(v,['x','y'])&&unit(v.x)&&unit(v.y);
const norm=v=>v.normalize('NFKC').toLowerCase();
const inPlot=(p,plot)=>p.x>=plot.left&&p.x<=plot.right&&p.y>=plot.top&&p.y<=plot.bottom;
const EPS=1e-9; // floating point pixel-distance roundoff only
function preview(input){
 const t=clone(input);
 if(!fields(t,['image','scope','plot','axis','chartType','title','categoryHeader','axisUnit','seriesHeaders','categoricalConfirmed','sharedAxisConfirmed','categories'])||
 t.chartType!=='line'||t.categoricalConfirmed!==true||t.sharedAxisConfirmed!==true||
 !dense(t.seriesHeaders,2)||t.seriesHeaders.length!==2||t.seriesHeaders.some(name=>typeof name!=='string')||norm(t.seriesHeaders[0])===norm(t.seriesHeaders[1]))fail('Confirm exactly two distinctly named visible categorical line series sharing one linear Y-axis and unit.');
 if(!dense(t.categories,100)||t.categories.length<2||t.categories.some(row=>!fields(row,['label','anchor','points'])||!point(row.anchor)||!dense(row.points,2)||row.points.length!==2||row.points.some(p=>!point(p))))fail('Mark 2–100 categories, with one explicit anchor and both visible series points in each. No missing points are inferred.');
 // Existing pure engine validates the exact raster identity, scope, plot,
 // axis, text, duplicate categories, point order, numeric bounds and
 // five significant digit estimates separately for each complete series.
 const single=t.seriesHeaders.map((valueHeader,j)=>legacy.preview({image:t.image,scope:t.scope,plot:t.plot,axis:t.axis,chartType:'line',title:t.title,categoryHeader:t.categoryHeader,valueHeader,axisUnit:t.axisUnit,points:t.categories.map(row=>({label:row.label,point:row.points[j]}))}));
 if(t.axis.barEndpointConfirmed!==false)fail('This two-series workflow is for lines, not bars.');
 const rows=[],witnesses=[];let previous=null;
 for(const [i,row] of t.categories.entries()){
  if(!inPlot(row.anchor,t.plot))fail('Mark each categorical anchor inside the visible plot.');
  if(previous!==null&&(row.anchor.x-previous)*t.image.width<=4+EPS)fail('Choose strictly left-to-right anchors with more than four image pixels between them; overlapping category bands are held.');
  previous=row.anchor.x;
  if(row.points.some(p=>Math.abs(p.x-row.anchor.x)*t.image.width>2+EPS))fail('Each series point must be within two image pixels horizontally of its category anchor.');
  if(Math.abs(row.points[0].y-row.points[1].y)*t.image.height<=2+EPS)fail('The series points are too close vertically to distinguish reliably in this image. Use individually distinguishable points; no coincident values are inferred.');
  const series=single.map((review,j)=>({seriesIndex:j,seriesHeader:t.seriesHeaders[j],...review.witnesses[i]}));
  rows.push([row.label,...series.map(w=>w.estimate)]);
  witnesses.push({index:i,category:row.label,anchor:row.anchor,series});
 }
 return freeze({kind:'manualTwoSeriesDigitizerReview',request:t,rows,witnesses,canApply:false,estimated:true,warning:'Two manually selected visible series on a user-declared shared linear axis. Pixel estimates are rounded to at most five significant digits. Confirm both points and labels; pixel sensitivity is not a confidence interval, verified source data, OCR, or a measurement-accuracy guarantee.'});
}
function captureEvidence(value){
 const serialized=canonical(value),references=[];
 function visit(v){
  if(!v||typeof v!=='object')return;
  references.push(v);for(const key of Object.keys(v).sort())visit(v[key]);
 }
 visit(value);
 return {serialized,references};
}
function sameEvidence(value,initial){
 const now=captureEvidence(value);
 return now.serialized===initial.serialized&&now.references.length===initial.references.length&&now.references.every((ref,index)=>ref===initial.references[index]);
}
const asyncFunctionPrototype=Object.getPrototypeOf(async function(){});
function confirm(input,review,options){
 const approvalError='Explicitly confirm the current reviewed two-series chart replacement with a synchronous current check.';
 const staleError='Current image, plot, calibration, series, anchors, points, approval or chart target changed; review again.';
 if(!fields(options,['approved','current'])||options.approved!==true||typeof options.current!=='function'||Object.getPrototypeOf(options.current)===asyncFunctionPrototype)fail(approvalError);
 const current=options.current,inputWitness=captureEvidence(input),reviewWitness=captureEvidence(review);
 // Recreate the draft before any caller-owned callback. Test both canonical
 // contents AND nested object identities before/after each synchronous check,
 // including the final one. No callbacks occur after the last proof.
 const fresh=preview(input);
 if(canonical(fresh)!==reviewWitness.serialized)fail(staleError);
 function unchanged(){
  if(!fields(options,['approved','current'])||options.approved!==true||options.current!==current||
   !sameEvidence(input,inputWitness)||!sameEvidence(review,reviewWitness))fail(staleError);
 }
 function checkedCurrent(){
  unchanged();
  let result;
  try{result=current()}catch{fail(approvalError)}finally{unchanged()}
  if(result!==true)fail(approvalError);
 }
 checkedCurrent();checkedCurrent();
 const t=fresh.request;
 return freeze({kind:'reviewedManualTwoSeriesTraceDraft',scope:t.scope,image:t.image,patch:{type:'line',title:t.title,subtitle:'Estimated values from image',xTitle:t.categoryHeader,yTitle:t.axisUnit,headers:[t.categoryHeader,...t.seriesHeaders],rows:fresh.rows,source:'Manually traced image · approximate values',link:''},estimated:true,note:fresh.warning});
}
const api=Object.freeze({preview,confirm});
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ChartformScreenshotTwoSeriesDigitizer=api;
})(globalThis);
