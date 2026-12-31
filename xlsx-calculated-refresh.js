// Local exact prior/fresh computed worksheet refresh. No chart edit or provider.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports,C=common?require('./xlsx-calculated-chart.js'):root.ChartformCalculatedWorksheetChart;
const own=(v,k)=>Object.hasOwn(v,k),fail=m=>{throw Error(m)},fields=(v,keys)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
const dense=(v,n)=>Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length===n&&Reflect.ownKeys(v).length===n+1&&Array.from({length:n},(_,i)=>Object.getOwnPropertyDescriptor(v,String(i))).every(d=>d?.enumerable&&own(d,'value'));
const stable=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x),same=(a,b)=>stable(a)===stable(b);
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const reviews=new WeakMap(),drafts=new WeakMap(),latest=new WeakMap(),sync=f=>typeof f==='function'&&Object.getPrototypeOf(f)!==Object.getPrototypeOf(async function(){});
function capture(v){
 let count=300000,budget=48*1024*1024;const refs=[],descriptors=[],ancestors=new Set();
 function word(x){budget-=x.length;if(budget<0)fail('Calculated refresh review content exceeds the local limit.');return x.length+':'+x}
 function walk(x,depth){
  if(--count<0||depth>56)fail('Calculated refresh review content exceeds the local limit.');
  if(x===null)return 'n';if(x===undefined)return 'u';if(typeof x==='boolean')return x?'t':'f';if(typeof x==='string')return 's'+word(x);
  if(typeof x==='number'&&Number.isFinite(x)&&!Object.is(x,-0))return 'd'+word(String(x));
  if(!x||typeof x!=='object'||ancestors.has(x))fail('Calculated refresh review needs ordinary local project data.');
  const array=Array.isArray(x),keys=Reflect.ownKeys(x),proto=Object.getPrototypeOf(x);
  if(array?x.length>1500||!dense(x,x.length):proto!==Object.prototype||keys.some(k=>typeof k!=='string'))fail('Calculated refresh review needs ordinary local project data.');
  refs.push(x);ancestors.add(x);const ordinary=array?keys.filter(k=>k!=='length'):keys;
  const signature=[proto,...ordinary.map(k=>{const d=Object.getOwnPropertyDescriptor(x,k);if(!d?.enumerable||!own(d,'value'))fail('Calculated refresh review needs ordinary explicit fields.');return [k,d.enumerable,d.writable,d.configurable,d.value]})];
  descriptors.push(signature);
  const out=(array?'a':'o')+word(String(ordinary.length))+ordinary.map((k,i)=>word(k)+walk(signature[i+1][4],depth+1)).join('');
  ancestors.delete(x);return out
 }
 const bytes=walk(v,0);return {bytes,refs,descriptors}
}
function unchanged(v,w){
 try{const a=capture(v);return a.bytes===w.bytes&&a.refs.length===w.refs.length&&a.refs.every((x,i)=>x===w.refs[i])&&a.descriptors.every((list,i)=>list.length===w.descriptors[i].length&&list.every((d,j)=>j===0?d===w.descriptors[i][j]:d.every((e,k)=>Object.is(e,w.descriptors[i][j][k]))))}catch{return false}
}

// Shape/equality assertion only; caller must obtain old from exact C.projectReview.
function provePrior(p,old){
 const a=old.projection,oa=a.queryAudit.calculatedWorksheet;
 const emptyArray=v=>Array.isArray(v)&&v.length===0,emptyObject=v=>v===undefined||v===null||Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===0;
 if((p.hiddenLegends!==undefined&&!emptyArray(p.hiddenLegends))||!emptyObject(p.detachedLegends)||!emptyObject(p.legendNames)||!emptyObject(p.motionElements)||(p.motionElementOrder!==undefined&&!emptyArray(p.motionElementOrder))||(p.labelColumn!==undefined&&p.labelColumn!==0))fail('A complex display binding requires separate review.');
 if(!p||p.type!=='bar'||p.locked===true||p.skipPresentation===true||p.infographic||p.readout||p.comparisonAnnotation||p.comparisonAnnotationSource||p.comparisonFiltered||p.comparisonIdentityConflict||p.comparisonFrom!=null||p.comparisonTo!=null||p.comboSecondaryAxis||p.valueMin||p.valueMax||p.showBases||p.webDataEdited||p.link||p.sourceRetrievedAt||!['markers','overlays','sourceLinks','sourceRows','dataBases'].every(k=>emptyArray(p[k]))||p.motion!=='none'||!same(p.headers,a.headers)||!same(p.rows,a.rows)||!same(p.queryAudit,a.queryAudit)||p.title!==a.title||p.subtitle!==a.subtitle||p.xTitle!==a.xTitle||p.yTitle!==a.yTitle||p.source!==a.source||p.sourceNote!==a.sourceNote)fail('Prior exact workbook does not match an eligible retained calculated chart.');
 return oa;
}
function prove(p,old,fresh){
 const a=old.projection,b=fresh.projection,oa=provePrior(p,old),na=b.queryAudit.calculatedWorksheet;
 if(!same(old.headers,fresh.headers)||!['profile','sheet','sheetId','operation','categoryHeader','metricHeader','unit','scale','rowCount','firstResultCell','lastResultCell','precisionBasis'].every(k=>Object.is(oa[k],na[k]))||oa.period===na.period||oa.sourceSHA256===na.sourceSHA256||JSON.stringify(a.rows.map(r=>r[0]))!==JSON.stringify(b.rows.map(r=>r[0])))fail('Fresh calculation must preserve the same source profile, sheet, operation, headings, unit, scale and ordered cohort and declare a different period.');
 const diff=a.rows.map((r,i)=>({category:r[0],cell:'D'+(i+2),before:r[1],after:b.rows[i][1],changed:!Object.is(r[1],b.rows[i][1])}));
 const patch={rows:structuredClone(b.rows),subtitle:b.subtitle,sourceNote:b.sourceNote,queryAudit:structuredClone(b.queryAudit)};
 return {diff,patch,changedCells:diff.filter(x=>x.changed).length};
}
const held=()=>freeze({status:'held',canApply:false,reason:'Exact prior/fresh calculated worksheet refresh could not be verified.'});
function current(e){try{return latest.get(e.project)===e&&unchanged(e.project,e.witness)&&e.current()===true&&latest.get(e.project)===e&&unchanged(e.project,e.witness)}catch{return false}}
async function projectBoth(e){const a=await C.projectReview(e.oldFile,e.oldRaw);if(!current(e))fail('Review changed');const b=await C.projectReview(e.freshFile,e.freshRaw);if(!current(e))fail('Review changed');return prove(e.project,a,b)}
async function review(project,oldFile,oldRaw,freshFile,freshRaw,ownerCurrent){
 try{if(!sync(ownerCurrent)||oldFile===freshFile)fail('Two explicit source selections required');const e={project,oldFile,oldRaw,freshFile,freshRaw,current:ownerCurrent,witness:capture(project),used:false};latest.set(project,e);if(!current(e))fail('Review changed');const d=await projectBoth(e);if(!current(e))fail('Review changed');e.d=d;const receipt=freeze({kind:'calculatedRefreshReview',status:'review-required',canApply:false,diff:structuredClone(d.diff),changedCells:d.changedCells,priorPeriod:project.queryAudit.calculatedWorksheet.period,freshPeriod:d.patch.queryAudit.calculatedWorksheet.period});reviews.set(receipt,e);return receipt}catch{return held()}
}
function approved(options,e){return fields(options,['approveRefresh','approveFreshPeriod','current'])&&options.approveRefresh===true&&options.approveFreshPeriod===true&&options.current===e.current}
async function confirm(receipt,options){
 const e=reviews.get(receipt);reviews.delete(receipt);
 try{if(!e||e.used||!approved(options,e)||!current(e))fail('Fresh explicit approval required');e.used=true;const d=await projectBoth(e);if(!approved(options,e)||!same(d,e.d)||!current(e)||!approved(options,e))fail('Review changed');const result=freeze({kind:'confirmedCalculatedRefreshPatch',status:'authorized',canApply:false,patch:structuredClone(d.patch)});drafts.set(result,{e,options});return result}catch{return held()}
}
function take(project,draft,ownerCurrent){const r=drafts.get(draft);drafts.delete(draft);try{if(!r||project!==r.e.project||ownerCurrent!==r.e.current||!approved(r.options,r.e)||!current(r.e)||!approved(r.options,r.e))fail('Fresh approval changed');return draft}catch{return held()}}
const api=Object.freeze({review,confirm,take,provePrior});if(common)module.exports=api;else root.ChartformCalculatedRefresh=api;
})(globalThis);
