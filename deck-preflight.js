// Read-only project preflight. It checks recorded metadata and known export
// constraints, not the accuracy of the underlying data or rendered PPTX.
// Inputs are ChartformDeck.getSlides() wrappers; no network, DOM or mutation.
(() => {
 'use strict';
 const defaultNativeTypes=Object.freeze(['bar','horizontal','stacked','normalized','line','area','pie','donut','radar','radarFilled','combo','scatter','bubble']);
 const dataKinds=new Set(['chart','table','metric','flow','wordcloud','bubbles']);
 const genericSources=/^(?:custom data|user-provided data|uploaded datasets|edited chart data|project slide data|web-sourced data|uploaded datasets and web research)$/i;
 const samplePattern=/\b(?:illustrative|synthetic|demo data|sample (?:data(?:set)?|example))\b/i;
 // Recognition is deliberately conservative. Unknown units can be implicit;
 // an advisory never establishes an actual unit error or converts values.
 const unitPattern=/[%$€£¥₹]|\b(?:USD|EUR|GBP|INR|JPY|CAD|AUD|CNY|SGD|percent(?:age)?|percentage points?|basis points?|bps|crores?|lakhs?|millions?|billions?|thousands?|counts?|units?|respondents?|people|persons?|customers?|employees?|hours?|minutes?|seconds?|days?|weeks?|months?|years?|kg|tonnes?|kilomet(?:er|re)s?|miles?|litres?|liters?|kWh|MWh|GWh|watts?|index|NPS|score|points?|ratio|per capita)\b/i;
 const arr=value=>Array.isArray(value)?value:[];
 const str=value=>typeof value==='string'?value.trim():'';
 const finite=Number.isFinite;
 function urlOK(url) {
  if(typeof url!=='string')return false;
  try{const parsed=new URL(url);return ['https:','http:'].includes(parsed.protocol)&&!parsed.username&&!parsed.password}
  catch{return false}
 }
 function dateValue(value){
  const s=str(value);
  if(!/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(s))return null;
  const n=Date.parse(s);
  if(!finite(n))return null;
  // Date.parse can normalize a nonexistent day, e.g. February 30.
  const day=Date.parse(s.slice(0,10)+'T00:00:00Z');
  return finite(day)&&new Date(day).toISOString().slice(0,10)===s.slice(0,10)?n:null;
 }
 function dataRows(table){
  const count=arr(table?.headers).length;
  return arr(table?.rows).map((row,index)=>({row,index})).filter(({row})=>Array.isArray(row)&&row.slice(1,count).some(finite));
 }
 function columnsFor(table,block){
  const headers=arr(table?.headers);
  const selected=arr(block?.chartSeries).length?block.chartSeries:block?.series?[block.series]:headers.slice(1).map((_,i)=>i+1);
  return [...new Set(selected)].filter(i=>Number.isInteger(i)&&i>0&&i<headers.length);
 }
 function frameOfBlock(b){
  const {x,y,width,height}=b;
  if(![x,y,width,height].every(finite)||width<=0||height<=0)return null;
  const a=(finite(b.rotation)?b.rotation:0)*Math.PI/180;
  const w=width*Math.abs(Math.cos(a))+height*Math.abs(Math.sin(a));
  const h=height*Math.abs(Math.cos(a))+width*Math.abs(Math.sin(a));
  return {left:x+(width-w)/2,top:y+(height-h)/2,right:x+(width+w)/2,bottom:y+(height+h)/2};
 }
 function validBounds(b){
  return b&&[b.left,b.top,b.right,b.bottom].every(finite)&&b.right>=b.left&&b.bottom>=b.top;
 }
 function inspect(slides,options={}){
  if(!Array.isArray(slides))throw TypeError('Pass ChartformDeck.getSlides() results to inspect.');
  const target=options.target==='pdf'?'pdf':'pptx';
  const nativeTypes=new Set(Array.isArray(options.nativeChartTypes)?options.nativeChartTypes:defaultNativeTypes);
  const issues=[],checked={slides:slides.length,projects:0,charts:0,dataSources:0,blocks:0,overlays:0,unmeasuredBlocks:0,unmeasuredOverlays:0,unmeasuredCanvases:0};
  // Stable IDs within a given slide ordering and object identity. We never
  // embed chart labels, private data, URLs, filenames or note text in issues.
  function emit(code,severity,slideIndex,objectId,path,message,action,details){
   issues.push({id:JSON.stringify([slideIndex,objectId,code]),code,severity,slideIndex,
    slideNumber:slideIndex===null?null:slideIndex+1,objectId,path:[...path],
    hidden:slideIndex!==null&&slides[slideIndex]?.hidden===true,message,action,...(details?{details}:{})});
  }
  function sourceChecks(table,i,id,path,{independent=false}={}){
   const measured=dataRows(table);
   if(!measured.length)return;
   checked.dataSources++;
   // localTable currently stores only headers/rows, not provenance. The
   // project's source is not proof it applies to a separate panel table.
   const source=str(table.source),note=str(table.sourceNote),links=arr(table.sourceLinks);
   const valid=links.filter(link=>urlOK(link?.url)&&typeof link.title==='string'),validUrls=new Set(valid.map(link=>link.url));
   const recipeRefs=arr(table.queryAudit?.recipe?.tableSources);
   const recorded=!!note||!!valid.length||urlOK(table.link)||!!recipeRefs.length||(!!source&&!genericSources.test(source));
   if(independent&&!recorded){
    emit('local-table-source-unrecorded','warning',i,id,path,'Independent panel table has no recorded source metadata.',
     'Record its source separately before sharing this panel.');
   }else if(samplePattern.test(source)||samplePattern.test(note)){
    emit('illustrative-data','info',i,id,path,'Source metadata identifies illustrative or sample data.',
     'Confirm the data is intended for a sample, or replace it with approved figures.');
   }else if(!recorded){
    emit('source-unrecorded','warning',i,id,path,'Specific source attribution is not recorded.',
     'Add the original source or dataset reference. Presence of metadata is not verification.');
   }
   if(valid.length!==links.length){
    emit('invalid-source-link','warning',i,id,path,'Some source links are missing or invalid.',
     'Check the source links and include titles with valid HTTP(S) references.',{count:links.length-valid.length});
   }
   if(table.webDataEdited===true){
    emit('source-data-edited','warning',i,id,path,'Web-sourced data was edited after retrieval.',
     'Review edited figures against the original sources. References are not verification.');
   }
   if(valid.length){
    if(!note)emit('source-credit-unconfirmed','info',i,id,path,'Published source links exist but no automatic source-credit note is recorded.',
     'Check the exported source credit, or add an appropriate visible source note. An authored footer may already provide it.');
    const retrieved=dateValue(table.sourceRetrievedAt);
    if(retrieved===null)emit('retrieval-date-unrecorded','info',i,id,path,'A valid source retrieval date is not recorded.',
     'Confirm the retrieval date and relevant reporting period.');
    else {
     const asOf=dateValue(options.asOf),days=options.maxSourceAgeDays;
     if(asOf!==null&&finite(days)&&days>=0&&(asOf-retrieved)/86400000>days){
      emit('source-retrieval-age','info',i,id,path,'Source retrieval exceeds your selected age threshold.',
       'Check whether this reporting period requires a new retrieval; age alone does not prove stale figures.',{thresholdDays:days});
     }
    }
    // A derived/edited table may intentionally clear row references. The edit
    // warning above is sufficient; do not imply that unchanged source data
    // automatically inherit the old citations.
    if(table.webDataEdited!==true){
     const uncovered=measured.filter(({index})=>!arr(table.sourceRows?.[index]).some(url=>validUrls.has(url))).length;
     if(uncovered)emit('row-source-coverage-incomplete','info',i,id,path,'Not every numeric row has a recorded matching source link.',
      'Review row-level sourcing where available, including combined or derived data.',
      {uncoveredRows:uncovered,numericRows:measured.length});
    }
   }
  }
  function chartChecks(project,table,block,i,id,path){
   checked.charts++;
   const optionsModel=block?.chartOptions||{};
   const model={...project,...optionsModel};
   const type=block?block.chartType:project.type;
   const cols=columnsFor(table,block),rows=arr(table?.rows);
   const hasValues=rows.some(r=>Array.isArray(r)&&cols.some(c=>finite(r[c])));
   if(!hasValues){
    emit('chart-no-numeric-values','warning',i,id,path,'Chart has no finite values in its selected numeric series.',
     'Choose numeric series or enter data. Blank values are not treated as zero.');
   } else if(type!=='normalized'){
    const labels=[block?block.title:project.title,block?optionsModel.subtitle:project.subtitle,
     model.yTitle,model.secondaryTitle,...cols.map(c=>arr(table.headers)[c])];
    if(!labels.some(label=>unitPattern.test(str(label)))){
     emit('unit-context-unconfirmed','info',i,id,path,'No recognizable unit appears in available chart labels.',
      'Confirm whether the values are counts, currency, percentages or another measure; add a label if needed.');
    }
   }
   if(type==='combo'&&model.comboSecondaryAxis===true&&!str(model.secondaryTitle)){
    emit('secondary-axis-title-unrecorded','info',i,id,path,'The right axis has no explicit title.',
     'Label its measure and unit if the two axes use different scales.');
   }
   if(target!=='pptx')return;
   // These are known baseline exporter constraints. The caller may pass the
   // currently supported native chart type list after future exporter changes.
   const numericX=rows.every(row=>Array.isArray(row)&&str(String(row[0]??''))!==''&&finite(Number(row[0])));
   let reason=null;
   if(!nativeTypes.has(type))reason='This chart type is not listed as a native PowerPoint chart.';
   else if(!rows.length||arr(table.headers).length<2)reason='The chart lacks the rows or headers needed by the native PowerPoint exporter.';
   else if(block?.chartOptions?.divergingProfile)reason='A diverging panel is not supported as a baseline native PowerPoint chart.';
   else if((type==='scatter'&&cols.length<1)||(type==='bubble'&&(cols.length<2||!numericX)))reason='The selected columns or X values do not meet baseline native chart requirements.';
   if(reason)emit('pptx-native-chart-unavailable','warning',i,id,path,reason,
    'Expect a visual/vector fallback instead of a workbook-backed chart, or choose a supported chart and test the exported file.');
   else if(type==='scatter'&&!numericX)emit('pptx-scatter-x-indexed','warning',i,id,path,'Scatter X categories are nonnumeric.',
    'The baseline native PowerPoint exporter substitutes row positions. Use numeric X values if their exact meaning matters.');
  }
  function geometry(bounds,slide, i,id,path){
   if(!validBounds(bounds))return;
   if(!finite(slide.width)||!finite(slide.height)||slide.width<=0||slide.height<=0)return;
   if(bounds.left< -1||bounds.top< -1||bounds.right>slide.width+1||bounds.bottom>slide.height+1)
    emit('object-outside-canvas','warning',i,id,path,'Object bounds extend beyond the slide canvas.',
     'Inspect the object; intended bleed is acceptable, but verify exported content is visible.');
  }
  for(const [i,slide] of slides.entries()){
   const p=slide?.project;
   if(!p||typeof p!=='object'||Array.isArray(p)){
    if(target==='pptx')emit('pptx-project-unavailable','warning',i,'slide',[],
     'No editable project model is available for this slide.','Inspect the original; an artwork-only export is not a native editable data slide.');
    continue;
   }
   checked.projects++;
   if(!finite(slide.width)||!finite(slide.height)||slide.width<=0||slide.height<=0)checked.unmeasuredCanvases++;
   if(p.infographic){
    const blocks=arr(p.infographic.blocks);
    if(blocks.some(b=>dataKinds.has(b?.kind)&&!b.localTable))sourceChecks(p,i,'slide',[]);
    for(const [j,b] of blocks.entries()){
     if(!b||typeof b!=='object')continue;
     const id='block:'+(str(b.id)||j),path=['infographic','blocks',j],frame=frameOfBlock(b);
     if(frame){checked.blocks++;geometry(frame,slide,i,id,path)}else checked.unmeasuredBlocks++;
     if(dataKinds.has(b.kind)&&b.localTable)sourceChecks(b.localTable,i,id,path,{independent:true});
     if(b.kind==='chart')chartChecks(p,b.localTable||p,b,i,id,path);
     if(target==='pptx'&&b.kind==='image'&&!/^data:image\/(png|jpeg|webp);base64,/i.test(str(b.asset)||(b.body==='reference'?str(p.referenceImage):'')))
      emit('pptx-image-unavailable','warning',i,id,path,'Image block does not have an embedded supported image asset.',
       'Choose an image or verify the block is intentionally a placeholder before exporting.');
    }
   }else{
    sourceChecks(p,i,'slide',[]);
    chartChecks(p,p,null,i,'chart',[]);
   }
   for(const [j,o] of arr(p.overlays).entries()){
    if(!o||typeof o!=='object'||o.opacity===0)continue;
    const id='overlay:'+(str(o.id)||j),path=['overlays',j];
    // Existing Studio overlayPlacementBox can supply trustworthy measured
    // chart coordinates. A pure module cannot estimate text geometry safely.
    let bounds=null;
    if(typeof options.overlayBounds==='function'){
     try{bounds=options.overlayBounds(o,p,i)}catch{}
    }
    if(validBounds(bounds)){checked.overlays++;geometry(bounds,slide,i,id,path)}else checked.unmeasuredOverlays++;
   }
  }
  // The meeting plan belongs to the open review UI, not serialized deck
  // state. Omitted input means unknown, not 'no pending meeting notes'.
  let reviewStatus='unknown';
  if(Object.hasOwn(options,'reviewPlan')&&options.reviewPlan===null)reviewStatus='none-supplied';
  else if(options.reviewPlan&&Array.isArray(options.reviewPlan.records)&&Array.isArray(options.reviewPlan.unmapped)){
   reviewStatus='supplied';
   const unmapped=options.reviewPlan.unmapped.length;
   if(unmapped)emit('review-unmapped','warning',null,'review',[],
    'Meeting review has notes without mapped slides.','Resolve or dismiss the unmapped notes before finalizing.',{count:unmapped});
   for(const record of options.reviewPlan.records){
    if(!record||!Number.isInteger(record.index)||record.index<0||record.index>=slides.length)continue;
    if(arr(record.pending).length)emit('review-notes-pending','warning',record.index,'review',[],
     'Meeting notes remain unresolved on this slide.','Resolve or explicitly dismiss outstanding notes.',{count:record.pending.length});
    if(arr(record.changes).length)emit('review-edits-staged','info',record.index,'review',[],
     'Meeting review still contains staged edit proposals.','Apply the selected edits or discard the plan before finalizing.',{count:record.changes.length});
   }
  }
  if(options.hasDataDraft===true)emit('unapplied-data-draft','warning',null,'draft',[],
   'Spreadsheet edits are not applied to the current project.','Apply or discard the draft, then run preflight again.');
  const priorities={warning:0,info:1};
  issues.sort((a,b)=>priorities[a.severity]-priorities[b.severity]||(a.slideIndex??-1)-(b.slideIndex??-1)||a.id.localeCompare(b.id,'en'));
  return {target,issues,checked,reviewStatus,dataDraftStatus:typeof options.hasDataDraft==='boolean'?(options.hasDataDraft?'unapplied':'none-supplied'):'unknown',
   summary:{warning:issues.filter(x=>x.severity==='warning').length,info:issues.filter(x=>x.severity==='info').length},
   limitations:[
    'Recorded source information is checked for presence and link consistency; figures, source contents, period and unit accuracy are not verified.',
    'Geometry checks cover recorded block bounds and supplied overlay bounds, not text fitting, overlap, clipping or actual PowerPoint rendering.',
    'Native export checks are based on known chart requirements, not guarantees of complete fidelity; test the exported file.',
    ...(reviewStatus==='unknown'?['Open meeting-review state was not supplied. Pending notes cannot be determined.']:[]),
    ...(typeof options.hasDataDraft!=='boolean'?['Unapplied spreadsheet-draft state was not supplied.']:[])
   ]};
 }
 const api=Object.freeze({inspect,defaultNativeTypes});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 else globalThis.ChartformDeckPreflight=api;
})();
