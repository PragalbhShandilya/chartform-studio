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
 changes.dataBases=project.dataBases?.length?project.dataBases.filter((_,index)=>!removeSource||index!==sourceRow):[];
 const key=target+':'+series;delete changes.detachedLegends[key];delete changes.pointColors[key];
 if(origin?.originalColor)changes.pointColors[key]=origin.originalColor;
 for(const property of ['legendNames','legendStyles','legendPositions'])delete changes[property]['point:'+key];
 changes.hiddenLegends=changes.hiddenLegends.filter(id=>id!=='point:'+key);changes.queryAudit=null;
 return changes;
}
if(typeof module!=='undefined')module.exports={chartCategoryMove,chartDetachBar,chartMergeBar};

function chartSeriesMove(project,from,to){
 const count=project.headers.length-1;
 if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=count||to>=count||from===to)return null;
 const order=Array.from({length:count},(_,i)=>i);order.splice(from,1);order.splice(to,0,from);
 const map=i=>order.indexOf(i),point=key=>String(key).replace(/^(\d+):(\d+)$/,(_,r,s)=>r+':'+map(Number(s)));
 const legend=key=>key.startsWith('series:')?'series:'+map(Number(key.slice(7))):key.startsWith('point:')?'point:'+point(key.slice(6)):key;
 const remap=(value,fn)=>Object.fromEntries(Object.entries(value||{}).map(([k,v])=>[fn(k),v]));
 const defaults=['#009382','#e88b49','#dd5c8a','#3f8adc','#8774ae'];
 const colors=order.map(i=>i===0?project.color:project.seriesColors?.[i]||defaults[(i-1)%defaults.length]);
 const changes={headers:[project.headers[0],...order.map(i=>project.headers[i+1])],rows:project.rows.map(row=>[row[0],...order.map(i=>row[i+1])]),color:colors[0],seriesColors:colors,pointColors:remap(project.pointColors,point),detachedLegends:remap(project.detachedLegends,point),hiddenLegends:(project.hiddenLegends||[]).map(legend),sourceLinks:project.sourceLinks||[],sourceRows:project.sourceRows||[],sourceRetrievedAt:project.sourceRetrievedAt||'',webDataEdited:!!project.webDataEdited};
 for(const key of ['legendNames','legendStyles','legendPositions'])changes[key]=remap(project[key],legend);
 const motion=key=>key.startsWith('bar:')?'bar:'+point(key.slice(4)):key.startsWith('series:')?'series:'+map(Number(key.slice(7))):key.startsWith('heatmap:')?'heatmap:'+map(Number(key.slice(8))):key;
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
