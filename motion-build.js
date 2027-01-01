const chartBuildTypes=['bar','horizontal','stacked','normalized','line','step','area','combo','pie','donut','waterfall','heatmap','histogram','box','funnel'];
function funnelStageFractions(rows){
 const values=rows.map(row=>row[1]);
 if(values.some(value=>value<0))return [];
 const peak=Math.max(0,...values.filter(Number.isFinite));
 return peak?values.map(value=>Number.isFinite(value)&&value>0?value/peak:0):[];
}
// Assign reveal steps to chart elements before playback begins.
// Separate the order of appearance from the playback clock. The same plan can be sampled during preview or export.
// Each waypoint is a displacement in SVG slide units from the object's
// authored position. Never treat supplied strings as SVG or CSS commands.
function motionRoute(points,straight=false){
 if(!Array.isArray(points)||points.length<2||points.length>20||
    !points.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&Math.abs(v)<=1600)))return null;
 // Sample a Catmull–Rom curve, then index by cumulative distance. This
 // avoids sudden speed changes between widely and closely spaced points.
 const samples=[[0,...points[0]]];
 let distance=0;
 const last=points.length-1,loop=last>2&&points[0].every((v,k)=>v===points[last][k]);
 for(let i=0;i<last;i++){
  const a=points[i-1]||points[loop?last-1:0],b=points[i],c=points[i+1],d=points[i+2]||points[loop?1:last];
  const steps=straight?1:20;
  for(let j=1;j<=steps;j++){
   const t=j/steps;
   const [x,y]=b.map((v,k)=>straight?c[k]:v+.5*t*((c[k]-a[k])+t*((2*a[k]-5*v+4*c[k]-d[k])+t*(3*(v-c[k])+d[k]-a[k]))));
   const prev=samples.at(-1);
   distance+=Math.hypot(x-prev[1],y-prev[2]);
   if(distance>prev[0])samples.push([distance,x,y]);
  }
 }
 if(!distance)return null;
 return samples.map(([s,x,y])=>[s/distance,x,y]);
}
// Also embedded in click-through HTML exports. Keep this function standalone.
function motionOffset(samples,t){
 let lo=0,hi=samples.length-1;
 while(hi-lo>1){const m=(lo+hi)>>1;if(samples[m][0]<t)lo=m;else hi=m}
 const a=samples[lo],b=samples[hi],f=Math.min(1,Math.max(0,(t-a[0])/(b[0]-a[0])));
 return [1,2].map(k=>Math.round((a[k]+(b[k]-a[k])*f)*1000)/1000);
}
function chartBuildPlan(project,includeExtras=false){
 const tracks=[],wordLayouts=new Map();

 const add=(key,name,kind,extra=false)=>{
  const saved=project.motionElements?.[key]||{};
  const allowed=kind==='block'?['fade','rise','draw']:kind==='bar'?['rise','fade']:['slice','heatmap','box','funnel'].includes(kind)?['fade']:['draw','fade'];
  const route=saved.effect==='path'?motionRoute(saved.points,saved.straight):null;
  tracks.push({key,name,kind,enabled:extra?saved.enabled===true:saved.enabled!==false,
   ...(route?{effect:'path',route}:{effect:allowed.includes(saved.effect)?saved.effect:allowed[0]})});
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
   const panelProject=block.localTable?{...project,...block.localTable,categoryOrder:[]}:project;
   const columns=infographic.panelColumns(panelProject,block);
   const panelData=typeof chartPanelData==='function'?chartPanelData:require('./category-layout.js').chartPanelData;
   const nested=chartBuildPlan({...panelProject,...block.chartOptions,...panelData(panelProject,block,columns),infographic:null,type:block.chartType,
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
 // Titles and overlays stay static until selected. Do not add their
 // steps to the default animation or shift existing cue numbers.
 const extra=(key,name)=>{if(includeExtras||project.motionElements?.[key])add(key,name,'block',true)};
 if(project.readout?.enabled)for(const key of ['value','caption','change'])extra('readout:'+key,'Comparison '+key);
 if(!project.infographic){
  if(project.title)extra('heading:title','Chart title');
  if(project.subtitle)extra('heading:subtitle','Chart subtitle');
 }
 for(const o of project.overlays||[])if(/^overlay-[a-z0-9-]{1,72}$/i.test(o.id))
  extra('overlay:'+o.id,'Overlay · '+(o.text||o.type));
 const order=Array.isArray(project.motionElementOrder)?project.motionElementOrder:[];
 const rank=new Map(order.map((key,index)=>[key,index]));
 tracks.sort((a,b)=>(rank.get(a.key)??Infinity)-(rank.get(b.key)??Infinity));
 // Explicit cue timing uses seconds, not array indexes. A click starts a
 // group; "with" uses the preceding start and "after" its end. Groups
 // cannot overlap the next click. Legacy projects retain uniform timing.
 const active=tracks.filter(t=>t.enabled);
 if(active.some(t=>{const s=project.motionElements?.[t.key];return s&&('begin' in Object(s)||'seconds' in Object(s)||'delay' in Object(s))})){
  let group=-1,base=0,end=0,previous=null;
  const ends=[],duration=Math.max(.1,Math.min(12,Number(project.motionDuration)||1.5));
  for(const t of active){
   const s=project.motionElements?.[t.key]||{};
   const begin=['with','after','click'].includes(s.begin)?s.begin:'default';
   const separate=!previous||begin==='click'||begin==='default'&&project.motionSequence!=='together'&&(project.motionTrigger==='click'||project.motionSequence!=='cascade');
   if(separate){group++;base=end}
   const offset=separate?base:begin==='after'?previous.start+previous.seconds:
    begin==='default'&&project.motionSequence==='cascade'?previous.start+previous.seconds*.35:previous.start;
   t.seconds=Number.isFinite(s.seconds)&&s.seconds>=.1&&s.seconds<=12?s.seconds:duration;
   t.delay=Number.isFinite(s.delay)&&s.delay>=0&&s.delay<=12?s.delay:0;
   t.begin=begin;t.step=group;t.start=offset+t.delay;t.cueDelay=t.start-base;
   end=Math.max(end,t.start+t.seconds);ends[group]=end;previous=t;
  }
  for(const t of active)t.units=end;
  return {tracks,wordLayouts,steps:ends.length,seconds:end,stops:[0,...ends.map(x=>x/end)]}
 }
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
 const local=Math.max(0,Math.min(1,(progress*(track.units??steps)-(track.start??track.step))/(track.seconds??1)));
 const [time,value]=key;
 return local<=time?local*value/time:value+(local-time)*(1-value)/(1-time);
}
function chartBuildDuration(project){
 const duration=Math.max(.1,Math.min(12,Number(project.motionDuration)||1.5));
 if(project.motion!=='build')return duration;
 const plan=chartBuildPlan(project);
 if(plan.seconds)return Math.round(plan.seconds*100000)/100000;
 const units=plan.tracks.find(t=>t.enabled)?.units??Math.max(1,plan.steps);
 return Math.round(duration*units*100000)/100000;
}
// The SVG renderer can ask for the same track thousands of times, once
// per mark or label. Copy only this render's plan, preserving the original
// track order and first-match lookup (including path-animation numbering).
// The index belongs to this temporary rendering plan, not a global cache.
const renderTrackIndexKey=Symbol('renderTrackIndex');
function indexChartBuildPlanForRender(plan){
 if(!plan||plan[renderTrackIndexKey])return plan;
 const index=new Map();
 plan.tracks.forEach((track,i)=>{if(!index.has(track.key))index.set(track.key,{track,index:i})});
 return {...plan,[renderTrackIndexKey]:index};
}
// Generate the SVG used for partial reveals during playback.
function chartBuildMarkup(content,plan,key,geometry,progress,animated,easing,duration){
 const index=plan[renderTrackIndexKey],slot=index?.get(key);
 const track=index?slot?.track:plan.tracks.find(item=>item.key===key);
 if(!track?.enabled)return content;
 const fraction=progress===null?1:chartBuildFraction(track,progress,plan.steps,easing);
 const label=geometry.labelAt!==undefined;
 const effect=track.route?'path':label?'label':track.effect;
 const base=geometry.base||0,axis=geometry.axis||'y';
 const x=geometry.x||0,y=geometry.y||0,width=geometry.width||0,height=geometry.height||0;
 const id='cfBuild-'+key.replaceAll(':','-');
 let attributes=' data-build-key="'+key+'" data-build-effect="'+effect+'"';
 let style='';
 const timing='animation-duration:'+(track.seconds??duration)+'s;animation-delay:'+(track.seconds?track.start:(track.start??track.step)*duration)+'s;animation-fill-mode:both;animation-timing-function:'+(geometry.ease||'linear(0 0%,'+easing[1]+' '+(easing[0]*100)+'%,1 100%)')+';';
 if(effect==='path'){
  const offset=motionOffset(track.route,fraction);
  attributes+=' transform="translate('+offset.join(' ')+')"';
  if(animated){
   // Export sampled translations with the same easing and start delay as
   // the live playhead. IDs contain only the track number, never model text.
   const name='cf-route-'+(slot?.index??plan.tracks.indexOf(track));
   const frames=Array.from({length:61},(_,i)=>(i*100/60)+'%{transform:translate('+motionOffset(track.route,chartBuildFraction({enabled:true,step:0},i/60,1,easing)).join('px,')+'px)}').join('');
   content='<style>@keyframes '+name+'{'+frames+'}</style>'+content;
   style=timing.split('animation-timing-function:')[0]+'animation-timing-function:linear;animation-name:'+name+';';
  }
 }else if(effect==='rise'){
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
  if(effect==='path'&&track.route){
   node.setAttribute('transform','translate('+motionOffset(track.route,fraction).join(' ')+')');
  }else if(effect==='rise'){
   const base=Number(node.dataset.buildBase);
   node.setAttribute('transform',node.dataset.buildAxis==='x'?'translate('+base+' 0) scale('+fraction+' 1) translate('+(-base)+' 0)':'translate(0 '+base+') scale(1 '+fraction+') translate(0 '+(-base)+')');
   node.setAttribute('opacity',fraction>0?'1':'0');
  }else if(effect==='draw')node.querySelector('.build-wipe')?.setAttribute('width',Number(node.dataset.buildWidth)*fraction);
  else {const at=Number(node.dataset.buildLabelAt)||0;node.setAttribute('opacity',effect==='label'?Math.max(0,Math.min(1,(fraction-at)/Math.max(.02,1-at))):fraction)}
 }
}
const chartBuildCss='@keyframes cf-build-y{0%{transform:scaleY(0);opacity:0}.001%{opacity:1}100%{transform:scaleY(1);opacity:1}}@keyframes cf-build-x{0%{transform:scaleX(0);opacity:0}.001%{opacity:1}100%{transform:scaleX(1);opacity:1}}@keyframes cf-build-draw{from{width:0}to{width:var(--build-width)}}@keyframes cf-build-fade{from{opacity:0}to{opacity:1}}@media(prefers-reduced-motion:reduce){[data-build-key],.build-wipe{animation:none!important}}';
if(typeof module!=='undefined')module.exports={chartBuildPlan,chartBuildFraction,chartBuildDuration,chartBuildMarkup,indexChartBuildPlanForRender};

// Treat model output as data. Resolve one-based track numbers against the
// displayed order once, then store stable keys as if the user moved each row.
function planMotionCues(project,script,prompt=''){
 const {tracks}=chartBuildPlan(project,true);
 if(!tracks.length||typeof script!=='string'||script.length>2000)throw Error('This visual has no available animation tracks.');
 const order=[],elements={...project.motionElements},seen=new Set();
 for(const token of script.split(',')){
  const match=/^(\*|[1-9]\d{0,3}):(fade|rise|draw|off|default|(?:curve|line)\([0-9. ;+-]+\))$/.exec(token.trim());
  if(!match)throw Error('Invalid animation cue. No changes were applied.');
  const selected=match[1]==='*'?tracks.filter(t=>!seen.has(t.key)):[tracks[Number(match[1])-1]];
  for(const track of selected){
   if(!track||seen.has(track.key))throw Error('The animation refers to an unavailable or repeated element.');
   const effect=match[2];
   if(effect.includes('(')){
    const straight=effect.startsWith('line(');
    const points=effect.slice(effect.indexOf('(')+1,-1).split(';').map(p=>p.trim().split(/\s+/).map(Number));
    // A closed route starts at the current pose. Models sometimes emit
    // only destinations. Leave explicit entrances and open paths alone.
    const home=p=>p.length===2&&p[0]===0&&p[1]===0;
    if(points.length>=3&&/\b(square|loop|return|back to (the )?(start|origin|original))\b/i.test(prompt)&&!/\b(entrance|enter|from (the )?(left|right|top|bottom|outside))\b/i.test(prompt)){
     if(!home(points[0])&&home(points.at(-1)))points.unshift([0,0]);
     else if(home(points[0])&&!home(points.at(-1)))points.push([0,0]);
    }
    // Three collinear points cannot describe an arc. Bend the midpoint
    // perpendicular to the chord and retrace it on the return leg.
    if(!straight&&/\barc\b/i.test(prompt)&&points.length===3&&home(points[0])&&home(points[2])&&points[1].length===2){
     const [x,y]=points[1],mid=[x*.5+y*.2,y*.5-x*.2];
     points.splice(1,1,mid,[x,y],[...mid]);
    }
    if(!motionRoute(points,straight))throw Error('Use 2–20 distinct waypoints within 1,600 slide units.');
    elements[track.key]={enabled:true,effect:'path',points,straight};
    seen.add(track.key);order.push(track.key);continue;
   }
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

if(typeof module!=='undefined')Object.assign(module.exports,{motionRoute,motionOffset});
