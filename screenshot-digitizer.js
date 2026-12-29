// Review-first manual screenshot digitizer. Pure, local, no OCR, provider,
// network, source verification, project mutation, or persistence.
(function(root){
'use strict';
const fail=m=>{throw Error(m)},own=(v,k)=>Object.hasOwn(v,k),fields=(v,ks)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===ks.length&&ks.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
function dense(v,max){return Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length<=max&&Reflect.ownKeys(v).length===v.length+1&&Array.from({length:v.length},(_,i)=>Object.getOwnPropertyDescriptor(v,String(i))).every(d=>d?.enumerable&&own(d,'value'))}
function canonical(v,depth=0,b={remaining:14000}){if(--b.remaining<0||depth>12)fail('Review exceeds bounds.');if(v===null||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)&&!Object.is(v,-0)||typeof v==='string'&&v.length<=2000)return JSON.stringify(v);if(dense(v,500))return '['+v.map(x=>canonical(x,depth+1,b)).join(',')+']';if(v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===Object.keys(v).length&&Object.keys(v).every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')}))return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k],depth+1,b)).join(',')+'}';fail('Unsupported or ambiguous digitizer evidence.')}
const clone=v=>{canonical(v);return structuredClone(v)},freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v},finite=v=>typeof v==='number'&&Number.isFinite(v)&&!Object.is(v,-0),dimension=v=>Number.isSafeInteger(v)&&v>=1&&v<=32768,unit=v=>finite(v)&&v>=0&&v<=1,number=v=>finite(v)&&Math.abs(v)<=1e100&&(v===0||Math.abs(v)>=1e-100),safe=(v,max=120)=>typeof v==='string'&&v.length>0&&v.length<=max&&v===v.trim()&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v)&&/[^\p{White_Space}\p{M}\u2800]/u.test(v),id=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v),epoch=v=>Number.isSafeInteger(v)&&v>=0,sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const point=v=>fields(v,['x','y'])&&unit(v.x)&&unit(v.y);
function imageValid(v){return fields(v,['sha256','epoch','width','height'])&&sha(v.sha256)&&epoch(v.epoch)&&dimension(v.width)&&dimension(v.height)&&v.width*v.height<=100000000}
// UI supplies measured untransformed content box excluding border/padding;
// use centered contain geometry for both the actual image and its overlay.
// Coordinates are CSS client pixels. devicePixelRatio is deliberately irrelevant.
function imagePoint(input){const q=clone(input);if(!fields(q,['imageWidth','imageHeight','box','client','fit'])||q.fit!=='centered-contain'||!dimension(q.imageWidth)||!dimension(q.imageHeight)||q.imageWidth*q.imageHeight>100000000||!fields(q.box,['left','top','width','height'])||!fields(q.client,['x','y'])||![q.box.left,q.box.top,q.box.width,q.box.height,q.client.x,q.client.y].every(finite)||q.box.width<=0||q.box.height<=0||q.box.width>100000||q.box.height>100000)fail('Measure the actual visible image content box.');
 const scale=Math.min(q.box.width/q.imageWidth,q.box.height/q.imageHeight),w=q.imageWidth*scale,h=q.imageHeight*scale,left=q.box.left+(q.box.width-w)/2,top=q.box.top+(q.box.height-h)/2,x=(q.client.x-left)/w,y=(q.client.y-top)/h;if(!unit(x)||!unit(y))fail('Click within the displayed image, not its padding.');return freeze({x,y})
}
const inPlot=(p,plot)=>p.x>=plot.left&&p.x<=plot.right&&p.y>=plot.top&&p.y<=plot.bottom;
const roundEstimated=v=>v===0?0:Number(v.toPrecision(5));
function preview(input){
 const t=clone(input);
 if(!fields(t,['image','scope','plot','axis','chartType','title','categoryHeader','valueHeader','axisUnit','points'])||!imageValid(t.image)||!fields(t.scope,['slideId','projectRevision','requestEpoch','target'])||!id(t.scope.slideId)||!epoch(t.scope.projectRevision)||!epoch(t.scope.requestEpoch)||t.scope.target!=='ordinary-chart'||!['bar','line'].includes(t.chartType)||!safe(t.title)||!safe(t.categoryHeader,80)||!safe(t.valueHeader,80)||t.categoryHeader.normalize('NFKC').toLowerCase()===t.valueHeader.normalize('NFKC').toLowerCase()||!safe(t.axisUnit,80))fail('Choose exact current image, ordinary chart target, labels, and desired chart type.');
 const p=t.plot;if(!fields(p,['left','right','top','bottom'])||![p.left,p.right,p.top,p.bottom].every(unit)||p.right<=p.left||p.bottom<=p.top||(p.right-p.left)*t.image.width<10||(p.bottom-p.top)*t.image.height<10)fail('Mark a bounded visible plot region.');
 const a=t.axis;if(!fields(a,['linearConfirmed','ticks','barEndpointConfirmed'])||a.linearConfirmed!==true||typeof a.barEndpointConfirmed!=='boolean'||!dense(a.ticks,2)||a.ticks.length!==2||a.ticks.some(v=>!fields(v,['point','value'])||!point(v.point)||!inPlot(v.point,p)||!number(v.value)))fail('Explicitly verify two distinct visible numeric linear Y-axis ticks.');
 const [u,v]=a.ticks;if(u.value===v.value||Math.abs(v.point.y-u.point.y)<Math.max(2/t.image.height,.02*(p.bottom-p.top)))fail('Axis tick values and vertical positions must be distinctly separated.');
 // Tick positions may be chosen in either order, including inverted axes.
 const lo=Math.min(u.point.y,v.point.y),hi=Math.max(u.point.y,v.point.y),minValue=Math.min(u.value,v.value),maxValue=Math.max(u.value,v.value),delta=v.value-u.value;
 if(!finite(delta)||delta===0)fail('Numeric axis range unavailable.');
 if(t.chartType==='bar'&&(a.barEndpointConfirmed!==true||minValue>0||maxValue<0))fail('For bars, calibrate a visible zero baseline and explicitly select the bar endpoint away from it.');
 if(!dense(t.points,500)||t.points.length<1)fail('Choose 1–500 labelled visible data points; nothing is truncated.');
 const seen=new Set(),rows=[],witnesses=[];let previousX=null;
 for(const [i,q] of t.points.entries()){
  if(!fields(q,['label','point'])||!safe(q.label,120)||!point(q.point)||!inPlot(q.point,p)||seen.has(q.label.normalize('NFKC').toLowerCase()))fail('Choose unique explicit category labels and points inside the plot.');
  const pt=q.point;if(pt.y<lo||pt.y>hi)fail('Point falls outside the calibrated tick interval; extrapolation is held.');
  if(previousX!==null&&pt.x-previousX<1/t.image.width)fail('Choose distinct left-to-right categories; reorder manually, never silently sort.');previousX=pt.x;
  const f=pt.y===u.point.y?0:pt.y===v.point.y?1:(pt.y-u.point.y)/(v.point.y-u.point.y),raw=pt.y===u.point.y?u.value:pt.y===v.point.y?v.value:u.value+delta*f,estimate=roundEstimated(raw);
  if(!finite(f)||f<0||f>1||!number(raw)||!number(estimate)||estimate===0&&raw!==0)fail('Calibrated estimate is outside supported numerical bounds.');
  const perPixel=Math.abs(delta)/Math.abs((v.point.y-u.point.y)*t.image.height);if(!finite(perPixel)||perPixel<=0)fail('Pixel calibration sensitivity is unavailable.');
  seen.add(q.label.normalize('NFKC').toLowerCase());rows.push([q.label,estimate]);witnesses.push({index:i,category:q.label,normalizedPoint:pt,interpolationFraction:f,unroundedEstimate:raw===0?0:raw,estimate,approximateValuePerImagePixel:perPixel,estimated:true});
 }
 return freeze({kind:'manualLinearDigitizerReview',request:t,rows,witnesses,canApply:false,estimated:true,warning:'Manually selected pixel estimates from a user-declared linear axis, rounded to at most five significant digits. Confirm labels and values; not OCR, verified source data, or a measurement-accuracy guarantee.'});
}
function confirm(input,review,{approved=false,current}={}){if(approved!==true||typeof current!=='function'||current()!==true)fail('Explicitly confirm the current reviewed chart replacement.');const fresh=preview(input);if(canonical(fresh)!==canonical(review)||current()!==true)fail('Current image, plot, calibration, labels or chart target changed; review again.');const t=fresh.request;return freeze({kind:'reviewedManualTraceDraft',scope:t.scope,image:t.image,patch:{type:t.chartType,title:t.title,subtitle:'Estimated values from image',xTitle:t.categoryHeader,yTitle:t.axisUnit,headers:[t.categoryHeader,t.valueHeader],rows:fresh.rows,source:'Manually traced image · approximate values',link:''},estimated:true,note:fresh.warning});}
const api=Object.freeze({imagePoint,preview,confirm});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ChartformScreenshotDigitizer=api;
})(globalThis);
