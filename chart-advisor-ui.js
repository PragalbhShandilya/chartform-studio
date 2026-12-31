// Narrow style/type owner adapter. The recommendation core remains read-only;
// the Studio owner separately verifies scope, renders and applies one patch.
(function(root){
'use strict';
const types=['bar','horizontal','line','pie','donut'],circular=t=>t==='pie'||t==='donut';
const nonempty=v=>Array.isArray(v)?v.length>0:v&&typeof v==='object'?Object.keys(v).length>0:!!v;
const auto=v=>v==null||v==='',text=v=>typeof v==='string',sourceText=v=>v==null||text(v);
function eligibleAppearance(p){
 return !!p&&types.includes(p.type)&&Array.isArray(p.headers)&&p.headers.length>=2&&p.headers.length<=3&&(!circular(p.type)||p.headers.length===2)&&
 Array.isArray(p.rows)&&p.rows.length>=2&&p.rows.length<=100&&p.complete!==false&&(!Object.hasOwn(p,'rowCount')||p.rowCount===p.rows.length)&&
 !p.infographic&&!p._panelRowOrder&&!p._panelColumns&&!p._fluidPanel&&!p.usesActiveChartRows&&!p.skipPresentation&&p.comparisonAnnotation==null&&!p.comparisonIdentityConflict&&!p.comparisonFiltered&&
 !p.referenceImage&&!p.aiComposition&&!p.webDataEdited&&!p.columnDepth&&!p.comboSecondaryAxis&&p.motion==='none'&&p.points===true&&typeof p.legend==='boolean'&&
 !p.keepInk&&!p.activeRules&&!p.fitMarks&&!p.signMarks&&!p.divergingProfile&&!p.readout?.enabled&&!p.showBases&&
 ![p.colourRules,p.manualInk,p.categoryOrder,p.chartFrame,p.partEdits,p.slideOrder,p.overlays,p.markers,p.changeBadges,p.elementPositions,p.hiddenLegends,p.detachedLegends,p.legendNames,p.legendPositions,p.legendStyles,p.pointColors,p.categoryColorSlots,p.motionElements,p.motionElementOrder].some(nonempty)&&
 p.showXAxis!==false&&p.showYAxis!==false&&[p.valueMin,p.valueMax,p.xMin,p.xMax,p.secondaryMin,p.secondaryMax,p.barWidth,p.chartHeight,p.roundStartAngle,p.donutHoleRatio].every(auto)&&
 ['auto',undefined].includes(p.dataLabelPosition)&&['value',undefined].includes(p.dataLabelContent)&&['none',undefined].includes(p.dataLabelRotation)&&
 ['auto',undefined].includes(p.dataLabelSize)&&['auto',undefined].includes(p.dataLabelDensity)&&['total',undefined].includes(p.donutCenterLabel)&&
 text(p.xTitle)&&text(p.yTitle)&&p.xTitle.length<=90&&p.yTitle.length<=48&&(!circular(p.type)||!p.xTitle&&!p.yTitle)&&
 [p.source,p.sourceNote,p.link].every(sourceText)
}
function eligible(p){return !p?.queryAudit&&eligibleAppearance(p)}
function source(p,id,revision){
 if(!eligible(p))throw Error('Unsupported current chart');
 return {chartId:id,revision,type:p.type,scope:'shared',complete:true,rowCount:p.rows.length,visible:true,static:true,singleAxis:true,filtered:false,visualOrder:'stored',headers:p.headers,rows:p.rows,source:{label:p.source??'',note:p.sourceNote??'',reference:p.link??''}}
}
function plan(p,type){
 if(!eligible(p)||!types.includes(type)||circular(type)&&p.headers.length!==2)return null;
 const patch={},changes=[];
 if(p.type!==type){patch.type=type;changes.push('Chart type changes; stored data and order remain unchanged.')}
 let x=p.xTitle,y=p.yTitle;
 if(circular(type)){x='';y='';if(p.xTitle||p.yTitle)changes.push('Axis titles are cleared because circular charts have no axes.');}
 else if((p.type==='horizontal')!==(type==='horizontal')&&!circular(p.type)){x=p.yTitle;y=p.xTitle;if(x!==p.xTitle||y!==p.yTitle)changes.push('Category and value axis titles swap to follow their physical axes.')}
 if(x.length>90||y.length>48)return null;
 if(x!==p.xTitle)patch.xTitle=x;if(y!==p.yTitle)patch.yTitle=y;
 if(circular(type)&&p.legend===false){patch.legend=true;changes.push('Legend turns on so circular categories are identified.')}
 if(!changes.length)changes.push('Current type and appearance are unchanged.');
 return Object.freeze({patch:Object.freeze(patch),changes:Object.freeze(changes)})
}
const api=Object.freeze({eligible,eligibleAppearance,source,plan});if(typeof module==='object'&&module.exports)module.exports=api;else root.ChartformChartAdvisorUI=api;
})(globalThis);
