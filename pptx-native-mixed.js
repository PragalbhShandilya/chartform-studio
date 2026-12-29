// Experimental local mixed transaction: direct values on one ordinary native
// chart + one explicit simple body on a DIFFERENT chart-free visible slide.
// Existing revision verifiers remain unchanged; no external workbook or UI.
(function(root){
 'use strict';
 const common=typeof module!=='undefined'&&module.exports;
 const Revision=common?require('./pptx-revise.js'):root.PptxRevision,Import=common?require('./pptx-import.js'):root.PptxImport;
 const MiB=1024*1024,limit=48*MiB,innerLimit=8*MiB,type='application/vnd.openxmlformats-officedocument.presentationml.presentation';
 const P='http://schemas.openxmlformats.org/presentationml/2006/main',A='http://schemas.openxmlformats.org/drawingml/2006/main',C='http://schemas.openxmlformats.org/drawingml/2006/chart',S='http://schemas.openxmlformats.org/spreadsheetml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',OPC='http://schemas.openxmlformats.org/package/2006/relationships';
 const fail=m=>{throw Error(m)},eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),keys=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(n=>Object.hasOwn(v,n)),same=(a,b)=>a&&b&&keys(a,Object.keys(b))&&Object.keys(b).every(k=>a[k]===b[k]),freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
 const dense=a=>Array.isArray(a)&&a.length<=5000&&Object.keys(a).length===a.length&&Array.from({length:a.length},(_,i)=>Object.hasOwn(a,i)).every(Boolean);
 function canonical(v){if(v===null||typeof v==='string'||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)&&!Object.is(v,-0))return JSON.stringify(v);if(Array.isArray(v)&&dense(v))return '['+v.map(canonical).join(',')+']';if(v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype)return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';fail('Invalid reviewed evidence')}
 const exact=(a,b)=>canonical(a)===canonical(b);
 const bytesEqual=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]),sha=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v),nat=v=>typeof v==='string'&&/^[1-9]\d*$/.test(v)&&Number.isSafeInteger(Number(v))&&Number(v)<=4294967295;
 const safeText=(v,max=250)=>typeof v==='string'&&v.length>0&&v.length<=max&&v===v.trim()&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v);
 // A body revision must contain a visible base; ordinary punctuation, Braille dots and combining accents remain supported.
 const visibleBody=v=>safeText(v)&&/[^\p{White_Space}\p{M}\u2800]/u.test(v);
 const idKeys=['sha256','slideNumber','slidePart','frameId','chartPart','workbookPart'],bodyKeys=['kind','sha256','slideNumber','slidePart','slideRelId','shapeId','placeholderType','paragraphIndex'],geomKeys=['x','y','w','h','slideWidth','slideHeight'],placementKeys=['x','y','width','height'];
 const direct=(node,name,ns)=>{const matches=Array.from(node?.children||[]).filter(n=>n.localName===name);if(matches.length!==1||matches[0].namespaceURI!==ns)fail('Missing or ambiguous native '+name);return matches[0]};
 const geometry=g=>keys(g,geomKeys)&&geomKeys.every(k=>Number.isSafeInteger(g[k]))&&g.x>=0&&g.y>=0&&g.w>0&&g.h>0&&g.slideWidth>0&&g.slideHeight>0&&g.x<=g.slideWidth-g.w&&g.y<=g.slideHeight-g.h;
 const placement=g=>keys(g,placementKeys)&&placementKeys.every(k=>Number.isFinite(g[k]))&&g.x>=0&&g.y>=0&&g.width>0&&g.height>0&&g.x+g.width<=1+Number.EPSILON&&g.y+g.height<=1+Number.EPSILON;
 const asFile=b=>new File([b],'original.pptx',{type});
 const digest=async b=>{if(!globalThis.crypto?.subtle)fail('Secure SHA-256 unavailable');return [...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(n=>n.toString(16).padStart(2,'0')).join('')};
 async function capture(file){if(!file||typeof file.name!=='string'||!/\.pptx$/i.test(file.name)||!Number.isSafeInteger(file.size)||file.size<1||file.size>25*MiB||typeof file.arrayBuffer!=='function')fail('Choose a local PPTX within the verified size limit');const b=await file.arrayBuffer();if(!(b instanceof ArrayBuffer)||b.byteLength!==file.size||b.byteLength>25*MiB)fail('Presentation size changed while reading');return new Uint8Array(b).slice()}
 function boundedZip(bytes,max){const z=Import.archive(bytes,max),names=[...z.entries.keys()];if(new Set(names.map(n=>n.toLowerCase())).size!==names.length||[...z.entries.values()].reduce((n,e)=>n+e.size,0)>max)fail('Ambiguous or oversized package');return z}
 function inputFor(input,sameSlide=false){const t=structuredClone(input),c=t?.chart,b=t?.body,i=c?.identity,f=c?.frameIdentity,j=b?.identity;
  if(!keys(t,['chart','body'])||!keys(c,['identity','frameIdentity','geometry','seriesId','seriesName','formula','edits'])||!keys(i,idKeys)||!keys(f,[...idKeys,'chartRelId'])||!same(i,Object.fromEntries(idKeys.map(k=>[k,f[k]])))||!sha(i.sha256)||!['slidePart','chartPart','workbookPart'].every(k=>safeText(i[k],500))||!safeText(f.chartRelId,100)||!Number.isInteger(i.slideNumber)||i.slideNumber<1||i.slideNumber>30||!nat(i.frameId)||!geometry(c.geometry)||!safeText(c.seriesName,160)||typeof c.seriesId!=='string'||!/^\d{1,10}$/.test(c.seriesId)||typeof c.formula!=='string'||c.formula.length>500)fail('Choose one exact verified ordinary native chart, frame, series and numeric edits');
  if(!keys(b,['identity','placement','target','value'])||!keys(j,bodyKeys)||j.kind!=='slideBody'||j.placeholderType!=='body'||j.paragraphIndex!==0||!nat(j.shapeId)||!safeText(j.slidePart,500)||!safeText(j.slideRelId,100)||j.sha256!==i.sha256||!Number.isInteger(j.slideNumber)||j.slideNumber<1||j.slideNumber>30||(sameSlide?j.slideNumber!==i.slideNumber||j.slidePart!==i.slidePart:j.slideNumber===i.slideNumber)||!placement(b.placement)||!keys(b.target,['kind','shapeId','paragraphIndex','text','supported'])||b.target.kind!=='body'||b.target.shapeId!==j.shapeId||b.target.paragraphIndex!==0||b.target.supported!==true||!visibleBody(b.target.text)||!visibleBody(b.value)||b.value===b.target.text)fail('Choose one explicit simple body on a different visible chart-free slide with verified placement');
  if(!dense(c.edits)||!c.edits.length||c.edits.length>500||c.edits.some(e=>!keys(e,['rowIndex','expected','value'])||!Number.isInteger(e.rowIndex)||e.rowIndex<0||e.rowIndex>=500||!Revision.validNativeNumber(e.expected)||!Revision.validNativeNumber(e.value)||e.value===e.expected||Object.is(e.expected,-0)||Object.is(e.value,-0))||new Set(c.edits.map(e=>e.rowIndex)).size!==c.edits.length)fail('Choose unique changed finite numeric values with exact old values');
  c.edits.sort((a,b)=>a.rowIndex-b.rowIndex);return t;
 }
 function flag(node,name,allowed){const attrs=Array.from(node.attributes).filter(a=>a.localName===name);if(attrs.length>1||attrs.some(a=>a.namespaceURI!==null||a.name!==name)||!allowed.includes(node.getAttribute(name)))fail('Malformed native visibility '+name);return node.getAttribute(name)}
 const visibility=(node,name)=>![ '1','true'].includes(flag(node,name,[null,'0','false','1','true']));
 function visible(n){return n.namespaceURI===P&&n.localName==='sld'&&[null,'1','true'].includes(flag(n,'show',[null,'0','false','1','true']))&&Import.slideVisible(n)}
 function visibleObject(slide,tag,id,container){const tree=direct(direct(slide,'cSld',P),'spTree',P),root=direct(direct(tree,'nvGrpSpPr',P),'cNvPr',P),children=Array.from(tree.children).filter(n=>n.localName===tag&&n.namespaceURI===P),matches=children.filter(n=>Array.from(n.getElementsByTagNameNS(P,'cNvPr')).some(x=>x.getAttribute('id')===id));if(matches.length!==1||!visibility(root,'hidden'))fail('Hidden or ambiguous native root/object');const shape=matches[0],nv=direct(direct(shape,container,P),'cNvPr',P);if(nv.getAttribute('id')!==id||!visibility(nv,'hidden')||shape.getElementsByTagNameNS('*','cNvPr').length!==1||!Import.objectVisible(shape))fail('Hidden or ambiguous native object');return shape}
 const visibleRun=(shape)=>{const body=direct(shape,'txBody',P);for(const n of body.getElementsByTagNameNS('*','noFill'))if(n.namespaceURI===A)fail('Explicitly invisible native body text');for(const k of ['alpha','alphaMod','alphaModFix','alphaOff'])for(const n of body.getElementsByTagNameNS('*',k))if(n.namespaceURI===A)fail('Unsupported potentially invisible native body text');};
 

 // Office sometimes leaves a truly empty title/subtitle placeholder on
 // a chart slide. Admit only this exact narrowly proven shape, never the
 // generic non-text importer error itself or arbitrary shadow content.
 const guid=v=>/^[{][0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}[}]$/i.test(v||'');
 function emptyLeaf(n,attrs=[]){if(n.children.length||n.textContent.trim()||!noExtraAttrs(n,attrs))fail('Unsupported empty title placeholder structure')}
 function nativeCreationMeta(node,ns,uri,childNS,childName,attribute,validate){
  if(!node)return;checkChildren(node,['ext'],ns);if(node.children.length!==1||node.textContent.trim()||!noExtraAttrs(node,[]))fail('Unsupported native placeholder metadata');
  const ext=direct(node,'ext',ns),value=direct(ext,childName,childNS);if(ext.children.length!==1||attr(ext,'uri')!==uri||!noExtraAttrs(ext,['uri']))fail('Unsupported native placeholder metadata');emptyLeaf(value,[attribute]);if(!validate(attr(value,attribute)))fail('Invalid native placeholder creation metadata');
 }
 function placeholderKey(shape){
  if(shape.namespaceURI!==P||shape.localName!=='sp'||!Import.objectVisible(shape))fail('Hidden or unsupported title placeholder');
  const nv=direct(shape,'nvSpPr',P),nvpr=direct(nv,'nvPr',P),ph=direct(nvpr,'ph',P),type=attr(ph,'type'),idx=attr(ph,'idx');
  if(!['title','ctrTitle','subTitle'].includes(type)||idx!==null&&!unsignedStyle(idx)||nvpr.children.length!==1||!noExtraAttrs(ph,['type','idx'])||ph.children.length||ph.textContent.trim()||all(shape,'ph').length!==1)fail('Only explicit empty native title/subtitle placeholders are supported');
  return {type,idx:idx??'0'};
 }
 function proveEmptyPlaceholder(shape){
  const key=placeholderKey(shape);checkChildren(shape,['nvSpPr','spPr','txBody'],P);if(shape.children.length!==3||!noExtraAttrs(shape,[])||shape.textContent.trim())fail('Unsupported shadow content in empty title placeholder');
  const nv=direct(shape,'nvSpPr',P),non=direct(nv,'cNvPr',P),shapePr=direct(nv,'cNvSpPr',P),nvpr=direct(nv,'nvPr',P);
  checkChildren(nv,['cNvPr','cNvSpPr','nvPr'],P);if(nv.children.length!==3||!noExtraAttrs(nv,[])||!noExtraAttrs(non,['id','name','hidden'])||!noExtraAttrs(shapePr,[])||!noExtraAttrs(nvpr,[]))fail('Unsupported native title metadata');
  checkChildren(non,['extLst'],A);nativeCreationMeta(kids(non,'extLst')[0],A,'{FF2B5EF4-FFF2-40B4-BE49-F238E27FC236}','http://schemas.microsoft.com/office/drawing/2014/main','creationId','id',guid);
  checkChildren(shapePr,['spLocks'],A);const locks=kids(shapePr,'spLocks')[0];if(locks){emptyLeaf(locks,['noGrp']);if(!['1','true'].includes(attr(locks,'noGrp')))fail('Unsupported title placeholder lock')}
  emptyLeaf(direct(shape,'spPr',P));const tx=direct(shape,'txBody',P);checkChildren(tx,['bodyPr','lstStyle','p'],A);if(tx.children.length!==3||!noExtraAttrs(tx,[]))fail('Unsupported empty title paragraph');
  emptyLeaf(direct(tx,'bodyPr',A));emptyLeaf(direct(tx,'lstStyle',A));const para=direct(tx,'p',A);checkChildren(para,['endParaRPr'],A);if(!noExtraAttrs(para,[]))fail('Unsupported empty title paragraph');const end=kids(para,'endParaRPr')[0];if(end){emptyLeaf(end,['lang']);if(attr(end,'lang')!==null&&!/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(attr(end,'lang')))fail('Unsupported title language metadata')}
  return key;
 }
 async function strictChartSlide(zip,i,slide,item,verifiedSameBody=false){
  if(!item||item.project?.skipPresentation||!visible(slide))fail('Choose a visible supported ordinary chart slide');
  const cs=direct(slide,'cSld',P),tree=direct(cs,'spTree',P),frame=visibleObject(slide,'graphicFrame',i.frameId,'nvGraphicFramePr'),objects=Array.from(tree.children).filter(n=>!['nvGrpSpPr','grpSpPr'].includes(n.localName));
  if(objects.some(n=>n.namespaceURI!==P||n!==frame&&n.localName!=='sp'||!Import.objectVisible(n))||all(slide,'sp').length!==objects.filter(n=>n.localName==='sp').length||all(slide,'graphicFrame').length!==1||['grpSp','pic','cxnSp','contentPart','AlternateContent'].some(k=>all(slide,k).length))fail('Unsupported shadow objects on selected native chart slide');
  if(!item.error)return;
  if(verifiedSameBody&&item.error==='Contains text outside supported slide heading or source footnote'){
   // The exact chart frame and independent body verifier establish scope.
   // Remaining sibling objects must be visible top-level, ordinary text only;
   // they are retained verbatim and are never proposed as narrative targets.
   const siblings=objects.filter(n=>n!==frame);if(!siblings.length||siblings.some(n=>n.localName!=='sp'||!all(n,'txBody').length||all(n,'txBody').length!==1||!all(n,'t').some(t=>t.namespaceURI===A&&t.textContent.trim())||all(n,'ph').length>1||['fld','hlinkClick','hlinkMouseOver','br','blip','graphicData','oleObj','videoFile','audioFile','AlternateContent'].some(k=>all(n,k).length)))fail('Unsupported same-slide text sibling');
   return;
  }
  if(item.error!=='Contains an unsupported non-text shape')fail('Unsupported native chart slide: '+item.error);
  const siblings=objects.filter(n=>n!==frame);if(siblings.length<1||siblings.length>2)fail('Unverified empty native shape on chart slide');const keys=siblings.map(proveEmptyPlaceholder);if(new Set(keys.map(k=>k.type==='subTitle'?'subtitle':'title')).size!==keys.length)fail('Ambiguous empty title/subtitle placeholders');
  const frameProps=direct(frame,'nvGraphicFramePr',P),fp=direct(frameProps,'cNvPr',P),fnv=direct(frameProps,'nvPr',P),fshape=direct(frameProps,'cNvGraphicFramePr',P),transform=direct(frame,'xfrm',P),graphic=direct(frame,'graphic',A),data=direct(graphic,'graphicData',A),chartNode=direct(data,'chart',C);
  if(frame.children.length!==3||!noExtraAttrs(frame,[])||frame.textContent.trim()||frameProps.children.length!==3||!noExtraAttrs(frameProps,[])||!noExtraAttrs(fp,['id','name','hidden'])||!noExtraAttrs(fnv,[]))fail('Unsupported chart frame shadow content on title-placeholder slide');
  checkChildren(fp,['extLst'],A);nativeCreationMeta(kids(fp,'extLst')[0],A,'{FF2B5EF4-FFF2-40B4-BE49-F238E27FC236}','http://schemas.microsoft.com/office/drawing/2014/main','creationId','id',guid);
  emptyLeaf(fshape);checkChildren(fnv,['extLst'],P);nativeCreationMeta(kids(fnv,'extLst')[0],P,'{D42A27DB-BD31-4B8C-83A1-F6EECF244321}','http://schemas.microsoft.com/office/powerpoint/2010/main','modId','val',unsignedStyle);
  checkChildren(transform,['off','ext'],A);if(transform.children.length!==2||!noExtraAttrs(transform,[]))fail('Unsupported chart frame placement metadata');emptyLeaf(direct(transform,'off',A),['x','y']);emptyLeaf(direct(transform,'ext',A),['cx','cy']);
  if(graphic.children.length!==1||!noExtraAttrs(graphic,[])||data.children.length!==1||attr(data,'uri')!==C||!noExtraAttrs(data,['uri'])||chartNode.children.length||chartNode.textContent.trim()||Array.from(chartNode.attributes).filter(a=>a.namespaceURI!=='http://www.w3.org/2000/xmlns/').some(a=>a.namespaceURI!==R||a.localName!=='id')||chartNode.getAttributeNS(R,'id')===null)fail('Unsupported chart frame relationship shadow content');
  checkChildren(slide,['cSld','clrMapOvr'],P);checkChildren(cs,['spTree','extLst'],P);
  nativeCreationMeta(kids(cs,'extLst')[0],P,'{BB962C8B-B14F-4D97-AF65-F5344CB8AC3E}','http://schemas.microsoft.com/office/powerpoint/2010/main','creationId','val',unsignedStyle);
  const clr=kids(slide,'clrMapOvr')[0];if(clr){checkChildren(clr,['masterClrMapping'],A);emptyLeaf(direct(clr,'masterClrMapping',A))}
  const parts=i.slidePart.split('/'),leaf=parts.pop(),relPath=parts.join('/')+'/_rels/'+leaf+'.rels',rels=await zip.xml(relPath);
  if(rels.namespaceURI!==OPC||rels.localName!=='Relationships')fail('Invalid chart slide layout relationship');
  const linked=Array.from(rels.children).filter(n=>attr(n,'Type')===R+'/slideLayout');if(linked.length!==1||linked[0].namespaceURI!==OPC||linked[0].localName!=='Relationship'||![null,'Internal'].includes(attr(linked[0],'TargetMode')))fail('Missing or ambiguous explicit title layout relationship');
  const layoutPath=Import.safePart(i.slidePart,attr(linked[0],'Target'));if(!/^ppt\/slideLayouts\/[^/]+\.xml$/.test(layoutPath))fail('Unsupported native title layout relationship');
  const layout=await zip.xml(layoutPath),layoutTree=direct(direct(layout,'cSld',P),'spTree',P);if(layout.namespaceURI!==P||layout.localName!=='sldLayout'||!Import.objectVisible(layoutTree))fail('Unsupported native title layout');
  for(const key of keys){const matches=all(layoutTree,'ph').filter(ph=>attr(ph,'type')===key.type&&(attr(ph,'idx')??'0')===key.idx);if(matches.length!==1||matches[0].namespaceURI!==P)fail('Missing or ambiguous matching title/subtitle layout placeholder');const owners=Array.from(layoutTree.children).filter(n=>n.namespaceURI===P&&n.localName==='sp'&&all(n,'ph').includes(matches[0]));if(owners.length!==1)fail('Unsupported nested title/subtitle layout placeholder');const actual=placeholderKey(owners[0]);if(actual.type!==key.type||actual.idx!==key.idx)fail('Hidden or mismatched title/subtitle layout placeholder')}
 }
 const comparable=p=>{const {identity,coverage,...data}=p,{sha256,...target}=identity;return {target,data}};
 async function inspect(file,zip,t,expectedSHA,sameSlide=false){
  const c=t.chart,b=t.body,i=c.identity,j=b.identity;
  if(i.sha256!==expectedSHA||j.sha256!==expectedSHA)fail('Original presentation identity changed');
  const catalog=await Revision.listChartFrames(file,i.slideNumber),f=catalog.frames[0],plan=await Revision.previewFrame(file,c.frameIdentity);
  if(catalog.sha256!==expectedSHA||catalog.frames.length!==1||!f?.supported||f.chartType||!same(f.identity,c.frameIdentity)||!same(f.geometry,c.geometry)||!geometry(f.geometry)||!f.placement||!same(plan.identity,c.frameIdentity)||plan.valueConstraint)fail('Ordinary native chart identity or geometry changed');
  const chartSlide=await zip.xml(i.slidePart),bodySlide=await zip.xml(j.slidePart),shapeIds=slide=>Array.from(slide.getElementsByTagNameNS('*','cNvPr'),n=>n.getAttribute('id')),chartIds=shapeIds(chartSlide),bodyIds=shapeIds(bodySlide);
  if(!visible(chartSlide)||!visible(bodySlide)||chartSlide.getElementsByTagNameNS('*','chart').length!==1||bodySlide.getElementsByTagNameNS('*','chart').length!==(sameSlide?1:0)||[chartIds,bodyIds].some(ids=>ids.some(v=>!nat(v))||new Set(ids).size!==ids.length))fail('Both targets require visible independent supported slides');
  await strictChartSlide(zip,i,chartSlide,(await Import.inspect(file,{visibleOnly:true})).slides.find(n=>n.index===i.slideNumber),sameSlide);visibleRun(visibleObject(bodySlide,'sp',j.shapeId,'nvSpPr'));
  const ownerParts=sameSlide?[i.slidePart,i.chartPart,i.workbookPart]:[i.slidePart,i.chartPart,i.workbookPart,j.slidePart];if(new Set(ownerParts.map(n=>n.toLowerCase())).size!==ownerParts.length||ownerParts.some(n=>!zip.entries.has(n)))fail('Overlapping or missing target parts');
  const series=plan.series.filter(s=>s.id===c.seriesId&&s.name===c.seriesName&&s.formula===c.formula);
  if(series.length!==1||!series[0].values.length||series[0].values.length>500||series[0].values.some((v,k)=>!Revision.validNativeNumber(v)||series[0].sourceErrors[k]!==null)||series[0].categories.some(v=>!safeText(v,160)))fail('Selected numeric series must match an exact existing source range');
  const body=await (sameSlide?Revision.chartBody.preview(file,j,{identity:c.frameIdentity,geometry:c.geometry}):Revision.previewSlideBody(file,j));if(!same(body.identity,j)||!same(body.placement,b.placement)||!placement(body.placement))fail('Native body identity or placement changed');
  return {plan,body,series:series[0],frame:{index:f.index,frameId:f.frameId,frameName:f.frameName,chartTitle:f.chartTitle,geometry:f.geometry,placement:f.placement},bodySlide};
 }
 const decode=b=>{const s=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(b);if(/<!DOCTYPE|<!ENTITY|<!\[CDATA\[|<!--/i.test(s))fail('Unsupported native lexical XML');return s};
 const esc=s=>s.replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[ch]);
 const regexEsc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 function prefix(node,tag){const m=node.tagName.match(new RegExp('^([A-Za-z_][\\w.-]*:)?'+tag+'$'));if(!m)fail('Unsupported XML namespace prefix');return regexEsc(m[1]||'')}
 function spans(s,p,t){const q=p+t,re=new RegExp('<'+q+'(?:\\s[^<>]*?)?(?<!/)>([\\s\\S]*?)</'+q+'\\s*>','g');return [...s.matchAll(re)].map(m=>({body:m[1],offset:m.index+m[0].indexOf('>')+1,opening:m[0].slice(0,m[0].indexOf('>')+1)}))}
 function oneSpan(s,p,t){const a=spans(s,p,t);if(a.length!==1)fail('Cannot independently verify exact native '+t+' XML span');return a[0]}
 function pathSpan(s,parts){let offset=0;for(const [p,t] of parts){const m=oneSpan(s,p,t);offset+=m.offset;s=m.body}return {body:s,offset}}
 function lexicalAttr(opening,name){const a=[...opening.matchAll(new RegExp('\\s'+name+'\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')','g'))];return a.length===1?(a[0][1]??a[0][2]):null}
 function valuePatch(scope,p,e,offset){const v=oneSpan(scope,p,'v');if(/[<&]/.test(v.body)||Revision.parseNumericEdit(v.body.trim())!==e.expected)fail('Original native lexical number changed');return {start:offset+v.offset,end:offset+v.offset+v.body.length,value:String(e.value)}}
 function replace(s,patches){let out=s,prior=s.length;for(const e of patches.sort((a,b)=>b.start-a.start)){if(e.end>prior||e.start>e.end||e.start<0)fail('Overlapping native lexical changes');out=out.slice(0,e.start)+e.value+out.slice(e.end);prior=e.start}return new TextEncoder().encode(out)}
 const kids=(n,k)=>Array.from(n?.children||[]).filter(x=>x.localName===k),all=(n,k)=>Array.from(n.getElementsByTagNameNS('*',k)),attr=(n,k)=>{if(!n)return null;const a=Array.from(n.attributes).filter(v=>v.localName===k);if(a.length>1||a.some(v=>v.namespaceURI!==null||v.name!==k))fail('Malformed native attribute '+k);return n.getAttribute(k)};
 function checkChildren(node,allowed,ns){const list=Array.from(node.children);if(list.some(n=>n.namespaceURI!==ns||!allowed.includes(n.localName))||new Set(list.map(n=>n.localName)).size!==list.length)fail('Unsupported or ambiguous '+node.localName+' structure')}
 // Only recognized metadata extensions emitted by ordinary Office are allowed;
 // anything containing an extra reference/value or unknown child fails closed.
 const noExtraAttrs=(node,allowed)=>Array.from(node.attributes).every(a=>a.namespaceURI==='http://www.w3.org/2000/xmlns/'||a.namespaceURI===null&&allowed.includes(a.localName));
 function metadataExtensions(node,ns,known){for(const list of all(node,'extLst')){if(list.namespaceURI!==ns)fail('Unsupported metadata extension namespace');for(const ext of list.children){const desc=known[attr(ext,'uri')],child=ext.children[0];if(ext.namespaceURI!==ns||ext.localName!=='ext'||!desc||ext.children.length!==1||child.namespaceURI!==desc[0]||child.localName!==desc[1]||!noExtraAttrs(ext,['uri'])||!noExtraAttrs(child,desc[1]==='uniqueId'?['val']:desc[1]==='workbookPr'?['chartTrackingRefBase']:desc[1]==='version'?['setVersion']:[]))fail('Unsupported native metadata extension');const tags=Array.from(child.children);if(desc[2]){if(tags.some(n=>n.namespaceURI!==desc[0]||n.localName!==desc[2]||n.children.length||n.textContent.trim()||!noExtraAttrs(n,desc[2]==='feature'?['name']:['val'])))fail('Unsupported native metadata extension value')}else if(tags.length)fail('Unsupported native metadata extension value');if(Array.from(ext.querySelectorAll('*')).some(n=>Array.from(n.attributes).some(a=>/^(?:f|formula|ref|range|r:id|href)$/i.test(a.name))))fail('Unsupported metadata dependency');if(child.textContent.trim())fail('Unsupported native metadata extension text')}}}
 const chartMeta={'{C3380CC4-5D6E-409C-BE32-E72D297353CC}':['http://schemas.microsoft.com/office/drawing/2014/chart','uniqueId'],'{56B9EC1D-385E-4148-901F-78D8002777C0}':['http://schemas.microsoft.com/office/drawing/2017/03/chart','dataDisplayOptions16','dispNaAsBlank']};
 async function relations(z,path,allowed){const doc=await z.xml(path);if(doc.namespaceURI!==OPC||doc.localName!=='Relationships'||doc.children.length!==allowed.length||doc.textContent.trim()||!noExtraAttrs(doc,[]))fail('Unsupported workbook relationship graph');const found=new Set(),ids=new Set(),out=new Map();for(const n of doc.children){const type=attr(n,'Type'),dest=attr(n,'Target'),id=attr(n,'Id'),pair=allowed.find(([a,b])=>a===type&&b===dest);if(n.namespaceURI!==OPC||n.localName!=='Relationship'||n.children.length||n.textContent.trim()||!noExtraAttrs(n,['Id','Type','Target','TargetMode'])||!id||ids.has(id)||!pair||found.has(type)||![null,'Internal'].includes(attr(n,'TargetMode')))fail('Ambiguous, external or unsupported workbook relationship');ids.add(id);found.add(type);out.set(type,id)}return out}
 // Inspect the entire outer OPC ownership graph, not only exact-case target matches.
 // This narrow path accepts known native presentation relationship types only.
 const rootAttrs=['Id','Type','Target','TargetMode'],allowedOuterTypes=new Set(['officeDocument','extended-properties','slide','slideMaster','slideLayout','theme','presProps','viewProps','tableStyles','chart','package','image','notesSlide','notesMaster','comments','commentAuthors','diagramData','diagramLayout','diagramQuickStyle','diagramColors','oleObject','audio','video'].map(k=>R+'/'+k).concat(OPC+'/metadata/core-properties',OPC+'/metadata/thumbnail','http://schemas.microsoft.com/office/2011/relationships/chartColorStyle','http://schemas.microsoft.com/office/2011/relationships/chartStyle'));
 async function exclusiveOuter(z,i,frameRel,bookRel){
  const parts=new Map([...z.entries.keys()].map(n=>[n.toLowerCase(),n])),owners=new Map([[i.chartPart.toLowerCase(),[]],[i.workbookPart.toLowerCase(),[]]]);
  for(const path of z.entries.keys())if(path.toLowerCase().endsWith('.rels')){
   if(!path.endsWith('.rels')||path!=='_rels/.rels'&&!/^.+\/_rels\/[^/]+\.rels$/.test(path))fail('Unsupported outer relationship part path');
   const base=path==='_rels/.rels'?'':path.replace(/\/_rels\//,'/').replace(/\.rels$/,'');if(base&&!z.entries.has(base))fail('Outer relationship owner missing');
   const doc=await z.xml(path),ids=new Set();if(doc.namespaceURI!==OPC||doc.localName!=='Relationships'||!noExtraAttrs(doc,[])||doc.textContent.trim())fail('Invalid outer relationship graph');
   for(const rel of doc.children){const id=attr(rel,'Id'),type=attr(rel,'Type'),mode=attr(rel,'TargetMode'),target=attr(rel,'Target');if(rel.namespaceURI!==OPC||rel.localName!=='Relationship'||rel.children.length||rel.textContent.trim()||!noExtraAttrs(rel,rootAttrs)||!id||ids.has(id)||!allowedOuterTypes.has(type)||![null,'Internal'].includes(mode))fail('Unknown, duplicate, external or malformed outer relationship');ids.add(id);
    const dest=Import.safePart(base,target),key=dest.toLowerCase();if(parts.get(key)!==dest)fail('Missing or case-ambiguous outer relationship destination');if(owners.has(key))owners.get(key).push({base,id,type,dest})
   }
  }
  const exactOwner=(part,base,id,type)=>{const list=owners.get(part.toLowerCase());if(list.length!==1||!same(list[0],{base,id,type,dest:part}))fail('Selected native chart or workbook has non-exclusive or ambiguous ownership')};
  exactOwner(i.chartPart,i.slidePart,frameRel,R+'/chart');exactOwner(i.workbookPart,i.chartPart,bookRel,R+'/package');
 }

 const boundedInt=(v,max)=>typeof v==='string'&&/^[1-9]\d*$/.test(v)&&Number(v)<=max;
 const address=(v)=>{const m=/^([A-Z]{1,3})([1-9]\d{0,6})$/.exec(v||'');if(!m)fail('Invalid physical worksheet cell address');const col=[...m[1]].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0),row=Number(m[2]);if(col>16384||row>1048576)fail('Invalid physical worksheet range');return {row,col}};
 function rectangle(ref){const parts=String(ref||'').split(':');if(parts.length>2)fail('Invalid attached table range');const a=address(parts[0]),b=address(parts.at(-1));if(a.row>b.row||a.col>b.col)fail('Invalid attached table range');return {a,b}}
 const within=(v,rect)=>{const p=address(v);return p.row>=rect.a.row&&p.row<=rect.b.row&&p.col>=rect.a.col&&p.col<=rect.b.col};
 const addressName=(col,row)=>{let name='';for(;col;){col--;name=String.fromCharCode(65+col%26)+name;col=Math.floor(col/26)}return name+row};

 const unsignedStyle=v=>typeof v==='string'&&/^(0|[1-9]\d*)$/.test(v)&&Number.isSafeInteger(Number(v));
 const styleBool=v=>['0','1','false','true'].includes(v),styleFalse=v=>v===null||['0','false'].includes(v);

 const builtInTableStyle=name=>{
  const m=/^TableStyle(Light|Medium|Dark)([1-9]\d?)$/.exec(name||'');return !!m&&Number(m[2])<={Light:21,Medium:28,Dark:11}[m[1]];
 };
 // Table style differentials can override an otherwise General cell XF.
 // Verify only ordinary built-in table styles and explicit border-only
 // differential formatting; never interpret custom style or number overrides.
 function verifyTableDifferentials(styles){
  const list=kids(styles,'dxfs')[0],diffs=list?Array.from(list.children):[],tableStyles=kids(styles,'tableStyles')[0];
  if(tableStyles&&(!noExtraAttrs(tableStyles,['count','defaultTableStyle','defaultPivotStyle'])||tableStyles.children.length||tableStyles.textContent.trim()||![null,'0'].includes(attr(tableStyles,'count'))||attr(tableStyles,'defaultTableStyle')!==null&&!builtInTableStyle(attr(tableStyles,'defaultTableStyle'))||![null,'PivotStyleLight16'].includes(attr(tableStyles,'defaultPivotStyle'))))fail('Custom or unknown embedded table styles are unsupported');
  if(all(styles,'dxf').length!==diffs.length||all(styles,'tableStyle').length||all(styles,'tableStyleElement').length)fail('Unexpected custom differential or table style dependency');
  if(list&&(!noExtraAttrs(list,['count'])||list.textContent.trim()||diffs.length>128||attr(list,'count')!==null&&attr(list,'count')!==String(diffs.length)))fail('Invalid embedded differential style count');
  const lines=new Set(['none','thin','medium','dashed','dotted','thick','double','hair','mediumDashed','dashDot','mediumDashDot','dashDotDot','mediumDashDotDot','slantDashDot']);
  for(const dxf of diffs){
   if(dxf.namespaceURI!==S||dxf.localName!=='dxf'||!noExtraAttrs(dxf,[])||dxf.textContent.trim())fail('Unsupported embedded differential format');
   // Deliberately restrict to border formatting with no number or text
   // override; the genuine native table uses a single ordinary border dxf.
   checkChildren(dxf,['border'],S);for(const border of dxf.children){
    if(!noExtraAttrs(border,['diagonalUp','diagonalDown','outline'])||border.textContent.trim()||['diagonalUp','diagonalDown','outline'].some(k=>attr(border,k)!==null&&!styleBool(attr(border,k))))fail('Unsupported differential border');
    checkChildren(border,['start','end','left','right','top','bottom','diagonal','vertical','horizontal'],S);
    for(const edge of border.children){
     if(!noExtraAttrs(edge,['style'])||edge.textContent.trim()||attr(edge,'style')!==null&&!lines.has(attr(edge,'style')))fail('Unsupported differential border edge');checkChildren(edge,['color'],S);
     for(const color of edge.children){const keys=['auto','indexed','rgb','theme','tint'];if(!noExtraAttrs(color,keys)||color.children.length||color.textContent.trim()||attr(color,'auto')!==null&&!styleBool(attr(color,'auto'))||attr(color,'indexed')!==null&&!unsignedStyle(attr(color,'indexed'))||attr(color,'theme')!==null&&!unsignedStyle(attr(color,'theme'))||attr(color,'rgb')!==null&&!/^[a-f0-9]{8}$/i.test(attr(color,'rgb'))||attr(color,'tint')!==null&&(!/^-?(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(attr(color,'tint'))))fail('Unsupported differential border color')}
    }
   }
  }
  return diffs.length;
 }
 async function verifyNumericStyles(book,sheet,cells,numericRange){
  // Strict General-only equivalent to the existing source-workbook guard.
  // Effective default, parent and selected numeric cells must agree; never
  // infer display from cache or convert a stored value into a displayed %.
  if(!book.entries.has('xl/styles.xml'))fail('Embedded numeric style cannot be verified');
  const styles=await book.xml('xl/styles.xml'),format=k=>kids(styles,k),cellsWithStyle=all(sheet,'c'),rows=all(sheet,'row'),cols=all(sheet,'col'),selectedRows=new Set(numericRange.cells.map(a=>address(a).row)),selectedCols=new Set(numericRange.cells.map(a=>address(a).col));
  if(styles.namespaceURI!==S||styles.localName!=='styleSheet')fail('Invalid embedded numeric style sheet');
  checkChildren(styles,['numFmts','fonts','fills','borders','cellStyleXfs','cellXfs','cellStyles','dxfs','tableStyles','colors','extLst'],S);const differentialCount=verifyTableDifferentials(styles);
  const declarations=format('numFmts')[0],records=declarations?Array.from(declarations.children):[];
  if(all(styles,'numFmt').length!==records.length)fail('Unexpected differential or nested number format');
  if(declarations&&(attr(declarations,'count')!==null&&attr(declarations,'count')!==String(records.length)||records.length>1||records.some(n=>n.namespaceURI!==S||n.localName!=='numFmt'||n.children.length||n.textContent.trim()||!noExtraAttrs(n,['numFmtId','formatCode'])||attr(n,'numFmtId')!=='0'||attr(n,'formatCode')!=='General')))fail('Custom or scaled embedded numeric formats are unsupported');
  const explicitStyle=(n,k)=>attr(n,k)!==null;
  // Pinned own-generated category workbook intentionally has no XF lists.
  // Only the independently replayed exact stylesheet with its declared
  // General format and absolutely no row/column/cell style reference is
  // admitted. Absence of an arbitrary style table is never proof.
  if(!format('cellXfs').length&&!format('cellStyleXfs').length){
   if(await digest(await book.part('xl/styles.xml',innerLimit))!=='c737200fb789bcf5b0e8f5b7f6b689431d0ba89e975cd49711a2bbbc2ffd6044'||records.length!==1||cellsWithStyle.some(n=>explicitStyle(n,'s'))||rows.some(n=>explicitStyle(n,'s')||explicitStyle(n,'customFormat'))||cols.some(n=>explicitStyle(n,'style')))fail('Unresolved embedded numeric style reference without verified XF records');
  }else{
   // Office may emit these two harmless UI style defaults. No unknown
   // extension, alternate format record, or qualified duplicate is admitted.
   const styleExtensions=format('extLst')[0];if(styleExtensions){if(!noExtraAttrs(styleExtensions,[])||styleExtensions.textContent.trim())fail('Unexpected embedded style extension');const found=new Set(),known={'{EB79DEF2-80B8-43e5-95BD-54CBDDF9020C}':['http://schemas.microsoft.com/office/spreadsheetml/2009/9/main','slicerStyles','defaultSlicerStyle','SlicerStyleLight1'],'{9260A510-F301-46a8-8635-F512D64BE5F5}':['http://schemas.microsoft.com/office/spreadsheetml/2010/11/main','timelineStyles','defaultTimelineStyle','TimeSlicerStyleLight1']};for(const ext of styleExtensions.children){const uri=attr(ext,'uri'),expected=known[uri],child=ext.children[0];if(ext.namespaceURI!==S||ext.localName!=='ext'||!expected||found.has(uri)||!noExtraAttrs(ext,['uri'])||ext.children.length!==1||ext.textContent.trim()||child.namespaceURI!==expected[0]||child.localName!==expected[1]||child.children.length||!noExtraAttrs(child,[expected[2]])||attr(child,expected[2])!==expected[3])fail('Unsupported embedded style extension');found.add(uri)}}
   const baseNode=direct(styles,'cellStyleXfs',S),xfNode=direct(styles,'cellXfs',S),bases=Array.from(baseNode.children),xfs=Array.from(xfNode.children);
   if(!bases.length||bases.length>128||!xfs.length||xfs.length>128||[baseNode,xfNode].some(n=>!noExtraAttrs(n,['count'])||n.textContent.trim()||attr(n,'count')!==null&&attr(n,'count')!==String(n.children.length)))fail('Malformed embedded numeric style counts');
   const numericAttrs=new Set(['numFmtId','fontId','fillId','borderId','xfId']),boolAttrs=new Set(['applyNumberFormat','applyFont','applyFill','applyBorder','applyAlignment','applyProtection','pivotButton','quotePrefix']);
   for(const xf of [...bases,...xfs]){if(xf.namespaceURI!==S||xf.localName!=='xf'||!unsignedStyle(attr(xf,'numFmtId'))||!Array.from(xf.attributes).every(a=>a.namespaceURI==='http://www.w3.org/2000/xmlns/'||a.namespaceURI===null&&(numericAttrs.has(a.localName)&&unsignedStyle(a.value)||boolAttrs.has(a.localName)&&styleBool(a.value)))||xf.textContent.trim())fail('Ambiguous embedded XF number style');checkChildren(xf,['alignment','protection'],S);if(Array.from(xf.children).some(n=>n.children.length||n.textContent.trim()))fail('Unsupported nested numeric style')}
   const verifyGeneral=index=>{if(!unsignedStyle(index)||Number(index)>=xfs.length)fail('Missing or invalid embedded numeric cell style');const xf=xfs[Number(index)],parent=attr(xf,'xfId');if(parent!==null&&!unsignedStyle(parent)||Number(parent??'0')>=bases.length)fail('Missing inherited embedded numeric style');const base=bases[Number(parent??'0')];if(attr(xf,'numFmtId')!=='0'||attr(base,'numFmtId')!=='0'||attr(base,'xfId')!==null||!styleFalse(attr(xf,'quotePrefix'))||!styleFalse(attr(xf,'pivotButton'))||!styleFalse(attr(base,'quotePrefix'))||!styleFalse(attr(base,'pivotButton')))fail('Only verified General embedded numeric cells are supported; percent, date and custom styles are refused')};
   verifyGeneral('0');
   for(const col of cols){if([...selectedCols].some(c=>c>=Number(attr(col,'min'))&&c<=Number(attr(col,'max')))&&![null,'0'].includes(attr(col,'style')))fail('Unsupported inherited embedded numeric column style')}
   for(const row of rows){if(selectedRows.has(Number(attr(row,'r')))&&(![null,'0'].includes(attr(row,'s'))||!styleFalse(attr(row,'customFormat'))))fail('Unsupported inherited embedded numeric row style')}
   for(const coord of numericRange.cells){const cell=cells.get(coord);if(!cell)fail('Missing embedded numeric style target');verifyGeneral(attr(cell,'s')??'0')}
  }
  for(const coord of numericRange.cells){const cell=cells.get(coord);if(!cell||![null,'n'].includes(attr(cell,'t'))||['cm','vm','ph'].some(k=>attr(cell,k)!==null)||cell.children.length!==1||direct(cell,'v',S).children.length)fail('Unsupported embedded numeric cell style or metadata')}
  return differentialCount;
 }
 async function verifyWorkbook(book,wb,rels,sheetPart,sheet,ranges,numericRange){
  // No arbitrary workbook feature/dependency claims. One ordinary visible sheet
  // with complete physical chart cells and either one explicit attached table
  // or no table. Unknown parts, links, extensions and dependencies refuse.
  const sheetNodes=Array.from(direct(wb,'sheets',S).children),decl=sheetNodes[0];
  if(sheetNodes.length!==1||decl.namespaceURI!==S||decl.localName!=='sheet'||flag(decl,'state',[null,'visible'])!==decl.getAttribute('state')||ranges.some(r=>r.sheet!==decl.getAttribute('name')))fail('Only one exact visible embedded worksheet is supported');
  const allowedBook=new Set(['fileVersion','workbookPr','bookViews','sheets','calcPr','oleSize','extLst']);
  if(Array.from(wb.children).some(n=>n.namespaceURI===S?!allowedBook.has(n.localName):n.namespaceURI!=='http://schemas.microsoft.com/office/spreadsheetml/2014/revision'||n.localName!=='revisionPtr'||n.children.length)||new Set(Array.from(wb.children,n=>n.localName)).size!==wb.children.length||all(wb,'definedName').length||all(wb,'externalReference').length)fail('Unsupported or dependent workbook metadata');
  metadataExtensions(wb,S,{'{140A7094-0E35-4892-8432-C4D2E57EDEB5}':['http://schemas.microsoft.com/office/spreadsheetml/2010/11/main','workbookPr'],'{B58B0392-4F1F-4190-BB64-5DF3571DCE5F}':['http://schemas.microsoft.com/office/spreadsheetml/2018/calcfeatures','calcFeatures','feature'],'{D14903EA-33C4-47F7-8F05-3474C54BE107}':['http://schemas.microsoft.com/office/spreadsheetml/2024/workbookCompatibilityVersion','version']});
  if(kids(wb,'calcPr').some(n=>n.children.length||n.textContent.trim()||![null,'1','true'].includes(attr(n,'fullPrecision'))))fail('Unsupported precision-as-displayed workbook');
  const dirname=sheetPart.slice(0,sheetPart.lastIndexOf('/')),leaf=sheetPart.split('/').at(-1),sheetRel=dirname+'/_rels/'+leaf+'.rels';
  const names=[...book.entries.keys()].filter(n=>!n.endsWith('/')),tables=names.filter(n=>/^xl\/tables\/[^/]+\.xml$/.test(n)),hasTable=tables.length===1,tablePart=tables[0];
  const simple=['[Content_Types].xml','_rels/.rels','docProps/app.xml','docProps/core.xml','xl/workbook.xml','xl/_rels/workbook.xml.rels',sheetPart,'xl/theme/theme1.xml','xl/styles.xml','xl/sharedStrings.xml'];
  if(tables.length>1||names.some(n=>!simple.includes(n)&&!(hasTable&&[sheetRel,tablePart].includes(n)))||hasTable!==names.includes(sheetRel))fail('Unsupported or disconnected embedded table or workbook dependency');
  const knownLinks=[[R+'/worksheet',sheetPart.slice(3)],...(names.includes('xl/styles.xml')?[[R+'/styles','styles.xml']]:[]),...(names.includes('xl/theme/theme1.xml')?[[R+'/theme','theme/theme1.xml']]:[]),...(names.includes('xl/sharedStrings.xml')?[[R+'/sharedStrings','sharedStrings.xml']]:[])];
  const l=await relations(book,'xl/_rels/workbook.xml.rels',knownLinks);if(decl.getAttributeNS(R,'id')!==l.get(R+'/worksheet'))fail('Worksheet relationship changed');
  await relations(book,'_rels/.rels',[[R+'/officeDocument','xl/workbook.xml'],...(names.includes('docProps/app.xml')?[[R+'/extended-properties','docProps/app.xml']]:[]),...(names.includes('docProps/core.xml')?[[OPC+'/metadata/core-properties','docProps/core.xml']]:[])]);
  const ctns='http://schemas.openxmlformats.org/package/2006/content-types',ct=await book.xml('[Content_Types].xml'),base='application/vnd.openxmlformats-officedocument.spreadsheetml.',expected={'xl/workbook.xml':base+'sheet.main+xml',[sheetPart]:base+'worksheet+xml','xl/theme/theme1.xml':'application/vnd.openxmlformats-officedocument.theme+xml','xl/styles.xml':base+'styles+xml','xl/sharedStrings.xml':base+'sharedStrings+xml','docProps/app.xml':'application/vnd.openxmlformats-officedocument.extended-properties+xml','docProps/core.xml':'application/vnd.openxmlformats-package.core-properties+xml',...(hasTable?{[tablePart]:base+'table+xml'}:{})};
  if(ct.namespaceURI!==ctns||ct.localName!=='Types'||ct.textContent.trim())fail('Invalid workbook content type graph');const overrides=new Set(),defaults=new Set();
  for(const n of ct.children){if(n.namespaceURI!==ctns||n.children.length||n.textContent.trim())fail('Invalid workbook content type');if(n.localName==='Default'){const e=attr(n,'Extension'),t=attr(n,'ContentType');if(defaults.has(e)||!(e==='rels'&&t==='application/vnd.openxmlformats-package.relationships+xml'||e==='xml'&&t==='application/xml'))fail('Unsupported workbook default content type');defaults.add(e)}else if(n.localName==='Override'){const part=attr(n,'PartName'),name=part?.slice(1);if(!part?.startsWith('/')||overrides.has(name)||!names.includes(name)||expected[name]!==attr(n,'ContentType'))fail('Unsupported workbook content type');overrides.add(name)}else fail('Invalid workbook content type');}
  if(!defaults.has('rels')||names.some(n=>expected[n]&&!overrides.has(n)))fail('Incomplete workbook content type graph');
  checkChildren(sheet,['dimension','sheetViews','sheetFormatPr','cols','sheetData','pageMargins','tableParts'],S);
  if(all(sheet,'f').length||all(sheet,'extLst').length||all(sheet,'conditionalFormatting').length||all(sheet,'dataValidation').length||all(sheet,'hyperlink').length)fail('Unsupported worksheet formulas or dependencies');
  const needed=new Set(ranges.flatMap(r=>r.cells)),columns=new Set([...needed].map(v=>address(v).col)),rows=new Set([...needed].map(v=>address(v).row));
  const format=kids(sheet,'sheetFormatPr')[0];if(format&&(!visibility(format,'zeroHeight')||['defaultRowHeight','defaultColWidth','baseColWidth'].some(k=>attr(format,k)!==null&&(!(Number(attr(format,k))>0)||!Number.isFinite(Number(attr(format,k)))))))fail('Hidden or invalid default embedded worksheet rows/columns');
  const colGroup=kids(sheet,'cols')[0];if(colGroup){let last=0;for(const n of colGroup.children){const lo=attr(n,'min'),hi=attr(n,'max');if(n.namespaceURI!==S||n.localName!=='col'||n.children.length||!boundedInt(lo,16384)||!boundedInt(hi,16384)||Number(lo)<=last||Number(hi)<Number(lo))fail('Invalid embedded columns');last=Number(hi);if((!visibility(n,'hidden')||attr(n,'width')!==null&&(!(Number(attr(n,'width'))>0)||!Number.isFinite(Number(attr(n,'width')))))&&[...columns].some(c=>c>=+lo&&c<=+hi))fail('Hidden embedded chart column')}}
  const dim=rectangle(attr(direct(sheet,'dimension',S),'ref')),cells=new Map(),seenRows=new Set();
  for(const row of direct(sheet,'sheetData',S).children){const id=attr(row,'r');if(row.namespaceURI!==S||row.localName!=='row'||!boundedInt(id,1048576)||seenRows.has(id))fail('Invalid physical worksheet row identity');seenRows.add(id);if((!visibility(row,'hidden')||attr(row,'ht')!==null&&(!(Number(attr(row,'ht'))>0)||!Number.isFinite(Number(attr(row,'ht')))))&&rows.has(+id))fail('Hidden embedded chart row');
   for(const cell of row.children){const addr=attr(cell,'r');if(cell.namespaceURI!==S||cell.localName!=='c'||cells.has(addr)||address(addr).row!==+id||!within(addr,dim)||cell.children.length!==1||!['v','is'].includes(cell.children[0].localName)||cell.children[0].namespaceURI!==S)fail('Invalid physical worksheet cell identity or dependency');cells.set(addr,cell)}}
  if([...needed].some(addr=>!cells.has(addr)))fail('Missing physical chart cell');const differentialCount=await verifyNumericStyles(book,sheet,cells,numericRange);
  const tableGroup=kids(sheet,'tableParts')[0];if(!hasTable){if(tableGroup)fail('Disconnected or missing embedded table');return}
  const tableLink=direct(tableGroup,'tablePart',S),tableRel=await relations(book,sheetRel,[[R+'/table','../tables/'+tablePart.split('/').at(-1)]]);if(attr(tableGroup,'count')!=='1'||tableGroup.children.length!==1||tableLink.getAttributeNS(R,'id')!==tableRel.get(R+'/table')||Array.from(tableLink.attributes).filter(a=>a.localName==='id').length!==1||tableLink.children.length)fail('Table must be explicitly attached to selected worksheet');
  const tab=await book.xml(tablePart),rect=rectangle(attr(tab,'ref')),width=rect.b.col-rect.a.col+1,height=rect.b.row-rect.a.row+1;
  if(tab.namespaceURI!==S||tab.localName!=='table'||width*height>3000||height<2||!boundedInt(attr(tab,'id'),4294967295)||!safeText(attr(tab,'name'),160)||attr(tab,'displayName')!==attr(tab,'name')||![null,'0','false'].includes(attr(tab,'totalsRowShown'))||![null,'0'].includes(attr(tab,'totalsRowCount'))||![null,'1'].includes(attr(tab,'headerRowCount'))||[...needed].some(addr=>!within(addr,rect)))fail('Invalid attached table range or dependency');
  const tableAttrs=new Set(['id','name','displayName','ref','totalsRowShown','totalsRowCount','headerRowCount','tableBorderDxfId']),safeTableAttrs=(node,allowed,revision)=>Array.from(node.attributes).every(a=>a.namespaceURI==='http://www.w3.org/2000/xmlns/'||a.namespaceURI==='http://schemas.openxmlformats.org/markup-compatibility/2006'&&a.localName==='Ignorable'||a.namespaceURI===revision&&a.localName==='uid'||a.namespaceURI===null&&allowed.has(a.localName));
  if(!safeTableAttrs(tab,tableAttrs,'http://schemas.microsoft.com/office/spreadsheetml/2014/revision'))fail('Unsupported table attributes or dependencies');const borderId=attr(tab,'tableBorderDxfId');if(borderId!==null&&(!unsignedStyle(borderId)||Number(borderId)>=differentialCount))fail('Invalid attached table differential border reference');
  checkChildren(tab,['tableColumns','tableStyleInfo'],S);const tc=direct(tab,'tableColumns',S),ts=Array.from(tc.children),labels=new Set();if(attr(tc,'count')!==String(width)||ts.length!==width||ts.some((n,j)=>n.namespaceURI!==S||n.localName!=='tableColumn'||n.children.length||attr(n,'id')!==String(j+1)||!safeText(attr(n,'name'),160)||!safeTableAttrs(n,new Set(['id','name']),'http://schemas.microsoft.com/office/spreadsheetml/2016/revision3')))fail('Invalid attached table columns');
  const style=kids(tab,'tableStyleInfo')[0],styleFlags=['showFirstColumn','showLastColumn','showRowStripes','showColumnStripes'];if(style&&(style.children.length||style.textContent.trim()||!noExtraAttrs(style,['name',...styleFlags])||attr(style,'name')!==null&&!builtInTableStyle(attr(style,'name'))||styleFlags.some(k=>attr(style,k)!==null&&!styleBool(attr(style,k)))))fail('Unsupported or custom attached table style metadata');
  let strings=[];if(names.includes('xl/sharedStrings.xml')){const sst=await book.xml('xl/sharedStrings.xml');if(sst.namespaceURI!==S||sst.localName!=='sst')fail('Invalid shared strings');strings=Array.from(sst.children,n=>{if(n.namespaceURI!==S||n.localName!=='si'||n.children.length!==1)fail('Unsupported shared strings');return direct(n,'t',S).textContent})}
  for(let col=rect.a.col;col<=rect.b.col;col++){const cell=cells.get(addressName(col,rect.a.row));if(!cell)fail('Missing attached table header');const type=attr(cell,'t'),raw=type==='s'?direct(cell,'v',S).textContent:null;if(raw!==null&&(!/^(0|[1-9]\d*)$/.test(raw)||Number(raw)>=strings.length))fail('Invalid attached table shared-string header index');const v=type==='s'?strings[Number(raw)]:type==='inlineStr'?direct(direct(cell,'is',S),'t',S).textContent:type==='str'?direct(cell,'v',S).textContent:null;const label=attr(ts[col-rect.a.col],'name');if(v!==label||labels.has(label.toLowerCase()))fail('Attached table header differs from worksheet');labels.add(label.toLowerCase());
   for(let row=rect.a.row+1;row<=rect.b.row;row++)if(!cells.has(addressName(col,row)))fail('Incomplete physical attached table range');
  }
 }
 async function physical(zip,t){const i=t.chart.identity,c=t.chart,root=await zip.xml(i.chartPart),plot=direct(direct(root,'chart',C),'plotArea',C),groups=Array.from(plot.children).filter(n=>/Chart$/.test(n.localName));
  if(root.namespaceURI!==C||groups.length!==1||groups[0].namespaceURI!==C||!['barChart','lineChart'].includes(groups[0].localName)||groups[0].localName==='barChart'&&attr(direct(groups[0],'grouping',C),'val')!=='clustered'||groups[0].localName==='lineChart'&&kids(groups[0],'grouping').length&&attr(direct(groups[0],'grouping',C),'val')!=='standard'||['pivotSource','trendline','errBars','dLbl','dPt'].some(k=>all(root,k).length))fail('Only ordinary native clustered column/bar or line charts are supported');
  metadataExtensions(root,C,chartMeta);
  const ext=Array.from(root.getElementsByTagNameNS('*','externalData'));if(ext.length!==1||ext[0].namespaceURI!==C)fail('Ambiguous native workbook reference');const extId=Array.from(ext[0].attributes).filter(a=>a.localName==='id');if(extId.length!==1||extId[0].namespaceURI!==R||!extId[0].value)fail('Ambiguous native workbook relationship');await exclusiveOuter(zip,i,c.frameIdentity.chartRelId,extId[0].value);
  const range=Import.range(c.formula),formulas=Array.from(root.getElementsByTagNameNS('*','f'),n=>n.textContent),selected=new Set(range.cells),fold=v=>v.normalize('NFKC').toLowerCase();
  if(formulas.filter(v=>v===c.formula).length!==1||formulas.some(v=>{const r=Import.range(v);return v!==c.formula&&fold(r.sheet)===fold(range.sheet)&&r.cells.some(x=>selected.has(x))}))fail('Selected full numeric source range is shared or overlapping');
  const book=boundedZip(await zip.part(i.workbookPart,limit),innerLimit),wb=await book.xml('xl/workbook.xml'),rels=await book.xml('xl/_rels/workbook.xml.rels');
  if(wb.namespaceURI!==S||wb.localName!=='workbook'||rels.namespaceURI!==OPC||rels.localName!=='Relationships')fail('Unsupported native workbook identity');
  const links=new Map();for(const n of rels.children){const id=n.getAttribute('Id');if(n.namespaceURI!==OPC||n.localName!=='Relationship'||!id||links.has(id))fail('Ambiguous workbook relationship');links.set(id,n)}
  const names=new Set(),paths=new Set();let sheetPart=null;for(const sheet of direct(wb,'sheets',S).children){const name=sheet.getAttribute('name'),ids=Array.from(sheet.attributes).filter(n=>n.namespaceURI===R&&n.localName==='id'),r=links.get(ids[0]?.value);
   if(sheet.namespaceURI!==S||sheet.localName!=='sheet'||!safeText(name,160)||names.has(fold(name))||ids.length!==1||!r||r.getAttribute('Type')!==R+'/worksheet'||![null,'Internal'].includes(r.getAttribute('TargetMode')))fail('Ambiguous physical workbook worksheet identity');
   const path=Import.safePart('xl/workbook.xml',r.getAttribute('Target'));if(!/^xl\/worksheets\/[^/]+\.xml$/i.test(path)||paths.has(path.toLowerCase())||!book.entries.has(path))fail('Aliased or missing physical worksheet');names.add(fold(name));paths.add(path.toLowerCase());if(name===range.sheet){if(![null,'visible'].includes(sheet.getAttribute('state')))fail('Selected workbook worksheet must be visible');sheetPart=path}}
  if(!sheetPart)fail('Missing selected workbook worksheet');const sheet=await book.xml(sheetPart);if(sheet.namespaceURI!==S||sheet.localName!=='worksheet')fail('Invalid native worksheet');
  await verifyWorkbook(book,wb,rels,sheetPart,sheet,formulas.map(v=>Import.range(v)),range);
  return {root,groupTag:groups[0].localName,range,book,sheetPart,sheet};
 }
 function expectedChart(bytes,x,c){const s=decode(bytes),p=prefix(x.root,'chartSpace'),group=pathSpan(s,[[p,'chart'],[p,'plotArea'],[p,x.groupTag]]),series=spans(group.body,p,'ser').filter(v=>{const m=v.body.match(new RegExp('^\\s*<'+p+'idx\\s+val\\s*=\\s*(?:"([^"]+)"|\'([^\']+)\')\\s*/>'));return m&&(m[1]??m[2])===c.seriesId});
  if(series.length!==1)fail('Cannot independently verify exact native series');const ser=series[0],cache=pathSpan(ser.body,[[p,'val'],[p,'numRef'],[p,'numCache']]),pts=spans(cache.body,p,'pt');
  return replace(s,c.edits.map(e=>{const chosen=pts.filter(v=>lexicalAttr(v.opening,'idx')===String(e.rowIndex));if(chosen.length!==1)fail('Missing exact native cached point');return valuePatch(chosen[0].body,p,e,group.offset+ser.offset+cache.offset+chosen[0].offset)}));
 }
 function expectedSheet(bytes,x,c){const s=decode(bytes),p=prefix(x.sheet,'worksheet'),data=pathSpan(s,[[p,'sheetData']]),cells=spans(data.body,p,'c');return replace(s,c.edits.map(e=>{const chosen=cells.filter(v=>lexicalAttr(v.opening,'r')===x.range.cells[e.rowIndex]);if(chosen.length!==1||new RegExp('<'+p+'f(?:\\s|>|/)').test(chosen[0].body))fail('Missing exact native worksheet numeric cell');return valuePatch(chosen[0].body,p,e,data.offset+chosen[0].offset)}))}
 function expectedBody(bytes,xmlRoot,b){const s=decode(bytes),p=prefix(xmlRoot,'sld'),tx=direct(direct(xmlRoot,'cSld',P),'spTree',P),shape=Array.from(tx.children).filter(n=>n.namespaceURI===P&&n.localName==='sp'&&Array.from(n.getElementsByTagNameNS(P,'cNvPr')).some(n=>n.getAttribute('id')===b.identity.shapeId));
  if(shape.length!==1)fail('Missing exact body shape');const txBody=direct(shape[0],'txBody',P),a=prefix(direct(txBody,'p',A),'p'),tree=pathSpan(s,[[p,'cSld'],[p,'spTree']]),matches=spans(tree.body,p,'sp').filter(v=>{const nv=oneSpan(v.body,p,'nvSpPr'),tags=[...nv.body.matchAll(new RegExp('<'+p+'cNvPr(?:\\s[^<>]*?)?\\s*/?>','g'))];return tags.length===1&&lexicalAttr(tags[0][0],'id')===b.identity.shapeId});
  if(matches.length!==1)fail('Cannot independently verify exact body XML shape');const m=matches[0],v=pathSpan(m.body,[[p,'txBody'],[a,'p'],[a,'r'],[a,'t']]);
  if(/[<]/.test(v.body))fail('Unsupported native text lexical content');const parsed=new DOMParser().parseFromString('<t>'+v.body+'</t>','application/xml');if(parsed.getElementsByTagName('parsererror').length||parsed.documentElement.textContent!==b.target.text)fail('Original body lexical text changed');const start=tree.offset+m.offset+v.offset;
  return replace(s,[{start,end:start+v.body.length,value:esc(b.value)}]);
 }
 async function compare(before,after,changed,max){const names=[...before.entries.keys()].sort();if(!eq(names,[...after.entries.keys()].sort()))fail('Native package part list changed');const set=new Set(changed);if(set.size!==changed.length)fail('Overlapping approved package parts');let untouched=0,modified=0;
  for(const name of names){const [a,b]=await Promise.all([before.part(name,max),after.part(name,max)]),sameBytes=bytesEqual(a,b);if(set.has(name)){if(sameBytes)fail('Approved native part did not change');modified++}else{if(!sameBytes)fail('Unrelated native package part changed');untouched++}}if(modified!==set.size)fail('Approved native parts missing');return untouched}
 async function prepare(file,input,sameSlide=false){const t=inputFor(input,sameSlide),bytes=await capture(file),original=asFile(bytes),sha256=await digest(bytes),zip=boundedZip(bytes,limit),x=await inspect(original,zip,t,sha256,sameSlide),c=t.chart,b=t.body;
  if(!same(x.body.body,b.target)||c.edits.some(e=>x.series.values[e.rowIndex]!==e.expected||x.series.sourceErrors[e.rowIndex]!==null||x.plan.axisBounds.min!==null&&e.value<x.plan.axisBounds.min||x.plan.axisBounds.max!==null&&e.value>x.plan.axisBounds.max))fail('Reviewed original numeric values, body text or axis bounds changed');
  const physicalTarget=await physical(zip,t);if(physicalTarget.range.cells.length!==x.series.values.length)fail('Numeric range length changed');
  const changed=[c.identity.chartPart,c.identity.workbookPart,b.identity.slidePart],chartXML=expectedChart(await zip.part(changed[0],limit),physicalTarget,c),sheetXML=expectedSheet(await physicalTarget.book.part(physicalTarget.sheetPart,innerLimit),physicalTarget,c),bodyXML=expectedBody(await zip.part(changed[2],limit),x.bodySlide,b);
  const candidates=[...c.edits.map(e=>({id:'chart:'+c.identity.slideNumber+':'+c.seriesId+':'+e.rowIndex,kind:'seriesValue',slideNumber:c.identity.slideNumber,seriesName:x.series.name,category:x.series.categories[e.rowIndex],cell:physicalTarget.range.cells[e.rowIndex],before:e.expected,after:e.value,checked:false})),{id:'body:'+b.identity.slideNumber+':'+b.identity.shapeId,kind:'bodyText',slideNumber:b.identity.slideNumber,before:b.target.text,after:b.value,checked:false}];
  const proposal=freeze({kind:'nativeMixedDirectValuesAndBody',originalSHA256:sha256,chart:{identity:c.identity,frameIdentity:c.frameIdentity,geometry:x.frame.geometry,seriesId:c.seriesId,seriesName:c.seriesName,formula:c.formula,worksheet:physicalTarget.range.sheet},body:{identity:x.body.identity,placement:x.body.placement,target:x.body.body},candidates});
  return {t,bytes,original,zip,x,physicalTarget,changed,chartXML,sheetXML,bodyXML,proposal,sameSlide};
 }
 function stage(current,reviewed,ids){if(!exact(current.proposal,reviewed))fail('Original, target or reviewed proposal changed; preview again');const wanted=current.proposal.candidates.map(c=>c.id);if(!dense(ids)||ids.length!==wanted.length||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='string'||!wanted.includes(id))||wanted.some(id=>!ids.includes(id)))fail('Explicitly approve every numeric and body change');return freeze({kind:'nativeMixedDirectValuesAndBodyReview',originalSHA256:current.proposal.originalSHA256,selectedIds:wanted,chart:current.t.chart,body:current.t.body})}
 async function dryRun(current,Zip){if(!Zip||typeof Zip.loadAsync!=='function')fail('Local JSZip is required');const {t,original,zip,changed,chartXML,sheetXML,bodyXML,physicalTarget}=current,c=t.chart,b=t.body;
  // Each verifier runs independently on the unchanged original. No component
  // output is exposed. Only their exact independently expected XML is retained.
  const numeric=await Revision.revise(original,{identity:c.frameIdentity,change:{kind:'seriesValues',seriesId:c.seriesId,seriesName:c.seriesName,formula:c.formula,edits:c.edits}},{JSZip:Zip});
  if(!eq(numeric.changedParts,changed.slice(0,2))||!eq(numeric.changedWorkbookParts,[physicalTarget.sheetPart]))fail('Unexpected numeric preflight part scope');
  const numericZip=boundedZip(new Uint8Array(await numeric.file.arrayBuffer()),limit);await compare(zip,numericZip,changed.slice(0,2),limit);const newBookBytes=await numericZip.part(changed[1],limit),newBook=boundedZip(newBookBytes,innerLimit),inner=await compare(physicalTarget.book,newBook,[physicalTarget.sheetPart],innerLimit);
  if(!bytesEqual(chartXML,await numericZip.part(changed[0],limit))||!bytesEqual(sheetXML,await newBook.part(physicalTarget.sheetPart,innerLimit)))fail('Independent lexical chart or worksheet proof failed');
  const narrativeDraft={identity:b.identity,change:{kind:'body',target:b.target,value:b.value}};const narrative=await (current.sameSlide?Revision.chartBody.revise(original,narrativeDraft,{identity:c.frameIdentity,geometry:c.geometry},{JSZip:Zip}):Revision.reviseSlideBody(original,narrativeDraft,{JSZip:Zip}));
  if(!eq(narrative.changedParts,[changed[2]])||narrative.changedWorkbookParts.length)fail('Unexpected body preflight part scope');
  const narrativeZip=boundedZip(new Uint8Array(await narrative.file.arrayBuffer()),limit);await compare(zip,narrativeZip,[changed[2]],limit);if(!bytesEqual(bodyXML,await narrativeZip.part(changed[2],limit)))fail('Independent lexical body proof failed');
  return {newBookBytes,inner};
 }
 async function previewMode(file,input,{JSZip=root.JSZip}={},sameSlide=false){const x=await prepare(file,input,sameSlide);await dryRun(x,JSZip);return x.proposal}
 async function stageMode(file,input,reviewed,ids,sameSlide=false){const r=structuredClone(reviewed),selected=structuredClone(ids),x=await prepare(file,input,sameSlide);return stage(x,r,selected)}
 async function reviseMode(file,input,reviewed,staged,{approveAll=false,JSZip=root.JSZip}={},sameSlide=false){
  if(approveAll!==true)fail('Explicitly approve the complete mixed revision');const r=structuredClone(reviewed),s=structuredClone(staged),x=await prepare(file,input,sameSlide),fresh=stage(x,r,s?.selectedIds);if(!exact(fresh,s))fail('Final mixed review changed; preview again');
  const {newBookBytes,inner}=await dryRun(x,JSZip),w=await JSZip.loadAsync(x.bytes);for(const [name,bytes] of [[x.changed[0],x.chartXML],[x.changed[1],newBookBytes],[x.changed[2],x.bodyXML]]){if(!w.file(name))fail('Approved native part disappeared');w.file(name,bytes,{createFolders:false})}
  const combined=await w.generateAsync({type:'uint8array',compression:'DEFLATE'}),afterZip=boundedZip(combined,limit),untouched=await compare(x.zip,afterZip,x.changed,limit),afterBook=boundedZip(await afterZip.part(x.changed[1],limit),innerLimit);
  if(await compare(x.physicalTarget.book,afterBook,[x.physicalTarget.sheetPart],innerLimit)!==inner||!bytesEqual(x.chartXML,await afterZip.part(x.changed[0],limit))||!bytesEqual(newBookBytes,await afterZip.part(x.changed[1],limit))||!bytesEqual(x.sheetXML,await afterBook.part(x.physicalTarget.sheetPart,innerLimit))||!bytesEqual(x.bodyXML,await afterZip.part(x.changed[2],limit)))fail('Final mixed independent lexical proof failed');
  const finalSHA=await digest(combined),t=structuredClone(x.t);t.chart.identity.sha256=t.chart.frameIdentity.sha256=t.body.identity.sha256=finalSHA;
  const actual=await inspect(asFile(combined),afterZip,t,finalSHA,sameSlide);await physical(afterZip,t);const expected=structuredClone(x.x.plan);for(const edit of t.chart.edits)expected.series.find(q=>q.id===t.chart.seriesId).values[edit.rowIndex]=edit.value;
  if(!eq(actual.frame,x.x.frame)||!eq(comparable(actual.plan),comparable(expected))||!same(actual.body.body,{...x.x.body.body,text:t.body.value})||!same(actual.body.placement,x.x.body.placement))fail('Final native values, body text, identity or geometry changed');
  if(await digest(await capture(file))!==x.proposal.originalSHA256)fail('Original presentation changed during final mixed revision');
  return {file:new Blob([combined],{type}),sha256:finalSHA,changedParts:x.changed.slice(),changedWorkbookParts:[x.physicalTarget.sheetPart],verifiedUnchangedParts:untouched,verifiedUnchangedWorkbookParts:inner};
 }

 // Read-only picker evidence. The same strict source and visibility checks
 // remain mandatory again during every actual preview, stage and revision.
 async function pickerSource(file){const bytes=await capture(file),sha256=await digest(bytes),zip=boundedZip(bytes,limit),original=asFile(bytes),inspection=await Import.inspect(original,{visibleOnly:true});return {file:original,zip,sha256,inspection}}
 async function pickerChart(source,slideNumber,allowSame=false){
  const catalog=await Revision.listChartFrames(source.file,slideNumber),frame=catalog.frames[0];
  if(catalog.hidden||catalog.sha256!==source.sha256||catalog.frames.length!==1||!frame?.supported||frame.chartType||!keys(frame.identity,[...idKeys,'chartRelId'])||!geometry(frame.geometry)||!frame.placement)fail('Choose one verified visible ordinary native chart frame');
  const i=frame.identity,slide=await source.zip.xml(i.slidePart);if(!visible(slide)||slide.getElementsByTagNameNS('*','chart').length!==1)fail('Choose one visible ordinary native chart frame');const item=source.inspection.slides.find(n=>n.index===slideNumber);let provenSame=false;if(allowSame&&item?.error==='Contains text outside supported slide heading or source footnote'){const body=await Revision.chartBody.list(source.file,slideNumber,{identity:i,geometry:frame.geometry});provenSame=body.bodies.length===1&&body.bodies[0].supported===true;}await strictChartSlide(source.zip,i,slide,item,provenSame);
  return {identity:structuredClone(i),geometry:structuredClone(frame.geometry),placement:structuredClone(frame.placement),label:frame.chartTitle||frame.frameName||'Native chart',frameName:frame.frameName||'Native chart'};
 }
 async function pickerBody(source,identity,frame=null){
  if(!keys(identity,bodyKeys)||identity.sha256!==source.sha256||identity.placeholderType!=='body'||identity.kind!=='slideBody'||identity.paragraphIndex!==0)fail('Choose an explicit native body paragraph');
  const b=await (frame?Revision.chartBody.preview(source.file,identity,{identity:frame.identity,geometry:frame.geometry}):Revision.previewSlideBody(source.file,identity)),slide=await source.zip.xml(identity.slidePart);
  if(!same(b.identity,identity)||!placement(b.placement)||!visibleBody(b.body?.text)||b.body?.supported!==true||!visible(slide)||slide.getElementsByTagNameNS('*','chart').length!==(frame?1:0))fail('Choose an explicit visible body with verified chart scope or on a chart-free slide');
  visibleRun(visibleObject(slide,'sp',identity.shapeId,'nvSpPr'));return {identity:structuredClone(b.identity),placement:structuredClone(b.placement),target:structuredClone(b.body)};
 }
 async function discoverMode(file,slideNumbers,allowSame=false){
  if(!dense(slideNumbers)||!slideNumbers.length||slideNumbers.length>30||new Set(slideNumbers).size!==slideNumbers.length||slideNumbers.some(n=>!Number.isInteger(n)||n<1||n>30))fail('Invalid visible slide catalog');
  const source=await pickerSource(file),charts=[],bodies=[];
  for(const n of slideNumbers){
   let frame=null;try{frame=await pickerChart(source,n,allowSame);await seriesFor(source,frame);charts.push(frame);if(!allowSame)continue}catch{frame=null;/* unsupported chart stays unavailable */}
   try{const catalog=await (frame?Revision.chartBody.list(source.file,n,{identity:frame.identity,geometry:frame.geometry}):Revision.listSlideBodies(source.file,n));if(catalog.hidden||catalog.sha256!==source.sha256)continue;const exact=[];for(const b of catalog.bodies)if(b.supported&&b.identity?.placeholderType==='body')try{exact.push({...await pickerBody(source,b.identity,frame),label:b.shapeName||'Native body'})}catch{/* unsupported body stays unavailable */}if(exact.length)bodies.push({slideNumber:n,targets:exact,...(frame?{chartScope:{identity:frame.identity,geometry:frame.geometry}}:{})})}catch{/* chart-containing, hidden or otherwise unsupported slide */}
  }
  if(await digest(await capture(file))!==source.sha256)fail('Original presentation changed while checking targets');
  return freeze({originalSHA256:source.sha256,charts,bodies});
 }
 async function seriesFor(source,frame){
  const plan=await Revision.previewFrame(source.file,frame.identity),identity=Object.fromEntries(idKeys.map(k=>[k,frame.identity[k]])),series=[];
  if(!same(plan.identity,frame.identity)||plan.valueConstraint||plan.hidden)fail('Choose existing ordinary numeric chart values');
  for(const s of plan.series){
   if(!safeText(s.name,160)||!s.values.length||s.values.length>500||s.values.some((v,k)=>!Revision.validNativeNumber(v)||Object.is(v,-0)||s.sourceErrors[k]!==null)||s.categories.some(v=>!safeText(v,160)))continue;
   try{const checked=await physical(source.zip,{chart:{identity,frameIdentity:frame.identity,formula:s.formula}});if(checked.range.cells.length!==s.values.length)continue;series.push({id:s.id,name:s.name,formula:s.formula,values:s.values.slice(),categories:s.categories.slice(),cells:checked.range.cells.slice()})}catch{/* a series is held when any source/General check fails */}
  }
  if(!series.length)fail('No existing series with verified General numeric cells is available');
  return freeze({identity,frameIdentity:frame.identity,geometry:frame.geometry,axisBounds:structuredClone(plan.axisBounds),series,label:frame.label});
 }
 async function chartSeries(file,frameIdentity,expectedGeometry){const source=await pickerSource(file),frame=await pickerChart(source,frameIdentity?.slideNumber);if(!same(frame.identity,frameIdentity)||!same(frame.geometry,expectedGeometry))fail('Selected native chart identity changed');const checked=await seriesFor(source,frame);if(await digest(await capture(file))!==source.sha256)fail('Original presentation changed while checking chart');return checked}
 async function bodyTarget(file,identity){const source=await pickerSource(file),body=await pickerBody(source,identity);if(await digest(await capture(file))!==source.sha256)fail('Original presentation changed while checking body');return freeze(body)}
 const preview=(f,i,o)=>previewMode(f,i,o),stageSelection=(f,i,p,ids)=>stageMode(f,i,p,ids),revise=(f,i,p,s,o)=>reviseMode(f,i,p,s,o),discoverTargets=(f,n)=>discoverMode(f,n);
 // Source-bound callout adapter: only exact same-slide scope, with separate picker proof.
 const withSameSlide=Object.freeze({preview:(f,i,o)=>previewMode(f,i,o,true),stageSelection:(f,i,p,ids)=>stageMode(f,i,p,ids,true),revise:(f,i,p,s,o)=>reviseMode(f,i,p,s,o,true),discoverTargets:(f,n)=>discoverMode(f,n,true),chartSeries:async(f,id,g)=>{const source=await pickerSource(f),frame=await pickerChart(source,id?.slideNumber,true);if(!same(frame.identity,id)||!same(frame.geometry,g))fail('Exact chart identity changed');const checked=await seriesFor(source,frame);if(await digest(await capture(f))!==source.sha256)fail('Original presentation changed');return checked},bodyTarget:async(f,id,chartIdentity,geometry)=>{const source=await pickerSource(f),frame=await pickerChart(source,chartIdentity?.slideNumber,true);if(id?.slideNumber!==frame.identity.slideNumber||!same(frame.identity,chartIdentity)||!same(frame.geometry,geometry))fail('Exact chart scope changed');const b=await pickerBody(source,id,frame);if(await digest(await capture(f))!==source.sha256)fail('Original presentation changed');return freeze(b)}});
 const api=Object.freeze({preview,stageSelection,revise,discoverTargets,chartSeries,bodyTarget,withSameSlide});if(common)module.exports=api;else root.PptxNativeMixed=api;
})(globalThis);
