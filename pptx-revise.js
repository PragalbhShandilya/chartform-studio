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
  for(const shape of kids(tree,'sp')){const body=child(shape,'txBody'),texts=all(body,'t');if(texts.map(t=>t.textContent).join('').trim()!==project.title)continue;const id=attr(child(child(shape,'nvSpPr'),'cNvPr'),'id');if(texts.length!==1||!/^\d+$/.test(id||'')||all(body,'fld').length||all(body,'hlinkClick').length)matches.push({error:'Slide title has complex text runs'});else matches.push({kind:'slide',shapeId:id,text:texts[0].textContent})}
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
  return {slideNumber,sha256:context.sha256,frames:(await frameCatalog(context)).map(item=>item.descriptor)};
 }
 function explicitChartTitle(chartRoot){
  const title=child(child(chartRoot,'chart'),'title'),texts=all(title,'t');
  if(texts.length!==1||all(title,'fld').length||all(title,'hlinkClick').length||!safeText(texts[0].textContent))return {supported:false,reason:'Selected chart title is missing, complex or not a single bounded text run'};
  return {kind:'chart',text:texts[0].textContent,supported:true};
 }
 async function inspectTarget(file,slideNumber,selector,readInspection){
  const context=await slideContext(file,slideNumber),{bytes,zip,slideRoot,tree}=context;
  const inspection=readInspection?await readInspection(context,file):await importer.inspect(file);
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
 async function previewResult(x){let series=await annotateRawSources(x);if(['pie','donut'].includes(x.slide.project.type)&&series.some(s=>s.sourceErrors.some(Boolean)))series=series.map(s=>({...s,sourceErrors:s.values.map(()=> 'Circular data revision requires every existing value to be verified exactly')}));return {identity:x.identity,title:x.title,series,...(['pie','donut'].includes(x.slide.project.type)?{valueConstraint:'nonnegative-positive-total'}:{}),axisBounds:{min:x.slide.project.valueMin??null,max:x.slide.project.valueMax??null},coverage:x.inspection.slides.map(s=>({index:s.index,...(s.index===x.identity.slideNumber&&Object.hasOwn(x.identity,'chartRelId')?{title:x.slide.title,selectedFrameId:x.identity.frameId}:s.error?{unsupported:s.error}:{title:s.title})}))}}
 async function preview(file,slideNumber){return previewResult(await inspectTarget(file,slideNumber))}
 // Opt-in preview-only session. A fresh slideContext still checks package bounds,
 // protection, relationships and the actual SHA on every request. No archive,
 // raw bytes, or caller-visible mutable inspection is retained. Never pass this
 // hook to a revision, review, export, or final verification path.
 function createPreviewSession(){
  let entry=null,generation=0,closed=false;
  function clear(){generation++;entry=null;}
  function close(){clear();closed=true;}
  async function sessionPreview(file,slideNumber){
   if(closed)fail('Preview session closed');
   if(entry&&entry.file!==file)clear();
   const token=++generation;
   const readInspection=async(context,source)=>{
    if(closed||token!==generation)fail('Preview session superseded');
    if(context.bytes.byteLength!==source.size||context.bytes.byteLength>25*MiB)fail('Presentation size changed during preview');
    if(entry&&entry.file===source&&entry.sha256===context.sha256)return structuredClone(entry.inspection);
    // Inspect the exact freshly hashed snapshot, not a second read of a file.
    const inspection=await importer.inspect(new File([context.bytes],source.name,{type:source.type}));
    if(closed||token!==generation)fail('Preview session superseded');
    entry={file:source,sha256:context.sha256,inspection:structuredClone(inspection)};
    return inspection;
   };
   const result=await previewResult(await inspectTarget(file,slideNumber,undefined,readInspection));
   if(closed||token!==generation)fail('Preview session superseded');
   return result;
  }
  return Object.freeze({preview:sessionPreview,clear,close});
 }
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
  if(shape.namespaceURI!==pNS)fail('Unsupported native title shape namespace');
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
 async function previewSlideTitle(file,slideNumber){const x=await inspectSlideTitle(file,slideNumber);return {identity:x.identity,title:x.title,series:[]}}
 async function reviseSlideTitle(file,proposal,{JSZip:Zip=globalThis.JSZip}={}){
  if(!Zip||typeof Zip.loadAsync!=='function')fail('Local JSZip library is required');
  const identity=proposal?.identity,change=proposal?.change;
  if(identity?.kind!=='slideTitle'||change?.kind!=='title')fail('Choose exactly one previewed native slide title');
  const target=await inspectSlideTitle(file,identity.slideNumber);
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
  if(![null,'1','true'].includes(attr(x.slideRoot,'show')))bad();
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
 async function inspectSlideBodies(file,slideNumber){
  const x=await slideContext(file,slideNumber),pNS='http://schemas.openxmlformats.org/presentationml/2006/main',aNS='http://schemas.openxmlformats.org/drawingml/2006/main',rNS='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const exact=(node,name,ns)=>{const items=kids(node,name);if(items.length!==1||items[0].namespaceURI!==ns)fail('Missing or ambiguous native body structure: '+name);return items[0]};
  const strict=(node,allowed)=>{const seen=new Set();for(const n of kids(node)){if(n.namespaceURI!==aNS||!allowed.includes(n.localName)||seen.has(n.localName))fail('Complex native body text structure is unsupported');seen.add(n.localName)}};
  if(x.presentation.namespaceURI!==pNS||x.slideRoot.namespaceURI!==pNS||exact(exact(x.slideRoot,'cSld',pNS),'spTree',pNS)!==x.tree||x.slideRelationship?.type!==rNS+'/slide')fail('Unsupported native slide relationship or structure');
  const manifestId=kids(exact(x.presentation,'sldIdLst',pNS),'sldId')[x.slideNumber-1];
  if(manifestId?.namespaceURI!==pNS||Array.from(manifestId.attributes||[]).filter(a=>a.localName==='id'&&a.namespaceURI===rNS&&a.value===x.slideRelId).length!==1)fail('Unsupported native slide relationship identity');
  if(all(x.slideRoot,'chart').length||all(x.slideRoot,'graphicData').some(n=>/chart/i.test(attr(n,'uri')||''))||[...x.slideRelations.values()].some(r=>['chart','chartex'].includes(r.type.split('/').at(-1).toLowerCase())))fail('Body-only revision requires a chart-free slide');
  let placeholders=all(x.slideRoot,'ph').filter(n=>attr(n,'type')==='body'),stock=null;
  // Keep the existing explicit body path unchanged. Only otherwise try the
  // experimental stock layout path; no generic textbox fallback.
  if(!placeholders.length&&all(x.slideRoot,'ph').some(n=>(attr(n,'type')==null||attr(n,'type')==='obj')&&attr(n,'idx')!=null)){
   stock=await stockContentSlot(x);placeholders=[stock.ph];
  }
  if(!placeholders.length||placeholders.length>12)fail('Requires one to twelve explicit native body placeholders');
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
    const loc=position(shape);desc.placement=loc?.placement??null;if(loc)rects.set(desc.index,loc.edges);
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
 async function listSlideBodies(file,slideNumber){const x=await inspectSlideBodies(file,slideNumber);return {slideNumber,sha256:x.sha256,bodies:x.bodies.map(({target,...descriptor})=>descriptor)}}
 async function bodySelection(file,identity){if(identity?.kind!=='slideBody')fail('Choose an explicit native body identity');const x=await inspectSlideBodies(file,identity.slideNumber),descriptor=one(x.bodies.filter(b=>b.shapeId===identity.shapeId),'Selected body placeholder is missing or ambiguous');if(!descriptor.supported)fail(descriptor.reason);if(!sameFields(identity,descriptor.identity))fail('Selected body identity changed since preview');return {...x,descriptor}}
 async function previewSlideBody(file,identity){const {descriptor}=await bodySelection(file,identity);return {identity:descriptor.identity,body:descriptor.target,placement:descriptor.placement,series:[]}}
 async function reviseSlideBody(file,proposal,{JSZip:Zip=globalThis.JSZip}={}){
  if(!Zip||typeof Zip.loadAsync!=='function')fail('Local JSZip library is required');
  const identity=proposal?.identity,change=proposal?.change;if(change?.kind!=='body')fail('Choose exactly one previewed native body paragraph');
  const target=await bodySelection(file,identity),body=target.descriptor.target;
  if(!sameFields(change.target,body)||!safeBodyText(change.value)||change.value===body.text)fail('Body is stale, unchanged or invalid');
  const patched=encoder.encode(patchTitleXML(target.xml,{...body,kind:'slide'},change.value)),changes=new Map([[identity.slidePart,patched]]);
  const updated=await rewriteArchive(target.bytes,changes,Zip),afterZip=archiveBound(updated,outerLimit),verified=await compareParts(target.zip,afterZip,new Set(changes.keys()),outerLimit);
  if(!identical(await afterZip.part(identity.slidePart,outerLimit),patched))fail('Selected slide XML changed unexpectedly');
  const blob=new Blob([updated],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}),modified=new File([blob],file.name,{type:blob.type}),sha256=await digest(updated),after=await bodySelection(modified,{...identity,sha256});
  if(after.descriptor.target.text!==change.value||!eq(after.descriptor.placement,target.descriptor.placement))fail('Revised body did not match expected identity and text');
  return {file:blob,sha256,changedParts:[identity.slidePart],changedWorkbookParts:[],verifiedUnchangedParts:verified,verifiedUnchangedWorkbookParts:0};
 }
 async function revise(file,proposal,{JSZip:Zip=globalThis.JSZip}={}){
  if(!Zip||typeof Zip.loadAsync!=='function')fail('Local JSZip library is required');const identity=proposal?.identity,change=proposal?.change;
  if(!identity||!change||!['title','seriesValues'].includes(change.kind))fail('Choose exactly one previewed title or series-value revision');
  const explicit=Object.hasOwn(identity,'chartRelId'),target=await inspectTarget(file,identity.slideNumber,explicit?identity:undefined);if(!sameFields(identity,target.identity))fail('Selected presentation or slide/chart identity changed since preview');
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
 const api={preview,createPreviewSession,previewFrame,listChartFrames,revise,previewSlideTitle,reviseSlideTitle,listSlideBodies,previewSlideBody,reviseSlideBody,stageNotes,parseNumericEdit,validNativeNumber};if(common)module.exports=api;else globalThis.PptxRevision=api;
})();
