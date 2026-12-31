// Two literal source-backed chart facts; fixed neutral local narrative only.
// Historical retained consistency, not authentication of original source bytes.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports,Grouped=common?require('./long-data-pivot-refresh.js'):root.ChartformLongDataPivotRefresh,Wide=common?require('./wide-report.js'):root.ChartformWideReport,MathExact=common?require('./aggregate-arithmetic.js'):root.ChartformAggregateArithmetic;
const fail=m=>{throw Error(m)},own=(v,k)=>Object.hasOwn(v,k);
const stable=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const same=(a,b)=>stable(a)===stable(b);
const fields=(v,keys)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
const dense=(v,n)=>Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length===n&&Reflect.ownKeys(v).length===n+1&&Array.from({length:n},(_,i)=>Object.getOwnPropertyDescriptor(v,String(i))).every(d=>d?.enumerable&&own(d,'value'));
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const safe=(v,max=160)=>typeof v==='string'&&v.length>0&&v.length<=max&&v.trim()===v&&/[^\p{White_Space}\p{M}\u2800]/u.test(v)&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v);
const near=v=>v.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
const latest=new WeakMap(),receipts=new WeakMap(),asyncPrototype=Object.getPrototypeOf(async function(){});
// Retain exact object identities as well as the ordinary own descriptors and
// primitive data content. Do not freeze, mutate, or return any live project.
function capture(v){
 let count=300000,budget=48*1024*1024;const refs=[],descriptors=[],ancestors=new Set();
 function word(x){budget-=x.length;if(budget<0)fail('Narrative review content exceeds the local limit.');return x.length+':'+x}
 function walk(x,depth){
  if(--count<0||depth>56)fail('Narrative review content exceeds the local limit.');
  if(x===null)return 'n';if(x===undefined)return 'u';if(typeof x==='boolean')return x?'t':'f';if(typeof x==='string')return 's'+word(x);
  if(typeof x==='number'&&Number.isFinite(x)&&!Object.is(x,-0))return 'd'+word(String(x));
  if(!x||typeof x!=='object'||ancestors.has(x))fail('Narrative review needs ordinary local project data.');
  const array=Array.isArray(x),keys=Reflect.ownKeys(x),proto=Object.getPrototypeOf(x);
  if(array?x.length>1500||!dense(x,x.length):proto!==Object.prototype||keys.some(k=>typeof k!=='string'))fail('Narrative review needs ordinary local project data.');
  refs.push(x);ancestors.add(x);const ordinary=array?keys.filter(k=>k!=='length'):keys;
  const signature=[proto,...ordinary.map(k=>{const d=Object.getOwnPropertyDescriptor(x,k);if(!d?.enumerable||!own(d,'value'))fail('Narrative review needs ordinary explicit fields.');return [k,d.enumerable,d.writable,d.configurable,d.value]})];
  descriptors.push(signature);
  const out=(array?'a':'o')+word(String(ordinary.length))+ordinary.map((k,i)=>word(k)+walk(signature[i+1][4],depth+1)).join('');
  ancestors.delete(x);return out
 }
 const bytes=walk(v,0);return {bytes,refs,descriptors}
}
function unchanged(v,w){
 try{const a=capture(v);return a.bytes===w.bytes&&a.refs.length===w.refs.length&&a.refs.every((x,i)=>x===w.refs[i])&&a.descriptors.every((list,i)=>list.length===w.descriptors[i].length&&list.every((d,j)=>j===0?d===w.descriptors[i][j]:d.every((e,k)=>Object.is(e,w.descriptors[i][j][k]))))}catch{return false}
}


function eligible(p){
 if(!p||Object.getPrototypeOf(p)!==Object.prototype||!['bar','horizontal','line'].includes(p.type)||p.infographic!=null||p.motion!=='none'||p.skipPresentation===true||p.locked||p.referenceImage||p.keepInk||p.webDataEdited===true||p.readout!=null||p.comparisonAnnotation!=null||p.comparisonFrom!=null||p.comparisonTo!=null||p.comparisonFiltered||p.comboSecondaryAxis||p.showBases||p.link||p.sourceRetrievedAt||p.complete===false||p.usesActiveChartRows===true||Object.hasOwn(p,'_panelRowOrder')||Object.hasOwn(p,'_panelColumns')||Object.hasOwn(p,'rowCount')&&p.rowCount!==p.rows?.length||['markers','overlays','sourceLinks','sourceRows','dataBases','motionElementOrder','hiddenLegends'].some(k=>p[k]!==undefined&&(!Array.isArray(p[k])||p[k].length))||['motionElements','partEdits','manualInk','detachedLegends'].some(k=>p[k]!=null&&(typeof p[k]!=='object'||Reflect.ownKeys(p[k]).length)))fail('Choose an ordinary visible static source-backed chart without unsupported bindings.');
 if(!Array.isArray(p.headers)||!Array.isArray(p.rows)||!p.headers.every(v=>safe(v))||new Set(p.headers.map(near)).size!==p.headers.length||p.rows.some(r=>!Array.isArray(r)||!safe(r[0]))||new Set(p.rows.map(r=>near(r[0]))).size!==p.rows.length)fail('Current chart has ambiguous stored labels.');
 if(!safe(p.title,180))fail('Current chart title is unavailable.');
}
function priorFor(p){
 eligible(p);
 if(p.queryAudit?.wideReport){
  const a=Wide.verifyRetainedMetric(p),m=a.mapping;
  return {profile:'wide-selected-metric',prior:a,basis:{measure:m.metric.measure,unit:m.metric.unit,scale:m.metric.scale,period:m.period,snapshot:m.snapshot}}
 }
 if(p.queryAudit?.longPivot){
  const a=Grouped.verifyProject(p),m=a.mapping;
  // The grouped prior only stores one declared unit string. Never infer
  // a currency or scale from that string; its full label is the unit.
  return {profile:'grouped-sum',prior:a,basis:{measure:m.metricHeader,unit:m.unit,scale:1,period:m.period,snapshot:a.source.name}}
 }
 fail('No supported retained local grouped or wide source evidence.');
}
function validate(slides,scope,facts,current){
 if(!Array.isArray(slides)||slides.length<2||slides.length>100||!dense(slides,slides.length)||slides.some(s=>!fields(s,['name','hidden','project'])||typeof s.name!=='string'||s.name.length>180||typeof s.hidden!=='boolean'||!s.project||Object.getPrototypeOf(s.project)!==Object.prototype||s.hidden!==(s.project.skipPresentation===true))||new Set(slides.map(x=>x.project)).size!==slides.length||!dense(scope,2)||new Set(scope).size!==2||scope.some(i=>!Number.isSafeInteger(i)||Object.is(i,-0)||i<0||i>=slides.length||slides[i].hidden)||!dense(facts,2)||typeof current!=='function'||Object.getPrototypeOf(current)===asyncPrototype)fail('Choose two distinct visible physical slides and exact current review scope.');
 for(const [i,f] of facts.entries()){
  if(!fields(f,['slideIndex','mode','series','points','basis','confirmed'])||f.slideIndex!==scope[i]||f.confirmed!==true||!['reported-value','absolute-change'].includes(f.mode)||!fields(f.series,['columnIndex','header'])||!Number.isSafeInteger(f.series.columnIndex)||f.series.columnIndex<1||!safe(f.series.header)||!dense(f.points,f.mode==='reported-value'?1:2)||f.points.some(x=>!fields(x,['rowIndex','category'])||!Number.isSafeInteger(x.rowIndex)||Object.is(x.rowIndex,-0)||x.rowIndex<0||!safe(x.category))||f.points.length===2&&(f.points[0].rowIndex===f.points[1].rowIndex||f.points[0].category===f.points[1].category)||!fields(f.basis,['measure','unit','scale','period','snapshot'])||![f.basis.measure,f.basis.unit,f.basis.period].every(v=>safe(v))||!safe(f.basis.snapshot,255)||![1,1000,1000000,1000000000].includes(f.basis.scale))fail('Explicitly bind each exact stored series and category point, then confirm the recorded measure, unit, scale, period and snapshot.');
 }
}
function exactPoint(p,a,f,point){
 const ri=point.rowIndex,ci=f.series.columnIndex;
 if(ri>=p.rows.length||ci>=p.headers.length||p.rows[ri][0]!==point.category||p.headers[ci]!==f.series.header||p.rows[ri][ci]===null)fail('Selected literal chart cell is absent, missing or changed.');
 const stored=p.rows[ri][ci],value=MathExact.calculateExact([stored],'sum');
 if(value.status!=='verified')fail('Selected stored number is unavailable.');
 const common={rowIndex:ri,columnIndex:ci,storedRow:ri+1,storedColumn:ci+1,category:point.category,header:f.series.header,storedValue:stored,canonicalStoredValue:String(stored),exact:{numerator:value.numerator,denominator:value.denominator}};
 const m=a.prior.mapping;
 if(a.profile==='wide-selected-metric'){
  if(ci!==1||f.series.header!==m.metric.header)fail('Selected metric column is not retained.');
  return {...common,source:{categoryColumn:m.category.columnOrdinal,metricColumn:m.metric.columnOrdinal,recordOrdinals:[a.prior.coverage.recordOrdinals[ri]],basis:'Selected stored metric value; decoded CSV record ordinal, not physical line.'}};
 }
 const cell=a.prior.coverage.cells[ri*(p.headers.length-1)+ci-1];
 if(!cell||cell.status!=='observed'||cell.category!==point.category||cell.series!==f.series.header||!Object.is(cell.value,stored))fail('Selected grouped value has no consistent observed record evidence.');
 return {...common,source:{categoryColumn:m.categoryIndex+1,seriesColumn:m.seriesIndex+1,metricColumn:m.metricIndex+1,recordOrdinals:cell.recordOrdinals.slice(),numericRecords:cell.numeric,blankRecords:cell.blank,zeroRecords:cell.zero,basis:'Retained grouped sum of observed stored values; decoded CSV record ordinals, not physical lines.'}};
}
function numericResult(points){
 const inputs=points.length===1?[points[0].storedValue]:[points[1].storedValue,points[0].storedValue===0?0:-points[0].storedValue];
 const result=MathExact.calculateExact(inputs,'sum');
 if(result.status!=='verified')fail('Exact arithmetic is unavailable.');
 const n=BigInt(result.numerator),d=BigInt(result.denominator),a=n<0n?-n:n;
 if(a>d*10n**100n||a!==0n&&a*10n**324n<d*22250738585072014n||n!==0n&&(result.numericApproximation===null||result.numericApproximation===0||Math.abs(result.numericApproximation)<2.2250738585072014e-308))fail('Exact result is outside the supported normal display range.');
 return {mode:points.length===1?'reported-value':'absolute-change',exact:{numerator:result.numerator,denominator:result.denominator},display:result.display,displayApproximate:result.displayApproximate}
}
const quote=JSON.stringify;
function sentence(f,a,points,result){
 const b=f.basis,approx=result.displayApproximate?'≈ ':'',sign=f.mode==='absolute-change'&&BigInt(result.exact.numerator)>0n?'+':'';
 const unit=quote(b.unit)+(b.scale===1?'':' × '+String(b.scale).replace(/\B(?=(\d{3})+(?!\d))/g,',')+' (stored units)');
 const basis=' (period '+quote(b.period)+'; snapshot '+quote(b.snapshot)+').';
 return f.mode==='reported-value'?'Recorded '+quote(b.measure)+' · '+quote(f.series.header)+' at '+quote(points[0].category)+': '+approx+result.display+' '+unit+basis:
 'Recorded '+quote(b.measure)+' · '+quote(f.series.header)+' changed by '+approx+sign+result.display+' '+unit+' from '+quote(points[0].category)+' to '+quote(points[1].category)+basis;
}
function fact(s,f){
 const a=priorFor(s.project),p=s.project;
 if(!same(f.basis,a.basis))fail('Declared basis differs from the exact retained metric, unit, scale, period or snapshot.');
 if(!safe(a.prior.source.name,255))fail('Recorded source filename is unavailable.');
 const points=f.points.map(point=>exactPoint(p,a,f,point)),result=numericResult(points);
 return {slideIndex:f.slideIndex,slideNumber:f.slideIndex+1,title:p.title,profile:a.profile,basis:{...f.basis},recordedSource:{name:a.prior.source.name,sha256:a.prior.source.sha256,rowCount:a.prior.source.rowCount,size:a.prior.source.size},series:{...f.series},points,result,text:sentence(f,a,points,result)};
}
function checked(e){
 const valid=()=>latest.get(e.slides)===e&&unchanged(e.slides,e.sw)&&unchanged(e.scope,e.cw)&&unchanged(e.facts,e.fw);
 if(!valid())return false;let ok=false;try{ok=e.current()}catch{}return ok===true&&valid()
}
function review(slides,scope,facts,current){
 // A new attempt for these exact owner wrappers invalidates earlier receipts,
 // including a new incomplete or held declaration.
 if(slides&&typeof slides==='object')latest.delete(slides);
 try{
  const e={slides,scope,facts,current,sw:capture(slides),cw:capture(scope),fw:capture(facts)};
  validate(slides,scope,facts,current);latest.set(slides,e);if(!checked(e))fail('Current deck or narrative selection changed.');
  const draft=facts.map(f=>{const item=fact(slides[f.slideIndex],f);if(!checked(e))fail('Current deck or narrative selection changed.');return item});
  const result=freeze({kind:'localExecutiveNarrativeReview',status:'review-required',canApply:false,sentences:draft,precisionBasis:'Exact rational of canonical stored decimal number strings. Display rounds to 12 significant digits and marks approximations. No inferred chronology or causality; historical recorded audit consistency only, not independent source verification.'});
  if(!checked(e))fail('Current deck or narrative selection changed.');receipts.set(result,e);return result
 }catch(error){return Object.freeze({status:'held',canApply:false,reason:error.message||'Current source-backed narrative is unavailable.'})}
}
function isCurrent(result){const e=receipts.get(result);return !!e&&checked(e)}
const api=Object.freeze({review,isCurrent});if(common)module.exports=api;else root.ChartformExecutiveSummary=api;
})(globalThis);
