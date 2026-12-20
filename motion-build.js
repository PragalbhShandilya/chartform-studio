const chartBuildTypes=['bar','horizontal','stacked','normalized','line','step','area','combo','pie','donut','waterfall','heatmap','histogram','box','funnel'];
function funnelStageFractions(rows){
 const values=rows.map(row=>row[1]);
 if(values.some(value=>value<0))return [];
 const peak=Math.max(0,...values.filter(Number.isFinite));
 return peak?values.map(value=>Number.isFinite(value)&&value>0?value/peak:0):[];
}
// Assign reveal steps to chart elements before playback begins.
// Separate the order of appearance from the playback clock. The same plan can be sampled during preview or export.
function chartBuildPlan(project){
 const tracks=[],wordLayouts=new Map();
 if(!project.infographic&&!chartBuildTypes.includes(project.type))return {tracks,steps:0};
 const add=(key,name,kind)=>{
  const saved=project.motionElements?.[key]||{};
  const allowed=kind==='block'?['fade','rise','draw']:kind==='bar'?['rise','fade']:['slice','heatmap','box','funnel'].includes(kind)?['fade']:['draw','fade'];
  tracks.push({key,name,kind,enabled:saved.enabled!==false,effect:allowed.includes(saved.effect)?saved.effect:allowed[0]});
 };
 if(project.infographic){for(const block of project.infographic.blocks||[]){
  if(block.kind==='text'&&!String(block.body||'').replaceAll('{{title}}',project.title||'').replaceAll('{{subtitle}}',project.subtitle||'').trim())continue;
  if(block.kind==='wordcloud'){
   const infographic=typeof InfographicStudio!=='undefined'?InfographicStudio:require('./infographics.js');
   const normalized=infographic.normalize(project.infographic).blocks.find(item=>item.id===block.id);
   if(!normalized)continue;
   const words=infographic.cloud(project,normalized);
   wordLayouts.set(block.id,words);
   for(const word of words){
    add('word:'+block.id+':'+word.index,(block.title||'Words')+' · '+word.word,'block');
   }
  }
  else if(block.kind==='flow'){
   const infographic=typeof InfographicStudio!=='undefined'?InfographicStudio:require('./infographics.js');
   const {edges=[]}=infographic.flowData(project,block);
   for(const edge of edges)add(infographic.flowKey(block.id,edge),edge.source+' → '+edge.target,'line');
  }
  else if(block.kind==='chart'&&block.animateChart&&chartBuildTypes.includes(block.chartType)){
   const infographic=typeof InfographicStudio!=='undefined'?InfographicStudio:require('./infographics.js');
   const columns=infographic.panelColumns(project,block);
   const panelData=typeof chartPanelData==='function'?chartPanelData:require('./category-layout.js').chartPanelData;
   const nested=chartBuildPlan({...project,...block.chartOptions,...panelData(project,block,columns),infographic:null,type:block.chartType,
    motionElements:{},motionElementOrder:[]});
   for(const track of nested.tracks)add('panel:'+block.id+':'+track.key,(block.title||'Chart')+' · '+track.name,track.kind);
  }else add('block:'+block.id,block.title||block.kind,'block');
 }}
 else if(['pie','donut'].includes(project.type)){
  if(!project.rows.some(row=>row[1]<0))project.rows.forEach((row,index)=>{
   if(Number.isFinite(row[1])&&row[1]>0)add('slice:'+index,row[0],'slice');
  });
 }
 else if(project.type==='funnel'){
  funnelStageFractions(project.rows).forEach((fraction,index)=>{
   if(fraction>0)add('funnel:'+index,project.rows[index][0],'funnel');
  });
 }
 else if(project.type==='histogram'){
  const calculateBins=typeof histogramBins==='function'?histogramBins:require('./statistics.js').histogramBins;
  const {bins}=calculateBins(project,project.rows.map(row=>row[1]).filter(Number.isFinite));
  bins.forEach(({lower,upper,count},index)=>{
   if(count)add('histogram:'+index,'Bin '+(index+1)+' · '+lower+' to '+upper,'bar');
  });
 }
 else if(project.type==='box'){
  const calculate=typeof chartBoxStatistics==='function'?chartBoxStatistics:require('./statistics.js').chartBoxStatistics;
  const visibleParts=typeof boxPlotVisibleParts==='function'?boxPlotVisibleParts:require('./statistics.js').boxPlotVisibleParts;
  const readRange=typeof axisRange==='function'?axisRange:require('./statistics.js').axisRange;
  const range=readRange(project.valueMin,project.valueMax);
  project.headers.slice(1).forEach((name,index)=>{
   const stats=calculate(project.rows.map(row=>row[index+1]));
   if(!stats)return;
   const visible=visibleParts(stats,range);
   if(visible.box)add('box:'+index,name+' · Box and whiskers','box');
   if(visible.outliers.length)add('box-flags:'+index,name+' · Flagged observations','box');
  });
 }
 else if(project.type==='heatmap'){
  project.headers.slice(1).forEach((name,index)=>{
   if(project.rows.some(row=>Number.isFinite(row[index+1])))add('heatmap:'+index,name,'heatmap');
  });
 }
 else if(project.type==='waterfall'){
  const readOpening=typeof waterfallOpeningValue==='function'?waterfallOpeningValue:require('./statistics.js').waterfallOpeningValue;
  const hasOpening=readOpening(project)!==null;
  if(hasOpening)add('waterfall-opening','Opening balance','bar');
  project.rows.forEach((row,index)=>{
   if(Number.isFinite(row[1]))add('bar:'+index+':0',row[0],'bar');
  });
  if(project.waterfallTotal&&(hasOpening||project.rows.some(row=>Number.isFinite(row[1]))))add('waterfall-total','Closing total','bar');
 }
 else if(['bar','horizontal','stacked','normalized','combo'].includes(project.type)){
  project.rows.forEach((row,i)=>{
   if(project.type==='normalized'&&(row.slice(1).some(v=>v<0)||!row.slice(1).some(v=>v>0)))return;
   row.slice(1).forEach((value,j)=>{if(Number.isFinite(value)&&(project.type!=='combo'||j===0))add('bar:'+i+':'+j,row[0]+' · '+project.headers[j+1],'bar')});
  });
 }
 if(!project.infographic&&['line','step','area','combo'].includes(project.type))project.headers.slice(1).forEach((name,j)=>{
  if((project.type!=='combo'||j>0)&&project.rows.some(row=>Number.isFinite(row[j+1])))add('line:'+j,name,'line');
 });
 const order=Array.isArray(project.motionElementOrder)?project.motionElementOrder:[];
 const rank=new Map(order.map((key,index)=>[key,index]));
 tracks.sort((a,b)=>(rank.get(a.key)??Infinity)-(rank.get(b.key)??Infinity));
 let step=0;
 for(const track of tracks){track.step=track.enabled?(project.motionSequence==='together'?0:step++):-1}
 // Automatic cascade starts the next entrance 35% into the previous
 // one. A click build must retain a separate stop for each active item.
 if(project.motionSequence==='cascade'&&project.motionTrigger!=='click'&&step>1){
  const units=1+(step-1)*.35;
  for(const track of tracks)if(track.enabled){track.start=track.step*.35;track.units=units}
 }
 return {tracks,wordLayouts,steps:project.motionSequence==='together'?(tracks.some(t=>t.enabled)?1:0):step};
}
// Resolve how far one step has progressed at the current playhead position.
// Translate overall progress into progress for one item. Test before its start, midway through and after completion.
function chartBuildFraction(track,progress,steps,key=[.5,.5]){
 if(!track.enabled||progress>=1)return 1;
 const local=Math.max(0,Math.min(1,progress*(track.units??steps)-(track.start??track.step)));
 const [time,value]=key;
 return local<=time?local*value/time:value+(local-time)*(1-value)/(1-time);
}
function chartBuildDuration(project){
 const duration=Math.max(.1,Math.min(12,Number(project.motionDuration)||1.5));
 if(project.motion!=='build')return duration;
 const plan=chartBuildPlan(project);
 const units=plan.tracks.find(t=>t.enabled)?.units??Math.max(1,plan.steps);
 return Math.round(duration*units*100000)/100000;
}
// Generate the SVG used for partial reveals during playback.
function chartBuildMarkup(content,plan,key,geometry,progress,animated,easing,duration){
 const track=plan.tracks.find(item=>item.key===key);
 if(!track?.enabled)return content;
 const fraction=progress===null?1:chartBuildFraction(track,progress,plan.steps,easing);
 const label=geometry.labelAt!==undefined;
 const effect=label?'label':track.effect;
 const base=geometry.base||0,axis=geometry.axis||'y';
 const x=geometry.x||0,y=geometry.y||0,width=geometry.width||0,height=geometry.height||0;
 const id='cfBuild-'+key.replaceAll(':','-');
 let attributes=' data-build-key="'+key+'" data-build-effect="'+effect+'"';
 let style='';
 const timing='animation-duration:'+duration+'s;animation-delay:'+((track.start??track.step)*duration)+'s;animation-fill-mode:both;animation-timing-function:'+(geometry.ease||'linear(0 0%,'+easing[1]+' '+(easing[0]*100)+'%,1 100%)')+';';
 if(effect==='rise'){
  attributes+=' data-build-base="'+base+'" data-build-axis="'+axis+'"';
  attributes+=' transform="'+(axis==='x'?'translate('+base+' 0) scale('+fraction+' 1) translate('+(-base)+' 0)':'translate(0 '+base+') scale(1 '+fraction+') translate(0 '+(-base)+')')+'" opacity="'+(fraction>0?1:0)+'"';
  if(animated)style=timing+'transform-box:view-box;transform-origin:'+(axis==='x'?base+'px 0px':'0px '+base+'px')+';animation-name:'+(axis==='x'?'cf-build-x':'cf-build-y')+';';
 }else if(effect==='draw'){
  attributes+=' data-build-width="'+width+'"';
  const wipeStyle=animated?' style="'+timing+'animation-name:cf-build-draw;--build-width:'+width+'px"':'';
  content='<defs><clipPath id="'+id+'"><rect class="build-wipe" x="'+x+'" y="'+y+'" width="'+(width*fraction)+'" height="'+height+'"'+wipeStyle+'/></clipPath></defs><g clip-path="url(#'+id+')">'+content+'</g>';
 }else{
  const at=label?geometry.labelAt:0;
  const opacity=label?Math.max(0,Math.min(1,(fraction-at)/Math.max(.02,1-at))):fraction;
  attributes+=' opacity="'+opacity+'"'+(label?' data-build-label-at="'+at+'"':'');
  if(animated)style=timing+'animation-name:cf-build-fade;';
 }
 if(style)attributes+=' style="'+style+'"';
 return '<g'+attributes+'>'+content+'</g>';
}
// Apply the same timing plan to a rendered chart.
function applyChartBuildPlan(root,plan,progress,easing){
 const tracks=new Map(plan.tracks.map(track=>[track.key,track]));
 for(const node of root.querySelectorAll('[data-build-key]')){
  const track=tracks.get(node.dataset.buildKey);if(!track)continue;
  const fraction=chartBuildFraction(track,progress,plan.steps,easing);
  const effect=node.dataset.buildEffect;
  if(effect==='rise'){
   const base=Number(node.dataset.buildBase);
   node.setAttribute('transform',node.dataset.buildAxis==='x'?'translate('+base+' 0) scale('+fraction+' 1) translate('+(-base)+' 0)':'translate(0 '+base+') scale(1 '+fraction+') translate(0 '+(-base)+')');
   node.setAttribute('opacity',fraction>0?'1':'0');
  }else if(effect==='draw')node.querySelector('.build-wipe')?.setAttribute('width',Number(node.dataset.buildWidth)*fraction);
  else {const at=Number(node.dataset.buildLabelAt)||0;node.setAttribute('opacity',effect==='label'?Math.max(0,Math.min(1,(fraction-at)/Math.max(.02,1-at))):fraction)}
 }
}
const chartBuildCss='@keyframes cf-build-y{0%{transform:scaleY(0);opacity:0}.001%{opacity:1}100%{transform:scaleY(1);opacity:1}}@keyframes cf-build-x{0%{transform:scaleX(0);opacity:0}.001%{opacity:1}100%{transform:scaleX(1);opacity:1}}@keyframes cf-build-draw{from{width:0}to{width:var(--build-width)}}@keyframes cf-build-fade{from{opacity:0}to{opacity:1}}@media(prefers-reduced-motion:reduce){[data-build-key],.build-wipe{animation:none!important}}';
if(typeof module!=='undefined')module.exports={chartBuildPlan,chartBuildFraction,chartBuildDuration,chartBuildMarkup};

// Treat model output as data. Resolve one-based track numbers against the
// displayed order once, then store stable keys as if the user moved each row.
function planMotionCues(project,script){
 const {tracks}=chartBuildPlan(project);
 if(!tracks.length||typeof script!=='string'||script.length>2000)throw Error('This visual has no available animation tracks.');
 const order=[],elements={...project.motionElements},seen=new Set();
 for(const token of script.split(',')){
  const match=/^(\*|[1-9]\d{0,3}):(fade|rise|draw|off|default)$/.exec(token.trim());
  if(!match)throw Error('Invalid animation cue. No changes were applied.');
  const selected=match[1]==='*'?tracks.filter(t=>!seen.has(t.key)):[tracks[Number(match[1])-1]];
  for(const track of selected){
   if(!track||seen.has(track.key))throw Error('The animation refers to an unavailable or repeated element.');
   const effect=match[2];
   if(effect==='rise'&&!['bar','block'].includes(track.kind)||effect==='draw'&&!['line','block'].includes(track.kind))
    throw Error('The requested animation does not fit '+track.name+'.');
   seen.add(track.key);order.push(track.key);
   elements[track.key]=effect==='off'?{...elements[track.key],enabled:false}:
    {enabled:true,effect:effect==='default'?(track.kind==='bar'?'rise':track.kind==='line'?'draw':'fade'):effect};
  }
 }
 return {motion:'build',motionElements:elements,motionElementOrder:order.concat(tracks.filter(t=>!seen.has(t.key)).map(t=>t.key))};
}
if(typeof module!=='undefined')module.exports.planMotionCues=planMotionCues;
