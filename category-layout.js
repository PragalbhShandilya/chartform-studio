const chartSeriesPalette=['#009382','#e88b49','#dd5c8a','#3f8adc','#8774ae'];
const chartSlicePalette=['#208a9e','#d56937','#9956bc','#519153','#deaa32','#c34b67','#4262ad','#58877b','#856549'];
const chartSliceTypes=['pie','donut','treemap','funnel'];
const chartValidColor=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);
function chartSeriesColor(project,series){
 const custom=project.seriesColors?.[series];
 return series===0?project.color:chartValidColor(custom)?custom:['candlestick','ohlc'].includes(project.type)?'#b44b60':chartSeriesPalette[(series-1)%chartSeriesPalette.length];
}
function chartPointColor(project,row,series){
 const custom=project.pointColors?.[row+':'+series];
 if(chartValidColor(custom))return custom;
 const slot=project.categoryColorSlots?.[row]??row;
 if(chartSliceTypes.includes(project.type)&&slot>0)return chartSlicePalette[(slot-1)%chartSlicePalette.length];
 return chartSeriesColor(project,series);
}
function chartCategoryOrder(project){
 const order=[...new Set((Array.isArray(project.categoryOrder)?project.categoryOrder:[]).filter(i=>Number.isInteger(i)&&i>=0&&i<project.rows.length))];
 const seen=new Set(order);
 return order.concat(project.rows.flatMap((_,i)=>seen.has(i)?[]:[i]));
}
function chartSheetColorChanges(project,rows,headers){
 const match=(before,after,identity,key)=>{
  const found=after.map(()=>-1),used=new Set();
  for(const identify of [identity,key]){
   const available=new Map();
   before.forEach((value,index)=>{
    if(used.has(index))return;
    const id=identify(value);
    if(!available.has(id))available.set(id,[]);
    available.get(id).push(index);
   });
   after.forEach((value,index)=>{
    if(found[index]!==-1)return;
    const oldIndex=available.get(identify(value))?.shift();
    if(oldIndex===undefined)return;
    found[index]=oldIndex;used.add(oldIndex);
   });
  }
  return found;
 };
 const rowOrder=match(project.rows,rows,row=>JSON.stringify(row),row=>row[0]);
 const columns=match(project.headers.slice(1),headers.slice(1),name=>name,name=>name);
 const oldRows=new Map(rowOrder.map((index,i)=>[index,i]));
 const oldColumns=new Map(columns.map((index,i)=>[index,i]));
 const pointColors=Object.fromEntries(Object.entries(project.pointColors||{}).flatMap(([key,value])=>{
  const [row,column]=key.split(':').map(Number);
  return oldRows.has(row)&&oldColumns.has(column)?[[oldRows.get(row)+':'+oldColumns.get(column),value]]:[];
 }));
 const usedSlots=new Set(rowOrder.filter(i=>i>=0).map(i=>project.categoryColorSlots?.[i]??i));
 let nextSlot=0;
 const categoryColorSlots=rowOrder.map(i=>{
  if(i>=0)return project.categoryColorSlots?.[i]??i;
  while(usedSlots.has(nextSlot))nextSlot++;
  return nextSlot++;
 });
 return {pointColors,categoryColorSlots};
}
function chartPanelData(project,block,columns){
 if(!columns.length)columns=project.headers.slice(1).map((_,i)=>i+1);
 const options=block.chartOptions||{};
 const order=chartCategoryOrder({rows:project.rows,categoryOrder:options.categoryOrder});
 const rowMap=new Map(order.map((index,i)=>[index,i]));
 const colMap=new Map(columns.map((column,i)=>[column-1,i]));
 const pointColors=options.pointColors??Object.fromEntries(Object.entries(project.pointColors||{}).flatMap(([key,value])=>{
  const [row,column]=key.split(':').map(Number);
  return rowMap.has(row)&&colMap.has(column)?[[rowMap.get(row)+':'+colMap.get(column),value]]:[];
 }));
 const seriesColors=options.seriesColors??Object.fromEntries(columns.slice(1).map((column,i)=>[i+1,chartSeriesColor({...project,type:block.chartType},column-1)]));
 const color=options.color??(columns[0]>1?chartSeriesColor(project,columns[0]-1):project.color);
 const categoryColorSlots=options.categoryColorSlots??order.map(index=>project.categoryColorSlots?.[index]??index);
 return {color,seriesColors,pointColors,categoryColorSlots,headers:[project.headers[0],...columns.map(i=>project.headers[i])],
  rows:order.map(index=>[project.rows[index][0],...columns.map(i=>project.rows[index][i])])};
}

function chartRemapRows(project,rowMap,pointMap){
 const pointKey=key=>{const match=String(key).match(/^(\d+):(\d+)$/);if(!match)return key;return pointMap?pointMap(Number(match[1]),Number(match[2])):rowMap(Number(match[1]))+':'+match[2]};
 const legendKey=key=>key.startsWith('point:')?'point:'+pointKey(key.slice(6)):key.startsWith('category:')?'category:'+rowMap(Number(key.slice(9))):key;
 const remap=(value,keyMap)=>Object.fromEntries(Object.entries(value||{}).map(([key,item])=>[keyMap(key),item]));
 const motionKey=key=>{
  if(key.startsWith('bar:'))return 'bar:'+pointKey(key.slice(4));
  const rowTrack=key.match(/^(slice:|(?:panel:[^:]+:)?funnel:)(\d+)$/);
  return rowTrack?rowTrack[1]+rowMap(Number(rowTrack[2])):key;
 };
 return {
  comparisonFrom:Number.isInteger(project.comparisonFrom)?rowMap(project.comparisonFrom):null,comparisonTo:Number.isInteger(project.comparisonTo)?rowMap(project.comparisonTo):null,
  pointColors:remap(project.pointColors,pointKey),detachedLegends:remap(project.detachedLegends,pointKey),
  legendNames:remap(project.legendNames,legendKey),legendStyles:remap(project.legendStyles,legendKey),legendPositions:remap(project.legendPositions,legendKey),hiddenLegends:(project.hiddenLegends||[]).map(legendKey),
  motionElements:remap(project.motionElements,motionKey),motionElementOrder:(project.motionElementOrder||[]).map(motionKey),
  markers:(project.markers||[]).map(marker=>({...marker,index:rowMap(marker.index)})),sourceNote:project.sourceNote||''
 };
}
function chartCategoryMove(project,from,insertion){
 if(!Number.isInteger(from)||from<0||from>=project.rows.length)return null;
 insertion=Math.max(0,Math.min(project.rows.length,insertion));
 const target=insertion>from?insertion-1:insertion;if(target===from)return null;
 const order=project.rows.map((_,index)=>index);order.splice(from,1);order.splice(target,0,from);
 const map=index=>order.indexOf(index),changes=chartRemapRows(project,map);
 changes.sourceLinks=project.sourceLinks||[];changes.sourceRows=order.map(index=>project.sourceRows?.[index]||[]);changes.sourceRetrievedAt=project.sourceRetrievedAt||'';changes.webDataEdited=!!project.webDataEdited;
 changes.categoryColorSlots=order.map(index=>project.categoryColorSlots?.[index]??index);
 if(project._panelRowOrder)changes._panelRowOrder=order.map(index=>project._panelRowOrder[index]);
 changes.rows=order.map(index=>project.rows[index]);changes.dataBases=project.dataBases?.length?order.map(index=>project.dataBases[index]??''):[];
 if(project.queryAudit?.groups?.length===project.rows.length)changes.queryAudit={...project.queryAudit,groups:order.map(index=>project.queryAudit.groups[index])};
 return changes;
}
function chartDetachBar(project,row,series,insertion,color){
 const source=project.rows[row];if(!source||!Number.isInteger(series)||!Number.isFinite(source[series+1]))return null;
 if(source.slice(1).filter(Number.isFinite).length<=1)return chartCategoryMove(project,row,insertion);
 if(project.rows.length>=500)throw Error('Separating this bar needs another data row. Remove a row first.');
 insertion=Math.max(0,Math.min(project.rows.length,insertion));
 const map=index=>index>=insertion?index+1:index;
 const point=(index,column)=>index===row&&column===series?insertion+':'+column:map(index)+':'+column;
 const changes=chartRemapRows(project,map,point);
 const base=source[0]+' · '+project.headers[series+1];let name=base,suffix=2;
 const names=new Set(project.rows.map(row=>row[0]));while(names.has(name))name=base+' ('+(suffix++)+')';
 const detached=[name,...project.headers.slice(1).map((_,index)=>index===series?source[series+1]:null)];
 const rows=project.rows.map((values,index)=>index===row?values.map((value,column)=>column===series+1?null:value):[...values]);
 rows.splice(insertion,0,detached);changes.rows=rows;
 const colorSlots=project.rows.map((_,index)=>project.categoryColorSlots?.[index]??index);
 colorSlots.splice(insertion,0,Math.max(...colorSlots)+1);changes.categoryColorSlots=colorSlots;
 changes.dataBases=project.dataBases?.length?[...project.dataBases.slice(0,insertion),project.dataBases[row]??'',...project.dataBases.slice(insertion)]:[];
 changes.pointColors={...changes.pointColors,[insertion+':'+series]:color};
 changes.detachedLegends={...changes.detachedLegends,[insertion+':'+series]:{sourceCategory:source[0],series:project.headers[series+1],originalColor:project.pointColors?.[row+':'+series]||null}};
 changes.legend=true;changes.queryAudit=null;return changes;
}
function chartMergeBar(project,sourceRow,series,targetRow){
 if(sourceRow===targetRow||!project.rows[sourceRow]||!project.rows[targetRow]||!Number.isFinite(project.rows[sourceRow][series+1])||project.rows[targetRow][series+1]!==null)return null;
 const origin=project.detachedLegends?.[sourceRow+':'+series];
 const removeSource=project.rows[sourceRow].slice(1).filter(Number.isFinite).length===1;
 const target=removeSource&&targetRow>sourceRow?targetRow-1:targetRow;
 const map=index=>removeSource?(index===sourceRow?target:index>sourceRow?index-1:index):index;
 const point=(row,column)=>row===sourceRow&&column===series?target+':'+series:map(row)+':'+column;
 const changes=chartRemapRows(project,map,point);
 const rows=project.rows.map(row=>[...row]);rows[targetRow][series+1]=rows[sourceRow][series+1];rows[sourceRow][series+1]=null;
 if(removeSource)rows.splice(sourceRow,1);changes.rows=rows;
 changes.categoryColorSlots=project.rows.flatMap((_,index)=>removeSource&&index===sourceRow?[]:[project.categoryColorSlots?.[index]??index]);
 changes.dataBases=project.dataBases?.length?project.dataBases.filter((_,index)=>!removeSource||index!==sourceRow):[];
 const key=target+':'+series;delete changes.detachedLegends[key];delete changes.pointColors[key];
 if(origin?.originalColor)changes.pointColors[key]=origin.originalColor;
 for(const property of ['legendNames','legendStyles','legendPositions'])delete changes[property]['point:'+key];
 changes.hiddenLegends=changes.hiddenLegends.filter(id=>id!=='point:'+key);changes.queryAudit=null;
 return changes;
}
if(typeof module!=='undefined')module.exports={chartCategoryMove,chartDetachBar,chartMergeBar,chartSeriesColor,chartPointColor,chartCategoryOrder,chartPanelData,chartSheetColorChanges};

function chartSeriesMove(project,from,to){
 const count=project.headers.length-1;
 if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=count||to>=count||from===to)return null;
 const order=Array.from({length:count},(_,i)=>i);order.splice(from,1);order.splice(to,0,from);
 const map=i=>order.indexOf(i),point=key=>String(key).replace(/^(\d+):(\d+)$/,(_,r,s)=>r+':'+map(Number(s)));
 const legend=key=>key.startsWith('series:')?'series:'+map(Number(key.slice(7))):key.startsWith('point:')?'point:'+point(key.slice(6)):key;
 const remap=(value,fn)=>Object.fromEntries(Object.entries(value||{}).map(([k,v])=>[fn(k),v]));
 const colors=order.map(i=>chartSeriesColor(project,i));
 const changes={headers:[project.headers[0],...order.map(i=>project.headers[i+1])],rows:project.rows.map(row=>[row[0],...order.map(i=>row[i+1])]),color:colors[0],seriesColors:Object.fromEntries(colors.slice(1).map((color,i)=>[i+1,color])),pointColors:remap(project.pointColors,point),detachedLegends:remap(project.detachedLegends,point),hiddenLegends:(project.hiddenLegends||[]).map(legend),sourceLinks:project.sourceLinks||[],sourceRows:project.sourceRows||[],sourceRetrievedAt:project.sourceRetrievedAt||'',webDataEdited:!!project.webDataEdited};
 if(project._panelColumns)changes._panelColumns=order.map(index=>project._panelColumns[index]);
 for(const key of ['legendNames','legendStyles','legendPositions'])changes[key]=remap(project[key],legend);
 const motion=key=>{
  if(key.startsWith('bar:'))return 'bar:'+point(key.slice(4));
  const track=key.match(/^(series:|heatmap:|box:|box-flags:)(\d+)$/);
  return track?track[1]+map(Number(track[2])):key;
 };
 changes.motionElements=remap(project.motionElements,motion);changes.motionElementOrder=(project.motionElementOrder||[]).map(motion);
 return changes;
}
if(typeof module!=='undefined')module.exports.chartSeriesMove=chartSeriesMove;

function chartPointNudge(project,row,series,dx=0,dy=0){
 if(!Number.isInteger(row)||!Number.isInteger(series)||!project.rows[row]||![dx,dy].every(Number.isFinite))return null;
 const rows=project.rows.map(row=>[...row]),values=rows[row];
 if(['candlestick','ohlc'].includes(project.type)){
  if(!values.slice(1,5).every(Number.isFinite)||values.length<5)return null;
  for(let i=1;i<=4;i++)values[i]+=dy;
 }else{
  const column=project.type==='bubble'?1:series+1;
  if(!Number.isFinite(values[column]))return null;
  values[column]+=dy;
  if(['pie','donut','radar','radarFilled','treemap','funnel','normalized'].includes(project.type))values[column]=Math.max(0,values[column]);
  if(['scatter','bubble'].includes(project.type)&&dx){
   if(!String(values[0]).trim()||!Number.isFinite(Number(values[0])))return null;
   const x=Number(values[0])+dx;if(!Number.isFinite(x))return null;values[0]=String(x);
  }
 }
 if(values.slice(1).some(value=>value!==null&&!Number.isFinite(value)))return null;
 if(JSON.stringify(values)===JSON.stringify(project.rows[row]))return null;
 return {rows,pointColors:project.pointColors||{},markers:project.markers||[],motionElements:project.motionElements||{},motionElementOrder:project.motionElementOrder||[],sourceNote:''};
}
if(typeof module!=='undefined')module.exports.chartPointNudge=chartPointNudge;


function categoryTickLines(value,capacity,maxLines=2){
 let remaining=String(value).trim().replace(/\s+/g,' ');
 const lines=[];
 while(remaining.length>capacity&&lines.length<maxLines-1){
  const space=remaining.lastIndexOf(' ',capacity);
  const end=space>0?space:capacity;
  lines.push(remaining.slice(0,end));
  remaining=remaining.slice(end).trimStart();
 }
 if(remaining.length>capacity){
  const tail=Math.floor((capacity-1)*.6);
  remaining=remaining.slice(0,capacity-1-tail).trimEnd()+'…'+remaining.slice(-tail).trimStart();
 }
 lines.push(remaining);
 return lines;
}
if(typeof module!=='undefined')module.exports.categoryTickLines=categoryTickLines;


function categoryTickIndices(count,limit){
 const ticks=Math.min(count,limit);
 if(ticks<2)return count?[0]:[];
 return Array.from({length:ticks},(_,index)=>Math.round(index*(count-1)/(ticks-1)));
}
if(typeof module!=='undefined')module.exports.categoryTickIndices=categoryTickIndices;
