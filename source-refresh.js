// Local-only chart refresh. Explicit stable key and metric bindings; no fetching,
// normalization, aggregation, sorting, or mutation of the current project.
const SourceRefresh=(()=>{
 const issued=new WeakMap(),panelIssued=new WeakMap(),detachIssued=new WeakMap();
 const clone=value=>JSON.parse(JSON.stringify(value));
 const own=(value,key)=>Object.prototype.hasOwnProperty.call(value,key);
 const fail=message=>{throw new Error(message)};
 const freeze=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value)}return value};
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 function column(headers,name,side){
  if(typeof name!=='string'||!name.trim())fail(side+' column name is required.');
  const matches=headers.flatMap((header,index)=>header===name?[index]:[]);
  if(matches.length!==1)fail(side+' column "'+name+'" is missing or ambiguous.');
  return matches[0];
 }
 function table(table,side){
  if(!Array.isArray(table?.headers)||table.headers.length<2||!table.headers.every(h=>typeof h==='string')||!Array.isArray(table.rows))fail(side+' table must contain headers and rows.');
  if(table.rows.some(row=>!Array.isArray(row)||row.length!==table.headers.length))fail(side+' has rows with inconsistent column counts.');
 }
 // Require exact text keys, but reject near collisions instead of silently
 // treating "North" and " north " as unrelated (or silently merging them).
 function indexRows(rows,key,side){
  const exact=new Map(),near=new Map();
  rows.forEach((row,i)=>{
   const value=row[key];
   if(typeof value!=='string'||!value.trim())fail(side+' row '+(i+1)+' has a blank or non-text key.');
   const canonical=value.trim().normalize('NFC').toLowerCase();
   if(exact.has(value))fail(side+' contains duplicate key "'+value+'".');
   if(near.has(canonical))fail(side+' contains ambiguous keys "'+near.get(canonical)+'" and "'+value+'".');
   exact.set(value,i);near.set(canonical,value);
  });
  return {exact,near};
 }
 function validateMetric(value,label){
  if(value!==null&&!Number.isFinite(value))fail(label+' must be a finite number or explicit null; no implicit numeric conversion.');
  return value;
 }
 function validateMetadata(mapping,source){
  if(!own(mapping,'unit')||!own(mapping,'period'))fail('Confirm unit and period (or explicit null) for "'+mapping.chart+'".');
  const meta=source.columnMeta?.[mapping.source];
  if(!meta||!own(meta,'unit')||!own(meta,'period'))fail('Source unit and period are unconfirmed for "'+mapping.source+'".');
  for(const k of ['unit','period']){
   if(![mapping[k],meta[k]].every(v=>v===null||typeof v==='string'&&v.trim()))fail('Invalid '+k+' declaration for "'+mapping.chart+'".');
   if(mapping[k]!==meta[k])fail('Source '+k+' differs for "'+mapping.chart+'". Resolve the difference before refreshing.');
  }
 }
 function preview(project,source,options={}){
  table(project,'Chart');table(source,'Source');
  if(project.rows.length>500||!project.rows.length)fail('Refresh requires an existing chart with 1–500 categories.');
  if(project.rows.some(row=>row.slice(1).some(v=>v!==null&&!Number.isFinite(v))))fail('Chart contains nonnumeric metrics.');
  const ck=column(project.headers,options.chartKey,'Chart key');
  if(ck!==0)fail('Chart refresh keys must identify the category column.');
  const sk=column(source.headers,options.sourceKey,'Source key');
  const missing=options.missing??'reject',added=options.added??'reject';
  if(!['reject','retain','blank'].includes(missing)||!['reject','append','ignore'].includes(added))fail('Choose explicit policies for absent and new categories.');
  if(!Array.isArray(options.metrics)||!options.metrics.length)fail('Select at least one metric mapping.');
  const mappings=options.metrics.map(mapping=>{
   const chart=column(project.headers,mapping?.chart,'Chart metric'),input=column(source.headers,mapping?.source,'Source metric');
   if(chart===ck||input===sk)fail('A key column cannot also be mapped as a metric.');
   validateMetadata(mapping,source);
   return {chart,input,name:mapping.chart,source:mapping.source,unit:mapping.unit,period:mapping.period};
  });
  if(new Set(mappings.map(m=>m.chart)).size!==mappings.length||new Set(mappings.map(m=>m.input)).size!==mappings.length)fail('Metric mappings must be one-to-one.');
  const existing=indexRows(project.rows,ck,'Chart'),incoming=indexRows(source.rows,sk,'Source');
  for(const [canonical,key] of incoming.near){if(existing.near.has(canonical)&&existing.near.get(canonical)!==key)fail('Ambiguous key across chart and source: "'+existing.near.get(canonical)+'" / "'+key+'".');}
  // Validate all mapped source observations, including rows not selected by policy.
  source.rows.forEach((row,i)=>mappings.forEach(m=>validateMetric(row[m.input],'Source row '+(i+1)+' / '+m.source)));
  const absent=project.rows.filter(row=>!incoming.exact.has(row[ck])).map(row=>row[ck]);
  const novel=source.rows.filter(row=>!existing.exact.has(row[sk])).map(row=>row[sk]);
  if(absent.length&&missing==='reject')fail('Source does not contain '+absent.length+' chart key(s): '+absent.slice(0,5).join(', ')+'. Choose retain or blank explicitly.');
  if(novel.length&&added==='reject')fail('Source contains '+novel.length+' new key(s): '+novel.slice(0,5).join(', ')+'. Choose append or ignore explicitly.');
  if(added==='append'&&project.rows.length+novel.length>500)fail('Appending exceeds the chart’s 500-row limit.');
  const diff=[],rows=[],changedRowIndexes=new Set();
  let matched=0,changedCells=0;
  for(const [i,before] of project.rows.entries()){
   const key=before[ck],sourceIndex=incoming.exact.get(key),after=[...before];
   if(sourceIndex!==undefined)matched++;
   const cells=[];
   for(const mapping of mappings){
    const value=sourceIndex===undefined?(missing==='blank'?null:before[mapping.chart]):source.rows[sourceIndex][mapping.input];
    if(before[mapping.chart]!==value){cells.push({metric:mapping.name,before:before[mapping.chart],after:value});after[mapping.chart]=value;changedCells++;}
   }
   rows.push(after);
   if(cells.length)changedRowIndexes.add(i);
   if(cells.length||sourceIndex===undefined)diff.push({key,status:sourceIndex===undefined?(missing==='blank'?'missing-blank':'missing-retained'):'updated',cells,before:[...before],after:[...after]});
  }
  for(const key of novel){
   const input=source.rows[incoming.exact.get(key)];
   if(added==='ignore'){diff.push({key,status:'new-ignored',before:null,after:null,cells:[]});continue}
   const row=project.headers.map((_,i)=>i===ck?key:null);
   const cells=mappings.map(m=>{row[m.chart]=input[m.input];return {metric:m.name,before:null,after:row[m.chart]}});
   rows.push(row);diff.push({key,status:'appended',before:null,after:[...row],cells});
  }
  const changed=changedCells>0||rows.length!==project.rows.length;
  let changes={},warnings=[];
  // Keeping chart row order and metric positions stable means every existing
  // point, marker, conditional rule, legend, animation and panel binding stays attached.
  if(changed){
   const slots=project.rows.map((_,i)=>project.categoryColorSlots?.[i]??i);
   const used=new Set(slots);let next=0;
   while(slots.length<rows.length){while(used.has(next))next++;slots.push(next);used.add(next++)}
   changes={rows,categoryColorSlots:slots,pointColors:clone(project.pointColors||{}),markers:clone(project.markers||[]),motionElements:clone(project.motionElements||{}),motionElementOrder:clone(project.motionElementOrder||[]),detachedLegends:clone(project.detachedLegends||{}),queryAudit:null};
   // Survey bases are observations, not appearance. An earlier denominator
   // cannot be assigned to revised values; keep it only for untouched rows.
   changes.dataBases=project.dataBases?.length?rows.map((_,i)=>i<project.rows.length&&!changedRowIndexes.has(i)?project.dataBases[i]??null:null):[];
   if(project.dataBases?.length&&changedRowIndexes.size)warnings.push('Changed rows have blank contributing bases until verified.');
   if(project.queryAudit)warnings.push('Prior query counts cleared; refresh does not rerun the original aggregation.');
   // Without complete row-level citations across every displayed cell, do not
   // assert source coverage. Existing links are retained as historical references.
   changes.sourceLinks=clone(project.sourceLinks||[]);
   changes.sourceRows=[];
   changes.sourceRetrievedAt=project.sourceRetrievedAt||'';
   changes.webDataEdited=!!(project.webDataEdited||changes.sourceLinks.length);
   changes.sourceNote=project.sourceNote||'';
   if(changes.sourceLinks.length){
    changes.sourceNote='Refreshed values; earlier sources are references.'+(project.sourceNote?' Previous note: '+project.sourceNote:'');
    warnings.push('Earlier published sources are references only; refreshed row evidence has not been authenticated.');
   }else if(changes.sourceNote){changes.sourceNote='Refreshed values; prior source note: '+changes.sourceNote;}
   if(mappings.length<project.headers.length-1)warnings.push('Only selected metrics were refreshed; unmapped cells are unchanged or blank on new rows.');
  }
  const plan=freeze({changed,chartKey:options.chartKey,sourceKey:options.sourceKey,metrics:clone(mappings),summary:{matched,changedCells,absent:absent.length,appended:added==='append'?novel.length:0,ignored:added==='ignore'?novel.length:0},diff:clone(diff),warnings:clone(warnings),changes:clone(changes)});
  issued.set(plan,JSON.stringify(project));
  return plan;
 }
 // Return a fresh patch for a single existing undoable update. Previews are
 // in-memory capabilities; stale, forged, or edited plans cannot be applied.
 function apply(project,plan){
  if(!issued.has(plan)||issued.get(plan)!==JSON.stringify(project))fail('Refresh preview is invalid or the chart changed. Preview again.');
  return clone(plan.changes);
 }
 // Limit panel refresh to already-independent categorical charts. A shared
 // worksheet is not implicitly detached and specialized chart schemas are
 // not guessed. Keep existing row order so every authored mark stays mapped.
 const panelTypes=new Set(['line','step','area','combo','bar','horizontal','stacked','lollipop','pie','donut','radar','radarFilled','treemap','funnel','normalized']);
 function canRefreshPanel(block){return block?.kind==='chart'&&!!block.localTable&&panelTypes.has(block.chartType)&&!block.chartOptions?.divergingProfile;}
 function previewPanel(host,id,source,options){
  const block=host.infographic?.blocks.find(item=>item.id===id);
  if(!canRefreshPanel(block))fail('Choose an independent category chart panel.');
  if(block.locked)fail('Unlock the panel before refreshing.');
  const table=block.localTable;
  const plan=preview(table,source,options);
  let patch={};
  if(plan.changed){
   const layout=typeof chartPanelData==='function'?{chartPanelData,chartCategoryOrder}:require('./category-layout.js');
   const scope={...host,...table,categoryOrder:[]};
   const selected=block.chartSeries?.filter(i=>i>0&&i<table.headers.length);
   const columns=selected?.length?selected:block.series?[Math.min(table.headers.length-1,Math.max(1,block.series))]:[];
   const current=layout.chartPanelData(scope,block,columns);
   // Capture already-rendered series / point style rather than allow new
   // local categories to accidentally inherit host worksheet indices.
   const opts=clone(block.chartOptions||{});
   const slots=table.rows.map((_,i)=>current.categoryColorSlots?.[i]??i);
   const used=new Set(slots);let next=0;
   while(slots.length<plan.changes.rows.length){while(used.has(next))next++;slots.push(next);used.add(next++)}
   Object.assign(opts,{color:current.color,seriesColors:clone(current.seriesColors),pointColors:clone(current.pointColors),categoryColorSlots:slots});
   if(opts.dataBases?.length){
    const changed=new Set(plan.diff.filter(item=>item.cells.length).map(item=>item.key));
    const order=layout.chartCategoryOrder({rows:table.rows,categoryOrder:opts.categoryOrder});
    opts.dataBases=plan.changes.rows.map((_,i)=>i<order.length&&!changed.has(table.rows[order[i]][0])?opts.dataBases[i]??null:null);
   }
   const evidence=Object.fromEntries(['sourceLinks','sourceRows','sourceRetrievedAt','sourceNote','webDataEdited'].filter(key=>own(table,key)).map(key=>[key,clone(plan.changes[key])]));
   patch={localTable:{...clone(table),...evidence,rows:clone(plan.changes.rows)},chartOptions:opts};
  }
  const panelPlan=freeze({...plan,blockId:id,panelChanges:patch,warnings:[...plan.warnings,...(plan.changed&&block.chartOptions?.dataBases?.length?['Changed or newly appended panel rows have blank unverified contributing bases.']:[]),'Only this independent panel is refreshed; the slide’s shared table and other panels stay unchanged.']});
  panelIssued.set(panelPlan,JSON.stringify(host));
  return panelPlan;
 }
 function applyPanel(host,plan){
  if(!panelIssued.has(plan)||panelIssued.get(plan)!==JSON.stringify(host))fail('Panel refresh preview is invalid or the slide changed. Preview again.');
  return clone(plan.panelChanges);
 }
 // Deliberate detachment is fail-closed: only an unchanged fully-rendered
 // slide may be converted. The renderer callback is the existing Studio SVG
 // engine, not an approximation of the panel's visible geometry.
 function canDetachPanel(host,block){
  return block?.kind==='chart'&&!block.localTable&&!block.locked&&panelTypes.has(block.chartType)&&!block.chartOptions?.divergingProfile&&!block.animateChart&&host.motion!=='build';
 }
 function sourceEvidence(host,all){
  const valid=link=>{try{const parsed=new URL(link?.url);return ['https:','http:'].includes(parsed.protocol)&&!parsed.username&&!parsed.password&&typeof link.title==='string';}catch{return false}};
  const links=(host.sourceLinks||[]).filter(valid).map(({title,url})=>({title,url}));
  if(links.length!==(host.sourceLinks||[]).length||links.length>12||links.some(item=>item.title.length>2000||item.url.length>4000)||['source','sourceNote','sourceRetrievedAt','link'].some(key=>typeof host[key]==='string'&&host[key].length>2000))fail('Review the slide’s source references before detaching.');
  const urls=new Set(links.map(link=>link.url));
  const aligned=Array.isArray(host.sourceRows)&&host.sourceRows.length===host.rows.length&&host.sourceRows.every(row=>Array.isArray(row)&&row.every(url=>typeof url==='string'&&urls.has(url)));
  const exact=all&&!host.webDataEdited&&aligned;
  const result={source:host.source||'Copied chart data',sourceLinks:links,sourceRows:exact?clone(host.sourceRows):[],sourceRetrievedAt:host.sourceRetrievedAt||'',sourceNote:host.sourceNote||'',link:links.some(item=>item.url===host.link)?host.link:'',webDataEdited:!!(host.webDataEdited||links.length&&!exact)};
  const warning=!links.length?'No published citations on this shared chart; copied local values only.':!exact?'The original citations are retained as references; row-level evidence does not establish every selected metric.':'Source references and verified row evidence are retained.';
  return {result,warning};
 }
 function previewDetach(host,id,render){
  const block=host.infographic?.blocks.find(item=>item.id===id);
  if(!canDetachPanel(host,block))fail('Choose an unlocked shared category chart without an active build.');
  table(host,'Chart');if(!host.rows.length||host.rows.length>500)fail('Detach requires 1–500 chart rows.');
  const selected=block.chartSeries?.filter(i=>i>0&&i<host.headers.length);
  const columns=selected?.length?selected:block.series?[Math.min(host.headers.length-1,Math.max(1,block.series))]:[];
  const mapping=columns.length?columns:host.headers.slice(1).map((_,i)=>i+1);
  const layout=typeof chartPanelData==='function'?{chartPanelData,chartCategoryOrder}:require('./category-layout.js');
  const current=layout.chartPanelData(host,block,columns);
  const headers=[host.headers[0],...mapping.map(i=>host.headers[i])];
  if(new Set(headers).size!==headers.length)fail('Use unique visible column names before detaching.');
  const rows=host.rows.map(row=>[row[0],...mapping.map(i=>row[i])]);
  indexRows(rows,0,'Chart');
  rows.forEach((row,i)=>row.slice(1).forEach((value,j)=>validateMetric(value,'Chart row '+(i+1)+' / '+headers[j+1])));
  const all=mapping.length===host.headers.length-1;
  const {result:evidence,warning}=sourceEvidence(host,all);
  const opts={...clone(block.chartOptions||{}),color:current.color,seriesColors:clone(current.seriesColors),pointColors:clone(current.pointColors),categoryColorSlots:clone(current.categoryColorSlots)};
  const blockChanges={localTable:{headers,rows,...evidence},chartOptions:opts,chartSeries:columns.length?mapping.map((_,i)=>i+1):[],series:0};
  const next={...host,infographic:{...host.infographic,blocks:host.infographic.blocks.map(item=>item.id===id?{...item,...blockChanges}:item)}};
  if(typeof render!=='function')fail('A verified render comparison is required before detaching.');
  const comparable=markup=>markup.replaceAll(' data-info-local-table="true"','');
  if(comparable(render(host))!==comparable(render(next)))fail('Detaching would change this slide’s rendered appearance (for example, shared-series exclusions or bound styles). Keep the shared panel or simplify its bindings first.');
  const plan=freeze({blockId:id,blockChanges:clone(blockChanges),headers:clone(headers),rows:rows.length,warnings:[warning,'Only the selected chart gets an independent copy. No shared values, other panels or styles change.']});
  detachIssued.set(plan,JSON.stringify(host));return plan;
 }
 function applyDetach(host,plan){
  if(!detachIssued.has(plan)||detachIssued.get(plan)!==JSON.stringify(host))fail('Detach preview is invalid or the slide changed. Preview again.');
  return clone(plan.blockChanges);
 }
 return {preview,apply,canRefreshPanel,previewPanel,applyPanel,canDetachPanel,previewDetach,applyDetach};
})();
if(typeof module!=='undefined')module.exports=SourceRefresh;
