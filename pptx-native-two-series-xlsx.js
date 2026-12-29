// Local native refresh: two independent series in ONE ordinary
// native chart, one embedded worksheet and one explicit General XLSX source.
// Existing single-series, distinct-chart batch and overlap guards unchanged.
(function(root){
 'use strict';
 const common=typeof module!=='undefined'&&module.exports;
 const Revision=common?require('./pptx-revise.js'):root.PptxRevision,Import=common?require('./pptx-import.js'):root.PptxImport,Workbook=common?require('./pptx-native-workbook.js'):root.PptxNativeWorkbook;
 const MiB=1024*1024,limit=48*MiB,innerLimit=8*MiB,pptxType='application/vnd.openxmlformats-officedocument.presentationml.presentation',xlsxType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
 const S='http://schemas.openxmlformats.org/spreadsheetml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',P='http://schemas.openxmlformats.org/package/2006/relationships',C='http://schemas.openxmlformats.org/drawingml/2006/chart';
 const fail=m=>{throw Error(m)},eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),keys=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(n=>Object.hasOwn(v,n)),sha=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
 const same=(a,b)=>a&&b&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&a[k]===b[k]),freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
 const safeLabel=v=>typeof v==='string'&&v.length>0&&v.length<=160&&v===v.trim()&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v);
 const nat=v=>typeof v==='string'&&/^[1-9]\d*$/.test(v)&&Number.isSafeInteger(Number(v))&&Number(v)<=4294967295;
 const idKeys=['sha256','slideNumber','slidePart','frameId','chartPart','workbookPart'],geomKeys=['x','y','w','h','slideWidth','slideHeight'],mappingKeys=['seriesId','seriesName','formula','sourceKey','sourceMetric','chartUnit','sourceUnit','chartPeriod','sourcePeriod'];
 const bytesEqual=(a,b)=>a.length===b.length&&a.every((value,i)=>value===b[i]);
 const fold=v=>v.normalize('NFKC').toLowerCase();
 const nums=v=>typeof v==='string'&&/^(0|[1-9]\d*)$/.test(v)&&Number.isSafeInteger(Number(v))&&Number(v)<=4294967295;
 function geometry(g){return keys(g,geomKeys)&&geomKeys.every(k=>Number.isSafeInteger(g[k]))&&g.x>=0&&g.y>=0&&g.w>0&&g.h>0&&g.slideWidth>0&&g.slideHeight>0&&g.x<=g.slideWidth-g.w&&g.y<=g.slideHeight-g.h}
 async function capture(file,ext,max,type){if(!file||typeof file.name!=='string'||!file.name.toLowerCase().endsWith(ext)||!Number.isSafeInteger(file.size)||file.size<=0||file.size>max||typeof file.arrayBuffer!=='function')fail('Choose a valid '+ext+' within its size limit');const bytes=await file.arrayBuffer();if(!(bytes instanceof ArrayBuffer)||bytes.byteLength!==file.size||bytes.byteLength>max)fail('File size changed while reading');return new File([bytes],ext==='.pptx'?'original.pptx':'source.xlsx',{type})}
 function boundedZip(bytes,max){const zip=Import.archive(bytes,max),names=[...zip.entries.keys()];if(new Set(names.map(n=>n.toLowerCase())).size!==names.length||[...zip.entries.values()].reduce((n,e)=>n+e.size,0)>max)fail('Ambiguous or oversized native package');return zip}
 async function archive(file){return boundedZip(new Uint8Array(await file.arrayBuffer()),limit)}
 const asFile=blob=>new File([blob],'original.pptx',{type:pptxType});
 const direct=(n,name,ns)=>{const list=Array.from(n?.children||[]).filter(x=>x.localName===name);if(list.length!==1||list[0].namespaceURI!==ns)fail('Missing or ambiguous '+name);return list[0]};
 function exactTarget(input,scoped=false){
  const declared=input&&Object.getOwnPropertyDescriptor(input,'sourceNumberMode');if(declared&&(!declared.enumerable||!Object.hasOwn(declared,'value')||declared.value!=='plain-number-display-1-4'||scoped))fail('Choose explicit supported plain Number source mode only for ordinary two-series refresh.');
  const t=structuredClone(input),i=t?.identity,f=t?.frameIdentity,m=t?.mappings,plain=!scoped&&t?.sourceNumberMode==='plain-number-display-1-4';
  if(!keys(t,['identity','frameIdentity','geometry','selection','mappings',...(scoped?['bodyScope']:[]),...(plain?['sourceNumberMode']:[])])||!keys(i,idKeys)||!keys(f,[...idKeys,'chartRelId'])||!sha(i.sha256)||!Number.isInteger(i.slideNumber)||i.slideNumber<1||i.slideNumber>30||!nat(i.frameId)||!['slidePart','chartPart','workbookPart'].every(k=>typeof i[k]==='string'&&i[k])||!same(i,Object.fromEntries(idKeys.map(k=>[k,f[k]])))||typeof f.chartRelId!=='string'||!f.chartRelId||!geometry(t.geometry)||!sha(t.selection?.sourceSHA256)||t.selection.selectable!==true)fail('Choose one exact ordinary native slide, verified frame placement and visible worksheet');
  if(!Array.isArray(m)||m.length!==2||m.some(x=>!keys(x,mappingKeys)||mappingKeys.some(k=>!safeLabel(x[k]))||!nums(x.seriesId)||x.sourceKey===x.sourceMetric||x.chartUnit!==x.sourceUnit||x.chartPeriod!==x.sourcePeriod))fail('Choose exactly two explicit series, columns and matching chart/source units and periods');
  if(m[0].seriesId===m[1].seriesId||m[0].sourceMetric===m[1].sourceMetric||m[0].sourceKey!==m[1].sourceKey||m[0].chartUnit!==m[1].chartUnit)fail('Choose distinct series and metric columns, one exact category column and one compatible chart-axis unit');
  if(scoped&&(!keys(t.bodyScope,['identity','placement','target'])||t.bodyScope.identity?.sha256!==i.sha256||t.bodyScope.identity?.slideNumber!==i.slideNumber||t.bodyScope.identity?.slidePart!==i.slidePart))fail('Choose an exact same-slide body with the selected chart frame.');
  return t;
 }
 async function planFor(file,zip,target){
  const i=target.identity,cat=await Revision.listChartFrames(file,i.slideNumber),f=cat.frames[0],scoped=!!target.bodyScope;
  let plan;if(scoped){const explicit=await Revision.previewFrame(file,target.frameIdentity);if(!same(explicit.identity,target.frameIdentity))fail('Explicit native frame identity changed');plan={...explicit,identity:i};}else plan=await Revision.preview(file,i.slideNumber);
  if(scoped){const body=await Revision.chartBody.preview(file,target.bodyScope.identity,{identity:target.frameIdentity,geometry:target.geometry});if(body.hidden||!eq(body.identity,target.bodyScope.identity)||!eq(body.placement,target.bodyScope.placement)||!eq(body.body,target.bodyScope.target))fail('Same-slide body scope or physical placement changed');}
  if(cat.sha256!==i.sha256||cat.frames.length!==1||!f?.supported||f.chartType||!same(f.identity,target.frameIdentity)||!same(f.geometry,target.geometry)||!geometry(f.geometry)||!f.placement||!same(plan.identity,i)||plan.valueConstraint)fail('Choose one independently verified ordinary single-chart slide; identity or geometry changed');
  const slide=await zip.xml(i.slidePart),visible=Import.slideVisible(slide),ids=Array.from(slide.getElementsByTagNameNS('*','cNvPr'),n=>n.getAttribute('id'));
  if(slide.namespaceURI!=='http://schemas.openxmlformats.org/presentationml/2006/main'||!visible||slide.getElementsByTagNameNS('*','chart').length!==1||ids.some(id=>!nat(id))||new Set(ids).size!==ids.length)fail('Choose a visible standalone top-level chart with unique verified shape IDs');
  const selected=target.mappings.map(m=>plan.series.find(s=>s.id===m.seriesId&&s.name===m.seriesName&&s.formula===m.formula));
  if(selected.some(s=>!s||s.values.length<1||s.values.length>500||s.values.some((v,k)=>!Revision.validNativeNumber(v)||s.sourceErrors[k]!==null))||!eq(selected[0].categories,selected[1].categories))fail('Choose two exact finite source-verified series with one shared category set');
  return {plan,frame:{index:f.index,frameId:f.frameId,frameName:f.frameName,chartTitle:f.chartTitle,geometry:f.geometry,placement:f.placement},selected};
 }
 // Full numerical ranges, not just changed rows, must be disjoint from all
 // other formulas. Category ranges may be shared only outside these values.
 async function embeddedTarget(zip,target,selected){
  const chart=await zip.xml(target.identity.chartPart),plot=direct(direct(chart,'chart',C),'plotArea',C),groups=Array.from(plot.children).filter(x=>/Chart$/.test(x.localName));
  if(groups.length!==1||groups[0].namespaceURI!==C||!['barChart','lineChart'].includes(groups[0].localName))fail('Ordinary clustered column/bar or standard line chart only');
  const ranges=selected.map(s=>Import.range(s.formula));if(ranges[0].sheet!==ranges[1].sheet)fail('Both numerical series must use the same physical embedded worksheet');
  const formulas=Array.from(chart.getElementsByTagNameNS('*','f'),n=>n.textContent),parsed=formulas.map(Import.range);
  for(const [j,s] of selected.entries()){
   const own=ranges[j],cells=new Set(own.cells);if(formulas.filter(v=>v===s.formula).length!==1||own.cells.length!==s.values.length)fail('Shared or ambiguous native numerical formula');
   for(const [k,other] of parsed.entries())if(formulas[k]!==s.formula&&fold(other.sheet)===fold(own.sheet)&&other.cells.some(v=>cells.has(v)))fail('Complete selected numerical range overlaps another chart formula');
  }
  const book=boundedZip(await zip.part(target.identity.workbookPart,innerLimit),innerLimit),manifest=await book.xml('xl/workbook.xml'),rel=await book.xml('xl/_rels/workbook.xml.rels');
  if(manifest.namespaceURI!==S||manifest.localName!=='workbook'||rel.namespaceURI!==P||rel.localName!=='Relationships')fail('Unsupported embedded workbook structure');
  const links=new Map();for(const node of rel.children){const id=node.getAttribute('Id');if(node.namespaceURI!==P||node.localName!=='Relationship'||!id||links.has(id))fail('Ambiguous embedded workbook relationship');links.set(id,node)}
  const sheets=Array.from(direct(manifest,'sheets',S).children),names=new Set(),paths=new Set();let selectedPath=null;
  for(const sheet of sheets){const name=sheet.getAttribute('name'),ids=Array.from(sheet.attributes).filter(a=>a.namespaceURI===R&&a.localName==='id'),id=ids[0]?.value,link=links.get(id);
   if(sheet.namespaceURI!==S||sheet.localName!=='sheet'||!safeLabel(name)||names.has(fold(name))||ids.length!==1||!link||link.getAttribute('Type')!==R+'/worksheet'||!['Internal',null].includes(link.getAttribute('TargetMode')))fail('Ambiguous embedded worksheet identity');
   const path=Import.safePart('xl/workbook.xml',link.getAttribute('Target'));if(!/^xl\/worksheets\/[^/]+\.xml$/i.test(path)||paths.has(path.toLowerCase())||!book.entries.has(path))fail('Aliased or missing embedded worksheet');
   names.add(fold(name));paths.add(path.toLowerCase());if(name===ranges[0].sheet){if(![null,'visible'].includes(sheet.getAttribute('state')))fail('Selected embedded worksheet is not visible');selectedPath=path}
  }
  if(!selectedPath)fail('Selected physical embedded worksheet is missing');
  const worksheet=await book.xml(selectedPath);if(worksheet.namespaceURI!==S||worksheet.localName!=='worksheet')fail('Invalid physical embedded worksheet');
  return {book,sheetPart:selectedPath,chartRoot:chart,worksheet,groupTag:groups[0].localName,ranges};
 }
 const prefixFor=(node,name)=>{const m=node.tagName.match(new RegExp('^([A-Za-z_][\\w.-]*:)?'+name+'$'));if(!m)fail('Unsupported native lexical namespace prefix');return (m[1]||'').replace(/[.*+?^${}()|[\]\\]/g,'\\$&')};
 function decode(bytes){const s=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);if(/<!DOCTYPE|<!ENTITY|<!\[CDATA\[|<!--/i.test(s))fail('Unsupported native lexical markup');return s}
 function spans(scope,prefix,tag){const q=prefix+tag,re=new RegExp('<'+q+'(?:\\s[^<>]*?)?(?<!/)>([\\s\\S]*?)</'+q+'\\s*>','g');return [...scope.matchAll(re)].map(m=>({body:m[1],offset:m.index+m[0].indexOf('>')+1,opening:m[0].slice(0,m[0].indexOf('>')+1)}))}
 function oneSpan(scope,prefix,tag){const m=spans(scope,prefix,tag);if(m.length!==1)fail('Cannot independently verify exact '+tag+' native XML span');return m[0]}
 function bodyPath(scope,prefix,path){let offset=0;for(const tag of path){const found=oneSpan(scope,prefix,tag);offset+=found.offset;scope=found.body}return {body:scope,offset}}
 function attr(opening,name){const found=[...opening.matchAll(new RegExp('\\s'+name+'\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')','g'))];return found.length===1?(found[0][1]??found[0][2]):null}
 function numericReplacement(scope,prefix,edit,offset){const value=oneSpan(scope,prefix,'v');if(/[<&]/.test(value.body)||Revision.parseNumericEdit(value.body.trim())!==edit.expected)fail('Cannot independently verify original native lexical number');const start=offset+value.offset;return {start,end:start+value.body.length,value:String(edit.value)}}
 function apply(xml,edits){let result=xml,previous=xml.length;for(const e of edits.sort((a,b)=>b.start-a.start)){if(e.end>previous)fail('Overlapping native lexical changes');result=result.slice(0,e.start)+e.value+result.slice(e.end);previous=e.start}return new TextEncoder().encode(result)}
 function expectedChart(bytes,node,groupTag,entries){
  const xml=decode(bytes),prefix=prefixFor(node,'chartSpace'),group=bodyPath(xml,prefix,['chart','plotArea',groupTag]),allSeries=spans(group.body,prefix,'ser'),changes=[];
  for(const item of entries){const id=item.seriesId,matches=allSeries.filter(s=>{const m=s.body.match(new RegExp('^\\s*<'+prefix+'idx\\s+val\\s*=\\s*(?:"([^"]+)"|\'([^\']+)\')\\s*/>'));return m&&(m[1]??m[2])===id});if(matches.length!==1)fail('Cannot independently verify exact selected series XML span');
   const ser=matches[0],cache=bodyPath(ser.body,prefix,['val','numRef','numCache']),points=spans(cache.body,prefix,'pt');
   for(const edit of item.edits){const selected=points.filter(pt=>attr(pt.opening,'idx')===String(edit.rowIndex));if(selected.length!==1)fail('Cannot independently verify exact selected native cache point');changes.push(numericReplacement(selected[0].body,prefix,edit,group.offset+ser.offset+cache.offset+selected[0].offset))}
  }
  return apply(xml,changes);
 }
 function expectedSheet(bytes,node,entries){
  const xml=decode(bytes),prefix=prefixFor(node,'worksheet'),data=bodyPath(xml,prefix,['sheetData']),cells=spans(data.body,prefix,'c'),changes=[];
  for(const item of entries)for(const edit of item.edits){const coordinate=item.range.cells[edit.rowIndex],matches=cells.filter(c=>attr(c.opening,'r')===coordinate);if(matches.length!==1||new RegExp('<'+prefix+'f(?:\\s|>|/)').test(matches[0].body))fail('Cannot independently verify exact selected worksheet cell');changes.push(numericReplacement(matches[0].body,prefix,edit,data.offset+matches[0].offset))}
  return apply(xml,changes);
 }
 const idFor=(i,seriesId,rowId)=>'slide-'+i.slideNumber+':series-'+seriesId+':'+rowId;
 async function prepare(pptx,xlsx,input,scoped=false){
  const target=exactTarget(input,scoped),[original,source]=await Promise.all([capture(pptx,'.pptx',25*MiB,pptxType),capture(xlsx,'.xlsx',2*MiB,xlsxType)]),zip=await archive(original),{plan,frame,selected}=await planFor(original,zip,target),physical=await embeddedTarget(zip,target,selected);
  const plain=target.sourceNumberMode==='plain-number-display-1-4',table=await (plain?Workbook.readSelectedPlainNumberEvidence(source,target.selection):Workbook.readSelectedGeneral(source,target.selection));if(!eq(table.selection,target.selection))fail('Verified worksheet identity changed');
  const mappedColumns=target.mappings.map(m=>table.headers.indexOf(m.sourceMetric)+1);
  if(plain&&table.formatEvidence.some(e=>e.numberFormatId!==0&&!mappedColumns.includes(e.sourceColumn)))fail('Plain Number opt-in only supports formatted cells in the two explicitly mapped metric columns.');
  const entries=[];
  for(const [j,mapping] of target.mappings.entries()){
   const verified=await Workbook.preview(plan,source,target.selection,mapping),p=verified.sourceProposal;
   if(verified.sourceSHA256!==target.selection.sourceSHA256||!eq(verified.selection,target.selection)||!p.candidates.length)fail('Each selected series needs a changed value and current verified worksheet identity');
   const series=selected[j],range=physical.ranges[j],evidence=plain?table.formatEvidence.filter(e=>e.sourceColumn===mappedColumns[j]):null;
   if(plain&&(evidence.length!==table.rows.length||evidence.some((e,i)=>e.sourceRecord!==i+2||e.rawLexical!==table.rows[i][mappedColumns[j]-1]||![0,1,2,3,4].includes(e.numberFormatId))))fail('Exact raw source cell format evidence is incomplete.');
   const candidates=p.candidates.map(c=>{const fmt=plain?evidence[c.sourceRecord-2]:null;if(plain&&(!fmt||fmt.rawLexical!==c.raw||fmt.sourceColumn!==c.sourceColumn))fail('Source cell format evidence differs from proposed raw value.');return {...structuredClone(c),id:idFor(plan.identity,series.id,c.id),seriesId:series.id,seriesName:series.name,worksheet:target.selection.name,...(plain?{sourceNumberFormat:fmt}:{})}});
   entries.push({mapping,verified,sourceMapping:{...Workbook.mappingEvidence(table,mapping,plain?'strict-plain-number':'general'),...(plain?{formatEvidence:evidence}:{})},seriesId:series.id,range,candidates,edits:p.candidates.map(c=>({rowIndex:c.rowIndex,expected:c.before,value:c.after}))});
  }
  entries.sort((a,b)=>plan.series.findIndex(s=>s.id===a.seriesId)-plan.series.findIndex(s=>s.id===b.seriesId));
  const oldChart=await zip.part(target.identity.chartPart,limit),oldSheet=await physical.book.part(physical.sheetPart,innerLimit),chartExpected=expectedChart(oldChart,physical.chartRoot,physical.groupTag,entries),sheetExpected=expectedSheet(oldSheet,physical.worksheet,entries);
  return {original,source,zip,target,plan,frame,physical,entries,oldChart,oldSheet,chartExpected,sheetExpected,proposal:freeze({kind:plain?'nativeOneChartTwoSeriesPlainNumberXlsx':'nativeOneChartTwoSeriesGeneralXlsx',...(plain?{sourceNumberMode:target.sourceNumberMode}:{}),originalSHA256:target.identity.sha256,sourceSHA256:target.selection.sourceSHA256,identity:target.identity,frame,...(scoped?{bodyScope:target.bodyScope}:{}),selection:target.selection,targets:entries.map(e=>({mapping:e.mapping,sourceMapping:e.sourceMapping,matched:e.verified.sourceProposal.summary.matched,changed:e.candidates.length,unchanged:e.verified.sourceProposal.summary.unchanged,planSHA256:e.verified.sourceProposal.planSHA256,selectedTextSHA256:e.verified.sourceProposal.sourceSHA256})),candidates:entries.flatMap(e=>e.candidates),warnings:[...(plain?['Explicit source plain Number formats 1–4 only; raw stored values unchanged, not displayed rounding or conversion.']:[]),'One shared native chart-axis unit and explicit per-series periods are user-confirmed; no conversion.','Every changed cell in both selected series must be approved. Original slide labels, source text and artwork remain unchanged.']})};
 }
 async function preview(pptx,xlsx,input,scoped=false){return (await prepare(pptx,xlsx,input,scoped)).proposal}
 // The explicit source Number attestation is an own literal data value
 // captured before asynchronous verification. Never acquire consent from
 // a late-mutated options object or invoke an accessor.
 function capturePlainAttestation(input,options){
  const mode=input&&Object.getOwnPropertyDescriptor(input,'sourceNumberMode');
  if(!mode||!Object.hasOwn(mode,'value')||mode.value!=='plain-number-display-1-4')return ()=>false;
  if(!options||Object.getPrototypeOf(options)!==Object.prototype)fail('Explicitly confirm raw stored source Number values, not displayed rounding or conversion.');
  const name='acknowledgePlainNumberDisplay',initial=Object.getOwnPropertyDescriptor(options,name);
  if(!initial||!initial.enumerable||!Object.hasOwn(initial,'value')||initial.value!==true)fail('Explicitly confirm raw stored source Number values, not displayed rounding or conversion.');
  return ()=>{const m=Object.getOwnPropertyDescriptor(input,'sourceNumberMode'),d=Object.getOwnPropertyDescriptor(options,name);if(!m||!m.enumerable||!Object.hasOwn(m,'value')||m.value!==mode.value||m.writable!==mode.writable||m.configurable!==mode.configurable||!d||!d.enumerable||!Object.hasOwn(d,'value')||d.value!==true||d.writable!==initial.writable||d.configurable!==initial.configurable)fail('Raw stored source Number confirmation changed; review again.');return true};
 }
 async function buildStage(current,reviewed,ids,attested=false){
  if(current.target.sourceNumberMode&&attested!==true)fail('Explicitly confirm raw stored source Number values, not displayed rounding or conversion.');
  if(!eq(current.proposal,reviewed))fail('Original, source, frame, series, mapping or proposal changed; preview again');
  const wanted=current.proposal.candidates.map(c=>c.id);Workbook.validateApprovalIds(ids,wanted,{requireAll:true,message:'Explicitly approve every changed cell of both selected series; no partial batch'});
  const drafts=[];for(const entry of current.entries){const local=entry.verified.sourceProposal.candidates.map(c=>c.id),draft=await Workbook.stageSelection(current.plan,current.source,current.target.selection,entry.mapping,entry.verified,local);
   if(!same(draft.identity,current.target.identity)||draft.change.kind!=='seriesValues'||draft.change.seriesId!==entry.seriesId||!eq(draft.change.edits,entry.edits))fail('Fresh source draft no longer matches approved series rows');drafts.push(draft)}
  return freeze({kind:current.target.sourceNumberMode?'nativeOneChartTwoSeriesPlainNumberXlsxReview':'nativeOneChartTwoSeriesGeneralXlsxReview',...(current.target.sourceNumberMode?{acknowledgePlainNumberDisplay:true}:{}),originalSHA256:current.proposal.originalSHA256,sourceSHA256:current.proposal.sourceSHA256,reviewedProposalSHA256:await Workbook.reviewFingerprint(current.proposal),selectedIds:wanted,drafts});
 }
 async function stageSelection(pptx,xlsx,input,proposal,selectedIds,scoped=false,options={}){const attestation=capturePlainAttestation(input,options),reviewed=structuredClone(proposal),ids=Workbook.validateApprovalIds(selectedIds,null,{message:'Explicitly approve every changed cell of both selected series; no partial batch'}),current=await prepare(pptx,xlsx,input,scoped),result=await buildStage(current,reviewed,ids,attestation());attestation();return result}
 async function compareParts(before,after,allowed,max){
  const names=[...before.entries.keys()].sort();if(!eq(names,[...after.entries.keys()].sort()))fail('Package part list changed');
  const set=new Set(allowed);if(set.size!==allowed.length)fail('Ambiguous approved parts');
  let untouched=0,changed=0;for(const name of names){const [a,b]=await Promise.all([before.part(name,max),after.part(name,max)]),sameBytes=bytesEqual(a,b);if(set.has(name)){if(sameBytes)fail('Approved part did not change');changed++}else{if(!sameBytes)fail('Unrelated package part changed');untouched++}}if(changed!==set.size)fail('Approved part not present');return untouched;
 }
 function expectedPlan(current,entries){const plan=structuredClone(current.plan);for(const entry of entries){const series=plan.series.find(s=>s.id===entry.seriesId);for(const e of entry.edits)series.values[e.rowIndex]=e.value}return plan}
 function comparable(plan){const {identity,coverage,...data}=plan,{sha256,...target}=identity;return {target,data}}
 async function verifyResult(file,digest,current,entries,expectedChartBytes,expectedSheetBytes){
  const i=current.target.identity,zip=await archive(file),allowed=[i.chartPart,i.workbookPart],untouched=await compareParts(current.zip,zip,allowed,limit),book=boundedZip(await zip.part(i.workbookPart,innerLimit),innerLimit),inner=await compareParts(current.physical.book,book,[current.physical.sheetPart],innerLimit);
  if(!bytesEqual(expectedChartBytes,await zip.part(i.chartPart,limit))||!bytesEqual(expectedSheetBytes,await book.part(current.physical.sheetPart,innerLimit)))fail('Independent chart cache or worksheet lexical proof failed; nondata changed');
  const now={...current.target,identity:{...i,sha256:digest},frameIdentity:{...current.target.frameIdentity,sha256:digest},...(current.target.bodyScope?{bodyScope:{...current.target.bodyScope,identity:{...current.target.bodyScope.identity,sha256:digest}}}:{})},actual=await planFor(file,zip,now);
  if(!eq(actual.frame,current.frame)||!eq(comparable(actual.plan),comparable(expectedPlan(current,entries))))fail('Final native chart series/geometry differ from reviewed values');
  return {actual,untouched,inner};
 }
 async function reviseBatch(pptx,xlsx,input,reviewed,staged,options={},scoped=false){
  const attestation=capturePlainAttestation(input,options),{approveAll=false,JSZip=root.JSZip}=options;
  if(approveAll!==true)fail('Explicitly approve the complete current two-series refresh before download');
  Workbook.validateApprovalIds(staged?.selectedIds,null,{message:'Explicitly approve every changed cell of both selected series; no partial batch'});
  const review=structuredClone(reviewed),approval=structuredClone(staged),current=await prepare(pptx,xlsx,input,scoped),fresh=await buildStage(current,review,approval?.selectedIds,attestation());attestation();
  if(!eq(fresh,approval))fail('Final review changed; stage and approve again');
  const allowed=[current.target.identity.chartPart,current.target.identity.workbookPart],sheet=[current.physical.sheetPart],dry=[];
  // Independently dry-run both edits against the original package. The
  // second cannot depend on any earlier manipulation of the same parts.
  for(const [j,entry] of current.entries.entries()){
   attestation();const result=await Revision.revise(current.original,scoped?{...fresh.drafts[j],identity:current.target.frameIdentity}:fresh.drafts[j],{JSZip});if(!eq(result.changedParts,allowed)||!eq(result.changedWorkbookParts,sheet))fail('Unexpected independently verified native change scope');
   const file=asFile(result.file),chart=expectedChart(current.oldChart,current.physical.chartRoot,current.physical.groupTag,[entry]),worksheet=expectedSheet(current.oldSheet,current.physical.worksheet,[entry]),proof=await verifyResult(file,result.sha256,current,[entry],chart,worksheet);attestation();dry.push({file,result,proof});
  }
  attestation();const first=dry[0],second=await Revision.revise(first.file,{...fresh.drafts[1],identity:scoped?{...current.target.frameIdentity,sha256:first.result.sha256}:first.proof.actual.plan.identity},{JSZip});
  if(!eq(second.changedParts,allowed)||!eq(second.changedWorkbookParts,sheet))fail('Unexpected combined native change scope');
  const final=await verifyResult(asFile(second.file),second.sha256,current,current.entries,current.chartExpected,current.sheetExpected);attestation();
  return {file:second.file,sha256:second.sha256,changedParts:allowed,verifiedUnchangedParts:final.untouched,changedWorkbookParts:sheet,verifiedUnchangedWorkbookParts:final.inner};
 }
 // Frame-aware entry points are separate; ordinary slide-wide behavior remains strict.
 const withSameSlide=Object.freeze({preview:(p,x,i)=>preview(p,x,i,true),stageSelection:(p,x,i,r,ids)=>stageSelection(p,x,i,r,ids,true),reviseBatch:(p,x,i,r,s,o)=>reviseBatch(p,x,i,r,s,o,true)});
 const api=Object.freeze({preview:(p,x,i)=>preview(p,x,i),stageSelection:(p,x,i,r,ids,o)=>stageSelection(p,x,i,r,ids,false,o),reviseBatch:(p,x,i,r,s,o)=>reviseBatch(p,x,i,r,s,o),withSameSlide});if(common)module.exports=api;else root.PptxNativeTwoSeriesXlsx=api;
})(globalThis);
