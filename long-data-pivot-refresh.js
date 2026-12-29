// Read-only renewal of one exact retained ordinary grouped-chart audit.
// Prior metadata is consistency evidence, not authentication of an old CSV.
// New file intake and exact numeric grouping use the unchanged local pivot.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports,Pivot=common?require('./long-data-pivot.js'):root.ChartformLongDataPivot,Revision=common?require('./pptx-revise.js'):root.PptxRevision,Arithmetic=common?require('./aggregate-arithmetic.js'):root.ChartformAggregateArithmetic;
const fail=m=>{throw Error(m)},own=(v,k)=>Object.hasOwn(v,k);
const stable=v=>JSON.stringify(v,(_,value)=>value&&typeof value==='object'&&!Array.isArray(value)?Object.fromEntries(Object.keys(value).sort().map(k=>[k,value[k]])):value);
const same=(a,b)=>stable(a)===stable(b);
const fields=(v,keys)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
const dense=(v,max=800)=>Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length<=max&&Reflect.ownKeys(v).length===v.length+1&&Array.from({length:v.length},(_,i)=>Object.getOwnPropertyDescriptor(v,String(i))).every(d=>d?.enumerable&&own(d,'value'));
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const near=v=>v.normalize('NFKC').toLowerCase();
const safe=(v,max=120)=>typeof v==='string'&&v.length>0&&v.length<=max&&v.trim()===v&&/[^\p{White_Space}\p{M}\u2800]/u.test(v)&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v)&&!/^[=+@-]|[{}]{2}/.test(v);
const num=v=>v===null||Revision.validNativeNumber(v)&&!Object.is(v,-0),count=v=>Number.isSafeInteger(v)&&v>=0&&v<=800&&!Object.is(v,-0);
const types=['bar','horizontal','line'],reviewStore=new WeakMap();
const mappingKeys=['categoryIndex','categoryHeader','seriesIndex','seriesHeader','metricIndex','metricHeader','unit','period','rowGrain','additiveRowsConfirmed','chartType'];
const policyKeys=['oldPeriod','newChartPeriod','missingObserved','fixedCohortConfirmed','freshDeclarationsConfirmed','unchangedTitleConfirmed'];
const auditKeys=['operation','measure','group','join','compare','countRows','inputRows','usedRows','missingMeasure','missingGroup','unmatched','columns','groups','sources','displayedGroups','omittedGroups','longPivot'];
const cellKeys=['category','series','status','records','numeric','blank','zero','recordOrdinals','value','exactSum'];
function capture(v){
 let budget=150000,units=24*1024*1024;const refs=[],ancestors=new Set();
 function word(x){units-=x.length;if(units<0)fail('Current chart review is too large.');return x.length+':'+x;}
 function walk(x,depth){
  if(--budget<0||depth>54)fail('Current chart review exceeds bounds.');
  if(x===undefined)return 'u';if(x===null)return 'n';
  if(typeof x==='boolean')return x?'t':'f';if(typeof x==='string')return 's'+word(x);
  if(typeof x==='number'&&Number.isFinite(x)&&!Object.is(x,-0))return 'd'+word(String(x));
  if(!x||typeof x!=='object'||ancestors.has(x))fail('Current chart review requires ordinary data only.');
  const array=Array.isArray(x),keys=Reflect.ownKeys(x),proto=Object.getPrototypeOf(x);
  if(array?!dense(x,1500):proto!==Object.prototype||keys.some(k=>typeof k!=='string'))fail('Current chart review requires ordinary data only.');
  refs.push(x);ancestors.add(x);
  const filtered=array?keys.filter(k=>k!=='length'):keys;
  const out=(array?'a':'o')+word(String(filtered.length))+filtered.map(k=>{const d=Object.getOwnPropertyDescriptor(x,k);if(!d?.enumerable||!own(d,'value'))fail('Current chart review requires ordinary explicit fields.');return word(k)+walk(d.value,depth+1)}).join('');
  ancestors.delete(x);return out;
 }
 const bytes=walk(v,0);return {bytes,refs};
}
function unchanged(value,w){try{const n=capture(value);return n.bytes===w.bytes&&n.refs.length===w.refs.length&&n.refs.every((v,i)=>v===w.refs[i])}catch{return false}}
function strictMapping(m){
 if(!fields(m,mappingKeys)||m.additiveRowsConfirmed!==true||!types.includes(m.chartType)||![m.unit,m.period,m.rowGrain].every(v=>safe(v,160)))fail('Prior grouped mapping or declaration is incomplete.');
 const indexes=[m.categoryIndex,m.seriesIndex,m.metricIndex],labels=[m.categoryHeader,m.seriesHeader,m.metricHeader];
 if(indexes.some(i=>!Number.isSafeInteger(i)||Object.is(i,-0)||i<0||i>=32)||new Set(indexes).size!==3||labels.some(v=>!safe(v))||new Set(labels.map(near)).size!==3)fail('Prior grouped mapping is ambiguous.');
 return m;
}
function strictSource(s){
 if(!fields(s,['name','sha256','size','bom','rowCount'])||typeof s.name!=='string'||s.name.length>255||!/^.+\.csv$/i.test(s.name)||/[\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}]/u.test(s.name)||typeof s.sha256!=='string'||!(/^[a-f0-9]{64}$/).test(s.sha256)||!Number.isSafeInteger(s.size)||s.size<1||s.size>1048576||typeof s.bom!=='boolean'||!Number.isSafeInteger(s.rowCount)||s.rowCount<1||s.rowCount>500)fail('Prior local source metadata is incomplete.');
}
function checkExactSum(c){
 if(!fields(c.exactSum,['numerator','denominator'])||typeof c.exactSum.numerator!=='string'||typeof c.exactSum.denominator!=='string'||c.exactSum.numerator.length>450||c.exactSum.denominator.length>450||!(/^(?:0|-?[1-9]\d*)$/).test(c.exactSum.numerator)||!(/^[1-9]\d*$/).test(c.exactSum.denominator))fail('Prior exact grouped sum is invalid.');
 const r=Arithmetic.calculateExact([c.value],'sum');
 if(r.status!=='verified'||r.numerator!==c.exactSum.numerator||r.denominator!==c.exactSum.denominator)fail('Prior grouped sum does not match the current chart value.');
}
function verifyAudit(project){
 const {headers,rows,queryAudit:a}=project;
 if(!dense(headers,9)||headers.length<3||headers.some(v=>!safe(v))||new Set(headers.map(near)).size!==headers.length||!dense(rows,100)||!rows.length||rows.some(r=>!dense(r,9)||r.length!==headers.length||!safe(r[0])||r.slice(1).some(v=>!num(v)))||new Set(rows.map(r=>near(r[0]))).size!==rows.length)fail('Current grouped chart cohort is not exact.');
 if(!fields(a,auditKeys)||a.operation!=='sum'||a.join!==null||a.compare!==false||a.countRows!==false||a.missingGroup!==0||a.unmatched!==0||a.omittedGroups!==0||a.displayedGroups!==rows.length||!same(a.columns,headers))fail('Prior grouped audit is missing or inconsistent.');
 const l=a.longPivot;
 if(!fields(l,['source','mapping','coverage','precisionBasis']))fail('Prior grouped source audit is missing.');
 strictSource(l.source);const m=strictMapping(l.mapping);
 if(m.categoryHeader!==headers[0]||a.group!==m.categoryHeader||a.measure!==m.metricHeader||!same(a.sources,[l.source.name])||a.inputRows!==l.source.rowCount||typeof l.precisionBasis!=='string'||l.precisionBasis!== 'Exact sums of canonical stored decimal number strings; chart values must represent that sum without rounding and within the supported 15-significant-digit normal range. User declares row grain, period and unit.')fail('Prior grouped source metadata does not match the chart.');
 const c=l.coverage;
 if(!fields(c,['numericRows','blankRows','absentCells','blankCells','cells'])||![c.numericRows,c.blankRows,c.absentCells,c.blankCells].every(count)||!dense(c.cells,800)||c.cells.length!==rows.length*(headers.length-1)||!dense(a.groups,100)||a.groups.length!==rows.length)fail('Prior grouped coverage is incomplete.');
 const ordinals=new Set();let numeric=0,blanks=0,absent=0,blankOnly=0;
 for(const [i,r] of rows.entries()){
  const group=a.groups[i];if(!dense(group,9)||group.length!==headers.length||group[0]!==r[0])fail('Prior grouped contribution rows are inconsistent.');
  for(let j=1;j<headers.length;j++){
   const cell=c.cells[i*(headers.length-1)+j-1];
   if(!fields(cell,cellKeys)||cell.category!==r[0]||cell.series!==headers[j]||!Object.is(cell.value,r[j])||![cell.records,cell.numeric,cell.blank,cell.zero].every(count)||cell.records>500||cell.records!==cell.numeric+cell.blank||cell.zero>cell.numeric||group[j]!==cell.numeric||!dense(cell.recordOrdinals,500)||cell.recordOrdinals.length!==cell.records)fail('Prior grouped cell/coverage does not match current chart.');
   for(let k=0;k<cell.recordOrdinals.length;k++){const n=cell.recordOrdinals[k];if(!Number.isSafeInteger(n)||n<2||n>l.source.rowCount+1||ordinals.has(n)||k>0&&n<=cell.recordOrdinals[k-1])fail('Prior raw record ordinals are incomplete or ambiguous.');ordinals.add(n)}
   const expected=cell.numeric?'observed':cell.records?'all-blank':'absent';
   if(cell.status!==expected||(cell.numeric?cell.value===null:cell.value!==null||cell.exactSum!==null))fail('Prior observed, blank or absent cell status is inconsistent.');
   if(cell.numeric){if(cell.zero===cell.numeric&&cell.value!==0||cell.numeric-cell.zero===1&&cell.value===0)fail('Prior zero observation count is inconsistent.');checkExactSum(cell)}else if(cell.records)blankOnly++;else absent++;
   numeric+=cell.numeric;blanks+=cell.blank;
  }
 }
 if(!numeric||numeric!==c.numericRows||blanks!==c.blankRows||absent!==c.absentCells||blankOnly!==c.blankCells||numeric+blanks!==l.source.rowCount||ordinals.size!==l.source.rowCount||a.usedRows!==numeric||a.missingMeasure!==blanks)fail('Prior grouped total coverage does not match source metadata.');
 return l;
}
function sourceNote(m){return 'Local CSV · '+m.unit+' · '+m.period}
function axisBounds(project,rows){
 const read=v=>{if(v===undefined||v===null||v==='')return null;if(typeof v!=='number'&&!(typeof v==='string'&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(v)))fail('Manual axis bounds are unsupported.');const n=Number(v);if(!Number.isFinite(n))fail('Manual axis bounds are unsupported.');return n};
 const min=read(project.valueMin),max=read(project.valueMax);
 if(min!==null&&max!==null&&min>=max||rows.some(row=>row.slice(1).some(v=>v!==null&&(min!==null&&v<min||max!==null&&v>max))))fail('Manual chart bounds would clip a reviewed value.');
}
function verifyProject(project){
 capture(project);
 if(!project||Object.getPrototypeOf(project)!==Object.prototype||typeof project.title!=='string'||!project.title.trim()||project.title.length>180||!types.includes(project.type)||project.infographic!=null||project.source!=='Reviewed local CSV pivot'||project.motion!=='none'||project.webDataEdited===true||project.keepInk||project.referenceImage||project.readout!=null||project.comparisonFrom!=null||project.comparisonTo!=null||project.comboSecondaryAxis||project.xMin||project.xMax||project.showBases||project.skipPresentation||project.locked||['markers','overlays','sourceLinks','sourceRows','dataBases','motionElementOrder'].some(k=>project[k]!==undefined&&(!dense(project[k],500)||project[k].length>0))||['motionElements','partEdits','manualInk','detachedLegends'].some(k=>project[k]!=null&&(typeof project[k]!=='object'||Reflect.ownKeys(project[k]).length>0))||project.link||project.sourceRetrievedAt)fail('Use an ordinary static unannotated grouped chart without unsupported bindings.');
 const prior=verifyAudit(project);
 if(project.subtitle!==prior.mapping.period||project.yTitle!==prior.mapping.unit||project.xTitle!==prior.mapping.categoryHeader||project.sourceNote!==sourceNote(prior.mapping))fail('Current period, unit or source text no longer matches the prior grouped chart.');
 axisBounds(project,project.rows);return prior;
}
function verifyPolicy(policy,old,m,project){
 if(!fields(policy,policyKeys)||policy.fixedCohortConfirmed!==true||policy.freshDeclarationsConfirmed!==true||policy.unchangedTitleConfirmed!==true||policy.oldPeriod!==old.mapping.period||policy.newChartPeriod!==m.period||!['hold','clear'].includes(policy.missingObserved))fail('Confirm the fixed cohort, fresh declarations, current chart title, matching new period and explicit missing-observed policy.');
 strictMapping(m);
 if(m.categoryHeader!==old.mapping.categoryHeader||m.seriesHeader!==old.mapping.seriesHeader||m.metricHeader!==old.mapping.metricHeader||m.unit!==old.mapping.unit||m.rowGrain!==old.mapping.rowGrain||m.chartType!==project.type)fail('Choose the same exact logical fields, unit, additive row grain and current chart type.');
}
function groupedAudit(source,m,coverage,headers,rows,precisionBasis){
 const cells=coverage.cells,groups=rows.map(r=>[r[0],...headers.slice(1).map(s=>cells.find(c=>c.category===r[0]&&c.series===s).numeric)]);
 return {operation:'sum',measure:m.metricHeader,group:m.categoryHeader,join:null,compare:false,countRows:false,inputRows:source.rowCount,usedRows:coverage.numericRows,missingMeasure:coverage.blankRows,missingGroup:0,unmatched:0,columns:headers.slice(),groups,sources:[source.name],displayedGroups:rows.length,omittedGroups:0,longPivot:{source,mapping:m,coverage,precisionBasis}};
}
async function preview(project,file,catalog,mapping,policy){
 const pw=capture(project),mw=capture(mapping),ow=capture(policy),prior=verifyProject(project);verifyPolicy(policy,prior,mapping,project);
 const pivot=await Pivot.preview(file,catalog,mapping);
 if(!unchanged(project,pw)||!unchanged(mapping,mw)||!unchanged(policy,ow))fail('Current chart, fields or declarations changed during review.');
 const oldHeaders=project.headers,oldRows=project.rows,oldCells=prior.coverage.cells;
 if(pivot.headers.length!==oldHeaders.length||pivot.headers[0]!==oldHeaders[0]||oldHeaders.slice(1).some(s=>!pivot.headers.includes(s))||pivot.rows.length!==oldRows.length||oldRows.some(r=>!pivot.rows.some(n=>n[0]===r[0])))fail('New or removed category/series labels are held; choose the exact fixed cohort.');
 const rows=[],cells=[],diff=[];let missingObserved=0,valueChanges=0,coverageChanges=0;
 for(const [i,r] of oldRows.entries()){
  const line=[r[0]];
  for(let j=1;j<oldHeaders.length;j++){
   const old=oldCells[i*(oldHeaders.length-1)+j-1],next=pivot.audit.cells.find(c=>c.category===r[0]&&c.series===oldHeaders[j]);
   if(!next)fail('Could not match every exact category/series pair.');
   if(old.status==='observed'&&next.status!=='observed')missingObserved++;
   const coverageOf=cell=>[cell.status,cell.records,cell.numeric,cell.blank,cell.zero,cell.recordOrdinals];
   const valueChanged=!Object.is(old.value,next.value),coverageChanged=!same(coverageOf(old),coverageOf(next));
   if(valueChanged)valueChanges++;if(coverageChanged)coverageChanges++;
   line.push(next.value);cells.push(next);diff.push({category:r[0],series:oldHeaders[j],before:structuredClone(old),after:next,valueChanged,coverageChanged});
  }
  rows.push(line);
 }
 if(missingObserved&&policy.missingObserved!=='clear')fail('Previously observed pairs are now blank or absent. Explicitly choose clear-to-null to review that change.');
 axisBounds(project,rows);
 const coverage={...pivot.audit,cells},audit=groupedAudit(pivot.source,pivot.mapping,coverage,oldHeaders,rows,pivot.precisionBasis);
 const patch={rows,queryAudit:audit,subtitle:mapping.period,sourceNote:sourceNote(mapping)};
 const isNoop=same(project.rows,rows)&&same(project.queryAudit,audit)&&project.subtitle===patch.subtitle&&project.sourceNote===patch.sourceNote;
 // Verify new audit internal consistency in the preserved old chart order.
 verifyAudit({...project,...patch});
 const review=freeze({kind:'groupedCsvRefreshReview',canApply:false,status:isNoop?'no-op':valueChanges?'values-changed':'provenance-only',beforeSource:structuredClone(prior.source),afterSource:pivot.source,beforeMapping:structuredClone(prior.mapping),afterMapping:pivot.mapping,oldTitle:project.title,oldSubtitle:project.subtitle,newSubtitle:patch.subtitle,oldSourceNote:project.sourceNote,newSourceNote:patch.sourceNote,policy:structuredClone(policy),headers:oldHeaders.slice(),rows,diff,rawEvidence:pivot.evidence,summary:{valueChanges,coverageChanges,missingObserved},patch});
 reviewStore.set(review,{project,file,catalog,mapping,policy,pw,mw,ow,pivot,used:false});return review;
}
const asyncPrototype=Object.getPrototypeOf(async function(){}),nativeRead=Blob.prototype.arrayBuffer,nativeName=Object.getOwnPropertyDescriptor(File.prototype,'name').get,nativeSize=Object.getOwnPropertyDescriptor(Blob.prototype,'size').get;
function exactFile(file,catalog){try{return Object.getPrototypeOf(file)===File.prototype&&file.arrayBuffer===nativeRead&&!['name','size','arrayBuffer'].some(k=>own(file,k))&&nativeName.call(file)===catalog.name&&nativeSize.call(file)===catalog.size}catch{return false}}
async function confirm(project,file,catalog,mapping,policy,review,options){
 const e=reviewStore.get(review);
 const valid=()=>e&&!e.used&&review.status!=='no-op'&&e.project===project&&e.file===file&&e.catalog===catalog&&exactFile(file,catalog)&&e.mapping===mapping&&e.policy===policy&&unchanged(project,e.pw)&&unchanged(mapping,e.mw)&&unchanged(policy,e.ow)&&fields(options,['approved','current'])&&options.approved===true&&typeof options.current==='function'&&Object.getPrototypeOf(options.current)!==asyncPrototype;
 if(!valid())fail('Review the complete changed grouped chart and approve the current selection.');
 const current=options.current;
 const checked=()=>{if(!valid()||options.current!==current)return false;let r=false;try{r=current()}catch{return false}return r===true&&valid()&&options.current===current;};
 if(!checked())fail('Current chart, source, declarations or approval changed.');
 const approval=await Pivot.confirm(file,catalog,mapping,e.pivot,{approved:true,current:checked});
 if(!checked()||!same(approval.source,review.afterSource)||!same(approval.mapping,review.afterMapping))fail('Current chart, source, declarations or approval changed.');
 e.used=true;
 return freeze({kind:'confirmedGroupedCsvRefreshDraft',status:review.status,patch:review.patch,summary:review.summary,beforeSource:review.beforeSource,afterSource:review.afterSource});
}
const api=Object.freeze({inspect:Pivot.inspect,verifyProject,preview,confirm});
if(common)module.exports=api;else root.ChartformLongDataPivotRefresh=api;
})(globalThis);
