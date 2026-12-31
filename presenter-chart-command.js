// Bounded local typed requests; no AI, network, or editor writes.
(function(root){
'use strict';
const common=typeof module==='object'&&!!module.exports;
const advisor=common?require('./chart-advisor-ui.js'):root.ChartformChartAdvisorUI;
const labels=Object.freeze({bar:'Column (bar)',line:'Line',horizontal:'Horizontal bar'});
const alias={'bar':'bar','column':'bar','line':'line','horizontal bar':'horizontal'};
const held=reason=>Object.freeze({status:'held',reason});
function parse(input){
 if(typeof input!=='string'||input.length>120||!/^[A-Za-z .]+$/.test(input))return null;
 const text=input.trim().toLowerCase().replace(/ +/g,' ').replace(/\.$/,'');
 const names='(horizontal bar|bar|column|line)';
 const match=new RegExp('^(?:make|change|turn) this(?: '+names+')? chart (?:into|to) (?:a |an )?'+names+' chart$').exec(text);
 const short=new RegExp('^(?:show as|switch to) (?:a |an )?'+names+' chart$').exec(text);
 return match?{from:match[1]?alias[match[1]]:null,to:alias[match[2]]}:short?{from:null,to:alias[short[1]]}:null;
}
const clean=v=>typeof v==='string'&&v.length>0&&v.length<=120&&v.trim()===v&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(v);
const norm=v=>v.normalize('NFKC').toLowerCase().replace(/\s+/g,' ');
const finite=v=>typeof v==='number'&&Number.isFinite(v)&&!Object.is(v,-0)&&Math.abs(v)<=1e100&&(v===0||Math.abs(v)>=2.2250738585072014e-308);
function eligible(p){
 try{return advisor.eligible(p)&&Object.hasOwn(labels,p.type)&&p.headers.length===2&&p.headers.every(clean)&&norm(p.headers[0])!==norm(p.headers[1])&&p.rows.every(r=>Array.isArray(r)&&r.length===2&&clean(r[0])&&finite(r[1]))&&new Set(p.rows.map(r=>norm(r[0]))).size===p.rows.length&&p.labelColumn===0&&!p.executiveSummary&&!p.executiveSummaryConfig&&!p.sourceLinks?.length&&!p.sourceRows?.length&&!p.sourceRetrievedAt&&!p.axisLabelSize&&!p.secondaryTitle&&!p.waterfallTotal&&!p.waterfallOpening&&p.comparisonFrom==null&&p.comparisonTo==null&&p.comparisonScale==='values';}catch{return false}
}
function command(master,current,input){
 try{
  if(!eligible(master)||!eligible(current))return held('unsupported-chart');
  const requested=parse(input);if(!requested)return held('unsupported-command');
  if(requested.from&&requested.from!==current.type)return held('current-type-mismatch');
  const prior=advisor.plan(master,current.type);
  if(!prior||JSON.stringify({...master,...prior.patch})!==JSON.stringify(current))return held('changed-chart');
  if(requested.to===current.type)return held('same-type');
  const plan=advisor.plan(master,requested.to);if(!plan)return held('unsupported-appearance');
  const view={...structuredClone(master),...plan.patch};
  if(!eligible(view))return held('unsupported-appearance');
  return {status:'temporary-view',view,label:labels[view.type]};
 }catch{return held('unsupported-chart')}
}
const api=Object.freeze({eligible,parse,command,labels});if(common)module.exports=api;else root.ChartformPresenterChartCommand=api;
})(globalThis);
