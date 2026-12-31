// Exact historical local calculated-workbook facts; read-only, never portable summary authority.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports,C=common?require('./xlsx-calculated-chart.js'):root.ChartformCalculatedWorksheetChart,Refresh=common?require('./xlsx-calculated-refresh.js'):root.ChartformCalculatedRefresh,MathExact=common?require('./aggregate-arithmetic.js'):root.ChartformAggregateArithmetic;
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

function numericResult(points){
 const inputs=points.length===1?[points[0].storedValue]:[points[1].storedValue,points[0].storedValue===0?0:-points[0].storedValue];
 const result=MathExact.calculateExact(inputs,'sum');
 if(result.status!=='verified')fail('Exact arithmetic is unavailable.');
 const n=BigInt(result.numerator),d=BigInt(result.denominator),a=n<0n?-n:n;
 if(a>d*10n**100n||a!==0n&&a*10n**324n<d*22250738585072014n||n!==0n&&(result.numericApproximation===null||result.numericApproximation===0||Math.abs(result.numericApproximation)<2.2250738585072014e-308))fail('Exact result is outside the supported normal display range.');
 return {mode:points.length===1?'reported-value':'absolute-change',exact:{numerator:result.numerator,denominator:result.denominator},display:result.display,displayApproximate:result.displayApproximate}
}

const held=()=>freeze({status:'held',canApply:false,reason:'Exact current calculated source proof is unavailable. Review the original workbook and selection again.'});
const scopeKeys=['measure','unit','scale','period','profile','sheet','operation','sourceSHA256','sourceBytes'];
function basis(a){return {measure:a.metricHeader,unit:a.unit,scale:a.scale,period:a.period,profile:a.profile,sheet:a.sheet,operation:a.operation,sourceSHA256:a.sourceSHA256,sourceBytes:a.sourceBytes}}
function validate(slides,f,current){
 if(!Array.isArray(slides)||slides.length<1||slides.length>100||!dense(slides,slides.length)||slides.some(s=>!fields(s,['name','hidden','project'])||typeof s.name!=='string'||s.name.length>180||typeof s.hidden!=='boolean'||!s.project||Object.getPrototypeOf(s.project)!==Object.prototype||s.hidden!==(s.project.skipPresentation===true))||new Set(slides.map(x=>x.project)).size!==slides.length||typeof current!=='function'||Object.getPrototypeOf(current)===asyncPrototype)fail('Exact current deck scope required');
 if(!fields(f,['slideIndex','mode','series','points','basis','confirmed'])||!Number.isSafeInteger(f.slideIndex)||Object.is(f.slideIndex,-0)||f.slideIndex<0||f.slideIndex>=slides.length||slides[f.slideIndex].hidden||f.confirmed!==true||!['reported-value','absolute-change'].includes(f.mode)||!fields(f.series,['columnIndex','header'])||f.series.columnIndex!==1||!safe(f.series.header)||!dense(f.points,f.mode==='reported-value'?1:2)||f.points.some(x=>!fields(x,['rowIndex','category','cell'])||!Number.isSafeInteger(x.rowIndex)||Object.is(x.rowIndex,-0)||x.rowIndex<0||!safe(x.category)||x.cell!=='D'+(x.rowIndex+2))||f.points.length===2&&(f.points[0].rowIndex===f.points[1].rowIndex||f.points[0].category===f.points[1].category)||!fields(f.basis,scopeKeys))fail('Exact visible chart cell and explicit calculation basis required');
}
function checked(e){
 const valid=()=>latest.get(e.slides)===e&&unchanged(e.slides,e.sw)&&unchanged(e.fact,e.fw);
 if(!valid())return false;let ok=false;try{ok=e.current()}catch{}return ok===true&&valid()
}
function point(p,f,x){
 const r=x.rowIndex;if(r>=p.rows.length||p.rows[r][0]!==x.category||p.headers[1]!==f.series.header||!Number.isFinite(p.rows[r][1]))fail('Exact stored calculated cell unavailable');
 const v=p.rows[r][1],n=MathExact.calculateExact([v],'sum');if(n.status!=='verified')fail('Exact arithmetic unavailable');
 return {rowIndex:r,category:x.category,cell:x.cell,storedValue:v,canonicalStoredValue:String(v),exact:{numerator:n.numerator,denominator:n.denominator}};
}
function text(f,points,result){
 const q=JSON.stringify,b=f.basis,unit=q(b.unit)+(b.scale===1?'':' × '+String(b.scale).replace(/\B(?=(\d{3})+(?!\d))/g,',')+' (stored units)'),prefix=result.displayApproximate?'≈ ':'',sgn=f.mode==='absolute-change'&&BigInt(result.exact.numerator)>0n?'+':'',tail=' (recorded period '+q(b.period)+'; local original calculation snapshot).';
 return f.mode==='reported-value'?'Recorded '+q(b.measure)+' at '+q(points[0].category)+': '+prefix+result.display+' '+unit+tail:'Recorded '+q(b.measure)+' changed by '+prefix+sgn+result.display+' '+unit+' from '+q(points[0].category)+' to '+q(points[1].category)+tail;
}
async function review(slides,fact,file,raw,current){
 if(slides&&typeof slides==='object')latest.delete(slides);
 try{
  const e={slides,fact,current,sw:capture(slides),fw:capture(fact)};
  validate(slides,fact,current);latest.set(slides,e);if(!checked(e))fail('Scope changed');
  const p=slides[fact.slideIndex].project,a=p.queryAudit?.calculatedWorksheet;
  if(!a||!same(fact.basis,basis(a)))fail('Declared basis differs');
  const proof=await C.projectReview(file,raw);if(!checked(e))fail('Scope changed');
  Refresh.provePrior(p,proof);if(!checked(e))fail('Scope changed');
  if(!safe(p.title,180))fail('Chart title unavailable');
  const points=fact.points.map(x=>point(p,fact,x)),result=numericResult(points);
  const draft=freeze({kind:'localCalculatedExecutiveDraft',status:'read-only-draft',canApply:false,slideIndex:fact.slideIndex,slideNumber:fact.slideIndex+1,title:p.title,basis:{...fact.basis},series:{...fact.series},points,result,text:text(fact,points,result),precisionBasis:'Exact rational of canonical stored decimal number strings; rounded display approximations are marked. Original local workbook bytes matched the retained source hash and size; independently recomputed result snapshot agrees. Not source authenticity, current truth, cache freshness or inferred chronology.'});
  if(!checked(e))fail('Scope changed');receipts.set(draft,e);return draft
 }catch{return held()}
}
function isCurrent(draft){const e=receipts.get(draft);return !!e&&checked(e)}
const api=Object.freeze({review,isCurrent});if(common)module.exports=api;else root.ChartformCalculatedExecutiveDraft=api;
})(globalThis);
