function chartRemapRows(project,rowMap,pointMap){
 const pointKey=key=>{const match=String(key).match(/^(\d+):(\d+)$/);if(!match)return key;return pointMap?pointMap(Number(match[1]),Number(match[2])):rowMap(Number(match[1]))+':'+match[2]};
 const legendKey=key=>key.startsWith('point:')?'point:'+pointKey(key.slice(6)):key.startsWith('category:')?'category:'+rowMap(Number(key.slice(9))):key;
 const remap=(value,keyMap)=>Object.fromEntries(Object.entries(value||{}).map(([key,item])=>[keyMap(key),item]));
 const motionKey=key=>key.startsWith('bar:')?'bar:'+pointKey(key.slice(4)):key;
 return {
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
