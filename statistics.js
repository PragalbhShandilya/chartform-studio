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

// A CAGR is a geometric rate between two observations. Do not reuse the
// ordinary relative-change calculation or infer a period from row order.
function chartCagrAnswer(prompt,chart){
 if(typeof prompt!=='string')return null;
 const text=prompt.trim().replace(/[?!.]$/,'');
 const visible=text.replace(/"[^"]*"/g,'');
 const term=/\b(?:cagr|compound(?:ed)?[-\s]+annual[-\s]+growth(?:[-\s]+rate)?)\b/i;
 // Strip only exact no-web directives for classification; never mask file,
 // dataset or external-source terms elsewhere in the same request.
 const question=text.replace(/,? (?:without (?:using |searching )?(?:the )?(?:web|internet)|no web(?: search)?|offline)$/i,'');
 const scopeQuestion=question.replace(/^(?:(?:do not|don't|never) (?:use|search) (?:the )?(?:web|internet)|no web(?: search)?|offline)\s*[.,;:!]\s+/i,'');
 const ambiguousAnnual=/^(?:what (?:was|is)|calculate|compute) (?:the )?annual growth (?:in|of|for) .+ in [1-9]\d{3}$/i.test(scopeQuestion);
 if(!term.test(visible)&&!ambiguousAnnual&&!/^annuali[sz]e monthly growth\b/i.test(scopeQuestion))return null;
 const outside=/\b(?:uploaded|attached|datasets?|csvs?|excel|xlsx?|files?|spreadsheets?|workbooks?|worksheets?|reports?|pptx?|docx?|reference|web|internet|online|world bank|public (?:data|sources?)|according to|data from|look up|research|search|retrieve|fetch)\b|https?:\/\//i;
 if(outside.test(scopeQuestion.replace(/"[^"]*"/g,''))||/\.(?:csv|xlsx?|pptx?|docx?)\b/i.test(scopeQuestion))return null;
 // Leave definitions and ordinary styling commands on their existing route.
 if(/^(?:what (?:is|does) (?:a |the )?(?:cagr|compound annual growth rate)(?: mean)?|(?:define|explain) (?:the )?(?:cagr|compound annual growth rate))$/i.test(text))return null;
 if(chartGuidanceQuestion(text)&&!/\d{4}|\b(?:current|this)\b/i.test(text))return null;
 if(/^(?:please )?(?:make|set|rename|change|update|hide|delete|move|remove|format|edit|style|sort|filter|recolou?r|add|insert|create)\b/i.test(visible)&&!/\b(?:calculate|compute|determine|find|derive|then|from)\b/i.test(visible))return null;

 const reply=(message,dataOrigin='clarification')=>({chart:null,message,dataOrigin,sources:[],rowSources:[]});
 if(ambiguousAnnual)return reply('Do you want a year-over-year change or CAGR between two specified calendar years?');
 const specify=()=>reply('Name one current metric and two calendar years, for example “Calculate CAGR in Revenue from 2020 to 2023”. Ask for edits separately.');
 if(text.length>400||/[;\r\n]/.test(text))return specify();
 const request=question.replace(/^(?:please )?(?:(?:what (?:was|is)|calculate|compute|tell me|show(?: me)?|find|give me|can you calculate) (?:the )?)?/i,'');
 const match=/^(?:cagr|compound(?:ed)?[- ]annual[- ]growth[- ]rate) (?:of|in|for) ("[^"]+"|[^"]+?) (?:from ([1-9]\d{3}) to ([1-9]\d{3})|between ([1-9]\d{3}) and ([1-9]\d{3}))$/i.exec(request);
 if(!match)return specify();
 const metric=match[1].replace(/^"|"$/g,''),first=match[2]||match[4],last=match[3]||match[5],years=Number(last)-Number(first);
 if(years<=0)return reply('Choose a starting year before the ending year.');
 if(!match[1].startsWith('"')&&/\b(?:and|or|then|using|with|versus|convert|exclude|slide|annualize|forecast)\b/i.test(metric))return specify();

 // Inspect the *original* current table, before any context truncation,
 // dropping malformed rows, converting types or shortening headers.
 const dense=(a,min,max)=>{
  if(!Array.isArray(a)||a.length<min||a.length>max||Reflect.ownKeys(a).length!==a.length+1)return false;
  for(let i=0;i<a.length;i++){
   const d=Object.getOwnPropertyDescriptor(a,i);
   if(!d?.enumerable||!Object.hasOwn(d,'value'))return false;
  }
  return true;
 };
 const incomplete=()=>reply('Select one complete current chart with a Year column and numeric observations. I cannot calculate CAGR from a partial table or panel.');
 if(!chart||chart.infographic||chart.partial||chart.truncated||Object.hasOwn(chart,'_panelRowOrder')||Object.hasOwn(chart,'_panelColumns')||
    Object.hasOwn(chart,'complete')&&chart.complete!==true||Object.hasOwn(chart,'usesActiveChartRows')&&chart.usesActiveChartRows!==false||
    chart.skipPresentation||!dense(chart.headers,2,9)||!dense(chart.rows,2,500)||Object.hasOwn(chart,'rowCount')&&chart.rowCount!==chart.rows.length)return incomplete();
 const {headers,rows}=chart;
 const normalize=s=>s.normalize('NFKC').toLowerCase();
 if(!headers.every(h=>typeof h==='string'&&h.length&&h.length<=120&&h.trim()===h&&!/[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}]/u.test(h))||
    new Set(headers.map(normalize)).size!==headers.length)return incomplete();
 if(!/^(?:calendar )?years?$/i.test(headers[0]))return reply('CAGR requires a Year or Calendar Year column with four-digit calendar years.');
 const matches=headers.flatMap((h,i)=>i&&(h.toLowerCase()===metric.toLowerCase()||h.replace(/\s*\([^()]+\)$/,'').toLowerCase()===metric.toLowerCase())?[i]:[]);
 if(matches.length!==1)return reply('Which one numeric column should I use for CAGR? Include the exact unit suffix if several columns share the same name.');
 const index=matches[0],header=headers[index];
 const currencies=header.match(/\b(?:USD|EUR|GBP|INR|JPY|AUD|CAD|CHF|CNY|RMB|HKD|SGD)\b|[$₹£€¥]/gi)||[];
 if(currencies.length>1||/[%‰/→]|\b(?:percent(?:age)?|pp|fraction|proportion|ratio|rate|cagr|bps|basis points?|fx|mixed|converted|fiscal)\b/i.test(header))
  return reply('Choose a level measured in one consistent unit. I cannot compound a percentage, rate or mixed-unit series here.');
 const observations=new Map();
 for(const row of rows){
  if(!dense(row,headers.length,headers.length)||typeof row[0]!=='string'||!/^[1-9]\d{3}$/.test(row[0])||
     !row.slice(1).every(v=>v===null||Number.isFinite(v)&&!Object.is(v,-0)))return incomplete();
  if(observations.has(row[0]))return reply('The year '+row[0]+' is duplicated. Use a single observation per calendar year.');
  observations.set(row[0],row[index]);
 }
 const start=observations.get(first),end=observations.get(last);
 if(!Number.isFinite(start)||!Number.isFinite(end))return reply('I need a numeric '+header+' value for both '+first+' and '+last+'. A missing observation cannot be treated as zero.');
 if(start<=0||end<0)return reply('CAGR requires a positive starting value and a nonnegative ending value.');
 const context=header+' went from '+start+' in '+first+' to '+end+' in '+last+' over '+years+' elapsed year'+(years===1?'':'s')+'. ';
 const formula=' Using the stored endpoints, CAGR = ((ending value / starting value)^(1 / '+years+') − 1) × 100%.';
 if(end===0||end===start)return reply(context+'CAGR is '+(end===0?'-100':'0')+'%.'+formula,'conversation');

 // Subtraction retains the small difference between adjacent floats when
 // log(end)-log(start) or pow(end/start,1/years)-1 would round it away.
 // Use separate logs only for an overflowing or subnormal quotient.
 const delta=end-start,ratio=end/start;
 const logRatio=Math.abs(delta)<=start/2?Math.log1p(delta/start):
  Number.isFinite(ratio)&&ratio>=2**-1022?Math.log(ratio):Math.log(end)-Math.log(start);
 const percent=100*Math.expm1(logRatio/years);
 const shown=Number(percent.toPrecision(12));
 if(!Number.isFinite(shown)||Math.sign(shown)!==Math.sign(delta))return reply(context+'The annual rate cannot be displayed reliably at this precision.');
 if(shown<=-100)return reply(context+'CAGR is slightly above −100%. The ending value is positive, but the difference from −100% is below display precision.'+formula,'conversation');
 return reply(context+'CAGR is approximately '+shown+'%.'+formula,'conversation');
}
if(typeof module!=='undefined')module.exports.chartCagrAnswer=chartCagrAnswer;

// Shared by Studio, Chartform AI and the hosted request handler. The browser
// can additionally require that earlier questions belong to this slide.
const chartPeriodAnswer=(()=>{
// Calculate narrow, explicitly requested comparisons from the complete active
// table. This path never asks a language model to guess the denominator,
// choose one of several measures, or reinterpret an absolute change as growth.
const comparisonBasis=String.raw`percentage[- ]points?|percent(?:age)?|relative|absolute|%`;
function comparisonKind(value){
 const kind=(value||'').toLowerCase();
 return /points?/.test(kind)?'points':/absolute/.test(kind)?'absolute':kind?'relative':'both';
}
function explicitComparison(prompt){
 if(typeof prompt!=='string'||prompt.length>400||/[;\n]/.test(prompt))return null;
 const clean=prompt.trim().replace(/[?!.]$/,'');
 const match=clean.match(new RegExp(String.raw`^(?:(?:what (?:was|is)|calculate|tell me|compute)\s+(?:the\s+)?)(?:(${comparisonBasis})\s+)?change(?:\s+in\s+(.+?))?\s+from\s+(.+?)\s+to\s+(.+)$`,'i'));
 if(!match)return null;
 // Never consume a compound edit as a row/column label.
 if(match.slice(2).some(part=>part&&/\b(?:and then|then|also|and (?:add|plot|chart|make|change|show|remove|update|create|format|draw|annotate|calculate|compare|put|use|export))\b/i.test(part)))return null;
 return {kind:comparisonKind(match[1]),series:match[2]||'',from:match[3],to:match[4]};
}
function comparisonFollowup(prompt){
 const match=prompt.trim().match(new RegExp(String.raw`^(?:(?:actually|no|sorry)[,.]?\s*)?(?:give (?:it|that) |(?:use|show|calculate|express) (?:it|that) )?(?:in\s+)?(${comparisonBasis})(?:\s+change)?(?:\s+instead)?[.!?]?$`,'i'));
 return match?comparisonKind(match[1]):null;
}
// A period is a labelled bucket, never a row offset. Avoid Date.parse, which
// invents missing years and interprets numeric labels differently by locale.
const timeColumn=/^(?:months?|quarters?|years?|periods?|dates?|category|time)$/i;
const months='January February March April May June July August September October November December'.split(' ');
function period(label){
 const text=String(label).trim().toLowerCase().replace(/\s+/g,' ');
 const year=text.match(/^\d{4}$/);
 if(year)return {year:+text,size:1,index:0};
 const quarter=text.replace(/^(\d{4}) (q[1-4])$/,'$2 $1').match(/^q([1-4]) (\d{4})$/);
 if(quarter)return {year:+quarter[2],size:4,index:+quarter[1]-1};
 const iso=text.match(/^(\d{4})-(0[1-9]|1[012])$/);
 if(iso)return {year:+iso[1],size:12,index:+iso[2]-1};
 const name=text.match(/^([a-z]+) (\d{4})$/);
 if(!name)return null;
 const index=months.findIndex(month=>[month.toLowerCase(),month.slice(0,3).toLowerCase()].includes(name[1]==='sept'?'sep':name[1]));
 return index<0?null:{year:+name[2],size:12,index};
}
function incompletePeriod(text){
 return /^q[1-4]$/i.test(text)||months.some(name=>name.toLowerCase()===text.toLowerCase()||name.slice(0,3).toLowerCase()===text.toLowerCase())||/^sept$/i.test(text);
}
function labelOf({year,size,index}){
 return (size===12?months[index]+' ':size===4?'Q'+(index+1)+' ':'')+year;
}
const cadencePattern=/^(yoy|mom|qoq|year[- ](?:over|on)[- ]year|month[- ](?:over|on)[- ]month|quarter[- ](?:over|on)[- ]quarter)(?: (.+))?$/i;
function cadence(value){
 const match=value.match(cadencePattern);
 return match&&!match[2]?match[1][0].toLowerCase():null;
}
function calendarQuestion(text){
 const question=text.replace(/^(?:please )?(?:what (?:was|is)|calculate|compute|tell me) (?:the )?/i,'');
 const suffix=question.match(/^(.+?) (?:in|for) ([^ ]+(?: \d{4}| Q[1-4])?)$/i);
 if(/\b(?:and|then|also|slide|using|from|source|forecast|chart|plot|web|uploaded|attached)\b/i.test(text))return null;
 // A missing date in “YoY growth in Sales” must never turn Sales into a
 // date or silently select the only visible metric on a subsequent turn.
 const dated=suffix&&(period(suffix[2])||incompletePeriod(suffix[2]));
 const head=(dated?suffix[1]:question).match(/^(.+?) (growth|change)(?: (?:in|for) (.+))?$/i);
 if(!head)return null;
 // Both “YoY growth in Sales” and “YoY Sales growth” name one measure.
 const spec=head[1].match(cadencePattern);
 if(!spec)return null;
 const basis=spec[2]&&new RegExp('^('+comparisonBasis+')$','i').test(spec[2])?spec[2]:null;
 if(!basis&&spec[2]&&head[3])return null;
 const kind=basis?comparisonKind(basis):/^growth$/i.test(head[2])?'relative':'both';
 return {cadence:spec[1][0].toLowerCase(),series:head[3]||(basis?'':spec[2]||''),to:dated?suffix[2]:null,kind};
}
function parseTurn(prompt){
 if(typeof prompt!=='string'||prompt.length>400||/[;\n]/.test(prompt))return null;
 const text=prompt.trim().replace(/[?!.]$/,'').replace(/\s+/g,' ');
 const direct=explicitComparison(prompt)||calendarQuestion(text);
 if(direct)return {direct};
 const kind=comparisonFollowup(prompt);
 if(kind)return {kind};
 const short=text.replace(/^(?:actually|no|sorry)[,.]? /i,'').replace(/ instead$/i,'');
 const base=short.match(/^use (.+?) as (?:the )?(?:base|baseline|base period)$/i);
 if(base&&(period(base[1])||incompletePeriod(base[1])))return {from:base[1],cadence:null,calendar:true};
 const unit=cadence(short.replace(/^(?:use|what about|how about|switch to) /i,''));
 if(unit)return {cadence:unit,from:null};
 const next=short.match(/^(?:and for|what about|how about) (.+)$/i);
 return next&&(period(next[1])||incompletePeriod(next[1]))?{to:next[1]}:null;
}
function resolveComparison(prompt,history,inScope){
 const change=parseTurn(prompt);
 if(!change||change.direct)return change?.direct;
 // Replay only user operations, oldest first. Never extract values from prose.
 const changes=[change];
 for(const turn of (Array.isArray(history)?history.slice(-24):[]).reverse()){
  if(turn?.role==='assistant')continue;
  const prior=turn?.role==='user'&&parseTurn(turn.message);
  if(!prior)break;
  if(inScope&&!inScope(turn))return {unbound:true};
  if(prior.direct){
   const request=Object.assign({},prior.direct,...changes.reverse());
   // “Dec to Jan, what about Feb?” could mean Dec to Feb or Jan to Feb.
   // Only carry an interval or fixed base the user actually specified.
   if(changes.some(item=>item.to)&&!request.cadence&&!request.calendar)return {ambiguousBase:true};
   return request;
  }
  changes.push(prior);
 }
 // Generic "percent instead" or "what about 2025?" may be unrelated edits.
 return change.from||change.cadence?{unbound:true}:null;
}
function calendarEndpoints(request,chart,clarify){
 const target=period(request.to),unit=request.cadence;
 if(!target||!target.year||!timeColumn.test(String(chart.headers[0]).trim()))
  return clarify('Which dated period should I use? Include the year and use a month, quarter or year from the current time column.');
 if(unit==='m'&&target.size!==12||unit==='q'&&target.size!==4)
  return clarify('The comparison interval must match the periods in the table. Which two periods should I compare?');
 let base=period(request.from);
 if(unit){
  const previous=target.index-1;
  base=unit==='y'?{...target,year:target.year-1}:{...target,year:target.year-(previous<0?1:0),index:(previous+target.size)%target.size};
 }
 const labels=chart.rows.map(row=>period(row[0]));
 if(base?.size!==target.size||labels.some(item=>item?.size!==target.size))
  return clarify('Use a single time scale with an explicit year on every label. Which two periods should I compare?');
 const endpoints=[];
 for(const point of [base,target]){
  const matches=chart.rows.filter((_,i)=>labels[i].year===point.year&&labels[i].index===point.index);
  if(matches.length!==1)return clarify('I need exactly one observation for '+labelOf(point)+'. '+(matches.length?'Which duplicate should I use?':'That period is missing from the current table.'));
  endpoints.push(matches);
 }
 return endpoints;
}
function deterministicComparison(request,chart){
 if(!request||!Array.isArray(chart?.headers)||chart.headers.length<2)return null;
 const answer=(message,dataOrigin='conversation')=>({message,chart:null,dataOrigin,sources:[],rowSources:[]});
 const clarify=message=>answer(message,'clarification');
 if(request.ambiguousBase)return clarify('Which base period should I use for that comparison? Specify a fixed base or a year-over-year, quarter-over-quarter or month-over-month interval.');
 if(request.unbound)return clarify('Which measure and ending period should I compare on this slide? Please include the base period or comparison interval.');
 if(!Array.isArray(chart.rows)||!chart.rows.length||chart.rowCount>chart.rows.length||chart.rows.some(row=>!Array.isArray(row)||row.length!==chart.headers.length))
  return clarify('The current chart table is incomplete. Select a smaller complete table before calculating the change.');
 const normalize=value=>String(value??'').trim().replace(/^["“‘']|["”’']$/g,'').trim().toLowerCase();
 const columnNames=chart.headers.slice(1);
 const requested=normalize(request.series);
 const exact=requested?columnNames.flatMap((name,index)=>requested===normalize(name)?[index+1]:[]):[];
 const candidates=exact.length?exact:columnNames.flatMap((name,index)=>{
  const base=normalize(name).replace(/\s*\([^()]+\)\s*$/,'').trim();
  return !requested||requested===base?[index+1]:[];
 });
 if(candidates.length!==1)return clarify('Which series should I compare? The current table contains '+columnNames.join(', ')+'.');
 const column=candidates[0],header=chart.headers[column];
 const dated=request.cadence||request.calendar||(period(request.from)&&period(request.to)&&timeColumn.test(String(chart.headers[0]).trim()));
 const endpoints=dated?calendarEndpoints(request,chart,clarify):[request.from,request.to].map(label=>chart.rows.filter(row=>normalize(row[0])===normalize(label)));
 if(!Array.isArray(endpoints))return endpoints;
 if(endpoints.some(matches=>matches.length!==1))return clarify('Which two unique '+chart.headers[0]+' labels should I compare? Use the exact labels in the current table.');
 const [[from],[to]]=endpoints;
 if(from===to)return clarify('Choose two different '+chart.headers[0]+' labels to compare.');
 const start=from[column],end=to[column];
 if(!Number.isFinite(start)||!Number.isFinite(end))return clarify('The current table has a missing or nonnumeric '+header+' observation for '+from[0]+' or '+to[0]+'. Missing values cannot be treated as zero.');
 // Reuse Studio's tested point-comparison arithmetic so editor metrics and
 // chat answers agree, including relative changes whose raw difference overflows.
 const percentage=/%|\bpercent(?:age)?\b/i.test(header);
 const fraction=!percentage&&(/\bfraction\b/i.test(header)||/\bproportion\b[^)]*0\s*[-–—]\s*1/i.test(header));
 const fmt=value=>String(Number(value.toPrecision(12)));
 const raw=value=>String(value)+(percentage?'%':'');
 const observations='In the current table, '+header+' was '+raw(start)+' in '+from[0]+' and '+raw(end)+' in '+to[0]+'. ';
 const direction=value=>value>0?'increase':value<0?'decrease':'no change';
 if(fraction&&(start<0||start>1||end<0||end>1))return clarify('The '+header+' values are outside the 0–1 fractional proportion range. Confirm their stored scale before calculating percentage points.');
 const compared=chartPointComparison(start,end,percentage?'percent':fraction?'fraction':'values');
 if(request.kind==='points'){
  if(!percentage&&!fraction)return clarify('Percentage-point change requires an explicitly labelled percentage or fractional proportion. The units of '+header+' do not establish that basis. Is it a percentage or a fraction?');
  if(compared.difference===null)return clarify('The difference exceeds the supported numeric range. Rescale the values before comparing them.');
  return answer(observations+'The percentage-point change is '+fmt(compared.difference)+' pp ('+direction(compared.difference)+').');
 }
 const absolute=compared.difference===null?'The absolute change exceeds the supported numeric range.':percentage||fraction?'The absolute change is '+fmt(compared.difference)+' percentage points.':'The absolute change is '+fmt(compared.difference)+' in the stored '+header+' units.';
 if(request.kind==='absolute')return answer(observations+absolute);
 const relative=compared.relative;
 const relativeText=start<=0?'Relative percent change is not reported because the starting value is '+(start===0?'zero':'negative')+'. A positive baseline is required for this growth convention.':!Number.isFinite(relative)?'Relative percent change exceeds the supported numeric range.':'Relative percent change is '+fmt(relative)+'% ('+direction(relative)+'), calculated as (ending value − starting value) / starting value × 100.';
 return answer(observations+(request.kind==='both'?absolute+' ':'')+relativeText);
}
return (prompt,chart,history,inScope)=>deterministicComparison(resolveComparison(prompt,history,inScope),chart);
})();
if(typeof module!=='undefined')module.exports.chartPeriodAnswer=chartPeriodAnswer;

// Read-only findings for complete, single-metric charts. A time comparison
// requires consecutive explicit years. Otherwise only rank categories.
function chartTakeaway(p){
 if(!p||p.infographic||p.complete===false||p.comparisonFiltered||p.labelColumn!==0||p.headers?.length!==2||!['bar','horizontal','line'].includes(p.type)||
  !Array.isArray(p.rows)||p.rows.length<2||p.rows.length>500||p.rowCount!=null&&p.rowCount!==p.rows.length||
  !p.rows.every(r=>r.length===2&&typeof r[0]==='string'&&r[0].trim()&&Number.isFinite(r[1])&&Math.abs(r[1])<=1e12&&Math.round(r[1]*100)/100===r[1]))return null;
 const [category,metric]=p.headers,labels=p.rows.map(r=>r[0]),values=p.rows.map(r=>r[1]);
 if(new Set(labels.map(x=>x.trim().toLowerCase())).size!==labels.length||!metric||metric.length>55)return null;
 const rate=/\(%\)$/.test(metric),name=metric.replace(/\s*\(%\)$/,'');
 const format=n=>n.toLocaleString('en-US',{maximumFractionDigits:2})+(rate?'%':'');
 const max=Math.max(...values),min=Math.min(...values),hi=values.indexOf(max),lo=values.indexOf(min);
 if(max===min)return {message:name+' was '+format(max)+' across all '+values.length+' entries.',index:0};
 if(/^year$/i.test(category)&&labels.every((v,i)=>/^\d{4}$/.test(v)&&(!i||+v===+labels[i-1]+1))){
  const i=values.length-1,a=values[i-1],b=values[i],delta=Math.round((b-a)*100)/100;
  const finding=labels[i]+(delta?(delta>0?' rose ':' fell ')+Math.abs(delta)+(rate?' percentage points':''):' was unchanged')+' from '+labels[i-1];
  const context=i>1&&b<Math.min(...values.slice(0,i))?' That is the lowest result in the period.':i>1&&b>Math.max(...values.slice(0,i))?' That is the highest result in the period.':'';
  return {message:name+' went from '+format(a)+' in '+labels[i-1]+' to '+format(b)+' in '+labels[i]+(delta&&rate?', '+Math.abs(delta)+' percentage points '+(delta>0?'higher':'lower'):'')+'.'+context,callout:finding,index:i}
 }
 if(values.filter(v=>v===max).length>1||values.filter(v=>v===min).length>1)return null;
 return {message:name+' ranged from '+format(min)+' ('+labels[lo]+') to '+format(max)+' ('+labels[hi]+').',callout:'Highest '+name+' · '+labels[hi],index:hi}
}
if(typeof module!=='undefined')module.exports.chartTakeaway=chartTakeaway;

// Studio and Presenter share the same descriptive statistics as the editor.
// Resolve complete label pairs rather than guessing a row from a date fragment.
function chartDataQuestion(input,p,comparisonRows){
 if(!p?.headers?.length||!p.rows?.length||p.complete===false||p.rowCount>p.rows.length||p.labelColumn!==0||p.infographic||typeof input!=='string')return null;
 if(p.headers.length<2||!Array.isArray(p.rows)||!p.rows.every(row=>Array.isArray(row)&&row.length===p.headers.length&&row.slice(1).every(n=>n===null||Number.isFinite(n))))return null;
 const clean=x=>String(x).toLowerCase().trim().replace(/[’‘]/g,"'").replace(/\s+/g,' ');
 const q=clean(input).replace(/[?.!]+$/,'').replace(/^(?:please |can you |could you )/,'').replace(/^(?:what(?:'s| is| was| are)|show me|tell me|calculate|give me|find) (?:the )?/,'');
 const cols=p.headers.slice(1),format=x=>x===null?'not available':Number.isFinite(x)?Number(x.toPrecision(8)).toString():'out of range';
 const fields={count:'count',missing:'missing','missing values':'missing',mean:'mean',average:'mean',minimum:'min',min:'min',q1:'q1','first quartile':'q1',median:'median',q3:'q3','third quartile':'q3',maximum:'max',max:'max','sample sd':'sd','sample standard deviation':'sd','standard deviation':'sd'};
 const all=/^(?:data summary|summary statistics|descriptive statistics|summarize (?:the |this )?(?:chart )?data|summarise (?:the |this )?data)$/.test(q);
 const field=Object.keys(fields).find(f=>q===f||cols.some(c=>[f+' of '+clean(c),f+' for '+clean(c),f+' '+clean(c),clean(c)+' '+f].includes(q)));
 if(all||field){
  const chosen=cols.map((c,j)=>({c,j})).filter(({c})=>all||q===field||[field+' of '+clean(c),field+' for '+clean(c),field+' '+clean(c),clean(c)+' '+field].includes(q));
  if(chosen.length>12)return 'Which single column should I summarize?';
  return chosen.map(({c,j})=>{
   const r=chartSeriesStatistics(p.rows.map(row=>row[j+1]));
   return c+' · '+(all?'Count '+r.count+', missing '+r.missing+', mean '+format(r.mean)+', median '+format(r.median)+', range '+format(r.min)+' to '+format(r.max)+', Q1 '+format(r.q1)+', Q3 '+format(r.q3)+', sample SD '+format(r.sd):field+' '+format(r[fields[field]])+(r.missing?' ('+r.missing+' missing)':''))
  }).join('\n')
 }
 const match=q.match(/^(?:compare |(?:percentage |percent |relative )?(?:difference|change) (?:between|from) )(.+?) (?:to|and|vs\.?|versus|with) (.+)$/);
 if(!match)return null;
 const resolve=k=>p.rows.filter(r=>clean(r[0])===k);
 const a=resolve(match[1]),b=resolve(match[2]);
 if(!a.length||!b.length)return null;
 if(a.length!==1||b.length!==1)return 'The labels repeat. I need two unique labels to compare.';
 if(cols.length>12)return 'Choose one series to compare.';
 return cols.map((name,i)=>{
  const scale=['fraction','percent'].includes(p.comparisonScale)?p.comparisonScale:/\(%\)$/.test(name)?'percent':'values';
  const r=chartPointComparison(a[0][i+1],b[0][i+1],scale),suffix=r.rate?'%':'';
  // A download uses these same labels and values, never an unrelated hidden selection.
  comparisonRows?.push([name,a[0][0],r.from,b[0][0],r.to,r.difference,r.rate?'percentage points':'values',r.relative]);
  if(r.from===null||r.to===null||r.difference===null)return name+' · The endpoints are missing or out of range.';
  return name+' · '+format(r.from)+suffix+' → '+format(r.to)+suffix+', '+(r.difference>0?'+':'')+format(r.difference)+(r.rate?' percentage points':'')+(r.relative===null?' (relative change unavailable)':', '+(r.relative>0?'+':'')+Number(r.relative.toFixed(2))+'% relative change')
 }).join('\n')
}
if(typeof module!=='undefined')module.exports.chartDataQuestion=chartDataQuestion;
