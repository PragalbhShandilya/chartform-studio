// Fixed local display renderer shared by private preview and audience. No operator markup is copied.
(function(root){'use strict';
const N='http://www.w3.org/2000/svg',node=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e},svg=(tag,attrs={},t)=>{const e=document.createElementNS(N,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(t!==undefined)e.textContent=t;return e};
function chart(p){
 if(p.values.length>16)return null;
 const vertical=p.type!=='horizontal',w=640,h=330,left=105,right=615,top=26,bottom=278,span=vertical?bottom-top:right-left,lo=Math.min(0,...p.values),hi=Math.max(0,...p.values),range=hi-lo;
 if(!Number.isFinite(range)||range<0)return null;
 const position=v=>range===0?(vertical?bottom:left):vertical?bottom-(v-lo)/range*span:left+(v-lo)/range*span,zero=position(0),positions=p.values.map(position);
 if(!Number.isFinite(zero)||positions.some((x,i)=>!Number.isFinite(x)||p.values[i]!==0&&Math.abs(x-zero)<1.5))return null;
 for(let i=0;i<positions.length;i++)for(let j=0;j<i;j++)if(p.values[i]!==p.values[j]&&Math.abs(positions[i]-positions[j])<1.5)return null;
 const e=svg('svg',{viewBox:`0 0 ${w} ${h}`,role:'img','aria-label':p.type+' chart; exact table below','data-audience-plot':p.type});
 const axis=vertical?{x1:left,y1:zero,x2:right,y2:zero}:{x1:zero,y1:top,x2:zero,y2:bottom};e.append(svg('line',{...axis,stroke:'#9ca9bd','stroke-width':1.5,'data-zero-baseline':''}));
 const step=(vertical?right-left:bottom-top)/p.values.length,points=[];
 if(p.labels.some(label=>Array.from(label).length*12>(vertical?step-4:left-14)))return null;
 p.values.forEach((v,i)=>{const a=vertical?left+step*(i+.5):top+step*(i+.5),b=positions[i],g=svg('g',{'data-audience-index':i});
  if(p.type==='line'){points.push(`${a},${b}`);g.append(svg('circle',{cx:a,cy:b,r:4,fill:'#36c4bc'}));}
  else if(v===0){g.append(svg('line',vertical?{x1:a-8,y1:zero,x2:a+8,y2:zero,stroke:'#36c4bc','stroke-width':2,'data-zero-mark':''}:{x1:zero,y1:a-8,x2:zero,y2:a+8,stroke:'#36c4bc','stroke-width':2,'data-zero-mark':''}));}
  else{const extent=Math.abs(b-zero),thick=Math.min(step*.56,42);g.append(svg('rect',vertical?{x:a-thick/2,y:Math.min(b,zero),width:thick,height:extent,fill:v<0?'#d58d65':'#36c4bc'}:{x:Math.min(b,zero),y:a-thick/2,width:extent,height:thick,fill:v<0?'#d58d65':'#36c4bc'}));}
  const label=p.labels[i];g.append(svg('text',vertical?{x:a,y:bottom+18,'text-anchor':'middle',fill:'#dce4ef','font-size':11}:{x:left-7,y:a+4,'text-anchor':'end',fill:'#dce4ef','font-size':11},label));e.append(g)
 });
 if(points.length)e.insertBefore(svg('polyline',{points:points.join(' '),fill:'none',stroke:'#36c4bc','stroke-width':2}),e.children[1]);
 return e;
}
function basisText(basis){return basis==='mapped'?'Mapped worksheet basis · source truth not independently verified':'User-declared basis · source truth not independently verified'}
function textTable(headers,rows){const table=node('table'),head=node('thead'),hr=node('tr');for(const label of headers){const h=node('th',label);h.scope='col';hr.append(h)}head.append(hr);table.append(head);const body=node('tbody');for(const values of rows){const row=node('tr');for(const v of values)row.append(node('td',String(v)));body.append(row)}table.append(body);return table}
function advancedText(fragment,p){
 if(p.kind==='comparison'){
  const context=[p.measure,p.geography,p.period].filter(v=>v!==null).join(' · ');
  const title=p.mode==='geography'?'Geography comparison':p.mode==='period'?'Reporting period comparison':'Metric comparison';
  fragment.append(node('h2',title),node('p',context),textTable(['Operand','Label','Exact value'],[['A',p.left.label,p.left.exactValue],['B',p.right.label,p.right.exactValue]]),node('p','A − B'),node('strong',p.difference),node('p',p.unit+' × '+p.scale));
  if(p.percentage!==null){const v=p.percentage;fragment.append(node('p','Percentage relative to B · '+v.baseline),node('strong',(v.approximate?'≈ ':'')+v.displayValue+'%'),node('p','Exact percentage: '+v.exactNumerator+' / '+v.exactDenominator+'% · '+v.direction+' direction'))}
 }else{
  const grouped=p.mode==='grouped';fragment.append(node('h2',p.measure+' · '+p.period),node('p',grouped?'Grouped totals · first source occurrence order':'Geography breakdown · source order'),node('p',p.unit+' × '+p.scale),textTable(grouped?['Geography','Exact total','Rows']:['Geography','Exact value'],p.rows.map(r=>grouped?[r.label,r.exactValue,r.contributingRows]:[r.label,r.exactValue])));
 }
 fragment.append(node('p',basisText(p.basis)))
}
function scopedText(fragment,p){
 if(p.kind==='two-filter'){
  fragment.append(node('h2',p.measure+' · '+p.geography),node('p',p.secondField+': '+p.secondLabel+' · '+p.period),node('strong',p.exactValue),node('p',p.unit+' × '+p.scale));
 }else{
  fragment.append(node('h2',p.measure+' · '+p.period),node('p',p.mode==='highest'?'Highest value':'Lowest value'),node('strong',p.exactValue),node('p',p.unit+' × '+p.scale),node('p',p.winners.length>1?'All tied geographies · source order':'Geography'),textTable(['Geography','Exact value'],p.winners.map(r=>[r.label,r.exactValue])));
 }
 fragment.append(node('p',basisText(p.basis)))
}
function literalSeriesText(fragment,p,core){
 fragment.append(node('h2',p.measure+' · '+p.geography),node('p','Worksheet order, not chronological'),node('p',p.unit+' × '+p.scale));
 // Geometry comes only from the fixed local display projection, never the operator's SVG.
 const g=core.plotLiteralSeries(p);if(g){
  const chart=svg('svg',{viewBox:`0 0 ${g.width} ${g.height}`,role:'img','aria-label':'Categorical line in worksheet order, not chronological; exact table below','data-audience-plot':'literal-series'});
  chart.append(svg('line',{x1:g.left,y1:g.zero,x2:g.right,y2:g.zero,stroke:'#9ca9bd','stroke-width':1.5,'data-zero-baseline':''}));
  chart.append(svg('polyline',{points:g.points.map(o=>`${o.x},${o.y}`).join(' '),fill:'none',stroke:'#36c4bc','stroke-width':2}));
  g.points.forEach((o,i)=>{const group=svg('g',{'data-audience-index':i});group.append(svg('circle',{cx:o.x,cy:o.y,r:4,fill:'#36c4bc'}),svg('text',{x:o.x,y:g.bottom+18,'text-anchor':'middle',fill:'#dce4ef','font-size':11},p.rows[i].label));chart.append(group)});
  fragment.append(chart);
 }else fragment.append(node('p','Exact table only · chart geometry would be unreliable.'));
 fragment.append(textTable(['Literal period','Exact value'],p.rows.map(r=>[r.label,r.exactValue])),node('p',basisText(p.basis)));
}
function groupedBarText(fragment,p,core){
 fragment.append(node('h2',p.measure+' · '+p.period),node('p','Grouped totals · first source occurrence order'),node('p',p.unit+' × '+p.scale));
 const g=core.plotGroupedBar(p);if(g){const chart=svg('svg',{viewBox:`0 0 ${g.width} ${g.height}`,role:'img','aria-label':'Grouped bar in first source occurrence order; exact table below','data-audience-plot':'grouped-bar'});chart.append(svg('line',{x1:g.left,y1:g.zero,x2:g.right,y2:g.zero,stroke:'#9ca9bd','stroke-width':1.5,'data-zero-baseline':''}));g.bars.forEach((b,i)=>{const group=svg('g',{'data-audience-index':i}),r=p.rows[i];group.append(svg('rect',{x:b.x,y:b.y,width:b.width,height:b.height,fill:b.sign==='negative'?'#d58d65':'#36c4bc'}));if(b.zero)group.append(svg('line',{x1:b.center-6,y1:g.zero,x2:b.center+6,y2:g.zero,stroke:'#36c4bc','stroke-width':2,'data-zero-mark':''}));group.append(svg('text',{x:b.center,y:g.bottom+18,'text-anchor':'middle',fill:'#dce4ef','font-size':11},r.label));chart.append(group)});fragment.append(chart)}else fragment.append(node('p','Exact table only · chart geometry would be unreliable.'));
 fragment.append(textTable(['Geography','Exact total','Rows'],p.rows.map(r=>[r.label,r.exactValue,r.contributingRows])),node('p',basisText(p.basis)));
}
function crossWorkbookText(fragment,p){
 fragment.append(node('h2','Cross-workbook comparison'),node('p','Two separately selected original workbook observations'),node('p',p.unit+' × '+p.scale));
 for(const [role,o] of [['A',p.operandA],['B',p.operandB]]){fragment.append(node('h3','Operand '+role),node('p',o.metric+' · '+o.geography+' · '+o.period),node('p','Exact value: '+o.exactValue))}
 fragment.append(node('p','Signed difference A − B'),node('strong',p.difference));
 if(p.percentage!==null){const v=p.percentage;fragment.append(node('p','Percentage relative to '+v.baseline),node('strong',(v.approximate?'≈ ':'')+v.displayValue+'%'),node('p','Exact percentage: '+v.exactNumerator+' / '+v.exactDenominator+'% · '+v.direction+' direction'))}
 fragment.append(node('p','Mapped worksheet unit and scale · comparability declared by the presenter. Source truth and freshness not independently verified.'))
}
function crossWorkbookCategoryText(fragment,p){
 fragment.append(node('h2','Complete category comparison'),node('p','A · '+p.operandA.metric+' · '+p.operandA.period),node('p','B · '+p.operandB.metric+' · '+p.operandB.period),node('p',p.unit+' × '+p.scale+' · A worksheet order'),textTable(['Category','A exact','B exact','A − B'],p.rows.map(r=>[r.category,r.exactA,r.exactB,r.difference])),node('p','Mapped worksheet unit and scale · comparability declared by the presenter. Source truth and freshness not independently verified.'))
}
function linkedTemporaryText(fragment,p,core){
 fragment.append(node('h2',p.title||p.measure));if(p.subtitle)fragment.append(node('p',p.subtitle));
 fragment.append(node('p',[p.categoryAxis||p.category,p.valueAxis||p.measure].join(' · ')));
 fragment.append(node('p',p.mode==='type-only'?'Temporary chart type · stored chart values; original workbook not rechecked.':'Temporary metric · reviewed original local worksheet, declared mapped basis. Source truth and freshness not independently verified.'));
 const g=core.plotLinkedTemporary(p);if(g){const chart=svg('svg',{viewBox:`0 0 ${g.width} ${g.height}`,role:'img','aria-label':'Reviewed temporary '+p.type+' chart in category order; exact table below','data-audience-plot':'linked-temporary-'+p.type});chart.append(svg('line',{x1:g.left,y1:g.zero,x2:g.right,y2:g.zero,stroke:'#9ca9bd','stroke-width':1.5,'data-zero-baseline':''}));
 if(p.type==='line'){chart.append(svg('polyline',{points:g.points.map(o=>`${o.x},${o.y}`).join(' '),fill:'none',stroke:'#36c4bc','stroke-width':2}));g.points.forEach((o,i)=>{const group=svg('g',{'data-audience-index':i});group.append(svg('circle',{cx:o.x,cy:o.y,r:4,fill:'#36c4bc'}),svg('text',{x:o.x,y:g.bottom+18,'text-anchor':'middle',fill:'#dce4ef','font-size':11},p.rows[i].label));chart.append(group)})}
 else g.bars.forEach((b,i)=>{const group=svg('g',{'data-audience-index':i});if(b.zero)group.append(svg('line',{x1:b.center-6,y1:g.zero,x2:b.center+6,y2:g.zero,stroke:'#36c4bc','stroke-width':2,'data-zero-mark':''}));else group.append(svg('rect',{x:b.x,y:b.y,width:b.width,height:b.height,fill:b.sign==='negative'?'#d58d65':'#36c4bc'}));group.append(svg('text',{x:b.center,y:g.bottom+18,'text-anchor':'middle',fill:'#dce4ef','font-size':11},p.rows[i].label));chart.append(group)});
 fragment.append(chart)}else fragment.append(node('p','Exact table only · chart geometry would be unreliable.'));
 fragment.append(textTable([p.category,p.measure],p.rows.map(r=>[r.label,r.exactValue])));
}
// Re-render only the approved compact packet. Never copy operator geometry.
function miniReportViewText(fragment,p,core){const g=core.plotMiniReportView(p);if(!g)throw Error('Unsafe audience chart');const horizontal=p.type==='horizontal',line=p.type==='line',chart=svg('svg',{viewBox:`0 0 ${g.width} ${g.height}`,role:'img','aria-label':'Temporary reviewed '+p.type+' chart; exact values below','data-audience-plot':p.type,'data-mini-report-view':''});
 const axis=horizontal?{x1:g.zero,y1:g.top,x2:g.zero,y2:g.bottom}:{x1:g.left,y1:g.zero,x2:g.right,y2:g.zero};chart.append(svg('line',{...axis,stroke:'#9ca9bd','stroke-width':1.5,'data-zero-baseline':''}));
 if(line){chart.append(svg('polyline',{points:g.points.map(q=>`${q.x},${q.y}`).join(' '),fill:'none',stroke:'#36c4bc','stroke-width':2}));g.points.forEach(({x,y},i)=>{const group=svg('g',{'data-audience-index':i});group.append(svg('circle',{cx:x,cy:y,r:4,fill:'#36c4bc'}),svg('text',{x,y:g.bottom+18,'text-anchor':'middle',fill:'#dce4ef','font-size':11},p.rows[i].label));chart.append(group)})}
 else g.bars.forEach((b,i)=>{const group=svg('g',{'data-audience-index':i});if(b.zero)group.append(svg('line',horizontal?{x1:g.zero,y1:b.center-6,x2:g.zero,y2:b.center+6,stroke:'#36c4bc','stroke-width':2,'data-zero-mark':''}:{x1:b.center-6,y1:g.zero,x2:b.center+6,y2:g.zero,stroke:'#36c4bc','stroke-width':2,'data-zero-mark':''}));else group.append(svg('rect',{x:b.x,y:b.y,width:b.width,height:b.height,fill:b.sign==='negative'?'#d58d65':'#36c4bc'}));group.append(svg('text',horizontal?{x:g.left-7,y:b.center+4,'text-anchor':'end',fill:'#dce4ef','font-size':11}:{x:b.center,y:g.bottom+18,'text-anchor':'middle',fill:'#dce4ef','font-size':11},p.rows[i].label));chart.append(group)});
 const groups=[...chart.querySelectorAll('[data-audience-index]')];if(groups.length!==p.rows.length||groups.some((group,i)=>group.getAttribute('data-audience-index')!==String(i)||group.querySelector('text')?.textContent!==p.rows[i].label))throw Error('Incomplete approved chart');for(const [i,group]of groups.entries()){const mark=group.firstElementChild;if(line){const point=g.points[i];if(mark?.localName!=='circle'||Number(mark.getAttribute('cx'))!==point.x||Number(mark.getAttribute('cy'))!==point.y)throw Error('Bad line mark')}else{const b=g.bars[i];if(b.zero){if(mark?.localName!=='line'||!mark.hasAttribute('data-zero-mark'))throw Error('Bad zero mark')}else if(mark?.localName!=='rect'||['x','y','width','height'].some(k=>Number(mark.getAttribute(k))!==b[k]))throw Error('Bad bar mark')}}
 fragment.append(node('h2',p.metric+' by '+p.category),node('p',p.period+' · '+p.unit+' × '+p.scale),node('p','Temporary reviewed chart · user-declared basis · source order, not chronological · source truth not independently verified'),chart,textTable([p.category,p.metric],p.rows.map(r=>[r.label,r.exactValue])))}
function draw(container,payload){const core=root.ChartformPresenterAudienceCore,p=core?.validate(payload)||core?.validateAdvanced?.(payload)||core?.validateScoped?.(payload)||core?.validateSeries?.(payload)||core?.validateGroupedBar?.(payload)||core?.validateCrossWorkbook?.(payload)||core?.validateCrossWorkbookCategories?.(payload)||core?.validateLinkedTemporary?.(payload)||core?.validateMiniReportAnswer?.(payload)||core?.validateMiniReportView?.(payload);container.replaceChildren();if(!p){container.append(node('p','Audience is blank.'));return false}
 try{const fragment=document.createDocumentFragment();if(p.kind==='answer'){fragment.append(node('h2',p.measure+' · '+p.geography+' · '+p.period),node('strong',p.exactValue),node('p',p.unit+' × '+p.scale),node('p',p.basis==='mapped'?'Mapped worksheet basis · source truth not independently verified':'User-declared basis · source truth not independently verified'));}
 else if(p.kind==='mini-report-answer'){fragment.append(node('h2',p.metric+' · '+p.category+' · '+p.period),node('strong',p.exactValue),node('p',p.unit+' × '+p.scale),node('p','Reviewed report · User-declared basis · source truth not independently verified'));}
 else if(p.kind==='comparison'||p.kind==='table'){advancedText(fragment,p)}
 else if(p.kind==='two-filter'||p.kind==='extremum'){scopedText(fragment,p)}
 else if(p.kind==='literal-series'){literalSeriesText(fragment,p,core)}
 else if(p.kind==='grouped-bar'){groupedBarText(fragment,p,core)}
 else if(p.kind==='cross-workbook-comparison'){crossWorkbookText(fragment,p)}
 else if(p.kind==='cross-workbook-category-comparison'){crossWorkbookCategoryText(fragment,p)}
 else if(p.kind==='linked-temporary-chart'){linkedTemporaryText(fragment,p,core)}
 else if(p.kind==='mini-report-view'){miniReportViewText(fragment,p,core)}
 else{fragment.append(node('h2',p.title||p.measure));if(p.subtitle)fragment.append(node('p',p.subtitle));fragment.append(node('p',[p.categoryAxis||p.category,p.valueAxis||p.measure].join(' · ')));const plot=chart(p);if(plot)fragment.append(plot);else fragment.append(node('p','Exact table only · chart geometry would be unreliable.'));const table=node('table'),head=node('thead'),hr=node('tr');hr.append(node('th',p.category),node('th',p.measure));head.append(hr);table.append(head);const body=node('tbody');for(let i=0;i<p.labels.length;i++){const row=node('tr');row.append(node('td',p.labels[i]),node('td',String(p.values[i])));body.append(row)}table.append(body);fragment.append(table)}container.append(fragment);return true}catch{container.replaceChildren(node('p','Audience is blank.'));return false}
}
root.ChartformPresenterAudienceRender=Object.freeze({draw});
})(globalThis);
