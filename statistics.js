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

// Traverse the supplied pairs instead of spreading them as function arguments.
// Blank/invalid coordinates are omitted only as complete pairs; a recorded zero is valid.
function chartPairedMoments(points){
 let count=0,minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 const valid=point=>Array.isArray(point)&&Number.isFinite(point[0])&&Number.isFinite(point[1]);
 for(const point of points){
  if(!valid(point))continue;
  const [x,y]=point;
  count++;minX=Math.min(minX,x);maxX=Math.max(maxX,x);
  minY=Math.min(minY,y);maxY=Math.max(maxY,y);
 }
 if(count<2||minX===maxX)return null;
 const xRange=chartNormalizeRange(minX,maxX);
 const yRange=minY===maxY?null:chartNormalizeRange(minY,maxY);
 if(!yRange)return {count,minX,maxX,minY,maxY,xRange,yRange};
 // Normalized endpoints keep even tiny and very large finite values within [0,1].
 let sumX=0,sumY=0;
 for(const point of points){
  if(valid(point)){sumX+=xRange.normalize(point[0]);sumY+=yRange.normalize(point[1]);}
 }
 const meanX=sumX/count,meanY=sumY/count;
 let xx=0,xy=0,yy=0;
 for(const point of points){
  if(!valid(point))continue;
  const dx=xRange.normalize(point[0])-meanX,dy=yRange.normalize(point[1])-meanY;
  xx+=dx*dx;xy+=dx*dy;yy+=dy*dy;
 }
 return {count,minX,maxX,minY,maxY,xRange,yRange,meanX,meanY,xx,xy,yy};
}

function chartPearsonCorrelation(points){
 const summary=chartPairedMoments(points);
 if(!summary?.yRange||!summary.xx||!summary.yy)return null;
 return Math.max(-1,Math.min(1,(summary.xy/Math.sqrt(summary.xx))/Math.sqrt(summary.yy)));
}
if(typeof module!=='undefined')module.exports.chartPearsonCorrelation=chartPearsonCorrelation;

// Calculate a straight trend line from paired observations. Use standardized
// X and Y values for the fit, then restore the original coordinate units.
function chartLinearFit(points){
 const m=chartPairedMoments(points);
 if(!m)return null;
 const {count,minX:first,maxX:last,minY,maxY,yRange,xRange}=m;
 if(!yRange)return {first,last,start:minY,end:minY,count,slope:0,rSquared:null};
 if(!m.xx||!m.yy)return null;
 const slope=m.xy/m.xx;
 const from=m.meanY-slope*m.meanX,to=m.meanY+slope*(1-m.meanX);
 const restore=share=>{
  if(share===0)return minY;
  if(share===1)return maxY;
  if(share>=0&&share<=1)return minY*(1-share)+maxY*share;
  return (minY/yRange.scale+share*yRange.unit)*yRange.scale;
 };
 const start=restore(from),end=restore(to);
 if(!Number.isFinite(start)||!Number.isFinite(end))return null;
 const correlation=(m.xy/Math.sqrt(m.xx))/Math.sqrt(m.yy);
 // In ordinary units, use arithmetic directly. Extreme differences may
 // overflow before division or underflow before multiplication.
 let rate=slope===0?0:slope*((maxY-minY)/(last-first));
 if(slope!==0&&(!Number.isFinite(rate)||rate===0)){
  const logRate=Math.log(Math.abs(slope))+Math.log(yRange.unit)+Math.log(yRange.scale)-
   Math.log(xRange.unit)-Math.log(xRange.scale);
  rate=Math.sign(slope)*Math.exp(logRate);
 }
 return {first,last,start,end,count,slope:Number.isFinite(rate)?rate:null,rSquared:Math.min(1,correlation**2)};
}
if(typeof module!=='undefined')module.exports.chartLinearFit=chartLinearFit;

function histogramBins(project,observations){
 let observedMin=Infinity,observedMax=-Infinity,total=0;
 for(const value of observations){
  if(!Number.isFinite(value))continue;
  observedMin=Math.min(observedMin,value);observedMax=Math.max(observedMax,value);total++;
 }
 if(!total)return {bins:[],included:0,excluded:0,fixed:false};
 const lower=project.histogramMin,upper=project.histogramMax;
 const min=Number(lower),max=Number(upper);
 const range=lower!=null&&upper!=null&&lower!==''&&upper!==''&&Number.isFinite(min)&&Number.isFinite(max)&&min<max?[min,max]:null;
 const [lo,hi]=range??[observedMin,observedMax];
 const configured=Number(project.histogramBinCount);
 const count=lo===hi?1:Number.isInteger(configured)&&configured>0?Math.min(40,configured):Math.min(40,Math.ceil(Math.sqrt(total)));
 const edges=[lo];
 for(let index=1;index<count;index++){
  const share=index/count,span=hi-lo;
  const edge=Number.isFinite(span)?lo+span*share:lo*(1-share)+hi*share;
  // Adjacent representable values can make requested bin edges identical.
  // Do not manufacture zero-width ranges or duplicate labels.
  if(edge>edges.at(-1)&&edge<hi)edges.push(edge);
 }
 edges.push(hi);
 const bins=edges.slice(0,-1).map((lower,index)=>({lower,upper:edges[index+1],count:0}));
 let included=0;
 for(const value of observations){
  if(!Number.isFinite(value)||value<lo||value>hi)continue;
  const next=bins.findIndex(bin=>value<bin.upper);
  bins[next<0?bins.length-1:next].count++;
  included++;
 }
 return {bins,included,excluded:total-included,fixed:Boolean(range)};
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
 const spread=q3-q1,lowerFence=q1-1.5*spread,upperFence=q3+1.5*spread;
 // For ordinary values, compare in original units to avoid moving an
 // inclusive fence just below its exact value through normalization.
 // Scale only when a difference or fence overflows.
 const scale=Math.max(1,Math.abs(q1),Math.abs(q3));
 const iqr=q3/scale-q1/scale;
 const lower=q1/scale-1.5*iqr,upper=q3/scale+1.5*iqr;
 const inside=item=>Number.isFinite(spread)&&Number.isFinite(lowerFence)&&Number.isFinite(upperFence)?
  item.value>=lowerFence&&item.value<=upperFence:item.value/scale>=lower&&item.value/scale<=upper;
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

// The creation note, chart summary and chat must report the same ties.
// Compare raw data before rounding and keep just enough labels for prose.
function chartExtreme(rows,column,high=true){
 let value=null,count=0;
 const labels=[];
 for(const row of rows){
  const v=row[column];
  if(!Number.isFinite(v))continue;
  if(value===null||(high?v>value:v<value)){
   value=v;count=0;labels.length=0;
  }
  if(v!==value)continue;
  count++;
  if(count<=4)labels.push(String(row[0]));
 }
 if(!count)return null;
 const subject=count>4?count+' categories (including '+labels.slice(0,3).join(', ')+')':new Intl.ListFormat('en').format(labels);
 return {value,count,subject};
}
if(typeof module!=='undefined')module.exports.chartExtreme=chartExtreme;

// Answer a narrow question against the complete active table. Keep this
// identical in Studio, the AI page and the hosted worker. A null result means
// the question needs a different tool, e.g. research or an actual chart edit.
function chartRankAnswer(prompt,chart,history=[]){
 if(!chart||typeof prompt!=='string'||prompt.length>240||!Array.isArray(chart.headers)||chart.headers.length<2)return null;
 const [category,...series]=chart.headers;
 const norm=x=>String(x).trim().toLowerCase();
 const clean=x=>norm(x).replace(/[?!.]+$/,'').replace(/^please\s+/,'');
 const parse=text=>{
  const ask=clean(text);
  if(/[\n;]|\b(?:then|also|and|or|slide|using|from|excluding|except|among|since|between|source|chart|plot|highlight)\b/.test(ask))return null;
  const q=ask.match(/^(?:which|what) (month|quarter|year|day|week|region|category|product|country|city|team) (?:had|has|have|was|is|recorded|saw) (?:the )?(lowest|highest|smallest|largest|fewest|most|least)(?: (.+))?$/)||
   ask.match(/^(?:what|which) (?:is|was) (?:the )?(lowest|highest|minimum|maximum)(?: (.+))?$/);
  if(!q)return null;
  const [,axis,rank,metric]=q.length===4?q:[q[0],null,q[1],q[2]];
  if(axis&&axis!=='category'&&axis!==norm(category).replace(/s$/,''))return null;
  return {rank,metric:metric||''};
 };
 const columns=metric=>{
  const exact=series.flatMap((name,i)=>norm(name)===metric?[i]:[]);
  // An exact header beats a shortened header such as Sales from Sales (USD).
  return exact.length?exact:series.flatMap((name,i)=>{
   const short=norm(name).replace(/\s*\([^()]*\)$/,'');
   return !metric||metric==='value'||short===metric.replace(/\s+value$/,'')?[i]:[];
  });
 };
 // A short reply may resolve an ambiguous measure. Only accept one of
 // the matching headers and do not treat an edit command as a choice.
 const clarify=(question,text)=>{
  if(!question||!text||text.length>240)return null;
  const metric=clean(text),candidates=columns(question.metric);
  if(candidates.length<2||/^(?:create|make|edit|delete|remove|plot|add|draw|hide|show|change|build|update)\b/.test(metric))return null;
  return candidates.some(i=>norm(series[i])===metric)?{...question,metric}:null;
 };
 let request=parse(prompt);
 const followPattern=/^(?:and |what about |how about )(?:the )?(highest|lowest|minimum|maximum)(?: one)?$/;
 const follow=clean(prompt).match(followPattern);
 const spread=/^(?:and )?(?:how far apart (?:are|were) they|what(?: is| was|['’]s) the (?:difference|gap) between (?:them|the two))$/.test(clean(prompt));
 if(!request&&Array.isArray(history)&&history.length){
  // Inherit only the most recent related question, never assistant text.
  const turns=history.filter(t=>t?.role==='user'&&typeof t.message==='string');
  if(turns.at(-1)?.message.trim()===prompt.trim())turns.pop();
  const prior=turns.at(-1)?.message;
  const questionAt=offset=>{
   const current=turns.at(offset)?.message,previous=turns.at(offset-1)?.message;
   if(!current||current.length>240)return null;
   return parse(current)||clarify(previous&&previous.length<=240?parse(previous):null,current);
  };
  const previous=questionAt(-1);
  if(previous&&follow)request={...previous,rank:follow[1]};
  // A gap needs two opposite ranks. Recompute both ends from the same
  // live column, including any explicitly selected currency or unit.
  else if(spread&&prior&&followPattern.test(clean(prior))){
   const original=questionAt(-2);
   const last=clean(prior).match(followPattern)[1];
   if(original&&/^(highest|largest|most|maximum)$/.test(original.rank)!==/^(highest|maximum)$/.test(last))
    request={...original,spread:true};
  }else request=clarify(previous,prompt);
 }
 if(!request)return null;
 const answer=(message,clarify=false)=>({message,chart:null,dataOrigin:clarify?'clarification':'conversation',sources:[],rowSources:[]});
 const matches=columns(request.metric);
 if(!matches.length)return null;
 if(matches.length!==1)return answer('Which measure should I check? I see '+matches.map(i=>series[i]).join(', ')+'.',true);
 const i=matches[0],name=series[i],rows=chart.rows;
 if(!Array.isArray(rows)||!rows.length||chart.rowCount>rows.length||rows.some(r=>!Array.isArray(r)||r.length!==chart.headers.length||!String(r[0]??'').trim()))
  return answer('I need the complete table to rank '+name+'. Can you share the missing rows?',true);
 const generic=/^values?$/i.test(name);
 const high=/^(highest|largest|most|maximum)$/.test(request.rank);
 const valid=rows.filter(r=>Number.isFinite(r[i+1]));
 if(!valid.length)return answer('I couldn’t find any numeric values in '+name+'. Which column should I use?',true);
 if(new Set(rows.map(r=>norm(r[0]))).size!==rows.length)
  return answer('Some '+category+' labels repeat. Should I compare individual rows or totals for each label?',true);
 const missing=rows.length-valid.length;
 const caveat=missing?' I excluded '+missing+' '+(missing===1?'row':'rows')+' without numeric values.':'';
 if(request.spread){
  const low=valid.reduce((v,r)=>Math.min(v,r[i+1]),valid[0][i+1]);
  const highValue=valid.reduce((v,r)=>Math.max(v,r[i+1]),valid[0][i+1]);
  const {difference}=chartPointComparison(low,highValue);
  if(difference===null)return answer('The gap is too large to represent reliably. Can you rescale '+name+'?',true);
  const gap=Number(difference.toPrecision(15));
  const units=/%|\bpercent(?:age)?\b/i.test(name)?' percentage '+(gap===1?'point':'points'):'';
  return answer((generic?'The gap':'The gap in '+name)+' is '+gap+units+', from '+low+' to '+highValue+'.'+caveat);
 }
 const {value,count,subject}=chartExtreme(valid,i+1,high);
 return answer(subject+(count>1?' tied for':' had')+' the '+(high?'highest':'lowest')+' '+(generic?'value':name)+' at '+String(value)+'.'+caveat);
}
if(typeof module!=='undefined')module.exports.chartRankAnswer=chartRankAnswer;

// Use the same boundary before local commands and hosted generation. A
// first-person how-to question can contain the exact words of an edit.
function chartGuidanceQuestion(prompt){
 const guidance=/^\s*(?:please\s+)?(?:how to|how (?:do|can|should|would|could) (?:i|we)|where (?:do|can|should) (?:i|we)|what (?:is|are) the steps to)\b/i;
 const followWithEdit=/[.?;]\s*(?:please\s+)?(?:now\s+)?(?:add|create|insert|edit|update|replace|change|make|remove|hide|show|move|apply)\b/i;
 return guidance.test(prompt)&&!followWithEdit.test(prompt);
}
if(typeof module!=='undefined')module.exports.chartGuidanceQuestion=chartGuidanceQuestion;
