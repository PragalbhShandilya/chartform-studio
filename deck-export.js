(() => {
 'use strict';

 const sources = document.currentScript.dataset;
 const pendingLibraries = new Map();
 const powerPointSize = {width: 40 / 3, height: 7.5};

 // Load a format library on demand so opening Studio does not download both exporters.
 function loadLibrary(source, getLibrary) {
  if (getLibrary()) return Promise.resolve(getLibrary());
  if (!pendingLibraries.has(source)) {
   const load = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = source;
    script.onload = () => {
     script.remove();
     const library = getLibrary();
     if (library) resolve(library);
     else reject(new Error('The export library did not initialize.'));
    };
    script.onerror = () => {
     script.remove();
     reject(new Error('Could not load the export library.'));
    };
    document.head.append(script);
   }).catch(error => {
    pendingLibraries.delete(source);
    throw error;
   });
   pendingLibraries.set(source, load);
  }
  return pendingLibraries.get(source);
 }

 // Fit the artwork inside the target page without stretching its proportions.
 // Preserve the aspect ratio by fitting the limiting dimension. The remaining space can be split between opposite margins.
 function fitSlide(slide, page) {
  const scale = Math.min(page.width / slide.width, page.height / slide.height);
  const w = slide.width * scale;
  const h = slide.height * scale;
  return {x: (page.width - w) / 2, y: (page.height - h) / 2, w, h};
 }

 // PowerPoint stores geometry in inches (converted to EMUs in XML) and
 // type in points. Use one uniform conversion for every item on the slide.
 const emu = inches => Math.round(inches * 914400);
 const dualAxisError=message=>Object.assign(new Error(message),{code:'DUAL_AXIS_EXPORT'});
 const clean = value => String(value ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
 function hex(value, fallback = 'FFFFFF') {
  const s = String(value || '').replace(/^#/, '');
  return /^[a-f0-9]{6}$/i.test(s) ? s : /^[a-f0-9]{3}$/i.test(s) ? [...s].map(c => c+c).join('') : fallback;
 }
 function ink(background) {
  const rgb = hex(background).match(/../g).map(c => parseInt(c,16));
  return rgb[0]*.299 + rgb[1]*.587 + rgb[2]*.114 > 148 ? '17191F' : 'F5F6FF';
 }
 const chartTypes = {bar:'bar',horizontal:'bar',stacked:'bar',normalized:'bar',line:'line',area:'area',
  pie:'pie',donut:'doughnut',radar:'radar',radarFilled:'radar',combo:'combo',scatter:'scatter',bubble:'bubble'};
 const shapeTypes = {rectangle:'rect',circle:'ellipse',oval:'ellipse',arrow:'line',star:'star5',square:'rect',
  diamond:'diamond',roundRect:'roundRect',ellipse:'ellipse',line:'line',triangle:'triangle',hexagon:'hexagon'};
 const noFill = {color:'FFFFFF',transparency:100};
 const noLine = {type:'none'};
 // Only explicit imported literal-percent formats are eligible here. Quoting
 // the percent sign keeps source values (0–100 in a CSAT chart) unscaled.
 const nativeLiteralPercentCode=(type,precision)=>['bar','horizontal','line'].includes(type)&&Number.isInteger(precision)&&precision>=0&&precision<=8?'0'+(precision?'.'+'0'.repeat(precision):'')+'"%"':null;
 const formatAttribute=value=>value.replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[ch]);

 // Shared by the native exporter and its preflight, so a drawing fallback
 // is never advertised as a native editable chart with a data workbook.
 function nativeChartPlan(source,b){
  const type=b?.chartType||source.type,kind=chartTypes[type],options=b?.chartOptions||{};
  const skip=reason=>({type,reason});
  if(!kind)return skip('No native PowerPoint chart for this visual');
  if(!source.rows?.length||!Array.isArray(source.headers)||source.headers.length<2)return skip('No eligible data series');
  if(options.divergingProfile||source.divergingProfile)return skip('Custom diverging layout is a drawing');
  const selected=b?.chartSeries?.length?b.chartSeries:b?.series?[b.series]:[],cols=selected.length?selected:source.headers.slice(1).map((_,i)=>i+1);
  const compact=!!b&&!b.localTable&&!options.fullFrame&&['bar','horizontal','pie','donut'].includes(type);
  let panel;try{panel=b&&typeof chartPanelData==='function'?chartPanelData(source,b,cols):{rows:source.rows.map(r=>[r[0],...cols.map(c=>r[c])]),headers:[source.headers[0],...cols.map(c=>source.headers[c])]}}catch(e){if(compact)return skip('Compact chart row projection could not be verified');throw e}
  const model={...source,...options,...panel,type};if(!Array.isArray(model.rows)||!model.rows.length||!Array.isArray(model.headers)||model.headers.length<2)return skip('No eligible panel data');
  // The compact renderer excludes categories owned solely by another shared
  // chart. Native caches and workbooks must use that exact current cohort,
  // not a larger set of null cells from an unrelated panel.
  let compactPositions=null;
  if(compact)try{
   const studio=typeof InfographicStudio!=='undefined'?InfographicStudio:null;
   if(!studio||typeof studio.panelColumns!=='function'||typeof studio.panelVisiblePositions!=='function'||typeof chartCategoryOrder!=='function'||typeof chartPanelData!=='function'||!Array.isArray(source.infographic?.blocks))return skip('Compact chart row scope could not be verified');
   const selectedCols=studio.panelColumns(source,b),effectiveCols=selectedCols.length?selectedCols:source.headers.slice(1).map((_,i)=>i+1),order=chartCategoryOrder({rows:source.rows,categoryOrder:options.categoryOrder});
   if(effectiveCols.length!==cols.length||new Set(cols).size!==cols.length||effectiveCols.some((v,i)=>v!==cols[i]||!Number.isInteger(v)||v<1||v>=source.headers.length)||!Array.isArray(order)||order.length!==source.rows.length||new Set(order).size!==order.length||order.length!==model.rows.length||model.headers.length!==cols.length+1||![source.headers[0],...cols.map(i=>source.headers[i])].every((v,i)=>v===model.headers[i])||Array.from(order).some((r,i)=>!Number.isInteger(r)||r<0||r>=source.rows.length||!Array.isArray(source.rows[r])||source.rows[r].length!==source.headers.length||!Array.isArray(model.rows[i])||model.rows[i].length!==cols.length+1||![source.rows[r][0],...cols.map(c=>source.rows[r][c])].every((v,j)=>Object.is(v,model.rows[i][j]))))return skip('Compact chart row identity could not be verified');
   const keep=studio.panelVisiblePositions(source,b,selectedCols,model.rows,order,source.infographic.blocks);
   if(!Array.isArray(keep)||!keep.length||Array.from(keep).some((v,i)=>!Number.isInteger(v)||v<0||v>=order.length||(i&&v<=keep[i-1])))return skip('Compact chart visible rows could not be verified');
   if(keep.length<order.length){
    const map=new Map(keep.map((old,i)=>[old,i])),slots=model.categoryColorSlots,pointColors=model.pointColors||{};
    if(!Array.isArray(slots)||slots.length!==order.length||!Array.from(slots).every(v=>Number.isSafeInteger(v)&&v>=0)||typeof pointColors!=='object'||Array.isArray(pointColors)||Object.keys(pointColors).some(k=>{if(!/^(-1|0|[1-9]\d*):(0|[1-9]\d*)$/.test(k))return true;const [r,c]=k.split(':').map(Number);return !Number.isSafeInteger(r)||!Number.isSafeInteger(c)||r>=order.length||c>=cols.length||typeof pointColors[k]!=='string'||!/^#[0-9a-f]{6}$/i.test(pointColors[k])}))return skip('Compact chart indexed appearance could not be verified');
    model.pointColors=Object.fromEntries(Object.entries(pointColors).flatMap(([k,v])=>{const [r,c]=k.split(':').map(Number),n=r===-1?-1:map.get(r);return n===undefined?[]:[[n+':'+c,v]]}));
    model.categoryColorSlots=keep.map(i=>slots[i]);
    model.rows=keep.map(i=>model.rows[i]);
    compactPositions=keep;
   }
  }catch{return skip('Compact chart visible rows or appearance could not be verified')}
  const labels=model.rows.map(row=>clean(row[0])),round=['pie','donut'].includes(type);
  let series=model.headers.slice(1).map((name,i)=>({name:clean(name),labels,values:model.rows.map(row=>Number.isFinite(row[i+1])?row[i+1]:null)}));
  if(round)series=series.slice(0,1);
  const notices=[];
  if(compactPositions)notices.push('Native chart uses '+compactPositions.length+' visible compact categories; '+(panel.rows.length-compactPositions.length)+' sibling-only categories excluded from this chart’s data workbook. Other panels remain separate.');
  if(round){const values=series[0]?.values||[];if(values.some(v=>v<0)||!values.some(v=>v>0))return skip('Pie or donut requires nonnegative values and a positive total');if(values.includes(null))notices.push('Shares are of recorded values; missing-category notice is not reproduced in the native chart')}
  // Native PowerPoint preserves the chart data but does not reproduce
  // Studio-only annotation artwork. Scope nested notes to the chart's
  // own options, just as its Studio renderer does, not the parent slide.
  if(type==='donut'&&model.donutCenterLabel!=='none')notices.push('Donut centre total is omitted in native PowerPoint; use PDF or SVG for the visible total.');
  const markers=b?options.markers:source.markers;
  let visibleMarkerPositions=null;
  if(compactPositions)visibleMarkerPositions=new Set(compactPositions);
  else if(b&&Array.isArray(markers)&&markers.length&&typeof InfographicStudio!=='undefined'&&typeof InfographicStudio.panelVisiblePositions==='function'&&typeof chartCategoryOrder==='function'){
   const order=chartCategoryOrder({rows:source.rows,categoryOrder:options.categoryOrder});
   visibleMarkerPositions=new Set(InfographicStudio.panelVisiblePositions(source,b,InfographicStudio.panelColumns(source,b),model.rows,order,source.infographic?.blocks||[]));
  }
  if(Array.isArray(markers)&&markers.some(m=>Number.isInteger(m?.index)&&m.index>=0&&m.index<(compactPositions?panel.rows.length:model.rows.length)&&(!b||visibleMarkerPositions?.has(m.index))&&String(m.note??'').trim()))notices.push('Timeline chart notes are omitted in native PowerPoint; use PDF or SVG for visible notes.');
  if(type==='normalized'){
   if(model.rows.some(row=>row.slice(1).some(v=>v<0)))return skip('Negative components require drawing fallback in 100% stacked charts');
   if(model.rows.some(row=>row.slice(1).includes(null)))notices.push('Partial composition indicator is not reproduced; source blanks remain in the workbook');
   if(model.rows.some(row=>!row.slice(1).some(v=>v>0)))notices.push('Categories without a positive total may render differently in PowerPoint');
  }
  // Native labels are independently configured; never substitute a raw
  // value for a percentage share just because the library defaults to it.
  const content=model.dataLabelContent||'value',wantsShare=['share','categoryShare'].includes(content),enabled=!!model.dataLabels;
  const supportsRich=['bar','horizontal','stacked','normalized','line','area','combo','pie','donut'].includes(type);
  let show=enabled;
  if(enabled&&type==='normalized'&&wantsShare){show=false;notices.push('100% stacked share labels are omitted in native PowerPoint (raw data and percent axis retained); use PDF for exact share labels')}
  if(enabled&&!supportsRich&&content!=='value'){show=false;notices.push('Requested native label content is unsupported; labels omitted. Use PDF for exact labels')}
  const percent=show&&wantsShare&&round;
  const decimals=Number.isInteger(model.decimals)&&model.decimals>=0&&model.decimals<=8?model.decimals:2;
  const literalAxisFormat=nativeLiteralPercentCode(type,model.literalPercentAxisDecimals);
  const literalLabelFormat=show&&content!=='category'&&!wantsShare?nativeLiteralPercentCode(type,model.literalPercentLabelDecimals):null;
  const labelPlan={showVal:show&&content!=='category'&&!percent,showCatName:show&&['category','categoryValue','categoryShare'].includes(content),showSerName:show&&content==='seriesValue',showPercent:percent,format:literalLabelFormat||(percent?'0':'#,##0')+(decimals?'.'+'#'.repeat(decimals):'')+(percent?'%':''),literalPercent:!!literalLabelFormat,hiddenPoints:round?(series[0]?.values||[]).flatMap((v,i)=>v>0?[]:[i]):[],verify:supportsRich&&show};
  if(kind==='scatter'||kind==='bubble'){
   const bubble=kind==='bubble';if(series.length<(bubble?2:1))return skip('Insufficient numeric plot series');
   const numeric=model.rows.every(row=>String(row[0]??'').trim()!==''&&Number.isFinite(Number(row[0])));
   if(bubble&&!numeric)return skip('Bubble chart requires numeric horizontal coordinates');
   if(!numeric)notices.push('Native scatter uses numeric category positions, not category text');
   const x={name:clean(model.headers[0]),values:model.rows.map((row,i)=>numeric?Number(row[0]):i+1)};
   series=bubble?[x,{...series[0],sizes:series[1].values}]:[x,...series];
  }
  return {type,kind,model,labels,series,round,options,labelPlan,literalAxisFormat,notice:notices.join(' · ')};
 }
 function exportReview(slides){
  const result={nativeCharts:0,nativeTables:0,drawingVisuals:0,metricCards:0,formulaCards:0,liveText:0,items:[]};
  const note=(slide,title,reason)=>result.items.push({slide,title:clean(title||'Untitled visual'),reason});
  function inspectChart(p,b,slide){const src=b?.localTable?{...p,...b.localTable,categoryOrder:[]}:p;let plan;try{plan=nativeChartPlan(src,b)}catch{plan={reason:'Chart data could not be verified for native export'}}if(plan.reason){result.drawingVisuals++;note(slide,b?.title||p.title,plan.reason+'; exported as drawing, not chart data')}else{result.nativeCharts++;if(plan.notice)note(slide,b?.title||p.title,plan.notice)}}
  for(const [i,slide] of slides.entries()){
   const p=slide.project,n=i+1;if(!p){result.drawingVisuals++;note(n,slide.name,'Image artwork only; no native chart workbook');continue}
   if(!p.infographic)inspectChart(p,null,n);
   for(const b of p.infographic?.blocks||[]){
    if(b.kind==='chart')inspectChart(p,b,n);
    else if(b.kind==='table')result.nativeTables++;
    else if(b.kind==='metric'){result.metricCards++;if(b.operation==='formula')result.formulaCards++;note(n,b.title,'Calculated value is a text snapshot, not Excel-linked')}
    else if(['flow','wordcloud','bubbles','timeline'].includes(b.kind)){result.drawingVisuals++;note(n,b.title,b.kind+' exported as drawing, not native chart data')}
    else if(b.kind==='text'&&/\{\{[^}]+\}\}/.test(b.body||'')){result.liveText++;note(n,b.title,'Live text becomes an editable text snapshot')}
   }
   for(const o of p.overlays||[])if(o.type==='text'&&/\{\{[^}]+\}\}/.test(o.text||'')){result.liveText++;note(n,'Live text overlay','Editable text snapshot; no live data binding')}
   if(p.readout?.enabled||Object.keys(p.readout?.boxes||{}).length){result.liveText++;note(n,'Live chart caption','Text snapshot; hover interaction not included')}
  }
  return result;
 }
 function nativePage(page, slide) {
  const p = slide.project, fit = fitSlide(slide,powerPointSize), scale = fit.w/slide.width;
  const items = [], pt = n => Math.max(1,Math.round(n*scale*72*100)/100);
  const box = (x,y,w,h) => ({x:fit.x+x*scale,y:fit.y+y*scale,w:Math.max(.001,w*scale),h:Math.max(.001,h*scale)});
  const doc = typeof DOMParser === 'function' ? new DOMParser().parseFromString(slide.svg,'image/svg+xml') : null;
  const rendered = new Map(Array.from(doc?.querySelectorAll('[data-info-id]')||[], el=>[el.getAttribute('data-info-id'),el]));
  const paper = hex(p.background, '111111'), fg = ink(paper);
  let groups = [], key = '', owner = {};
  // Never serialize the project. Only visible content and the data series
  // bound to each chart should enter the file, even for a shared sheet.
  function put(frame,name,write,extra={}) {
   const objectName = clean(name || key || 'Object').slice(0,96);
   write({...frame,objectName,rotate:((Number(owner.angle??owner.rotation)||0)%360+360)%360});
   items.push({frame,groups,key,...extra});
  }
  function text(value,frame,size,color,bold=false,opts={}) {
   const str = clean(value);
   if (!str.trim()) return;
   const font = owner.fontFamily || p.chartFont;
   const fontFace = ({serif:'Georgia',mono:'Courier New',condensed:'Arial Narrow',system:'Arial'})[font] || font || 'Arial';
   put(frame,str,o=>page.addText(str,{...o,fontFace,fontSize:pt(size),color:hex(color,fg),bold,
    align:owner.textAlign||'left',valign:'top',margin:0,paraSpaceAfter:0,paraSpaceBefore:0,fit:'shrink',
    italic:!!owner.italic,underline:owner.underline?{style:'sng'}:undefined,...opts}));
  }
  function shape(kind,frame,fill,stroke,width=0,style='solid',opts={}) {
   const line = width>0 ? {color:hex(stroke,fg),width:pt(width),dashType:({dashed:'dash',dotted:'sysDot'})[style]||'solid'} : noLine;
   put(frame,kind,o=>page.addShape(shapeTypes[kind]||kind,{...o,
    fill:fill && fill!=='transparent' && fill!=='none'?{color:hex(fill)}:noFill,line,...opts}));
  }
  function chart(source,b,frame) {
   const plan=nativeChartPlan(source,b);if(plan.reason)return false;
   const {type,kind,model,labels,series,round,options,labelPlan,literalAxisFormat}=plan;
   const palette = ['749BFF','76E7C0','FFAA65','CC9AFF','E96F92'];
   const single = round || (kind==='bar' && series.length===1);
   const colors = (single?labels:series).map((_,i)=>{
    const col = single?0:i;
    const c = single && typeof chartPointColor==='function'?chartPointColor(model,i,0):
     typeof chartSeriesColor==='function'?chartSeriesColor(model,col):model.seriesColors?.[col] || (col===0?model.color:null);
    return hex(c,palette[i%palette.length]);
   });
   const bg = !b || b.transparentBackground ? paper : hex(b.fill,paper);
   const color = ink(bg), axis = pt(Math.min(model.axisLabelSize||14,b?12:18));
   const grid = model.grid===false ? {style:'none'} : {color:color==='17191F'?'DDE0E6':'435069',size:.6};
   const title = clean(b?.title);
   const settings = {
    chartColors:colors,chartArea:{fill:{color:bg}},showTitle:!!title,title,titleColor:color,titleBold:true,
    titleFontSize:pt(Math.min(18,b?.fontSize||16)),titleFontFace:'Arial',
    showLegend:(b?typeof options.legend==='boolean'?options.legend:series.length>1||round:!!model.legend),legendPos:({top:'t',bottom:'b',left:'l',right:'r'})[model.legendPosition]||'b',legendFontSize:axis,legendColor:color,
    showCatName:labelPlan.showCatName,showLabel:labelPlan.showCatName,showValue:labelPlan.showVal,showSerName:labelPlan.showSerName,showPercent:labelPlan.showPercent,dataLabelColor:color,dataLabelFormatCode:labelPlan.format,
    dataLabelFormatBold:false,dataLabelFormatFontSize:axis,catAxisLabelColor:color,valAxisLabelColor:color,
    catAxisLabelFontSize:axis,valAxisLabelFontSize:axis,catAxisLineColor:color,valAxisLineShow:false,
    catAxisHidden:model.showXAxis===false,valAxisHidden:model.showYAxis===false,
    catAxisTitle:clean(model.xTitle),showCatAxisTitle:!!model.xTitle,catAxisTitleColor:color,
    valAxisTitle:clean(model.yTitle),showValAxisTitle:!!model.yTitle,valAxisTitleColor:color,
    catAxisOrientation:type==='horizontal'?'maxMin':'minMax',
    catAxisLineShow:false,valGridLine:grid,catAxisMajorTickMark:'none',valAxisMajorTickMark:'none',
    barDir:type==='horizontal'?'bar':'col',barGrouping:type==='normalized'?'percentStacked':type==='stacked'?'stacked':'clustered',
    gapSizePct:65,radarStyle:type==='radarFilled'?'filled':'marker',holeSize:Math.round((model.donutHoleRatio||.58)*100),
    lineDataSymbol:kind==='scatter'||model.points?'circle':'none',showLine:true,lineSize:2.5
   };
   if(literalAxisFormat)settings.valAxisLabelFormatCode=literalAxisFormat;
   if (Number.isFinite(model.valueMin)) settings.valAxisMinVal=model.valueMin;
   if (Number.isFinite(model.valueMax)) settings.valAxisMaxVal=model.valueMax;
   // 100%-stacked OOXML stores the proportion axis in [0,1], not [0,100].
   // Keep original input values in the embedded workbook and format the axis.
   if(type==='normalized')Object.assign(settings,{valAxisMinVal:0,valAxisMaxVal:1,valAxisMajorUnit:.2,valAxisLabelFormatCode:'0%'});
   // Use the actual rendered domain for supported native axes, scoped
   // to the corresponding chart panel. This also preserves explicit
   // user bounds represented as strings in the project model.
   const plot=b?rendered.get(b.id)?.querySelector('svg[data-domain]'):doc?.documentElement;
   function validDomain(parts){if(parts?.length!==2||parts.some(v=>v==null||String(v).trim()===''))return null;const values=parts.map(Number);return values.every(Number.isFinite)&&values[0]<values[1]?values:null}
   const domain=name=>{
    // Unit tests may run without a DOM; the outer SVG attribute is authored
    // by our renderer. Never read a sibling panel's domain as a fallback.
    const raw=plot?.getAttribute(name)||(!b?slide.svg.match(/^<svg\b[^>]*>/)?.[0]?.match(new RegExp('\\s'+name+'="([^"]+)"'))?.[1]:null);
    return raw?validDomain(raw.split(',')):null;
   };
   // Bubble charts need native automatic padding to show complete circles
   // at endpoint values; a hard Studio domain clips them in PowerPoint.
   if(['bar','horizontal','stacked','line','area','scatter'].includes(type)){
    const y=domain('data-domain');
    if(y)[settings.valAxisMinVal,settings.valAxisMaxVal]=y;
    if(kind==='scatter'){
     const x=domain('data-x-domain');
     if(x)[settings.catAxisMinVal,settings.catAxisMaxVal]=x;
    }
   }
   // A dual-axis combo must keep its raw column and line values on their
   // actual independent scales. A shared value axis compresses the first
   // series and materially changes the meaning of a financial chart.
   let comboGroups=null,comboAxes=null;
   if(kind==='combo'&&series.length>1){
    const dual=model.comboSecondaryAxis===true;
    comboGroups=[{type:'bar',data:series.slice(0,1),options:{chartColors:colors.slice(0,1)}},
     {type:'line',data:series.slice(1),options:{chartColors:colors.slice(1),...(dual?{secondaryValAxis:true,secondaryCatAxis:true}:{})}}];
    if(dual){
     const numeric=group=>group.flatMap(s=>s.values).filter(Number.isFinite);
     const axisOptions=(values,renderedDomain,explicit,secondary=false)=>{
      const scale=typeof chartValueScale==='function'?chartValueScale(values,explicit,false,secondary?[1,2,2.5,4,5,10]:[1,2,2.5,5,10]):null;
      const range=renderedDomain||explicit||validDomain(scale?.domain);
      if(!range)throw dualAxisError('The independent combo axis could not be resolved. Export PDF or SVG to preserve the chart appearance.');
      const sameScale=scale&&validDomain(scale.domain)&&range.every((v,i)=>Math.abs(v-scale.domain[i])<=Math.max(Math.abs(v),1)*1e-10);
      const ticks=sameScale?scale.ticks:explicit?5:null,unit=ticks?(range[1]-range[0])/ticks:null;
      const scalePrecision=Number.isFinite(unit)&&unit>0?Math.max(0,Math.ceil(-Math.log10(unit))):0;
      const decimals=Math.min(8,Math.max(Number.isInteger(model.decimals)?model.decimals:2,scalePrecision));
      const extreme=range.some(value=>value!==0&&(Math.abs(value)>=1e15||Math.abs(value)<.001))||Number.isFinite(unit)&&unit>0&&unit<.001;
      const format=extreme?'0.########E+00':'#,##0'+(decimals?'.'+'#'.repeat(decimals):'');
      return {valAxisMinVal:range[0],valAxisMaxVal:range[1],valAxisLabelFormatCode:format,...(Number.isFinite(unit)&&unit>0?{valAxisMajorUnit:unit}:{})};
     };
     const primary=axisOptions(numeric(series.slice(0,1)),domain('data-domain'),validDomain([model.valueMin,model.valueMax]));
     const secondary=axisOptions(numeric(series.slice(1)),domain('data-secondary-domain'),validDomain([model.secondaryMin,model.secondaryMax]),true);
     const rightTitle=clean(String(model.secondaryTitle??'').trim()||(series.length===2?series[1].name:''));
     comboAxes={valAxes:[{...primary,showValAxisTitle:!!model.yTitle,valAxisTitle:clean(model.yTitle),valGridLine:model.gridHorizontal===false?{style:'none'}:grid},
      {...secondary,showValAxisTitle:!!rightTitle,valAxisTitle:rightTitle,valAxisTitleColor:color,valAxisHidden:model.showYAxis===false,valGridLine:{style:'none'},catAxisCrossesAt:'max'}],
      catAxes:[{catAxisHidden:model.showXAxis===false,showCatAxisTitle:!!model.xTitle,catAxisTitle:clean(model.xTitle)},
       {catAxisHidden:true,showCatAxisTitle:false,catGridLine:{style:'none'},valAxisCrossesAt:'max'}]};
    }else{
     const range=domain('data-domain')||validDomain([model.valueMin,model.valueMax]);
     if(range)[settings.valAxisMinVal,settings.valAxisMaxVal]=range;
    }
   }
   put(frame,title||source.title||type,o=>{
    if(comboGroups)page.addChart(comboGroups,{...settings,...comboAxes,...o});
    else page.addChart(kind==='combo'?'bar':kind,series,{...settings,...o});
   },{chart:true,dualAxis:!!comboAxes,labelPlan,literalAxisFormat,...(['bar','horizontal','line','combo','stacked','normalized'].includes(type)?{categoryHeader:clean(model.headers[0])}:{})});
   return true;
  }

  function table(source,b,frame,node) {
   const exact=b.tableNumberFormat==='exact-decimal'?globalThis.ChartformFollowUpExactTableFormat.describe(source,b):null;const rows=exact?[exact.headers,...exact.rows]:[source.headers,...source.rows],title=clean(b.title).trim();
   // The title is visible artwork in Studio, not merely the table's object
   // name. Reserve the renderer's heading band and keep the title editable.
   const headingHeight=title?Math.min(34,b.height*.2):0;
   const tableHeight=b.height-headingHeight;
   if(headingHeight){
    const labels=Array.from(node?.children||[]).filter(el=>el.localName==='text');
    const label=exact?exact.title:labels.length?labels.map(el=>el.textContent).join('\n'):title;
    const size=Number(labels[0]?.getAttribute('font-size'))||Math.min(18,headingHeight*.65);
    text(label,box(b.x,b.y,b.width,headingHeight),size,b.color,true,{
     margin:[pt(8),pt(8),0,0],valign:'mid',align:'left',wrap:false,italic:false,underline:undefined,
     fill:b.transparentBackground?noFill:{color:hex(b.fill,paper)}});
    frame=box(b.x,b.y+headingHeight,b.width,tableHeight);
   }
   const values = rows.map((row,i)=>row.map((v,j)=>{
    const total=b.tableLastRowTotal&&i>0&&i===rows.length-1;
    const tint=i===0?b.tableHeaderFill:total?b.tableTotalFill:
     i%2===Number(!!b.tableAltFirst)&&b.tableAltFill?b.tableAltFill:null;
    const fill=tint||(b.transparentBackground?paper:b.fill);
    // Same contrast rule as the Studio SVG; an explicit coloured cell uses
    // its own ink, while unfilled rows retain the author's text colour.
    const color=hex(InfographicStudio.tableInk(tint?'#'+hex(tint,paper):null,b.color),fg);
    return {text:clean(v),options:{fill:{color:hex(fill,paper)},color,bold:!i||total,align:b.tableCentered?'center':j?'right':'left'}};
   }));
   put(frame,b.title||'Table',o=>page.addTable(values,{...o,autoPage:false,rowH:o.h/rows.length,...(exact?{colW:[o.w/2,o.w/2]}:{}),
    fontFace:'Arial',fontSize:pt(Math.min(b.fontSize||14,tableHeight/rows.length*.52)),color:hex(b.color,fg),
    border:{pt:.6,color:hex(b.tableGridColor,'667080')},margin:[0,.1,0,.1],valign:'middle'}));
  }
  // For special visuals PowerPoint cannot plot, keep the visible labels
  // and geometry selectable. Draw paths as editable point lists, including
  // nested SVG viewport offsets, without mounting user SVG in the page.
  function vectors(root) {
   if (!root) return;
   function visit(node,parent,style) {
    const attr = n=>node.getAttribute(n), num = n=>parseFloat(attr(n))||0;
    const tag=node.localName;
    if (['style','defs','clipPath','title','desc','mask','script'].includes(tag) ||
        attr('visibility')==='hidden'||attr('display')==='none'||attr('opacity')==='0') return;
    let m=parent;
    const local=node.transform?.baseVal?.consolidate()?.matrix;
    if (local) m=m.multiply(local);
    if (tag==='svg') {
     const v=node.viewBox?.baseVal;
     m=m.translate(num('x'),num('y'));
     if (v?.width && num('width')) m=m.scale(num('width')/v.width,num('height')/v.height).translate(-v.x,-v.y);
    }
    const s={...style};
    for(const a of ['fill','stroke','stroke-width','font-size','font-weight','text-anchor']) if(attr(a))s[a]=attr(a);
    const point=(x,y)=>m.transformPoint({x,y});
    const sx=Math.hypot(m.a,m.b),sy=Math.hypot(m.c,m.d);
    const mid=point(num('x'),num('y'));
    const fill=s.fill?.startsWith('url')?owner.fill:s.fill;
    const stroke=s.stroke&&s.stroke!=='none'?s.stroke:null;
    const width=stroke?sx*parseFloat(s['stroke-width']||1):0;
    if(tag==='text') {
     const size=sy*parseFloat(s['font-size']||13);
     const anchor=s['text-anchor'],w=Math.max(size*2,node.textContent.length*size*.67);
     text(node.textContent,box(mid.x-(anchor==='middle'?w/2:anchor==='end'?w:0),mid.y-size,w,size*1.35),size,fill,
      Number(s['font-weight'])>=600,{align:anchor==='middle'?'center':anchor==='end'?'right':'left',wrap:false,rotate:(Math.atan2(m.b,m.a)*180/Math.PI+360)%360});
    } else if(tag==='rect' || tag==='circle'||tag==='ellipse') {
     if(!stroke && ['none','transparent'].includes(fill))return;
     const rect=tag==='rect',c=rect?mid:point(num('cx'),num('cy'));
     const w=sx*(rect?num('width'):2*(num('r')||num('rx'))),h=sy*(rect?num('height'):2*(num('r')||num('ry')));
     shape(rect?num('rx')?'roundRect':'rect':'ellipse',box(c.x-(rect?0:w/2),c.y-(rect?0:h/2),w,h),fill,stroke,width);
    } else if(['path','line','polygon','polyline'].includes(tag) && node.getTotalLength) {
     const length=node.getTotalLength();
     if(!length || !Number.isFinite(length))return;
     const count=tag==='line'?1:Math.min(200,Math.max(6,Math.ceil(length/3)));
     const pts=Array.from({length:count+1},(_,i)=>m.transformPoint(node.getPointAtLength(i*length/count)));
     const xs=pts.map(v=>v.x),ys=pts.map(v=>v.y),x=Math.min(...xs),y=Math.min(...ys);
     const w=Math.max(.01,Math.max(...xs)-x),h=Math.max(.01,Math.max(...ys)-y);
     shape('rect',box(x,y,w,h),tag==='line'?'none':fill,stroke,width);
     items.at(-1).path=pts.map(v=>[Math.round(100000*(v.x-x)/w),Math.round(100000*(v.y-y)/h)]);
    } else for(const child of node.children)visit(child,m,s);
   }
   visit(root,new DOMMatrix(),{fill:fg});
  }
  function block(b) {
   const node=rendered.get(b.id);
   const src=b.localTable?{...p,...b.localTable,categoryOrder:[]}:p;
   const {x,y,width:w,height:h}=b, frame=box(x,y,w,h);
   const fill=b.frameFill??(b.transparentBackground?'transparent':b.fill);
   if (b.kind==='chart' && chart(src,b,frame)) return;
   if (b.kind==='table') return table(src,b,frame,node);
   if (b.kind==='image') {
    const data=b.asset || (b.body==='reference'?src.referenceImage:null);
    if (/^data:image\/(png|jpeg|webp);base64,/i.test(data)) put(frame,b.title||'Image',o=>page.addImage({...o,data}));
    return;
   }
   if (b.kind==='shape' && shapeTypes[b.shapeType]) {
    const line=b.shapeType==='line';
    // Match Studio's default 20px rectangle corner radius, explicit zero,
    // and preserve true ellipses regardless of a stale corner setting.
    const radius=b.shapeType==='rectangle'?Math.max(0,Math.min(w/2,h/2,b.cornerRadius??20)):0;
    return shape(line?'line':radius?'roundRect':b.shapeType,frame,line?'none':fill,b.borderColor||b.stroke||b.color,
     b.borderWidth??b.strokeWidth??(line?2:0),b.borderStyle||b.lineDash,{flipV:b.lineDirection==='up',...(radius?{rectRadius:radius*scale}:{})});
   }
   if (b.kind==='text') {
    const content = node ? Array.from(node.querySelectorAll('text')).map(t=>t.textContent).join('\n'):b.body;
    return text(content,frame,b.fontSize||16,b.color,b.fontWeight>=600,{
     margin:[0,8*scale,0,8*scale],fill:fill&&fill!=='transparent'?{color:hex(fill)}:noFill,
     line:b.borderWidth?{width:pt(b.borderWidth),color:hex(b.borderColor,fg)}:noLine});
   }
   if (b.kind==='metric' && node) {
    if (fill!=='transparent'||b.borderWidth) shape('roundRect',frame,fill,b.borderColor,b.borderWidth);
    for(const line of node.querySelectorAll('text')){
     const size=Number(line.getAttribute('font-size'))||b.fontSize;
     const left=Number(line.getAttribute('x')),top=Number(line.getAttribute('y'))-size;
     text(line.textContent,box(left,top,x+w-left-5,size*1.25),size,line.getAttribute('fill'),Number(line.getAttribute('font-weight'))>=600,{wrap:false});
    }
    return;
   }
   vectors(node);
  }
  function overlay(o,i) {
   const node=doc?.querySelector('[data-part-overlay="'+i+'"]');
   const x=o.x*slide.width/100,y=o.y*slide.height/100,dx=o.width*slide.width/100,dy=o.height*slide.height/100;
   const w=Math.abs(dx),h=Math.abs(dy);
   const line=o.borderColor||o.color, width=o.borderWidth??o.strokeWidth??3;
   if(o.type==='text') {
    const label=node?.querySelector('text'),size=Number(label?.getAttribute('font-size'))||o.fontSize||16;
    const top=label?Number(label.getAttribute('y'))-size:y-size;
    const content=node?Array.from(node.querySelectorAll('text')).map(t=>t.textContent).join('\n'):o.text;
    return text(content,box(x,top,w||slide.width-x,Math.max(h,size*1.3)),size,o.color,(o.fontWeight||650)>=600,{
     fill:o.frameFill&&o.frameFill!=='transparent'?{color:hex(o.frameFill)}:noFill,
     line:o.borderWidth?{color:hex(line),width:pt(width)}:noLine});
   }
   if(['line','arrow','doubleArrow','elbow','elbowArrow','curve','curveArrow'].includes(o.type)){
    return shape(o.type.startsWith('elbow')?'bentConnector3':o.type.startsWith('curve')?'curvedConnector3':'line',
     box(Math.min(x,x+dx),Math.min(y,y+dy),w,h),'none',line,width,o.lineStyle,
     {flipH:dx<0,flipV:dy<0,lineHead:o.type==='doubleArrow'?'triangle':undefined,lineTail:/arrow/i.test(o.type)?'triangle':undefined});
   }
   if (!shapeTypes[o.type] && node) return vectors(node);
   shape(shapeTypes[o.type]||'rect',box(x-w/2,y-h/2,w,h),o.frameFill??(o.outline?'none':o.color),line,
    o.borderWidth??(o.outline?width:0),o.borderStyle||o.lineStyle);
  }
  // Preserve the visual stacking order. Intrinsic multi-part objects such
  // as metrics get their own group inside any user-authored parent groups.
  const queue=[];
  const add=(element,id,layer,draw)=>queue.push({element,id,layer,draw});
  (p.overlays||[]).forEach((o,i)=>add(o,'overlay:'+o.id,o.layer??1000+i,()=>overlay(o,i)));
  // Read the rendered credit so truncation and authored footer suppression
  // match Studio, without copying hidden source metadata into the deck.
  const credit=doc?.querySelectorAll('[data-source-credit]')[0];
  if(credit?.textContent.trim()){
   const label=credit.localName==='g'?credit.querySelector('text'):credit;
   const x=Number(label.getAttribute('x')),y=Number(label.getAttribute('y'));
   const size=Number(label.getAttribute('font-size'));
   add({},'source-credit',998,()=>text(credit.textContent,box(x,y-size,slide.width-x-20,size*1.35),
    size,label.getAttribute('fill'),false,{wrap:false}));
  }
  if (p.infographic) {
   p.infographic.blocks.forEach((b,i)=>add(b,'block:'+b.id,b.layer??i,()=>block(b)));
  } else {
   const f=p.chartFrame||{},top=(p.title?52:0)+(p.subtitle?26:0);
   add({},'plot',0,()=>{
    const footerHeight=credit?.textContent.trim()?12:0;
    const sx=f.scale||1,sy=f.scaleY||sx;
    const frame=box((f.x||0)+16*sx,(f.y||0)+(top+8)*sy,(slide.width-32)*sx,(slide.height-top-20-footerHeight)*sy);
    if(!chart(p,null,frame)) vectors(doc?.querySelector('[data-plot-frame]')||doc?.documentElement);
   });
   for(const field of ['title','subtitle']) if(p[field]){
    const style=p.textStyles?.[field]||{},size=style.fontSize||(field==='title'?27:15);
    const label=Array.from(doc?.querySelectorAll('text')||[]).find(el=>el.textContent===p[field]);
    const pos=p.elementPositions?.[field]||{};
    const align=label?.getAttribute('text-anchor');
    const x=Number(label?.getAttribute('x')??pos.x??32),y=Number(label?.getAttribute('y')??pos.y??(field==='title'?39:65));
    const left=align==='middle'?0:align==='end'?0:x;
    add(style,'heading:'+field,2,()=>text(p[field],box(left,y-size,align==='middle'?2*x:align==='end'?x:slide.width-left,size*1.4),size,style.color,field==='title',
     {align:align==='middle'?'center':align==='end'?'right':'left'}));
   }
  }
  for(const node of doc?.querySelectorAll('[data-readout-box]')||[]) {
   const name=node.getAttribute('data-readout-box'),style=p.readout?.boxes?.[name]||{};
   add(style,'readout:'+name,999,()=>vectors(node));
  }
  // Register the footer in the same object inventory as native charts,
  // so it's independently editable and never absorbed by a chart group.
  const f=slide.folio;
  if(f)add({},'page-number',10000,()=>put({x:.24,y:7.13,w:powerPointSize.width-.48,h:.22},'Page number',
    o=>page.addText(f.text,{...o,margin:0,align:f.position,fontSize:11,color:f.color.slice(1)})));
  for (const entry of queue.sort((a,b)=>a.layer-b.layer)){
   owner=entry.element;key=entry.id;
   groups=[owner.groupId,...(owner.subgroups||[])].filter(Boolean);
   const start=items.length;
   entry.draw();
   if(items.length>start+1) groups.push('component:'+key);
  }
  return {items,scale,project:p};
 }

 // PptxGenJS writes native charts with their own workbook relationships.
 // Wrap its existing objects in shape groups so those relationships stay
 // untouched. The group and child rectangles share a coordinate system.
 function assembleSlide(xml,meta) {
  const {items}=meta;
  if(!items.length)return xml;
  const fragments=xml.match(/<p:(sp|pic|graphicFrame|cxnSp)\b[^>]*>[\s\S]*?<\/p:\1>/g)||[];
  if(fragments.length!==items.length) throw Error('PowerPoint object count changed');
  const root={children:[]}, targets=new Map();
  let id=1;
  items.forEach((item,i)=>{
   item.id=++id;
   let part=fragments[i].replace(/(<p:cNvPr\b[^>]*?\bid=")\d+"/,'$1'+item.id+'"');
   if(item.path){
    const path=item.path.map(([x,y],j)=>{
     const op=j?'lnTo':'moveTo';
     return '<a:'+op+'><a:pt x="'+x+'" y="'+y+'"/></a:'+op+'>';
    }).join('');
    part=part.replace(/<a:prstGeom\b[\s\S]*?<\/a:prstGeom>/,'<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="l" t="t" r="r" b="b"/><a:pathLst><a:path w="100000" h="100000">'+path+'</a:path></a:pathLst></a:custGeom>');
   }
   item.xml=part;
   let parent=root;
   for (const group of item.groups){
    let found=parent.children.find(c=>c.group===group);
    if(!found){found={group,children:[]};parent.children.push(found)}
    parent=found;
   }
   parent.children.push(item);
   targets.set(item.key,item.id);
  });
  function serialize(node){
   if(node.xml)return node.xml;
   const contents=node.children.map(serialize).join('');
   const bounds=node.children.map(c=>c.frame);
   const x=Math.min(...bounds.map(b=>b.x)),y=Math.min(...bounds.map(b=>b.y));
   const w=Math.max(...bounds.map(b=>b.x+b.w))-x,h=Math.max(...bounds.map(b=>b.y+b.h))-y;
   node.frame={x,y,w,h};
   const off=' x="'+emu(x)+'" y="'+emu(y)+'"/>',ext=' cx="'+emu(w)+'" cy="'+emu(h)+'"/>';
   node.id=++id;
   if(node.group.startsWith('component:'))targets.set(node.group.slice(10),id);
   return '<p:grpSp><p:nvGrpSpPr><p:cNvPr id="'+id+'" name="Group '+id+'"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>'+
    '<p:grpSpPr><a:xfrm><a:off'+off+'<a:ext'+ext+'<a:chOff'+off+'<a:chExt'+ext+'</a:xfrm></p:grpSpPr>'+contents+'</p:grpSp>';
  }
  let tree=root.children.map(serialize).join('');
  const parentOf=new Map(),reveal=new Set();
  function register(node,top) {
   parentOf.set(node.id,top);
   node.children?.forEach(child=>register(child,top));
  }
  root.children.forEach(node=>register(node,node.id));
  const plan=meta.project.motion==='build' && typeof chartBuildPlan==='function'?chartBuildPlan(meta.project):null;
  for(const t of plan?.tracks||[]){
   if(!t.enabled)continue;
   const target=targets.get(t.key),parent=parentOf.get(target);
   if(!target || target===parent)continue;
   const item=items.find(v=>v.id===target);
   const overlaps=other=>other!==item && other.frame.x<item.frame.x+item.frame.w && other.frame.y<item.frame.y+item.frame.h &&
    other.frame.x+other.frame.w>item.frame.x && other.frame.y+other.frame.h>item.frame.y;
   if(item?.chart && t.effect==='fade' && !items.some(overlaps)){
    tree+=revealPlate(++id,item.frame,hex(meta.project.background,'111111'));
    targets.set(t.key,id);
    reveal.add(id);
   }else targets.set(t.key,parent);
  }
  return xml.slice(0,xml.indexOf(fragments[0]))+tree+xml.slice(xml.indexOf('</p:spTree>'))
   .replace('</p:sld>',()=>animationXml(meta,root,targets,plan,reveal)+'</p:sld>');
 }

 // PowerPoint drops effects aimed directly at a child of a shape group.
 // For an isolated chart on a solid slide, reveal the real grouped chart
 // by fading away a matching plate. Park it outside the slide in edit mode
 // so it never intercepts a click on the chart or hides the data there.
 function revealPlate(id,frame,color) {
  const x=emu(frame.x+powerPointSize.width), y=emu(frame.y);
  return '<p:sp><p:nvSpPr><p:cNvPr id="'+id+'" name="Chart reveal '+id+'"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>'+
   '<p:spPr><a:xfrm><a:off x="'+x+'" y="'+y+'"/><a:ext cx="'+emu(frame.w)+'" cy="'+emu(frame.h)+'"/></a:xfrm>'+
   '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="'+color+'"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>';
 }

 // Build one PowerPoint timing tree. A click starts a new parallel group.
 // Automatic cues share a clock, allowing overlapping cascade effects.
 function animationXml({project:p,scale},root,targets,plan,reveal) {
  if (!p.motion || p.motion==='none') return '';
  const defaultDuration=Math.round(Math.min(12,Math.max(.1,+p.motionDuration||1.5))*1000);
  const clicks=p.motionTrigger==='click';

  const tracks=plan?plan.tracks.filter(t=>t.enabled):root.children.map((c,i)=>({id:c.id,step:p.motion==='stagger'?i:0,effect:p.motion==='reveal'?'draw':'fade'}));
  const cues=new Map();
  let n=2,initial='';
  // Run the 1ms initialization in the existing automatic intro.
  // Leave shape geometry intact in edit mode and preserve click order.
  const prepositioned=new Set();
  function preposition(id,point) {
   if(prepositioned.has(id))return;
   prepositioned.add(id);
   initial+='<p:par><p:cTn id="'+(++n)+'" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>'+
    '<p:par><p:cTn id="'+(++n)+'" presetClass="path" presetID="0" presetSubtype="0" fill="hold" nodeType="withEffect">'+
    '<p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:animMotion origin="layout" path="M 0 0 L '+point+' E" pathEditMode="relative">'+
    '<p:cBhvr><p:cTn id="'+(++n)+'" dur="1" fill="hold"/><p:tgtEl><p:spTgt spid="'+id+'"/></p:tgtEl>'+
    '<p:attrNameLst><p:attrName>ppt_x</p:attrName><p:attrName>ppt_y</p:attrName></p:attrNameLst></p:cBhvr></p:animMotion>'+
    '</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>';
  }
  for(const id of reveal)preposition(id,'-1 0');
  for(const track of tracks){
   let id=track.id||targets.get(track.key),sub='';
   if(!id && track.key){
    const prefix=track.key.match(/^panel:([^:]+):/);
    id=targets.get(prefix?'block:'+prefix[1]:'plot');
    const [type,a,b]=track.key.slice(prefix?.[0].length||0).split(':');
    if(!['bar','line','slice'].includes(type)||!Number.isInteger(+a))continue;
    const series=type==='line'?+a:+b||0;
    sub='<p:graphicEl><a:chart bldStep="'+(type==='line'?'series':'ptInCategory')+'" seriesIdx="'+series+'"'+(type==='line'?'':' categoryIdx="'+(+a)+'"')+'/></p:graphicEl>';
   }
   if(!id) continue;
   const target='<p:tgtEl><p:spTgt spid="'+id+'">'+sub+'</p:spTgt></p:tgtEl>';
   const path=track.effect==='path'&&track.route?.length;
   const wipe=['rise','draw'].includes(track.effect);
   const duration=track.seconds?Math.round(track.seconds*1000):defaultDuration;
   const delay=track.seconds?Math.round((clicks?track.cueDelay:track.start)*1000):clicks?0:Math.round((track.start??track.step)*duration);
   const cue=clicks?track.step:0;
   if(!cues.has(cue))cues.set(cue,[]);
   const node=clicks&&!cues.get(cue).length?'clickEffect':delay?'afterEffect':'withEffect';
   const start='<p:stCondLst><p:cond delay="0"/></p:stCondLst>';
   const visibility='<p:set><p:cBhvr><p:cTn id="'+(++n)+'" dur="1" fill="hold">'+start+'</p:cTn>'+target+
    '<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>';
   const behavior='<p:cBhvr><p:cTn id="'+(++n)+'" dur="'+duration+'" fill="hold"/>'+target;
   let action;
   if(reveal.has(id)){
    action='<p:animEffect transition="out" filter="fade">'+behavior+'</p:cBhvr></p:animEffect>'+
     '<p:set><p:cBhvr><p:cTn id="'+(++n)+'" dur="1" fill="hold"><p:stCondLst><p:cond delay="'+duration+'"/></p:stCondLst></p:cTn>'+target+
     '<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="hidden"/></p:to></p:set>';
   }else if(path){
    const position=([,x,y])=>(x*scale/powerPointSize.width).toFixed(6)+' '+(y*scale/powerPointSize.height).toFixed(6);
    const first=position(track.route[0]);
    // PowerPoint otherwise waits at the authored end position until the
    // motion cue starts, creating a visible jump to the first waypoint.
    if(first.split(' ').some(value=>Number(value)!==0))preposition(id,first);
    const points=track.route.map((waypoint,i)=>(i?'L ':'M ')+position(waypoint)).join(' ');
    action='<p:animMotion origin="layout" path="'+points+' E" pathEditMode="relative">'+behavior+
     '<p:attrNameLst><p:attrName>ppt_x</p:attrName><p:attrName>ppt_y</p:attrName></p:attrNameLst></p:cBhvr></p:animMotion>';
   }else{
    const filter=wipe?(track.effect==='rise'?'wipe(up)':'wipe(right)'):'fade';
    action=visibility+'<p:animEffect transition="in" filter="'+filter+'">'+behavior+'</p:cBhvr></p:animEffect>';
   }
   const preset=reveal.has(id)?'presetClass="exit" presetID="10"':path?'presetClass="path" presetID="0"':wipe?'presetClass="entr" presetID="22"':'presetClass="entr" presetID="10"';
   cues.get(cue).push('<p:par><p:cTn id="'+(++n)+'" fill="hold"><p:stCondLst><p:cond delay="'+delay+'"/></p:stCondLst><p:childTnLst>'+
    '<p:par><p:cTn id="'+(++n)+'" '+preset+' presetSubtype="'+(wipe?track.effect==='rise'?1:8:0)+'" fill="hold" nodeType="'+node+'">'+
    start+'<p:childTnLst>'+action+'</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>');
  }
  if(!cues.size)return '';
  const intro=initial?'<p:par><p:cTn id="'+(++n)+'" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>'+initial+'</p:childTnLst></p:cTn></p:par>':'';
  const steps=intro+[...cues.values()].map(chunk=>'<p:par><p:cTn id="'+(++n)+'" fill="hold"><p:stCondLst><p:cond delay="'+
   (clicks?'indefinite':'0')+'"/></p:stCondLst><p:childTnLst>'+chunk.join('')+'</p:childTnLst></p:cTn></p:par>').join('');
  const navigate=(side,event)=>'<p:'+side+'CondLst><p:cond evt="'+event+'" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:'+side+'CondLst>';
  return '<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>'+
   '<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>'+steps+
   '</p:childTnLst></p:cTn>'+navigate('prev','onPrev')+navigate('next','onNext')+'</p:seq></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>';
 }

 // This is not a generic PPTX/XLSX repair. The pinned writer emits a
 // category workbook with an unattached, malformed table (trailing quote in
 // ref, stale Column1 header). Admit only its exact one-sheet values-only
 // package shape. Any unexpected dependency or attachment stops the export.
 function generatedCategoryWorkbookError(){return Object.assign(new Error('Could not verify the generated native PowerPoint workbook. No PowerPoint file was created; export PDF or SVG instead.'),{code:'NATIVE_WORKBOOK_EXPORT'})}
 // Validate the whole generated package relationship graph before an
 // embedding can be edited. The pinned generator uses these explicit OPC
 // records, not arbitrary XML extensions/aliases. No target is ever fetched.
 async function generatedOuterRelationshipGraph(archive){
  const fail=()=>{throw generatedCategoryWorkbookError()},all=Object.keys(archive.files),folded=new Set();
  for(const name of all){const lower=name.toLowerCase(),file=archive.files[name];if(folded.has(lower)||!name||name.startsWith('/')||/[\\\x00-\x1f]/.test(name)||name.replace(/\/$/,'').split('/').some(p=>!p||p==='.'||p==='..')||file.unsafeOriginalName&&file.unsafeOriginalName!==name||lower.endsWith('.rels')&&!name.endsWith('.rels'))fail();folded.add(lower)}
  const rNS='http://schemas.openxmlformats.org/officeDocument/2006/relationships/',pNS='http://schemas.openxmlformats.org/package/2006/relationships',mNS='http://schemas.microsoft.com/office/2007/relationships/';
  const types=new Set(['audio','chart','extended-properties','hyperlink','image','notesMaster','notesSlide','officeDocument','package','presProps','slide','slideLayout','slideMaster','tableStyles','theme','video','viewProps'].map(t=>rNS+t));
  for(const t of [pNS+'/metadata/core-properties',mNS+'media',mNS+'image'])types.add(t);
  const known=new Set(['Id','Type','Target','TargetMode']),records=[],raw=new Map();
  function targetText(value){
   if(!/^(?:[^&<>\x00-\x1f]|&(?:amp|lt|gt|quot|apos|#[0-9]+|#x[0-9a-fA-F]+);)*$/.test(value))fail();
   return value.replace(/&(amp|lt|gt|quot|apos|#[0-9]+|#x[0-9a-fA-F]+);/g,(_,entity)=>{
    const literal={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};if(Object.hasOwn(literal,entity))return literal[entity];
    const n=entity.startsWith('#x')?parseInt(entity.slice(2),16):Number(entity.slice(1));if(!Number.isSafeInteger(n)||n<32||n>0x10ffff||n>=0xd800&&n<=0xdfff||n===0xfffe||n===0xffff)fail();return String.fromCodePoint(n);
   });
  }
  function resolve(source,target){if(!target||/[%?#\\:\x00-\x20]/.test(target))fail();const stack=target.startsWith('/')?[]:source.split('/').slice(0,-1);for(const segment of target.replace(/^\//,'').split('/')){if(segment==='..'){if(!stack.length)fail();stack.pop()}else if(segment==='.'||!segment||!/^[A-Za-z0-9_.-]+$/.test(segment))fail();else stack.push(segment)}const part=stack.join('/');if(!archive.file(part))fail();return part}
  for(const name of all.filter(n=>n.endsWith('.rels')&&!archive.files[n].dir)){
   const matched=name.match(/^(.*\/)?_rels\/([^/]+)\.rels$/),source=name==='_rels/.rels'?'':matched?(matched[1]||'')+matched[2]:null;if(source===null||source&&!archive.file(source))fail();
   const xml=await archive.file(name).async('string'),root=xml.match(/^<\?xml version="1\.0" encoding="UTF-8" standalone="yes"\?>\s*<Relationships xmlns="http:\/\/schemas\.openxmlformats\.org\/package\/2006\/relationships">([\s\S]*)<\/Relationships>\s*$/);if(!root)fail();raw.set(name,xml);
   const ids=new Set(),body=root[1];let offset=0;
   while(offset<body.length){const space=body.slice(offset).match(/^\s*/)[0];offset+=space.length;if(offset===body.length)break;
    const entry=body.slice(offset).match(/^<Relationship(?=\s)([^<>]*?)\/>/);if(!entry)fail();offset+=entry[0].length;
    const attrs={},text=entry[1];let pos=0;
    while(pos<text.length){if(/^\s*$/.test(text.slice(pos)))break;const a=text.slice(pos).match(/^\s+([A-Za-z][A-Za-z0-9]*)="([^"<>]*)"/);if(!a||!known.has(a[1])||Object.hasOwn(attrs,a[1]))fail();attrs[a[1]]=a[2];pos+=a[0].length}
    if(!/^rId[0-9]+$/.test(attrs.Id||'')||ids.has(attrs.Id)||!types.has(attrs.Type)||!Object.hasOwn(attrs,'Target')||![undefined,'Internal','External'].includes(attrs.TargetMode))fail();ids.add(attrs.Id);
    const target=targetText(attrs.Target),external=attrs.TargetMode==='External';
    if(external){if(attrs.Type!==rNS+'hyperlink'||! /^(?:https?:\/\/|mailto:)[^\x00-\x20]+$/i.test(target))fail()}
    else if(attrs.Type===rNS+'hyperlink')fail();
    records.push({name,source,id:attrs.Id,type:attrs.Type,target:external?target:resolve(source,target),external});
   }
  }
  // The root is the one exact pinned-generator OPC entry point: no
  // missing or alternate root relationship may be treated as unowned.
  const root=records.filter(r=>r.name==='_rels/.rels'),expectedRoot=[
   ['rId1',rNS+'extended-properties','docProps/app.xml'],
   ['rId2',pNS+'/metadata/core-properties','docProps/core.xml'],
   ['rId3',rNS+'officeDocument','ppt/presentation.xml']
  ];
  if(!raw.has('_rels/.rels')||root.length!==expectedRoot.length||expectedRoot.some(([id,type,target])=>!root.some(r=>r.id===id&&r.type===type&&r.target===target&&!r.external&&!r.source)))fail();
  const presentation=await archive.file('ppt/presentation.xml').async('string'),lists=[...presentation.matchAll(/<p:sldIdLst>([\s\S]*?)<\/p:sldIdLst>/g)],members=records.filter(r=>r.source==='ppt/presentation.xml'&&r.type===rNS+'slide'&&!r.external),slideIds=[];
  if(lists.length!==1||(presentation.match(/<(?:[\w.-]+:)?sldIdLst(?=[\s\/>])/g)||[]).length!==1||(presentation.match(/<\/(?:[\w.-]+:)?sldIdLst\s*>/g)||[]).length!==1||!members.length)fail();
  const list=lists[0];let pos=0;
  for(const m of list[1].matchAll(/<p:sldId id="[0-9]+" r:id="(rId[0-9]+)"\s*\/>/g)){if(list[1].slice(pos,m.index).trim())fail();pos=m.index+m[0].length;slideIds.push(m[1])}
  if(list[1].slice(pos).trim()||slideIds.length!==members.length||new Set(slideIds).size!==slideIds.length||members.some(r=>!slideIds.includes(r.id))||new Set(members.map(r=>r.target)).size!==members.length)fail();
  return {raw,records,members};
 }
 // Exact bytes of the generated one-sheet workbook's invariant metadata.
 // A future writer version or arbitrary style/theme payload is not proof.
 async function verifyGeneratedWorkbookMetadata(workbook){
  const fail=()=>{throw generatedCategoryWorkbookError()},subtle=globalThis.crypto?.subtle;if(!subtle)fail();
  const digest=async bytes=>Array.from(new Uint8Array(await subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
  const pinned={
   'xl/styles.xml':'c737200fb789bcf5b0e8f5b7f6b689431d0ba89e975cd49711a2bbbc2ffd6044',
   'xl/theme/theme1.xml':'1e0cb008e22f5e293539e4c5f65283e1a4658e7cc3a4c76b38956a26eaa98db0',
   'docProps/app.xml':'da9506dd5479e0e4e4222ea1ea5fe16fa36aebd01feb37643cfaacd8f96ab692'
  };
  for(const [name,hash] of Object.entries(pinned)){const file=workbook.file(name);if(!file||await digest(await file.async('uint8array'))!==hash)fail()}
  const core=await workbook.file('docProps/core.xml').async('string'),keys=[];
  const normalized=core.replace(/<dcterms:(created|modified) xsi:type="dcterms:W3CDTF">(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z)<\/dcterms:\1>/g,(_,key,time)=>{if(!Number.isFinite(Date.parse(time))||new Date(time).toISOString()!==time)fail();keys.push(key);return '<dcterms:'+key+' xsi:type="dcterms:W3CDTF">TIMESTAMP</dcterms:'+key+'>'});
  if(keys.join('|')!=='created|modified'||await digest(new TextEncoder().encode(normalized))!=='297bb1ea7f48f6431eae2f255d406212091210538355a351241569c194fad4e0')fail();
 }
 // No generated 2-D category chart in the admitted writer path has
 // extension payloads. Recognize its precise c/a markup vocabulary and
 // attributes so unknown XML cannot introduce a table dependency. Literal
 // labels and cached values remain literal text, never formula detection.
 function verifyGeneratedCategoryChartXML(xml){
  const fail=()=>{throw generatedCategoryWorkbookError()},decl='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const tags=new Map(),add=(prefix,names,attrs=[])=>names.split(' ').forEach(n=>tags.set(prefix+':'+n,new Set(attrs)));
  add('c','barChart lineChart cat catAx chart dLbls dPt f formatCode layout legend lvl majorGridlines multiLvlStrCache multiLvlStrRef numCache numRef plotArea rich scaling separator ser spPr strCache strRef title tx txPr v val valAx');
  add('c','auto autoTitleDeleted autoUpdate axId axPos barDir bubble3D crossAx crossBetween crosses date1904 delete dispBlanksAs gapWidth grouping idx invertIfNegative lblAlgn legendPos majorTickMark majorUnit marker max min minorTickMark noMultiLvlLbl order orientation overlap overlay plotVisOnly ptCount roundedCorners showBubbleSize showCatName showLeaderLines showLegendKey showPercent showSerName showVal size smooth symbol tickLblPos varyColors',['val']);
  add('c','chartSpace',['xmlns:a','xmlns:c','xmlns:r']);add('c','externalData',['r:id']);add('c','numFmt',['formatCode','sourceLinked']);add('c','pt',['idx']);
  add('a','bodyPr effectLst lstStyle noFill p pPr r round solidFill t');add('a','defRPr',['b','i','strike','sz','u']);add('a','endParaRPr',['lang']);add('a','latin',['typeface']);add('a','ln',['cap','w']);add('a','prstDash srgbClr',['val']);add('a','rPr',['b','i','strike','u','sz','lang']);
  const textElements=new Set(['a:t','c:v','c:f','c:formatCode','c:separator']),xmlns={'xmlns:c':'http://schemas.openxmlformats.org/drawingml/2006/chart','xmlns:a':'http://schemas.openxmlformats.org/drawingml/2006/main','xmlns:r':'http://schemas.openxmlformats.org/officeDocument/2006/relationships'};
  const escaped=/^(?:[^<>&\x00-\x08\x0b\x0c\x0e-\x1f]|&(?:amp|lt|gt|quot|apos|#[0-9]+|#x[0-9a-fA-F]+);)*$/;
  if(!xml.startsWith(decl))fail();const body=xml.slice(decl.length),stack=[];let offset=0,root=false;
  const checkText=text=>{if(!escaped.test(text)||text.trim()&&!textElements.has(stack.at(-1)))fail()};
  for(const tag of body.matchAll(/<(\/?)([A-Za-z][\w:.-]*)([^<>]*)>/g)){
   checkText(body.slice(offset,tag.index));offset=tag.index+tag[0].length;const closing=tag[1],name=tag[2],allowed=tags.get(name);if(!allowed)fail();
   if(closing){if(tag[3].trim()||stack.pop()!==name)fail();continue}
   if(!stack.length){if(root||name!=='c:chartSpace')fail();root=true}
   if(textElements.has(stack.at(-1)))fail();
   if(name==='c:f'&&!['c:ser/c:tx/c:strRef','c:ser/c:cat/c:multiLvlStrRef','c:ser/c:cat/c:strRef','c:ser/c:cat/c:numRef','c:ser/c:val/c:numRef'].includes(stack.slice(-3).join('/')))fail();
   const selfClosing=/\/\s*$/.test(tag[3]),attrText=selfClosing?tag[3].replace(/\/\s*$/,''):tag[3],attrs=new Map();let pos=0;
   while(pos<attrText.length){if(/^\s*$/.test(attrText.slice(pos)))break;const a=attrText.slice(pos).match(/^\s+([A-Za-z][\w:.-]*)="([^"<>]*)"/);if(!a||!allowed.has(a[1])||attrs.has(a[1])||!escaped.test(a[2]))fail();attrs.set(a[1],a[2]);pos+=a[0].length;
    // Only formula-like references in attributes are inadmissible;
    // c:v/a:t labels with this exact spelling are valid literal content.
    if(/\bTable1\s*(?:\[|&#(?:0*91|x0*5b);)/i.test(a[2])&&a[1]!=='typeface'||a[1]==='val'&&!/^[A-Za-z0-9_.+%-]+$/.test(a[2]))fail();
   }
   if(name==='c:chartSpace'&&(attrs.size!==3||Object.entries(xmlns).some(([key,value])=>attrs.get(key)!==value)))fail();
   if(!selfClosing)stack.push(name);
  }
  checkText(body.slice(offset));if(stack.length||!root)fail();
 }
 async function removeGeneratedCategoryOrphan(workbook,chartXML){
  const fail=()=>{throw generatedCategoryWorkbookError()},decl='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',sNS='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rNS='http://schemas.openxmlformats.org/officeDocument/2006/relationships',pNS='http://schemas.openxmlformats.org/package/2006/relationships',tNS='http://schemas.openxmlformats.org/package/2006/content-types';
  const sheetName='xl/worksheets/sheet1.xml',tableName='xl/tables/table1.xml',sheetRels='xl/worksheets/_rels/sheet1.xml.rels',typesName='[Content_Types].xml';
  const parts=[typesName,'_rels/.rels','docProps/app.xml','docProps/core.xml','xl/_rels/workbook.xml.rels','xl/styles.xml','xl/theme/theme1.xml','xl/workbook.xml',sheetRels,'xl/sharedStrings.xml',tableName,sheetName].sort();
  const actual=Object.keys(workbook.files).filter(n=>!workbook.files[n].dir).sort();if(JSON.stringify(actual)!==JSON.stringify(parts))fail();
  const read=async name=>{const file=workbook.file(name);if(!file)fail();return file.async('string')};
  const rel=(id,type,target)=>'<Relationship Id="'+id+'" Type="'+type+'" Target="'+target+'"/>',rels=entries=>decl+'<Relationships xmlns="'+pNS+'">'+entries.join('')+'</Relationships>';
  if((await read(sheetRels)).trimEnd()!==rels([rel('rId1',rNS+'/table','../tables/table1.xml')]))fail();
  if((await read('_rels/.rels')).trimEnd()!==rels([rel('rId1',pNS+'/metadata/core-properties','docProps/core.xml'),rel('rId2',rNS+'/extended-properties','docProps/app.xml'),rel('rId3',rNS+'/officeDocument','xl/workbook.xml')]))fail();
  if((await read('xl/_rels/workbook.xml.rels')).trimEnd()!==rels([rel('rId3',rNS+'/styles','styles.xml'),rel('rId2',rNS+'/theme','theme/theme1.xml'),rel('rId1',rNS+'/worksheet','worksheets/sheet1.xml'),rel('rId4',rNS+'/sharedStrings','sharedStrings.xml')]))fail();
  const wb=decl+'<workbook xmlns="'+sNS+'" xmlns:r="'+rNS+'" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" mc:Ignorable="x15" xmlns:x15="http://schemas.microsoft.com/office/spreadsheetml/2010/11/main"><fileVersion appName="xl" lastEdited="7" lowestEdited="6" rupBuild="10507"/><workbookPr/><bookViews><workbookView xWindow="0" yWindow="500" windowWidth="20960" windowHeight="15960"/></bookViews><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="0" concurrentCalc="0"/></workbook>';
  if((await read('xl/workbook.xml')).trimEnd()!==wb)fail();
  const override=(name,type)=>'<Override PartName="/'+name+'" ContentType="'+type+'"/>',spread='application/vnd.openxmlformats-officedocument.spreadsheetml.',tableOverride=override(tableName,spread+'table+xml');
  const metadata=[ '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>','<Default Extension="xml" ContentType="application/xml"/>',override('xl/workbook.xml',spread+'sheet.main+xml'),override(sheetName,spread+'worksheet+xml'),override('xl/theme/theme1.xml','application/vnd.openxmlformats-officedocument.theme+xml'),override('xl/styles.xml',spread+'styles+xml'),override('xl/sharedStrings.xml',spread+'sharedStrings+xml'),tableOverride,override('docProps/core.xml','application/vnd.openxmlformats-package.core-properties+xml'),override('docProps/app.xml','application/vnd.openxmlformats-officedocument.extended-properties+xml') ];
  const types=await read(typesName);if(types.trimEnd()!==decl+'<Types xmlns="'+tNS+'">  '+metadata.join('  ')+'</Types>')fail();
  const colNumber=label=>Array.from(label).reduce((n,c)=>n*26+c.charCodeAt(0)-64,0),colName=n=>{let label='';while(n>0){n--;label=String.fromCharCode(65+n%26)+label;n=Math.floor(n/26)}return label};
  const sheet=await read(sheetName),sheetOpen=decl+'<worksheet xmlns="'+sNS+'" xmlns:r="'+rNS+'" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" mc:Ignorable="x14ac" xmlns:x14ac="http://schemas.microsoft.com/office/spreadsheetml/2009/9/ac">';
  const dim=sheet.slice(sheetOpen.length).match(/^<dimension ref="(A1:([A-Z]+)([1-9][0-9]*))"\/>/);
  if(!sheet.startsWith(sheetOpen)||!dim)fail();const columns=colNumber(dim[2]),rows=Number(dim[3]);if(columns<2||columns>16384||rows<2||rows>1048576||columns*rows>135000)fail();
  const sheetStart=sheetOpen+dim[0]+'<sheetViews><sheetView tabSelected="1" workbookViewId="0"><selection activeCell="B1" sqref="B1"/></sheetView></sheetViews><sheetFormatPr baseColWidth="10" defaultRowHeight="16"/><sheetData>',sheetEnd='</sheetData><pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/></worksheet>';
  const sheetText=sheet.trimEnd();if(!sheetText.startsWith(sheetStart)||!sheetText.endsWith(sheetEnd))fail();
  const body=sheetText.slice(sheetStart.length,-sheetEnd.length),numeric=/^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:e[+-]?[0-9]+)?$/i,indices=[],sharedHeader=[];
  let nextRow=1,offset=0;
  for(const row of body.matchAll(/<row r="([1-9][0-9]*)" spans="1:([1-9][0-9]*)">([\s\S]*?)<\/row>/g)){
   if(row.index!==offset||Number(row[1])!==nextRow||Number(row[2])!==columns)fail();offset+=row[0].length;let nextCol=1,cellOffset=0;
   for(const cell of row[3].matchAll(/<c r="([A-Z]+)([1-9][0-9]*)"( t="s")?><v>([^<>]*)<\/v><\/c>/g)){
    if(cell.index!==cellOffset||Number(cell[2])!==nextRow||colNumber(cell[1])!==nextCol)fail();cellOffset+=cell[0].length;const raw=cell[4],text=nextRow===1||nextCol===1;
    if(text){if(!cell[3]||!/^(0|[1-9][0-9]*)$/.test(raw)||!Number.isSafeInteger(Number(raw)))fail();indices.push(Number(raw));if(nextRow===1)sharedHeader.push(Number(raw))}
    else if(cell[3]||raw!==''&&(!numeric.test(raw)||!Number.isFinite(Number(raw))))fail();
    nextCol++;
   }if(cellOffset!==row[3].length||nextCol!==columns+1)fail();nextRow++;
  }if(offset!==body.length||nextRow!==rows+1||sharedHeader[0]!==0||sharedHeader.some((index,i)=>index!==i))fail();
  const shared=(await read('xl/sharedStrings.xml')).trimEnd(),sstOpen=shared.match(/^<\?xml version="1\.0" encoding="UTF-8" standalone="yes"\?><sst xmlns="http:\/\/schemas\.openxmlformats\.org\/spreadsheetml\/2006\/main" count="[0-9]+" uniqueCount="[0-9]+">/),values=[];
  if(!sstOpen||!shared.endsWith('</sst>'))fail();
  const escText=/^(?:[^<>&"]|&(?:amp|lt|gt|quot|apos|#[0-9]+|#x[0-9a-fA-F]+);)*$/; // no nested tags, unknown entities or formulas
  const ssBody=shared.slice(sstOpen[0].length,-6);let pos=0;
  for(const m of ssBody.matchAll(/<si><t(?: xml:space="preserve")?>([^<>]*)<\/t><\/si>/g)){if(m.index!==pos||!escText.test(m[1]))fail();pos+=m[0].length;values.push(m[1])}
  if(pos!==ssBody.length||values[0]!==''||indices.some(i=>i>=values.length))fail();
  const table=(await read(tableName)).trimEnd(),tableOpen=decl+'<table xmlns="'+sNS+'" id="1" name="Table1" displayName="Table1" ref="'+dim[1]+'\'" totalsRowShown="0"><tableColumns count="'+columns+'">',tableEnd='</tableColumns><tableStyleInfo showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>';
  if(!table.startsWith(tableOpen)||!table.endsWith(tableEnd))fail();const tableBody=table.slice(tableOpen.length,-tableEnd.length);let ci=1,tablePos=0;
  for(const m of tableBody.matchAll(/<tableColumn id="([1-9][0-9]*)" name="([^"<>]*)"\/>/g)){
   if(m.index!==tablePos||Number(m[1])!==ci||!escText.test(m[2])||m[2]!== (ci===1?'Column1':values[sharedHeader[ci-1]]))fail();tablePos+=m[0].length;ci++;
  }if(tablePos!==tableBody.length||ci!==columns+1)fail();
  // The chart may only point to the exact native category/header/value
  // ranges in this one worksheet. No structured names or other references.
  verifyGeneratedCategoryChartXML(chartXML);
  const formulas=[...chartXML.matchAll(/<c:f>([^<>]*)<\/c:f>/g)].map(m=>m[1]),otherFormulaTags=chartXML.match(/<(?:[A-Za-z_][\w.-]*:)?f(?=[\s\/>])/g)||[],expected=[];
  for(let c=2;c<=columns;c++){const col=colName(c);expected.push('Sheet1!$'+col+'$1','Sheet1!$A$2:$A$'+rows,'Sheet1!$'+col+'$2:$'+col+'$'+rows)}
  if(otherFormulaTags.length!==formulas.length||JSON.stringify(formulas.slice().sort())!==JSON.stringify(expected.sort()))fail();
  // No remaining relationship part, attachment, formula, defined name, or
  // alternate workbook part can depend on the orphan. Ordinary styling is
  // untouched; a table-style payload or unexpected extension is held.
  await verifyGeneratedWorkbookMetadata(workbook);
  workbook.file(typesName,types.replace(tableOverride,''));workbook.remove(tableName);workbook.remove(sheetRels);
 }

 function holdExecutiveSummary(slides){if(slides.some(s=>s.project&&Object.hasOwn(s.project,'portableExecutiveSummary')))throw Object.assign(Error('Executive summary slide export is not supported. Select other slides or present in Chartform.'),{code:'EXECUTIVE_SUMMARY_EXPORT'});}
 function holdExactFollowUpTable(slides){
  for(const slide of slides)for(const block of slide.project?.infographic?.blocks||[])if(block.tableNumberFormat==='exact-decimal'){
   try{globalThis.ChartformFollowUpExactTableFormat.describe(slide.project,block)}catch{throw Object.assign(new Error('Exact follow-up table export held. Review the exact cell values and layout; no approximate table was exported.'),{code:'EXACT_TABLE_EXPORT'})}
  }
 }
 async function powerPoint(slides, title) {
  holdExecutiveSummary(slides);holdExactFollowUpTable(slides);
  if(slides.some(slide=>slide.project?.comparisonAnnotation!=null))throw Object.assign(new Error('PowerPoint export held: remove comparison annotations or choose unannotated slides. Use the Chartform presenter or SVG instead.'),{code:'COMPARISON_ANNOTATION_EXPORT'});
  const PptxGenJS = await loadLibrary(sources.pptxSrc, () => window.PptxGenJS);
  const deck = new PptxGenJS();
  deck.defineLayout({name: 'Chartform widescreen', ...powerPointSize});
  deck.layout = 'Chartform widescreen';
  deck.author = 'Chartform';
  deck.title = title;
  const pages = new Map();
  for (const [index, slide] of slides.entries()) {
   const page = deck.addSlide();
   // Preserve the appendix in the file while skipping it in slideshow mode.
   if (slide.hidden) page.hidden = true;
   if (/^#[0-9a-f]{6}$/i.test(slide.background)) page.background = {color: slide.background.slice(1)};
   if (slide.project) {
    pages.set(index, nativePage(page,slide));
    continue;
   }
   // Legacy callers may have only an SVG, with no source model.
   // SVG remains sharp in current PowerPoint. PptxGenJS writes a PNG fallback from its intrinsic size.
   const svg = slide.svg.replace(/^<svg\b[^>]*>/, opening => opening
    .replace(/\bwidth="[^"]+"/, `width="${slide.width * 3}"`)
    .replace(/\bheight="[^"]+"/, `height="${slide.height * 3}"`));
   const bytes = new TextEncoder().encode(svg);
   const binary = Array.from(bytes, byte => String.fromCharCode(byte)).join('');
   page.addImage({
    data: 'data:image/svg+xml;base64,' + btoa(binary),
    altText: slide.name,
    objectName: 'Chart artwork ' + (index + 1),
    ...fitSlide(slide, powerPointSize),
   });
  }
  let file = await deck.write({outputType: 'blob', compression: true});
  if(pages.size){
   const archive=await window.JSZip.loadAsync(await file.arrayBuffer());
   // PptxGenJS leaves the first embedded-workbook header blank for category
   // charts. Populate A1 with the authored category field name, as an inline
   // string, without changing any shared strings or value/cache cells.
   function verifyDualAxisXML(xml){
    const read=(markup,tag)=>markup.match(new RegExp('<c:'+tag+' val="([^"]+)"'))?.[1];
    const valueAxes=xml.match(/<c:valAx>[\s\S]*?<\/c:valAx>/g)||[],categoryAxes=xml.match(/<c:catAx>[\s\S]*?<\/c:catAx>/g)||[];
    const fail=()=>{throw dualAxisError('Could not verify independent native PowerPoint axes. Export PDF or SVG instead.')};
    if(valueAxes.length!==2||categoryAxes.length!==2)fail();
    const left=valueAxes.find(x=>read(x,'axPos')==='l'),right=valueAxes.find(x=>read(x,'axPos')==='r');if(!left||!right)fail();
    const ids=new Set([...valueAxes,...categoryAxes].map(x=>read(x,'axId')));if(ids.size!==4||ids.has(undefined))fail();
    const expected=axis=>{const valueId=read(axis,'axId'),catId=read(axis,'crossAx'),category=categoryAxes.find(x=>read(x,'axId')===catId);if(!category||read(category,'crossAx')!==valueId)fail();return [valueId,catId]};
    const primary=expected(left),secondary=expected(right);if(primary.some(id=>secondary.includes(id)))fail();
    // Pinned PptxGenJS includes an unreferenced series-axis ID in its 2D
    // groups. Remove that dangling third ID; 2D groups must bind two axes.
    for(const [type,wanted] of [['bar',primary],['line',secondary]]){
     let found=0;xml=xml.replace(new RegExp('<c:'+type+'Chart>[\\s\\S]*?<\\/c:'+type+'Chart>','g'),group=>{
      found++;const present=[...group.matchAll(/<c:axId val="([^"]+)"\s*\/>/g)].map(m=>m[1]);
      if(present.filter(id=>ids.has(id)).length!==2||!wanted.every(id=>present.includes(id))||present.length>3)fail();
      group=group.replace(/<c:axId val="([^"]+)"\s*\/>/g,(tag,id)=>ids.has(id)?tag:'');
      if(type==='line')group=group.replace(/<c:ser>[\s\S]*?<\/c:ser>/g,ser=>{
       const color=ser.match(/<c:spPr>[\s\S]*?<a:ln\b[^>]*>[\s\S]*?<a:srgbClr val="([0-9a-f]{6})"/i)?.[1];
       // The library chooses marker fills by global series index even for
       // group-local palettes. Keep the visible marker on its own line colour.
       return color?ser.replace(/<c:marker>[\s\S]*?<\/c:marker>/,marker=>marker.replace(/<a:srgbClr val="[0-9a-f]{6}"/i,'<a:srgbClr val="'+color+'"')):ser;
      });return group;
     });if(found!==1)fail();
    }
    return xml;
   }
   function verifyLabelXML(xml,plan){
    let count=0;
    const keys=['showVal','showCatName','showSerName','showPercent'];
    const clear=block=>block.replace(/<c:(showVal|showCatName|showSerName|showPercent) val="[01]"\s*\/>/g,(_,k)=>'<c:'+k+' val="0"/>');
    xml=xml.replace(/<c:dLbls>[\s\S]*?<\/c:dLbls>/g,block=>{
     count++;const flags=new Set();
     block=block.replace(/<c:(showVal|showCatName|showSerName|showPercent) val="[01]"\s*\/>/g,(_,key)=>{flags.add(key);return '<c:'+key+' val="'+(plan[key]?1:0)+'"/>'});
     if(plan.verify&&!keys.every(key=>flags.has(key)))throw exportLabelError();
     block=block.replace(/(<c:numFmt\b[^>]*formatCode=")[^"]*(")/g,(_,left,right)=>left+formatAttribute(plan.format)+right);
     if(plan.literalPercent&&!block.includes('<c:numFmt formatCode="'+formatAttribute(plan.format)+'" sourceLinked="0"/>'))throw exportLabelError();
     // Combined category/series + value labels should match the Studio's
     // visible middle-dot separator, rather than Excel's default newline.
     block=block.replace(/<c:separator>[\s\S]*?<\/c:separator>/g,'');
     if((plan.showCatName||plan.showSerName)&&(plan.showVal||plan.showPercent))block=block.replace(/(<c:showBubbleSize val="[01]"\s*\/>)/g,'$1<c:separator> · </c:separator>');
     // Zero/missing pie inputs do not draw slices in Studio. Suppress their
     // per-point labels while leaving the original zero/blank workbook cells.
     if(plan.hiddenPoints.length)block=block.replace(/<c:dLbl>[\s\S]*?<\/c:dLbl>/g,item=>{const index=Number(item.match(/<c:idx val="(\d+)"/)?.[1]);return plan.hiddenPoints.includes(index)?clear(item):item});
     return block;
    });
    if(plan.verify&&!count)throw exportLabelError();return xml;
   }
   function exportLabelError(){return Object.assign(new Error('Could not verify native PowerPoint data-label content. Export PDF or SVG to preserve appearance.'),{code:'NATIVE_LABEL_EXPORT'})}
   // One bounded relationship inventory for the outer generated deck.
   let allGeneratedRels;
   async function categoryHeaders(slideName,slideXML,meta){
    const charts=meta.items.filter(item=>item.chart);if(!charts.some(item=>item.categoryHeader||item.dualAxis||item.labelPlan))return;
    // Only our pinned PptxGenJS's generated XML is inspected here, not an
    // uploaded document. Match complete tags and relationship IDs without
    // needing a browser DOM in the native archive unit tests.
    const attribute=(tag,key)=>tag?.match(new RegExp('(?:^|\\s)'+key+'="([^"]*)"'))?.[1];
    const resolve=(base,target)=>{const parts=target.startsWith('/')?[]:base.split('/').slice(0,-1);for(const segment of target.split('/'))if(segment==='..')parts.pop();else if(segment&&segment!=='.')parts.push(segment);return parts.join('/')};
    async function related(part,id,type){const split=part.split('/'),leaf=split.pop(),file=archive.file([...split,'_rels',leaf+'.rels'].join('/'));if(!file)throw Error('Missing generated workbook relationship');const rel=(await file.async('string')).match(/<Relationship\b[^>]*>/g)?.find(el=>attribute(el,'Id')===id&&attribute(el,'Type')?.endsWith('/'+type)&&attribute(el,'TargetMode')!=='External');const target=attribute(rel,'Target');if(!target||!id)throw Error('Missing generated chart relationship');return resolve(part,target)}
    const chartEls=slideXML.match(/<c:chart\b[^>]*>/g)||[],categoryLane=charts.some(item=>item.categoryHeader);
    if(chartEls.length!==charts.length){if(categoryLane)throw generatedCategoryWorkbookError();throw Error('Could not match generated charts to workbooks')}
    // The generated chart reference is one exact qualified ID. Do not
    // accept the first match from duplicate attributes or namespace aliases.
    let chartIds=null;
    if(categoryLane){
     chartIds=chartEls.map(tag=>tag.match(/^<c:chart r:id="(rId[0-9]+)" xmlns:c="http:\/\/schemas\.openxmlformats\.org\/drawingml\/2006\/chart"\/>$/)?.[1]);
     const rootTag=slideXML.match(/<p:sld\b[^>]*>/)?.[0],rDeclarations=[...slideXML.matchAll(/<[^<>]+>/g)].flatMap(m=>[...m[0].matchAll(/\s([A-Za-z_][\w:.-]*)\s*=\s*"([^"]*)"/g)].filter(a=>a[1]==='xmlns:r'));
     if(chartIds.some(id=>!id)||new Set(chartIds).size!==chartIds.length||(slideXML.match(/<(?:[\w.-]+:)?chart(?=[\s\/>])/g)||[]).length!==chartEls.length||!rootTag?.includes(' xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"')||rDeclarations.length!==1)throw generatedCategoryWorkbookError();
    }
    const escapeXML=value=>value.replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[ch]);
    for(const [i,item] of charts.entries()){
     if(!item.categoryHeader&&!item.dualAxis&&!item.labelPlan)continue;
     const refId=chartIds?chartIds[i]:attribute(chartEls[i],'r:id'),chartName=await related(slideName,refId,'chart');let chartXML=await archive.file(chartName).async('string');
     if(item.dualAxis)chartXML=verifyDualAxisXML(chartXML);
     if(item.literalAxisFormat){const axes=chartXML.match(/<c:valAx>[\s\S]*?<\/c:valAx>/g)||[],expected='<c:numFmt formatCode="'+formatAttribute(item.literalAxisFormat)+'" sourceLinked="0"/>';if(axes.length!==1||axes[0].split(expected).length!==2)throw exportLabelError();}
     if(item.labelPlan)chartXML=verifyLabelXML(chartXML,item.labelPlan);archive.file(chartName,chartXML);
     if(!item.categoryHeader)continue;
     const external=chartXML.match(/<c:externalData\b[^>]*>/)?.[0];if(!external)throw Error('Missing generated chart workbook');
     const workbookName=await related(chartName,attribute(external,'r:id'),'package');
     const leaf=workbookName.match(/^ppt\/embeddings\/(Microsoft_Excel_Worksheet[1-9][0-9]*\.xlsx)$/)?.[1],chartLeaf=chartName.match(/^ppt\/charts\/(chart[1-9][0-9]*\.xml)$/)?.[1];
     if(!leaf||!chartLeaf||external!=='<c:externalData r:id="rId1">'||(chartXML.match(/<(?:[\w.-]+:)?externalData\b/g)||[]).length!==1)throw generatedCategoryWorkbookError();
     allGeneratedRels??=await generatedOuterRelationshipGraph(archive);
     const expectedRels='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/package" Target="../embeddings/'+leaf+'"/></Relationships>';
     const chartOwners=allGeneratedRels.records.filter(r=>!r.external&&r.target===chartName);
     const chartId=refId,expectedChartRels=slideName.replace(/([^/]+)$/,'_rels/$1.rels');
     if(!allGeneratedRels.members.some(r=>r.target===slideName)||chartOwners.length!==1||chartOwners[0].source!==slideName||chartOwners[0].name!==expectedChartRels||chartOwners[0].id!==chartId||chartOwners[0].type!=='http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart')throw generatedCategoryWorkbookError();
     const hits=allGeneratedRels.records.filter(r=>!r.external&&r.target===workbookName),relName='ppt/charts/_rels/'+chartLeaf+'.rels';
     if(hits.length!==1||hits[0].name!==relName||hits[0].type!=='http://schemas.openxmlformats.org/officeDocument/2006/relationships/package'||allGeneratedRels.raw.get(relName)?.trimEnd()!==expectedRels)throw generatedCategoryWorkbookError();
     const workbook=await window.JSZip.loadAsync(await archive.file(workbookName).async('uint8array'));
     await removeGeneratedCategoryOrphan(workbook,chartXML);
     const sheetName='xl/worksheets/sheet1.xml',sheet=await workbook.file(sheetName).async('string');
     const pattern=/<c r="A1" t="s"><v>0<\/v><\/c>/;
     if(!pattern.test(sheet))throw Error('Unexpected chart category header cell');
     workbook.file(sheetName,sheet.replace(pattern,()=>'<c r="A1" t="inlineStr"><is><t xml:space="preserve">'+escapeXML(item.categoryHeader)+'</t></is></c>'));
     const sharedName='xl/sharedStrings.xml',shared=await workbook.file(sharedName).async('string');
     workbook.file(sharedName,shared.replace(/(<sst\b[^>]*?) count="\d+"/,'$1'));
     archive.file(workbookName,await workbook.generateAsync({type:'uint8array',compression:'DEFLATE'}));
    }
   }
   for(const [index,meta] of pages){
    const name='ppt/slides/slide'+(index+1)+'.xml',original=await archive.file(name).async('string');
    await categoryHeaders(name,original,meta);
    archive.file(name,assembleSlide(original,meta));
   }
   // PptxGenJS defaults XY scatter to connected lines, while Studio uses
   // isolated markers. Correct only native scatter chart parts; leave the
   // marker outlines, caches, embedded workbook and other chart types intact.
   for(const name of Object.keys(archive.files).filter(n=>/^ppt\/charts\/chart\d+\.xml$/.test(n))){
    const part=await archive.file(name).async('string');
    const updated=part.replace(/<c:scatterChart>[\s\S]*?<\/c:scatterChart>/g,chart=>chart
     .replace('<c:scatterStyle val="lineMarker"/>','<c:scatterStyle val="marker"/>')
     .replace(/<c:ser>[\s\S]*?<\/c:ser>/g,ser=>ser.replace(/<c:spPr>[\s\S]*?<\/c:spPr>/,props=>props.replace(/<a:ln\b[^>]*>[\s\S]*?<\/a:ln>/,'<a:ln><a:noFill/></a:ln>'))));
    if(updated!==part)archive.file(name,updated);
   }
   file=await archive.generateAsync({type:'uint8array',compression:'DEFLATE'});
  }
  return new Blob([file], {type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'});
 }

 // Isolated explicit generated-only ratio fraction export prototype. The
 // regular powerPoint path is unchanged. Only our own fresh output of one
 // bounded ordinary chart can enter this postprocessor, never uploaded PPTX.
 async function powerPointPercentFraction(slide,title,request){
  holdExecutiveSummary([slide]);
  const refuse=()=>{throw Error('Choose explicit fraction storage and one eligible ordinary chart with complete finite literal data, visible axes and labels off.')};
  const exact=(o,ks)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Reflect.ownKeys(o).length===ks.length&&ks.every(k=>{const d=Object.getOwnPropertyDescriptor(o,k);return d?.enumerable&&Object.hasOwn(d,'value')});
  const safe=v=>typeof v==='string'&&v.length>0&&v.length<=120&&v===v.trim()&&!/[<>\x00-\x1f\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}]/u.test(v);
  if(!exact(request,['storage','dimension','format','metric','confirm'])||request.storage!=='fraction'||request.dimension!=='ratio'||!['0%','0.00%'].includes(request.format)||request.confirm!==true||!safe(request.metric))refuse();
  const admitted={...request},req=()=>{if(!exact(request,Object.keys(admitted))||Object.keys(admitted).some(k=>request[k]!==admitted[k]))refuse()};
  function snapshot(v,depth=0,b={left:100000}){if(--b.left<0||depth>30)refuse();if(v===null||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)&&!Object.is(v,-0)||typeof v==='string'&&v.length<=2*1024*1024)return v;if(Array.isArray(v)){if(v.length>10000||Reflect.ownKeys(v).length!==v.length+1)refuse();return Array.from({length:v.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(v,String(i));if(!d?.enumerable||!Object.hasOwn(d,'value'))refuse();return snapshot(d.value,depth+1,b)})}if(v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===Object.keys(v).length){const pairs=Object.keys(v).map(k=>{const d=Object.getOwnPropertyDescriptor(v,k);if(!d?.enumerable||!Object.hasOwn(d,'value')||k==='__proto__')refuse();return [k,snapshot(d.value,depth+1,b)]});return Object.fromEntries(pairs)}refuse()}
  if(!safe(title))refuse();const admittedSlide=snapshot(slide),slideSnapshot=JSON.stringify(admittedSlide),slideRef=Object.getOwnPropertyDescriptor(slide,'project')?.value,live=()=>{req();if(Object.getOwnPropertyDescriptor(slide,'project')?.value!==slideRef||JSON.stringify(snapshot(slide))!==slideSnapshot)refuse()};
  const p=admittedSlide.project;if(!p||p.comparisonAnnotation!=null||!safe(p.title)||p.type!=='bar'||admittedSlide.hidden||p.infographic||p.dataLabels!==false||p.legend===true||p.showXAxis===false||p.showYAxis===false||p.overlays?.length||p.markers?.length||p.divergingProfile||!Array.isArray(p.headers)||p.headers.length!==2||p.headers[1]!==admitted.metric||!p.headers.every(safe)||p.headers[0]===p.headers[1]||!Array.isArray(p.rows)||p.rows.length<1||p.rows.length>100||!Number.isFinite(p.valueMin)||!Number.isFinite(p.valueMax)||p.valueMin>=p.valueMax)refuse();
  const rows=p.rows.map(r=>{if(!Array.isArray(r)||r.length!==2||!safe(r[0])||typeof r[1]!=='number'||!Number.isFinite(r[1])||Object.is(r[1],-0)||r[1]<p.valueMin||r[1]>p.valueMax||Number(r[1].toPrecision(15))!==r[1]||Math.abs(r[1])>1e100||r[1]!==0&&Math.abs(r[1])<2.2250738585072014e-308)refuse();return r.slice()});
  if(new Set(rows.map(r=>r[0].normalize('NFKC').toLowerCase())).size!==rows.length)refuse();
  const expected={headers:p.headers.slice(),rows,kind:p.type,axis:{min:p.valueMin,max:p.valueMax},format:admitted.format};
  const plan=nativeChartPlan(p,null);if(plan.reason||plan.series.length!==1||JSON.stringify(plan.series[0].labels)!==JSON.stringify(rows.map(r=>r[0]))||JSON.stringify(plan.series[0].values)!==JSON.stringify(rows.map(r=>r[1])))refuse();
  const profile=window.PptxGeneratedPercentInspect;if(!profile||typeof profile.inspect!=='function')throw Error('Independent generated fraction inspector unavailable');
  const original=await powerPoint([admittedSlide],title);live();
  const originalBytes=new Uint8Array(await original.arrayBuffer()),zip=await window.JSZip.loadAsync(originalBytes),graph=await generatedOuterRelationshipGraph(zip);
  const edges=graph.records.filter(r=>r.source==='ppt/slides/slide1.xml'&&r.type==='http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart'&&r.id==='rId1'),chartName=edges[0]?.target,id=chartName?.match(/^ppt\/charts\/chart([1-9][0-9]*)\.xml$/)?.[1],bookName='ppt/embeddings/Microsoft_Excel_Worksheet'+id+'.xlsx',sheetName='xl/worksheets/sheet1.xml',stylesName='xl/styles.xml';
  if(!id||edges.length!==1||graph.members.length!==1||graph.members[0].target!=='ppt/slides/slide1.xml'||graph.records.some(r=>r.external)||graph.records.filter(r=>r.target===chartName).length!==1||graph.records.filter(r=>r.target===bookName).length!==1||!graph.records.some(r=>r.source===chartName&&r.target===bookName&&r.id==='rId1'&&r.type==='http://schemas.openxmlformats.org/officeDocument/2006/relationships/package'))refuse();
  const read=async (z,n)=>{const part=z.file(n);if(!part)refuse();return part.async('string')},oldChart=await read(zip,chartName),bookBytes=await zip.file(bookName).async('uint8array'),book=await window.JSZip.loadAsync(bookBytes),oldSheet=await read(book,sheetName),oldStyles=await read(book,stylesName);
  verifyGeneratedCategoryChartXML(oldChart);await verifyGeneratedWorkbookMetadata(book);
  const groups=[...oldChart.matchAll(/<c:(barChart|lineChart)>[\s\S]*?<\/c:\1>/g)],valAxis=[...oldChart.matchAll(/<c:valAx>[\s\S]*?<\/c:valAx>/g)],catAxis=[...oldChart.matchAll(/<c:catAx>[\s\S]*?<\/c:catAx>/g)];
  if(groups.length!==1||groups[0][1]!==p.type+'Chart'||valAxis.length!==1||catAxis.length!==1||/<c:(dispUnits|logBase|trendline|errBars|extLst|pivotSource)>/.test(oldChart)||[...oldChart.matchAll(/<c:ser>/g)].length!==1)refuse();
  const valueAxis=valAxis[0][0],categoryAxis=catAxis[0][0],ids=[...categoryAxis.matchAll(/<c:axId val="([0-9]+)"\/>/g),...valueAxis.matchAll(/<c:axId val="([0-9]+)"\/>/g)].map(m=>m[1]),groupIds=[...groups[0][0].matchAll(/<c:axId val="([0-9]+)"\/>/g)].map(m=>m[1]);if(ids.length!==2||new Set(ids).size!==2||groupIds.length!==3||new Set(groupIds).size!==3||ids.some(id=>!groupIds.includes(id))||groupIds.filter(id=>!ids.includes(id)).join()!=='2094734556')refuse();
  if(!valueAxis.includes('<c:min val="'+p.valueMin+'"/>')||!valueAxis.includes('<c:max val="'+p.valueMax+'"/>')||[...valueAxis.matchAll(/<c:numFmt formatCode="General" sourceLinked="0"\/>/g)].length!==1)refuse();
  let labelCount=0,chart=oldChart.replace(/<c:dLbls>[\s\S]*?<\/c:dLbls>/g,block=>{labelCount++;for(const key of ['showLegendKey','showVal','showCatName','showSerName','showPercent','showBubbleSize','showLeaderLines'])if([...block.matchAll(new RegExp('<c:'+key+' val="0"\\/>','g'))].length!==1)refuse();if(/<c:dLbl>|<c:separator>/.test(block))refuse();return ''});if(labelCount!==2)refuse();
  const caches=[...chart.matchAll(/<c:numCache>[\s\S]*?<\/c:numCache>/g)];if(caches.length!==1||[...caches[0][0].matchAll(/<c:formatCode>General<\/c:formatCode>/g)].length!==1)refuse();
  const pts=[...caches[0][0].matchAll(/<c:pt idx="([0-9]+)"><c:v>([^<>]+)<\/c:v><\/c:pt>/g)];if(pts.length!==rows.length||pts.some((m,i)=>m[1]!==String(i)||m[2]!==String(rows[i][1])))refuse();
  chart=chart.replace(caches[0][0],caches[0][0].replace('<c:formatCode>General</c:formatCode>','<c:formatCode>'+admitted.format+'</c:formatCode>')).replace(valueAxis,valueAxis.replace('<c:numFmt formatCode="General" sourceLinked="0"/>','<c:numFmt formatCode="'+admitted.format+'" sourceLinked="0"/>')).replace(/<c:(barChart|lineChart)>[\s\S]*?<\/c:\1>/g,g=>g.replace('<c:axId val="2094734556"/>',''));
  if(chart===oldChart)refuse();verifyGeneratedCategoryChartXML(chart);
  const fid=admitted.format==='0%'?9:10;
  const xfs='<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="'+fid+'" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>';
  if([...(oldStyles.matchAll(/<borders count="1">[\s\S]*?<\/borders>/g))].length!==1||/<cell(?:Style)?Xfs/.test(oldStyles))refuse();
  const styles=oldStyles.replace('</borders>','</borders>'+xfs),cells=[...oldSheet.matchAll(/<c r="B([2-9]|[1-9][0-9]+)"><v>([^<>]+)<\/v><\/c>/g)];
  if(cells.length!==rows.length||cells.some((m,i)=>m[1]!==String(i+2)||m[2]!==String(rows[i][1])))refuse();
  const sheet=oldSheet.replace(/<c r="B([2-9]|[1-9][0-9]+)"><v>([^<>]+)<\/v><\/c>/g,(_,i,v)=>'<c r="B'+i+'" s="1"><v>'+v+'</v></c>');
  book.file(sheetName,sheet,{createFolders:false});book.file(stylesName,styles,{createFolders:false});zip.file(chartName,chart,{createFolders:false});zip.file(bookName,await book.generateAsync({type:'uint8array',compression:'DEFLATE'}),{createFolders:false});
  const out=await zip.generateAsync({type:'uint8array',compression:'DEFLATE'}),result=new File([out],'generated-percent-fraction.pptx',{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}),proof=await profile.inspect(result);
  if(!proof||JSON.stringify(proof.headers)!==JSON.stringify(expected.headers)||JSON.stringify(proof.rows)!==JSON.stringify(expected.rows)||proof.kind!==expected.kind||proof.format!==expected.format||JSON.stringify(proof.axis)!==JSON.stringify(expected.axis))refuse();
  async function parity(before,after,changed){const names=Object.keys(before.files).sort();if(JSON.stringify(names)!==JSON.stringify(Object.keys(after.files).sort()))refuse();for(const n of names){if(before.files[n].dir||changed.includes(n))continue;const a=await before.file(n).async('uint8array'),b=await after.file(n).async('uint8array');if(a.length!==b.length||a.some((v,i)=>v!==b[i]))refuse();}}
  const before=await window.JSZip.loadAsync(originalBytes),after=await window.JSZip.loadAsync(out),innerBefore=await window.JSZip.loadAsync(bookBytes),innerAfter=await window.JSZip.loadAsync(await after.file(bookName).async('uint8array'));await parity(before,after,[chartName,bookName]);await parity(innerBefore,innerAfter,[sheetName,stylesName]);
  if(await read(after,chartName)!==chart||await read(innerAfter,sheetName)!==sheet||await read(innerAfter,stylesName)!==styles)refuse();
  live();return result;
 }

 // A companion workbook is explicitly separate from the PowerPoint file.
 // Preserve the exact Studio snapshot and only the referenced input columns;
 // common bounded formulas receive separate ordinary Excel recalculation cells.
 const auditMime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
 const auditMaxMetrics=80,auditMaxCells=200000,auditMaxText=8*1024*1024;
 const finite=value=>typeof value==='number'&&Number.isFinite(value);
 const xmlText=value=>clean(value).replace(/[\ufffe\uffff]/g,'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[ch]);
 function excelColumn(n){let label='';while(n){n--;label=String.fromCharCode(65+n%26)+label;n=Math.floor(n/26)}return label}
 const formulaCell=(formula,value)=>({formula,value});
 function sourceURL(value){try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password?value:''}catch{return ''}}
 const urlList=values=>[...new Set((Array.isArray(values)?values:[]).map(v=>sourceURL(typeof v==='string'?v:v?.url)).filter(Boolean))].join('\n');
 function formulaRecords(slides){
  const records=[];
  if(typeof MetricFormulas==='undefined'||typeof InfographicStudio==='undefined')throw Error('Metric calculations are unavailable. Reopen Studio and try again.');
  for(const [i,slide] of slides.entries())for(const block of slide.project?.infographic?.blocks||[]){
   if(block.kind!=='metric'||block.operation!=='formula')continue;
   if(records.length>=auditMaxMetrics)throw Error('Metric audit supports up to '+auditMaxMetrics+' formula cards. Use a smaller deck.');
   const host=slide.project,p=block.localTable?{...host,...block.localTable,categoryOrder:[]}:host;
   let plan=null;try{plan=MetricFormulas.compile(block.formula,p.headers)}catch{}
   const result=MetricFormulas.evaluate(block.formula,p,{completeRows:block.completeRows!==false});
   const visible=InfographicStudio.metricText(p,block);
   // If the rendered KPI is present, compare the actual text to the same
   // engine result used to populate the workbook. Never audit a stale number.
   if(typeof DOMParser==='function'&&slide.svg){const doc=new DOMParser().parseFromString(slide.svg,'image/svg+xml');const label=[...doc.querySelectorAll('[data-info-kpi]')].find(el=>el.getAttribute('data-info-kpi')===block.id);if(label&&label.getAttribute('data-full-value')!==visible)throw Error('A displayed formula value differs from its current data. Refresh the slide before exporting.');}
   records.push({number:i+1,slide:slide.name||host.title||'Untitled slide',block,project:p,plan,result,visible,
    source:block.localTable?'Panel-local data (no slide-level source asserted)':clean(host.source||'Source not provided'),sourceNote:block.localTable?'':clean(host.sourceNote||''),sourceLinks:block.localTable?'':urlList(host.sourceLinks),sourceRows:block.localTable?[]:host.sourceRows||[]});
  }
  if(!records.length)throw Error('This deck contains no formula metric cards.');
  if(records.length>auditMaxMetrics)throw Error('Metric audit supports up to '+auditMaxMetrics+' formula cards. Use a smaller deck.');
  return records;
 }
 function metricAuditSheet(record){
  const {block,project,plan,result}=record,refs=plan?.references||[],completeRows=block.completeRows!==false;
  const rows=[],set=(r,c,value)=>{(rows[r-1]??(rows[r-1]=[]))[c-1]=value};
  set(13,1,'Editable inputs below; calculated helpers are separate.');
  const rawRows=plan?project.rows:[],start=15,header=14,cohort=refs.length+2,provenance=cohort+1;
  const rowCount=rawRows.length,sourceColumn=new Map(refs.map((ref,i)=>[ref.index,i+2]));
  set(1,1,'Formula metric audit');set(1,2,block.title||'Metric');
  for(const [r,key,value] of [[2,'Slide',record.number+' · '+record.slide],[3,'PowerPoint display (snapshot)',record.visible],[4,'Verified Studio value (snapshot)',result.value],[5,'Chartform formula (literal)',block.formula],[6,'Calculation policy',completeRows?'Complete rows across all referenced inputs':'Available numeric values per expression'],[7,'Rows complete across all references',result.used+' of '+result.total],[8,'Source',record.source],[9,'Source note',record.sourceNote],[10,'Source links (as supplied)',record.sourceLinks],[11,'Excel recalculation (not PowerPoint-linked)',null],[12,'Recalculation status','Audit only']]){set(r,1,key);set(r,2,value)}
  set(header,1,project.headers?.[0]||'Category');for(const [i,ref] of refs.entries())set(header,i+2,ref.name);set(header,cohort,'Complete across references');set(header,provenance,'Row source links');
  const referenceCells=(indices,r)=>indices.map(index=>excelColumn(sourceColumn.get(index))+r);
  const guard=(indices,r)=>indices.length?'COUNT('+referenceCells(indices,r).join(',')+')='+indices.length:'TRUE';
  for(const [i,row] of rawRows.entries()){
   const r=start+i;set(r,1,typeof row[0]==='string'?row[0]:clean(row[0]));
   for(const [j,ref] of refs.entries())set(r,j+2,finite(row[ref.index])?row[ref.index]:null);
   const isComplete=refs.every(ref=>finite(row[ref.index]));
   set(r,cohort,formulaCell('IF('+guard(refs.map(ref=>ref.index),r)+',"Complete","Missing input")',isComplete?'Complete':'Missing input'));
   set(r,provenance,urlList(record.sourceRows[i]));
  }
  if(!plan){const status='Audit only: '+(result.error||'Formula cannot be parsed')+'. No unverified input columns were included.';set(12,2,status);return {rows,live:false,status,headers:new Set([1,header]),metric:true}}
  const pending=[],place=(r,c,v)=>pending.push([r,c,v]);let helperIndex=0,step=0;
  const stepsStart=start+rowCount+2,globalRefs=refs.map(ref=>ref.index),numericLiteral=v=>String(v).replace('e','E');
  const vector=ast=>ast.type==='column'||ast.type==='unary'&&vector(ast.child)||ast.type==='binary'&&(vector(ast.left)||vector(ast.right))||ast.type==='function'&&ast.name==='ABS'&&vector(ast.child);
  const checkNumber=v=>{if(!finite(v)||Math.abs(v)>1e100||v!==0&&Math.abs(v)<1e-100)throw Error('Extreme numeric values require the Studio calculation engine');return v};
  function rowTerm(ast,r){
   if(ast.type==='number')return {expr:numericLiteral(checkNumber(ast.value)),refs:[]};
   if(ast.type==='column')return {expr:excelColumn(sourceColumn.get(ast.index))+r,refs:[ast.index]};
   if(ast.type==='unary'){const term=rowTerm(ast.child,r);return {expr:'('+ast.op+term.expr+')',refs:term.refs}}
   if(ast.type==='binary'){const a=rowTerm(ast.left,r),b=rowTerm(ast.right,r);return {expr:'('+a.expr+ast.op+b.expr+')',refs:[...new Set([...a.refs,...b.refs])]}}
   if(ast.type==='function'&&ast.name==='ABS'){const term=rowTerm(ast.child,r);return {expr:'ABS('+term.expr+')',refs:term.refs}}
   throw Error('Nested aggregate inside row arithmetic is audit-only');
  }
  function rowValue(ast,row){
   if(ast.type==='number')return ast.value;if(ast.type==='column')return finite(row[ast.index])?row[ast.index]:null;
   if(ast.type==='unary'){const a=rowValue(ast.child,row);return finite(a)?ast.op==='-'?-a:a:null}
   if(ast.type==='function'&&ast.name==='ABS'){const a=rowValue(ast.child,row);return finite(a)?Math.abs(a):null}
   if(ast.type==='binary'){const a=rowValue(ast.left,row),b=rowValue(ast.right,row);if(!finite(a)||!finite(b)||ast.op==='/'&&b===0)return null;const v=ast.op==='+'?a+b:ast.op==='-'?a-b:ast.op==='*'?a*b:a/b;return finite(v)?v:null}
   return null;
  }
  function calcStep(label,formula,ast){
   if(++step>128)throw Error('Calculation exceeds workbook helper limit');const r=stepsStart+step;
   const cached=MetricFormulas.calculate({ast,references:refs},project.rows,{completeRows}).value;
   if(cached!==null)checkNumber(cached);place(r,1,label);place(r,2,formulaCell(formula,cached));return 'B'+r;
  }
  const numericIf=(values,expression)=>'IF('+ (values.length===1?'ISNUMBER('+values[0]+')':'AND('+values.map(c=>'ISNUMBER('+c+')').join(',')+')') +',IFERROR('+expression+',""),"")';
  function scalar(ast){
   if(ast.type==='number')return calcStep('Constant',numericLiteral(checkNumber(ast.value)),ast);
   if(ast.type==='unary'){const a=scalar(ast.child);return calcStep('Unary '+ast.op,numericIf([a],ast.op+a),ast)}
   if(ast.type==='binary'){const a=scalar(ast.left),b=scalar(ast.right);return calcStep('Arithmetic '+ast.op,numericIf([a,b],a+ast.op+b),ast)}
   if(ast.type!=='function')throw Error('Unsupported scalar expression');
   const method=ast.name;
   if(method==='ABS'){const a=scalar(ast.child);return calcStep('ABS',numericIf([a],'ABS('+a+')'),ast)}
   if(!vector(ast.child)){
    const a=scalar(ast.child),expr=method==='COUNT'?'IF(ISNUMBER('+a+'),1,0)':method==='PREVIOUS'?'""':numericIf([a],a);
    return calcStep(method,expr,ast);
   }
   if(++helperIndex>32)throw Error('Too many per-row calculation terms for one workbook');
   const c=provenance+helperIndex,col=excelColumn(c);place(header,c,method+' term '+helperIndex);
   if(!rowCount)return calcStep(method,method==='COUNT'?'0':'""',ast);
   for(const [i,row] of rawRows.entries()){
    const r=start+i,term=rowTerm(ast.child,r),needed=completeRows?globalRefs:term.refs,valid=needed.every(index=>finite(row[index]));
    const cached=valid?rowValue(ast.child,row):null;if(cached!==null)checkNumber(cached);
    place(r,c,formulaCell('IF('+guard(needed,r)+',IFERROR('+term.expr+',""),"")',cached));
   }
   const range=col+start+':'+col+(start+rowCount-1),excel=method==='AVG'?'AVERAGE':method;
   let expr;if(method==='COUNT')expr='COUNT('+range+')';
   else if(['FIRST','LAST','PREVIOUS'].includes(method)){
    const index=method==='FIRST'?0:method==='LAST'?rowCount-1:rowCount-2;
    expr=index<0?'""':numericIf([col+(start+index)],col+(start+index));
   }else if(['SUM','AVG','AVERAGE','MIN','MAX','MEDIAN'].includes(method))expr='IF(COUNT('+range+')=0,"",IFERROR('+excel+'('+range+'),""))';
   else throw Error('Unsupported workbook aggregation');
   return calcStep(method,expr,ast);
  }
  let status;
  try{
   for(const row of rawRows)for(const ref of refs)if(finite(row[ref.index]))checkNumber(row[ref.index]);
   if(result.error)throw Error(result.error);
   const output=scalar(plan.ast);place(stepsStart,1,'Calculation steps');place(stepsStart,2,'Excel result');place(11,2,formulaCell(numericIf([output],output),result.value));
   for(const args of pending)set(...args);
   status='Excel formulas included with cached Studio values; designed to recalculate in Excel independently of PowerPoint slides.';
   set(12,2,status);return {rows,live:true,status,headers:new Set([1,header,stepsStart]),metric:true};
  }catch(error){status='Audit only: '+String(error.message||error)+'. Original formula and verified inputs retained.';set(12,2,status);return {rows,live:false,status,headers:new Set([1,header]),metric:true}}
 }
 function workbookSheet(sheet){
  const xmlRows=[];let max=1;
  for(const [i,row] of sheet.rows.entries()){
   if(!row)continue;max=Math.max(max,row.length);const cells=[];
   for(const [j,value] of row.entries()){
    if(value===null||value===undefined)continue;const name=excelColumn(j+1)+(i+1),wrap=typeof value==='string'&&(value.length>60||value.includes('\n')),style=sheet.headers.has(i+1)?' s="1"':wrap?' s="2"':'';
    if(value&&typeof value==='object'&&Object.hasOwn(value,'formula')){
     const cached=value.value,number=finite(cached),type=number?'':' t="str"';
     cells.push('<c r="'+name+'"'+style+type+'><f>'+xmlText(value.formula)+'</f><v>'+(number?String(cached):xmlText(cached??''))+'</v></c>');
    }else if(finite(value))cells.push('<c r="'+name+'"'+style+'><v>'+String(value)+'</v></c>');
    else cells.push('<c r="'+name+'"'+style+' t="inlineStr"><is><t xml:space="preserve">'+xmlText(value)+'</t></is></c>');
   }
   if(cells.length){const long=row.some(value=>typeof value==='string'&&(value.length>60||value.includes('\n')));xmlRows.push('<row r="'+(i+1)+'"'+(long?' ht="48" customHeight="1"':'')+'>'+cells.join('')+'</row>')}
  }
  const widths=sheet.metric?[43,56]:[28,24,18,20,18,24,65,32,40,50,18,65];
  const cols=Array.from({length:max},(_,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+(widths[i]||24)+'" customWidth="1"/>').join('');
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:'+excelColumn(max)+Math.max(1,sheet.rows.length)+'"/><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>'+cols+'</cols><sheetData>'+xmlRows.join('')+'</sheetData></worksheet>';
 }
 async function metricAuditWorkbook(slides,title){
  holdExecutiveSummary(slides);
  const records=formulaRecords(slides),sheets=[],overview=[['Formula metric audit',title],['PowerPoint limitation','Calculated numbers are editable text snapshots. This workbook is separate and not linked to slides.'],['Calculation policy','Verified Studio values are cached. Excel formulas are provided where supported; audit-only entries retain original expression and inputs without pretending to recalculate.'],[],['Slide','Metric','PowerPoint display','Verified Studio numeric value','Complete rows','Calculation policy','Original Chartform formula','Source','Source note','Source links','Workbook sheet','Excel recalculation']];
  let cells=0,textUnits=0;
  for(const [i,record] of records.entries()){
   const sheet=metricAuditSheet(record),name='Metric '+String(i+1).padStart(2,'0');
   cells+=sheet.rows.reduce((n,r)=>n+(r?.length||0),0);if(cells>auditMaxCells)throw Error('The metric audit exceeds '+auditMaxCells.toLocaleString('en')+' workbook cells. Use a smaller deck.');
   textUnits+=sheet.rows.reduce((n,r)=>n+(r||[]).reduce((sum,value)=>sum+(typeof value==='string'?value.length:typeof value?.formula==='string'?value.formula.length:0),0),0);if(textUnits>auditMaxText)throw Error('Metric audit text or source evidence exceeds the workbook size limit. Use a smaller deck.');
   sheets.push({...sheet,name});overview.push([record.number+' · '+record.slide,record.block.title||'Metric',record.visible,record.result.value,record.result.used+' of '+record.result.total,record.block.completeRows!==false?'Complete rows':'Per-expression values',record.block.formula,record.source,record.sourceNote,record.sourceLinks,name,sheet.live?'Excel formulas included (not slide-linked)':sheet.status]);
  }
  sheets.unshift({name:'Overview',rows:overview,headers:new Set([1,5])});
  await loadLibrary(sources.pptxSrc,()=>window.PptxGenJS);const zip=new window.JSZip();
  const declaration='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',pkg='http://schemas.openxmlformats.org/package/2006/relationships',office='http://schemas.openxmlformats.org/officeDocument/2006/relationships',main='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  zip.file('[Content_Types].xml',declaration+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+sheets.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>');
  zip.file('_rels/.rels',declaration+'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+office+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  zip.file('xl/workbook.xml',declaration+'<workbook xmlns="'+main+'" xmlns:r="'+office+'"><bookViews><workbookView/></bookViews><sheets>'+sheets.map((s,i)=>'<sheet name="'+xmlText(s.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets><calcPr calcId="191029" calcMode="auto" fullCalcOnLoad="1" forceFullCalc="1"/></workbook>');
  zip.file('xl/_rels/workbook.xml.rels',declaration+'<Relationships xmlns="'+pkg+'">'+sheets.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+office+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'<Relationship Id="rId'+(sheets.length+1)+'" Type="'+office+'/styles" Target="styles.xml"/></Relationships>');
  zip.file('xl/styles.xml',declaration+'<styleSheet xmlns="'+main+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
  for(const [i,sheet] of sheets.entries())zip.file('xl/worksheets/sheet'+(i+1)+'.xml',workbookSheet(sheet));
  return new Blob([await zip.generateAsync({type:'uint8array',compression:'DEFLATE'})],{type:auditMime});
 }

 // Paint each slide onto its corresponding PDF page.
 async function pdf(slides, title, renderPng) {
  holdExecutiveSummary(slides);holdExactFollowUpTable(slides);
  const JsPDF = await loadLibrary(sources.pdfSrc, () => window.jspdf?.jsPDF);
  // PDF points and PowerPoint inches refer to the same physical page.
  const sizeOf=slide=>slide.project?.projectKind==='infographic'?{width:slide.width*.75,height:slide.height*.75}:{width:powerPointSize.width*72,height:powerPointSize.height*72};
  const orientation=page=>page.width>=page.height?'landscape':'portrait';
  const first=sizeOf(slides[0]);
  const document = new JsPDF({unit:'pt',format:[first.width,first.height],orientation:orientation(first),compress:true});
  document.setProperties({title, creator:'Chartform'});
  for (const [index,slide] of slides.entries()) {
   const page=sizeOf(slide);
   if (index) document.addPage([page.width,page.height],orientation(page));
   if (/^#[0-9a-f]{6}$/i.test(slide.background)) {
    document.setFillColor(slide.background);
    document.rect(0,0,page.width,page.height,'F');
   }
   const {x,y,w,h}=fitSlide(slide,page);
   const image=await renderPng(slide.svg,3);
   document.addImage(new Uint8Array(await image.arrayBuffer()),'PNG',x,y,w,h);
   const f=slide.folio;
   if(f){
    document.setTextColor(f.color);document.setFontSize(11);
    document.text(f.text,f.position==='center'?page.width/2:f.position==='left'?16:page.width-16,page.height-13,{align:f.position});
   }
  }
  return document.output('blob');
 }

 window.ChartformDeckExport = {powerPoint, powerPointPercentFraction, pdf, exportReview, metricAuditWorkbook};
})();
