// Descriptive statistics for finite observations; empty cells are excluded.
// Compute descriptive measures from usable numeric observations.
function chartSeriesStatistics(observations){
 const values=observations.filter(Number.isFinite).sort((a,b)=>a-b),n=values.length;
 const result={count:n,missing:observations.length-n,min:null,q1:null,median:null,q3:null,max:null,mean:null,sd:null};
 if(!n)return result;
 const quantile=p=>{
  const position=(n-1)*p,index=Math.floor(position),fraction=position-index;
  return values[index]*(1-fraction)+values[Math.ceil(position)]*fraction;
 };
 const scale=Math.max(Math.abs(values[0]),Math.abs(values[n-1]))||1;
 // Scale first so finite observations near Number.MAX_VALUE stay usable.
 let sum=0,correction=0;
 for(const value of values){const x=value/scale,next=sum+x;correction+=Math.abs(sum)>=Math.abs(x)?sum-next+x:x-next+sum;sum=next}
 const normalizedMean=Math.max(-1,Math.min(1,(sum+correction)/n));
 let squares=0;
 for(const value of values)squares+=(value/scale-normalizedMean)**2;
 return {...result,min:values[0],q1:quantile(.25),median:quantile(.5),q3:quantile(.75),max:values[n-1],mean:normalizedMean*scale,sd:n>1?Math.sqrt(squares/(n-1))*scale:null};
}
function chartPriceIssue(row){
 const [open,high,low,close]=row.slice(1,5);
 const missing=[open,high,low,close].findIndex(value=>!Number.isFinite(value));
 if(missing>=0)return [missing+1,'Enter all four prices'];
 if(low>Math.min(open,close))return [3,'Low exceeds open or close'];
 if(high<Math.max(open,close))return [2,'High is below open or close'];
 return null;
}
function chartDataIssues(project){
 const issues=[];
 const add=(row,column,message,severity='error')=>issues.push({row,column,message,severity});
 project.rows.forEach((row,index)=>{
  const values=row.slice(1);
  if(['candlestick','ohlc'].includes(project.type)){
   const issue=chartPriceIssue(row);if(issue)add(index,...issue);
  }else if(project.type==='normalized'){
   const negative=values.findIndex(value=>value<0);
   if(negative>=0)add(index,negative+1,'Negative value: this category is omitted');
   else if(!values.some(value=>value>0))add(index,1,'Zero or empty total: percentages are undefined, so this category is omitted');
   else {const missing=values.findIndex(value=>value===null);if(missing>=0)add(index,missing+1,'Missing value: percentages use only the known values','warning')}
  }else if(project.type==='bubble'){
   if(!String(row[0]).trim()||!Number.isFinite(Number(row[0])))add(index,0,'Enter a numeric X value');
   else if(!Number.isFinite(row[1]))add(index,1,'Enter a numeric Y value');
   else if(!Number.isFinite(row[2])||row[2]<=0)add(index,2,'Bubble size must be positive');
  }else if(['pie','donut','treemap','funnel','radar','radarFilled'].includes(project.type)){
   const visible=['radar','radarFilled'].includes(project.type)?values:values.slice(0,1);
   const negative=visible.findIndex(value=>value<0);
   if(negative>=0)add(index,negative+1,'Use nonnegative values for this chart');
  }
 });
 return issues;
}
if(typeof module!=='undefined')module.exports={chartSeriesStatistics,chartPriceIssue,chartDataIssues};

// Percentage-point differences are meaningful only when the user identifies rate units.
// Compare two observations and handle a zero baseline separately.
// The direction matters. Swapping the endpoints changes the baseline for percentage change. Test a zero starting value separately.
function chartPointComparison(from,to,scale='values'){
 const factor=scale==='fraction'?100:1;
 const available=Number.isFinite(from)&&Number.isFinite(to);
 const rawDifference=available?to-from:NaN;
 const scaledFrom=from*factor,scaledTo=to*factor;
 const difference=available&&Number.isFinite(scaledFrom)&&Number.isFinite(scaledTo)?scaledTo-scaledFrom:rawDifference*factor;
 const relative=available&&from>0?(factor===100&&Number.isFinite(difference)&&Number.isFinite(scaledFrom)?difference/scaledFrom:Number.isFinite(rawDifference)?rawDifference/from:to/from-1)*100:NaN;
 const finite=value=>Number.isFinite(value)?value:null;
 return {from:finite(Number.isFinite(from)?from*factor:NaN),to:finite(Number.isFinite(to)?to*factor:NaN),difference:finite(difference),relative:finite(relative),rate:scale==='percent'||scale==='fraction'};
}
if(typeof module!=='undefined')module.exports.chartPointComparison=chartPointComparison;


function chartNormalizeRange(first,last){
 const scale=Number.isFinite(last-first)?1:Math.max(Math.abs(first),Math.abs(last));
 const start=first/scale,unit=last/scale-start;
 return {scale,unit,normalize:value=>(value/scale-start)/unit};
}

function chartPearsonCorrelation(points){
 if(points.length<2)return null;
 const xs=points.map(point=>point[0]),ys=points.map(point=>point[1]);
 const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
 if(minX===maxX||minY===maxY)return null;
 const x=xs.map(chartNormalizeRange(minX,maxX).normalize);
 const y=ys.map(chartNormalizeRange(minY,maxY).normalize);
 const meanX=x.reduce((sum,value)=>sum+value,0)/x.length;
 const meanY=y.reduce((sum,value)=>sum+value,0)/y.length;
 let xx=0,xy=0,yy=0;
 for(let i=0;i<x.length;i++){
  const dx=x[i]-meanX,dy=y[i]-meanY;
  xx+=dx*dx;xy+=dx*dy;yy+=dy*dy;
 }
 return Math.max(-1,Math.min(1,xy/Math.sqrt(xx)/Math.sqrt(yy)));
}
if(typeof module!=='undefined')module.exports.chartPearsonCorrelation=chartPearsonCorrelation;

// Calculate a straight trend line from paired observations.
function chartLinearFit(points){
 if(points.length<2)return null;
 const xValues=points.map(point=>point[0]);
 const first=Math.min(...xValues),last=Math.max(...xValues);
 if(first===last)return null;
 const constant=points[0][1];
 if(points.every(point=>point[1]===constant))return {first,last,start:constant,end:constant,count:points.length,slope:0,rSquared:null};
 const {scale:xScale,unit,normalize}=chartNormalizeRange(first,last);
 const yScale=Math.max(1,...points.map(point=>Math.abs(point[1])));
 const scaled=points.map(([x,y])=>[normalize(x),y/yScale]);
 const meanX=scaled.reduce((sum,p)=>sum+p[0],0)/scaled.length;
 const meanY=scaled.reduce((sum,p)=>sum+p[1],0)/scaled.length;
 const xx=scaled.reduce((sum,[x])=>sum+(x-meanX)**2,0);
 const xy=scaled.reduce((sum,[x,y])=>sum+(x-meanX)*(y-meanY),0);
 const slope=xy/xx;
 const start=(meanY-slope*meanX)*yScale,end=(meanY+slope*(1-meanX))*yScale;
 const yy=scaled.reduce((sum,[,y])=>sum+(y-meanY)**2,0);
 const correlation=yy>0?(xy/Math.sqrt(xx))/Math.sqrt(yy):null;
 const rate=(slope/unit)*(yScale/xScale);
 return [start,end].every(Number.isFinite)?{first,last,start,end,count:points.length,
  slope:Number.isFinite(rate)?rate:null,rSquared:correlation===null?null:Math.min(1,correlation**2)}:null;
}
if(typeof module!=='undefined')module.exports.chartLinearFit=chartLinearFit;

function histogramBins(project,observations){
 if(!observations.length)return {bins:[],included:0,excluded:0,fixed:false};
 const lower=project.histogramMin,upper=project.histogramMax;
 const min=Number(lower),max=Number(upper);
 const range=lower!=null&&upper!=null&&lower!==''&&upper!==''&&Number.isFinite(max-min)&&min<max?[min,max]:null;
 const [lo,hi]=range??[Math.min(...observations),Math.max(...observations)];
 const configured=Number(project.histogramBinCount);
 const count=lo===hi?1:Number.isInteger(configured)&&configured>0?Math.min(40,configured):Math.min(40,Math.ceil(Math.sqrt(observations.length)));
 const edges=Array.from({length:count+1},(_,index)=>{
  const share=index/count,span=hi-lo;
  return Number.isFinite(span)?lo+span*share:lo*(1-share)+hi*share;
 });
 edges[count]=hi;
 const bins=edges.slice(0,-1).map((lower,index)=>({lower,upper:edges[index+1],count:0}));
 let included=0;
 for(const value of observations){
  if(value<lo||value>hi)continue;
  const next=bins.findIndex(bin=>value<bin.upper);
  bins[next<0?count-1:next].count++;
  included++;
 }
 return {bins,included,excluded:observations.length-included,fixed:Boolean(range)};
}
if(typeof module!=='undefined')module.exports.histogramBins=histogramBins;

function histogramBinRows(project,index){
 const {bins}=histogramBins(project,project.rows.map(row=>row[1]).filter(Number.isFinite));
 const bin=bins[index];
 if(!bin)return [];
 return project.rows.flatMap((row,i)=>{
  const value=row[1];
  return Number.isFinite(value)&&value>=bin.lower&&(value<bin.upper||index===bins.length-1&&value===bin.upper)?[i]:[];
 });
}
if(typeof module!=='undefined')module.exports.histogramBinRows=histogramBinRows;


// Derive quartiles and whiskers for a box plot.
function chartBoxStatistics(observations){
 const values=observations.flatMap((value,index)=>Number.isFinite(value)?[{value,index}]:[]).sort((a,b)=>a.value-b.value);
 if(!values.length)return null;
 const {q1,median,q3}=chartSeriesStatistics(values.map(item=>item.value));
 const scale=Math.max(1,Math.abs(q1),Math.abs(q3));
 const iqr=q3/scale-q1/scale;
 const lower=q1/scale-1.5*iqr,upper=q3/scale+1.5*iqr;
 const inside=item=>item.value/scale>=lower&&item.value/scale<=upper;
 const inliers=values.filter(inside);
 return {q1,median,q3,low:inliers[0].value,high:inliers.at(-1).value,
  count:values.length,missing:observations.length-values.length,outliers:values.filter(item=>!inside(item))};
}
if(typeof module!=='undefined')module.exports.chartBoxStatistics=chartBoxStatistics;

function boxPlotVisibleParts(stats,range){
 if(!range)return {box:true,outliers:stats.outliers};
 const [min,max]=range;
 return {box:stats.low<=max&&stats.high>=min,outliers:stats.outliers.filter(item=>item.value>=min&&item.value<=max)};
}
if(typeof module!=='undefined')module.exports.boxPlotVisibleParts=boxPlotVisibleParts;

function axisRange(lower,upper){
 if(lower===''||upper===''||lower==null||upper==null)return null;
 const min=Number(lower),max=Number(upper);
 return Number.isFinite(min)&&Number.isFinite(max)&&Number.isFinite(max-min)&&min<max?[min,max]:null;
}
if(typeof module!=='undefined')module.exports.axisRange=axisRange;

// Resolve the starting balance before accumulating the displayed changes.
function waterfallOpeningValue(project){
 const value=project.waterfallOpening;
 return value!==null&&value!==undefined&&String(value).trim()&&Number.isFinite(Number(value))?Number(value):null;
}
if(typeof module!=='undefined')module.exports.waterfallOpeningValue=waterfallOpeningValue;
