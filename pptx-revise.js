// Bounded, local prototype for patching a supported native PPTX in place
// inside a NEW archive. No UI, no source overwrite, no model or remote I/O.
(() => {
 'use strict';
 const common=typeof module!=='undefined'&&module.exports;
 const importer=common?require('./pptx-import.js'):globalThis.PptxImport;
 const MiB=1024*1024,outerLimit=48*MiB,workbookLimit=12*MiB;
 const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}),encoder=new TextEncoder();
 const fail=message=>{throw Error(message)};
 const kids=(el,name)=>Array.from(el?.children||[]).filter(n=>!name||n.localName===name),child=(el,name)=>kids(el,name)[0];
 const all=(el,name)=>Array.from(el?.getElementsByTagNameNS('*',name)||[]),attr=(el,key='val')=>el?.getAttribute(key);
 const relID=el=>Array.from(el?.attributes||[]).find(a=>a.localName==='id'&&a.namespaceURI?.endsWith('/relationships'))?.value;
 const one=(items,message)=>items.length===1?items[0]:fail(message);
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const sameFields=(a,b)=>a&&b&&Object.keys(a).length===Object.keys(b).length&&Object.keys(b).every(k=>a[k]===b[k]);
 const finite=value=>typeof value==='number'&&Number.isFinite(value);
 // Excel's stored number range excludes IEEE-754 subnormals. This editor also
 // retains its narrower upper magnitude guard (1e100) and 15 significant digits.
 const minNormal=2.2250738585072014e-308,maxMagnitude=1e100;
 const validNativeNumber=value=>finite(value)&&(value===0||Math.abs(value)>=minNormal)&&Math.abs(value)<=maxMagnitude&&Number(value.toPrecision(15))===value;
 function parseNumericEdit(raw){
  if(typeof raw!=='string'||raw.length>400||!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw))fail('Enter an exact finite decimal or exponent value.');
  const value=Number(raw),significant=raw.split(/[eE]/)[0].replace(/[^0-9]/g,'').replace(/^0+|0+$/g,'');
  if(significant.length>15||significant.length&&value===0||!validNativeNumber(value))fail('Use exact finite values within 15 significant digits and the supported normal range (or zero).');
  return value===0?0:value;
 }
 const safeText=value=>typeof value==='string'&&value.trim()===value&&value.length>=1&&value.length<=150&&!/[\u0000-\u001f\ufffe\uffff]/.test(value);
 const xmlEscape=text=>text.replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[ch]);
 async function digest(bytes){if(!globalThis.crypto?.subtle)fail('Secure SHA-256 is unavailable');return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('')}
 function archiveBound(bytes,limit){const zip=importer.archive(bytes,limit);const names=[...zip.entries.keys()];if(new Set(names.map(n=>n.toLowerCase())).size!==names.length)fail('Case-ambiguous package part names');const size=[...zip.entries.values()].reduce((total,e)=>total+e.size,0);if(size>limit||[...zip.entries.values()].some(e=>e.size>limit))fail('Expanded package exceeds the revision verification limit');return zip}
 function protectedPackage(zip){if([...zip.entries.keys()].some(name=>/(?:^|\/)vbaProject|^ppt\/activeX\/|^_xmlsignatures\/|signatureOrigin/i.test(name)))fail('Signed, macro-enabled or ActiveX documents cannot be revised safely')}
 async function readRelations(zip,base){const parts=base.split('/'),leaf=parts.pop(),name=[...parts,'_rels',leaf+'.rels'].join('/');if(!zip.entries.has(name))return new Map();const doc=await zip.xml(name),found=new Map();if(doc.localName!=='Relationships')fail('Invalid relationship XML');for(const relation of kids(doc,'Relationship')){const id=attr(relation,'Id');if(!id||found.has(id))fail('Duplicate relationship ID');found.set(id,{id,type:attr(relation,'Type')||'',target:attr(relation,'Target'),external:attr(relation,'TargetMode')==='External'})}return found}
 function resolved(map,base,id,type){const relation=map.get(id);if(!relation||relation.external||!relation.type.endsWith('/'+type))fail('Missing, ambiguous or external '+type+' relationship');return importer.safePart(base,relation.target)}
 function titleCandidate(slideRoot,chartRoot,project){
  const tree=child(child(slideRoot,'cSld'),'spTree'),matches=[];
  const bodyTitle=child(child(chartRoot,'chart'),'title'),chartText=all(bodyTitle,'t');
  if(chartText.map(t=>t.textContent).join('').trim()===project.title){if(chartText.length!==1||all(bodyTitle,'fld').length||all(bodyTitle,'hlinkClick').length)matches.push({error:'Chart title has complex text runs'});else matches.push({kind:'chart',text:chartText[0].textContent})}
  for(const shape of kids(tree,'sp')){if(!importer.objectVisible(shape))continue;const body=child(shape,'txBody'),texts=all(body,'t');if(texts.map(t=>t.textContent).join('').trim()!==project.title)continue;const id=attr(child(child(shape,'nvSpPr'),'cNvPr'),'id');if(texts.length!==1||!/^\d+$/.test(id||'')||all(body,'fld').length||all(body,'hlinkClick').length)matches.push({error:'Slide title has complex text runs'});else matches.push({kind:'slide',shapeId:id,text:texts[0].textContent})}
  if(matches.length!==1)return {supported:false,reason:'Title is ambiguous or not a single editable run'};
  const match=matches[0];return match.error||!safeText(match.text)?{supported:false,reason:match.error||'Title must be a single bounded text run'}:{...match,supported:true};
 }
 async function slideContext(file,slideNumber){
  if(!file||!/^.+\.pptx$/i.test(file.name)||file.size>25*MiB||!Number.isInteger(slideNumber)||slideNumber<1||slideNumber>30)fail('Choose a PPTX up to 25 MB and an explicit slide number (1–30)');
  const bytes=new Uint8Array(await file.arrayBuffer()),zip=archiveBound(bytes,outerLimit);protectedPackage(zip);
  const manifest='ppt/presentation.xml',presentation=await zip.xml(manifest),ids=kids(child(presentation,'sldIdLst'),'sldId');
  if(presentation.localName!=='presentation'||!ids.length||ids.length>30||slideNumber>ids.length)fail('Choose an existing slide from a presentation with 1–30 slides');
  const manifestRels=await readRelations(zip,manifest),slidePart=resolved(manifestRels,manifest,relID(ids[slideNumber-1]),'slide');
  if(new Set(ids.map(id=>resolved(manifestRels,manifest,relID(id),'slide'))).size!==ids.length)fail('Duplicate slide relationship');
  if(!/^ppt\/slides\/[^/]+\.xml$/i.test(slidePart))fail('Unexpected slide part');
  const slideRoot=await zip.xml(slidePart),tree=child(child(slideRoot,'cSld'),'spTree');
  if(slideRoot.localName!=='sld'||!tree)fail('Invalid slide');
  return {bytes,zip,slideNumber,slidePart,slideRelId:relID(ids[slideNumber-1]),slideRelationship:manifestRels.get(relID(ids[slideNumber-1])),slideRoot,tree,presentation,sha256:await digest(bytes),slideRelations:await readRelations(zip,slidePart)};
 }
 // An explicit native frame is identified by its stable nonvisual ID and
 // exact chart relationship and part, never by frame order or a fuzzy title.
 function nativeFrames(context){return kids(context.tree,'graphicFrame').filter(frame=>all(frame,'chart').length);}
 // Read the actual top-level frame transform, not document order or an
 // inferred position. Missing, duplicate, rotated/flipped, off-slide or
 // non-integral coordinates cannot serve as a physical selector.
 function verifiedPlacement(context,frame){
  const pNS='http://schemas.openxmlformats.org/presentationml/2006/main',aNS='http://schemas.openxmlformats.org/drawingml/2006/main';
  const direct=(node,name,namespace)=>{const matches=kids(node,name);return matches.length===1&&matches[0].namespaceURI===namespace?matches[0]:null};
  const integer=(node,key)=>{const raw=attr(node,key);return typeof raw==='string'&&/^[-+]?\d+$/.test(raw)&&Number.isSafeInteger(Number(raw))?Number(raw):null};
  const transform=direct(frame,'xfrm',pNS),size=direct(context.presentation,'sldSz',pNS);
  if(frame.namespaceURI!==pNS||!transform||!size)return {placement:null,geometry:null};
  if((attr(transform,'rot')!=null&&integer(transform,'rot')!==0)||['flipH','flipV'].some(key=>attr(transform,key)!=null&&!['0','false'].includes(attr(transform,key))))return {placement:null,geometry:null};
  const off=direct(transform,'off',aNS),ext=direct(transform,'ext',aNS);
  if(!off||!ext||kids(transform).length!==2||kids(off).length||kids(ext).length)return {placement:null,geometry:null};
  const x=integer(off,'x'),y=integer(off,'y'),w=integer(ext,'cx'),h=integer(ext,'cy'),slideWidth=integer(size,'cx'),slideHeight=integer(size,'cy');
  if([x,y,w,h,slideWidth,slideHeight].some(value=>value===null)||x<0||y<0||w<=0||h<=0||slideWidth<=0||slideHeight<=0||x>slideWidth-w||y>slideHeight-h)return {placement:null,geometry:null};
  return {placement:{x:x/slideWidth,y:y/slideHeight,width:w/slideWidth,height:h/slideHeight},geometry:{x,y,w,h,slideWidth,slideHeight}};
 }
 const positionKey=placement=>placement&&[placement.x,placement.y,placement.width,placement.height].map(value=>(value*100).toFixed(1)).join('/');
 async function frameParts(context,frame,explicit=false){
  if(!importer.objectVisible(frame))fail('Hidden or ambiguous visibility on native chart frame; kept unchanged');
  const {zip,slidePart,slideRoot,slideRelations}=context;
  const chartNode=one(all(frame,'chart'),'Selected frame has ambiguous chart references'),nv=child(child(frame,'nvGraphicFramePr'),'cNvPr'),frameId=attr(nv,'id'),chartRelId=relID(chartNode);
  if(!/^\d+$/.test(frameId||'')||!chartRelId)fail('Selected chart frame has no stable ID or chart relationship');
  if(explicit&&(frame.namespaceURI!=='http://schemas.openxmlformats.org/presentationml/2006/main'||chartNode.namespaceURI!=='http://schemas.openxmlformats.org/drawingml/2006/chart'||chartNode.parentElement?.localName!=='graphicData'||!Array.from(chartNode.attributes||[]).some(a=>a.localName==='id'&&a.namespaceURI==='http://schemas.openxmlformats.org/officeDocument/2006/relationships'&&a.value===chartRelId)))fail('Unsupported native chart frame namespace or structure');
  if(explicit&&(all(slideRoot,'cNvPr').filter(node=>attr(node,'id')===frameId).length!==1||all(slideRoot,'chart').filter(node=>relID(node)===chartRelId).length!==1))fail('Chart frame identity or relationship is ambiguous on this slide');
  const chartPart=resolved(slideRelations,slidePart,chartRelId,'chart');
  if(!/^ppt\/charts\/[^/]+\.xml$/i.test(chartPart))fail('Unexpected chart part');
  const chartRoot=await zip.xml(chartPart);if(explicit&&chartRoot.namespaceURI!=='http://schemas.openxmlformats.org/drawingml/2006/chart')fail('Unsupported native chart part namespace');const chart=child(chartRoot,'chart'),plot=child(chart,'plotArea'),group=one(kids(plot).filter(n=>/Chart$/.test(n.localName)),'Selected chart group is ambiguous');
  const workbookPart=resolved(await readRelations(zip,chartPart),chartPart,relID(one(kids(chartRoot,'externalData'),'Selected chart has no unique workbook')),'package');
  if(!/^ppt\/embeddings\/[^/]+\.xlsx$/i.test(workbookPart))fail('Unexpected embedded workbook part');
  const identity={sha256:context.sha256,slideNumber:context.slideNumber,slidePart,frameId,chartPart,workbookPart,...(explicit?{chartRelId}:{})};
  return {frame,frameName:(attr(nv,'name')||'').slice(0,180),chartRoot,group,identity};
 }
 async function explicitFrame(context,selector){
  if(selector.sha256!==context.sha256||selector.slideNumber!==context.slideNumber||selector.slidePart!==context.slidePart||typeof selector.chartRelId!=='string')fail('Selected presentation/frame identity changed since preview');
  const frames=nativeFrames(context);if(frames.length>12)fail('Choose a slide with at most 12 top-level native chart frames');
  const frame=one(frames.filter(node=>attr(child(child(node,'nvGraphicFramePr'),'cNvPr'),'id')===selector.frameId),'Selected native chart frame is missing or ambiguous');
  const parts=await frameParts(context,frame,true);
  if(!sameFields(selector,parts.identity))fail('Selected presentation/frame identity changed since preview');
  const item=one((await frameCatalog(context)).filter(item=>item.descriptor.frameId===selector.frameId),'Selected native chart frame is ambiguous');
  if(!item.descriptor.supported)fail(item.descriptor.reason);
  return {...parts,project:item.project,warnings:item.warnings};
 }
 async function frameCatalog(context){
  const frames=nativeFrames(context);if(frames.length>12)fail('Choose a slide with at most 12 top-level native chart frames');
  const budget={remaining:24*MiB},results=[];
  for(const [index,frame] of frames.entries()){
   if(!importer.objectVisible(frame)){results.push({descriptor:{index:index+1,supported:false,reason:'Hidden or ambiguous visibility on native chart frame; kept unchanged'}});continue}
   const nv=child(child(frame,'nvGraphicFramePr'),'cNvPr'),frameId=attr(nv,'id'),frameName=(attr(nv,'name')||'').slice(0,180);
   const location=verifiedPlacement(context,frame);
   try{
    const parts=await frameParts(context,frame,true);
    await verifyExclusivePart(context.zip,parts.identity.chartPart,context.slidePart,'Native chart');
    await verifyExclusivePart(context.zip,parts.identity.workbookPart,parts.identity.chartPart,'Embedded workbook');
    const {project,warnings}=await importer.chartProject(context.zip,parts.identity.chartPart,budget,{revisionOnly:true});
    results.push({descriptor:{index:index+1,frameId,frameName,chartTitle:project.title,...(['pie','donut'].includes(project.type)?{chartType:project.type}:{}),series:project.headers.slice(1),...location,identity:parts.identity,supported:true},project,warnings});
   }catch(error){results.push({descriptor:{index:index+1,frameId,frameName,...location,supported:false,reason:String(error.message||error).slice(0,300)}})}
  }
  const groups=new Map();
  for(const item of results.filter(item=>item.descriptor.supported)){
   const {frameName,chartTitle,series}=item.descriptor,key=JSON.stringify([frameName,chartTitle,series]);
   if(!groups.has(key))groups.set(key,[]);groups.get(key).push(item);
  }
  // Identical human-visible descriptions require distinct verified physical
  // placement at the selector's 0.1%-of-slide display precision.
  for(const group of groups.values())if(group.length>1){
   const positions=group.map(item=>positionKey(item.descriptor.placement));
   if(positions.includes(null)||new Set(positions).size!==positions.length)for(const item of group){
    item.descriptor={...item.descriptor,supported:false,reason:'Indistinguishable chart frames: verified distinct physical placement is required'};delete item.descriptor.identity;
   }
  }
  return results;
 }
 // This discovery method does not broaden the existing one-chart-per-slide
 // import. It exposes only explicit, verified native chart frame identities.
 async function listChartFrames(file,slideNumber){
  const context=await slideContext(file,slideNumber);
  return {slideNumber,sha256:context.sha256,...(!importer.slideVisible(context.slideRoot)?{hidden:true}:{}),frames:(await frameCatalog(context)).map(item=>item.descriptor)};
 }
 // Additive read-only import intake. Use the same exact frame placement,
 // exclusive package ownership, workbook/cache and raw-number checks as revision.
 // Do not involve the single-chart slide importer or require unsupported peers.
 async function verifiedDashboardFrames(file,slideNumber){
  const context=await slideContext(file,slideNumber);
  const {slideRoot,tree,zip}=context;
  if(!importer.slideVisible(slideRoot)||!importer.objectVisible(tree)||nativeFrames(context).length!==2||all(slideRoot,'chart').length!==2)fail('Choose a visible slide with exactly two top-level native chart frames');
  const objects=kids(tree).filter(n=>!['nvGrpSpPr','grpSpPr','extLst'].includes(n.localName));
  if(objects.some(n=>!['graphicFrame','sp'].includes(n.localName))||objects.filter(n=>n.localName==='graphicFrame').length!==2||objects.some(n=>!importer.objectVisible(n)))fail('Contains hidden, grouped or unsupported slide objects');
  const ids=all(slideRoot,'cNvPr').map(n=>attr(n,'id'));
  if(ids.some(id=>!/^([1-9]\d*)$/.test(id||'')||!Number.isSafeInteger(Number(id))||Number(id)>4294967295)||new Set(ids).size!==ids.length)fail('Ambiguous native slide object identities');
  const catalog=await frameCatalog(context);
  if(catalog.length!==2||catalog.some(item=>!item.descriptor.supported||!item.descriptor.geometry||!item.descriptor.placement||item.descriptor.chartType))fail('Both independent ordinary chart frames must be supported and geometrically verified');
  const [a,b]=catalog.map(item=>item.descriptor.geometry);
  if(Math.max(a.x,b.x)<Math.min(a.x+a.w,b.x+b.w)&&Math.max(a.y,b.y)<Math.min(a.y+a.h,b.y+b.h))fail('Native chart frames overlap');
  const parts=catalog.flatMap(item=>[item.descriptor.identity.chartPart,item.descriptor.identity.workbookPart]);
  if(new Set(parts.map(part=>part.toLowerCase())).size!==4)fail('Shared native charts or embedded workbooks are unsupported');
  const owners=new Map(parts.map(part=>[part.toLowerCase(),[]]));
  // Catch case aliases to these four parts as well as the ordinary exact
  // ownership checks already performed by the frame catalog.
  for(const path of zip.entries.keys())if(path.endsWith('.rels')){
   const owner=path==='_rels/.rels'?'':path.replace(/\/_rels\//,'/').replace(/\.rels$/,'');
   const relations=await zip.xml(path);
   for(const r of kids(relations,'Relationship')){if(attr(r,'TargetMode')==='External')continue;const destination=importer.safePart(owner,attr(r,'Target'));if(owners.has(destination.toLowerCase()))owners.get(destination.toLowerCase()).push([owner,destination]);}
  }
  const frames=[];
  for(const {descriptor,project,warnings} of catalog){
   const identity=descriptor.identity;
   for(const [part,owner] of [[identity.chartPart,context.slidePart],[identity.workbookPart,identity.chartPart]])if(!eq(owners.get(part.toLowerCase()),[[owner,part]]))fail('Native chart or workbook has an ambiguous package relationship');
   const frame=one(nativeFrames(context).filter(n=>attr(child(child(n,'nvGraphicFramePr'),'cNvPr'),'id')===identity.frameId),'Native frame identity changed');
   const found=await frameParts(context,frame,true);
   if(!sameFields(found.identity,identity))fail('Native frame identity changed');
   // The legacy chart reader intentionally rebuilds cached text. For this
   // stricter whole-dashboard transfer, do not present a field, formula,
   // linked title or custom label as a statically verified editable string.
   const cNS='http://schemas.openxmlformats.org/drawingml/2006/chart',aNS='http://schemas.openxmlformats.org/drawingml/2006/main';
   const chart=child(found.chartRoot,'chart'),plot=child(chart,'plotArea'),catAxis=child(plot,'catAx'),valueAxis=child(plot,'valAx');
   function staticTitle(node,expected,required=false){
    const titles=kids(node,'title');
    if(!titles.length&&!expected&&!required)return null;
    const title=one(titles,'Chart and axis title must be one static text run'),tx=one(kids(title,'tx'),'Chart and axis title must be one static text run'),rich=one(kids(tx,'rich'),'Linked or formula chart titles are unsupported');
    const paragraph=one(kids(rich,'p'),'Chart and axis title must be one static text run'),run=one(kids(paragraph,'r'),'Chart and axis title must be one static text run'),text=one(kids(run,'t'),'Chart and axis title must be one static text run');
    if(title.namespaceURI!==cNS||tx.namespaceURI!==cNS||rich.namespaceURI!==cNS||paragraph.namespaceURI!==aNS||run.namespaceURI!==aNS||text.namespaceURI!==aNS||kids(tx).length!==1||all(title,'t').length!==1||all(rich,'r').length!==1||all(rich,'p').length!==1||['fld','hlinkClick','hlinkMouseOver','strRef','numRef','f'].some(name=>all(title,name).length)||!safeText(text.textContent)||text.textContent!==expected)fail('Chart and axis title must be verified static text; dynamic or linked titles are unsupported');
    return title;
   }
   const titles=[staticTitle(chart,project.title,true),staticTitle(catAxis,project.xTitle),staticTitle(valueAxis,project.yTitle)].filter(Boolean);
   if(all(found.chartRoot,'title').length!==titles.length||all(found.chartRoot,'title').some(node=>!titles.includes(node)))fail('Unexpected native chart title structure');
   if(all(found.chartRoot,'dLbls').some(node=>['fld','hlinkClick','hlinkMouseOver','strRef','numRef','f','tx','t'].some(name=>all(node,name).length)))fail('Dynamic or custom native chart label text is unsupported');
   if(['extLst','pivotSource','pivotFmts','filteredSeries','filteredCategoryTitle'].some(name=>all(found.chartRoot,name).length))fail('Chart filters, pivot or extension data are unsupported for visible dashboard import');
   // Chart caches can retain values from hidden worksheets, rows or columns.
   // Inspect every referenced sheet before exposing any values in the review.
   // The narrow dashboard importer conservatively holds hidden or filtered
   // worksheet structures; the ordinary importer remains unchanged.
   const book=archiveBound(await zip.part(identity.workbookPart,workbookLimit),workbookLimit),bookRoot=await book.xml('xl/workbook.xml'),bookRelations=await readRelations(book,'xl/workbook.xml');
   const sNS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
   if(bookRoot.namespaceURI!==sNS||bookRoot.localName!=='workbook'||['pivotCaches','externalReferences','extLst'].some(name=>all(bookRoot,name).length))fail('Workbook visibility cannot be verified for pivot or extension data');
   const checkedSheets=new Set();
   function plainAttr(node,name){const matches=Array.from(node?.attributes||[]).filter(a=>a.localName===name);if(matches.length>1||matches.some(a=>a.namespaceURI!=null||a.prefix||typeof a.name==='string'&&a.name!==name))fail('Ambiguous workbook visibility attribute');return attr(node,name);}
   function notHidden(node,name){if(![null,'0','false'].includes(plainAttr(node,name)))fail('Hidden or ambiguous workbook row, column or default visibility');}
   for(const formula of all(found.chartRoot,'f')){
    const reference=importer.range(formula.textContent),sheet=one(kids(child(bookRoot,'sheets'),'sheet').filter(n=>attr(n,'name')===reference.sheet),'Referenced workbook sheet is ambiguous');
    if(sheet.namespaceURI!==sNS||![null,'visible'].includes(plainAttr(sheet,'state')))fail('Hidden or ambiguous referenced workbook worksheet');
    const part=resolved(bookRelations,'xl/workbook.xml',relID(sheet),'worksheet');
    if(checkedSheets.has(part))continue;checkedSheets.add(part);
    const worksheet=await book.xml(part);
    if(worksheet.namespaceURI!==sNS||worksheet.localName!=='worksheet'||['autoFilter','sortState','tableParts','pivotTableParts','extLst'].some(name=>all(worksheet,name).length))fail('Filtered, table, pivot or extension worksheet visibility is unsupported');
    const data=one(kids(worksheet,'sheetData'),'Referenced worksheet data is ambiguous');
    for(const f of kids(worksheet,'sheetFormatPr'))notHidden(f,'zeroHeight');
    for(const row of kids(data,'row')){
     if(row.namespaceURI!==sNS)fail('Unexpected worksheet row structure');notHidden(row,'hidden');notHidden(row,'collapsed');
     const height=plainAttr(row,'ht'),outline=plainAttr(row,'outlineLevel');if(height!==null&&(!Number.isFinite(Number(height))||Number(height)<=0)||outline!==null&&outline!=='0')fail('Hidden, zero-height or grouped workbook rows are unsupported');
    }
    for(const cols of kids(worksheet,'cols'))for(const col of kids(cols)){
     const min=plainAttr(col,'min'),max=plainAttr(col,'max'),width=plainAttr(col,'width'),outline=plainAttr(col,'outlineLevel');
     if(col.namespaceURI!==sNS||col.localName!=='col'||!/^([1-9]\d*)$/.test(min||'')||!/^([1-9]\d*)$/.test(max||'')||Number(min)>Number(max)||Number(max)>16384||width!==null&&(!Number.isFinite(Number(width))||Number(width)<=0)||outline!==null&&outline!=='0')fail('Hidden, zero-width or ambiguous workbook column structure');
     notHidden(col,'hidden');notHidden(col,'collapsed');
    }
   }
   if(!checkedSheets.size)fail('No verified visible embedded worksheet');
   const series=kids(found.group,'ser').map((n,i)=>{
    const id=attr(child(n,'idx')),name=project.headers[i+1],formula=child(child(child(n,'val'),'numRef'),'f')?.textContent;
    if(!/^\d+$/.test(id||'')||!name||!formula||importer.range(formula).cells.length!==project.rows.length)fail('Series lacks a stable workbook identity');
    return {id,name,formula,values:project.rows.map(row=>row[i+1]),categories:project.rows.map(row=>row[0])};
   });
   if(series.length!==project.headers.length-1||new Set(series.map(s=>s.id)).size!==series.length)fail('Ambiguous native series identity');
   const proofs=await annotateRawSources({...found,zip,series});
   if(proofs.some(s=>s.sourceErrors.some(Boolean)))fail('Both charts must have exact finite workbook and cache values within supported precision');
   frames.push({descriptor,project,warnings});
  }
  // Simple explicit text above or below both chart frames. Nothing from a
  // master/placeholder is inferred; no separate notes/artwork is imported.
  const aNS='http://schemas.openxmlformats.org/drawingml/2006/main',pNS='http://schemas.openxmlformats.org/presentationml/2006/main';
  const int=(n,key)=>{const raw=attr(n,key);return /^[-+]?\d+$/.test(raw||'')&&Number.isSafeInteger(Number(raw))?Number(raw):null};
  const boxes=frames.map(f=>f.descriptor.geometry),top=Math.min(...boxes.map(g=>g.y)),bottom=Math.max(...boxes.map(g=>g.y+g.h));
  const headings=[],footers=[];
  for(const shape of objects.filter(n=>n.localName==='sp')){
   const body=child(shape,'txBody'),props=child(shape,'spPr'),transform=child(props,'xfrm'),off=child(transform,'off'),ext=child(transform,'ext');
   const paragraphs=all(body,'p'),text=paragraphs.length===1?all(paragraphs[0],'t').map(t=>t.textContent).join(''):'';
   if(shape.namespaceURI!==pNS||!body||!props||!transform||!off||!ext||kids(props,'xfrm').length!==1||kids(transform).length!==2||off.namespaceURI!==aNS||ext.namespaceURI!==aNS||
      (attr(transform,'rot')!=null&&int(transform,'rot')!==0)||['flipH','flipV'].some(key=>attr(transform,key)!=null&&!['0','false'].includes(attr(transform,key)))||
      !safeText(text)||/[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}]/u.test(text)||/\{\{|\}\}/.test(text)||all(body,'hlinkClick').length||all(body,'fld').length||all(props,'solidFill').length||all(props,'gradFill').length||all(props,'blipFill').length)fail('Contains unsupported styled, linked or complex text; use a simple title or source footnote');
   const x=int(off,'x'),y=int(off,'y'),w=int(ext,'cx'),h=int(ext,'cy');
   if([x,y,w,h].some(v=>v===null)||x<0||y<0||w<=0||h<=0||x>boxes[0].slideWidth-w||y>boxes[0].slideHeight-h)fail('Simple slide text geometry is missing or out of bounds');
   if(/^\s*(?:source|sources|data source|note|notes)\s*:/i.test(text)&&text.length<=112&&y>=bottom)footers.push(text);
   else if(y+h<=top)headings.push({text,x,y});
   else fail('Text overlaps chart frames or lies outside supported heading or footnote positions');
  }
  if(headings.length!==1||footers.length>1)fail('Choose a dashboard with exactly one simple slide heading and optional source footnote');
  const rgb=attr(child(child(child(child(slideRoot,'cSld'),'bg'),'bgPr'),'solidFill')?.children?.[0]);
  const background=/^[0-9a-f]{6}$/i.test(rgb||'')?'#'+rgb.toLowerCase():'#ffffff';
  return {sha256:context.sha256,slideNumber,slidePart:context.slidePart,frames,heading:headings[0].text,sourceNote:footers[0]||'',background};
 }
 function explicitChartTitle(chartRoot){
  const title=child(child(chartRoot,'chart'),'title'),texts=all(title,'t');
  if(texts.length!==1||all(title,'fld').length||all(title,'hlinkClick').length||!safeText(texts[0].textContent))return {supported:false,reason:'Selected chart title is missing, complex or not a single bounded text run'};
  return {kind:'chart',text:texts[0].textContent,supported:true};
 }
 async function inspectTarget(file,slideNumber,selector){
  const context=await slideContext(file,slideNumber),{bytes,zip,slideRoot,tree}=context;
  const inspection=await importer.inspect(file);
  let slide=inspection.slides.find(s=>s.index===slideNumber),parts;
  if(selector){
   parts=await explicitFrame(context,selector);
   const {project,warnings}=parts;
   // Do not infer a slide-wide heading/source from another chart. Only the
   // selected native chart title and mapped values are eligible in this mode.
   slide={index:slideNumber,title:project.title,project,warnings};
  }else{
   if(!slide||slide.error)fail('Selected slide is not supported: '+(slide?.error||'slide missing'));
   const frame=one(kids(tree,'graphicFrame').filter(n=>all(n,'chart').length===1),'Selected slide has ambiguous chart frames');
   parts=await frameParts(context,frame);
  }
  const {chartRoot,group,identity}=parts;
  const series=kids(group,'ser').map((series,i)=>{
   const id=attr(child(series,'idx')),name=slide.project.headers[i+1],formula=child(child(child(series,'val'),'numRef'),'f')?.textContent;
   if(!/^\d+$/.test(id||'')||!name||!formula)fail('Selected series lacks a stable workbook identity');
   const range=importer.range(formula);if(range.cells.length!==slide.project.rows.length)fail('Selected series range changed');
   return {id,name,formula,values:slide.project.rows.map(r=>r[i+1]),categories:slide.project.rows.map(r=>r[0])};
  });
  if(new Set(series.map(s=>s.id)).size!==series.length||series.length!==slide.project.headers.length-1)fail('Ambiguous series identity');
  return {bytes,zip,inspection,slide,slideRoot,chartRoot,group,identity,title:selector?explicitChartTitle(chartRoot):titleCandidate(slideRoot,chartRoot,slide.project),series};
 }
 // Review must not present a rounded source as an exact editable input.
 // Keep unsupported/ambiguous cells in the original untouched; only verified
 // source cells become editable. Titles remain independently eligible.
 async function annotateRawSources(x){
  let book,root,relations;const sheets=new Map();
  try{book=archiveBound(await x.zip.part(x.identity.workbookPart,workbookLimit),workbookLimit);root=await book.xml('xl/workbook.xml');relations=await readRelations(book,'xl/workbook.xml')}catch(error){return x.series.map(s=>({...s,sourceErrors:s.values.map(v=>v===null?null:'Source workbook cannot be verified exactly')}))}
  return Promise.all(x.series.map(async s=>{
   const unsupported='Source numeric value cannot be verified exactly within the supported precision/range';
   try{
    const parsed=importer.range(s.formula),sheet=one(kids(child(root,'sheets'),'sheet').filter(n=>attr(n,'name')===parsed.sheet),'Referenced worksheet is ambiguous'),path=resolved(relations,'xl/workbook.xml',relID(sheet),'worksheet');
    if(!sheets.has(path))sheets.set(path,book.xml(path).then(doc=>{const map=new Map();for(const cell of all(doc,'c')){const ref=attr(cell,'r');if(map.has(ref))fail('Duplicate workbook cell');map.set(ref,cell)}return map}));
    const cells=await sheets.get(path),ser=one(kids(x.group,'ser').filter(n=>attr(child(n,'idx'))===s.id),'Series is ambiguous'),cache=child(child(child(ser,'val'),'numRef'),'numCache'),points=new Map();
    for(const point of kids(cache,'pt')){const index=Number(attr(point,'idx'));if(points.has(index))fail('Duplicate cache point');points.set(index,child(point,'v')?.textContent)}
    const sourceErrors=s.values.map((expected,i)=>{if(expected===null)return null;try{const cell=cells.get(parsed.cells[i]);if(!cell||child(cell,'f')||attr(cell,'t')&&!['n'].includes(attr(cell,'t')))return unsupported;const raw=child(cell,'v')?.textContent,cacheRaw=points.get(i);if(!validNativeNumber(expected)||typeof raw!=='string'||typeof cacheRaw!=='string'||parseNumericEdit(raw.trim())!==expected||parseNumericEdit(cacheRaw.trim())!==expected)return unsupported;return null}catch{return unsupported}});
    return {...s,sourceErrors};
   }catch{return {...s,sourceErrors:s.values.map(v=>v===null?null:unsupported)}}
  }));
 }
 async function previewResult(x){let series=await annotateRawSources(x);if(['pie','donut'].includes(x.slide.project.type)&&series.some(s=>s.sourceErrors.some(Boolean)))series=series.map(s=>({...s,sourceErrors:s.values.map(()=> 'Circular data revision requires every existing value to be verified exactly')}));return {identity:x.identity,title:x.title,series,...(!importer.slideVisible(x.slideRoot)?{hidden:true}:{}),...(['pie','donut'].includes(x.slide.project.type)?{valueConstraint:'nonnegative-positive-total'}:{}),axisBounds:{min:x.slide.project.valueMin??null,max:x.slide.project.valueMax??null},coverage:x.inspection.slides.map(s=>({index:s.index,...(s.index===x.identity.slideNumber&&Object.hasOwn(x.identity,'chartRelId')?{title:x.slide.title,selectedFrameId:x.identity.frameId}:s.error?{unsupported:s.error}:{title:s.title})}))}}
 async function preview(file,slideNumber){return previewResult(await inspectTarget(file,slideNumber))}
 async function previewFrame(file,selector){if(!selector||typeof selector.chartRelId!=='string')fail('Choose an explicit native chart frame identity');return previewResult(await inspectTarget(file,selector.slideNumber,selector))}

 // The browser DOM is used for semantic validation. Independently index the
 // exact lexical spans of modified XML to preserve all other bytes, including
 // original prefixes, whitespace, text runs and styling. Reject complex target
 // markup instead of guessing at a replacement with a global regex.
 function spans(source){
  if(/<!DOCTYPE|<!ENTITY|<!\[CDATA\[|<!--/i.test(source))fail('Target XML contains unsupported comments, CDATA or declarations');
  let p=0,root=null,nodeCount=0;const stack=[];
  while(true){const start=source.indexOf('<',p);if(start<0)break;if(source.startsWith('<?',start)){const end=source.indexOf('?>',start+2);if(end<0)fail('Malformed XML instruction');p=end+2;continue}
   let end=start+1,quote='';for(;end<source.length;end++){const c=source[end];if(quote){if(c===quote)quote=''}else if(c==='"'||c==="'")quote=c;else if(c==='>')break}
   if(end>=source.length||quote)fail('Malformed lexical XML');const tag=source.slice(start,end+1),closing=tag.startsWith('</'),match=tag.match(/^<\/?([A-Za-z_][\w.:-]*)\b/);if(!match)fail('Unsupported lexical XML tag');
   const qname=match[1],name=qname.split(':').at(-1);if(closing){const node=stack.pop();if(!node||node.qname!==qname)fail('Unbalanced lexical XML');node.closeStart=start;node.end=end+1;p=end+1;continue}
   const attrs=new Map();const tail=tag.slice(match[0].length,tag.length-1).replace(/\/\s*$/,'');const re=/\s+([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/gy;let cursor=0;while(cursor<tail.length){if(/^\s*$/.test(tail.slice(cursor)))break;re.lastIndex=cursor;const a=re.exec(tail);if(!a||attrs.has(a[1]))fail('Unsupported or duplicate lexical XML attribute');attrs.set(a[1],a[2]??a[3]);cursor=re.lastIndex}
   if(++nodeCount>100000||stack.length>=128)fail('Target XML exceeds lexical revision limits');
   const self=/\/\s*>$/.test(tag),node={qname,name,attrs,start,openEnd:end+1,closeStart:self?end+1:null,end:self?end+1:null,children:[],self};
   if(stack.length)stack.at(-1).children.push(node);else{if(root)fail('Multiple lexical XML roots');root=node}if(!self)stack.push(node);p=end+1;
  }
  if(stack.length||!root)fail('Incomplete lexical XML');return root;
 }
 const lk=(node,name)=>node?.children.filter(n=>n.name===name)||[],lc=(node,name)=>lk(node,name)[0];
 function descendants(node,name){return (node?.children||[]).flatMap(child=>[...(child.name===name?[child]:[]),...descendants(child,name)])}
 const la=(node,name='val')=>node?.attrs.get(name);
 function unescapeText(raw){
  if(/<|&(?!(?:amp|lt|gt|apos|quot|#\d+|#x[0-9a-fA-F]+);)/.test(raw))fail('Unsupported lexical text entity');
  return raw.replace(/&(amp|lt|gt|apos|quot|#\d+|#x[0-9a-fA-F]+);/g,(_,key)=>{if(key.startsWith('#')){const n=key.startsWith('#x')?parseInt(key.slice(2),16):Number(key.slice(1));if(!Number.isInteger(n)||n<1||n>0x10ffff||n>=0xd800&&n<=0xdfff)fail('Invalid XML character entity');return String.fromCodePoint(n)}return {amp:'&',lt:'<',gt:'>',apos:"'",quot:'"'}[key]});
 }
 function spanText(xml,node){if(!node||node.self||node.children.length||node.closeStart==null)fail('Selected value is not one simple XML text run');return unescapeText(xml.slice(node.openEnd,node.closeStart))}
 function replacement(xml,node,expected,next,numeric=false){const before=spanText(xml,node);if(numeric){let parsed;try{parsed=parseNumericEdit(before.trim())}catch(error){fail('Selected source XML numeric value cannot be represented exactly in the supported precision/range: '+error.message)}if(parsed!==expected)fail('Selected XML value changed since preview')}else if(before!==expected)fail('Selected XML value changed since preview');return {start:node.openEnd,end:node.closeStart,value:xmlEscape(String(next))}}
 function applyEdits(xml,changes){const ordered=[...changes].sort((a,b)=>b.start-a.start);let previous=xml.length;for(const c of ordered){if(c.end>previous||c.start>c.end)fail('Overlapping XML edits');xml=xml.slice(0,c.start)+c.value+xml.slice(c.end);previous=c.start}return xml}
 function patchTitleXML(xml,target,next){const tree=spans(xml);let owner;if(target.kind==='slide'){
  const shapes=lk(lc(lc(tree,'cSld'),'spTree'),'sp');owner=lc(one(shapes.filter(s=>la(lc(lc(s,'nvSpPr'),'cNvPr'),'id')===target.shapeId),'Selected title shape ID changed'),'txBody');
 }else owner=lc(lc(tree,'chart'),'title');const node=one(descendants(owner,'t'),'Selected title text is not a unique run');return applyEdits(xml,[replacement(xml,node,target.text,next)]);}
 function patchChartValues(xml,series,edits){const tree=spans(xml),plot=lc(lc(tree,'chart'),'plotArea'),group=one(plot.children.filter(n=>/Chart$/.test(n.name)),'Chart group changed');
  const target=one(lk(group,'ser').filter(n=>la(lc(n,'idx'))===series.id),'Selected series ID changed');const cache=lc(lc(lc(target,'val'),'numRef'),'numCache');
  return applyEdits(xml,edits.map(edit=>{const point=one(lk(cache,'pt').filter(n=>la(n,'idx')===String(edit.rowIndex)),'Selected chart cache point changed or is absent');return replacement(xml,lc(point,'v'),edit.expected,edit.value,true)}));}
 function patchSheetValues(xml,cells,edits){const tree=spans(xml),data=lc(tree,'sheetData'),rows=lk(data,'row'),allCells=rows.flatMap(row=>lk(row,'c'));
  return applyEdits(xml,edits.map(edit=>{const cell=one(allCells.filter(c=>la(c,'r')===cells[edit.rowIndex]),'Selected workbook cell changed or is absent');if(lc(cell,'f')||la(cell,'t')&&!['n'].includes(la(cell,'t')))fail('Selected workbook cell is not a finite numeric input');return replacement(xml,lc(cell,'v'),edit.expected,edit.value,true)}));}
 async function workbookSheet(zip,formula){
  if([...zip.entries.keys()].some(n=>/vbaProject|^xl\/(?:externalLinks|pivotTables|pivotCache|queryTables|charts)\/|^xl\/(?:calcChain|connections)\.xml|^_xmlsignatures\//i.test(n)))fail('Embedded workbook contains formulas, external links, complex tables, macros or signatures');
  const path='xl/workbook.xml',book=await zip.xml(path),rel=await readRelations(zip,path),parsed=importer.range(formula);
  if(all(book,'definedName').length)fail('Embedded workbook has defined names; data revision is unsafe');
  // Any formula anywhere may depend on changed cells. Preserve unrelated
  // computed caches rather than silently making them stale.
  const sheets=kids(child(book,'sheets'),'sheet'),paths=sheets.map(sheet=>resolved(rel,path,relID(sheet),'worksheet'));if(new Set(paths).size!==paths.length)fail('Embedded workbook worksheet relationships are ambiguous');
  // Native chart workbooks often contain an ordinary values-only Excel
  // table. Keep it byte-identical; reject calculated columns, totals,
  // pivots and other dependent objects whose results would become stale.
  const tables=new Set([...zip.entries.keys()].filter(n=>/^xl\/tables\/[^/]+\.xml$/i.test(n)));
  for(const worksheet of paths)for(const [id,r] of await readRelations(zip,worksheet)){if(/(?:pivot|query|externalLink|connections|chart|oleObject|vbaProject|signature|calcChain)/i.test(r.type))fail('Embedded workbook contains dependent objects');if(r.type.endsWith('/table'))tables.add(resolved(await readRelations(zip,worksheet),worksheet,id,'table'))}
  for(const name of tables){const t=await zip.xml(name);if(t.localName!=='table'||['1','true'].includes(attr(t,'totalsRowShown'))||Number(attr(t,'totalsRowCount')||0)>0||all(t,'calculatedColumnFormula').length||all(t,'totalsRowFormula').length||all(t,'tableColumn').some(c=>attr(c,'totalsRowFunction')&&!['none'].includes(attr(c,'totalsRowFunction'))))fail('Embedded workbook has a calculated table or totals; data revision is unsafe')}
  for(const name of new Set([...paths,...[...zip.entries.keys()].filter(n=>/^xl\/worksheets\/[^/]+\.xml$/i.test(n))])){const sheet=await zip.xml(name);if(sheet.localName!=='worksheet'||all(sheet,'f').length)fail('Embedded workbook contains formulas or unsupported worksheet data; data revision is unsafe')}
  const sheet=one(sheets.filter(s=>attr(s,'name')===parsed.sheet),'Referenced worksheet changed');
  return {path:resolved(rel,path,relID(sheet),'worksheet'),cells:parsed.cells};
 }
 async function verifyExclusivePart(zip,part,expectedOwner,label){let owners=[];
  for(const path of zip.entries.keys())if(path.endsWith('.rels')){
   const base=path==='_rels/.rels'?'':path.replace(/\/_rels\//,'/').replace(/\.rels$/,'');const doc=await zip.xml(path);
   for(const relation of kids(doc,'Relationship')){if(attr(relation,'TargetMode')==='External')continue;const uri=importer.safePart(base,attr(relation,'Target'));if(uri===part)owners.push(base)}
  }
  if(owners.length!==1||owners[0]!==expectedOwner)fail(label+' is shared by multiple package relationships; revise a separate editable copy instead');
 }
 function verifyExclusiveCells(target,series,edits){const range=importer.range(series.formula),selected=new Set(edits.map(e=>range.cells[e.rowIndex]));let used=0;
  for(const f of all(target.chartRoot,'f')){
   const text=f.textContent,r=importer.range(text);if(text===series.formula){used++;continue}if(r.sheet===range.sheet&&r.cells.some(cell=>selected.has(cell)))fail('Selected workbook cell is referenced elsewhere in the chart');
  }
  if(used!==1)fail('Selected numeric range is shared or ambiguous');
 }
 function identical(a,b){if(a.byteLength!==b.byteLength)return false;for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;return true}
 async function compareParts(before,after,changed,limit){const original=[...before.entries.keys()].sort(),next=[...after.entries.keys()].sort();if(!eq(original,next))fail('Package part list changed unexpectedly');let verified=0;for(const name of original){if(changed.has(name))continue;const [a,b]=await Promise.all([before.part(name,limit),after.part(name,limit)]);if(!identical(a,b))fail('An unrelated package part changed: '+name);verified++}return verified}
 async function rewriteArchive(bytes,changes,Zip){const writable=await Zip.loadAsync(bytes);for(const [path,value] of changes){if(!writable.file(path))fail('Selected package part disappeared');writable.file(path,value,{createFolders:false})}return writable.generateAsync({type:'uint8array',compression:'DEFLATE'})}
 // Standalone semantic-title editing deliberately does not import, guess a
 // title from font size, reuse chart data, or expand ordinary chart revision.
 async function inspectSlideTitle(file,slideNumber){
  const x=await slideContext(file,slideNumber),pNS='http://schemas.openxmlformats.org/presentationml/2006/main',aNS='http://schemas.openxmlformats.org/drawingml/2006/main',rNS='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const direct=(node,name,ns)=>{const items=kids(node,name);if(items.length!==1||items[0].namespaceURI!==ns)fail('Missing or ambiguous native title structure: '+name);return items[0]};
  const strict=(node,allowed)=>{const seen=new Set();for(const n of kids(node)){if(n.namespaceURI!==aNS||!allowed.includes(n.localName)||seen.has(n.localName))fail('Complex native title text structure is unsupported');seen.add(n.localName)}};
  if(x.presentation.namespaceURI!==pNS||x.slideRoot.namespaceURI!==pNS||direct(direct(x.slideRoot,'cSld',pNS),'spTree',pNS)!==x.tree||x.slideRelationship?.type!==rNS+'/slide')fail('Unsupported native slide relationship or structure');
  const manifestIds=kids(direct(x.presentation,'sldIdLst',pNS),'sldId'),manifestId=manifestIds[x.slideNumber-1];
  if(manifestId?.namespaceURI!==pNS||Array.from(manifestId.attributes||[]).filter(a=>a.localName==='id'&&a.namespaceURI===rNS&&a.value===x.slideRelId).length!==1)fail('Unsupported native slide relationship identity');
  if(all(x.slideRoot,'chart').length||all(x.slideRoot,'graphicData').some(n=>/chart/i.test(attr(n,'uri')||''))||[...x.slideRelations.values()].some(r=>['chart','chartex'].includes(r.type.split('/').at(-1).toLowerCase())))fail('Title-only revision requires a chart-free slide');
  const placeholders=all(x.slideRoot,'ph').filter(n=>['title','ctrTitle'].includes(attr(n,'type')));
  const ph=one(placeholders,'Requires exactly one explicit native title placeholder');
  if(ph.namespaceURI!==pNS||kids(ph).length)fail('Unsupported native title placeholder');
  const candidate=kids(x.tree,'sp').filter(shape=>all(shape,'ph').includes(ph));
  const shape=one(candidate,'Native title must be a top-level shape');
  if(shape.namespaceURI!==pNS)fail('Unsupported native title shape namespace');if(!importer.objectVisible(shape))fail('Hidden or ambiguous visibility on native title; kept unchanged');
  const nv=direct(shape,'nvSpPr',pNS),nvpr=direct(nv,'nvPr',pNS),nvshape=direct(nv,'cNvPr',pNS),shapeId=attr(nvshape,'id');
  if(direct(nvpr,'ph',pNS)!==ph||!shapeId||!Number.isSafeInteger(Number(shapeId))||Number(shapeId)<1||Number(shapeId)>0xffffffff||String(Number(shapeId))!==shapeId||all(x.slideRoot,'cNvPr').filter(n=>attr(n,'id')===shapeId).length!==1||attr(nvshape,'hidden')!=null&&!['0','false'].includes(attr(nvshape,'hidden')))fail('Title placeholder or shape identity is ambiguous');
  const body=direct(shape,'txBody',pNS),paragraph=direct(body,'p',aNS),run=direct(paragraph,'r',aNS),textNode=direct(run,'t',aNS);
  strict(body,['bodyPr','lstStyle','p']);strict(paragraph,['pPr','r','endParaRPr']);strict(run,['rPr','t']);
  if(kids(textNode).length||all(body,'t').length!==1||['fld','br','hlinkClick','hlinkMouseOver'].some(n=>all(shape,n).length)||!safeText(textNode.textContent))fail('Title must be a single bounded text run without fields, breaks or links');
  if(all(x.slideRoot,'txBody').some(n=>n!==body&&all(n,'t').map(t=>t.textContent).join('').trim()===textNode.textContent))fail('Title text is duplicated elsewhere on the slide');
  const identity={kind:'slideTitle',sha256:x.sha256,slideNumber:x.slideNumber,slidePart:x.slidePart,slideRelId:x.slideRelId,shapeId,placeholderType:attr(ph,'type')};
  const title={kind:'slide',shapeId,text:textNode.textContent,supported:true};
  // Lexically verify patchable XML before offering a plan. Replacing the
  // current value exercises the exact path without modifying the package.
  const xml=decoder.decode(await x.zip.part(x.slidePart,outerLimit));patchTitleXML(xml,title,title.text);
  return {...x,identity,title,xml};
 }
 async function previewSlideTitle(file,slideNumber){const x=await inspectSlideTitle(file,slideNumber);return {identity:x.identity,title:x.title,series:[],...(!importer.slideVisible(x.slideRoot)?{hidden:true}:{})}}
 async function reviseSlideTitle(file,proposal,{JSZip:Zip=globalThis.JSZip}={}){
  if(!Zip||typeof Zip.loadAsync!=='function')fail('Local JSZip library is required');
  const identity=proposal?.identity,change=proposal?.change;
  if(identity?.kind!=='slideTitle'||change?.kind!=='title')fail('Choose exactly one previewed native slide title');
  const target=await inspectSlideTitle(file,identity.slideNumber);
  if(!importer.slideVisible(target.slideRoot))fail('Hidden or invalid-visibility slides cannot be revised');
  if(!sameFields(identity,target.identity)||!sameFields(change.target,target.title)||!safeText(change.value)||Array.from(change.value).some(ch=>ch.length===1&&ch.charCodeAt(0)>=0xd800&&ch.charCodeAt(0)<=0xdfff)||change.value===target.title.text)fail('Title is ambiguous, stale, unchanged or invalid');
  const patched=encoder.encode(patchTitleXML(target.xml,target.title,change.value)),changes=new Map([[identity.slidePart,patched]]);
  const updated=await rewriteArchive(target.bytes,changes,Zip),afterZip=archiveBound(updated,outerLimit),verified=await compareParts(target.zip,afterZip,new Set(changes.keys()),outerLimit);
  if(!identical(await afterZip.part(identity.slidePart,outerLimit),patched))fail('Selected slide XML changed unexpectedly');
  const blob=new Blob([updated],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}),modified=new File([blob],file.name,{type:blob.type}),sha256=await digest(updated),after=await inspectSlideTitle(modified,identity.slideNumber);
  if(!sameFields(after.identity,{...identity,sha256})||after.title.text!==change.value)fail('Revised slide title did not match expected identity and text');
  return {file:blob,sha256,changedParts:[identity.slidePart],changedWorkbookParts:[],verifiedUnchangedParts:verified,verifiedUnchangedWorkbookParts:0};
 }
 // Chart-free single-paragraph narrative body placeholders only. This
 // deliberately excludes generic textboxes, rich runs and bullet inheritance.
 const safeBodyText=value=>typeof value==='string'&&value.trim()===value&&value.length>=1&&value.length<=250&&!Array.from(value).some(ch=>{const n=ch.codePointAt(0);return n<32||n===0x2028||n===0x2029||n===0xfffe||n===0xffff||n>=0xd800&&n<=0xdfff});
 // Experimental stock content text: opt in only to one ordinary Title and
 // Content layout slot. An omitted type is "obj", NOT an explicit body.
 // Match the slide to its actual layout by the documented placeholder index.
 // Master linkage is validated but its geometry or text is never inherited
 // by this editor, and we never patch layout/master parts.
 async function stockContentSlot(x){
  const p='http://schemas.openxmlformats.org/presentationml/2006/main',r='http://schemas.openxmlformats.org/officeDocument/2006/relationships',opc='http://schemas.openxmlformats.org/package/2006/relationships';
  const bad=()=>fail('Stock content placeholder relationships or indexes are unsupported or ambiguous');
  const exact=(node,name,ns)=>{const m=kids(node,name);if(m.length!==1||m[0].namespaceURI!==ns)bad();return m[0]};
  const index=ph=>{const raw=attr(ph,'idx')??'0';if(!/^(?:0|[1-9]\d*)$/.test(raw)||!Number.isSafeInteger(Number(raw))||Number(raw)>=0xffffffff)bad();return raw};
  const type=ph=>attr(ph,'type')??'obj';
  const clean=ph=>ph.namespaceURI===p&&!kids(ph).length&&Array.from(ph.attributes||[]).every(a=>a.namespaceURI==='http://www.w3.org/2000/xmlns/'||(!a.namespaceURI&&['type','idx','orient','sz','hasCustomPrompt'].includes(a.localName)))&&[null,'horz'].includes(attr(ph,'orient'))&&[null,'full'].includes(attr(ph,'sz'))&&[null,'0','false'].includes(attr(ph,'hasCustomPrompt'));
  const slots=root=>{
   const tree=exact(exact(root,'cSld',p),'spTree',p),out=[];
   for(const ph of all(root,'ph')){
    if(ph.namespaceURI!==p)bad();
    const shape=one(kids(tree,'sp').filter(s=>all(s,'ph').includes(ph)),'Stock content slot must be a native top-level shape');
    if(shape.namespaceURI!==p||exact(exact(exact(shape,'nvSpPr',p),'nvPr',p),'ph',p)!==ph)bad();
    const nonvisual=exact(exact(shape,'nvSpPr',p),'cNvPr',p),id=attr(nonvisual,'id');
    if(!/^[1-9]\d*$/.test(id||'')||!Number.isSafeInteger(Number(id))||Number(id)>0xffffffff||all(root,'cNvPr').filter(n=>attr(n,'id')===id).length!==1||![null,'0','false'].includes(attr(nonvisual,'hidden')))bad();
    out.push({ph,shape,id,idx:index(ph),type:type(ph)});
   }
   if(new Set(out.map(z=>z.idx)).size!==out.length)bad();return out;
  };
  const relations=async(base)=>{
   const a=base.split('/'),leaf=a.pop(),root=await x.zip.xml([...a,'_rels',leaf+'.rels'].join('/'));
   if(root.namespaceURI!==opc||root.localName!=='Relationships')bad();
   const out=new Map();
   for(const rel of kids(root)){
    const id=attr(rel,'Id'),mode=attr(rel,'TargetMode');
    if(rel.namespaceURI!==opc||rel.localName!=='Relationship'||kids(rel).length||!id||out.has(id)||![null,'Internal','External'].includes(mode))bad();
    out.set(id,{id,type:attr(rel,'Type'),target:attr(rel,'Target'),external:mode==='External'});
   }return out;
  };
  const relation=(map,base,kind,pattern)=>{
   const rel=one([...map.values()].filter(v=>v.type===r+'/'+kind),'Requires one exact internal stock '+kind+' relationship');
   if([...map.values()].filter(v=>String(v.type).split('/').at(-1).toLowerCase()===kind.toLowerCase()).length!==1||rel.external)bad();
   const path=importer.safePart(base,rel.target);if(!pattern.test(path)||!x.zip.entries.has(path))bad();return {id:rel.id,path};
  };
  if(!importer.slideVisible(x.slideRoot))bad();
  const mine=slots(x.slideRoot),usable=mine.filter(z=>z.type==='obj');
  if(usable.length!==1||mine.some(z=>!['obj','title','ctrTitle'].includes(z.type))||mine.filter(z=>['title','ctrTitle'].includes(z.type)).length!==1)bad();
  const candidate=usable[0];if(candidate.idx==='0'||attr(candidate.ph,'idx')===null||!clean(candidate.ph))bad();
  const layout=relation(await relations(x.slidePart),x.slidePart,'slideLayout',/^ppt\/slideLayouts\/[^/]+\.xml$/);
  const layoutRoot=await x.zip.xml(layout.path);
  if(layoutRoot.namespaceURI!==p||layoutRoot.localName!=='sldLayout'||attr(layoutRoot,'type')!=='obj')bad();
  const layoutSlots=slots(layoutRoot),layoutCandidate=one(layoutSlots.filter(z=>z.idx===candidate.idx),'Missing matching stock layout placeholder index');
  if(layoutCandidate.type!=='obj'||!clean(layoutCandidate.ph)||layoutSlots.filter(z=>['obj','body'].includes(z.type)).length!==1||layoutSlots.filter(z=>['title','ctrTitle'].includes(z.type)).length!==1||layoutSlots.some(z=>!['obj','title','ctrTitle','dt','ftr','hdr','sldNum'].includes(z.type)))bad();
  const title=mine.find(z=>['title','ctrTitle'].includes(z.type));if(!layoutSlots.some(z=>z.idx===title.idx&&z.type===title.type))bad();
  const master=relation(await relations(layout.path),layout.path,'slideMaster',/^ppt\/slideMasters\/[^/]+\.xml$/);
  const masterRoot=await x.zip.xml(master.path);
  if(masterRoot.namespaceURI!==p||masterRoot.localName!=='sldMaster')bad();
  // The layout must be listed once in its actual master's layout list,
  // and that master must be listed once in the presentation's manifest.
  const exactListed=async(root,base,listName,itemName,kind,wanted)=>{
   const list=exact(root,listName,p),map=await relations(base),paths=[];
   for(const el of kids(list)){
    const ids=Array.from(el.attributes||[]).filter(a=>a.namespaceURI===r&&a.localName==='id');
    if(el.namespaceURI!==p||el.localName!==itemName||ids.length!==1)bad();
    const rel=map.get(ids[0].value);if(!rel||rel.external||rel.type!==r+'/'+kind)bad();
    paths.push(importer.safePart(base,rel.target));
   }
   if(new Set(paths).size!==paths.length||paths.filter(v=>v===wanted).length!==1||[...map.values()].filter(v=>v.type===r+'/'+kind&&!v.external&&importer.safePart(base,v.target)===wanted).length!==1)bad();
  };
  await exactListed(masterRoot,master.path,'sldLayoutIdLst','sldLayoutId','slideLayout',layout.path);
  await exactListed(x.presentation,'ppt/presentation.xml','sldMasterIdLst','sldMasterId','slideMaster',master.path);
  const ctNS='http://schemas.openxmlformats.org/package/2006/content-types',ct=await x.zip.xml('[Content_Types].xml');
  if(ct.namespaceURI!==ctNS||ct.localName!=='Types')bad();
  const media='application/vnd.openxmlformats-officedocument.presentationml.';
  for(const [part,kind] of [[x.slidePart,'slide'],[layout.path,'slideLayout'],[master.path,'slideMaster']]){
   const matched=kids(ct,'Override').filter(n=>attr(n,'PartName')?.toLowerCase()===('/'+part).toLowerCase());
   if(matched.length!==1||matched[0].namespaceURI!==ctNS||attr(matched[0],'PartName')!=='/'+part||attr(matched[0],'ContentType')!==media+kind+'+xml')bad();
  }
  return {ph:candidate.ph,proof:{placeholderType:'obj',rawPlaceholderType:attr(candidate.ph,'type'),placeholderIdx:candidate.idx,layoutRelId:layout.id,layoutPart:layout.path,layoutShapeId:layoutCandidate.id,masterRelId:master.id,masterPart:master.path}};
 }
 async function inspectSlideBodies(file,slideNumber,chartScope=null){
  const x=await slideContext(file,slideNumber),pNS='http://schemas.openxmlformats.org/presentationml/2006/main',aNS='http://schemas.openxmlformats.org/drawingml/2006/main',rNS='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const exact=(node,name,ns)=>{const items=kids(node,name);if(items.length!==1||items[0].namespaceURI!==ns)fail('Missing or ambiguous native body structure: '+name);return items[0]};
  const strict=(node,allowed)=>{const seen=new Set();for(const n of kids(node)){if(n.namespaceURI!==aNS||!allowed.includes(n.localName)||seen.has(n.localName))fail('Complex native body text structure is unsupported');seen.add(n.localName)}};
  if(x.presentation.namespaceURI!==pNS||x.slideRoot.namespaceURI!==pNS||exact(exact(x.slideRoot,'cSld',pNS),'spTree',pNS)!==x.tree||x.slideRelationship?.type!==rNS+'/slide')fail('Unsupported native slide relationship or structure');
  const manifestId=kids(exact(x.presentation,'sldIdLst',pNS),'sldId')[x.slideNumber-1];
  if(manifestId?.namespaceURI!==pNS||Array.from(manifestId.attributes||[]).filter(a=>a.localName==='id'&&a.namespaceURI===rNS&&a.value===x.slideRelId).length!==1)fail('Unsupported native slide relationship identity');
  const charts=all(x.slideRoot,'chart'),chartData=all(x.slideRoot,'graphicData').filter(n=>/chart/i.test(attr(n,'uri')||'')),chartRels=[...x.slideRelations.entries()].filter(([,r])=>['chart','chartex'].includes(r.type.split('/').at(-1).toLowerCase()));
  let chartGeometry=null;
  if(!chartScope){if(charts.length||chartData.length||chartRels.length)fail('Body-only revision requires a chart-free slide')}
  else {
   const cat=(await frameCatalog(x)).map(v=>v.descriptor),f=cat[0],id=chartScope.identity,g=chartScope.geometry;
   if(!id||!g||Object.keys(chartScope).length!==2||!importer.slideVisible(x.slideRoot)||cat.length!==1||!f?.supported||f.chartType||!f.geometry||!sameFields(f.identity,id)||!sameFields(f.geometry,g)||charts.length!==1||chartData.length!==1||chartRels.length!==1||chartRels[0][0]!==id.chartRelId||chartRels[0][1].type!==rNS+'/chart'||chartRels[0][1].external)fail('Callout requires the exact single visible ordinary native chart frame and physical geometry.');
   chartGeometry=f.geometry;
  }
  let placeholders=all(x.slideRoot,'ph').filter(n=>attr(n,'type')==='body'),stock=null;
  // Keep the existing explicit body path unchanged. Only otherwise try the
  // experimental stock layout path; no generic textbox fallback.
  if(!chartScope&&!placeholders.length&&all(x.slideRoot,'ph').some(n=>(attr(n,'type')==null||attr(n,'type')==='obj')&&attr(n,'idx')!=null)){
   stock=await stockContentSlot(x);placeholders=[stock.ph];
  }
  if(!placeholders.length||placeholders.length>12)fail('Requires one to twelve explicit native body placeholders');
  if(chartScope&&placeholders.length!==1)fail('Same-slide callout requires exactly one explicit native body placeholder.');
  const placeholderIds=placeholders.map(ph=>attr(ph,'idx'));if(placeholders.length>1&&(placeholderIds.some(id=>id==null||!/^\d+$/.test(id)||!Number.isSafeInteger(Number(id))||Number(id)>0xffffffff)||new Set(placeholderIds.map(Number)).size!==placeholders.length))fail('Multiple native body placeholders require distinct explicit placeholder indexes');
  const number=(node,key)=>{const raw=attr(node,key),v=Number(raw);return raw!=null&&Number.isSafeInteger(v)&&String(v)===raw?v:null};
  const position=shape=>{try{
   const transform=exact(exact(shape,'spPr',pNS),'xfrm',aNS),size=exact(x.presentation,'sldSz',pNS);
   if((attr(transform,'rot')!=null&&number(transform,'rot')!==0)||['flipH','flipV'].some(key=>attr(transform,key)!=null&&!['0','false'].includes(attr(transform,key)))||kids(transform).length!==2)return null;
   const off=exact(transform,'off',aNS),ext=exact(transform,'ext',aNS),left=number(off,'x'),top=number(off,'y'),w=number(ext,'cx'),h=number(ext,'cy'),sw=number(size,'cx'),sh=number(size,'cy');
   if(kids(off).length||kids(ext).length||[left,top,w,h,sw,sh].some(v=>v===null)||left<0||top<0||w<=0||h<=0||sw<=0||sh<=0||left>sw-w||top>sh-h)return null;
   return {placement:{x:left/sw,y:top/sh,width:w/sw,height:h/sh},edges:{left,top,right:left+w,bottom:top+h}};
  }catch{return null}};
  const xml=decoder.decode(await x.zip.part(x.slidePart,outerLimit)),results=[],rects=new Map();
  for(const [index,ph] of placeholders.entries()){
   const desc={index:index+1,placement:null,...(stock?{placeholderKind:'nativeContent',placeholderIdx:stock.proof.placeholderIdx}:{})};
   try{
    if(ph.namespaceURI!==pNS||kids(ph).length)fail('Unsupported native body placeholder');
    const shape=one(kids(x.tree,'sp').filter(s=>all(s,'ph').includes(ph)),'Body must be a top-level shape');
    if(shape.namespaceURI!==pNS)fail('Unsupported native body shape namespace');
    if(!importer.objectVisible(shape))fail('Hidden or ambiguous visibility on native body; kept unchanged');
    const loc=position(shape);desc.placement=loc?.placement??null;if(loc)rects.set(desc.index,loc.edges);
    if(chartGeometry){const g=chartGeometry,e=loc?.edges,overlap=(a,b)=>Math.min(a.right,b.right)>Math.max(a.left,b.left)&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top);if(!e||overlap(e,{left:g.x,top:g.y,right:g.x+g.w,bottom:g.y+g.h}))fail('Same-slide callout must have its own verified non-overlapping physical position.');
     for(const sibling of kids(x.tree,'sp').filter(n=>n!==shape)){const other=position(sibling)?.edges;if(!other||overlap(e,other))fail('Same-slide callout must not overlap another native text shape; every sibling needs verified physical placement.');}}

    const nv=exact(shape,'nvSpPr',pNS),nvpr=exact(nv,'nvPr',pNS),nvshape=exact(nv,'cNvPr',pNS),shapeId=attr(nvshape,'id'),shapeNumber=number(nvshape,'id');
    desc.shapeId=shapeId;desc.shapeName=(attr(nvshape,'name')||'').slice(0,180);
    if(exact(nvpr,'ph',pNS)!==ph||shapeNumber===null||shapeNumber<1||shapeNumber>0xffffffff||all(x.slideRoot,'cNvPr').filter(n=>attr(n,'id')===shapeId).length!==1||attr(nvshape,'hidden')!=null&&!['0','false'].includes(attr(nvshape,'hidden')))fail('Body placeholder or shape identity is ambiguous');
    const body=exact(shape,'txBody',pNS),para=exact(body,'p',aNS),props=exact(para,'pPr',aNS),run=exact(para,'r',aNS),textNode=exact(run,'t',aNS),noBullet=exact(props,'buNone',aNS);
    strict(body,['bodyPr','lstStyle','p']);strict(para,['pPr','r','endParaRPr']);strict(run,['rPr','t']);
    if(kids(noBullet).length||['buNone','buChar','buAutoNum','buBlip','buClr','buClrTx','buFont','buFontTx','buSzPct','buSzPts','buSzTx'].some(name=>all(props,name).some(n=>n!==noBullet))||attr(props,'lvl')!=null&&attr(props,'lvl')!=='0')fail('Body requires an explicitly unbulleted simple paragraph');
    if(kids(textNode).length||all(body,'t').length!==1||['fld','br','hlinkClick','hlinkMouseOver'].some(n=>all(shape,n).length)||!safeBodyText(textNode.textContent))fail('Body requires a single bounded text run without fields, breaks or links');
    if(all(x.slideRoot,'txBody').some(n=>n!==body&&all(n,'t').map(t=>t.textContent).join('').trim()===textNode.textContent))fail('Body text is duplicated elsewhere on the slide');
    const target={kind:'body',shapeId,paragraphIndex:0,text:textNode.textContent,supported:true},identity={kind:'slideBody',sha256:x.sha256,slideNumber:x.slideNumber,slidePart:x.slidePart,slideRelId:x.slideRelId,shapeId,placeholderType:'body',paragraphIndex:0,...(stock?.proof||{})};
    patchTitleXML(xml,{...target,kind:'slide'},target.text);results.push({...desc,text:target.text,identity,supported:true,target});
   }catch(error){results.push({...desc,supported:false,reason:String(error.message||error).slice(0,300)})}
  }
  // Even when the body text is different, multiple placeholders require
  // actual separated placement and cannot be selected by order or name.
  const overlaps=(r,s)=>{const a=rects.get(r.index),b=rects.get(s.index);return Math.min(a.right,b.right)>Math.max(a.left,b.left)&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)};
  if(results.length>1&&(results.some(r=>!r.placement)||results.some((r,i)=>results.slice(i+1).some(s=>overlaps(r,s)||['x','y','width','height'].every(k=>Math.abs(r.placement[k]-s.placement[k])<.03))))){
   for(const r of results){r.supported=false;r.reason='Multiple native body placeholders require distinct, non-overlapping verified physical placement';delete r.identity;delete r.target;}
  }
  return {...x,xml,bodies:results};
 }
 async function listSlideBodies(file,slideNumber){const x=await inspectSlideBodies(file,slideNumber);return {slideNumber,sha256:x.sha256,...(!importer.slideVisible(x.slideRoot)?{hidden:true}:{}),bodies:x.bodies.map(({target,...descriptor})=>descriptor)}}
 async function bodySelection(file,identity,chartScope=null){if(identity?.kind!=='slideBody')fail('Choose an explicit native body identity');const x=await inspectSlideBodies(file,identity.slideNumber,chartScope),descriptor=one(x.bodies.filter(b=>b.shapeId===identity.shapeId),'Selected body placeholder is missing or ambiguous');if(!descriptor.supported)fail(descriptor.reason);if(!sameFields(identity,descriptor.identity))fail('Selected body identity changed since preview');return {...x,descriptor}}
 async function previewSlideBody(file,identity){const {descriptor,slideRoot}=await bodySelection(file,identity);return {identity:descriptor.identity,body:descriptor.target,placement:descriptor.placement,series:[],...(!importer.slideVisible(slideRoot)?{hidden:true}:{})}}
 async function reviseBodyMode(file,proposal,{JSZip:Zip=globalThis.JSZip}={},chartScope=null){
  if(!Zip||typeof Zip.loadAsync!=='function')fail('Local JSZip library is required');
  const identity=proposal?.identity,change=proposal?.change;if(change?.kind!=='body')fail('Choose exactly one previewed native body paragraph');
  const target=await bodySelection(file,identity,chartScope),body=target.descriptor.target;
  if(!importer.slideVisible(target.slideRoot))fail('Hidden or invalid-visibility slides cannot be revised');
  if(!sameFields(change.target,body)||!safeBodyText(change.value)||change.value===body.text)fail('Body is stale, unchanged or invalid');
  const patched=encoder.encode(patchTitleXML(target.xml,{...body,kind:'slide'},change.value)),changes=new Map([[identity.slidePart,patched]]);
  const updated=await rewriteArchive(target.bytes,changes,Zip),afterZip=archiveBound(updated,outerLimit),verified=await compareParts(target.zip,afterZip,new Set(changes.keys()),outerLimit);
  if(!identical(await afterZip.part(identity.slidePart,outerLimit),patched))fail('Selected slide XML changed unexpectedly');
  const blob=new Blob([updated],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}),modified=new File([blob],file.name,{type:blob.type}),sha256=await digest(updated),after=await bodySelection(modified,{...identity,sha256},chartScope?{identity:{...chartScope.identity,sha256},geometry:chartScope.geometry}:null);
  if(after.descriptor.target.text!==change.value||!eq(after.descriptor.placement,target.descriptor.placement))fail('Revised body did not match expected identity and text');
  return {file:blob,sha256,changedParts:[identity.slidePart],changedWorkbookParts:[],verifiedUnchangedParts:verified,verifiedUnchangedWorkbookParts:0};
 }
 const reviseSlideBody=(file,proposal,opts)=>reviseBodyMode(file,proposal,opts);
 // A separate chart-bound body adapter; ordinary body-only revision remains chart-free.
 const chartBody=Object.freeze({
  list:async(file,slideNumber,chartScope)=>{if(!chartScope)fail('Explicit chart scope required');const x=await inspectSlideBodies(file,slideNumber,chartScope);return {slideNumber,sha256:x.sha256,...(!importer.slideVisible(x.slideRoot)?{hidden:true}:{}),bodies:x.bodies.map(({target,...descriptor})=>descriptor)}},
  preview:async(file,identity,chartScope)=>{if(!chartScope)fail('Explicit chart scope required');const {descriptor,slideRoot}=await bodySelection(file,identity,chartScope);return {identity:descriptor.identity,body:descriptor.target,placement:descriptor.placement,series:[],...(!importer.slideVisible(slideRoot)?{hidden:true}:{})}},
  revise:(file,proposal,chartScope,opts)=>{if(!chartScope)fail('Explicit chart scope required');return reviseBodyMode(file,proposal,opts,chartScope)}
 });
 // One narrow Office chart-workbook profile, only for the explicit frame +
 // body proof. The reviewed style bytes have General XFs 0/1 (parent 0),
 // applyBorder on XF 1, one border-only dxf and default-only slicer/timeline
 // declarations. The digest covers namespaces, knownFonts, every extension,
 // and all formatting children, including any the importer does not read.
 const officeBorderStyle='0745458e196b14d0ca460cef55dabdfec467668478c9024d89599c522ebf7c4d';
 async function proveOfficeBorder(target,book,verifyGeneralRef){
  const reject=reason=>fail('Unverified Office border profile: '+reason);
  const {identity,series,zip}=target,n=series.length;
  if((n!==1&&n!==2)||identity.chartPart!=='ppt/charts/chart1.xml'||identity.workbookPart!=='ppt/embeddings/Microsoft_Excel_Worksheet'+(n===1?'':'1')+'.xlsx')reject('chart or workbook identity');
  // Closed package graph: no orphan part, second table, filter cache, external
  // data, or relationship with another owner. The ordinary ownership checks
  // still run, including the separate presentation and slide visibility gates.
  const fixed={
   '[Content_Types].xml':'f6396e8807ac51978348d16b8f0af2f3fa0f79920fdf3e9c3d92c74c43e2eaa4',
   '_rels/.rels':'73e5a29f48d5ab979eeda062493bc7e679265c1344ef936978b8becec5549497',
   'xl/_rels/workbook.xml.rels':'353383fbe90f202be596bdf0a86439c704d7024f4f8c19ebc9d06b42a341dba1',
   'xl/worksheets/_rels/sheet1.xml.rels':'ac2075ad5ad18eaee04da95ec4b12db9c771cc7cef61bcf1376be2026715d327',
   'xl/theme/theme1.xml':'0c8f48efbaa9f9470fd12aea56b8b7f992d43343c84808b46a0d1738ca46c7ab',
   'docProps/app.xml':'3750a270bd900186f3955335ccffd5c2b5abd2b44d0a981b27152e037ba819b8',
   'xl/styles.xml':officeBorderStyle
  };
  const workbook='xl/workbook.xml',sheet='xl/worksheets/sheet1.xml',table='xl/tables/table1.xml',strings='xl/sharedStrings.xml',core='docProps/core.xml';
  if(!eq([...book.entries.keys()].sort(),[...Object.keys(fixed),workbook,sheet,table,strings,core].sort()))reject('workbook inventory');
  for(const [part,hash] of Object.entries(fixed))if(await digest(await book.part(part,16384))!==hash)reject(part);
  const outer={
   'ppt/charts/style1.xml':'568a5651e9c07eb9a80a8cb5fd288560e1c0499249c8d0e38565c348a28d4b0f',
   'ppt/charts/colors1.xml':'04fefba7d31853fa0aa636e5c8b8e308fc3126a9b48a1f4490947fff91d5a92f',
   'ppt/charts/_rels/chart1.xml.rels':n===1?'0f9350e86638770dad8cade173cbd68a2a0818976adfc08a0e01f3cf574031cf':'242cf6a127ab9f66ca1cfca8fc8648189d131018fdb857bbfef07e8e35035bfd'
  };
  for(const [part,hash] of Object.entries(outer))if(await digest(await zip.part(part,65536))!==hash)reject(part);
  // A conflicting override can change how Office opens the very same
  // bytes. Require the declared chart/style types and the ordinary XLSX
  // default, without any override shadowing the workbook.
  const types=await zip.xml('[Content_Types].xml'),expectedTypes=new Map([
   ['xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
   ['/'+identity.chartPart,'application/vnd.openxmlformats-officedocument.drawingml.chart+xml'],
   ['/ppt/charts/style1.xml','application/vnd.ms-office.chartstyle+xml'],
   ['/ppt/charts/colors1.xml','application/vnd.ms-office.chartcolorstyle+xml']
  ]);
  if(types.localName!=='Types'||types.namespaceURI!=='http://schemas.openxmlformats.org/package/2006/content-types'||types.textContent.trim())reject('content types');
  const declared=new Set();
  for(const entry of kids(types)){
   const key=entry.localName==='Default'?'Extension':entry.localName==='Override'?'PartName':null;
   const name=key&&attr(entry,key),type=attr(entry,'ContentType');
   if(!name||!type||key==='Extension'&&!/^[a-z0-9]+$/i.test(name)||entry.namespaceURI!==types.namespaceURI||kids(entry).length||declared.has(name.toLowerCase())||
      Array.from(entry.attributes).some(a=>a.namespaceURI!==null||![key,'ContentType'].includes(a.localName)))reject('ambiguous content type');
   declared.add(name.toLowerCase());
   if(key==='PartName'&&(!name.startsWith('/')||'/'+importer.safePart('',name)!==name||name.toLowerCase()==='/'+identity.workbookPart.toLowerCase()))reject('workbook override or part alias');
   if(expectedTypes.get(name)===type)expectedTypes.delete(name);
  }
  if(expectedTypes.size)reject('chart or workbook content type');
  const owners=new Map([[identity.chartPart,identity.slidePart],[identity.workbookPart,identity.chartPart],['ppt/charts/style1.xml',identity.chartPart],['ppt/charts/colors1.xml',identity.chartPart]]);
  const remaining=new Set(owners.keys());
  for(const path of zip.entries.keys())if(/\.rels$/i.test(path)){
   const base=path==='_rels/.rels'?'':path.replace(/\/_rels\//,'/').replace(/\.rels$/,'');
   const root=await zip.xml(path),ids=new Set();
   if(!path.endsWith('.rels')||base&&!zip.entries.has(base)||root.localName!=='Relationships'||root.namespaceURI!=='http://schemas.openxmlformats.org/package/2006/relationships'||root.textContent.trim())reject('relationship root');
   for(const link of kids(root)){
    const id=attr(link,'Id'),mode=attr(link,'TargetMode'),uri=attr(link,'Target');
    if(link.namespaceURI!==root.namespaceURI||link.localName!=='Relationship'||kids(link).length||!id||ids.has(id.toLowerCase())||!uri||uri!==uri.trim()||mode!==null||Array.from(link.attributes).some(a=>a.namespaceURI!==null||!['Id','Type','Target'].includes(a.localName)))reject('relationship');
    ids.add(id.toLowerCase());
    const part=importer.safePart(base,uri);
    if(part===identity.chartPart&&(attr(link,'Type')!=='http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart'||id!==identity.chartRelId))reject('chart relationship type or identity');
    for(const [name,parent] of owners)if(name.toLowerCase()===part.toLowerCase()&&(part!==name||base!==parent||!remaining.delete(name)))reject('shared part');
   }
  }
  if(remaining.size)reject('missing owner');

  // Fingerprint the exact XML surrounding the variable fields. Only inert
  // identifiers, plain core metadata and the leaf values checked below may
  // vary. These strings are read-only evidence and never used for output.
  const check=async(text,hash,part)=>{if(await digest(encoder.encode(text))!==hash)reject(part)};
  const read=async path=>decoder.decode(await book.part(path,16384));
  const identifiers=new Set();
  const ids=text=>text.replace(/((?:xr:uid|xr3:uid|xr2:uid|documentId)="(?:13_ncr:1801_)?)\{[A-F0-9]{8}(?:-[A-F0-9]{4}){3}-[A-F0-9]{12}\}"/g,(raw,prefix)=>{
   const id=raw.slice(prefix.length,-1);
   if(identifiers.has(id)||!/[1-9A-F]/.test(id))reject('duplicate or empty identifier');
   identifiers.add(id);
   return prefix+'{}"';
  });
  await book.xml(core);
  await check((await read(core)).replace(/>[^<>]*<\//g,'></'),'c1fb74e04f2f64cb2e5b4539685c5252b34a8bcb0a7fdd6a036e4e14027309f0',core);
  await check(ids(await read(workbook)),'751d10db14abc63e6fecf269ba25f374cf03ab323637bfd128dfaeabc6639081',workbook);
  const shape=(text,pattern,slot,count)=>{
   let hits=0;
   const result=text.replace(pattern,()=>{hits++;return slot});
   if(hits!==count||text.includes(slot))reject('unexpected or missing XML value');
   return result;
  };
  // Only the exact reviewed 3-row dual template and synthetic 4/5-row
  // extensions are supported. N comes from the table itself, then every
  // sheet/chart structural fingerprint, typed cell and raw cache must agree.
  // The old single-series profile and all fixed graph/style/owner checks stay
  // exactly as before. No guessed range, intersection or variable shell.
  const tab=await book.xml(table),extent=attr(tab,'ref'),range=/^A1:([BC])([4-6])$/.exec(extent||'');
  const rows=range?Number(range[2])-1:0,last=rows+1,extended=rows>3;
  if(!range||range[1]!== (n===1?'B':'C')||n===1&&rows!==3||n===2&&!(rows>=3&&rows<=5))reject('unsupported exact table extent (known 3–5 row dual-series profile only)');
  if(extended){
   // Exact regular-part inventory of the reviewed dual-series shell. Directory
   // records may be omitted by a re-packer but cannot introduce orphan paths.
   const names=[...zip.entries.keys()],regular=names.filter(k=>!k.endsWith('/')).sort(),dirs=names.filter(k=>k.endsWith('/'));
   if(await digest(encoder.encode(JSON.stringify(regular)))!=='537b226f3150875eda36572c773edfd8c9100bfb92609eca09115fc7fe104016'||dirs.some(k=>zip.entries.get(k).size!==0||k!=='ppt/media/'&&!regular.some(part=>part.startsWith(k))))reject('expanded profile package inventory');
  }
  const shapeHashes=Object.freeze({
   4:['c061f881980b422cef8aeedce2a74a95ced3d80f306315d63bd3a9a27b3b8527','04cd5c8933e521d0a7a80400a63ded63f9ad4a38f21f15edd12b1c91c2187839','c54a17cb7e7ba52ac95b0bbd02f225a1e3973d28f26755e73da5a784245fcaf1','3f48adea99e26b6c92bcfce725d88702b1ae8fd100a91a28ac887426c97bb213'],
   5:['39289376904c9d4514b72f360ae279bc8cbbcc54b031ff264bcb7cd308bee98c','0c1926232cb91b75897f81ada498ae473f77f362c00f9547288c742d2d3dfd59','c39216e3695004fb37cb352b38ba4fd49c0ae513e387d9125b9602e488cd4bc8','211949e856e4e4265528ae8cae2722fa97fbbd3f184fbfaf9ed9e936b6ff4089']
  });
  const profile=(one,two,i)=>n===1?one:extended?shapeHashes[rows][i]:two;
  const addresses=Array.from({length:rows},(_,i)=>i+2),labelCount=rows+n+1;
  await check(shape(ids(await read(sheet)),/<v>[0-9.eE+-]+<\/v>/g,'<v/>',(rows+1)*(n+1)),profile('97190e1564105dff1349d4186041531dead2d3bac9e4e1dee021e26ef6ba5bb9','397cbb68b6978fe54f7e892d9a473461d58ce015159494d0ca98d1577cce412f',0),sheet);
  await check(shape(ids(await read(table)),/ name="[^"<>]+"\/>/g,' name=""/>',n+1),profile('e1a4df2e54cd32eff5ae4ce294a4f43cb98a1be2130ae58ce8564373ef38fee3','1d9d4ba4579409d85aea5e81b0abeff6d3007b721f56635d31aaee82314eca87',1),table);
  const rawStrings=await read(strings);
  await check(shape(rawStrings,/<t>[^<>]+<\/t>/g,'<t/>',labelCount),profile('16096446e503dd9a0a3ff7cf3eef888885d587f330ea5343f3e13cf5049a51ad','ce9ab5dafbad64c6e1a0441dc57c4f0d7db6f9644476d4ca46890227d92ba76f',2),strings);
  const chart=decoder.decode(await zip.part(identity.chartPart,65536));
  await check(shape(chart,/<c:v>[^<>]+<\/c:v>/g,'<c:v/>',(1+2*rows)*n),profile('3961184ebc4ac7742a0790878163303cb0bbcc187df7bd7a26c246a2e641e099','3f4952183a303896cff363250d529166aad4ed0f6bdbad8f983013fc4dc9f8ac',3),'chart, references or cache structure');

  // All four per-count fingerprints include table/dimension/view ranges,
  // sequential physical rows/cells, exact shared-string/cache counts and
  // indices, series formulas, and every other byte of the reviewed structure.
  // Independently inspect full typed cohort and exact raw values as well.
  const cols=all(tab,'tableColumn'),labels=all(await book.xml(strings),'t').map(t=>t.textContent);
  if(attr(tab,'tableBorderDxfId')!=='0'||attr(tab,'ref')!=='A1:'+(n===1?'B':'C')+last||new Set(cols.map(c=>attr(c,'id'))).size!==n+1)reject('table range or border');
  if(labels.length!==labelCount||labels.some(s=>!safeText(s)||/_x[0-9a-f]{4}_|[\p{Cf}\p{Cc}]/iu.test(s))||new Set(labels.map(s=>s.toLowerCase())).size!==labels.length)reject('ambiguous labels');
  if(extended&&(labels.some(s=>/[<>&"]|[\p{Cs}\p{Cn}\p{Zl}\p{Zp}]/u.test(s)||s!==s.trim()||s.length>120)||new Set(labels.map(s=>s.normalize('NFKC').toLowerCase())).size!==labels.length||!eq([...rawStrings.matchAll(/<t>([^<>]+)<\/t>/g)].map(m=>m[1]),labels)))reject('expanded profile requires literal unique shared labels');
  const used=new Set(),physical=new Map();
  for(const cell of all(await book.xml(sheet),'c')){
   const address=attr(cell,'r'),raw=child(cell,'v')?.textContent;
   if(attr(cell,'s')!=='1'||physical.has(address)||!raw)reject('cell identity or style');
   verifyGeneralRef('1');
   if(address.endsWith('1')||address.startsWith('A')){
    if(attr(cell,'t')!=='s'||!/^(?:0|[1-9][0-9]*)$/.test(raw)||+raw>=labelCount||!labels[+raw]||used.has(raw))reject('string reference');
    used.add(raw);physical.set(address,labels[+raw]);
   }else{
    if(attr(cell,'t')!==null||String(parseNumericEdit(raw))!==raw)reject('noncanonical input number');
    physical.set(address,raw);
   }
  }
  const headers=cols.map(c=>attr(c,'name')),categories=addresses.map(r=>physical.get('A'+r));
  if(used.size!==labels.length||physical.size!==(rows+1)*(n+1)||!eq(headers,'ABC'.slice(0,n+1).split('').map(c=>physical.get(c+'1')))||extended&&!eq(headers,['Month','Actual','Plan']))reject('table labels or row count');
  const numericLeaves=[...chart.matchAll(/<c:numCache>(.*?)<\/c:numCache>/gs)].flatMap(m=>[...m[1].matchAll(/<c:v>([^<>]+)<\/c:v>/g)].map(v=>v[1]));
  if(numericLeaves.length!==rows*n)reject('numeric cache count');
  const native=kids(target.group,'ser');
  if(native.length!==n||all(target.chartRoot,'f').length!==n*3)reject('unexpected chart reference');
  const rawSeries=extended?[...chart.matchAll(/<c:ser>(.*?)<\/c:ser>/gs)].map(m=>m[1]):[];
  if(extended&&rawSeries.length!==n)reject('expanded exact raw series count');
  for(const [i,s] of series.entries()){
   const col='BC'[i],formula='Sheet1!$'+col+'$2:$'+col+'$'+last,values=addresses.map(r=>physical.get(col+r)),leaves=[s.name,...categories,...values];
   if(!eq(numericLeaves.slice(rows*i,rows*i+rows),values)||s.id!==String(i)||s.formula!==formula||s.name!==headers[i+1]||!eq(s.categories,categories)||!eq(s.values,values.map(parseNumericEdit)))reject('series identity or values');
   if(!eq(all(native[i],'f').map(v=>v.textContent),['Sheet1!$'+col+'$1','Sheet1!$A$2:$A$'+last,formula])||!eq(all(native[i],'v').map(v=>v.textContent),leaves))reject('series formulas or raw cache');
   if(extended&&!eq([...rawSeries[i].matchAll(/<c:v>([^<>]+)<\/c:v>/g)].map(m=>m[1]),leaves))reject('expanded literal raw cache mismatch');
   verifyExclusiveCells(target,s,addresses.map((_,rowIndex)=>({rowIndex})));
  }
 }
 // Read-only proof for a genuinely unchanged series in the separate larger
 // report coverage lane. Never constructs a draft, replacement or archive.
 async function verifyUnchangedSeriesMode(file,identity,binding,lexical=false,scope=null){
  if(!identity||Object.hasOwn(identity,'chartRelId')!==!!scope||identity.kind||!binding||Object.keys(binding).length!==3||!['seriesId','seriesName','formula'].every(k=>Object.hasOwn(binding,k)&&typeof binding[k]==='string'))fail('Choose one explicit ordinary native series for unchanged coverage');
  const target=await inspectTarget(file,identity.slideNumber,scope?identity:undefined);
  if(!sameFields(identity,target.identity)||!importer.slideVisible(target.slideRoot)||!['bar','horizontal','line'].includes(target.slide.project.type))fail('Unchanged selected native chart identity or visibility changed');
  if(scope){
   const body=scope.body;if(!scope.geometry||!body||!sameFields(Object.keys(scope).sort(),['body','geometry'])||!sameFields(Object.keys(body).sort(),['identity','placement','target'])||body.identity?.slideNumber!==identity.slideNumber||body.identity?.slidePart!==identity.slidePart||body.identity?.sha256!==identity.sha256)fail('Unchanged frame coverage requires exact same-slide body scope.');
   const snapshot=new File([target.bytes],file.name,{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}),checked=await chartBody.preview(snapshot,body.identity,{identity,geometry:scope.geometry});
   if(checked.hidden||!sameFields(checked.identity,body.identity)||!sameFields(checked.placement,body.placement)||!sameFields(checked.body,body.target))fail('Unchanged frame coverage body identity, text or placement differs.');
  }
  const series=one(target.series.filter(s=>s.id===binding.seriesId&&s.name===binding.seriesName&&s.formula===binding.formula),'Unchanged series identity changed');
  if(!series.values.length||series.values.length>200||series.values.some(v=>!validNativeNumber(v)))fail('Unchanged coverage requires 1–200 existing finite source values');
  const verified=(await annotateRawSources(target)).find(s=>s.id===series.id);
  if(!verified||verified.sourceErrors.some(e=>e!==null))fail('Unchanged native series source values are not exactly verified');
  await verifyExclusivePart(target.zip,identity.chartPart,identity.slidePart,'Native chart');await verifyExclusivePart(target.zip,identity.workbookPart,identity.chartPart,'Embedded workbook');
  verifyExclusiveCells(target,series,series.values.map((_,rowIndex)=>({rowIndex})));
  const bookBytes=await target.zip.part(identity.workbookPart,workbookLimit),book=archiveBound(bookBytes,workbookLimit),sheet=await workbookSheet(book,series.formula);
  // In this read-only lane require unambiguous physical sheet visibility. This
  // conservative check is limited to the unchanged native target, not the
  // separate external XLSX reader or legacy revision paths.
  const ss='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  function visibilityAttribute(node,key,allowed){
   const found=Array.from(node.attributes||[]).filter(a=>a.localName.toLowerCase()===key.toLowerCase());
   if(found.length>1||found.some(a=>a.localName!==key||a.namespaceURI!=null||!allowed(a.value)))fail('Unchanged embedded workbook contains hidden or ambiguous visibility.');
  }
  // All relationships relevant to this embedded workbook must be explicit.
  // The legacy reader is intentionally not changed; only newly acknowledged
  // unchanged targets require this additional graph and cell/style proof.
  const xmlns='http://www.w3.org/2000/xmlns/',relNS='http://schemas.openxmlformats.org/package/2006/relationships',officeRel='http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
  const attrsOnly=(node,known,extra=()=>false)=>Array.from(node.attributes||[]).every(a=>a.namespaceURI===xmlns||a.namespaceURI==null&&known.includes(a.localName)||extra(a));
  const strictAttr=(node,key)=>{
   const found=Array.from(node.attributes||[]).filter(a=>a.namespaceURI!==xmlns&&a.localName.toLowerCase()===key.toLowerCase());
   if(found.length>1||found.some(a=>a.localName!==key||a.namespaceURI!=null))fail('Unchanged physical XML attribute '+key+' is ambiguous.');
   return found[0]?.value??null;
  };
  const uint=v=>typeof v==='string'&&/^(0|[1-9]\d*)$/.test(v)&&Number.isSafeInteger(Number(v));
  const relationshipEdges=[],workbookPath='xl/workbook.xml';
  for(const name of book.entries.keys())if(/\.rels$/i.test(name)){
   if(name!=='_rels/.rels'&&!/(?:^|\/)_rels\/[^/]+\.rels$/.test(name))fail('Unchanged embedded workbook relationship part is ambiguous.');
   const base=name==='_rels/.rels'?'':name.replace(/(^|\/)_rels\//,'$1').replace(/\.rels$/,'');
   if(base&&!book.entries.has(base))fail('Unchanged embedded relationship source is missing.');
   const root=await book.xml(name),ids=new Set();
   if(root.namespaceURI!==relNS||root.localName!=='Relationships'||!attrsOnly(root,[])||root.textContent.trim())fail('Unchanged embedded relationship XML is ambiguous.');
   for(const node of kids(root)){
    if(node.namespaceURI!==relNS||node.localName!=='Relationship'||kids(node).length||node.textContent.trim()||!attrsOnly(node,['Id','Type','Target','TargetMode']))fail('Unchanged embedded relationship child or attribute is unsupported.');
    const id=strictAttr(node,'Id'),type=strictAttr(node,'Type'),uri=strictAttr(node,'Target'),mode=strictAttr(node,'TargetMode');
    if(!/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(id||'')||ids.has(id.toLowerCase())||typeof type!=='string'||typeof uri!=='string'||!uri||uri!==uri.trim()||/[\p{Cc}\p{Cf}]/u.test(uri)||mode!==null&&mode!=='Internal')fail('Unchanged embedded relationship identity, target or mode is ambiguous.');
    ids.add(id.toLowerCase());const part=importer.safePart(base,uri);
    if(!book.entries.has(part))fail('Unchanged embedded relationship target is missing.');
    const rootKinds=new Set([officeRel+'officeDocument',officeRel+'extended-properties',officeRel+'custom-properties',relNS+'/metadata/core-properties']);
    const workbookKinds=new Set(['worksheet','styles','sharedStrings','theme'].map(v=>officeRel+v));
    if(base===''?!rootKinds.has(type):base===workbookPath?!workbookKinds.has(type):!/^(?:xl\/worksheets\/[^/]+\.xml)$/.test(base)||type!==officeRel+'table')fail('Unchanged embedded relationship type or dependent ownership is unsupported.');
    relationshipEdges.push({base,id,type,part});
   }
  }
  const owner=(part,base,type)=>{const hits=relationshipEdges.filter(edge=>edge.part.toLowerCase()===part.toLowerCase());if(hits.length!==1||hits[0].part!==part||hits[0].base!==base||hits[0].type!==type)fail('Unchanged embedded relationship ownership is ambiguous.')};
  owner(workbookPath,'',officeRel+'officeDocument');
  owner(sheet.path,workbookPath,officeRel+'worksheet');
  const doc=await book.xml(workbookPath),selected=await book.xml(sheet.path);
  const declared=all(doc,'sheet'),seenSheets=new Set(),seenSheetIds=new Set();
  for(const node of declared){
   const rid=Array.from(node.attributes||[]).filter(a=>a.localName==='id'&&a.namespaceURI===officeRel.slice(0,-1)),sheetId=strictAttr(node,'sheetId'),sheetName=strictAttr(node,'name');
   if(node.namespaceURI!==ss||rid.length!==1||!attrsOnly(node,['name','sheetId','state'],a=>a.namespaceURI===officeRel.slice(0,-1)&&a.localName==='id')||!uint(sheetId)||sheetId==='0'||seenSheetIds.has(sheetId)||!sheetName||seenSheets.has(rid[0].value))fail('Unchanged embedded worksheet identity is ambiguous.');
   const edge=one(relationshipEdges.filter(e=>e.base===workbookPath&&e.id===rid[0].value&&e.type===officeRel+'worksheet'),'Unchanged embedded worksheet relationship missing.');
   owner(edge.part,workbookPath,officeRel+'worksheet');seenSheets.add(rid[0].value);seenSheetIds.add(sheetId);
  }
  if(relationshipEdges.filter(e=>e.base===workbookPath&&e.type===officeRel+'worksheet').length!==declared.length)fail('Unchanged embedded workbook has unlisted worksheet relationships.');
  for(const edge of relationshipEdges.filter(e=>e.type===officeRel+'table'))owner(edge.part,edge.base,edge.type);
  const styleEdges=relationshipEdges.filter(e=>e.base===workbookPath&&e.type===officeRel+'styles');
  if(styleEdges.length>1)fail('Unchanged embedded style relationships are ambiguous.');
  for(const type of ['sharedStrings','theme']){const entries=relationshipEdges.filter(e=>e.base===workbookPath&&e.type===officeRel+type);if(entries.length>1)fail('Unchanged embedded metadata relationships are ambiguous.');for(const e of entries)owner(e.part,workbookPath,e.type)}
  let styleSheet=null,pinnedDefault=false,officeBorder=false;
  // No differential/conditional formatting may change the effective General
  // interpretation of this newly acknowledged unchanged source series.
  const directText=node=>Array.from(node.childNodes||[]).filter(n=>n.nodeType===3||n.nodeType===4).map(n=>n.nodeValue||'').join('');
  function validateStyleStructure(style){
   const allowed=['numFmts','fonts','fills','borders','cellStyleXfs','cellXfs','cellStyles','dxfs','tableStyles','colors'],seen=new Set();
   if(officeBorder)allowed.push('extLst');
   const ignorable=a=>officeBorder&&a.namespaceURI==='http://schemas.openxmlformats.org/markup-compatibility/2006'&&a.localName==='Ignorable'&&a.value==='x14ac x16r2 xr';
   if(!attrsOnly(style,[],ignorable)||directText(style).trim())fail('Unchanged embedded style sheet structure is unsupported.');
   for(const child of kids(style)){if(child.namespaceURI!==ss||!allowed.includes(child.localName)||seen.has(child.localName))fail('Unchanged embedded style sheet structure is unsupported.');seen.add(child.localName)}
   const dxfs=kids(style,'dxfs')[0],tableStyles=kids(style,'tableStyles')[0];
   if(officeBorder){
    // Check the meanings as well as pinning the precise serialization.
    const dxf=one(all(style,'dxf'),'Expected a single border differential.'),border=child(dxf,'border');
    if(attr(dxfs,'count')!=='1'||kids(dxfs).length!==1||child(dxfs,'dxf')!==dxf||kids(dxf).length!==1||!border||all(style,'numFmt').length||
       !eq(kids(border).map(e=>e.localName),['left','right','top','bottom'])||kids(border).some(e=>attr(e,'style')!=='thin'||attr(child(e,'color'),'indexed')!=='12'))fail('Unsupported Office border differential.');
    const extensions=kids(child(style,'extLst'));
    for(const [i,name,field,expected] of [[0,'slicerStyles','defaultSlicerStyle','SlicerStyleLight1'],[1,'timelineStyles','defaultTimelineStyle','TimeSlicerStyleLight1']]){
     const entry=child(extensions[i],name);
     if(extensions.length!==2||kids(extensions[i]).length!==1||!entry||kids(entry).length||attr(entry,field)!==expected)fail('Active or unknown Office style extension.');
    }
   }else if(all(style,'dxf').length||all(style,'dxfs').length>(dxfs?1:0)||dxfs&&(!attrsOnly(dxfs,['count'])||strictAttr(dxfs,'count')!=='0'||kids(dxfs).length||dxfs.textContent.trim()))fail('Unchanged embedded differential numeric styles are unsupported.');
   if(tableStyles&&(!attrsOnly(tableStyles,['count','defaultTableStyle','defaultPivotStyle'])||strictAttr(tableStyles,'count')!=='0'||kids(tableStyles).length||tableStyles.textContent.trim()))fail('Unchanged embedded custom table styles are unsupported.');
  }
  if(styleEdges.length){const path=styleEdges[0].part;owner(path,workbookPath,officeRel+'styles');const bytes=await book.part(path,workbookLimit);styleSheet=await book.xml(path);
   if(styleSheet.namespaceURI!==ss||styleSheet.localName!=='styleSheet')fail('Unchanged embedded style sheet is invalid.');
   // The pinned generator's exact known implicit default General stylesheet
   // has no cell XF at all; accept only absent cell style references for it.
   const styleHash=await digest(bytes);
   officeBorder=!!scope&&lexical&&path==='xl/styles.xml'&&styleHash===officeBorderStyle;
   pinnedDefault=styleHash==='c737200fb789bcf5b0e8f5b7f6b689431d0ba89e975cd49711a2bbbc2ffd6044';
   if(!pinnedDefault)validateStyleStructure(styleSheet);
  }else if([...book.entries.keys()].some(n=>/^xl\/styles\.xml$/i.test(n)))fail('Unchanged embedded style sheet is unlinked.');
  function styleCollection(root,name,childName){
   const groups=kids(root,name);if(groups.length!==1||groups[0].namespaceURI!==ss||!attrsOnly(groups[0],['count'],a=>officeBorder&&name==='fonts'&&a.namespaceURI==='http://schemas.microsoft.com/office/spreadsheetml/2009/9/ac'&&a.localName==='knownFonts'&&a.value==='1'))fail('Unchanged embedded style collection is missing or ambiguous.');
   const n=strictAttr(groups[0],'count'),list=kids(groups[0]);
   if(!uint(n)||Number(n)!==list.length||list.some(e=>e.namespaceURI!==ss||e.localName!==childName))fail('Unchanged embedded style collection is invalid.');
   return list;
  }
  const verifiedStyleRefs=new Set();let styleMetadata=null;
  function verifyGeneralRef(ref){
   if(ref!==null&&!uint(ref))fail('Unchanged embedded numeric style reference is invalid.');
   if(pinnedDefault||!styleSheet){if(ref!==null)fail('Unchanged embedded numeric style reference is unresolved.');return}
   const index=Number(ref??'0');if(verifiedStyleRefs.has(index))return;
   if(!styleMetadata){
    const xfs=styleCollection(styleSheet,'cellXfs','xf'),baseXfs=styleCollection(styleSheet,'cellStyleXfs','xf'),fonts=styleCollection(styleSheet,'fonts','font'),fills=styleCollection(styleSheet,'fills','fill'),borders=styleCollection(styleSheet,'borders','border');
    const fmts=kids(styleSheet,'numFmts');if(fmts.length>1)fail('Unchanged embedded numeric formats are ambiguous.');
    if(fmts.length){const formats=styleCollection(styleSheet,'numFmts','numFmt'),ids=new Set();for(const format of formats){const id=strictAttr(format,'numFmtId');if(!attrsOnly(format,['numFmtId','formatCode'])||kids(format).length||!uint(id)||ids.has(id)||(id!=='0'||strictAttr(format,'formatCode')!=='General'))fail('Unchanged embedded General numeric format is ambiguous.');ids.add(id)}}
    styleMetadata={xfs,baseXfs,fonts,fills,borders};
   }
   const {xfs,baseXfs,fonts,fills,borders}=styleMetadata,xf=xfs[index];
   const flags=['applyNumberFormat','applyFont','applyFill','applyBorder','applyAlignment','applyProtection','pivotButton','quotePrefix'];
   function general(node,base){
    if(!node||!attrsOnly(node,['numFmtId','fontId','fillId','borderId','xfId',...flags])||kids(node).length||node.textContent.trim()||strictAttr(node,'numFmtId')!=='0')fail('Unchanged embedded numeric style must be a verified simple General style.');
    for(const [name,collection] of [['fontId',fonts],['fillId',fills],['borderId',borders]]){const id=strictAttr(node,name);if(!uint(id)||Number(id)>=collection.length)fail('Unchanged embedded style component reference is unresolved.')}
    for(const key of flags){const value=strictAttr(node,key);if(value!==null&&!['0','1','false','true'].includes(value)||['pivotButton','quotePrefix'].includes(key)&&!([null,'0','false'].includes(value)))fail('Unchanged embedded numeric style flags are ambiguous.')}
    const parent=strictAttr(node,'xfId');if(base&&parent!==null||!base&&!uint(parent))fail('Unchanged embedded numeric style inheritance is ambiguous.');
    return parent;
   }
   const parent=general(xf,false);general(baseXfs[Number(parent)],true);verifiedStyleRefs.add(index);
  }

  if(officeBorder)await proveOfficeBorder(target,book,verifyGeneralRef);
  else if(scope){
   // A missing, replaced or stripped stylesheet cannot resolve dxf references.
   for(const edge of relationshipEdges.filter(e=>e.type===officeRel+'table')){
    const table=await book.xml(edge.part);
    if([table,...table.querySelectorAll('*')].some(node=>Array.from(node.attributes).some(a=>/dxf/i.test(a.localName))))fail('Unresolved embedded table differential style.');
   }
  }
  if(doc.namespaceURI!==ss||selected.namespaceURI!==ss)fail('Unchanged embedded workbook worksheet namespace is invalid.');
  for(const n of all(doc,'sheet'))visibilityAttribute(n,'state',v=>v==='visible');
  const clear=v=>['0','false'].includes(v),positive=v=>/^(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)$/.test(v)&&Number.isFinite(Number(v))&&Number(v)>0;
  for(const n of all(selected,'row')){visibilityAttribute(n,'hidden',clear);visibilityAttribute(n,'ht',positive)}
  for(const n of all(selected,'col')){visibilityAttribute(n,'hidden',clear);visibilityAttribute(n,'width',positive);visibilityAttribute(n,'collapsed',clear);visibilityAttribute(n,'style',v=>v==='0');const style=strictAttr(n,'style');if(style!==null)verifyGeneralRef(style)}
  for(const n of all(selected,'sheetFormatPr')){visibilityAttribute(n,'zeroHeight',clear);visibilityAttribute(n,'defaultRowHeight',positive);visibilityAttribute(n,'defaultColWidth',positive)}
  for(const n of all(selected,'sheetPr'))visibilityAttribute(n,'filterMode',clear);
  if(all(selected,'autoFilter').length)fail('Unchanged embedded workbook contains filtered worksheet data.');
  if(['conditionalFormatting','conditionalFormattings','cfRule'].some(k=>all(selected,k).length))fail('Unchanged embedded conditional formatting is unsupported.');

  const chartBytes=await target.zip.part(identity.chartPart,outerLimit),sheetBytes=await book.part(sheet.path,workbookLimit),chartXML=decoder.decode(chartBytes),sheetXML=decoder.decode(sheetBytes);
  // Validate the physical XML runs using the same bounded lexical parser and
  // numeric rules as actual revisions; no patch or synthetic edit is executed.
  const only=(n,k)=>one(lk(n,k),'Unchanged physical '+k+' is ambiguous');
  const tree=spans(chartXML),plot=only(only(tree,'chart'),'plotArea'),group=one(plot.children.filter(n=>/Chart$/.test(n.name)),'Unchanged chart group is ambiguous'),
   selectedSeries=one(lk(group,'ser').filter(n=>la(only(n,'idx'))===series.id),'Unchanged series ID changed'),cache=only(only(only(selectedSeries,'val'),'numRef'),'numCache');
  const worksheet=spans(sheetXML),data=only(worksheet,'sheetData'),cells=lk(data,'row').flatMap(row=>lk(row,'c'));
  const chartNS='http://schemas.openxmlformats.org/drawingml/2006/chart';
  const direct=(node,k,ns)=>{const item=one(kids(node,k),'Unchanged physical '+k+' is ambiguous');if(item.namespaceURI!==ns)fail('Unchanged physical XML namespace differs.');return item};
  if(target.chartRoot.namespaceURI!==chartNS||all(selected,'row').some(n=>n.namespaceURI!==ss)||all(selected,'c').some(n=>n.namespaceURI!==ss))fail('Unchanged physical XML namespace differs.');
  const chartPlot=direct(direct(target.chartRoot,'chart',chartNS),'plotArea',chartNS),chartGroup=one(kids(chartPlot).filter(n=>/Chart$/.test(n.localName)),'Unchanged physical chart group is ambiguous');
  if(chartGroup.namespaceURI!==chartNS)fail('Unchanged physical XML namespace differs.');
  const chartSeries=one(kids(chartGroup,'ser').filter(n=>attr(direct(n,'idx',chartNS))===series.id),'Unchanged physical series is ambiguous');
  if(chartSeries.namespaceURI!==chartNS)fail('Unchanged physical XML namespace differs.');
  const domCache=direct(direct(direct(chartSeries,'val',chartNS),'numRef',chartNS),'numCache',chartNS),domData=direct(selected,'sheetData',ss),domCells=[];
  let previousRow=0;const physicalCells=new Set(),rowFields=['r','spans','s','customFormat','ht','hidden','customHeight','outlineLevel','collapsed','thickTop','thickBot','ph'];
  for(const row of kids(domData)){
   const ord=strictAttr(row,'r'),style=strictAttr(row,'s'),format=strictAttr(row,'customFormat');
   if(row.localName!=='row'||row.namespaceURI!==ss||!attrsOnly(row,rowFields,a=>a.namespaceURI==='http://schemas.microsoft.com/office/spreadsheetml/2009/9/ac'&&a.localName==='dyDescent'&&(a.value==='0'||positive(a.value)))||!uint(ord)||Number(ord)<=previousRow||Number(ord)>1048576||style!==null&&style!=='0'||!([null,'0','false'].includes(format)))fail('Unchanged physical worksheet row identity or style is ambiguous.');
   previousRow=Number(ord);visibilityAttribute(row,'collapsed',clear);if(style!==null)verifyGeneralRef(style);
   for(const cell of kids(row)){
    const address=strictAttr(cell,'r'),match=/^([A-Z]{1,3})([1-9]\d*)$/.exec(address||'');strictAttr(cell,'s');strictAttr(cell,'t');
    if(cell.localName!=='c'||cell.namespaceURI!==ss||!match||match[2]!==ord||physicalCells.has(address)||[...match[1]].reduce((v,c)=>v*26+c.charCodeAt(0)-64,0)>16384)fail('Unchanged physical worksheet cell and row coordinate differ.');
    physicalCells.add(address);domCells.push(cell);
   }
  }
  // The physical inventory must cover the entire selected sheet. A shadow
  // row/cell/column/sheetData outside its proper direct container is not an
  // unchanged verification, even if the chart's cached cells still match.
  const rows=kids(domData,'row'),colsContainer=kids(selected,'cols');
  if(colsContainer.length>1||colsContainer.some(n=>n.namespaceURI!==ss||kids(n).some(c=>c.namespaceURI!==ss||c.localName!=='col')))fail('Unchanged physical worksheet column inventory is ambiguous.');
  const columns=colsContainer.length?kids(colsContainer[0],'col'):[];
  const exactInventory=(tag,list)=>{const actual=all(selected,tag);return actual.length===list.length&&actual.every(n=>list.includes(n)&&n.namespaceURI===ss)};
  if(!exactInventory('sheetData',[domData])||!exactInventory('row',rows)||!exactInventory('c',domCells)||!exactInventory('cols',colsContainer)||!exactInventory('col',columns))fail('Unchanged physical worksheet row, cell or column inventory is ambiguous.');
  const seriesIdNode=direct(chartSeries,'idx',chartNS);if(!attrsOnly(seriesIdNode,['val'])||strictAttr(seriesIdNode,'val')!==series.id)fail('Unchanged physical native series index is ambiguous.');

  if(lk(cache,'pt').length!==series.values.length||kids(domCache,'pt').length!==series.values.length)fail('Unchanged physical cache count differs.');
  if(sheet.cells.length!==series.values.length)fail('Unchanged worksheet cell range changed');
  const selectedCells=[];
  for(const [i,value] of series.values.entries()){
   const point=one(lk(cache,'pt').filter(n=>la(n,'idx')===String(i)),'Unchanged chart cache point is ambiguous'),cell=one(cells.filter(n=>la(n,'r')===sheet.cells[i]),'Unchanged workbook cell is ambiguous');
   if(lc(cell,'f')||la(cell,'t')&&!['n'].includes(la(cell,'t')))fail('Unchanged workbook cell is not a finite input');
   if(lexical)selectedCells.push({address:sheet.cells[i],start:cell.start,end:cell.end});
   const domPoint=one(kids(domCache,'pt').filter(n=>attr(n,'idx')===String(i)),'Unchanged DOM cache point is ambiguous'),domCell=one(domCells.filter(n=>attr(n,'r')===sheet.cells[i]),'Unchanged DOM worksheet cell is ambiguous');
   const chartValue=direct(domPoint,'v',chartNS),cellValue=direct(domCell,'v',ss),cellType=strictAttr(domCell,'t');
   if(domPoint.namespaceURI!==chartNS||domCell.namespaceURI!==ss||!attrsOnly(domPoint,['idx'])||strictAttr(domPoint,'idx')!==String(i)||!attrsOnly(domCell,['r','s','t'])||!([null,'n'].includes(cellType))||!attrsOnly(chartValue,[])||!attrsOnly(cellValue,[])||kids(domPoint).length!==1||kids(domCell).length!==1||directText(domPoint).trim()||directText(domCell).trim()||kids(chartValue).length||kids(cellValue).length||parseNumericEdit(chartValue.textContent.trim())!==value||parseNumericEdit(cellValue.textContent.trim())!==value)fail('Unchanged physical DOM value or attribute differs from the verified series.');
   verifyGeneralRef(strictAttr(domCell,'s'));
   for(const [xml,node] of [[chartXML,one(lk(point,'v'),'Unchanged chart cache value is ambiguous')],[sheetXML,one(lk(cell,'v'),'Unchanged worksheet value is ambiguous')]])if(parseNumericEdit(spanText(xml,node).trim())!==value)fail('Unchanged physical XML value differs from the verified series');
  }
  const [chartSHA256,workbookSHA256,worksheetSHA256]=await Promise.all([digest(chartBytes),digest(bookBytes),digest(sheetBytes)]);
  const proof={identity:structuredClone(target.identity),series:{seriesId:series.id,seriesName:series.name,formula:series.formula},verifiedRows:series.values.length,chartSHA256,workbookSHA256,worksheetSHA256};
  // Existing distinct-chart unchanged proof stays identical. The additional
  // shared-chart lane hashes the exact selected full series and each native
  // cell XML span, rather than pretending the whole chart/workbook is unchanged.
  if(lexical){const seriesSHA256=await digest(encoder.encode(chartXML.slice(selectedSeries.start,selectedSeries.end))),cellSHA256=await Promise.all(selectedCells.map(async c=>({address:c.address,sha256:await digest(encoder.encode(sheetXML.slice(c.start,c.end)))})));return {...proof,sheetPart:sheet.path,seriesSHA256,cellSHA256}}
  return proof;
 }
 const verifyUnchangedSeries=(file,identity,binding)=>verifyUnchangedSeriesMode(file,identity,binding);
 const verifyUnchangedSeriesCells=(file,identity,binding)=>verifyUnchangedSeriesMode(file,identity,binding,true);
 // Separate frame-bound proof, never relax the legacy ordinary-slide verifier.
 const verifyUnchangedSeriesFrameCells=(file,identity,binding,scope)=>{if(!scope)fail('Explicit unchanged frame body scope is required.');return verifyUnchangedSeriesMode(file,structuredClone(identity),structuredClone(binding),true,structuredClone(scope))};
 async function revise(file,proposal,{JSZip:Zip=globalThis.JSZip}={}){
  if(!Zip||typeof Zip.loadAsync!=='function')fail('Local JSZip library is required');const identity=proposal?.identity,change=proposal?.change;
  if(!identity||!change||!['title','seriesValues'].includes(change.kind))fail('Choose exactly one previewed title or series-value revision');
  const explicit=Object.hasOwn(identity,'chartRelId'),target=await inspectTarget(file,identity.slideNumber,explicit?identity:undefined);if(!importer.slideVisible(target.slideRoot))fail('Hidden or invalid-visibility slides cannot be revised');if(!sameFields(identity,target.identity))fail('Selected presentation or slide/chart identity changed since preview');
  const changes=new Map(),expected=structuredClone(target.slide.project),innerModified=[];let innerVerified=0;
  if(change.kind==='title'){
   if(!target.title.supported||!sameFields(change.target,target.title)||!safeText(change.value)||change.value===target.title.text)fail('Title is ambiguous, stale, unchanged or invalid');
   if(target.title.kind==='chart')await verifyExclusivePart(target.zip,identity.chartPart,identity.slidePart,'Native chart');
   const part=target.title.kind==='slide'?identity.slidePart:identity.chartPart,xml=decoder.decode(await target.zip.part(part,outerLimit));changes.set(part,encoder.encode(patchTitleXML(xml,target.title,change.value)));expected.title=change.value;
  }else{
   const series=one(target.series.filter(s=>s.id===change.seriesId&&s.name===change.seriesName&&s.formula===change.formula),'Selected series identity changed');
   const edits=change.edits;if(!Array.isArray(edits)||!edits.length||edits.length>500||edits.some(e=>!e||typeof e!=='object')||new Set(edits.map(e=>e.rowIndex)).size!==edits.length)fail('Select unique existing numeric values');
   for(const edit of edits){if(!Number.isInteger(edit?.rowIndex)||edit.rowIndex<0||edit.rowIndex>=series.values.length||!finite(edit.expected)||!finite(edit.value)||edit.value===edit.expected||series.values[edit.rowIndex]!==edit.expected)fail('Selected input must be an existing finite value matching the preview (blank cells cannot be changed)');if(!validNativeNumber(edit.value)||!validNativeNumber(edit.expected))fail('Edited values must fit Excel’s 15 significant digits and supported range');if(finite(expected.valueMin)&&edit.value<expected.valueMin||finite(expected.valueMax)&&edit.value>expected.valueMax)fail('Edited value would exceed the existing explicit axis bounds');}
   if(['pie','donut'].includes(expected.type)){if((await annotateRawSources(target)).some(s=>s.sourceErrors.some(Boolean)))fail('Circular data revision requires every existing value to be verified exactly');const values=series.values.slice();for(const edit of edits)values[edit.rowIndex]=edit.value;if(values.some(v=>v===null||v<0)||!values.some(v=>v>0))fail('Circular revisions require nonnegative numeric values and a positive total');}
   await verifyExclusivePart(target.zip,identity.chartPart,identity.slidePart,'Native chart');await verifyExclusivePart(target.zip,identity.workbookPart,identity.chartPart,'Embedded workbook');verifyExclusiveCells(target,series,edits);
   const originalWorkbook=await target.zip.part(identity.workbookPart,workbookLimit),book=archiveBound(originalWorkbook,workbookLimit),sheet=await workbookSheet(book,series.formula),worksheet=decoder.decode(await book.part(sheet.path,workbookLimit));
   const patchedSheet=encoder.encode(patchSheetValues(worksheet,sheet.cells,edits)),patchedBook=await rewriteArchive(originalWorkbook,new Map([[sheet.path,patchedSheet]]),Zip),afterBook=archiveBound(patchedBook,workbookLimit);
   innerVerified=await compareParts(book,afterBook,new Set([sheet.path]),workbookLimit);innerModified.push(sheet.path);
   const chart=decoder.decode(await target.zip.part(identity.chartPart,outerLimit));changes.set(identity.chartPart,encoder.encode(patchChartValues(chart,series,edits)));changes.set(identity.workbookPart,patchedBook);
   const col=target.series.findIndex(s=>s.id===series.id)+1;for(const edit of edits)expected.rows[edit.rowIndex][col]=edit.value;
  }
  const updated=await rewriteArchive(target.bytes,changes,Zip),afterZip=archiveBound(updated,outerLimit),verifiedParts=await compareParts(target.zip,afterZip,new Set(changes.keys()),outerLimit);
  const blob=new Blob([updated],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'});const modified=new File([blob],file.name,{type:blob.type});
  const updatedSha=await digest(updated),rechecked=explicit?await inspectTarget(modified,identity.slideNumber,{...identity,sha256:updatedSha}):null;
  const checked=rechecked?.inspection||await importer.inspect(modified);
  const after=rechecked?.slide||checked.slides.find(s=>s.index===identity.slideNumber);if(!after||after.error||after.project.title!==expected.title||!eq(after.project.headers,expected.headers)||!eq(after.project.rows,expected.rows))fail('Revised native chart did not match the expected title and workbook values');
  const appearance=project=>{const {title,rows,decimals,...unchanged}=project;return unchanged};if(!eq(appearance(after.project),appearance(expected)))fail('Target chart appearance or source metadata changed unexpectedly');
  for(const before of target.inspection.slides){if(before.index===identity.slideNumber)continue;const newer=checked.slides.find(s=>s.index===before.index);if(!eq(before,newer))fail('An untouched slide inspection changed')}
  return {file:blob,sha256:updatedSha,changedParts:[...changes.keys()],changedWorkbookParts:innerModified,verifiedUnchangedParts:verifiedParts,verifiedUnchangedWorkbookParts:innerVerified};
 }
 // Deliberately literal meeting directives. No scope inheritance, fuzzy matching,
 // implied units, or automatic application. A batch targets one selected slide and
 // one title or one series of existing numeric cells; other notes must be resolved.
 function stageNotes(plan,notes){
  if(plan?.hidden)fail('Hidden or invalid-visibility slides cannot be revised');
  if(plan?.identity&&Object.hasOwn(plan.identity,'chartRelId'))fail('Structured meeting directives do not identify native chart frames. Use manual frame revisions.');
  if(!plan?.identity||typeof notes!=='string'||notes.length>12000)fail('Select a verified slide and enter up to 12,000 characters of notes.');
  const lines=notes.split(/\r?\n/).map((text,i)=>({text:text.trim(),line:i+1})).filter(x=>x.text);
  if(!lines.length||lines.length>100)fail('Enter 1–100 explicit numbered directives.');
  const quoted='"(?:[^"\\\\\x00-\x1f]|\\\\["\\\\/bfnrt]|\\\\u[0-9a-fA-F]{4})*"';
  const titleRe=new RegExp('^Slide ([1-9]\\d*): Title: ('+quoted+')$');
  const valueRe=new RegExp('^Slide ([1-9]\\d*): Series ('+quoted+'), Category ('+quoted+'), Value: (-?(?:0|[1-9]\\d*)(?:\\.\\d+)?(?:[eE][+-]?\\d+)?)$');
  let change=null;const report=[];
  const error=(line,message)=>fail('Line '+line+': '+message);
  for(const {text,line} of lines){
   const title=titleRe.exec(text),value=valueRe.exec(text),matched=title||value;
   if(!matched)error(line,'Unresolved instruction. Use the shown exact Title or Series directive format; nothing was staged.');
   if(Number(matched[1])!==plan.identity.slideNumber)error(line,'Directive must name the selected slide '+plan.identity.slideNumber+'.');
   if(title){if(change)error(line,'Stage one title OR one series at a time.');const next=JSON.parse(title[2]);if(!plan.title?.supported||!safeText(next)||/[\x7f\ud800-\udfff]/u.test(next)||next===plan.title.text)error(line,'Enter a different supported title, 1–150 characters without control characters.');change={kind:'title',target:plan.title,value:next};report.push({line,before:plan.title.text,after:next});continue}
   const name=JSON.parse(value[2]),category=JSON.parse(value[3]);let next;try{next=parseNumericEdit(value[4])}catch(e){error(line,e.message)}
   const matches=plan.series.filter(s=>s.name===name);if(matches.length!==1)error(line,'Series name not found uniquely (case-sensitive).');const series=matches[0],rows=series.categories.map((c,i)=>c===category?i:-1).filter(i=>i>=0);if(rows.length!==1)error(line,'Category not found uniquely (case-sensitive).');const rowIndex=rows[0],expected=series.values[rowIndex];
   if(series.sourceErrors?.[rowIndex])error(line,series.sourceErrors[rowIndex]);if(!validNativeNumber(expected)||!validNativeNumber(next))error(line,'Existing finite values only, within 15 significant digits; blank cells cannot be changed.');
   if(expected===next)error(line,'Value already matches; remove this no-op.');
   const bounds=plan.axisBounds||{};if(finite(bounds.min)&&next<bounds.min||finite(bounds.max)&&next>bounds.max)error(line,'Value exceeds the existing explicit axis bounds.');
   if(!change)change={kind:'seriesValues',seriesId:series.id,seriesName:series.name,formula:series.formula,edits:[]};
   if(change.kind!=='seriesValues'||change.seriesId!==series.id)error(line,'Stage one title OR one series at a time.');
   if(change.edits.some(e=>e.rowIndex===rowIndex))error(line,'Category repeats in this batch; keep exactly one instruction per cell.');
   change.edits.push({rowIndex,expected,value:next});report.push({line,series:name,category,before:expected,after:next});
  }
  return {identity:plan.identity,change,report};
 }
 const api={preview,previewFrame,listChartFrames,verifiedDashboardFrames,verifyUnchangedSeries,verifyUnchangedSeriesCells,verifyUnchangedSeriesFrameCells,revise,previewSlideTitle,reviseSlideTitle,listSlideBodies,previewSlideBody,reviseSlideBody,chartBody,stageNotes,parseNumericEdit,validNativeNumber};if(common)module.exports=api;else globalThis.PptxRevision=api;
})();
