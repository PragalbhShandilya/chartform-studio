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
function chartShape(p){
 try{return Object.hasOwn(labels,p.type)&&p.headers.length===2&&p.headers.every(clean)&&norm(p.headers[0])!==norm(p.headers[1])&&p.rows.every(r=>Array.isArray(r)&&r.length===2&&clean(r[0])&&finite(r[1]))&&new Set(p.rows.map(r=>norm(r[0]))).size===p.rows.length&&p.labelColumn===0&&!p.executiveSummary&&!p.executiveSummaryConfig&&!p.sourceLinks?.length&&!p.sourceRows?.length&&!p.sourceRetrievedAt&&!p.axisLabelSize&&!p.secondaryTitle&&!p.waterfallTotal&&!p.waterfallOpening&&p.comparisonFrom==null&&p.comparisonTo==null&&p.comparisonScale==='values';}catch{return false}
}
function eligible(p){try{return advisor.eligible(p)&&chartShape(p)}catch{return false}}
// Data questions only: a complete, simple one-workbook materialized SUM chart.
// Audit is retained, not reinterpreted as proof of the workbook or an editable transform.
function dataOnly(p){
 try{
  if(!advisor.eligibleAppearance(p)||!chartShape(p)||p.source!=='Uploaded datasets')return false;
  const a=p.queryAudit,r=a?.recipe,t=r?.tableSources?.[0],n=p.rows.length;
  const keys=(o,expected)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).sort().join('|')===expected.split(' ').sort().join('|');
  if(!keys(a,'countRows inputRows usedRows missingMeasure missingGroup unmatched operation measure group join compare columns groups sources displayedGroups omittedGroups recipe')||!keys(r,'operation countRows measure group join compare limit type tableSources')||!keys(t,'path table fingerprint'))return false;
  if(a.operation!=='sum'||r.operation!=='sum'||a.countRows!==false||r.countRows!==false||a.join!==null||r.join!==null||a.compare!==false||r.compare!==false||r.limit!==null||r.type!==p.type||a.group!==p.headers[0]||r.group!==a.group||a.measure!==p.headers[1]||r.measure!==a.measure||!Array.isArray(r.tableSources)||r.tableSources.length!==1||typeof t.path!=='string'||!/^([^/\\]+)\.xlsx$/i.test(t.path)||!Number.isSafeInteger(t.table)||t.table<0||!/^([0-9a-f]{64})$/.test(t.fingerprint)||!Array.isArray(a.sources)||a.sources.length!==1||typeof a.sources[0]!=='string')return false;
  if(!Number.isSafeInteger(a.inputRows)||a.inputRows<n||a.inputRows>500||a.usedRows!==a.inputRows||a.missingMeasure!==0||a.missingGroup!==0||a.unmatched!==0||a.displayedGroups!==n||a.omittedGroups!==0||JSON.stringify(a.columns)!==JSON.stringify(p.headers)||!Array.isArray(a.groups)||a.groups.length!==n)return false;
  let count=0;for(let i=0;i<n;i++){const g=a.groups[i];if(!Array.isArray(g)||g.length!==2||g[0]!==p.rows[i][0]||!Number.isSafeInteger(g[1])||g[1]<1)return false;count+=g[1]}
  return count===a.usedRows;
 }catch{return false}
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
const api=Object.freeze({eligible,dataOnly,parse,command,labels});if(common)module.exports=api;else root.ChartformPresenterChartCommand=api;
})(globalThis);
