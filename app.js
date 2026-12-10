// BEGIN RECOVERY FALLBACK
{
// Working state is tab-scoped; uploaded file bytes stay in this browser's IndexedDB.
const recoveryAPI=(()=>{
 const snapshotKey='chartform-working-session';let session;
 try{session=sessionStorage.getItem('chartform-recovery-id');if(!session){session=crypto.randomUUID();sessionStorage.setItem('chartform-recovery-id',session)}}catch{session='fallback'}
 let connection;
 function open(){
  if(connection)return connection;
  connection=new Promise((resolve,reject)=>{
   if(typeof indexedDB==='undefined'){reject(Error('Browser file recovery is unavailable'));return}
   const request=indexedDB.open('chartform-recovery',2);
   request.onupgradeneeded=()=>{const db=request.result,store=db.objectStoreNames.contains('files')?request.transaction.objectStore('files'):db.createObjectStore('files',{keyPath:'key'});if(!store.indexNames.contains('session'))store.createIndex('session','session')};
   request.onerror=()=>reject(request.error||Error('Could not open file recovery'));
   request.onsuccess=()=>{request.result.onversionchange=()=>request.result.close();resolve(request.result)};
  });return connection;
 }
 async function transaction(mode,run){
  const db=await open();return new Promise((resolve,reject)=>{
   const tx=db.transaction('files',mode);let result;
   try{const request=run(tx.objectStore('files'));if(request)request.onsuccess=()=>{result=request.result}}catch(error){reject(error);return}
   tx.oncomplete=()=>resolve(result);tx.onerror=tx.onabort=()=>reject(tx.error||Error('Could not save file recovery'));
  });
 }
 return {
  field(snapshot,key,legacy){return snapshot?snapshot[key]??null:legacy},
  projectVersions(projects,record){
   const previous=projects.find(item=>item.id===record.id);
   if(!previous&&projects.length>=20)throw Error('The library has 20 projects. Export this project as JSON or save under an existing name');
   const clone=value=>JSON.parse(JSON.stringify(value));
   const changed=previous&&JSON.stringify(previous.project)!==JSON.stringify(record.project);
   const versions=(changed?[{savedAt:previous.savedAt,project:previous.project},...(previous.versions||[])]:previous?.versions||[]).filter(item=>item?.project&&Array.isArray(item.project.rows)).slice(0,4);
   return [{...clone(record),versions:clone(versions)},...projects.filter(item=>item.id!==record.id)];
  },
  readSession(){try{const value=JSON.parse(sessionStorage.getItem(snapshotKey));return value?.version===1?value:null}catch{return null}},
  writeSession(value){try{sessionStorage.setItem(snapshotKey,JSON.stringify({...value,version:1}));return true}catch{return false}},
  saveFile(path,file){return transaction('readwrite',store=>store.put({key:session+'\0'+path,session,path,name:file.name,type:file.type,lastModified:file.lastModified,blob:file}))},
  removeFile(path){return transaction('readwrite',store=>store.delete(session+'\0'+path))},
  async files(){return (await transaction('readonly',store=>store.index('session').getAll(session)))}
 };
})();

if(typeof StudioRecovery==='undefined')globalThis.StudioRecovery=recoveryAPI;else Object.assign(StudioRecovery,recoveryAPI);
}
// END RECOVERY FALLBACK
// BEGIN INFOGRAPHIC ENGINE
// Shared, bounded arithmetic interpreter for editable metric formulas.
const MetricFormulas=(()=>{
 const functions=new Set(['SUM','AVG','AVERAGE','MIN','MAX','COUNT','FIRST','LAST','PREVIOUS','MEDIAN','ABS']);
 const finite=value=>typeof value==='number'&&Number.isFinite(value);
 function compile(source,headers){
  if(typeof source!=='string'||!source.trim()||source.length>1000)throw Error('Enter a formula of up to 1,000 characters.');
  const tokens=[];let position=0;
  while(position<source.length){const rest=source.slice(position);if(/^\s/.test(rest)){position++;continue;}let match;
   if(rest[0]==='['){let name='',i=1,closed=false;for(;i<rest.length;i++){if(rest[i]===']'){if(rest[i+1]===']'){name+=']';i++;continue;}closed=true;i++;break;}name+=rest[i];}if(!closed)throw Error('Close the column reference with ].');tokens.push({type:'column',value:name});position+=i;}
   else if((match=rest.match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i))){const value=Number(match[0]);if(!finite(value))throw Error('Use finite numbers.');tokens.push({type:'number',value});position+=match[0].length;}
   else if((match=rest.match(/^[a-z]+/i))){tokens.push({type:'function',value:match[0].toUpperCase()});position+=match[0].length;}
   else if('−–—×÷'.includes(rest[0])){tokens.push({type:({'−':'-','–':'-','—':'-','×':'*','÷':'/'})[rest[0]]});position++;}
   else if('+-*/()'.includes(rest[0])){tokens.push({type:rest[0]});position++;}
   else throw Error('Use numbers, [column names], +, −, ×, / and supported functions.');
   if(tokens.length>256)throw Error('This formula is too long.');
  }
  let cursor=0,nodes=0;const references=new Map(),take=type=>tokens[cursor]?.type===type?(cursor++,true):false;
  function node(value){if(++nodes>128)throw Error('Simplify this formula.');return value;}
  function expression(min=0,depth=0){if(depth>24)throw Error('This formula is nested too deeply.');let left;const token=tokens[cursor++];if(!token)throw Error('Complete the formula.');
   if(token.type==='number')left=node({type:'number',value:token.value});
   else if(token.type==='column'){const key=token.value.trim().toLowerCase(),matches=headers.slice(1).map((name,i)=>({name,index:i+1})).filter(item=>item.name.trim().toLowerCase()===key);if(matches.length!==1)throw Error('Choose a unique numeric column named '+token.value+'.');const ref=matches[0];references.set(ref.index,ref.name);left=node({type:'column',index:ref.index});}
   else if(token.type==='+'||token.type==='-')left=node({type:'unary',op:token.type,child:expression(3,depth+1)});
   else if(token.type==='('){left=expression(0,depth+1);if(!take(')'))throw Error('Close the parenthesis.');}
   else if(token.type==='function'){if(!functions.has(token.value))throw Error('Use SUM, AVG, MIN, MAX, COUNT, FIRST, LAST, PREVIOUS, MEDIAN or ABS.');if(!take('('))throw Error('Add ( after '+token.value+'.');const child=expression(0,depth+1);if(!take(')'))throw Error('Close the '+token.value+' function.');left=node({type:'function',name:token.value,child});}
   else throw Error('Add a number, column or calculation here.');
   while(cursor<tokens.length){const op=tokens[cursor].type,precedence=['+','-'].includes(op)?1:['*','/'].includes(op)?2:0;if(!precedence||precedence<min)break;cursor++;left=node({type:'binary',op,left,right:expression(precedence+1,depth+1)});}return left;
  }
  const ast=expression();if(cursor!==tokens.length)throw Error('Check the operators and parentheses.');
  function vector(value){return value.type==='column'||value.type==='unary'&&vector(value.child)||value.type==='binary'&&(vector(value.left)||vector(value.right))||value.type==='function'&&value.name==='ABS'&&vector(value.child);}
  if(vector(ast))throw Error('Use SUM or another aggregation around column values.');
  return {ast,references:[...references].map(([index,name])=>({index,name}))};
 }
 function stableSum(values){let sum=0,correction=0;for(const value of values){const next=sum+value;correction+=Math.abs(sum)>=Math.abs(value)?sum-next+value:value-next+sum;sum=next;}const result=sum+correction;return finite(result)?result:null;}
 function calculate(plan,rows,{completeRows=true}={}){
  const mask=rows.map(row=>plan.references.every(ref=>finite(row?.[ref.index]))),used=mask.filter(Boolean).length;
  const arithmetic=(op,a,b)=>{if(!finite(a)||!finite(b)||op==='/'&&b===0)return null;const value=op==='+'?a+b:op==='-'?a-b:op==='*'?a*b:a/b;return finite(value)?value:null;};
  const map=(value,fn)=>Array.isArray(value)?value.map(fn):fn(value);
  function run(ast){
   if(ast.type==='number')return ast.value;
   if(ast.type==='column')return rows.map((row,i)=>(!completeRows||mask[i])&&finite(row?.[ast.index])?row[ast.index]:null);
   if(ast.type==='unary')return map(run(ast.child),value=>finite(value)?ast.op==='-'?-value:value:null);
   if(ast.type==='binary'){const a=run(ast.left),b=run(ast.right);return Array.isArray(a)||Array.isArray(b)?rows.map((_,i)=>arithmetic(ast.op,Array.isArray(a)?a[i]:a,Array.isArray(b)?b[i]:b)):arithmetic(ast.op,a,b);}
   const raw=run(ast.child);if(ast.name==='ABS')return map(raw,value=>finite(value)?Math.abs(value):null);
   const ordered=Array.isArray(raw)?raw:[raw],values=ordered.filter(finite);
   if(ast.name==='COUNT')return values.length;if(ast.name==='FIRST')return finite(ordered[0])?ordered[0]:null;if(ast.name==='LAST')return finite(ordered.at(-1))?ordered.at(-1):null;if(ast.name==='PREVIOUS')return finite(ordered.at(-2))?ordered.at(-2):null;if(!values.length)return null;
   if(ast.name==='SUM'){
    const total=stableSum(values);
    if(total!==null)return total;
    const scale=values.reduce((max,value)=>Math.max(max,Math.abs(value)),0);
    const normalized=stableSum(values.map(value=>value/scale));
    const restored=normalized===null?null:normalized*scale;
    return finite(restored)?restored:null;
   }
   if(ast.name==='MIN')return values.reduce((min,value)=>Math.min(min,value),Infinity);if(ast.name==='MAX')return values.reduce((max,value)=>Math.max(max,value),-Infinity);
   if(ast.name==='MEDIAN'){const sorted=[...values].sort((a,b)=>a-b),middle=Math.floor(sorted.length/2);return sorted.length%2?sorted[middle]:sorted[middle-1]/2+sorted[middle]/2;}
   const scale=values.reduce((max,value)=>Math.max(max,Math.abs(value)),0);return scale?stableSum(values.map(v=>v/scale))/values.length*scale:0;
  }
  const {ast}=plan;
  const hasBase=ast.type==='binary'&&ast.op==='/'&&ast.right.type==='function'&&ast.right.name==='SUM'&&ast.right.child.type==='column';
  const base=hasBase?run(ast.right):undefined;
  const value=hasBase?arithmetic('/',run(ast.left),base):run(ast);
  return {value:finite(value)?value:null,base,used,total:rows.length,references:plan.references,completeRows};
 }
 function evaluate(source,project,options){try{return {...calculate(compile(source,project.headers),project.rows,options),error:null};}catch(error){return {value:null,used:0,total:project.rows.length,references:[],error:error.message};}}
 const reference=name=>'['+String(name).replaceAll(']',']]')+']';
 // Keep precision outside the expression so column names can contain a pipe.
 function mapTextBindings(body,replace){
  return body.replace(/\{\{=((?:\[(?:[^\]\r\n]|\]\])*\]|(?!\}\})[^\r\n])*?)(\}\}|(?=\r?$))/gm,(token,source,closed)=>{
   const [,formula,digits]=source.match(/^([\s\S]*?)(?:\|\s*(\d+)\s*)?$/);
   const decimals=digits===undefined?undefined:Number(digits);
   return replace(closed&&(decimals===undefined||decimals<=8)?formula.trim():null,decimals,token);
  });
 }
 return {compile,calculate,evaluate,reference,mapTextBindings};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=MetricFormulas;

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

// END INFOGRAPHIC ENGINE
const $ = id => document.getElementById(id);

const chartNumberFormats=new Map();
function chartNumber(value,project,notation='standard'){
 const decimals=Number.isInteger(project?.decimals)&&project.decimals>=0&&project.decimals<=8?project.decimals:2;
 const key=notation+decimals;
 if(!chartNumberFormats.has(key))chartNumberFormats.set(key,new Intl.NumberFormat(undefined,{notation,maximumFractionDigits:decimals,signDisplay:'negative'}));
 return chartNumberFormats.get(key).format(value);
}
const initial = {
 infographic:null,comparisonFrom:null,comparisonTo:null,comparisonScale:'values',sourceLinks:[],sourceRows:[],sourceRetrievedAt:'',webDataEdited:false,detachedLegends:{},queryAudit:null,referenceImage:'',referenceName:'',projectName:'Untitled project',title:'Revenue by quarter', subtitle:'Illustrative example · ₹ crore',
 histogramMin:'',histogramMax:'',histogramBinCount:'',histogramPercent:false,scatterTrendline:false,scatterResiduals:false,heatmapLimit:'',waterfallTotal:false,waterfallOpening:'',dataLabels:false,dataLabelPosition:'auto',dataLabelContent:'value',dataLabelSize:'auto',dataLabelDensity:'auto',barWidth:'',axisLabelSize:'',chartHeight:'',decimals:2,showBases:false,baseCaption:'Base (n)',dataBases:[],
 textStyles:{},legendStyles:{},elementPositions:{},legendPosition:'top',legendPositions:{},legendNames:{},hiddenLegends:[],showXAxis:true,showYAxis:true,
 xTitle:'',yTitle:'',comboSecondaryAxis:false,secondaryTitle:'',secondaryMin:'',secondaryMax:'',valueMin:'',valueMax:'',xMin:'',xMax:'',chartFont:'system',gridHorizontal:true,gridVertical:true,seriesColors:{},pointColors:{},type:'line',color:'#849cff',background:'#000000',transparentBackground:false,grid:true,points:true,legend:true,
 headers:['Quarter','Actual','Plan'],
 rows:[['Q1 ’24',24,27],['Q2 ’24',31,31],['Q3 ’24',29,34],['Q4 ’24',42,38],['Q1 ’25',39,41],['Q2 ’25',46,44],['Q3 ’25',53,47],['Q4 ’25',58,51]],
 motion:'none',motionTrigger:'automatic',motionSequence:'elements',motionElements:{},motionElementOrder:[], motionDuration:'1.5',motionKeyTime:'50',motionKeyValue:'50', markers:[],overlays:[], source:'Illustrative dataset'
};
function stored(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
const recoveredStudio=StudioRecovery.readSession();
const legacyReload=performance.getEntriesByType('navigation')[0]?.type==='reload';
const recoveredProject=recoveredStudio?.project||(legacyReload?stored('chartform-project',null):null);
let selectedInfoBlocks=new Set(Array.isArray(recoveredStudio?.ui?.infographicSelection)?recoveredStudio.ui.infographicSelection.filter(id=>typeof id==='string').slice(0,InfographicStudio.maxBlocks):[]);
const formulaDrafts=new Map(Object.entries(recoveredStudio?.ui?.formulaDrafts||{}).filter(([id,value])=>typeof value==='string'&&value.length<=1000));
let editingInfoChart=recoveredStudio?.ui?.infographicEditing||null;
let state=structuredClone(initial), templates=stored('chartform-templates',[]), points=[], imageUrl;
let baseline=StudioRecovery.field(recoveredStudio,'baseline',legacyReload?stored('chartform-baseline',null):null);
let persistedSheetDraft=StudioRecovery.field(recoveredStudio,'sheetDraft',legacyReload?stored('chartform-sheet-draft',null):null);
const redoStack=Array.isArray(recoveredStudio?.redo)?recoveredStudio.redo.slice(-40):[];
const undoStack=Array.isArray(recoveredStudio?.undo)?recoveredStudio.undo.slice(-40):[];
let studioRecoveryReady=false,datasetRestoring=false,recoveryFilesPending=0,recoveryStorageFailed=false,recoveryFileSaveFailed=false;
const chartTypes=['line', 'step', 'area', 'combo', 'bar', 'horizontal', 'stacked', 'lollipop', 'waterfall', 'pie', 'donut', 'scatter', 'histogram', 'heatmap','radar','radarFilled','treemap','funnel','box','candlestick','ohlc','bubble','normalized'];
function recoverableProject(value){
 if(!value||!Array.isArray(value.headers)||value.headers.length<2||value.headers.length>9||
  !Array.isArray(value.rows)||value.rows.length>500||!chartTypes.includes(value.type)||
  ![value.color,value.background].every(color=>/^#[0-9a-f]{6}$/i.test(color)))return false;
 const infographic=InfographicStudio.normalize(value.infographic);
 if(value.infographic&&!infographic)return false;
 const dataFreeInfographic=infographic?.blocks.length>0&&infographic.blocks.every(block=>['text','image','shape'].includes(block.kind));
 return (value.rows.length>0||dataFreeInfographic)&&value.rows.every(row=>Array.isArray(row)&&
  row.length===value.headers.length&&typeof row[0]==='string'&&row.slice(1).every(n=>n===null||Number.isFinite(n)));
}
if(recoverableProject(recoveredProject))state={...structuredClone(initial),...recoveredProject,overlays:identifyOverlays(recoveredProject.overlays)};
if(!recoverableProject(baseline))baseline=null;
const maxProjectSlides=30;
let slideDeck=[{}],activeSlide=0,removedSlide=null;
const slideThumbnails=new WeakMap();

function readSlideDeck(deck,readProject){
 if(!deck)return {active:0,slides:[{}]};
 if(!Array.isArray(deck.slides)||deck.slides.length<2||deck.slides.length>maxProjectSlides||
   !Number.isInteger(deck.active)||deck.active<0||deck.active>=deck.slides.length||deck.slides[deck.active]!==null){
  throw Error('This project has an invalid slide list.');
 }
 return {active:deck.active,slides:deck.slides.map((project,index)=>index===deck.active?{}:{project:readProject(project)})};
}
function installSlideDeck({active,slides}){
 activeSlide=active;
 slideDeck=slides;
 removedSlide=null;
}
try{
 installSlideDeck(readSlideDeck(recoveredStudio?.deck,project=>{
  if(!recoverableProject(project))throw Error('Invalid recovered slide');
  return project;
 }));
}catch{}
function currentSlideProject(){return editingInfoChart?.project||state}
function serializeSlideDeck(){
 if(slideDeck.length===1)return undefined;
 return {active:activeSlide,slides:slideDeck.map((slide,index)=>index===activeSlide?null:slide.project)};
}
function serializeDeckProject(project=currentSlideProject()){
 const deck=serializeSlideDeck();
 return deck?{...project,deck}:project;
}
window.ChartformDeck=Object.freeze({
 getSlideCount:()=>slideDeck.length,
 getSlides({transparent=false}={}){
  return slideDeck.map((slide,index)=>{
   const project=index===activeSlide?currentSlideProject():slide.project;
   const appearance=transparent?{...project,transparentBackground:true}:project;
   return {name:String(project.title??'').trim()||'Slide '+(index+1),svg:svg(-1,appearance),width:820,height:chartHeight(project),background:project.background};
  });
 }
});
const chartAliases={'100% stacked column':'normalized','stock':'candlestick','stock chart':'candlestick','ohlc bars':'ohlc',column:'bar','horizontal bar':'horizontal','stacked column':'stacked','stacked bar':'stacked','step line':'step','column + line':'combo','doughnut':'donut','filled radar':'radarFilled','spider':'radar','spider chart':'radar','box and whisker':'box','radarfilled':'radarFilled'};
const chartTypeNames='100% stacked column|ohlc bars|stock chart|stock|horizontal bar|stacked column|stacked bar|step line|column \\+ line|doughnut|filled radar|spider chart|spider|box and whisker|'+chartTypes.join('|')+'|column';
const chartTypeFor=name=>chartAliases[name.toLowerCase()]||name.toLowerCase();
const axislessTypes=['pie','donut','radar','radarFilled','treemap','funnel','box'];
const supportsAxisLabelSize=type=>type==='box'||!axislessTypes.includes(type);
const categoricalColors=chartSliceTypes;
const sliceColors=chartSlicePalette;
const lineTypes=['line','step','area','combo'];
const colorHex=chartValidColor;
const seriesColor=chartSeriesColor;
const pointColor=chartPointColor;
const chartFonts={system:'system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif' ,arial:'Arial, sans-serif',verdana:'Verdana, sans-serif',trebuchet:'Trebuchet MS, sans-serif',georgia:'Georgia, serif',times:'Times New Roman, serif',courier:'Courier New, monospace'};
const valueRangeTypes=type=>!axislessTypes.includes(type)&&!['heatmap','histogram','waterfall','normalized'].includes(type);
const priceChartTypes=['candlestick','ohlc'];
function priceIssue(row){return chartPriceIssue(row)}
function validPrices(row){
 return priceIssue(row)===null;
}
function validBubble(row){
 return String(row[0]).trim()&&Number.isFinite(Number(row[0]))&&Number.isFinite(row[1])&&Number.isFinite(row[2])&&row[2]>0;
}
function hasNumericScatter(project){
 return ['scatter','bubble'].includes(project.type)&&project.rows.every(row=>String(row[0]).trim()&&Number.isFinite(Number(row[0])));
}
const chartTextFields=['title','subtitle','xTitle','yTitle','secondaryTitle'];
const proportionFields={barWidth:[.2,.9],axisLabelSize:[10,24],chartHeight:[320,480]};
const styleKeys=['comboSecondaryAxis','barWidth','axisLabelSize','chartHeight','type','color','seriesColors','background','grid','gridHorizontal','gridVertical','chartFont','points','legend','motion','motionDuration','motionTrigger','motionSequence','motionKeyTime','motionKeyValue','dataLabels','dataLabelPosition','dataLabelContent','dataLabelSize','dataLabelDensity','showBases','baseCaption','legendPosition','showXAxis','showYAxis','waterfallTotal','waterfallOpening','heatmapLimit','scatterTrendline','scatterResiduals','histogramPercent','histogramMin','histogramMax','histogramBinCount'];
const escape = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function notice(message){$('status').textContent=String(message).replace(/\.$/,'')}
function workspaceLocation(target){
 document.querySelectorAll('[data-workspace]').forEach(button=>{
  if(button.dataset.workspace===target)button.setAttribute('aria-current','location');
  else button.removeAttribute('aria-current');
 });
}
function selectStudioSection(target){
 if(target==='datasetPanel'){
  if($('studioView').classList.contains('viewer-focused'))setViewerFocus(false);
  $('studioView').classList.remove('datasets-collapsed');
  $('toggleDatasets').setAttribute('aria-pressed','true');
  $('datasetPanel').hidden=false;
  workspaceLocation(target);
  return;
 }

 const dock=docks.find(select=>Array.from(select.options).some(option=>option.value===target));
 if(dock){dock.value=target;showDockPanel(dock);}
 workspaceLocation(target);
}
function csvText(){return [state.headers,...state.rows].map(row=>row.map(v=>v==null?'':'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\n')}
function readCsv(text){
 text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 const rows=[];let row=[],field='',quoted=false;
 for(let i=0;i<=text.length;i++){
  const c=text[i];
  if(c==='"'){if(quoted&&text[i+1]==='"'){field+='"';i++}else if(quoted||!field){quoted=!quoted}else{field+=c}}
  else if(!quoted&&(c===','||c==='\n'||c===undefined)){row.push(field.trim());field='';if(c!==','){if(row.some(Boolean))rows.push(row);row=[]}}
  else if(c!==undefined)field+=c;
 }
 if(quoted)throw Error('Close the quoted field in your CSV.');
 const headers=rows.shift();
 if(!headers||headers.length<2||headers.length>9||!rows.length||rows.length>500)throw Error('Use 2–9 columns and 1–500 data rows.');
 const parsed=rows.map(r=>{
  if(!r[0]||r.length!==headers.length)throw Error('Every row needs a category and the same number of columns.');
  return [r[0],...r.slice(1).map(parseSeriesValue)];
 });
 if(!parsed.some(r=>r.slice(1).some(v=>v!==null)))throw Error('Enter at least one numeric value.');
 return {headers,rows:parsed};
}
function parseSeriesValue(value){
 if(!value)return null;
 const number=Number(value);
 if(!Number.isFinite(number)||Math.abs(number)>1e100)throw Error('Series values must be numbers or blank.');
 return number;
}
function identifyOverlays(overlays){
 if(!Array.isArray(overlays))return [];
 const seen=new Set();
 return overlays.filter(item=>item&&typeof item==='object').map(item=>{
  let id=item.id;
  if(typeof id!=='string'||!/^overlay-[a-z0-9-]{1,72}$/i.test(id)||seen.has(id)){
   id='overlay-'+Array.from(crypto.getRandomValues(new Uint32Array(4)),number=>number.toString(16).padStart(8,'0')).join('');
  }
  seen.add(id);
  return id===item.id?item:{...item,id};
 });
}
function applyState(next,preserveRedo=false){
 if(next.overlays!==state.overlays&&Array.isArray(next.overlays))next={...next,overlays:identifyOverlays(next.overlays)};
 if(next.infographic)next={...next,infographic:InfographicStudio.normalize(next.infographic)};
 if(!preserveRedo)redoStack.length=0;
 if(next.rows!==state.rows){stopPlayback();playIndex=0;showPlayhead=false;lastInspectedRow=null}
 state=next;
 render();
 try{localStorage.setItem('chartform-project',JSON.stringify(state))}catch{}
 persistStudioRecovery();
}
function sameTableEntries(next,previous){
 return next===previous||JSON.stringify(next)===JSON.stringify(previous);
}
function editedSourceDetails(){
 return {webDataEdited:true,sourceRows:[],sourceNote:'Edited from published data'};
}
function update(changes){
 const next={...state,...changes};
 const dataChanged=!sameTableEntries(next.rows,state.rows)||!sameTableEntries(next.headers,state.headers);
 if(changes.rows&&changes.rows!==state.rows&&!Object.hasOwn(changes,'dataBases')){
  const sameCategories=changes.rows.length===state.rows.length&&changes.rows.every((row,index)=>row[0]===state.rows[index][0]);
  if(!sameCategories)next.dataBases=[];
 }
 if(changes.rows&&changes.rows!==state.rows){
  if(!Object.hasOwn(changes,'pointColors'))next.pointColors={};
  if(!Object.hasOwn(changes,'categoryColorSlots')&&(changes.rows.length!==state.rows.length||changes.rows.some((row,index)=>row[0]!==state.rows[index][0])))next.categoryColorSlots=[];
 }
 if(changes.rows&&changes.rows!==state.rows&&!Object.hasOwn(changes,'motionElements')){
  const same=changes.rows.length===state.rows.length&&changes.rows.every((row,index)=>row[0]===state.rows[index][0])&&(!changes.headers||JSON.stringify(changes.headers)===JSON.stringify(state.headers));
  if(!same){next.motionElements={};next.motionElementOrder=[];if(!Object.hasOwn(changes,'detachedLegends'))next.detachedLegends={}}
 }
 if(!Object.hasOwn(changes,'sourceLinks')){
  if(changes.rows&&Object.hasOwn(changes,'source'))Object.assign(next,{sourceLinks:[],sourceRows:[],sourceRetrievedAt:'',webDataEdited:false,sourceNote:changes.sourceNote||''});
  else if(dataChanged&&state.sourceLinks?.length)Object.assign(next,editedSourceDetails());
  else if(dataChanged&&!Object.hasOwn(changes,'sourceNote'))next.sourceNote='';
 }
 if(dataChanged&&!Object.hasOwn(changes,'queryAudit'))next.queryAudit=null;
 if(changes.rows && changes.rows!==state.rows && !Object.hasOwn(changes,'markers'))next.markers=[];
 if(Object.keys(next).every(key=>next[key]===state[key]))return;
 undoStack.push(state);
 if(undoStack.length>40)undoStack.shift();
 applyState(next);
}
function chartHistoryHint(action,project){
 const shortcut=action==='Undo'?'Ctrl/⌘+Z':'Ctrl/⌘+Shift+Z';
 const title=typeof project?.title==='string'?project.title.trim():'';
 return action+' ('+shortcut+')'+(title?' · Restore “'+title+'”':'');
}
function undo(){
 const previous=undoStack.pop();
 if(!previous)return false;
 redoStack.push(state);
 applyState(previous,true);
 return true;
}
function redo(){
 const next=redoStack.pop();
 if(!next)return false;
 undoStack.push(state);
 if(undoStack.length>40)undoStack.shift();
 applyState(next,true);
 return true;
}
const summaryColumns=['count','missing','mean','min','q1','median','q3','max','sd'];
function chartDataSummary(){return state.headers.slice(1).map((name,index)=>({name,...chartSeriesStatistics(state.rows.map(row=>row[index+1]))}))}
function renderDataSummary(){

 const format=new Intl.NumberFormat(undefined,{maximumSignificantDigits:8});
 $('summaryRows').innerHTML=chartDataSummary().map(item=>'<tr><th scope="row">'+escape(item.name)+'</th>'+summaryColumns.map(key=>'<td>'+ (item[key]===null?'—':Number.isFinite(item[key])?escape(format.format(item[key])):'Out of range')+'</td>').join('')+'</tr>').join('');
}

$('downloadSummary').onclick=()=>{
 const header=['Series','Count','Missing','Mean','Minimum','Q1','Median','Q3','Maximum','Sample SD'];
 const rows=chartDataSummary().map(item=>[item.name,...summaryColumns.map(key=>item[key]===null?'':Number.isFinite(item[key])?item[key]:'Out of range')]);
 const csv=[header,...rows].map(row=>row.map(value=>'"'+String(value).replaceAll('"','""')+'"').join(',')).join('\r\n');
 download(csv,'text/csv;charset=utf-8','csv','data-summary');
};
function valuesWithContributingCounts(headers, rows, audit){
 const counts = new Map(audit.groups.map(([group, ...values]) => [String(group), values]));
 const columns = [...headers, ...audit.columns.slice(1).map(name => name+' · n')];
 const records = rows.map(row => [
  ...headers.map((_, index) => row[index]),
  ...audit.columns.slice(1).map((_, index) => counts.get(String(row[0]))?.[index])
 ]);
 return {headers:columns,rows:records};
}
function analysisCsv(headers,rows,audit){
 const table=valuesWithContributingCounts(headers,rows,audit);
 return spreadsheetCsv(table.headers,table.rows);
}
function spreadsheetCsv(columns,records){
 const field = value => {
  let content = String(value ?? '');
  // Preserve numbers while preventing spreadsheet formulas in text cells.
  if (/^\s*[=+@-]|^[\t\r\n]/.test(content) &&
      !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(content)) {
   content = "'"+content;
  }
  return '"'+content.replaceAll('"','""')+'"';
 };
 return '\uFEFF'+[columns, ...records].map(row => row.map(field).join(',')).join('\r\n');
}
function analysisCoverage(audit){
 const keys=['inputRows','usedRows','missingMeasure','missingGroup','unmatched'];
 if(!audit||!keys.every(key=>Number.isSafeInteger(audit[key])&&audit[key]>=0))return '';
 const exclusions=[
  [audit.missingMeasure,audit.operation==='count'?'blank measure':'blank or nonnumeric measure'],
  [audit.missingGroup,'blank group'],
  [audit.unmatched,'unmatched join key']
 ].filter(([count])=>count>0).map(([count,label])=>count.toLocaleString()+' '+label+(count===1?'':'s'));
 const shown=audit.displayedGroups,omitted=audit.omittedGroups;
 const groupScope=Number.isSafeInteger(shown)&&shown>=0&&Number.isSafeInteger(omitted)&&omitted>0
  ?' Showing '+shown.toLocaleString()+' of '+(shown+omitted).toLocaleString()+' groups.'
  :'';
 return audit.usedRows.toLocaleString()+' of '+audit.inputRows.toLocaleString()+
  ' source rows contributed before top-group filtering.'+
  (exclusions.length?' Excluded: '+exclusions.join('; ')+'.':'')+groupScope;
}
function renderAnalysisDetails(){
 const audit=state.queryAudit;
 const valid=audit&&Array.isArray(audit.columns)&&Array.isArray(audit.groups)&&['inputRows','usedRows','missingMeasure','missingGroup','unmatched'].every(key=>Number.isSafeInteger(audit[key])&&audit[key]>=0);
 $('analysisDetails').hidden=!valid;
 if(!valid)return;
 let reportButton=$('downloadAnalysisReport');
 if(!reportButton){
  reportButton=document.createElement('button');
  reportButton.id='downloadAnalysisReport';
  reportButton.type='button';
  reportButton.textContent='Download analysis report';
  $('analysisSources').after(reportButton);
 }
 reportButton.onclick=()=>{
  const report={
   version:1,
   chart:{title:state.title,headers:state.headers,rows:state.rows},
   analysis:audit
  };
  download(JSON.stringify(report,null,2),'application/json','json',(state.title||'chart')+' analysis');
 };
 let csvButton=$('downloadAnalysisCsv');
 if(!csvButton){
  csvButton=document.createElement('button');
  csvButton.id='downloadAnalysisCsv';
  csvButton.type='button';
  csvButton.textContent='Download values and counts (CSV)';
  reportButton.after(csvButton);
 }
 csvButton.onclick=()=>download(
  analysisCsv(state.headers,state.rows,audit),
  'text/csv;charset=utf-8','csv',(state.title||'chart')+' analysis'
 );
 let reviseButton=$('reviseDatasetCalculation');
 if(!reviseButton){
  reviseButton=document.createElement('button');
  reviseButton.id='reviseDatasetCalculation';
  reviseButton.type='button';
  reviseButton.textContent='Revise calculation';
  csvButton.after(reviseButton);
 }
 reviseButton.hidden=!audit.recipe;
 reviseButton.onclick=()=>reopenDatasetCalculation(audit.recipe);
 $('analysisDescription').textContent=audit.operation+' '+(audit.measure||'rows')+' by '+audit.group+(audit.join?' · joined on '+audit.join:'');
 $('analysisCounts').textContent=analysisCoverage(audit);
 $('analysisSources').textContent='Sources: '+(Array.isArray(audit.sources)?audit.sources.join(', '):'');
 $('analysisHead').innerHTML='<tr>'+audit.columns.map((name,index)=>'<th scope="col">'+escape(index?name+' · n':name)+'</th>').join('')+'</tr>';
 $('analysisRows').innerHTML=audit.groups.map(row=>'<tr>'+row.map((value,index)=>index?'<td>'+escape(value)+'</td>':'<th scope="row">'+escape(value)+'</th>').join('')+'</tr>').join('');
}
function render(){
 renderSlideStrip();
 syncInfographicControls();
 renderAnalysisDetails();
 renderDataSummary();
 for(const k of [...chartTextFields,...styleKeys.filter(key=>!['color','seriesColors'].includes(key))]){if(typeof state[k]==='boolean')$(k).checked=state[k];else if($(k).value!==String(state[k]??''))$(k).value=state[k]??''}
 if(sheetRows!==state.rows||sheetHeaders!==state.headers){
  $('csv').value=csvText();
  loadSheet();
 }

 if(document.activeElement!==$('projectName'))$('projectName').value=state.projectName||'Untitled project';
 const shareLabel=$('dataLabelContent').querySelector('option[value=share]');
 shareLabel.disabled=!['normalized','pie','donut'].includes(state.type);
 $('dataLabelContent').querySelector('option[value=runningTotal]').disabled=state.type!=='waterfall';
 $('waterfallTotalField').hidden=state.type!=='waterfall';
 $('waterfallOpeningField').hidden=state.type!=='waterfall';
 $('heatmapLimitField').hidden=state.type!=='heatmap';
 $('scatterTrendlineField').hidden=state.type!=='scatter';
 $('scatterResidualsField').hidden=state.type!=='scatter'||!state.scatterTrendline;
 $('histogramPercentField').hidden=state.type!=='histogram';
 $('histogramBinFields').hidden=state.type!=='histogram';
 $('barProportions').hidden=Boolean(state.infographic)||!supportsAxisLabelSize(state.type);
 $('barOnlySizing').hidden=!['bar','horizontal'].includes(state.type);
 $('barWidth').placeholder=String(barSlotWidth(state)??(state.type==='bar'?.74:.72));
 $('axisLabelSize').placeholder=String(chartTickSize(state));
 $('chartHeight').placeholder=String(chartCanvasHeight(state));
 $('dimensions').textContent='820 × '+chartHeight(state);
 $('canvasBackground').value=state.background;
 $('canvasTransparent').checked=state.transparentBackground===true;
 $('chart').classList.toggle('transparent-canvas',state.transparentBackground===true);
 const hints={pie:'First numeric series · nonnegative values',donut:'First numeric series · nonnegative values',histogram:'First numeric series · equal-width bins',waterfall:'First numeric series · values are changes',combo:'First series is shown as columns, remaining series as lines.',scatter:'Numeric first-column values use a continuous X-axis.',heatmap:'Categories are columns, numeric series are rows.',radar:'Use 3–24 categories and nonnegative values.',radarFilled:'Use 3–24 categories and nonnegative values.',treemap:'Rectangle area represents the first numeric series.',funnel:'Stages follow the order of rows. Use nonnegative values.',box:'Each numeric series is summarized into quartiles and outliers.',candlestick:'Columns: Date, Open, High, Low, Close.',ohlc:'Columns: Date, Open, High, Low, Close.',bubble:'Columns: Numeric X, Y, and positive Size.',normalized:'Each nonnegative category is scaled to 100%.'};
 syncColorControls();
 syncBaseControls();
 syncReferenceChart();
 syncMotionTiming();
 clearChartReadout();
 syncAxisControls();
 $('gridDirections').hidden=!state.grid;
 $('axisFields').hidden=axislessTypes.includes(state.type);
 $('typeHint').textContent=(hints[state.type]||'').replace(/\.$/,'');
 renderTimeline();
 renderComparison();
 $('undo').disabled=$('undoData').disabled=!undoStack.length;
 for(const id of ['undo','undoData'])$(id).title=chartHistoryHint('Undo',undoStack.at(-1));
 for(const id of ['redo','redoData'])if($(id)){
  $(id).disabled=!redoStack.length;
  $(id).title=chartHistoryHint('Redo',redoStack.at(-1));
 }
 const noBuild=state.motion==='build'&&!chartBuildPlan(state).steps;
 $('playMotion').disabled=state.motion==='none'||noBuild;
 $('exportMotion').disabled=state.motion==='none'||noBuild;
 $('exportVideo').disabled=state.motion==='none'||noBuild||videoBusy;
 $('motionFrame').hidden=state.motion==='none';
 motionPresentation=false;pauseMotion();
 setMotionPosition(100);
 $('source').textContent=state.sourceLinks?.length?state.source||'':'';$('source').hidden=!state.sourceLinks?.length;
 renderWebSources();
}
function motionKey(project){
 const time=Number(project.motionKeyTime),value=Number(project.motionKeyValue);
 return [Number.isInteger(time)&&time>=1&&time<=99?time/100:.5,
  Number.isInteger(value)&&value>=0&&value<=100?value/100:.5];
}
function motionProgress(time,[keyTime,keyValue]){
 return time<=keyTime?time*keyValue/keyTime:keyValue+(time-keyTime)*(1-keyValue)/(1-keyTime);
}
function motionEase(key,start=0,length=1){
 const times=[0,key[0],1];
 for(const boundary of [start,start+length]){
  const [time,value]=key;
  if(boundary>0&&boundary<1&&boundary!==value)times.push(boundary<value?time*boundary/value:time+(boundary-value)*(1-time)/(1-value));
 }
 return 'linear('+[...new Set(times)].sort((a,b)=>a-b).map(time=>
  Math.max(0,Math.min(1,(motionProgress(time,key)-start)/length)).toFixed(5)+' '+(time*100).toFixed(5)+'%'
 ).join(',')+')';
}
function drawMotionCurve([time,value]){
 const x=2+96*time,y=42-40*value;
 $('motionCurve').setAttribute('points','2,42 '+x+','+y+' 98,2');
 $('motionKeyDot').setAttribute('cx',x);
 $('motionKeyDot').setAttribute('cy',y);
}
function syncElementMotion(){
 const building=state.motion==='build',plan=chartBuildPlan(state);
 $('elementMotionControls').hidden=!building;
 $('previewElementBuild').disabled=$('presentElementBuild').disabled=!plan.steps;
 $('motionDurationLabel').textContent=building?'Time per element':'Duration';
 $('elementMotionHint').textContent=chartBuildTypes.includes(state.type)?'Set a separate effect and sequence position for each chart element':state.infographic?'Animate each infographic block with its own effect and order':'Choose a column, bar, stacked, line, step, area, combo, waterfall, pie, donut, heatmap, histogram, funnel or box plot for element builds';
 $('elementMotionEstimate').textContent=plan.steps+' '+(state.motionSequence==='together'?'build':'steps')+' · '+chartBuildDuration(state)+' '+(chartBuildDuration(state)===1?'second':'seconds')+' total';
 const list=$('elementMotionList');list.replaceChildren();
 if(!building)return;
 for(const [index,track] of plan.tracks.entries()){
  const item=document.createElement('li'),label=document.createElement('label'),include=document.createElement('input'),name=document.createElement('span');
  include.type='checkbox';include.checked=track.enabled;include.setAttribute('aria-label','Animate '+track.name);name.textContent=track.name;label.append(include,name);
  include.onchange=()=>update({motionElements:{...state.motionElements,[track.key]:{...state.motionElements?.[track.key],enabled:include.checked}}});
  const effect=document.createElement('select');effect.setAttribute('aria-label','Effect for '+track.name);
  for(const [value,text] of track.kind==='block'?[['fade','Fade in'],['rise','Rise from base'],['draw','Reveal left to right']]:track.kind==='bar'?[['rise','Rise from baseline'],['fade','Fade in']]:['slice','heatmap','box','funnel'].includes(track.kind)?[['fade','Fade in']]:[['draw','Draw from first point'],['fade','Fade in']]){const option=document.createElement('option');option.value=value;option.textContent=text;effect.append(option)}
  effect.value=track.effect;effect.onchange=()=>update({motionElements:{...state.motionElements,[track.key]:{...state.motionElements?.[track.key],effect:effect.value}}});
  const up=document.createElement('button'),down=document.createElement('button');up.type=down.type='button';up.textContent='↑';down.textContent='↓';
  up.setAttribute('aria-label','Move '+track.name+' earlier');down.setAttribute('aria-label','Move '+track.name+' later');up.disabled=index===0;down.disabled=index===plan.tracks.length-1;
  const move=offset=>{const order=plan.tracks.map(item=>item.key);[order[index],order[index+offset]]=[order[index+offset],order[index]];update({motionElementOrder:order})};
  up.onclick=()=>move(-1);down.onclick=()=>move(1);
  const actions=document.createElement('div');actions.append(effect,up,down);item.append(label,actions);list.append(item);
 }
}
function syncMotionTiming(){
 drawMotionCurve(motionKey(state));
 $('motionTiming').disabled=state.motion==='none';
 syncElementMotion();
}
$('resetElementBuild').onclick=()=>update({motionElements:{},motionElementOrder:[]});
$('previewElementBuild').onclick=()=>{pauseMotion();motionPresentation=false;showMotionPosition(100);$('playMotion').click()};
function motionTimingInputs(){
 const time=$('motionKeyTime'),value=$('motionKeyValue');
 if(!time.value||!value.value||!time.validity.valid||!value.validity.valid)return null;
 return {motionKeyTime:time.value,motionKeyValue:value.value};
}
$('motionKeyTime').oninput=$('motionKeyValue').oninput=()=>{
 const values=motionTimingInputs();
 if(values)drawMotionCurve(motionKey(values));
 $('motionTimingStatus').textContent='';
};
$('applyMotionTiming').onclick=()=>{
 const values=motionTimingInputs();
 if(!values){
  $('motionTimingStatus').textContent='Enter a time from 1 to 99 and an effect value from 0 to 100.';
  return;
 }
 stopPlayback();
 pauseMotion();
 update(values);
 const steps=state.motion==='build'?Math.max(1,chartBuildPlan(state).steps):1;
 showMotionPosition(Number(values.motionKeyTime)/steps);
 $('motionTimingStatus').textContent=state.motion==='build'?'Previewing the first element: '+values.motionKeyValue+'% effect at '+values.motionKeyTime+'% of its duration.':'Previewing '+values.motionKeyValue+'% effect at '+values.motionKeyTime+'% of the animation.';
};
$('resetMotionTiming').onclick=()=>{
 update({motionKeyTime:'50',motionKeyValue:'50'});
 $('motionKeyTime').value='50';
 $('motionKeyValue').value='50';
 syncMotionTiming();
 $('motionTimingStatus').textContent='Linear timing restored.';
};
const shapeGroups=[
 ['Rectangles',['rectangle','roundRect','snipRect','snipRoundRect','frame']],
 ['Basic shapes',['oval','triangle','rightTriangle','parallelogram','trapezoid','diamond','pentagon','hexagon','heptagon','octagon','decagon','dodecagon','pieShape','chord','teardrop','donutShape','arc','heart','lightning','sun','moon','cloud','smile','cube','cylinder','bevel','foldedCorner','plaque','cross']],
 ['Lines and connectors',['line','arrow','doubleArrow','elbow','elbowArrow','curve','curveArrow']],
 ['Block arrows',['rightArrow','leftArrow','upArrow','downArrow','leftRightArrow','upDownArrow','fourWayArrow','chevron','notchedArrow','pentagonArrow','bentArrow','uTurnArrow','circularArrow']],
 ['Flowchart',['process','alternateProcess','decision','dataShape','predefinedProcess','internalStorage','document','multiDocument','terminator','preparation','manualInput','manualOperation','connector','offPageConnector','delay','storedData','display','merge','extract']],
 ['Stars and banners',['star4','star5','star6','star7','star8','star10','star12','star16','star24','burst','ribbon','wave','doubleWave']],
 ['Callouts',['rectCallout','roundCallout','ovalCallout','cloudCallout','lineCallout']],
 ['Equation shapes',['plus','minus','multiply','divide','equals','notEqual']],
 ['Action buttons',['actionHome','actionBack','actionForward','actionBeginning','actionEnd','actionHelp','actionInfo','actionReturn','actionMovie','actionDocument','actionSound']]
];
const shapeNames={roundRect:'Rounded rectangle',snipRect:'Clipped rectangle',snipRoundRect:'Clipped rounded rectangle',pieShape:'Pie',donutShape:'Donut',dataShape:'Data',star4:'4-point star',star5:'5-point star',star6:'6-point star',star7:'7-point star',star8:'8-point star',star10:'10-point star',star12:'12-point star',star16:'16-point star',star24:'24-point star',arrow:'Arrow',doubleArrow:'Double arrow',text:'Text'};
function shapeName(type){return shapeNames[type]??type.replace(/([A-Z])/g,' $1').replace(/^./,letter=>letter.toUpperCase())}
const connectorKinds=['line','arrow','doubleArrow','elbow','elbowArrow','curve','curveArrow','lineCallout'];
function centeredShape(type){return type!=='text'&&!connectorKinds.includes(type)}
function normalizedShape(type){
 const path=d=>'<path d="'+d+'"/>';
 const polygon=points=>'<polygon points="'+points+'"/>';
 const rect=(x=0,y=0,w=100,h=100,r=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'"/>';
 const ellipse=(cx=50,cy=50,rx=50,ry=50)=>'<ellipse cx="'+cx+'" cy="'+cy+'" rx="'+rx+'" ry="'+ry+'"/>';
 const regular={pentagon:5,hexagon:6,heptagon:7,octagon:8,decagon:10,dodecagon:12};
 const points=(count,inner=1)=>Array.from({length:count},(_,i)=>{
  const angle=i*Math.PI*2/count-Math.PI/2,r=i%2?inner:1;
  return [50+50*r*Math.cos(angle),50+50*r*Math.sin(angle)].join(',');
 }).join(' ');
 if(regular[type])return polygon(points(regular[type]));
 if(/^star\d+$/.test(type))return polygon(points(Number(type.slice(4))*2,.42));
 if(type==='burst')return polygon(points(24,.66));
 const rightArrow=polygon('0,28 60,28 60,0 100,50 60,100 60,72 0,72');
 const arrowAngles={rightArrow:0,leftArrow:180,upArrow:270,downArrow:90};
 if(Object.hasOwn(arrowAngles,type))return '<g transform="rotate('+arrowAngles[type]+' 50 50)">'+rightArrow+'</g>';
 const shapes={
  rectangle:rect(),roundRect:rect(0,0,100,100,18),snipRect:polygon('15,0 85,0 100,15 100,85 85,100 15,100 0,85 0,15'),
  snipRoundRect:path('M18 0H85L100 15V82Q100 100 82 100H15L0 85V18Q0 0 18 0Z'),
  frame:path('M0 0H100V100H0ZM16 16V84H84V16Z'),
  oval:ellipse(),triangle:polygon('50,0 100,100 0,100'),rightTriangle:polygon('0,0 100,100 0,100'),
  parallelogram:polygon('25,0 100,0 75,100 0,100'),trapezoid:polygon('22,0 78,0 100,100 0,100'),
  diamond:polygon('50,0 100,50 50,100 0,50'),pieShape:path('M50 50V0A50 50 0 1 1 0 50Z'),
  chord:path('M15 15A50 50 0 1 1 15 85Z'),teardrop:path('M100 0V55A45 45 0 1 1 45 0Z'),
  donutShape:path('M50 0A50 50 0 1 1 49.99 0ZM50 25A25 25 0 1 0 50.01 25Z'),
  arc:'<path d="M5 85A50 70 0 0 1 95 85" fill="none"/>',
  heart:path('M50 100C-40 35 5 -25 50 18C95 -25 140 35 50 100Z'),
  lightning:polygon('60,0 20,55 46,55 33,100 85,35 58,35'),
  sun:polygon(points(24,.72))+ellipse(50,50,28,28),
  moon:path('M80 5A49 49 0 1 0 80 95A55 55 0 0 1 80 5Z'),
  cloud:path('M18 80C-10 80 -4 42 14 40C5 10 35 1 48 18C62 -8 94 8 88 32C115 39 108 76 87 80Z'),
  smile:ellipse()+'<g fill="none"><path d="M25 65Q50 92 75 65M30 30V42M70 30V42"/></g>',
  cube:polygon('0,20 65,0 100,20 100,80 35,100 0,80')+'<path d="M0 20L35 40 100 20M35 40V100" fill="none"/>',
  cylinder:path('M0 15V85C0 105 100 105 100 85V15C100 -5 0 -5 0 15ZM0 15C0 35 100 35 100 15'),
  bevel:rect()+'<path d="M0 0L18 18H82L100 0M18 18V82L0 100M18 82H82L100 100M82 82V18" fill="none"/>',
  foldedCorner:path('M0 0H72L100 28V100H0ZM72 0V28H100'),
  plaque:path('M20 0H80Q80 20 100 20V80Q80 80 80 100H20Q20 80 0 80V20Q20 20 20 0Z'),
  cross:polygon('35,0 65,0 65,35 100,35 100,65 65,65 65,100 35,100 35,65 0,65 0,35 35,35'),
  leftRightArrow:polygon('0,50 30,0 30,28 70,28 70,0 100,50 70,100 70,72 30,72 30,100'),
  upDownArrow:'<g transform="rotate(90 50 50)">'+polygon('0,50 30,0 30,28 70,28 70,0 100,50 70,100 70,72 30,72 30,100')+'</g>',
  fourWayArrow:polygon('50,0 72,22 62,22 62,38 78,38 78,28 100,50 78,72 78,62 62,62 62,78 72,78 50,100 28,78 38,78 38,62 22,62 22,72 0,50 22,28 22,38 38,38 38,22 28,22'),
  chevron:polygon('0,0 65,0 100,50 65,100 0,100 35,50'),
  notchedArrow:polygon('0,25 65,25 65,0 100,50 65,100 65,75 0,75 20,50'),
  pentagonArrow:polygon('0,0 65,0 100,50 65,100 0,100'),
  bentArrow:polygon('0,100 0,35 15,20 60,20 60,0 100,35 60,70 60,50 30,50 30,100'),
  uTurnArrow:path('M0 100V35A35 35 0 0 1 70 35V55H100L55 100 15 55H40V35A5 5 0 0 0 30 35V100Z'),
  circularArrow:path('M80 10A48 48 0 1 0 98 60L72 55A22 22 0 1 1 65 30L45 50 100 50V0Z'),
  process:rect(),alternateProcess:rect(0,0,100,100,16),decision:polygon('50,0 100,50 50,100 0,50'),
  dataShape:polygon('25,0 100,0 75,100 0,100'),
  predefinedProcess:rect()+'<path d="M15 0V100M85 0V100" fill="none"/>',
  internalStorage:rect()+'<path d="M15 0V100M0 18H100" fill="none"/>',
  document:path('M0 0H100V85C65 60 35 110 0 85Z'),
  multiDocument:path('M15 0H100V75H90V10H15ZM7 15H87V85H77V25H7ZM0 30H72V90C48 70 24 110 0 90Z'),
  terminator:rect(0,0,100,100,50),preparation:polygon('20,0 80,0 100,50 80,100 20,100 0,50'),
  manualInput:polygon('0,25 100,0 100,100 0,100'),manualOperation:polygon('0,0 100,0 75,100 25,100'),
  connector:ellipse(),offPageConnector:polygon('0,0 100,0 100,65 50,100 0,65'),
  delay:path('M0 0H50A50 50 0 0 1 50 100H0Z'),
  storedData:path('M20 0H100Q70 50 100 100H20Q-20 50 20 0Z'),
  display:path('M20 0H70Q130 50 70 100H20L0 50Z'),
  merge:polygon('0,0 100,0 50,100'),extract:polygon('50,0 100,100 0,100'),
  ribbon:polygon('0,10 20,10 20,0 80,0 80,10 100,10 85,40 100,70 75,70 75,55 25,55 25,70 0,70 15,40')+'<path d="M20 10V55M80 10V55" fill="none"/>',
  wave:path('M0 15Q25 -5 50 15T100 15V85Q75 105 50 85T0 85Z'),
  doubleWave:path('M0 15Q25 -5 50 15T100 15V40Q75 60 50 40T0 40ZM0 65Q25 45 50 65T100 65V90Q75 110 50 90T0 90Z'),
  rectCallout:polygon('0,0 100,0 100,70 55,70 30,100 30,70 0,70'),
  roundCallout:path('M15 0H85Q100 0 100 15V55Q100 70 85 70H55L30 100V70H15Q0 70 0 55V15Q0 0 15 0Z'),
  ovalCallout:path('M35 72A50 36 0 1 1 63 72L25 100Z'),
  cloudCallout:path('M18 70C-10 70 -4 32 14 30C5 0 35 -4 48 10C62 -8 94 0 88 22C115 29 108 66 87 70Z')+ellipse(30,85,7,5)+ellipse(18,96,4,3),
  plus:polygon('35,0 65,0 65,35 100,35 100,65 65,65 65,100 35,100 35,65 0,65 0,35 35,35'),
  minus:rect(0,38,100,24),multiply:'<g transform="rotate(45 50 50)">'+polygon('35,0 65,0 65,35 100,35 100,65 65,65 65,100 35,100 35,65 0,65 0,35 35,35')+'</g>',
  divide:rect(0,40,100,20)+ellipse(50,12,10,10)+ellipse(50,88,10,10),
  equals:rect(0,22,100,20)+rect(0,62,100,20),
  notEqual:rect(0,22,100,20)+rect(0,62,100,20)+polygon('70,0 85,0 30,100 15,100')
 };
 const actions={
  actionHome:polygon('15,45 50,12 85,45 78,45 78,85 58,85 58,60 42,60 42,85 22,85 22,45'),
  actionBack:polygon('20,50 75,15 75,85'),actionForward:polygon('80,50 25,15 25,85'),
  actionBeginning:rect(15,18,8,64)+polygon('25,50 80,18 80,82'),
  actionEnd:rect(77,18,8,64)+polygon('75,50 20,18 20,82'),
  actionHelp:'<text x="50" y="76" text-anchor="middle" stroke="none" font-size="72">?</text>',
  actionInfo:'<text x="50" y="76" text-anchor="middle" stroke="none" font-size="72">i</text>',
  actionReturn:path('M80 15V60H40V85L10 50 40 15V40H60V15Z'),
  actionMovie:rect(12,20,55,60)+polygon('67,40 90,25 90,75 67,60'),
  actionDocument:path('M25 10H60L80 30V90H25ZM60 10V30H80'),
  actionSound:polygon('10,35 30,35 60,10 60,90 30,65 10,65')+'<path d="M70 25Q95 50 70 75" fill="none"/>'
 };
 if(actions[type])return rect(0,0,100,100,12)+'<g fill="currentColor">'+actions[type]+'</g>';
 return shapes[type]??rect();
}
const overlayKinds=['text',...new Set(shapeGroups.flatMap(([,types])=>types))];
const canonicalOverlayType=type=>type==='ellipse'?'oval':type;

const overlayTextMetrics=document.createElement('canvas').getContext('2d');
function chartOverlayMarkup(item,editable,project=state){
 const type=canonicalOverlayType(item.type),{color}=item;
 const strokeWidth=Math.max(.5,Math.min(24,Number(item.strokeWidth)||3));
 const dash={solid:'',dashed:' stroke-dasharray="'+(strokeWidth*3)+' '+(strokeWidth*2)+'"',dotted:' stroke-dasharray=".1 '+(strokeWidth*2.5)+'"'}[item.lineStyle]||'';
 const x=overlayLimit(item.x)*8.2,y=overlayLimit(item.y)*overlayUnitY(project);
 const dx=overlayLimit(item.width,-100)*8.2,dy=overlayLimit(item.height,-100)*overlayUnitY(project);
 const handle=(cx,cy)=>editable?'<circle class="overlay-handle" cx="'+cx+'" cy="'+cy+'" r="6"/>':'';
 const rotation=Number.isFinite(item.angle)&&item.angle?' transform="rotate('+item.angle+' '+x+' '+y+')"':'';
 if(type==='text'){
  const text=String(item.text??'').slice(0,100);
  const font=chartFonts[item.font]??chartFonts.system;
  const fontSize=Math.max(8,Math.min(72,Number(item.fontSize)||20));
  overlayTextMetrics.font='650 '+fontSize+'px '+font;
  const width=overlayTextMetrics.measureText(text).width;
  const highlight=colorHex(item.highlight)?'<rect x="'+(x-3)+'" y="'+(y-fontSize-1)+'" width="'+(width+6)+'" height="'+(fontSize+7)+'" rx="3" fill="'+item.highlight+'"/>':'';
  return '<g'+rotation+'>'+highlight+'<text x="'+x+'" y="'+y+'" fill="'+color+'" font-family="'+font+'" font-size="'+fontSize+'" font-weight="650">'+escape(text)+'</text></g>';
 }
 if(centeredShape(type)){
  const width=Math.max(2,Math.abs(dx)),height=Math.max(2,Math.abs(dy));
  if(item.outline&&(type==='rectangle'||type==='oval')){
   const shape=type==='rectangle'?'<rect x="'+(x-width/2)+'" y="'+(y-height/2)+'" width="'+width+'" height="'+height+'" rx="3"':'<ellipse cx="'+x+'" cy="'+y+'" rx="'+(width/2)+'" ry="'+(height/2)+'"';
   return '<g'+rotation+'>'+shape+' data-overlay-outline="" fill="none" stroke="'+color+'" stroke-width="'+strokeWidth+'" stroke-linecap="round"'+dash+'/>'+chartShapeHandles(x,y,width,height,editable)+'</g>';
  }
  const shape='<svg x="'+(x-width/2)+'" y="'+(y-height/2)+'" width="'+width+'" height="'+height+'" viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible" style="width:'+width+'px;height:'+height+'px;color:'+color+'" fill="'+color+'" fill-opacity=".3" stroke="'+color+'" stroke-width="'+strokeWidth+'"'+dash+' ><g fill-rule="evenodd">'+normalizedShape(type)+'</g></svg>';
  return '<g'+rotation+'>'+shape+chartShapeHandles(x,y,width,height,editable)+'</g>';
 }
 let path='M'+x+' '+y+'l'+dx+' '+dy;
 if(type.startsWith('elbow'))path='M'+x+' '+y+'H'+(x+dx/2)+'V'+(y+dy)+'H'+(x+dx);
 if(type.startsWith('curve'))path='M'+x+' '+y+'C'+(x+dx/2)+' '+y+' '+(x+dx/2)+' '+(y+dy)+' '+(x+dx)+' '+(y+dy);
 const hit=editable?'<path class="overlay-hit" d="'+path+'" fill="none" stroke="transparent" stroke-width="20"/>':'';
 const line=hit+'<path d="'+path+'" fill="none" stroke="'+color+'" stroke-width="'+strokeWidth+'"'+dash+' stroke-linecap="round"/>';
 const tip=(px,py,angle)=>[0,.5,-.5].map((offset,i)=>i?[px-13*Math.cos(angle+offset),py-13*Math.sin(angle+offset)].join(','):[px,py].join(',')).join(' ');
 const angle=Math.atan2(dy,dx),arrowTypes=['arrow','doubleArrow','elbowArrow','curveArrow'];
 let arrows=arrowTypes.includes(type)?'<polygon points="'+tip(x+dx,y+dy,type==='elbowArrow'?dx<0?Math.PI:0:angle)+'" fill="'+color+'"/>':'';
 if(type==='doubleArrow')arrows+='<polygon points="'+tip(x,y,angle+Math.PI)+'" fill="'+color+'"/>';
 return line+arrows+handle(x+dx,y+dy)+
  (editable?'<circle class="overlay-handle" data-handle="start" cx="'+x+'" cy="'+y+'" r="6"/>':'');
}
function chartShapeHandles(x,y,width,height,editable){
 if(!editable)return '';
 let handles='<rect class="overlay-bounds" x="'+(x-width/2)+'" y="'+(y-height/2)+'" width="'+width+'" height="'+height+'"/>';
 for(const [name,h,v] of [['nw',-1,-1],['n',0,-1],['ne',1,-1],['e',1,0],['se',1,1],['s',0,1],['sw',-1,1],['w',-1,0]]){
  handles+='<circle class="overlay-handle" data-handle="'+name+'" cx="'+(x+h*width/2)+'" cy="'+(y+v*height/2)+'" r="5"/>';
 }
 return handles+'<path class="overlay-bounds" d="M'+x+' '+(y-height/2)+'v-24"/><circle class="overlay-handle overlay-rotate" data-handle="rotate" cx="'+x+'" cy="'+(y-height/2-24)+'" r="6"/>';
}

function chartOverlays(project,editable){
 const list=Array.isArray(project.overlays)?project.overlays:[];
 return list.slice(0,50).map((item,index)=>{
  const type=canonicalOverlayType(item?.type);
  if(!item||!overlayKinds.includes(type)||!colorHex(item.color)||
   ![item.x,item.y,item.width,item.height].every(Number.isFinite))return '';
  const markup=chartOverlayMarkup(item,editable,project);
  const opacity=Number.isFinite(item.opacity)?Math.max(0,Math.min(1,item.opacity)):1;
  if(!editable)return '<g opacity="'+opacity+'">'+markup+'</g>';
  const label=type==='text'?'Text: '+item.text:shapeName(type);
  return '<g opacity="'+opacity+'" data-overlay="'+index+'" tabindex="0" role="button" aria-label="'+escape(label)+'">'+markup+'</g>';
 }).join('');
}
const chartLabelMetrics=document.createElement('canvas').getContext('2d');
function heatmapLabelInk(fill,opacity,background){
 const foreground=parseInt(fill.slice(1),16),backdrop=parseInt(background.slice(1),16);
 const luminance=[16,8,0].reduce((total,shift,index)=>{
  const channel=(((foreground>>shift)&255)*opacity+((backdrop>>shift)&255)*(1-opacity))/255;
  const linear=channel<=.04045?channel/12.92:((channel+.055)/1.055)**2.4;
  return total+linear*[.2126,.7152,.0722][index];
 },0);
 return luminance>Math.sqrt(.05*1.05)-.05?'#000000':'#ffffff';
}
function dataLabelLayer(project,records,animationClass='',animationAttrs='',buildLabel=null,legendBoxes=[],plot=null){
 if(!project.dataLabels)return '';
 const size=Math.max(9,Math.min(20,Number(project.dataLabelSize)||(isSparseBarChart(project)?16:11)));
 const position=project.dataLabelPosition||'auto';
 const occupied=[];
 const font=chartFonts[project.chartFont]||chartFonts.system;
 chartLabelMetrics.font='600 '+size+'px '+font;
 const isDark=parseInt(project.background.slice(1),16);
 const red=(isDark>>16)&255,green=(isDark>>8)&255,blue=isDark&255;
 const ink=red*.299+green*.587+blue*.114<128?'#fff':'#202020';
 const labels=[];
 const resized=plot&&(project._panelChartHeight||['bar','horizontal'].includes(project.type)&&(chartCanvasHeight(project)<480||chartTickSize(project)!==11));
 const top=resized?plot.top-15:119,bottom=resized?plot.bottom+8:442;
 for(const record of records){
  const {value,category,series}=record;
  const share=project.dataLabelContent==='share'&&Number.isFinite(record.share);
  const cumulative=project.dataLabelContent==='runningTotal'&&Number.isFinite(record.runningTotal);
  const formatted=chartNumber(share?record.share:cumulative?record.runningTotal:value,project)+(share||record.percentageValue?'%':'');
  const text=project.dataLabelContent==='category'?category:project.dataLabelContent==='categoryValue'?category+' · '+formatted:
   project.dataLabelContent==='seriesValue'?(project.headers[series+1]||'Value')+' · '+formatted:formatted;
  const safeText=String(text).slice(0,120);
  const width=chartLabelMetrics.measureText(safeText).width+6,height=size+5;
  if(!Number.isFinite(record.x)||!Number.isFinite(record.y)||record.x<0||record.x>820||record.y<top-7||record.y>bottom+8)continue;
  const candidates=position==='auto'?(cumulative?['outsideEnd','insideEnd']:record.inside?['center','above','below']:['outsideEnd','above','below','right','left']):[position];
  for(const choice of candidates){
   let x=record.x,y=record.y;
   const halfWidth=(record.width||0)/2,halfHeight=(record.height||0)/2;
   if(choice==='above')y-=halfHeight+height/2+4;
   if(choice==='below')y+=halfHeight+height/2+4;
   if(choice==='left')x-=halfWidth+width/2+5;
   if(choice==='right')x+=halfWidth+width/2+5;
   if(choice==='insideEnd'||choice==='outsideEnd'){
    const sign=record.negative?-1:1;
    const inset=choice==='insideEnd'?-1:1;
    if(record.horizontal){x=(record.endX??record.x)+sign*inset*(width/2+5);y=record.endY??record.y;}
    else{x=record.endX??record.x;y=(record.endY??record.y)-sign*inset*(height/2+4);}
   }
   x=Math.max(width/2+4,Math.min(816-width/2,x));
   y=Math.max(top+height/2,Math.min(bottom-height/2,y));
   const box={left:x-width/2,right:x+width/2,top:y-height/2,bottom:y+height/2};
   if(legendBoxes.some(legend=>box.left<legend.x+legend.width&&box.right>legend.x&&box.top<legend.y+legend.height&&box.bottom>legend.y))continue;
   const intersects=occupied.some(previous=>box.left<previous.right&&box.right>previous.left&&box.top<previous.bottom&&box.bottom>previous.top);
   if(project.dataLabelDensity!=='all'&&intersects)continue;
   occupied.push(box);
   const cellInk=choice==='center'?record.cellInk:null;
   const outline=cellInk?(project.transparentBackground?(cellInk==='#000000'?'#ffffff':'#000000'):'none'):(project.transparentBackground?'none':project.background);
   const labelMarkup='<text class="data-label" data-chart-edit="labels" x="'+x+'" y="'+y+'" text-anchor="middle" dominant-baseline="central" font-size="'+size+'" font-weight="600" fill="'+(cellInk||ink)+'" stroke="'+outline+'" stroke-width="3" stroke-linejoin="round" paint-order="stroke">'+escape(safeText)+'</text>';
   labels.push(buildLabel?buildLabel(labelMarkup,record):labelMarkup);
   break;
  }
 }
 return '<g class="data-labels'+animationClass+'" aria-label="Data labels" pointer-events="auto"'+animationAttrs+'>'+labels.join('')+'</g>';
}
function categoryBaseLayer(project,{left,right}){
 if(!project.showBases)return '';
 const caption=escape(String(project.baseCaption||'Base (n)').slice(0,60));
 const bases=Array.isArray(project.dataBases)?project.dataBases:[];
 const rows=project.rows;
 const columnTypes=['bar','stacked','normalized','line','step','area','combo','lollipop'];
 const aligned=columnTypes.includes(project.type);
 const stride=Math.max(1,Math.ceil(rows.length/20));
 const footer=chartCanvasHeight(project);
 let content='<path d="M34 '+footer+'H786" stroke="#777" opacity=".5"/><text x="34" y="'+(footer+15)+'" font-size="10" font-weight="650">'+caption+(stride>1?' · every '+stride+' categories':'')+'</text>';
 const step=(right-left)/rows.length;
 for(let index=0;index<rows.length;index+=stride){
  const value=Number(bases[index]);
  const text=bases[index]!==''&&bases[index]!=null&&Number.isSafeInteger(value)&&value>=0?new Intl.NumberFormat().format(value):'–';
  const x=aligned?left+step*(index+.5):left+(right-left)*(index/stride+.5)/Math.ceil(rows.length/stride);
  const category=String(rows[index][0]);
  const maxChars=Math.max(3,Math.min(18,Math.floor(step*stride/6)));
  const label=category.length>maxChars?category.slice(0,maxChars-1)+'…':category;
  content+='<text x="'+x+'" y="'+(footer+35)+'" text-anchor="middle" font-size="10">'+escape(label)+'</text>'+
   '<text x="'+x+'" y="'+(footer+55)+'" text-anchor="middle" font-size="11" font-weight="650">'+text+'</text>';
 }
 return '<g class="category-bases" aria-label="'+caption+'">'+content+'</g>';
}

function editableGridMarkup(content,rule,editable){
 const marked=content.replaceAll('stroke="'+rule+'"','data-chart-edit="grid" stroke="'+rule+'"');
 if(!editable)return marked;
 return marked.replace(/<(path|polygon)\b[^>]*data-chart-edit="grid"[^>]*\/>/g,markup=>{
  const hit=markup.replace(/stroke="[^"]*"/,'stroke="transparent"').replace(/stroke-width="[^"]*"/,'').replace(/\/>$/,' stroke-width="10" pointer-events="stroke" class="grid-hit"/>');
  return markup+hit;
 });
}
function chartNoteLayer(project,{left,right,top,bottom,x},editable){
 return (project.markers??[]).map((marker,index)=>{
  if(!Number.isInteger(marker.index)||!project.rows[marker.index])return '';
  const pointX=x(marker.index),defaultY=top+8+(index%3)*15;
  const px=Number.isFinite(marker.labelX)?marker.labelX:pointX+5,py=Number.isFinite(marker.labelY)?marker.labelY:defaultY;
  const fontSize=Math.max(8,Math.min(72,Number(marker.fontSize)||10)),font=chartFonts[marker.font]||chartFonts[project.chartFont]||chartFonts.system;
  const dark=parseInt(project.background.slice(1),16);
  const defaultColor=(((dark>>16)&255)*.299+((dark>>8)&255)*.587+(dark&255)*.114)<128?'#fff':'#222';
  const color=colorHex(marker.color)?marker.color:defaultColor;
  const binding=editable?' data-chart-element="note" data-note-index="'+index+'" data-position-x="'+px+'" data-position-y="'+py+'" tabindex="0" role="button" aria-label="Edit note '+escape(marker.note)+'"':'';
  return '<path d="M'+pointX+' '+(top+12)+'V'+bottom+'" stroke="'+color+'" opacity=".25" stroke-dasharray="3 3" pointer-events="none"/>'+
   '<g'+binding+'><text x="'+px+'" y="'+py+'" fill="'+color+'" font-family="'+font+'" font-size="'+fontSize+'">'+escape(marker.note)+'</text></g>';
 }).join('');
}
function openNoteContext(group,event){
 const index=Number(group.dataset.noteIndex),marker=state.markers[index],form=$('chartContextForm');
 if(!marker)return;
 form.replaceChildren();$('chartContextTitle').textContent='Chart note';
 const label=document.createElement('label'),input=document.createElement('textarea');
 label.textContent='Note';input.value=marker.note;input.maxLength=120;input.required=true;label.append(input);
 const apply=document.createElement('button'),point=document.createElement('button'),remove=document.createElement('button');
 apply.type='submit';apply.className='primary';apply.textContent='Apply';
 point.type=remove.type='button';point.textContent='Change data point';remove.textContent='Remove note';
 point.onclick=()=>{chartContext.hidePopover();openAnnotation(marker.index,index)};
 remove.onclick=()=>{selectedChartObjects.clear();update({markers:state.markers.filter((_,i)=>i!==index)});chartContext.hidePopover()};
 form.append(label,apply,point,remove);
 form.onsubmit=submit=>{
  submit.preventDefault();
  if(!input.value.trim())return;
  update({markers:state.markers.map((item,i)=>i===index?{...item,note:input.value.trim()}:item)});
  chartContext.hidePopover();
 };
 showChartContextAt(event);
 input.focus({preventScroll:true});
}

function chartHeight(project){return project.infographic?InfographicStudio.formats[InfographicStudio.normalize(project.infographic)?.format]||1060:chartCanvasHeight(project)+(project.showBases?72:0)}
function overlayUnitY(project=state){return project.infographic?chartHeight(project)/100:chartCanvasHeight(project)/100}
function proportionSetting(value,min,max){
 if(typeof value!=='number'&&(typeof value!=='string'||!value.trim()))return undefined;
 const number=Number(value);
 return Number.isFinite(number)&&number>=min&&number<=max&&(min<1||Number.isInteger(number))?number:undefined;
}
function isSparseBarChart(project){
 return ['bar','horizontal'].includes(project.type)&&project.rows?.length<=3;
}
function chartCanvasHeight(project){
 const panelHeight=proportionSetting(project._panelChartHeight,230,480);
 if(panelHeight!==undefined)return panelHeight;
 if(!['bar','horizontal'].includes(project.type))return 480;
 const compact=proportionSetting(project.chartHeight,320,480)??(isSparseBarChart(project)?360:480);
 // Preserve absolute positions in charts with manually placed titles, legends or notes.
 const placed=[
  ...Object.entries(project.elementPositions??{}).map(([key,item])=>[item?.y,project.textStyles?.[key]?.fontSize]),
  ...Object.entries(project.legendPositions??{}).map(([key,item])=>[item?.y,(project.legendStyles?.[key]?.fontSize??11)*2+14]),
  ...(project.markers??[]).map(item=>[item.labelY,item.fontSize])
 ];
 return Math.max(compact,...placed.filter(([y])=>Number.isFinite(y)).map(([y,size])=>Math.min(480,Math.ceil(y+(Number(size)||14)+8))));
}
function chartTickSize(project){
 if(project.type!=='box'&&axislessTypes.includes(project.type))return 11;
 const requested=proportionSetting(project.axisLabelSize,10,24);
 if(requested!==undefined)return requested;
 if(['bar','horizontal'].includes(project.type))return project.rows?.length<=8?16:project.rows?.length<=20?14:12;
 return project._panelWidth>=520?16:project.type==='box'?12:11;
}
function barSlotWidth(project){
 return proportionSetting(project.barWidth,.2,.9)??(isSparseBarChart(project)?.58:undefined);
}
function elementPlacement(project,key){
 const saved=project.elementPositions?.[key]??{};
 const preset=saved.preset||'top-left';
 const x=preset.endsWith('center')?410:preset.endsWith('right')?786:34;
 const y=preset.startsWith('bottom')?(chartCanvasHeight(project)-(key==='subtitle'?12:34)):(key==='subtitle'?72:46);
 return {x:Number.isFinite(saved.x)?saved.x:x,y:Number.isFinite(saved.y)?saved.y:y,anchor:saved.anchor??(saved.x!==undefined?'start':preset.endsWith('center')?'middle':preset.endsWith('right')?'end':'start')};
}
function chartHeading(project,key,attrs,editable){
 const value=String(project[key]??'').trim();
 if(!value)return '';
 const {x,y,anchor}=elementPlacement(project,key);
 const style=project.textStyles?.[key]??{};
 if(Number.isFinite(style.fontSize))attrs=attrs.replace(/font-size="[^"]*"/,'font-size="'+Math.max(8,Math.min(72,style.fontSize))+'"');
 if(colorHex(style.color))attrs=attrs.replace(/fill="[^"]*"/,'')+' fill="'+style.color+'"';
 if(Object.hasOwn(chartFonts,style.font))attrs+=' font-family="'+chartFonts[style.font]+'"';
 const binding=editable?' data-chart-element="'+key+'" tabindex="0" role="button" aria-label="Edit '+key+'"':'';
 return '<g'+binding+'><text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" '+attrs+'>'+escape(value)+'</text></g>';
}
function legendEntries(project){
 const single=['pie','donut','treemap','funnel'].includes(project.type);
 const entries=single?project.rows.map((row,index)=>({id:'category:'+index,name:row[0],color:pointColor(project,index,0)})):
  (priceChartTypes.includes(project.type)?['Rising sessions','Falling sessions']:project.type==='bubble'?project.headers.slice(1,2):['histogram','waterfall'].includes(project.type)?project.headers.slice(1,2):project.headers.slice(1))
   .map((name,index)=>({id:'series:'+index,name,color:seriesColor(project,index)}));
 if(!single){
  for(const key of Object.keys(project.detachedLegends||{})){
   const [row,series]=key.split(':').map(Number);
   if(project.rows[row]&&Number.isFinite(project.rows[row][series+1]))entries.push({id:'point:'+key,name:project.rows[row][0],color:pointColor(project,row,series)});
  }
  for(const [key,color] of Object.entries(project.pointColors??{})){
   const [row,series]=key.split(':').map(Number);
   if(entries.some(entry=>entry.id==='point:'+key)||!Number.isInteger(row)||!Number.isInteger(series)||!project.rows[row]||!project.headers[series+1]||!colorHex(color)||color===seriesColor(project,series))continue;
   entries.push({id:'point:'+key,name:project.rows[row][0]+' · '+project.headers[series+1],color});
  }
 }
 return entries.filter(entry=>!(project.hiddenLegends??[]).includes(entry.id)).map(entry=>({...entry,name:String(project.legendNames?.[entry.id]??entry.name)}));
}
function wrapLegendText(value,width,font='system',fontSize=11){
 chartLabelMetrics.font=fontSize+'px '+(chartFonts[font]||chartFonts.system);
 const lines=[];
 let line='';
 for(const letter of String(value).slice(0,200)){
  if(chartLabelMetrics.measureText(line+letter).width>width&&line){lines.push(line.trimEnd());line='';}
  line+=letter;
 }
 if(line||!lines.length)lines.push(line.trim());
 return lines;
}
function chartLegendLayout(project){
 const position=project.legendPosition||'top',side=position==='left'||position==='right';
 const boxes=[],layout={boxes,position,bounds:null,omitted:0};
 if(!project.legend||project.type==='heatmap')return layout;
 const headingBaselines=['title','subtitle'].filter(key=>String(project[key]??'').trim()).map(key=>{
  const {y}=elementPlacement(project,key);
  const fontSize=Number(project.textStyles?.[key]?.fontSize)||(key==='title'?30:13);
  return {top:y-fontSize,bottom:y+Math.ceil(fontSize*.25)};
 });
 const canvasHeight=chartCanvasHeight(project);
 const start=Math.max(90,...headingBaselines.filter(box=>box.bottom<180).map(box=>box.bottom+10));
 const end=Math.min(canvasHeight-18,...headingBaselines.filter(box=>box.top>canvasHeight-180).map(box=>box.top-8));
 const entries=[],manual=[];
 for(const entry of legendEntries(project)){
  const saved=project.legendPositions?.[entry.id]??{},style=project.legendStyles?.[entry.id]??{};
  const fontSize=Math.max(8,Math.min(72,Number(style.fontSize)||11)),lineHeight=fontSize+3;
  chartLabelMetrics.font=fontSize+'px '+(chartFonts[style.font]||chartFonts[project.chartFont]||chartFonts.system);
  const naturalWidth=Math.ceil(chartLabelMetrics.measureText(entry.name).width)+30;
  const width=Math.max(48,Math.min(340,Number(saved.width)||Math.max(side?150:130,Math.min(side?210:340,naturalWidth))));
  const allLines=wrapLegendText(entry.name,width-26,style.font||project.chartFont,fontSize);
  const positioned=Number.isFinite(saved.x)||Number.isFinite(saved.y);
  const lines=positioned?allLines:allLines.slice(0,2);
  if(lines.length<allLines.length){
   chartLabelMetrics.font=fontSize+'px '+(chartFonts[style.font]||chartFonts[project.chartFont]||chartFonts.system);
   while(lines.at(-1).length&&chartLabelMetrics.measureText(lines.at(-1)+'…').width>width-26)
    lines[lines.length-1]=lines.at(-1).slice(0,-1);
   lines[lines.length-1]+='…';
  }
  const box={...entry,width,height:Math.max(22,lines.length*lineHeight+8),style,fontSize,lineHeight,lines};
  if(positioned){
   const x=Number.isFinite(saved.x)?saved.x:position==='right'?786-width:34;
   const y=Number.isFinite(saved.y)?saved.y:position==='bottom'?end-box.height:start;
   manual.push({...box,x:Math.max(8,Math.min(812-width,x)),y});
  }else entries.push(box);
 }
 let x=34,y=0,rowHeight=0,placed=0;
 const hasXTitle=Boolean(String(project.xTitle??'').trim());
 const extraLabelSpace=Math.max(0,chartTickSize(project)-11)*2;
 const compactLegendSpace=position==='bottom'?
  end-112-80-(hasXTitle?56:41)-extraLabelSpace:
  canvasHeight-start-98-(hasXTitle?67:47)-extraLabelSpace;
 const available=side?end-start:Math.min(position==='bottom'?108:126,end-start,canvasHeight<480?Math.max(22,compactLegendSpace):Infinity);
 for(const entry of entries){
  if(!side&&x+entry.width>786){x=34;y+=rowHeight+4;rowHeight=0;}
  const hasMore=placed<entries.length-1;
  if(y+entry.height+(hasMore?18:0)>available)break;
  boxes.push({...entry,x:position==='right'?786-entry.width:x,y});
  placed++;
  if(side)y+=entry.height+4;
  else{x+=entry.width+8;rowHeight=Math.max(rowHeight,entry.height);}
 }
 layout.omitted=entries.length-placed;
 const used=boxes.length?Math.max(...boxes.map(box=>box.y+box.height)):0;
 const panelHeight=used+(layout.omitted?18:0);
 const panelY=position==='bottom'?end-panelHeight:start;
 for(const box of boxes)box.y+=panelY;
 if(boxes.length||layout.omitted){
  const left=position==='right'?(boxes.length?Math.min(...boxes.map(box=>box.x)):636):34;
  const right=side?(position==='right'?786:Math.max(116,...boxes.map(box=>box.x+box.width))):786;
  layout.bounds={left,top:panelY,right,bottom:panelY+panelHeight};
 }
 boxes.push(...manual);
 return layout;
}
function chartLegendLayer(project,editable,layout=chartLegendLayout(project)){
 if(!layout.boxes.length&&!layout.omitted)return '';
 const entries=layout.boxes.map(({id,name,color,x,y,width,height,style,fontSize,lineHeight,lines})=>{
  const binding=editable?' data-chart-element="legend" data-legend-id="'+escape(id)+'" tabindex="0" role="button" aria-label="Edit legend '+escape(name)+'"':'';
  const text=lines.map((line,index)=>'<tspan x="21" y="'+(fontSize+4+index*lineHeight)+'">'+escape(line)+'</tspan>').join('');
  const handles=editable?'<rect class="legend-width-handle" data-legend-handle="width" x="'+(width-4)+'" y="0" width="8" height="'+height+'"/>':'';
  return '<g'+binding+' transform="translate('+x+' '+y+')" data-box-width="'+width+'" data-box-height="'+height+'"><title>'+escape(name)+'</title>'+
   '<rect class="legend-hit" width="'+width+'" height="'+height+'" fill="transparent"/><circle cx="9" cy="11" r="4" fill="'+color+'"/><text font-size="'+fontSize+'" font-family="'+(chartFonts[style.font]||chartFonts[project.chartFont]||chartFonts.system)+'"'+(colorHex(style.color)?' fill="'+style.color+'"':'')+'>'+text+'</text>'+handles+'</g>';
 }).join('');
 const overflow=layout.omitted?'<text x="'+layout.bounds.left+'" y="'+(layout.bounds.bottom-2)+'" font-size="11">+'+layout.omitted+' more</text>':'';
 return '<g class="chart-legend" aria-label="Chart legend">'+entries+overflow+'</g>';
}
function hasComboSecondaryAxis(project){
 return project.type==='combo'&&project.comboSecondaryAxis===true&&project.headers.length>2;
}
function chartPlotBounds(project,legend,xTitle,yTitle){
 const position=legend.position,bounds=legend.bounds;
 const axisless=axislessTypes.includes(project.type)&&project.type!=='box';
 const extraLabelSize=Math.max(0,chartTickSize(project)-11);
 const left=axisless?34:(project.type==='horizontal'?(yTitle?161:145):yTitle?100:76)+extraLabelSize*4;
 const topMinimum=chartCanvasHeight(project)<480?112:132;
 const bottom=chartCanvasHeight(project)-(xTitle?67:47)-extraLabelSize*2;
 const bottomLegendGap=(xTitle||project.type==='box'?56:41)+extraLabelSize*2;
 const secondaryAxisSpace=hasComboSecondaryAxis(project)&&project.showYAxis!==false?62+extraLabelSize*4:0;
 return {
  left:bounds&&position==='left'?bounds.right+(axisless?16:left-24):left,
  right:(bounds&&position==='right'?bounds.left-16:780)-secondaryAxisSpace,
  top:bounds&&position==='top'?Math.max(topMinimum,bounds.bottom+(['histogram','waterfall'].includes(project.type)?36:['pie','donut'].includes(project.type)&&project.rows.some(row=>row[1]===null)?32:18)):topMinimum,
  bottom:bounds&&position==='bottom'?Math.min(bottom,bounds.top-bottomLegendGap):bottom
 };
}
function roundChartGeometry(type,{left,right,top,bottom}){
 const radar=type==='radar'||type==='radarFilled';
 const pad=radar?18:0;
 const r=Math.min(radar?132:144,(bottom-top+10)/2-pad,(right-left)/2-(radar?86:0));
 const baseY=radar?276:266;
 const y=baseY+(top-132+bottom-433)/2;
 return {cx:(left+right)/2+3,cy:Math.min(bottom-r-pad,Math.max(top-10+r+pad,y)),r};
}
const selectedChartObjects=new Set();
let multipleObjectDrag=null;
function chartObjectKey(node){
 if(node?.dataset.overlay!==undefined)return 'overlay:'+node.dataset.overlay;
 if(node?.dataset.chartElement==='legend')return 'legend:'+node.dataset.legendId;
 if(node?.dataset.chartElement==='note')return 'note:'+node.dataset.noteIndex;
 if(node?.dataset.chartElement)return 'text:'+node.dataset.chartElement;
 if(node?.dataset.chartEdit==='grid')return 'grid';
 return null;
}
function chartObjectNode(key){
 return [...chartExplorer.querySelectorAll('[data-overlay],[data-chart-element],[data-chart-edit="grid"]:not(.grid-hit)')].find(node=>chartObjectKey(node)===key);
}
function chartObjectBounds(key){
 const root=chartExplorer.querySelector(':scope>svg'),group=chartObjectNode(key);
 if(!root||!group)return null;
 if(key==='grid'){
  const [left,top,right,bottom]=root.dataset.plot.split(',').map(Number);
  return {x:left,y:top,width:right-left,height:bottom-top};
 }
 const target=key.startsWith('overlay:')?group.querySelector('svg,text,path:not(.overlay-hit),[data-overlay-outline]')||group:key.startsWith('legend:')?group.querySelector('.legend-hit'):group.querySelector('text')||group;
 const rect=target.getBoundingClientRect(),matrix=root.getScreenCTM();
 if(!matrix)return null;
 const inverse=matrix.inverse();
 const first=new DOMPoint(rect.left,rect.top).matrixTransform(inverse);
 const last=new DOMPoint(rect.right,rect.bottom).matrixTransform(inverse);
 return {x:first.x,y:first.y,width:last.x-first.x,height:last.y-first.y};
}
function alignmentTargets(excluded){
 const keys=new Set([...chartExplorer.querySelectorAll('[data-overlay],[data-chart-element]')].map(chartObjectKey));
 const charts=[...keys].filter(key=>key&&!excluded.includes(key)).map(chartObjectBounds).filter(Boolean);
 return charts.concat(state.infographic?.blocks||[]);
}
function selectionItems(){
 return [...selectedChartObjects].map(key=>({key,node:chartObjectNode(key),box:chartObjectBounds(key)})).filter(item=>item.node&&item.box);
}
function refreshMultipleSelection(){
 const root=chartExplorer.querySelector(':scope>svg');
 root?.querySelectorAll('.multi-selection-frame').forEach(node=>node.remove());
 for(const key of selectedChartObjects)if(!chartObjectNode(key))selectedChartObjects.delete(key);
 chartExplorer.querySelectorAll('[data-overlay],[data-chart-element]').forEach(node=>{node.classList.remove('multi-selected');node.setAttribute('aria-pressed','false')});
 for(const item of selectionItems()){
  item.node.classList.add('multi-selected');
  item.node.setAttribute('aria-pressed','true');
  const rect=document.createElementNS('http://www.w3.org/2000/svg','rect');
  rect.setAttribute('class','multi-selection-frame');
  for(const [name,value] of Object.entries({x:item.box.x-3,y:item.box.y-3,width:item.box.width+6,height:item.box.height+6}))rect.setAttribute(name,String(value));
  rect.setAttribute('pointer-events','none');rect.setAttribute('fill','none');
  root.append(rect);
 }
 const count=selectedChartObjects.size;
 $('selectionTools').hidden=count===0;
 $('selectionCount').textContent=count===1&&selectedChartObjects.has('grid')?'Gridlines selected':count+' selected';
 const items=selectionItems();
 const movable=items.length>1&&!selectedChartObjects.has('grid');
 const canPosition=items.length>0&&!selectedChartObjects.has('grid');
 $('openSelectionPosition').disabled=!canPosition;
 $('openSelectionAlignment').disabled=!movable;
 for(const button of document.querySelectorAll('[data-position-selection]'))button.disabled=!canPosition;
 for(const button of document.querySelectorAll('[data-align-selection]'))button.disabled=!movable;
 for(const button of document.querySelectorAll('[data-distribute-selection]'))button.disabled=!movable||items.length<3;
 const textSelected=items.some(item=>!item.key.startsWith('overlay:')&&item.key!=='grid'||state.overlays?.[Number(item.key.slice(8))]?.type==='text');
 $('selectionFont').disabled=$('selectionSize').disabled=!textSelected;
 if(count&&!$('selectionFont').options.length){
  const mixed=document.createElement('option');mixed.value='';mixed.textContent='Mixed';$('selectionFont').append(mixed);
  for(const [value,font] of Object.entries(chartFonts)){const option=document.createElement('option');option.value=value;option.textContent=font.split(',')[0];$('selectionFont').append(option)}
 }
 const ink=root?.getAttribute('fill')||'#ffffff';
 const rootInk=ink.length===4?'#'+[...ink.slice(1)].map(letter=>letter+letter).join(''):ink;
 const styles=items.map(({key})=>{
  if(key==='grid')return {color:chartObjectNode(key)?.getAttribute('stroke')||'#777777'};
  if(key.startsWith('overlay:')){
   const item=state.overlays[Number(key.slice(8))];
   return item.type==='text'?{color:item.color,font:item.font||'system',fontSize:item.fontSize||20}:{color:item.color};
  }
  if(key.startsWith('legend:'))return {color:rootInk,font:state.chartFont,fontSize:11,...state.legendStyles?.[key.slice(7)]};
  if(key.startsWith('note:')){
   const note=state.markers[Number(key.slice(5))];
   return {color:note.color||rootInk,font:note.font||state.chartFont,fontSize:note.fontSize||10};
  }
  const id=key.slice(5);
  return {color:rootInk,font:state.chartFont,fontSize:id==='title'?27:14,...state.textStyles?.[id]};
 });
 const textStyles=styles.filter(style=>style.font);
 const common=(list,property)=>list.length&&list.every(style=>style[property]===list[0][property])?list[0][property]:'';
 if(styles.length){
  $('selectionColor').value=styles[0].color;
  $('selectionMixedColours').hidden=Boolean(common(styles,'color'));
 }
 if(document.activeElement!==$('selectionFont'))$('selectionFont').value=common(textStyles,'font');
 if(document.activeElement!==$('selectionSize'))$('selectionSize').value=common(textStyles,'fontSize');

}
function selectChartObject(node,additive=false){
 const key=chartObjectKey(node);
 if(!key)return;
 if(additive){
  if(selectedChartObjects.has(key))selectedChartObjects.delete(key);
  else selectedChartObjects.add(key);
 }else if(!selectedChartObjects.has(key)){
  selectedChartObjects.clear();selectedChartObjects.add(key);
 }
 refreshMultipleSelection();
}
function movedObjectChanges(items,deltas,project=state){
 const changes={};
 for(const {key,node} of items){
  const delta=deltas.get(key);
  if(!delta||!delta.x&&!delta.y)continue;
  if(key.startsWith('overlay:')){
   const index=Number(key.slice(8)),item=project.overlays[index];
   changes.overlays??=[...project.overlays];
   changes.overlays[index]={...item,x:item.x+delta.x/8.2,y:item.y+delta.y/overlayUnitY(state)};
  }else if(key.startsWith('legend:')){
   const id=key.slice(7),matrix=node.transform.baseVal.consolidate()?.matrix;
   changes.legendPositions??={...project.legendPositions};
   changes.legendPositions[id]={...project.legendPositions?.[id],x:(matrix?.e||0)+delta.x,y:(matrix?.f||0)+delta.y};
  }else if(key.startsWith('note:')){
   const index=Number(key.slice(5)),item=project.markers[index];
   changes.markers??=[...project.markers];
   changes.markers[index]={...item,labelX:Number(node.dataset.positionX)+delta.x,labelY:Number(node.dataset.positionY)+delta.y};
  }else if(key.startsWith('text:')){
   const id=key.slice(5),origin=elementPlacement(project,id);
   changes.elementPositions??={...project.elementPositions};
   changes.elementPositions[id]={...project.elementPositions?.[id],x:origin.x+delta.x,y:origin.y+delta.y,anchor:origin.anchor};
  }
 }
 return changes;
}
function alignChartSelection(mode){
 const items=selectionItems();
 if(items.length<2||selectedChartObjects.has('grid'))return;
 const left=Math.min(...items.map(item=>item.box.x)),right=Math.max(...items.map(item=>item.box.x+item.box.width));
 const top=Math.min(...items.map(item=>item.box.y)),bottom=Math.max(...items.map(item=>item.box.y+item.box.height));
 const deltas=new Map(items.map(({key,box})=>[key,{
  x:mode==='left'?left-box.x:mode==='right'?right-box.x-box.width:mode==='center'?(left+right-box.width)/2-box.x:0,
  y:mode==='top'?top-box.y:mode==='bottom'?bottom-box.y-box.height:mode==='middle'?(top+bottom-box.height)/2-box.y:0
 }]));
 update(movedObjectChanges(items,deltas));
}
function distributeChartSelection(axis){
 const items=selectionItems();
 if(items.length<3||selectedChartObjects.has('grid'))return;
 const coordinate=axis==='horizontal'?'x':'y',size=coordinate==='x'?'width':'height';
 items.sort((a,b)=>a.box[coordinate]-b.box[coordinate]);
 const first=items[0].box[coordinate],last=items.at(-1).box;
 const gap=(last[coordinate]+last[size]-first-items.reduce((sum,item)=>sum+item.box[size],0))/(items.length-1);
 let position=first;
 const deltas=new Map();
 for(const {key,box} of items){
  deltas.set(key,{x:coordinate==='x'?position-box.x:0,y:coordinate==='y'?position-box.y:0});
  position+=box[size]+gap;
 }
 update(movedObjectChanges(items,deltas));
}
function formatChartSelection(property,value){
 const changes={};
 for(const {key} of selectionItems()){
  if(key==='grid'){
   if(property==='color')changes.gridColor=value;
  }else if(key.startsWith('overlay:')){
   const index=Number(key.slice(8)),item=state.overlays[index];
   if(property!=='color'&&item.type!=='text')continue;
   changes.overlays??=[...state.overlays];
   changes.overlays[index]={...item,[property]:value};
  }else if(key.startsWith('legend:')){
   const id=key.slice(7);
   changes.legendStyles??={...state.legendStyles};
   changes.legendStyles[id]={...state.legendStyles?.[id],[property]:value};
  }else if(key.startsWith('note:')){
   const index=Number(key.slice(5));
   changes.markers??=[...state.markers];
   changes.markers[index]={...state.markers[index],[property]:value};
  }else{
   const id=key.slice(5);
   changes.textStyles??={...state.textStyles};
   changes.textStyles[id]={...state.textStyles?.[id],[property]:value};
  }
 }
 update(changes);
}
function removeSelectedChartObjects(){
 const removed=new Set([...selectedChartObjects].filter(key=>key.startsWith('overlay:')).map(key=>Number(key.slice(8))));
 const notes=new Set([...selectedChartObjects].filter(key=>key.startsWith('note:')).map(key=>Number(key.slice(5))));
 const hidden=[...(state.hiddenLegends??[])];
 const changes={};
 for(const key of selectedChartObjects){
  if(key.startsWith('legend:'))hidden.push(key.slice(7));
  if(key.startsWith('text:'))changes[key.slice(5)]='';
  if(key==='grid')changes.grid=false;
 }
 if(removed.size)changes.overlays=state.overlays.filter((_,index)=>!removed.has(index));
 if(notes.size)changes.markers=state.markers.filter((_,index)=>!notes.has(index));
 if(hidden.length!==(state.hiddenLegends??[]).length)changes.hiddenLegends=[...new Set(hidden)];
 selectedChartObjects.clear();
 update(changes);refreshMultipleSelection();
}
function startMultipleObjectDrag(event){
 if(selectedChartObjects.size<2||selectedChartObjects.has('grid')||event.target.closest('.overlay-handle,.legend-width-handle'))return false;
 event.preventDefault();
 const items=selectionItems(),root=chartExplorer.querySelector(':scope>svg');
 const inverse=root.getScreenCTM().inverse();
 const origin=new DOMPoint(event.clientX,event.clientY).matrixTransform(inverse);
 multipleObjectDrag={pointer:event.pointerId,items,origin,inverse,project:state,delta:null,
  root,targets:alignmentTargets(items.map(item=>item.key)),transforms:new Map(items.map(item=>[item.key,item.node.getAttribute('transform')||'']))};
 clearChartReadout();
 chartExplorer.setPointerCapture(event.pointerId);
 return true;
}
function moveMultipleObjects(event){
 const drag=multipleObjectDrag;
 if(!drag||event.pointerId!==drag.pointer)return;
 const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(drag.inverse);
 const left=Math.min(...drag.items.map(item=>item.box.x)),right=Math.max(...drag.items.map(item=>item.box.x+item.box.width));
 const top=Math.min(...drag.items.map(item=>item.box.y)),bottom=Math.max(...drag.items.map(item=>item.box.y+item.box.height));
 const x=Math.max(Math.min(0,-left),Math.min(Math.max(0,820-right),point.x-drag.origin.x));
 const y=Math.max(Math.min(0,-top),Math.min(Math.max(0,chartHeight(state)-bottom),point.y-drag.origin.y));
 if(!drag.delta&&Math.hypot(x,y)<2)return;
 drag.delta=InfographicStudio.snapAlignment(drag.root,{x:left,y:top,width:right-left,height:bottom-top},drag.targets,x,y,
  {x:[Math.min(0,-left),Math.max(0,820-right)],y:[Math.min(0,-top),Math.max(0,chartHeight(state)-bottom)]},event.shiftKey);
 for(const item of drag.items)item.node.setAttribute('transform','translate('+drag.delta.x+' '+drag.delta.y+') '+drag.transforms.get(item.key));
 chartExplorer.querySelectorAll('.multi-selection-frame').forEach(node=>node.setAttribute('transform','translate('+drag.delta.x+' '+drag.delta.y+')'));
}
function finishMultipleObjects(event){
 const drag=multipleObjectDrag;
 if(!drag||event.pointerId!==drag.pointer)return;
 multipleObjectDrag=null;
 InfographicStudio.clearAlignment(drag.root);
 for(const item of drag.items){
  if(drag.transforms.get(item.key))item.node.setAttribute('transform',drag.transforms.get(item.key));
  else item.node.removeAttribute('transform');
 }
 if(drag.delta&&event.type==='pointerup'&&state===drag.project)update(movedObjectChanges(drag.items,new Map(drag.items.map(item=>[item.key,drag.delta])),drag.project));
 refreshMultipleSelection();
}
function positionChartSelection(position){
 const items=selectionItems();
 if(!items.length||selectedChartObjects.has('grid'))return;
 const left=Math.min(...items.map(item=>item.box.x)),right=Math.max(...items.map(item=>item.box.x+item.box.width));
 const top=Math.min(...items.map(item=>item.box.y)),bottom=Math.max(...items.map(item=>item.box.y+item.box.height));
 const width=right-left,height=bottom-top;
 const [vertical,horizontal]=position.split('-');
 const x=horizontal==='left'?16:horizontal==='right'?804-width:(820-width)/2;
 const canvasHeight=state.infographic?chartHeight(state):chartCanvasHeight(state);
 const y=vertical==='top'?16:vertical==='bottom'?canvasHeight-16-height:(canvasHeight-height)/2;
 const delta={x:x-left,y:y-top};
 update(movedObjectChanges(items,new Map(items.map(item=>[item.key,delta]))));
 $('selectionPositionPicker').hidePopover();
 chartExplorer.focus({preventScroll:true});
}
for(const button of document.querySelectorAll('[data-position-selection]'))button.onclick=()=>positionChartSelection(button.dataset.positionSelection);

for(const button of document.querySelectorAll('[data-align-selection]'))button.onclick=()=>alignChartSelection(button.dataset.alignSelection);
for(const button of document.querySelectorAll('[data-distribute-selection]'))button.onclick=()=>distributeChartSelection(button.dataset.distributeSelection);
$('selectionColor').oninput=event=>formatChartSelection('color',event.target.value);
$('selectionFont').onchange=event=>{if(Object.hasOwn(chartFonts,event.target.value))formatChartSelection('font',event.target.value)};
$('selectionSize').onchange=event=>{
 const value=event.target.valueAsNumber;
 if(Number.isFinite(value)&&value>=8&&value<=72)formatChartSelection('fontSize',value);
};
$('clearObjectSelection').onclick=()=>{selectedChartObjects.clear();selectChartOverlay(-1);refreshMultipleSelection()};

let chartElementDrag=null;
function startChartElementDrag(event,group){
 if(event.button!==0)return;
 event.preventDefault();
 clearChartReadout();
 const root=chartExplorer.querySelector('svg'),bounds=root.getBoundingClientRect();
 const key=group.dataset.chartElement,id=group.dataset.legendId;
 const transform=group.transform.baseVal.consolidate()?.matrix;
 const origin=key==='legend'?{x:transform?.e||0,y:transform?.f||0,width:Number(group.dataset.boxWidth)}:key==='note'?{x:Number(group.dataset.positionX),y:Number(group.dataset.positionY)}:elementPlacement(state,key);
 const objectKey=chartObjectKey(group);
 chartElementDrag={root,box:chartObjectBounds(objectKey),targets:alignmentTargets([objectKey]),group,key,id,origin,pointer:event.pointerId,x:event.clientX,y:event.clientY,bounds,height:root.viewBox.baseVal.height,resize:!!event.target.dataset.legendHandle,changes:null};
 group.focus({preventScroll:true});
 chartExplorer.setPointerCapture(event.pointerId);
}
function moveChartElement(event){
 const drag=chartElementDrag;
 if(!drag||event.pointerId!==drag.pointer)return;
 const dx=(event.clientX-drag.x)*820/drag.bounds.width,dy=(event.clientY-drag.y)*drag.height/drag.bounds.height;
 if(!drag.changes&&Math.hypot(dx,dy)<2)return;
 const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
 if(drag.resize){
  const width=clamp(drag.origin.width+dx,48,340);
  drag.changes={...state.legendPositions?.[drag.id],x:drag.origin.x,y:drag.origin.y,width};
  // Preview wrapping without committing intermediate drag frames to undo history.
  const layer=new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg">'+chartLegendLayer({...state,legendPositions:{...state.legendPositions,[drag.id]:drag.changes}},true)+'</svg>','image/svg+xml');
  const replacement=[...layer.querySelectorAll('[data-legend-id]')].find(node=>node.dataset.legendId===drag.id);
  if(replacement){drag.group.innerHTML=replacement.innerHTML;drag.group.dataset.boxWidth=String(width);}
 }else{
  const {origin}=drag;
  const limits={x:[8-origin.x,(drag.key==='legend'?820-origin.width:780)-origin.x],y:[8-origin.y,drag.height-20-origin.y]};
  const raw={x:clamp(dx,...limits.x),y:clamp(dy,...limits.y)};
  const snapped=drag.box?InfographicStudio.snapAlignment(drag.root,drag.box,drag.targets,raw.x,raw.y,limits,event.shiftKey):raw;
  drag.changes={...state[drag.key==='legend'?'legendPositions':'elementPositions']?.[drag.key==='legend'?drag.id:drag.key],
   x:origin.x+snapped.x,y:origin.y+snapped.y};
  if(drag.key!=='legend')drag.changes.anchor=drag.origin.anchor;
  if(drag.key==='legend')drag.group.setAttribute('transform','translate('+drag.changes.x+' '+drag.changes.y+')');
  else drag.group.setAttribute('transform','translate('+(drag.changes.x-drag.origin.x)+' '+(drag.changes.y-drag.origin.y)+')');
 }
}
function finishChartElementDrag(event){
 const drag=chartElementDrag;
 if(!drag||event.pointerId!==drag.pointer)return;
 chartElementDrag=null;
 InfographicStudio.clearAlignment(drag.root);
 if(event.type==='pointerup'&&drag.changes){
  if(drag.key==='note'){
   const index=Number(drag.group.dataset.noteIndex);
   update({markers:state.markers.map((item,i)=>i===index?{...item,labelX:drag.changes.x,labelY:drag.changes.y}:item)});
  }else{
   const key=drag.key==='legend'?'legendPositions':'elementPositions';
   update({[key]:{...state[key],[drag.id??drag.key]:drag.changes}});
  }
 }else if(drag.changes)drawPlayhead();
}
function openElementContext(group,event){
 if(group.dataset.chartElement==='note'){openNoteContext(group,event);return}
 clearChartReadout();
 const key=group.dataset.chartElement,id=group.dataset.legendId;
 const entry=key==='legend'?legendEntries(state).find(item=>item.id===id):null;
 const form=$('chartContextForm');form.replaceChildren();
 $('chartContextTitle').textContent=key==='legend'?'Legend entry':key==='subtitle'?'Subtitle':'Chart title';
 function field(labelText,type,value,name){
  const label=document.createElement('label'),control=document.createElement('input');
  label.textContent=labelText;control.type=type;control.name=name;control.value=value;
  label.append(control);form.append(label);return control;
 }
 const text=field('Text','text',entry?.name??state[key]??'','text');
 text.maxLength=key==='legend'?200:160;
 const label=document.createElement('label'),position=document.createElement('select');
 label.textContent='Position';position.name='position';
 const presets=key==='legend'?['custom','top','bottom','left','right']:['custom','top-left','top-center','top-right','bottom-left','bottom-center','bottom-right'];
 for(const name of presets){const option=document.createElement('option');option.value=name;option.textContent=name.replaceAll('-',' ').replace(/^./,letter=>letter.toUpperCase());position.append(option)}
 position.value='custom';label.append(position);form.append(label);
 const width=entry?field('Width (px)','number',state.legendPositions?.[id]?.width??130,'width'):null;
 if(width){width.min=48;width.max=340;}
 const defaultInk=chartExplorer.querySelector('svg')?.getAttribute('fill')||'#ffffff';
 const textColor=state.textStyles?.[key]?.color||(defaultInk.length===4?'#'+[...defaultInk.slice(1)].map(c=>c+c).join(''):defaultInk);
 const color=field('Colour','color',entry?entry.color:textColor,'color');
 const apply=document.createElement('button'),remove=document.createElement('button');
 apply.type='submit';apply.className='primary';apply.textContent='Apply';
 remove.type='button';remove.textContent='Remove '+(entry?'this legend entry':key);
 remove.onclick=()=>{
  if(entry)update({hiddenLegends:[...new Set([...(state.hiddenLegends??[]),id])]});
  else update({[key]:''});
  chartContext.hidePopover();
 };
 form.append(apply,remove);
 form.onsubmit=submit=>{
  submit.preventDefault();
  if(entry){
   const changes={legendNames:{...state.legendNames,[id]:text.value}};
   const positions={...state.legendPositions,[id]:{...state.legendPositions?.[id],width:width.valueAsNumber}};
   if(position.value!=='custom'){
    changes.legendPosition=position.value;
    for(const key of Object.keys(positions))positions[key]={width:positions[key].width};
   }
   changes.legendPositions=positions;
   if(color.value!==entry.color){
    const [kind,row,series]=id.split(':');
    if(kind==='series'){
     if(Number(row)===0)changes.color=color.value;
     else changes.seriesColors={...state.seriesColors,[row]:color.value};
    }else changes.pointColors={...state.pointColors,[row+':'+(series??0)]:color.value};
   }
   update(changes);
  }else{
   const changes={[key]:text.value,textStyles:{...state.textStyles,[key]:{...state.textStyles?.[key],color:color.value}}};
   if(position.value!=='custom')changes.elementPositions={...state.elementPositions,[key]:{preset:position.value}};
   update(changes);
  }
  chartContext.hidePopover();
 };
 showChartContextAt(event);
}
function compactContextForm(form){
 form.classList.add('compact-context-form');
 const labels=Array.from(form.children).filter(node=>node.tagName==='LABEL');
 const text=labels.find(label=>label.querySelector('input[type=text],textarea'));
 const color=labels.find(label=>label.querySelector('input[type=color]'));
 if(color){
  color.classList.add('context-colour-field');
  const partner=text||labels.filter(label=>label!==color&&label.querySelector('select')).at(-1);
  if(partner){const row=document.createElement('div');row.className='context-text-colour';partner.before(row);row.append(partner,color)}
 }
 const numbers=labels.filter(label=>label.parentElement===form&&label.querySelector('input[type=number]'));
 const position=labels.find(label=>label.parentElement===form&&label.querySelector('select[name=position]'));
 if(position&&numbers.length){const row=document.createElement('div');row.className='context-field-pair';position.before(row);row.append(position,numbers.shift())}
 for(let i=0;i<numbers.length;i+=2){const row=document.createElement('div');row.className='context-field-pair';numbers[i].before(row);row.append(...numbers.slice(i,i+2))}
 const apply=form.querySelector('button.primary'),remove=Array.from(form.children).find(node=>node.tagName==='BUTTON'&&/^Remove/.test(node.textContent));
 if(apply){const actions=document.createElement('div');actions.className='context-actions';apply.before(actions);actions.append(apply);if(remove){remove.textContent='Remove';remove.classList.add('danger-text');actions.append(remove)}}
}
function showChartContextAt(event){
 compactContextForm($('chartContextForm'));
 if(!chartContext.matches(':popover-open'))chartContext.showPopover();
 chartContext.style.left=Math.max(8,Math.min(event.clientX,innerWidth-chartContext.offsetWidth-8))+'px';
 chartContext.style.top=Math.max(8,Math.min(event.clientY,innerHeight-chartContext.offsetHeight-8))+'px';
 $('chartContextForm').querySelector('input,select')?.focus({preventScroll:true});
}
function highlightChartElement(event){
 const root=chartExplorer.querySelector('svg');
 root?.querySelector('.chart-hover-highlight')?.remove();
 root?.classList.remove('grid-hovering');
 if(chartElementDrag||overlayDrag||multipleObjectDrag||placement||!root)return;
 const target=event.target.closest('[data-chart-element],[data-chart-edit],.markpoint,[data-overlay]');
 if(!target)return;
 const grid=target.dataset.chartEdit==='grid';
 if(grid)root.classList.add('grid-hovering');
 const bounds=target.getBoundingClientRect(),canvas=root.getBoundingClientRect(),height=root.viewBox.baseVal.height;
 const rect=document.createElementNS('http://www.w3.org/2000/svg','rect');
 rect.setAttribute('class','chart-hover-highlight');
 rect.setAttribute('x',String((bounds.left-canvas.left)*820/canvas.width-3));
 rect.setAttribute('y',String((bounds.top-canvas.top)*height/canvas.height-3));
 rect.setAttribute('width',String(bounds.width*820/canvas.width+6));
 rect.setAttribute('height',String(bounds.height*height/canvas.height+6));
 if(grid){
  const [left,top,right,bottom]=root.dataset.plot.split(',').map(Number);
  rect.setAttribute('x',String(left-3));rect.setAttribute('y',String(top-3));
  rect.setAttribute('width',String(right-left+6));rect.setAttribute('height',String(bottom-top+6));
 }
 rect.setAttribute('fill','#82adff');rect.setAttribute('fill-opacity','.025');rect.setAttribute('stroke','#82adff');rect.setAttribute('stroke-opacity','.45');rect.setAttribute('stroke-width','.8');rect.setAttribute('stroke-dasharray','3 3');rect.setAttribute('pointer-events','none');
 root.append(rect);
}

const categoryReorderTypes=['bar','horizontal','stacked','normalized','line','step','area','combo','lollipop','waterfall','heatmap'];
function categoryDragBinding(project,index,editable){
 if(!editable||index===undefined||!categoryReorderTypes.includes(project.type)||Number.isFinite(Number(project.rows[index]?.[0])))return '';
 return ' data-category-index="'+index+'" tabindex="0" role="button" aria-label="Move category '+escape(project.rows[index][0])+'"';
}
function barDragBinding(project,row,series,editable){
 return editable&&['bar','horizontal','combo'].includes(project.type)?' data-draggable-bar="true" tabindex="0" role="button" aria-label="Move bar '+escape(project.rows[row][0]+' · '+project.headers[series+1])+'"':'';
}
function scatterTrendFits(project){
 if(!project.scatterTrendline||project.type!=='scatter'||!hasNumericScatter(project))return [];
 return project.headers.slice(1).flatMap((name,index)=>{
  const points=project.rows.flatMap(row=>Number.isFinite(row[index+1])?[[Number(row[0]),row[index+1]]]:[]);
  const fit=chartLinearFit(points);
  return fit?[{...fit,name,index}]:[];
 });
}
function scatterFitDescription(fit){
 const slope=fit.slope===null?'unavailable':String(Number(fit.slope.toPrecision(5)));
 const rSquared=fit.rSquared===null?'undefined (constant Y)':fit.rSquared.toFixed(3);
 return fit.name+' · '+fit.count+' points · slope '+slope+' · R² '+rSquared;
}
function singleChartDataProject(project){
 if(!project.infographic)return project;
 const charts=project.infographic.blocks.filter(block=>block.kind==='chart');
 if(charts.length!==1)return null;
 return chartDataForPanel(project,charts[0]);
}
function chartDataForPanel(project,block){
 const columns=InfographicStudio.panelColumns(project,block);
 return {...project,...block.chartOptions,type:block.chartType,
  headers:columns.length?[project.headers[0],...columns.map(i=>project.headers[i])]:project.headers,
  rows:columns.length?project.rows.map(row=>[row[0],...columns.map(i=>row[i])]):project.rows};
}
function scatterResidual(fit,x,observed){
 if(!Number.isFinite(observed))return null;
 const unit=Number.isFinite(fit.last-fit.first)?1:Math.max(Math.abs(fit.first),Math.abs(fit.last));
 const share=(x/unit-fit.first/unit)/(fit.last/unit-fit.first/unit);
 const expected=fit.start+(fit.end-fit.start)*share;
 const fitted=Number.isFinite(expected)?expected:fit.start*(1-share)+fit.end*share;
 const difference=observed-fitted;
 return Number.isFinite(difference)?{fitted,difference}:null;
}
function scatterFitSummary(project){
 project=singleChartDataProject(project);
 if(!project)return '';
 const fits=scatterTrendFits(project);
 return fits.length?'<details><summary>Linear fit details</summary><ul>'+
  fits.map(fit=>'<li>'+escape(scatterFitDescription(fit))+'</li>').join('')+'</ul></details>':'';
}
// Each edge belongs to its starting observation, so recolouring a mark also
// recolours its outgoing line without changing the series or the data.
function chartLineColorRuns(points,project,series,type){
 const runs=[];
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],color=pointColor(project,a[2],series);
  const edge=type==='step'?' H'+b[0]+' V'+b[1]:' L'+b[0]+','+b[1];
  const last=runs.at(-1);
  if(last?.color===color)last.path+=edge;
  else runs.push({row:a[2],color,path:'M'+a[0]+','+a[1]+edge});
 }
 return runs;
}
function chartValueScale(values,range,excludeZero=false,tickSteps=[1,2,2.5,5,10]){
 const minValue=excludeZero&&values.length?Math.min(...values):Math.min(0,...values);
 const maxValue=excludeZero&&values.length?Math.max(...values):Math.max(0,...values);
 // Normalize extreme domains before rounding ticks or subtracting endpoints.
 const magnitude=Math.max(Math.abs(minValue),Math.abs(maxValue));
 const scale=magnitude&&(magnitude<1e-290||magnitude>1e290)?magnitude:1;
 const domainMin=minValue/scale,domainMax=maxValue/scale;
 const roughStep=(domainMax-domainMin||1)/5, power=10**Math.floor(Math.log10(roughStep));
 const unit=tickSteps.find(n=>n>=roughStep/power)*power;
 const autoMin=Math.floor(domainMin/unit)*unit,autoMax=Math.max(autoMin+unit,Math.ceil(domainMax/unit)*unit);
 const ticks=range?5:Math.round((autoMax-autoMin)/unit);
 const fraction=v=>{
  const position=range?(v-range[0])/(range[1]-range[0]):(v/scale-autoMin)/(autoMax-autoMin);
  return Math.max(-10000,Math.min(10000,position));
 };
 const tickValue=index=>{
  if(range){const t=index/ticks;return range[0]*(1-t)+range[1]*t;}
  return Math.max(-Number.MAX_VALUE,Math.min(Number.MAX_VALUE,(autoMin+unit*index)*scale));
 };
 return {fraction,tickValue,ticks,domain:range??[autoMin*scale,autoMax*scale]};
}
function svg(focusIndex=-1,stateSnapshot=state,animated=false,progress=null,editable=false,preparedBuildPlan=null){
 if(stateSnapshot.infographic){
  const markup=InfographicStudio.render(stateSnapshot,(mini,a,p)=>svg(-1,mini,a,p,false),{editable,animated,progress,buildPlan:preparedBuildPlan||chartBuildPlan(stateSnapshot),buildMarkup:chartBuildMarkup,buildEasing:motionKey(stateSnapshot),categoryColor:pointColor}).replace('<style>','<style>'+chartBuildCss);
  const end=markup.lastIndexOf('</svg>');
  return markup.slice(0,end)+'<g aria-label="Infographic overlays">'+chartOverlays(stateSnapshot,editable)+'</g>'+markup.slice(end);
 }
 const state=stateSnapshot;
 const {rows,headers,type}=state;
 const dualAxis=hasComboSecondaryAxis(state);
 const hasAxes=!axislessTypes.includes(type);
 const xTitle=hasAxes?String(state.xTitle??'').trim():'';
 const yTitle=hasAxes?String(state.yTitle??'').trim():'';
 const labelRecords=[];
 const dataLabel=(value,category,series,x,y,box={})=>{if(state.dataLabels&&Number.isFinite(value))labelRecords.push({value,category,series,x,y,...box})};
 const opening=type==='waterfall'&&waterfallOpeningValue(state)!==null;
 const extraWaterfallSteps=type==='waterfall'?Number(opening)+Number(Boolean(state.waterfallTotal)):0;
 const canvasHeight=chartCanvasHeight(state),tickSize=chartTickSize(state);
 const series=headers.length-1,width=820,height=canvasHeight+(state.showBases?72:0);
 const legend=chartLegendLayout(state),plot=chartPlotBounds(state,legend,xTitle,yTitle);
 const {left:plotLeftEdge,right:plotRightEdge,top,bottom}=plot;
 const plotSpan=(plotRightEdge-plotLeftEdge)*rows.length/(rows.length+extraWaterfallSteps);
 const left=plotLeftEdge+(opening?plotSpan/rows.length:0),right=plotLeftEdge+plotSpan+(opening?plotSpan/rows.length:0);
 const xLabelY=bottom+Math.max(23,tickSize+6);
 const normalized=type==='normalized',stacked=type==='stacked'||normalized;
 const shares=normalized?rows.map(row=>{
  const values=row.slice(1);
  const peak=Math.max(0,...values);
  if(!peak||values.some(value=>value<0))return values.map(()=>null);
  const total=values.reduce((sum,value)=>sum+(value??0)/peak,0);
  return values.map(value=>value===null?null:value/peak/total*100);
 }):null;
 const partialShares=shares?.map((values,index)=>values.some(Number.isFinite)&&rows[index].slice(1).some(value=>value===null));
 const financial=priceChartTypes.includes(type),bubble=type==='bubble';
 const numericX=hasNumericScatter(state);
 const xs=numericX?rows.map(row=>Number(row[0])):[];
 const xRange=numericX?axisRange(state.xMin,state.xMax):null;
 const [xMin,xMax]=xRange??[Math.min(...xs),Math.max(...xs)];
 const totals=row=>row.slice(1).reduce(([negative,positive],v)=>v<0?[negative+v,positive]:[negative,positive+(v||0)],[0,0]);
 const validRows=financial?rows.filter(validPrices):bubble?rows.filter(validBubble):[];
 const values=normalized?[100]:financial?validRows.flatMap(row=>[row[2],row[3]]):bubble?validRows.map(row=>row[1]):
  stacked?rows.flatMap(totals):rows.flatMap(row=>row.slice(1,dualAxis?2:undefined)).filter(value=>value!==null);
 const range=valueRangeTypes(type)?axisRange(state.valueMin,state.valueMax):null;
 const secondaryRange=dualAxis?axisRange(state.secondaryMin,state.secondaryMax):null;
 const {fraction,tickValue,ticks,domain}=chartValueScale(values,range,financial);
 const secondary=dualAxis?chartValueScale(rows.flatMap(row=>row.slice(2)).filter(Number.isFinite),secondaryRange,false,[1,2,2.5,4,5,10]):null;
 const gridHorizontal=state.grid&&state.gridHorizontal!==false,gridVertical=state.grid&&state.gridVertical!==false;
 const y=v=>bottom-fraction(v)*(bottom-top);
 const secondaryY=secondary?v=>bottom-secondary.fraction(v)*(bottom-top):y;
 const xScale=Number.isFinite(xMax-xMin)?1:Math.max(Math.abs(xMin),Math.abs(xMax));
 const numericPosition=value=>left+(right-left)*(xMax===xMin?.5:Math.max(-10000,Math.min(10000,(value/xScale-xMin/xScale)/(xMax/xScale-xMin/xScale))));
 const step=(right-left)/rows.length,x=i=>numericX?numericPosition(xs[i]):left+step*(i+.5);
 const color=i=>seriesColor(state,i);
 const num=value=>{
  const magnitude=Math.abs(value);
  const notation=magnitude>0&&(magnitude<.001||magnitude>=1e15)?'scientific':magnitude>=1000?'compact':'standard';
  return chartNumber(value,state,notation);
 };
 const short=(str,n)=>String(str).length>n?String(str).slice(0,n-1)+'…':str;
 const label=(x,y,t,attrs='',lines=null)=>{
  const axis=attrs.includes('data-chart-edit="xAxis"')?'xAxis':attrs.includes('data-chart-edit="yAxis"')?'yAxis':y>bottom&&y<canvasHeight-10?'xAxis':x<left&&y>=top-6&&y<=bottom+8?'yAxis':null;
  if(axis==='xAxis'&&state.showXAxis===false||axis==='yAxis'&&state.showYAxis===false)return '';
  const binding=axis&&!attrs.includes('data-chart-edit')?' data-chart-edit="'+axis+'"':'';
  return '<text x="'+x+'" y="'+y+'" '+attrs+binding+'>'+(lines?'<title>'+escape(t)+'</title>'+lines.map((part,index)=>'<tspan x="'+x+'" dy="'+(index?(axis?tickSize+1:12):0)+'">'+escape(part)+'</tspan>').join(''):escape(t))+'</text>';
 };
 const dark=parseInt(state.background.slice(1,3),16)*.299+parseInt(state.background.slice(3,5),16)*.587+parseInt(state.background.slice(5,7),16)*.114<128;
 const ink=dark?'#fff':'#24283b', muted=dark?'#dedcf0':'#606781',rule=colorHex(state.gridColor)?state.gridColor:dark?'#55576a':'#e7e8ef';
 let body=(state.transparentBackground?'':'<rect width="820" height="'+height+'" fill="'+state.background+'"/>')+
  chartHeading(state,'title','font-size="27" font-weight="750"',editable)+
  chartHeading(state,'subtitle','fill="'+muted+'" font-size="14"',editable);

 const buildPlan=state._globalBuildPlan||preparedBuildPlan||chartBuildPlan(state);
 const motion=(animated||progress!==null)&&['build','reveal','fade','stagger'].includes(state.motion)&&!(state.motion==='build'&&!buildPlan.steps)?state.motion:'';
 const duration=Math.max(.5,Math.min(5,Number(state.motionDuration)||1.5));
 const key=motionKey(state);
 const motionCss=motion==='build'&&animated?chartBuildCss:motion&&progress===null?
  '.motion-reveal{animation:cf-reveal '+duration+'s linear both;animation-timing-function:'+motionEase(key)+'}'+
  '.motion-fade{animation:cf-fade '+duration+'s linear both;animation-timing-function:'+motionEase(key)+'}'+
  '.motion-stagger .markpoint,.motion-stagger .series-path{animation:cf-fade '+duration+'s linear both;animation-timing-function:var(--motion-ease)}'+
  '.motion-stagger .series-path{--motion-ease:'+motionEase(key,.65,.35)+'}'+
  '@keyframes cf-reveal{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0)}}@keyframes cf-fade{from{opacity:0}to{opacity:1}}'+
  '@media(prefers-reduced-motion:reduce){.motion-reveal,.motion-fade,.motion-stagger .markpoint,.motion-stagger .series-path{animation:none}}':'';
 const frame=progress===null?null:motionProgress(Math.max(0,Math.min(1,progress)),key);
 const opacity=value=>' opacity="'+Math.max(0,Math.min(1,value)).toFixed(4)+'"';
 let seriesAttrs='';
 if(frame!==null&&motion==='fade')seriesAttrs=opacity(frame);
 if(frame!==null&&motion==='reveal'){
  body+='<defs><clipPath id="motionClip"><rect width="'+(820*frame)+'" height="'+canvasHeight+'"/></clipPath></defs>';
  seriesAttrs=' clip-path="url(#motionClip)"';
 }
 const pathOpacity=frame!==null&&motion==='stagger'?opacity((frame-.65)/.35):'';
 const buildWrap=(content,key,geometry={})=>motion==='build'?chartBuildMarkup(content,buildPlan,(state._motionKeyPrefix||'')+key,geometry,progress,animated,motionKey(state),duration):content;
 const buildLabel=(content,record)=>buildWrap(content,record.buildKey,{labelAt:record.buildAt??.8,ease:motionEase(key,record.buildAt??.8,1-(record.buildAt??.8))});
 const seriesStart='<g class="series'+(motion?' motion-'+motion:'')+'"'+seriesAttrs+'>';
 const delayAt=(i,length=rows.length)=>{
  const start=.65*i/Math.max(1,length-1);
  return motion!=='stagger'?'':frame===null?' style="--motion-ease:'+motionEase(key,start,.35)+'"':' data-motion-start="'+start.toFixed(6)+'"'+opacity((frame-start)/.35);
 };
 const axisStyle='font-size="12" font-weight="650" text-anchor="middle" fill="'+ink+'"';
 const xAxisCenter=(left+right)/2;
 let axisTitles=xTitle?label(xAxisCenter,xLabelY+Math.max(20,tickSize+6),short(xTitle,90),'data-chart-edit="xAxis" '+axisStyle):'';
 function verticalAxisTitle(title,yAxisX){
  const yAxisCenter=(top+bottom)/2;
  let text=short(title,48);
  if(canvasHeight<480){
   chartLabelMetrics.font='650 12px '+(chartFonts[state.chartFont]||chartFonts.system);
   for(let count=text.length;count>2&&chartLabelMetrics.measureText(text).width>bottom-top;count--)text=short(title,count-1);
  }
  return label(yAxisX,yAxisCenter,text,'data-chart-edit="yAxis" '+axisStyle+' transform="rotate(-90 '+yAxisX+' '+yAxisCenter+')"');
 }
 if(yTitle)axisTitles+=verticalAxisTitle(yTitle,24);
 if(secondary){
  const secondaryTitle=String(state.secondaryTitle??'').trim()||(series===2?headers[2]:'');
  if(secondaryTitle)axisTitles+=verticalAxisTitle(secondaryTitle,right+76+Math.max(0,tickSize-11)*4);
 }
 const credit=state.sourceNote&&state.sourceLinks?.length?label(34,canvasHeight-7,short(state.sourceNote,112),'font-size="9" fill="'+muted+'"'):'';
 const wrap=content=>'<svg data-domain="'+domain.join(',')+'"'+(secondary?' data-secondary-domain="'+secondary.domain.join(',')+'"':'')+' data-x-domain="'+[xMin,xMax].join(',')+'" data-plot="'+[left,top,right,bottom].join(',')+'" xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 820 '+height+'" role="img" aria-label="'+escape(state.title)+'" font-family="'+(Object.hasOwn(chartFonts,state.chartFont)?chartFonts[state.chartFont]:chartFonts.system)+'" fill="'+ink+'"><style>.markpoint:hover{opacity:.65}'+motionCss+'</style>'+editableGridMarkup(content,rule,editable)+chartLegendLayer(state,editable,legend)+dataLabelLayer(state,labelRecords,motion&&motion!=='build'?' motion-fade':'',frame===null||motion==='build'?'':opacity(frame),motion==='build'?buildLabel:null,legend.boxes,plot)+axisTitles+credit+categoryBaseLayer(state,{left,top,right,bottom})+chartNoteLayer(state,{left,right,top,bottom,x},editable)+'<g aria-label="Chart overlays" pointer-events="'+(editable?'auto':'none')+'">'+chartOverlays(state,editable)+'</g></svg>';
 const plotLeft=left;
 const clipStart=range||xRange||secondaryRange?'<svg x="'+plotLeft+'" y="'+top+'" width="'+(right-plotLeft)+'" height="'+(bottom-top)+'" viewBox="'+plotLeft+' '+top+' '+(right-plotLeft)+' '+(bottom-top)+'" style="overflow:hidden">':'';
 const clipEnd=clipStart?'</svg>':'';
 const special=renderSpecialChart({state,rows,headers,type,series,left:type==='waterfall'?plotLeftEdge:left,right:type==='waterfall'?plotRightEdge:right,top,bottom,xLabelY,x,fraction,tickValue,ticks,gridHorizontal,gridVertical,color,num,short,label,muted,rule,delayAt,focusIndex,dataLabel,buildWrap,buildPlan,editable});
 if(special)return wrap(body+special.axes+clipStart+seriesStart+special.marks+'</g>'+clipEnd);
 if(financial||bubble){
  if(!validRows.length||bubble&&!numericX){
   const message=financial?'Enter Date, Open, High, Low, and Close for each session.':'Enter numeric X and Y values with a positive size.';
   return wrap(body+label(410,250,message,'text-anchor="middle" fill="'+muted+'" font-size="13"'));
  }
  if(validRows.length!==rows.length)body+=label(780,106,(rows.length-validRows.length)+' invalid rows omitted','text-anchor="end" fill="'+muted+'" font-size="11"');
 }
 for(let i=0;i<=ticks;i++){const h=bottom-i/ticks*(bottom-top);if(gridHorizontal)body+='<path d="M'+left+' '+h+'H'+right+'" stroke="'+rule+'"/>';body+=label(left-9,h+Math.round(tickSize*.35),(num(tickValue(i))+(normalized?'%':'')),'data-chart-edit="yAxis" text-anchor="end" font-size="'+tickSize+'" fill="'+muted+'"')}
 if(secondary&&state.showYAxis!==false){
  body+='<path d="M'+right+' '+top+'V'+bottom+'" stroke="'+rule+'"/>';
  for(let i=0;i<=secondary.ticks;i++){
   const tick=secondary.tickValue(i);
   const h=bottom-i/secondary.ticks*(bottom-top);
   body+=label(right+9,h+Math.round(tickSize*.35),Math.abs(tick)<10000&&tick!==0&&Math.abs(tick)>=.001?chartNumber(tick,state,'standard'):num(tick),'data-chart-edit="yAxis" data-secondary-tick="" text-anchor="start" font-size="'+tickSize+'" fill="'+muted+'"');
  }
 }
 if(fraction(0)>=0&&fraction(0)<=1)body+='<path d="M'+left+' '+y(0)+'H'+right+'" stroke="'+rule+'"/>';
 const tickIndices=categoryTickIndices(rows.length,10);
 const stride=Math.max(1,Math.floor((rows.length-1)/Math.max(1,tickIndices.length-1)));
 function xTick(px,text,index,full=null){
  if(gridVertical)body+='<path d="M'+px+' '+top+'V'+bottom+'" stroke="'+rule+'" stroke-dasharray="2 3"/>';
  const capacity=Math.max(5,Math.min(36,Math.floor(Math.min(step*stride,2*(px-24),2*(806-px))/(tickSize*6.5/11))-1));
  const parts=full===null?(index===undefined?null:categoryTickLines(text,capacity)):[text];
  body+=label(px,xLabelY-(parts?.length>1?Math.ceil(tickSize/2):0),full??text,'data-chart-edit="xAxis" text-anchor="middle" font-size="'+tickSize+'" fill="'+muted+'"'+categoryDragBinding(state,index,editable),parts);
 }
 if(numericX){
  const intervals=xMin===xMax?0:5,span=xMax-xMin;
  const ticks=Array.from({length:intervals+1},(_,i)=>{
   const portion=intervals?i/intervals:.5;
   const value=Number.isFinite(span)?xMin+span*portion:xMin*(1-portion)+xMax*portion;
   return {portion,value,label:num(value)};
  });
  const relative=intervals&&Number.isFinite(span)&&new Set(ticks.map(t=>t.label)).size<ticks.length;
  if(relative)body+=label(right,124,'X offset: '+String(xMin),'text-anchor="end" fill="'+muted+'" font-size="11"');
  for(const tick of ticks){
   const display=relative?num(span*tick.portion):tick.label;
   xTick(left+(right-left)*tick.portion,display,undefined,relative?String(tick.value):null);
  }
 }else{
  for(const index of tickIndices)xTick(x(index),rows[index][0],index);
 }
 if(focusIndex>=0)body+='<path d="M'+x(focusIndex)+' '+top+'V'+bottom+'" stroke="'+state.color+'" opacity=".55" stroke-dasharray="4 4"/>';
 if(normalized){
  const omitted=shares.filter(row=>row.every(value=>value===null)).length;
  const partial=partialShares.filter(Boolean).length;
  const note=[omitted?omitted+' '+(omitted===1?'category':'categories')+' omitted':'',partial?'† Share of recorded values only. One or more components are missing.':''].filter(Boolean).join(' · ');
  if(note)body+=label(left,112,note,'fill="'+muted+'" font-size="12"');
  for(const [index,incomplete] of partialShares.entries()){
   if(incomplete)body+='<text data-partial-composition="true" x="'+x(index)+'" y="'+(top-3)+'" text-anchor="middle" font-size="13" font-weight="700" fill="'+ink+'"><title>'+escape(rows[index][0]+': one or more components are missing')+'</title>†</text>';
  }
 }
 if(type==='scatter'&&state.scatterTrendline){
  const fits=scatterTrendFits(state);
  const trends=fits.map(fit=>
   '<path data-scatter-trend="" d="M'+numericPosition(fit.first)+' '+y(fit.start)+'L'+numericPosition(fit.last)+' '+y(fit.end)+'" fill="none" stroke="'+color(fit.index)+'" stroke-width="2" stroke-dasharray="6 4"><title>'+escape(scatterFitDescription(fit))+'</title></path>'
  ).join('');
  const residuals=state.scatterResiduals?fits.flatMap(fit=>rows.flatMap((row,i)=>{
   const observed=row[fit.index+1],residual=scatterResidual(fit,xs[i],observed);
   if(!residual||Math.abs(y(observed)-y(residual.fitted))<.5)return [];
   const {fitted:expected,difference}=residual;
   const detail=fit.name+' · '+row[0]+' · fitted '+num(expected)+' · residual '+num(difference);
   return '<path data-scatter-residual="" d="M'+x(i)+' '+y(expected)+'V'+y(observed)+'" stroke="'+color(fit.index)+'" stroke-width="2" stroke-opacity=".65"><title>'+escape(detail)+'</title></path>';
  })).join(''):'';
  if(trends)body+=label(left,124,state.scatterResiduals?'Dashed lines: linear fits · stems: residuals':'Dashed lines show linear fits','fill="'+muted+'" font-size="11"')+
   '<svg x="'+left+'" y="'+top+'" width="'+(right-left)+'" height="'+(bottom-top)+'" viewBox="'+left+' '+top+' '+(right-left)+' '+(bottom-top)+'" style="overflow:hidden">'+residuals+trends+'</svg>';
  else body+=label(left,124,'A linear fit needs two distinct numeric X values','fill="'+muted+'" font-size="11"');
 }
 body+=clipStart+seriesStart;
 if(financial||bubble){
  const largest=bubble?Math.max(...validRows.map(row=>row[2])):0;
  const half=Math.max(.6,Math.min(14,step*.3));
  rows.forEach((row,index)=>{
   if(!(financial?validPrices(row):validBubble(row)))return;
   const attrs=' class="markpoint" data-chart-row="'+index+'"'+delayAt(index);
   const px=x(index);
   if(bubble){
    const radius=28*Math.sqrt(row[2]/largest);
    dataLabel(row[1],row[0],0,px,y(row[1]),{width:radius*2,height:radius*2});
    body+='<circle'+attrs+' cx="'+px+'" cy="'+y(row[1])+'" r="'+radius+'" fill="'+pointColor(state,index,0)+'" fill-opacity=".62">'+
     '<title>'+escape(row[0]+' · '+headers[1]+': '+row[1]+' · '+headers[2]+': '+row[2])+'</title></circle>';
    return;
   }
   const [,open,high,low,close]=row;
   dataLabel(close,row[0],3,px,y(close),{height:8});
   const custom=state.pointColors?.[index+':0'];
   const fill=colorHex(custom)?custom:close>=open?seriesColor(state,0):seriesColor(state,1);
   body+='<g'+attrs+'><title>'+escape(row[0]+' · Open '+open+' · High '+high+' · Low '+low+' · Close '+close)+'</title>'+
    '<path d="M'+px+' '+y(high)+'V'+y(low)+'" stroke="'+fill+'" stroke-width="2"/>';
   if(type==='candlestick')body+='<rect x="'+(px-half)+'" y="'+Math.min(y(open),y(close))+'" width="'+(2*half)+'" height="'+Math.max(1,Math.abs(y(open)-y(close)))+'" fill="'+(close>=open?state.background:fill)+'" stroke="'+fill+'" stroke-width="2"/>';
   else body+='<path d="M'+(px-half)+' '+y(open)+'H'+px+' M'+px+' '+y(close)+'H'+(px+half)+'" stroke="'+fill+'" stroke-width="2"/>';
   body+='</g>';
  });
  return wrap(body+'</g>'+clipEnd);
 }
 const stacks=rows.map(()=>[0,0]);
 const barWidth=type==='bar'?barSlotWidth(state):undefined;
 for(let j=0;j<series;j++){
  const seriesBodyStart=body.length;
  const c=color(j), column=j+1, segments=[];let segment=[];
  const seriesY=j>0?secondaryY:y;
  rows.forEach((r,i)=>{
   const value=normalized?shares[i][j]:r[column];
   if(value===null){if(segment.length)segments.push(segment);segment=[]}
   else segment.push([x(i),seriesY(value),i,value]);
  });if(segment.length)segments.push(segment);
  if(['line','step','area'].includes(type)||(type==='combo'&&j>0))for(const s of segments){
   const path=type==='step'?s.slice(1).reduce((d,p)=>d+' H'+p[0]+' V'+p[1],s[0][0]+','+s[0][1]):s.map(p=>p[0]+','+p[1]).join(' L');
   if(type==='area')body+='<path class="series-path"'+pathOpacity+' d="M'+s[0][0]+','+y(0)+' L'+path+' L'+s.at(-1)[0]+','+y(0)+'Z" fill="'+c+'" fill-opacity=".18"/>';
   for(const run of chartLineColorRuns(s,state,j,type))body+='<path class="series-path" data-line-start-row="'+run.row+'"'+pathOpacity+' d="'+run.path+'" fill="none" stroke="'+run.color+'" stroke-width="2.5"/>';
  }
  for(const [px,py,i,v] of segments.flat()){
   const title='<title>'+escape(rows[i][0]+' · '+headers[column]+': '+(normalized?num(rows[i][column])+' ('+num(v)+'%'+(partialShares[i]?' of recorded values':'')+')':dualAxis?String(v):num(v)))+'</title>';
   const delay=delayAt(i);
   const markColor=pointColor(state,i,j);
   const rowAttr=' data-chart-row="'+i+'" data-chart-series="'+j+'"';
   if(type==='bar'||stacked||(type==='combo'&&j===0)){
    const w=barWidth!==undefined?step*barWidth/series:Math.min(54,step*.74/(type==='bar'?series:1));
    const bx=type==='bar'?px+(j-series/2)*w:px-w/2;
    const side=v<0?0:1;
    const from=stacked?stacks[i][side]:0;
    if(stacked)stacks[i][side]+=v;
    const y1=y(from),y2=y(from+v);
    dataLabel(normalized?rows[i][column]:v,rows[i][0],j,bx+w/2,(y1+y2)/2,{width:w,height:Math.abs(y1-y2),endX:bx+w/2,endY:y2,negative:v<0,inside:stacked,share:normalized?v:null,buildKey:'bar:'+i+':'+j});
    const barMarkup='<rect class="markpoint"'+delay+rowAttr+' data-overlay-tip="'+(v<0?'bottom':'top')+'"'+barDragBinding(state,i,j,editable)+' x="'+bx+'" y="'+Math.min(y1,y2)+'" width="'+Math.max(.5,w-1)+'" height="'+Math.max(0,Math.abs(y1-y2))+'" rx="'+(stacked?0:2)+'" fill="'+markColor+'">'+title+'</rect>';
    body+=buildWrap(barMarkup,'bar:'+i+':'+j,{axis:'y',base:y1});
   }
   else {
    dataLabel(v,rows[i][0],j,px,py,{height:8,buildKey:'line:'+j,buildAt:Math.min(.98,i/Math.max(1,rows.length-1)*.95)});
    const visible=state.points||colorHex(state.pointColors?.[i+':'+j])||type==='scatter'||type==='lollipop'||i===focusIndex;
    if(type==='lollipop')body+='<path class="markpoint" data-chart-row="'+i+'" data-chart-series="'+j+'"'+delay+' d="M'+px+' '+y(0)+'V'+py+'" stroke="'+markColor+'" stroke-width="2"/>';
    const radius=i===focusIndex?6:rows.length>70?2.5:4.1;
    if(visible)body+='<circle class="markpoint"'+delay+rowAttr+' data-overlay-tip="center" cx="'+px+'" cy="'+py+'" r="'+radius+'" fill="'+markColor+'" stroke="'+(state.transparentBackground?'none':state.background)+'" stroke-width="1.4">'+title+'</circle>';
    else body+='<circle'+rowAttr+' data-overlay-tip="center" cx="'+px+'" cy="'+py+'" r="5" fill="transparent">'+title+'</circle>';
   }
  }
  if(['line','step','area'].includes(type)||(type==='combo'&&j>0)){
   const startX=x(0)-7,endX=x(rows.length-1)+7;
   body=body.slice(0,seriesBodyStart)+buildWrap(body.slice(seriesBodyStart),'line:'+j,{x:startX,y:top-16,width:endX-startX,height:bottom-top+32});
  }
 }
 body+='</g>'+clipEnd;
 return wrap(body);
}
function renderAdditionalChart({state,rows,headers,type,series,left,right,top,bottom,color,num,short,label,muted,rule,delayAt,gridHorizontal,dataLabel,buildWrap}){
 let axes='',marks='';
 const caption=(x,y,text,anchor='middle',size=12)=>label(x,y,text,'font-size="'+size+'" fill="'+muted+'" text-anchor="'+anchor+'"');
 const hint=text=>({axes:caption(410,250,text),marks:''});
 const title=text=>'<title>'+escape(text)+'</title>';
 const attr=index=>' class="markpoint" data-chart-row="'+index+'"'+delayAt(index);
 if(type==='radar'||type==='radarFilled'){
  const values=rows.flatMap(row=>row.slice(1)).filter(Number.isFinite);
  const max=Math.max(0,...values);
  if(rows.length<3||rows.length>24||max<=0||values.some(value=>value<0))return hint('Use 3–24 categories with nonnegative values and at least one positive value.');
  const {cx,cy,r}=roundChartGeometry(type,{left,right,top,bottom});
  function point(index,radius){
   const angle=index*2*Math.PI/rows.length-Math.PI/2;
   return [cx+radius*Math.cos(angle),cy+radius*Math.sin(angle)];
  }
  const vertices=radius=>rows.map((_,index)=>point(index,radius).join(',')).join(' ');
  for(let i=1;i<=4;i++){
   if(gridHorizontal)axes+='<polygon points="'+vertices(r*i/4)+'" fill="none" stroke="'+rule+'"/>';
   axes+=caption(cx+7,cy-r*i/4+4,num(max*(i/4)),'start');
  }
  rows.forEach(([name],index)=>{
   const [x,y]=point(index,r),[lx,ly]=point(index,r+17);
   if(state.grid&&state.gridVertical!==false)axes+='<path d="M'+cx+','+cy+'L'+x+','+y+'" stroke="'+rule+'"/>';
   axes+=caption(lx,ly+4,short(name,16),Math.abs(lx-cx)<10?'middle':lx>cx?'start':'end');
  });
  for(let j=0;j<series;j++){
   const fill=color(j);
   const coords=rows.map((row,index)=>row[j+1]==null?null:point(index,r*(row[j+1]/max)));
   if(coords.every(Boolean)&&type==='radarFilled')marks+='<polygon class="series-path" points="'+coords.map(p=>p.join(',')).join(' ')+'" fill="'+fill+'" fill-opacity=".19"/>';
   for(const [i,p] of coords.entries()){
    if(!p)continue;
    dataLabel(rows[i][j+1],rows[i][0],j,p[0],p[1],{height:8});
    const next=coords[(i+1)%coords.length];
    if(next)marks+='<path class="series-path" d="M'+p.join(',')+'L'+next.join(',')+'" fill="none" stroke="'+fill+'" stroke-width="2.5"/>';
    marks+='<circle'+attr(i)+' data-chart-series="'+j+'" cx="'+p[0]+'" cy="'+p[1]+'" r="'+(state.points?'4':'5')+'" fill="'+(state.points||colorHex(state.pointColors?.[i+':'+j])?pointColor(state,i,j):'transparent')+'">'+title(rows[i][0]+' · '+headers[j+1]+': '+num(rows[i][j+1]))+'</circle>';
   }
  }
  return {axes,marks};
 }
 if(type==='funnel'||type==='treemap'){
  const invalid=()=>hint('Use nonnegative values with at least one positive value.');
  function tile(item,x,y,width,height,text,buildKey){
   const fill=pointColor(state,item.index,0);
   dataLabel(item.value,item.row[0],0,x+width/2,y+height/2,{width,height,inside:true,buildKey,buildAt:0});
   const mark='<rect'+attr(item.index)+' x="'+x+'" y="'+y+'" width="'+width+'" height="'+height+'" fill="'+fill+'">'+title(item.row[0]+' · '+item.value)+'</rect>';
   marks+=buildKey?buildWrap(mark,buildKey):mark;
   if(text&&!state.dataLabels)marks+=label(x+width/2,y+height/2+4,text,'font-size="12" text-anchor="middle" fill="#fff" stroke="#000" stroke-width="2" paint-order="stroke" pointer-events="none"');
  }
  if(type==='funnel'){
   const fractions=funnelStageFractions(rows);
   if(!fractions.length)return invalid();
   const step=(bottom-top)/rows.length;
   rows.forEach((row,index)=>{
    const y=top+index*step,w=(right-left)*.60*fractions[index],buildKey='funnel:'+index;
    if(index%Math.ceil(rows.length/12)===0){
     const captions=caption(left+4,y+step/2+4,short(row[0],21),'start')+
      caption(right-10,y+step/2+4,row[1]==null?'–':num(row[1]),'end');
     axes+=w>0&&captions?buildWrap(captions,buildKey):captions;
    }
    if(w>0)tile({row,index,value:row[1]},(left+right-w)/2,y,w,Math.max(.5,step-2),'',buildKey);
   });
  }else{
   const positives=rows.map((row,index)=>({row,index,value:row[1]})).filter(item=>item.value>0);
   const peak=Math.max(0,...positives.map(item=>item.value));
   if(!peak||rows.some(row=>row[1]<0))return invalid();
   for(const item of positives)item.weight=item.value/peak;
   if(!state.treemapManualOrder)positives.sort((a,b)=>b.weight-a.weight);
   function partition(items,x,y,w,h){
    if(!items.length||w<=0||h<=0)return;
    if(items.length===1){
     const item=items[0],size=Math.max(2,Math.floor(w/8));
     tile(item,x,y,Math.max(0,w-1),Math.max(0,h-1),w>=54&&h>=22?short(item.row[0],size):'');
     return;
    }
    const total=items.reduce((sum,item)=>sum+item.weight,0);
    let cut=1,weight=items[0].weight;
    while(cut<items.length-1&&weight+items[cut].weight/2<total/2)weight+=items[cut++].weight;
    const ratio=weight/total;
    if(w>=h){
     partition(items.slice(0,cut),x,y,w*ratio,h);
     partition(items.slice(cut),x+w*ratio,y,w*(1-ratio),h);
    }else{
     partition(items.slice(0,cut),x,y,w,h*ratio);
     partition(items.slice(cut),x,y+h*ratio,w,h*(1-ratio));
    }
   }
   partition(positives,left,top,right-left,bottom-top);
  }
  return {axes,marks};
 }
 const all=rows.flatMap(row=>row.slice(1)).filter(Number.isFinite);
 if(!all.length)return hint('Add numeric observations to show their distribution.');
 const range=axisRange(state.valueMin,state.valueMax);
 const [min,max]=range??[Math.min(...all),Math.max(...all)];
 const scale=Math.max(Math.abs(min),Math.abs(max))||1;
 const low=min/scale,high=max/scale;
 const inside=value=>value>=min&&value<=max;
 const y=value=>{
  if(high===low)return (top+bottom)/2;
  const position=Math.max(-10000,Math.min(10000,(value/scale-low)/(high-low)));
  return bottom-position*(bottom-top);
 };
 const outside=range?all.filter(value=>!inside(value)).length:0;
 if(outside)axes+=caption(right,top-10,outside+' '+(outside===1?'observation':'observations')+' outside the axis range','end');
 for(let i=0;i<=(min===max?0:5);i++){
  const t=i/5,value=min*(1-t)+max*t,py=y(value);
  if(gridHorizontal)axes+='<path d="M'+left+' '+py+'H'+right+'" stroke="'+rule+'"/>';
  const size=chartTickSize(state);
  axes+=caption(left-8,py+Math.round(size*.35),num(value),'end',size);
 }
 const step=(right-left)/series;
 for(let j=0;j<series;j++){
  const stats=chartBoxStatistics(rows.map(row=>row[j+1]));
  const custom=state.pointColors?.['-1:'+j];
  const cx=left+step*(j+.5),w=Math.min(54,step*.55),fill=colorHex(custom)?custom:color(j);
  const name=headers[j+1];
  const size=chartTickSize(state),baseline=bottom+Math.max(18,size+2);
  axes+=caption(cx,baseline,short(name,13),'middle',size);
  axes+=caption(cx,baseline+15,stats?'n = '+stats.count+(stats.outliers.length?' · '+stats.outliers.length+' flagged':''):'No values');
  if(!stats)continue;
  const {q1,median,q3,low,high}=stats;
  const bottomY=y(low),topY=y(high);
  if(inside(median))dataLabel(median,name,j,cx,y(median),{width:w,height:Math.abs(y(q1)-y(q3)),inside:true,buildKey:'box:'+j});
  const summary=name+' · n = '+stats.count+' · Q1 '+num(q1)+' · Median '+num(median)+' · Q3 '+num(q3)+
   ' · Whiskers '+num(low)+' to '+num(high)+' · '+stats.outliers.length+' flagged'+(stats.missing?' · '+stats.missing+' missing':'');
  const box='<g class="markpoint" data-chart-series="'+j+'" data-chart-description="'+escape(summary)+'"'+delayAt(j,series)+'>'+title(summary)+
   '<path d="M'+cx+' '+topY+'V'+bottomY+' M'+(cx-w/3)+' '+topY+'H'+(cx+w/3)+' M'+(cx-w/3)+' '+bottomY+'H'+(cx+w/3)+'" stroke="'+fill+'" stroke-width="2"/>'+
   '<rect x="'+(cx-w/2)+'" y="'+y(q3)+'" width="'+w+'" height="'+Math.max(1,y(q1)-y(q3))+'" fill="'+fill+'" fill-opacity=".35" stroke="'+fill+'"/>'+
   '<path d="M'+(cx-w/2)+' '+y(median)+'H'+(cx+w/2)+'" stroke="'+fill+'" stroke-width="3"/></g>';
  const visible=boxPlotVisibleParts(stats,range);
  if(visible.box)marks+=buildWrap(box,'box:'+j);
  let flagged='';
  for(const item of visible.outliers){
   flagged+='<circle'+attr(item.index)+' data-chart-series="'+j+'" cx="'+cx+'" cy="'+y(item.value)+'" r="3.5" fill="'+pointColor(state,item.index,j)+'">'+title(rows[item.index][0]+' · '+name+': '+item.value+' · outside 1.5 × IQR fences')+'</circle>';
  }
  if(flagged)marks+=buildWrap(flagged,'box-flags:'+j);
 }
 return {axes,marks};
}
function renderSpecialChart({state,rows,headers,type,series,left,right,top,bottom,xLabelY,x,fraction,tickValue,ticks,gridHorizontal,gridVertical,color,num,short,label,muted,rule,delayAt,focusIndex,dataLabel,buildWrap,buildPlan,editable}){
 if(['radar','radarFilled','treemap','funnel','box'].includes(type))return renderAdditionalChart({state,rows,headers,type,series,left,right,top,bottom,color,num,short,label,muted,rule,delayAt,gridHorizontal,dataLabel,buildWrap});
 if(!['pie','donut','horizontal','histogram','heatmap','waterfall'].includes(type))return null;
 let axes='',marks='';
 const caption=(px,py,text,anchor='start',size=11)=>label(px,py,text,'font-size="'+size+'" fill="'+muted+'" text-anchor="'+anchor+'"');
 const tooltip=text=>'<title>'+escape(text)+'</title>';
 const rect=(px,py,w,h,fill,delay,title,extra='')=>'<rect class="markpoint"'+delay+' x="'+px+'" y="'+py+'" width="'+Math.max(0,w)+'" height="'+Math.max(0,h)+'" fill="'+fill+'"'+extra+'>'+tooltip(title)+'</rect>';
 if(type==='pie'||type==='donut'){
  const total=rows.reduce((sum,row)=>sum+(row[1]||0),0);
  if(total<=0||rows.some(row=>row[1]<0))return {axes:caption(410,245,'Use nonnegative values with a positive total.','middle'),marks};
  const {cx,cy,r}=roundChartGeometry(type,{left,right,top,bottom});
  const missing=rows.filter(row=>row[1]===null).length;
  if(missing)axes+=caption(cx,Math.min(cy-r-8,top-8),'Shares of recorded values · '+missing+' missing '+(missing===1?'category':'categories'),'middle');
  let offset=0;
  const slices=rows.map((row,i)=>({row,i,fraction:row[1]/total})).filter(item=>item.fraction>0);
  for(const {row,i,fraction} of slices){
   const point=(turn,radius=r)=>[cx+radius*Math.cos(turn*2*Math.PI-Math.PI/2),cy+radius*Math.sin(turn*2*Math.PI-Math.PI/2)].join(' ');
   const fill=pointColor(state,i,0);
   const name=row[0]+' · '+num(row[1])+' ('+num(fraction*100)+'%'+(missing?' of recorded values':'')+')';
   const angle=(offset+fraction/2)*2*Math.PI-Math.PI/2;
   const ringWidth=r*4/9,inner=r-ringWidth;
   const radius=type==='donut'?r-ringWidth/2:r*.65;
   dataLabel(row[1],row[0],0,cx+radius*Math.cos(angle),cy+radius*Math.sin(angle),{width:28,height:22,inside:true,share:fraction*100,buildKey:'slice:'+i});
   const motion=delayAt(i)+' data-chart-row="'+i+'"';
   let slice;
   if(type==='donut'){
    if(slices.length===1){
     slice='<circle class="markpoint"'+motion+' cx="'+cx+'" cy="'+cy+'" r="'+radius+'" fill="none" stroke="'+fill+'" stroke-width="'+ringWidth+'">'+tooltip(name)+'</circle>';
    }else{
     const end=offset+fraction,largeArc=fraction>.5?1:0;
     const sector='M'+point(offset)+' A'+r+' '+r+' 0 '+largeArc+' 1 '+point(end)+
      ' L'+point(end,inner)+' A'+inner+' '+inner+' 0 '+largeArc+' 0 '+point(offset,inner)+' Z';
     slice='<path class="markpoint"'+motion+' d="'+sector+'" fill="'+fill+'">'+tooltip(name)+'</path>';
    }
   }else if(fraction>=1){
    slice='<circle class="markpoint"'+motion+' cx="'+cx+'" cy="'+cy+'" r="'+r+'" fill="'+fill+'">'+tooltip(name)+'</circle>';
   }else{
    slice='<path class="markpoint"'+motion+' d="M'+cx+' '+cy+' L'+point(offset)+' A'+r+' '+r+' 0 '+(fraction>.5?1:0)+' 1 '+point(offset+fraction)+' Z" fill="'+fill+'">'+tooltip(name)+'</path>';
   }
   marks+=buildWrap(slice,'slice:'+i);
   offset+=fraction;
  }
  if(type==='donut'){
   const totalMarkup=label(cx,cy+9,num(total),'data-donut-total="" font-size="25" font-weight="700" text-anchor="middle"');
   const prefix=state._motionKeyPrefix||'';
   const finalSlice=buildPlan?.tracks.findLast(track=>track.enabled&&track.key.startsWith(prefix+'slice:'));
   axes+=finalSlice?buildWrap(totalMarkup,finalSlice.key.slice(prefix.length),{labelAt:.8}):totalMarkup;
  }
  return {axes,marks};
 }
 if(type==='horizontal'){
  const start=left,step=(bottom-top)/rows.length,size=chartTickSize(state),slotWidth=barSlotWidth(state);
  const bw=slotWidth===undefined?Math.min(18,step*.8/series):step*slotWidth/(.9*series);
  const scale=v=>start+fraction(v)*(right-start);
  for(let i=0;i<=ticks;i++){
   const px=start+i/ticks*(right-start);
   if(gridVertical||tickValue(i)===0)axes+='<path d="M'+px+' '+top+'V'+bottom+'" stroke="'+rule+'"/>';
   axes+=label(px,xLabelY,num(tickValue(i)),'data-chart-edit="xAxis" font-size="'+size+'" fill="'+muted+'" text-anchor="middle"');
  }
  const tickIndices=new Set(categoryTickIndices(rows.length,12));
  for(const [i,row] of rows.entries()){
   const cy=top+step*(i+.5);
   if(tickIndices.has(i)){
    const available=step*Math.max(1,Math.floor((rows.length-1)/11));
    const capacity=Math.max(5,Math.floor((start-30)/(size*.59)));
    const parts=categoryTickLines(row[0],capacity,available>=2*(size+1)?2:1);
    axes+=label(start-8,cy+Math.round(size*.35)-(parts.length>1?Math.ceil(size/2):0),row[0],'data-chart-edit="yAxis" font-size="'+size+'" fill="'+muted+'" text-anchor="end"'+categoryDragBinding(state,i,editable),parts);
   }
   if(i===focusIndex)axes+='<path d="M'+start+' '+cy+'H'+right+'" stroke="'+state.color+'" stroke-dasharray="4 4"/>';
   for(let j=0;j<series;j++){
    if(row[j+1]===null)continue;
    const v=row[j+1],px=scale(v),zero=scale(0);
    dataLabel(v,row[0],j,(px+zero)/2,cy+(j-series/2)*bw+bw*.45,{width:Math.abs(px-zero),height:bw*.9,endX:px,endY:cy+(j-series/2)*bw+bw*.45,horizontal:true,negative:v<0,buildKey:'bar:'+i+':'+j});
    marks+=buildWrap(rect(Math.min(px,zero),cy+(j-series/2)*bw,Math.abs(px-zero),bw*.9,pointColor(state,i,j),delayAt(i)+' data-chart-row="'+i+'" data-chart-series="'+j+'" data-overlay-tip="'+(v<0?'left':'right')+'"'+barDragBinding(state,i,j,editable),row[0]+' · '+headers[j+1]+': '+num(v)),'bar:'+i+':'+j,{axis:'x',base:zero});
   }
  }
  return {axes,marks};
 }
 if(type==='heatmap'){
  const cw=(right-left)/rows.length,rh=(bottom-top)/series,size=chartTickSize(state);
  const values=rows.flatMap(row=>row.slice(1)).filter(v=>v!==null);
  if(!values.length)return {axes:caption(410,245,'Add numeric values to show the heatmap.','middle'),marks};
  const lo=Math.min(...values),hi=Math.max(...values),maximum=Math.max(-lo,hi);
  const requested=Number(state.heatmapLimit),fixed=Number.isFinite(requested)&&requested>0&&requested<=1e100;
  const signed=lo<0||fixed,extent=fixed?requested:maximum;
  const negative='#e26b7a',positive=state.color,neutral='#8b8b8b';
  if(signed){
   const stops=[[left,negative,num(-extent)],[left+100,neutral,'0'],[left+170,positive,'+'+num(extent)]];
   for(const [sx,fill,value] of stops){
    axes+='<rect x="'+sx+'" y="'+(top-21)+'" width="12" height="12" rx="2" fill="'+fill+'"/>';
    axes+=caption(sx+17,top-11,value);
   }
   axes+=caption(right,top-11,maximum>extent?'Corner marks values beyond scale · blank is missing':'Blank cells are missing','end');
  }else axes+=caption(left,top-8,'Intensity: '+num(lo)+' to '+num(hi)+' · blanks are unfilled');
  const seriesMarks=Array(series).fill('');
  for(const [i,row] of rows.entries()){
   if(i%Math.ceil(rows.length/10)===0)axes+=caption(left+cw*(i+.5),xLabelY,short(row[0],12),'middle',size);
   row.slice(1).forEach((v,j)=>{
    if(v===null)return;
    const intensity=signed?.25+.75*Math.min(1,Math.abs(v)/extent):hi===lo?1:.15+.85*(v-lo)/(hi-lo);
    const custom=state.pointColors?.[i+':'+j];
    const seriesPositive=seriesColor(state,j);
    const fill=colorHex(custom)?custom:signed?(v<0?negative:v>0?seriesPositive:neutral):seriesPositive;
    const cellX=left+i*cw,cellY=top+j*rh;
    const ink=heatmapLabelInk(fill,intensity,state.background),outside=fixed&&Math.abs(v)>extent;
    dataLabel(v,row[0],j,cellX+cw/2,cellY+rh/2,{width:cw,height:rh,inside:true,cellInk:ink,buildKey:'heatmap:'+j});
    const name=row[0]+' · '+headers[j+1]+': '+num(v)+(outside?' · beyond color scale':'');
    seriesMarks[j]+=rect(cellX,cellY,cw,rh,fill,delayAt(i)+' data-chart-row="'+i+'" data-chart-series="'+j+'"',name,' fill-opacity="'+intensity+'"'+(state.grid&&cw>2?' stroke="'+rule+'"':''));
    if(outside){
     const edge=cellX+cw,inset=Math.min(11,cw/2,rh/2);
     seriesMarks[j]+='<path data-heatmap-overflow="" pointer-events="none" d="M'+(edge-inset)+' '+cellY+'H'+edge+'V'+(cellY+inset)+'Z" fill="'+ink+'"/>';
    }
   });
  }
  for(let j=0;j<series;j++){
   const key='heatmap:'+j;
   axes+=buildWrap(caption(left-8,top+(j+.5)*rh+Math.round(size*.35),short(headers[j+1],10),'end',size),key,{labelAt:.8});
   marks+=buildWrap(seriesMarks[j],key);
  }
  if(focusIndex>=0)marks+='<rect x="'+(left+cw*focusIndex)+'" y="'+top+'" width="'+cw+'" height="'+(bottom-top)+'" fill="none" stroke="'+state.color+'" stroke-width="2"/>';
  return {axes,marks};
 }
 const observations=rows.map(row=>row[1]).filter(v=>v!==null);
 if(type==='histogram'&&!observations.length)return {axes:caption(410,245,'Add values to the first numeric series.','middle'),marks};
 const percentHistogram=type==='histogram'&&state.histogramPercent;
 let entries=[],low=0,high=0,histogramEmptyRange=false;
 if(type==='histogram'){
  const {bins,included,excluded,fixed}=histogramBins(state,observations);
  const percentLabel=fixed?'Share of observations in range':'Share of recorded observations';
  const edges=[bins[0].lower,...bins.map(bin=>bin.upper)],distinctEdges=[...new Set(edges)];
  const offset=new Set(distinctEdges.map(num)).size<distinctEdges.length?edges[0]:null;
  const display=value=>offset===null?num(value):num(value-offset);
  histogramEmptyRange=included===0;
  const binColors=new Map();
  for(const [key,color] of Object.entries(state.pointColors||{})){
   const [index,series]=key.split(':').map(Number),value=rows[index]?.[1];
   if(series!==0||!Number.isFinite(value)||value<edges[0]||value>edges.at(-1)||!colorHex(color))continue;
   const bin=bins.findIndex(({upper})=>value<upper);
   binColors.set(bin<0?bins.length-1:bin,color);
  }
  entries=bins.map(({lower,upper,count},index)=>({
   from:0,to:percentHistogram?(included?100*count/included:0):count,count,fill:binColors.get(index)||state.color,
   name:lower===upper?display(lower):display(lower)+'–'+display(upper),
   interval:lower===upper?String(lower):'['+lower+', '+upper+(index===bins.length-1?']':')')
  }));
  high=percentHistogram?100:Math.max(1,...bins.map(bin=>bin.count));
  axes+=caption(left,top-8,(percentHistogram?percentLabel:'Frequency')+' · '+headers[1]+' · n = '+included);
  if(excluded)axes+=caption(right,top-8,excluded+' outside the bin range','end');
  if(offset!==null)axes+=caption(right,top-22,'Bin offset: '+offset,'end');
  if(histogramEmptyRange)axes+=caption((left+right)/2,(top+bottom)/2,'No observations in the selected bin range','middle');
 }else{
  const opening=waterfallOpeningValue(state);
  const balances=waterfallBalances(rows,opening);
  if(balances.some(({to})=>!Number.isFinite(to)))return {axes:caption((left+right)/2,(top+bottom)/2,'Running total exceeds the supported numeric range','middle'),marks};
  const level=balances.at(-1)?.to??0;
  entries=balances.map((entry,i)=>{
   low=Math.min(low,entry.to);
   high=Math.max(high,entry.to);
   return {...entry,fill:colorHex(state.pointColors?.[i+':0'])?pointColor(state,i,0):entry.value<0?'#bd5164':state.color};
  });
  if(opening!==null){
   low=Math.min(low,opening);
   high=Math.max(high,opening);
   entries.unshift({from:0,to:opening,name:'Opening balance',fill:muted,opening:true});
  }
  const gaps=entries.filter(entry=>entry.missing).length;
  if(opening===null&&gaps===balances.length)return {axes:caption((left+right)/2,(top+bottom)/2,'No recorded changes','middle'),marks};
  if(state.waterfallTotal)entries.push({from:0,to:level,name:gaps?'Recorded total':'Closing total',fill:muted,closing:true});
  axes+=caption(left,top-8,(gaps?'Running total of recorded changes':'Running total')+' · '+headers[1]);
  if(gaps)axes+=caption(right,top-8,gaps+' missing '+(gaps===1?'step':'steps')+' · excluded from total','end');
 }
 const histogramTickStep=type==='histogram'?Math.max(1,Math.ceil(high/5)):null;
 if(histogramTickStep)high=Math.ceil(high/histogramTickStep)*histogramTickStep;
 const tickCount=histogramTickStep?high/histogramTickStep:5,size=chartTickSize(state);
 const scale=v=>bottom-(v-low)/(high-low||1)*(bottom-top),step=(right-left)/entries.length;
 for(let i=0;i<=tickCount;i++){
  const v=low+i*(high-low||1)/tickCount,py=scale(v);
  if(gridHorizontal)axes+='<path d="M'+left+' '+py+'H'+right+'" stroke="'+rule+'"/>';
  axes+=caption(left-8,py+Math.round(size*.35),num(v)+(percentHistogram?'%':''),'end',size);
 }
 axes+='<path d="M'+left+' '+scale(0)+'H'+right+'" stroke="'+rule+'"/>';
 const histogramTicks=type==='histogram'?new Set(categoryTickIndices(entries.length,8)):null;
 for(const [i,{from,to,name,fill,missing,opening,closing,count,interval}] of entries.entries()){
  const width=type==='histogram'?step*.98:Math.min(60,step*.7),cx=left+step*(i+.5);
  const rowIndex=i-(entries[0]?.opening?1:0);
  const balanceMark=opening||closing;
  const waterfallKey=opening?'waterfall-opening':closing?'waterfall-total':'bar:'+rowIndex+':0';
  if(histogramTicks?histogramTicks.has(i):balanceMark||i%Math.ceil(entries.length/9)===0)axes+=caption(cx,xLabelY,short(name,16),'middle',size);
  if(type==='waterfall'&&!balanceMark&&rowIndex===focusIndex)axes+='<path d="M'+cx+' '+top+'V'+bottom+'" stroke="'+state.color+'" stroke-dasharray="4 4"/>';
  if(!missing&&!histogramEmptyRange)dataLabel(to-from,name,0,cx,(scale(from)+scale(to))/2,{width,height:Math.abs(scale(from)-scale(to)),endX:cx,endY:scale(to),negative:to-from<0,percentageValue:percentHistogram,runningTotal:type==='waterfall'?to:undefined,buildKey:type==='waterfall'?waterfallKey:type==='histogram'&&count>0?'histogram:'+i:undefined});
  if(type==='waterfall'){
   const previous=entries[i-1],level=scale(to),base=scale(from),key=waterfallKey;
   if(previous&&!previous.missing&&!missing){
    const connector='<path d="M'+(cx-step+width/2)+' '+(closing?level:base)+'H'+(cx-width/2)+'" stroke="'+rule+'"/>';
    axes+=buildWrap(connector,key,{labelAt:.8});
   }
   if(missing){
    axes+='<path data-waterfall-gap="" d="M'+(cx-width/3)+' '+level+'H'+(cx+width/3)+'" stroke="'+muted+'" stroke-width="2" stroke-dasharray="3 3">'+tooltip(name+' · missing change')+'</path>';
    continue;
   }
   const markY=Math.min(scale(from),level),markHeight=Math.abs(scale(from)-level);
   const stepMarkup=rect(cx-width/2,markHeight?markY:markY-1,width,Math.max(2,markHeight),fill,delayAt(i,entries.length)+(opening?' data-waterfall-opening=""':closing?' data-waterfall-total=""':' data-chart-row="'+rowIndex+'" data-overlay-tip="'+(to<from?'bottom':'top')+'"'),balanceMark?name+' · '+num(to):name+' · change '+num(to-from)+' · running total '+num(to));
   marks+=buildWrap(stepMarkup,key,{axis:'y',base});
  }else if(!missing){
   const bar=rect(cx-width/2,Math.min(scale(from),scale(to)),width,Math.abs(scale(from)-scale(to)),fill,delayAt(i,entries.length)+' data-histogram-bin="'+i+'"',interval+' · '+count+' '+(count===1?'observation':'observations')+(percentHistogram&&!histogramEmptyRange?' · '+num(to)+'%':''));
   marks+=buildWrap(bar,'histogram:'+i,{axis:'y',base:scale(0)});
  }
 }
 return {axes,marks};
}
const indicators=[
 [/gdp.*growth|economic growth/i,'NY.GDP.MKTP.KD.ZG','GDP growth','Annual %'],
 [/gdp per capita/i,'NY.GDP.PCAP.CD','GDP per capita','Current US$'],
 [/\bgdp\b/i,'NY.GDP.MKTP.CD','GDP','Current US$'],
 [/inflation|consumer price/i,'FP.CPI.TOTL.ZG','Inflation','Annual %'],
 [/unemployment/i,'SL.UEM.TOTL.ZS','Unemployment','% of labor force'],
 [/population/i,'SP.POP.TOTL','Population','People'],
 [/life expectancy/i,'SP.DYN.LE00.IN','Life expectancy','Years']
];
const countries=[[/\bindia\b/i,'IND','India'],[/\bchina\b/i,'CHN','China'],[/\b(us|usa|united states)\b/i,'USA','United States'],[/\b(uk|united kingdom)\b/i,'GBR','United Kingdom'],[/\bjapan\b/i,'JPN','Japan'],[/\bgermany\b/i,'DEU','Germany'],[/\bfrance\b/i,'FRA','France'],[/\bbrazil\b/i,'BRA','Brazil'],[/\bcanada\b/i,'CAN','Canada'],[/\baustralia\b/i,'AUS','Australia'],[/\bindonesia\b/i,'IDN','Indonesia'],[/\bworld\b/i,'WLD','World']];
async function fetchData(url,request){
 const timeout=AbortSignal.timeout(15000);
 const signal=request?AbortSignal.any([request,timeout]):timeout;
 const response=await fetch(url,{signal});
 if(!response.ok)throw Error('The data source returned HTTP '+response.status+'.');
 return response;
}
async function interpret(prompt,signal,progress=()=>{}){
 const match=prompt.match(new RegExp('\\b('+chartTypeNames+')\\b','i'));
 const type=match?chartTypeFor(match[1]):undefined;
 const visualRequest=/^(?:please )?(?:(?:can|could|would) you )?(?:chart|plot|graph|visuali[sz]e)(?:\s|:)|^(?:please )?(?:(?:can|could|would) you )?(?:show|make|create|build|draw)\b.*\b(?:chart|graph|infographic)\b/i.test(prompt);
 const given=prompt.match(/^(.+?):\s*(.+)$/s);
 const visualLabel=given&&new RegExp('^(?:(?:'+chartTypeNames+') )?(?:chart|graph|infographic)$','i').test(given[1].trim());
 if(given&&(visualRequest||visualLabel)){
  const rows=given[2].split(/[,;\n]/).map(p=>p.trim().match(/^(.+?)\s+([-+]?\d+(?:\.\d+)?)$/));
  if(rows.length&&rows.every(Boolean)){
   const name=given[1].replace(new RegExp('^(?:make |create |generate )?(?:a |an )?(?:(?:'+chartTypeNames+') )?chart(?: (?:of|for))?','i'),'').trim()||'Values';
   return {title:name[0].toUpperCase()+name.slice(1),subtitle:'Values supplied in prompt',type:type||'bar',headers:['Category',name],rows:rows.map(r=>[r[1],Number(r[2])]),source:'User-provided data',link:''};
  }
 }
 // Only bypass open-ended research when the requested source and annual scope match this connector.
 const explicitWorldBank=/\bworld\s*bank\b/i.test(prompt);
 const rejectedWorldBank=/\b(?:not|avoid|exclude|rather than|instead of)\s+(?:the\s+)?world\s*bank\b/i.test(prompt);
 const unsupportedScope=/\b(?:monthly|quarterly|weekly|daily|statistics canada|statcan|retail|registrations|seasonally adjusted|ages?\s*\d|sexes|male|female)\b/i.test(prompt);
 if(!visualRequest||!explicitWorldBank||rejectedWorldBank||unsupportedScope)throw Error('Use source-aware AI research for this request.');
 const indicator=indicators.find(([pattern])=>pattern.test(prompt));
 const places=countries.filter(([pattern])=>pattern.test(prompt));
 if(!indicator||!places.length)throw Error('Try a supported World Bank indicator and country, or enter values such as “Chart revenue: Q1 24, Q2 31”.');
 const current=new Date().getFullYear(),years=prompt.match(/\b(?:19|20)\d{2}\b/g)?.map(Number)||[];
 if(!years.length)throw Error('Which time period should I use?');
 const start=years[0],end=years[1]??(/\b(?:since|from|onward)\b/i.test(prompt)?current:years[0]);
 progress('Choosing a suitable chart');
 progress('Finding data from the World Bank');
 const chart=await worldBankChart(indicator,places,start,end,type,signal);
 if(chart.sourceLinks?.length)progress('Reading sources',chart.sourceLinks.map(source=>({...source,domain:'worldbank.org'})));
 return chart;
}
async function worldBankChart(indicator,places,start,end,type='line',signal){
 const [,code,title,unit]=indicator;
 if(!Number.isInteger(start)||!Number.isInteger(end)||start>end||start>new Date().getFullYear())throw Error('Enter a valid year range.');
 const endpoint='https://api.worldbank.org/v2/country/'+places.map(p=>p[1]).join(';')+'/indicator/'+code+'?format=json&date='+start+':'+end+'&per_page=2000';
 const data=await (await fetchData(endpoint,signal)).json(), index=new Map();
 for(const item of data[1]||[]){if(item.value==null)continue;if(!index.has(item.date))index.set(item.date,Array(places.length).fill(null));const j=places.findIndex(p=>p[1]===item.countryiso3code||p[2]===item.country?.value);if(j>=0)index.get(item.date)[j]=item.value}
 const rows=[...index].sort(([a],[b])=>a.localeCompare(b)).filter(([,v])=>v.some(n=>n!==null)).map(([year,v])=>[year,...v]);
 if(!rows.length)throw Error('The World Bank returned no observations for that request.');
 return {title,subtitle:places.map(p=>p[2]).join(', ')+' · '+unit,type:type||'line',headers:['Year',...places.map(p=>p[2])],rows,source:'World Bank · '+code,link:'https://data.worldbank.org/indicator/'+code,sourceLinks:[{title:'World Bank · '+title,url:endpoint}],sourceRows:rows.map(()=>[endpoint]),sourceRetrievedAt:new Date().toISOString(),webDataEdited:false,sourceNote:'Source: World Bank'};
}
function fillSourceOptions(select,items){
 for(const [,value,label] of items){
  const option=document.createElement('option');
  option.value=value;
  option.textContent=label;
  select.append(option);
 }
}
fillSourceOptions($('wbIndicator'),indicators);
fillSourceOptions($('wbCountry'),countries);
fillSourceOptions($('wbCompare'),countries);
const latestSourceYear=new Date().getFullYear();
$('wbStart').max=$('wbEnd').max=latestSourceYear;
$('wbStart').value=latestSourceYear-10;
$('wbEnd').value=latestSourceYear;
$('worldBankForm').onsubmit=async event=>{
 event.preventDefault();
 const button=$('wbSubmit'),status=$('wbStatus');
 if(button.disabled)return;
 const codes=[$('wbCountry').value,$('wbCompare').value].filter(Boolean);
 if(codes.length===2&&codes[0]===codes[1]){
  status.textContent='Select two different countries to compare.';
  $('wbCompare').focus();
  return;
 }
 const indicator=indicators.find(item=>item[1]===$('wbIndicator').value);
 const places=codes.map(code=>countries.find(item=>item[1]===code));
 const chartAtRequest=state;
 button.disabled=true;
 status.textContent='Fetching World Bank data…';
 try{
  const chart=await worldBankChart(indicator,places,$('wbStart').valueAsNumber,$('wbEnd').valueAsNumber);
  if(state!==chartAtRequest)throw Error('The chart changed during the request. Select Create chart to retry.');
  update({xTitle:'',yTitle:'',...chart,infographic:null});
  selectStudioSection('preview');
  status.textContent='Chart created from '+chart.rows.length+' years of World Bank data.';
 }catch(error){
  status.textContent=error instanceof TypeError?'Could not reach the World Bank. Try again or upload a CSV.':
   error.name==='TimeoutError'?'The World Bank request timed out. Try again.':error.message;
 }finally{button.disabled=false}
};
const datasetFiles=new Map();
const datasetRequests=new Map();
let datasetWorker,datasetRequestNumber=0,datasetQueue=Promise.resolve();
function datasetRequest(action,payload){
 if(!datasetWorker){
  datasetWorker=new Worker('./datasets-worker.js?v=9e87ba12c59e');
  datasetWorker.onmessage=({data})=>{
   const pending=datasetRequests.get(data.id);
   if(!pending)return;
   datasetRequests.delete(data.id);
   if(data.error)pending.reject(Error(data.error));
   else pending.resolve(data.result);
  };
  datasetWorker.onerror=()=>{
   for(const pending of datasetRequests.values())pending.reject(Error('The dataset worker stopped. Reload and add the files again.'));
   datasetRequests.clear();
   datasetWorker.terminate();
   datasetWorker=null;
   for(const entry of datasetFiles.values())if(entry.tables){entry.tables=null;entry.status='Add this file again.'}
   drawDatasetBin();
  };
 }
 return new Promise((resolve,reject)=>{
  const id=++datasetRequestNumber;
  datasetRequests.set(id,{resolve,reject});
  try{datasetWorker.postMessage({id,action,...payload})}
  catch(error){datasetRequests.delete(id);reject(error)}
 });
}
function drawDatasetBin(){
 const list=$('datasetList');
 const focusPath=list.contains(document.activeElement)?document.activeElement.dataset.path:null;
 list.replaceChildren();
 for(const [path,entry] of datasetFiles){
  const item=document.createElement('li'),title=document.createElement('strong'),status=document.createElement('span');
  const name=path.split('/').at(-1);
  const description=document.createElement('div');
  description.className='dataset-file-label';
  title.textContent=name;
  title.title=path;
  status.textContent=entry.status;
  description.append(title,status);
  item.append(description);
  const info=document.createElement('div');
  info.className='dataset-columns';
  info.hidden=true;
  if(entry.tables?.length){
   for(const table of entry.tables){
    const line=document.createElement('p');
    line.textContent=table.name+' · '+table.columns.join(', ');
    info.append(line);
    for(const note of table.notices||[]){const text=document.createElement('p');text.className='dataset-import-note';text.textContent=note;info.append(text)}
   }
  }
  if(!entry.pending){
   const menu=document.createElement('details'),toggle=document.createElement('summary');
   menu.className='dataset-actions';
   toggle.textContent='···';
   toggle.dataset.path=path;
   toggle.setAttribute('aria-label','Actions for '+path);
   menu.append(toggle);
   const actions=document.createElement('div');
   actions.className='floating-actions';
   menu.append(actions);
   if(entry.tables?.length){
    const view=document.createElement('button');
    view.type='button';view.textContent='View dataset';
    view.onclick=()=>{menu.open=false;openDatasetView(path,entry)};
    actions.append(view);
    const create=document.createElement('button');create.type='button';create.textContent='Create chart';create.onclick=()=>{menu.open=false;openDatasetChart(path)};actions.append(create);
    const columns=document.createElement('button');
    columns.type='button';columns.textContent='Show columns';
    columns.onclick=()=>{
     info.hidden=!info.hidden;
     columns.textContent=info.hidden?'Show columns':'Hide columns';
     menu.open=false;
     toggle.focus();
    };
    actions.append(columns);
   }
   const remove=document.createElement('button');
   remove.type='button';remove.textContent='Remove';
   remove.setAttribute('aria-label','Remove '+path);
   remove.onclick=async()=>{
    try{
     if(entry.tables)await datasetRequest('remove',{path});
     await StudioRecovery.removeFile(path);
     datasetFiles.delete(path);
     drawDatasetBin();
     $('addDatasetFiles').focus();
    }catch(error){$('datasetStatus').textContent=error.message}
   };
   actions.append(remove);
   menu.ontoggle=()=>{
    if(menu.open)for(const other of list.querySelectorAll('.dataset-actions[open]'))if(other!==menu)other.open=false;
   };
   menu.onkeydown=event=>{
    if(event.key==='Escape'){menu.open=false;toggle.focus()}
   };
   item.append(menu);
  }
  if(entry.tables?.length)item.append(info);
  list.append(item);
 }
 if(focusPath)Array.from(list.querySelectorAll('summary')).find(toggle=>toggle.dataset.path===focusPath)?.focus();
}
function updateAIDatasetStatus(){
 const status=$('aiFileStatus');
 if(!status)return;
 const entries=[...datasetFiles.values()];
 status.classList.toggle('ai-file-loading',entries.some(entry=>entry.pending));
 status.textContent=entries.map(entry=>entry.pending?entry.status:
  entry.tables?.length?entry.tables.map(table=>table.name).join(', '):entry.status
 ).join(' · ');

}
async function waitForDatasetImports(signal,progress){
 const pending=[...datasetFiles.values()].filter(entry=>entry.pending);
 if(!pending.length)return;
 const queue=datasetQueue;
 const before=state;
 progress('Waiting for dataset imports');
 let abort;
 try{
  signal?.throwIfAborted();
  if(signal){
   const cancelled=new Promise((_,reject)=>{
    abort=()=>reject(signal.reason);
    signal.addEventListener('abort',abort,{once:true});
   });
   await Promise.race([queue,cancelled]);
  }else await queue;
 }finally{
  if(abort)signal.removeEventListener('abort',abort);
 }
 signal?.throwIfAborted();
 if(state!==before||hasWorkingDataDraft())throw Error('The chart changed during import. Review your edits and try again.');
 if(pending.some(entry=>entry.importFailed))throw Error('A dataset could not be imported. Check the file status in Datasets and try again.');
}
function enqueueDatasets(selection,recoveryPaths=null,restoring=false){
 const files=Array.from(selection).filter(file=>/\.(csv|xlsx?)$/i.test(file.name)&&!file.name.startsWith('~$'));
 if(!files.length){
  const message='Choose a CSV or Excel file.';
  $('datasetStatus').textContent=message;
  if(location.hash==='#ai'&&$('aiFileStatus'))$('aiFileStatus').textContent=message;
  return;
 }
 for(const file of files){
  const path=recoveryPaths?.get(file)||file.webkitRelativePath||file.name;
  const previous=datasetFiles.get(path);
  if(previous?.pending)continue;
  const entry={pending:true,status:'Queued',tables:previous?.tables,fingerprint:previous?.fingerprint};
  datasetFiles.set(path,entry);
  datasetQueue=datasetQueue.then(async()=>{
   try{
    entry.status='Reading…';
    drawDatasetBin();
    const fingerprint=globalThis.crypto?.subtle&&file.size<=25*1024*1024
     ?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),
      byte=>byte.toString(16).padStart(2,'0')).join('')
     :null;
    const {tables,skipped}=await datasetRequest('load',{path,file});
    entry.tables=tables;
    entry.fingerprint=fingerprint;
    if(!restoring){recoveryFilesPending++;try{await StudioRecovery.saveFile(path,file)}catch{recoveryFileSaveFailed=true;notice('This upload could not be backed up in this browser. Keep the source file before refreshing')}finally{recoveryFilesPending--}}
    const count=tables.reduce((sum,table)=>sum+table.count,0),importNotes=tables.flatMap(table=>table.notices||[]);
    entry.status=tables.length+' '+(tables.length===1?'table':'tables')+' · '+count.toLocaleString()+' rows'+(skipped?.length?' · Skipped '+skipped.join('; '):'');
    $('datasetStatus').textContent=path+' loaded'+(importNotes.length?' · '+importNotes.join(' '):'');
   }catch(error){entry.importFailed=true;entry.status=error.message+(entry.tables?.length?' Previous import is still available.':'')}
   finally{entry.pending=false;drawDatasetBin();updateAIDatasetStatus()}
  });
 }
 drawDatasetBin();
 updateAIDatasetStatus();
}
for(const [trigger,input] of [['addDatasetFiles','datasetFiles']]){
 $(trigger).onclick=()=>$(input).click();
 $(input).onchange=event=>{
  const uploadDialog=$('aiUploadDialog');
  if(uploadDialog?.open&&event.target.files.length)uploadDialog.close();
  enqueueDatasets(event.target.files);
  event.target.value='';
 };
}
$('chatDatasets').onclick=()=>{
 setChatOpen(false);
 selectStudioSection('datasetPanel');
 $('addDatasetFiles').focus();
};
const datasetPromptHelp='Try “sum Sales by Region”, “compare sum Sales by Region”, or “compare sum Revenue by Region joining on Customer ID”.';
function unquoteColumn(value){return value.trim().replace(/^["“]|["”]$/g,'')}
function parseDatasetPrompt(prompt){
 const request=prompt.match(/^(?:chart |plot |show )?(compare\s+)?(sum|total|average|avg|count|min|max)\s*(.*?)\s+by\s+(.+?)\s*[.!]?$/i);
 if(!request)return null;
 const [,comparison,action,rawMeasure,remainder]=request;
 let tail=remainder,limit;
 const top=tail.match(/\s+top\s+(\d+)$/i);
 if(top){limit=Number(top[1]);tail=tail.slice(0,top.index);if(limit<1||limit>500)throw Error('Choose a top count from 1 to 500.')}
 const key=tail.match(/\s+join(?:ing)?\s+on\s+(.+)$/i);
 if(key)tail=tail.slice(0,key.index);
 tail=tail.replace(/\s+across (?:the |all )?(?:datasets|files|tables)$/i,'');
 const typeMatch=tail.match(/\s+as\s+(?:a |an )?(.+?)(?: chart)?$/i);
 const type=typeMatch?chartTypeFor(typeMatch[1]):'bar';
 if(typeMatch)tail=tail.slice(0,typeMatch.index);
 if(!chartTypes.includes(type))throw Error('Choose a supported chart type.');
 const operation={total:'sum',avg:'average'}[action.toLowerCase()]||action.toLowerCase();
 const measure=unquoteColumn(rawMeasure),group=unquoteColumn(tail),join=key?unquoteColumn(key[1]):null;
 if(!group||operation!=='count'&&!measure)throw Error(datasetPromptHelp);
 return {operation,measure,group,join,compare:Boolean(comparison),limit,type};
}
function datasetRevisionAppearance(project){
 const fields=[
  'color','background','chartFont','grid','gridHorizontal','gridVertical','points',
  'legend','legendPosition','showXAxis','showYAxis','dataLabels','dataLabelPosition',
  'dataLabelContent','dataLabelSize','dataLabelDensity','barWidth','axisLabelSize','chartHeight','textStyles','elementPositions',
  'motion','motionTrigger','motionSequence','motionDuration','motionKeyTime','motionKeyValue'
 ];
 return Object.fromEntries(fields.filter(field=>Object.hasOwn(project,field)).map(field=>[field,project[field]]));
}
async function chartFromDatasets(query,signal,saveRecipe=false,revise=false){
 if(![...datasetFiles.values()].some(entry=>entry.tables?.length)){
  throw Error('Add a CSV or Excel file from Chat’s Datasets button first.');
 }
 if(hasWorkingDataDraft())throw Error('Apply or discard pending data edits before replacing the chart.');
 const before=state;
 const result=await datasetRequest('query',{request:query});
 signal?.throwIfAborted();
 if(state!==before||hasWorkingDataDraft())throw Error('The chart changed while the request was running. Review your edits and try again.');
 const resolvedSources=result.sourceTables?.map(source=>datasetChartTables().find(table=>matchesDatasetSource(table,source)));
 const recipe=query.join&&resolvedSources?.length&&resolvedSources.every(Boolean)?{...query,tableSources:resolvedSources.map(datasetSourceReference)}:saveRecipe?query:null;
 const verb={sum:'Total',average:'Average',count:'Count',min:'Minimum',max:'Maximum'}[query.operation];
 const title=verb+(query.operation==='count'&&(typeof query.countRows==='boolean'?query.countRows:!query.measure||/^rows?$/i.test(query.measure))?'':' '+query.measure)+' by '+query.group;
 const subtitle=[query.join?'Joined on '+query.join:'',result.omitted?'Top '+result.rows.length+' of '+(result.rows.length+result.omitted)+' groups':''].filter(Boolean).join(' · ');
 update({...initial,...(revise?{...datasetRevisionAppearance(before),infographic:before.infographic}:{}),projectName:state.projectName,referenceImage:state.referenceImage,referenceName:state.referenceName,title,subtitle,decimals:query.decimals??(revise?before.decimals??2:2),type:query.type,headers:result.headers,rows:result.rows,queryAudit:{...result.audit,displayedGroups:result.rows.length,omittedGroups:result.omitted,...(recipe?{recipe}:{})},source:'Uploaded datasets',link:'',sourceNote:''});
 const sourceNames=result.sources.slice(0,3).join(', ');
 const sourceNote=sourceNames?' I used '+sourceNames+(result.sources.length>3?' and '+(result.sources.length-3)+' other source tables':'')+'.':'';
 const groupCount=result.rows.length;
 const coverage=analysisCoverage({...result.audit,displayedGroups:groupCount,omittedGroups:result.omitted});
 return 'I '+(revise?'updated':'created')+' “'+title+'”.'+sourceNote+
  ' The chart shows '+groupCount+' '+(groupCount===1?'group':'groups')+'. '+coverage;
}
let datasetChartAbort;
function datasetChartTables(){return [...datasetFiles].flatMap(([path,entry])=>(entry.tables||[]).map((table,index)=>({...table,path,index,fingerprint:entry.fingerprint,pending:entry.pending})))}
function matchesDatasetSource(table,source){
 return !table.pending&&table.path===source.path&&table.index===source.table&&
  (!source.fingerprint||source.fingerprint===table.fingerprint);
}
function resolveDatasetSource(tables,source){
 if(!source)return null;
 const exact=tables.find(table=>matchesDatasetSource(table,source));
 if(exact||!source.fingerprint)return exact||null;
 const copies=tables.filter(table=>!table.pending&&table.index===source.table&&table.fingerprint===source.fingerprint);
 return copies.length===1?copies[0]:null;
}
function datasetSourceReference(table){
 return {path:table.path,table:table.index,...(table.fingerprint?{fingerprint:table.fingerprint}:{})};
}
let originalDatasetChartSources=[],originalDatasetJoin=null;
function selectedDatasetChartTables(selected){
 const tables=datasetChartTables();
 if(selected==='all')return tables;
 if(selected==='original'){
  return originalDatasetChartSources.map(source=>
   tables.find(table=>matchesDatasetSource(table,source))
  ).filter(Boolean);
 }
 return tables.filter(table=>JSON.stringify([table.path,table.index])===selected);
}
function refreshDatasetChartFields(){
 const selected=$('datasetChartSource').value;
 const tables=selectedDatasetChartTables(selected);
 const join=selected==='original'?originalDatasetJoin:null;
 const factTables=join?tables.slice(0,-1):tables;
 const columns=factTables.length?factTables[0].columns.filter(name=>factTables.every(table=>table.columns.some(column=>column.toLowerCase()===name.toLowerCase()))):[];
 const groupColumns=join?tables.at(-1)?.columns||[]:columns;
 if(join&&$('datasetChartOperation').value==='count')$('datasetChartOperation').value='sum';
 for(const [id,withRows] of [['datasetChartGroup',false],['datasetChartMeasure',$('datasetChartOperation').value==='count']]){
  const select=$(id),previous=select.value;select.replaceChildren();
  if(withRows){const option=document.createElement('option');option.value='rows';option.textContent='Rows';select.append(option)}
  for(const name of id==='datasetChartGroup'?groupColumns:columns){const option=document.createElement('option');option.value=id==='datasetChartMeasure'?'column:'+name:name;option.textContent=name;select.append(option)}
  if([...select.options].some(option=>option.value===previous))select.value=previous;
  else if(id==='datasetChartMeasure'&&!withRows&&columns.length>1)select.value='column:'+columns[1];
 }
 const combine=$('datasetChartCombine');
 const countOption=$('datasetChartOperation').querySelector('option[value="count"]');
 if(countOption)countOption.disabled=Boolean(join);
 combine.disabled=Boolean(join);
 if(join)combine.value=tables.length>2?'compare':'pool';
 $('datasetChartCombineField').hidden=tables.length<2;
 $('datasetChartRules').textContent=$('datasetChartOperation').value==='count'?'Choosing Rows counts all rows with a nonblank group. A selected column counts its nonblank cells, including text. Analysis details records the contributing rows and exclusions':'Blank groups are excluded; numeric calculations exclude blank or nonnumeric values. Analysis details records the contributing rows and exclusions';
 $('datasetChartScope').textContent=tables.length?tables.length+' '+(tables.length===1?'table':'tables')+' · '+factTables.reduce((sum,table)=>sum+table.count,0).toLocaleString()+(join?' data rows · Joined on '+join:' source rows'+(tables.length>1?' · Only common columns are available':'')):'No available source tables';
 let importNotes=$('datasetChartImportNotes');if(!importNotes){importNotes=document.createElement('p');importNotes.id='datasetChartImportNotes';importNotes.className='dataset-import-note';$('datasetChartScope').after(importNotes)}
 importNotes.textContent=[...new Set(tables.flatMap(table=>table.notices||[]))].join(' ');
 let sourceDetails=$('datasetChartSourceDetails');
 if(!sourceDetails){
  sourceDetails=document.createElement('details');
  sourceDetails.id='datasetChartSourceDetails';
  const summary=document.createElement('summary');
  summary.textContent='Included source tables';
  sourceDetails.append(summary,document.createElement('ul'));
  $('datasetChartScope').after(sourceDetails);
 }
 sourceDetails.hidden=tables.length<2;
 const sourceItems=tables.map(table=>{
  const item=document.createElement('li');
  item.textContent=table.name+' · '+table.count.toLocaleString()+' rows';
  return item;
 });
 sourceDetails.querySelector('ul').replaceChildren(...sourceItems);
 $('createDatasetChart').disabled=!columns.length;$('datasetChartStatus').textContent=columns.length?'':'No shared column names. Choose a single source table.';
}
function openDatasetChart(path,recipe,tableIndex){
 $('datasetChartDialog').dataset.revising=String(Boolean(recipe));
 const select=$('datasetChartSource');select.replaceChildren();
 originalDatasetChartSources=recipe?.tableSources||[];
 originalDatasetJoin=recipe?.join||null;
 for(const table of datasetChartTables()){const option=document.createElement('option');option.value=JSON.stringify([table.path,table.index]);option.textContent=table.name+' ('+table.count.toLocaleString()+' rows)';select.append(option)}
 const all=document.createElement('option');all.value='all';all.textContent='All loaded tables';select.append(all);
 const first=datasetChartTables().find(table=>table.path===path&&(tableIndex===undefined||table.index===tableIndex));if(first)select.value=JSON.stringify([first.path,first.index]);
 if(recipe){
  const [source]=recipe.tableSources;
  if(recipe.tableSources.length>1){
   const original=document.createElement('option');
   original.value='original';
   original.textContent='Original sources ('+recipe.tableSources.length+' tables)';
   select.prepend(original);
   select.value=original.value;
  }else select.value=JSON.stringify([source.path,source.table]);
  $('datasetChartOperation').value=recipe.operation;
  $('datasetChartCombine').value=recipe.compare?'compare':'pool';
  const limit=$('datasetChartLimit');
  if(limit instanceof HTMLSelectElement&&recipe.limit&&![...limit.options].some(option=>Number(option.value)===recipe.limit)){
   limit.add(new Option('Top '+recipe.limit,String(recipe.limit)));
  }
  limit.value=recipe.limit?String(recipe.limit):limit instanceof HTMLSelectElement?'0':'';
  $('datasetChartType').value=state.type;
 }
 $('datasetChartStatus').textContent='';
 refreshDatasetChartFields();
 if(recipe){
  const group=$('datasetChartGroup'),measure=$('datasetChartMeasure');
  const selectMatching=(select,value)=>{
   select.value=[...select.options].find(option=>option.value.toLowerCase()===value.toLowerCase())?.value||'';
  };
  selectMatching(group,recipe.group);
  selectMatching(measure,recipe.countRows?'rows':'column:'+recipe.measure);
  if(!group.value||!measure.value){
   $('createDatasetChart').disabled=true;
   $('datasetChartStatus').textContent='The original columns are unavailable. Check the uploaded dataset.';
  }
 }
 $('datasetChartDialog').showModal();
}
function reopenDatasetCalculation(recipe,status){
 const report=message=>{if(status)status.textContent=message;else notice(message)};
 if(hasWorkingDataDraft()){report('Apply or discard pending data edits before revising the calculation.');return}
 const tables=datasetChartTables();
 const sources=recipe?.tableSources;
 const resolved=Array.isArray(sources)?sources.map(source=>resolveDatasetSource(tables,source)):[];
 if(!resolved.length||resolved.some(table=>!table)||new Set(resolved).size!==resolved.length){
  report('Restore each original dataset separately in this tab to revise this calculation.');
  return;
 }
 const tableSources=resolved.map(datasetSourceReference);
 openDatasetChart(tableSources[0].path,{...recipe,tableSources});
}
$('datasetChartSource').onchange=$('datasetChartOperation').onchange=refreshDatasetChartFields;
$('closeDatasetChart').onclick=()=>$('datasetChartDialog').close();
$('datasetChartDialog').addEventListener('close',()=>datasetChartAbort?.abort());
$('datasetChartForm').onsubmit=async event=>{
 event.preventDefault();datasetChartAbort?.abort();const controller=new AbortController();datasetChartAbort=controller;
 const selected=$('datasetChartSource').value,tables=selectedDatasetChartTables(selected);
 if(!tables.length||selected==='original'&&tables.length!==originalDatasetChartSources.length){
  $('datasetChartStatus').textContent='Restore the original source tables before creating the chart.';
  return;
 }
 const operation=$('datasetChartOperation').value;
 const query={operation,countRows:operation==='count'&&$('datasetChartMeasure').value==='rows',measure:operation==='count'&&$('datasetChartMeasure').value==='rows'?'rows':$('datasetChartMeasure').value.slice(7),group:$('datasetChartGroup').value,join:selected==='original'?originalDatasetJoin:null,compare:tables.length>(selected==='original'&&originalDatasetJoin?2:1)&&$('datasetChartCombine').value==='compare',limit:Number($('datasetChartLimit').value)||null,type:$('datasetChartType').value,tableSources:tables.map(datasetSourceReference)};
 $('createDatasetChart').disabled=true;$('datasetChartStatus').textContent='Creating chart…';
 try{const message=await chartFromDatasets(query,controller.signal,true,$('datasetChartDialog').dataset.revising==='true');chatMessage('assistant',message);
  $('datasetChartDialog').close();
  if(location.hash==='#ai'){
   aiHasResult=true;
   renderAIConversation();
   renderAIChart();
   $('aiStatus').textContent='';
   persistStudioRecovery();
  }else{location.hash='studio';notice('Chart created');}}
 catch(error){if(error.name!=='AbortError')$('datasetChartStatus').textContent=error.message}
 finally{$('createDatasetChart').disabled=false}
};
let studioChatPinned=true;
function studioChatNearEnd(log){
 return log.scrollHeight-log.scrollTop-log.clientHeight<36;
}
function scrollStudioChatToLatest(log){
 studioChatPinned=true;
 log.scrollTop=log.scrollHeight;
}
$('chatLog').append($('studioChatProgress'));
$('aiMessages').append($('aiProgress'));
const historyKey='chartform-chat-history';
const initialChat=recoveredStudio?.chatHistory||(legacyReload?stored(historyKey,[]):[]);
const chatHistory=Array.isArray(initialChat)?initialChat.filter(item=>item&&['assistant','user'].includes(item.role)&&typeof item.message==='string').slice(-150):[];
let olderAIConversation=compactAIConversation(recoveredStudio?.conversationSummary);
for(const item of chatHistory)chatMessage(item.role,item.message,false,item.research,item.checks);
function chatMessage(role,message,remember=true,research,checks){
 const line=document.createElement('p');
 line.dataset.role=role;
 line.textContent=message;
 if(research)line.append(chatResearchSummary(research));
 if(checks?.length)line.append(chatRequestSummary(checks));
 const log=$('chatLog');
 const follow=role==='user'||studioChatNearEnd(log);
 if(remember&&follow)line.classList.add('chat-message-enter');
 log.insertBefore(line,$('studioChatProgress'));
 if(remember){
  chatHistory.push({role,message,...(research?{research}:{}),...(checks?.length?{checks}:{} )});
  if(chatHistory.length>150){
   const oldest=chatHistory.shift();
   olderAIConversation=compactAIConversation(olderAIConversation,[oldest]);
   log.querySelector('[data-role]')?.remove();
  }
  try{localStorage.setItem(historyKey,JSON.stringify(chatHistory))}catch{}
  persistStudioRecovery();
 }
 if(follow)scrollStudioChatToLatest(log);
 else studioChatPinned=false;
}
function summarize(){
 const format=value=>chartNumber(value,state);
 return state.headers.slice(1).map((name,j)=>{
  const points=state.rows.filter(row=>row[j+1]!==null);
  if(!points.length)return name+' has no observations.';
  const first=points[0], last=points.at(-1);
  const peak=points.reduce((best,row)=>row[j+1]>best[j+1]?row:best);
  return name+': '+format(first[j+1])+' in '+first[0]+', '+format(last[j+1])+' in '+last[0]+'. Peak: '+format(peak[j+1])+' in '+peak[0]+'.';
 }).join('\n');
}
function requestedDecimalPlaces(prompt){
 const words=['zero','one','two','three','four','five','six','seven','eight'];
 const amount=prompt.match(/\b([0-8]|zero|one|two|three|four|five|six|seven|eight)\s+decimal(?:\s+places?|s)\b/i)?.[1];
 if(amount!==undefined)return /^\d$/.test(amount)?Number(amount):words.indexOf(amount.toLowerCase());
 if(/\b(?:zero|no) decimals?\b/i.test(prompt))return 0;
}
function parseMarkColorEdit(command,project){
 const match=command.match(/^(?:please +)?(?:(?:make|turn|change|set) (?:only )?(?:the )?(.+?) (?:bar|column|slice|point|dot|cell|candle|segment|marker) (?:to )?|colou?r (?:only )?(?:the )?(.+?) (?:bar|column|slice|point|dot|cell|candle|segment|marker) )(#[0-9a-f]{6}|red|blue|green|yellow|orange|purple|pink|black|white|teal)[.!]?$/i);
 if(!match||project.infographic)return null;
 const category=unquoteColumn(match[1]||match[2]).toLowerCase();
 const rows=project.rows.flatMap((row,index)=>String(row[0]).toLowerCase()===category?[index]:[]);
 if(rows.length!==1)return null;
 const rowIndex=rows[0],singleSeries=['pie','donut','treemap','funnel','waterfall','bubble','candlestick','ohlc','histogram'].includes(project.type);
 const series=project.rows[rowIndex].slice(1).flatMap((value,index)=>Number.isFinite(value)&&(!singleSeries||index===0)?[index]:[]);
 if(series.length!==1||(['pie','donut','treemap','funnel'].includes(project.type)&&project.rows[rowIndex][1]<=0))return null;
 if(project.type==='box'&&!chartBoxStatistics(project.rows.map(row=>row[series[0]+1]))?.outliers.some(item=>item.index===rowIndex))return null;
 const palette={red:'#ff0000',blue:'#0000ff',green:'#008000',yellow:'#ffff00',orange:'#ffa500',purple:'#800080',pink:'#ffc0cb',black:'#000000',white:'#ffffff',teal:'#008080'};
 const color=match[3].toLowerCase();
 return {changes:{},pointStyleEdit:{blockId:'',rowIndex,seriesIndex:series[0],color:palette[color]||color},
  message:'I changed the color of the '+project.rows[rowIndex][0]+' mark.'};
}
function anchoredOverlayCommand(command){
 const slide=command.match(/\s+(?:on|in)\s+(?:the\s+)?(?:slide\s*#?\s*(\d+)|(first|last|previous|next|current|active|this)\s+slide)[.!]?$/i);
 const body=(slide?command.slice(0,slide.index):command).trim().replace(/[.!?]$/,'');
 const circle=body.match(/^(?:please\s+)?circle\s+(.+)$/i);
 const shape=body.match(/^(?:please\s+)?(?:add|draw|put|place)\s+(?:an?\s+)?(?:(dotted|dashed|solid)\s+)?(rectangle|rectangular(?: box)?|box|circle|ellipse|oval|arrow)(?:\s+overlay)?\s+(?:around|over|on|at|pointing (?:to|at)|next to|beside)\s+(.+)$/i);
 const text=body.match(/^(?:please\s+)?(?:add|put|place)\s+(?:an?\s+)?(?:text overlay|label|annotation)\s+(?:saying\s+)?["“]([^"”]+)["”]\s+(?:over|near|next to|beside|at)\s+(.+)$/i);
 if(!shape&&!text&&!circle)return null;
 const requested=circle?'circle':shape?.[2].toLowerCase();
 const type=text?'text':requested==='arrow'?'arrow':/circle|ellipse|oval/.test(requested)?'ellipse':'rectangle';
 return {type,lineStyle:shape?.[1]?.toLowerCase()||'solid',text:text?.[1].slice(0,100)||'',
  target:(shape?.[3]||text?.[2]||circle[1]).trim(),slide:slide?.[1]?Number(slide[1])-1:slide?.[2]?.toLowerCase()};
}
function anchoredOverlayEdit(command,project){
 const {type,lineStyle,text,target}=command;
 const name=text=>unquoteColumn(text.trim()).replace(/^the\s+/i,'').toLowerCase();
 let wanted=name(target);
 const blocks=project.infographic?InfographicStudio.normalize(project.infographic)?.blocks||[]:[];
 const panelMatches=(block,label)=>{
  const short=label.replace(/\s+(?:panel|chart)$/,'');
  return [name(block.title),name(block.id)].some(value=>value===label||value===short)||short===block.chartType;
 };
 const scoped=wanted.match(/^(.+?)\s+(?:in|on)\s+(?:the\s+)?(.+)$/);
 const selected=scoped?blocks.filter(block=>panelMatches(block,scoped[2])):[];
 if(selected.length===1)wanted=scoped[1];
 if(!selected.length&&/\b(?:panel|chart)$/.test(wanted)){
  const named=blocks.filter(block=>panelMatches(block,wanted));
  if(named.length===1)return {type,lineStyle,text,color:'#a6afe0',blockId:named[0].id,rowIndex:null,seriesIndex:null};
 }
 const ranked=wanted.match(/^(?:.+?\s+with\s+(?:the\s+)?)?(most common|least common|highest|largest|lowest|smallest|minimum|maximum)(?:\s+(.+))?$/);
 const minimum=ranked&&/^(?:least common|lowest|smallest|minimum)$/.test(ranked[1]);
 const candidates=project.infographic?selected.length?selected:blocks.filter(block=>
  /\bbar$/.test(wanted)?block.kind==='chart'&&['bar','horizontal','stacked','normalized','combo'].includes(block.chartType):
  /\bslice$/.test(wanted)?block.kind==='chart'&&['pie','donut'].includes(block.chartType):
  /\bword$/.test(wanted)?block.kind==='wordcloud':['chart','wordcloud','flow','timeline'].includes(block.kind)):[null];
 if(candidates.length!==1)return null;
 const block=candidates[0];
 const panelColumns=block?.kind==='chart'?InfographicStudio.panelColumns(project,block):[];
 const chartType=block?.chartType||project.type;
 const columns=panelColumns.length?panelColumns:block&&['wordcloud','timeline'].includes(block.kind)?[block.series||1]:project.headers.slice(1).map((_,index)=>index+1);
 const visibleColumns=['pie','donut','treemap','funnel','waterfall','bubble','candlestick','ohlc','histogram'].includes(chartType)?columns.slice(0,1):columns;
 let matches=[],column=visibleColumns.length===1?visibleColumns[0]:null;
 if(ranked){
  const metric=ranked[2]?.replace(/\s+(?:bar|mark|point|slice|value|month|category|word)$/,'');
  if(column===null&&metric&&!/^(?:cloud|bar|mark|category|month|value|point|word|slice)$/.test(metric)){
   const exact=visibleColumns.filter(index=>name(project.headers[index])===metric);
   const selectedColumns=exact.length?exact:visibleColumns.filter(index=>(' '+name(project.headers[index])+' ').includes(' '+metric+' '));
   if(selectedColumns.length!==1)return null;
   column=selectedColumns[0];
  }
  if(column===null)return null;
  const positiveOnly=['pie','donut','treemap','funnel'].includes(chartType)||block?.kind==='wordcloud';
  const candidates=project.rows.flatMap((row,index)=>Number.isFinite(row[column])&&(!positiveOnly||row[column]>0)?[{index,value:row[column]}]:[]);
  const extreme=(minimum?Math.min:Math.max)(...candidates.map(entry=>entry.value));
  matches=candidates.filter(entry=>entry.value===extreme).map(entry=>entry.index);
 }else{
  const find=label=>project.rows.flatMap((row,index)=>name(row[0])===label?[index]:[]);
  matches=find(wanted);
  if(!matches.length)matches=find(wanted.replace(/\s+(?:bar|mark|word|point|slice|category|cloud)$/,''));
 }
 if(matches.length!==1)return null;
 const rowIndex=matches[0];
 return {type,lineStyle,text,color:'#a6afe0',blockId:block?.id||'',rowIndex,seriesIndex:column===null?null:column-1};
}
function parseChartEdit(command){
 const restyle=command.match(/^(?:please\s+)?(?:make|turn|change|set) (?:the |that )?(circle|ellipse|oval|box|rectangle|arrow|overlay) (?:to )?(dotted|dashed|solid|#[0-9a-f]{6}|red|blue|green|yellow|orange|purple|pink|black|white|teal)(?: in colou?r)?[.!?]?$/i);
 const removal=command.match(/^(?:please\s+)?(?:remove|delete) (?:the |that )?(circle|ellipse|oval|box|rectangle|arrow|overlay)[.!?]?$/i);
 if(restyle||removal){
  const type={circle:'oval',ellipse:'oval',box:'rectangle'}[(restyle||removal)[1].toLowerCase()]||(restyle||removal)[1].toLowerCase();
  const matching=(state.overlays||[]).filter(item=>type==='overlay'||canonicalOverlayType(item.type)===type);
  const selected=typeof selectedChartObjects==='undefined'?[]:matching.filter(item=>selectedChartObjects.has('overlay:'+state.overlays.indexOf(item)));
  const target=selected.length===1?selected[0]:matching.length===1?matching[0]:null;
  if(!target?.id)return null;
  const edit={operation:restyle?'update':'remove',overlayId:target.id,type:target.type};
  if(restyle){
   const value=restyle[2].toLowerCase();
   const colors={red:'#ff0000',blue:'#0000ff',green:'#008000',yellow:'#ffff00',orange:'#ffa500',purple:'#800080',pink:'#ffc0cb',black:'#000000',white:'#ffffff',teal:'#008080'};
   if(['dotted','dashed','solid'].includes(value))edit.lineStyle=value;
   else edit.color=colors[value]||value;
  }
  return {changes:{},anchorOverlay:edit,message:overlayEditReply([edit],state)};
 }
 const overlay=anchoredOverlayCommand(command);
 if(overlay){
  const edit=anchoredOverlayEdit(overlay,state);
  return edit?{changes:{},anchorOverlay:edit,message:overlayEditReply([edit],state)}:null;
 }
 const mark=parseMarkColorEdit(command,state);
 if(mark)return mark;
 const decimals=requestedDecimalPlaces(command);
 if(decimals!==undefined&&/^(?:please\s+)?(?:(?:round|display|show|use|format)(?:\s+(?:the\s+)?(?:numbers|values|labels|data labels|chart values))?(?:\s+(?:to|with|at))?\s+|(?:set|change)\s+(?:(?:the\s+)?(?:display\s+)?(?:precision|decimal places?)\s+)?(?:to\s+)?)?(?:(?:up to|exactly)\s+)?(?:[0-8]|zero|one|two|three|four|five|six|seven|eight|no)\s+decimal(?:\s+places?|s)[.!]?$/i.test(command)){
  return {changes:{decimals},message:decimals?'I set numbers to display up to '+decimals+' decimal '+(decimals===1?'place.':'places.'):'I set numbers to display without decimal places.'};
 }
 const labels=command.match(/^(show|hide|add|remove|enable|disable) (?:the )?(?:data|value) labels[.!]?$/i);
 if(labels){
  const enabled=/^(show|add|enable)$/i.test(labels[1]);
  return {changes:{dataLabels:enabled},message:enabled?'I added value labels to the chart.':'I hid the value labels.'};
 }
 const textOverlay=command.match(/^add (?:a )?(?:text overlay|text box|annotation)(?: saying|:)?\s+(.+)$/i);
 const shapeOverlay=command.match(/^add (?:an? )?(arrow|line|rectangle|ellipse|circle)(?: overlay)?[.!]?$/i);
 if(textOverlay||shapeOverlay){
  const shape=shapeOverlay?.[1].toLowerCase();
  const type=textOverlay?'text':canonicalOverlayType(shape==='circle'?'ellipse':shape);
  const item={type,color:'#a6afe0',x:56,y:30,width:18,height:type==='ellipse'?28:12};
  if(textOverlay){item.text=unquoteColumn(textOverlay[1]).slice(0,100);item.fontSize=18}
  return {changes:{},overlay:item,message:'I added an editable '+(textOverlay?'text overlay':shape)+'. You can move it in Studio.'};
 }
 const named=command.match(/^(?:set|change|rename) (?:the )?(title|subtitle|x-axis title|y-axis title)(?: to|:)?\s+(.+)$/i);
 if(named){
  const field=named[1].toLowerCase();
  const key=field==='x-axis title'?'xTitle':field==='y-axis title'?'yTitle':field;
  return {changes:{[key]:named[2].replace(/^["“]|["”]$/g,'')},message:'Updated the '+field+'.'};
 }
 const flag=command.match(/^(show|hide|enable|disable) (?:the )?(grid(?:lines)?|legend|(?:data )?point(?: markers|s)?)[.!]?$/i);
 if(flag){
  const key=flag[2].toLowerCase().startsWith('grid')?'grid':flag[2].toLowerCase().endsWith('legend')?'legend':'points';
  const enabled=/show|enable/i.test(flag[1]);
  const control={grid:'gridlines',legend:'the legend',points:'point markers'}[key];
  return {changes:{[key]:enabled},message:(enabled?'Showed ':'Hid ')+control+'.'};
 }
 const type=command.match(new RegExp('^(?:make|turn|change|switch|convert) (?:this|it|the chart)(?: (?:to|into))? (?:a |an )?('+chartTypeNames+')(?: chart)?[.!]?$','i'));
 if(type)return {changes:{type:chartTypeFor(type[1])},message:'I switched the chart to '+type[1].toLowerCase()+' so you can review the same values in a different layout.'};
 const color=command.match(/^(?:set|change) (?:the )?(?:primary )?colou?r(?: to|:)?\s+(#[0-9a-f]{6})$/i);
 if(color)return {changes:{color:color[1]},message:'Updated the primary color.'};
 return null;
}
function splitChartEdits(prompt){
 const commands=[];
 let start=0,quote='';
 for(let i=0;i<prompt.length;i++){
  const char=prompt[i];
  if(quote&&char===quote)quote='';
  else if(!quote&&(char==='"'||char==='“'))quote=char==='“'?'”':'"';
  else if(!quote&&(char===';'||char==='\n')){
   commands.push(prompt.slice(start,i).trim());
   start=i+1;
  }
 }
 commands.push(prompt.slice(start).trim());
 return commands.filter(Boolean);
}
function publicResearchClarification(prompt){
 const request=prompt.trim().replace(/\s+/g,' ').replace(/[.!?]+$/,'');
 const generic=/^(?:please )?(?:find|look up|search for|get|use) (?:(?:some|the) )?(?:(?:public|online|official) )?data(?: (?:online|on the web|from the (?:internet|web)))?(?: (?:and|to) (?:make|create|build|draw) (?:me )?(?:a|the) (?:chart|graph))$/i;
 if(!generic.test(request))return '';
 return 'What should the chart measure? Tell me the metric, place or group, and period you want. For example: chart India’s annual population from 2010 to 2020 using World Bank data.';
}
function preferredAIFormat(){
 return ($('aiOutputMode')?.value||'chart').replace(/^new-/,'');
}
function requestsNewAISlide(prompt){
 return /\b(?:new|another|separate) slide\b/i.test(prompt)
  && /\b(?:add|build|create|make|put|generate|plot|draw|design|recreate|compose|visuali[sz]e|use|show)\b/i.test(prompt)
  && !/^(?:how|what|why|when|where|who|which|should|do|does|is|are)\b/i.test(prompt.trim())
  && !/\b(?:do not|don't|without|instead of|rather than) (?:\w+ ){0,4}(?:new|another|separate) slide\b/i.test(prompt);
}
let pendingNewAISlide=null;
function aiSlideDestination(prompt,useComposer=false){
 if(anchoredOverlayCommand(prompt)){pendingNewAISlide=null;return false;}
 if(/\b(?:on|in|to|edit|update|change) (?:the )?(?:current|active|this) slide\b/i.test(prompt)){pendingNewAISlide=null;return false;}
 return requestsNewAISlide(prompt)||(useComposer&&$('aiOutputMode')?.value?.startsWith('new-'))||pendingNewAISlide===state;
}
function requireNewAISlide(){
 requireAppliedChartDrafts();
 if(editingInfoChart)throw Error('Return to the infographic before creating a new slide.');
 if(slideDeck.length>=maxProjectSlides)throw Error('This project already has '+maxProjectSlides+' slides.');
}
function aiAppearanceContext(project){
 const keys=['barWidth','axisLabelSize','chartHeight','color','background','grid','legend','motion','motionDuration','motionTrigger','motionSequence','categoryOrder','transparentBackground','gridHorizontal','gridVertical','gridColor','points','showXAxis','showYAxis','xTitle','yTitle','comboSecondaryAxis','secondaryTitle','secondaryMin','secondaryMax','valueMin','valueMax','xMin','xMax','dataLabels','dataLabelPosition','dataLabelContent','dataLabelSize','dataLabelDensity','chartFont','legendPosition','seriesColors','pointColors','categoryColorSlots','legendNames','legendPositions','legendStyles','hiddenLegends','elementPositions','textStyles'];
 const safe=(value,depth=0)=>{
  if(typeof value==='string')return value.slice(0,500);
  if(typeof value==='boolean'||Number.isFinite(value))return value;
  if(depth>=3||!value||typeof value!=='object')return undefined;
  if(Array.isArray(value))return value.slice(0,256).map(item=>safe(item,depth+1)).filter(item=>item!==undefined);
  return Object.fromEntries(Object.entries(value).slice(0,256).flatMap(([key,item])=>{
   const clean=safe(item,depth+1);return clean===undefined||['__proto__','constructor','prototype'].includes(key)?[]:[[key.slice(0,120),clean]];
  }));
 };
 const context=Object.fromEntries(keys.filter(key=>project[key]!==undefined).map(key=>[key,safe(project[key])]));
 context.textStyles={...context.textStyles,title:{fontSize:30,...context.textStyles?.title},subtitle:{fontSize:13,...context.textStyles?.subtitle}};
 if(['bar','horizontal'].includes(project.type)&&typeof barSlotWidth==='function'&&typeof chartCanvasHeight==='function'){
  context.barWidth=barSlotWidth(project)??(project.type==='bar'?.74:.72);
  context.chartHeight=chartCanvasHeight(project);
 }
 if(typeof chartTickSize==='function')context.axisLabelSize=chartTickSize(project);
 const overlayFields=['id','type','text','color','x','y','width','height','angle','lineStyle','strokeWidth','fontSize','font','highlight','outline','opacity','anchorCategory','anchorSeries','anchorBlockId'];
 context.overlays=(project.overlays||[]).slice(0,50).map((overlay,index)=>({index,...Object.fromEntries(overlayFields.filter(key=>overlay[key]!==undefined).map(key=>[key,safe(overlay[key])]))}));
 return context;
}
function aiContextChart(project){
 const {title,subtitle,type,headers,rows,color,background,grid,legend,motion,motionTrigger,motionSequence,motionDuration,decimals,source,histogramMin,histogramMax,histogramBinCount,infographic}=project;
 const blocks=infographic?.blocks?.slice(0,InfographicStudio.maxBlocks).map(block=>{
  const {id,kind,title,body,chartType,series,secondarySeries,chartSeries,stat,operation,formula,completeRows,metricFormat,x,y,width,height,fontSize,fontWeight,italic,underline,textAlign,animateChart,color,fill,transparentBackground,crop}=block;
  return {id,kind,title,body:kind==='image'&&body!=='reference'?'':body,chartType,series,secondarySeries,chartSeries,stat,operation,formula,completeRows,metricFormat,x,y,width,height,fontSize,fontWeight,italic,underline,textAlign,animateChart,color,fill,transparentBackground,
   ...(kind==='image'&&body==='reference'?{crop}:{}),
   ...(kind==='shape'?{shapeType:block.shapeType,stroke:block.stroke,strokeWidth:block.strokeWidth,cornerRadius:block.cornerRadius}:{}),
   ...(kind==='chart'?{chartOptions:aiAppearanceContext({...project,...block.chartOptions,...(typeof chartPanelData==='function'?chartPanelData(project,block,InfographicStudio.panelColumns(project,block)):{}),type:block.chartType,infographic:null,_panelWidth:block.width})}:{}),
  };
 });
 return {...aiAppearanceContext(project),title:title?.slice(0,150),subtitle:subtitle?.slice(0,250),type,headers:headers.map(header=>header.slice(0,120)),rows,color,background,grid,legend,motion,motionTrigger,motionSequence,motionDuration,decimals,histogramMin,histogramMax,histogramBinCount,source:source?.slice(0,200),
  ...(project===state?{selection:{objects:typeof selectedChartObjects==='undefined'?[]:[...selectedChartObjects].slice(0,50),blockIds:typeof selectedInfoBlocks==='undefined'?[]:[...selectedInfoBlocks].slice(0,InfographicStudio.maxBlocks)}}:{}),
  infographic:blocks?{format:infographic.format,blocks}:null};
}
function hasAIChart(){
 return aiHasResult||slideDeck.length>1||Object.entries(state).some(([key,value])=>key!=='projectName'&&!sameTableEntries(value,initial[key]));
}
function isBlankAIConversation(){
 return typeof location!=='undefined'&&location.hash==='#ai'&&!hasAIChart();
}
async function aiUploadedDatasetContext(prompt,signal,progress){
 const retry=/^(?:please[ ,]+)?(?:retry|try(?: it| that)? again|run(?: it| that)? again)(?: now| please)?[.!?]*$/i.test(prompt.trim());
 const previous=retry?chatHistory.filter(entry=>entry.role==='user'&&entry.message!==prompt).at(-1)?.message:'';
 const request=previous||prompt;
 const lower=request.toLowerCase();
 const named=tables=>tables.filter(table=>table.name?.length>3&&lower.includes(table.name.toLowerCase()));
 const referencesUploads=/\b(?:uploaded|datasets?|csvs?|excel|files?|spreadsheets?|workbooks?)\b/i.test(request)
  ||named(datasetChartTables()).length;
 if(!referencesUploads)return [];
 await waitForDatasetImports(signal,progress);
 signal?.throwIfAborted();
 const available=datasetChartTables(),explicit=named(available);
 const tables=explicit.length&&!/\b(?:all|both)\b/i.test(request)?explicit:available;
 if(!tables.length)return [];
 if(tables.length>6)throw Error('This request can reference up to six uploaded tables. Name the tables you need, or remove unused files or sheets.');
 progress('Reading uploaded datasets');
 const context=await datasetRequest('aiContext',{request:{tables:tables.map(table=>({path:table.path,table:table.index})),maxBytes:90000}});
 signal?.throwIfAborted();
 return context;
}
function compactAIConversation(previous,older=[]){
 const encoder=new TextEncoder(),size=entry=>encoder.encode(JSON.stringify(entry)).length+1;
 const excerpts=(Array.isArray(previous)?previous:[]).concat(older)
  .filter(entry=>entry&&['user','assistant'].includes(entry.role)&&typeof entry.message==='string'&&entry.message.trim())
  .filter(({message})=>!/^(?:hi|hello|hey|thanks|thank you|retry|try again)[.!?]*$/i.test(message.trim()))
  .map(({role,message})=>{
   const marker=' [excerpt] ';
   let limit=role==='user'?2000:500;
   const extract=()=>message.length<=limit?message:message.slice(0,limit*.75)+marker+message.slice(-(limit-Math.floor(limit*.75)-marker.length));
   let entry={role,message:extract()};
   while(size(entry)>4000){limit=Math.floor(limit/2);entry={role,message:extract()};}
   return entry;
  });
 const anchor=excerpts.find(entry=>entry.role==='user');
 const budget={user:9999-(anchor?size(anchor):0),assistant:2000};
 const selected=excerpts.reverse().filter((entry,index,newest)=>{
  if(entry===anchor)return true;
  const next=newest[index-1];
  if(next?.role===entry.role&&next.message===entry.message)return false;
  const cost=size(entry);
  if(cost>budget[entry.role])return false;
  budget[entry.role]-=cost;
  return true;
 });
 return selected.reverse();
}
function aiRequestPayload(prompt,newSlide,datasets=[]){
 const outputMode=preferredAIFormat();
 const history=chatHistory.slice(0,chatHistory.at(-1)?.role==='user'&&chatHistory.at(-1)?.message===prompt?-1:chatHistory.length);
 let recentStart=Math.max(0,history.length-24),budget=18000;
 const conversation=[];
 for(let i=history.length-1;i>=recentStart;i--){
  const {role,message}=history[i],excerpt=message.slice(0,role==='user'?2000:1500);
  if(excerpt.length>budget){recentStart=i+1;break;}
  conversation.unshift({role,message:excerpt});budget-=excerpt.length;
 }
 const conversationSummary=compactAIConversation(olderAIConversation,history.slice(0,recentStart));
 const context={conversation,...(conversationSummary.length?{conversationSummary}:{})};
 if(isBlankAIConversation())return {prompt,outputMode,destination:'new',chart:null,...context,slides:[],...(datasets.length?{datasets}:{})};
 const chart=aiContextChart(state);
 const projects=slideDeck.map((slide,index)=>index===activeSlide?aiContextChart(currentSlideProject()):aiContextChart(slide.project));
 const slides=projects.map(({rows,infographic,headers,title,subtitle,source,type,color,background},index)=>{
  const active=index===activeSlide;
  const usesActiveChartRows=active&&!editingInfoChart;
  return {id:'slide-'+(index+1),number:index+1,active,title,subtitle,type,source,color,background,headers,rowCount:rows.length,
   ...(usesActiveChartRows?{usesActiveChartRows}:{rows:[]}),
   infographic:infographic?{format:infographic.format,blockCount:infographic.blocks.length,blocks:[]}:null};
 });
 const chartRows=chart.rows;
 chart.rows=[];chart.rowCount=chartRows.length;
 const chartBlocks=chart.infographic?.blocks||[];
 if(chart.infographic){chart.infographic.blockCount=chartBlocks.length;chart.infographic.blocks=[];}
 const payload={prompt,outputMode,destination:newSlide?'new':'current',chart,...context,slides,...(datasets.length?{datasets}:{})};
 const encoder=new TextEncoder(),size=value=>encoder.encode(JSON.stringify(value)).length;
 let available=155000-size(payload);
 if(available<0)throw Error('This project has too much slide metadata for AI. Shorten long slide titles or column labels.');

 const referenceRequest=pendingNewAISlide===state?[...conversation.filter(entry=>entry.role==='user').slice(-2).map(entry=>entry.message),prompt].join(' '):prompt;
 const lowerPrompt=referenceRequest.toLowerCase();
 const explicitNumbers=[...referenceRequest.matchAll(/\bslides?\s*#?(\d+)\b/gi)].map(match=>Number(match[1]));
 const referenced=slide=>explicitNumbers.includes(slide.number)
  || (slide.title?.length>2&&lowerPrompt.includes(slide.title.toLowerCase()))
  || (slide.number===1&&/\bfirst slide\b/i.test(prompt))
  || (slide.number===slides.length&&/\b(?:last|final) slide\b/i.test(prompt))
  || (slide.number===activeSlide&&/\bprevious slide\b/i.test(prompt));
 const ranked=slides.toSorted((a,b)=>Number(referenced(b))-Number(referenced(a))||Number(b.active)-Number(a.active));
 function fill(target,items,reserve=0){
  for(const item of items.slice(target.length)){
   const bytes=size(item)+1;
   if(bytes>available-reserve)break;
   target.push(item);available-=bytes;
  }
 }
 // Reserve most of the request budget for data rows.
 const reserve=available-Math.floor(available/3);
 if(chartBlocks.length)fill(chart.infographic.blocks,chartBlocks,reserve);
 for(const slide of ranked){
  const blocks=projects[slide.number-1].infographic?.blocks;
  if(blocks?.length)fill(slide.infographic.blocks,blocks,reserve);
 }
 const tables=ranked.map(slide=>({
  rows:slide.usesActiveChartRows?chart.rows:slide.rows,
  data:slide.usesActiveChartRows?chartRows:projects[slide.number-1].rows,
  priority:referenced(slide)?2:slide.active?1:0,
 }));
 if(editingInfoChart)tables.push({rows:chart.rows,data:chartRows,priority:1});
 // Offer a preview of each table, then allocate the remaining budget to requested slides.
 for(const table of tables)fill(table.rows,table.data.slice(0,8));
 for(const table of tables.toSorted((a,b)=>b.priority-a.priority))fill(table.rows,table.data);
 return payload;
}
function applyAIAppearanceEdits(base,edits){
 if(!Array.isArray(edits)||!edits.length||edits.length>80)throw Error('The requested formatting changes could not be applied.');
 const fields=new Set('barWidth axisLabelSize chartHeight title subtitle xTitle yTitle comboSecondaryAxis secondaryTitle secondaryMin secondaryMax body color background gridColor fill grid gridHorizontal gridVertical points legend showXAxis showYAxis dataLabels transparentBackground italic underline animateChart type chartFont legendPosition dataLabelPosition dataLabelContent dataLabelSize dataLabelDensity textAlign motion motionTrigger motionSequence motionDuration valueMin valueMax xMin xMax decimals fontSize titleFontSize subtitleFontSize x y width height fontWeight'.split(' '));
 const directBlock=new Set('title body fontSize fontWeight italic underline textAlign fill x y width height transparentBackground animateChart'.split(' '));
 const chartOnly=new Set('barWidth axisLabelSize chartHeight type grid gridHorizontal gridVertical gridColor points legend showXAxis showYAxis xTitle yTitle comboSecondaryAxis secondaryTitle secondaryMin secondaryMax valueMin valueMax xMin xMax dataLabels dataLabelPosition dataLabelContent dataLabelSize dataLabelDensity chartFont legendPosition motion motionDuration motionTrigger motionSequence decimals background'.split(' '));
 const changes={},blocks=base.infographic?.blocks?.map(block=>({...block,chartOptions:{...block.chartOptions}}));
 const seen=new Set();
 for(const edit of edits){
  if(!edit||typeof edit.blockId!=='string'||!fields.has(edit.field)||!['string','number','boolean'].includes(typeof edit.value)||typeof edit.value==='number'&&!Number.isFinite(edit.value))throw Error('The AI returned an unsupported formatting change.');
  const {blockId,field,value}=edit,key=blockId+'\0'+field;
  if(seen.has(key))throw Error('The AI returned conflicting formatting changes.');
  seen.add(key);
  if(!blockId){
   if(['body','fill','fontSize','fontWeight','italic','underline','textAlign','x','y','width','height','animateChart'].includes(field))throw Error('Choose the infographic element to format.');
   if(field==='titleFontSize'||field==='subtitleFontSize'){
    const target=field==='titleFontSize'?'title':'subtitle';
    changes.textStyles={...(changes.textStyles||base.textStyles),[target]:{...(changes.textStyles||base.textStyles)?.[target],fontSize:value}};
   }else changes[field]=value;
  }else{
   const block=blocks?.find(item=>item.id===blockId);
   if(!block)throw Error('The selected infographic element is no longer available.');
   if(field==='color'){
    if(block.kind==='chart')block.chartOptions.color=value;else block.color=value;
   }else if(field==='type'){
    if(block.kind!=='chart')throw Error('This infographic element is not a chart.');
    block.chartType=value;
   }else if(field==='background'){
    if(block.kind==='chart')block.chartOptions.background=value;else block.fill=value;
   }else if(directBlock.has(field))block[field]=value;
   else if(chartOnly.has(field)&&block.kind==='chart'){
    block.chartOptions[field]=value;
    if(field==='chartHeight')block.chartOptions.compactPanel=true;
   }else throw Error('This formatting option does not apply to the selected element.');
   if(field==='legendPosition')block.chartOptions.legendPositions=Object.fromEntries(Object.entries(block.chartOptions.legendPositions||{}).map(([id,{x,y,...size}])=>[id,size]));
  }
 }
 if(Object.hasOwn(changes,'legendPosition'))changes.legendPositions=Object.fromEntries(Object.entries(base.legendPositions||{}).map(([id,{x,y,...size}])=>[id,size]));
 const validRange=project=>{
  for(const [min,max] of [['valueMin','valueMax'],['xMin','xMax'],['secondaryMin','secondaryMax']])if(project[min]!==''&&project[min]!==undefined&&project[max]!==''&&project[max]!==undefined&&Number(project[min])>=Number(project[max]))throw Error('The axis maximum must be greater than its minimum.');
 };
 validRange({...base,...changes});
 if(blocks){
  const pageHeight={portrait:1060,square:820,landscape:480}[base.infographic.format]||1060;
  for(const block of blocks){
   validRange(block.chartOptions);
   const line=block.kind==='shape'&&block.shapeType==='line';
   if(block.x<16||block.y<16||block.width<(line?1:40)||block.height<(line?1:20)||block.x+block.width>804||block.y+block.height>pageHeight-24)throw Error('The requested formatting would place an element outside the slide.');
  }
  if(edits.some(edit=>edit.blockId))changes.infographic={...base.infographic,blocks};
 }
 return changes;
}
function aiPlannedAppearance(project,blockId,field){
 const block=blockId?project.infographic?.blocks.find(item=>item.id===blockId):null;
 if(blockId&&!block)return undefined;
 if(block){
  if(field==='type')return block.chartType;
  if(field==='background')return block.kind==='chart'?block.chartOptions?.background??block.fill:block.fill;
  if(field==='color'&&block.kind==='chart')return block.chartOptions?.color??project.color;
  if(['title','body','fontSize','fontWeight','italic','underline','textAlign','fill','x','y','width','height','transparentBackground','animateChart'].includes(field))return block[field];
  const mini={...project,...block.chartOptions,...(typeof chartPanelData==='function'?chartPanelData(project,block,InfographicStudio.panelColumns(project,block)):{}),type:block.chartType,infographic:null,_panelWidth:block.width};
  return aiPlannedAppearance(mini,'',field);
 }
 if(field==='type')return project.type;
 if(field==='titleFontSize'||field==='subtitleFontSize')return project.textStyles?.[field==='titleFontSize'?'title':'subtitle']?.fontSize??(field==='titleFontSize'?30:13);
 if(field==='chartHeight'&&typeof chartCanvasHeight==='function')return chartCanvasHeight(project);
 if(field==='axisLabelSize'&&typeof chartTickSize==='function')return chartTickSize(project);
 if(field==='barWidth'&&typeof barSlotWidth==='function')return barSlotWidth(project)??(project.type==='bar'?.74:.72);
 return project[field];
}
function verifyAIRequestOutput(project,result,previous){
 if(result?.chart&&result.currentDataUse==='none'&&(!sameTableEntries(project.rows,result.chart.rows)||!sameTableEntries(project.headers,result.chart.headers)))throw Error('The final chart data does not match the generated table. No changes were applied.');
 for(const step of result?.requestPlan||[]){
  const {check,blockId='',field,expected}=step;
  let valid=true;
  if(['equals','increase','decrease'].includes(check)){
   const actual=aiPlannedAppearance(project,blockId,field);
   if(check==='equals')valid=actual===expected||typeof actual!=='boolean'&&typeof expected!=='boolean'&&actual!==undefined&&String(actual)===String(expected);
   else{
    const before=Number(aiPlannedAppearance(previous,blockId,field)),after=Number(actual);
    valid=Number.isFinite(before)&&Number.isFinite(after)&&(check==='increase'?after>before:after<before);
   }
  }else if(check==='preserveData')valid=sameTableEntries(project.rows,previous.rows)&&sameTableEntries(project.headers,previous.headers);
  else if(check==='visual')valid=Boolean(project.infographic)===(expected==='infographic');
  else if(check==='blockKind')valid=project.infographic?.blocks.some(block=>block.kind===expected);
  if(!valid)throw Error('The final chart did not pass this check: '+step.description+'. No changes were applied.');
 }
}
function applyAIChartChanges(changes,newSlide,verification){
 if(verification){
  const base=newSlide?initial:state,candidate={...base,...changes};
  if(candidate.infographic)candidate.infographic=InfographicStudio.normalize(candidate.infographic);
  verifyAIRequestOutput(candidate,verification,base);
 }
 if(!newSlide){update(changes);return;}
 requireNewAISlide();
 addProjectSlides([{...structuredClone(initial),...changes,projectName:state.projectName}]);
}
async function assistant(prompt,signal,progress=()=>{},newSlide=aiSlideDestination(prompt)){
 signal?.throwIfAborted();
 const blankAI=isBlankAIConversation();
 const needsChart='Create or open a chart first, then send the edit again.';
 const overlay=anchoredOverlayCommand(prompt);
 if(blankAI&&overlay)return needsChart;
 if(overlay?.slide!==undefined){
  const index=Number.isInteger(overlay.slide)?overlay.slide:{
   first:0,last:slideDeck.length-1,previous:activeSlide-1,next:activeSlide+1,current:activeSlide,active:activeSlide,this:activeSlide
  }[overlay.slide];
  const slide=slideDeck[index];
  if(!slide)throw Error('That slide is not in this project.');
  if(index!==activeSlide)return 'Switch to slide '+(index+1)+' and send the overlay request again.';
  return chartAssistant(prompt,signal,progress);
 }
 if(newSlide)requireNewAISlide();
 if(newSlide||/\b(?:other|previous|first|last|earlier) slides?\b|\bslides?\s*#?\d+\b/i.test(prompt)){
  return chartAssistant(prompt,signal,progress,null,{newSlide,deckRequest:true});
 }
 const templateName=prompt.trim().match(/^start from template(?:\s+([^\r\n]+))?$/i);
 if(templateName)return startGalleryTemplate(templateName[1]);
  const currentBudget=/^(?:please )?(?:build|create|make) (?:an? )?budget variance (?:review|infographic|slide) (?:from|using) (?:my|this|the current) (?:spreadsheet|data|table)[.!]?$/i.test(prompt.trim());
 if(currentBudget&&!editingInfoChart){
  if(blankAI)return needsChart;
  requireAppliedChartDrafts();
  if(state.headers.length<3)return 'Add actuals and budget as the first two numeric columns, after the category column.';
  composeInfographic('budget');
  update({motion:'build',motionTrigger:'click'});
  return 'I built the budget variance review. The variance subtracts budget from actuals for matched categories with both values.';
 }
 const currentPipeline=/\b(?:current|this|my|existing) (?:spreadsheet|data(?:set)?|table|chart)\b/i.test(prompt)
  && /\b(?:pipeline|funnel|conversion)\b/i.test(prompt)
  && /\b(?:review|infographic|one[- ]pager|slide)\b/i.test(prompt)
  && /\b(?:build|create|make|compose|turn|convert)\b/i.test(prompt);
 if(currentPipeline&&!editingInfoChart&&!/\b(?:online|web|internet|search|forecast|filter|exclude|only|instead|group by)\b/i.test(prompt)){
  if(blankAI)return needsChart;
  requireAppliedChartDrafts();
  if(state.headers.length<3)return 'Which stages should I compare? Add a starting count and at least one later stage as separate columns in the spreadsheet.';
  if(state.rows.some(row=>row.slice(1).some(value=>Number.isFinite(value)&&value<0)))return 'The stage counts include a negative value. Correct it in the spreadsheet before calculating conversion rates.';
  const requestedBase=prompt.match(/\b(?:with|using)\s+(.+?)\s+as\s+(?:the\s+)?(?:starting stage|base|denominator)\b/i);
  let baseColumn=1;
  if(requestedBase){
   const label=requestedBase[1].trim().replace(/^["“']|["”']$/g,'').toLowerCase();
   const matches=state.headers.map((header,index)=>index&&header.toLowerCase()===label?index:0).filter(Boolean);
   if(matches.length!==1)return 'Choose a unique starting column from the spreadsheet: '+state.headers.slice(1).join(', ')+'.';
   baseColumn=matches[0];
  }
  composeInfographic('conversion',false,baseColumn);
  if(/\b(?:animate|animated|animation|click[- ]through|click[- ]to[- ]advance)\b/i.test(prompt))update({motion:'build',motionTrigger:'click'});
  return 'I used '+state.headers[baseColumn]+' as the starting stage and plotted the stage counts by '+state.headers[0]+'. The rates divide pooled stage counts by pooled starting counts for cohorts with both values.';
 }
 const wants=/\b(?:infographic|one[- ]pager|earnings flow|data poster)\b/i.test(prompt)||(preferredAIFormat()==='infographic'&&!/\b(?:single|one) chart\b/i.test(prompt));
 const layout=/earnings|flow|income statement/i.test(prompt)?'flow':/comparison|compare/i.test(prompt)?'comparison':/mix|breakdown|share of/i.test(prompt)?'mix':/timeline|milestone/i.test(prompt)?'timeline':/poster/i.test(prompt)?'poster':'report';
 if(/^(?:make|turn|convert|change|compose|create) (?:this|it|the chart|the data)(?: (?:to|into|as))? (?:an? )?(?:interactive )?(?:infographic|one[- ]pager)(?:[.!])?$/i.test(prompt.trim())){if(blankAI)return needsChart;if(editingInfoChart)return 'Return to the infographic first to change the whole page. This view edits the selected chart panel.';requireAppliedChartDrafts();composeInfographic(layout);return 'I composed an editable infographic from the current data. The figures and charts are linked to the table; click a data mark to highlight it across the page.';}
 return chartAssistant(prompt,signal,progress,wants&&!editingInfoChart?layout:null);
}
function presentLocalChart(reply,layout){
 if(!layout||state.infographic)return reply;
 update({infographic:InfographicStudio.resultLayout(layout,state)});
 return reply+' I arranged the data into an editable infographic.';
}
function explainCreatedChart(project,provided){
 const messages=[provided?'I plotted the values you supplied.':'I created the chart using '+project.source+'.'];
 const trend=['line','step','area'].includes(project.type);
 const comparison=['bar','horizontal','lollipop'].includes(project.type);
 if(trend||comparison){
  const values=project.rows.filter(row=>typeof row[1]==='number'&&Number.isFinite(row[1]));
  const format=value=>chartNumber(value,project);
  const measure=project.headers.length>2?'For '+project.headers[1]+', ':'';
  if(values.length>1&&trend){
   const first=values[0],last=values.at(-1);
   messages.push(measure+(last[1]>first[1]?'The series rises':last[1]<first[1]?'The series falls':'The series starts and ends at the same value')+' from '+format(first[1])+' ('+first[0]+') to '+format(last[1])+' ('+last[0]+').');
   if(values.slice(1).some((row,i)=>(row[1]-values[i][1])*(last[1]-first[1])<0))messages.push('There are reversals within that overall change.');
  }else if(values.length&&comparison){
   const peak=values.reduce((best,row)=>row[1]>best[1]?row:best);
   messages.push(measure+'The largest plotted value is '+format(peak[1])+' ('+peak[0]+').');
  }
  if(values.length<project.rows.length)messages.push('Missing values remain gaps rather than being treated as zero.');
 }
 return messages.join(' ');
}
function requireAppliedChartDrafts(){
 if(hasFormulaDrafts())throw Error('Apply or discard pending formula edits before sending a chart request.');
 if(hasWorkingDataDraft())throw Error('Apply or discard pending spreadsheet edits before sending a chart request.');
}
async function chartAssistant(prompt,signal,progress=()=>{},layout=null,{newSlide=false,deckRequest=false}={}){
 signal?.throwIfAborted();
 const decimals=requestedDecimalPlaces(prompt);
 if(!deckRequest){
  const blankAI=isBlankAIConversation();
  if(/^(?:summari[sz]e|describe|explain) (?:this|the|my) chart[.!]?$/i.test(prompt))return blankAI?'Create or open a chart first, then ask for a summary.':summarize();
  if(/^undo(?: last (?:edit|change))?[.!]?$/i.test(prompt)){if(blankAI)return 'There are no edits to undo.';requireAppliedChartDrafts();return undo()?'Undid the last edit.':'There are no edits to undo.';}
  if(/^(?:pin|save) (?:this|the|current) (?:chart|version)[.!]?$/i.test(prompt)){if(blankAI)return 'Create or open a chart first, then pin it for comparison.';requireAppliedChartDrafts();pinReference();return 'Pinned this revision for comparison.'}
  const commands=splitChartEdits(prompt);
  const first=parseChartEdit(commands[0]??'');
  if(first){
   if(blankAI)return 'Create or open a chart first, then send the edit again.';
   requireAppliedChartDrafts();
   progress(first.anchorOverlay?'Formatting the chart':'Applying chart edits');
   const edits=[first,...commands.slice(1).map(parseChartEdit)];
   const unsupported=edits.indexOf(null);
   if(unsupported>=0)throw Error('Could not apply edit '+(unsupported+1)+': “'+commands[unsupported].slice(0,120)+'”. No edits applied.');
   const changes=Object.assign({},...edits.map(edit=>edit.changes));
   const overlays=edits.flatMap(edit=>edit.overlay?[edit.overlay]:[]);
   if(overlays.length){
    if((state.overlays?.length||0)+overlays.length>50)throw Error('A chart can have up to 50 overlays. Remove an overlay before adding another.');
    changes.overlays=identifyOverlays([...(state.overlays||[]),...overlays]);
   }
   const anchored=edits.flatMap(edit=>edit.anchorOverlay?[edit.anchorOverlay]:[]);
   const overlayChanges=applyAIOverlayEdits(changes,state,anchored);
   const pointStyleEdits=edits.flatMap(edit=>edit.pointStyleEdit?[edit.pointStyleEdit]:[]);
   update(applyPointStyleEdits(overlayChanges,state,pointStyleEdits));
   return edits.map(edit=>edit.message).join(' ');
  }
  if(/^(?:dataset columns|list datasets|show dataset columns)[.!]?$/i.test(prompt)){
   const tables=[...datasetFiles.values()].flatMap(entry=>entry.tables??[]);
   return tables.length?tables.map(table=>table.name+' ('+table.count.toLocaleString()+' rows): '+table.columns.join(', ')).join('\n')+'\n'+datasetPromptHelp:
    'Add data from Chat’s Datasets button. '+datasetPromptHelp;
  }
  const datasetQuery=parseDatasetPrompt(decimals===undefined?prompt:prompt.replace(/(?:\s*[,;]\s*|\s+(?:with|using|to)\s+)(?:up to\s+|exactly\s+)?(?:[0-8]|zero|one|two|three|four|five|six|seven|eight|no)\s+decimal(?:\s+places?|s)[.!]?$/i,''));
  if(datasetQuery){
   const query={...datasetQuery,...(decimals===undefined?{}:{decimals})};
   requireAppliedChartDrafts();
   await waitForDatasetImports(signal,progress);
   progress('Calculating from your spreadsheet');
   const types=[...$('datasetChartType').options].map(option=>option.value);
   if(query.join||!types.includes(query.type))return presentLocalChart(await chartFromDatasets(query,signal),layout);
   const countRows=query.operation==='count'&&(!query.measure||/^rows?$/i.test(query.measure));
   const matches=(table,name)=>table.columns.some(column=>column.toLowerCase()===name.toLowerCase());
   const sources=datasetChartTables().filter(table=>matches(table,query.group)&&(countRows||matches(table,query.measure)));
   if(!sources.length)return presentLocalChart(await chartFromDatasets(query,signal),layout);
   const tableSources=sources.map(datasetSourceReference);
   return presentLocalChart(await chartFromDatasets({...query,countRows,tableSources},signal,true),layout);
  }
 }
 const clarification=publicResearchClarification(prompt);
 if(clarification)return clarification;
 const before=state;
 if(deckRequest)return hostedChartAssistant(prompt,signal,progress,before,newSlide);
 let chart;
 try{chart=await interpret(prompt,signal,progress);}
 catch(error){
  if(signal?.aborted)throw error;
  return hostedChartAssistant(prompt,signal,progress,before,false);
 }
 signal?.throwIfAborted();
 requireAppliedChartDrafts();
 if(state!==before)throw Error('The chart changed while the request was running. Review your edits and try again.');
 progress('Building the chart');
 progress('Formatting the chart');
 update({xTitle:'',yTitle:'',...chart,infographic:null,...(decimals===undefined?{}:{decimals})});
 return presentLocalChart(explainCreatedChart(state,chart.source==='User-provided data'),layout);
}
function aiChartSourceChanges(result,payload,permutation){
 if(['web','mixed'].includes(result.dataOrigin))return {
  source:result.dataOrigin==='mixed'?'Uploaded datasets and web research':'Web-sourced data',link:result.sources[0]?.url||'',sourceLinks:result.sources,sourceRows:result.rowSources,
  sourceRetrievedAt:new Date().toISOString(),webDataEdited:false,sourceNote:('Source: '+(result.dataOrigin==='mixed'?(payload.datasets||[]).filter(table=>result.datasetReferences?.includes(table.id)).map(table=>table.name).join(', ')+'; ':'')+result.sources.map(source=>source.title).join('; ')).slice(0,240),
 };
 const uploaded=(payload.datasets||[]).filter(table=>result.datasetReferences?.includes(table.id));
 if(uploaded.length)return {source:'Uploaded datasets',link:'',sourceLinks:[],sourceRows:[],sourceRetrievedAt:'',webDataEdited:false,sourceNote:('Files: '+uploaded.map(table=>table.name).join('; ')).slice(0,240)};
 const sameData=project=>sameTableEntries(result.chart.rows,project.rows)&&sameTableEntries(result.chart.headers,project.headers);
 const references=(result.referenceSlides||[]).map(id=>payload.slides.find(slide=>slide.id===id))
  .filter(slide=>slide&&(result.currentDataUse!=='none'||!slide.usesActiveChartRows));
 const usesCurrent=payload.chart!==null&&(result.currentDataUse==='unchanged'||result.currentDataUse==='derived');
 const projects=[...new Set([
  ...(usesCurrent?[state]:[]),
  ...references.map(slide=>slide.active?(usesCurrent?state:currentSlideProject()):slideDeck[slide.number-1].project),
 ])];
 // Older responses can identify an unchanged current table by its exact contents.
 if(payload.chart!==null&&!projects.length&&result.currentDataUse===undefined&&sameData(state))projects.push(state);
 const origin=projects.length===1?projects[0]:null;
 const unchanged=origin&&((origin===state&&result.currentDataUse==='unchanged')||sameData(origin));
 const links=[...new Map(projects.flatMap(project=>project.sourceLinks||[]).map(link=>[link.url,link])).values()].slice(0,12);
 const reordered=origin===state&&permutation;
 const referenceNote=references.length?'Based on '+references.map(slide=>'Slide '+slide.number+' · '+slide.title).join(', '):'';
 return {
  ...(unchanged?{rows:origin.rows,headers:origin.headers}:{}),
  source:origin?.source||(references.length?'Project slide data':'User-provided data'),
  link:origin?.link||links[0]?.url||'',sourceLinks:links,
  sourceRows:unchanged?origin.sourceRows||[]:reordered&&origin.sourceRows?.length?permutation.rowOrder.map(index=>origin.sourceRows[index]||[]):[],
  sourceRetrievedAt:origin?.sourceRetrievedAt||'',
  webDataEdited:unchanged||reordered?Boolean(origin.webDataEdited):false,
  sourceNote:origin?.sourceNote||referenceNote.slice(0,105),
  ...(!unchanged&&!reordered&&links.length?editedSourceDetails():{}),
 };
}
function applyPointStyleEdits(changes,base,edits=[]){
 if(!edits.length)return changes;
 const project={...base,...changes};
 const points={...project.pointColors};
 const blocks=project.infographic?.blocks.slice();
 for(const {blockId,rowIndex,seriesIndex,color} of edits){
  const row=project.rows[rowIndex];
  const column=seriesIndex+1;
  const index=blocks?.findIndex(block=>block.id===blockId)??-1;
  const block=blocks?.[index];
  const boxSummary=rowIndex===-1&&(blockId?block?.kind==='chart'&&block.chartType==='box':!blocks&&project.type==='box');
  if(column<1||column>=project.headers.length||(!boxSummary&&!Number.isFinite(row?.[column]))||!/^#[0-9a-f]{6}$/i.test(color))throw Error('The selected mark no longer matches the chart.');
  const key=rowIndex+':'+seriesIndex;
  if(!blockId){
   if(project.infographic)throw Error('Select the infographic panel that contains the mark.');
   points[key]=color;
   continue;
  }
  if(!block)throw Error('The selected panel is no longer in the infographic.');
  if(block.kind==='wordcloud'){
   const word=row[0];
   const existing=block.wordStyles?.find(style=>style.word===word);
   blocks[index]={...block,wordStyles:[...(block.wordStyles||[]).filter(style=>style.word!==word),{...existing,word,color}]};
   continue;
  }
  const options=block.chartOptions||{};
  if(block.kind==='chart'){
   const columns=InfographicStudio.panelColumns(project,block);
   const position=columns.length?columns.indexOf(column):seriesIndex;
   if(position<0)throw Error('The selected data series is no longer in this chart panel.');
   const order=chartCategoryOrder({rows:project.rows,categoryOrder:options.categoryOrder});
   const panel=chartPanelData(project,block,columns);
   blocks[index]={...block,chartOptions:{...options,pointColors:{...panel.pointColors,[order.indexOf(rowIndex)+':'+position]:color}}};
  }else if(block.kind==='timeline'||block.kind==='flow'){
   blocks[index]={...block,chartOptions:{...options,pointColors:{...options.pointColors,[key]:color}}};
  }else throw Error('The selected infographic element has no editable chart marks.');
 }
 return {...changes,...(blocks?{infographic:{...project.infographic,blocks}}:{pointColors:points})};
}
function overlayEditReply(edits,project){
 return edits.map(edit=>{
  const shape={rectangle:'box',ellipse:'circle',oval:'circle',arrow:'arrow',text:'label'}[edit.type]||'overlay';
  if(edit.operation==='remove')return 'I removed the '+shape+'.';
  if(edit.operation==='update')return 'I updated the '+shape+'.';
  const block=project.infographic?.blocks.find(item=>item.id===edit.blockId);
  const target=project.rows[edit.rowIndex]?.[0]||block?.title||'the selected panel';
  const relation=edit.type==='arrow'?' pointing to ':edit.type==='text'?' next to ':' around ';
  const style=edit.lineStyle==='solid'||edit.type==='text'?'':edit.lineStyle+' ';
  return 'I added an editable '+style+shape+relation+target+'.';
 }).join(' ');
}
function overlayAnchorBounds(root,project,{blockId,rowIndex,seriesIndex,type},measureObstacles=false){
 const block=blockId?InfographicStudio.normalize(project.infographic)?.blocks.find(item=>item.id===blockId):null;
 const scope=block?[...root.querySelectorAll('[data-info-id]')].find(node=>node.dataset.infoId===blockId):project.infographic?null:root;
 if(!scope)return null;
 const nodes=rowIndex===null?[scope]:[...scope.querySelectorAll('[data-chart-row]')].filter(node=>{
  if(Number(node.dataset.chartRow)!==rowIndex)return false;
  if(seriesIndex===null)return true;
  const index=Number(node.dataset.chartSeries??0);
  if(block?.kind==='chart'){
   const columns=InfographicStudio.panelColumns(project,block);
   return (columns.length?columns[index]:index+1)===seriesIndex+1;
  }
  if(block?.kind==='timeline')return (block.series||1)===seriesIndex+1;
  return index===seriesIndex;
 });
 const matrix=root.getScreenCTM()?.inverse();
 if(!nodes.length||!matrix)return null;
 const marks=nodes.map(node=>({side:rowIndex===null?undefined:node.dataset.overlayTip,rect:node.getBoundingClientRect()}))
  .filter(({rect})=>rect.width>0||rect.height>0);
 if(!marks.length)return null;
 const toChart=(x,y)=>new DOMPoint(x,y).matrixTransform(matrix);
 const corners=marks.flatMap(({rect})=>[toChart(rect.left,rect.top),toChart(rect.right,rect.bottom)]);
 const bounds={left:Math.min(...corners.map(point=>point.x)),right:Math.max(...corners.map(point=>point.x)),
  top:Math.min(...corners.map(point=>point.y)),bottom:Math.max(...corners.map(point=>point.y))};
 const tips=marks.filter(({side})=>side);
 if(tips.length===1){
  const [{side,rect}]=tips;
  const x=side==='left'?rect.left:side==='right'?rect.right:(rect.left+rect.right)/2;
  const y=side==='top'?rect.top:side==='bottom'?rect.bottom:(rect.top+rect.bottom)/2;
  const point=toChart(x,y);
  bounds.tip={x:point.x,y:point.y,side};
  if(type==='arrow'&&side!=='center'){
   const vertical=side==='top'||side==='bottom';
   const inset=Math.min(vertical?rect.width:rect.height,4)/4;
   bounds.tipEdges=vertical
    ?[toChart(rect.left+inset,y),toChart(rect.right-inset,y)]
    :[toChart(x,rect.top+inset),toChart(x,rect.bottom-inset)];
  }
 }
 const measureBoxes=selector=>[...root.querySelectorAll(selector)].flatMap(node=>{
  if(node.closest?.('[data-overlay]'))return [];
  const rect=node.getBoundingClientRect?.();
  if(!rect||!rect.width||!rect.height)return [];
  const start=toChart(rect.left,rect.top),end=toChart(rect.right,rect.bottom);
  return [{left:Math.min(start.x,end.x),right:Math.max(start.x,end.x),top:Math.min(start.y,end.y),bottom:Math.max(start.y,end.y)}];
 });
 if(type==='arrow'&&bounds.tipEdges)bounds.valueLabels=measureBoxes('text.data-label');
 if(measureObstacles){
  bounds.obstacles=measureBoxes('text,.markpoint,[data-chart-row],[data-histogram-bin],.chart-legend');
  if(block&&[block.x,block.y,block.width,block.height].every(Number.isFinite)){
   bounds.panel={left:block.x,right:block.x+block.width,top:block.y,bottom:block.y+block.height};
  }
 }
 return bounds;
}
function arrowIntersectsLabel(start,end,box){
 let enter=0,exit=1;
 for(const [axis,low,high] of [['x',box.left,box.right],['y',box.top,box.bottom]]){
  const delta=end[axis]-start[axis];
  const min=low-6,max=high+6;
  if(Math.abs(delta)<1e-8){
   if(start[axis]<min||start[axis]>max)return false;
   continue;
  }
  const first=(min-start[axis])/delta,last=(max-start[axis])/delta;
  enter=Math.max(enter,Math.min(first,last));
  exit=Math.min(exit,Math.max(first,last));
  if(enter>exit)return false;
 }
 return true;
}
function overlayTextWidth(edit,fontSize){
 overlayTextMetrics.font='650 '+fontSize+'px '+(chartFonts[edit.font]??chartFonts.system);
 return overlayTextMetrics.measureText(String(edit.text??'').slice(0,100)).width;
}
function overlayPlacementBox(item,project){
 const x=Number(item.x)*8.2,y=Number(item.y)*overlayUnitY(project);
 if(!Number.isFinite(x)||!Number.isFinite(y))return null;
 if(item.type==='text'){
  const fontSize=Math.max(8,Math.min(72,Number(item.fontSize)||20));
  return {left:x,right:x+overlayTextWidth(item,fontSize),top:y-fontSize,bottom:y+Math.ceil(fontSize*.22)};
 }
 const dx=(Number(item.width)||0)*8.2,dy=(Number(item.height)||0)*overlayUnitY(project);
 const type=canonicalOverlayType(item.type);
 if(centeredShape(type))return {left:x-Math.abs(dx)/2,right:x+Math.abs(dx)/2,top:y-Math.abs(dy)/2,bottom:y+Math.abs(dy)/2};
 return {left:Math.min(x,x+dx),right:Math.max(x,x+dx),top:Math.min(y,y+dy),bottom:Math.max(y,y+dy)};
}
function anchoredTextPosition(edit,bounds,height,fontSize){
 const {left,right,top,bottom,panel,obstacles=[]}=bounds;
 const textWidth=overlayTextWidth(edit,fontSize);
 const descent=Math.ceil(fontSize*.22);
 const centerX=(left+right)/2,centerY=(top+bottom)/2;
 const sides=edit.position?[edit.position]:['above','right','left','below'];
 const viewport={left:0,right:820,top:0,bottom:height};
 for(const area of panel?[panel,viewport]:[viewport]){
  const minX=area.left+8,maxX=area.right-8-textWidth;
  if(maxX<minX)continue;
  const nearby=obstacles.filter(box=>box.left<right+textWidth+120&&box.right>left-textWidth-120&&
   box.top<bottom+fontSize+120&&box.bottom>top-fontSize-120);
  for(const gap of [8,20,36,56]){
   if(gap<(bounds.minimumGap??8))continue;
   for(const side of sides){
    const vertical=side==='above'||side==='below';
    const offsets=[0,-20,20,-40,40,-64,64];
    for(const offset of offsets){
     const rawX=side==='left'?left-gap-textWidth:side==='right'?right+gap:centerX-textWidth/2+offset;
     const x=vertical?Math.max(minX,Math.min(maxX,rawX)):rawX;
     const y=side==='above'?top-gap-descent:side==='below'?bottom+gap+fontSize:centerY+(fontSize-descent)/2+offset;
     const box={left:x,right:x+textWidth,top:y-fontSize,bottom:y+descent};
     if(x<minX||x>maxX||box.top<area.top+6||box.bottom>area.bottom-6)continue;
     if(nearby.some(item=>box.left<item.right+4&&box.right>item.left-4&&box.top<item.bottom+4&&box.bottom>item.top-4))continue;
     return {x,y};
    }
   }
  }
 }
 throw Error(edit.position?'There is not enough clear space for the label on that side of the selected mark.':'There is not enough clear space for a label near the selected mark.');
}
function overlayAtAnchor(edit,bounds,project){
 const {type,lineStyle,color,text,fontSize=type==='text'?14:16}=edit;
 const {left,right,top,bottom}=bounds;
 const height=chartHeight(project);
 const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
 const centerX=(left+right)/2,centerY=(top+bottom)/2;
 let x=centerX,y=centerY,width=0,depth=0;
 if(type==='text'){
  ({x,y}=anchoredTextPosition(edit,bounds,height,fontSize));
 }else if(type==='arrow'){
  const tip=bounds.tip;
  const pointLeft=tip?.side==='left'||(tip?.side!=='right'&&right+70>820);
  let endX=clamp(tip?.x??(pointLeft?left-6:right+6),8,812);
  let endY=clamp(tip?.y??centerY,8,height-8);
  x=clamp(endX+(pointLeft?-54:54),8,812);
  y=clamp(endY+(tip?.side==='bottom'?25:-25),8,height-8);
  if(bounds.label){
   const label=bounds.label;
   const candidates=[{x:endX,y:endY},...(bounds.tipEdges??[])].flatMap(point=>{
    const end={x:clamp(point.x,8,812),y:clamp(point.y,8,height-8)};
    const edgeX=clamp(end.x,label.left,label.right),edgeY=clamp(end.y,label.top,label.bottom);
    const distance=Math.hypot(end.x-edgeX,end.y-edgeY);
    if(distance<6)return [];
    const gap=Math.min(4,distance/3);
    return [{end,start:{x:edgeX+(end.x-edgeX)*gap/distance,y:edgeY+(end.y-edgeY)*gap/distance}}];
   });
   const route=candidates.find(({start,end})=>!bounds.valueLabels?.some(box=>arrowIntersectsLabel(start,end,box)))??candidates[0];
   if(route){
    ({x,y}=route.start);
    ({x:endX,y:endY}=route.end);
   }
  }
  width=endX-x;depth=endY-y;
 }else{
  const factor=type==='ellipse'?Math.SQRT2:1;
  width=Math.min(810,Math.max(12,(right-left)*factor+14));
  depth=Math.min(height-10,Math.max(12,(bottom-top)*factor+14));
  x=clamp(centerX,width/2+4,816-width/2);
  y=clamp(centerY,depth/2+4,height-4-depth/2);
 }
 const anchor={};
 if(edit.blockId)anchor.anchorBlockId=edit.blockId;
 if(edit.rowIndex!==null&&project.rows?.[edit.rowIndex])anchor.anchorCategory=project.rows[edit.rowIndex][0];
 if(edit.seriesIndex!==null&&project.headers?.[edit.seriesIndex+1])anchor.anchorSeries=project.headers[edit.seriesIndex+1];
 return {...anchor,type:canonicalOverlayType(type),lineStyle,color,text,outline:type==='rectangle'||type==='ellipse',x:x/8.2,y:y/overlayUnitY(project),width:width/8.2,height:depth/overlayUnitY(project),strokeWidth:2.5,fontSize};
}
function applyAIOverlayEdits(changes,base,edits=[]){
 if(!edits.length)return changes;
 const project={...base,...changes};
 let overlays=identifyOverlays(project.overlays);
 let measuring;
 const anchorBounds=target=>{
  if(!measuring){
   measuring=document.createElement('div');
   measuring.style.cssText='position:fixed;top:0;left:-10000px;width:820px;visibility:hidden;pointer-events:none';
   measuring.setAttribute('aria-hidden','true');
   measuring.innerHTML=svg(-1,project,false,null,true);
   document.body.append(measuring);
  }
  const root=measuring.querySelector('svg');
  const bounds=root&&overlayAnchorBounds(root,project,target,target.type==='text');
  if(!bounds){
   const panel=project.infographic?.blocks.find(block=>block.id===target.blockId);
   throw Error('The requested mark '+(project.rows?.[target.rowIndex]?.[0]||'')+' · '+(project.headers?.[target.seriesIndex+1]||'category')+' is not visible in '+(panel?.title||'this chart')+'. No overlay changes were applied.');
  }
  if(target.type==='text'){
   if(edits.some(edit=>(!edit.operation||edit.operation==='add')&&edit.type==='arrow'&&
    edit.blockId===target.blockId&&edit.rowIndex===target.rowIndex&&edit.seriesIndex===target.seriesIndex))bounds.minimumGap=20;
   for(const item of overlays){
    if(target.overlayId&&item.id===target.overlayId)continue;
    const box=overlayPlacementBox(item,project);
    if(box)bounds.obstacles.push(box);
   }
  }else if(target.type==='arrow'&&target.rowIndex!==null){
   const category=project.rows?.[target.rowIndex]?.[0];
   const series=project.headers?.[target.seriesIndex+1];
   const labels=overlays.filter(item=>item.type==='text'&&item.anchorCategory===category&&
    item.anchorSeries===series&&(item.anchorBlockId??'')===(target.blockId??''));
   if(labels.length===1)bounds.label=overlayPlacementBox(labels[0],project);
  }
  return bounds;
 };
 const arrows=[];
 try{
  for(const edit of edits){
   if(!edit.operation||edit.operation==='add'){
    if(edit.type==='arrow')arrows.push(edit);
    else overlays.push(overlayAtAnchor(edit,anchorBounds(edit),project));
    continue;
   }
   const index=overlays.findIndex(item=>item.id===edit.overlayId);
   if(index<0)throw Error('The selected overlay has changed. No changes were applied.');
   if(edit.operation==='remove')overlays=overlays.filter((_,position)=>position!==index);
   else if(edit.operation==='update'){
    const patch=Object.fromEntries(['lineStyle','color','text','fontSize'].filter(key=>edit[key]!=null).map(key=>[key,edit[key]]));
    const updated={...overlays[index],...patch};
    if(edit.position){
     const placed=overlayAtAnchor({...updated,...edit,fontSize:updated.fontSize??20},anchorBounds(edit),project);
     const {x,y,anchorCategory,anchorSeries,anchorBlockId}=placed;
     Object.assign(updated,{x,y,anchorCategory,anchorSeries,anchorBlockId});
    }
    overlays[index]=updated;
   }else throw Error('The overlay operation is not supported. No changes were applied.');
  }
  for(const edit of arrows)overlays.push(overlayAtAnchor(edit,anchorBounds(edit),project));
  if(overlays.length>50)throw Error('A chart can have up to 50 overlays. Remove an overlay before adding another.');
  return {...changes,overlays:identifyOverlays(overlays)};
 }finally{measuring?.remove();}
}
async function readHostedChartResponse(response,onProgress){
 const type=response.headers.get('content-type')||'';
 if(type.includes('application/json')){
  const result=await response.json();
  if(!response.ok)throw Error(result.error||'The AI request could not be completed.');
  return result;
 }
 if(!type.includes('text/event-stream')||!response.body)throw Error('Open-ended AI is not connected on this host yet. You can still use sample values and supported chart edits.');
 const reader=response.body.getReader();
 const decoder=new TextDecoder();
 let buffer='';
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   buffer+=decoder.decode(value,{stream:true});
   let boundary;
   while((boundary=/\r?\n\r?\n/.exec(buffer))){
    const frame=buffer.slice(0,boundary.index);
    buffer=buffer.slice(boundary.index+boundary[0].length);
    const lines=frame.split(/\r?\n/);
    const event=lines.find(line=>line.startsWith('event:'))?.slice(6).trim();
    const data=lines.filter(line=>line.startsWith('data:')).map(line=>line.slice(5).replace(/^ /,'')).join('\n');
    if(!data)continue;
    const payload=JSON.parse(data);
    if(event==='progress')onProgress(payload);
    if(event==='done')return payload;
    if(event==='error')throw Error(payload.error||'The AI request could not be completed.');
   }
  }
  throw Error('The AI connection ended before the response was ready. Try again.');
 }finally{
  await reader.cancel().catch(()=>{});
  reader.releaseLock();
 }
}
async function hostedChartAssistant(prompt,signal,progress,before,newSlide){
 if(location.hostname.endsWith('github.io'))throw Error('Open the hosted Chartform AI workspace for public research or open-ended requests. Pasted values, spreadsheet commands and supported edits work here.');
 progress('Processing request');
 const datasets=await aiUploadedDatasetContext(prompt,signal,progress);
 const payload=aiRequestPayload(prompt,newSlide,datasets);
 const response=await fetch('/api/chart',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,stream:true}),signal});
 const stageLabels={reading:'Processing request',planning:'Breaking down your request',applying:'Working through the plan',searching:'Finding data',sources:'Reading sources',
  calculating:'Calculating and cross-checking data',building:'Building the chart',formatting:'Formatting the chart',verifying:'Checking the requested changes',checked:'Checking each requirement',verified:'Request checks passed',repairing:'Refining the result'};
 const result=await readHostedChartResponse(response,task=>{
  if(stageLabels[task.stage])progress(stageLabels[task.stage],task.sources,task);
 });
 signal?.throwIfAborted();
 if(payload.chart===null&&result.chart){result.currentDataUse='none';result.referenceSlides=[];}
 pendingNewAISlide=newSlide&&state===before&&result.dataOrigin==='clarification'?before:null;
 const markColorsOnly=!newSlide&&result.pointStylesOnly&&result.pointStyleEdits?.length;
 if(result.appearanceEdits?.length){
  requireAppliedChartDrafts();
  if(payload.chart===null||newSlide||state!==before)throw Error('The formatting request needs the original chart on the current slide.');
  progress('Formatting the chart');
  let changes=applyAIAppearanceEdits(state,result.appearanceEdits);
  changes=applyPointStyleEdits(changes,state,result.pointStyleEdits);
  changes=applyAIOverlayEdits(changes,state,result.overlayEdits);
  applyAIChartChanges(changes,false,result);
  return result.message;
 }
 if(result.overlayEdits?.length&&!result.chart){
  requireAppliedChartDrafts();
  if(newSlide||state!==before)throw Error('The overlay needs the original chart on the current slide.');
  progress('Formatting the chart');
  const changes=applyPointStyleEdits({},state,result.pointStyleEdits);
  applyAIChartChanges(applyAIOverlayEdits(changes,state,result.overlayEdits),false,result);
  const reply=overlayEditReply(result.overlayEdits,state);
  const markCount=result.pointStyleEdits?.length??0;
  return markCount?reply+' I changed the colour of '+(markCount===1?'one mark':markCount+' marks')+'.':reply;
 }
 if(anchoredOverlayCommand(prompt)){
  if(result.dataOrigin==='clarification'&&!result.chart)return result.message;
  throw Error('I could not identify the overlay target. Name the mark or panel you want to annotate.');
 }
 if(result.chart||markColorsOnly){
  requireAppliedChartDrafts();
  if(state!==before)throw Error('The chart changed during this request. Review your edits and try again.');
  progress('Formatting the chart');
  if(markColorsOnly){
   applyAIChartChanges(applyPointStyleEdits({},state,result.pointStyleEdits),false,result);
  }else{
   const usesOtherSlide=(result.referenceSlides||[]).some(id=>payload.slides.some(slide=>slide.id===id&&!slide.usesActiveChartRows));
   const permutation=!newSlide&&!usesOtherSlide&&!['web','mixed'].includes(result.dataOrigin)&&result.currentDataUse==='derived'?
    chartTablePermutation(state,result.chart.rows,result.chart.headers):null;
   const sourceChanges=aiChartSourceChanges(result,payload,permutation);
   const keepMarkColors=!newSlide&&sourceChanges.rows===state.rows&&sourceChanges.headers===state.headers;
   const nextInfographic=Object.hasOwn(result.chart,'infographic')?result.chart.infographic:permutation?state.infographic:undefined;
   const infographic=nextInfographic===undefined?{}:{infographic:mergeInfographicAssets(nextInfographic,newSlide?null:state.infographic,keepMarkColors||!!permutation,permutation,state)};
   const markColors=permutation?chartPermutationColors(state,permutation,result.chart):keepMarkColors?{}:{pointColors:{},categoryColorSlots:[]};
   const changes={...(payload.chart===null?structuredClone(initial):{}),...result.chart,...infographic,...sourceChanges,...markColors};
   const base=newSlide?initial:state;
   let finalChanges=applyPointStyleEdits(changes,base,result.pointStyleEdits);
   finalChanges=applyAIOverlayEdits(finalChanges,base,result.overlayEdits);
   applyAIChartChanges(finalChanges,newSlide,result);
  }
 }
 const prefix=result.chart&&newSlide?'Created slide '+(activeSlide+1)+'. ':'';
 if(result.chart&&result.calculationCorrections?.length){const facts=result.calculationCorrections.map(({id})=>state.infographic?.blocks.find(b=>b.id===id)).filter(Boolean).map(b=>b.title+' is '+InfographicStudio.metricText(state,b)+' ('+state.headers[b.series]+(['ratio','percentage'].includes(b.operation)?' ÷ ':b.operation==='difference'?' − ':' + ')+state.headers[b.secondarySeries]+(['ratio','percentage'].includes(b.operation)?', using totals':'')+').');return (prefix||'I updated the infographic. ')+facts.join(' ')+' '+InfographicStudio.metricNotes(state).join(' ');}
 return prefix+result.message+(result.chart&&state.infographic?' '+InfographicStudio.metricNotes(state).join(' '):'');
}
const docks=[...document.querySelectorAll('[data-dock]')];
function showDockPanel(select){
 select.dataset.activePanel=select.value;
 for(const option of select.options){
  if(!option.value.startsWith('#'))$(option.value).hidden=option.value!==select.value;
 }
 if(select.value==='compare')renderComparison();
}
for(const dock of docks)dock.onchange=()=>{
 if(dock.value==='#templates'){
  dock.value=dock.dataset.activePanel||'data';
  location.hash='templates';
  return;
 }
 showDockPanel(dock);
 workspaceLocation(dock.value);
};
let wasWorkspace=false,aiHasResult=Boolean(recoveredStudio?.aiHasResult);
function showRoute(focus=false){
 const fullData=location.hash==='#data';
 const inStudio=location.hash==='#studio'||fullData;
 const inAI=location.hash==='#ai';
 if(wasWorkspace&&!inStudio&&!inAI&&slideDeck.length===1&&!removedSlide)resetWorkingProject();
 wasWorkspace=inStudio||inAI;
 $('studioView').classList.toggle('full-data',fullData);
 if(fullData){setChatOpen(false);selectStudioSection('data');}
 const inTemplates=location.hash.split('?')[0]==='#templates';
 const page=fullData?['Data editor','dataHeading']:inStudio?['Studio','chart']:inAI?['Chartform AI','aiPrompt']:inTemplates?['Templates','templateSearch']:['Home','introPrompt'];
 document.title=page[0]==='Chartform AI'?'Chartform AI':page[0]+' · Chartform';
 const skip=$('skipWorkspace');
 skip.textContent=fullData?'Skip to data editor':inStudio?'Skip to chart':inAI?'Skip to prompt':inTemplates?'Skip to template search':'Skip to prompt';
 skip.onclick=()=>$(page[1]).focus();
 $('studioView').hidden=!inStudio;
 if(inStudio&&!fullData)renderSlideStrip();
 $('templatesView').hidden=!inTemplates;
 $('homeView').hidden=inStudio||inTemplates||inAI;
 $('aiView').hidden=!inAI;
 if(inAI){updateAIDatasetStatus();renderAIConversation();renderAIChart();if(!location.hostname.endsWith('github.io'))fetch('/api/status').then(r=>r.json()).then(status=>{$('aiConnectionNote').hidden=status.ready===true;}).catch(()=>{});}
 if(inTemplates){
  const params=new URLSearchParams(location.hash.split('?').slice(1).join('?'));
  $('templateSearch').value=params.get('q')||'';
  const purpose=$('templateFilter'),value=params.get('purpose');
  purpose.value=Array.from(purpose.options).some(option=>option.value===value)?value:'all';
  selectTemplateFormat(params.get('format'));
  if(!$('templateCards').childElementCount)renderTemplateLibrary();else filterTemplateLibrary();
 }
 if(!inStudio){
  setChatOpen(false);
  pauseMotion();
  stopPlayback();
 }
 if(focus){
  $(fullData?'dataHeading':inStudio?'studioHeading':inTemplates?'templatesHeading':inAI?'aiHeading':'homeHeading').focus({preventScroll:true});
  window.scrollTo({top:0,left:0,behavior:'instant'});
 }
}
function openSlideActions(index,button,event){
 event.preventDefault();
 const popover=$('slideActions');
 if(popover.matches(':popover-open'))popover.hidePopover();
 if(index!==activeSlide){
  if(!prepareSlideChange())return;
  storeCurrentSlide();
  showSlide(index);
 }
 button.focus({preventScroll:true});
 const anchor=button.getBoundingClientRect();
 const keyboard=event.type==='keydown'||(event.clientX===0&&event.clientY===0);
 popover.showPopover({source:button});
 const left=keyboard?anchor.left:event.clientX,top=keyboard?anchor.bottom:event.clientY;
 popover.style.left=Math.max(12,Math.min(left,window.innerWidth-popover.offsetWidth-12))+'px';
 popover.style.top=Math.max(12,Math.min(top,window.innerHeight-popover.offsetHeight-12))+'px';
 popover.querySelector('button:not([disabled]):not([hidden])')?.focus({preventScroll:true});
}
function renderSlideStrip(){
 if($('studioView').hidden||$('studioView').classList.contains('full-data'))return;
 const list=$('slideList');
 while(list.children.length>slideDeck.length){
  const button=list.lastElementChild;
  URL.revokeObjectURL(button.firstElementChild.src);
  button.remove();
 }
 for(const [index,slide] of slideDeck.entries()){
  const project=index===activeSlide?(editingInfoChart?.project||state):slide.project;
  const title=String(project.title??'').trim()||'Untitled '+(project.infographic?'infographic':'chart');
  let button=list.children[index];
  if(!button){
   button=document.createElement('button');
   const thumbnail=document.createElement('img'),number=document.createElement('small'),label=document.createElement('span');
   button.type='button';button.dataset.slide=String(index);
   thumbnail.alt='';thumbnail.decoding='async';thumbnail.draggable=false;
   number.textContent=index+1;number.setAttribute('aria-hidden','true');
   button.append(thumbnail,number,label);
   button.setAttribute('aria-haspopup','dialog');
   button.setAttribute('aria-keyshortcuts','Shift+F10');
   button.oncontextmenu=event=>openSlideActions(index,button,event);
   button.onkeydown=event=>{
    if(event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10'))openSlideActions(index,button,event);
   };
   button.onclick=()=>{
    if(index===activeSlide||!prepareSlideChange())return;
    storeCurrentSlide();
    showSlide(index);
   };
   list.append(button);
  }
  if(slideThumbnails.get(button)!==project){
   const thumbnail=button.firstElementChild;
   if(thumbnail.src)URL.revokeObjectURL(thumbnail.src);
   thumbnail.src=URL.createObjectURL(new Blob([svg(-1,project)],{type:'image/svg+xml'}));
   slideThumbnails.set(button,project);
  }
  button.setAttribute('aria-pressed',String(index===activeSlide));
  button.setAttribute('aria-label','Slide '+(index+1)+' of '+slideDeck.length+': '+title);
  button.title=title;
  button.lastElementChild.textContent=title;
 }
 const full=slideDeck.length>=maxProjectSlides;
 $('addSlides').disabled=full;
 $('addSlides').title=full?'A project can contain up to '+maxProjectSlides+' slides':'';
 $('duplicateSlide').disabled=full;
 $('moveSlideLeft').disabled=activeSlide===0;
 $('moveSlideRight').disabled=activeSlide===slideDeck.length-1;
 $('removeSlide').disabled=slideDeck.length===1;
 $('restoreSlide').hidden=!removedSlide;
 $('restoreSlide').disabled=full;
}
function prepareSlideChange(){
 if(assistantRequest){notice('Wait for the chart request to finish before changing slides');return false;}
 if(hasFormulaDrafts()){notice('Apply or discard formula edits before changing slides');return false;}
 if(hasWorkingDataDraft()){notice('Apply or discard data edits before changing slides');return false;}
 if(editingInfoChart&&!finishInfoChartEdit())return false;
 commitProjectName();
 return true;
}
function storeCurrentSlide(){
 slideDeck[activeSlide]={project:state,undo:[...undoStack],redo:[...redoStack],baseline};
}
function clearSlideEditor(){
 persistedSheetDraft=null;
 editingInfoChart=null;
 formulaDrafts.clear();selectedInfoBlocks.clear();selectedChartObjects.clear();
 overlayIndex=-1;setOverlayPlacement('');
 sheetRows=null;
 if(imageUrl?.startsWith('blob:'))URL.revokeObjectURL(imageUrl);
 imageUrl=null;points=[];$('imageArea').replaceChildren();traceHint();
}
function showSlide(index){
 const projectName=state.projectName;
 const {project,undo=[],redo=[],baseline:previousBaseline=null}=slideDeck[index];
 activeSlide=index;
 clearSlideEditor();
 baseline=previousBaseline;
 const nameHistory=history=>history.map(entry=>entry.projectName===projectName?entry:{...entry,projectName});
 undoStack.splice(0,undoStack.length,...nameHistory(undo));
 redoStack.splice(0,redoStack.length,...nameHistory(redo));
 applyState({...project,projectName},true);
 selectStudioSection(state.infographic?'infographicPanel':'chartPanel');
 const button=$('slideList').children[index];
 button?.scrollIntoView({block:'nearest',inline:'nearest'});
 button?.focus({preventScroll:true});
}
function openDeckProject(project,readProject=value=>value){
 const readSlide=value=>{const {deck:portableDeck,...slide}=readProject(value);return {...structuredClone(initial),...slide};};
 const deck=readSlideDeck(project?.deck,readSlide);
 const root=readSlide(project);
 if(slideDeck.length===1&&deck.slides.length===1){
  undoStack.push(state);if(undoStack.length>40)undoStack.shift();
 }else undoStack.length=0;
 installSlideDeck(deck);
 clearSlideEditor();
 baseline=null;
 applyState(root);
}
function addProjectSlides(projects){
 storeCurrentSlide();
 const next=activeSlide+1;
 slideDeck.splice(next,0,...projects.map(project=>({project})));
 showSlide(next);
 notice('Added '+projects.length+(projects.length===1?' slide':' slides'));
}
function slideStartFields(){
 const mode=$('slideStart').value,isVariants=mode==='variants';
 $('slideVariantOptions').hidden=!isVariants;
 $('slideLayoutField').hidden=mode!=='infographic';
 $('slideQuantityField').hidden=isVariants;
 $('slideQuantity').disabled=isVariants;
 $('addSlidesStatus').textContent='';
}
$('addSlides').onclick=()=>{
 if(!prepareSlideChange()||slideDeck.length>=maxProjectSlides)return;
 $('addSlidesForm').reset();
 $('slideQuantity').max=maxProjectSlides-slideDeck.length;
 slideStartFields();
 $('addSlidesDialog').showModal();
 $('slideStart').focus();
};
$('cancelAddSlides').onclick=()=>$('addSlidesDialog').close();
$('slideStart').onchange=slideStartFields;
$('addSlidesForm').onsubmit=event=>{
 event.preventDefault();
 if(!prepareSlideChange())return;
 const mode=$('slideStart').value,variants=[...$('slideVariants').querySelectorAll('input:checked')];
 const count=mode==='variants'?variants.length:$('slideQuantity').valueAsNumber;
 if(!Number.isInteger(count)||count<1||count+slideDeck.length>maxProjectSlides){
  $('addSlidesStatus').textContent=count===0?'Choose one or more chart types.':'A project can contain up to '+maxProjectSlides+' slides.';
  return;
 }
 const projects=Array.from({length:count},(_,index)=>{
  if(mode==='variants'){
   const {value:type,dataset:{label}}=variants[index];
   return {...structuredClone(initial),...datasetRevisionAppearance(state),type,title:(state.title?state.title+' · ':'')+label,
    subtitle:state.subtitle,headers:[...state.headers],rows:state.rows.map(row=>[...row]),source:state.source,
    sourceLinks:state.sourceLinks,sourceRows:state.sourceRows,sourceNote:state.sourceNote,link:state.link,sourceRetrievedAt:state.sourceRetrievedAt,
    queryAudit:state.queryAudit,dataBases:state.dataBases,webDataEdited:state.webDataEdited,
    motion:'none',motionElements:{},motionElementOrder:[]};
  }
  const name=mode==='blank'?'Slide':mode==='infographic'?'Infographic':'Chart';
  const infographic=mode==='blank'?InfographicStudio.normalize({format:'landscape',blocks:[]}):
   mode==='infographic'?InfographicStudio.layout($('slideLayout').value):null;
  return {...structuredClone(initial),title:name+' '+(activeSlide+index+2),
   subtitle:'',source:'Custom data',headers:['Category','Value'],rows:[['Add a category',null]],infographic};
 });
 $('addSlidesDialog').close();
 addProjectSlides(projects);
};
$('renameSlide').onclick=()=>{
 $('slideActions').hidePopover();
 if(!prepareSlideChange())return;
 selectStudioSection('chartPanel');
 $('title').focus();$('title').select();
};
$('duplicateSlide').onclick=()=>{
 $('slideActions').hidePopover();
 if(slideDeck.length>=maxProjectSlides||!prepareSlideChange())return;
 addProjectSlides([{...structuredClone(state),title:state.title?state.title+' (copy)':'Untitled copy'}]);
};
function moveCurrentSlide(offset){
 $('slideActions').hidePopover();
 const next=activeSlide+offset;
 if(next<0||next>=slideDeck.length||!prepareSlideChange())return;
 storeCurrentSlide();
 const [slide]=slideDeck.splice(activeSlide,1);
 slideDeck.splice(next,0,slide);
 activeSlide=next;
 renderSlideStrip();
 persistStudioRecovery();
 $('slideList').children[next]?.focus({preventScroll:true});
 $('slideList').children[next]?.scrollIntoView({block:'nearest',inline:'nearest'});
 notice('Moved slide to position '+(next+1));
}
$('moveSlideLeft').onclick=()=>moveCurrentSlide(-1);
$('moveSlideRight').onclick=()=>moveCurrentSlide(1);
$('removeSlide').onclick=()=>{
 $('slideActions').hidePopover();
 if(slideDeck.length<2||!prepareSlideChange())return;
 storeCurrentSlide();
 removedSlide={index:activeSlide,slide:slideDeck.splice(activeSlide,1)[0]};
 showSlide(Math.min(activeSlide,slideDeck.length-1));
 notice('Slide removed. Right-click a slide to restore it');
};
$('restoreSlide').onclick=()=>{
 $('slideActions').hidePopover();
 if(!removedSlide||slideDeck.length>=maxProjectSlides||!prepareSlideChange())return;
 storeCurrentSlide();
 const index=Math.min(removedSlide.index,slideDeck.length);
 slideDeck.splice(index,0,removedSlide.slide);
 removedSlide=null;
 showSlide(index);
 notice('Slide restored');
};
for(const option of $('type').options){
 const label=document.createElement('label'),input=document.createElement('input');
 label.className='inline';input.type='checkbox';input.value=option.value;input.dataset.label=option.textContent;
 label.append(input,option.textContent);$('slideVariants').append(label);
}
for(const [value,label] of InfographicStudio.presets)$('slideLayout').add(new Option(label,value));

function resetWorkingProject(){
 installSlideDeck(readSlideDeck(null));
 editingInfoChart=null;selectedInfoBlocks.clear();formulaDrafts.clear();
 persistedSheetDraft=null;aiHasResult=false;assistantRequest?.abort();undoStack.length=0;baseline=null;selectedChartObjects.clear();overlayIndex=-1;setOverlayPlacement('');
 chatHistory.splice(0);olderAIConversation=[];setStudioChatProgress('');$('chatLog').replaceChildren($('studioChatProgress'));
 try{localStorage.removeItem(historyKey);localStorage.removeItem('chartform-sheet-draft');}catch{}
 applyState(structuredClone(initial));
}
function savedProjects(){const projects=stored('chartform-saved-projects',[]);return Array.isArray(projects)?projects.filter(item=>item&&item.project&&Array.isArray(item.project.rows)):[];}
function hasFormulaDrafts(){return state.infographic?.blocks.some(b=>formulaDrafts.has(b.id)&&formulaDrafts.get(b.id)!==b.formula)||false;}
function hasWorkingDataDraft(){return persistedSheetDraft?.base===sheetBase}
function saveNamedChart(project,name){
 const record={id:name,savedAt:new Date().toISOString(),project:serializeDeckProject({...project,projectName:name})};
 try{
  const next=StudioRecovery.projectVersions(savedProjects(),record);
  localStorage.setItem('chartform-saved-projects',JSON.stringify(next));
 }catch(error){
  if(error.name==='QuotaExceededError')throw Error('Browser storage is full. Export a project file instead');
  throw error;
 }
}
function prepareProjectSave(){
 if(hasFormulaDrafts()){notice('Apply or discard formula edits before saving a project');return false;}
 if(editingInfoChart&&!finishInfoChartEdit())return false;
 if(hasWorkingDataDraft()){notice('Apply or discard data edits before saving a project');return false;}
 commitProjectName();
 return true;
}
$('downloadProject').onclick=()=>{
 if(!prepareProjectSave())return;
 $('projectActions').hidePopover();
 download(JSON.stringify(serializeDeckProject(),null,2),'application/json','json',state.projectName||'Chartform project');
};
$('saveProject').onclick=()=>{
 if(!prepareProjectSave())return;
 $('projectActions').hidePopover();
 const name=state.projectName||'Untitled project';
 try{saveNamedChart(state,name);notice('Saved “'+name+'” on this browser');}
 catch(error){notice(error.message);}
};
const aiEditResult=$('aiEditResult');
aiEditResult.onclick=()=>{
 const title=state.title?.trim();
 if(title&&(!state.projectName||state.projectName==='Untitled project'))update({projectName:title.slice(0,100)});
 selectStudioSection(state.infographic?'infographicPanel':'preview');
 location.hash='studio';
};
const aiSaveProject=$('aiSaveProject');
if(aiSaveProject){
 aiSaveProject.onclick=()=>{
  if(hasFormulaDrafts()){$('aiStatus').textContent='Apply or discard formula edits before saving a project';return;}
  if(editingInfoChart&&!finishInfoChartEdit())return;
  if(hasWorkingDataDraft()){
   $('aiStatus').textContent='Apply or discard data edits before saving a project';
   return;
  }
  $('aiSaveName').value=state.projectName==='Untitled project'?state.title:state.projectName;
  $('aiSaveStatus').textContent='';
  $('aiSaveDialog').showModal();
 };
 $('aiSaveForm').onsubmit=event=>{
  event.preventDefault();
  const name=$('aiSaveName').value.trim();
  if(!name){$('aiSaveStatus').textContent='Enter a project name';return}
  if(hasWorkingDataDraft()){$('aiSaveStatus').textContent='Apply or discard data edits before saving a project';return}
  try{
   saveNamedChart(state,name);
   update({projectName:name});
   $('aiSaveDialog').close();
   $('aiStatus').textContent='Saved “'+name+'” on this browser';
  }catch(error){$('aiSaveStatus').textContent=error.message}
 };
}
function loadSavedProject(project){
 if(hasFormulaDrafts()){notice('Apply or discard formula edits before opening a project');return;}
 if(hasWorkingDataDraft()){notice('Apply or discard data edits before opening a project');return;}
 try{openDeckProject(project,slide=>{
  if(!recoverableProject(slide))throw Error('This saved project cannot be opened');
  return slide;
 });}catch(error){notice(error.message);return;}
 const inAI=location.hash==='#ai';
 if(inAI){aiHasResult=true;aiChartDismissed=false;}
 $('savedProjectsDialog').close();
 if(inAI){
  renderAIChart();
  $('aiStatus').textContent='Opened “'+state.projectName+'”';
 }else location.hash='studio';
}
function openSavedProjects(){
 if(assistantRequest)return;
 if(hasWorkingDataDraft()){
  const message='Apply or discard data edits before opening a saved project';
  if(location.hash==='#ai')$('aiStatus').textContent=message;
  else notice(message);
  return;
 }
 const search=$('savedProjectSearch');
 if(search)search.value='';
 renderSavedProjects();
 $('savedProjectsDialog').showModal();
 search?.focus();
}
function renderSavedProjects(){
 const query=$('savedProjectSearch')?.value.trim().toLowerCase()||'';
 const matches=value=>String(value??'').toLowerCase().includes(query);
 const list=$('savedProjectList');list.replaceChildren();
 for(const record of savedProjects()){
  const versions=(record.versions||[]).filter(version=>recoverableProject(version.project));
  const currentMatches=matches(record.id)||matches(record.project.title);
  const matchingVersions=currentMatches?versions:versions.filter(version=>matches(version.project.title));
  if(!currentMatches&&!matchingVersions.length)continue;
  const group=document.createElement('section');group.className='saved-project-group';group.setAttribute('aria-label','Saved project '+record.id);
  const button=document.createElement('button');button.type='button';button.className='saved-project-row';
  const name=document.createElement('strong');name.textContent=record.id;
  const detail=document.createElement('span');detail.textContent=new Date(record.savedAt).toLocaleString();button.append(name,detail);
  button.onclick=()=>loadSavedProject(record.project);group.append(button);
  if(matchingVersions.length){
   const history=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Previous saves ('+matchingVersions.length+')';history.open=Boolean(query)&&!currentMatches;history.append(summary);
   for(const version of matchingVersions){const open=document.createElement('button');open.type='button';open.className='saved-version-row';
    const title=document.createElement('strong');title.textContent=version.project.title||'Untitled chart';
    const time=document.createElement('span');time.textContent=new Date(version.savedAt).toLocaleString()+' · '+version.project.type+' · '+version.project.rows.length+' rows';open.append(title,time);open.setAttribute('aria-label','Open earlier save '+title.textContent);open.onclick=()=>loadSavedProject(version.project);history.append(open)}
   group.append(history);
  }
  list.append(group);
 }
 if(!list.children.length){const empty=document.createElement('p');empty.textContent=query?'No saved projects match your search':'Use Save project to keep your first chart on this browser';list.append(empty);}
}
$('savedProjectSearch')?.addEventListener('input',renderSavedProjects);
window.addEventListener('hashchange',()=>{
 for(const popover of document.querySelectorAll('.action-popover:popover-open, #canvasViewOptions:popover-open'))popover.hidePopover();
});
for(const id of ['projectActions','insertActions','sheetStructure']){
 const popover=$(id),trigger=$(id+'Button');
 popover.addEventListener('beforetoggle',event=>{
  if(event.newState!=='open')return;
  const anchor=trigger.getBoundingClientRect();
  const width=Math.min(224,window.innerWidth-24);
  const alignRight=id==='projectActions';
  const left=alignRight?anchor.right-width:anchor.left;
  popover.style.left=Math.min(Math.max(12,left),window.innerWidth-width-12)+'px';
  const roomBelow=window.innerHeight-anchor.bottom;
  const above=roomBelow<248&&anchor.top>roomBelow;
  popover.style.top=above?'auto':anchor.bottom+8+'px';
  popover.style.bottom=above?window.innerHeight-anchor.top+8+'px':'auto';
  popover.style.setProperty('--action-space',Math.max(52,(above?anchor.top:roomBelow)-20)+'px');
 });
 popover.addEventListener('click',event=>{
  if(event.target.closest('button'))popover.hidePopover();
 },true);
}
$('openSavedProjects').onclick=openSavedProjects;
if($('aiOpenProject'))$('aiOpenProject').onclick=openSavedProjects;
$('closeSavedProjects').onclick=()=>$('savedProjectsDialog').close();
function pickProjectFile(dialog){
 dialog.close();
 if(hasWorkingDataDraft()){
  notice('Apply or discard data edits before opening a project');
  $('applySheet').focus();
  return;
 }
 $('projectFile').click();
}
$('openProjectFile').onclick=()=>pickProjectFile($('savedProjectsDialog'));
function safeChartSources(project=state){
 return (Array.isArray(project.sourceLinks)?project.sourceLinks:[]).filter(source=>{try{const url=new URL(source.url);return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password&&typeof source.title==='string';}catch{return false;}}).slice(0,12);
}
function fillSourceLinks(container){
 container.replaceChildren();
 for(const source of safeChartSources()){
  const link=document.createElement('a');link.href=source.url;link.textContent=source.title||new URL(source.url).hostname;link.target='_blank';link.rel='noopener noreferrer';container.append(link);
 }
}
function renderWebSources(){
 const sources=safeChartSources();$('webSourcesPanel').hidden=!sources.length;fillSourceLinks($('webSourceLinks'));
 const retrieved=state.sourceRetrievedAt?new Date(state.sourceRetrievedAt).toLocaleDateString():'';
 $('webSourceStatus').textContent=(state.webDataEdited?'Edited after retrieval; sources are references':retrieved?'Retrieved '+retrieved:'Published sources');
 $('aiSourceLinks').hidden=!sources.length;fillSourceLinks($('aiSourceLinks'));
 if(sources.length){const status=document.createElement('p');status.textContent=$('webSourceStatus').textContent;$('aiSourceLinks').append(status);}
}

function aiChartValuesTable(){
 const audit=state.queryAudit;
 if(!Array.isArray(audit?.columns)||!Array.isArray(audit?.groups))return state;
 return {...state,...valuesWithContributingCounts(state.headers,state.rows,audit)};
}
function renderAIChartValues(){
 const section=$('aiChartValues');
 if(!section||section.hidden)return;
 const table=aiChartValuesTable();
 $('aiChartValueTable').innerHTML=chartDataTable({...chartValuesWithDerivedColumns(table),title:'Chart values'},{sortable:false});
 const caption=$('aiChartCountNote');
 const hasCounts=table.headers.length>state.headers.length;
 if(caption){caption.hidden=!hasCounts;caption.textContent=hasCounts?'Columns marked n show the number of source rows contributing to each value.':'';}
}
const aiDownloadProject=$('aiDownloadProject');
if(aiDownloadProject)aiDownloadProject.onclick=()=>{
 if(hasWorkingDataDraft()){
  $('aiStatus').textContent='Apply or discard pending spreadsheet edits before downloading the project';
  return;
 }
 download(JSON.stringify(state,null,2),'application/json','json',state.projectName||state.title);
};
const aiDownloadHtml=$('aiDownloadHtml');
if(aiDownloadHtml)aiDownloadHtml.onclick=()=>{
 download(exportHtml(state,chartTableView($('aiChartValueTable'))),'text/html;charset=utf-8','html');
};
function changeAIChartHistory(action,message){
 if(assistantRequest)return;
 if(hasWorkingDataDraft()){
  $('aiStatus').textContent='Apply or discard pending spreadsheet edits before changing chart history.';
  return;
 }
 if(action()){
  renderAIChart();
  $('aiStatus').textContent=message;
 }
}
const aiUndoChart=$('aiUndoChart'),aiRedoChart=$('aiRedoChart');
if(aiUndoChart)aiUndoChart.onclick=()=>changeAIChartHistory(undo,'Previous chart restored');
if(aiRedoChart)aiRedoChart.onclick=()=>changeAIChartHistory(redo,'Chart change restored');
const aiChatArchiveKey='chartform-ai-recent-chats';
const newAIChatId=()=>globalThis.crypto?.randomUUID?.()||String(Date.now())+Math.random();
let aiChatId=typeof recoveredStudio?.ui?.aiChatId==='string'?recoveredStudio.ui.aiChatId:newAIChatId();
let aiChartDismissed=false;
function summarizeAIChat(messages,chartTitle){
 const shorten=text=>{
  const words=text.trim().split(/\s+/);
  let title='';
  for(const word of words.slice(0,7)){
   if((title+' '+word).length>56)break;
   title+=(title?' ':'')+word;
  }
  title=title.replace(/(?:\s+(?:a|an|the|and|or|for|in|on|at|of|by|to|from|with))+$/i,'').replace(/[,:;.!?]+$/,'');
  return title.charAt(0).toUpperCase()+title.slice(1);
 };
 if(typeof chartTitle==='string'&&!/^(?:untitled(?: chart| project)?|(?:chart|visualization|infographic)(?: \d+)?|recreated chart|generated chart)\W*$/i.test(chartTitle.trim())){
  const title=shorten(chartTitle);
  if(title)return title;
 }
 for(const entry of messages){
  if(entry?.role!=='user'||typeof entry.message!=='string')continue;
  const topic=entry.message.trim()
   .replace(/^(?:(?:hi|hello|hey)(?: there)?|good (?:morning|afternoon|evening))(?=[,!?.\s]|$)[,!?.\s]*/i,'')
   .replace(/^(?:(?:can|could|would) you\s+)?(?:please\s+)?/i,'')
   .replace(/^(?:make|create|generate|build|draw|plot|show|visualize|chart)\s+(?:me\s+)?/i,'')
   .replace(/^(?:(?:a|an|the)\s+)?(?:(?:editable|interactive|animated|line|bar|pie|column|scatter|area|stacked|horizontal)\s+)*(?:chart|graph|plot|visualization|infographic)\b\s*(?:(?:of|showing|comparing|about|for|with)\s+)?/i,'')
   .split(/[!?\n]|\.\s/)[0].trim();
  if(!topic||/^(?:thanks?(?: you)?|okay|ok|yes|no|sure|go ahead|help(?: me)?|(?:a |the )?(?:chart|graph|plot|infographic))\W*$/i.test(topic))continue;
  const title=shorten(topic);
  if(title)return title;
 }
 return 'Chart conversation';
}
function recentAIChats(){
 const entries=stored(aiChatArchiveKey,[]);
 return Array.isArray(entries)?entries
  .filter(entry=>Array.isArray(entry?.messages)&&recoverableProject(entry.project))
  .map(entry=>entry.titleVersion===1?entry:{...entry,title:summarizeAIChat([{role:'user',message:entry.title},...entry.messages],entry.hasResult?entry.project.title:null),titleVersion:1}):[];
}
function archiveAIChat(){
 if(!chatHistory.some(entry=>entry.role==='user'))return true;
 const project=serializeDeckProject();
 try{
  const recent=recentAIChats();
  const previousTitle=recent.find(entry=>entry.id===aiChatId)?.title;
  const topics=previousTitle&&previousTitle!=='Chart conversation'?[{role:'user',message:previousTitle},...chatHistory]:chatHistory;
  const hasResult=hasAIChart();
  const title=summarizeAIChat(topics,hasResult?project.title:null);
  const record={id:aiChatId,title,titleVersion:1,messages:chatHistory.slice(-50),conversationSummary:compactAIConversation(olderAIConversation,chatHistory.slice(0,-50)),project,hasResult};
  localStorage.setItem(aiChatArchiveKey,JSON.stringify([record,...recent.filter(entry=>entry.id!==aiChatId)].slice(0,8)));
  return true;
 }catch{
  $('aiStatus').textContent='The browser could not save this chat. Download the editable chart before switching.';
  return false;
 }
}
function switchAIChat(record){
 if(assistantRequest||aiImageLoading)return;
 if(hasWorkingDataDraft()){
  $('aiStatus').textContent='Apply or discard pending spreadsheet edits in Studio before switching chats.';
  $('aiChatDrawer').close();
  return;
 }
 if(!archiveAIChat()){$('aiChatDrawer').close();return}
 resetWorkingProject();
 aiChatId=record?.id||newAIChatId();
 setAIImage(null);
 $('aiPrompt').value='';
 $('aiStatus').textContent='';
 if(record){
  aiHasResult=record.hasResult;
  olderAIConversation=compactAIConversation(record.conversationSummary);
  for(const message of record.messages)chatMessage(message.role,message.message,true,message.research,message.checks);
  openDeckProject(record.project);
 }
 aiChartDismissed=false;
 $('aiChatDrawer').close();
 renderAIConversation();
 renderAIChart();
 persistStudioRecovery();
 $('aiPrompt').focus();
}
if($('aiOpenChats')){
 $('aiOpenChats').onclick=()=>{
  const list=$('aiRecentChats');
  list.replaceChildren();
  for(const record of recentAIChats()){
   const button=document.createElement('button');
   button.type='button';
   button.textContent=record.title;
   button.title=record.title;
   if(record.id===aiChatId)button.setAttribute('aria-current','true');
   button.onclick=()=>{
    if(record.id===aiChatId)$('aiChatDrawer').close();
    else switchAIChat(record);
   };
   list.append(button);
  }
  $('aiChatDrawer').showModal();
 };
 $('aiNewChat').onclick=()=>switchAIChat(null);
}
if($('aiCloseResult'))$('aiCloseResult').onclick=()=>{
 aiChartDismissed=true;
 renderAIChart();
 $('aiShowResult').focus({preventScroll:true});
};
if($('aiShowResult'))$('aiShowResult').onclick=()=>{
 aiChartDismissed=false;
 renderAIChart();
 $('aiCloseResult').focus({preventScroll:true});
};
let renderedAIProject=null;
const aiHoverReadout=document.createElement('div');
aiHoverReadout.id='aiHoverReadout';
aiHoverReadout.className='ai-hover-readout';
aiHoverReadout.setAttribute('role','tooltip');
aiHoverReadout.hidden=true;
document.body.append(aiHoverReadout);
function hideAIHoverReadout(){aiHoverReadout.hidden=true;}
$('aiChart').addEventListener('pointermove',event=>{
 const root=$('aiChart').querySelector('svg');
 if(!root||event.target.closest('[data-overlay]')){hideAIHoverReadout();return;}
 const mark=event.target.closest('.markpoint');
 let description=mark?.querySelector('title')?.textContent||mark?.getAttribute('data-chart-description')||'';
 if(!description&&['line','step','area','combo'].includes(state.type)){
  const matrix=root.getScreenCTM();
  if(matrix){
   const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
   const [left,top,right,bottom]=(root.dataset.plot||'').split(',').map(Number);
   if(point.x>=left&&point.x<=right&&point.y>=top&&point.y<=bottom&&state.rows.length){
    const index=Math.max(0,Math.min(state.rows.length-1,Math.floor((point.x-left)/(right-left)*state.rows.length)));
    const row=state.rows[index];
    description=[row[0],...row.slice(1).map((value,i)=>state.headers[i+1]+': '+(value===null?'No data':chartNumber(value,state)))].join('\n');
   }
  }
 }
 if(!description){hideAIHoverReadout();return;}
 aiHoverReadout.textContent=description;
 aiHoverReadout.hidden=false;
 const bounds=aiHoverReadout.getBoundingClientRect();
 const left=event.clientX+16+bounds.width>innerWidth-8?event.clientX-bounds.width-16:event.clientX+16;
 const top=event.clientY+16+bounds.height>innerHeight-8?event.clientY-bounds.height-16:event.clientY+16;
 aiHoverReadout.style.left=Math.max(8,left)+'px';
 aiHoverReadout.style.top=Math.max(8,top)+'px';
});
function prepareAIChartKeyboard(){
 const marks=[...$('aiChart').querySelectorAll('.markpoint')].filter(mark=>mark.querySelector('title')?.textContent||mark.getAttribute('data-chart-description'));
 for(const [index,mark] of marks.entries()){
  mark.setAttribute('tabindex',index===0?'0':'-1');
  mark.setAttribute('role','img');
  mark.setAttribute('aria-label',mark.querySelector('title')?.textContent||mark.getAttribute('data-chart-description'));
  mark.setAttribute('aria-describedby','aiChartKeyboardHelp');
 }
 let help=$('aiChartKeyboardHelp');
 if(!help){help=document.createElement('p');help.id='aiChartKeyboardHelp';help.className='visually-hidden';help.textContent='Use arrow keys to explore chart values. Home and End jump to the first and last point. Escape dismisses the value.';$('aiChart').append(help);}
}
function showAIFocusedValue(mark){
 const bounds=mark.getBoundingClientRect();
 aiHoverReadout.textContent=mark.getAttribute('aria-label');
 aiHoverReadout.hidden=false;
 const tooltip=aiHoverReadout.getBoundingClientRect();
 aiHoverReadout.style.left=Math.max(8,Math.min(innerWidth-tooltip.width-8,bounds.x+bounds.width/2+12))+'px';
 aiHoverReadout.style.top=Math.max(8,Math.min(innerHeight-tooltip.height-8,bounds.y+bounds.height/2+12))+'px';
}
$('aiChart').addEventListener('focusin',event=>{if(event.target.matches('.markpoint'))showAIFocusedValue(event.target);});
$('aiChart').addEventListener('focusout',hideAIHoverReadout);
$('aiChart').addEventListener('keydown',event=>{
 if(!event.target.matches('.markpoint'))return;
 if(event.key==='Escape'){event.preventDefault();hideAIHoverReadout();return;}
 if(!['ArrowRight','ArrowDown','ArrowLeft','ArrowUp','Home','End'].includes(event.key))return;
 const marks=[...$('aiChart').querySelectorAll('.markpoint[tabindex]')];
 const index=marks.indexOf(event.target),step=['ArrowLeft','ArrowUp'].includes(event.key)?-1:1;
 const next=event.key==='Home'?0:event.key==='End'?marks.length-1:(index+step+marks.length)%marks.length;
 event.preventDefault();
 for(const mark of marks)mark.tabIndex=-1;
 marks[next].tabIndex=0;marks[next].focus({preventScroll:true});showAIFocusedValue(marks[next]);
});
$('aiChart').addEventListener('pointerleave',hideAIHoverReadout);
window.addEventListener('scroll',hideAIHoverReadout,true);
window.addEventListener('resize',hideAIHoverReadout);
window.addEventListener('hashchange',hideAIHoverReadout);
function initAISplitDivider(){
 const divider=$('aiSplitDivider');
 if(!divider)return;
 const workspace=divider.parentElement;
 const preferenceKey='chartform-ai-chat-share';
 const chatMin=320,chartMin=360;
 let share=.48;
 try{
  const saved=Number(localStorage.getItem(preferenceKey));
  if(saved>0&&saved<1)share=saved;
 }catch{}
 let drag=null,frame=0;
 const limits=()=>{
  if(!divider.offsetWidth)return null;
  const {paddingLeft,paddingRight}=getComputedStyle(workspace);
  const available=workspace.clientWidth-parseFloat(paddingLeft)-parseFloat(paddingRight)-divider.offsetWidth;
  return available>=chatMin+chartMin?{available,min:chatMin,max:available-chartMin}:null;
 };
 const constrain=(width,{min,max})=>Math.min(max,Math.max(min,width));
 const sync=()=>{
  workspace.style.setProperty('--ai-chat-share',String(share));
  const range=limits();
  if(!range)return;
  const percentage=width=>Math.round(width/range.available*100);
  const current=percentage(constrain(share*range.available,range));
  divider.setAttribute('aria-valuemin',percentage(range.min));
  divider.setAttribute('aria-valuemax',percentage(range.max));
  divider.setAttribute('aria-valuenow',current);
  divider.setAttribute('aria-valuetext',current+'% chat, '+(100-current)+'% chart');
 };
 const save=()=>{try{localStorage.setItem(preferenceKey,String(share));}catch{}};
 const setWidth=(width,range)=>{
  share=constrain(width,range)/range.available;
  sync();
 };
 const draw=()=>{
  frame=0;
  const range=limits();
  if(drag&&range)setWidth(drag.width+drag.x-drag.start,range);
 };
 const finish=(event,applyFinal=false)=>{
  if(!drag||event.pointerId!==drag.id)return;
  if(frame)cancelAnimationFrame(frame);
  frame=0;
  if(applyFinal){drag.x=event.clientX;draw();}
  const id=drag.id;
  drag=null;
  workspace.classList.remove('ai-split-dragging');
  if(divider.hasPointerCapture(id))divider.releasePointerCapture(id);
  save();
 };
 divider.addEventListener('pointerdown',event=>{
  if(event.button!==0||drag)return;
  const range=limits();
  if(!range)return;
  event.preventDefault();
  workspace.classList.add('ai-split-dragging');
  divider.focus({preventScroll:true});
  divider.setPointerCapture(event.pointerId);
  drag={id:event.pointerId,start:event.clientX,x:event.clientX,width:constrain(share*range.available,range)};
 });
 divider.addEventListener('pointermove',event=>{
  if(!drag||event.pointerId!==drag.id)return;
  drag.x=event.clientX;
  if(!frame)frame=requestAnimationFrame(draw);
 });
 divider.addEventListener('pointerup',event=>finish(event,true));
 divider.addEventListener('pointercancel',finish);
 divider.addEventListener('lostpointercapture',finish);
 divider.addEventListener('keydown',event=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  const range=limits();
  if(!range)return;
  event.preventDefault();
  const current=constrain(share*range.available,range);
  const step=event.shiftKey?64:24;
  const target=event.key==='Home'?range.min:event.key==='End'?range.max:current+(event.key==='ArrowLeft'?-step:step);
  setWidth(target,range);
  save();
 });
 if(typeof ResizeObserver==='function')new ResizeObserver(sync).observe(divider);
 addEventListener('resize',sync,{passive:true});
 sync();
}
initAISplitDivider();

const aiMotionPreference=matchMedia('(prefers-reduced-motion: reduce)');
const aiTransition={duration:370,easing:'cubic-bezier(.22,.75,.25,1)'};
let aiComposerMotion;
function canAnimateAI(){
 return !$('aiView').hidden&&!document.hidden&&!aiMotionPreference.matches&&typeof Element.prototype.animate==='function';
}
function updateAILayout(updateLayout){
 if(!canAnimateAI()){
  aiComposerMotion?.cancel();
  updateLayout();
  return;
 }
 const composer=$('aiForm');
 const before=composer.getBoundingClientRect();
 updateLayout();
 // Read the untransformed destination after preserving the visible starting position.
 aiComposerMotion?.cancel();
 const target=composer.getBoundingClientRect();
 if(!before.width||!target.width)return;
 const dx=before.x-target.x,dy=before.y-target.y,scale=before.width/target.width;
 if(Math.abs(dx)+Math.abs(dy)+Math.abs(before.width-target.width)<1)return;
 aiComposerMotion=composer.animate([
  {transformOrigin:'top left',transform:'translate('+dx+'px,'+dy+'px) scaleX('+scale+')'},
  {transformOrigin:'top left',transform:'none'}
 ],aiTransition);
}
const aiChartTransition={duration:460,easing:'cubic-bezier(.22,.7,.25,1)'};
function aiChartElementKey(node,project){
 if(!project)return null;
 const {infoId,infoKind,chartRow,chartSeries}=node.dataset;
 if(infoId)return JSON.stringify([infoId,infoKind]);
 if(chartRow===undefined)return null;
 const category=project.rows[Number(chartRow)]?.[0];
 if(category===undefined)return null;
 const column=chartSeries===undefined?null:project.headers[Number(chartSeries)+1];
 return JSON.stringify([node.closest('[data-info-id]')?.dataset.infoId,node.localName,category,column]);
}
function aiChartMotionElements(root,project){
 const selector=project.infographic?'[data-info-id]':'rect.markpoint[data-chart-row],circle.markpoint[data-chart-row]';
 const nodes=root.querySelectorAll(selector);
 const elements=new Map();
 if(nodes.length>120)return elements;
 for(const node of nodes){
  const key=aiChartElementKey(node,project);
  if(!key)continue;
  elements.set(key,elements.has(key)?null:node);
 }
 return elements;
}
function aiChartMotionTransform(before,after,matrix){
 if(!before||!after.width||!after.height||!before.width||!before.height||!matrix||
  Math.abs(matrix.b)>.001||Math.abs(matrix.c)>.001||matrix.a<=0||matrix.d<=0)return '';
 const dx=(before.x+before.width/2-after.x-after.width/2)/matrix.a;
 const dy=(before.y+before.height/2-after.y-after.height/2)/matrix.d;
 const sx=before.width/after.width,sy=before.height/after.height;
 if(Math.abs(dx)+Math.abs(dy)+Math.abs(before.width-after.width)+Math.abs(before.height-after.height)<1||
  Math.min(sx,sy)<.1||Math.max(sx,sy)>10)return '';
 return 'translate('+dx+'px,'+dy+'px) scale('+sx+','+sy+')';
}
function replaceAIChart(project,animate){
 const chart=$('aiChart');
 const previous=chart.querySelector(':scope > svg');
 const lastProject=renderedAIProject;
 const sameLayout=animate&&previous&&lastProject&&(project.infographic||lastProject.infographic
  ?project.infographic&&lastProject.infographic&&project.infographic.format===lastProject.infographic.format
  :project.type===lastProject.type&&['bar','horizontal','stacked','normalized','scatter','bubble'].includes(project.type));
 const start=new Map();
 if(sameLayout)for(const [key,node] of aiChartMotionElements(previous,lastProject))if(node)start.set(key,node.getBoundingClientRect());
 const active=document.activeElement;
 const focusInside=previous?.contains(active);
 const focusKey=focusInside?aiChartElementKey(active,lastProject):null;
 const focusIndex=focusInside?[...previous.querySelectorAll('.markpoint')].indexOf(active):-1;
 chart.innerHTML=svg(-1,project);
 bindInfographicView(chart,project);
 prepareAIChartKeyboard();
 const current=chart.querySelector(':scope > svg');
 if(!current)return;
 if(focusInside){
  const marks=[...current.querySelectorAll('.markpoint')];
  const candidates=[...marks,...current.querySelectorAll('[data-info-id]')];
  const matches=focusKey?candidates.filter(node=>aiChartElementKey(node,project)===focusKey):[];
  const target=matches.length===1?matches[0]:marks[Math.min(Math.max(0,focusIndex),marks.length-1)]||current;
  if(target.matches('.markpoint'))for(const mark of marks)mark.tabIndex=mark===target?0:-1;
  if(target===current)target.setAttribute('tabindex','-1');
  target.focus({preventScroll:true});
 }
 if(!animate)return;
 if(start.size){
  const motions=[];
  const added=[];
  let matched=0;
  const destination=aiChartMotionElements(current,project);
  for(const [key,node] of destination){
   if(!node)continue;
   const before=start.get(key);
   if(!before){added.push(node);continue;}
   matched++;
   if(node.hasAttribute('transform'))continue;
   const transform=aiChartMotionTransform(before,node.getBoundingClientRect(),node.getScreenCTM());
   if(transform)motions.push([node,transform]);
  }
  if(motions.length&&matched>=Math.max(start.size,destination.size)/2){
   for(const [node,transform] of motions)node.animate([
    {transformOrigin:'center',transformBox:'fill-box',transform},
    {transformOrigin:'center',transformBox:'fill-box',transform:'none'}
   ],aiChartTransition);
   for(const node of added)node.animate([{opacity:.25},{opacity:1}],aiChartTransition);
   return;
  }
 }
 current.animate([{opacity:previous?.hasChildNodes() ? .45 : .65},{opacity:1}],aiChartTransition);
 if(!previous)return;
 const outgoing=document.createElement('img');
 outgoing.className='ai-chart-previous';
 outgoing.alt='';
 outgoing.setAttribute('aria-hidden','true');
 outgoing.draggable=false;
 outgoing.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(previous));
 chart.append(outgoing);
 const fade=outgoing.animate([{opacity:1},{opacity:0}],aiChartTransition);
 fade.onfinish=()=>outgoing.remove();
 fade.oncancel=()=>outgoing.remove();
}
function renderAIChart(){
 hideAIHoverReadout();
 const hasChart=hasAIChart();
 const workspace=$('aiView');
 const empty=!hasChart&&!chatHistory.length;
 const result=workspace.querySelector('.ai-result');
 const hideResult=!hasChart||aiChartDismissed;
 const wasHidden=result?.hidden;
 const setLayout=()=>{
  workspace.classList.toggle('ai-empty',empty);
  if(result)result.hidden=hideResult;
 };
 if(workspace.classList.contains('ai-empty')!==empty||wasHidden!==hideResult)updateAILayout(setLayout);
 $('aiChartActualSize').hidden=true;
 if($('aiShowResult'))$('aiShowResult').hidden=!hasChart||!aiChartDismissed;

 if(aiUndoChart){
  aiUndoChart.title=chartHistoryHint('Undo',undoStack.at(-1));
  aiUndoChart.hidden=!hasChart;
  aiUndoChart.disabled=!undoStack.length||Boolean(assistantRequest);
 }
 if(aiRedoChart){
  aiRedoChart.title=chartHistoryHint('Redo',redoStack.at(-1));
  aiRedoChart.hidden=!redoStack.length;
  aiRedoChart.disabled=Boolean(assistantRequest);
 }
 aiEditResult.hidden=!hasChart;
 aiEditResult.disabled=Boolean(assistantRequest);
 if(aiSaveProject)aiSaveProject.hidden=!hasChart;
 if(aiDownloadProject)aiDownloadProject.hidden=!hasChart;
 const share=$('aiShareChart');
 if(share)share.hidden=!hasChart;
 const htmlDownload=$('aiDownloadHtml');
 if(htmlDownload)htmlDownload.hidden=!hasChart;
 if(hasChart){
  if(renderedAIProject!==state){
   replaceAIChart(state,!wasHidden&&!hideResult&&canAnimateAI());
   renderedAIProject=state;
  }
 }
 else{renderedAIProject=null;$('aiChart').replaceChildren();const placeholder=document.createElement('p');placeholder.className='ai-chart-placeholder';placeholder.textContent='Your chart will appear here once the data and scope are ready';$('aiChart').append(placeholder);}
 if(wasHidden&&!hideResult&&canAnimateAI())result.animate([{opacity:0},{opacity:1}],aiChartTransition);
 const values=$('aiChartValues');
 if(values){
  values.hidden=!hasChart;
  if(hasChart)renderAIChartValues();
  else $('aiChartValueTable').replaceChildren();
 }
 renderWebSources();
}
function renderAIConversation(){
 const log=$('aiMessages');
 const wasNearEnd=log.scrollHeight-log.scrollTop-log.clientHeight<36;
 const messages=[...log.children].filter(node=>node.id!=='aiProgress');
 let matched=0;
 while(matched<messages.length&&matched<chatHistory.length){
  const node=messages[matched],entry=chatHistory[matched];
  if(node.dataset.role!==entry.role||(node.firstChild?.nodeValue??'')!==entry.message||node.dataset.research!==JSON.stringify(entry.research)||node.dataset.checks!==JSON.stringify(entry.checks))break;
  matched++;
 }
 const replaced=matched<messages.length;
 const updateLog=()=>{
  for(const node of messages.slice(matched))node.remove();
  for(const entry of chatHistory.slice(matched)){
   const message=document.createElement('p');
   message.dataset.role=entry.role;
   message.textContent=entry.message;
   if(entry.research){
    message.dataset.research=JSON.stringify(entry.research);
    message.append(chatResearchSummary(entry.research));
   }
   if(entry.checks?.length){message.dataset.checks=JSON.stringify(entry.checks);message.append(chatRequestSummary(entry.checks));}
   log.insertBefore(message,$('aiProgress'));
  }
  if(chatHistory.length)$('aiView').classList.remove('ai-empty');
 };
 if(chatHistory.length&&$('aiView').classList.contains('ai-empty'))updateAILayout(updateLog);
 else updateLog();
 if(matched<chatHistory.length&&(wasNearEnd||replaced||chatHistory.at(-1).role==='user')){
  log.scrollTo({top:log.scrollHeight,behavior:matched&&!replaced&&canAnimateAI()?'smooth':'instant'});
 }
}
const aiUpload=$('aiUpload'),aiStop=$('aiStop');
if(aiUpload)aiUpload.onclick=()=>{
 const dialog=$('aiUploadDialog');
 if(dialog)dialog.showModal();
 else $('datasetFiles').click();
};
if(aiStop)aiStop.onclick=()=>assistantRequest?.abort();
let aiImage=null,aiImageLoading=false;
function setAIImage(image){
 aiImage=image;
 const attachment=$('aiImageAttachment');
 if(!attachment)return;
 attachment.hidden=!image;
 if(image)$('aiImageThumb').src=image.referenceImage;
 else $('aiImageThumb').removeAttribute('src');
 $('aiImageName').textContent=image?.referenceName||'';
}
if($('aiPickChartImage')){
 $('aiPickChartImage').onclick=()=>$('aiChartImageFile').click();
 $('aiRemoveImage').onclick=()=>setAIImage(null);
 $('aiChartImageFile').onchange=async event=>{
  const file=event.target.files[0];
  event.target.value='';
  if(location.hash!=='#ai'){location.hash='ai';showRoute();}
  if(!file||aiImageLoading)return;
  $('aiUploadDialog').close();
  aiImageLoading=true;
  setAITaskProgress('Reading chart image');
  try{
   setAIImage(await referenceFromFile(file,120000));
   if(!$('aiPrompt').value.trim())$('aiPrompt').value='Recreate this infographic or chart as editable blocks and data. Preserve its text and layout and flag estimates.';
   $('aiPrompt').focus();
  }catch(error){$('aiStatus').textContent=error.message}
  finally{aiImageLoading=false;setAITaskProgress('')}
 };
}
function recreateChartImagePage(chart){
 const color=heatmapLabelInk(chart.background,1,chart.background);
 const blocks=[];
 let y=24;
 for(const [key,fontSize,height] of [['title',32,48],['subtitle',15,32]]){
  if(!chart[key])continue;
  blocks.push({id:'reference-'+key,kind:'text',title:'',body:'{{'+key+'}}',x:32,y,width:756,height,fontSize,
   fontWeight:key==='title'?700:400,color,transparentBackground:true});
  y+=height;
 }
 const panelId='reference-chart';
 blocks.push({id:panelId,kind:'chart',title:'',x:32,y,width:756,height:448-y,color,fill:chart.background,transparentBackground:true,
  chartType:chart.type,series:0,animateChart:chart.motion==='build',
  chartOptions:{...Object.fromEntries(['xTitle','yTitle','valueMin','valueMax','comboSecondaryAxis','secondaryTitle','secondaryMin','secondaryMax']
   .filter(key=>chart[key]!==undefined).map(key=>[key,chart[key]])),
   legend:chart.legend,legendPosition:chart.legendPosition,chartHeight:chart.chartHeight,compactPanel:true}});
 return {panelId,infographic:{format:'landscape',blocks}};
}
async function recreateChartImage(prompt,image,signal,newSlide=false){
 if(newSlide)requireNewAISlide();
 if(hasWorkingDataDraft())throw Error('Apply or discard pending spreadsheet edits before recreating a chart.');
 if(location.hostname.endsWith('github.io'))throw Error('Open the hosted Chartform AI workspace to recreate images.');
 const before=state;
 const {conversation,conversationSummary}=aiRequestPayload(prompt,newSlide);
 setAITaskProgress('Reading chart labels and values');
 const {referenceImage,referenceName,referenceImageSize}=image;
 const response=await fetch('/api/chart',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt,outputMode:preferredAIFormat(),destination:newSlide?'new':'current',image:referenceImage,referenceImageSize,conversation,conversationSummary}),signal});
 const result=await response.json();
 if(!response.ok)throw Error(result.error||'Could not recreate the chart.');
 signal.throwIfAborted();
 if(before!==state||hasWorkingDataDraft())throw Error('The current chart changed during this request. Review your edits and try again.');
 if(!result.chart)return result.message;
 const fallback=preferredAIFormat()==='infographic'&&!result.chart.infographic?recreateChartImagePage(result.chart):null;
 const recreated={...initial,...result.chart,...(fallback?{infographic:fallback.infographic}:{}),referenceImage,referenceName,projectName:before.projectName,source:'Recreated from a chart image',link:'',sourceNote:'Image recreation · verify extracted values'};
 if(recreated.infographic)recreated.infographic=InfographicStudio.decodeReferenceLineBreaks(recreated.infographic);
 const panelEdits=edits=>fallback?edits?.map(edit=>edit.blockId===''?{...edit,blockId:fallback.panelId}:edit):edits;
 // Use the same validated style and annotation engine as normal generation.
 const styled=applyPointStyleEdits(recreated,initial,panelEdits(result.pointStyleEdits));
 const annotated=applyAIOverlayEdits(styled,initial,panelEdits(result.overlayEdits));
 applyAIChartChanges(annotated,newSlide,result);
 return (newSlide?'Created slide '+(activeSlide+1)+'. ':'')+result.message+' You can review and correct the extracted values in Studio.';
}
function researchSourceCount(count){
 return 'Searched '+count+' '+(count===1?'source':'sources');
}
function chatRequestSummary(checks){
 const names=(Array.isArray(checks)?checks:[]).filter(item=>typeof item==='string').slice(0,12);
 const details=document.createElement('details');details.className='chat-request-checks';
 const heading=document.createElement('summary');heading.textContent='Checked '+names.length+' '+(names.length===1?'requirement':'requirements');
 const list=document.createElement('ol');
 for(const name of names){const item=document.createElement('li');item.textContent=name.slice(0,180);list.append(item);}
 details.append(heading,list);return details;
}
function chatResearchSummary(research){
 const summary=document.createElement('span');
 summary.className='ai-chat-research';
 const count=document.createElement('span');
 count.textContent=researchSourceCount(research.count);
 const sites=document.createElement('span');
 sites.className='ai-progress-sites';
 updateResearchSites(sites,research.domains);
 summary.append(count,sites);
 return summary;
}
function researchDomains(sources){
 return [...new Set(sources.map(source=>source.domain))].filter(validResearchDomain).slice(0,6);
}
function validResearchDomain(domain){
 return typeof domain==='string'&&domain.length<=253&&/^[a-z0-9.-]+$/i.test(domain);
}
function updateResearchSites(sites,domains){
 for(const domain of (Array.isArray(domains)?domains:[]).filter(validResearchDomain).slice(0,6)){
  if(Array.from(sites.children).some(site=>site.dataset.domain===domain))continue;
  const site=document.createElement('span');
  site.className='ai-progress-site';
  site.dataset.domain=domain;
  site.title=domain;
  site.style.setProperty('--source-delay',sites.children.length*130+'ms');
  const favicon=document.createElement('img');
  favicon.alt='';
  favicon.width=16;
  favicon.height=16;
  favicon.referrerPolicy='no-referrer';
  favicon.src='https://www.google.com/s2/favicons?sz=32&domain='+encodeURIComponent(domain);
  favicon.onerror=()=>favicon.remove();
  const name=document.createElement('span');
  name.textContent=domain;
  site.append(favicon,name);
  sites.append(site);
 }
}
function updateAIRequestPlan(progress,label,task){
 let plan=progress.querySelector('.ai-request-plan');
 if(!label){if(plan){plan.replaceChildren();plan.hidden=true;}return;}
 if(!task?.steps?.length)return;
 if(!plan){plan=document.createElement('ol');plan.className='ai-request-plan';plan.setAttribute('aria-label','Request checklist');progress.prepend(plan);}
 if(task.stage==='applying'){
  plan.replaceChildren();
  for(const [index,step] of task.steps.slice(0,12).entries()){
   const item=document.createElement('li');item.textContent=String(step.description||'').slice(0,180);item.dataset.index=String(index);item.dataset.state='pending';plan.append(item);
  }
 }
 if(task.stage==='checked'||task.stage==='verified'){
  for(const step of task.steps){
   const index=step.stepIndex??step.index??task.stepIndex;
   const item=Array.from(plan.children).find(node=>index!==undefined?Number(node.dataset.index)===index:node.textContent===step.description);
   if(item&&step.checkable!==false)item.dataset.state='checked';
  }
 }
 plan.hidden=!plan.children.length;
}
function recordAITaskStep(progress,label){
 let history=progress.querySelector('.ai-task-steps');
 if(!history){history=document.createElement('ol');history.className='ai-task-steps';history.setAttribute('aria-label','Completed steps');progress.prepend(history);}
 const previous=progress.dataset.stage;
 if(!label){history.replaceChildren();delete progress.dataset.stage;history.hidden=true;return;}
 if(previous&&previous!==label&&!Array.from(history.children).some(item=>item.textContent===previous)){
  const step=document.createElement('li');step.textContent=previous;history.append(step);
  if(history.children.length>8)history.firstElementChild.remove();
 }
 progress.dataset.stage=label;
 history.hidden=!history.children.length;
}
function setAITaskProgress(label,sources,task){
 const progress=$('aiProgress');
 if(!progress)return;
 const log=$('aiMessages'),follow=log.scrollHeight-log.scrollTop-log.clientHeight<36;
 recordAITaskStep(progress,label);
 updateAIRequestPlan(progress,label,task);
 const progressLabel=$('aiProgressLabel');
 if(progressLabel.textContent!==label)progressLabel.textContent=label;
 progress.hidden=!label;
 const sourceGroup=$('aiProgressSources');
 if(!sourceGroup)return;
 if(!label||label==='Processing request'){
  sourceGroup.hidden=true;
  $('aiProgressSites').replaceChildren();
  $('aiProgressSourceCount').textContent='';
 }
 if(sources?.length){
  sourceGroup.hidden=false;
  $('aiProgressSourceCount').textContent=researchSourceCount(sources.length);
  updateResearchSites($('aiProgressSites'),researchDomains(sources));
 }
 if(follow&&label)log.scrollTop=log.scrollHeight;
}
function bindAIFileDrop(form){
 const hasFiles=event=>Array.from(event.dataTransfer?.types||[]).includes('Files');
 form.addEventListener('dragover',event=>{
  if(!hasFiles(event))return;
  event.preventDefault();
  event.dataTransfer.dropEffect='copy';
  form.classList.add('ai-file-drop-active');
 });
 form.addEventListener('dragleave',event=>{
  if(!form.contains(event.relatedTarget))form.classList.remove('ai-file-drop-active');
 });
 form.addEventListener('drop',event=>{
  form.classList.remove('ai-file-drop-active');
  if(!hasFiles(event))return;
  event.preventDefault();
  const files=[...event.dataTransfer.files];const image=files.find(file=>file.type.startsWith('image/'));if(image&&files.length===1)attachInfographicReference(image);else if(files.length)enqueueDatasets(files);
 });
}
bindAIFileDrop($('aiForm'));
function setAIRequestActive(active){
 $('aiSend').disabled=active;
 aiEditResult.disabled=active;
 if(aiStop){
  aiStop.hidden=!active;
  if($('aiSend').classList.contains('ai-submit-icon'))$('aiSend').hidden=active;
 }
 if($('aiOpenProject'))$('aiOpenProject').disabled=active;
 if($('aiOpenChats'))$('aiOpenChats').disabled=active;
}
$('aiForm').onsubmit=async event=>{
 event.preventDefault();if($('aiSend').disabled||assistantRequest||aiImageLoading)return;
 const prompt=$('aiPrompt').value.trim();if(!prompt)return;
 const attachment=aiImage,newSlide=aiSlideDestination(prompt,true);
 $('aiPrompt').value='';
 setAIRequestActive(true);$('aiStatus').textContent='';chatMessage('user',prompt);renderAIConversation();setAITaskProgress('Processing request');
 const request=new AbortController();assistantRequest=request;const before=state;
 if(aiUndoChart)aiUndoChart.disabled=true;
 if(aiRedoChart)aiRedoChart.disabled=true;
 let research,checks;
 const progress=(label,sources,task)=>{
  if(sources?.length)research={count:sources.length,domains:researchDomains(sources)};
  if(task?.stage==='verified')checks=task.steps.filter(step=>step.checkable!==false).map(step=>step.description);
  setAITaskProgress(label,sources,task);
 };
 try{
  const reply=attachment?await recreateChartImage(prompt,attachment,request.signal,newSlide):await assistant(prompt,request.signal,progress,newSlide);
  if(state!==before){aiHasResult=true;aiChartDismissed=false;}
  chatMessage('assistant',reply,true,research,checks);
  if(attachment&&aiImage===attachment&&state!==before)setAIImage(null);
  $('aiStatus').textContent='';
 }
 catch(error){
  if(!$('aiPrompt').value)$('aiPrompt').value=prompt;
  if(request.signal.aborted){
   $('aiStatus').textContent='Request stopped';
   $('aiPrompt').focus();
  }
  else{chatMessage('assistant',error.message);$('aiStatus').textContent='Request needs attention';}
 }
 finally{assistantRequest=null;setAITaskProgress('');setAIRequestActive(false);renderAIConversation();renderAIChart();archiveAIChat();}
};
$('aiPrompt').addEventListener('keydown',event=>{
 if(event.key!=='Enter'||event.shiftKey||event.altKey||event.ctrlKey||event.metaKey||event.isComposing||event.keyCode===229)return;
 event.preventDefault();
 if(!event.repeat&&!assistantRequest&&event.currentTarget.value.trim())$('aiForm').requestSubmit();
});
function commitProjectName(){
 const projectName=$('projectName').value.trim()||'Untitled project';
 if(projectName!==state.projectName)update({projectName});
 $('projectName').value=projectName;
}
$('projectName').onchange=commitProjectName;
$('projectName').onblur=commitProjectName;
$('projectName').onkeydown=event=>{
 if(event.key==='Enter'){event.preventDefault();commitProjectName();event.target.blur();}
 if(event.key==='Escape'){event.preventDefault();event.target.value=state.projectName||'Untitled project';event.target.blur();}
};
$('floatingPromptForm').onsubmit=event=>{
 event.preventDefault();
 const prompt=$('floatingPrompt').value.trim();
 if(!prompt)return;
 lastChatTrigger=$('floatingPrompt');
 setChatOpen(true);
 $('prompt').value=prompt;
 resizeStudioChatPrompt();
 if(!$('generate').disabled){
  $('floatingPrompt').value='';
  $('promptForm').requestSubmit();
 }
};
let introSubmission=false,assistantRequest=null;
$('cancelRequest').onclick=()=>assistantRequest?.abort();
$('introForm').onsubmit=event=>{
 event.preventDefault();
 const prompt=$('introPrompt').value.trim();
 if(!prompt)return;
 history.pushState(null,'','#ai');
 showRoute();
 $('aiPrompt').value=prompt;
 $('aiPrompt').focus({preventScroll:true});
 if(!$('aiSend').disabled){
  $('introPrompt').value='';
  $('aiForm').requestSubmit();
 }
};
$('introPrompt').onkeydown=event=>{
 if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){
  event.preventDefault();
  $('introForm').requestSubmit();
 }
};
window.addEventListener('hashchange',()=>showRoute(true));
function setStudioChatProgress(label,sources,task){
 const progress=$('studioChatProgress');
 recordAITaskStep(progress,label);
 updateAIRequestPlan(progress,label,task);
 const current=$('studioChatProgressLabel');
 if(current.textContent!==label)current.textContent=label;
 progress.hidden=!label;
 const sourceGroup=$('studioChatProgressSources');
 const sites=$('studioChatProgressSites');
 if(!label){
  sourceGroup.hidden=true;
  $('studioChatProgressCount').textContent='';
  sites.replaceChildren();
 }
 if(sources?.length){
  sourceGroup.hidden=false;
  $('studioChatProgressCount').textContent=researchSourceCount(sources.length);
  updateResearchSites(sites,researchDomains(sources));
 }
 if(studioChatPinned)scrollStudioChatToLatest($('chatLog'));
}
$('promptForm').onsubmit=async e=>{
 e.preventDefault();
 const input=$('prompt'), prompt=input.value.trim();
 if(!prompt)return;
 const button=$('generate');
 if(button.disabled||assistantRequest)return;
 const fromIntro=introSubmission;
 introSubmission=false;
 chatMessage('user',prompt);
 input.value='';
 resizeStudioChatPrompt();
 const request=new AbortController();
 assistantRequest=request;
 const stop=$('cancelRequest');
 if(document.activeElement===button)input.focus({preventScroll:true});
 stop.hidden=false;
 button.hidden=true;
 button.disabled=true;
 let research,checks;
 const progress=(label,sources,task)=>{
  if(sources?.length)research={count:sources.length,domains:researchDomains(sources)};
  if(task?.stage==='verified')checks=task.steps.filter(step=>step.checkable!==false).map(step=>step.description);
  setStudioChatProgress(label,sources,task);
 };
 setStudioChatProgress('Processing request');
 try{
  chatMessage('assistant',await assistant(prompt,request.signal,progress),true,research,checks);
  if(fromIntro)setChatOpen(false);
 }catch(error){
  const message=request.signal.aborted?'Request stopped.':
   error.name==='TimeoutError'?'The request timed out. Try again.':
   error instanceof TypeError?'I couldn’t complete that request. Try again.':error.message;
  chatMessage('assistant',message);
 }finally{
  setStudioChatProgress('');
  assistantRequest=null;
  if(chatOpen&&document.activeElement===stop)input.focus({preventScroll:true});
  stop.hidden=true;
  button.hidden=false;
  button.disabled=false;
  if(!$('studioView').hidden&&!chatOpen&&fromIntro)$('preview').focus({preventScroll:true});
 }
};
function resizeStudioChatPrompt(){
 if($('chatPanel').hidden)return;
 const input=$('prompt');
 input.style.height='auto';
 input.style.height=input.scrollHeight+'px';
 if(studioChatPinned)scrollStudioChatToLatest($('chatLog'));
}
$('prompt').addEventListener('input',resizeStudioChatPrompt);
$('prompt').onkeydown=e=>{
 if(e.key!=='Enter'||e.shiftKey||e.isComposing)return;
 e.preventDefault();
 if(!e.repeat&&!assistantRequest)$('promptForm').requestSubmit();
};
const studioChatLog=$('chatLog');
studioChatLog.addEventListener('scroll',()=>{
 if(!$('chatPanel').hidden)studioChatPinned=studioChatNearEnd(studioChatLog);
},{passive:true});
if(typeof ResizeObserver==='function')new ResizeObserver(()=>{
 if(!$('chatPanel').hidden&&studioChatPinned)scrollStudioChatToLatest(studioChatLog);
}).observe(studioChatLog);
function updateStudioChatViewport(){
 const viewport=window.visualViewport;
 const inset=viewport?.scale===1?Math.max(0,innerHeight-viewport.height-viewport.offsetTop):0;
 $('chatPanel').style.setProperty('--studio-chat-keyboard-inset',inset+'px');
}
window.visualViewport?.addEventListener('resize',updateStudioChatViewport);
window.visualViewport?.addEventListener('scroll',updateStudioChatViewport);
const chatTriggers=[$('openChat'),$('mobileChat')];
let lastChatTrigger,chatOpen=false,chatAnimation=null;
function setChatOpen(open,restoreFocus=false){
 if(chatOpen===open)return;
 const panel=$('chatPanel');
 const composer=$('floatingPromptForm');
 const interrupted=chatAnimation?getComputedStyle(panel):null;
 const starting=interrupted?{opacity:interrupted.opacity,transform:interrupted.transform}:null;
 if(chatAnimation){chatAnimation.cancel();chatAnimation=null}
 chatOpen=open;
 for(const button of chatTriggers)button.setAttribute('aria-expanded',open);
 panel.inert=!open;
 const animate=typeof panel.animate==='function'&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(open){
  panel.hidden=false;
  updateStudioChatViewport();
  resizeStudioChatPrompt();
  const focusTarget=window.matchMedia('(max-width: 610px)').matches?'closeChat':'prompt';
  $(focusTarget).focus({preventScroll:true});
 }
 const trigger=lastChatTrigger?.closest('.floating-composer')||lastChatTrigger;
 const from=trigger?.getBoundingClientRect();
 $('studioView').classList.toggle('studio-chat-open',open);
 composer.inert=open;
 if(!open&&restoreFocus)(lastChatTrigger??$('openChat')).focus({preventScroll:true});
 if(!animate){panel.hidden=!open;return}
 const to=$('promptForm').getBoundingClientRect();
 const shift=(origin,destination)=>Math.max(-26,Math.min(26,(origin-destination)/4));
 const x=from?.width?shift(from.left+from.width/2,to.left+to.width/2):12;
 const y=from?.height?shift(from.top+from.height/2,to.top+to.height/2):10;
 const closed={opacity:0,transform:'translate('+x+'px,'+y+'px) scale(.97)'};
 const visible={opacity:1,transform:'none'};
 const animation=panel.animate([starting??(open?closed:visible),open?visible:closed],{
  duration:open?300:210,easing:open?'cubic-bezier(.2,.72,.26,1)':'cubic-bezier(.4,0,.8,.4)',fill:'both',
 });
 chatAnimation=animation;
 animation.onfinish=()=>{
  if(chatAnimation!==animation)return;
  chatAnimation=null;
  panel.hidden=!chatOpen;
  animation.cancel();
 };
}
for(const button of chatTriggers)button.onclick=()=>{
 lastChatTrigger=button;
 setChatOpen(!chatOpen,true);
};
$('closeChat').onclick=()=>setChatOpen(false,true);
$('chatPanel').onkeydown=event=>{
 if(event.key==='Escape'){
  event.preventDefault();
  setChatOpen(false,true);
 }
};
document.querySelectorAll('[data-workspace]').forEach(button=>button.onclick=()=>{
 const target=button.dataset.workspace;
 selectStudioSection(target);
 const section=$(target==='data'?'dataHeading':target);
 section.focus({preventScroll:true});
 section.scrollIntoView({block:'start'});
});
for(const [key,range] of Object.entries(proportionFields))$(key).addEventListener('change',event=>{
 const input=event.target;
 const value=proportionSetting(input.value,...range);
 if(value===undefined&&(input.value||input.validity.badInput)){
  input.value=state[key]??'';
  return;
 }
 update({[key]:value??''});
});
for(const k of [...chartTextFields,...styleKeys.filter(key=>!['color','seriesColors','motionKeyTime','motionKeyValue'].includes(key)&&!Object.hasOwn(proportionFields,key))])$(k).addEventListener('input',e=>update(k==='motion'&&e.target.value==='build'?{motion:'build',motionKeyTime:'50',motionKeyValue:'50'}:{[k]:e.target.type==='checkbox'?e.target.checked:e.target.value}));
let colorRows,colorHeaders,colorType;
function selectedColorTarget(){
 return [Number($('colorSeries').value),$('colorPoint').value];
}
function syncColorControls(){
 if(colorRows!==state.rows||colorHeaders!==state.headers||colorType!==state.type){
  const [previousSeries,previousPoint]=selectedColorTarget();
  const singleSeries=['pie','donut','treemap','funnel','waterfall','histogram'].includes(state.type);
  $('colorSeries').replaceChildren();
  (priceChartTypes.includes(state.type)?['Rising sessions','Falling sessions']:state.type==='bubble'?['Bubbles']:singleSeries?state.headers.slice(1,2):state.headers.slice(1)).forEach((name,index)=>{
   const option=document.createElement('option');option.value=index;option.textContent=name||'Series '+(index+1);$('colorSeries').append(option);
  });
  $('colorSeries').value=Math.min(previousSeries,$('colorSeries').options.length-1);
  $('colorPoint').replaceChildren();
  const all=document.createElement('option');all.value='';all.textContent='Whole series';$('colorPoint').append(all);
  if(!['histogram','box'].includes(state.type))state.rows.forEach(([category],index)=>{
   const option=document.createElement('option');option.value=index;option.textContent=category;$('colorPoint').append(option);
  });
  $('colorPoint').value=previousPoint!==''&&Number(previousPoint)<state.rows.length&&!['histogram','box'].includes(state.type)?previousPoint:'';
  $('colorPointField').hidden=['histogram','box'].includes(state.type);
  colorRows=state.rows;colorHeaders=state.headers;colorType=state.type;
 }
 let [series,point]=selectedColorTarget();
 if(point!==''&&priceChartTypes.includes(state.type))series=0;
 const hasPoint=point!=='';
 $('color').value=hasPoint?chartMarkPointColor(state,Number(point),series):seriesColor(state,series);
 $('resetPointColor').hidden=!hasPoint||!Object.hasOwn(state.pointColors??{},point+':'+series);
}
$('colorSeries').onchange=$('colorPoint').onchange=syncColorControls;
$('color').oninput=event=>{
 let [series,point]=selectedColorTarget();
 if(point!==''&&priceChartTypes.includes(state.type))series=0;
 const value=event.target.value;
 if(point!=='')update({pointColors:{...state.pointColors,[point+':'+series]:value},legend:true});
 else if(series===0)update({color:value});
 else update({seriesColors:{...state.seriesColors,[series]:value}});
};
$('resetPointColor').onclick=()=>{
 let [series,point]=selectedColorTarget();
 if(point!==''&&priceChartTypes.includes(state.type))series=0;
 const pointColors={...state.pointColors};
 delete pointColors[point+':'+series];
 update({pointColors});
};
const axisPairs=[['valueMin','valueMax'],['xMin','xMax'],['secondaryMin','secondaryMax']];
const axisKeys=axisPairs.flat();
function syncAxisControls(){
 const valueAxis=valueRangeTypes(state.type),numericX=hasNumericScatter(state),secondary=hasComboSecondaryAxis(state);
 $('valueRangeFields').hidden=!valueAxis;
 $('xRangeFields').hidden=!numericX;
 $('secondaryRangeFields').hidden=!secondary;
 $('comboAxisField').hidden=state.type!=='combo'||state.headers.length<3;
 $('secondaryTitleField').hidden=!secondary;
 $('axisRangeForm').parentElement.hidden=!valueAxis&&!numericX;
 for(const key of axisKeys)$(key).value=state[key]??'';
}
$('axisRangeForm').onsubmit=event=>{
 event.preventDefault();
 const pairs=axisPairs.filter((_,index)=>index===0||index===1&&hasNumericScatter(state)||index===2&&hasComboSecondaryAxis(state));
 const values=Object.fromEntries(pairs.flat().map(key=>[key,$(key).value]));
 for(const [min,max] of pairs){
  if((values[min]||values[max])&&!axisRange(values[min],values[max])){
   $('axisRangeStatus').textContent='Enter both limits, with the minimum below the maximum.';
   $(min).focus();
   return;
  }
 }
 update(values);
 $('axisRangeStatus').textContent='Axis ranges updated.';
};
$('resetAxisRange').onclick=()=>{
 update(Object.fromEntries(axisKeys.map(key=>[key,''])));
 $('axisRangeStatus').textContent='Automatic ranges restored.';
};
const paletteColors=[
 '#ffffff','#f8fafc','#e2e8f0','#94a3b8','#64748b','#334155','#0f172a','#000000',
 '#fef2f2','#fca5a5','#ef4444','#b91c1c','#831843','#db2777','#f472b6','#fce7f3',
 '#fff7ed','#fdba74','#f97316','#c2410c','#92400e','#d97706','#facc15','#fef3c7',
 '#f7fee7','#bef264','#65a30d','#3f6212','#14532d','#16a34a','#4ade80','#dcfce7',
 '#ecfeff','#67e8f9','#06b6d4','#0e7490','#134e4a','#0d9488','#2dd4bf','#ccfbf1',
 '#eff6ff','#93c5fd','#3b82f6','#1d4ed8','#312e81','#4f46e5','#818cf8','#e0e7ff',
 '#faf5ff','#d8b4fe','#a855f7','#7e22ce','#4c1d95','#9333ea','#c084fc','#f3e8ff'
];
for(const color of paletteColors){
 const swatch=document.createElement('button');
 swatch.type='button';
 swatch.style.background=color;
 swatch.title=color;
 swatch.setAttribute('aria-label','Use '+color);
 swatch.onclick=()=>{
  if($('paletteTarget').value==='background')update({background:color});
  else $('color').oninput({target:{value:color}});
 };
 $('colorPalette').append(swatch);
}
let referenceRequest=0,newProjectRequest=0,displayedReference=null;
async function referenceFromFile(file,maximumLength=Infinity){
 const url=URL.createObjectURL(file);
 try{
  const image=new Image();image.src=url;
  await image.decode();
  if(!image.naturalWidth||!image.naturalHeight)throw Error('Choose a readable chart image.');
  const scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
  canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
  let referenceImage=canvas.toDataURL('image/webp',.92);
  for(let attempt=0;referenceImage.length>maximumLength&&attempt<5;attempt++){
   const smaller=document.createElement('canvas');
   smaller.width=Math.max(1,Math.round(canvas.width*.8));
   smaller.height=Math.max(1,Math.round(canvas.height*.8));
   smaller.getContext('2d').drawImage(canvas,0,0,smaller.width,smaller.height);
   canvas.width=smaller.width;canvas.height=smaller.height;
   canvas.getContext('2d').drawImage(smaller,0,0);
   referenceImage=canvas.toDataURL('image/webp',.82);
  }
  if(referenceImage.length>maximumLength)throw Error('The chart image is too large.');
  return {referenceImage,referenceName:file.name,...(Number.isFinite(maximumLength)?{referenceImageSize:{width:canvas.width,height:canvas.height}}:{})};
 }catch{throw Error('This reference image could not be read. Try a PNG, JPEG, WebP, or SVG image.')}
 finally{URL.revokeObjectURL(url)}
}
function syncReferenceChart(){
 const source=typeof state.referenceImage==='string'&&/^data:image\/(png|jpeg|webp);base64,/.test(state.referenceImage)?state.referenceImage:'';
 $('referenceEmpty').hidden=Boolean(source);
 $('referenceContent').hidden=!source;
 $('referenceFileName').textContent=state.referenceName||'Reference chart';
 if(displayedReference!==source){
  displayedReference=source;
  if(source){$('referencePreview').src=source;$('referenceLargePreview').src=source;}
  else{$('referencePreview').removeAttribute('src');$('referenceLargePreview').removeAttribute('src');}
 }
}
$('new').onclick=()=>{
 newProjectRequest++;
 $('createProject').disabled=false;
 $('newProjectForm').reset();
 $('newProjectName').value='Untitled project';
 $('newProjectStatus').textContent='';
 $('newProjectUploads').textContent='';
 $('newProjectDialog').querySelectorAll('.drop-status').forEach(node=>node.textContent='');
 $('newProjectDialog').showModal();
 $('newProjectName').focus();$('newProjectName').select();
};
$('cancelNewProject').onclick=()=>{newProjectRequest++;$('newProjectDialog').close()};
$('newProjectDialog').oncancel=()=>{newProjectRequest++};
$('newProjectDatasets').onchange=event=>{
 const names=[...event.target.files].map(file=>file.name);
 $('newProjectUploads').textContent=names.length?names.join(', '):'';
};
$('newProjectForm').onsubmit=async event=>{
 event.preventDefault();
 const button=$('createProject');
 if(button.disabled)return;
 const request=++newProjectRequest;
 const name=$('newProjectName').value.trim()||'Untitled project';
 const datasets=[...$('newProjectDatasets').files];
 const reference=$('newProjectReference').files[0];
 button.disabled=true;$('newProjectStatus').textContent=reference?'Preparing reference image…':'';
 try{
  const image=reference?await referenceFromFile(reference):{};
  if(request!==newProjectRequest||!$('newProjectDialog').open)return;
  assistantRequest?.abort();
  referenceRequest++;
  selectedChartObjects.clear();formulaDrafts.clear();selectedInfoBlocks.clear();
  openDeckProject({...initial,...image,infographic:$('newProjectMode').value==='infographic'?InfographicStudio.layout($('newProjectLayout').value):null,projectName:name,title:name,subtitle:'',headers:['Category','Value'],rows:[['Add a category',null]],source:'Custom data',link:''});
  $('prompt').value='';
  $('newProjectDialog').close();
  location.hash='studio';
  showRoute();
  selectStudioSection(reference?'referencePanel':state.infographic?'infographicPanel':'data');
  if(datasets.length)enqueueDatasets(datasets);
  notice('Project created.');
  $('floatingPrompt').focus({preventScroll:true});
 }catch(error){$('newProjectStatus').textContent=error.message}
 finally{if(request===newProjectRequest)button.disabled=false}
};
$('importReference').onclick=()=>selectStudioSection('referencePanel');
$('replaceReference').onclick=()=>$('referenceFile').click();
$('referenceFile').onchange=async event=>{
 const file=event.target.files[0];
 if(!file)return;
 const request=++referenceRequest,before=state;
 notice('Preparing reference image…');
 try{
  const reference=await referenceFromFile(file);
  if(request!==referenceRequest)return;
  if(state!==before)throw Error('The project changed while the image was loading. Import the reference again.');
  update(reference);
  selectStudioSection('referencePanel');
  notice('Reference image added.');
 }catch(error){notice(error.message)}
 finally{event.target.value=''}
};
$('viewReference').onclick=()=>$('referenceImageDialog').showModal();
$('closeReference').onclick=()=>$('referenceImageDialog').close();
$('removeReference').onclick=()=>{referenceRequest++;update({referenceImage:'',referenceName:''})};
$('traceReference').onclick=()=>{
 if(displayedReference)loadTraceSource(displayedReference);
};

function useCsv(text,source,link=''){update({...readCsv(text),source,link});selectStudioSection('preview');notice('Data applied.')}
$('apply').onclick=()=>{try{useCsv($('csv').value,'Custom data')}catch(e){notice(e.message)}};
$('urlForm').onsubmit=async e=>{e.preventDefault();const url=$('url').value;if(!/^https?:\/\//i.test(url)){notice('Enter an HTTP or HTTPS CSV URL.');return}const button=e.currentTarget.querySelector('button');button.disabled=true;notice('Fetching data…');try{const before=state;const csv=await (await fetchData(url)).text();if(state!==before)throw Error('The chart changed while the CSV was loading. Fetch it again to apply it.');useCsv(csv,'Imported CSV',url)}catch(err){notice(err instanceof TypeError?'This URL could not be fetched. Try a CSV host that permits browser requests.':err.message)}finally{button.disabled=false}};
$('csvPick').onclick=()=>$('csvFile').click();
$('csvFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;const before=state;try{const csv=await f.text();if(state!==before)throw Error('The chart changed while the CSV was loading. Import it again.');useCsv(csv,f.name)}catch(err){notice(err.message)}finally{e.target.value=''}};
$('projectPick').onclick=()=>pickProjectFile($('newProjectDialog'));
function projectFileData(project){
 const {headers,rows}=project;
 if(headers.every(value=>typeof value==='string')&&recoverableProject(project))return {headers,rows};
 const csv=[headers,...rows].map(row=>row.map(value=>'"'+String(value??'').replaceAll('"','""')+'"').join(',')).join('\n');
 return readCsv(csv);
}
function normalizeProjectFileSlide(project){
 if(!project||!Array.isArray(project.headers)||!Array.isArray(project.rows)||!chartTypes.includes(project.type)||!['color','background'].every(key=>colorHex(project[key])))throw Error('Choose a Chartform project JSON.');
 const data=projectFileData(project);
 const markers=Array.isArray(project.markers)?project.markers.filter(marker=>Number.isInteger(marker?.index)&&marker.index>=0&&marker.index<data.rows.length&&typeof marker.note==='string').slice(0,500):[];
 const overlays=Array.isArray(project.overlays)?project.overlays.filter(item=>item&&overlayKinds.includes(canonicalOverlayType(item.type))&&colorHex(item.color)&&[item.x,item.y,item.width,item.height].every(Number.isFinite)).slice(0,50).map(item=>item.type==='ellipse'?{...item,type:'oval'}:item):[];
 const infographic=project.source==='Recreated from a chart image'&&project.infographic
  ?{infographic:InfographicStudio.decodeReferenceLineBreaks(project.infographic)}:{};
 return {...project,...data,...infographic,markers,overlays,transparentBackground:project.transparentBackground===true,link:typeof project.link==='string'?project.link:''};
}
$('projectFile').onchange=async event=>{
 const input=event.target,file=input.files[0],original=state;
 if(!file)return;
 try{
  if(hasFormulaDrafts())throw Error('Apply or discard formula edits before opening a project');
  if(hasWorkingDataDraft())throw Error('Apply or discard data edits before opening a project');
   const project=JSON.parse(await file.text());
  if(state!==original||hasWorkingDataDraft()||hasFormulaDrafts())throw Error('Review your current chart edits before opening this project');
  openDeckProject(project,normalizeProjectFileSlide);
  const inAI=location.hash==='#ai';
  if(inAI){aiHasResult=true;aiChartDismissed=false;}
  if(inAI){renderAIChart();$('aiStatus').textContent='Project opened';}
  else{selectStudioSection('preview');notice('Project opened.');}
 }catch(error){
  if(location.hash==='#ai')$('aiStatus').textContent=error.message;
  else notice(error.message);
 }finally{input.value='';}
};
function normalizeStyle(value){
 if(!value||typeof value!=='object')return {};
 const enums={chartFont:Object.keys(chartFonts),type:chartTypes,motion:['none','build','reveal','fade','stagger'],motionTrigger:['automatic','click'],motionSequence:['elements','together'],motionDuration:['0.5','1','1.5','2','3','5'],dataLabelPosition:['auto','above','below','left','right','center','insideEnd','outsideEnd'],dataLabelContent:['value','category','categoryValue','seriesValue','share','runningTotal'],dataLabelSize:['auto','9','11','13','16','20'],dataLabelDensity:['auto','all'],legendPosition:['top','bottom','left','right']};
 return Object.fromEntries(styleKeys.flatMap(key=>{
  const item=value[key];
  if(Object.hasOwn(proportionFields,key)){
   const option=proportionSetting(item,...proportionFields[key]);
   return option===undefined?(item===''?[[key,'']]:[]):[[key,option]];
  }
  if(key==='motionKeyTime'||key==='motionKeyValue'){
   const number=Number(item);
   const min=key==='motionKeyTime'?1:0,max=key==='motionKeyTime'?99:100;
   return item!==undefined&&item!==''&&Number.isInteger(number)&&number>=min&&number<=max?[[key,String(number)]]:[];
  }
  if(['histogramMin','histogramMax','histogramBinCount','waterfallOpening'].includes(key))return item===''||item!=null&&Number.isFinite(Number(item))?[[key,String(item)]]:[];
  if(key==='heatmapLimit')return item===''||Number(item)>0&&Number(item)<=1e100?[[key,String(item)]]:[];
  if(key==='seriesColors'){
   if(!item||typeof item!=='object'||Array.isArray(item))return [];
   return [[key,Object.fromEntries(Object.entries(item).filter(([index,color])=>/^[1-7]$/.test(index)&&colorHex(color)))]];
  }
  const valid=key in enums?enums[key].includes(item):['baseCaption'].includes(key)?typeof item==='string'&&item.length<=60:['color','background'].includes(key)?typeof item==='string'&&/^#[0-9a-f]{6}$/i.test(item):typeof item==='boolean';
  return valid?[[key,item]]:[];
 }));
}
function saveStyles(next){
 localStorage.setItem('chartform-templates',JSON.stringify(next));
 templates=next;
 drawTemplates();
}
function drawTemplates(){
 $('templates').replaceChildren();
 $('exportStyles').disabled=!templates.length;
 const presets=[{name:'Editorial violet',style:{color:'#674ee5',background:'#ffffff',grid:true,legend:true}},{name:'Midnight teal',style:{color:'#55e0cc',background:'#151f35',grid:true,legend:true}},{name:'Print monochrome',style:{color:'#333645',background:'#ffffff',grid:false,legend:true}}];
 for(const preset of [...presets,...templates]){
  const button=document.createElement('button');
  button.className='template';
  button.textContent=preset.name;
  button.onclick=()=>{
   const style=normalizeStyle(preset.style);
   if($('presetScope').value==='appearance'){
    for(const key of Object.keys(style)){
     if(key==='type'||key.startsWith('motion'))delete style[key];
    }
   }
   update(style);
   notice('Applied '+preset.name+'.');
  };
  $('templates').append(button);
 }
}
$('saveTemplate').onclick=()=>{
 $('styleName').value='';
 $('styleSaveStatus').textContent='';
 $('styleDialog').showModal();
 $('styleName').focus();
};
$('cancelStyle').onclick=()=>$('styleDialog').close();
$('styleNameForm').onsubmit=event=>{
 event.preventDefault();
 const name=$('styleName').value.trim();
 if(!name){
  $('styleSaveStatus').textContent='Enter a style name.';
  $('styleName').focus();
  return;
 }
 const index=templates.findIndex(template=>template.name===name);
 const next=[...templates];
 const saved={name,style:normalizeStyle(state)};
 if(index<0)next.push(saved);
 else next[index]=saved;
 try{
  saveStyles(next);
  $('styleDialog').close();
  notice(index<0?'Style saved.':'Style updated.');
 }catch{
  $('styleSaveStatus').textContent='Could not save styles in this browser.';
 }
};
$('importStyle').onclick=()=>$('styleFile').click();
$('exportStyles').onclick=()=>download(JSON.stringify({format:'chartform-styles',version:1,templates},null,2),'application/json','json','chartform-styles');
$('styleFile').onchange=async e=>{
 const file=e.target.files[0];
 if(!file)return;
 try{
  if(file.size>250000)throw Error('Choose a style pack smaller than 250 KB.');
  const pack=JSON.parse(await file.text());
  if(pack.format!=='chartform-styles'||pack.version!==1||!Array.isArray(pack.templates)||!pack.templates.length||pack.templates.length>100)throw Error('Choose a valid Chartform style pack.');
  const imported=pack.templates.map(t=>{
   const name=typeof t?.name==='string'?t.name.trim().slice(0,80):'';
   const style=normalizeStyle(t?.style);
   if(!name||!Object.keys(style).length)throw Error('The style pack contains an invalid template.');
   return {name,style};
  });
  const merged=new Map([...templates,...imported].map(t=>[t.name,t]));
  if(merged.size>100)throw Error('This browser can store up to 100 imported styles.');
  saveStyles([...merged.values()]);
  notice('Imported '+imported.length+' styles.');
 }catch(error){notice(error.message)}finally{e.target.value=''}
};
$('imagePick').onclick=$('loadImage').onclick=()=>$('imageFile').click();
$('templateImageUpload').onclick=()=>{location.hash='ai';showRoute();$('aiPrompt').value='Recreate this infographic as editable blocks, charts and text. Preserve the facts and layout, and flag any estimates.';$('aiUploadDialog').showModal();return;
 $('imageFile').click();
};
$('closeTrace').onclick=()=>selectStudioSection('data');
function traceHint(){ $('traceHint').textContent=!imageUrl?'Choose an image to begin.':points.length===0?'Click the level of the top value.':points.length===1?'Click the level of the bottom value.':(points.length-2)+' data points selected.'}
function loadTraceSource(source){
 if(imageUrl?.startsWith('blob:'))URL.revokeObjectURL(imageUrl);
 imageUrl=source;points=[];
 location.hash='studio';
 const image=new Image();image.src=imageUrl;image.alt='Uploaded chart reference';
 image.onclick=event=>{
  const bounds=image.getBoundingClientRect(),x=(event.clientX-bounds.left)/bounds.width,y=(event.clientY-bounds.top)/bounds.height;
  if(points.length===1&&y-points[0].y<.01){$('traceHint').textContent='Choose a bottom point below the top point.';return}
  points.push({x,y});
  const dot=document.createElement('span');dot.className='dot';dot.style.left=x*100+'%';dot.style.top=y*100+'%';
  $('imageArea').append(dot);traceHint();
 };
 $('imageArea').replaceChildren(image);traceHint();selectStudioSection('trace');
}
$('imageFile').onchange=event=>{
 const file=event.target.files[0];
 if(file)loadTraceSource(URL.createObjectURL(file));
 event.target.value='';
};

$('clearTrace').onclick=()=>{points=[];$('imageArea').querySelectorAll('.dot').forEach(d=>d.remove());traceHint()};
$('applyTrace').onclick=()=>{const upper=$('upper').valueAsNumber,lower=$('lower').valueAsNumber;if(points.length<3||!Number.isFinite(upper)||!Number.isFinite(lower)||upper<=lower){$('traceHint').textContent='Enter a valid scale and select at least one data point.';return}const [top,bottom,...values]=points;const rows=values.sort((a,b)=>a.x-b.x).slice(0,500).map(({y},i)=>['Point '+(i+1),Number((upper+(lower-upper)*(y-top.y)/(bottom.y-top.y)).toPrecision(5))]);update({type:'line',xTitle:'',yTitle:'',title:'Recreated chart',subtitle:'Estimated values from image',headers:['Category','Value'],rows,source:'Manually traced image · approximate values',link:''});selectStudioSection('data');notice('Chart recreated. Rename categories in the Data Editor.')};
function download(content,type,ext,title=state.title){const url=URL.createObjectURL(content instanceof Blob?content:new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=(title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'chart')+'.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
let videoBusy=false,videoExportController=null,videoPreviewUrl=null;
function cancelVideoExport(){
 if(!videoBusy)return;
 videoExportController?.abort();$('cancelVideoExport').disabled=true;
 $('videoExportMessage').textContent='Cancelling export…';
}
$('cancelVideoExport').onclick=cancelVideoExport;
$('closeVideoExport').onclick=()=>$('videoExportDialog').close();
$('videoExportDialog').oncancel=event=>{if(videoBusy){event.preventDefault();cancelVideoExport()}};
$('videoExportDialog').onclose=()=>{
 $('videoExportPreview').pause();$('videoExportPreview').removeAttribute('src');$('videoExportPreview').load();
 if(videoPreviewUrl){URL.revokeObjectURL(videoPreviewUrl);videoPreviewUrl=null}
};
async function exportVideo(){
 if(videoBusy)return;
 if(typeof MediaRecorder!=='function'||typeof HTMLCanvasElement.prototype.captureStream!=='function'){
  notice('Video recording is unavailable in this browser. Try Animated SVG.');return;
 }
 const snapshot=state;
 const seconds=chartBuildDuration(snapshot);
 const finalHold=Number($('videoFinalHold').value);
 const buildPlan=chartBuildPlan(snapshot);
 const canvas=document.createElement('canvas');
 canvas.width=820;canvas.height=chartHeight(snapshot);
 const context=canvas.getContext('2d');
 const fps=24;
 let stream,recorder;
 videoBusy=true;
 const controller=videoExportController=new AbortController();
 let completed=false;
 $('videoExportHeading').textContent='Exporting video';
 $('videoExportMessage').textContent='Preparing the first frame…';
 $('videoExportProgress').value=0;$('videoExportProgress').hidden=false;
 $('videoExportPreview').hidden=true;$('closeVideoExport').hidden=true;
 $('cancelVideoExport').hidden=false;$('cancelVideoExport').disabled=false;
 $('videoExportDialog').showModal();
 $('exportVideo').disabled=true;
 notice('Rendering animation video. Keep this tab open.');
 try{
  async function draw(progress){
   controller.signal.throwIfAborted();
   const url=URL.createObjectURL(new Blob([svg(-1,snapshot,false,progress,false,buildPlan)],{type:'image/svg+xml'}));
   try{
    const image=new Image();
    image.src=url;
    await image.decode();
    controller.signal.throwIfAborted();
    context.clearRect(0,0,canvas.width,canvas.height);
    context.drawImage(image,0,0,canvas.width,canvas.height);
    $('videoExportProgress').value=Math.round(progress*100);
    $('videoExportMessage').textContent='Rendering '+Math.round(progress*100)+'% · '+seconds+' second animation';
   }finally{URL.revokeObjectURL(url)}
  }
  await draw(0);
  stream=canvas.captureStream(fps);
  const mimeType=['video/mp4','video/webm;codecs=vp9','video/webm'].find(type=>MediaRecorder.isTypeSupported(type));
  recorder=new MediaRecorder(stream,mimeType?{mimeType}:undefined);
  const chunks=[];
  recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
  const finished=new Promise(resolve=>{recorder.onstop=()=>resolve(new Blob(chunks,{type:recorder.mimeType}));recorder.onerror=()=>resolve(null)});
  recorder.start();
  const frameCount=Math.max(1,Math.ceil(seconds*fps));
  const frameInterval=1000/fps;
  for(let frame=1;frame<=frameCount;frame++){
   const frameStart=performance.now();
   await draw(frame/frameCount);
   // Slow rendering may extend playback, but every build remains in the recording.
   const remaining=frameInterval-(performance.now()-frameStart);
   if(remaining>0)await new Promise(resolve=>setTimeout(resolve,remaining));
  }
  if(finalHold)$('videoExportMessage').textContent='Holding the final frame for '+finalHold+' seconds';
  const holdUntil=performance.now()+Math.max(300,finalHold*1000);
  while(performance.now()<holdUntil){
   controller.signal.throwIfAborted();
   context.drawImage(canvas,0,0);
   await new Promise(resolve=>setTimeout(resolve,frameInterval));
  }
  controller.signal.throwIfAborted();
  if(recorder.state!=='inactive')recorder.stop();
  const blob=await finished;
  controller.signal.throwIfAborted();
  if(!blob?.size)throw Error('No video was recorded.');
  download(blob,blob.type,blob.type.startsWith('video/mp4')?'mp4':'webm',snapshot.title);
  completed=true;
  videoPreviewUrl=URL.createObjectURL(blob);
  $('videoExportPreview').src=videoPreviewUrl;$('videoExportPreview').hidden=false;
  $('videoExportHeading').textContent='Video exported';
  $('videoExportMessage').textContent='Video downloaded. Play the preview to review it.';
  $('videoExportProgress').hidden=true;$('cancelVideoExport').hidden=true;$('closeVideoExport').hidden=false;
  notice('Animation video downloaded.');
 }catch(error){notice(controller.signal.aborted?'Video export cancelled.':'Video export failed. Try Animated SVG.')}
 finally{
  if(recorder&&recorder.state!=='inactive')recorder.stop();
  stream?.getTracks().forEach(track=>track.stop());
  videoBusy=false;videoExportController=null;
  if(!completed)$('videoExportDialog').close();
  $('exportVideo').disabled=state.motion==='none'||state.motion==='build'&&!chartBuildPlan(state).steps;
 }
}
const galleryTypes={
 compare:[['bar','Column','Compare values across categories.'],['horizontal','Horizontal bar','Leave room for longer category names.'],['lollipop','Lollipop','Compare values against a single baseline.'],['radar','Radar','Compare several measures on a shared scale.'],['funnel','Funnel','Show how volume changes through a sequence.']],
 trend:[['line','Line','Follow changes across ordered categories.'],['step','Step line','Show changes that take effect at specific points.'],['area','Area','Emphasize how values build and fall over time.']],
 parts:[['donut','Donut','Compare shares and show the total.'],['pie','Pie','Show each category as a share of the total.'],['treemap','Treemap','Compare shares using rectangle area.']],
 distribution:[['histogram','Histogram','Group first-series values into intervals.'],['box','Box and whisker','Compare quartiles and outliers across series.']],
 relationship:[['scatter','Scatter','Compare numeric values against the first column.'],['heatmap','Heatmap','Find patterns across several numeric series.']],
};
function drawChartGallery(){
 const purpose=$('chartPurpose').value;
 const values=state.rows.map(row=>row[1]).filter(Number.isFinite);
 const warning=purpose==='parts'&&(!values.some(value=>value>0)||values.some(value=>value<0))?
  'Pie and donut need nonnegative first-series values and a positive total.':'';
 $('galleryHint').textContent=warning||(purpose==='relationship'?'Scatter uses equal spacing when the first column contains category labels.':'');
 const fragment=document.createDocumentFragment();
 for(const [type,name,description] of galleryTypes[purpose]){
  const button=document.createElement('button');
  button.type='button';
  button.className='gallery-chart';
  button.disabled=Boolean(warning);
  const title=document.createElement('strong');
  title.textContent=name;
  const note=document.createElement('span');
  note.textContent=description;
  const graphic=document.createElement('span');
  graphic.setAttribute('aria-hidden','true');
  graphic.innerHTML=svg(-1,{...state,type});
  button.append(title,graphic,note);
  button.onclick=()=>{
   update({type});
   selectStudioSection('preview');
   $('chartGallery').close();
  };
  fragment.append(button);
 }
 $('galleryCards').replaceChildren(fragment);
}
$('browseCharts').onclick=()=>{
 drawChartGallery();
 $('chartGallery').showModal();
};
$('chartPurpose').onchange=drawChartGallery;
function chartDataTable(project,{sortable=true}={}){
 const display=value=>!sortable&&typeof value==='number'?chartNumber(value,project):value;
 const headings=project.headers.map((value,index)=>'<th scope="col">'+(sortable?'<button type="button" data-sort-column="'+index+'">'+escape(value)+'</button>':escape(value))+'</th>').join('');
 const row=([category,...values])=>'<tr><th scope="row">'+escape(category)+'</th>'+
  values.map(value=>value==null||value===''?'<td data-missing><span aria-label="Missing value" title="Missing value">—</span></td>':'<td>'+escape(display(value))+'</td>').join('')+'</tr>';
 const rows=project.rows.map(row).join('');
 const footer=project.footer?'<tfoot>'+row(project.footer)+'</tfoot>':'';
 return '<table><caption>'+escape(project.title||'Chart data')+'</caption><thead><tr>'+headings+
  '</tr></thead><tbody>'+rows+'</tbody>'+footer+'</table>';
}
function waterfallBalances(rows,opening){
 let balance=opening??0;
 return rows.map(([name,value])=>{
  const from=balance,missing=!Number.isFinite(value);
  if(!missing)balance+=value;
  return {name,from,to:balance,value:missing?null:value,missing};
 });
}
function chartValuesWithRunningBalance(project){
 const charts=project.infographic?.blocks.filter(block=>block.kind==='chart');
 if(charts?charts.length!==1||charts[0].chartType!=='waterfall':project.type!=='waterfall')return project;
 const column=charts?InfographicStudio.panelColumns(project,charts[0])[0]||1:1;
 const values=project.rows.map(row=>row[column]);
 const hasGaps=values.some(value=>!Number.isFinite(value));
 const base=hasGaps?'Recorded running total':'Running total';
 const header=project.headers.includes(base)?base+' ('+project.headers[column]+')':base;
 const balances=waterfallBalances(project.rows.map((row,index)=>[row[0],values[index]]),waterfallOpeningValue(charts?chartDataForPanel(project,charts[0]):project));
 return {...project,headers:[...project.headers,header],
  rows:project.rows.map((row,index)=>[...row,!balances[index].missing&&Number.isFinite(balances[index].to)?balances[index].to:null])};
}
function chartValuesWithDerivedColumns(project){
 const chart=singleChartDataProject(project);
 const fits=chart?.scatterResiduals?scatterTrendFits(chart):[];
 if(!fits.length)return chartValuesWithRunningBalance(project);
 const round=value=>Number(value.toPrecision(12));
 return {...project,headers:[...project.headers,...fits.flatMap(fit=>[fit.name+' · fitted',fit.name+' · residual'])],
  rows:project.rows.map((row,index)=>[...row,...fits.flatMap(fit=>{
   const observation=chart.rows[index];
   const residual=scatterResidual(fit,Number(observation[0]),observation[fit.index+1]);
   return residual?[round(residual.fitted),round(residual.difference)]:[null,null];
  })])};
}
function distributionTable(table,{kind,note,unit,filename,downloadLabel,filter}){
 const filterMarkup=filter?'<label>'+escape(filter.label)+' <select data-detail-filter data-filter-column="'+filter.column+'"><option value="">'+escape(filter.all)+'</option>'+
  filter.options.map(option=>'<option>'+escape(option)+'</option>').join('')+'</select></label>':'';
 return '<details class="'+kind+'-table"><summary>'+escape(table.title)+'</summary><p>'+escape(note)+'</p>'+
  '<div data-chart-data-search data-count-unit="'+unit+'" data-download-name="'+filename+'"><label>Find a '+unit+' <input type="search" autocomplete="off"></label>'+filterMarkup+'<p data-match-count role="status"></p>'+
  '<button type="button" data-download-visible>Download '+escape(downloadLabel??(unit==='series'?'summary':'bins'))+' (CSV)</button><div class="table-wrap">'+chartDataTable(table)+'</div></div></details>';
}
function chartDistributionTable(project){
 const panels=project.infographic?.blocks.filter(block=>block.kind==='chart');
 if(panels?.length>1)return panels.map((block,index)=>{
  if(!['box','histogram','waterfall'].includes(block.chartType))return '';
  const panel=block.title||'Chart '+(index+1);
  const slug=panel.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60);
  return distributionTablesForChart(chartDataForPanel(project,block),panel+' · ',['panel',index+1,slug].filter(Boolean).join('-')+'-');
 }).join('');
 return distributionTablesForChart(singleChartDataProject(project));
}
function distributionTablesForChart(chart,prefix='',filePrefix=''){
 if(chart?.type==='waterfall'){
  const opening=waterfallOpeningValue(chart);
  const balances=waterfallBalances(chart.rows,opening);
  const missing=balances.filter(step=>step.missing).length;
  const hasBalance=opening!==null||missing<balances.length;
  const closing=hasBalance?(balances.at(-1)?.to??opening):null;
  const finite=value=>Number.isFinite(value)?value:null;
  const table={title:prefix+'Waterfall reconciliation',headers:[chart.headers[0],chart.headers[1],'Balance before','Balance after','Status'],
   rows:balances.map(({name,value,from,to,missing})=>[name,value,hasBalance?finite(from):null,hasBalance?finite(to):null,
    missing?'Missing change':!Number.isFinite(to)?'Balance overflow':value===0?'Zero change':value>0?'Increase':'Decrease']),
   footer:[missing?'Recorded closing balance':'Closing balance',null,null,finite(closing),missing+' missing '+(missing===1?'change':'changes')]};
  const note=(opening===null?'':'Opening balance: '+opening+' · ')+(missing?'Recorded closing balance: ':'Closing balance: ')+(finite(closing)??'Unavailable')+
   (missing?' · '+missing+' missing '+(missing===1?'change':'changes')+(hasBalance?'. The balance carries forward across missing rows.':'.'):'');
  return distributionTable(table,{kind:'waterfall-reconciliation',unit:'step',filename:filePrefix+'waterfall-reconciliation.csv',downloadLabel:'reconciliation',note,
   filter:{label:'Change status',all:'All statuses',column:4,options:['Increase','Decrease','Zero change','Missing change',...(hasBalance&&!Number.isFinite(closing)?['Balance overflow']:[])]}});
 }
 if(chart?.type==='box'){
  const series=chart.headers.slice(1).map((name,index)=>({name,stats:chartBoxStatistics(chart.rows.map(row=>row[index+1]))}));
  const table={title:prefix+'Box plot summary',headers:['Series','Count','Missing','Q1','Median','Q3','Lower whisker','Upper whisker','Flagged values'],
   rows:series.map(({name,stats})=>stats?[name,stats.count,stats.missing,stats.q1,stats.median,stats.q3,stats.low,stats.high,stats.outliers.length]:
    [name,0,chart.rows.length,null,null,null,null,null,0])};
  const flagged={title:prefix+'Flagged observations',headers:[chart.headers[0],'Series','Value','Fence crossed','Source row'],
   rows:series.flatMap(({name,stats})=>(stats?.outliers??[]).map(({index,value})=>[
    chart.rows[index][0],name,value,value<stats.low?'Lower':'Upper',index+1
   ]))};
  return distributionTable(table,{kind:'box-summary',unit:'series',filename:filePrefix+'box-plot-summary.csv',note:'Whiskers end at the most extreme observations within 1.5 × IQR fences. The quartiles use linear interpolation.'})+
   (flagged.rows.length?distributionTable(flagged,{kind:'box-outlier',unit:'observation',filename:filePrefix+'box-plot-flagged-observations.csv',downloadLabel:'flagged observations',
    note:'Source row numbers count data rows from 1, excluding the header.',filter:{label:'Fence crossed',all:'Either fence',column:3,options:['Lower','Upper']}}):'');
 }
 if(chart?.type!=='histogram')return '';
 const {bins,included,excluded}=histogramBins(chart,chart.rows.map(row=>row[1]).filter(Number.isFinite));
 if(!bins.length)return '';
 const table={title:prefix+'Histogram bins',headers:['Bin','Lower bound','Upper bound','Count','Share (%)'],
  rows:bins.map(({lower,upper,count},index)=>[String(index+1),lower,upper,count,included?Number((100*count/included).toPrecision(12)):null])};
 return distributionTable(table,{kind:'histogram-bin',unit:'bin',filename:filePrefix+'histogram-bins.csv',
  note:included+' in range · '+excluded+' outside. Each bin includes its lower bound. The last bin also includes its upper bound.'});
}
function searchableChartData(project,view={}){
 const available=value=>value!=null&&value!=='';
 const count=project.rows.length;
 const complete=project.rows.filter(row=>row.slice(1).every(available)).length;
 const coverage=complete<count?'<details class="chart-coverage"><summary>Data coverage · '+complete+' of '+count+' categories complete</summary>'+
  '<ul>'+project.headers.slice(1).map((name,index)=>{
   const populated=project.rows.filter(row=>available(row[index+1])).length;
   return '<li>'+escape(name)+': '+populated+' of '+count+' categories</li>';
  }).join('')+'</ul></details>':'';
 return '<div data-chart-data-search data-initial-query="'+escape(view.query||'')+'" data-initial-coverage="'+escape(view.coverage||'all')+'" data-initial-sort="'+(view.column??'')+'" data-initial-direction="'+escape(view.direction||'')+'">'+coverage+scatterFitSummary(project)+'<label>Find a category <input type="search" autocomplete="off"></label>'+
  (coverage?'<label>Category coverage <select data-coverage-filter><option value="all">All categories</option><option value="complete">Complete categories</option><option value="missing">Categories with missing values</option></select></label>':'')+
  '<p data-match-count role="status"></p><button type="button" data-download-visible>Download visible rows (CSV)</button><div class="table-wrap">'+chartDataTable(chartValuesWithDerivedColumns(project))+'</div></div>'+chartDistributionTable(project);
}
function bindChartDataSearch(root,encodeCsv){
 const input=root.querySelector('input'),count=root.querySelector('[data-match-count]');
 const rows=Array.from(root.querySelectorAll('tbody tr'));
 const coverageFilter=root.querySelector('[data-coverage-filter]');
 const downloadVisible=root.querySelector('[data-download-visible]');
 const detailFilter=root.querySelector('[data-detail-filter]');
 const filterColumn=Number(detailFilter?.dataset.filterColumn);
 const gaps=rows.map(row=>Boolean(row.querySelector('[data-missing]')));
 const normalize=value=>value.toLocaleLowerCase().normalize('NFD').replace(/\p{Mark}/gu,'');
 const categories=rows.map(row=>normalize(row.querySelector('th').textContent));
 const update=()=>{
  const words=normalize(input.value).trim().split(/\s+/).filter(Boolean);
  const coverage=coverageFilter?.value||'all';
  const detail=detailFilter?.value||'';
  let matches=0;
  rows.forEach((row,index)=>{
   const matchesCoverage=coverage==='all'||gaps[index]===(coverage==='missing');
   const matchesDetail=!detail||row.cells[filterColumn]?.textContent===detail;
   row.hidden=!matchesCoverage||!matchesDetail||!words.every(word=>categories[index].includes(word));
   if(!row.hidden)matches++;
  });
  downloadVisible.disabled=matches===0;
  if(footer)footer.hidden=matches!==rows.length;
  const unit=root.dataset.countUnit==='bin'?'bins':root.dataset.countUnit==='series'?'series':root.dataset.countUnit==='observation'?'observations':root.dataset.countUnit==='step'?'steps':'categories';
  count.textContent=(words.length||coverage!=='all'||detail?matches+' of ':'')+rows.length+' '+unit;
 };
 const tableBody=root.querySelector('tbody');
 const footer=root.querySelector('tfoot');
 const headings=Array.from(root.querySelectorAll('[data-sort-column]'));
 const collator=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
 const sort=(column,direction)=>{
  const ordered=rows.slice().sort((a,b)=>{
   const leftCell=a.cells[column],rightCell=b.cells[column];
   const left=leftCell.hasAttribute('data-missing')?'':leftCell.textContent.trim(),right=rightCell.hasAttribute('data-missing')?'':rightCell.textContent.trim();
   if(!left||!right)return Number(!left)-Number(!right);
   const numeric=column>0&&Number.isFinite(Number(left))&&Number.isFinite(Number(right));
   const difference=numeric?Number(left)-Number(right):collator.compare(left,right);
   return direction==='ascending'?difference:-difference;
  });
  tableBody.append(...ordered);
  headings.forEach((button,index)=>{
   const header=button.parentElement;
   if(index===column)header.setAttribute('aria-sort',direction);
   else header.removeAttribute('aria-sort');
  });
 };
 headings.forEach((button,column)=>button.addEventListener('click',()=>{
  const current=button.parentElement.getAttribute('aria-sort');
  sort(column,current==='ascending'?'descending':current==='descending'?'ascending':column?'descending':'ascending');
 }));
 downloadVisible.addEventListener('click',()=>{
  const columns=headings.map(button=>button.textContent);
  const visibleRows=Array.from(tableBody.rows).filter(row=>!row.hidden);
  if(!visibleRows.length)return;
  if(footer&&visibleRows.length===tableBody.rows.length)visibleRows.push(...footer.rows);
  const records=visibleRows.map(row=>Array.from(row.cells,cell=>cell.hasAttribute('data-missing')?'':cell.textContent));
  const url=URL.createObjectURL(new Blob([encodeCsv(columns,records)],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');
  link.href=url;
  link.download=root.dataset.downloadName||'chart-visible-rows.csv';
  root.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 });
 input.value=root.dataset.initialQuery||'';
 if(coverageFilter)coverageFilter.value=root.dataset.initialCoverage||'all';
 const {initialSort,initialDirection}=root.dataset;
 if(initialSort&&headings[Number(initialSort)]&&['ascending','descending'].includes(initialDirection))sort(Number(initialSort),initialDirection);
 input.addEventListener('input',update);
 coverageFilter?.addEventListener('change',update);
 detailFilter?.addEventListener('change',update);
 update();
}
function chartTableView(container){
 container=container.querySelector('[data-chart-data-search]')||container;
 const sorted=container.querySelector('th[aria-sort]');
 const column=sorted?.querySelector('[data-sort-column]')?.dataset.sortColumn;
 return {
  query:container.querySelector('input')?.value||'',
  coverage:container.querySelector('[data-coverage-filter]')?.value||'all',
  column:column===undefined?null:Number(column),
  direction:sorted?.getAttribute('aria-sort')||''
 };
}
function renderSearchableChartData(container,project){
 const view=chartTableView(container);
 const coverageOpen=container.querySelector('.chart-coverage')?.open||false;
 container.innerHTML=searchableChartData(project,view);
 const root=container.firstElementChild;
 const coverage=root.querySelector('.chart-coverage');
 if(coverage)coverage.open=coverageOpen;
 for(const table of container.querySelectorAll('[data-chart-data-search]'))bindChartDataSearch(table,spreadsheetCsv);
}
let tableRows,tableHeaders,tableTitle;
function renderChartValues(){
 const project=previewProject();
 if(tableRows===project.rows&&tableHeaders===project.headers&&tableTitle===project.title)return;
 renderSearchableChartData($('chartValuesTable'),project);
 tableRows=project.rows;
 tableHeaders=project.headers;
 tableTitle=project.title;
}

function renderBuildCue(output,plan,completed,together,showNext){
 const upcoming=showNext&&completed<plan.steps?plan.tracks.find(track=>track.enabled&&track.step===completed):null;
 const count=completed+' / '+plan.steps+' complete';
 const cue=upcoming?' · Next: '+(together?'All animated elements':upcoming.name):'';
 if(output.textContent===count+cue)return;
 const counter=document.createElement('strong');
 counter.textContent=count;
 output.replaceChildren(counter);
 if(cue){
  const upcomingText=document.createElement('span');
  upcomingText.textContent=cue;
  output.append(upcomingText);
 }
}
function exportBuildControls(project){
 const plan=chartBuildPlan(project),key=motionKey(project),duration=Math.max(.5,Math.min(5,Number(project.motionDuration)||1.5));
 const safe=value=>JSON.stringify(value).replaceAll('<',String.fromCharCode(92)+'u003c');
 const script=[chartBuildFraction,applyChartBuildPlan,renderBuildCue].map(fn=>fn.toString()).join('\n')+`
 const plan=${safe(plan)},easing=${safe(key)},root=document.querySelector('svg');
 const next=document.getElementById('next'),previous=document.getElementById('previous');
 const restart=document.getElementById('restart'),full=document.getElementById('full');
 const scrubber=document.getElementById('buildStep');
 scrubber.max=plan.steps;
 scrubber.disabled=!plan.steps;
 scrubber.oninput=()=>settle(Number(scrubber.value));
 const status=document.getElementById('buildStatus');
 let step=0,request=null;
 function show(progress){applyChartBuildPlan(root,plan,progress,easing)}
 function settle(target){
  if(request!==null)cancelAnimationFrame(request);
  request=null;
  step=target;
  scrubber.value=step;
  scrubber.setAttribute('aria-valuetext',step+' of '+plan.steps+' steps complete');
  show(plan.steps?step/plan.steps:1);
  previous.disabled=step===0;
  next.disabled=step>=plan.steps;
  renderBuildCue(status,plan,step,${project.motionSequence==='together'},true);
 }
 function back(){if(step>0)settle(step-1)}
 function advance(){
  if(request!==null||step>=plan.steps)return;
  const target=step+1;
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){settle(target);return}
  const from=step/plan.steps,to=target/plan.steps;
  let started;
  next.disabled=true;
  previous.disabled=true;
  function frame(now){
   started??=now;
   const fraction=Math.min(1,(now-started)/${duration*1000});
   if(fraction===1){settle(target);return}
   show(from+(to-from)*fraction);
   request=requestAnimationFrame(frame);
  }
  request=requestAnimationFrame(frame);
 }
 next.onclick=advance;
 previous.onclick=back;
 restart.onclick=()=>settle(0);
 full.onclick=()=>settle(plan.steps);
 root.onclick=advance;
 root.setAttribute('tabindex','0');
 root.setAttribute('aria-describedby','buildShortcuts');
 root.onkeydown=event=>{
  if(![' ','ArrowRight','ArrowLeft'].includes(event.key))return;
  event.preventDefault();
  if(event.repeat)return;
  if(event.key==='ArrowLeft')back();
  else advance();
 };
 settle(0);`;
 return '<div class="presentation-controls"><button id="previous">Previous step</button><button id="next">Next element</button><button id="restart">Restart</button><button id="full">Show full chart</button><label>Build step <input id="buildStep" type="range" min="0" max="0" value="0"></label><span id="buildStatus" role="status"></span></div><p id="buildShortcuts" hidden>With the chart focused, press Space or Right Arrow to advance, or Left Arrow to go back. Use the Build step slider to jump to a step.</p><script>'+script+'</script>';
}
let presentationBuildRequest=null,presentationBuildProject=null,presentationBuildPlan=null,presentationBuildStep=0;
function stopPresentationBuild(){if(presentationBuildRequest!==null)cancelAnimationFrame(presentationBuildRequest);presentationBuildRequest=null}
function drawPresentationBuild(progress){applyChartBuildPlan($('presentationBuildCanvas'),presentationBuildPlan,progress,motionKey(presentationBuildProject))}
const previousPresentationButton=document.createElement('button');
previousPresentationButton.type='button';
previousPresentationButton.textContent='Previous step';
$('presentationBuildNext').before(previousPresentationButton);
const presentationStepLabel=document.createElement('label');
presentationStepLabel.textContent='Build step ';
const presentationStepInput=document.createElement('input');
presentationStepInput.type='range';
presentationStepInput.min='0';
presentationStepInput.oninput=()=>settlePresentationBuild(Number(presentationStepInput.value));
presentationStepLabel.append(presentationStepInput);
$('presentationBuildStatus').before(presentationStepLabel);
function settlePresentationBuild(step){
 stopPresentationBuild();
 presentationBuildStep=step;
 const total=presentationBuildPlan.steps;
 presentationStepInput.max=total;
 presentationStepInput.disabled=!total;
 presentationStepInput.value=step;
 presentationStepInput.setAttribute('aria-valuetext',step+' of '+total+' steps complete');
 drawPresentationBuild(total?step/total:1);
 previousPresentationButton.disabled=step===0;
 $('presentationBuildNext').disabled=step>=total;
 renderBuildCue($('presentationBuildStatus'),presentationBuildPlan,step,presentationBuildProject.motionSequence==='together',true);
}
function resetPresentationBuild(){settlePresentationBuild(0)}
function previousPresentationBuild(){
 if(presentationBuildRequest===null&&presentationBuildStep>0)settlePresentationBuild(presentationBuildStep-1);
}
function nextPresentationBuild(){
 if(presentationBuildRequest!==null||presentationBuildStep>=presentationBuildPlan.steps)return;
 const target=presentationBuildStep+1;
 if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){settlePresentationBuild(target);return}
 const from=presentationBuildStep/presentationBuildPlan.steps,to=target/presentationBuildPlan.steps;
 const duration=Math.max(.5,Math.min(5,Number(presentationBuildProject.motionDuration)||1.5))*1000;
 let start;
 previousPresentationButton.disabled=true;
 $('presentationBuildNext').disabled=true;
 function frame(now){
  start??=now;const fraction=Math.min(1,(now-start)/duration);drawPresentationBuild(from+(to-from)*fraction);
  if(fraction<1)presentationBuildRequest=requestAnimationFrame(frame);
  else settlePresentationBuild(target);
 }
 presentationBuildRequest=requestAnimationFrame(frame);
}
$('presentElementBuild').onclick=()=>{
 if(!chartBuildPlan(state).steps)return;
 pauseMotion();stopPlayback();
 presentationBuildProject={...state,motion:'build'};presentationBuildPlan=chartBuildPlan(presentationBuildProject);
 $('buildPresentationHeading').textContent=state.title||'Chart presentation';
 $('presentationBuildCanvas').innerHTML=svg(-1,presentationBuildProject,false,0);
 resetPresentationBuild();$('buildPresentationDialog').showModal();$('presentationBuildCanvas').focus();
};
$('presentationBuildNext').onclick=nextPresentationBuild;
$('presentationBuildRestart').onclick=resetPresentationBuild;
previousPresentationButton.onclick=previousPresentationBuild;
$('presentationBuildFull').onclick=()=>settlePresentationBuild(presentationBuildPlan.steps);
$('closeBuildPresentation').onclick=()=>$('buildPresentationDialog').close();
$('buildPresentationDialog').onclose=()=>{stopPresentationBuild();$('presentationBuildCanvas').replaceChildren()};
$('presentationBuildCanvas').onclick=nextPresentationBuild;
$('presentationBuildCanvas').onkeydown=event=>{
 if(![' ','ArrowRight','ArrowLeft'].includes(event.key))return;
 event.preventDefault();
 if(event.repeat)return;
 if(event.key==='ArrowLeft')previousPresentationBuild();
 else nextPresentationBuild();
};
function exportAnalysisDetails(audit){
 if(!audit || !Array.isArray(audit.sources) || !Array.isArray(audit.columns) || !Array.isArray(audit.groups))return '';
 const method=audit.operation+' '+(audit.measure||'rows')+' by '+audit.group+
  (audit.join?' · joined on '+audit.join:'');
 const coverage=analysisCoverage(audit);
 const headers=audit.columns.map((name,index)=>
  '<th scope="col">'+escape(index?name+' · n':name)+'</th>').join('');
 const rows=audit.groups.map(row=>'<tr>'+row.map((value,index)=>
  index?'<td>'+escape(value)+'</td>':'<th scope="row">'+escape(value)+'</th>').join('')+'</tr>').join('');
 return '<details><summary>Sources and calculation</summary><p>'+escape(method)+'</p>'+
  '<ul>'+audit.sources.map(source=>'<li>'+escape(source)+'</li>').join('')+'</ul>'+
  (coverage?'<p>'+escape(coverage)+'</p>':'')+
  '<div class="table-wrap"><table><caption>Contributing source rows</caption><thead><tr>'+
  headers+'</tr></thead><tbody>'+rows+'</tbody></table></div></details>';
}
function exportHtml(project,view={}){
 const source=safeChartSources(project).length?escape(project.source||''):'';
 const clickBuild=project.motion==='build'&&project.motionTrigger==='click';
 return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">'+
  '<title>'+escape(project.title)+'</title><style>body{font:16px/1.5 system-ui;margin:24px auto;max-width:850px;padding:0 12px}'+
  '#graphic{overflow:auto}#graphic>svg{display:block;max-width:100%;height:auto}#fullSize:checked~#graphic>svg{max-width:none}main>label{display:inline-block;margin:0 0 8px 4px}summary{cursor:pointer;padding:8px 0}.table-wrap{overflow:auto}'+
  'table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}th,td{text-align:center;padding:6px 10px;border-bottom:1px solid #bbb}'+
  '.presentation-controls{box-sizing:border-box;background:Canvas;color:CanvasText;border:1px solid currentColor;border-radius:6px;padding:max(.75rem,env(safe-area-inset-top)) max(.75rem,env(safe-area-inset-right)) max(.75rem,env(safe-area-inset-bottom)) max(.75rem,env(safe-area-inset-left))}.presentation-controls :is(button,input){min-height:44px;max-width:100%}.presentation-controls label{display:flex;align-items:center;flex-wrap:wrap;gap:.5rem;max-width:100%}.presentation-controls :focus-visible{outline:3px solid currentColor;outline-offset:2px}.presentation-controls button:disabled{border-style:dashed}#buildStatus{flex:1 1 14rem;min-width:0;max-width:65ch;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}'+
  'caption{text-align:center}[data-sort-column]{padding:2px 4px;background:transparent;border:0;color:inherit;text-decoration:underline;cursor:pointer}th[aria-sort=ascending] button:after{content:" ↑"}th[aria-sort=descending] button:after{content:" ↓"}.presentation-controls{display:flex;gap:10px;align-items:center;flex-wrap:wrap}button{font:inherit;padding:8px 12px}</style><main><input id="fullSize" type="checkbox"><label for="fullSize">Show chart at full size</label><div id="graphic" tabindex="0" aria-label="Chart preview">'+svg(-1,project,!clickBuild,clickBuild?0:null)+'</div>'+(clickBuild?exportBuildControls(project):'')+(source?'<p>'+source+'</p>':'')+ safeChartSources(project).map(s=>'<p><a href="'+escape(s.url)+'">'+escape(s.title)+'</a></p>').join('')+
  '<details'+(view.query||view.coverage&&view.coverage!=='all'||view.column!=null?' open':'')+'><summary>View chart data</summary>'+searchableChartData(project,view)+'</details><script>document.querySelectorAll("[data-chart-data-search]").forEach(root=>('+bindChartDataSearch.toString()+')(root,'+spreadsheetCsv.toString()+'))</script>'+exportAnalysisDetails(project.queryAudit)+(project.infographic?InfographicStudio.exportRuntime(project):'')+'</main></html>';
}
function chartPng(project){return svgPng(svg(-1,project))}
function svgPng(markup,scale=2){
 return new Promise((resolve,reject)=>{
  const image=new Image();
  const source=URL.createObjectURL(new Blob([markup],{type:'image/svg+xml'}));
  image.onerror=()=>{
   URL.revokeObjectURL(source);
   reject(Error('Could not render the chart.'));
  };
  image.onload=()=>{
   try{
    const canvas=document.createElement('canvas');
    canvas.width=image.naturalWidth*scale;
    canvas.height=image.naturalHeight*scale;
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Could not create a PNG.')),'image/png');
   }catch(error){reject(error)}
   finally{URL.revokeObjectURL(source)}
  };
  image.src=source;
 });
}
$('transparentExport').onchange=refreshExportPreview;
function exportAppearance(project){return {...project,transparentBackground:$('transparentExport').checked}}
let exportDownloadUrls=[];
function refreshExportPreview(){
 const project=exportAppearance(state),markup=svg(-1,project),animatedMarkup=svg(-1,project,true);
 const replay=$('replayExportMotion');
 replay.hidden=animatedMarkup===markup;
 replay.onclick=()=>{$('exportPreviewGraphic').innerHTML=animatedMarkup;};
 $('exportPreviewGraphic').innerHTML=markup;
 $('exportPreviewCaption').textContent=project.transparentBackground?'Transparent preview of current slide':'Current slide preview';
 const count=window.ChartformDeck.getSlideCount();
 $('exportSlides').textContent=count===1?'Full project · 1 slide':'Full project · '+count+' slides';
 for(const url of exportDownloadUrls)URL.revokeObjectURL(url);exportDownloadUrls=[];
 for(const link of $('exports').querySelectorAll('a[data-export]')){
  const format=link.dataset.export,content=format==='animated.svg'?animatedMarkup:markup;
  const url=URL.createObjectURL(new Blob([content],{type:'image/svg+xml'}));exportDownloadUrls.push(url);link.href=url;
  link.download=(state.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'chart')+'.'+format;
 }
}
const exportDraftNotice=document.createElement('div');
exportDraftNotice.className='export-draft-notice';
const exportDraftMessage=document.createElement('p');
exportDraftMessage.textContent='This export uses the last applied data. Apply your spreadsheet draft to include those edits.';
const exportDraftReturn=document.createElement('button');
exportDraftReturn.type='button';
exportDraftReturn.textContent='Review draft';
exportDraftReturn.onclick=()=>{
 $('exports').close();
 $('applySheet').focus();
};
exportDraftNotice.append(exportDraftMessage,exportDraftReturn);
const exportHeading=$('exportHeading');
(exportHeading.closest('.dialog-header')||exportHeading).after(exportDraftNotice);
$('export').onclick=()=>{
 if(hasFormulaDrafts()){notice('Apply or discard formula edits before exporting');return;}
 exportDraftNotice.hidden=!hasWorkingDataDraft();
 $('transparentExport').checked=state.transparentBackground===true;
 refreshExportPreview();
 $('exportStatus').textContent='';
 $('exports').showModal();
};
$('copyChartImage').onclick=async()=>{
 const button=$('copyChartImage'),status=$('exportStatus');
 if(!navigator.clipboard?.write||typeof ClipboardItem!=='function'){
  status.textContent='Image copying is unavailable here. Download the PNG instead.';
  return;
 }
 button.disabled=true;
 status.textContent='Preparing image…';
 let png;
 try{
  png=chartPng(exportAppearance(state));
  await navigator.clipboard.write([new ClipboardItem({'image/png':png})]);
  status.textContent='Chart copied. Paste it into your presentation or document.';
 }catch{
  // Some browsers reject the clipboard operation before consuming the image promise.
  if(png)void png.catch(()=>{});
  status.textContent='Could not copy the chart. Download the PNG instead.';
 }finally{button.disabled=false}
};
const deckExportButtons=$('exports').querySelectorAll('button[data-export="pptx"],button[data-export="pdf"]');
for(const button of deckExportButtons)button.onclick=async()=>{
 const format=button.dataset.export,status=$('exportStatus'),label=format==='pptx'?'PowerPoint':'PDF';
 const title=state.projectName||state.title;
 deckExportButtons.forEach(item=>item.disabled=true);
 status.textContent='Preparing '+label+'…';
 try{
  const slides=window.ChartformDeck.getSlides();
  const exporter=window.ChartformDeckExport;
  const file=format==='pptx'?await exporter.powerPoint(slides,title):await exporter.pdf(slides,title,svgPng);
  download(file,file.type,format,title);
  status.textContent=label+' download started.';
 }catch{
  status.textContent='Could not export '+label+'. Try again.';
 }finally{
  deckExportButtons.forEach(item=>item.disabled=false);
 }
};
$('exportVideo').onclick=()=>{$('exports').close();void exportVideo();};
$('exports').querySelector('button[data-export="png"]').onclick=async()=>{
 const project=exportAppearance(state);
 $('exports').close();
 try{download(await chartPng(project),'image/png','png',project.title)}
 catch{notice('PNG export failed. Try exporting as SVG.')}
};
const chartExplorer=$('chart');
const chartReadout=$('chartReadout');
const changeNumber=new Intl.NumberFormat(undefined,{maximumSignificantDigits:8,signDisplay:'exceptZero'});
const changePercent=new Intl.NumberFormat(undefined,{style:'percent',maximumFractionDigits:1,signDisplay:'exceptZero'});
function formatPointChange(from,to){
 if(from==null||to==null)return ['–','–'];
 const difference=to-from;
 if(!Number.isFinite(difference))return ['–','–'];
 const relative=difference/from;
 return [changeNumber.format(difference),from>0&&Number.isFinite(relative)?changePercent.format(relative):'–'];
}
function chartSeriesCount(project){
 if(priceChartTypes.includes(project.type))return Math.min(4,project.headers.length-1);
 if(project.type==='bubble')return Math.min(2,project.headers.length-1);
 return ['pie','donut','treemap','funnel','waterfall','histogram'].includes(project.type)?1:project.headers.length-1;
}
let inspectedRow=null,lastInspectedRow=null,compareStart=null,comparisonPointer=null;
function placeChartReadout(event){
 const stage=$('stage'),bounds=stage.getBoundingClientRect();
 const inset=8,gap=14;
 const left=Math.max(bounds.left,0)+inset,right=Math.min(bounds.right,window.innerWidth)-inset;
 const top=Math.max(bounds.top,0)+inset,bottom=Math.min(bounds.bottom,window.innerHeight)-inset;
 const width=chartReadout.offsetWidth,height=chartReadout.offsetHeight;
 const x=event.clientX+gap+width<=right?event.clientX+gap:event.clientX-gap-width;
 const y=event.clientY-height-gap>=top?event.clientY-height-gap:event.clientY+gap;
 chartReadout.style.right='auto';
 chartReadout.style.left=(Math.max(left,Math.min(right-width,x))-bounds.left+stage.scrollLeft)+'px';
 chartReadout.style.top=(Math.max(top,Math.min(bottom-height,y))-bounds.top+stage.scrollTop)+'px';
}
function resetReadoutPosition(){
 chartReadout.style.left='';
 chartReadout.style.right='';
 chartReadout.style.top='';
}
function clearChartReadout(){
 inspectedRow=null;compareStart=null;comparisonPointer=null;
 chartReadout.hidden=true;
 resetReadoutPosition();
 $('chartKeyboardStatus').textContent='';
 chartExplorer.querySelector('.chart-selection')?.remove();
}
function rowAtPointer(event,project){
 const svg=chartExplorer.querySelector('svg');
 if(!svg)return null;
 if(!lineTypes.includes(project.type)){
  const mark=event.target.closest('[data-chart-row]');
  return mark?Number(mark.dataset.chartRow):null;
 }
 const box=svg.getBoundingClientRect();
 const [left,top,right,bottom]=svg.dataset.plot.split(',').map(Number);
 const x=(event.clientX-box.left)*820/box.width;
 const y=(event.clientY-box.top)*svg.viewBox.baseVal.height/box.height;
 if(comparisonPointer===null&&(x<left||x>right||y<top||y>bottom))return null;
 return Math.max(0,Math.min(project.rows.length-1,Math.floor((x-left)/(right-left)*project.rows.length)));
}
function drawChartSelection(project,row){
 const svg=chartExplorer.querySelector('svg');
 svg.querySelector('.chart-selection')?.remove();
 if(!lineTypes.includes(project.type))return;
 const [left,top,right,bottom]=svg.dataset.plot.split(',').map(Number);
 const x=index=>left+(right-left)*(index+.5)/project.rows.length;
 const end=x(row),start=compareStart===null?end:x(compareStart);
 const selection=document.createElementNS('http://www.w3.org/2000/svg','g');
 selection.setAttribute('class','chart-selection');
 selection.setAttribute('aria-hidden','true');
 const range=document.createElementNS(selection.namespaceURI,'rect');
 range.setAttribute('x',Math.min(start,end));
 range.setAttribute('y',top);
 range.setAttribute('width',Math.max(1.5,Math.abs(end-start)));
 range.setAttribute('height',bottom-top);
 range.setAttribute('fill',seriesColor(project,0));
 range.setAttribute('fill-opacity',start===end?'.85':'.2');
 selection.append(range);
 svg.append(selection);
}
function showChartReadout(project,index,announce=false){
 const row=project.rows[index];
 const from=compareStart===null?null:project.rows[compareStart];
 if(!row)return;
 inspectedRow=index;
 const savedRow=project.rows===state.rows?index:state.rows.findIndex(candidate=>candidate[0]===row[0]);
 lastInspectedRow=savedRow<0?null:savedRow;
 const heading=document.createElement('strong');
 heading.textContent=from&&compareStart!==index?from[0]+' → '+row[0]:row[0];
 const readout=document.createElement('dl');
 row.slice(1,1+chartSeriesCount(project)).forEach((value,i)=>{
  const name=document.createElement('dt'),result=document.createElement('dd');
  name.textContent=project.headers[i+1];
  const base=from?.[i+1];
  if(from&&compareStart!==index){
   const [difference,percent]=formatPointChange(base,value);
   result.textContent=difference+(percent==='–'?'':' ('+percent+')');
  }else result.textContent=value===null?'–':String(value);
  readout.append(name,result);
 });
 chartReadout.replaceChildren(heading,readout);
 const notes=(project.markers??[]).filter(marker=>marker.index===index||marker.index===compareStart);
 if(notes.length){
  const list=document.createElement('ul');
  list.className='chart-note-readout';
  for(const marker of notes){
   const item=document.createElement('li');
   item.textContent=(from&&compareStart!==index?project.rows[marker.index][0]+': ':'')+marker.note;
   list.append(item);
  }
  chartReadout.append(list);
 }
 chartReadout.hidden=false;
 drawChartSelection(project,index);
 if(announce){
  resetReadoutPosition();
  $('chartKeyboardStatus').textContent=heading.textContent+'. '+Array.from(readout.children).map(node=>node.textContent).join(' ')+(notes.length?' Notes: '+notes.map(marker=>marker.note).join('. '):'');
 }
}
let chartCategoryDrag=null;
function newDetachedColor(row,series){
 const custom=state.pointColors?.[row+':'+series];if(colorHex(custom))return custom;
 const used=new Set([...state.headers.slice(1).map((_,index)=>seriesColor(state,index)),...Object.values(state.pointColors||{})]);
 return sliceColors.find(color=>!used.has(color))||sliceColors[0];
}
function captureCategoryLayout(){
 const items=[];
 for(const node of chartExplorer.querySelectorAll('[data-draggable-bar],[data-category-index]')){
  if(node.closest('.category-drag-ghost'))continue;
  items.push({row:Number(node.dataset.categoryIndex??node.dataset.chartRow),series:node.dataset.categoryIndex!==undefined?null:Number(node.dataset.chartSeries),box:node.getBoundingClientRect()});
 }
 return items;
}
function animateCategoryLayout(items,project,changes,transition){
 if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const root=chartExplorer.querySelector(':scope>svg'),matrix=root?.getScreenCTM();if(!matrix)return;
 const n=project.rows.length,insertion=transition.insertion;
 let map;
 if(transition.kind==='merge'){
  const removed=project.rows[transition.row].slice(1).filter(Number.isFinite).length===1;
  const target=removed&&transition.target>transition.row?transition.target-1:transition.target;
  map=(row,series)=>row===transition.row&&series===transition.series?target:removed?(row===transition.row?-1:row>transition.row?row-1:row):row;
 }else if(changes.rows.length>n)map=(row,series)=>row===transition.row&&series===transition.series?insertion:row>=insertion?row+1:row;
 else{const order=project.rows.map((_,i)=>i),target=insertion>transition.row?insertion-1:insertion;order.splice(transition.row,1);order.splice(target,0,transition.row);map=row=>order.indexOf(row)}
 for(const item of items){
  if(transition.kind==='merge'&&item.series===null&&item.row===transition.row)continue;
  const row=map(item.row,item.series);if(row<0)continue;
  const selector=item.series===null?'[data-category-index="'+row+'"]':'[data-draggable-bar][data-chart-row="'+row+'"][data-chart-series="'+item.series+'"]';
  const node=root.querySelector(selector);if(!node?.animate)continue;
  const box=node.getBoundingClientRect();if(!box.width||!box.height)continue;
  const old=item.box,dx=(old.left-box.left)/matrix.a,dy=(old.top-box.top)/matrix.d;
  const sx=item.series===null?1:old.width/box.width,sy=item.series===null?1:old.height/box.height;
  const bounds=node.getBBox();node.style.transformBox='view-box';node.style.transformOrigin=bounds.x+'px '+bounds.y+'px';
  node.animate([{transform:'translate('+dx+'px,'+dy+'px) scale('+sx+','+sy+')'},{transform:'translate(0px,0px) scale(1,1)'}],{duration:300,easing:'cubic-bezier(.2,.75,.25,1)'});
 }
}
function commitCategoryMove(row,series,insertion,mergeTarget=null,ghosts=[]){
 try{
  const project=state,items=captureCategoryLayout();
  for(const ghost of ghosts){const item=items.find(item=>item.row===ghost.row&&item.series===ghost.series);if(item)item.box=ghost.box}
  if(editingInfoChart&&series!==null&&state.rows[row].slice(1).filter(Number.isFinite).length>1){
   notice('Move a category to reorder this panel without separating series.');
   return;
  }
  const changes=mergeTarget!==null?chartMergeBar(state,row,series,mergeTarget):series===null?chartCategoryMove(state,row,insertion):chartDetachBar(state,row,series,insertion,newDetachedColor(row,series));
  if(!changes){if(ghosts.length)requestAnimationFrame(()=>animateCategoryLayout(items,project,{rows:project.rows},{kind:'restore',row,series,insertion:row}));return;}
  selectedChartObjects.clear();update(changes);
  notice(mergeTarget!==null?'Bar returned to its group.':series===null?'Category order updated.':'Bar position updated.');
  requestAnimationFrame(()=>animateCategoryLayout(items,project,changes,{kind:mergeTarget!==null?'merge':'move',row,series,insertion,target:mergeTarget}));
 }catch(error){notice(error.message)}
}
function startCategoryDrag(event){
 const category=event.target.closest('[data-category-index]'),bar=event.target.closest('[data-draggable-bar]');
 if(event.button!==0||event.shiftKey||event.ctrlKey||event.metaKey||(!category&&!bar)||placementType)return false;
 if(previewProject().rows!==state.rows){notice('Apply or discard data edits before rearranging the chart.');return true}
 const target=category||bar,row=Number(category?.dataset.categoryIndex??bar.dataset.chartRow),series=category?null:Number(bar.dataset.chartSeries);
 if(!Number.isInteger(row)||!state.rows[row])return false;
 pauseMotion();clearChartReadout();target.focus({preventScroll:true});
 chartCategoryDrag={project:state,row,series,pointer:event.pointerId,startX:event.clientX,startY:event.clientY,moved:false,insertion:row};
 chartExplorer.setPointerCapture(event.pointerId);event.preventDefault();return true;
}
function categorySlotGeometry(root,row,series,sourceBox){
 const [left,top,right,bottom]=root.dataset.plot.split(',').map(Number),horizontal=state.type==='horizontal',count=state.headers.length-1;
 const step=(horizontal?bottom-top:right-left)/state.rows.length;
 const size=horizontal?Math.min(18,step*.8/count):Math.min(54,step*.74/(state.type==='bar'?count:1));
 const center=(horizontal?top:left)+step*(row+.5)+(state.type==='combo'?0:(series-count/2)*size+size/2);
 return {center,tolerance:Math.max(12,Math.min(step*.3,size*.9)),x:horizontal?sourceBox.x:center-(size-1)/2,y:horizontal?center-size*.45:sourceBox.y,width:horizontal?Math.max(12,sourceBox.width):Math.max(3,size-1),height:horizontal?Math.max(3,size*.9):Math.max(12,sourceBox.height)};
}
function drawDropLabel(group,root,position,text){
 if(text.length>36)text=text.slice(0,35)+'…';
 const [left,,right]=root.dataset.plot.split(',').map(Number),width=Math.min(230,text.length*6+18),x=Math.max(left,Math.min(right-width,position-width/2));
 const box=document.createElementNS('http://www.w3.org/2000/svg','rect');box.setAttribute('x',x);box.setAttribute('y',461);box.setAttribute('width',width);box.setAttribute('height',17);box.setAttribute('rx',5);box.setAttribute('class','snap-label-background');
 const label=document.createElementNS('http://www.w3.org/2000/svg','text');label.setAttribute('x',x+width/2);label.setAttribute('y',473);label.setAttribute('text-anchor','middle');label.setAttribute('class','snap-label');label.textContent=text;group.append(box,label);
}
function moveCategoryDrag(event){
 const drag=chartCategoryDrag;if(!drag||event.pointerId!==drag.pointer)return;
 if(!drag.moved&&Math.hypot(event.clientX-drag.startX,event.clientY-drag.startY)<7)return;
 const root=chartExplorer.querySelector(':scope>svg'),matrix=root.getScreenCTM();if(!matrix)return;
 const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
 if(!drag.moved){
  drag.moved=true;drag.startPoint=new DOMPoint(drag.startX,drag.startY).matrixTransform(matrix.inverse());
  const ghost=document.createElementNS('http://www.w3.org/2000/svg','g');ghost.setAttribute('class','category-drag-ghost');
  root.querySelectorAll('[data-chart-row="'+drag.row+'"],[data-category-index="'+drag.row+'"]').forEach(node=>{
   const category=node.dataset.categoryIndex!==undefined;
   if(drag.series!==null&&(category||Number(node.dataset.chartSeries)!==drag.series))return;
   const clone=node.cloneNode(true);clone.removeAttribute('id');clone.removeAttribute('tabindex');clone.removeAttribute('role');clone.setAttribute('data-drag-source-row',drag.row);clone.setAttribute('data-drag-source-series',category?'category':node.dataset.chartSeries);
   clone.removeAttribute('data-chart-row');clone.removeAttribute('data-chart-series');clone.removeAttribute('data-category-index');clone.removeAttribute('data-draggable-bar');
   ghost.append(clone);node.classList.add('category-drag-source');
  });root.append(ghost);drag.ghost=ghost;
  if(drag.series!==null){
   const source=root.querySelector('[data-draggable-bar][data-chart-row="'+drag.row+'"][data-chart-series="'+drag.series+'"]'),box=source.getBBox();
   drag.slots=[];drag.targets=document.createElementNS('http://www.w3.org/2000/svg','g');drag.targets.setAttribute('class','category-slot-targets');
   state.rows.forEach((row,index)=>{
    if(index!==drag.row&&row[drag.series+1]!==null)return;
    const slot={row:index,...categorySlotGeometry(root,index,drag.series,box)},rect=document.createElementNS('http://www.w3.org/2000/svg','rect');
    for(const field of ['x','y','width','height'])rect.setAttribute(field,slot[field]);rect.setAttribute('rx',3);rect.setAttribute('class','category-slot-target');drag.targets.append(rect);slot.node=rect;drag.slots.push(slot);
   });root.insertBefore(drag.targets,ghost);
  }
 }
 const [left,top,right,bottom]=root.dataset.plot.split(',').map(Number),horizontal=state.type==='horizontal';
 const start=horizontal?top:left,end=horizontal?bottom:right,value=horizontal?point.y:point.x,step=(end-start)/state.rows.length;
 drag.insertion=Math.max(0,Math.min(state.rows.length,Math.round((value-start)/step)));drag.mergeTarget=null;
 let chosen=null,distance=Infinity;
 for(const slot of drag.slots||[]){slot.node.classList.remove('snap-slot-active');const delta=Math.abs(value-slot.center);if(delta<slot.tolerance&&delta<distance){distance=delta;chosen=slot;drag.mergeTarget=slot.row}}
 if(chosen)chosen.node.classList.add('snap-slot-active');
 const dx=point.x-drag.startPoint.x,dy=point.y-drag.startPoint.y;
 drag.ghost.setAttribute('transform','translate('+(drag.series===null&&horizontal?0:dx)+' '+(drag.series===null&&!horizontal?0:dy)+')');
 root.querySelector('.category-drop-guide')?.remove();
 const guide=document.createElementNS('http://www.w3.org/2000/svg','g');guide.setAttribute('class','category-drop-guide');
 let text,position;
 if(chosen){
  const origin=state.detachedLegends?.[drag.row+':'+drag.series]?.sourceCategory;
  text=chosen.row===drag.row?'Original position':origin===state.rows[chosen.row][0]?'Return to '+state.rows[chosen.row][0]:'Place in '+state.rows[chosen.row][0];position=horizontal?(left+right)/2:chosen.center;
 }else{
  const original=drag.series===null&&(drag.insertion===drag.row||drag.insertion===drag.row+1);
  text=original?'Original position':drag.insertion===state.rows.length?'After '+state.rows.at(-1)[0]:'Before '+state.rows[drag.insertion][0];
  position=start+step*drag.insertion;
  const line=document.createElementNS('http://www.w3.org/2000/svg','path');line.setAttribute('class','category-insert-line');line.setAttribute('d',horizontal?'M'+left+' '+position+'H'+right:'M'+position+' '+top+'V'+bottom);guide.append(line);
  if(horizontal)position=(left+right)/2;
 }
 drawDropLabel(guide,root,position,text);root.append(guide);chartReadout.hidden=true;
}
function finishCategoryDrag(event){
 const drag=chartCategoryDrag;if(!drag)return;
 const ghosts=drag.ghost?[...drag.ghost.children].map(node=>({row:Number(node.dataset.dragSourceRow),series:node.dataset.dragSourceSeries==='category'?null:Number(node.dataset.dragSourceSeries),box:node.getBoundingClientRect()})):[];
 chartCategoryDrag=null;drag.ghost?.remove();drag.targets?.remove();
 chartExplorer.querySelectorAll('.category-drag-source').forEach(node=>node.classList.remove('category-drag-source'));chartExplorer.querySelector('.category-drop-guide')?.remove();
 if(chartExplorer.hasPointerCapture(drag.pointer))chartExplorer.releasePointerCapture(drag.pointer);
 clearChartReadout();
 if(drag.moved&&event.type==='pointerup'&&state===drag.project)commitCategoryMove(drag.row,drag.series,drag.insertion,drag.mergeTarget??null,ghosts);
}
function openCategoryMoveMenu(row,series,event){
 if(previewProject().rows!==state.rows){notice('Apply or discard data edits before rearranging.');return}
 const form=$('chartContextForm');form.replaceChildren();
 $('chartContextTitle').textContent=series===null?'Move '+state.rows[row][0]:'Move '+state.rows[row][0]+' · '+state.headers[series+1];
 const label=document.createElement('label'),position=document.createElement('select');label.textContent='Position';position.name='position';
 state.rows.forEach((values,index)=>{const option=document.createElement('option');option.value=index;option.textContent='Before '+values[0];position.append(option)});
 const last=document.createElement('option');last.value=state.rows.length;last.textContent='At the end';position.append(last);position.value=row;label.append(position);form.append(label);
 if(series!==null){const hint=document.createElement('p');hint.className='status';hint.textContent='Moves this bar to the selected position.';form.append(hint)}
 const apply=document.createElement('button');apply.className='primary';apply.textContent='Apply';form.append(apply);
 form.onsubmit=event=>{event.preventDefault();commitCategoryMove(row,series,Number(position.value));chartContext.hidePopover()};
 if(series===null){const axis=document.createElement('button');axis.type='button';axis.textContent='Edit axis';axis.onclick=()=>openChartContext(state.type==='horizontal'?'yAxis':'xAxis',event);form.append(axis)}
 showChartContextAt(event);
}
chartExplorer.onpointermove=event=>{
 if(chartMarkDrag){moveChartMarkDrag(event);return}
 if(chartCategoryDrag){moveCategoryDrag(event);return}

 if(multipleObjectDrag){moveMultipleObjects(event);return}
 if(chartElementDrag){moveChartElement(event);refreshMultipleSelection();return}
 if(placement){moveOverlayPlacement(event);return}
 if(overlayDrag){moveChartOverlay(event);refreshMultipleSelection();return}
 if(state.infographic){const title=event.target.closest('.markpoint')?.querySelector('title')?.textContent;if(title){chartReadout.textContent=title;chartReadout.hidden=false;placeChartReadout(event);}else clearChartReadout();return;}
 if(event.target.closest('[data-overlay],.canvas-overlay-text')){clearChartReadout();return}
 if(comparisonPointer===null&&compareStart!==null)return;
 if(comparisonPointer!==null&&event.pointerId!==comparisonPointer)return;
 const project=previewProject();
 const index=rowAtPointer(event,project);
 if(index!==null){
  if(inspectedRow!==index)showChartReadout(project,index);
 }else if(event.target.closest('.markpoint')?.querySelector('title')&&['histogram','box'].includes(project.type)){
  chartReadout.textContent=event.target.closest('.markpoint').querySelector('title').textContent;
  chartReadout.hidden=false;
 }else if(compareStart===null)clearChartReadout();
 if(!chartReadout.hidden)placeChartReadout(event);
};

// One tab stop for chart data; arrow keys explore and Alt+arrows edit.
let keyboardMarkKey='';
function prepareChartKeyboardMarks(){
 if(state.infographic)return;
 const unique=new Map();
 for(const node of chartExplorer.querySelectorAll('[data-chart-row],[data-histogram-bin],.markpoint[data-chart-series]')){
  if(node.closest('[data-overlay],[data-chart-element]'))continue;
  const key=state.type==='histogram'?'bin:'+node.dataset.histogramBin:state.type==='box'?'series:'+(node.dataset.chartSeries||0):'point:'+node.dataset.chartRow+':'+(node.dataset.chartSeries||0);
  node.tabIndex=-1;
  const preferred=state.type==='box'?node.dataset.chartRow===undefined:node.tagName.toLowerCase()==='circle';
  if(!unique.has(key)||preferred)unique.set(key,node);
 }
 const items=[...unique];if(!items.some(([key])=>key===keyboardMarkKey))keyboardMarkKey=items[0]?.[0]||'';
 for(const [key,node] of items){
  node.dataset.keyboardMark=key;node.setAttribute('tabindex',!motionPresentation&&key===keyboardMarkKey?'0':'-1');node.setAttribute('role','button');
  const description=node.querySelector('title')?.textContent||node.getAttribute('data-chart-description')||'Chart data';
  node.setAttribute('aria-label',description);node.setAttribute('aria-describedby','chartKeyboardInstructions');
 }
}
function focusChartMark(key){
 keyboardMarkKey=key;prepareChartKeyboardMarks();
 [...chartExplorer.querySelectorAll('[data-keyboard-mark]')].find(node=>node.dataset.keyboardMark===key)?.focus({preventScroll:true});
}
function chartMarkKeyboard(event){
 const node=event.target.closest('[data-keyboard-mark]');if(!node||motionPresentation)return false;
 const arrows=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];if(!arrows.includes(event.key))return false;
 if(event.ctrlKey||event.metaKey)return false;
 const items=[...chartExplorer.querySelectorAll('[data-keyboard-mark]')];
 const direction=['ArrowLeft','ArrowDown'].includes(event.key)?-1:1;
 if(!event.altKey){
  if(event.shiftKey)return false;
  event.preventDefault();const index=items.indexOf(node),target=items[Math.max(0,Math.min(items.length-1,index+(event.key==='ArrowLeft'||event.key==='ArrowUp'?-1:1)))];
  if(target){focusChartMark(target.dataset.keyboardMark);$('chartKeyboardStatus').textContent=target.getAttribute('aria-label')}
  return true;
 }
 event.preventDefault();if(previewProject().rows!==state.rows){notice('Apply or discard data edits before moving chart data');return true}
 pauseMotion();const row=Number(node.dataset.chartRow),series=Number(node.dataset.chartSeries||0),type=state.type,key=node.dataset.keyboardMark;
 let changes=null,nextKey=key;
 const horizontal=['ArrowLeft','ArrowRight'].includes(event.key),step=event.shiftKey?10:1;
 if(node.matches('[data-draggable-bar]')&&horizontal){const count=state.rows.length,insertion=Math.max(0,Math.min(count,row+(direction>0?2:-1)));commitCategoryMove(row,series,insertion);focusChartMark('point:'+(state.rows.length>count?insertion:Math.max(0,Math.min(count-1,row+direction)))+':'+series);return true}
 const numericX=hasNumericScatter(state);
 if(type==='histogram'){
  const count=histogramDragBinCount(state);
  changes={histogramBinCount:Math.max(1,Math.min(40,count+direction))};nextKey='bin:0';
 }else if(type==='box'){
  if(!horizontal){notice('Use Alt+Left or Alt+Right to reorder distributions');return true}
  const target=Math.max(0,Math.min(state.headers.length-2,series+direction));changes=chartSeriesMove(state,series,target);nextKey='series:'+target;
 }else if(horizontal&&!numericX&&!['candlestick','ohlc'].includes(type)){
  const target=Math.max(0,Math.min(state.rows.length-1,row+direction));changes=chartCategoryMove(state,row,target>row?target+1:target);nextKey='point:'+target+':'+series;
  if(changes&&type==='treemap')changes.treemapManualOrder=true;
 }else if(horizontal&&['candlestick','ohlc'].includes(type)){
  notice('Use Alt+Up or Alt+Down to shift session prices');return true;
 }else changes=chartPointNudge(state,row,series,horizontal?direction*step:0,horizontal?0:direction*step);
 if(changes){update(changes);focusChartMark(nextKey);$('chartKeyboardStatus').textContent='Chart updated. '+([...chartExplorer.querySelectorAll('[data-keyboard-mark]')].find(n=>n.dataset.keyboardMark===nextKey)?.getAttribute('aria-label')||'');notice('Chart updated · Undo restores the previous data')}
 return true;
}
// Data gestures keep raw values intact when changing order or binning.
let chartMarkDrag=null;
function histogramDragBinCount(project){
 return histogramBins(project,project.rows.map(row=>row[1]).filter(Number.isFinite)).bins.length;
}
function startChartMarkDrag(event){
 const node=event.target.closest('[data-chart-row],[data-histogram-bin],.markpoint[data-chart-series]');
 if(!node||node.closest('[data-overlay],[data-chart-element]')||event.button!==0||event.shiftKey||event.ctrlKey||event.metaKey||placementType||motionPresentation)return false;
 if(node.matches('[data-draggable-bar]')&&!event.altKey)return false;
 if(previewProject().rows!==state.rows){notice('Apply or discard data edits before moving chart data');return true}
 const root=chartExplorer.querySelector(':scope>svg'),matrix=root?.getScreenCTM();if(!matrix)return false;
 const row=Number(node.dataset.chartRow),series=Number(node.dataset.chartSeries||0);
 const numericX=hasNumericScatter(state),numeric=numericX||priceChartTypes.includes(state.type)||event.altKey;
 if(state.type!=='histogram'&&state.type!=='box'&&!state.rows[row])return false;
 let valueScale=root.dataset;
 if(numeric&&state.type==='waterfall'){
  const opening=waterfallOpeningValue(state);
  const balances=[0,opening??0,...waterfallBalances(state.rows,opening).map(entry=>entry.to)];
  valueScale={domain:[Math.min(...balances),Math.max(...balances)].join(',')};
 }
 pauseMotion();clearChartReadout();
 chartMarkDrag={node,root,row,series,numeric,numericX,valueScale,pointer:event.pointerId,start:new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse()),project:state,moved:false};
 chartExplorer.setPointerCapture(event.pointerId);event.preventDefault();return true;
}
function moveChartMarkDrag(event){
 const d=chartMarkDrag;if(!d||event.pointerId!==d.pointer)return;
 const matrix=d.root.getScreenCTM();if(!matrix)return;
 const p=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse()),dx=p.x-d.start.x,dy=p.y-d.start.y;
 if(!d.moved&&Math.hypot(dx,dy)<5)return;
 if(!d.moved){d.moved=true;d.ghost=d.node.cloneNode(true);d.ghost.style.pointerEvents='none';d.ghost.style.opacity='.7';d.root.append(d.ghost);d.node.style.opacity='.25'}
 d.ghost.setAttribute('transform','translate('+dx+' '+dy+')');
 const [left,top,right,bottom]=d.root.dataset.plot.split(',').map(Number),type=d.project.type;
 if(type==='histogram'){
  const current=histogramDragBinCount(d.project);
  d.bins=Math.max(1,Math.min(40,current+Math.round(dx/18)));d.message=d.bins+' bins · observations unchanged';
 }else if(type==='box'){
  d.target=Math.max(0,Math.min(d.project.headers.length-2,Math.floor((p.x-left)/(right-left)*(d.project.headers.length-1))));d.message='Move distribution to position '+(d.target+1);
 }else if(d.numeric){
  const plot={left,top,right,bottom};
  const {x,y}=chartValueDragDelta(d.project,plot,d.valueScale,dx,dy,d.numericX);
  d.delta=y;d.deltaX=x;
  if(['radar','radarFilled'].includes(type)){
   const {r}=roundChartGeometry(type,plot);
   const angle=d.row*2*Math.PI/d.project.rows.length-Math.PI/2;
   const maximum=Math.max(0,...d.project.rows.flatMap(row=>row.slice(1)).filter(Number.isFinite));
   d.delta=(dx*Math.cos(angle)+dy*Math.sin(angle))/r*maximum;
  }
  d.message='Adjust data · '+Number(d.delta.toPrecision(4));
 }else{
  let target;
  if(['pie','donut','radar','radarFilled'].includes(type)){
   const {cx,cy}=roundChartGeometry(type,{left,right,top,bottom});
   const angle=(Math.atan2(p.y-cy,p.x-cx)+Math.PI/2+Math.PI*2)%(Math.PI*2);
   if(['pie','donut'].includes(type)){
    const total=d.project.rows.reduce((n,r)=>n+Math.max(0,r[1]||0),0);let sum=0;target=d.project.rows.length-1;
    for(let i=0;i<d.project.rows.length;i++){sum+=Math.max(0,d.project.rows[i][1]||0);if(angle/(Math.PI*2)<sum/total){target=i;break}}
   }else target=Math.round(angle/(Math.PI*2)*d.project.rows.length)%d.project.rows.length;
  }else if(type==='treemap'){
   const candidates=[...d.root.querySelectorAll('.markpoint[data-chart-row]')].filter(n=>n!==d.ghost);
   target=Number(candidates.reduce((best,n)=>{const b=n.getBBox(),distance=Math.hypot(p.x-b.x-b.width/2,p.y-b.y-b.height/2);return !best||distance<best.distance?{distance,node:n}:best},null)?.node.dataset.chartRow??d.row);
  }else target=Math.max(0,Math.min(d.project.rows.length-1,Math.floor((type==='funnel'?(p.y-top)/(bottom-top):(p.x-left)/(right-left))*d.project.rows.length)));
  d.target=target;
  d.root.querySelectorAll('.mark-drop-target').forEach(n=>n.classList.remove('mark-drop-target'));
  d.root.querySelectorAll('[data-chart-row="'+target+'"]').forEach(n=>{if(n!==d.ghost)n.classList.add('mark-drop-target')});
  d.message='Move '+d.project.rows[d.row][0]+' to position '+(target+1);
 }
 notice(d.message);
}
function finishChartMarkDrag(event,cancel=false){
 const d=chartMarkDrag;if(!d||event.pointerId!==undefined&&event.pointerId!==d.pointer)return;
 chartMarkDrag=null;d.ghost?.remove();d.node.style.opacity='';d.root.querySelectorAll('.mark-drop-target').forEach(n=>n.classList.remove('mark-drop-target'));
 if(chartExplorer.hasPointerCapture(d.pointer))chartExplorer.releasePointerCapture(d.pointer);
 if(cancel||!d.moved||d.project!==state)return;
 let changes=null;const project=d.project,type=project.type;
 if(type==='histogram')changes={histogramBinCount:d.bins};
 else if(type==='box')changes=chartSeriesMove(project,d.series,d.target);
 else if(d.numeric)changes=chartPointNudge(project,d.row,d.series,d.deltaX,d.delta);
 else changes=chartCategoryMove(project,d.row,d.target>d.row?d.target+1:d.target);
 if(!changes)return;
 if(type==='treemap')changes.treemapManualOrder=true;
 const previous=[...d.root.querySelectorAll('[data-chart-row]')].map(n=>({row:Number(n.dataset.chartRow),series:n.dataset.chartSeries||'0',box:n.getBoundingClientRect()}));
 update(changes);
 if(!d.numeric&&type!=='box'&&type!=='histogram'&&!['pie','donut'].includes(type)&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
  const order=project.rows.map((_,i)=>i);order.splice(d.row,1);order.splice(d.target,0,d.row);
  const root=chartExplorer.querySelector(':scope>svg'),matrix=root?.getScreenCTM();
  if(matrix)for(const item of previous){const row=order.indexOf(item.row),node=root.querySelector('[data-chart-row="'+row+'"][data-chart-series="'+item.series+'"]')||root.querySelector('[data-chart-row="'+row+'"]');if(!node)continue;const box=node.getBoundingClientRect(),dx=(item.box.x-box.x)/matrix.a,dy=(item.box.y-box.y)/matrix.d;node.animate([{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'translate(0,0)'}],{duration:280,easing:'cubic-bezier(.2,.75,.25,1)'})}
 }
 if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)chartExplorer.querySelector(':scope>svg')?.animate([{opacity:.65},{opacity:1}],{duration:220});
 notice(type==='histogram'?'Bin count updated · original observations preserved':'Chart updated · Undo restores the previous data');
}

chartExplorer.onpointerdown=event=>{
 if(state.infographic&&!placementType&&!event.target.closest('[data-overlay]'))return;
 if(motionPresentation&&state.motion==='build'&&event.button===0){event.preventDefault();advanceBuildElement();return}
 if(startChartMarkDrag(event))return;
 if(startCategoryDrag(event))return;

 if(event.button===0&&!placementType){
  const target=event.target.closest('[data-overlay],[data-chart-element],[data-chart-edit="grid"]');
  if(target){
   const additive=event.shiftKey||event.metaKey||event.ctrlKey;
   selectChartObject(target,additive);
   if(additive){event.preventDefault();return}
   if(startMultipleObjectDrag(event))return;
  }else{selectedChartObjects.clear();refreshMultipleSelection()}
 }

 const element=event.target.closest('[data-chart-element]');
 if(element&&!placementType){startChartElementDrag(event,element);return}
 if(placementType){startOverlayPlacement(event);return}
 const overlay=event.target.closest('[data-overlay]');
 if(overlay){startChartOverlayDrag(event,overlay);return}
 selectChartOverlay(-1);
 const project=previewProject();
 if(event.button!==0||!lineTypes.includes(project.type))return;
 const index=rowAtPointer(event,project);
 if(index===null)return;
 compareStart=index;
 comparisonPointer=event.pointerId;
 chartExplorer.setPointerCapture(event.pointerId);
 showChartReadout(project,index);
 placeChartReadout(event);
};
chartExplorer.onpointerup=event=>{
 if(chartMarkDrag){finishChartMarkDrag(event);return}
 if(chartCategoryDrag){finishCategoryDrag(event);return}

 if(multipleObjectDrag){finishMultipleObjects(event);return}
 if(chartElementDrag){finishChartElementDrag(event);return}
 if(placement){finishOverlayPlacement(event);return}
 if(overlayDrag){finishChartOverlayDrag(event);return}
 if(event.pointerId!==comparisonPointer)return;
 const project=previewProject();
 const index=rowAtPointer(event,project);
 if(index!==null){showChartReadout(project,index);placeChartReadout(event);}
 comparisonPointer=null;
 if(compareStart===index)compareStart=null;
};
chartExplorer.onpointercancel=event=>{finishChartMarkDrag(event,true);finishCategoryDrag(event);finishMultipleObjects(event);finishChartElementDrag(event);finishOverlayPlacement(event);finishChartOverlayDrag(event);clearChartReadout()};
chartExplorer.onpointerleave=()=>{
 chartExplorer.querySelector(':scope>svg')?.classList.remove('grid-hovering');
 chartExplorer.querySelector('.chart-hover-highlight')?.remove();
 if(compareStart===null)clearChartReadout();
};
chartExplorer.onblur=clearChartReadout;
chartExplorer.onkeydown=event=>{
 if(motionPresentation&&state.motion==='build'){
  if([' ','ArrowRight','ArrowLeft'].includes(event.key)){
   event.preventDefault();
   if(event.repeat)return;
   if(event.key==='ArrowLeft')previousBuildElement();
   else advanceBuildElement();
   return;
  }
  if(event.key==='Escape'){event.preventDefault();$('finishMotion').click();return}
 }

 if(chartMarkDrag&&event.key==='Escape'){event.preventDefault();finishChartMarkDrag(event,true);return}
 if(chartMarkKeyboard(event))return;
 if(chartCategoryDrag&&event.key==='Escape'){event.preventDefault();finishCategoryDrag(event);return}
 const category=event.target.closest('[data-category-index]'),bar=event.target.closest('[data-draggable-bar]');
 const mark=event.target.closest('[data-keyboard-mark]');
 if(!motionPresentation&&mark&&(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10')){
  event.preventDefault();
  const bounds=mark.getBoundingClientRect();
  openChartContext('mark',{clientX:bounds.left,clientY:bounds.bottom},mark);
  return;
 }
 if(!motionPresentation&&(category||bar)){
  const row=Number(category?.dataset.categoryIndex??bar.dataset.chartRow),series=category?null:Number(bar.dataset.chartSeries);
  if(event.key==='Enter'||event.key==='ContextMenu'||event.shiftKey&&event.key==='F10'){event.preventDefault();const box=event.target.getBoundingClientRect();openCategoryMoveMenu(row,series,{clientX:box.x,clientY:box.bottom});return}
  if(event.altKey&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)){event.preventDefault();commitCategoryMove(row,series,['ArrowLeft','ArrowUp'].includes(event.key)?row-1:row+2);return}
 }


 if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='a'){
  event.preventDefault();
  for(const node of chartExplorer.querySelectorAll('[data-overlay],[data-chart-element],[data-chart-edit="grid"]'))selectedChartObjects.add(chartObjectKey(node));
  refreshMultipleSelection();return;
 }
 if(event.key==='Escape'&&selectedChartObjects.size){selectedChartObjects.clear();refreshMultipleSelection()}
 if((event.key==='Delete'||event.key==='Backspace')&&selectedChartObjects.size>1){event.preventDefault();removeSelectedChartObjects();return}

 const element=event.target.closest('[data-chart-element]');
 if(element){
  if(event.key==='Enter'||event.key==='ContextMenu'||event.shiftKey&&event.key==='F10'){
   event.preventDefault();const bounds=element.getBoundingClientRect();openElementContext(element,{clientX:bounds.x,clientY:bounds.bottom});return;
  }
  if(event.key==='Delete'||event.key==='Backspace'){
   event.preventDefault();
   if(element.dataset.chartElement==='legend')update({hiddenLegends:[...(state.hiddenLegends??[]),element.dataset.legendId]});
   else if(element.dataset.chartElement==='note'){
    const index=Number(element.dataset.noteIndex);selectedChartObjects.clear();
    update({markers:state.markers.filter((_,i)=>i!==index)});
   }else update({[element.dataset.chartElement]:''});
   return;
  }
 }

 const overlay=event.target.closest('[data-overlay]');
 if(overlay){chartOverlayKey(event,overlay);return}
 if(event.key==='Escape'){setOverlayPlacement('');clearChartReadout();return}
 if(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10'){
  event.preventDefault();
  const bounds=chartExplorer.getBoundingClientRect();
  openChartContext('chart',{clientX:bounds.left+12,clientY:bounds.top+12});
  return;
 }
 if(event.key==='Enter'){
  event.preventDefault();
  openAnnotation(lastInspectedRow??playIndex);
  return;
 }
 if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
 event.preventDefault();
 const project=previewProject();
 const last=project.rows.length-1;
 const start=inspectedRow??(event.key==='ArrowLeft'?last:0);
 const index=event.key==='Home'?0:event.key==='End'?last:
  inspectedRow===null?start:Math.max(0,Math.min(last,start+(event.key==='ArrowLeft'?-1:1)));
 compareStart=event.shiftKey&&lineTypes.includes(project.type)?compareStart??start:null;
 showChartReadout(project,index,true);
};
let comparedProjectRows,comparedProjectHeaders,comparedProjectType,comparedProjectScale,comparedProjectFrom,comparedProjectTo;
function renderPointComparison(announce=false){
 const project=previewProject();
 const from=$('compareFrom'),to=$('compareTo');
 const scale=['percent','fraction'].includes(state.comparisonScale)?state.comparisonScale:'values';
 $('comparisonScale').value=scale;
 if(!announce&&comparedProjectRows===project.rows&&comparedProjectHeaders===project.headers&&comparedProjectType===project.type&&comparedProjectScale===scale&&comparedProjectFrom===state.comparisonFrom&&comparedProjectTo===state.comparisonTo)return;
 if(comparedProjectRows!==project.rows){
  for(const [select,fallback,key] of [[from,0,'comparisonFrom'],[to,project.rows.length-1,'comparisonTo']]){
   const previous=Number.isInteger(state[key])?state[key]:fallback;
   select.replaceChildren();
   project.rows.forEach(([category],index)=>{
    const option=document.createElement('option');
    option.value=index;
    option.textContent=category;
    select.append(option);
   });
   select.value=Math.min(previous,project.rows.length-1);
  }
 }
 for(const [select,key,fallback] of [[from,'comparisonFrom',0],[to,'comparisonTo',project.rows.length-1]])select.value=Math.max(0,Math.min(project.rows.length-1,Number.isInteger(state[key])?state[key]:fallback));
 comparedProjectFrom=state.comparisonFrom;comparedProjectTo=state.comparisonTo;
 comparedProjectRows=project.rows;
 comparedProjectHeaders=project.headers;
 comparedProjectType=project.type;
 comparedProjectScale=scale;
 const start=project.rows[Number(from.value)],end=project.rows[Number(to.value)];
 from.disabled=to.disabled=$('comparisonScale').disabled=!start||!end;
 if(!start||!end){
  $('pointCompareCaption').textContent='';
  $('pointCompareHint').textContent='Add data points to compare them.';
  $('pointCompareStatus').textContent='';
  $('pointCompareRows').replaceChildren();
  return;
 }
 const rate=scale!=='values';
 $('compareFromHeader').textContent=rate?'From (%)':'From';
 $('compareToHeader').textContent=rate?'To (%)':'To';
 $('compareChangeHeader').textContent=rate?'Change (pp)':'Change';
 $('pointCompareHint').textContent=(project.rows!==state.rows?'Previewing unapplied data · ':'')+(rate?'pp means percentage points; relative change uses the starting rate':'Relative percent change uses the starting value')+' and is available only for a positive starting value';
 const caption=start[0]+' to '+end[0];
 $('pointCompareCaption').textContent=caption;
 const rows=document.createDocumentFragment();
 const summary=[];
 for(let i=1;i<=chartSeriesCount(project);i++){
  const tr=document.createElement('tr');
  const th=document.createElement('th');
  th.scope='row';
  th.textContent=project.headers[i];
  tr.append(th);
  const result=chartPointComparison(start[i],end[i],scale);
  const change=result.difference===null?'–':changeNumber.format(result.difference)+(rate?' pp':'');
  const percent=result.relative===null?'–':changePercent.format(result.relative/100);
  for(const value of [result.from,result.to,change,percent]){
   const td=document.createElement('td');
   td.textContent=typeof value==='number'?new Intl.NumberFormat(undefined,{maximumSignificantDigits:8}).format(value):value??'–';
   if(typeof value==='number')td.title=String(value);
   tr.append(td);
  }
  rows.append(tr);
  if(announce)summary.push(project.headers[i]+': '+(change==='–'?'change unavailable':change));
 }
 $('pointCompareRows').replaceChildren(rows);
 if(announce)$('pointCompareStatus').textContent=caption+'. '+summary.join('. ');
}
$('pointCompare').ontoggle=()=>{
 if($('pointCompare').open)renderPointComparison();
};
$('compareFrom').onchange=$('compareTo').onchange=()=>{update({comparisonFrom:Number($('compareFrom').value),comparisonTo:Number($('compareTo').value)});renderPointComparison(true)};
$('comparisonScale').onchange=()=>{update({comparisonScale:$('comparisonScale').value});renderPointComparison(true)};
let playIndex=0, showPlayhead=false, timer=null;
function displayedIssueRow(project,index){
 if(project.rows===state.rows)return index+1;
 let dataIndex=-1;
 for(let row=1;row<sheetDraft.length;row++){
  if(!sheetDraft[row].some(value=>String(value).trim()))continue;
  if(++dataIndex===index)return row;
 }
 return -1;
}
function focusDataIssue(project,issue){
 const row=displayedIssueRow(project,issue.row);
 if(row<1)return;
 selectStudioSection('data');focusCell(row,issue.column);
 document.activeElement?.setAttribute('aria-invalid','true');
}
function showChartDataIssue(project){
 const issues=chartDataIssues(project),first=issues[0],button=$('jumpToDataIssue');
 button.hidden=!first;
 if(first){
  button.textContent=issues.length+' data '+(issues.length===1?'check':'checks')+' · '+first.message;
  button.onclick=()=>focusDataIssue(project,first);
 }
 $('dataQuality').hidden=!issues.length;
 $('dataQualityHeading').textContent='Data checks ('+issues.length+')';
 $('dataQualityContext').textContent=project.rows===state.rows?'Applied chart data.':'Previewing pending edits. Apply to save the corrections.';
 const list=$('dataQualityIssues');list.replaceChildren();
 for(const issue of issues){
  const item=document.createElement('li'),jump=document.createElement('button');jump.type='button';
  const row=displayedIssueRow(project,issue.row);
  jump.textContent=(row>=1?sheetAddress(row,issue.column)+' · ':'')+project.rows[issue.row][0]+' · '+issue.message;
  jump.onclick=()=>focusDataIssue(project,issue);item.append(jump);list.append(item);
 }
}
function drawPlayhead(){
 const last=state.rows.length-1;
 const progress=last>0?playIndex/last:0;
 const row=state.rows[playIndex];
 $('scrub').value=playIndex;
 $('scrub').setAttribute('aria-valuetext',row?.[0]??'No data points');
 $('playhead').hidden=!row;
 $('playhead').style.left='calc(7px + (100% - 14px) * '+progress+')';
 $('position').value=row?(playIndex+1)+' / '+state.rows.length:'0 / 0';
 const display=previewProject();
 showChartDataIssue(display);
 const focus=showPlayhead&&playIndex<display.rows.length?playIndex:-1;
 clearChartReadout();
 chartExplorer.classList.toggle('line-explorer',lineTypes.includes(display.type));
 $('chart').innerHTML=svg(focus,display,false,null,true);prepareChartKeyboardMarks();
 bindInfographicView($('chart'),display);
 refreshInfoSelection();
 const gestureHints={histogram:'Drag a bin horizontally to change bin count',box:'Drag a distribution horizontally to reorder series',candlestick:'Drag a session vertically to shift all its prices',ohlc:'Drag a session vertically to shift all its prices',horizontal:'Drag bars vertically to rearrange · Alt-drag horizontally to adjust values',bubble:'Drag bubbles to adjust X and Y',pie:'Drag slices around the circle to reorder',donut:'Drag slices around the ring to reorder',radar:'Drag around the centre to reorder categories · Alt-drag along a spoke to adjust values',radarFilled:'Drag around the centre to reorder categories · Alt-drag along a spoke to adjust values'};
 const gesture=display.type==='scatter'&&hasNumericScatter(display)?'Drag points to adjust X and Y':gestureHints[display.type]||'Drag marks to rearrange · Alt-drag to adjust values';
 $('chartInteractionHelp').textContent=display.infographic?'Drag blocks · resize from the bottom-right corner · Shift-click to select several · right-click to format':gesture+(lineTypes.includes(display.type)?' | Shift-drag lines to compare':'')+' | Right-click or Shift+F10 to format';

 fitChartCanvas();
 selectChartOverlay(overlayIndex);
 refreshMultipleSelection();
 if($('sheetChartPreview').open)drawSheetChartPreview();
 if($('pointCompare').open)renderPointComparison();
}
let timelineRows,timelineHeaders,timelineMarkers;
function renderTimeline(){
 if(timelineRows===state.rows&&timelineHeaders===state.headers&&timelineMarkers===state.markers){
  drawPlayhead();
  return;
 }
 timelineRows=state.rows;
 timelineHeaders=state.headers;
 timelineMarkers=state.markers;
 const labels=$('trackLabels'), clips=$('clips'), ruler=$('ruler');
 labels.replaceChildren();
 clips.replaceChildren();
 ruler.replaceChildren();
 const rowCount=state.rows.length;
 const title=document.createElement('div');
 title.textContent=state.headers[0];
 labels.append(title);
 const tickCount=Math.min(8,rowCount);
 for(let i=0;i<tickCount;i++){
  const tick=document.createElement('span');
  tick.textContent=state.rows[Math.round(i*(rowCount-1)/Math.max(1,tickCount-1))][0];
  ruler.append(tick);
 }
 for(let i=1;i<state.headers.length;i++){
  const label=document.createElement('div'),track=document.createElement('div'),clip=document.createElement('div');
  label.textContent=state.headers[i];
  track.className='track';
  clip.className='clip';
  const values=state.rows.reduce((count,row)=>count+(row[i]!==null),0);
  clip.textContent=state.headers[i]+' · '+values+' points';
  track.append(clip);
  labels.append(label);
  clips.append(track);
 }
 $('scrub').max=Math.max(0,rowCount-1);
 for(const id of ['scrub','back','forward','play','addMarker'])$(id).disabled=rowCount===0;
 renderMarkers();
 drawPlayhead();
}
function seek(index){
 pauseMotion();
 setMotionPosition(100);
 playIndex=Math.max(0,Math.min(state.rows.length-1,index));
 showPlayhead=true;
 drawPlayhead();
}
function stopPlayback(){
 if(timer!==null)clearInterval(timer);
 timer=null;
 $('play').textContent='▶ Play';
 $('play').setAttribute('aria-label','Play timeline');
}
$('scrub').oninput=e=>{stopPlayback();seek(Number(e.target.value))};
$('back').onclick=()=>{stopPlayback();seek(playIndex-1)};
$('forward').onclick=()=>{stopPlayback();seek(playIndex+1)};
$('play').onclick=()=>{
 if(timer!==null){stopPlayback();return}
 if(state.rows.length<2){seek(0);return}
 if(playIndex===state.rows.length-1)seek(0);
 else seek(playIndex);
 $('play').textContent='Ⅱ Pause';
 $('play').setAttribute('aria-label','Pause timeline');
 timer=setInterval(()=>{seek(playIndex+1);if(playIndex===state.rows.length-1)stopPlayback()},650);
};
let motionRequest=null,motionPosition=100,motionPresentation=false;
function setMotionPosition(value){
 motionPosition=value;
 $('motionScrub').value=value;
 $('motionPosition').value=Math.round(value)+'%';
 const clickBuild=state.motion==='build'&&state.motionTrigger==='click';
 const plan=chartBuildPlan(state);
 $('previousBuildElement').hidden=!motionPresentation;
 $('previousBuildElement').disabled=value<=0;
 $('nextBuildElement').hidden=!motionPresentation;
 $('nextBuildElement').disabled=motionRequest!==null||value>=100;
 const completed=Math.min(plan.steps,Math.floor(value*plan.steps/100+1e-7));
 if(state.motion==='build')renderBuildCue($('buildStepStatus'),plan,completed,state.motionSequence==='together',motionPresentation);
 else if($('buildStepStatus').textContent)$('buildStepStatus').replaceChildren();
 $('finishMotion').disabled=value===100&&motionRequest===null&&!motionPresentation;
 $('finishMotion').textContent=motionPresentation?'Exit presentation':'Show full chart';
 $('playMotion').textContent=motionRequest!==null?'Ⅱ Pause animation':clickBuild?(motionPresentation?'Restart presentation':'Start presentation'):
  value===100||value===0?'▶ Play animation':'▶ Resume animation';
}
function pauseMotion(){
 if(motionRequest!==null)cancelAnimationFrame(motionRequest);
 motionRequest=null;
 setMotionPosition(motionPosition);
}
let motionSurface=null;
function showMotionPosition(value){
 setMotionPosition(value);
 const project=previewProject();
 const root=chartExplorer.firstElementChild;
 if(project.motion==='build'){
  if(!motionSurface||motionSurface.root!==root||!motionSurface.build){
   clearChartReadout();chartExplorer.innerHTML=svg(-1,project,false,value/100,true);prepareChartKeyboardMarks();
   motionSurface={root:chartExplorer.firstElementChild,build:chartBuildPlan(project)};fitChartCanvas();
  }
  applyChartBuildPlan(motionSurface.root,motionSurface.build,value/100,motionKey(project));
  return;
 }
 if(!motionSurface||motionSurface.root!==root){
  clearChartReadout();
  chartExplorer.innerHTML=svg(-1,project,false,value/100,true);prepareChartKeyboardMarks();
  selectChartOverlay(overlayIndex);
 refreshMultipleSelection();
  fitChartCanvas();
  const mounted=chartExplorer.firstElementChild;
  motionSurface={
   root:mounted,
   series:mounted.querySelector('.series'),
   labels:mounted.querySelector('.data-labels'),
   wipe:mounted.querySelector('clipPath rect'),
   marks:Array.from(mounted.querySelectorAll('[data-motion-start]'),node=>[node,Number(node.dataset.motionStart)]),
   paths:Array.from(mounted.querySelectorAll('.series-path')),
  };
 }
 const frame=motionProgress(value/100,motionKey(project));
 const {series,wipe,marks,paths,labels}=motionSurface;
 labels?.setAttribute('opacity',String(frame));
 if(project.motion==='fade')series?.setAttribute('opacity',frame.toFixed(4));
 if(project.motion==='reveal')wipe?.setAttribute('width',820*frame);
 if(project.motion==='stagger'){
  const opacityAt=start=>Math.max(0,Math.min(1,(frame-start)/.35)).toFixed(4);
  for(const [node,start] of marks)node.setAttribute('opacity',opacityAt(start));
  const opacity=opacityAt(.65);
  for(const path of paths)path.setAttribute('opacity',opacity);
 }
}
$('finishMotion').onclick=()=>{
 motionPresentation=false;pauseMotion();
 showMotionPosition(100);
};
$('motionScrub').onkeydown=event=>{
 if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
 event.preventDefault();motionPresentation=false;stopPlayback();pauseMotion();
 const step=event.shiftKey?10:1;
 const value=event.key==='Home'?0:event.key==='End'?100:Math.max(0,Math.min(100,motionPosition+(event.key==='ArrowLeft'?-step:step)));
 showMotionPosition(value);
};
$('motionScrub').oninput=event=>{
 motionPresentation=false;stopPlayback();
 pauseMotion();
 showMotionPosition(Number(event.target.value));
};
function playMotionRange(from,to){
 stopPlayback();pauseMotion();
 const duration=chartBuildDuration(state)*1000*(to-from)/100;
 let startedAt,lastFrameTime=-Infinity;
 function animate(timestamp){
  startedAt??=timestamp;
  const value=Math.min(to,from+(timestamp-startedAt)/Math.max(1,duration)*(to-from));
  if(value>=to){motionRequest=null;showMotionPosition(to);return}
  motionRequest=requestAnimationFrame(animate);
  if(timestamp-lastFrameTime>=1000/24){showMotionPosition(value);lastFrameTime=timestamp}
 }
 motionRequest=requestAnimationFrame(animate);showMotionPosition(from);
}
function advanceBuildElement(){
 if(!motionPresentation||motionRequest!==null)return;
 const plan=chartBuildPlan(state);if(!plan.steps||motionPosition>=100)return;
 const next=Math.min(plan.steps,Math.floor(motionPosition*plan.steps/100+1e-7)+1);
 const target=next/plan.steps*100;
 if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){showMotionPosition(target);return}
 playMotionRange(motionPosition,target);
}
function previousBuildElement(){
 if(!motionPresentation||motionPosition<=0)return;
 const {steps}=chartBuildPlan(state);
 if(!steps)return;
 pauseMotion();
 const previous=Math.max(0,Math.ceil(motionPosition*steps/100-1e-7)-1);
 showMotionPosition(previous/steps*100);
}
$('previousBuildElement').onclick=previousBuildElement;
$('nextBuildElement').onclick=advanceBuildElement;
$('playMotion').onclick=()=>{
 if(motionRequest!==null){pauseMotion();return}
 stopPlayback();
 if(state.motion==='build'&&state.motionTrigger==='click'){
  pauseMotion();motionPresentation=true;showMotionPosition(0);chartExplorer.focus({preventScroll:true});return;
 }
 motionPresentation=false;
 playMotionRange(motionPosition===100?0:motionPosition,100);
};
let fittingChartCanvas=false;
function fitChartCanvas(){
 if(fittingChartCanvas)return;
 const root=chartExplorer.querySelector(':scope>svg'),stage=$('stage'),layout=$('studioView').querySelector('.layout');
 if(!root||!stage.clientWidth||!stage.clientHeight)return;
 fittingChartCanvas=true;
 try{
  const style=getComputedStyle(stage);
  const paddingX=parseFloat(style.paddingLeft)+parseFloat(style.paddingRight);
  const paddingY=parseFloat(style.paddingTop)+parseFloat(style.paddingBottom);
  const ratio=root.viewBox.baseVal.width/root.viewBox.baseVal.height;
  const desktop=window.matchMedia('(min-width:1101px)').matches&&!$('studioView').classList.contains('full-data');
  if(desktop){
   const monitor=stage.closest('.monitor');
   const chromeHeight=monitor.clientHeight-stage.clientHeight;
   const availableWidth=Math.max(100,stage.clientWidth-paddingX);
   // Give the viewer the height its chart needs, including the message box and tools.
   const focused=$('studioView').classList.contains('viewer-focused');
   const workspaceHeight=focused?Math.max(450,window.innerHeight-80):Math.max(450,Math.ceil(availableWidth/ratio+paddingY+chromeHeight));
   layout.style.height=workspaceHeight+'px';
  }else layout.style.removeProperty('height');
  const width=Math.max(100,stage.clientWidth-paddingX);
  const height=Math.max(100,stage.clientHeight-paddingY);
  const fit=desktop?Math.min(width,height*ratio):width;
  chartExplorer.style.width=fit*Number($('zoom').value)/100+'px';
  chartExplorer.style.maxWidth='none';
  refreshMultipleSelection();
 }finally{fittingChartCanvas=false}
}

function setViewerFocus(focused){
 $('studioView').classList.toggle('viewer-focused',focused);
 $('focusViewer').setAttribute('aria-pressed',String(focused));
 $('focusViewer').textContent=focused?'Restore panels':'Focus chart';
 fitChartCanvas();
}
$('focusViewer').onclick=()=>setViewerFocus(!$('studioView').classList.contains('viewer-focused'));
document.addEventListener('keydown',event=>{
 if(event.key!=='Escape'||event.defaultPrevented||!$('studioView').classList.contains('viewer-focused')||document.querySelector('dialog[open],:popover-open'))return;
 setViewerFocus(false);$('focusViewer').focus({preventScroll:true});
});
for(const [id,section] of [['toggleDatasets','datasets'],['toggleInspector','inspector']]){
 $(id).onclick=()=>{
  const studio=$('studioView');if(studio.classList.contains('viewer-focused'))setViewerFocus(false);
  const hidden=studio.classList.toggle(section+'-collapsed');
  $(id).setAttribute('aria-pressed',String(!hidden));
  if(section==='datasets'&&!hidden){
   $('canvasViewOptions').hidePopover();
   $('addDatasetFiles').focus({preventScroll:true});
   $('datasetsDock').scrollIntoView({block:'start'});
  }
  fitChartCanvas();
 };
}
$('zoom').onchange=fitChartCanvas;
$('canvasBackground').oninput=event=>update({background:event.target.value});
$('canvasTransparent').onchange=event=>update({transparentBackground:event.target.checked});
const chartSizeObserver=new ResizeObserver(fitChartCanvas);
chartSizeObserver.observe($('stage'));

$('webPick').onclick=()=>{selectStudioSection('data');$('urlForm').closest('details').open=true;$('url').focus()};
function renderComparison(){
 if($('compare').hidden)return;
 $('baselineChart').innerHTML=baseline?svg(-1,baseline):'';
 $('currentChart').innerHTML=svg();
 $('restore').disabled=$('openComparison').disabled=!baseline;
 if($('comparisonDialog').open)drawRevisionComparison();
}
function comparisonSvg(){
 if(!baseline)throw Error('Pin a reference before comparing revisions.');
 const width=1728,height=Math.max(chartHeight(baseline),chartHeight(state))+108;
 const panel=(project,x)=>svg(-1,project).replace('<svg ','<svg x="'+x+'" y="76" ');
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'" font-family="system-ui,sans-serif">'+
  '<rect width="'+width+'" height="'+height+'" fill="#101010"/><text x="32" y="40" fill="#fff" font-size="22" font-weight="650">Pinned reference</text>'+
  '<text x="876" y="40" fill="#fff" font-size="22" font-weight="650">Current revision</text>'+panel(baseline,32)+panel(state,876)+'</svg>';
}
function drawRevisionComparison(){$('comparisonPreview').innerHTML=comparisonSvg()}
$('openComparison').onclick=()=>{
 if(!baseline)return;
 drawRevisionComparison();$('comparisonStatus').textContent='';$('comparisonDialog').showModal();
};
$('closeComparison').onclick=()=>$('comparisonDialog').close();
$('downloadComparisonSvg').onclick=()=>download(comparisonSvg(),'image/svg+xml','svg','revision-comparison');
$('downloadComparisonPng').onclick=async event=>{
 const button=event.currentTarget;button.disabled=true;
 try{
  const blob=await svgPng(comparisonSvg());
  download(blob,'image/png','png','revision-comparison');
  $('comparisonStatus').textContent='Comparison downloaded.';
 }catch(error){$('comparisonStatus').textContent=error.message}
 finally{button.disabled=false}
};
$('downloadPointComparison').onclick=()=>{
 renderPointComparison();
 const headers=[...$('pointCompare').querySelectorAll('thead th')].map(node=>node.textContent);
 const scale=['percent','fraction'].includes(state.comparisonScale)?state.comparisonScale:'values',unit=scale==='values'?'':' (%)';
 headers[1]=$('compareFrom').selectedOptions[0].textContent+unit;
 headers[2]=$('compareTo').selectedOptions[0].textContent+unit;
 const project=previewProject(),from=project.rows[Number($('compareFrom').value)],to=project.rows[Number($('compareTo').value)];
 const rows=Array.from({length:chartSeriesCount(project)},(_,index)=>{
  const i=index+1,result=chartPointComparison(from[i],to[i],scale);
  return [project.headers[i],result.from??'',result.to??'',result.difference??'',result.relative??''];
 });
 const csv=[headers,...rows].map(row=>row.map(value=>'"'+String(value).replaceAll('"','""')+'"').join(',')).join('\r\n');
 download(csv,'text/csv;charset=utf-8','csv','point-comparison');
};
function pinReference(){
 baseline=state;
 try{localStorage.setItem('chartform-baseline',JSON.stringify(baseline))}catch{}
 renderComparison();
 notice('Reference pinned.');
}
$('pin').onclick=pinReference;
$('restore').onclick=()=>{if(baseline){update(baseline);notice('Pinned revision restored.')}};
document.addEventListener('keydown',event=>{
 if(event.defaultPrevented||event.isComposing||event.altKey||!(event.metaKey||event.ctrlKey))return;
 if(event.target.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]'))return;
 if(document.querySelector('dialog[open]')||assistantRequest)return;
 const key=event.key.toLowerCase();
 const redoRequested=key==='y'&&!event.shiftKey||key==='z'&&event.shiftKey;
 if(key!=='z'&&!redoRequested)return;
 const route=location.hash;
 if(!['#ai','#studio','#data'].includes(route))return;
 const action=redoRequested?redo:undo;
 const stack=redoRequested?redoStack:undoStack;
 if(!stack.length)return;
 event.preventDefault();
 const message=redoRequested?'Chart edit restored.':'Last chart edit undone.';
 if(route==='#ai')changeAIChartHistory(action,message);
 else changeStudioChartHistory(action,message);
});
function changeStudioChartHistory(action,message){
 if(hasWorkingDataDraft()){
  notice('Apply or discard pending spreadsheet edits before changing chart history.');
  return;
 }
 if(action())notice(message);
}
$('undo').onclick=$('undoData').onclick=()=>changeStudioChartHistory(undo,'Last chart edit undone.');
for(const id of ['redo','redoData'])if($(id))$(id).onclick=()=>changeStudioChartHistory(redo,'Chart edit restored.');
function renderMarkers(){
 const list=$('markerList');
 list.replaceChildren();
 for(const [i,marker] of (state.markers||[]).entries()){
  if(!state.rows[marker.index])continue;
  const wrapper=document.createElement('div');
  const visit=document.createElement('button');
  const remove=document.createElement('button');
  visit.textContent=state.rows[marker.index][0]+' · '+marker.note;
  visit.onclick=()=>{stopPlayback();seek(marker.index);selectStudioSection('preview')};
  const edit=document.createElement('button');
  edit.textContent='Edit';
  edit.setAttribute('aria-label','Edit note for '+state.rows[marker.index][0]);
  edit.onclick=()=>openAnnotation(marker.index,i);
  remove.className='remove-marker';
  remove.textContent='×';
  remove.setAttribute('aria-label','Remove marker '+marker.note);
  remove.onclick=()=>update({markers:state.markers.filter((_,j)=>j!==i)});
  wrapper.append(visit,edit,remove);
  list.append(wrapper);
 }
}
const shapePicker=$('shapePicker');
const shapeGallery=$('shapeGallery');
function openShapeGallery(){
 $('shapeSearch').value='';filterShapeGallery();shapePicker.showModal();$('shapeSearch').focus();
}
$('openShapePicker').onclick=openShapeGallery;
$('closeShapePicker').onclick=()=>shapePicker.close();
$('overlayType').replaceChildren();
for(const type of overlayKinds){
 const option=document.createElement('option');option.value=type;option.textContent=shapeName(type);$('overlayType').append(option);
}
for(const [category,types] of [['Text',['text']],...shapeGroups]){
 const section=document.createElement('section'),heading=document.createElement('h3'),grid=document.createElement('div');
 heading.textContent=category;grid.className='shape-gallery-grid';
 for(const type of types){
  const button=document.createElement('button');
  button.type='button';button.title=shapeName(type);button.dataset.shapeSearch=(shapeName(type)+' '+category).toLowerCase();button.setAttribute('aria-label','Draw '+shapeName(type));
  const markup=type==='text'?'<text x="50" y="80" text-anchor="middle" font-size="90" fill="currentColor" stroke="none">T</text>':connectorKinds.includes(type)?'<path d="'+(type.startsWith('elbow')?'M8 85H50V15H92':type.startsWith('curve')?'M8 85C50 85 50 15 92 15':'M8 85L92 15')+'" fill="none"/>'+(['arrow','doubleArrow','elbowArrow','curveArrow'].includes(type)?'<path d="M72 15H92V35" fill="none"/>':''):normalizedShape(type);
  button.innerHTML='<svg viewBox="-8 -8 116 116" width="28" height="28" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="5" fill-rule="evenodd">'+markup+'</svg>';
  const caption=document.createElement('span');caption.textContent=shapeName(type);button.append(caption);
  button.onclick=()=>{
   if((state.overlays?.length??0)>=50){notice('This chart already has 50 overlays.');return}
   $('overlayType').value=type;
   $('shapePickerLabel').textContent=shapeName(type);
   shapePicker.close();
   setOverlayPlacement(type);
   chartExplorer.focus({preventScroll:true});
  };
  grid.append(button);
 }
 section.append(heading,grid);shapeGallery.append(section);
}
function filterShapeGallery(){
 const terms=$('shapeSearch').value.toLowerCase().trim().split(/\s+/).filter(Boolean);
 let count=0;
 for(const section of shapeGallery.children){
  let visible=0;
  for(const button of section.querySelectorAll('button')){
   button.hidden=!terms.every(term=>button.dataset.shapeSearch.includes(term));
   if(!button.hidden){visible++;count++;}
  }
  section.hidden=!visible;
 }
 $('shapeSearchStatus').textContent=count?count+' '+(count===1?'shape':'shapes'):'No matching shapes. Try a different name or category.';
}
$('shapeSearch').oninput=filterShapeGallery;
shapeGallery.addEventListener('keydown',event=>{
 if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
 const buttons=[...shapeGallery.querySelectorAll('button')].filter(button=>!button.hidden);
 const current=buttons.indexOf(document.activeElement);if(current<0)return;
 let next=current;
 if(event.key==='Home')next=0;
 else if(event.key==='End')next=buttons.length-1;
 else if(event.key==='ArrowRight')next=Math.min(buttons.length-1,current+1);
 else if(event.key==='ArrowLeft')next=Math.max(0,current-1);
 else{
  const origin=buttons[current].getBoundingClientRect(),direction=event.key==='ArrowDown'?1:-1;
  let best=Infinity;
  buttons.forEach((button,index)=>{const r=button.getBoundingClientRect(),dy=(r.top-origin.top)*direction;if(dy<2)return;const score=dy+Math.abs(r.left-origin.left)*2;if(score<best){best=score;next=index;}});
 }
 event.preventDefault();buttons[next]?.focus();
});
const chartOverlayTools=$('chartOverlayTools');
let overlayIndex=-1,overlayDrag=null,overlayTextEditor=null;
const overlayLimit=(value,min=0)=>Math.max(min,Math.min(100,value));
function selectChartOverlay(index){
 overlayIndex=state.overlays?.[index]?index:-1;
 const item=state.overlays?.[overlayIndex];
 $('selectedOverlayTools').hidden=!item;
 if(item){$('overlayColor').value=item.color;syncOverlayDetails(item)}
 else overlayDetails.hidden=true;
 for(const group of chartExplorer.querySelectorAll('[data-overlay]')){
  const selected=Number(group.dataset.overlay)===overlayIndex;
  group.classList.toggle('overlay-selected',selected);
  group.setAttribute('aria-pressed',String(selected));
 }
}
function updateChartOverlay(index,changes){
 const overlays=state.overlays.map((item,i)=>i===index?{...item,...changes}:item);
 const previous=state.overlays[index];
 if(previous&&Object.keys(changes).some(key=>previous[key]!==changes[key]))update({overlays});
}
function editChartOverlayText(index){
 const item=state.overlays?.[index];
 if(item?.type!=='text')return;
 pauseMotion();
 selectChartOverlay(index);
 if(overlayTextEditor){overlayTextEditor.focus();return}
 const input=document.createElement('input');
 input.className='canvas-overlay-text';
 input.type='text';
 input.maxLength=100;
 input.value=item.text;
 input.style.left=Math.min(item.x,65)+'%';
 input.style.top=item.y+'%';
 input.setAttribute('aria-label','Floating text');
 chartExplorer.append(input);
 overlayTextEditor=input;
 let cancelled=false;
 input.onpointerdown=event=>event.stopPropagation();
 input.onkeydown=event=>{
  event.stopPropagation();
  if(event.key==='Escape')cancelled=true;
  if(event.key!=='Escape'&&event.key!=='Enter')return;
  event.preventDefault();
  input.blur();
  chartExplorer.querySelector('[data-overlay="'+index+'"]')?.focus({preventScroll:true});
 };
 input.onblur=()=>{
  overlayTextEditor=null;
  input.remove();
  const text=input.value.trim();
  if(!cancelled&&text)updateChartOverlay(index,{text});
 };
 input.focus({preventScroll:true});
 input.select();
}
$('openOverlays').onclick=openShapeGallery;
$('addChartOverlay').onclick=()=>{
 if((state.overlays?.length??0)>=50){notice('This chart already has 50 overlays.');return}
 setOverlayPlacement($('overlayType').value);
 if(placementType)chartExplorer.focus({preventScroll:true});
};
$('overlayType').onchange=()=>{
 $('shapePickerLabel').textContent=shapeName($('overlayType').value);
 if((state.overlays?.length??0)<50){
  setOverlayPlacement($('overlayType').value);
  chartExplorer.focus({preventScroll:true});
 }
};
$('overlayColor').onchange=event=>updateChartOverlay(overlayIndex,{color:event.target.value});
$('removeOverlay').onclick=()=>{
 const index=overlayIndex;
 if(index<0)return;
 selectedChartObjects.clear();
 overlayIndex=-1;
 update({overlays:state.overlays.filter((_,i)=>i!==index)});
 $('openShapePicker').focus({preventScroll:true});
};
function startChartOverlayDrag(event,group){
 const index=Number(group.dataset.overlay);
 const item=state.overlays?.[index];
 if(event.button!==0||!item)return;
 event.preventDefault();
 stopPlayback();
 pauseMotion();
 clearChartReadout();
 selectChartOverlay(index);
 group.focus({preventScroll:true});
 const bounds=group.ownerSVGElement.getBoundingClientRect();
 overlayDrag={pointer:event.pointerId,index,item,bounds,group,box:chartObjectBounds('overlay:'+index),targets:alignmentTargets(['overlay:'+index]),startX:event.clientX,startY:event.clientY,resize:event.target.classList.contains('overlay-handle'),handle:event.target.dataset.handle||'end',changes:null};
 group.setPointerCapture(event.pointerId);
}
function moveChartOverlay(event){
 const drag=overlayDrag;
 if(!drag||event.pointerId!==drag.pointer)return;
 const dx=(event.clientX-drag.startX)*820/drag.bounds.width;
 const dy=(event.clientY-drag.startY)*chartHeight(state)/drag.bounds.height;
 const angle=drag.resize?-(drag.item.angle??0)*Math.PI/180:0;
 const x=(dx*Math.cos(angle)-dy*Math.sin(angle))/8.2;
 const y=(dx*Math.sin(angle)+dy*Math.cos(angle))/overlayUnitY(state);
 if(!drag.changes&&Math.hypot(event.clientX-drag.startX,event.clientY-drag.startY)<3)return;
 const {item}=drag;
 if(drag.resize){
  if(drag.handle==='rotate'){
   const centerX=drag.bounds.left+item.x*drag.bounds.width/100;
   const centerY=drag.bounds.top+item.y*(overlayUnitY(state)*100)*drag.bounds.height/(100*chartHeight(state));
   const degrees=Math.atan2(event.clientY-centerY,event.clientX-centerX)*180/Math.PI+90;
   drag.changes={angle:event.shiftKey?Math.round(degrees/15)*15:degrees};
  }else if(centeredShape(item.type)){
   const h=drag.handle.includes('w')?-1:drag.handle.includes('e')?1:0;
   const v=drag.handle.includes('n')?-1:drag.handle.includes('s')?1:0;
   const unitY=overlayUnitY(state),originalWidth=Math.abs(item.width),originalHeight=Math.abs(item.height);
   let width=overlayLimit(originalWidth+h*x,1),height=overlayLimit(originalHeight+v*y,1);
   const rotation=(item.angle??0)*Math.PI/180;
   if(!rotation){
    const box={x:(item.x-originalWidth/2)*8.2,y:(item.y-originalHeight/2)*unitY,width:originalWidth*8.2,height:originalHeight*unitY};
    const edge={};
    if(h)edge.x=h<0?0:1;
    if(v)edge.y=v<0?0:1;
    const xLimits=[h*(1-originalWidth)*8.2,h*(100-originalWidth)*8.2].sort((a,b)=>a-b);
    const yLimits=[v*(1-originalHeight)*unitY,v*(100-originalHeight)*unitY].sort((a,b)=>a-b);
    const snapped=InfographicStudio.snapAlignment(drag.group.ownerSVGElement,box,drag.targets,h*(width-originalWidth)*8.2,v*(height-originalHeight)*unitY,{x:xLimits,y:yLimits},event.shiftKey,edge);
    width=overlayLimit(originalWidth+h*snapped.x/8.2,1);
    height=overlayLimit(originalHeight+v*snapped.y/unitY,1);
   }
   const shiftX=h*(width-originalWidth)*8.2/2,shiftY=v*(height-originalHeight)*unitY/2;
   drag.changes={width,height,
    x:overlayLimit(item.x+(shiftX*Math.cos(rotation)-shiftY*Math.sin(rotation))/8.2),
    y:overlayLimit(item.y+(shiftX*Math.sin(rotation)+shiftY*Math.cos(rotation))/overlayUnitY(state))};
  }else if(drag.handle==='start'){
   drag.changes={x:overlayLimit(item.x+x),y:overlayLimit(item.y+y),width:overlayLimit(item.width-x,-100),height:overlayLimit(item.height-y,-100)};
  }else drag.changes={width:overlayLimit(item.width+x,-100),height:overlayLimit(item.height+y,-100)};
  drag.group.innerHTML=chartOverlayMarkup({...item,...drag.changes},true);
 }else{
  const unitY=overlayUnitY(state);
  const raw={x:(overlayLimit(item.x+x)-item.x)*8.2,y:(overlayLimit(item.y+y)-item.y)*unitY};
  const snapped=drag.box?InfographicStudio.snapAlignment(drag.group.ownerSVGElement,drag.box,drag.targets,raw.x,raw.y,
   {x:[-item.x*8.2,(100-item.x)*8.2],y:[-item.y*unitY,(100-item.y)*unitY]},event.shiftKey):raw;
  drag.changes={x:overlayLimit(item.x+snapped.x/8.2),y:overlayLimit(item.y+snapped.y/unitY)};
  drag.group.setAttribute('transform','translate('+((drag.changes.x-item.x)*8.2)+' '+((drag.changes.y-item.y)*overlayUnitY(state))+')');
 }
}
function finishChartOverlayDrag(event){
 const drag=overlayDrag;
 if(!drag||event.pointerId!==drag.pointer)return;
 overlayDrag=null;
 InfographicStudio.clearAlignment(drag.group.ownerSVGElement);
 if(drag.changes&&event.type==='pointerup')updateChartOverlay(drag.index,drag.changes);
 else if(drag.changes){drag.group.removeAttribute('transform');drag.group.innerHTML=chartOverlayMarkup(drag.item,true)}
}
chartExplorer.ondblclick=event=>{
 const note=event.target.closest('[data-note-index]');
 if(note){const index=Number(note.dataset.noteIndex);openAnnotation(state.markers[index].index,index);return}
 const group=event.target.closest('[data-overlay]');
 if(group)editChartOverlayText(Number(group.dataset.overlay));
};
chartExplorer.addEventListener('focusin',event=>{
 const group=event.target.closest('[data-overlay]');
 if(group)selectChartOverlay(Number(group.dataset.overlay));
});
function chartOverlayKey(event,group){
 const index=Number(group.dataset.overlay),item=state.overlays[index];
 const offset={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
 if(offset){
  event.preventDefault();
  const step=event.shiftKey?5:1;
  updateChartOverlay(index,{x:overlayLimit(item.x+offset[0]*step),y:overlayLimit(item.y+offset[1]*step)});
  chartExplorer.querySelector('[data-overlay="'+index+'"]')?.focus({preventScroll:true});
 }else if(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10'){event.preventDefault();openOverlayDetails(group)}
 else if(event.key==='Enter'){event.preventDefault();if(item.type==='text')editChartOverlayText(index);else openOverlayDetails(group)}
 else if(event.key==='Delete'||event.key==='Backspace'){event.preventDefault();$('removeOverlay').click()}
 else if(event.key==='Escape'){selectChartOverlay(-1);chartExplorer.focus({preventScroll:true})}
}
let placementType='',placement=null;
function setOverlayPlacement(type){
 placementType=type;
 chartExplorer.classList.toggle('placing-overlay',Boolean(type));
 $('addChartOverlay').setAttribute('aria-pressed',String(Boolean(type)));
 $('overlayPlacementHint').hidden=!type;
}
function canvasOverlayPoint(event,bounds){
 return {x:overlayLimit((event.clientX-bounds.left)*100/bounds.width),y:overlayLimit((event.clientY-bounds.top)*100*chartHeight(state)/(bounds.height*overlayUnitY(state)*100))};
}
function startOverlayPlacement(event){
 if(event.button!==0||!placementType)return;
 event.preventDefault();
 stopPlayback();
 pauseMotion();
 selectChartOverlay(-1);
 clearChartReadout();
 const root=chartExplorer.querySelector('svg'),bounds=root.getBoundingClientRect();
 const origin=canvasOverlayPoint(event,bounds);
 const group=document.createElementNS('http://www.w3.org/2000/svg','g');
 root.append(group);
 placement={pointer:event.pointerId,type:placementType,bounds,origin,group,item:null};
 chartExplorer.setPointerCapture(event.pointerId);
 moveOverlayPlacement(event);
}
function moveOverlayPlacement(event){
 if(event.pointerId!==placement?.pointer)return;
 const {type,bounds,origin,group}=placement;
 const {x,y}=canvasOverlayPoint(event,bounds);
 const dx=x-origin.x,dy=y-origin.y;
 const oval=centeredShape(type);
 const item={type,text:type==='text'?'Text':'',color:'#849cff',
  x:oval?origin.x+dx/2:origin.x,y:oval?origin.y+dy/2:origin.y,
  width:oval?Math.abs(dx):dx,height:oval?Math.abs(dy):dy};
 placement.item=item;
 group.innerHTML=chartOverlayMarkup(item,false);
}
function finishOverlayPlacement(event){
 if(event.pointerId!==placement?.pointer)return;
 const {item,group}=placement;
 placement=null;
 group.remove();
 setOverlayPlacement('');
 if(event.type!=='pointerup')return;
 if(item.type!=='text'&&Math.hypot(item.width*8.2,item.height*overlayUnitY(state))<4)return;
 if(centeredShape(item.type)&&(!item.width||!item.height))return;
 const overlays=state.overlays??[];
 overlayIndex=overlays.length;
 update({overlays:[...overlays,item]});
 if(item.type==='text')editChartOverlayText(overlayIndex);
 else chartExplorer.querySelector('[data-overlay="'+overlayIndex+'"]')?.focus({preventScroll:true});
}
const overlayDetails=$('overlayDetails');
function overlayGeometry(item){
 const linear=connectorKinds.includes(item.type);
 const dx=item.width*8.2,dy=item.height*overlayUnitY(state);
 return {width:Math.round(linear?Math.hypot(dx,dy):Math.abs(dx)),height:Math.round(Math.abs(dy)),
  angle:Math.round(linear?Math.atan2(dy,dx)*180/Math.PI:item.angle??0)};
}
function syncOverlayDetails(item){
 if(overlayDetails.hidden||!item)return;
 const {width,height,angle}=overlayGeometry(item);
 const text=item.type==='text',oval=centeredShape(item.type);
 $('overlayLengthLabel').hidden=text;
 $('overlayLengthLabel').firstChild.data=oval?'Width':'Length';
 $('overlayLength').value=width;
 $('overlayHeightLabel').hidden=!oval;
 $('overlayHeight').value=height;
 $('overlayAngle').value=angle;
 $('overlayHighlightTools').hidden=!text;
 $('overlayHighlight').value=item.highlight||'#fff083';
}
function openOverlayDetails(group,event){
 const index=Number(group.dataset.overlay),item=state.overlays?.[index];if(!item)return;
 selectChartOverlay(index);chartOverlayTools.hidden=true;
 const form=$('chartContextForm');form.replaceChildren();
 $('chartContextTitle').textContent=shapeName(item.type);
 const field=(name,label,type,value,options)=>{
  const wrapper=document.createElement('label');wrapper.textContent=label;
  const control=document.createElement(type==='select'?'select':'input');control.name=name;
  if(type==='select')for(const [key,text] of options){const option=document.createElement('option');option.value=key;option.textContent=text;control.append(option);}
  else control.type=type;
  control.value=value;wrapper.append(control);form.append(wrapper);return control;
 };
 const text=item.type==='text',linear=connectorKinds.includes(item.type),geometry=overlayGeometry(item);
 if(text){field('text','Text','text',item.text||'').maxLength=100;}
 field('color','Colour','color',item.color);
 const opacity=field('opacity','Opacity (%)','number',Math.round((Number.isFinite(item.opacity)?item.opacity:1)*100));opacity.min=0;opacity.max=100;
 if(text){
  field('font','Font','select',item.font||'system',Object.keys(chartFonts).map(key=>[key,key.replace(/^./,c=>c.toUpperCase())]));
  const size=field('fontSize','Font size','number',item.fontSize||20);size.min=8;size.max=72;
  field('highlight','Highlight','color',item.highlight||'#fff083');
  const highlight=field('useHighlight','Highlight text','checkbox','');highlight.checked=Boolean(item.highlight);
 }else{
  const stroke=field('strokeWidth','Line thickness (px)','number',item.strokeWidth||3);stroke.min=.5;stroke.max=24;stroke.step=.5;
  field('lineStyle','Line style','select',item.lineStyle||'solid',[['solid','Solid'],['dashed','Dashed'],['dotted','Dotted']]);
  const width=field('width',linear?'Length (px)':'Width (px)','number',geometry.width);width.min=1;width.max=950;
  if(!linear){const height=field('height','Height (px)','number',geometry.height);height.min=1;height.max=480;}
 }
 for(const [key,label,value] of [['x','X position (%)',item.x],['y','Y position (%)',item.y],['angle','Angle (°)',geometry.angle]]){
  const input=field(key,label,'number',Math.round(value*100)/100);input.step='any';
  if(key!=='angle'){input.min=0;input.max=100;}
 }
 const pair=(first,second,colour=false)=>{
  const a=form.elements.namedItem(first)?.closest('label'),b=form.elements.namedItem(second)?.closest('label');if(!a||!b)return;
  const row=document.createElement('div');row.className=colour?'context-text-colour':'context-field-pair';a.before(row);row.append(a,b);if(colour)b.classList.add('context-colour-field');
 };
 if(text){pair('font','fontSize');pair('useHighlight','highlight',true);}
 else{pair('lineStyle','color',true);pair('strokeWidth','width');}
 pair('x','y');pair('opacity','angle');
 const apply=document.createElement('button');apply.className='primary';apply.textContent='Apply';
 const remove=document.createElement('button');remove.type='button';remove.textContent='Remove';
 remove.onclick=()=>{selectedChartObjects.clear();overlayIndex=-1;update({overlays:state.overlays.filter((_,i)=>i!==index)});chartContext.hidePopover();chartExplorer.focus({preventScroll:true});};
 form.append(apply,remove);
 form.onsubmit=submit=>{
  submit.preventDefault();const values=new FormData(form),changes={color:values.get('color'),opacity:Number(values.get('opacity'))/100,x:Number(values.get('x')),y:Number(values.get('y'))};
  if(text)Object.assign(changes,{text:values.get('text'),font:values.get('font'),fontSize:Number(values.get('fontSize')),highlight:form.elements.namedItem('useHighlight').checked?values.get('highlight'):'',angle:Number(values.get('angle'))});
  else{
   changes.strokeWidth=Number(values.get('strokeWidth'));changes.lineStyle=values.get('lineStyle');
   if(linear){const angle=Number(values.get('angle'))*Math.PI/180,length=Number(values.get('width'));changes.width=overlayLimit(length*Math.cos(angle)/8.2,-100);changes.height=overlayLimit(length*Math.sin(angle)/overlayUnitY(state),-100);}
   else Object.assign(changes,{width:Number(values.get('width'))/8.2,height:Number(values.get('height'))/overlayUnitY(state),angle:Number(values.get('angle'))});
  }
  updateChartOverlay(index,changes);chartContext.hidePopover();chartExplorer.querySelector('[data-overlay="'+index+'"]')?.focus({preventScroll:true});
 };
 const bounds=group.getBoundingClientRect();showChartContextAt(event||{clientX:bounds.right,clientY:bounds.top});
}
chartExplorer.oncontextmenu=event=>{
 const category=event.target.closest('[data-category-index]');
 if(category){event.preventDefault();openCategoryMoveMenu(Number(category.dataset.categoryIndex),null,event);return}

 const element=event.target.closest('[data-chart-element]');
 if(element){event.preventDefault();openElementContext(element,event);return}
 const group=event.target.closest('[data-overlay]');
 if(!group&&!event.target.closest('svg'))return;
 event.preventDefault();
 if(group){
  openOverlayDetails(group,event);
  return;
 }
 const mark=event.target.closest('[data-chart-row],.markpoint');
 openChartContext(mark?'mark':chartContextTarget(event),event,mark);
};
for(const id of ['overlayLength','overlayHeight','overlayAngle']){
 $(id).onchange=event=>{
  const value=event.target.valueAsNumber;
  const item=state.overlays?.[overlayIndex];
  if(!item||!Number.isFinite(value))return;
  const changes={};
  const linear=connectorKinds.includes(item.type);
  if(linear){
   const length=id==='overlayLength'?Math.max(1,value):Math.hypot(item.width*8.2,item.height*overlayUnitY(state));
   const angle=id==='overlayAngle'?value*Math.PI/180:Math.atan2(item.height*overlayUnitY(state),item.width*8.2);
   changes.width=overlayLimit(length*Math.cos(angle)/8.2,-100);
   changes.height=overlayLimit(length*Math.sin(angle)/overlayUnitY(state),-100);
  }else if(id==='overlayLength')changes.width=overlayLimit(value/8.2,1);
  else if(id==='overlayHeight')changes.height=overlayLimit(value/overlayUnitY(state),1);
  else changes.angle=value%360;
  updateChartOverlay(overlayIndex,changes);
  syncOverlayDetails(state.overlays[overlayIndex]);
 };
}
$('overlayHighlight').oninput=event=>updateChartOverlay(overlayIndex,{highlight:event.target.value});
$('clearOverlayHighlight').onclick=()=>updateChartOverlay(overlayIndex,{highlight:''});
const chartContext=$('chartContext');
chartExplorer.addEventListener('pointerover',highlightChartElement);
$('restoreLegendEntries').onclick=()=>update({legend:true,hiddenLegends:[],legendNames:{},legendPositions:{}});

function contextField(form,id){
 const original=$(id),label=original.closest('label');
 const field=label.cloneNode(true),control=field.querySelector('input,select');
 control.removeAttribute('id');
 control.name=id;
 control.value=original.value;
 if(control.type==='checkbox')control.checked=original.checked;
 form.append(field);
 return control;
}
function chartMarkPointColor(project,row,series){
 const custom=project.pointColors?.[row+':'+series];
 if(colorHex(custom))return custom;
 const value=project.rows[row]?.[series+1];
 if(priceChartTypes.includes(project.type)){
  const prices=project.rows[row];
  return seriesColor(project,prices?.[4]<prices?.[1]?1:0);
 }
 if(project.type==='waterfall'&&value<0)return '#bd5164';
 if(project.type==='heatmap'){
  if(value<0)return '#e26b7a';
  const signed=Number(project.heatmapLimit)>0&&Number(project.heatmapLimit)<=1e100||
   project.rows.some(values=>values.slice(1).some(number=>number<0));
  if(value===0&&signed)return '#8b8b8b';
 }
 return pointColor(project,row,series);
}
function openChartContext(kind,event,mark){
 clearChartReadout();
 selectChartOverlay(-1);
 const form=$('chartContextForm');
 form.className='';
 form.replaceChildren();
 const histogramRows=mark?.dataset.histogramBin===undefined?[]:histogramBinRows(state,Number(mark.dataset.histogramBin));
 const histogramKeys=new Set(histogramRows.map(row=>row+':0'));
 const binColorKeys=Object.keys(state.pointColors??{}).filter(key=>histogramKeys.has(key)&&colorHex(state.pointColors[key]));
 const binColorKey=binColorKeys.at(-1)??(histogramRows.length?histogramRows[0]+':0':null);
 const binColor=binColorKey&&state.pointColors?.[binColorKey]||state.color;
 const heading={labels:'Data labels',title:'Chart title',xAxis:'Horizontal axis',yAxis:'Vertical axis',grid:'Gridlines',mark:binColorKey?'Histogram bin':'Data mark',legend:'Legend',chart:'Chart options'};
 $('chartContextTitle').textContent=heading[kind];
 const controls={labels:['dataLabels','dataLabelPosition','dataLabelContent','dataLabelSize','dataLabelDensity'],title:['title','subtitle','chartFont'],xAxis:['xTitle','showXAxis'],yAxis:['yTitle','showYAxis'],grid:['grid','gridHorizontal','gridVertical'],mark:[],legend:['legend'],chart:['title','legend','grid','background']}[kind];
 if(['xAxis','yAxis'].includes(kind)&&supportsAxisLabelSize(state.type))controls.push('axisLabelSize');
 const ranges=[];
 if(kind==='xAxis'&&!axislessTypes.includes(state.type)){
  if(hasNumericScatter(state))ranges.push('xMin','xMax');
  else if(state.type==='horizontal')ranges.push('valueMin','valueMax');
 }
 if(kind==='yAxis'&&state.type!=='horizontal'&&valueRangeTypes(state.type))ranges.push('valueMin','valueMax');
 for(const id of [...controls,...ranges])contextField(form,id);
 if(kind==='grid'){
  const label=document.createElement('label');
  label.textContent='Gridline color';
  const input=document.createElement('input');
  input.type='color';input.name='gridColor';
  input.value=colorHex(state.gridColor)?state.gridColor:'#e7e8ef';
  label.append(input);form.append(label);
 }
 if(binColorKey){
  contextField(form,'color').value=binColor;
 }else if(kind==='mark'||kind==='legend'){
  const series=contextField(form,'colorSeries');
  const row=kind==='mark'&&state.type!=='box'?mark?.dataset.chartRow:undefined;
  const point=row===undefined?null:contextField(form,'colorPoint');
  const color=contextField(form,'color');
  series.value=mark?.dataset.chartSeries??'0';
  if(point)point.value=row;
  const refreshColor=()=>{
   const index=Number(series.value),value=point?.value;
   color.value=value!==undefined&&value!==''?chartMarkPointColor(state,Number(value),priceChartTypes.includes(state.type)?0:index):seriesColor(state,index);
  };
  series.onchange=refreshColor;
  if(point)point.onchange=refreshColor;
  refreshColor();
 }
 const status=document.createElement('p');
 status.className='status';status.setAttribute('role','status');
 const button=document.createElement('button');
 button.className='primary';button.textContent='Apply';
 form.append(button,status);
 if(binColorKeys.length){
  const reset=document.createElement('button');
  reset.type='button';reset.textContent='Reset bin color';
  reset.onclick=()=>{
   const pointColors={...state.pointColors};
   binColorKeys.forEach(key=>delete pointColors[key]);
   update({pointColors});
   chartContext.hidePopover();
   chartExplorer.focus({preventScroll:true});
  };
  form.append(reset);
 }
 if(kind==='mark'&&mark?.matches('[data-draggable-bar]')){const move=document.createElement('button');move.type='button';move.textContent='Rearrange bar…';move.onclick=()=>openCategoryMoveMenu(Number(mark.dataset.chartRow),Number(mark.dataset.chartSeries),event);form.append(move)}
 const removable={grid:{grid:false},xAxis:{showXAxis:false},yAxis:{showYAxis:false},labels:{dataLabels:false},legend:{legend:false}};
 if(removable[kind]){
  const remove=document.createElement('button');remove.type='button';remove.textContent='Remove '+heading[kind].toLowerCase();
  remove.onclick=()=>{update(removable[kind]);chartContext.hidePopover()};form.append(remove);
 }
 form.onsubmit=submit=>{
  submit.preventDefault();
  const changes={};
  for(const id of [...controls,...ranges]){
   const control=form.elements.namedItem(id);
   changes[id]=control.type==='checkbox'?control.checked:control.value;
  }
  for(const [min,max] of [['valueMin','valueMax'],['xMin','xMax']]){
   if(ranges.includes(min)&&!axisRange(changes[min],changes[max])&&(changes[min]!==''||changes[max]!=='')){
    status.textContent='Enter both limits, with the minimum below the maximum.';
    return;
   }
  }
  if(kind==='grid'){
   const gridColor=form.elements.namedItem('gridColor').value;
   if(gridColor!==(state.gridColor||'#e7e8ef'))changes.gridColor=gridColor;
  }
  if(binColorKey){
   const color=form.elements.namedItem('color').value;
   if(color!==binColor)changes.pointColors={...state.pointColors,[binColorKey]:color};
  }else if(kind==='mark'||kind==='legend'){
   const series=Number(form.elements.namedItem('colorSeries').value);
   const point=form.elements.namedItem('colorPoint')?.value;
   const color=form.elements.namedItem('color').value;
   const pointSeries=priceChartTypes.includes(state.type)?0:series;
   if(point!==undefined&&point!==''&&color!==chartMarkPointColor(state,Number(point),pointSeries)){changes.pointColors={...state.pointColors,[point+':'+pointSeries]:color};changes.legend=true;}
   else if((point===undefined||point==='')&&color!==seriesColor(state,series)){
    if(series===0)changes.color=color;
    else changes.seriesColors={...state.seriesColors,[series]:color};
   }
  }
  update(changes);
  chartContext.hidePopover();
  chartExplorer.focus({preventScroll:true});
 };
 compactContextForm(form);
 if(!chartContext.matches(':popover-open'))chartContext.showPopover();
 chartContext.style.left=Math.max(8,Math.min(event.clientX,window.innerWidth-chartContext.offsetWidth-8))+'px';
 chartContext.style.top=Math.max(8,Math.min(event.clientY,window.innerHeight-chartContext.offsetHeight-8))+'px';
 form.querySelector('input,select')?.focus({preventScroll:true});
}
function chartContextTarget(event){
 const tagged=event.target.closest('[data-chart-edit]')?.dataset.chartEdit;
 if(tagged)return tagged;
 const root=chartExplorer.querySelector('svg');
 const bounds=root.getBoundingClientRect();
 const [left,top,right,bottom]=root.dataset.plot.split(',').map(Number);
 const x=(event.clientX-bounds.left)*820/bounds.width,y=(event.clientY-bounds.top)*chartHeight(state)/bounds.height;
 const axes=!axislessTypes.includes(state.type),plotLeft=left;
 if(y<78)return 'title';
 if(y<top&&y>=84||['pie','donut'].includes(state.type)&&x>500&&y>130&&y<380)return 'legend';
 if(axes&&y>=bottom-5&&x>=plotLeft-12&&x<=right+12)return 'xAxis';
 if(axes&&x<plotLeft&&y>=top-12&&y<bottom)return 'yAxis';
 if(axes&&x>=plotLeft&&x<=right&&y>=top&&y<=bottom)return 'grid';
 return 'chart';
}
$('closeChartContext').onclick=()=>chartContext.hidePopover();
let editingAnnotation=null;
function openAnnotation(index,editIndex=null){
 if(!state.rows.length)return;
 stopPlayback();
 pauseMotion();
 editingAnnotation=editIndex===null?null:state.markers[editIndex];
 $('annotationHeading').textContent=editingAnnotation?'Edit chart note':'Add chart note';
 const point=$('annotationPoint'),text=$('annotationText');
 point.replaceChildren();
 state.rows.forEach(([category],i)=>{
  const option=document.createElement('option');
  option.value=i;option.textContent=category;
  point.append(option);
 });
 point.value=Math.min(index,state.rows.length-1);
 text.value=editingAnnotation?.note??'';
 text.setCustomValidity('');
 $('annotationDialog').showModal();
 text.focus();
}
$('annotateChart').onclick=()=>openAnnotation(lastInspectedRow??playIndex);
$('addMarker').onclick=()=>openAnnotation(playIndex);
$('cancelAnnotation').onclick=()=>$('annotationDialog').close();
$('annotationText').oninput=event=>event.target.setCustomValidity('');
$('annotationForm').onsubmit=event=>{
 event.preventDefault();
 const text=$('annotationText'),note=text.value.trim();
 if(!note){
  text.setCustomValidity('Enter a note.');
  text.reportValidity();
  return;
 }
 const marker={...editingAnnotation,index:Number($('annotationPoint').value),note};
 const markers=state.markers??[];
 update({markers:editingAnnotation?markers.map(existing=>existing===editingAnnotation?marker:existing):[...markers,marker]});
 $('annotationDialog').close();
 notice('Note saved.');
};
$('timelinePanel').ontoggle=()=>{if(!$('timelinePanel').open)stopPlayback()};
const templateGroups={
 compare:{headers:['Category','Current','Previous'],rows:[['North',42,35],['South',33,29],['East',54,48],['West',39,43]]},
 trend:{headers:['Month','Actual','Plan'],rows:[['Jan',24,26],['Feb',29,28],['Mar',31,31],['Apr',27,34],['May',43,37],['Jun',50,40]]},
 parts:{headers:['Channel','Share (%)'],rows:[['Direct',38],['Search',29],['Referral',20],['Social',13]]},
 distribution:{headers:['Order','Minutes'],rows:[9,12,14,17,18,19,20,23,24,25,28,31,35,41,47].map((n,i)=>[String(i+1),n])},
 relationship:{headers:['Hours studied','Score'],rows:[['1',52],['2',57],['3',55],['4',68],['5',71],['6',70],['8',87],['9',91]]}
};
const sampleStock={headers:['Session','Open','High','Low','Close'],rows:[['Mon',101,106,99,104],['Tue',104,109,103,107],['Wed',107,108,102,103],['Thu',103,110,103,109],['Fri',109,111,105,108]],xTitle:'Trading session',yTitle:'Sample price',seriesColors:{1:'#b44b60'}};
const templateEntries=[
 ['parts','normalized','Regional revenue mix','#4166c1',{headers:['Region','Products','Services','Subscriptions'],rows:[['North',50,30,20],['South',34,22,44],['East',61,23,16],['West',20,32,48]]}],
 ['trend','candlestick','Daily price candles','#218378',sampleStock],
 ['trend','ohlc','Open-high-low-close','#218378',sampleStock],
 ['relationship','bubble','Campaign reach and conversion','#496bcc',{headers:['Spend','Conversions','Reach'],rows:[['12',46,180],['18',54,260],['23',68,430],['28',64,380],['38',82,690]],xTitle:'Campaign spend',yTitle:'Conversions'}],
 ['compare','radar','Team capability profile','#4d62bc',{headers:['Capability','Team A','Team B'],rows:[['Quality',84,73],['Speed',68,87],['Coverage',79,70],['Reliability',91,81],['Flexibility',72,88]]}],
 ['compare','radarFilled','Product scorecard','#8353ad',{headers:['Metric','Product'],rows:[['Usability',88],['Performance',71],['Support',77],['Features',82],['Value',70]]}],
 ['compare','funnel','Sales pipeline','#286b9a',{headers:['Stage','Leads'],rows:[['Visitors',1000],['Sign-ups',620],['Qualified',390],['Proposals',210],['Closed',84]]}],
 ['parts','treemap','Revenue by category','#3e62ba',{headers:['Category','Revenue'],rows:[['Core services',42],['Subscriptions',23],['Consulting',18],['Support',9],['Other',8]]}],
 ['distribution','box','Delivery time by team','#227780',{headers:['Order','Team A','Team B'],rows:[[1,12,14],[2,16,21],[3,19,20],[4,20,24],[5,21,25],[6,23,26],[7,26,29],[8,49,31]].map(([n,a,b])=>[String(n),a,b])}],

 ['compare','bar','Regional sales','#4262be'],
 ['compare','bar','Quarterly revenue and cost','#4262be',{headers:['Quarter','Revenue','Cost'],rows:[['Q1',100,80],['Q2',200,130],['Q3',150,90],['Q4',50,40]],motion:'build',motionTrigger:'click'}],
 ['compare','horizontal','Sales by region','#227372'],
 ['compare','stacked','Quarterly sales mix','#714c9c',{headers:['Quarter','Online','Stores'],rows:[['Q1',22,16],['Q2',32,18],['Q3',35,22],['Q4',47,25]]}],
 ['compare','lollipop','Regional performance','#a74f32'],
 ['compare','waterfall','Budget changes','#3d6986',{headers:['Item','Change'],rows:[['Opening budget',100],['Sales',35],['Payroll',-25],['Operations',-18],['Other income',10]]}],
 ['trend','line','Revenue over time','#385dca'],
 ['trend','step','Subscription price changes','#7a539c',{headers:['Month','Price'],rows:[['Jan',14],['Feb',14],['Mar',16],['Apr',16],['May',19],['Jun',19]]}],
 ['trend','area','Monthly signups','#267c71',{headers:['Month','Signups'],rows:[['Jan',24],['Feb',29],['Mar',34],['Apr',28],['May',42],['Jun',53]]}],
 ['trend','combo','Actual and planned revenue','#2b6487'],
 ['parts','pie','Traffic sources','#a7523c'],
 ['parts','donut','Traffic channel share','#4e62a0'],
 ['distribution','histogram','Delivery times','#28796f'],
 ['relationship','scatter','Study time and scores','#6b54a0',{xTitle:'Hours studied',yTitle:'Score'}],
 ['relationship','heatmap','Weekly workload','#2c6eaa',{headers:['Day','Support','Operations','Sales'],rows:[['Mon',14,21,13],['Tue',17,29,21],['Wed',29,19,17],['Thu',24,25,13],['Fri',20,12,26]]}],
 ['compare','bar','Store inventory gaps','#39766a',{headers:['Store','Inventory change'],rows:[['Central',16],['Cedar',-8],['Northgate',12],['Market',-5],['Lakeside',3]],yTitle:'Units above or below plan',legend:false}],
 ['compare','bar','Library visits by branch','#455ab4',{headers:['Branch','Weekday','Weekend'],rows:[['Central',185,232],['East',104,146],['River',126,158],['West',96,114]],yTitle:'Average visits per day'}],
 ['compare','horizontal','Transit ridership by route','#197e75',{headers:['Route','Riders'],rows:[['Airport Express',15820],['Central Loop',12300],['Riverside Local',9170],['University Shuttle',6780],['West Connector',4010]],legend:false,xTitle:'Weekly boardings'}],
 ['compare','stacked','Grid electricity sources','#317a58',{headers:['Month','Solar','Wind','Hydro'],rows:[['Apr',32,24,43],['May',42,27,46],['Jun',54,19,41],['Jul',62,17,38]],yTitle:'MWh',seriesColors:{1:'#6a68b2',2:'#3e879e'}}],
 ['parts','normalized','Device mix by cohort','#5462ba',{headers:['Cohort','Phone','Computer','Tablet'],rows:[['New',90,32,8],['Returning',62,72,16],['Subscribed',26,58,16]],seriesColors:{1:'#298166',2:'#b66637'}}],
 ['compare','lollipop','Museum member satisfaction','#9a4c62',{headers:['Exhibit','Positive ratings (%)'],rows:[['Design',94],['Space',87],['Oceans',81],['History',76],['Photography',68]],valueMax:'100',legend:false}],
 ['compare','waterfall','Inventory movement bridge','#28776b',{headers:['Movement','Units'],rows:[['Receipts',85],['Shipments',-104],['Returns',12],['Write-offs',-7]],waterfallOpening:'250',waterfallTotal:true,yTitle:'Units'}],
 ['trend','line','Reservoir levels over time','#2a73a1',{headers:['Month','North dam','South dam'],rows:[['Jan',72,65],['Feb',78,69],['Mar',84,76],['Apr',82,81],['May',71,75],['Jun',64,68]],yTitle:'Capacity filled (%)',valueMax:'100',points:true}],
 ['trend','step','Warehouse staffing by shift','#8054a8',{headers:['Time','Staff on duty'],rows:[['06:00',12],['08:00',28],['10:00',28],['12:00',22],['14:00',22],['16:00',9]],yTitle:'Staff',legend:false}],
 ['trend','area','Community garden harvest','#487d37',{headers:['Week','Harvest (kg)'],rows:[['1',3],['2',7],['3',11],['4',25],['5',34],['6',27],['7',19],['8',12]],points:false,legend:false}],
 ['trend','combo','Café orders and weekly goal','#397f83',{headers:['Week','Orders','Goal'],rows:[['1',310,340],['2',368,340],['3',354,360],['4',392,380],['5',429,400]],seriesColors:{1:'#a35736'},yTitle:'Orders'}],
 ['parts','pie','Parkland by habitat','#397a52',{headers:['Habitat','Hectares'],rows:[['Woodland',52],['Meadow',23],['Wetland',15],['Grassland',10]],dataLabels:true}],
 ['parts','donut','Event registrations by ticket','#345d9e',{headers:['Ticket','Registrations'],rows:[['General',168],['Student',74],['Member',42],['Guest',16]],dataLabels:true}],
 ['parts','treemap','Project hours by workstream','#367989',{headers:['Workstream','Hours'],rows:[['Engineering',170],['Research',78],['Design',67],['Testing',55],['Operations',35],['Writing',25]]}],
 ['compare','funnel','Hiring stage progression','#6253a4',{headers:['Stage','Applicants'],rows:[['Applied',480],['Screened',190],['Interviewed',76],['Finalists',24],['Hired',12]],dataLabels:true}],
 ['compare','radar','Neighborhood walkability','#4368a5',{headers:['Criterion','Old Town','East Side'],rows:[['Sidewalks',78,62],['Crossings',86,57],['Lighting',73,88],['Access',91,69],['Shade',55,82]],valueMax:'100'}],
 ['compare','radarFilled','Workshop feedback profile','#a05779',{headers:['Criterion','Participant score'],rows:[['Clarity',90],['Pacing',70],['Relevance',87],['Practice',75],['Materials',84]],valueMax:'100'}],
 ['distribution','box','Queue times by service desk','#267c7c',{headers:['Sample','Walk-in','Appointment'],rows:[[7,3],[9,4],[11,4],[12,5],[14,5],[17,6],[18,7],[22,8],[31,9],[46,15]].map((row,i)=>[String(i+1),...row]),yTitle:'Wait (min)'}],
 ['distribution','histogram','Exam score distribution','#5861a7',{headers:['Candidate','Score'],rows:[42,51,52,59,61,63,66,66,67,68,69,71,72,74,74,76,79,80,83,84,89,94].map((score,i)=>[String(i+1),score]),histogramMin:'40',histogramMax:'100',histogramBinCount:'6',xTitle:'Score'}],
 ['relationship','scatter','Apartment size and rent','#7155a0',{headers:['Floor area (m²)','Monthly rent'],rows:[['30',810],['39',1010],['44',970],['52',1190],['56',1270],['60',1220],['74',1580],['81',1680]],xTitle:'Floor area (m²)',yTitle:'Monthly rent',scatterTrendline:true}],
 ['relationship','bubble','Support volume and response','#a2524b',{headers:['Weekly tickets','Median response (h)','Active customers'],rows:[['75',4,520],['106',3.2,680],['124',4.9,710],['183',7.3,1100],['242',8.2,1560]],xTitle:'Weekly tickets',yTitle:'Median response (h)'}],
 ['relationship','heatmap','Gym usage by time slot','#654da3',{headers:['Day','Morning','Midday','Evening'],rows:[['Mon',72,39,92],['Tue',67,43,84],['Wed',71,44,88],['Thu',69,46,79],['Fri',55,58,61],['Sat',88,74,33],['Sun',80,63,27]]}],
 ['trend','candlestick','Commodity price range','#21776d',{headers:['Session','Open','High','Low','Close'],rows:[['Mon',62,66,60,65],['Tue',65,67,61,63],['Wed',63,70,62,69],['Thu',69,72,66,67],['Fri',67,73,66,72]],yTitle:'Sample price per unit',seriesColors:{1:'#a34761'}}],
 ['trend','ohlc','Weekly exchange rate range','#385f9d',{headers:['Week','Open','High','Low','Close'],rows:[['1',1.09,1.12,1.08,1.11],['2',1.11,1.13,1.09,1.10],['3',1.10,1.11,1.06,1.08],['4',1.08,1.12,1.07,1.11],['5',1.11,1.14,1.10,1.13]],yTitle:'Sample exchange rate',seriesColors:{1:'#ac563f'}}],
];
function projectFromTemplate([purpose,type,title,color,overrides]){
 return {...initial,...templateGroups[purpose],...overrides,title,type,color,subtitle:'',source:'Illustrative dataset',link:'',sourceNote:''};
}
function startGalleryTemplate(name){
 if(!name)return 'Enter a template name. For example, “Start from template Reservoir levels over time”.';
 if(editingInfoChart)return 'Return to the infographic before opening a new template.';
 if(hasFormulaDrafts())return 'Apply or discard pending formula edits before opening a template.';
 if(hasWorkingDataDraft())return 'Apply or discard pending spreadsheet edits before opening a template.';
 const key=name.trim().replace(/^["“]|["”]$/g,'').trim().replace(/\s+/g,' ').toLowerCase();
 const chart=templateEntries.find(entry=>entry[2].toLowerCase()===key);
 const layout=InfographicStudio.galleryPresets.find(([id,title])=>id===key||title.toLowerCase()===key);
 if(!chart&&!layout)return 'I couldn’t find that template. Copy its name from the Templates gallery and try again.';
 openTemplateProject(chart?projectFromTemplate(chart):InfographicStudio.example(layout[0],initial));
 return 'Opened “'+(chart?chart[2]:layout[1])+'” with editable sample data.';
}
function openTemplateProject(project){
 if(hasFormulaDrafts()){notice('Apply or discard formula edits before opening a template');return;}formulaDrafts.clear();
 selectedInfoBlocks.clear();
 update({...project,projectName:state.projectName,referenceImage:state.referenceImage,referenceName:state.referenceName});
 selectStudioSection(project.infographic?'infographicPanel':'data');
 location.hash='studio';
}
function makeTemplateCard(entry,project=projectFromTemplate(entry)){
 const [purpose,type,title]=entry;
 const card=document.createElement('button');
 card.type='button';
 card.className='template-card';
 card.dataset.purpose=purpose;
 const graphic=document.createElement('span');
 graphic.className='template-graphic';
 graphic.setAttribute('aria-hidden','true');
 graphic.inert=true;
 graphic.innerHTML=svg(-1,{...project,transparentBackground:true});
 const name=document.createElement('strong');
 name.textContent=title;
 const detail=document.createElement('span');
 detail.textContent=Array.from($('type').options).find(option=>option.value===type).textContent;
 card.dataset.search=(title+' '+detail.textContent+' '+purpose+' '+templateKeywords(type)).toLowerCase();
 card.append(graphic,name,detail);
 card.onclick=()=>openTemplateProject(project);
 return card;
}
function renderTemplateLibrary(){
 const cards=$('templateCards');
 for(const entry of templateEntries)cards.append(makeTemplateCard(entry));
 filterTemplateLibrary();
}
const homeDemos=[...document.querySelectorAll('[data-home-demo]')];
let homeProject;
function homeExampleProject(type){
 if(InfographicStudio.presets.some(p=>p[0]===type))return InfographicStudio.example(type,initial);
 const entry=templateEntries.find(item=>item[1]===(chartAliases[type]||type));
 if(!entry)throw Error('This chart example is unavailable. Choose a template instead.');
 const project=projectFromTemplate(entry);
 const palettes={
  line:{color:'#2455c6',seriesColors:{1:'#087d74'}},
  normalized:{color:'#2455c6',seriesColors:{1:'#087d74',2:'#7848b5'}},
  radar:{color:'#7848b5',seriesColors:{1:'#087d74'}},
  candlestick:{color:'#087d74',seriesColors:{1:'#af3f62'}},
 };
 return {...project,...palettes[type]};
}
function homeBoardProject(type){
 const source=homeExampleProject(type==='report'?'scorecard':type),byId=new Map(source.infographic.blocks.map(b=>[b.id,b]));
 const place=(id,x,y,width,height,fontSize)=>({...byId.get(id),x,y,width,height,...(fontSize?{fontSize}:{})});
 let blocks=[place('headline',32,18,756,48,28)];
 if(type==='flow')blocks.push(...['revenue','cost','profit'].map((id,i)=>place(id,32+i*258,88,240,88,32)),place('money-flow',32,198,756,244));
 else if(type==='comparison')blocks.push(place('score-a',32,88,368,88,32),place('score-b',420,88,368,88,32),place('compare',32,198,756,244));
 else blocks.push(...['total-a','total-b','difference','percentage'].map((id,i)=>place(id,32+i*194,88,174,88,28)),place('compare',32,198,496,244),place('composition',548,198,240,244));
 return {...source,title:type==='report'?'Regional performance':source.title,infographic:InfographicStudio.normalize({format:'landscape',blocks}),motion:'none'};
}
function decorateHomeBoard(container){
 container.querySelectorAll('[data-info-kind="metric"]').forEach((node,i)=>node.style.setProperty('--home-i',i));
 container.querySelectorAll('[data-draggable-bar]').forEach((node,i)=>node.style.setProperty('--home-i',i));
}
function chooseHomeDemo(type){
 homeProject=homeBoardProject(type);
 for(const button of homeDemos)button.setAttribute('aria-pressed',button.dataset.homeDemo===type);
 $('introChart').innerHTML=svg(-1,homeProject);bindInfographicView($('introChart'),homeProject);decorateHomeBoard($('introChart'));
}
for(const button of homeDemos)button.onclick=()=>chooseHomeDemo(button.dataset.homeDemo);
for(const button of document.querySelectorAll('[data-open-story]'))button.onclick=()=>{const project=homeExampleProject(button.dataset.openStory);if(button.dataset.storyMotion)Object.assign(project,{motion:'build',motionTrigger:'click',motionSequence:'elements'});openTemplateProject(project);if(button.dataset.storyMotion)selectStudioSection('animationPanel');if(button.hasAttribute('data-story-export'))$('export').click();};
$('homeDatasets').addEventListener('click',event=>{
 if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
 window.addEventListener('hashchange',()=>{
  selectStudioSection('datasetPanel');
  $('addDatasetFiles').focus({preventScroll:true});
  $('datasetsDock').scrollIntoView({block:'start'});
 },{once:true});
});
function initHomeReveals(){
 if(typeof IntersectionObserver!=='function'||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const targets=document.querySelectorAll('#homeView .home-section-heading, #homeExampleCards .template-card, #homeView .home-workflow li, #homeView .home-story-copy, #homeView .home-story-figure, #homeView .feature-demo, #homeView .home-formats, #homeView .home-questions, #homeView .home-composition-frame');
 const observer=new IntersectionObserver(entries=>{
  for(const entry of entries){
   if(!entry.isIntersecting)continue;
   entry.target.classList.remove('home-await');
   entry.target.classList.add('home-revealed');
   observer.unobserve(entry.target);
  }
 },{rootMargin:'0px 0px -7% 0px'});
 for(const target of targets){target.classList.add('home-await');observer.observe(target);}
}
function initHomeMotion(){
 const demos=document.querySelectorAll('[data-motion-demo]');
 const preference=window.matchMedia('(prefers-reduced-motion: reduce)');
 const refresh=()=>{
  document.documentElement.classList.toggle('home-motion-paused',preference.matches||document.hidden);
  document.dispatchEvent(new Event('chartform:home-motion'));
 };
 preference.addEventListener('change',refresh);
 document.addEventListener('visibilitychange',refresh);
 if(typeof IntersectionObserver==='function'){
  const observer=new IntersectionObserver(entries=>{for(const entry of entries)entry.target.classList.toggle('demo-running',entry.isIntersecting);},{threshold:.15});
  demos.forEach(demo=>observer.observe(demo));
 }
 refresh();
}
function initHomeScrollStory(){
 const sequence=$('homeScrollSequence');
 if(!sequence)return;
 const stage=sequence.querySelector('.home-scroll-stage');
 const description=$('homeScrollDescription');
 const descriptions=['Bring in a table from CSV, Excel, or your clipboard.','Put charts, key figures, and text together in an infographic.','Drag bars to reorder a chart while keeping its data connected.','Arrange charts and infographics in a single slide deck.','Export a slide as a transparent PNG or SVG.','Download the full deck as PowerPoint or PDF.'];
 const scenes=[...sequence.querySelectorAll('.scroll-scene')];
 const preview=sequence.querySelector('.scroll-product');
 const features=[...document.querySelectorAll('#homeView .home-story')];
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const compact=matchMedia('(max-width:760px), (max-height:650px)');
 const clamp=value=>Math.max(0,Math.min(1,value));
 const ease=value=>value*value*(3-2*value);
 let queued=false,chapter,wasStill;
 const render=()=>{
  queued=false;
  if(!['','#intro'].includes(location.hash))return;
  const still=reduced.matches||compact.matches;
  const paused=document.documentElement.classList.contains('home-motion-paused');
  if(still!==wasStill){
   wasStill=still;
   sequence.classList.toggle('scroll-animated',!still);
   chapter=undefined;
  }
  if(!still&&paused)return;
  const stickyTop=parseFloat(getComputedStyle(stage).top)||0;
  const distance=Math.max(1,sequence.offsetHeight-stage.offsetHeight);
  const progress=still?1:clamp((stickyTop-sequence.getBoundingClientRect().top)/distance);
  const position=progress*scenes.length-.5;
  const visiblePosition=Math.max(0,Math.min(scenes.length-1,position));
  const next=still?-1:Math.min(scenes.length-1,Math.floor(progress*scenes.length));
  sequence.style.setProperty('--story-progress',progress.toFixed(4));
  scenes.forEach((scene,index)=>{
   const offset=position-index;
   const fade=still?1:ease(clamp((.71-Math.abs(visiblePosition-index))/.38));
   const action=still?1:ease(clamp((offset+.36)/.7));
   scene.style.setProperty('--scene-opacity',fade.toFixed(4));
   scene.style.setProperty('--scene-offset',Math.max(-1,Math.min(1,offset)).toFixed(4));
   scene.style.setProperty('--scene-action',action.toFixed(4));
  });
  if(next!==chapter){
   chapter=next;
   description.textContent=still?'From a data table to an editable slide deck.':descriptions[next];
   preview.inert=!still&&scenes[next]!==preview;
   sequence.dataset.chapter=String(next);
  }
  for(const feature of features){
   const bounds=feature.getBoundingClientRect();
   const value=reduced.matches?1:clamp((innerHeight-bounds.top)/(innerHeight*.8));
   feature.style.setProperty('--feature-progress',value.toFixed(4));
  }
 };
 const schedule=()=>{if(!queued){queued=true;requestAnimationFrame(render);}};
 addEventListener('scroll',schedule,{passive:true});
 addEventListener('resize',schedule,{passive:true});
 addEventListener('hashchange',schedule);
 document.addEventListener('chartform:home-motion',schedule);
 reduced.addEventListener('change',schedule);
 compact.addEventListener('change',schedule);
 render();
}
function initHomeShowcase(){
 initHomeMotion();
 chooseHomeDemo('report');
 initHomeScrollStory();
 $('homeTrendChart').innerHTML=svg(-1,homeExampleProject('line'));
 $('homeMixChart').innerHTML=svg(-1,homeExampleProject('normalized'));
 for(const type of ['normalized','radar','candlestick']){
  $('homeExampleCards').append(makeTemplateCard(templateEntries.find(entry=>entry[1]===type),homeExampleProject(type)));
 }
}
function templateKeywords(type){
 const terms={waterfall:'budget bridge opening closing balance changes',box:'spread quartiles median outliers',histogram:'frequency ranges bins',scatter:'correlation association',donut:'share proportion revenue mix',pie:'share proportion',flow:'income statement profit margin',mix:'revenue share by product',timeline:'roadmap milestones over time',wordcloud:'survey responses themes frequency',scorecard:'kpi metrics performance',report:'quarterly results kpi dashboard'};
 return terms[type]||'';
}
function selectTemplateFormat(value){
 $('templateFormat').value=['chart','infographic'].includes(value)?value:'all';
}
function activeTemplateFormat(){return $('templateFormat').value;}
function filterTemplateLibrary(){
 const purpose=$('templateFilter').value,format=activeTemplateFormat();
 const terms=$('templateSearch').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
 const filterCards=(container,kind)=>{
  let count=0;
  for(const card of container.children){
   card.hidden=(format!=='all'&&format!==kind)||(purpose!=='all'&&card.dataset.purpose!==purpose)||
    !terms.every(term=>card.dataset.search.includes(term));
   if(!card.hidden)count++;
  }
  return count;
 };
 const chartCards=$('templateCards');
 const charts=filterCards(chartCards,'chart');
 chartCards.closest('section').hidden=!charts;
 const layouts=$('infographicTemplateCards');
 const graphics=filterCards(layouts,'infographic');
 layouts.closest('section').hidden=!graphics;
 $('templateCount').classList.toggle('is-empty',charts+graphics===0);
 $('templateCount').textContent=charts||graphics?[charts?charts+' '+(charts===1?'chart':'charts'):'',graphics?graphics+' '+(graphics===1?'infographic':'infographics'):''].filter(Boolean).join(' · '):'No matching templates';
 $('clearTemplateFilters').hidden=!terms.length&&format==='all'&&purpose==='all';
}
function updateTemplateSearch(){
 filterTemplateLibrary();
 const params=new URLSearchParams();
 const query=$('templateSearch').value;
 if(query.trim())params.set('q',query);
 const format=activeTemplateFormat();
 if(format!=='all')params.set('format',format);
 if($('templateFilter').value!=='all')params.set('purpose',$('templateFilter').value);
 const hash='#templates'+(params.size?'?'+params:'');
 if(location.hash!==hash)history.replaceState(history.state,'',hash);
}
$('clearTemplateFilters').onclick=()=>{
 $('templateSearch').value='';$('templateFilter').value='all';selectTemplateFormat('all');
 updateTemplateSearch();$('templateSearch').focus();
};
$('templateFormat').onchange=updateTemplateSearch;
$('templateFilter').onchange=updateTemplateSearch;
$('templateSearch').oninput=updateTemplateSearch;
let sheetPreview=null,sheetPreviewRequest=null;
let sheetRows=null,sheetHeaders=null,sheetDraft=[],activeCell=[1,0],sheetBase='';
let sheetAnchor=null,highlightedCells=[],cutCells=[],extendingSheetSelection=false,sheetDraftVersion=0;
let pendingSheetCut=null,copiedSheetBounds=null,sheetDragStart=null,sheetEdit=null;
const sheetPageSize=75;
let sheetPage=0;
const sheetPageFor=row=>row===0?sheetPage:Math.floor((row-1)/sheetPageSize);
const sheetDraftKey='chartform-sheet-draft';
const sheetAddress=(row,column)=>String.fromCharCode(65+column)+(row+1);
function loadSheet(){
 pendingSheetCut=null;copiedSheetBounds=null;sheetDragStart=null;sheetEdit=null;
 if(sheetPreviewRequest!==null)cancelAnimationFrame(sheetPreviewRequest);
 sheetPreviewRequest=null;
 sheetRows=state.rows;
 sheetHeaders=state.headers;
 sheetBase=JSON.stringify([sheetHeaders,...sheetRows]);
 const saved=persistedSheetDraft;
 const restored=saved?.base===sheetBase&&Array.isArray(saved.cells);
 sheetDraft=restored?saved.cells:[sheetHeaders,...sheetRows].map(row=>row.map(value=>String(value??'')));
 activeCell=[Math.min(1,sheetDraft.length-1),0];
 sheetPage=0;
 sheetAnchor=null;
 $('discardSheet').hidden=!restored;
 sheetNotice(restored?'Draft restored. Apply it to update the chart.':'');
 drawSheet();
 refreshSheetPreview(restored);
}
function previewProject(){
 if(!sheetPreview)return state;
 const sameCategories=sheetPreview.rows.length===state.rows.length&&sheetPreview.rows.every((row,index)=>row[0]===state.rows[index][0]);
 return {...state,...sheetPreview,markers:[],dataBases:sameCategories?state.dataBases:[]};
}
function drawSheetChartPreview(){
 $('sheetChartGraphic').innerHTML=svg(-1,previewProject());
}
$('sheetChartPreview').ontoggle=()=>{if($('sheetChartPreview').open)drawSheetChartPreview()};
function refreshSheetPreview(dirty){
 sheetPreview=null;
 if(dirty){
  try{sheetPreview=sheetData(false)}catch{}
 }
 $('draftPreview').hidden=!sheetPreview;

}
function saveSheetDraft(){
 pendingSheetCut=null;
 paintCellSelection();
 sheetDraftVersion++;
 if(sheetPreviewRequest===null)sheetPreviewRequest=requestAnimationFrame(()=>{
  sheetPreviewRequest=null;
  pauseMotion();
  setMotionPosition(100);
  refreshSheetPreview(true);
  drawPlayhead();
 });
 $('discardSheet').hidden=false;
 try{
  persistedSheetDraft={base:sheetBase,cells:sheetDraft};
  persistStudioRecovery();
  localStorage.setItem(sheetDraftKey,JSON.stringify(persistedSheetDraft));
  sheetNotice('Draft saved on this device. Apply it to update the chart.');
 }catch{
  sheetNotice('Draft is open in this tab. Apply it before closing.');
 }
}
function clearSheetDraft(){
 if(persistedSheetDraft?.base===sheetBase)persistedSheetDraft=null;
 persistStudioRecovery();
 try{
  if(stored(sheetDraftKey,null)?.base===sheetBase)localStorage.removeItem(sheetDraftKey);
 }catch{}
}
$('discardSheet').onclick=()=>{
 clearSheetDraft();
 loadSheet();
 drawPlayhead();
 $('applySheet').focus();
 sheetNotice('Draft discarded.');
};
function drawSheet(focus=false){
 if(focus)sheetPage=sheetPageFor(activeCell[0]);
 sheetPage=Math.min(sheetPage,Math.max(0,Math.floor((sheetDraft.length-2)/sheetPageSize)));
 const table=$('sheet');
 table.replaceChildren();
 const head=document.createElement('thead'), letters=document.createElement('tr');
 letters.append(document.createElement('th'));
 sheetDraft[0].forEach((_,column)=>{
  const th=document.createElement('th');th.scope='col';th.textContent=String.fromCharCode(65+column);letters.append(th);
 });
 head.append(letters);
 const body=document.createElement('tbody'), fragment=document.createDocumentFragment();
 const first=sheetPage*sheetPageSize+1;
 const last=Math.min(sheetDraft.length,first+sheetPageSize);
 const visibleRows=[0,...Array.from({length:last-first},(_,index)=>first+index)];
 $('sheetPaging').hidden=sheetDraft.length<=sheetPageSize+1;
 $('sheetPrevious').disabled=sheetPage===0;
 $('sheetNext').disabled=last===sheetDraft.length;
 $('sheetJumpRow').max=sheetDraft.length;
 $('sheetPageStatus').value='Rows '+(first+1)+'–'+last+' of '+sheetDraft.length;
 for(const r of visibleRows){
  const row=sheetDraft[r];
  const tr=document.createElement('tr'),th=document.createElement('th');
  th.scope='row';th.textContent=r+1;tr.append(th);
  row.forEach((value,c)=>{
   const td=document.createElement('td'),input=document.createElement('input');
   input.type='text';input.value=value;input.autocomplete='off';input.spellcheck=false;
   if(r>0&&c>0)input.inputMode='decimal';
   input.dataset.row=r;input.dataset.column=c;
   input.setAttribute('aria-label',sheetAddress(r,c));
   td.append(input);tr.append(td);
  });
  fragment.append(tr);
 }
 body.append(fragment);
 table.append(head,body);
 if(focus)focusCell(...activeCell);
 else paintCellSelection();
}
function focusCell(row,column,extend=false){
 row=Math.max(0,Math.min(sheetDraft.length-1,row));
 column=Math.max(0,Math.min(sheetDraft[0].length-1,column));
 if(extend)sheetAnchor??=activeCell;
 else sheetAnchor=null;
 activeCell=[row,column];
 const page=sheetPageFor(row);
 if(page!==sheetPage){sheetPage=page;drawSheet();}
 extendingSheetSelection=extend;
 $('sheet').querySelector('input[data-row="'+row+'"][data-column="'+column+'"]')?.focus();
 extendingSheetSelection=false;
 paintCellSelection();
}
function sheetPosition(target){return target.matches('input[data-row]')?[Number(target.dataset.row),Number(target.dataset.column)]:null}
function sheetNotice(text='Changes ready to apply.'){$('sheetStatus').textContent=text}
function selectedCellBounds(){
 const [startRow,startCol]=sheetAnchor??activeCell;
 const [endRow,endCol]=activeCell;
 return [Math.min(startRow,endRow),Math.min(startCol,endCol),Math.max(startRow,endRow),Math.max(startCol,endCol)];
}
function paintCellSelection(){
 for(const cell of highlightedCells)cell.classList.remove('selected-cell');
 for(const cell of cutCells)cell.classList.remove('cut-cell');
 highlightedCells=[];cutCells=[];
 const rows=$('sheet').tBodies[0]?.rows;
 if(!rows)return;
 const firstVisible=sheetPage*sheetPageSize+1;
 function paint([firstRow,firstCol,lastRow,lastCol],className,painted){
  for(const row of rows){
   const sheetRow=row.sectionRowIndex===0?0:firstVisible+row.sectionRowIndex-1;
   if(sheetRow<firstRow||sheetRow>lastRow)continue;
   for(let column=firstCol;column<=lastCol;column++){
    const cell=row.cells[column+1];
    if(!cell)continue;
    cell.classList.add(className);
    painted.push(cell);
   }
  }
 }
 paint(selectedCellBounds(),'selected-cell',highlightedCells);
 if(pendingSheetCut||copiedSheetBounds)paint(pendingSheetCut?.bounds??copiedSheetBounds,'cut-cell',cutCells);
}
function finishCellEdit(){
 sheetEdit?.input.classList.remove('editing-cell');
 sheetEdit=null;
}
function beginCellEdit(input,replace=false){
 if(sheetEdit?.input!==input){
  finishCellEdit();
  sheetEdit={input,original:input.value};
  input.classList.add('editing-cell');
 }
 if(replace)input.select();
 else input.setSelectionRange(input.value.length,input.value.length);
}
$('sheet').onfocusin=event=>{
 const pos=sheetPosition(event.target);
 if(!pos)return;
 activeCell=pos;
 if(!extendingSheetSelection)sheetAnchor=null;
 paintCellSelection();
};
$('sheet').onfocusout=event=>{
 const pos=sheetPosition(event.target);
 if(pos&&!sheetAnchor)activeCell=pos;
 if(sheetEdit?.input===event.target)finishCellEdit();
};
$('sheet').onpointerdown=event=>{
 const pos=sheetPosition(event.target);
 if(event.button!==0||!pos)return;
 if(event.pointerType==='touch'){beginCellEdit(event.target);return}
 if(sheetEdit?.input===event.target&&!event.shiftKey)return;
 event.preventDefault();
 if(!event.shiftKey)sheetDragStart=pos;
 focusCell(...pos,event.shiftKey);
};
$('sheet').onpointermove=event=>{
 const pos=sheetPosition(event.target);
 if(!sheetDragStart||!(event.buttons&1)||!pos)return;
 if(pos[0]===activeCell[0]&&pos[1]===activeCell[1])return;
 sheetAnchor=sheetDragStart;
 focusCell(...pos,true);
};
$('sheet').onpointerup=$('sheet').onpointerleave=()=>{sheetDragStart=null};
$('sheet').ondblclick=event=>{
 const pos=sheetPosition(event.target);
 if(!pos)return;
 focusCell(...pos);
 beginCellEdit(event.target);
};
$('sheet').oncompositionstart=event=>{if(sheetPosition(event.target))beginCellEdit(event.target,true)};
$('sheet').oninput=e=>{
 const pos=sheetPosition(e.target);
 if(!pos)return;
 const [row,column]=pos;
 sheetDraft[row][column]=e.target.value;
 e.target.removeAttribute('aria-invalid');
 sheetAnchor=null;
 paintCellSelection();
 saveSheetDraft();
};
$('sheet').onkeydown=event=>{
 const pos=sheetPosition(event.target);
 if(!pos||event.isComposing)return;
 const [row,column]=pos;
 const editing=sheetEdit?.input===event.target;
 if(row!==activeCell[0]||column!==activeCell[1]){
  activeCell=pos;sheetAnchor=null;paintCellSelection();
 }
 if(event.key==='Escape'){
  if(editing&&sheetEdit.original!==event.target.value){
   sheetDraft[row][column]=event.target.value=sheetEdit.original;
   saveSheetDraft();
  }
  finishCellEdit();sheetAnchor=null;pendingSheetCut=null;copiedSheetBounds=null;paintCellSelection();
  return;
 }
 if(event.key==='F2'){event.preventDefault();beginCellEdit(event.target);return}
 if(event.key==='Enter'){
  event.preventDefault();
  finishCellEdit();
  focusCell(row+(event.shiftKey?-1:1),column);
  return;
 }
 if(event.key==='Tab'){
  const direction=event.shiftKey?-1:1;
  const width=sheetDraft[0].length;
  const next=row*width+column+direction;
  if(next<0||next>=sheetDraft.length*width)return;
  event.preventDefault();
  finishCellEdit();
  focusCell(Math.floor(next/width),next%width);
  return;
 }
 if(editing&&!event.altKey)return;
 const directions={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]};
 const direction=directions[event.key];
 if(direction){
  event.preventDefault();
  focusCell(row+direction[0],column+direction[1],event.shiftKey);
 }else if(event.key==='Backspace'||event.key==='Delete'){
  event.preventDefault();
  clearSheetCells(selectedCellBounds());
  drawSheet(true);
  saveSheetDraft();
 }else if(event.key.length===1&&!event.metaKey&&!event.ctrlKey&&!event.altKey){
  beginCellEdit(event.target,true);
 }
};
function changeSheetPage(page,trigger){
 const next=page*sheetPageSize+1;
 if(next<=0||next>=sheetDraft.length)return;
 sheetPage=page;
 sheetAnchor=null;
 activeCell=[next,activeCell[1]];
 drawSheet();
 if(trigger.disabled)focusCell(...activeCell);
}
$('sheetPrevious').onclick=event=>changeSheetPage(sheetPage-1,event.target);
$('sheetNext').onclick=event=>changeSheetPage(sheetPage+1,event.target);
$('sheetJumpForm').onsubmit=event=>{
 event.preventDefault();
 focusCell($('sheetJumpRow').valueAsNumber-1,0);
};
function sheetTsv([firstRow,firstCol,lastRow,lastCol]){
 return sheetDraft.slice(firstRow,lastRow+1).map(row=>row.slice(firstCol,lastCol+1).map(cell=>
  (!cell||/["\t\r\n]/.test(cell))?'"'+cell.replaceAll('"','""')+'"':cell
 ).join('\t')).join('\n');
}
function parseTsv(text){
 text=text.replace(/\r\n?/g,'\n').replace(/\n$/,'');
 const matrix=[[]];
 let field='',quoted=false;
 for(let i=0;i<text.length;i++){
  const char=text[i];
  if(char==='"'&&quoted&&text[i+1]==='"'){field+='"';i++}
  else if(char==='"'&&quoted){quoted=false}
  else if(char==='"'&&!field&&text.indexOf('"',i+1)>=0){quoted=true}
  else if(!quoted&&(char==='\t'||char==='\n')){
   matrix.at(-1).push(field);field='';
   if(char==='\n')matrix.push([]);
  }else field+=char;
 }
 matrix.at(-1).push(field);
 return matrix;
}
function pasteRange(text,row,column,moveFrom=null,target=null){
 const matrix=parseTsv(text);
 const sourceWidth=matrix.reduce((width,line)=>Math.max(width,line.length),0);
 const targetHeight=target?target[2]-row+1:1,targetWidth=target?target[3]-column+1:1;
 const repeat=!moveFrom&&targetHeight%matrix.length===0&&targetWidth%sourceWidth===0;
 const height=repeat?targetHeight:matrix.length;
 const pastedWidth=repeat?targetWidth:sourceWidth;
 const width=Math.max(sheetDraft[0].length,column+pastedWidth);
 if(width>9||row+height>501)throw Error('The grid supports 9 columns and 500 data rows.');
 if(moveFrom)clearSheetCells(moveFrom);
 for(let r=0;r<sheetDraft.length;r++)while(sheetDraft[r].length<width)sheetDraft[r].push(r===0?'Series '+sheetDraft[r].length:'');
 while(sheetDraft.length<row+height)sheetDraft.push(Array(width).fill(''));
 for(let ri=0;ri<height;ri++){
  const line=matrix[ri%matrix.length];
  for(let ci=0;ci<pastedWidth;ci++)sheetDraft[row+ri][column+ci]=line[ci%sourceWidth]??'';
 }
 return [row+height-1,column+pastedWidth-1];
}
function pasteSheetCells(text,target){
 const [row,column]=target;
 try{
  const pending=pendingSheetCut;
  const move=pending&&pending.text===text&&pending.draft===sheetDraft&&pending.version===sheetDraftVersion;
  const [lastRow,lastColumn]=pasteRange(text,row,column,move?pending.bounds:null,target);
  activeCell=[row,column];
  drawSheet(true);
  sheetAnchor=lastRow===row&&lastColumn===column?null:[lastRow,lastColumn];
  saveSheetDraft();
  sheetNotice(move?'Cells moved. Apply to save.':'Cells pasted. Apply to save.');
 }catch(error){sheetNotice(error.message)}
}
function clearSheetCells([firstRow,firstCol,lastRow,lastCol]){
 for(let row=firstRow;row<=lastRow;row++)for(let column=firstCol;column<=lastCol;column++)sheetDraft[row][column]='';
}
function rememberSheetClipboard(cut,bounds,text){
 pendingSheetCut=cut?{bounds,text,draft:sheetDraft,version:sheetDraftVersion}:null;
 copiedSheetBounds=cut?null:bounds;
 paintCellSelection();
 sheetNotice(cut?'Select a destination and paste to move cells.':'Cells copied.');
}
$('sheet').oncopy=$('sheet').oncut=event=>{
 const pos=sheetPosition(event.target);
 if(!pos||!event.clipboardData||sheetEdit?.input===event.target)return;
 event.preventDefault();
 if(!sheetAnchor)activeCell=pos;
 const bounds=selectedCellBounds();
 const text=sheetTsv(bounds);
 event.clipboardData.setData('text/plain',text);
 rememberSheetClipboard(event.type==='cut',bounds,text);
};
$('sheet').onpaste=event=>{
 const pos=sheetPosition(event.target);
 if(!pos||!event.clipboardData?.types.includes('text/plain'))return;
 const text=event.clipboardData.getData('text/plain');
 if(sheetEdit?.input===event.target&&!/[\t\r\n]/.test(text))return;
 event.preventDefault();
 if(!sheetAnchor)activeCell=pos;
 pasteSheetCells(text,selectedCellBounds());
};
$('addRow').onclick=()=>{
 if(sheetDraft.length>=501){sheetNotice('Maximum of 500 data rows.');return}
 sheetDraft.push(Array(sheetDraft[0].length).fill(''));
 activeCell=[sheetDraft.length-1,0];drawSheet(true);saveSheetDraft();
};
$('addColumn').onclick=()=>{
 const columns=sheetDraft[0].length;
 if(columns>=9){sheetNotice('Maximum of 9 columns.');return}
 sheetDraft.forEach((row,i)=>row.push(i===0?'Series '+columns:''));
 activeCell=[0,columns];drawSheet(true);saveSheetDraft();
};
$('deleteRow').onclick=()=>{
 const [row,column]=activeCell;
 if(row===0||sheetDraft.length<=2){sheetNotice('Select a data row. Keep at least one data row.');return}
 sheetDraft.splice(row,1);activeCell=[Math.min(row,sheetDraft.length-1),column];drawSheet(true);saveSheetDraft();
};
$('deleteColumn').onclick=()=>{
 const [row,column]=activeCell;
 if(column===0||sheetDraft[0].length<=2){sheetNotice('Select a numeric column. Keep at least one numeric column.');return}
 sheetDraft.forEach(values=>values.splice(column,1));
 activeCell=[row,Math.min(column,sheetDraft[0].length-1)];drawSheet(true);saveSheetDraft();
};
let rowEditorIndex=1;
function showRowFields(index){
 rowEditorIndex=index;
 const fields=$('rowEditorFields');
 fields.replaceChildren();
 for(const [column,value] of sheetDraft[index].entries()){
  const label=document.createElement('label');
  label.textContent=sheetDraft[0][column]||(column?'Series '+column:'Category');
  const input=document.createElement('input');
  input.value=value;
  input.required=column===0;
  if(column)input.inputMode='decimal';
  label.append(input);
  fields.append(label);
 }
}
$('editDataRow').onclick=()=>{
 const select=$('rowEditorRow');
 select.replaceChildren();
 for(let index=1;index<sheetDraft.length;index++){
  const option=document.createElement('option');
  option.value=index;
  option.textContent=sheetDraft[index][0]||'Row '+(index+1);
  select.append(option);
 }
 const index=Math.max(1,activeCell[0]);
 select.value=index;
 $('rowEditorStatus').textContent='';
 showRowFields(index);
 $('rowEditor').showModal();
 select.focus();
};
$('rowEditorRow').onchange=event=>{
 const fields=[...$('rowEditorFields').querySelectorAll('input')];
 if(fields.some((field,column)=>field.value!==sheetDraft[rowEditorIndex][column])){
  event.target.value=rowEditorIndex;
  $('rowEditorStatus').textContent='Update this row before switching rows.';
  return;
 }
 $('rowEditorStatus').textContent='';
 showRowFields(Number(event.target.value));
};
$('cancelRowEditor').onclick=()=>$('rowEditor').close();
$('rowEditorForm').onsubmit=event=>{
 event.preventDefault();
 const fields=[...$('rowEditorFields').querySelectorAll('input')];
 const values=fields.map(field=>field.value.trim());
 let column=0;
 try{
  if(!values[0])throw Error('Enter a category.');
  for(column=1;column<values.length;column++)parseSeriesValue(values[column]);
 }catch(error){
  $('rowEditorStatus').textContent=error.message;
  fields[column].focus();
  return;
 }
 sheetDraft[rowEditorIndex]=values;
 activeCell=[rowEditorIndex,0];
 sheetAnchor=null;
 drawSheet();
 saveSheetDraft();
 $('rowEditor').close();
 sheetNotice('Row updated. Apply to chart to save.');
};
function sheetData(report=true){
 const [header,...cells]=sheetDraft;
 const headers=header.map(value=>value.trim());
 const rows=[];
 for(const [index,cellsInRow] of cells.entries()){
  const [category,...series]=cellsInRow.map(value=>value.trim());
  if(!category&&!series.some(Boolean))continue;
  let column=0;
  try{
   if(!category)throw Error('Enter a category.');
   rows.push([category,...series.map((value,i)=>{column=i+1;return parseSeriesValue(value)})]);
  }catch(error){
   const row=index+1;
   if(report)focusCell(row,column);
   if(report)$('sheet').querySelector('input[data-row="'+row+'"][data-column="'+column+'"]')?.setAttribute('aria-invalid','true');
   throw Error(sheetAddress(row,column)+' · '+error.message);
  }
 }
 if(!editingInfoChart&&!rows.some(row=>row.slice(1).some(value=>value!==null)))throw Error('Enter at least one numeric value.');
 return {headers,rows};
}
$('applySheet').onclick=()=>{
 try{
  const data=sheetData();
  if(editingInfoChart){
   validateInfoChartData(editingInfoChart,data);
   clearSheetDraft();
   update({...data,pointColors:state.pointColors,markers:state.markers});
   sheetNotice('Data applied to the chart panel. Save and return to update the infographic.');
   notice('Spreadsheet data applied. Save and return to update the infographic.');
   return;
  }
  clearSheetDraft();
  update({...data,...chartSheetColorChanges(state,data.rows,data.headers),...(state.sourceLinks?.length?{}:{source:'Edited chart data',link:''}),markers:(state.markers||[]).flatMap(marker=>{
   const category=state.rows[marker.index]?.[0];
   const index=data.rows.findIndex(row=>row[0]===category);
   return index<0?[]:[{...marker,index}];
  })});
  selectStudioSection('preview');
  $(location.hash==='#data'?'dataHeading':'preview').focus();
  notice('Spreadsheet data applied.');
 }catch(error){sheetNotice(error.message)}
};
let baseRows=null,baseValues=null;
function syncBaseControls(){
 if(!$('baseOptions').open)return;
 if(baseRows===state.rows&&baseValues===state.dataBases)return;
 baseRows=state.rows;
 baseValues=state.dataBases;
 const table=document.createElement('table'),head=document.createElement('thead'),body=document.createElement('tbody');
 head.innerHTML='<tr><th scope="col">Category</th><th scope="col">Base</th></tr>';
 state.rows.forEach((row,index)=>{
  const tr=document.createElement('tr'),category=document.createElement('th'),cell=document.createElement('td'),input=document.createElement('input');
  category.scope='row';category.textContent=row[0];
  input.type='number';input.min='0';input.step='1';
  input.setAttribute('aria-label','Base for '+row[0]);
  input.value=state.dataBases?.[index]??'';
  input.onchange=()=>{
   if(!input.checkValidity()||input.value!==''&&!Number.isSafeInteger(input.valueAsNumber)){
    $('baseStatus').textContent='Enter a nonnegative whole number, or leave the base blank.';
    input.setAttribute('aria-invalid','true');
    return;
   }
   input.removeAttribute('aria-invalid');
   const dataBases=Array.isArray(state.dataBases)?[...state.dataBases]:[];
   dataBases[index]=input.value===''?null:input.valueAsNumber;
   // Retain this input while the chart updates so keyboard navigation stays stable.
   baseValues=dataBases;
   update({dataBases});
   $('baseStatus').textContent='Base saved.';
  };
  cell.append(input);tr.append(category,cell);body.append(tr);
 });
 table.append(head,body);$('baseTableEditor').replaceChildren(table);
}
$('baseOptions').ontoggle=syncBaseControls;

function acceptedDropFile(input,file){
 const accept=input.accept.split(',').map(value=>value.trim().toLowerCase()).filter(Boolean);
 if(!accept.length)return true;
 const name=file.name.toLowerCase(),type=file.type.toLowerCase();
 return accept.some(value=>value.startsWith('.')?name.endsWith(value):value.endsWith('/*')?
  type.startsWith(value.slice(0,-1))||value==='image/*'&&/\.(png|jpe?g|gif|webp|avif|svg|heic)$/i.test(name):type===value);
}
for(const button of document.querySelectorAll('[data-select-file]'))button.onclick=()=>$(button.dataset.selectFile).click();
for(const zone of document.querySelectorAll('[data-file-drop]')){
 const input=$(zone.dataset.fileDrop);
 const status=zone.querySelector('.drop-status');
 const filesIn=event=>Array.from(event.dataTransfer?.types??[]).includes('Files');
 zone.addEventListener('dragover',event=>{
  if(!filesIn(event))return;
  event.preventDefault();event.stopPropagation();
  event.dataTransfer.dropEffect='copy';
  zone.classList.add('file-drag-over');
 });
 zone.addEventListener('dragleave',event=>{
  if(!zone.contains(event.relatedTarget))zone.classList.remove('file-drag-over');
 });
 zone.addEventListener('drop',event=>{
  if(!filesIn(event))return;
  event.preventDefault();event.stopPropagation();zone.classList.remove('file-drag-over');
  const files=[...event.dataTransfer.files].filter(file=>acceptedDropFile(input,file));
  if(!files.length){
   const message=input.accept.includes('image')?'Drop a readable chart image.':'Drop CSV or Excel files.';
   if(status)status.textContent=message;else notice(message);
   return;
  }
  try{
   const transfer=new DataTransfer();
   for(const file of input.multiple?files:files.slice(0,1))transfer.items.add(file);
   input.files=transfer.files;
   input.dispatchEvent(new Event('change',{bubbles:true}));
  }catch{
   const message='Use Select files to add these files in this browser.';
   if(status)status.textContent=message;else notice(message);
  }
 });
 if(zone.dataset.showFiles==='true')input.addEventListener('change',()=>{
  if(status)status.textContent=[...input.files].map(file=>file.name).join(', ');
 });
}
document.addEventListener('dragover',event=>{
 if(Array.from(event.dataTransfer?.types??[]).includes('Files'))event.preventDefault();
});
document.addEventListener('drop',event=>{
 if(Array.from(event.dataTransfer?.types??[]).includes('Files'))event.preventDefault();
});


function persistStudioRecovery(){
 if(!studioRecoveryReady)return;
 const ui={formulaDrafts:Object.fromEntries(formulaDrafts),infographicSelection:[...selectedInfoBlocks],infographicEditing:editingInfoChart,aiChatId,section:$('inspectorSection').value,zoom:$('zoom').value,datasetsCollapsed:$('studioView').classList.contains('datasets-collapsed'),inspectorCollapsed:$('studioView').classList.contains('inspector-collapsed'),focused:$('studioView').classList.contains('viewer-focused'),comparisonOpen:$('pointCompare').open,activeCell:[...activeCell],sheetPage,chatOpen,prompt:$('prompt').value,aiPrompt:$('aiPrompt').value,floatingPrompt:$('floatingPrompt').value};
 const saved=StudioRecovery.writeSession({project:state,deck:serializeSlideDeck(),baseline,undo:undoStack,redo:redoStack,chatHistory,conversationSummary:olderAIConversation,sheetDraft:persistedSheetDraft,aiHasResult,datasetPaths:datasetRestoring?recoveredStudio?.datasetPaths||[...datasetFiles.keys()]:[...datasetFiles.keys()],ui});
 recoveryStorageFailed=!saved;
 if(!saved){notice('Browser recovery storage is full. Save or export this project before refreshing')}
}
async function restoreDatasetFiles(){
 datasetRestoring=true;
 try{
  const records=await StudioRecovery.files();if(!records.length)return;
  const previous=recoveredStudio?.datasetPaths||[];records.sort((a,b)=>(previous.indexOf(a.path)<0?Infinity:previous.indexOf(a.path))-(previous.indexOf(b.path)<0?Infinity:previous.indexOf(b.path)));
  const paths=new Map(),files=records.filter(record=>!datasetFiles.has(record.path)).map(record=>{const file=new File([record.blob],record.name,{type:record.type,lastModified:record.lastModified});paths.set(file,record.path);return file});
  if(files.length){$('datasetStatus').textContent='Restoring uploaded datasets…';enqueueDatasets(files,paths,true);await datasetQueue;$('datasetStatus').textContent=files.every(file=>datasetFiles.get(paths.get(file))?.tables?.length)?'Uploaded datasets restored':'Some datasets could not be restored. Select files to retry'}
 }catch{recoveryFileSaveFailed=true;notice('Uploaded-file recovery is unavailable in this browser. Keep the source files before refreshing')}
 finally{datasetRestoring=false;persistStudioRecovery()}
}
function restoreStudioUI(){
 const ui=recoveredStudio?.ui;if(!ui)return;
 if(Array.isArray(ui.activeCell)){activeCell=[Math.max(0,Math.min(sheetDraft.length-1,Number(ui.activeCell[0])||0)),Math.max(0,Math.min(sheetDraft[0].length-1,Number(ui.activeCell[1])||0))];sheetPage=sheetPageFor(activeCell[0]);drawSheet()}

 if([...$('inspectorSection').options].some(option=>option.value===ui.section))selectStudioSection(ui.section);
 if([...$('zoom').options].some(option=>option.value===ui.zoom))$('zoom').value=ui.zoom;
 for(const [section,id] of [['datasets','toggleDatasets'],['inspector','toggleInspector']]){const collapsed=Boolean(ui[section+'Collapsed']);$('studioView').classList.toggle(section+'-collapsed',collapsed);$(id).setAttribute('aria-pressed',String(!collapsed))}
 $('pointCompare').open=Boolean(ui.comparisonOpen);
 for(const id of ['prompt','aiPrompt','floatingPrompt'])if(typeof ui[id]==='string')$(id).value=ui[id];
 if(ui.focused)setViewerFocus(true);if(ui.chatOpen&&location.hash==='#studio')setChatOpen(true);
 fitChartCanvas();
}
window.addEventListener('pagehide',persistStudioRecovery);
window.addEventListener('beforeunload',event=>{persistStudioRecovery();if(datasetRestoring||recoveryFilesPending||[...datasetFiles.values()].some(entry=>entry.pending)||recoveryStorageFailed||recoveryFileSaveFailed&&datasetFiles.size){event.preventDefault();event.returnValue=''}});
document.addEventListener('input',()=>persistStudioRecovery());
document.addEventListener('change',()=>persistStudioRecovery());
document.addEventListener('click',()=>queueMicrotask(persistStudioRecovery));
for(const dock of docks)showDockPanel(dock);
render();drawTemplates();
initHomeShowcase();
showRoute();
initHomeReveals();
restoreStudioUI();studioRecoveryReady=true;persistStudioRecovery();restoreDatasetFiles();

async function openDatasetView(path,entry){
 const viewer=$('datasetViewer'),picker=$('datasetSheet');
 picker.replaceChildren();
 entry.tables.forEach((table,index)=>{
  const option=document.createElement('option');
  option.value=index;option.textContent=table.name;picker.append(option);
 });
 let page=0,version=0,searchTimer,sortColumn=null,sortDescending=false;
 $('datasetSearch').value='';
 async function draw(){
  const current=++version;
  $('datasetTable').setAttribute('aria-busy','true');
  $('datasetPrevious').disabled=$('datasetNext').disabled=true;
  try{
   const data=await datasetRequest('view',{path,request:{table:Number(picker.value),start:page*200,search:$('datasetSearch').value,sortColumn,sortDescending}});
   if(current!==version)return;
   const table=document.createElement('table'),head=document.createElement('thead'),body=document.createElement('tbody');
   const header=document.createElement('tr');
   for(const [index,name] of ['Row',...data.columns].entries()){
    const cell=document.createElement('th');
    cell.scope='col';
    if(index===0)cell.textContent=name;
    else{
     const column=index-1,sorted=sortColumn===column;
     cell.setAttribute('aria-sort',sorted?(sortDescending?'descending':'ascending'):'none');
     const button=document.createElement('button');
     button.type='button';
     button.textContent=name+(sorted?(sortDescending?' ↓':' ↑'):' ↕');
     button.setAttribute('aria-label','Sort by '+name);
     button.onclick=()=>{
      if(sortColumn!==column){sortColumn=column;sortDescending=false}
      else if(!sortDescending)sortDescending=true;
      else sortColumn=null;
      page=0;
      draw().then(()=>$('datasetTable').querySelectorAll('thead button')[column]?.focus({preventScroll:true}));
     };
     cell.append(button);
    }
    header.append(cell);
   }
   head.append(header);
   data.rows.forEach((row,index)=>{
    const tr=document.createElement('tr');
    for(const value of [data.rowNumbers[index],...row]){const td=document.createElement('td');td.textContent=String(value??'');tr.append(td)}
    body.append(tr);
   });
   table.append(head,body);$('datasetTable').replaceChildren(table);
   $('datasetPage').textContent=(data.count?page*200+1:0)+'–'+Math.min(data.count,(page+1)*200)+' of '+data.count+' rows'+(data.count!==data.total?' · '+data.total+' total':'');
   $('datasetPrevious').disabled=page===0;
   $('datasetNext').disabled=(page+1)*200>=data.count;
  }catch(error){if(current===version)$('datasetPage').textContent=error.message}
  finally{if(current===version)$('datasetTable').removeAttribute('aria-busy')}
 }
 $('datasetSearch').oninput=()=>{
  clearTimeout(searchTimer);
  version++;
  $('datasetPrevious').disabled=$('datasetNext').disabled=true;
  searchTimer=setTimeout(()=>{page=0;draw()},180);
 };
 viewer.onclose=()=>{clearTimeout(searchTimer);version++};
 picker.onchange=()=>{clearTimeout(searchTimer);page=0;sortColumn=null;sortDescending=false;draw()};
 $('datasetPrevious').onclick=()=>{page--;draw()};
 $('datasetNext').onclick=()=>{page++;draw()};
 $('closeDatasetViewer').onclick=()=>viewer.close();
 if(!viewer.open)viewer.showModal();
 await draw();
}

// Keep dismissal in a predictable corner, separate from form actions.
function compactPopupDismissals(){
 const names={exports:'export',videoExportDialog:'video export',buildPresentationDialog:'presentation',datasetViewer:'dataset',newProjectDialog:'new project'};
 for(const dialog of document.querySelectorAll('dialog')){
  if(dialog.dataset.compactClose)continue;
  dialog.dataset.compactClose='true';
  const heading=dialog.querySelector('h2');if(!heading)continue;
  let header=heading.closest('.dialog-header,.comparison-header,.dataset-view-header');
  if(!header){header=document.createElement('div');header.className='dialog-header';heading.before(header);header.append(heading)}
  let button=Array.from(dialog.querySelectorAll('button')).find(button=>button.textContent.trim()==='Close');
  if(!button){button=document.createElement('button');button.type='button'}
  const previous=button.parentElement;
  button.type='button';button.textContent='×';button.classList.add('dialog-close');button.title='Close';
  button.setAttribute('aria-label','Close '+(names[dialog.id]||heading.textContent.toLowerCase()));
  header.append(button);
  if(previous?.tagName==='FORM'&&!previous.children.length)previous.remove();
  button.addEventListener('click',()=>{
   if(!dialog.open)return;
   const cancel=new Event('cancel',{cancelable:true});
   if(dialog.dispatchEvent(cancel))dialog.close();
  });
 }
 $('closeChat').textContent='×';$('closeChat').title='Close';$('closeChat').setAttribute('aria-label','Close conversation');$('closeChat').classList.add('dialog-close');
}
compactPopupDismissals();

function standardizeActionButtons(){
 const input='[data-select-file],#addDatasetFiles,#templateImageUpload,#replaceReference,#loadImage,#csvPick,#projectPick,#importStyle,#importReference,#new,#createProject';
 const output='[data-export],#export,#copyChartImage,#downloadSummary,#downloadPointComparison,#downloadComparisonSvg,#downloadComparisonPng,#exportStyles';
 document.querySelectorAll(input).forEach(button=>button.classList.add('input-action'));
 document.querySelectorAll(output).forEach(button=>button.classList.add('output-action'));
}
standardizeActionButtons();

const studioPreview=document.createElement('div');studioPreview.className='studio-link-preview';studioPreview.id='studioLinkPreview';studioPreview.hidden=true;studioPreview.setAttribute('role','tooltip');studioPreview.innerHTML='<strong>Inside Chartform Studio</strong><div class="mini-workspace"><span>Datasets</span><div>'+svg(-1,initial)+'</div><span>Inspector</span></div><p>Edit cells, arrange chart elements, and export your work</p>';document.body.append(studioPreview);
for(const link of document.querySelectorAll('a[href="#studio"].studio-link')){
 const show=()=>{link.setAttribute('aria-describedby','studioLinkPreview');studioPreview.hidden=false;const r=link.getBoundingClientRect();studioPreview.style.top=Math.min(innerHeight-studioPreview.offsetHeight-12,r.bottom+12)+'px';studioPreview.style.left=Math.max(12,Math.min(innerWidth-studioPreview.offsetWidth-12,r.right-studioPreview.offsetWidth))+'px';};
 const hide=()=>{studioPreview.hidden=true;link.removeAttribute('aria-describedby');};
 link.addEventListener('mouseenter',show);link.addEventListener('focus',show);link.addEventListener('mouseleave',hide);link.addEventListener('blur',hide);link.addEventListener('click',hide);link.addEventListener('keydown',event=>{if(event.key==='Escape')hide();});
}

window.addEventListener('scroll',()=>{studioPreview.hidden=true;},{passive:true});

// The public Pages interface links to the protected server-backed AI workspace.
if(location.hostname.endsWith('github.io'))for(const link of document.querySelectorAll('a[href="#ai"]'))link.href='https://chartform-studio.shandilya-pragalbh.chatgpt.site/#ai';


// Infographic document controls share the same data editor, Undo stack and exports.
function mergeInfographicAssets(next,previous,keepMarkColors=true,permutation,project){
 if(!next)return next;
 return {...next,blocks:next.blocks.map(block=>{
  const saved=previous?.blocks?.find(item=>item.id===block.id&&item.kind===block.kind);
  const merged={...block};
  if(saved&&block.kind==='image')Object.assign(merged,{asset:saved.asset||'',crop:block.crop??saved.crop});
  if(saved&&block.kind==='wordcloud'&&keepMarkColors)merged.wordStyles=saved.wordStyles||[];
  if(saved&&block.kind==='chart'&&block.chartType===saved.chartType)merged.chartOptions=saved.chartOptions||{};
  if(saved&&['flow','timeline'].includes(block.kind))merged.chartOptions=saved.chartOptions||{};
  if(permutation&&saved&&((block.kind==='chart'&&block.chartType===saved.chartType)||['flow','timeline'].includes(block.kind))){
   return chartPermutationPanel(project,merged,saved,permutation);
  }
  if(!keepMarkColors&&merged.chartOptions){
   const {pointColors,categoryColorSlots,categoryOrder,...options}=merged.chartOptions;
   merged.chartOptions=options;
  }
  return merged;
 })};
}
function bindInfographicView(container,project){
 const root=container.querySelector('svg[data-infographic]');
 if(root)InfographicStudio.interactions(root,project);
}
function changeInfoBlock(id,changes){
 if(!state.infographic)return;
 const document=InfographicStudio.normalize(state.infographic);
 const selected=selectedInfoBlocks.has(id)?selectedInfoBlocks:new Set([id]);
 const shared=Object.keys(changes).every(key=>['color','fill','transparentBackground','fontSize','fontWeight','italic','underline','textAlign','highlight','series','stat','chartType','operation','secondarySeries','formula','completeRows','metricFormat'].includes(key));
 document.blocks=document.blocks.map(block=>block.id===id||shared&&selected.has(block.id)?{...block,...changes}:block);
 update({infographic:InfographicStudio.normalize(document)});
}
function removeInfoBlock(id){if(!state.infographic)return;formulaDrafts.delete(id);const ids=selectedInfoBlocks.has(id)?selectedInfoBlocks:new Set([id]);update({infographic:{...state.infographic,blocks:state.infographic.blocks.filter(b=>!ids.has(b.id))}});selectedInfoBlocks.clear();syncInfographicControls();}
function selectInfoBlock(id,multiple=false){
 if(!multiple)selectedInfoBlocks.clear();
 if(multiple&&selectedInfoBlocks.has(id))selectedInfoBlocks.delete(id);else selectedInfoBlocks.add(id);
 refreshInfoSelection();syncInfographicControls();
}
function refreshInfoSelection(){
 for(const group of document.querySelectorAll('#chart [data-info-id]'))group.classList.toggle('info-selected',selectedInfoBlocks.has(group.dataset.infoId));
}
function syncInfographicControls(){
 if(!$('canvasMode'))return;
 if($('infographicEditingBar')){
  $('infographicEditingBar').hidden=!editingInfoChart;
  $('infoSaveChartStatus').textContent='';
 }
 const seriesField=$('infoSeries'),signature=JSON.stringify(state.headers);if(seriesField.dataset.headers!==signature){seriesField.dataset.headers=signature;seriesField.replaceChildren();const all=document.createElement('option');all.value=0;all.textContent='All series (charts)';seriesField.append(all);state.headers.slice(1).forEach((name,i)=>{const option=document.createElement('option');option.value=i+1;option.textContent=name;seriesField.append(option);});}
 const secondary=$('infoSecondarySeries');if(secondary.dataset.headers!==signature){secondary.dataset.headers=signature;secondary.replaceChildren(...state.headers.slice(1).map((name,i)=>{const option=document.createElement('option');option.value=i+1;option.textContent=name;return option;}));}
 const columns=$('infoFormulaColumn');if(columns.dataset.headers!==signature){columns.dataset.headers=signature;columns.replaceChildren();const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent='Choose…';columns.append(placeholder);state.headers.slice(1).forEach(name=>{const option=document.createElement('option');option.value=name;option.textContent=name;columns.append(option);});}
 const doc=InfographicStudio.normalize(state.infographic);
 if(!editingInfoChart)for(const id of formulaDrafts.keys())if(!doc?.blocks.some(b=>b.id===id))formulaDrafts.delete(id);
 for(const id of selectedInfoBlocks)if(!doc?.blocks.some(b=>b.id===id))selectedInfoBlocks.delete(id);
 $('canvasMode').value=doc?'infographic':'chart';
 $('documentToolbar').hidden=!doc;
 $('infographicPanel').hidden=!doc||$('inspectorSection').value!=='infographicPanel';
 $('infoFormat').value=doc?.format||'portrait';
 const list=$('infoBlockSelect'),active=[...selectedInfoBlocks].find(id=>doc?.blocks.some(b=>b.id===id))||doc?.blocks[0]?.id;
 if(active&&!selectedInfoBlocks.size)selectedInfoBlocks.add(active);
 list.replaceChildren();
 for(const block of doc?.blocks||[]){const option=document.createElement('option');option.value=block.id;option.textContent=block.title||block.kind;list.append(option);}list.value=active||'';
 const b=doc?.blocks.find(block=>block.id===active);
 $('infoSelectionHint').textContent=selectedInfoBlocks.size>1?selectedInfoBlocks.size+' blocks selected · style changes apply to all':'';
 $('infoBlockFields').hidden=!b;
 for(const [field,id] of Object.entries({title:'infoTitle',body:'infoBody',fontSize:'infoFontSize',color:'infoColor',fill:'infoFill',x:'infoX',y:'infoY',width:'infoWidth',height:'infoHeight',series:'infoSeries',stat:'infoStat',operation:'infoOperation',secondarySeries:'infoSecondarySeries',chartType:'infoChartType'}))if(b&&document.activeElement!==$(id))$(id).value=b[field]??'';
 const transparency=$('infoTransparentBackground');
 transparency.checked=b?.transparentBackground===true;
 transparency.indeterminate=doc?.blocks.some(block=>selectedInfoBlocks.has(block.id)&&block.transparentBackground!==b?.transparentBackground)??false;
 if($('infoAnimateMarks'))$('infoAnimateMarks').checked=!!b?.animateChart;
 if(b){
  $('infoWidth').min=InfographicStudio.minimumBlockWidth(b.kind,b.shapeType);
  $('infoHeight').min=InfographicStudio.minimumBlockHeight(b.kind,b.shapeType);
 }
 if($('infoShapeFields')){
  $('infoShapeFields').hidden=b?.kind!=='shape';
  if(b?.kind==='shape'){
   $('infoShapeType').value=b.shapeType;
   $('infoStroke').value=b.stroke||b.color;
   $('infoStrokeWidth').value=b.strokeWidth??'';
   $('infoCornerRadius').value=b.cornerRadius??'';
   $('infoCornerRadius').closest('label').hidden=b.shapeType!=='rectangle';
  }
 }
 $('infoKind').textContent=b?b.kind:'';for(const key of ['infoBold','infoItalic','infoUnderline'])if($(key))$(key).setAttribute('aria-pressed',String(key==='infoBold'?b?.fontWeight===700:key==='infoItalic'?!!b?.italic:!!b?.underline));if($('infoTextAlign'))$('infoTextAlign').value=b?.textAlign||'left';
 const chartSeries=$('infoChartSeries');
 chartSeries.closest('fieldset').hidden=b?.kind!=='chart';
 if(b?.kind==='chart'){
  const selected=InfographicStudio.panelColumns(state,b);
  chartSeries.replaceChildren(...state.headers.slice(1).map((name,i)=>{
   const label=document.createElement('label'),input=document.createElement('input');
   input.type='checkbox';input.value=String(i+1);input.checked=!selected.length||selected.includes(i+1);
   label.append(input,document.createTextNode(name));
   return label;
  }));
 }
 $('infoSecondaryField').hidden=!b||b.kind!=='metric'||['value','formula'].includes(b.operation);$('infoFormulaFields').hidden=b?.operation!=='formula';$('infoAggregationField').hidden=b?.operation==='formula';$('infoSeries').closest('label').hidden=!!b&&(['text','image','shape','flow','chart'].includes(b.kind)||b.operation==='formula'&&b.kind==='metric');if(b){if(document.activeElement!==$('infoFormula'))$('infoFormula').value=formulaDrafts.get(b.id)??b.formula??'';$('infoCompleteRows').checked=b.completeRows!==false;$('infoMetricFormat').value=b.metricFormat||'number';if(b.operation==='formula')previewMetricFormula();}$('infoStat').disabled=['ratio','percentage'].includes(b?.operation);$('infoSeries').querySelector('option[value="0"]').disabled=b?.kind!=='chart';
 $('infoMetricFields').hidden=b?.kind!=='metric';$('infoChartFields').hidden=b?.kind!=='chart';$('infoImageFields').hidden=b?.kind!=='image';
 $('infoCloudFields').hidden=b?.kind!=='wordcloud';
 $('infoBodyField').hidden=!b||!['text','timeline','image'].includes(b.kind);
 $('infoDuplicate').disabled=$('infoDelete').disabled=!b;
}
function composeInfographic(name='report',useExample=false,baseColumn=1){
 if(hasFormulaDrafts()){notice('Apply or discard formula edits before changing the layout');return;}
 selectedInfoBlocks.clear();
 if(useExample)update(InfographicStudio.example(name,initial));
 else update({...(name==='budget'?{motion:'build',motionTrigger:'click',motionSequence:'elements'}:{}),infographic:name==='conversion'?InfographicStudio.layout(name,state.headers,baseColumn):InfographicStudio.resultLayout(name,state),projectName:state.projectName==='Untitled project'?'Untitled infographic':state.projectName});
 selectStudioSection('infographicPanel');
}
function addInfoBlock(kind){
 if(!state.infographic)composeInfographic();
 const id='block-'+crypto.randomUUID().slice(0,8),count=state.infographic.blocks.length;
 if(count>=InfographicStudio.maxBlocks){notice('An infographic can contain up to '+InfographicStudio.maxBlocks+' blocks.');return;}
 const block={id,kind,title:kind==='chart'?'Chart':kind==='metric'?'Key figure':kind==='flow'?'Flow of funds':kind==='image'?'Image':kind==='wordcloud'?'Word cloud':'Text',body:kind==='text'?'Double-click to edit this text':'',x:48+(count%3)*16,y:220+(count%5)*64,width:kind==='flow'?700:350,height:kind==='metric'?120:kind==='text'?120:260,series:1,stat:'last',chartType:'bar',fontSize:kind==='wordcloud'?54:kind==='metric'?42:24,color:'#f5f5f5',fill:'#17191f'};
 selectedInfoBlocks=new Set([id]);update({infographic:InfographicStudio.normalize({...state.infographic,blocks:[...state.infographic.blocks,block]})});selectStudioSection('infographicPanel');
}
function alignInfoBlocks(position){
 if(!state.infographic||!position)return;
 const doc=InfographicStudio.normalize(state.infographic),height=InfographicStudio.formats[doc.format];
 const chosen=doc.blocks.filter(b=>selectedInfoBlocks.has(b.id));if(!chosen.length)return;
 const minX=Math.min(...chosen.map(b=>b.x)),minY=Math.min(...chosen.map(b=>b.y)),maxX=Math.max(...chosen.map(b=>b.x+b.width)),maxY=Math.max(...chosen.map(b=>b.y+b.height));
 const [vertical,horizontal]=position.split('-');
 const dx=horizontal==='left'?32-minX:horizontal==='right'?788-maxX:410-(minX+maxX)/2;
 const dy=vertical==='top'?32-minY:vertical==='bottom'?height-48-maxY:(height-24)/2-(minY+maxY)/2;
 update({infographic:InfographicStudio.normalize({...doc,blocks:doc.blocks.map(b=>selectedInfoBlocks.has(b.id)?{...b,x:b.x+dx,y:b.y+dy}:b)})});
}
function infographicCard(name){
 const record=InfographicStudio.galleryPresets.find(p=>p[0]===name),project=InfographicStudio.example(name,initial),button=document.createElement('button');
 button.type='button';button.className='template-card infographic-template';button.dataset.search=[...record,project.title,templateKeywords(name)].join(' ').toLowerCase();
 const graphic=document.createElement('span');graphic.className='template-graphic';graphic.setAttribute('aria-hidden','true');graphic.innerHTML=svg(-1,{...project,transparentBackground:true}).replace(/ tabindex="[^"]*"/g,'').replace(/ role="button"/g,'');graphic.inert=true;
 const title=document.createElement('strong');title.textContent=record[1];const detail=document.createElement('small');detail.textContent=record[2];button.append(graphic,title,detail);
 button.onclick=()=>openTemplateProject(project);return button;
}
function renderInfographicTemplates(){
 const container=$('infographicTemplateCards');
 if(!container||container.childElementCount)return;
 const purposes={budget:'compare',conversion:'compare',margin:'compare',report:'compare',scorecard:'compare',flow:'parts',mix:'parts',comparison:'compare',timeline:'trend',poster:'compare',wordcloud:'distribution'};
 for(const [name,,,purpose] of InfographicStudio.galleryPresets){
  const card=infographicCard(name);card.dataset.purpose=purpose||purposes[name];container.append(card);
 }
 filterTemplateLibrary();
}
function infoChartPanel(project,block,columns){
 const order=chartCategoryOrder({rows:project.rows,categoryOrder:block.chartOptions?.categoryOrder});
 return {...project,...block.chartOptions,...chartPanelData(project,block,columns),infographic:null,title:block.title,subtitle:'',background:block.fill,
  transparentBackground:block.transparentBackground===true,type:block.chartType,_panelRowOrder:order,_panelColumns:columns,
  sourceRows:project.sourceRows?.length?order.map(i=>project.sourceRows[i]||[]):[],
  motion:block.chartOptions?.motion||'none',motionElements:block.chartOptions?.motionElements||{},
  motionElementOrder:block.chartOptions?.motionElementOrder||[],
  overlays:block.chartOptions?.overlays||[],markers:block.chartOptions?.markers||[]};
}
function infoChartColumns(edit){
 return edit.columns?.length?edit.columns:edit.column?[edit.column]:edit.project.headers.slice(1).map((_,i)=>i+1);
}
function validateInfoChartData(edit,{headers,rows}){
 const original=edit.project,columns=state._panelColumns||infoChartColumns(edit);
 const order=state._panelRowOrder||chartCategoryOrder(original);
 if(headers.length!==columns.length+1||
    rows.length!==original.rows.length||rows.some((row,i)=>row.length!==headers.length||row[0]!==original.rows[order[i]]?.[0])){
  throw Error('Use the infographic data editor to change categories or the size of the table.');
 }
}
function renameInfoFormulaColumns(block,previous,headers){
 function rename(source){
  let plan;
  try{plan=MetricFormulas.compile(source,previous)}catch{return source}
  const references=new Map(plan.references.map(({name,index})=>[name.trim().toLowerCase(),index]));
  const formula=source.replace(/\[((?:[^\]]|\]\])*)\]/g,(match,name)=>{
   const index=references.get(name.replaceAll(']]',']').trim().toLowerCase());
   return index!==undefined&&headers[index]!==previous[index]?MetricFormulas.reference(headers[index]):match;
  });
  try{
   const renamed=MetricFormulas.compile(formula,headers);
   if(renamed.references.length!==plan.references.length||renamed.references.some((ref,i)=>ref.index!==plan.references[i].index))throw Error();
  }catch{
   throw Error('Use unique series names so the “'+(block.title||'Formula')+'” formula can keep its column references.');
  }
  return formula;
 }
 if(block.kind==='text'){
  const body=MetricFormulas.mapTextBindings(block.body,(source,decimals,token)=>{
   if(!source)return token;
   const formula=rename(source);
   return formula===source?token:'{{='+formula+(decimals===undefined?'':'|'+decimals)+'}}';
  });
  return body===block.body?block:{...block,body};
 }
 if(block.kind!=='metric'||block.operation!=='formula')return block;
 const formula=rename(block.formula);
 return formula===block.formula?block:{...block,formula};
}
function editInfoChart(id){
 if(hasFormulaDrafts()){notice('Apply or discard formula edits before opening a chart panel');return;}
 if(hasWorkingDataDraft()){notice('Apply or discard data edits before opening a chart panel.');return;}
 const block=state.infographic?.blocks.find(b=>b.id===id);if(block?.kind!=='chart')return;
 const edit={project:state,blockId:id,columns:InfographicStudio.panelColumns(state,block),history:undoStack.slice(),redo:redoStack.slice()};
 const panel=infoChartPanel(state,block,infoChartColumns(edit));
 editingInfoChart=edit;
 undoStack.length=0;
 applyState(panel);selectStudioSection('chartPanel');
 persistStudioRecovery();
}
function finishInfoChartEdit(discard=false){
 const edit=editingInfoChart;if(!edit)return true;
 const original=edit.project,block=original.infographic.blocks.find(b=>b.id===edit.blockId);
 const pending=hasWorkingDataDraft();
 let next=original;
 if(!discard){
  try{
   const data=pending?sheetData(false):state;
   validateInfoChartData(edit,data);
   const startColumns=infoChartColumns(edit);
   const columns=state._panelColumns||startColumns;
   const order=state._panelRowOrder||chartCategoryOrder(original);
   const rowPosition=new Map(order.map((originalIndex,index)=>[originalIndex,index]));
   const headers=[...original.headers];
   if(!edit.columns?.length&&!edit.column)headers[0]=data.headers[0];
   columns.forEach((column,i)=>{headers[column]=data.headers[i+1]});
   const headersChanged=headers.some((name,i)=>name!==original.headers[i]);
   const rows=original.rows.map((row,j)=>{
    const edited=data.rows[rowPosition.get(j)];
    if(columns.every((column,i)=>row[column]===edited[i+1]))return row;
    const replacement=[...row];
    columns.forEach((column,i)=>{replacement[column]=edited[i+1]});
    return replacement;
   });
   const start=infoChartPanel(original,block,startColumns);
   const startOptions=InfographicStudio.chartOptions(start);
   const editedOptions=InfographicStudio.chartOptions(state);
   const chartOptions={...block.chartOptions};
   for(const key of new Set([...Object.keys(startOptions),...Object.keys(editedOptions)])){
    if(JSON.stringify(editedOptions[key])===JSON.stringify(startOptions[key]))continue;
    if(Object.hasOwn(editedOptions,key))chartOptions[key]=editedOptions[key];
    else delete chartOptions[key];
   }
   if(!sameTableEntries(order,start._panelRowOrder))chartOptions.categoryOrder=order;
   const replacement={...block,title:state.title,chartType:state.type,fill:state.background,
    ...(!sameTableEntries(columns,startColumns)?{chartSeries:columns,series:0}:{}),
    transparentBackground:state.transparentBackground===true,chartOptions,
    animateChart:state.motion===start.motion?block.animateChart:state.motion==='build'};
   const rowsChanged=rows.some((row,i)=>row!==original.rows[i]);
   const blockChanged=JSON.stringify(replacement)!==JSON.stringify(block);
   if(rowsChanged||headersChanged||blockChanged||state.projectName!==original.projectName){
    const blocks=original.infographic.blocks.map(b=>b.id===block.id?replacement:
     headersChanged?renameInfoFormulaColumns(b,original.headers,headers):b);
    next={...original,projectName:state.projectName,
     ...(headersChanged?{headers}:{}),
     ...(rowsChanged?{rows}:{}),
     ...(rowsChanged||headersChanged?{queryAudit:null}:{}),
     ...((rowsChanged||headersChanged)&&original.sourceLinks?.length?editedSourceDetails():{}),
     ...(headersChanged||blockChanged?{infographic:{...original.infographic,blocks}}:{})};
    if(state.motion==='build'&&blockChanged){
     next.motion='build';next.motionTrigger=state.motionTrigger;next.motionDuration=state.motionDuration;
     next.motionElements={...original.motionElements};
     if(original.motion!=='build')for(const track of chartBuildPlan(original).tracks)next.motionElements[track.key]={enabled:false};
     for(const [key,value] of Object.entries(state.motionElements||{}))next.motionElements['panel:'+block.id+':'+key]=value;
    }
   }
  }catch(error){
   $('infoSaveChartStatus').textContent=error.message;
   notice(error.message);
   if(pending)sheetNotice(error.message);
   return false;
  }
 }
 if(pending)clearSheetDraft();
 if(edit.history)undoStack.splice(0,undoStack.length,...edit.history);else undoStack.splice(Math.min(edit.historyLength,undoStack.length));
 redoStack.splice(0,redoStack.length,...(edit.redo||[]));
 if(next!==original){
  undoStack.push(original);
  if(undoStack.length>40)undoStack.shift();
 }
 editingInfoChart=null;
 selectedInfoBlocks=new Set([block.id]);
 applyState(next,next===original);
 selectStudioSection('infographicPanel');
 persistStudioRecovery();
 return true;
}

function openInfoWordContext(id,rowIndex,event){
 const block=state.infographic?.blocks.find(b=>b.id===id),row=state.rows[rowIndex];if(!block||!row)return;
 const word=String(row[0]),style=block.wordStyles?.find(w=>w.word===word)||{},placed=InfographicStudio.cloud(state,block).find(w=>w.index===rowIndex);
 const form=$('chartContextForm');form.replaceChildren();form.className='info-context-form';$('chartContextTitle').textContent='Edit word';const fields={};
 for(const [key,label,type,value] of [['word','Word','text',word],['weight','Weight','number',row[Math.max(1,block.series)]],['size','Text size','number',style.size||''],['color','Colour','color',style.color||block.color],['rotation','Angle','number',style.rotation||0]]){const l=document.createElement('label');l.textContent=label;if(key==='word')l.className='info-context-wide';const input=document.createElement('input');input.type=type;input.value=value;if(key==='weight'){input.min='0';input.step='any';input.required=true;}if(key==='size'){input.min='10';input.max='120';input.placeholder='Auto · '+Math.round(placed?.size||block.fontSize);}l.append(input);form.append(l);fields[key]=input;}
 const actions=document.createElement('div');actions.className='info-context-actions info-context-wide';const apply=document.createElement('button'),remove=document.createElement('button');apply.type='submit';apply.className='primary';apply.textContent='Apply';remove.type='button';remove.className='danger-action';remove.textContent='Remove';remove.onclick=()=>{changeInfoBlock(id,{wordStyles:[...(block.wordStyles||[]).filter(w=>w.word!==word),{...style,word,hidden:true}]});chartContext.hidePopover();};actions.append(apply,remove);form.append(actions);
 form.onsubmit=e=>{e.preventDefault();const nextWord=fields.word.value.trim(),weight=Number(fields.weight.value);if(!nextWord||nextWord.length>120||!Number.isFinite(weight)||weight<0){notice('Enter a word and a nonnegative weight.');return;}const rows=state.rows.map((r,i)=>i===rowIndex?r.map((value,j)=>j===0?nextWord:j===Math.max(1,block.series)?weight:value):r);const wordStyles=[...(block.wordStyles||[]).filter(w=>w.word!==word),{...style,word:nextWord,size:Number(fields.size.value),color:fields.color.value,rotation:Number(fields.rotation.value)}];update({rows,infographic:{...state.infographic,blocks:state.infographic.blocks.map(b=>b.id===id?{...b,wordStyles}:b)}});chartContext.hidePopover();};showChartContextAt(event);
}

function infoMarkColor(project,block,mark){
 if(!mark||!['chart','flow','timeline'].includes(block.kind))return null;
 const row=Number(mark.dataset.chartRow),series=Number(mark.dataset.chartSeries??0);
 if(!Number.isInteger(row)||!Number.isInteger(series)||row<0||series<0)return null;
 const ink=mark.getAttribute('fill'),stroke=mark.getAttribute('stroke');
 const color=colorHex(ink)?ink:colorHex(stroke)?stroke:null;
 if(block.kind!=='chart')return color?{key:row+':'+series,color,colors:block.chartOptions?.pointColors}:null;
 const orderedRows=chartCategoryOrder({rows:project.rows,categoryOrder:block.chartOptions?.categoryOrder});
 const panelRow=orderedRows.indexOf(row);
 if(panelRow<0)return null;
 const panel=chartPanelData(project,block,InfographicStudio.panelColumns(project,block));
 if(series>=panel.headers.length-1)return null;
 return {key:panelRow+':'+series,color:color||chartMarkPointColor({...block.chartOptions,...panel,type:block.chartType},panelRow,series),colors:panel.pointColors};
}
function openInfoContext(id,event,mark){
 const block=state.infographic?.blocks.find(b=>b.id===id);if(!block)return;
 const form=$('chartContextForm');form.replaceChildren();form.className='info-context-form';$('chartContextTitle').textContent=block.title||block.kind;
 const fields={};
 function field(key,label,type='text',wide=false){const l=document.createElement('label');l.textContent=label;const input=document.createElement(type==='textarea'?'textarea':'input');if(type!=='textarea')input.type=type;if(type==='checkbox')input.checked=block[key]===true;else input.value=block[key]??'';input.name=key;if(wide)l.className='info-context-wide';l.append(input);form.append(l);fields[key]=input;}
 const point=infoMarkColor(state,block,mark);
 if(point){
  $('chartContextTitle').textContent=mark.querySelector('title')?.textContent||block.title||block.kind;
  field('markColor','Mark colour','color');
  fields.markColor.value=point.color;
 }else{
  field('title','Label','text',true);
  if(block.kind==='text')field('body','Text','textarea',true);
  field('color',block.kind==='shape'?'Outline colour':'Text colour','color');field('fill','Background','color');
  field('transparentBackground','Transparent background','checkbox',true);
  field('x','X','number');field('y','Y','number');field('width','Width','number');field('height','Height','number');field('fontSize','Text size','number');
  const position=document.createElement('button');position.type='button';position.textContent='More properties';position.onclick=()=>{chartContext.hidePopover();selectStudioSection('infographicPanel');};form.append(position);
 }
 if(block.kind==='chart'){const chart=document.createElement('button');chart.type='button';chart.textContent='Full chart editor';chart.onclick=()=>{chartContext.hidePopover();editInfoChart(id);};form.append(chart);}
 if(block.kind==='image'){const image=document.createElement('button');image.type='button';image.textContent='Replace image';image.onclick=()=>{$('infoImageFile').click();chartContext.hidePopover();};form.append(image);}
 const actions=document.createElement('div');actions.className='info-context-actions info-context-wide';const apply=document.createElement('button'),remove=document.createElement('button');apply.type='submit';apply.className='primary';apply.textContent='Apply';remove.type='button';remove.className='danger-action';remove.textContent='Remove';remove.onclick=()=>{removeInfoBlock(id);chartContext.hidePopover();};actions.append(apply);if(!point)actions.append(remove);form.append(actions);
 form.onsubmit=e=>{e.preventDefault();if(point){if(fields.markColor.value!==point.color)changeInfoBlock(id,{chartOptions:{...block.chartOptions,pointColors:{...point.colors,[point.key]:fields.markColor.value}}});chartContext.hidePopover();return;}const changes=Object.fromEntries(Object.entries(fields).map(([key,input])=>[key,input.type==='checkbox'?input.checked:input.type==='number'?Number(input.value):input.value]));changeInfoBlock(id,changes);chartContext.hidePopover();};
 showChartContextAt(event);
}
async function attachInfographicReference(file){
 if(aiImageLoading)return;aiImageLoading=true;setAITaskProgress('Reading reference image');
 try{setAIImage(await referenceFromFile(file,120000));if(location.hash!=='#ai'){location.hash='ai';showRoute();}if(!$('aiPrompt').value.trim())$('aiPrompt').value='Recreate this infographic as editable charts, text, metrics and images. Preserve the layout and flag estimates.';$('aiPrompt').focus();}catch(error){notice(error.message);}finally{aiImageLoading=false;setAITaskProgress('');}
}

function previewMetricFormula(){
 const result=MetricFormulas.evaluate($('infoFormula').value,state,{completeRows:$('infoCompleteRows').checked});
 const suffix=$('infoMetricFormat').value==='percent'&&result.value!==null?'%':'';
 const value=result.value===null?'Unavailable':InfographicStudio.number(result.value)+suffix;
 const coverage=result.completeRows&&result.references.length&&result.used<result.total
  ? ' · '+result.used+' of '+result.total+' rows complete' : '';
 $('infoDiscardFormula').hidden=!formulaDrafts.has($('infoBlockSelect').value);
 $('infoFormulaStatus').textContent=result.error||'Preview: '+value+coverage;
 $('infoApplyFormula').disabled=!!result.error;
 return result;
}

function setupInfographicStudio(){
 const inspector=$('inspectorSection');
 const output=document.createElement('select');output.id='aiOutputMode';output.setAttribute('aria-label','Visual format and destination');output.innerHTML='<optgroup label="Current slide"><option value="infographic">Infographic</option><option value="chart">Single chart</option></optgroup><optgroup label="New slide"><option value="new-infographic">New infographic slide</option><option value="new-chart">New chart slide</option></optgroup>';$('aiSend').before(output);
 const fitFormat=()=>{const label=output.selectedOptions[0]?.textContent||'Infographic';output.style.width=Math.min(172,Math.max(108,label.length*6.1+34))+'px';output.title=label;};
 output.addEventListener('change',fitFormat);fitFormat();
 const option=document.createElement('option');option.value='infographicPanel';option.textContent='Infographic';inspector.prepend(option);
 const mode=document.createElement('label');mode.className='document-mode-picker';mode.innerHTML='<span>Canvas</span><select id="canvasMode"><option value="chart">Single chart</option><option value="infographic">Infographic</option></select>';
 inspector.closest('.pad').prepend(mode);
 const panel=document.createElement('div');panel.id='infographicPanel';panel.className='inspector-section';panel.hidden=true;
 panel.innerHTML='<label>Page format<select id="infoFormat"><option value="portrait">Portrait · 820 × 1060</option><option value="landscape">Landscape · 820 × 480</option><option value="square">Square · 820 × 820</option></select></label><label>Layout<select id="infoLayout"></select></label><button id="infoApplyLayout" type="button">Apply layout to current data</button><p id="infoSelectionHint" class="status"></p><label>Selected block<select id="infoBlockSelect"></select></label><div id="infoBlockFields"><span id="infoKind" class="eyebrow"></span><label>Block label<input id="infoTitle" maxlength="180"></label><label id="infoBodyField">Text<textarea id="infoBody" rows="4" maxlength="2000"></textarea></label><div class="info-two"><label>X<input id="infoX" type="number" step="1"></label><label>Y<input id="infoY" type="number" step="1"></label><label>Width<input id="infoWidth" type="number" min="80" step="1"></label><label>Height<input id="infoHeight" type="number" min="40" step="1"></label></div><div class="info-text-tools"><button id="infoBold" type="button" aria-label="Bold" aria-pressed="false"><b>B</b></button><button id="infoItalic" type="button" aria-label="Italic" aria-pressed="false"><i>I</i></button><button id="infoUnderline" type="button" aria-label="Underline" aria-pressed="false"><u>U</u></button><select id="infoTextAlign" aria-label="Text alignment"><option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option></select></div><label>Highlight<input id="infoHighlight" type="color" value="#fff19a"></label><button id="infoClearHighlight" type="button">Clear highlight</button><div class="info-two"><label>Text size<input id="infoFontSize" type="number" min="10" max="88"></label><label>Text colour<input id="infoColor" type="color"></label><label>Background<input id="infoFill" type="color"></label><label class="inline"><input id="infoTransparentBackground" type="checkbox">Transparent background</label><label>Data series<select id="infoSeries"></select></label></div><div id="infoMetricFields"><label>Calculation<select id="infoOperation"><option value="value">One column</option><option value="difference">Difference · A − B</option><option value="addition">Addition · A + B</option><option value="ratio">Ratio of totals · A ÷ B</option><option value="percentage">Percentage of totals · A ÷ B</option><option value="formula">Formula</option></select></label><label id="infoSecondaryField">Second column (B)<select id="infoSecondarySeries"></select></label><label id="infoAggregationField">Aggregation<select id="infoStat"></select></label><div id="infoFormulaFields"><label>Formula<textarea id="infoFormula" rows="3" maxlength="1000" spellcheck="false" placeholder="SUM([Revenue]) − SUM([Cost])"></textarea></label><div class="info-two"><label>Insert column<select id="infoFormulaColumn"><option value="">Choose…</option></select></label><label>Suffix<select id="infoMetricFormat"><option value="number">None</option><option value="percent">%</option></select></label></div><label class="inline" title="Use the same complete rows across all columns referenced in this formula"><input id="infoCompleteRows" type="checkbox" checked>Use complete rows</label><div class="info-two"><button id="infoApplyFormula" type="button">Apply formula</button><button id="infoDiscardFormula" type="button" hidden>Discard draft</button></div><p id="infoFormulaStatus" class="status" role="status"></p></div></div><div id="infoChartFields"><button id="infoEditChart" type="button">Open full chart editor</button><label>Chart type<select id="infoChartType"></select></label><label class="inline"><input id="infoAnimateMarks" type="checkbox">Animate individual chart marks</label></div><div id="infoCloudFields"><p class="status"></p><button id="infoResetCloud" type="button" title="Reset individual word positions, colours and sizes">Reset word layout</button></div><div id="infoImageFields"><button id="infoReplaceImage" type="button">Add or replace image</button><input id="infoImageFile" type="file" accept="image/png,image/jpeg,image/webp" hidden></div></div>';
 const shapeFields=document.createElement('fieldset');
 shapeFields.id='infoShapeFields';
 shapeFields.innerHTML='<legend>Shape</legend><label>Type<select id="infoShapeType"><option value="rectangle">Rectangle</option><option value="ellipse">Ellipse</option><option value="line">Line</option><option value="quarterCircle">Quarter circle</option></select></label><label>Stroke colour<input id="infoStroke" type="color"></label><label>Stroke width<input id="infoStrokeWidth" type="number" min="0" max="24" step="any" placeholder="Auto"></label><label>Corner radius<input id="infoCornerRadius" type="number" min="0" max="100" step="any" placeholder="Auto"></label>';
 panel.querySelector('#infoHeight').closest('.info-two').after(shapeFields);
 const chartSeriesField=document.createElement('fieldset');
 chartSeriesField.innerHTML='<legend>Chart series</legend><div id="infoChartSeries"></div>';
 panel.querySelector('#infoChartType').closest('label').after(chartSeriesField);
 chartSeriesField.onchange=event=>{
  const checked=[...chartSeriesField.querySelectorAll('input:checked')];
  if(!checked.length){event.target.checked=true;return;}
  const chartSeries=checked.map(input=>Number(input.value));
  changeInfoBlock($('infoBlockSelect').value,{series:0,chartSeries});
 };
 inspector.closest('.pad').append(panel);$('infoTitle').closest('label').after($('infoSeries').closest('label'),$('infoMetricFields'));
 const toolbar=document.createElement('div');toolbar.id='documentToolbar';toolbar.className='document-toolbar';toolbar.hidden=true;
 toolbar.innerHTML='<span class="document-toolbar-title">Infographic</span><select id="infoAddKind" aria-label="Block type"></select><button id="infoAddBlock" type="button">Add block</button><button id="infoDuplicate" type="button">Duplicate</button><button id="infoDelete" type="button">Remove</button><select id="infoAlign" aria-label="Position selected blocks"><option value="">Position…</option></select><button id="infoBringFront" type="button">Bring forward</button><button id="infoSendBack" type="button">Send backward</button>';
 $('studioView').querySelector('.fcp-project-toolbar').after(toolbar);
 const editing=document.createElement('div');
 editing.id='infographicEditingBar';editing.className='document-toolbar';editing.hidden=true;
 editing.innerHTML='<span class="document-toolbar-title">Editing infographic chart</span><button id="infoReturn" type="button" class="primary">Save and return to infographic</button><button id="infoDiscardChart" type="button">Discard panel changes</button><span id="infoSaveChartStatus" role="status"></span>';
 toolbar.after(editing);
 function returnToInfographic(discard){
  if(!finishInfoChartEdit(discard))return;
  if(location.hash==='#data')location.hash='studio';
  else $('infoEditChart').focus();
 }
 $('infoReturn').onclick=()=>returnToInfographic(false);
 $('infoDiscardChart').onclick=()=>returnToInfographic(true);
 for(const [name,title] of InfographicStudio.presets){const option=document.createElement('option');option.value=name;option.textContent=title;$('infoLayout').append(option);}
 for(const kind of InfographicStudio.kinds){const option=document.createElement('option');option.value=kind;option.textContent=kind==='wordcloud'?'Word cloud':kind[0].toUpperCase()+kind.slice(1);$('infoAddKind').append(option);}
 for(const stat of InfographicStudio.stats){const option=document.createElement('option');option.value=stat;option.textContent={growth:'Change (%)',change:'Absolute change',count:'Numeric count'}[stat]||stat[0].toUpperCase()+stat.slice(1);$('infoStat').append(option);}
 for(const type of InfographicStudio.charts){const option=document.createElement('option');option.value=type;option.textContent=type;$('infoChartType').append(option);}
 for(const vertical of ['top','middle','bottom'])for(const horizontal of ['left','center','right']){const option=document.createElement('option');option.value=vertical+'-'+horizontal;option.textContent=vertical+' '+horizontal;$('infoAlign').append(option);}
 function syncSeries(){const field=$('infoSeries'),selected=field.value;field.replaceChildren();const all=document.createElement('option');all.value=0;all.textContent='All series (charts)';field.append(all);state.headers.slice(1).forEach((name,i)=>{const option=document.createElement('option');option.value=i+1;option.textContent=name;field.append(option);});field.value=selected||1;}
 syncSeries();
 $('canvasMode').onchange=()=>{if($('canvasMode').value==='infographic')composeInfographic();else{selectedInfoBlocks.clear();update({infographic:null});selectStudioSection('chartPanel');}};
 inspector.addEventListener('change',()=>{if(inspector.value==='infographicPanel'&&!state.infographic)composeInfographic();syncInfographicControls();});
 for(const [id,key] of [['infoBold','fontWeight'],['infoItalic','italic'],['infoUnderline','underline']])$(id).onclick=()=>{const b=state.infographic.blocks.find(b=>b.id===$('infoBlockSelect').value);if(b)changeInfoBlock(b.id,{[key]:key==='fontWeight'?(b.fontWeight===700?400:700):!b[key]});};
 $('infoTextAlign').onchange=()=>changeInfoBlock($('infoBlockSelect').value,{textAlign:$('infoTextAlign').value});
 $('infoHighlight').oninput=()=>changeInfoBlock($('infoBlockSelect').value,{highlight:$('infoHighlight').value});
 $('infoClearHighlight').onclick=()=>changeInfoBlock($('infoBlockSelect').value,{highlight:null});
 $('infoOperation').onchange=()=>{const operation=$('infoOperation').value,b=state.infographic.blocks.find(b=>b.id===$('infoBlockSelect').value);if(b.operation==='formula'&&operation!=='formula'&&formulaDrafts.has(b.id)&&formulaDrafts.get(b.id)!==b.formula){
  $('infoOperation').value=b.operation;
  $('infoFormulaStatus').textContent='Apply or discard the draft before changing the calculation.';
  return;
 }changeInfoBlock(b.id,{operation,...(operation==='formula'?{formula:b.formula||'SUM('+MetricFormulas.reference(state.headers[Math.max(1,b.series)]||state.headers[1])+')'}:{}),...(['ratio','percentage'].includes(operation)?{stat:'sum'}:{})});};
 $('infoFormula').oninput=()=>{formulaDrafts.set($('infoBlockSelect').value,$('infoFormula').value);previewMetricFormula();persistStudioRecovery();};
 $('infoCompleteRows').onchange=$('infoMetricFormat').onchange=()=>{const id=$('infoBlockSelect').value;changeInfoBlock(id,{completeRows:$('infoCompleteRows').checked,metricFormat:$('infoMetricFormat').value});previewMetricFormula();};
 $('infoFormulaColumn').onchange=()=>{if(!$('infoFormulaColumn').value)return;const field=$('infoFormula'),reference=MetricFormulas.reference($('infoFormulaColumn').value);field.setRangeText(reference,field.selectionStart,field.selectionEnd,'end');field.focus();field.dispatchEvent(new Event('input'));$('infoFormulaColumn').value='';};
 $('infoDiscardFormula').onclick=()=>{const id=$('infoBlockSelect').value,b=state.infographic.blocks.find(b=>b.id===id);formulaDrafts.delete(id);$('infoFormula').value=b?.formula||'';previewMetricFormula();persistStudioRecovery();};
 $('infoApplyFormula').onclick=()=>{if(previewMetricFormula().error)return;const id=$('infoBlockSelect').value,text=$('infoFormula').value;formulaDrafts.delete(id);changeInfoBlock(id,{formula:text,operation:'formula',completeRows:$('infoCompleteRows').checked,metricFormat:$('infoMetricFormat').value});persistStudioRecovery();};
 $('infoResetCloud').onclick=()=>changeInfoBlock($('infoBlockSelect').value,{wordStyles:[]});
 $('infoEditChart').onclick=()=>editInfoChart($('infoBlockSelect').value);
 for(const [id,key] of [['infoShapeType','shapeType'],['infoStroke','stroke'],['infoStrokeWidth','strokeWidth'],['infoCornerRadius','cornerRadius']]){
  $(id).onchange=()=>{
   const field=$(id),value=field.type==='number'?(field.value===''?null:Number(field.value)):field.value;
   changeInfoBlock($('infoBlockSelect').value,{[key]:value});
  };
 }
 $('infoTransparentBackground').onchange=()=>changeInfoBlock($('infoBlockSelect').value,{transparentBackground:$('infoTransparentBackground').checked});
 $('infoAnimateMarks').onchange=()=>changeInfoBlock($('infoBlockSelect').value,{animateChart:$('infoAnimateMarks').checked});
 $('infoApplyLayout').onclick=()=>composeInfographic($('infoLayout').value);
 $('infoFormat').onchange=()=>{const format=$('infoFormat').value,factor=(InfographicStudio.formats[format]-60)/(InfographicStudio.formats[state.infographic.format]-60);update({infographic:InfographicStudio.normalize({...state.infographic,format,blocks:state.infographic.blocks.map(b=>({...b,y:16+(b.y-16)*factor,height:b.height*factor,fontSize:Math.max(10,b.fontSize*Math.min(1,factor))}))})});};
 $('infoBlockSelect').onchange=()=>selectInfoBlock($('infoBlockSelect').value);
 for(const [id,field] of Object.entries({infoTitle:'title',infoBody:'body',infoFontSize:'fontSize',infoColor:'color',infoFill:'fill',infoX:'x',infoY:'y',infoWidth:'width',infoHeight:'height',infoSeries:'series',infoSecondarySeries:'secondarySeries',infoStat:'stat',infoChartType:'chartType'}))$(id).oninput=()=>{const key=$('infoBlockSelect').value;if(!key)return;const value=['fontSize','x','y','width','height','series','secondarySeries'].includes(field)?Number($(id).value):$(id).value;changeInfoBlock(key,{[field]:value});};
 $('infoAddBlock').onclick=()=>addInfoBlock($('infoAddKind').value);
 $('infoDelete').onclick=()=>removeInfoBlock($('infoBlockSelect').value);
 $('infoDuplicate').onclick=()=>{const blocks=state.infographic.blocks.filter(b=>selectedInfoBlocks.has(b.id));if(state.infographic.blocks.length+blocks.length>InfographicStudio.maxBlocks){notice('An infographic can contain up to '+InfographicStudio.maxBlocks+' blocks.');return;}const copies=blocks.map(b=>({...b,id:'block-'+crypto.randomUUID().slice(0,8),x:b.x+16,y:b.y+16,title:b.title+' copy'}));selectedInfoBlocks=new Set(copies.map(b=>b.id));update({infographic:InfographicStudio.normalize({...state.infographic,blocks:[...state.infographic.blocks,...copies]})});};
 $('infoAlign').onchange=()=>{alignInfoBlocks($('infoAlign').value);$('infoAlign').value='';};
 for(const [id,direction] of [['infoBringFront',1],['infoSendBack',-1]])$(id).onclick=()=>{const blocks=[...state.infographic.blocks],index=blocks.findIndex(b=>b.id===$('infoBlockSelect').value),target=Math.max(0,Math.min(blocks.length-1,index+direction));if(index<0)return;[blocks[index],blocks[target]]=[blocks[target],blocks[index]];update({infographic:{...state.infographic,blocks}});};
 $('infoReplaceImage').onclick=()=>$('infoImageFile').click();
 $('infoImageFile').onchange=async event=>{
  const input=event.target,file=input.files?.[0],project=state,blockId=$('infoBlockSelect').value;
  if(!file)return;
  try{
   const {referenceImage:asset}=await referenceFromFile(file,120000);
   if(state!==project)throw Error('The slide changed while the image was loading. Import the image again.');
   changeInfoBlock(blockId,{asset});
  }catch(error){notice(error.message);}
  finally{input.value='';}
 };
 InfographicStudio.bindEditor($('chart'),{project:()=>state,isPlacingOverlay:()=>Boolean(placementType),selection:()=>selectedInfoBlocks,moveMany:(ids,dx,dy)=>update({infographic:InfographicStudio.normalize({...state.infographic,blocks:state.infographic.blocks.map(b=>ids.includes(b.id)?{...b,x:b.x+dx,y:b.y+dy}:b)})}),select:selectInfoBlock,change:changeInfoBlock,remove:removeInfoBlock,update,edit:openInfoContext,editChart:editInfoChart,editWord:openInfoWordContext});
 const recreate=document.createElement('button');recreate.type='button';recreate.textContent='Recreate reference with AI';recreate.onclick=async()=>{if(!state.referenceImage){notice('Import a reference image first.');return;}try{const blob=await (await fetch(state.referenceImage)).blob();await attachInfographicReference(new File([blob],state.referenceName||'reference.webp',{type:blob.type}));$('aiPrompt').value='Recreate this infographic as editable charts, text, metrics and images. Preserve the layout and flag estimates.';}catch(error){notice(error.message);}};$('referencePanel').append(recreate);
 renderInfographicTemplates();
 $('homeExampleCards').replaceChildren(...['report','flow','mix'].map(infographicCard));
 if(state.infographic&&recoveredStudio?.ui?.section==='infographicPanel')selectStudioSection('infographicPanel');
 if(state.infographic&&inspector.value==='chartPanel')selectStudioSection('infographicPanel');
 syncInfographicControls();
}

setupInfographicStudio();
