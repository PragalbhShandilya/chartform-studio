// Explicit narrow local numeric row sorting. No model response or network.
(function(root){
 'use strict';
 const common=typeof module!=='undefined'&&module.exports,Oracle=common?require('./sort-oracle.js'):root.ChartformSortOracle;
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),fail=m=>{throw Error(m)},near=s=>s.normalize('NFKC').toLowerCase(),validText=s=>typeof s==='string'&&s.length>0&&s.length<=120&&s===s.trim()&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(s);
 const help='Use one exact current numeric column and direction, for example “Sort Revenue descending”. Sort other edits separately.';
 function intent(text,headers){
  if(typeof text!=='string'||!text.trim())return {kind:'other'};
  const sortWords=text.match(/\b(?:sort|sorting|sorted)\b/gi)||[],directionalOrder=/^\s*(?:please\s+)?(?:order|reorder|arrange)\b.*\b(?:ascending|descending|largest|smallest|highest|lowest)\b/i.test(text);
  if(!sortWords.length&&!directionalOrder||sortWords.length===1&&/\b(?:what|which|some|any|that|this|a|the) sort of\b/i.test(text)&&!/^\s*(?:please\s+)?sort\b/i.test(text))return {kind:'other'};
  const p=text.trim();
  if(/\b(?:do not|don't|never|without|rather than|instead of)\b/i.test(p))return {kind:'held',message:'No sort was applied. '+help};
  if(/^(?:please\s+)?(?:how\b|where\b|what\b|can\b|could\b|should\b|would\b|is\b|does\b)/i.test(p))return {kind:'held',message:help+' Equal values keep their current row order and missing values go last; review before applying.'};
  const m=/^(?:please\s+)?sort(?:\s+by)?\s+(.+?)\s+(ascending|descending)[.!]?$/i.exec(p);
  if(!m||!Array.isArray(headers))return {kind:'held',message:help};
  let name=m[1],quoted=false;
  if(name.startsWith('"')&&name.endsWith('"')&&!name.slice(1,-1).includes('"')){name=name.slice(1,-1);quoted=true}
  if(!validText(name)||!quoted&&(/["'“”;,\r\n]|\b(?:and|or|then|with|except|after|before|instead)\b/i.test(name)||/^\d+$/.test(name)))return {kind:'held',message:help+' Quote an exact column name containing punctuation or conjunctions.'};
  const matches=headers.flatMap((h,i)=>typeof h==='string'&&near(h)===near(name)?[i]:[]);
  if(matches.length!==1||matches[0]===0||headers[matches[0]]!==name)return {kind:'held',message:'Choose a unique exact numeric header (no inferred aliases). '+help};
  return {kind:'sort',columnIndex:matches[0],name,direction:m[2].toLowerCase()==='ascending'?'asc':'desc'};
 }
 function plan(project,command,helpers){
  if(!command||command.kind!=='sort'||!project||!['bar','horizontal','line','area'].includes(project.type)||project.infographic||project.skipPresentation===true||project._panelRowOrder||project._panelColumns||project.complete===false||Number.isSafeInteger(project.rowCount)&&project.rowCount!==project.rows?.length)fail('Choose a complete ordinary visible current chart, not a panel or partial table.');
  if(!Array.isArray(project.headers)||intent('Sort "'+command.name+'" '+(command.direction==='asc'?'ascending':'descending'),project.headers).columnIndex!==command.columnIndex)fail('The exact current numeric column changed.');
  const before={headers:project.headers,rows:project.rows},spec={columnIndex:command.columnIndex,direction:command.direction,missing:'last',ties:'stable'};
  // The reviewed oracle checks strict row shape/primitive values independently
  // after our stable local index sort. Invalid input must not reach comparison.
  if(!Array.isArray(before.rows)||before.rows.length<1||before.rows.length>500||!before.rows.every(r=>Array.isArray(r)&&r.length===before.headers.length&&typeof r[0]==='string'&&r.slice(1).every(v=>v===null||typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e100&&!Object.is(v,-0))))fail('A complete exact numeric table with finite values or missing cells is required.');
  const n=before.rows.length,series=before.headers.length-1,col=command.columnIndex;
  if(project.categoryOrder?.length&&(!Array.isArray(project.categoryOrder)||project.categoryOrder.length!==n||project.categoryOrder.some((v,i)=>v!==i)))fail('Custom visual category order is active. Reset it or choose table sorting separately before continuing.');
  const rowOrder=before.rows.map((_,i)=>i).sort((i,j)=>{const a=before.rows[i][col],b=before.rows[j][col];if(Object.is(a,b))return i-j;if(a===null)return 1;if(b===null)return -1;const c=a<b?-1:1;return spec.direction==='asc'?c:-c});
  const proposed={headers:before.headers,rows:rowOrder.map(i=>before.rows[i])},proof=Oracle.verifyExplicitSort(before,proposed,spec);
  if(proof.canApply!==false||!['verified','verified-no-change'].includes(proof.status)||!same(proof.rowOrder,rowOrder))fail('Exact whole-row sort proof refused.');
  const row=index=>Number.isInteger(index)&&index>=0&&index<n,point=key=>{const m=/^(0|[1-9]\d*):(0|[1-9]\d*)$/.exec(key);return !!m&&row(Number(m[1]))&&Number(m[2])<series},keys=v=>v&&typeof v==='object'&&!Array.isArray(v)?Object.keys(v):[];
  // Unsupported spatial/dynamic positional content is held, never silently
  // stripped or re-anchored. Static, unanchored overlays remain byte-identical.
  if((project.overlays||[]).some(v=>v.anchorCategory!=null&&v.anchorCategory!==''||v.anchorSeries!=null&&v.anchorSeries!==''||v.anchorBlockId)||keys(project.elementPositions).length||keys(project.partEdits).length||project.readout?.enabled||keys(project.motionElements).length||project.motionElementOrder?.length)fail('This chart has positioned, anchored or custom animated content. Exact sort is held to preserve that layout.');
  const dense=v=>Array.isArray(v)&&Array.from({length:v.length},(_,i)=>Object.hasOwn(v,i)).every(Boolean);
  const complete=(v,validate)=>v===undefined||dense(v)&&(v.length===0||v.length===n&&v.every(validate));
  const links=project.sourceLinks||[],urls=new Set(Array.isArray(links)?links.map(v=>v?.url):[]);
  if(!dense(links)||!complete(project.sourceRows,v=>dense(v)&&v.every(url=>typeof url==='string'&&urls.has(url)))||!complete(project.dataBases,v=>typeof v==='string'||typeof v==='number'&&Number.isFinite(v)||v===null)||!complete(project.categoryColorSlots,v=>Number.isSafeInteger(v)&&v>=0))fail('Current source rows, bases or category colour slots do not form a complete verified mapping.');
  if(keys(project.pointColors).some(k=>!point(k))||keys(project.detachedLegends).some(k=>!point(k))||!dense(project.markers||[])||(project.markers||[]).some(v=>!v||!row(v.index))||[project.comparisonFrom,project.comparisonTo].some(i=>i!=null&&!row(i)))fail('Current row-linked marks or comparisons cannot be remapped exactly.');
  const legend=k=>!k.startsWith('point:')&&!k.startsWith('category:')||k.startsWith('point:')&&point(k.slice(6))||k.startsWith('category:')&&/^(0|[1-9]\d*)$/.test(k.slice(9))&&row(Number(k.slice(9)));
  if(['legendNames','legendStyles','legendPositions'].some(field=>keys(project[field]).some(k=>!legend(k)))||!dense(project.hiddenLegends||[])||(project.hiddenLegends||[]).some(k=>typeof k!=='string'||!legend(k)))fail('Current legend marks cannot be remapped exactly.');
  const rowMap=new Map(rowOrder.map((old,i)=>[old,i])),columnOrder=proof.columnOrder,columnMap=new Map(columnOrder.map((old,i)=>[old,i])),permutation={rowOrder,columnOrder,rowMap,columnMap};
  const colors=helpers.chartPermutationColors(project,permutation,{}),remap=helpers.chartRemapRows(project,i=>rowMap.get(i));
  if(project.queryAudit&&!colors.queryAudit)fail('Current contributing-row audit is incomplete. Sort is held rather than dropping evidence.');
  if(proof.status==='verified-no-change')return {proof,patch:null,proposed,spec};
  const patch={rows:proposed.rows,pointColors:colors.pointColors,categoryColorSlots:colors.categoryColorSlots,sourceLinks:links,sourceRows:project.sourceRows?.length?rowOrder.map(i=>project.sourceRows[i]):[],dataBases:project.dataBases?.length?rowOrder.map(i=>project.dataBases[i]):[],queryAudit:project.queryAudit?colors.queryAudit:null,markers:remap.markers,comparisonFrom:remap.comparisonFrom,comparisonTo:remap.comparisonTo,detachedLegends:remap.detachedLegends,legendNames:remap.legendNames,legendStyles:remap.legendStyles,legendPositions:remap.legendPositions,hiddenLegends:remap.hiddenLegends,motionElements:remap.motionElements,motionElementOrder:remap.motionElementOrder};
  return {proof,patch,proposed,spec};
 }
 function review(command,before,result,signal,current){
  if(!current()||signal?.aborted)return Promise.resolve('stale');
  return new Promise(resolve=>{
   const d=document.createElement('dialog');d.className='cfExplicitSort';d.setAttribute('aria-labelledby','cfExplicitSortTitle');d.style.cssText='box-sizing:border-box;width:min(530px,94vw);max-height:90dvh;padding:0;border:1px solid #62626e;border-radius:14px;background:#202126;color:#f4f4f6;overflow:hidden';
   d.innerHTML='<style>.cfExplicitSort[open]{display:flex;flex-direction:column}.cfExplicitSort .cfSortBody{padding:18px;overflow:auto;min-height:0;overflow-wrap:anywhere}.cfExplicitSort h2{font-size:18px;margin:0 0 10px}.cfExplicitSort p{font-size:14px;line-height:1.4}.cfExplicitSort table{width:100%;font-size:13px;border-collapse:collapse}.cfExplicitSort :is(th,td){text-align:left;padding:6px;border-bottom:1px solid #51515a;overflow-wrap:anywhere}.cfExplicitSort footer{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:9px;border-top:1px solid #565661;padding:12px 18px}.cfExplicitSort button{min-height:40px;padding:8px 15px;border-radius:8px;font:inherit;background:#37373e;color:inherit;border:1px solid #898991}.cfExplicitSort [data-sort-confirm]{background:#e6deff;color:#211d2a}.cfExplicitSort button:focus-visible{outline:2px solid #d4bbff;outline-offset:2px}.cfExplicitSort::backdrop{background:#0009}</style><div class="cfSortBody"><h2 id="cfExplicitSortTitle"></h2><p data-sort-policy>Equal values keep their current table order. Missing cells go last in either direction. All numeric columns and their row associations stay intact. No data is sent to AI.</p><p data-sort-count></p><table><caption>Proposed complete table row order (selected metric)</caption><thead><tr><th scope="col">Current row</th><th scope="col">Category</th><th scope="col" data-sort-header></th></tr></thead><tbody></tbody></table></div><footer><button type="button" data-sort-cancel>Cancel</button><button type="button" data-sort-confirm></button></footer>';
   d.querySelector('h2').textContent='Sort '+command.name+' '+(command.direction==='asc'?'ascending':'descending')+'?';d.querySelector('[data-sort-count]').textContent=before.rows.length+' rows · '+(result.patch?'Current values and known row-linked evidence preserved.':'Already in the requested order. No chart changes needed.');d.querySelector('[data-sort-header]').textContent=command.name;d.querySelector('[data-sort-confirm]').textContent=result.patch?'Apply sort':'Confirm no change';
   for(const [index,old] of result.proof.rowOrder.entries()){const tr=document.createElement('tr');tr.dataset.sortOriginalRow=String(old);for(const value of [old+1,result.proposed.rows[index][0],result.proposed.rows[index][command.columnIndex]===null?'Missing':String(result.proposed.rows[index][command.columnIndex])]){const td=document.createElement('td');td.textContent=String(value);tr.append(td)}d.querySelector('tbody').append(tr)}
   let done=false,timer;const cleanup=answer=>{if(done)return;done=true;clearInterval(timer);signal?.removeEventListener('abort',abort);window.removeEventListener('hashchange',stale);if(d.open)d.close();d.remove();resolve(answer)},abort=()=>cleanup('cancel'),stale=()=>cleanup('stale');
   d.addEventListener('cancel',e=>{e.preventDefault();cleanup('cancel')});d.addEventListener('close',()=>cleanup('cancel'));d.querySelector('[data-sort-cancel]').onclick=()=>cleanup('cancel');d.querySelector('[data-sort-confirm]').onclick=()=>cleanup(current()&&!signal?.aborted?'apply':'stale');
   signal?.addEventListener('abort',abort,{once:true});window.addEventListener('hashchange',stale);document.body.append(d);d.showModal();d.querySelector('[data-sort-cancel]').focus();timer=setInterval(()=>{if(!current(false))stale()},200);
  });
 }
 const api=Object.freeze({intent,plan,review});if(common)module.exports=api;else root.ChartformExplicitSort=api;
})(globalThis);
