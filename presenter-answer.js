// Local-only, read-only presenter answer engine. The mounted presenter owns the
// session, monotonic revisions and explicit source/mapping/confirmation controls.
// No writes, dataset storage, OCR, natural-language inference or provider.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports;
const W=common?require('./pptx-native-workbook.js'):root.PptxNativeWorkbook;
const proxy=common?require('node:util').types.isProxy:()=>false;
const fields=(v,keys)=>v&&typeof v==='object'&&!proxy(v)&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&Object.hasOwn(d,'value')});
const dense=v=>Array.isArray(v)&&!proxy(v)&&Object.getPrototypeOf(v)===Array.prototype&&Reflect.ownKeys(v).length===v.length+1&&Array.from({length:v.length},(_,i)=>Object.getOwnPropertyDescriptor(v,String(i))).every(d=>d?.enumerable&&Object.hasOwn(d,'value'));
const check=(ok,reason)=>{if(!ok)throw Error(reason)};
const label=v=>typeof v==='string'&&v.length>=1&&v.length<=160&&v===v.trim()&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v);
const near=v=>v.normalize('NFKC').toLowerCase();
const revision=v=>Number.isSafeInteger(v)&&v>0;
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const held=code=>freeze({status:'held',canShow:false,canApply:false,canExport:false,reason:/^[a-z][a-z0-9-]{0,80}$/.test(code||'')?code:'source-or-answer-unverified'});
const nameOf=Object.getOwnPropertyDescriptor(File.prototype,'name').get;
const sizeOf=Object.getOwnPropertyDescriptor(Blob.prototype,'size').get;
const bytesOf=Blob.prototype.arrayBuffer;
const ownerFields=['session','attachmentRevision','file','sheet','chartRevision','chart','request'];
const requestFields=['metricHeader','measure','geographyHeader','geography','periodHeader','period','unitHeader','unit','scaleHeader','scale','periodMode','operation','keyHeader','grain','additive','disjoint','complete','confirmed'];
const units=new Set(['USD','EUR','GBP','INR','count','units']),scales=new Set([1,1000,1000000,1000000000]);
function exactFile(file){
 check(file&&!proxy(file)&&Object.getPrototypeOf(file)===File.prototype&&!Reflect.ownKeys(file).some(k=>typeof k==='string')&&file.arrayBuffer===bytesOf,'exact-file-required');
 const name=nameOf.call(file),size=sizeOf.call(file);
 check(typeof name==='string'&&/\.xlsx$/i.test(name)&&Number.isSafeInteger(size)&&size>=22&&size<=2*1024*1024,'strict-xlsx-required');
 return {name,size};
}
// Snapshot only the current presentation chart graph (not an arbitrary deck,
// external resource, getter, proxy, class instance or cyclic object).
function graphSignature(v){let nodes=0,chars=0;const active=new Set();
 function walk(x,depth){
  check(++nodes<=50000&&depth<=40,'chart-scope-too-large');
  if(x===null||typeof x==='boolean')return x;
  if(typeof x==='string'){chars+=x.length;check(chars<=1000000,'chart-scope-too-large');return x}
  if(typeof x==='number'){check(Number.isFinite(x)&&!Object.is(x,-0),'invalid-chart-scope');return x}
  check(x&&typeof x==='object'&&!proxy(x)&&!active.has(x),'invalid-chart-scope');active.add(x);
  let out;
  if(Array.isArray(x)){check(dense(x),'invalid-chart-scope');out=x.map(y=>walk(y,depth+1))}
  else{const keys=Reflect.ownKeys(x);check(Object.getPrototypeOf(x)===Object.prototype&&keys.every(k=>typeof k==='string'&&Object.getOwnPropertyDescriptor(x,k)?.enumerable&&Object.hasOwn(Object.getOwnPropertyDescriptor(x,k),'value')),'invalid-chart-scope');out=Object.fromEntries(keys.map(k=>[k,walk(Object.getOwnPropertyDescriptor(x,k).value,depth+1)]))}
  active.delete(x);return out;
 }
 check(v&&typeof v==='object'&&!Array.isArray(v),'invalid-chart-scope');return JSON.stringify(walk(v,0));
}
function requestData(r){
 check(fields(r,requestFields),'explicit-answer-request-required');
 const {metricHeader,measure,geographyHeader,geography,periodHeader,period,unitHeader,unit,scaleHeader,scale,periodMode,operation,keyHeader,grain,additive,disjoint,complete,confirmed}=r;
 check([metricHeader,measure,geographyHeader,geography,periodHeader,period].every(label)&&metricHeader===measure&&units.has(unit)&&scales.has(scale)&&complete===true&&confirmed===true,'explicit-compatible-basis-required');
 const mapped=label(unitHeader)&&label(scaleHeader),declaredOnly=unitHeader===null&&scaleHeader===null;
 check((periodMode==='uniform'&&mapped)||(periodMode==='exact-filter'&&(mapped||declaredOnly)),'explicit-period-and-basis-mode-required');
 const names=[metricHeader,geographyHeader,periodHeader,...(mapped?[unitHeader,scaleHeader]:[])];
 if(operation==='single'){check(keyHeader===null&&grain===null&&additive===false&&disjoint===false,'single-answer-only')}
 else{check(operation==='sum'&&label(keyHeader)&&label(grain)&&additive===true&&disjoint===true,'explicit-additive-disjoint-sum-required');names.push(keyHeader)}
 check(new Set(names.map(near)).size===names.length,'distinct-column-mapping-required');
 return Object.fromEntries(requestFields.map(k=>[k,r[k]]));
}
function capture(owner,requireRequest){
 const o=owner();check(fields(o,ownerFields)&&label(o.session)&&o.session.length<=80&&revision(o.attachmentRevision)&&revision(o.chartRevision)&&label(o.sheet)&&o.sheet.length<=31,'presentation-owner-required');exactFile(o.file);
 const chartSignature=graphSignature(o.chart);check(Number.isSafeInteger(o.chart.physicalSlide)&&o.chart.physicalSlide>=1&&o.chart.physicalSlide<=500&&o.chart.visible===true,'visible-presentation-slide-required');const requestSignature=o.request===null?null:graphSignature(o.request);return {...o,chartSignature,requestSignature,requestData:requireRequest?requestData(o.request):null};
}
function sameSource(a,b){return a.session===b.session&&a.attachmentRevision===b.attachmentRevision&&a.file===b.file&&a.sheet===b.sheet}
function sameOwner(a,b,answer){return sameSource(a,b)&&a.chartRevision===b.chartRevision&&a.chart===b.chart&&a.chartSignature===b.chartSignature&&a.request===b.request&&a.requestSignature===b.requestSignature&&(!answer||equal(a.requestData,b.requestData))}
async function sha(data){check(root.crypto?.subtle,'secure-hash-required');return Array.from(new Uint8Array(await root.crypto.subtle.digest('SHA-256',data)),n=>n.toString(16).padStart(2,'0')).join('')}
async function table(o,guard){
 const f=exactFile(o.file);const bytes=await bytesOf.call(o.file);guard();check(bytes.byteLength===f.size,'source-bytes-changed');
 const hash=await sha(bytes);guard();const native=new File([bytes],'local.xlsx');const inventory=await W.inspect(native);guard();
 const selection=inventory.sheets.find(s=>s.name===o.sheet);
 check(selection?.selectable&&inventory.sourceSHA256===hash,'exact-visible-sheet-required');
 const t=await W.readSelectedGeneral(native,selection);guard();
 check(equal(t.selection,selection)&&selection.sourceSHA256===hash&&dense(t.headers)&&t.headers.length>=3&&t.headers.length<=32&&dense(t.rows)&&dense(t.types)&&t.rows.length===t.types.length&&t.rows.length>=1&&t.rows.length<=500&&t.rows.every((row,i)=>dense(row)&&dense(t.types[i])&&row.length===t.headers.length&&t.types[i].length===row.length),'complete-general-table-required');
 return {hash,size:f.size,selection,headers:t.headers,rows:t.rows,types:t.types};
}
function decimal(raw){
 check(typeof raw==='string'&&raw.length<=400,'invalid-decimal');
 const m=/^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/.exec(raw);check(m,'invalid-decimal');
 const tail=m[2]!==undefined?(m[3]||''):m[4],digits=(m[2]||'0')+tail;
 let n=BigInt(digits),exp=Number(m[5]||0)-tail.length;
 check(Number.isSafeInteger(exp)&&exp>=-750&&exp<=750&&Number.isFinite(Number(raw))&&!Object.is(Number(raw),-0)&&(n===0n||Number(raw)!==0),'invalid-decimal');
 if(m[1]==='-')n=-n;
 if(n===0n)return {n,exp:0};
 while(n%10n===0n){n/=10n;exp++}
 check(exp>=-340&&exp<=100,'decimal-range');
 return {n,exp};
}
function exactSum(values){
 const nonzero=values.filter(x=>x.n!==0n);
 if(!nonzero.length)return '0';
 const e=Math.min(...nonzero.map(x=>x.exp));
 let n=nonzero.reduce((a,x)=>a+x.n*10n**BigInt(x.exp-e),0n);if(!n)return '0';
 let exp=e;while(n%10n===0n){n/=10n;exp++}
 const neg=n<0n;if(neg)n=-n;const d=String(n),at=d.length+exp;
 const raw=exp>=0?d+'0'.repeat(exp):at>0?d.slice(0,at)+'.'+d.slice(at):'0.'+'0'.repeat(-at)+d;
 check(raw.length<=450,'answer-display-outside-bound');return (neg?'-':'')+raw;
}
const column=i=>i<26?String.fromCharCode(65+i):'A'+String.fromCharCode(65+i-26);
function result(t,r){
 const mapped=r.unitHeader!==null,filter=r.periodMode==='exact-filter';
 const maps={metric:r.metricHeader,geography:r.geographyHeader,period:r.periodHeader,...(mapped?{unit:r.unitHeader,scale:r.scaleHeader}:{}),...(r.operation==='sum'?{recordKey:r.keyHeader}:{})};
 const indexes=Object.fromEntries(Object.entries(maps).map(([k,h])=>[k,t.headers.indexOf(h)]));
 check(Object.values(indexes).every(i=>i>=0),'exact-header-not-found');
 // A declared-only basis must not ignore conventional worksheet unit or scale
 // columns, or arbitrary unmapped textual metadata that could encode a unit.
 if(!mapped){
  const selected=new Set(Object.values(indexes));const basisHeader=h=>/(?:^|[^a-z0-9])(?:unit|units|currency|currencies|scale|denomination|multiplier)(?:$|[^a-z0-9])/i.test(h.normalize('NFKC'));
  check(t.headers.every((h,i)=>selected.has(i)||!basisHeader(h)&&t.types.every(row=>row[i]==='numeric')),'unmapped-potential-basis-column');
 }
 const labels=new Map(),periods=new Map(),keys=new Set(),matches=[],values=[];let periodKind=null,excludedOtherPeriod=0,excludedOtherGeography=0;
 for(let i=0;i<t.rows.length;i++){
  const row=t.rows[i],kind=t.types[i],v=k=>row[indexes[k]],type=k=>kind[indexes[k]];
  check(type('geography')==='text'&&label(v('geography'))&&type('metric')==='numeric','typed-complete-source-required');
  if(periodKind===null)periodKind=type('period');
  check(type('period')===periodKind&&(periodKind==='text'&&label(v('period'))||filter&&periodKind==='numeric'&&/^[1-9]\d{3}$/.test(v('period'))&&/^[1-9]\d{3}$/.test(r.period)),'exact-period-column-required');
  const period=v('period'),pn=near(period);check(!periods.has(pn)||periods.get(pn)===period,'ambiguous-period-label');periods.set(pn,period);
  if(mapped)check(type('unit')==='text'&&label(v('unit'))&&type('scale')==='numeric'&&scales.has(Number(v('scale')))&&String(Number(v('scale')))===v('scale'),'typed-unit-scale-required');
  const g=v('geography'),n=near(g);check(!labels.has(n)||labels.get(n)===g,'ambiguous-geography-label');labels.set(n,g);
  const p=decimal(v('metric'));
  if(r.operation==='sum')check(type('recordKey')==='text'&&label(v('recordKey')),'unique-disjoint-record-keys-required');
  // Uniform v1 continues to hold an entire mismatched-basis worksheet.
  // The new explicitly selected filter mode excludes other periods and
  // geographies before matching values; it never silently aggregates them.
  if(!filter)check(period===r.period&&v('unit')===r.unit&&v('scale')===String(r.scale),'mixed-or-mismatched-basis');
  if(!filter&&r.operation==='sum'){check(!keys.has(near(v('recordKey'))),'unique-disjoint-record-keys-required');keys.add(near(v('recordKey')))}
  if(period!==r.period){excludedOtherPeriod++;continue}
  if(g!==r.geography){excludedOtherGeography++;continue}
  if(mapped)check(v('unit')===r.unit&&v('scale')===String(r.scale),'mixed-or-mismatched-basis');
  if(filter&&r.operation==='sum'){check(!keys.has(near(v('recordKey'))),'unique-disjoint-record-keys-required');keys.add(near(v('recordKey')))}
  const rowNumber=i+2;values.push(p);matches.push({worksheetRow:rowNumber,...Object.fromEntries(Object.entries(indexes).map(([k,j])=>[k+'Cell',column(j)+rowNumber]))});
 }
 check(matches.length>0,'exact-geography-period-not-found');
 check(r.operation==='sum'||matches.length===1,'ambiguous-single-answer');
 check(matches.length+excludedOtherPeriod+excludedOtherGeography===t.rows.length,'source-cohort-incomplete');
 const displayValue=exactSum(values),basisEvidence=mapped?'Physical selected unit and scale cells match user-declared basis.':'User-declared unit and scale; not present/verified in worksheet.';
 return freeze({operation:r.operation,periodMode:r.periodMode,measure:r.measure,geography:r.geography,geographyHeader:r.geographyHeader,period:r.period,unit:r.unit,scale:r.scale,displayValue,displayUnit:r.unit+' × '+r.scale,matchedRows:matches.length,worksheetRows:t.rows.length,excludedOtherPeriod,excludedOtherGeography,source:{sheet:t.selection.name,worksheetPart:t.selection.part,sha256:t.hash,metricHeader:r.metricHeader,cells:matches},basis:{unitScaleEvidence:basisEvidence,unitScaleMapped:mapped,...(r.operation==='sum'?{grain:r.grain,additive:true,disjoint:true}:{}),completeDeclared:true},limitations:['Exact decimal arithmetic on complete selected worksheet stored values; no scaling or inferred unit conversion.','User-declared cohort and reporting basis, not independently verified source truth or freshness.','A temporary read-only presentation answer, not an edit or saved chart.']});
}
function createSession(owner){
 check(typeof owner==='function','presentation-owner-required');
 let generation=0,attachment=null,receipt=null,answer=null;
 let high=null;
 function monotonic(o){
  if(high&&high.session===o.session){
   check(o.attachmentRevision>=high.attachmentRevision&&o.chartRevision>=high.chartRevision,'presentation-revision-moved-backward');
   if(o.attachmentRevision===high.attachmentRevision)check(sameSource(high,o),'attachment-revision-required');
   if(o.chartRevision===high.chartRevision)check(o.chart===high.chart&&o.chartSignature===high.chartSignature&&o.request===high.request&&o.requestSignature===high.requestSignature,'chart-question-revision-required');
  }
  high=o;
 }
 function stopProof(){generation++;receipt=answer=null}
 function live(o,token,req){check(token===generation,'stale-presentation-answer');const now=capture(owner,req);monotonic(now);check(token===generation&&sameOwner(o,now,req),'stale-presentation-answer')}
 function attached(o,catalog){check(attachment&&attachment.catalog===catalog&&sameSource(attachment.owner,o),'stale-source-attachment')}
 async function attach(){
  stopProof();attachment=null;const token=generation;
  try{const o=capture(owner,false);monotonic(o);const guard=()=>live(o,token,false);guard();const t=await table(o,guard);guard();
   const columns=t.headers.map((header,i)=>({columnOrdinal:i+1,header,text:t.types.every(row=>row[i]==='text'),metric:t.types.every(row=>row[i]==='numeric')}));const catalog=freeze({status:'attached-source',canShow:false,canApply:false,canExport:false,kind:'xlsx',rawSHA256:t.hash,size:t.size,sheet:t.selection.name,rowCount:t.rows.length,columns,rowBasis:'Physical General worksheet row, header = 1'});attachment={owner:{session:o.session,attachmentRevision:o.attachmentRevision,file:o.file,sheet:o.sheet},catalog};return catalog
  }catch(e){if(token===generation)attachment=null;return held(e.message)}
 }
 async function preview(catalog){
  stopProof();const token=generation;
  try{const o=capture(owner,true);monotonic(o);attached(o,catalog);const guard=()=>{live(o,token,true);attached(o,catalog)};guard();
   const t=await table(o,guard);check(t.hash===catalog.rawSHA256&&t.size===catalog.size&&equal(t.headers,catalog.columns.map(c=>c.header))&&t.rows.length===catalog.rowCount,'source-attachment-changed');
   const r=result(t,o.requestData);guard();const draft=freeze({status:'review-required',canShow:false,canApply:false,canExport:false,...r});receipt={owner:o,catalog,draft,r,token};return draft
  }catch(e){return held(e.message)}
 }
 async function confirm(draft,approval){
  const r=receipt;stopProof();const token=generation;
  try{check(r&&r.draft===draft&&fields(approval,['showTemporary'])&&approval.showTemporary===true,'fresh-explicit-answer-approval-required');
   const guard=()=>{live(r.owner,token,true);attached(r.owner,r.catalog);check(fields(approval,['showTemporary'])&&approval.showTemporary===true,'answer-approval-withdrawn')};guard();
   const t=await table(r.owner,guard);check(t.hash===r.catalog.rawSHA256&&t.size===r.catalog.size&&equal(t.headers,r.catalog.columns.map(c=>c.header))&&t.rows.length===r.catalog.rowCount,'source-attachment-changed');const fresh=result(t,r.owner.requestData);check(equal(fresh,r.r),'fresh-answer-proof-differs');guard();
   const plan=freeze({status:'temporary-presenter-answer',canShow:true,canApply:false,canExport:false,session:r.owner.session,physicalSlide:r.owner.chart.physicalSlide,chartRevision:r.owner.chartRevision,...fresh});answer={owner:r.owner,token,plan};return plan
  }catch(e){return held(e.message)}
 }
 function isCurrent(plan){try{check(answer&&answer.plan===plan,'unknown-answer');live(answer.owner,answer.token,true);return true}catch{if(answer?.plan===plan)stopProof();return false}}
 function retire(){stopProof()}
 function detach(){stopProof();attachment=null;high=null}
 return freeze({attach,preview,confirm,isCurrent,retire,detach,close:detach});
}
// Separate experimental batch receipt. The ordinary createSession above is
// untouched. A strictly decoded, freshly hashed table exists only within a
// single attach/preview/confirm call; no caller may supply or receive it.
// Separate, opt-in all-observed-period additive evidence. Never reinterpret a
// normal one-period query, filter a synthetic workbook or sum rounded subtotals.
const allPeriodFields=['metricHeader','geographyHeader','geographies','periodHeader','periods','unitHeader','unit','scaleHeader','scale','recordKeyHeader','productHeader','additive','disjoint','additiveAcrossPeriods','periodsDisjoint','complete','confirmed'];
const literalPeriodKind=v=>typeof v==='string'&&/^[1-9]\d{3}$/.test(v)?'year':typeof v==='string'&&/^FY[1-9]\d{3}$/.test(v)?'fiscal-year':typeof v==='string'&&/^[1-9]\d{3}-Q[1-4]$/.test(v)?'quarter':typeof v==='string'&&/^[1-9]\d{3}-(?:0[1-9]|1[0-2])$/.test(v)?'month':null;
const allPeriodMetricLabel=h=>typeof h==='string'&&!/ratio|rate|margin|average|avg|price|share|percent|percentage|yield|growth|index|balance|stock|inventory|headcount|snapshot|cumulative|rolling|roll[ _-]?up|year[ _-]to[ _-]date|quarter[ _-]to[ _-]date|month[ _-]to[ _-]date|ytd|qtd|mtd|per[ _-]|%|÷|\//i.test(near(h));
function allPeriodData(r){
 check(fields(r,allPeriodFields)&&['additive','disjoint','additiveAcrossPeriods','periodsDisjoint','complete','confirmed'].every(k=>r[k]===true)&&units.has(r.unit)&&scales.has(r.scale),'explicit-all-period-additive-required');
 const names=['metricHeader','geographyHeader','periodHeader','unitHeader','scaleHeader','recordKeyHeader','productHeader'].map(k=>r[k]);
 check(names.every(label)&&allPeriodMetricLabel(r.metricHeader)&&new Set(names.map(near)).size===names.length&&dense(r.geographies)&&r.geographies.length>=2&&r.geographies.length<=10&&r.geographies.every(label)&&new Set(r.geographies.map(near)).size===r.geographies.length&&dense(r.periods)&&r.periods.length>=2&&r.periods.length<=10&&new Set(r.periods).size===r.periods.length&&literalPeriodKind(r.periods[0])&&r.periods.every(p=>literalPeriodKind(p)===literalPeriodKind(r.periods[0])),'explicit-uniform-period-list-required');
 return freeze({...r,geographies:[...r.geographies],periods:[...r.periods]})
}
function allPeriodResult(t,r,guard){
 const maps={metric:r.metricHeader,geography:r.geographyHeader,period:r.periodHeader,unit:r.unitHeader,scale:r.scaleHeader,recordKey:r.recordKeyHeader,product:r.productHeader},indexes=Object.fromEntries(Object.entries(maps).map(([k,h])=>[k,t.headers.indexOf(h)]));
 check(Object.values(indexes).every(i=>i>=0)&&new Set(t.headers.map(near)).size===t.headers.length,'exact-header-not-found');
 const periodKind=literalPeriodKind(r.periods[0]),seenPeriods=new Set(),keys=new Set(),pairs=new Set(),products=new Map(),groups=new Map(r.geographies.map(g=>[g,{values:[],cells:[],periodSets:new Map(r.periods.map(p=>[p,new Set()]))}]));let cellKind=null;
 for(const [i,row] of t.rows.entries()){guard();const type=k=>t.types[i][indexes[k]],v=k=>row[indexes[k]],geo=v('geography'),period=v('period'),prod=v('product'),key=v('recordKey'),g=groups.get(geo);if(cellKind===null)cellKind=type('period');
 check(g&&r.periods.includes(period)&&type('period')===cellKind&&(cellKind==='text'||cellKind==='numeric'&&periodKind==='year')&&literalPeriodKind(period)===periodKind&&['geography','product','unit','recordKey'].every(k=>type(k)==='text'&&label(v(k)))&&type('metric')==='numeric'&&type('scale')==='numeric'&&v('unit')===r.unit&&v('scale')===String(r.scale),'complete-uniform-period-basis-required');
 const pair=JSON.stringify([near(geo),period,near(prod)]),pk=near(prod);check(!pairs.has(pair)&&!keys.has(near(key))&&(!products.has(pk)||products.get(pk)===prod),'unique-disjoint-period-product-grain-required');pairs.add(pair);keys.add(near(key));products.set(pk,prod);seenPeriods.add(period);g.periodSets.get(period).add(pk);g.values.push(decimal(v('metric')));const worksheetRow=i+2;g.cells.push({worksheetRow,...Object.fromEntries(Object.entries(indexes).map(([role,j])=>[role+'Cell',column(j)+worksheetRow]))})
 }
 check(equal([...seenPeriods],r.periods),'exact-observed-period-order-required');
 const rows=r.geographies.map(geography=>{const g=groups.get(geography),first=[...g.periodSets.get(r.periods[0])].sort();check(first.length>0&&r.periods.every(p=>equal([...g.periodSets.get(p)].sort(),first)),'complete-balanced-period-product-grain-required');return freeze({operation:'sum',periodMode:'all-observed-periods',measure:r.metricHeader,geography,geographyHeader:r.geographyHeader,periods:[...r.periods],unit:r.unit,scale:r.scale,displayValue:exactSum(g.values),matchedRows:g.cells.length,worksheetRows:t.rows.length,periodCounts:r.periods.map(p=>[p,g.periodSets.get(p).size]),source:{sheet:t.selection.name,worksheetPart:t.selection.part,sha256:t.hash,metricHeader:r.metricHeader,cells:g.cells},basis:{unitScaleMapped:true,completeDeclared:true,additive:true,disjoint:true,additiveAcrossPeriods:true,periodsDisjoint:true,grain:r.productHeader}})});
 const physical=rows.flatMap(r=>r.source.cells.map(c=>c.worksheetRow));check(physical.length===t.rows.length&&new Set(physical).size===t.rows.length,'complete-disjoint-sum-partition-required');guard();return freeze(rows)
}
function makeBatchSession(owner,additive=false,allPeriods=false){
 check(typeof owner==='function','presentation-owner-required');
 let generation=0,attachment=null,receipt=null,answer=null,high=null;
 function data(request){
  if(allPeriods)return allPeriodData(request);
  check(fields(request,['requests','complete','confirmed'])&&request.complete===true&&request.confirmed===true&&Array.isArray(request.requests)&&request.requests.length>=2&&request.requests.length<=10&&dense(request.requests),'explicit-batch-required');
  const rows=request.requests.map(requestData);check(rows.every(r=>additive?r.operation==='sum'&&r.unitHeader!==null&&r.scaleHeader!==null:r.operation==='single'),additive?'explicit-uniform-sum-batch-required':'single-batch-only');
  const base=rows[0],common=requestFields.filter(k=>k!=='geography'&&k!=='period');check(rows.every(r=>common.every(k=>r[k]===base[k])),'common-batch-basis-required');
  const sameGeo=rows.every(r=>r.geography===base.geography),samePeriod=rows.every(r=>r.period===base.period),uniqueGeos=new Set(rows.map(r=>near(r.geography))).size===rows.length,uniquePeriods=new Set(rows.map(r=>near(r.period))).size===rows.length;
  check(additive?samePeriod&&uniqueGeos:sameGeo&&uniquePeriods||samePeriod&&uniqueGeos,'one-batch-dimension-required');return freeze(rows);
 }
 function monotonic(o){if(high&&high.session===o.session){check(o.attachmentRevision>=high.attachmentRevision&&o.chartRevision>=high.chartRevision,'presentation-revision-moved-backward');if(o.attachmentRevision===high.attachmentRevision)check(sameSource(high,o),'attachment-revision-required');if(o.chartRevision===high.chartRevision)check(o.chart===high.chart&&o.chartSignature===high.chartSignature&&o.request===high.request&&o.requestSignature===high.requestSignature,'chart-question-revision-required')}high=o}
 function stopProof(){generation++;receipt=answer=null}
 function captureBatch(req){const o=capture(owner,false);return {...o,batch:req?data(o.request):null}}
 function live(o,token,req){check(token===generation,'stale-presentation-batch');const now=captureBatch(req);monotonic(now);check(token===generation&&sameOwner(o,now,false)&&(!req||equal(o.batch,now.batch)),'stale-presentation-batch')}
 function attached(o,catalog){check(attachment&&attachment.catalog===catalog&&sameSource(attachment.owner,o),'stale-source-attachment')}
 async function phaseTable(o,guard,catalog){guard();const t=freeze(await table(o,guard));guard();if(catalog)check(t.hash===catalog.rawSHA256&&t.size===catalog.size&&equal(t.headers,catalog.columns.map(c=>c.header))&&t.rows.length===catalog.rowCount,'source-attachment-changed');return t}
 function batchResult(t,requests,guard){if(allPeriods)return allPeriodResult(t,requests,guard);const rows=[];for(const r of requests){guard();rows.push(result(t,r));guard()}if(additive){const keyIndex=t.headers.indexOf(requests[0].keyHeader);check(keyIndex>=0&&t.rows.every((row,i)=>t.types[i][keyIndex]==='text'&&label(row[keyIndex]))&&new Set(t.rows.map(row=>near(row[keyIndex]))).size===t.rows.length,'unique-disjoint-record-keys-required');const physical=rows.flatMap(r=>r.source.cells.map(c=>c.worksheetRow));check(rows.length===requests.length&&rows.every(r=>r.excludedOtherPeriod===0&&r.worksheetRows===t.rows.length&&r.matchedRows===r.source.cells.length&&r.excludedOtherGeography+r.matchedRows===t.rows.length)&&physical.length===t.rows.length&&new Set(physical).size===t.rows.length,'complete-disjoint-sum-partition-required')}else check(rows.length===requests.length&&new Set(rows.map(r=>r.source.cells[0].worksheetRow)).size===rows.length,'distinct-physical-batch-rows-required');return freeze(rows)}
 async function attach(){stopProof();attachment=null;const token=generation;
  try{const o=captureBatch(false);monotonic(o);const guard=()=>live(o,token,false),t=await phaseTable(o,guard,null);const columns=t.headers.map((header,i)=>({columnOrdinal:i+1,header,text:t.types.every(row=>row[i]==='text'),metric:t.types.every(row=>row[i]==='numeric')}));guard();const catalog=freeze({status:'attached-source',canShow:false,canApply:false,canExport:false,kind:'xlsx',rawSHA256:t.hash,size:t.size,sheet:t.selection.name,rowCount:t.rows.length,columns,rowBasis:'Physical General worksheet row, header = 1'});attachment={owner:{session:o.session,attachmentRevision:o.attachmentRevision,file:o.file,sheet:o.sheet},catalog};return catalog}catch(e){if(token===generation)attachment=null;return held(e.message)}}
 async function preview(catalog){stopProof();const token=generation;
  try{const o=captureBatch(true);monotonic(o);attached(o,catalog);const guard=()=>{live(o,token,true);attached(o,catalog)},t=await phaseTable(o,guard,catalog),rows=batchResult(t,o.batch,guard);guard();const draft=freeze({status:allPeriods?'review-required-all-period-additive-batch':additive?'review-required-additive-batch':'review-required-batch',canShow:false,canApply:false,canExport:false,rows,limited:'Explicit rows only; no claim of complete cohort or source freshness.'});receipt={owner:o,catalog,draft,rows};return draft}catch(e){return held(e.message)}}
 async function confirm(draft,approval){const saved=receipt;stopProof();const token=generation;
  try{check(saved&&saved.draft===draft&&fields(approval,['showTemporary'])&&approval.showTemporary===true,'fresh-explicit-batch-approval-required');const guard=()=>{live(saved.owner,token,true);attached(saved.owner,saved.catalog);check(fields(approval,['showTemporary'])&&approval.showTemporary===true,'batch-approval-withdrawn')};const t=await phaseTable(saved.owner,guard,saved.catalog),fresh=batchResult(t,saved.owner.batch,guard);check(equal(fresh,saved.rows),'fresh-batch-proof-differs');guard();const plan=freeze({status:allPeriods?'private-all-period-additive-batch-proof':additive?'private-additive-batch-proof':'temporary-presenter-batch',canShow:!additive&&!allPeriods,canApply:false,canExport:false,session:saved.owner.session,physicalSlide:saved.owner.chart.physicalSlide,chartRevision:saved.owner.chartRevision,rows:fresh,limited:'Explicit rows only; no claim of complete cohort or source freshness.'});answer={owner:saved.owner,token,plan};return plan}catch(e){return held(e.message)}}
 function isCurrent(plan){try{check(answer&&answer.plan===plan,'unknown-batch');live(answer.owner,answer.token,true);return true}catch{if(answer?.plan===plan)stopProof();return false}}
 function retire(){stopProof()}
 function detach(){stopProof();attachment=high=null}
 return freeze({attach,preview,confirm,isCurrent,retire,detach,close:detach});
}
function createBatchSession(owner){return makeBatchSession(owner,false)}
function createAdditiveBatchSession(owner){return makeBatchSession(owner,true)}
function createAllPeriodAdditiveBatchSession(owner){return makeBatchSession(owner,false,true)}
// Separate opt-in exact two-category answer. Uses the original strict local
// source reader and lexical decimal proof; neither ordinary nor batch/SUM
// request schemas or result paths are changed.
const twoFilterFields=['metric','geographyColumn','secondColumn','periodColumn','unitColumn','scaleColumn','geography','secondFilter','period','unit','scale','complete','confirmed'];
function twoFilterData(r){
 check(fields(r,twoFilterFields)&&[r.geography,r.secondFilter,r.period].every(label)&&units.has(r.unit)&&scales.has(r.scale)&&r.complete===true&&r.confirmed===true,'explicit-two-filter-request-required');
 const physical=c=>{check(fields(c,['header','columnOrdinal'])&&label(c.header)&&Number.isSafeInteger(c.columnOrdinal)&&c.columnOrdinal>=1&&c.columnOrdinal<=32,'exact-two-filter-column-required');return {header:c.header,columnOrdinal:c.columnOrdinal}};
 const roles=['metric','geographyColumn','secondColumn','periodColumn','unitColumn','scaleColumn'],mapped=Object.fromEntries(roles.map(k=>[k,physical(r[k])])),cols=Object.values(mapped);
 check(new Set(cols.map(c=>c.columnOrdinal)).size===cols.length&&new Set(cols.map(c=>near(c.header))).size===cols.length,'distinct-column-mapping-required');
 return {...mapped,geography:r.geography,secondFilter:r.secondFilter,period:r.period,unit:r.unit,scale:r.scale,complete:true,confirmed:true}
}
function twoFilterCatalog(t){
 check(t.headers.every(label)&&new Set(t.headers.map(near)).size===t.headers.length,'ambiguous-source-header');
 return freeze({status:'two-filter-source',canShow:false,canApply:false,canExport:false,kind:'xlsx',rawSHA256:t.hash,size:t.size,sheet:t.selection.name,worksheetPart:t.selection.part,sheetIdentity:{name:t.selection.name,sheetId:t.selection.sheetId,relationshipId:t.selection.relationshipId,part:t.selection.part},rowCount:t.rows.length,columns:t.headers.map((header,i)=>({columnOrdinal:i+1,header,text:t.types.every(row=>row[i]==='text'),metric:t.types.every(row=>row[i]==='numeric')})),rowBasis:'Physical General worksheet row, header = 1'})
}
function twoFilterResult(t,r){
 const physical={metric:r.metric,geography:r.geographyColumn,secondFilter:r.secondColumn,period:r.periodColumn,unit:r.unitColumn,scale:r.scaleColumn},idx=Object.fromEntries(Object.entries(physical).map(([k,c])=>{const i=c.columnOrdinal-1;check(t.headers[i]===c.header,'exact-two-filter-column-required');return [k,i]}));
 const seen={geography:new Map(),secondFilter:new Map(),period:new Map()},matches=[],excluded=[];let periodKind=null,excludedOtherPeriod=0,excludedOtherGeography=0,excludedOtherSecond=0,value=null;
 function literal(k,v){check(label(v),'typed-complete-source-required');const n=near(v),map=seen[k];check(!map.has(n)||map.get(n)===v,'ambiguous-'+(k==='secondFilter'?'second-filter':k)+'-label');map.set(n,v)}
 for(let i=0;i<t.rows.length;i++){
  const row=t.rows[i],types=t.types[i],v=k=>row[idx[k]],type=k=>types[idx[k]],rowNumber=i+2;
  check(type('geography')==='text'&&type('secondFilter')==='text'&&type('metric')==='numeric','typed-complete-source-required');
  literal('geography',v('geography'));literal('secondFilter',v('secondFilter'));
  if(periodKind===null)periodKind=type('period');
  check(type('period')===periodKind&&(periodKind==='text'&&label(v('period'))||periodKind==='numeric'&&/^[1-9]\d{3}$/.test(v('period'))&&/^[1-9]\d{3}$/.test(r.period)),'exact-period-column-required');
  literal('period',v('period'));
  check(type('unit')==='text'&&label(v('unit'))&&type('scale')==='numeric'&&scales.has(Number(v('scale')))&&String(Number(v('scale')))===v('scale'),'typed-unit-scale-required');
  const numeric=decimal(v('metric')); // every physical row is still structurally and lexically checked.
  if(v('period')!==r.period){excludedOtherPeriod++;excluded.push({worksheetRow:rowNumber,reason:'other-period',periodCell:column(idx.period)+rowNumber});continue}
  if(v('geography')!==r.geography){excludedOtherGeography++;excluded.push({worksheetRow:rowNumber,reason:'other-geography',geographyCell:column(idx.geography)+rowNumber});continue}
  if(v('secondFilter')!==r.secondFilter){excludedOtherSecond++;excluded.push({worksheetRow:rowNumber,reason:'other-second-filter',secondFilterCell:column(idx.secondFilter)+rowNumber});continue}
  check(v('unit')===r.unit&&v('scale')===String(r.scale),'mixed-or-mismatched-basis');
  value=numeric;matches.push({worksheetRow:rowNumber,...Object.fromEntries(Object.entries(idx).map(([k,j])=>[k+'Cell',column(j)+rowNumber]))})
 }
 check(matches.length>0,'exact-two-filter-period-not-found');check(matches.length===1,'ambiguous-two-filter-single-answer');
 check(matches.length+excludedOtherPeriod+excludedOtherGeography+excludedOtherSecond===t.rows.length&&excluded.length===t.rows.length-1,'source-cohort-incomplete');
 return freeze({operation:'two-filter-single',periodMode:'exact-filter',measure:r.metric.header,geography:r.geography,geographyHeader:r.geographyColumn.header,secondFilter:r.secondFilter,secondFilterHeader:r.secondColumn.header,period:r.period,periodHeader:r.periodColumn.header,unit:r.unit,scale:r.scale,displayValue:exactSum([value]),displayUnit:r.unit+' × '+r.scale,matchedRows:1,worksheetRows:t.rows.length,excludedOtherPeriod,excludedOtherGeography,excludedOtherSecond,
  source:{sheet:t.selection.name,worksheetPart:t.selection.part,rawSHA256:t.hash,size:t.size,metricHeader:r.metric.header,cells:matches,excluded},
  basis:{unitScaleEvidence:'Physical selected unit and scale cells match the user-declared basis.',unitScaleMapped:true,completeDeclared:true},
  limitations:['Exactly one original physical worksheet row matching both explicit literal categorical filters and reporting period. No aggregation, inferred aliases or conversion.','Exclusions are disjoint and reference only physical cells, not excluded values. User-declared scope and basis; no independent source truth or freshness assertion.','Temporary read-only presentation answer, not an edit or saved chart.']})
}
function createTwoFilterSession(owner){
 check(typeof owner==='function','presentation-owner-required');
 let generation=0,attachment=null,receipt=null,answer=null,high=null;
 function current(req){const o=capture(owner,false);return {...o,two:req?twoFilterData(o.request):null}}
 function monotonic(o){if(high&&high.session===o.session){check(o.attachmentRevision>=high.attachmentRevision&&o.chartRevision>=high.chartRevision,'presentation-revision-moved-backward');if(o.attachmentRevision===high.attachmentRevision)check(sameSource(high,o),'attachment-revision-required');if(o.chartRevision===high.chartRevision)check(o.chart===high.chart&&o.chartSignature===high.chartSignature&&o.request===high.request&&o.requestSignature===high.requestSignature,'chart-question-revision-required')}high=o}
 function stop(){generation++;receipt=answer=null}
 function live(o,token,req){check(token===generation,'stale-presentation-two-filter');const now=current(req);monotonic(now);check(token===generation&&sameOwner(o,now,false)&&(!req||equal(o.two,now.two)),'stale-presentation-two-filter')}
 function attached(o,catalog){check(attachment&&attachment.catalog===catalog&&sameSource(attachment.owner,o),'stale-source-attachment')}
 async function phase(o,guard,catalog){guard();const t=await table(o,guard);guard();const proof=twoFilterCatalog(t);if(catalog)check(equal(proof,catalog),'source-attachment-changed');guard();return {t,proof}}
 async function attach(){stop();attachment=null;const token=generation;
  try{const o=current(false);monotonic(o);const g=()=>live(o,token,false),{proof}=await phase(o,g,null);g();attachment={owner:{session:o.session,attachmentRevision:o.attachmentRevision,file:o.file,sheet:o.sheet},catalog:proof};return proof}catch(e){if(token===generation)attachment=null;return held(e.message)}}
 async function preview(catalog){stop();const token=generation;
  try{const o=current(true);monotonic(o);attached(o,catalog);const g=()=>{live(o,token,true);attached(o,catalog)}, {t}=await phase(o,g,catalog);const r=twoFilterResult(t,o.two);g();const draft=freeze({status:'review-required-two-filter',canShow:false,canApply:false,canExport:false,...r});receipt={owner:o,catalog,draft,r};return draft}catch(e){return held(e.message)}}
 async function confirm(draft,approval){const saved=receipt;stop();const token=generation;
  try{check(saved&&saved.draft===draft&&fields(approval,['showTemporary'])&&approval.showTemporary===true,'fresh-two-filter-approval-required');const g=()=>{live(saved.owner,token,true);attached(saved.owner,saved.catalog);check(fields(approval,['showTemporary'])&&approval.showTemporary===true,'two-filter-approval-withdrawn')}, {t}=await phase(saved.owner,g,saved.catalog);const fresh=twoFilterResult(t,saved.owner.two);check(equal(fresh,saved.r),'fresh-two-filter-proof-differs');g();const plan=freeze({status:'temporary-presenter-two-filter',canShow:true,canApply:false,canExport:false,session:saved.owner.session,physicalSlide:saved.owner.chart.physicalSlide,chartRevision:saved.owner.chartRevision,...fresh});answer={owner:saved.owner,token,plan};return plan}catch(e){return held(e.message)}}
 function isCurrent(plan){try{check(answer&&answer.plan===plan,'unknown-two-filter-answer');live(answer.owner,answer.token,true);return true}catch{if(answer?.plan===plan)stop();return false}}
 function retire(){stop()}
 function detach(){stop();attachment=high=null}
 return freeze({attach,preview,confirm,isCurrent,retire,detach,close:detach})
}
const api=Object.freeze({createSession,createBatchSession,createAdditiveBatchSession,createAllPeriodAdditiveBatchSession,createTwoFilterSession});if(common)module.exports=api;else root.ChartformPresenterAnswer=api;
})(globalThis);
