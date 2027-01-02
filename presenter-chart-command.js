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
// Resolve only literal slide labels. No source joins, web requests or new values
// are authorized here. A short follow-up inherits only this slide's last intent.
function answer(p,input,last=null){
 if(typeof input!=='string'||input.length>120||/[;\r\n]/.test(input)||!Array.isArray(p?.rows)||!p.rows.length||!p.headers?.length)return null;
 const rows=p.rows,series=p.headers.slice(1),category=p.headers[0];
 if(!series.length||p.labelColumn!==0||!rows.every(r=>r.length===p.headers.length&&clean(r[0])&&r.slice(1).every(finite)))return null;
 const simple=s=>norm(s).replace(/\s*\(%\)$/,'').trim();
 const metric=series.length===1?series[0]:p.yTitle||'';
 const pct=/\(\s*%\s*\)$/.test(metric),fmt=v=>String(v)+(pct?'%':'');
 const names=new Map(),months='january february march april may june july august september october november december'.split(' ');
 function add(label,axis,i){
  const key=norm(label);if(names.has(key))return false;
  names.set(key,{axis,i});return true
 }
 for(const [i,r] of rows.entries())if(!add(r[0],'row',i))return null;
 if(norm(category)==='month')for(const [i,r] of rows.entries()){
  const m=months.find(x=>x.slice(0,3)===norm(r[0])||x===norm(r[0]));
  if(m&&m.length>3&&!add(m===norm(r[0])?m.slice(0,3):m,'row',i))return null
 }
 if(series.length>1)for(const [i,h] of series.entries())if(!clean(h)||!add(h,'col',i+1))return null;
 let q=norm(input.trim()).replace(/[?.!]+$/,'').replace(/^(?:please |can you |could you )/,'');
 const follow=/^(?:and |what about |how about )/.test(q)||last?.pending;
 const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const labelsRE=new RegExp('(?<![\\p{L}\\d.])(?:'+[...names.keys()].sort((a,b)=>b.length-a.length).map(escape).join('|')+')(?![\\p{L}\\d.])','gu');
 let rr=[],cc=[];
 q=q.replace(labelsRE,key=>{const {axis,i}=names.get(key);(axis==='row'?rr:cc).push(i);return ' '});
 for(const word of [metric,category])if(word&&simple(word))q=q.replace(new RegExp('(?<!\\w)'+escape(simple(word))+'(?!\\w)','gu'),' ');
 q=q.replace(/\s+/g,' ').trim();
 const low=/\b(lowest|worst|minimum|smallest|low|trough)\b/.test(q),high=/\b(highest|best|maximum|largest|peak|high)\b/.test(q);
 const decline=/\b(drop|dropped|decline|declined|fell|lost|fall|decrease)\b/.test(q);
 const gain=/\b(gain|gained|increase|increased|rose|improved|rise)\b/.test(q);
 if(low&&high||decline&&gain||/\b(why|cause|average|total|percent change|growth rate|forecast|except|exclude|not|since|before|after|relative|percentage change)\b/.test(q))return null;
 // Reject unmatched qualifiers, including unknown years, filters and metrics.
 if(q.replace(/\b(what|which|when|how|much|did|does|do|was|is|were|are|had|has|the|a|in|on|for|of|it|our|at|to|by|with|between|from|vs|versus|and|about|show|me|tell|give|compare|compared|difference|change|changed|point|points|percentage|score|rate|result|value|year|years|highest|lowest|worst|best|maximum|minimum|smallest|largest|peak|high|low|trough|drop|dropped|decline|declined|fell|lost|fall|decrease|gain|gained|increase|increased|rose|improved|rise|most|biggest|ground)\b/g,'').replace(/[\s,]/g,''))return null;
 let kind=low?'min':high?'max':'point';
 if(follow&&last&&!low&&!high&&!decline&&!gain){
  if(cc.length&&!rr.length){rr=last.rr;kind=last.kind}
  if(rr.length&&!cc.length){cc=last.cc;kind='point'}
 }
 if(series.length===1)cc=[1];
 const result=text=>({text,context:{kind,rr,cc}});
 const clarify=text=>({text,context:{kind,rr,cc,pending:true}});
 if(rr.length>2||cc.length>2||rr.length===2&&cc.length===2)return null;
 if(!q&&!rr.length&&!cc.length)return null;
 if(!cc.length)return clarify('Which series should I use — '+series.join(', ')+'?');
 // A common annual metric can be compared across years. Never subtract unrelated columns.
 if(cc.length===2&&(!metric.trim()||cc[0]===cc[1]||!cc.every(i=>/^\d{4}$/.test(series[i-1]))))return clarify('I need two distinct years for the same metric and unit.');
 const col=cc[0],suffix=series.length>1?' in '+series[col-1]:'';
 const compare=(a,b,start,end)=>{
  const diff=b-a,amount=Math.abs(diff);
  if(!Number.isFinite(diff))return null;
  const delta=diff===0?'no change':(diff>0?'up ':'down ')+String(+amount.toPrecision(12))+(pct?' percentage points':'');
  return result(start+' → '+end+': '+fmt(a)+' → '+fmt(b)+', '+delta+'.')
 };
 if(cc.length===2&&!rr.length&&(decline||gain)&&/\b(most|biggest|largest|greatest)\b/.test(q)){
  const changes=rows.map(r=>r[cc[1]]-r[col]),edge=(decline?Math.min:Math.max)(...changes);
  if(decline?edge>=0:edge<=0)return result('No category '+(decline?'declined':'increased')+' between those series.');
  const winners=rows.filter((r,i)=>changes[i]===edge);
  if(winners.length>1)return result(winners.map(r=>r[0]).join(', ')+' tied for the largest '+(decline?'drop':'gain')+'.');
  return compare(winners[0][col],winners[0][cc[1]],winners.map(r=>r[0]).join(', ')+' · '+series[col-1],series[cc[1]-1])
 }
 if((low||high)&&(decline||gain))return null;
 if(kind==='min'||kind==='max'){
  if(rr.length||cc.length!==1)return null;
  const edge=(kind==='min'?Math.min:Math.max)(...rows.map(r=>r[col]));
  return result(rows.filter(r=>r[col]===edge).map(r=>r[0]).join(', ')+' had the '+(kind==='min'?'lowest':'highest')+' '+(metric.replace(/\s*\(%\)$/,'')||'value')+suffix+' at '+fmt(edge)+'.')
 }
 if(!rr.length&&cc.length===2)return clarify('Which '+norm(category)+' should I compare?');
 if(!rr.length)return null;
 const r=rows[rr[0]];
 if(rr.length===2){const other=rows[rr[1]];return compare(r[col],other[col],r[0]+suffix,other[0]+suffix)}
 if(cc.length===2)return compare(r[col],r[cc[1]],r[0]+' · '+series[col-1],series[cc[1]-1]);
 if(decline||gain||/\b(compare|between|difference|change|changed|vs|versus)\b/.test(q))return clarify('Which other '+norm(category)+' should I compare it with?');
 return result(r[0]+suffix+': '+fmt(r[col])+'.')
}
// A survey average is a response-weighted statistic. Accept a single plain
// CSV only when every response agrees with its rating and every group agrees
// with the slide at two decimals. Never average rounded subgroup percentages.
// Filters are literal values in one reviewed survey dimension. Unknown
// columns and ambiguous matches never fall back to the unfiltered cohort.
function surveyRequest(input,last){
 const q=norm(input.trim()).replace(/[?.!]+$/,'').replace(/^(?:please |can you |could you )/,'');
 const follow=last?.survey&&q.match(/^(?:and |what about |how about )?(\d{4})$/);
 if(follow)return {...last,year:follow[1]};
 const year=q.match(/\b(\d{4})$/)?.[1],base=year?q.replace(/(?: in| for)? \d{4}$/,''):q;
 const stem=base.replace(/^(?:(?:what(?:'s| is| was| were)|show me|calculate|give me|tell me) )?(?:the )?/,'');
 const count=stem.match(/^how many (?:([\p{L} -]+?) )?(?:survey )?(?:responses|respondents|ratings|answers)(?: (?:were there|did we (?:get|receive)))?(?: (?:for|from|on) ([\p{L} -]+))?$/u);
 if(count&&!(count[1]&&count[2]))return {survey:true,year,measure:'count',filter:count[1]||count[2]||''};
 const m=stem.match(/^(?:(?:average|mean)(?: of)? (?:all |the )?(?:survey |customer )?(scores?|ratings?|csat)|(?:overall )?(csat))(?: (?:for|among|on) ([\p{L} -]+))?$/u);
 return m?{survey:true,year,measure:(m[1]||m[2])==='csat'?'rate':'rating',filter:m[3]||''}:null
}
function surveyAverage(p,text,year,filter=''){
 if(!/^csat \(%\)$/i.test(p.yTitle)||typeof text!=='string'||text.length>4000000||/["\0]/.test(text))return null;
 const lines=text.replace(/^\uFEFF/,'').replace(/\r?\n$/,'').split(/\r?\n/);
 const headers=lines.shift().split(',').map(norm),index=k=>headers.indexOf(k);
 if(new Set(headers).size!==headers.length||!['year','month','rating','csat'].every(k=>index(k)>=0)||!lines.length||lines.length>50000)return null;
 const months='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
 const monthly=p.headers[0]==='Month',annual=p.headers[0]==='Year'&&p.headers[1]==='CSAT (%)';
 if(!monthly&&!annual)return null;
 const years=monthly?p.headers.slice(1):p.rows.map(r=>r[0]);
 if(!years.every(y=>/^\d{4}$/.test(y))||new Set(years).size!==years.length||year&&!years.includes(year))return null;
 const dims=['channel','issue','resolution'].filter(k=>index(k)>=0),found=new Set();
 const groups=new Map();let count=0,total=0,satisfied=0;
 for(const line of lines){
  const row=line.split(','),v=k=>row[index(k)],y=v('year'),m=v('month'),rating=v('rating');
  if(row.length!==headers.length||!years.includes(y)||!/^\d{4}-(0[1-9]|1[012])$/.test(m)||m.slice(0,4)!==y||!/^[1-5]$/.test(rating))return null;
  const hit=Number(rating)>=4?1:0;
  if(v('csat')!==String(hit*100)||index('satisfied')>=0&&v('satisfied')!==String(hit))return null;
  const key=monthly?months[Number(m.slice(-2))-1]+y:y;
  const g=groups.get(key)||{n:0,hits:0};g.n++;g.hits+=hit;groups.set(key,g);
  const matches=filter?dims.filter(k=>norm(v(k))===filter):[];
  for(const k of matches)found.add(k);
  if((!year||year===y)&&(!filter||matches.length===1)){count++;total+=Number(rating);satisfied+=hit}
 }
 for(const r of p.rows)for(let i=1;i<r.length;i++){
  const key=monthly?r[0]+p.headers[i]:r[0],g=groups.get(key);
  if(!g||Math.round(10000*g.hits/g.n)/100!==r[i])return null;
  groups.delete(key)
 }
 if(groups.size||!count||filter&&found.size!==1)return null;
 return {count,total,satisfied,average:(total/count).toFixed(2),csat:(100*satisfied/count).toFixed(2)}
}
const api=Object.freeze({surveyRequest,surveyAverage,answer,eligible,dataOnly,parse,command,labels});if(common)module.exports=api;else root.ChartformPresenterChartCommand=api;
})(globalThis);
