// Editable, data-bound infographic documents. No external assets or runtime dependencies.
const InfographicStudio=(()=>{
 const formulas=typeof MetricFormulas!=='undefined'?MetricFormulas:typeof require==='function'?require('./metric-formulas.js'):null;
 const boxStats=typeof chartBoxStatistics==='function'?chartBoxStatistics:typeof require==='function'?require('./statistics.js').chartBoxStatistics:null;
 const pearson=typeof chartPearsonCorrelation==='function'?chartPearsonCorrelation:typeof require==='function'?require('./statistics.js').chartPearsonCorrelation:null;
 const chartColors=typeof chartPanelData==='function'?{chartPanelData,chartPointColor,chartSeriesColor,chartCategoryOrder}:require('./category-layout.js');
 const shapeTypes=['rectangle','ellipse','line','quarterCircle'];
 const kinds=['text','metric','chart','flow','timeline','wordcloud','image','shape'];
 const formats={portrait:1060,landscape:480,square:820};
 const maxBlocks=48;
 const cropFields=['x','y','width','height'];
 function validReferenceCrop(crop){
  return Boolean(crop&&cropFields.every(key=>Number.isFinite(crop[key])&&crop[key]>=0&&crop[key]<=100)&&
   crop.width>0&&crop.height>0&&crop.x+crop.width<=100+1e-8&&crop.y+crop.height<=100+1e-8);
 }
 const charts=['line','step','area','bar','horizontal','stacked','normalized','donut','pie','radar','radarFilled','waterfall','lollipop','heatmap','scatter','bubble','histogram','box','funnel','treemap','candlestick','ohlc','combo'];
 const operations=['value','difference','addition','ratio','percentage','formula'];
 const stats=['last','sum','average','minimum','maximum','count','change','growth'];
 const solarAverageTitle='Daily average (kWh)';
 const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
 const clamp=(v,min,max,fallback)=>Number.isFinite(Number(v))?Math.max(min,Math.min(max,Number(v))):fallback;
 const hex=(v,fallback)=>/^#[a-f0-9]{6}$/i.test(v||'')?v:fallback;
 function chartOptions(value){
  if(!value||typeof value!=='object')return {};
  const output={};
  const objects=['textStyles','legendStyles','legendNames','hiddenLegends','legendPositions','elementPositions','overlays','markers','motionElements','motionElementOrder','dataBases','pointColors','seriesColors','categoryColorSlots','categoryOrder'];
  const booleans=['grid','gridHorizontal','gridVertical','points','legend','dataLabels','showBases','showXAxis','showYAxis','waterfallTotal','scatterTrendline','scatterResiduals','histogramPercent','treemapManualOrder','compactPanel','comboSecondaryAxis'];
  const strings=['xTitle','yTitle','secondaryTitle','secondaryMin','secondaryMax','valueMin','valueMax','xMin','xMax','baseCaption','legendPosition','dataLabelPosition','dataLabelContent','dataLabelSize','dataLabelDensity','motionDuration','motionTrigger','motionSequence','motionKeyTime','motionKeyValue','heatmapLimit','histogramMin','histogramMax','waterfallOpening'];
  if(Number.isInteger(Number(value.histogramBinCount))&&Number(value.histogramBinCount)>0&&Number(value.histogramBinCount)<=40)output.histogramBinCount=Number(value.histogramBinCount);
  for(const [key,[min,max]] of Object.entries({barWidth:[.2,.9],axisLabelSize:[10,24],chartHeight:[320,480]})){
   const item=value[key];
   if(item===''){output[key]='';continue;}
   if(typeof item!=='number'&&typeof item!=='string')continue;
   const number=Number(item);
   if(number>=min&&number<=max&&(min<1||Number.isInteger(number)))output[key]=number;
  }
  for(const key of booleans)if(typeof value[key]==='boolean')output[key]=value[key];
  for(const key of strings)if(typeof value[key]==='string'||typeof value[key]==='number')output[key]=String(value[key]).slice(0,250);
  for(const key of ['color','background','gridColor'])if(/^#[a-f0-9]{6}$/i.test(value[key]||''))output[key]=value[key];
  if(['system','arial','verdana','trebuchet','georgia','times','courier'].includes(value.chartFont))output.chartFont=value.chartFont;
  if(['none','build','reveal','fade','stagger'].includes(value.motion))output.motion=value.motion;
  for(const key of objects)if(value[key]&&typeof value[key]==='object')output[key]=value[key];
  return output;
 }
 function decodeReferenceLineBreaks(infographic){
  if(!Array.isArray(infographic?.blocks))return infographic;
  let changed=false;
  const blocks=infographic.blocks.map(block=>{
   if(block?.kind!=='text'||typeof block.body!=='string')return block;
   const body=block.body.replace(/(?<!\\)\\(?:r\\n|n)/g,'\n');
   if(body===block.body)return block;
   changed=true;
   return {...block,body};
  });
  return changed?{...infographic,blocks}:infographic;
 }
 const minimumBlockWidth=(kind,shapeType)=>kind==='shape'&&shapeType==='line'?1:['image','shape'].includes(kind)?40:80;
 const minimumBlockHeight=(kind,shapeType)=>kind==='shape'&&shapeType==='line'?1:['chart','flow','timeline'].includes(kind)?80:kind==='metric'?40:20;
 function normalize(value){
  if(!value||!Array.isArray(value.blocks))return null;
  const format=Object.hasOwn(formats,value.format)?value.format:'portrait',height=formats[format],seen=new Set();
  const blocks=value.blocks.slice(0,maxBlocks).filter(b=>b&&kinds.includes(b.kind)).map((b,i)=>{
   let id=String(b.id||'block-'+i).replace(/[^a-z0-9_-]/gi,'').slice(0,40)||'block-'+i;if(seen.has(id))id+='-'+i;seen.add(id);
   const shapeType=shapeTypes.includes(b.shapeType)?b.shapeType:'rectangle';
   const shape=b.kind==='shape'?{shapeType,stroke:hex(b.stroke,null),
    strokeWidth:b.strokeWidth==null?null:clamp(b.strokeWidth,0,24,null),
    cornerRadius:b.cornerRadius==null?null:clamp(b.cornerRadius,0,100,null)}:{};
   const width=clamp(b.width,minimumBlockWidth(b.kind,shapeType),780,350),h=clamp(b.height,minimumBlockHeight(b.kind,shapeType),height-40,180);
   return {id,kind:b.kind,...shape,wordStyles:Array.isArray(b.wordStyles)?b.wordStyles.slice(0,100).map(w=>({word:String(w.word||'').slice(0,180),dx:clamp(w.dx,-780,780,0),dy:clamp(w.dy,-1000,1000,0),size:Number(w.size)>0?clamp(w.size,10,120,0):0,rotation:clamp(w.rotation,-180,180,0),color:hex(w.color,b.color||'#f5f5f5'),hidden:w.hidden===true})):[],chartOptions:chartOptions(b.chartOptions),title:String(b.title||'').slice(0,180),body:String(b.body||'').slice(0,2000),chartType:charts.includes(b.chartType)?b.chartType:'bar',chartSeries:Array.isArray(b.chartSeries)?[...new Set(b.chartSeries.filter(i=>Number.isInteger(i)&&i>0&&i<=8))]:[],series:Math.round(clamp(b.series,0,8,1)),stat:stats.includes(b.stat)?b.stat:'last',operation:operations.includes(b.operation)?b.operation:'value',formula:String(b.formula||'').slice(0,1000),completeRows:b.completeRows!==false,metricFormat:['percent','signed'].includes(b.metricFormat)?b.metricFormat:'number',secondarySeries:Math.round(clamp(b.secondarySeries,1,8,2)),x:clamp(b.x,16,804-width,32),y:clamp(b.y,16,height-h-24,32),width,height:h,fontWeight:b.fontWeight===400?400:b.fontWeight===700||b.body?.includes('{{title}}')?700:400,italic:b.italic===true,underline:b.underline===true,textAlign:['left','center','right'].includes(b.textAlign)?b.textAlign:'left',highlight:/^#[a-f0-9]{6}$/i.test(b.highlight||'')?b.highlight:null,fontSize:clamp(b.fontSize,10,88,b.kind==='metric'?42:b.kind==='text'?24:18),color:hex(b.color,'#f5f5f5'),fill:hex(b.fill,'#17191f'),transparentBackground:typeof b.transparentBackground==='boolean'?b.transparentBackground:b.kind==='text'||b.kind==='timeline'||b.kind==='image'&&Boolean(b.asset||b.body==='reference'),asset:/^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/]+=*$/i.test(b.asset||'')?b.asset:'',animateChart:b.animateChart===true,crop:validReferenceCrop(b.crop)?Object.fromEntries(cropFields.map(key=>[key,b.crop[key]])):{x:clamp(b.x,16,804-width,32)/820*100,y:clamp(b.y,16,height-h-24,32)/height*100,width:width/820*100,height:h/height*100},imageFit:b.imageFit==='contain'?'contain':'cover'};
  });
  return {format,blocks};
 }
 function sumValues(values){let sum=0,correction=0;for(const value of values){const next=sum+value;correction+=Math.abs(sum)>=Math.abs(value)?sum-next+value:value-next+sum;sum=next;}return sum+correction;}
 function aggregate(values,stat){
  if(stat==='count')return values.length;if(!values.length)return null;
  if(stat==='last')return values.at(-1);if(stat==='minimum')return Math.min(...values);if(stat==='maximum')return Math.max(...values);
  if(stat==='change')return values.length>1&&Number.isFinite(values.at(-1)-values[0])?values.at(-1)-values[0]:null;
  if(stat==='growth')return values.length>1&&values[0]>0&&Number.isFinite((values.at(-1)-values[0])/values[0]*100)?(values.at(-1)-values[0])/values[0]*100:null;
  const total=sumValues(values);if(Number.isFinite(total))return stat==='average'?total/values.length:total;
  if(stat!=='average')return null;const scale=Math.max(...values.map(Math.abs));return scale?sumValues(values.map(v=>v/scale))/values.length*scale:0;
 }
 function orderedAggregate(values,stat){if(['last','change','growth'].includes(stat)&&(!Number.isFinite(values.at(-1))||stat!=='last'&&!Number.isFinite(values[0])))return null;return aggregate(values.filter(Number.isFinite),stat);}
 function metric(project,block,rowIndex=null){
  const rows=rowIndex===null?project.rows:[project.rows[rowIndex]],operation=operations.includes(block.operation)?block.operation:'value',column=Math.max(1,block.series),secondary=Math.max(1,block.secondarySeries||2);
  if(operation==='formula')return formulas?.evaluate(block.formula,{...project,rows},{completeRows:block.completeRows!==false}).value??null;
  if(operation==='value')return orderedAggregate(rows.map(row=>row?.[column]),block.stat);
  const pairs=rows.map(row=>[row?.[column],row?.[secondary]]).filter(pair=>pair.every(Number.isFinite));
  if(operation==='ratio'||operation==='percentage'){
   if(!pairs.length)return null;const scale=Math.max(...pairs.flat().map(Math.abs));if(!scale)return null;
   const numerator=sumValues(pairs.map(pair=>pair[0]/scale)),denominator=sumValues(pairs.map(pair=>pair[1]/scale));if(denominator===0)return null;
   const value=numerator/denominator*(operation==='percentage'?100:1);return Number.isFinite(value)?value:null;
  }
  const values=rows.map(row=>Number.isFinite(row?.[column])&&Number.isFinite(row?.[secondary])?(operation==='difference'?row[column]-row[secondary]:row[column]+row[secondary]):null);if(values.some(v=>v!==null&&!Number.isFinite(v)))return null;return orderedAggregate(values,block.stat);
 }
 function metricNotes(project){
  const notes=[],seen=new Set();for(const b of project.infographic?.blocks||[]){if(b.kind!=='metric')continue;if(b.operation==='formula'){const result=formulas?.evaluate(b.formula,project,{completeRows:b.completeRows!==false});if(result?.error)notes.push((b.title||'Metric')+' needs a valid formula: '+result.error);else if(result&&result.used<result.total)notes.push((b.title||'Metric')+(b.completeRows!==false?' uses '+result.used+' of '+result.total+' rows complete across '+result.references.map(r=>r.name).join(', ')+'.':' calculates each column from its available values.'));continue;}const two=b.operation&&b.operation!=='value',columns=two?[Math.max(1,b.series),b.secondarySeries||2]:[Math.max(1,b.series)],complete=row=>columns.every(c=>Number.isFinite(row?.[c])),used=project.rows.filter(complete).length,total=project.rows.length,names=columns.map(c=>project.headers[c]||'missing column').join(' and ');let note='';
   if(['last','change','growth'].includes(b.stat)&&!['ratio','percentage'].includes(b.operation)&&(!complete(project.rows.at(-1))||b.stat!=='last'&&!complete(project.rows[0])))note=(b.title||'Metric')+' is unavailable because an endpoint is missing '+names+'.';
   else if(used<total){const key=columns.join(':');if(seen.has(key))continue;seen.add(key);note=(b.title||'Metric')+' uses '+used+' of '+total+' rows with '+names+' values.';}
   if(note)notes.push(note);
  }return notes;
 }
 function metricText(project,block,rowIndex=null){const value=metric(project,block,rowIndex);return number(value,block.metricFormat==='signed',project.decimals)+(value!==null&&(block.operation==='formula'?block.metricFormat==='percent':block.operation==='percentage'||block.stat==='growth'&&!['ratio'].includes(block.operation))?'%':'');}
 const number=(value,signed=false,decimals=2,notation=Math.abs(value)>=1000000?'compact':'standard')=>Number.isFinite(value)?new Intl.NumberFormat('en',{maximumFractionDigits:Number.isInteger(decimals)&&decimals>=0&&decimals<=8?decimals:2,notation,signDisplay:signed?'exceptZero':'negative'}).format(value):'—';
 function scatterCorrelationText(project,block){
  const points=[];
  for(const row of project.rows){
   const rawX=row?.[0],y=row?.[Math.max(1,block.series)];
   const x=(typeof rawX==='string'&&rawX.trim()||typeof rawX==='number')?Number(rawX):NaN;
   if(Number.isFinite(x)&&Number.isFinite(y))points.push([x,y]);
  }
  const correlation=pearson?.(points)??null;
  const count=points.length;
  const estimate=correlation===null?'Undefined':number(correlation,false,project.decimals);
  let reason='';
  if(correlation===null){
   if(count<2)reason=' (needs two pairs)';
   else {
    const constantX=points.every(([x])=>x===points[0][0]);
    const constantY=points.every(([,y])=>y===points[0][1]);
    reason=constantX&&constantY?' (constant X and Y)':constantX?' (constant X values)':constantY?' (constant Y values)':' (numerical limit)';
   }
  }
  return 'Pearson r = '+estimate+reason+'\n'+count+' paired '+(count===1?'observation':'observations')+' · full sample';
 }
 function leadingContributionText(project,block,foodRescue){
  const rows=project.rows.filter(row=>Number.isFinite(row[block.series]));
  if(rows.some(row=>row[block.series]<0))return foodRescue?'Recovered weights must be nonnegative.':'Trip counts must be nonnegative.';
  const total=sumValues(rows.map(row=>row[block.series]));
  if(!Number.isFinite(total)||total<=0)return foodRescue?'No positive weight recorded.':'No positive trip total to compare.';
  const largest=Math.max(...rows.map(row=>row[block.series]));
  const leaders=rows.filter(row=>row[block.series]===largest);
  const names=leaders.slice(0,2).map(row=>row[0]).join(', ')+(leaders.length>2?' + '+(leaders.length-2)+' more':'');
  const label=leaders.length>1?'Joint leaders: ':foodRescue?'Leading source: ':'Leading mode: ';
  const share=number(100*(largest/total),false,project.decimals)+'%';
  if(!foodRescue)return label+names+' ('+share+(leaders.length>1?' each':'')+')';
  return label+names+'\n'+number(largest,false,project.decimals)+' kg · '+share+' of recorded weight'+(leaders.length>1?' each':'');
 }
 function foodRescueCoverage(project,block){
  const total=project.rows.length,recorded=project.rows.filter(row=>Number.isFinite(row[block.series])).length;
  const coverage=recorded===total?'':'Weights recorded for '+recorded+' of '+total+' sources. Blanks are excluded. ';
  return coverage+'Rectangle area shows the share of recorded weight. Only positive weights have rectangles.';
 }
 function intakeDropOffText(project,block){
  const {rows}=project,column=Math.max(1,block.series),total=Math.max(0,rows.length-1);
  const isCount=value=>Number.isSafeInteger(value)&&value>=0;
  let comparable=0,largest=null,ties=0;
  for(let index=1;index<rows.length;index++){
   const previous=rows[index-1][column],current=rows[index][column];
   if(!isCount(previous)||!isCount(current)||current>previous)continue;
   comparable++;
   const loss=previous-current;
   if(loss<=0)continue;
   if(!largest||loss>largest.loss){largest={index,loss,rate:100*(loss/previous)};ties=1;}
   else if(loss===largest.loss)ties++;
  }
  const stage=index=>String(rows[index][0]??'').trim()||'Stage '+(index+1);
  const finding=largest?'Largest drop-off by count: '+stage(largest.index-1)+' → '+stage(largest.index)
   +'\n'+number(largest.loss)+(largest.loss===1?' person':' people')+' · '+number(largest.rate,false,project.decimals)+'% of the prior stage'+(ties>1?' · First of '+ties+' tied transitions':'')
   :comparable?'No drop-off in comparable stages.':'Drop-off unavailable. A pair of adjacent stages needs valid counts.';
  const scope=comparable<total?'Compared '+comparable+' of '+total+' transitions. Skipped missing, invalid, or rising counts.'
   :largest?'Full cohort.':'';
  return [finding,scope].filter(Boolean).join('\n');
 }
 function budgetDriverText(project,block){
  const actual=Math.max(1,block.series),budget=block.secondarySeries;
  let largest=0,matched=false;
  const leaders=[];
  for(const row of project.rows){
   if(!Number.isFinite(row[actual])||!Number.isFinite(row[budget]))continue;
   matched=true;
   const difference=row[actual]-row[budget];
   if(!Number.isFinite(difference))return 'Largest positive variance unavailable';
   if(difference<=0||difference<largest)continue;
   if(difference>largest){largest=difference;leaders.length=0;}
   leaders.push(row[0]);
  }
  if(!leaders.length)return matched?'No positive variance':'No categories with both values';
  const formatted=number(largest,true,project.decimals);
  const names=leaders.slice(0,2).join(', ')+(leaders.length>2?' and '+(leaders.length-2)+' more':'');
  return 'Largest positive variance: '+names+' ('+formatted+(leaders.length>1?' each':'')+')';
 }
 function budgetCoverage(project,block){
  const actual=Math.max(1,block.series),budget=block.secondarySeries;
  const actualName=project.headers[actual]||'Actual',budgetName=project.headers[budget]||'Budget';
  const groups=[{label:'actual',name:actualName,rows:[]},{label:'budget',name:budgetName,rows:[]},{label:'both',name:'both values',rows:[]}];
  let paired=0;
  project.rows.forEach((row,index)=>{
   const hasActual=Number.isFinite(row?.[actual]),hasBudget=Number.isFinite(row?.[budget]);
   if(hasActual&&hasBudget){paired++;return;}
   const group=groups[hasActual?1:hasBudget?0:2];
   group.rows.push(String(row?.[0]??'').trim().replace(/\s+/g,' ')||'Row '+(index+1));
  });
  const total=project.rows.length;
  if(paired===total)return {text:'Variance = '+actualName+' − '+budgetName+' for categories with both values.'};
  const missing=groups.filter(group=>group.rows.length);
  const coverage='Variance uses '+paired+' of '+total+' categories.';
  const compact=missing.map(({label,rows})=>{
   const name=Array.from(rows[0]);
   const first=name.length>15?name.slice(0,14).join('')+'…':name.join('');
   return label+' ('+first+(rows.length>1?' +'+(rows.length-1):'')+')';
  }).join(' · ');
  const detail=missing.map(({name,rows})=>'Missing '+name+': '+rows.join(', ')).join('. ');
  return {text:coverage+' Missing '+compact,detail:coverage+' '+detail+'.'};
 }
 function metricDisplay(project,block,rowIndex=null){
  const scope=rowIndex===null?project:{...project,rows:project.rows.slice(rowIndex,rowIndex+1)};
  const result=block.operation==='formula'?formulas.evaluate(block.formula,scope,{completeRows:block.completeRows}):null;
  const value=result?number(result.value,block.metricFormat==='signed',project.decimals)+(result.value!==null&&block.metricFormat==='percent'?'%':''):metricText(project,block,rowIndex);
  const recovery=block.id==='weighted-recovery';
  const showBase=result?.base!==undefined&&block.completeRows&&(recovery||block.metricFormat==='percent'&&/^rate-[1-3]$/.test(block.id));
  const base=showBase?(recovery?number(result.base)+' incidents included':(rowIndex===null?'Overall base: ':'Selected base: ')+number(result.base)):'';
  const partial=result&&!result.error&&block.completeRows&&result.used<result.total;
  const coverage=partial?(showBase?'':'Overall: ')+result.used+' of '+result.total+(recovery?' months':showBase?(result.total===1?' cohort':' cohorts'):' rows'):'';
  return {value,base,coverage};
 }
 function lines(text,width,size){
  const output=[];for(const paragraph of String(text).split('\n')){let line='';for(const word of paragraph.split(/\s+/)){if(line&&(line.length+word.length)*size*.52>width){output.push(line);line='';}line+=(line?' ':'')+word;}output.push(line);}return output;
 }
 function text(text,x,y,width,size,color,weight=400,height=Infinity){while(size>10&&lines(text,width,size).length*size*1.3>height)size=Math.max(10,size-1);return lines(text,width,size).slice(0,Math.max(1,Math.floor(height/(size*1.3)))).map((line,i)=>'<text x="'+x+'" y="'+(y+i*size*1.3)+'" font-size="'+size+'" fill="'+color+'" font-weight="'+weight+'">'+esc(line)+'</text>').join('');}
 function cloud(project,b){
  const series=Math.max(1,b.series),styles=new Map();
  for(const style of b.wordStyles||[])if(!styles.has(style.word))styles.set(style.word,style);
  const items=project.rows.map((row,index)=>({word:String(row[0]??''),weight:row[series],index}))
   .filter(item=>item.word.trim()&&Number.isFinite(item.weight)&&item.weight>0&&!styles.get(item.word)?.hidden)
   .sort((a,b)=>b.weight-a.weight).slice(0,100);
  const max=items[0]?.weight||1,placed=[];
  const innerWidth=Math.max(40,b.width-32),innerHeight=Math.max(30,b.height-52);
  for(const item of items){
   const style=styles.get(item.word)||{};
   let size=style.size||Math.max(12,b.fontSize*(.3+.7*Math.sqrt(item.weight/max))),found=null;
   for(let shrink=0;shrink<9&&!found;shrink++,size*=.85){const w=item.word.length*size*.58+10,h=size*1.15+6;for(let t=0;t<2400;t++){const angle=t*.42,r=Math.sqrt(t/2400),x=innerWidth/2+Math.cos(angle)*r*innerWidth*.7,y=innerHeight/2+Math.sin(angle)*r*innerHeight*.7;const box={x:x-w/2,y:y-h/2,w,h};if(box.x<0||box.y<0||box.x+w>innerWidth||box.y+h>innerHeight||placed.some(p=>box.x<p.x+p.w&&box.x+w>p.x&&box.y<p.y+p.h&&box.y+h>p.y))continue;found={...box,size};break;}if(found)break;}
   if(!found)continue;placed.push(found);item.x=b.x+16+found.x+found.w/2+(style.dx||0);item.y=b.y+40+found.y+found.h*.73+(style.dy||0);item.size=found.size;item.color=style.color||b.color;item.rotation=style.rotation||0;
  }
  return items.filter(w=>Number.isFinite(w.x));
 }
 function flowData(project){
  if(new Set(project.rows.map(row=>row[0])).size!==project.rows.length||new Set(project.headers.slice(1)).size!==project.headers.length-1||project.rows.some(row=>row.slice(1).some((v,i)=>v>0&&row[0]===project.headers[i+1])))return {error:'Use unique node names and no self-loops.'};
  const names=[...new Set([...project.rows.map(row=>row[0]),...project.headers.slice(1)])],edges=[];
  project.rows.forEach((row,r)=>row.slice(1).forEach((value,s)=>{if(Number.isFinite(value)&&value>0&&row[0]!==project.headers[s+1])edges.push({source:row[0],target:project.headers[s+1],value,row:r,series:s});}));
  if(project.rows.some(row=>row.slice(1).some(v=>v!==null&&v<0)))return {error:'Flow values must be nonnegative.'};
  const used=names.filter(n=>edges.some(e=>e.source===n||e.target===n)),nodes=new Map(used.map(name=>[name,{name,incoming:0,outgoing:0,level:0}]));
  for(const e of edges){nodes.get(e.source).outgoing+=e.value;nodes.get(e.target).incoming+=e.value;}
  const indegree=new Map(used.map(n=>[n,edges.filter(e=>e.target===n).length])),queue=used.filter(n=>!indegree.get(n));let count=0;
  while(queue.length){const name=queue.shift();count++;for(const e of edges.filter(e=>e.source===name)){nodes.get(e.target).level=Math.max(nodes.get(e.target).level,nodes.get(name).level+1);indegree.set(e.target,indegree.get(e.target)-1);if(!indegree.get(e.target))queue.push(e.target);}}
  if(count!==used.length||!edges.length)return {error:'Use a non-circular source-to-destination flow table.'};
  return {edges,nodes};
 }
 function flowKey(blockId,edge){return 'flow:'+blockId+':'+edge.row+':'+edge.series;}
 function flow(project,width,height,wrapLink=(mark)=>mark,pointColors={}){
  const data=flowData(project);
  if(data.error)return '<text x="20" y="50" fill="#ddd">'+data.error+'</text>';
  const {edges,nodes}=data;
  const levels=Math.max(...[...nodes.values()].map(n=>n.level))+1,columns=Array.from({length:levels},(_,level)=>[...nodes.values()].filter(n=>n.level===level));
  const scales=columns.map(col=>(height-36-16*(col.length-1))/col.reduce((sum,n)=>sum+Math.max(n.incoming,n.outgoing),0));
  const scale=Math.min(...scales.filter(Number.isFinite)),palette=['#8ea7fa','#70c3ad','#e0b579','#c09ee9','#d98e9e'];
  columns.forEach((col,level)=>{const total=col.reduce((sum,n)=>sum+Math.max(n.incoming,n.outgoing)*scale,0)+16*(col.length-1);let y=(height-total)/2;col.forEach((n,i)=>{n.x=90+level*(width-180)/Math.max(1,levels-1);n.y=y;n.h=Math.max(1,Math.max(n.incoming,n.outgoing)*scale);n.color=palette[level%palette.length];n.i=0;n.o=0;y+=n.h+16;});});
  let out='';
  for(const e of edges){
   const a=nodes.get(e.source),b=nodes.get(e.target),h=e.value*scale,sy=a.y+a.o+h/2,ty=b.y+b.i+h/2;
   a.o+=h;b.i+=h;
   const x1=a.x+12,x2=b.x,c=(x1+x2)/2;
   const stroke=Math.max(1,h);
   const mark='<path class="markpoint info-flow-link" tabindex="0" role="button" data-chart-row="'+e.row+'" data-chart-series="'+e.series+'" d="M'+x1+' '+sy+' C'+c+' '+sy+','+c+' '+ty+','+x2+' '+ty+'" fill="none" stroke="'+hex(pointColors[e.row+':'+e.series],a.color)+'" stroke-opacity=".35" stroke-width="'+stroke+'"><title>'+esc(e.source+' → '+e.target+': '+number(e.value,false,project.decimals))+'</title></path>';
   const x=Math.max(0,Math.min(x1,x2)-stroke/2),right=Math.min(width,Math.max(x1,x2)+stroke/2);
   out+=wrapLink(mark,e,{x,width:right-x,height});
  }
  const unbalanced=[...nodes.values()].some(n=>n.incoming>0&&n.outgoing>0&&Math.abs(n.incoming-n.outgoing)>Math.max(n.incoming,n.outgoing)*1e-6);
  if(unbalanced)out+='<text x="12" y="'+(height-2)+'" font-size="11" fill="#e0b579">Intermediate flows do not reconcile; review the source totals.</text>';
  for(const n of nodes.values()){out+='<rect x="'+n.x+'" y="'+n.y+'" width="12" height="'+n.h+'" rx="3" fill="'+n.color+'"/>';const end=n.level===levels-1;out+='<text x="'+(end?n.x-8:n.x+20)+'" y="'+(n.y+n.h/2-4)+'" text-anchor="'+(end?'end':'start')+'" font-size="12" fill="#f5f5f5">'+esc(n.name)+'</text><text x="'+(end?n.x-8:n.x+20)+'" y="'+(n.y+n.h/2+13)+'" text-anchor="'+(end?'end':'start')+'" font-size="12" fill="#bbb">'+number(Math.max(n.incoming,n.outgoing),false,project.decimals)+'</text>';}
  return out;
 }
 function panelColumns(project,block){
  const selected=block.chartSeries?.filter(i=>i>0&&i<project.headers.length);
  if(selected?.length)return selected;
  return block.series?[Math.min(project.headers.length-1,Math.max(1,block.series))]:[];
 }
 function shapeMarkup(block,bounds){
  const {x,y,width,height,shapeType,color,fill,stroke,strokeWidth,cornerRadius,transparentBackground}=block;
  const line=shapeType==='line';
  const outline=strokeWidth??(line||stroke||transparentBackground?1:0);
  const style=(line||transparentBackground?'':' data-info-background=""')+' data-info-shape="'+shapeType+'" fill="'+(line||transparentBackground?'none':fill)+'"'+
   (outline>0?' stroke="'+(stroke||color)+'" stroke-width="'+outline+'"':'');
  if(line){
   const horizontal=width>=height;
   const x1=horizontal?x:x+width/2,y1=horizontal?y+height/2:y;
   return '<line x1="'+x1+'" y1="'+y1+'" x2="'+(horizontal?x+width:x1)+'" y2="'+(horizontal?y1:y+height)+'"'+style+'/>';
  }
  if(shapeType==='ellipse')return '<ellipse cx="'+(x+width/2)+'" cy="'+(y+height/2)+'" rx="'+width/2+'" ry="'+height/2+'"'+style+'/>';
  if(shapeType==='quarterCircle')return '<path d="M'+(x+width)+','+y+' A'+width+','+height+' 0 0 0 '+x+','+(y+height)+' H'+(x+width)+' Z"'+style+'/>';
  const radius=Math.min(width/2,height/2,cornerRadius??20);
  return '<rect'+bounds+' rx="'+radius+'"'+style+'/>';
 }
 function render(project,renderChart,{editable=false,animated=false,progress=null,buildPlan=null,buildMarkup=null,buildEasing=[.5,.5],categoryColor=null}={}){
  const doc=normalize(project.infographic);if(!doc)return '';
  const formatNumber=value=>number(value,false,project.decimals);
  const height=formats[doc.format],ink=project.background==='#ffffff'?'#151515':'#f5f5f5',font=({arial:'Arial,sans-serif',verdana:'Verdana,sans-serif',trebuchet:'Trebuchet MS,sans-serif',georgia:'Georgia,serif',times:'Times New Roman,serif',courier:'Courier New,monospace'})[project.chartFont]||'system-ui,sans-serif';
  let out='<svg xmlns="http://www.w3.org/2000/svg" width="820" height="'+height+'" viewBox="0 0 820 '+height+'" role="img" aria-label="'+esc(project.title)+'" font-family="'+font+'" fill="'+ink+'" data-infographic="true"><style>.info-block{cursor:default}.info-frame{fill:none;stroke:transparent;stroke-width:1.5}.info-handle{opacity:0}.info-block:hover>.info-frame,.info-block.info-selected>.info-frame{stroke:#a4b6ec;stroke-opacity:.7}.info-block:hover>.info-handle,.info-block.info-selected>.info-handle,.info-block:focus-within>.info-handle{opacity:1}.info-muted{opacity:.18}[data-info-title-scope="overall"]>.info-title-selected,[data-info-title-scope="selected"]>.info-title-overall{display:none}.markpoint{cursor:crosshair}.markpoint:hover{opacity:.7}</style>';
  if(!project.transparentBackground)out+='<rect width="820" height="'+height+'" fill="'+hex(project.background,'#080808')+'"/>';
  for(const b of doc.blocks){
   let body='',color=b.color,description='';
   if(b.kind==='text'){
    const variance=b.id==='budget-note'?doc.blocks.find(block=>block.id==='variance'&&block.kind==='metric'&&block.operation==='difference'):null;
    const legacyNote=variance&&b.title==='Variance calculation'&&/^Variance = .+ − .+ for categories with both values\.$/.test(b.body);
    const coverage=b.body.includes('{{budgetCoverage}}')||legacyNote?budgetCoverage(project,variance||b):null;
    description=coverage?.detail||'';
    const boundBody=formulas.mapTextBindings(b.body,(formula,decimals)=>{
     if(!formula||!project.rows.length)return '—';
     const {value,references}=formulas.evaluate(formula,project);
     return number(references.length?value:null,false,decimals??project.decimals,'standard');
    });
    const content=legacyNote?coverage.text:boundBody.replace(/\{\{(title|subtitle|budgetDriver|budgetCoverage|scatterCorrelation|clinicWaitSpread|leadingMode|leadingRescueSource|foodRescueCoverage|trailPeak|intakeDropOff)\}\}/g,(_,key)=>{
     if(key==='budgetDriver')return budgetDriverText(project,b);
     if(key==='budgetCoverage')return coverage.text;
     if(key==='trailPeak'){
      let maximum=0,ties=0;
      const leaders=[];
      for(const row of project.rows){
       for(let column=1;column<project.headers.length;column++){
        const value=row[column];
        if(!Number.isFinite(value)||value<=0||value<maximum)continue;
        if(value>maximum){maximum=value;leaders.length=0;ties=0;}
        if(leaders.length<2)leaders.push(project.headers[column]+' in '+row[0]);
        ties++;
       }
      }
      if(!ties)return 'No positive trail entries recorded.';
      return (ties>1?'Joint peak: ':'Peak: ')+leaders.join(' and ')+(ties>2?' + '+(ties-2)+' more':'')+' · '+formatNumber(maximum)+' entries'+(ties>1?' each':'');
     }
     if(key==='leadingMode'||key==='leadingRescueSource')return leadingContributionText(project,b,key==='leadingRescueSource');
     if(key==='foodRescueCoverage')return foodRescueCoverage(project,b);
     if(key==='intakeDropOff')return intakeDropOffText(project,b);
     if(key==='clinicWaitSpread'){
      const stats=boxStats?.(project.rows.map(row=>row[b.series]));
      return stats?.count?'Middle 50% of recorded waits: '+formatNumber(stats.q1)+'–'+formatNumber(stats.q3)+' min · Outliers: '+stats.outliers.length+' · Blanks excluded.':'No recorded waits to summarize.';
     }
     if(key==='scatterCorrelation')return scatterCorrelationText(project,b);
     return project[key];
    });
    if(b.body.includes('{{intakeDropOff}}'))description=content.replaceAll('\n',' ');
    const tx=b.textAlign==='center'?b.x+b.width/2:b.textAlign==='right'?b.x+b.width-8:b.x+8;
    body=(b.highlight?'<rect x="'+b.x+'" y="'+b.y+'" width="'+b.width+'" height="'+b.height+'" fill="'+b.highlight+'" fill-opacity=".35"/>':'')+'<g text-anchor="'+(b.textAlign==='center'?'middle':b.textAlign==='right'?'end':'start')+'" font-style="'+(b.italic?'italic':'normal')+'" text-decoration="'+(b.underline?'underline':'none')+'">'+text(content,tx,b.y+Math.min(b.fontSize,b.height*.7),b.width-16,Math.min(b.fontSize,b.height*.7),color,b.fontWeight,b.height)+'</g>';
   }
   else if(b.kind==='metric'){
    const {value,base,coverage}=metricDisplay(project,b);
    const noteCount=base?2:coverage?1:0;
    const titleMarkup=title=>text(title,b.x+18,b.y+Math.min(26,b.height*.26),b.width-36,Math.max(9,Math.min(13,b.height*.18)),color,500,Math.max(30,b.height*.38));
    const solarAverage=b.id==='average'&&b.title===solarAverageTitle&&b.operation==='value'&&b.stat==='average'&&b.series===1;
    const title=solarAverage?'<g data-info-title-scope="overall"><g class="info-title-overall">'+titleMarkup(b.title)+'</g><g class="info-title-selected">'+titleMarkup('Selected day (kWh)')+'</g></g>':titleMarkup(b.title);
    body=title+'<text data-info-kpi="'+b.id+'" data-full-value="'+esc(value)+'" x="'+(b.x+18)+'" y="'+(b.y+b.height*(noteCount===2?.64:noteCount?.70:.84))+'" font-size="'+Math.min(b.fontSize,b.height*.46)+'" font-weight="700" fill="'+color+'">'+esc(value)+'</text>';
    if(base){
     const attrs=' x="'+(b.x+18)+'" font-size="'+Math.min(12,b.height*.14)+'" fill="'+color+'"';
     body+='<text data-info-base="true" data-full-value="'+esc(base)+'" y="'+(b.y+b.height*.78)+'"'+attrs+'>'+esc(base)+'</text>';
     body+='<text data-info-coverage="true" data-full-value="'+esc(coverage)+'" y="'+(b.y+b.height*.93)+'"'+attrs+'>'+esc(coverage)+'</text>';
    }else if(coverage)body+=text(coverage,b.x+18,b.y+b.height*.93,b.width-36,Math.min(12,b.height*.14),color,400,b.height*.18);
   }
   else if(b.kind==='chart'){
    const columns=panelColumns(project,b),column=columns.length===1?columns[0]:null;
    const mini={...project,...b.chartOptions,...chartColors.chartPanelData(project,b,columns),decimals:project.decimals,infographic:null,title:'',subtitle:'',source:'',sourceNote:'',overlays:b.chartOptions?.overlays||[],markers:b.chartOptions?.markers||[],showBases:false,type:b.chartType,motion:'none',legend:false,textStyles:b.chartOptions?.textStyles||{},legendPositions:b.chartOptions?.legendPositions||{},elementPositions:b.chartOptions?.elementPositions||{},background:b.fill,transparentBackground:b.transparentBackground};
    const markBuild=b.animateChart&&project.motion==='build'&&buildPlan?.tracks.some(t=>t.key.startsWith('panel:'+b.id+':'));if(markBuild)Object.assign(mini,{motion:'build',motionDuration:project.motionDuration,_globalBuildPlan:buildPlan,_motionKeyPrefix:'panel:'+b.id+':'});
    const categorical=['pie','donut','treemap','funnel'].includes(b.chartType),showLegend=b.chartOptions?.legend!==false;
    const manualLegend=Object.values(mini.legendPositions).some(box=>Number.isFinite(box?.x)||Number.isFinite(box?.y));
    const legendPosition=b.chartOptions?.legendPosition;
    const compact=b.chartOptions?.compactPanel&&!manualLegend&&(!legendPosition||legendPosition==='top')&&
     !mini.overlays.length&&!mini.markers.length&&!Object.keys(mini.elementPositions).length;
    const placedLegend=manualLegend||Boolean(legendPosition&&!compact);
    const round=['pie','donut'].includes(b.chartType)&&!placedLegend&&!mini.overlays.length&&!mini.markers.length&&!Object.keys(b.chartOptions?.elementPositions||{}).length;
    if((categorical&&!round)||placedLegend){
     mini.legend=showLegend;
     mini.legendPosition=b.chartOptions?.legendPosition||(categorical?'right':'top');
    }
    const seriesEntries=showLegend&&!categorical&&!placedLegend&&b.chartType!=='heatmap'&&column===null?mini.headers.slice(1).map((name,index)=>{
     const id='series:'+index;
     return {id,index,name:mini.legendNames?.[id]??name,fill:chartColors.chartSeriesColor(mini,index)};
    }).filter(entry=>!mini.hiddenLegends?.includes(entry.id)):[];
    const categoryEntries=round&&showLegend?mini.rows.map((row,index)=>{
     const id='category:'+index;
     return {id,index,name:mini.legendNames?.[id]??row[0],fill:categoryColor?categoryColor(mini,index,0):chartColors.chartPointColor(mini,index,0)};
    }).filter(entry=>!mini.hiddenLegends?.includes(entry.id)):[];
    const entries=round?categoryEntries:seriesEntries;
    const legendColumns=Math.max(1,Math.floor((b.width-36)/115)),cellWidth=Math.max(1,(b.width-36)/legendColumns);
    const legendRowHeight=19,baseHeader=compact&&!b.title.trim()?8:36,minimumChartHeight=Math.min(120,b.height*.6);
    const maxRows=b.width>=100?Math.max(0,Math.floor((b.height-baseHeader-minimumChartHeight-8)/legendRowHeight)):0;
    const rowCount=Math.min(maxRows,Math.ceil(entries.length/legendColumns));
    const capacity=rowCount*legendColumns;
    const visible=entries.slice(0,entries.length>capacity?Math.max(0,capacity-1):capacity);
    const more=entries.length-visible.length,legendHeight=rowCount*legendRowHeight;
    const headerSpace=baseHeader+(round?0:legendHeight),legendY=round?b.y+b.height-legendHeight:b.y+baseHeader;
    const legend=visible.map((entry,i)=>{
     const x=b.x+18+(i%legendColumns)*cellWidth,y=legendY+12+Math.floor(i/legendColumns)*legendRowHeight;
     const style=mini.legendStyles?.[entry.id]??{},fontSize=clamp(style.fontSize,10,14,round?12:11),name=String(entry.name);
     const maxChars=Math.max(3,Math.floor((cellWidth-15)/(fontSize*.68)));
     const label=name.length>maxChars?name.slice(0,maxChars-1)+'…':name;
     return '<g><title>'+esc(name)+'</title><circle cx="'+x+'" cy="'+(y-3)+'" r="3" fill="'+hex(entry.fill,mini.color)+'"/><text x="'+(x+8)+'" y="'+y+'" font-size="'+fontSize+'" fill="'+hex(style.color,color)+'">'+esc(label)+'</text></g>';
    }).join('')+(capacity&&more?text('+'+more+' more '+(round?'categories':'series'),b.x+18+(visible.length%legendColumns)*cellWidth,legendY+12+Math.floor(visible.length/legendColumns)*legendRowHeight,cellWidth,10,color,400,16):'');
    const availableHeight=Math.max(1,b.height-headerSpace-8-(round?legendHeight:0));
    const chartWidth=b.width-16,cropTop=placedLegend?0:84;
    mini._panelWidth=b.width;
    const positioned=placedLegend||mini.overlays.length||mini.markers.length||Object.keys(mini.elementPositions).length||project.overlays?.some(overlay=>overlay.anchorBlockId===b.id);
    const savedHeight=Number(b.chartOptions?.chartHeight);
    const compactBar=compact&&['bar','horizontal'].includes(b.chartType);
    if((compactBar||!positioned&&!['pie','donut','radar','radarFilled'].includes(b.chartType))&&!(savedHeight>=320&&savedHeight<=480)){
     mini._panelChartHeight=Math.round(clamp(cropTop+availableHeight*790/chartWidth,compactBar?320:230,480,480));
    }
    let chart=renderChart(mini,markBuild&&animated,markBuild?progress:null);
    if(b.chartOptions?.categoryOrder){
     const order=chartColors.chartCategoryOrder({rows:project.rows,categoryOrder:b.chartOptions.categoryOrder});
     chart=chart.replace(/data-chart-row="(\d+)"/g,(attribute,index)=>order[index]===undefined?attribute:'data-chart-row="'+order[index]+'"');
    }
    chart=chart.replace(/^<svg\b[^>]*>/,root=>{
     const chartHeight=Number(root.match(/viewBox="0 0 820 (\d+)"/)?.[1])||480;
     const viewBox=round?'250 106 320 320':'20 '+cropTop+' 790 '+(chartHeight-cropTop);
     return root.replace('<svg ','<svg x="'+(b.x+8)+'" y="'+(b.y+headerSpace)+'" ')
      .replace('width="820"','width="'+chartWidth+'"').replace(/height="\d+"/,'height="'+availableHeight+'"')
      .replace(/viewBox="0 0 820 \d+"/,'viewBox="'+viewBox+'"'+(compact?' preserveAspectRatio="xMidYMin meet"':''));
    });
    // Panel overlays belong to the embedded chart editor.
    if(editable)chart=chart.replace(/ data-(overlay|note-index|chart-element)=/g,' data-panel-$1=');
    body=text(b.title,b.x+18,b.y+Math.min(25,b.height-5),b.width-36,15,color,600,24)+legend+'<g class="info-panel-chart">'+chart+'</g>';
   }else if(b.kind==='flow'){
    const width=b.width-16,height=b.height-50;
    const wrapLink=project.motion==='build'&&buildPlan&&buildMarkup
     ?(mark,edge,geometry)=>buildMarkup(mark,buildPlan,flowKey(b.id,edge),geometry,progress,animated,buildEasing,Math.max(.5,Math.min(5,Number(project.motionDuration)||1.5)))
     :undefined;
    body=text(b.title,b.x+18,b.y+26,b.width-36,17,color,650,30)+'<svg x="'+(b.x+8)+'" y="'+(b.y+42)+'" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'">'+flow(project,width,height,wrapLink,b.chartOptions?.pointColors)+'</svg>';
   }
   else if(b.kind==='wordcloud'){
    body=text(b.title,b.x+18,b.y+26,b.width-36,17,color,650,30);
    const words=buildPlan?.wordLayouts?.get(b.id)??cloud(project,b);
    if(!words.length)body+=text('Add words and positive weights in the data editor',b.x+18,b.y+70,b.width-36,16,color,400,b.height-70);
    for(const word of words){let mark='<text class="markpoint info-word" data-info-word="'+word.index+'" tabindex="0" role="button" aria-label="'+esc(word.word+': '+formatNumber(word.weight))+'" data-chart-row="'+word.index+'" data-chart-series="'+(Math.max(1,b.series)-1)+'" x="'+word.x+'" y="'+word.y+'" text-anchor="middle" font-size="'+word.size+'" font-weight="'+b.fontWeight+'" font-style="'+(b.italic?'italic':'normal')+'" text-decoration="'+(b.underline?'underline':'none')+'" fill="'+word.color+'" transform="rotate('+word.rotation+' '+word.x+' '+word.y+')" style="cursor:grab"><title>'+esc(word.word+': '+formatNumber(word.weight))+'</title>'+esc(word.word)+'</text>';if(project.motion==='build'&&buildPlan&&buildMarkup)mark=buildMarkup(mark,buildPlan,'word:'+b.id+':'+word.index,{x:word.x-word.size*word.word.length*.3,y:word.y-word.size,width:word.size*word.word.length*.6,height:word.size*1.3,base:word.y},progress,animated,[.5,.5],Math.max(.5,Number(project.motionDuration)||1.5));body+=mark;}
   }
   else if(b.kind==='timeline'){
    const rows=project.rows.slice(0,12),gap=(b.height-48)/Math.max(1,rows.length);body=text(b.title,b.x+18,b.y+24,b.width-36,17,color,650,28)+'<path d="M'+(b.x+25)+' '+(b.y+48)+'V'+(b.y+b.height-12)+'" stroke="'+color+'" opacity=".25"/>';
    rows.forEach((row,i)=>{const y=b.y+50+i*gap;body+='<circle class="markpoint" tabindex="0" role="button" data-chart-row="'+i+'" data-chart-series="'+(Math.max(1,b.series)-1)+'" cx="'+(b.x+25)+'" cy="'+y+'" r="5" fill="'+hex(b.chartOptions?.pointColors?.[i+':'+(Math.max(1,b.series)-1)],hex(project.color,'#849cff'))+'"><title>'+esc(row[0]+': '+row.slice(1).map(formatNumber).join(' · '))+'</title></circle>'+text(row[0],b.x+44,y+4,b.width-60,13,color,600,20)+text(project.headers[Math.max(1,b.series)]+': '+formatNumber(row[Math.max(1,b.series)]),b.x+44,y+22,b.width-60,12,'#aaa',400,20);});
   }else if(b.kind==='image'){const asset=b.asset||(b.body==='reference'?project.referenceImage:'');body=asset&&/^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/]+=*$/i.test(asset)?(b.body==='reference'&&!b.asset?'<svg x="'+b.x+'" y="'+b.y+'" width="'+b.width+'" height="'+b.height+'" viewBox="'+cropFields.map(key=>b.crop[key]).join(' ')+'" preserveAspectRatio="none"><image width="100" height="100" preserveAspectRatio="none" href="'+asset+'"/></svg>':'<image x="'+b.x+'" y="'+b.y+'" width="'+b.width+'" height="'+b.height+'" href="'+asset+'" preserveAspectRatio="'+(b.imageFit==='contain'?'xMidYMid meet':'xMidYMid slice')+'"/>'):text('Add an image',b.x+20,b.y+35,b.width-40,18,'#aaa',400,40);}
   const bounds=' x="'+b.x+'" y="'+b.y+'" width="'+b.width+'" height="'+b.height+'"';
   const radius=b.kind==='image'?12:14;
   const backdrop=b.kind==='shape'?shapeMarkup(b,bounds):!b.transparentBackground
    ?'<rect data-info-background=""'+bounds+' rx="'+radius+'" fill="'+b.fill+'"/>':'';
   const hitTarget=editable&&b.transparentBackground?'<rect'+bounds+' fill="none" pointer-events="all"/>':'';
   let content='<g class="info-block" data-info-id="'+b.id+'" data-info-kind="'+b.kind+'" tabindex="0" role="group" aria-label="'+esc(description||b.title||b.kind)+'">'+(description?'<title>'+esc(description)+'</title>':'')+hitTarget+backdrop+body;
   if(editable)content+='<rect class="info-frame" data-info-drag="'+b.id+'" x="'+b.x+'" y="'+b.y+'" width="'+b.width+'" height="'+b.height+'" rx="10" pointer-events="none"/><g class="info-handle" data-info-drag="'+b.id+'" style="cursor:grab"><rect x="'+b.x+'" y="'+b.y+'" width="24" height="18" rx="4" fill="#a4b6ec"/><text x="'+(b.x+5)+'" y="'+(b.y+13)+'" fill="#111" font-size="12">⠿</text></g><rect class="info-handle" data-info-resize="'+b.id+'" x="'+(b.x+b.width-16)+'" y="'+(b.y+b.height-16)+'" width="16" height="16" rx="3" fill="#a4b6ec" style="cursor:nwse-resize"/>';
   if(editable&&b.kind==='chart'){
    content+='<g class="info-handle info-edit-chart" data-info-edit-chart="'+b.id+'" tabindex="0" role="button" aria-label="Edit chart and bars" style="cursor:pointer"><rect x="'+(b.x+b.width-114)+'" y="'+(b.y+6)+'" width="106" height="24" rx="5" fill="#2a3245" stroke="#8da9dd"/><text x="'+(b.x+b.width-61)+'" y="'+(b.y+22)+'" text-anchor="middle" font-size="12" fill="#fff">Edit chart</text></g>';
   }
   content+='</g>';
   if(b.kind!=='wordcloud'&&b.kind!=='flow'&&project.motion==='build'&&buildPlan&&buildMarkup)content=buildMarkup(content,buildPlan,'block:'+b.id,{x:b.x,y:b.y,width:b.width,height:b.height,base:b.y+b.height},progress,animated,[.5,.5],Math.max(.5,Number(project.motionDuration)||1.5));
   else if((project.motion==='fade'||project.motion==='stagger'||project.motion==='reveal')&&progress!==null)content='<g opacity="'+Math.max(0,Math.min(1,progress))+'">'+content+'</g>';
   out+=content;
  }
  out+=text(String(project.sourceLinks?.length?project.sourceNote||'':'').slice(0,130),32,height-40,756,10,'#999',400,20);
  out+='<text data-info-filter-label="true" x="32" y="'+(height-18)+'" font-size="11" fill="#aaa"></text><text data-info-reset="true" tabindex="0" role="button" x="788" y="'+(height-18)+'" text-anchor="end" font-size="11" fill="#ddd" style="cursor:pointer" visibility="hidden">Reset selection</text></svg>';
  return out;
 }
 function bindFilterControls(root,onSelect){
  let lastMark=null,selected=null;
  const marks=root.querySelectorAll('.markpoint[data-chart-row]');
  const select=index=>{
   selected=index===selected?null:index;
   for(const mark of marks)if(mark.getAttribute('role')==='button'){
    mark.setAttribute('aria-pressed',String(selected!==null&&Number(mark.dataset.chartRow)===selected));
   }
   onSelect(selected);
  };
  for(const mark of marks)if(mark.getAttribute('role')==='button')mark.setAttribute('aria-pressed','false');
  const activate=event=>{
   const reset=event.target.closest('[data-info-reset]');
   const mark=event.target.closest('.markpoint[data-chart-row]');
   const escape=event.type==='keydown'&&event.key==='Escape';
   if(!escape&&!reset&&!mark)return;
   if(event.type==='keydown'){
    if(!escape&&!['Enter',' '].includes(event.key))return;
    event.preventDefault();
   }
   if(escape||reset){
    select(null);
    if(reset&&event.type==='keydown')lastMark?.focus();
   }else{
    lastMark=mark;
    select(Number(mark.dataset.chartRow));
   }
  };
  root.addEventListener('click',activate);
  root.addEventListener('keydown',activate);
 }
 function updateFilter(root,rows,index,display){
  for(const mark of root.querySelectorAll('.markpoint[data-chart-row]'))mark.classList.toggle('info-muted',index!==null&&Number(mark.dataset.chartRow)!==index);
  for(const node of root.querySelectorAll('[data-info-kpi]')){
   const selected=index===null?null:display(node.dataset.infoKpi,index);
   node.textContent=index===null?node.dataset.fullValue:selected?.value??'—';
   if(!node.parentElement)continue;
   const title=node.parentElement.querySelector('[data-info-title-scope]');
   title?.setAttribute('data-info-title-scope',index===null?'overall':'selected');
   const base=node.parentElement.querySelector('[data-info-base]');
   const coverage=node.parentElement.querySelector('[data-info-coverage]');
   if(base)base.textContent=index===null?base.dataset.fullValue:selected?.base??'';
   if(coverage)coverage.textContent=index===null?coverage.dataset.fullValue:selected?.coverage??'';
  }
  root.querySelector('[data-info-reset]')?.setAttribute('visibility',index===null?'hidden':'visible');
  const label=root.querySelector('[data-info-filter-label]');
  if(label)label.textContent=index===null?'':'Selected: '+rows[index]?.[0];
 }
 function interactions(root,project){
  if(!root||!project.infographic)return;
  const blocks=new Map(normalize(project.infographic).blocks.filter(b=>b.kind==='metric').map(b=>[b.id,b]));
  bindFilterControls(root,index=>updateFilter(root,project.rows,index,(id,rowIndex)=>{
   const block=blocks.get(id);
   return block?metricDisplay(project,block,rowIndex):null;
  }));
 }
 function snapAlignment(root,box,targets,dx,dy,limits={},disabled=false,resize=null){
  clearAlignment(root);
  if(disabled)return {x:dx,y:dy};
  const matrix=root.getScreenCTM();
  if(!matrix)return {x:dx,y:dy};
  const delta={x:dx,y:dy};
  let guides=null;
  for(const [axis,size,scale] of [['x','width',Math.hypot(matrix.a,matrix.b)],['y','height',Math.hypot(matrix.c,matrix.d)]]){
   if(resize&&resize[axis]===undefined)continue;
   const padding=6/(scale||1);
   let best=null;
   for(const target of targets){
    for(const fraction of resize?[0,1]:[0,.5,1]){
     const position=target[axis]+target[size]*fraction;
     for(const anchor of resize?[resize[axis]]:[0,.5,1]){
      const candidate=position-box[axis]-box[size]*anchor;
      const distance=Math.abs(candidate-delta[axis]);
      const [min,max]=limits[axis]||[-Infinity,Infinity];
      if(candidate>=min&&candidate<=max&&distance<=padding&&(!best||distance<best.distance)){
       best={candidate,distance,position,target};
      }
     }
    }
   }
   if(!best)continue;
   delta[axis]=best.candidate;
   if(!guides){
    guides=document.createElementNS('http://www.w3.org/2000/svg','g');
    guides.setAttribute('data-alignment-guides','');
    guides.setAttribute('pointer-events','none');
    guides.setAttribute('aria-hidden','true');
    root.append(guides);
   }
   const other=axis==='x'?'y':'x',extent=axis==='x'?'height':'width';
   const start=box[other]+(!resize||resize[other]===0?delta[other]:0);
   const end=box[other]+box[extent]+(!resize||resize[other]===1?delta[other]:0);
   const from=Math.min(start,best.target[other])-14;
   const to=Math.max(end,best.target[other]+best.target[extent])+14;
   const line=document.createElementNS('http://www.w3.org/2000/svg','line');
   const attributes=axis==='x'?{x1:best.position,x2:best.position,y1:from,y2:to}:{y1:best.position,y2:best.position,x1:from,x2:to};
   for(const [key,value] of Object.entries({...attributes,stroke:'#7eb5ff','stroke-width':1,'stroke-dasharray':'4 3','vector-effect':'non-scaling-stroke'})){
    line.setAttribute(key,String(value));
   }
   guides.append(line);
  }
  return delta;
 }
 function clearAlignment(root){
  root?.querySelector('[data-alignment-guides]')?.remove();
 }
 function bindEditor(container,api){
  let drag=null,lastWordTap=null;
  container.addEventListener('pointerdown',event=>{
   if(drag||api.isPlacingOverlay?.()||event.button!==0||!api.project().infographic||!event.target.closest('[data-info-id]'))return;
   if(event.target.closest('[data-info-edit-chart]'))return;
   const group=event.target.closest('[data-info-id]'),id=group.dataset.infoId;
   if(event.shiftKey||event.metaKey||event.ctrlKey){api.select(id,true);return;}
   if(!api.selection?.().has(id))api.select(id,false);
   const word=event.target.closest('[data-info-word]');
   if(word){const now=Date.now(),key=id+':'+word.dataset.infoWord;if(lastWordTap?.key===key&&now-lastWordTap.time<450){lastWordTap=null;event.preventDefault();event.stopImmediatePropagation();api.editWord?.(id,Number(word.dataset.infoWord),event);return;}lastWordTap={key,time:now};}
   const handle=word||event.target.closest('[data-info-drag],[data-info-resize]');
   if(!handle&&!event.altKey&&event.target.closest('.markpoint'))return;
   if(!word)event.preventDefault();event.stopImmediatePropagation();const root=container.querySelector(':scope > svg');
   const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(root.getScreenCTM().inverse()),blocks=normalize(api.project().infographic).blocks;
   drag={point,root,group,wordNode:word,wordIndex:word?Number(word.dataset.infoWord):null,block:blocks.find(b=>b.id===id),id,resize:!!event.target.closest('[data-info-resize]'),pointer:event.pointerId,changes:null,selected:blocks.filter(b=>api.selection?.().has(b.id)).map(b=>({block:b,group:container.querySelector('[data-info-id="'+b.id+'"]')}))};drag.targets=blocks.filter(b=>b.id!==id&&!drag.selected.some(item=>item.block.id===b.id));if(word)drag.wordOriginal=word.getAttribute('transform')||'';
  },true);
  container.addEventListener('pointermove',event=>{if(!drag||event.pointerId!==drag.pointer)return;const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(drag.root.getScreenCTM().inverse()),dx=point.x-drag.point.x,dy=point.y-drag.point.y,b=drag.block;
   if(!drag.changes&&Math.hypot(dx,dy)<2)return;
   if(!container.hasPointerCapture(event.pointerId))container.setPointerCapture(event.pointerId);
   event.preventDefault();event.stopImmediatePropagation();
   if(drag.wordNode){lastWordTap=null;drag.changes={dx,dy};drag.wordNode.setAttribute('transform','translate('+dx+' '+dy+') '+(drag.wordOriginal||''));return;}
   if(drag.resize){
    const limits={x:[minimumBlockWidth(b.kind,b.shapeType)-b.width,Math.min(780,804-b.x)-b.width],y:[minimumBlockHeight(b.kind,b.shapeType)-b.height,formats[api.project().infographic.format]-24-b.y-b.height]};
    const edge=snapAlignment(drag.root,b,drag.targets,clamp(dx,...limits.x,0),clamp(dy,...limits.y,0),limits,event.shiftKey,{x:1,y:1});
    drag.changes={width:b.width+edge.x,height:b.height+edge.y};
   }else{
    const moving=drag.selected.length>1?drag.selected.map(item=>item.block):[b];
    const left=Math.min(...moving.map(item=>item.x)),top=Math.min(...moving.map(item=>item.y));
    const right=Math.max(...moving.map(item=>item.x+item.width)),bottom=Math.max(...moving.map(item=>item.y+item.height));
    const height=formats[api.project().infographic.format];
    const limits={x:[16-left,804-right],y:[16-top,height-24-bottom]};
    const snapped=snapAlignment(drag.root,{x:left,y:top,width:right-left,height:bottom-top},drag.targets,
     clamp(dx,...limits.x,0),clamp(dy,...limits.y,0),limits,event.shiftKey);
    drag.changes={x:b.x+snapped.x,y:b.y+snapped.y};
   }
   if(!drag.resize&&drag.selected.length>1){for(const item of drag.selected)item.group?.setAttribute('transform','translate('+(drag.changes.x-b.x)+' '+(drag.changes.y-b.y)+')');}
   drag.group.setAttribute('transform',drag.resize?'translate('+b.x+' '+b.y+') scale('+(drag.changes.width/b.width)+' '+(drag.changes.height/b.height)+') translate('+(-b.x)+' '+(-b.y)+')':'translate('+(drag.changes.x-b.x)+' '+(drag.changes.y-b.y)+')');
  },true);
  for(const name of ['pointerup','pointercancel','lostpointercapture'])container.addEventListener(name,event=>{if(!drag||event.pointerId!==drag.pointer)return;if(drag.changes)event.stopImmediatePropagation();const previous=drag;drag=null;clearAlignment(previous.root);if(container.hasPointerCapture(event.pointerId))container.releasePointerCapture(event.pointerId);previous.group.removeAttribute('transform');for(const item of previous.selected)item.group?.removeAttribute('transform');if(previous.wordNode){previous.wordNode.setAttribute('transform',previous.wordOriginal);if(name==='pointerup'&&previous.changes&&Math.abs(previous.changes.dx)+Math.abs(previous.changes.dy)>1){const word=String(api.project().rows[previous.wordIndex][0]),saved=previous.block.wordStyles.find(w=>w.word===word)||{word};api.change(previous.id,{wordStyles:[...previous.block.wordStyles.filter(w=>w.word!==word),{...saved,dx:(saved.dx||0)+previous.changes.dx,dy:(saved.dy||0)+previous.changes.dy}]});}return;}if(name==='pointerup'&&previous.changes){if(!previous.resize&&previous.selected.length>1)api.moveMany(previous.selected.map(item=>item.block.id),previous.changes.x-previous.block.x,previous.changes.y-previous.block.y);else api.change(previous.id,previous.changes);}},true);
  container.addEventListener('pointerleave',event=>{if(drag?.pointer===event.pointerId&&!drag.changes)drag=null;});
  container.addEventListener('contextmenu',event=>{const block=event.target.closest('[data-info-id]');if(api.project().infographic&&block){event.preventDefault();event.stopImmediatePropagation();api.select(block.dataset.infoId,false);const word=event.target.closest('[data-info-word]');if(word&&api.editWord)api.editWord(block.dataset.infoId,Number(word.dataset.infoWord),event);else api.edit(block.dataset.infoId,event,event.target.closest('.markpoint[data-chart-row]'));}},true);
  const openChart=event=>{
   const button=event.target.closest('[data-info-edit-chart]');
   if(!button||!api.project().infographic||event.type==='keydown'&&!['Enter',' '].includes(event.key))return;
   event.preventDefault();event.stopImmediatePropagation();
   api.editChart?.(button.dataset.infoEditChart);
  };
  container.addEventListener('click',openChart,true);
  container.addEventListener('keydown',openChart,true);
  container.addEventListener('click',event=>{const word=event.target.closest('[data-info-word]'),group=event.target.closest('[data-info-id]');if(word&&group&&event.detail>=2&&api.editWord){event.preventDefault();event.stopImmediatePropagation();api.editWord(group.dataset.infoId,Number(word.dataset.infoWord),event);}},true);
  container.addEventListener('dblclick',event=>{const group=event.target.closest('[data-info-id]');if(!api.project().infographic||!group)return;const block=normalize(api.project().infographic).blocks.find(b=>b.id===group.dataset.infoId);const word=event.target.closest('[data-info-word]');if(word&&api.editWord){event.preventDefault();event.stopImmediatePropagation();api.editWord(block.id,Number(word.dataset.infoWord),event);return;}if(block.kind!=='text')return;event.preventDefault();event.stopImmediatePropagation();const bounds=group.getBoundingClientRect(),input=document.createElement('textarea');input.className='infographic-inline-text';input.value=block.body==='{{title}}'?api.project().title:block.body==='{{subtitle}}'?api.project().subtitle:block.body;Object.assign(input.style,{left:bounds.x+'px',top:bounds.y+'px',width:Math.max(160,bounds.width)+'px',height:Math.max(60,bounds.height)+'px',fontSize:Math.max(14,block.fontSize*bounds.width/block.width)+'px'});document.body.append(input);input.focus();input.select();let finished=false;const done=save=>{if(finished)return;finished=true;const value=input.value;input.remove();if(save){if(block.body==='{{title}}')api.update({title:value});else if(block.body==='{{subtitle}}')api.update({subtitle:value});else api.change(block.id,{body:value});}};input.onblur=()=>done(true);input.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();done(false);}else if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();done(true);}};},true);
  container.addEventListener('keydown',event=>{const group=event.target.closest('[data-info-id]');if(!api.project().infographic||!group)return;const b=normalize(api.project().infographic).blocks.find(b=>b.id===group.dataset.infoId);const mark=event.target.closest('.markpoint[data-chart-row]');if(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10'){event.preventDefault();event.stopImmediatePropagation();const bounds=event.target.getBoundingClientRect(),position={clientX:bounds.left,clientY:bounds.bottom};api.select(b.id,false);if(mark?.matches('[data-info-word]'))api.editWord?.(b.id,Number(mark.dataset.infoWord),position);else api.edit(b.id,position,mark);return;}const wordNode=event.target.closest('[data-info-word]');if(wordNode){const index=Number(wordNode.dataset.infoWord),word=String(api.project().rows[index][0]),saved=b.wordStyles.find(w=>w.word===word)||{word};if(['Enter',' '].includes(event.key)){event.preventDefault();event.stopImmediatePropagation();api.editWord?.(b.id,index,event);return;}if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Delete','Backspace'].includes(event.key)){event.preventDefault();event.stopImmediatePropagation();const step=event.shiftKey?10:1;api.change(b.id,{wordStyles:[...b.wordStyles.filter(w=>w.word!==word),{...saved,dx:(saved.dx||0)+(event.key==='ArrowLeft'?-step:event.key==='ArrowRight'?step:0),dy:(saved.dy||0)+(event.key==='ArrowUp'?-step:event.key==='ArrowDown'?step:0),hidden:['Delete','Backspace'].includes(event.key)}]});return;}}if(['Delete','Backspace'].includes(event.key)){event.preventDefault();event.stopImmediatePropagation();api.remove(b.id);}else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)){event.preventDefault();event.stopImmediatePropagation();const step=event.shiftKey?10:1;const dx=event.key==='ArrowLeft'?-step:event.key==='ArrowRight'?step:0,dy=event.key==='ArrowUp'?-step:event.key==='ArrowDown'?step:0;if(api.selection?.().size>1)api.moveMany([...api.selection()],dx,dy);else api.change(b.id,{x:b.x+dx,y:b.y+dy});}},true);
 }
 const block=(id,kind,x,y,width,height,title='',extra={})=>({id,kind,x,y,width,height,title,...extra});
 function layout(name='report',headers=['Category','Revenue','Cost'],baseColumn=1){
  const head=block('headline','text',32,30,756,90,'Headline',{body:'{{title}}',fontSize:42}),sub=block('subtitle','text',32,124,756,54,'Subtitle',{body:'{{subtitle}}',fontSize:17,color:'#b5bac5'});
  const metrics=[block('metric-a','metric',32,190,240,112,'Latest value',{series:1,stat:'last'}),block('metric-b','metric',290,190,240,112,'Average',{series:1,stat:'average'}),block('metric-c','metric',548,190,240,112,'Highest value',{series:1,stat:'maximum',fontSize:42})];
  let blocks=[head,sub,...metrics,block('trend','chart',32,326,756,350,'Trend',{chartType:'line',series:0}),block('comparison','chart',32,698,368,278,'Compare categories',{chartType:'bar',series:1}),block('context','text',426,714,350,230,'Context',{body:'',fontSize:21})];
  if(name==='conversion'){
   const columns=headers.slice(1).map((_,i)=>i+1);
   const start=columns.includes(baseColumn)?baseColumn:1;
   const stages=headers.slice(start),entered=stages[0]||'Volume';
   // Keep the first steps and the outcome on a single slide. All stages remain in the chart.
   const featured=stages.length>4?[...stages.slice(0,3),stages.at(-1)]:stages;
   const gap=12,width=(756-gap*(featured.length-1))/Math.max(1,featured.length);
   const cards=featured.map((stage,index)=>{
    const x=32+index*(width+gap);
    if(index===0)return block('volume','metric',x,98,width,96,entered,{series:start,stat:'sum',fontSize:38});
    return block('rate-'+index,'metric',x,98,width,96,stage+' / '+entered,{
     operation:'formula',formula:'100 * SUM('+formulas.reference(stage)+') / SUM('+formulas.reference(entered)+')',
     completeRows:true,metricFormat:'percent',fontSize:38
    });
   });
   return normalize({format:'landscape',blocks:[
    {...head,y:18,height:46,fontSize:36},{...sub,y:62,height:30,fontSize:16},...cards,
    block('cohorts','chart',32,208,756,248,'Stage counts by cohort',{chartType:'bar',chartSeries:columns,animateChart:true})
   ]});
  }
  if(name==='budget'){
   const findColumn=pattern=>headers.findIndex((name,i)=>i>0&&pattern.test(name.trim()));
   const actualMatch=findColumn(/^actuals?\b/i),budgetMatch=findColumn(/^(?:budget|plan|target)\b/i);
   const actual=actualMatch>0?actualMatch:budgetMatch===1?2:1;
   const budget=budgetMatch>0?budgetMatch:actual===1?2:1;
   const actualName=headers[actual]||'Actual',budgetName=headers[budget]||'Budget';
   const actualColor='#94b7ff',budgetColor='#6de0c3',varianceColor='#ffc998',panelFill='#171e2c';
   return normalize({format:'landscape',blocks:[
    {...head,y:16,height:48,fontSize:37},{...sub,y:64,height:28,fontSize:16},
    block('actual','metric',32,102,240,84,actualName,{series:actual,stat:'sum',color:actualColor,fill:panelFill}),
    block('budget','metric',290,102,240,84,budgetName,{series:budget,stat:'sum',color:budgetColor,fill:panelFill}),
    block('variance','metric',548,102,240,84,'Variance',{series:actual,secondarySeries:budget,operation:'difference',stat:'sum',metricFormat:'signed',color:varianceColor,fill:panelFill}),
    block('budget-comparison','chart',32,198,756,198,'Spending by category',{
     chartType:'bar',chartSeries:[actual,budget],animateChart:true,fill:panelFill,chartOptions:{
      color:actualColor,seriesColors:{1:budgetColor},legend:true,grid:true,gridVertical:false
     }
    }),
    block('budget-driver','text',32,402,756,30,'Largest positive variance',{
     body:'{{budgetDriver}}',series:actual,secondarySeries:budget,fontSize:17,fontWeight:700,color:varianceColor
    }),
    block('budget-note','text',32,432,756,24,'Variance calculation',{
     body:'{{budgetCoverage}}',series:actual,secondarySeries:budget,fontSize:14,color:'#b5bac5'
    })
   ]});
  }
  if(name==='margin'){
   const revenue=formulas.reference(headers[1]||'Revenue'),cost=formulas.reference(headers[2]||'Cost');
   const profit='SUM('+revenue+' - '+cost+')';
   blocks=[head,sub,
    block('margin','metric',32,190,368,144,'Gross margin',{operation:'formula',formula:'100 * '+profit+' / SUM('+revenue+')',metricFormat:'percent',fontSize:60}),
    block('profit','metric',420,190,368,144,'Gross profit',{operation:'formula',formula:profit,fontSize:60}),
    block('quarters','chart',32,360,756,310,'Revenue and cost by quarter',{chartType:'bar',chartSeries:[1,2],animateChart:true}),
    block('trend','chart',32,694,756,300,'Revenue and cost trend',{chartType:'line',chartSeries:[1,2],animateChart:true})];
  }
  if(name==='scorecard'){const a=headers[1]||'First series',b=headers[2]||'Second series';blocks=[head,sub,block('total-a','metric',32,190,174,112,'Total '+a,{series:1,stat:'sum',fontSize:32}),block('total-b','metric',226,190,174,112,'Total '+b,{series:2,stat:'sum',fontSize:32}),block('difference','metric',420,190,174,112,a+' − '+b,{series:1,secondarySeries:2,operation:'difference',stat:'sum',fontSize:32}),block('percentage','metric',614,190,174,112,b+' as % of '+a,{series:2,secondarySeries:1,operation:'percentage',stat:'sum',fontSize:32}),block('compare','chart',32,326,756,350,'Compare '+a+' and '+b,{chartType:'bar',series:0,animateChart:true}),block('composition','chart',32,698,368,290,a+' by category',{chartType:'donut',series:1})];}
  if(name==='comparison')blocks=[head,sub,block('score-a','metric',32,190,368,120,'First series average',{series:1,stat:'average'}),block('score-b','metric',420,190,368,120,'Second series average',{series:2,stat:'average'}),block('compare','chart',32,336,756,340,'Side-by-side comparison',{chartType:'bar',series:0}),block('profile','chart',32,700,368,290,'Profile',{chartType:'radar',series:0}),block('notes','text',426,714,350,250,'Notes',{body:'',fontSize:21})];
  if(name==='mix')blocks=[head,sub,{...metrics[0],title:'Total',stat:'sum'},{...metrics[1],title:'Largest category',stat:'maximum'},{...metrics[2],title:'Categories',stat:'count'},block('mix','chart',32,326,368,350,'Share of total',{chartType:'donut',series:1}),block('rank','chart',420,326,368,350,'Category ranking',{chartType:'horizontal',series:1}),block('explain','text',40,716,730,200,'Explanation',{body:'',fontSize:26})];
  if(name==='flow')blocks=[head,sub,block('revenue','metric',32,190,240,112,'Revenue',{series:1,stat:'sum'}),block('cost','metric',290,190,240,112,'Cost of revenue',{series:2,stat:'sum'}),block('profit','metric',548,190,240,112,'Net income',{series:5,stat:'sum'}),block('money-flow','flow',32,326,756,460,'How revenue becomes profit'),block('flow-notes','text',40,822,730,154,'Notes',{body:'Flow widths represent monetary values. Intermediate totals are shown once at each stage, not added together.',fontSize:23})];
  if(name==='timeline')blocks=[head,sub,
   block('timeline','timeline',32,190,248,790,'Milestones',{series:1}),
   block('trend','chart',304,190,484,284,'Progress over time',{chartType:'line',series:1}),
   block('latest','metric',304,498,484,120,'Latest value',{stat:'last'}),
   block('notes','text',304,642,484,338,'Notes',{body:'',fontSize:23})];
  if(name==='poster')blocks=[{...head,fontSize:58,height:150},{...sub,y:196},block('hero-value','metric',32,276,756,180,'Featured value',{series:1,stat:'last',fontSize:88}),block('hero-chart','chart',32,480,756,390,'The data behind the headline',{chartType:'bar',series:1}),block('note','text',40,904,730,110,'Source note',{body:'',fontSize:20})];
  if(name==='wordcloud')blocks=[head,sub,block('words','wordcloud',32,200,756,650,'Words by weight',{series:1,fontSize:76}),block('note','text',40,880,730,100,'Notes',{body:'',fontSize:23})];
  if(name==='blank')blocks=[];
  return normalize({format:'portrait',blocks});
 }
 function resultLayout(name,project){
  if(project.headers.length===3&&(name==='comparison'||name==='report'&&project.queryAudit?.compare&&project.queryAudit.operation==='sum')){
   const [,left,right]=project.headers;
   return normalize({format:'landscape',blocks:[
    block('headline','text',32,24,756,60,'Headline',{body:'{{title}}',fontSize:38}),
    block('subtitle','text',32,88,756,36,'Subtitle',{body:'{{subtitle}}',fontSize:16}),
    block('left-total','metric',32,128,174,92,left+' total',{series:1,stat:'sum',fontSize:30}),
    block('right-total','metric',226,128,174,92,right+' total',{series:2,stat:'sum',fontSize:30}),
    block('overall-gap','metric',420,128,174,92,'Overall gap · A − B',{
     operation:'formula',formula:'SUM('+formulas.reference(left)+') - SUM('+formulas.reference(right)+')',
     completeRows:false,fontSize:30,color:'#b5c6ff'}),
    block('paired-gap','metric',614,128,174,92,'Matched gap · A − B',
     {series:1,secondarySeries:2,operation:'difference',stat:'sum',fontSize:30,color:'#b5c6ff'}),
    block('comparison','chart',32,234,756,176,'Comparison by category',{chartType:'bar',series:0,animateChart:true}),
    block('coverage-note','text',40,416,740,40,'Coverage note',{
     body:'Overall compares the two totals. Matched uses only categories with both values.',fontSize:15,color:'#bac3d5'})
   ]});
  }
  if(name!=='report'||project.rows.length!==1||project.headers.length!==2)return layout(name,project.headers);
  return normalize({format:'landscape',blocks:[
   block('headline','text',32,32,756,84,'Headline',{body:'{{title}}',fontSize:48}),
   block('subtitle','text',32,116,756,44,'Subtitle',{body:'{{subtitle}}',fontSize:18}),
   block('result','metric',32,170,756,220,String(project.rows[0][0]),{series:1,stat:'last',fontSize:88})
  ]});
 }
 const presets=[['budget','Budget variance review','Actual spending, budget and variance by category'],['conversion','Pipeline conversion review','Cohort stage counts and pooled conversion rates'],['margin','Quarterly gross margin','Gross profit, pooled margin and quarterly revenue and cost'],['wordcloud','Word cloud','Editable words, weighted sizes and individual animation'],['report','Performance report','Headline, three metrics and connected charts'],['scorecard','Totals and ratios','Totals, difference and a pooled percentage'],['flow','Earnings flow','Revenue streams, costs and profit'],['mix','Revenue breakdown','Composition, ranking and context'],['comparison','Comparison brief','Two series with a shared scale and scorecard'],['timeline','Milestone story','A timeline beside the data'],['poster','Data poster','A single figure with supporting evidence']];
 const galleryMetric=(id,x,y,width,title,series,stat,extra={})=>block(id,'metric',x,y,width,98,title,{series,stat,fontSize:38,fill:'#1b2230',...extra});
 const galleryChart=(id,x,y,width,height,title,chartType,series,chartOptions={})=>block(id,'chart',x,y,width,height,title,{chartType,series,chartOptions,fill:'#151b27'});
 const galleryNote=(id,x,y,width,height,body)=>block(id,'text',x,y,width,height,'Interpretation',{body,fontSize:20,color:'#cbd3e5'});
 const galleryLayouts=[
  {
   id:'service-reliability',title:'Service reliability dashboard',description:'Incident volume and monthly recovery time',purpose:'trend',
   format:'landscape',subtitle:'Platform operations · monthly service trends',color:'#92beff',
   headers:['Month','Incidents','Recovery minutes'],rows:[['Jan',14,48],['Feb',9,41],['Mar',12,36],['Apr',6,38],['May',8,29]],
   blocks:()=>[
    galleryMetric('incidents',32,104,180,'Total incidents',1,'sum'),
    galleryMetric('latest',224,104,180,'Latest monthly avg (min)',2,'last'),
    galleryMetric('peak',416,104,180,'Peak monthly avg (min)',2,'maximum'),
    block('weighted-recovery','metric',608,104,180,98,'Per incident avg (min)',{operation:'formula',formula:'SUM([Incidents] * [Recovery minutes]) / SUM([Incidents])',completeRows:true,fontSize:32}),
    {...galleryChart('volume',32,214,370,240,'Incidents by month','bar',1,{legend:false}),animateChart:true},
    {...galleryChart('recovery',418,214,370,240,'Average recovery minutes by month','line',2,{legend:false}),animateChart:true}
   ]
  },
  {
   id:'commuter-modes',title:'Commuter mode split',description:'Share of trips and counts by mode',purpose:'parts',
   format:'square',subtitle:'Travel survey · one main mode per trip',color:'#94d6a7',
   headers:['Mode','Trips'],rows:[['Rail',365],['Bus',218],['Car',174],['Bike',97],['Walk',76]],
   blocks:()=>[
    {...galleryChart('share',32,106,756,410,'Share of reported trips','donut',1),animateChart:true},
    galleryMetric('trips',32,538,244,'Reported trips',1,'sum'),
    {...galleryChart('counts',294,538,494,254,'Trip counts by mode','horizontal',1,{legend:false}),animateChart:true},
    block('scope','text',40,670,224,100,'Leading mode',{body:'{{leadingMode}}',series:1,fontSize:19,fontWeight:700})
   ]
  },
  {
   id:'clinic-wait-times',title:'Clinic wait time profile',description:'Wait-time distribution and extremes',purpose:'distribution',
   format:'portrait',subtitle:'Check-in to first contact · minutes per visit',color:'#faa985',
   headers:['Visit','Wait minutes'],rows:[3,5,5,7,8,8,9,11,13,15,16,17,19,22,31,42].map((wait,i)=>['Visit '+(i+1),wait]),
   blocks:()=>[
    galleryChart('histogram',32,114,756,360,'Wait time frequency','histogram',1,{histogramBinCount:7,legend:false}),
    galleryMetric('average',32,498,180,'Average wait (min)',1,'average'),
    block('median-wait','metric',224,498,180,98,'Median wait (min)',{
     operation:'formula',formula:'MEDIAN([Wait minutes])',fontSize:38
    }),
    galleryMetric('longest',416,498,180,'Longest wait (min)',1,'maximum'),
    galleryMetric('recorded-waits',608,498,180,'Recorded waits',1,'count'),
    galleryChart('range',32,620,756,314,'Median, quartiles and outliers','box',1,{legend:false}),
    block('scope','text',32,954,756,56,'How to read the box plot',{body:'{{clinicWaitSpread}}',series:1,fontSize:17})
   ]
  },
  {
   id:'solar-weather',title:'Solar output and sunlight',description:'Scatterplot, trendline and Pearson correlation',purpose:'relationship',
   format:'square',subtitle:'One solar array · daily observations',color:'#f5c47e',
   headers:['Sunlight hours','Energy (kWh)'],rows:[['1.5',9],['2',13],['3.1',20],['3.6',18],['4.4',29],['5',31],['6.2',38],['7',43]],
   blocks:()=>[
    galleryChart('relationship',32,112,756,438,'Energy generated vs. sunlight','scatter',1,{scatterTrendline:true,xTitle:'Sunlight hours',yTitle:'Energy (kWh)',legend:false}),
    galleryMetric('average',32,572,370,solarAverageTitle,1,'average'),
    block('correlation','text',418,583,370,75,'Correlation and paired count',{body:'{{scatterCorrelation}}',series:1,fontSize:17,color:'#cbd3e5'}),
    galleryNote('scope',32,688,756,88,'Each dot represents one day. The dashed fit and correlation summarize all paired days, even when a single day is selected.')
   ]
  },
  {
   id:'fundraising-run',title:'Fundraising campaign progress',description:'Weekly fundraising and progress toward the goal',purpose:'trend',
   format:'square',subtitle:'Community campaign · cumulative amounts',color:'#75ddbf',
   headers:['Week','Raised','Goal'],rows:[['Week 1',4800,25000],['Week 2',9200,25000],['Week 3',15050,25000],['Week 4',20110,25000],['Week 5',23850,25000]],
   blocks:()=>[
    block('raised','metric',32,110,180,98,'Raised to date',{series:1,stat:'last',fontSize:34}),
    block('goal','metric',224,110,180,98,'Campaign goal',{series:2,stat:'last',fontSize:34}),
    block('goal-progress','metric',416,110,180,98,'Goal reached',{operation:'formula',formula:'100 * (LAST([Raised]) / LAST([Goal]))',metricFormat:'percent',completeRows:false,fontSize:34}),
    block('goal-gap','metric',608,110,180,98,'Gap to goal',{operation:'formula',formula:'LAST([Goal]) - LAST([Raised])',metricFormat:'signed',completeRows:false,fontSize:32}),
    {...galleryChart('track',32,232,756,420,'Cumulative giving and goal','line',0,{points:true}),animateChart:true},
    galleryNote('scope',32,674,756,96,'Progress and gap use figures for the same week. A negative gap means the goal was exceeded.')
   ]
  },
  {
   id:'trail-visits',title:'Trail visitor patterns',description:'Seasonal totals and trail-by-month demand',purpose:'relationship',
   format:'landscape',subtitle:'Park counters · monthly trail entries',color:'#a6b5ff',
   headers:['Month','Ridge','Creek','Meadow'],rows:[['Mar',120,264,151],['Apr',206,310,178],['May',358,401,256],['Jun',489,380,305],['Jul',466,302,377]],
   blocks:()=>[
    galleryMetric('ridge',578,104,210,'Ridge total',1,'sum'),
    galleryMetric('creek',578,220,210,'Creek total',2,'sum'),
    galleryMetric('meadow',578,336,210,'Meadow total',3,'sum'),
    {...galleryChart('matrix',32,104,530,332,'Trail entries by month','heatmap',0),chartSeries:[1,2,3],animateChart:true},
    block('peak-trail','text',40,446,520,34,'Busiest trail and month',{body:'{{trailPeak}}',fontSize:15,fontWeight:700})
   ]
  },
  {
   id:'food-rescue',title:'Food rescue impact',description:'Recovered weight, leading source and contribution shares',purpose:'parts',
   format:'portrait',subtitle:'Food rescue network · kilograms collected',color:'#c4dc86',
   headers:['Source','Kilograms'],rows:[['Supermarkets',670],['Restaurants',220],['Farms',485],['Bakeries',192],['Events',131]],
   blocks:()=>[
    {...galleryMetric('total',32,112,284,'Kilograms recovered',1,'sum'),height:116,fontSize:56},
    block('leading-source','text',330,133,448,82,'Leading source',{body:'{{leadingRescueSource}}',series:1,fontSize:22,fontWeight:700,color:'#c4dc86'}),
    galleryChart('sources',32,250,756,352,'Share of recovered weight','treemap',1,{legend:false}),
    {...galleryChart('weights',32,620,756,310,'Kilograms by source','horizontal',1,{legend:false,dataLabels:true}),animateChart:true},
    block('scope','text',32,948,756,54,'Source coverage',{body:'{{foodRescueCoverage}}',series:1,fontSize:16,color:'#cbd3e5'})
   ]
  },
  {
   id:'program-intake',title:'Training program intake',description:'Application funnel, enrollment conversion, and largest stage drop-off',purpose:'compare',
   format:'landscape',subtitle:'One training cohort · applicants through enrollment',color:'#c7a9f7',
   headers:['Stage','People'],rows:[['Applied',480],['Eligible',282],['Invited',171],['Accepted',126],['Enrolled',93]],
   blocks:()=>[
    {...galleryChart('stages',32,106,518,246,'People at each stage','funnel',1,{dataLabels:true,legend:false}),animateChart:true},
    galleryMetric('applied',566,106,222,'Applicants',1,'last',{operation:'formula',formula:'FIRST([People])',completeRows:false}),
    galleryMetric('enrolled',566,222,222,'Enrolled',1,'last'),
    galleryMetric('conversion',566,338,222,'Applicant enrollment',1,'last',{
     operation:'formula',formula:'100 * (LAST([People]) / FIRST([People]))',metricFormat:'percent',completeRows:false
    }),
    block('intake-drop-off','text',32,368,518,76,'Largest drop-off',{body:'{{intakeDropOff}}',series:1,fontSize:16,color:'#c7a9f7'})
   ]
  },
  {
   id:'library-expansion',title:'Library expansion milestones',description:'A branch-opening timeline and running service capacity',purpose:'trend',
   format:'portrait',subtitle:'Expansion program · staffed desks after each opening',color:'#a1bfff',
   headers:['Milestone','Staffed desks'],rows:[['Apr · Pilot opens',4],['Jun · West branch',10],['Sep · River branch',18],['Nov · East branch',26],['Feb · Central wing',40]],
   blocks:()=>[
    block('schedule','timeline',32,118,360,620,'Opening sequence',{series:1,fill:'#151b27'}),
    galleryChart('capacity',410,118,378,420,'Staffed desks over time','step',1,{legend:false,showXAxis:false}),
    galleryMetric('current',410,562,378,'Staffed desks at latest opening',1,'last'),
    galleryNote('scope',32,770,756,170,'Each point is the total across all branches after the named opening.')
   ]
  },
  {
   id:'energy-balance',title:'Building energy balance',description:'A consumption bridge from opening baseline to final total',purpose:'compare',
   format:'square',subtitle:'Retrofit program · annualized changes in MWh',color:'#85dbbc',
   headers:['Retrofit change','MWh'],rows:[['Lighting',-36],['HVAC controls',-24],['Extended hours',17],['Insulation',-18],['New equipment',9]],
   blocks:()=>[
    galleryMetric('net',32,110,756,'Net annual change (MWh)',1,'sum',{metricFormat:'signed'}),
    galleryChart('bridge',32,232,756,430,'From baseline to revised consumption','waterfall',1,{waterfallOpening:'240',waterfallTotal:true,legend:false}),
    galleryNote('scope',32,682,756,94,'The bridge starts at a baseline of 240 MWh. Negative changes lower the annual total.')
   ]
  },
  {
   id:'staff-feedback',title:'Staff feedback themes',description:'A weighted word cloud beside a ranked count chart',purpose:'distribution',
   format:'square',subtitle:'Open-ended survey · coded mentions',color:'#c8adf2',
   headers:['Theme','Mentions'],rows:[['Flexibility',73],['Training',59],['Mentoring',48],['Feedback',43],['Planning',32],['Focus',27],['Mobility',19],['Resources',17]],
   blocks:()=>[
    block('themes','wordcloud',32,104,756,344,'Feedback themes',{series:1,fontSize:73,fill:'#222039',color:'#e1cdfd'}),
    galleryChart('counts',32,470,756,322,'Mentions by theme','horizontal',1,{legend:false})
   ]
  }
 ];
 const galleryPresets=[...presets,...galleryLayouts.map(({id,title,description,purpose})=>[id,title,description,purpose])];
 function exampleProject(name,initial){
  const p={...initial,infographic:layout(name),projectName:'Untitled infographic',title:presets.find(p=>p[0]===name)?.[1]||'Performance report',subtitle:'',overlays:[],markers:[],motion:'none',source:'Illustrative dataset',sourceLinks:[],sourceRows:[],link:'',sourceNote:'',background:'#0b0d12',color:'#8ea7fa'};
  const gallery=galleryLayouts.find(item=>item.id===name);
  if(gallery){
   const {title,subtitle,color,format,headers,rows,blocks}=gallery;
   return {...p,...(['fundraising-run','clinic-wait-times','service-reliability','commuter-modes','trail-visits','food-rescue','program-intake'].includes(name)?{motion:'build',motionTrigger:'click',motionSequence:'elements'}:{}),title,subtitle,color,headers:headers.slice(),rows:rows.map(row=>row.slice()),infographic:normalize({
    format,blocks:[
     block('headline','text',32,18,756,50,'Headline',{body:'{{title}}',fontSize:36}),
     block('subtitle','text',32,68,756,30,'Subtitle',{body:'{{subtitle}}',fontSize:16,color:'#b5bac5'}),
     ...blocks()
    ]
   })};
  }
  if(name==='budget'){
   const headers=['Department','Actual','Budget'];
   Object.assign(p,{headers,rows:[['Operations',145,130],['Marketing',98,110],['Product',122,100],['Support',84,90],['Facilities',58,65]],
    infographic:layout(name,headers),subtitle:'Q2 operating expenses · illustrative figures in $000s',motion:'build',motionTrigger:'click',motionSequence:'elements'});
  }
  if(name==='conversion'){
   const headers=['Cohort','Leads','Qualified','Won'];
   Object.assign(p,{headers,rows:[['Jan',400,160,40],['Feb',200,100,30],['Mar',100,65,25]],infographic:layout(name,headers),
    subtitle:'Acquisition cohorts · illustrative counts',motion:'build',motionTrigger:'click'});
  }
  if(name==='margin')Object.assign(p,{headers:['Quarter','Revenue','Cost'],rows:[['Q1',100,80],['Q2',200,130],['Q3',150,90],['Q4',50,40]],subtitle:'Quarterly revenue and cost · illustrative figures',motion:'build',motionTrigger:'click'});
  if(name==='scorecard')Object.assign(p,{headers:['Region','Revenue','Cost'],rows:[['North',120,80],['South',90,60],['West',150,95],['East',110,75]]});
  if(name==='wordcloud'){
   const terms=[
    ['Onboarding',100,'#e9f0ff'],['Setup',61,'#a8bbff'],['Navigation',43,'#b4a8ee'],
    ['Templates',36,'#85dbca'],['Guidance',26,'#a8bbff'],['Search',20,'#f6c895'],
    ['Clarity',15,'#85dbca'],['Help',12,'#e9f0ff'],['Speed',10,'#b4a8ee'],
    ['Import',8,'#f6c895'],['Shortcuts',6,'#a8bbff'],['Sharing',5,'#85dbca']
   ];
   Object.assign(p,{
    title:'Product feedback',headers:['Theme','Mentions'],rows:terms.map(([word,weight])=>[word,weight]),
    infographic:normalize({format:'landscape',blocks:[
     block('words','wordcloud',20,16,780,440,'Product feedback · themes by mentions',{
      series:1,fontSize:88,fontWeight:700,fill:'#161d31',color:'#c6d5f0',
      wordStyles:terms.map(([word,,color])=>({word,color}))
     })
    ]})
   });
  }
  if(name==='flow')Object.assign(p,{headers:['Source','Revenue','Cost of revenue','Gross profit','Operating costs','Net income'],rows:[['Products',60,null,null,null,null],['Services',40,null,null,null,null],['Revenue',null,40,60,null,null],['Gross profit',null,null,null,25,35]],motion:'build',motionTrigger:'click',motionSequence:'elements'});
  if(name==='mix')Object.assign(p,{headers:['Segment','Revenue'],rows:[['Subscriptions',48],['Services',24],['Products',18],['Other',10]]});
  if(name==='comparison')Object.assign(p,{headers:['Criterion','Option A','Option B'],rows:[['Quality',82,74],['Speed',68,90],['Reach',91,76],['Retention',77,84],['Efficiency',86,72]]});
  return p;
 }
 function example(name,initial){
  const project=exampleProject(name,initial);
  const blocks=project.infographic.blocks.map(block=>block.kind==='shape'?block:{...block,transparentBackground:true});
  return {...project,transparentBackground:true,infographic:{...project.infographic,blocks}};
 }
 function exportRuntime(project){
  const doc=normalize(project.infographic),metrics=Object.fromEntries(doc.blocks.filter(b=>b.kind==='metric').map(b=>[b.id,project.rows.map((_,i)=>metricDisplay(project,b,i))]));
  const runtime=function(rows,metrics,bindControls,update){
   const root=document.querySelector('svg[data-infographic]');
   if(root)bindControls(root,index=>update(root,rows,index,(id,rowIndex)=>metrics[id]?.[rowIndex]));
  };
  return '<script>('+runtime.toString()+')('+JSON.stringify(project.rows).replaceAll('<','\\u003c')+','+JSON.stringify(metrics).replaceAll('<','\\u003c')+','+bindFilterControls.toString()+','+updateFilter.toString()+');</script>';
 }

 return {normalize,decodeReferenceLineBreaks,maxBlocks,shapeTypes,minimumBlockWidth,minimumBlockHeight,chartOptions,metric,metricText,metricNotes,panelColumns,snapAlignment,clearAlignment,operations,formulas,number,render,flow,flowData,flowKey,cloud,interactions,bindEditor,layout,resultLayout,presets,galleryPresets,example,formats,kinds,charts,stats,exportRuntime};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=InfographicStudio;
