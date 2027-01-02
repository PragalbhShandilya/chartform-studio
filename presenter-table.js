// A read-only query over the complete local table. Column positions and
// filter values come from this file, never from a model or chart labels.
(function(root){
'use strict';
const key=s=>String(s??'').trim().normalize('NFKC').toLowerCase().replace(/\s+/g,' ');
const format=n=>n!==0&&Math.abs(n)<.00005?n.toExponential(3):n.toLocaleString('en-US',{maximumFractionDigits:4});
const fail=message=>{throw new Error(message)};
const operators={sum:'Sum',total:'Sum',mean:'Average',average:'Average',median:'Median',minimum:'Minimum',maximum:'Maximum',min:'Minimum',max:'Maximum',count:'Count'};
const ops=Object.keys(operators);
const edit=/^(?:please )?(?:chart|plot|graph|draw|create|make|show (?:that|it|this) as)\b/;
const rowCount=n=>n+(n===1?' row':' rows');
function wants(input,last){
 const s=key(input);
 return !!last||/\b(?:total|sum|average|mean|median|minimum|maximum|count|how many|breakdown|break down|group by|dataset columns)\b/.test(s)||edit.test(s)&&/\bby\b/.test(s)
}
function measure(rows,index,op){
 if(op==='Count')return rows.length;
 // Fixed point keeps cent totals exact. Never parse a currency, a displayed
 // percentage, a blank or an arbitrary string as a raw numeric operand.
 const numbers=rows.map(r=>{
  const raw=String(r[index]??'').trim();
  if(!/^-?\d{1,12}(?:\.\d{1,6})?$/.test(raw))fail('This group has missing or nonnumeric values. Choose a complete numeric column.');
  const [i,d='']=raw.replace(/^-/,'').split('.');
  return BigInt(i+d.padEnd(6,'0'))*(raw.startsWith('-')?-1n:1n)
 });
 let n=0n,divisor=1;
 if(op==='Median'){
  numbers.sort((a,b)=>a<b?-1:a>b?1:0);
  n=numbers[Math.floor((numbers.length-1)/2)]+numbers[Math.floor(numbers.length/2)];divisor=2
 }else if(op==='Minimum'||op==='Maximum')n=numbers.reduce((x,y)=>(op==='Minimum'?x<y:x>y)?x:y);
 else{n=numbers.reduce((a,b)=>a+b,0n);if(op==='Average')divisor=numbers.length}
 if(n>9007199254740991n||n< -9007199254740991n)fail('This calculation exceeds the supported precision.');
 return Number(n)/1000000/divisor
}
// Only explicit measurement metadata is inspected. Never infer currency from a
// region, convert units, or treat several recorded bases as interchangeable.
const unitFields=['unit','units','measurement unit','unit of measure','units of measure','uom','currency','currency code','reporting currency','measurement currency','amount currency'];
const scaleFields=['scale','unit scale','measurement scale','currency scale','multiplier','unit multiplier','basis','measurement basis','reporting basis','calculation basis'];
const fieldForm=name=>key(name).replace(/[_-]+/g,' ').replace(/\s+/g,' ');
const rateUnit=value=>/(?:%|‰|\bpercent(?:age)?\b|\b(?:basis points?|bps|ratio|rate)\b|\bper (?:share|unit|person|employee|order|customer|transaction)\b)/i.test(value);
const rateMetric=name=>/(?:%|‰|\b(?:rate|ratio|percent(?:age)?|cagr|roi|roa|roe|roic|yield)\b|\b(?:gross|net|operating|profit|ebitda) margin\b|\b(?:market|revenue|volume) share\b|\b(?:return|earnings|revenue|profit|cost) per\b|\baverage\b|\bmedian\b)/i.test(name);
function explicitBasis(columns,names,metric,selected,op){
 if(op==='Count')return '';
 const metricName=fieldForm(names[metric]);
 const specs=names.map((name,index)=>{
  const field=fieldForm(name),unit=unitFields.some(k=>field===k||field===metricName+' '+k||field===k+' '+metricName),scale=scaleFields.some(k=>field===k||field===metricName+' '+k||field===k+' '+metricName);
  return {index,unit,scale}
 }).filter(spec=>spec.index!==metric&&(spec.unit||spec.scale));
 const recorded=[];
 for(const {index,unit,scale} of specs){
  const values=new Map();
  for(const row of selected){
   const literal=String(row[index]??'').trim().normalize('NFKC');
   if(!literal)fail('The recorded '+columns[index]+' is missing for some matching rows. Filter to a complete, consistent basis.');
   // Unit and scale case can carry meaning (e.g., m versus M). Keep the
   // literal distinct unless an explicitly numeric scale is equivalent.
   let normalized=literal;
   if(scale&&!unit&&/^[+-]?\d+(?:\.\d+)?$/.test(literal)){
    const [whole,dec='']=literal.replace(/^[+-]/,'').split('.');
    normalized=(literal.startsWith('-')?'-':'')+(whole.replace(/^0+(?=\d)/,'')||'0')+(dec.replace(/0+$/,'')?'.'+dec.replace(/0+$/,''):'');
    if(normalized==='-0')normalized='0'
   }
   values.set(normalized,literal);
   if(values.size>1)fail('Matching rows have different '+columns[index]+'. Filter to one recorded unit, currency, scale or basis; no calculation or chart was produced.');
  }
  const value=[...values.values()][0];
  if(op==='Sum'&&rateUnit(value))fail('Summing rates or ratios can be misleading. Ask for an average or use counts.');
  recorded.push(columns[index]+' = '+value)
 }
 return recorded.length?'Recorded basis: '+recorded.join(' · ')+'; no conversion'+(specs.some(s=>s.unit)?'':' (units unverified)'):'Raw values; units unverified'
}
function query(table,input,last){
 const {columns,rows}=table,names=columns.map(key);
 if(!rows.length||names.some(n=>!n)||new Set(names).size!==names.length)fail('I need a table with unique column names.');
 const lookup=name=>{const i=names.indexOf(key(name));if(i<0)fail('Which column? Available fields include '+columns.slice(0,9).join(', ')+'.');return i};
 let q=key(input).replace(/[?.!]+$/,'').replace(/^please /,'');
 if(q==='dataset columns')return {text:columns.join(', ')};
 // Explicit references retain the cohort, even if the metric changes.
 const scoped=/ (?:for|among|of) (?:those|these|the same)(?: orders| records| transactions| responses| rows)?$/.test(q);
 if(scoped){
  if(!last)fail('Which rows? Ask the full question first.');
  q=q.replace(/ (?:for|among|of) (?:those|these|the same)(?: orders| records| transactions| responses| rows)?$/,'')
 }
 const draw=edit.test(q),type=/\bline(?: chart)?\b/.test(q)?'line':/\bhorizontal bar\b/.test(q)?'horizontal':'bar';
 if(draw)q=q.replace(/^(?:chart|plot|graph|draw|create|make|show) (?:me )?/,'').replace(/(?:^| )(?:as |into )?(?:an? )?(?:horizontal bar|bar|column|line) chart(?: of)?(?: |$)/,' ').trim();
 let plan={op:'',metric:-1,filters:[],group:-1},compare=null;
 const follow=last&&(scoped||/^(?:what about|how about|and|now|instead|only|of those|among those|for those|compare (?:that|it|this)|break (?:that|it|this) down|group (?:that|it|this)|that|it|this|by|use)\b/.test(q));
 if(follow){
  plan=scoped?{...plan,filters:last.filters.map(x=>[...x])}:{...last,filters:last.filters.map(x=>[...x])};
  if(/^compare /.test(q)){compare=q.replace(/^compare (?:that|it|this) (?:with|to) /,'');q=''}
  else q=q.replace(/^(?:break (?:that|it|this) down|group (?:it|this|that)|what about|how about|and|now|instead|only|of those|among those|for those|that|it|this|use)\b,? */,'');
 }
 const grouped=q.match(/(?:^| )by (.+)$/);
 if(grouped){plan.group=lookup(grouped[1]);q=q.slice(0,grouped.index)}
 q=q.replace(/^(?:(?:what (?:is|was|were)|show me|give me|calculate|find) )?(?:the )?/,'');
 const op=ops.find(w=>q===w||q.startsWith(w+' '));
 if(/^how many\b/.test(q)||op==='count'){
  plan.op='Count';plan.metric=-1;
  q=q.replace(/^(?:how many|count) (?:of )?/,'').replace(/^(?:rows|records|orders|responses|transactions)(?: were there)?\b */,'');
  if(q==='count')q=''
 }else{
  if(op){plan.op=operators[op];q=q.slice(op.length).trim().replace(/^of (?:the )?/,'')}
  const i=names.map((s,i)=>({s,i})).sort((a,b)=>b.s.length-a.s.length).find(({s})=>q===s||q.startsWith(s+' '));
  if(i){plan.metric=i.i;q=q.slice(i.s.length).trim();if(!plan.op||plan.op==='Count')plan.op='Sum'}
 }
 if(!plan.op||plan.op!=='Count'&&plan.metric<0)fail('Name the calculation and column, for example “total revenue by region”.');
 if(plan.op==='Sum'&&rateMetric(names[plan.metric]))fail('Summing rates or ratios can be misleading. Ask for an average or use counts.');
 // A value can identify a dimension only if it occurs in one column.
 // Explicit "Field = value" filters disambiguate repeated names and years.
 function conditions(text){
  const pairs=[];
  while(text){
   text=text.replace(/^(?:(?:for|from|in|where|with|and|on|via|during) )?(?:the )?/,'');
   const explicit=text.match(/^([^=]+?)\s*=\s*/);
   const fixed=explicit?lookup(explicit[1]):null;
   if(explicit)text=text.slice(explicit[0].length);
   let length=0,indices=new Set();
   for(const row of rows)for(let i=0;i<columns.length;i++){
    // Bare numbers match period fields only. Selecting a numeric measure
    // requires an explicit column, avoiding accidental matches to amounts.
    if(fixed===null&&/^[-+]?\d+(?:\.\d+)?(?: |$)/.test(text)&&!/(?:year|period|quarter|month|date|fy)/i.test(names[i]))continue;
    if(fixed!==null&&fixed!==i)continue;
    const v=key(row[i]);if(!v||v.length<length||!(text===v||text.startsWith(v+' ')))continue;
    if(v.length>length){indices.clear();length=v.length}indices.add(i)
   }
   if(indices.size!==1)fail(indices.size?'That value occurs in several columns. Use “column = value”.':'I couldn’t match that filter. Use an exact value or “column = value”.');
   const col=[...indices][0];
   if(pairs.some(x=>x[0]===col)||pairs.length>=6)fail('Use one value per filter column, up to six columns.');
   pairs.push([col,text.slice(0,length)]);
   text=text.slice(length).trim().replace(/^(?:orders|rows|records|transactions|responses)\b */,'')
  }
  return pairs
 }
 const merge=(base,pairs)=>[...new Map([...base,...pairs])];
 const changes=conditions(q);
 if(/^(?:of those|among those|for those)/.test(key(input))&&changes.some(([i,v])=>plan.filters.some(([j,w])=>i===j&&w!==v)))fail('That conflicts with the previous group. Say “what about” to switch groups.');
 plan.filters=merge(plan.filters,changes);
 const title=plan.op==='Count'?'Row count':plan.op+' '+columns[plan.metric];
 const describe=filters=>filters.map(([i,v])=>columns[i]+' = '+v).join(' · ');
 const select=filters=>{
  const selected=rows.filter(r=>filters.every(([i,v])=>key(r[i])===v));
  if(!selected.length)fail('No rows match all of those filters.');
  return selected
 };
 const selected=select(plan.filters),scope=describe(plan.filters);
 const labelFor=basis=>[scope,basis].filter(Boolean).map(s=>s+' · ').join('');
 const summarize=rs=>measure(rs,plan.metric,plan.op);
 if(compare!==null){
  const pairs=conditions(compare);
  if(pairs.length!==1||!plan.filters.some(([k,v])=>k===pairs[0][0]&&v!==pairs[0][1])||plan.group!==-1)fail('Compare one different value of an active filter on an ungrouped result.');
  const other=select(merge(plan.filters,pairs)),basis=explicitBasis(columns,names,plan.metric,selected.concat(other),plan.op),a=summarize(selected),b=summarize(other);
  return {plan,text:labelFor(basis)+title+' '+format(a)+' ('+rowCount(selected.length)+') vs '+pairs[0][1]+' '+format(b)+' ('+rowCount(other.length)+'). Difference '+format(a-b)+(b>0?' ('+format((a-b)/b*100)+'%)':'')+'.'}
 }
 const basis=explicitBasis(columns,names,plan.metric,selected,plan.op),label=labelFor(basis);
 if(plan.group<0){
  if(draw)fail('Which column should I group the chart by?');
  return {plan,text:label+title+' '+format(summarize(selected))+' across '+rowCount(selected.length)+'.'}
 }
 const groups=new Map();
 for(const row of selected){
  const name=String(row[plan.group]??'').trim();
  if(!name||name.length>65||/[\x00-\x1f]/.test(name))fail('The grouping column needs complete short labels.');
  if(!groups.has(name))groups.set(name,[]);
  groups.get(name).push(row);
  if(groups.size>50)fail('More than 50 groups. Choose a filter or a shorter grouping.');
 }
 const data=[...groups].map(([name,group])=>[name,summarize(group)]);
 const heading=title+' by '+columns[plan.group];
 const text=label+heading+' · '+rowCount(selected.length)+'. '+data.slice(0,6).map(([k,v])=>k+' '+format(v)).join(', ')+(data.length>6?' (first 6 of '+data.length+')':'')+'.';
 return {plan,text,chart:draw?{type,title:heading,subtitle:[scope,basis].filter(Boolean).join(' · '),yTitle:title,headers:[columns[plan.group],title],rows:data}:null}
}
// Narrow visual commands only. Text and arbitrary style strings never
// become markup. Each new view is materialised as a separate project copy.
function editView(command,view){
 const colors={blue:'#3984ed',red:'#e95454',green:'#2db778',orange:'#ed8e38',purple:'#a78bfa',teal:'#22b6ae'};
 const s=key(command).replace(/[.!]$/,'');
 const color=s.match(/^(?:make|turn|change|colou?r) (?:the |these )?(?:bars|columns|line|chart)(?: to)? (blue|red|green|orange|purple|teal|#[0-9a-f]{6})$/);
 if(color&&view.headers.length===2&&!view.colourRules?.length&&!Object.keys(view.pointColors||{}).length)
  return {...view,color:colors[color[1]]||color[1],seriesColors:[]};
 const labels=s.match(/^(show|hide|add|remove) (?:the )?(?:data )?labels$/);
 if(labels)return {...view,dataLabels:['show','add'].includes(labels[1])};
 const title=command.trim().match(/^(?:change|set|rename) (?:the )?(?:chart |slide )?title to ([^<>\r\n]{1,70})$/i);
 if(title)return {...view,title:title[1]};
 return null
}
const api={query,wants,editView};if(typeof module!=='undefined')module.exports=api;else root.ChartformPresenterTable=api
})(globalThis);
