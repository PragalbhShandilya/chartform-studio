// Strict local numeric row filtering, with explicit reviewed subset proof.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports,Oracle=common?require('./filter-oracle.js'):root.ChartformFilterOracle,Sort=common?require('./explicit-sort.js'):root.ChartformExplicitSort;
const fail=m=>{throw Error(m)},near=s=>s.normalize('NFKC').toLowerCase(),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const help='Use one exact current numeric header and comparison, for example “Filter Revenue > 10”. Missing cells are excluded. No other edits are applied.';
const operators=Object.freeze({'>':'gt','>=':'gte','<':'lt','<=':'lte','=':'eq','==':'eq','!=':'neq'});
function intent(text,headers){
 if(typeof text!=='string'||!text.trim())return {kind:'other'};
 const p=text.trim();
 // Do not send explicit or ambiguous row-filter requests to a model.
 if(!/\b(?:filter|filtered|filtering)\b/i.test(p)&&!/^\s*(?:please\s+)?(?:keep|show|retain|include|exclude|remove|drop)\s+(?:(?:only\s+)?(?:rows|categories|observations)\b|only\b)/i.test(p))return {kind:'other'};
 const held={kind:'held',message:help};
 if(/\b(?:do not|don't|never|without|instead of|rather than)\b/i.test(p))return held;
 const m=/^(?:please\s+)?filter\s+(.+?)\s*(>=|<=|!=|==|>|<|=)\s*(-?(?:0|[1-9]\d*)(?:\.\d+)?)[.!]?$/i.exec(p);
 if(!m||!Array.isArray(headers))return held;
 let name=m[1].trim(),quoted=false;
 if(name.startsWith('"')&&name.endsWith('"')&&!name.slice(1,-1).includes('"')){name=name.slice(1,-1);quoted=true}
 if(!name||name.length>120||name!==name.trim()||/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(name)||!quoted&&(/[="'“”;,<>!]/.test(name)||/\b(?:and|or|then|except|with|before|after|instead)\b/i.test(name)))return held;
 const hits=headers.flatMap((h,i)=>typeof h==='string'&&near(h)===near(name)?[i]:[]);
 const threshold=Number(m[3]);
 if(hits.length!==1||hits[0]===0||headers[hits[0]]!==name||!Number.isFinite(threshold)||Math.abs(threshold)>1e100||Object.is(threshold,-0)||m[3].replace(/[.\-]/g,'').length>15)return held;
 return {kind:'filter',name,symbol:m[2],spec:{kind:'numeric',columnIndex:hits[0],operator:operators[m[2]],threshold,missing:'exclude',order:'preserve'}};
}
const cmp={gt:(a,b)=>a>b,gte:(a,b)=>a>=b,lt:(a,b)=>a<b,lte:(a,b)=>a<=b,eq:(a,b)=>Object.is(a,b),neq:(a,b)=>!Object.is(a,b)};
function plan(project,command,helpers){
 if(!command||command.kind!=='filter')fail(help);
 // Existing exact whole-row sort preflight verifies complete supported ordinary
 // table, shape, source and positional identities independently. It never mutates.
 const sc=Sort.intent('Sort "'+command.name+'" ascending',project?.headers);
 if(sc.kind!=='sort'||sc.columnIndex!==command.spec.columnIndex)fail(help);
 Sort.plan(project,sc,helpers);
 if(project.referenceImage||project.keepInk||project.activeRules||project.colourRules?.length||project.queryAudit||project.overlays?.length||Object.keys(project.manualInk||{}).length||Object.keys(project.legendPositions||{}).length||Object.keys(project.detachedLegends||{}).length||project.markers?.some(m=>Object.keys(m).some(k=>!['index','note','fontSize','font','color'].includes(k))))fail('This chart has query-derived audit, overlays or individually positioned content. Filter is held to preserve its evidence and layout.');
 const before={headers:project.headers,rows:project.rows},spec=command.spec;if(!Object.hasOwn(cmp,spec.operator))fail(help);const rowOrder=before.rows.flatMap((r,i)=>r[spec.columnIndex]!==null&&cmp[spec.operator](r[spec.columnIndex],spec.threshold)?[i]:[]);
 const proposed={headers:before.headers,rows:rowOrder.map(i=>before.rows[i])},proof=Oracle.verifyExplicitFilter(before,proposed,spec);
 if(proof.canApply!==false||!['verified','verified-no-change'].includes(proof.status)||!same(proof.rowOrder,rowOrder))fail('Exact filter held: '+(proof.reason==='empty-filter-result'?'no matching rows. The current chart was preserved.':proof.reason||'row subset could not be verified.'));
 if(proof.status==='verified-no-change')return {proof,patch:null,proposed,spec};
 const rowMap=new Map(rowOrder.map((old,i)=>[old,i])),keep=i=>rowMap.has(i),point=k=>keep(Number(k.split(':')[0])),legend=k=>!k.startsWith('point:')&&!k.startsWith('category:')||k.startsWith('point:')&&point(k.slice(6))||k.startsWith('category:')&&keep(Number(k.slice(9)));
 // Deliberately hold any dropped marked/styled row rather than silently discard
 // its content. Unmarked dropped rows and their source associations are visible
 // in the complete review. All retained row-linked metadata uses original index.
 if(Object.keys(project.pointColors||{}).some(k=>!point(k))||Object.keys(project.detachedLegends||{}).some(k=>!point(k))||(project.markers||[]).some(m=>!keep(m.index))||[project.comparisonFrom,project.comparisonTo].some(i=>i!=null&&!keep(i))||['legendNames','legendStyles','legendPositions'].some(f=>Object.keys(project[f]||{}).some(k=>!legend(k)))||(project.hiddenLegends||[]).some(k=>!legend(k)))fail('The filter would remove a marked, compared or custom-styled row. Remove or revise that row-specific content separately before filtering. No changes were applied.');
 // Custom order, panels, anchored/readout/positioned/custom animation held by
 // sort preflight. Explicit identity order changes length, so preserve identity.
 const columnOrder=proof.columnOrder,columnMap=new Map(columnOrder.map((old,i)=>[old,i])),permutation={rowOrder,columnOrder,rowMap,columnMap};
 const colors=helpers.chartPermutationColors(project,permutation,{}),remap=helpers.chartRemapRows(project,i=>rowMap.get(i));
 if(project.queryAudit&&!colors.queryAudit)fail('Current contributing-row audit cannot be preserved.');
 const patch={rows:proposed.rows,categoryOrder:project.categoryOrder?.length?rowOrder.map((_,i)=>i):[],pointColors:colors.pointColors,categoryColorSlots:colors.categoryColorSlots,sourceLinks:project.sourceLinks||[],sourceRows:project.sourceRows?.length?rowOrder.map(i=>project.sourceRows[i]):[],dataBases:project.dataBases?.length?rowOrder.map(i=>project.dataBases[i]):[],queryAudit:project.queryAudit?colors.queryAudit:null,markers:remap.markers,comparisonFrom:remap.comparisonFrom,comparisonTo:remap.comparisonTo,detachedLegends:remap.detachedLegends,legendNames:remap.legendNames,legendStyles:remap.legendStyles,legendPositions:remap.legendPositions,hiddenLegends:remap.hiddenLegends,motionElements:remap.motionElements,motionElementOrder:remap.motionElementOrder};
 if(Number.isSafeInteger(project.rowCount))patch.rowCount=rowOrder.length;
 return {proof,patch,proposed,spec};
}
function review(command,before,result,signal,current){
 if(!current()||signal?.aborted)return Promise.resolve('stale');
 return new Promise(resolve=>{
 const d=document.createElement('dialog');d.className='cfExplicitFilter';d.setAttribute('aria-labelledby','cfExplicitFilterTitle');d.style.cssText='box-sizing:border-box;width:min(550px,94vw);max-height:90dvh;padding:0;border:1px solid #62626e;border-radius:14px;background:#202126;color:#f4f4f6;overflow:hidden';
 d.innerHTML='<style>.cfExplicitFilter[open]{display:flex;flex-direction:column}.cfExplicitFilter .cfFilterBody{padding:18px;overflow:auto;min-height:0;overflow-wrap:anywhere}.cfExplicitFilter h2{font-size:18px;margin:0 0 10px}.cfExplicitFilter p{font-size:14px;line-height:1.4}.cfExplicitFilter table{width:100%;font-size:13px;border-collapse:collapse}.cfExplicitFilter :is(th,td){text-align:left;padding:6px;border-bottom:1px solid #51515a;overflow-wrap:anywhere}.cfExplicitFilter footer{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:9px;border-top:1px solid #565661;padding:12px 18px}.cfExplicitFilter button{min-height:40px;padding:8px 15px;border-radius:8px;font:inherit;background:#37373e;color:inherit;border:1px solid #898991}.cfExplicitFilter [data-filter-confirm]{background:#e6deff;color:#211d2a}.cfExplicitFilter button:focus-visible{outline:2px solid #d4bbff;outline-offset:2px}.cfExplicitFilter::backdrop{background:#0009}</style><div class="cfFilterBody"><h2 id="cfExplicitFilterTitle"></h2><p data-filter-policy>Missing cells are excluded. Retained rows keep their original order, values and any existing source associations. Dropped rows are removed from this chart only. No data is sent to AI.</p><p data-filter-count></p><table><caption>Complete current row review (selected metric)</caption><thead><tr><th scope="col">Row</th><th scope="col">Category</th><th scope="col" data-filter-header></th><th scope="col">Decision</th></tr></thead><tbody></tbody></table></div><footer><button type="button" data-filter-cancel>Cancel</button><button type="button" data-filter-confirm></button></footer>';
 d.querySelector('h2').textContent='Filter '+command.name+' '+command.symbol+' '+command.spec.threshold+'?';d.querySelector('[data-filter-count]').textContent=result.proof.rowOrder.length+' kept · '+(before.rows.length-result.proof.rowOrder.length)+' dropped. '+(result.patch?'':'No chart changes needed.');d.querySelector('[data-filter-header]').textContent=command.name;d.querySelector('[data-filter-confirm]').textContent=result.patch?'Apply filter':'Confirm no change';
 const keep=new Set(result.proof.rowOrder);
 for(const [i,r] of before.rows.entries()){const tr=document.createElement('tr');tr.dataset.filterOriginalRow=String(i);tr.dataset.filterDecision=keep.has(i)?'keep':'drop';for(const v of [i+1,r[0],r[command.spec.columnIndex]===null?'Missing':String(r[command.spec.columnIndex]),keep.has(i)?'Keep':'Drop']){const td=document.createElement('td');td.textContent=String(v);tr.append(td)}d.querySelector('tbody').append(tr)}
 let done=false,timer;const cleanup=answer=>{if(done)return;done=true;clearInterval(timer);signal?.removeEventListener('abort',abort);window.removeEventListener('hashchange',stale);if(d.open)d.close();d.remove();resolve(answer)},abort=()=>cleanup('cancel'),stale=()=>cleanup('stale');
 d.addEventListener('cancel',e=>{e.preventDefault();cleanup('cancel')});d.addEventListener('close',()=>cleanup('cancel'));d.querySelector('[data-filter-cancel]').onclick=()=>cleanup('cancel');d.querySelector('[data-filter-confirm]').onclick=()=>cleanup(current()&&!signal?.aborted?'apply':'stale');
 signal?.addEventListener('abort',abort,{once:true});window.addEventListener('hashchange',stale);document.body.append(d);d.showModal();d.querySelector('[data-filter-cancel]').focus();timer=setInterval(()=>{if(!current(false))stale()},200);
 });
}
const api=Object.freeze({intent,plan,review});if(common)module.exports=api;else root.ChartformExplicitFilter=api;
})(globalThis);
