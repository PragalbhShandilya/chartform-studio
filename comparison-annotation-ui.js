// UI-independent local owner adapter and SVG decoration for one exact two-mark binding.
(function(root){
'use strict';
const core=typeof module==='object'&&module.exports?require('./comparison-annotation.js'):root.ChartformComparisonAnnotation;
const nonempty=v=>Array.isArray(v)?v.length>0:v&&typeof v==='object'?Object.keys(v).length>0:!!v;
const plain=v=>v===null||typeof v==='undefined'||typeof v==='string';
const auto=v=>v==null||v==='';
const eligible=p=>!!p&&['bar','line'].includes(p.type)&&!p.infographic&&!p._panelRowOrder&&!p._panelColumns&&!p._fluidPanel&&!p.usesActiveChartRows&&p.complete!==false&&
 !p.skipPresentation&&!p.comparisonIdentityConflict&&!p.comparisonFiltered&&!p._comparisonDraft&&p.motion==='none'&&!p.columnDepth&&!p.comboSecondaryAxis&&!p.queryAudit&&!p.referenceImage&&
 !p.aiComposition&&!p.keepInk&&!p.activeRules&&!nonempty(p.colourRules)&&!nonempty(p.categoryOrder)&&!nonempty(p.chartFrame)&&!nonempty(p.partEdits)&&!nonempty(p.slideOrder)&&
 !nonempty(p.overlays)&&!nonempty(p.markers)&&!p.readout?.enabled&&!p.showBases&&!p.fitMarks&&!p.signMarks&&!nonempty(p.changeBadges)&&
 !nonempty(p.elementPositions)&&!nonempty(p.hiddenLegends)&&!nonempty(p.detachedLegends)&&p.showXAxis!==false&&p.showYAxis!==false&&
 [p.valueMin,p.valueMax,p.xMin,p.xMax,p.secondaryMin,p.secondaryMax].every(auto)&&(p.type==='bar'||p.points===true)&&
 typeof p.yTitle==='string'&&p.yTitle.length>0&&p.yTitle===p.yTitle.trim()&&p.yTitle.length<=48&&
 Array.isArray(p.headers)&&Array.isArray(p.rows)&&p.rows.length>=2&&p.rows.length<=500&&(!Object.hasOwn(p,'rowCount')||p.rowCount===p.rows.length);
const occupied=p=>p?.comparisonAnnotation!=null;
const validId=v=>typeof v==='string'&&/^chart:[a-z0-9_-]{1,64}$/.test(v);
function source(p,basis,id,revision=1){
 const ok=eligible(p);
 return {chartId:id,revision,type:p.type,scope:'shared',complete:ok,rowCount:p.rows.length,visible:!p.skipPresentation,static:p.motion==='none',singleAxis:!p.comboSecondaryAxis,filtered:!!p.comparisonFiltered,visualOrder:p.categoryOrder?.length?'custom':'stored',headers:p.headers,rows:p.rows,basis:{...basis,axisLabel:p.yTitle}};
}
function evaluation(p){
 if(!occupied(p))return {status:'not-bound'};
 if(!eligible(p)||!validId(p.comparisonChartId)||!plain(p.source)||p.comparisonAnnotationSource!==(p.source??''))return {status:'unavailable',reason:'unsupported-chart-or-source'};
 try{return core.evaluate(source(p,p.comparisonAnnotation.basis,p.comparisonChartId),p.comparisonAnnotation)}
 catch{return {status:'unavailable',reason:'invalid-binding'}}
}
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function anchorKey(p){return p.rowIndex+':'+p.seriesIndex}
function bracket(result,marks,plot,ink){
 if(result.status!=='available')return '';
 const e=result.renderEvidence,a=marks.get(anchorKey(e.from)),b=marks.get(anchorKey(e.to));
 if(!a||!b||![a.x,a.y,b.x,b.y,plot.left,plot.right,plot.top,plot.bottom].every(Number.isFinite))return '';
 if(a.x<plot.left||a.x>plot.right||b.x<plot.left||b.x>plot.right||a.y<plot.top-.01||a.y>plot.bottom+.01||b.y<plot.top-.01||b.y>plot.bottom+.01||Math.abs(a.x-b.x)<12)return '';
 const y=plot.top-20,center=(a.x+b.x)/2;
 // Fixed band was already reserved by the real renderer. Use the actual mark
 // centers/endpoints and never infer positions from rows or old pixels.
 const text=e.plainTextLabel;
 if(text.length>68||plot.right-plot.left<260)return '';
 const half=Array.from(text).length*6+7;if(half*2>plot.right-plot.left)return '';
 const lx=Math.max(plot.left+half,Math.min(plot.right-half,center));
 return '<g data-bound-comparison="available" pointer-events="none" role="img" aria-label="'+esc(e.from.category+' to '+e.to.category+' · '+text)+'" fill="'+ink+'">'+
  '<title>'+esc(e.from.category+' → '+e.to.category+' · '+e.basis.seriesHeader+' · '+text)+'</title>'+
  '<path d="M'+a.x+' '+a.y+'V'+y+'H'+b.x+'V'+b.y+'" fill="none" stroke="'+ink+'" stroke-width="1.2" stroke-opacity=".75" stroke-dasharray="3 3"/>'+
  '<circle cx="'+a.x+'" cy="'+a.y+'" r="3.5" fill="'+ink+'"/><circle cx="'+b.x+'" cy="'+b.y+'" r="3.5" fill="'+ink+'"/>'+
  '<text x="'+lx+'" y="'+(y-6)+'" font-size="12" font-weight="650" text-anchor="middle">'+esc(text)+'</text></g>';
}
const bandHeight=44;
function footer(markup,p,result){
 if(!occupied(p))return markup;
 const active=markup.includes('<g data-bound-comparison="available" ')&&result.status==='available';
 const opening=markup.match(/^<svg\b[^>]*>/)?.[0],h=opening?.match(/\bheight="(\d+(?:\.\d+)?)"/),v=opening?.match(/\bviewBox="0 0 820 (\d+(?:\.\d+)?)"/);
 if(!h||!v||Number(h[1])!==Number(v[1]))return markup;
 const height=Number(h[1]),end=markup.lastIndexOf('</svg>');
 if(end<0||!Number.isFinite(height))return markup;
 const bg=/^#[0-9a-f]{6}$/i.test(p.background)?p.background:'#ffffff';
 const dark=parseInt(bg.slice(1,3),16)*.299+parseInt(bg.slice(3,5),16)*.587+parseInt(bg.slice(5,7),16)*.114<128;
 const ink=dark?'#fff':'#24283b';
 const basis=active?result.renderEvidence.basis:null;
 const descriptor=active?result.renderEvidence.from.category+' → '+result.renderEvidence.to.category+' · '+basis.seriesHeader+' · Declared '+basis.measure+' / '+basis.unit+(basis.scale!==1?' × '+basis.scale.toLocaleString('en-US'):''):'Comparison unavailable — review the current points and chart.';
 const short=t=>{const chars=Array.from(t);return chars.length>60?chars.slice(0,59).join('')+'…':t};
 const primary=active?result.renderEvidence.from.category+' → '+result.renderEvidence.to.category+' · '+basis.seriesHeader:descriptor;
 const basisText=active?'Declared '+basis.measure+' / '+basis.unit+(basis.scale!==1?' × '+basis.scale.toLocaleString('en-US'):''):'';
 const text=short(primary),secondary=short(basisText);
 const replacement=opening.replace(h[0],'height="'+(height+bandHeight)+'"').replace(v[0],'viewBox="0 0 820 '+(height+bandHeight)+'"');
 return replacement+markup.slice(opening.length,end)+'<g data-comparison-footer="'+(active?'available':'unavailable')+'" pointer-events="none"><rect x="0" y="'+height+'" width="820" height="'+bandHeight+'" fill="'+(p.transparentBackground?'none':bg)+'"/><title>'+esc(descriptor)+'</title><text x="410" y="'+(height+(active?16:25))+'" fill="'+ink+'" font-size="12" text-anchor="middle">'+esc(text)+'</text>'+(active?'<text x="410" y="'+(height+33)+'" fill="'+ink+'" font-size="11" text-anchor="middle">'+esc(secondary)+'</text>':'')+'</g>'+markup.slice(end);
}
const api=Object.freeze({eligible,occupied,source,evaluation,bracket,footer,bandHeight});
if(typeof module==='object'&&module.exports)module.exports=api;else root.ChartformComparisonAnnotationUI=api;
})(globalThis);
