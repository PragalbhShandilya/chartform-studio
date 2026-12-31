// Restricted local values-only XLSX adapter for the existing native CSV
// proposal/review engine. Reads only the explicitly selected worksheet cells.
// Nothing is executed, uploaded, persisted, or written to either original.
(function(root){
 'use strict';
 const common=typeof module!=='undefined'&&module.exports;
 const Import=common?require('./pptx-import.js'):root.PptxImport;
 const Revision=common?require('./pptx-revise.js'):root.PptxRevision;
 const Source=common?require('./pptx-native-source.js'):root.PptxNativeSource;
 const MiB=1024*1024,maxBytes=2*MiB,maxExpanded=8*MiB,maxRows=501,maxColumns=32;
 const S='http://schemas.openxmlformats.org/spreadsheetml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',P='http://schemas.openxmlformats.org/package/2006/relationships',T='http://schemas.openxmlformats.org/package/2006/content-types';
 const fail=m=>{throw Error(m)},eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const kids=(node,name)=>Array.from(node?.children||[]).filter(n=>!name||n.localName===name);
 const direct=(node,name,ns=S,optional=false)=>{const found=kids(node,name);if(optional&&!found.length)return null;if(found.length!==1||found[0].namespaceURI!==ns)fail('Missing or ambiguous '+name);return found[0]};
 const XMLNS='http://www.w3.org/2000/xmlns/',XML='http://www.w3.org/XML/1998/namespace',X14AC='http://schemas.microsoft.com/office/spreadsheetml/2009/9/ac';
 // Every interpreted attribute is an exact unqualified name. A case alias,
 // qualified shadow or duplicate cannot silently become an absent/default flag.
 function attr(node,key){if(!node)return undefined;const matches=Array.from(node.attributes||[]).filter(a=>a.namespaceURI!==XMLNS&&a.localName.toLowerCase()===key.toLowerCase());if(matches.length>1||matches.some(a=>a.namespaceURI!=null||a.localName!==key))fail('Malformed or ambiguous workbook attribute '+key);return matches.length?matches[0].value:null}
 const unsigned=v=>typeof v==='string'&&/^(0|[1-9]\d*)$/.test(v)&&Number.isSafeInteger(Number(v));
 const absentOrFalse=v=>v==null||['0','false'].includes(v),positive=v=>typeof v==='string'&&/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(v)&&Number.isFinite(Number(v))&&Number(v)>0;
 const attrsOnly=(node,ordinary,extra=()=>false)=>Array.from(node.attributes||[]).every(a=>a.namespaceURI===XMLNS||a.namespaceURI==null&&ordinary.includes(a.localName)||extra(a));
 const textSpace=a=>a.namespaceURI===XML&&a.localName==='space'&&['default','preserve'].includes(a.value);
 const descent=a=>a.namespaceURI===X14AC&&a.localName==='dyDescent'&&(a.value==='0'||positive(a.value));
 const childText=node=>node?.childNodes?Array.from(node.childNodes).filter(n=>n.nodeType===3||n.nodeType===4).map(n=>n.nodeValue||'').join(''):String(node?._text||'')+kids(node).map(n=>n._tail||'').join('');
 function leaf(node,allowed=[],extra){return !kids(node).length&&attrsOnly(node,allowed,extra)}
 const hidden=node=>attr(node,'hidden')!==null&&!['0','false'].includes(attr(node,'hidden'));
 const plainLabel=v=>typeof v==='string'&&v.length>0&&v.length<=160&&v===v.trim()&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v);
 const near=v=>v.normalize('NFKC').toLowerCase();
 const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
 async function hash(bytes){if(!root.crypto?.subtle)fail('Secure SHA-256 is unavailable');return Array.from(new Uint8Array(await root.crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('')}
 function rootCheck(node,name,ns){if(node?.localName!==name||node.namespaceURI!==ns)fail('Unexpected '+name+' namespace or structure')}
 function checkedChildren(node,allowed,ns=S){const seen=new Set();for(const c of kids(node)){if(c.namespaceURI!==ns||!allowed.includes(c.localName)||seen.has(c.localName))fail('Unsupported or duplicate '+c.localName+' in '+node.localName);seen.add(c.localName)}}
 const MC='http://schemas.openxmlformats.org/markup-compatibility/2006',X15AC='http://schemas.microsoft.com/office/spreadsheetml/2010/11/ac',XR='http://schemas.microsoft.com/office/spreadsheetml/2014/revision',XR6='http://schemas.microsoft.com/office/spreadsheetml/2016/revision6',XR10='http://schemas.microsoft.com/office/spreadsheetml/2016/revision10',X15='http://schemas.microsoft.com/office/spreadsheetml/2010/11/main',X14='http://schemas.microsoft.com/office/spreadsheetml/2009/9/main',CF='http://schemas.microsoft.com/office/spreadsheetml/2018/calcfeatures',WC='http://schemas.microsoft.com/office/spreadsheetml/2024/workbookCompatibilityVersion';
 const bool=v=>['0','1','false','true'].includes(v),guid=v=>/^[{][a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}[}]$/i.test(v||'');
 function metadataAttrs(node,expected){
  const attrs=Array.from(node.attributes||[]).filter(a=>a.namespaceURI!=='http://www.w3.org/2000/xmlns/');
  if(attrs.length!==expected.length||expected.some(([ns,name,check])=>{const matches=attrs.filter(a=>(a.namespaceURI||null)===ns&&a.localName===name);return matches.length!==1||!check(matches[0].value)}))fail('Unsupported Excel metadata attributes in '+node.localName);
 }
 function metadataLeaf(node,name,ns,expected){rootCheck(node,name,ns);metadataAttrs(node,expected);if(kids(node).length||node.textContent.trim())fail('Unsupported nested Excel metadata in '+name)}
 function onlyMetadataChild(node,name,ns){if(node.textContent.trim()||kids(node).length!==1)fail('Unsupported Excel metadata children in '+node.localName);return direct(node,name,ns)}
 function excelMetadata(node,kind){
  const seen=new Set(),ordinary=kind==='workbook'?['fileVersion','workbookPr','bookViews','sheets','calcPr','fileSharing','workbookProtection']:['numFmts','fonts','fills','borders','cellStyleXfs','cellXfs','cellStyles','dxfs','tableStyles','colors'];
  for(const child of kids(node)){
   const n=child.localName;if(seen.has(n))fail('Duplicate '+n+' in '+kind);seen.add(n);
   if(ordinary.includes(n)&&child.namespaceURI===S)continue;
   // Excel desktop emits the last local save path. It is never resolved or returned.
   if(kind==='workbook'&&n==='AlternateContent'&&child.namespaceURI===MC){
    metadataAttrs(child,[]);const choice=onlyMetadataChild(child,'Choice',MC);metadataAttrs(choice,[[null,'Requires',v=>v==='x15']]);if(choice.lookupNamespaceURI?.('x15')!==X15)fail('Unsupported Excel metadata choice namespace');metadataLeaf(onlyMetadataChild(choice,'absPath',X15AC),'absPath',X15AC,[[null,'url',v=>typeof v==='string'&&v.length<=4096&&/^\/(?![\/\\])/.test(v)&&!/[\p{Cc}\p{Cf}]/u.test(v)]]);continue;
   }
   if(kind==='workbook'&&n==='revisionPtr'&&child.namespaceURI===XR){
    metadataLeaf(child,'revisionPtr',XR,[[null,'revIDLastSave',unsigned],[null,'documentId',v=>/^8_/.test(v)&&guid(v.slice(2))],[XR6,'coauthVersionLast',unsigned],[XR6,'coauthVersionMax',unsigned],[XR10,'uidLastSave',guid]]);continue;
   }
   if(n!=='extLst'||child.namespaceURI!==S)fail('Unsupported or duplicate '+n+' in '+kind);
   metadataAttrs(child,[]);if(child.textContent.trim())fail('Unexpected Excel metadata text');const uris=new Set();
   for(const ext of kids(child)){
    rootCheck(ext,'ext',S);const uri=attr(ext,'uri');metadataAttrs(ext,[[null,'uri',guid]]);if(uris.has(uri.toUpperCase()))fail('Duplicate Excel metadata extension');uris.add(uri.toUpperCase());
    if(kind==='workbook'&&uri==='{140A7094-0E35-4892-8432-C4D2E57EDEB5}')metadataLeaf(onlyMetadataChild(ext,'workbookPr',X15),'workbookPr',X15,[[null,'chartTrackingRefBase',bool]]);
    else if(kind==='workbook'&&uri==='{B58B0392-4F1F-4190-BB64-5DF3571DCE5F}'){
     const f=onlyMetadataChild(ext,'calcFeatures',CF);metadataAttrs(f,[]);if(f.textContent.trim())fail('Unexpected Excel metadata text');const names=new Set(),allowed=['RD','Single','FV','CNMTM','LET_WF','LAMBDA_WF','ARRAYTEXT_WF'].map(v=>'microsoft.com:'+v);
     for(const entry of kids(f)){metadataLeaf(entry,'feature',CF,[[null,'name',v=>allowed.includes(v)&&!names.has(v)]]);names.add(attr(entry,'name'))}
    }else if(kind==='workbook'&&uri==='{D14903EA-33C4-47F7-8F05-3474C54BE107}')metadataLeaf(onlyMetadataChild(ext,'version',WC),'version',WC,[[null,'setVersion',v=>v==='2']]);
    else if(kind==='styleSheet'&&uri==='{EB79DEF2-80B8-43e5-95BD-54CBDDF9020C}')metadataLeaf(onlyMetadataChild(ext,'slicerStyles',X14),'slicerStyles',X14,[[null,'defaultSlicerStyle',v=>v==='SlicerStyleLight1']]);
    else if(kind==='styleSheet'&&uri==='{9260A510-F301-46a8-8635-F512D64BE5F5}')metadataLeaf(onlyMetadataChild(ext,'timelineStyles',X15),'timelineStyles',X15,[[null,'defaultTimelineStyle',v=>v==='TimeSlicerStyleLight1']]);
    else fail('Unsupported Excel metadata extension');
   }
  }
 }
 const workbookPart='xl/workbook.xml';
 const typeBase='application/vnd.openxmlformats-officedocument.spreadsheetml.';
 const expectedTypes={
  [workbookPart]:typeBase+'sheet.main+xml',
  'xl/styles.xml':typeBase+'styles+xml','xl/sharedStrings.xml':typeBase+'sharedStrings+xml',
  'docProps/core.xml':'application/vnd.openxmlformats-package.core-properties+xml','docProps/app.xml':'application/vnd.openxmlformats-officedocument.extended-properties+xml'
 };
 function typeFor(part){return (Object.hasOwn(expectedTypes,part)?expectedTypes[part]:null)||(/^xl\/worksheets\/sheet[1-9]\d*\.xml$/.test(part)?typeBase+'worksheet+xml':/^xl\/theme\/theme[1-9]\d*\.xml$/.test(part)?'application/vnd.openxmlformats-officedocument.theme+xml':null)}
 function allowedPart(name){return name==='[Content_Types].xml'||name==='_rels/.rels'||name==='xl/_rels/workbook.xml.rels'||!!typeFor(name)||['_rels/','xl/','xl/_rels/','xl/worksheets/','xl/theme/','docProps/'].includes(name)}
 async function contentTypes(zip,names){
  const node=await zip.xml('[Content_Types].xml');rootCheck(node,'Types',T);
  const overrides=new Map(),defaults=new Map();
  for(const item of kids(node)){
   if(item.namespaceURI!==T)fail('Invalid workbook content-type namespace');
   const content=attr(item,'ContentType');
   if(item.localName==='Default'){
    const ext=attr(item,'Extension');if(!['rels','xml'].includes(ext)||defaults.has(ext)||content!==(ext==='rels'?'application/vnd.openxmlformats-package.relationships+xml':'application/xml'))fail('Unsupported or duplicate workbook default content type');defaults.set(ext,content);
   }else if(item.localName==='Override'){
    const path=attr(item,'PartName');if(typeof path!=='string'||!path.startsWith('/')||!names.has(path.slice(1))||overrides.has(path.toLowerCase())||typeFor(path.slice(1))!==content)fail('Unsupported or duplicate workbook part content type');overrides.set(path.toLowerCase(),content);
   }else fail('Unsupported workbook content type element');
  }
  for(const name of names)if(typeFor(name)&&!overrides.has('/'+name.toLowerCase()))fail('Missing exact workbook part content type: '+name);
  if(!defaults.has('rels'))fail('Workbook relationship content type is missing');
 }
 async function relations(zip,path,base,allowed){
  const doc=await zip.xml(path);rootCheck(doc,'Relationships',P);
  const found=new Map(),targets=new Set();
  for(const item of kids(doc)){
   if(item.namespaceURI!==P||item.localName!=='Relationship'||kids(item).length)fail('Malformed workbook relationship');
   const id=attr(item,'Id'),type=attr(item,'Type'),target=attr(item,'Target'),mode=attr(item,'TargetMode');
   if(!id||!/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(id)||found.has(id)||mode!==null&&mode!=='Internal'||typeof target!=='string'||!target||target.split('/').some(part=>part==='.'||part==='..')||target.includes('//')||!Object.hasOwn(allowed,type))fail('External, malformed, duplicate or unsupported workbook relationship');
   const part=Import.safePart(base,target);
   if(!allowed[type].test(part)||!zip.entries.has(part)||targets.has(part))fail('Missing, shared, unsafe or duplicate workbook relationship target');
   found.set(id,{type,part});targets.add(part);
  }
  return found;
 }
 const office=R+'/officeDocument',sheetType=R+'/worksheet',styleType=R+'/styles',stringType=R+'/sharedStrings',themeType=R+'/theme';
 const rootTypes={[office]:/^xl\/workbook\.xml$/,'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties':/^docProps\/core\.xml$/,[R+'/extended-properties']:/^docProps\/app\.xml$/};
 const bookTypes={[sheetType]:/^xl\/worksheets\/sheet[1-9]\d*\.xml$/,[styleType]:/^xl\/styles\.xml$/,[stringType]:/^xl\/sharedStrings\.xml$/,[themeType]:/^xl\/theme\/theme[1-9]\d*\.xml$/};
 async function context(file,mode='strict'){
  if(!Import||!Revision||!Source)fail('Local native source verifiers unavailable');
  if(!file||typeof file.name!=='string'||!/\.xlsx$/i.test(file.name)||!Number.isSafeInteger(file.size)||file.size<22||file.size>maxBytes||typeof file.arrayBuffer!=='function')fail('Choose a standard values-only XLSX up to 2 MiB');
  const raw=await file.arrayBuffer();if(!(raw instanceof ArrayBuffer)||raw.byteLength!==file.size||raw.byteLength>maxBytes)fail('XLSX byte size changed');const bytes=new Uint8Array(raw);
  const zip=Import.archive(bytes,maxExpanded),names=new Set(zip.entries.keys());
  if(names.size>80||new Set([...names].map(n=>n.toLowerCase())).size!==names.size||[...zip.entries.values()].reduce((n,e)=>n+e.size,0)>maxExpanded)fail('Excessive or ambiguous workbook archive');
  const emptyGeneratedDir=name=>mode==='percent-fraction-9-10'&&['xl/tables/','xl/worksheets/_rels/'].includes(name)&&zip.entries.get(name)?.size===0&&![...names].some(p=>p!==name&&p.startsWith(name));
  if([...names].some(name=>!allowedPart(name)&&!emptyGeneratedDir(name)))fail('Unsupported workbook parts (macros, external links, formulas/calc chain, comments, tables, drawings or additional structures are not supported)');
  await contentTypes(zip,names);
  const packageLinks=await relations(zip,'_rels/.rels','package.xml',rootTypes),rootOffice=[...packageLinks.values()].filter(x=>x.type===office);
  if(rootOffice.length!==1||rootOffice[0].part!==workbookPart)fail('Missing or ambiguous standard workbook root');
  const links=await relations(zip,'xl/_rels/workbook.xml.rels',workbookPart,bookTypes),workbook=await zip.xml(workbookPart);rootCheck(workbook,'workbook',S);
  excelMetadata(workbook,'workbook');
  if(kids(workbook,'workbookProtection').length||kids(workbook,'fileSharing').length)fail('Protected or shared workbooks are unsupported');
  const props=direct(workbook,'workbookPr',S,true),date1904=attr(props,'date1904');
  if(date1904!==null&&date1904!==undefined&&!['0','false'].includes(date1904))fail('1904 date-system workbook is unsupported');
  const sheetList=direct(workbook,'sheets'),sheets=[],ids=new Set(),labels=new Set(),used=new Set();
  if(!kids(sheetList).length||kids(sheetList).length>10||workbook.getElementsByTagNameNS('*','sheet').length!==kids(sheetList).length||!attrsOnly(sheetList,[])||childText(sheetList).trim())fail('Choose a workbook with 1–10 ordinary worksheets');
  for(const sheet of kids(sheetList)){
   rootCheck(sheet,'sheet',S);if(!leaf(sheet,['name','sheetId','state'],a=>a.namespaceURI===R&&a.localName==='id')||sheet.textContent.trim())fail('Malformed or ambiguous workbook sheet declaration');
   const name=attr(sheet,'name'),id=attr(sheet,'sheetId'),relationIds=Array.from(sheet.attributes||[]).filter(a=>a.localName==='id'&&a.namespaceURI===R),rid=relationIds[0]?.value,state=attr(sheet,'state')===null?'visible':attr(sheet,'state'),relation=links.get(rid);
   if(!plainLabel(name)||!unsigned(id)||id==='0'||ids.has(id)||labels.has(near(name))||relationIds.length!==1||used.has(rid)||relation?.type!==sheetType||!['visible','hidden','veryHidden'].includes(state))fail('Malformed or ambiguous workbook sheet identity');
   ids.add(id);labels.add(near(name));used.add(rid);sheets.push({sheetId:id,name,relationshipId:rid,part:relation.part,selectable:state==='visible',...(state==='visible'?{}:{reason:'Hidden worksheet cannot be selected'})});
  }
  const linkedParts=new Set([...packageLinks.values(),...links.values()].map(r=>r.part));
  for(const name of names)if(typeFor(name)&&!linkedParts.has(name))fail('Unreferenced or ambiguous workbook part');
  if([...links].some(([id,r])=>r.type===sheetType&&!used.has(id)))fail('Unlisted worksheet relationship');
  for(const kind of [styleType,stringType,themeType])if([...links.values()].filter(r=>r.type===kind).length>1)fail('Ambiguous workbook metadata relationships');
  // Precision-as-displayed can have already rounded stored numeric data,
  // even if the selected cell currently uses General. Fail closed for all
  // selected numeric cells if the workbook setting is false or ambiguous.
  const calc=direct(workbook,'calcPr',S,true);let fullPrecision,precisionAttributeValid=true;try{fullPrecision=attr(calc,'fullPrecision')}catch{precisionAttributeValid=false}
  const numericPrecision=precisionAttributeValid&&(!calc||!calc.textContent.trim()&&!kids(calc).length&&Array.from(calc.attributes||[]).every(a=>!a.namespaceURI||a.namespaceURI===XMLNS))&&(fullPrecision==null||['1','true'].includes(fullPrecision));
  return {zip,links,sheets,numericPrecision,sourceSHA256:await hash(bytes)};
 }
 async function inspect(file){const x=await context(file);return freeze({sourceSHA256:x.sourceSHA256,sheets:x.sheets.map(s=>({...s,sourceSHA256:x.sourceSHA256}))})}
 async function inspectPercentFraction(file){const x=await context(file,'percent-fraction-9-10');return freeze({sourceSHA256:x.sourceSHA256,sheets:x.sheets.map(s=>({...s,sourceSHA256:x.sourceSHA256}))})}
 function assertSelection(x,selection){
  const sheet=x.sheets.find(s=>s.sheetId===selection?.sheetId);
  if(!sheet||!sheet.selectable||!eq({...sheet,sourceSHA256:x.sourceSHA256},selection))fail('Choose a verified visible worksheet; source or selection changed');
  return sheet;
 }
 function relationPart(x,kind){return [...x.links.values()].find(r=>r.type===kind)?.part}
 async function styles(x,mode='strict'){
  const part=relationPart(x,styleType);if(!part)return null;
  const node=await x.zip.xml(part);rootCheck(node,'styleSheet',S);
  // Existing Excel default fonts/fills/borders/alignment are not interpreted.
  // Number formats are deliberately restricted to General plus explicit
  // built-in plain number display formats 1–4. No custom declarations.
  // ISO/IEC 29500 §18.8.30 (numFmt), and Microsoft MS-OI29500 §18.8.45 (xf):
  // a differing cell format must explicitly apply its number format.
  excelMetadata(node,'styleSheet');
  const formats=direct(node,'numFmts',S,true);
  if(formats&&(kids(formats).length||attr(formats,'count')!==null&&attr(formats,'count')!=='0')){
   const list=kids(formats),f=list[0],generatedGeneral=mode==='percent-fraction-9-10'&&attrsOnly(formats,['count'])&&attr(formats,'count')==='1'&&!childText(formats).trim()&&list.length===1&&f.namespaceURI===S&&f.localName==='numFmt'&&leaf(f,['numFmtId','formatCode'])&&!f.textContent.trim()&&attr(f,'numFmtId')==='0'&&attr(f,'formatCode')==='General';
   if(!generatedGeneral)fail('Custom number formats are unsupported');
  }
  const baseNode=direct(node,'cellStyleXfs'),xfNode=direct(node,'cellXfs'),bases=kids(baseNode),xfs=kids(xfNode);
  if([baseNode,xfNode].some(n=>!attrsOnly(n,['count'])||childText(n).trim()||attr(n,'count')!==null&&attr(n,'count')!==String(kids(n).length)))fail('Malformed workbook style counts');
  if(!bases.length||bases.length>128||!xfs.length||xfs.length>128||node.getElementsByTagNameNS('*','xf').length!==bases.length+xfs.length||node.getElementsByTagNameNS('*','cellXfs').length!==1||node.getElementsByTagNameNS('*','cellStyleXfs').length!==1)fail('Excessive, missing or ambiguous workbook styles');
  for(const xf of [...bases,...xfs]){rootCheck(xf,'xf',S);checkedChildren(xf,['alignment','protection']);if(!ordinaryFormat(xf)||!unsigned(attr(xf,'numFmtId'))||childText(xf).trim()||kids(xf).some(n=>n.textContent.trim()))fail('Ambiguous workbook number style')}
  return {bases,xfs};
 }
 const plainFormatAttrs=new Set(['numFmtId','fontId','fillId','borderId','xfId','applyNumberFormat','applyFont','applyFill','applyBorder','applyAlignment','applyProtection','pivotButton','quotePrefix']);
 const ordinaryFormat=record=>Array.from(record.attributes||[]).every(a=>a.namespaceURI==='http://www.w3.org/2000/xmlns/'||!a.namespaceURI&&plainFormatAttrs.has(a.localName)&&(/^(?:numFmtId|fontId|fillId|borderId|xfId)$/.test(a.localName)?unsigned(a.value):bool(a.value)))&&kids(record).every(c=>!kids(c).length);
 const notTrue=value=>value===null||['0','false'].includes(value);
 function verifiedStyle(cell,kind,style,mode='strict'){
  const raw=attr(cell,'s');if(!style){if(raw!==null)fail('Cell style cannot be verified');return}
  if(raw!==null&&!unsigned(raw))fail('Invalid cell style');
  const xf=style.xfs[raw===null?0:Number(raw)],baseId=attr(xf,'xfId'),apply=attr(xf,'applyNumberFormat');
  const base=style.bases[baseId===null?0:Number(baseId)];
  if(!xf||baseId!==null&&!unsigned(baseId)||!base||attr(base,'numFmtId')!=='0'||attr(base,'xfId')!==null||apply!==null&&!['0','1','false','true'].includes(apply)||!notTrue(attr(xf,'quotePrefix'))||!notTrue(attr(xf,'pivotButton'))||!notTrue(attr(base,'quotePrefix'))||!notTrue(attr(base,'pivotButton')))fail('Ambiguous inherited cell number style');
  const fmt=attr(xf,'numFmtId');
  if(fmt==='0')return '0';
  if(kind==='text'&&fmt==='49'&&['1','true'].includes(apply))return;
  if(kind==='numeric'&&(['1','2','3','4'].includes(fmt)||mode==='percent-fraction-9-10'&&['9','10'].includes(fmt))){
   // ID 1: 0; 2: 0.00; 3: #,##0; 4: #,##0.00. These only display
   // the stored <v> number with rounding/grouping. We do not render,
   // parse the display string, round, rescale, or change raw precision.
   // IDs 9/10 are reachable only through the dedicated fraction reader;
   // they are never interpreted as plain Number display formats or converted.
   // Require a directly applied, nondefault cell XF and an explicitly
   // linked General parent. A missing/false apply or unresolved
   // inheritance stays refused even if another implementation renders it.
   const base=style.bases[Number(baseId)],baseApply=attr(base,'applyNumberFormat');
   if(raw===null||raw==='0'||baseId===null||!base||attr(base,'xfId')!==null||!['1','true'].includes(apply)||baseApply!==null&&!['1','true'].includes(baseApply)||!ordinaryFormat(xf)||!ordinaryFormat(base)||!notTrue(attr(xf,'quotePrefix'))||!notTrue(attr(xf,'pivotButton'))||!notTrue(attr(base,'quotePrefix'))||!notTrue(attr(base,'pivotButton')))fail(mode==='percent-fraction-9-10'?'Ambiguous applied percentage fraction number format':'Ambiguous applied plain number format');
   return fmt;
  }
  fail('Only unambiguous General numeric cells, explicitly applied built-in plain number formats 1–4, and plain text cells are supported; dates, times, percent and custom styles are refused');
 }
 function plainString(node){
  const t=direct(node,'t');if(kids(node).length!==1||!attrsOnly(node,[])||childText(node).trim()||!leaf(t,[],textSpace))fail('Rich, phonetic or complex workbook strings are unsupported');
  const value=t.textContent;
  if(typeof value!=='string'||!value.length||value.length>4096||/[\p{Default_Ignorable_Code_Point}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}]/u.test(value)||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u.test(value)||/^\s*[=+@-]/.test(value))fail('Blank, oversized or formula-like workbook text is unsupported');
  return value;
 }
 const binary64Mode='formatted-fraction-binary64';
 // Explicit compatibility only: decimal spelling can differ while the Excel
 // stored IEEE-754 binary64 value is identical. No display rounding is used.
 function equivalentFormattedFraction(raw,formatId){
  if(!['2','4'].includes(formatId)||typeof raw!=='string'||raw.length>400||!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw))fail('Unsupported formatted binary64 evidence');
  const significant=raw.split(/[eE]/)[0].replace(/[^0-9]/g,'').replace(/^0+|0+$/g,'');
  const n=Number(raw);
  if(significant.length<16||significant.length>17||!Number.isFinite(n)||Number.isInteger(n)||Math.abs(n)<2.2250738585072014e-308||Math.abs(n)>1e100)fail('Unsupported formatted binary64 evidence');
  // The strict native parser remains authoritative for the canonical form;
  // Object.is compares the exact finite binary64 (including sign of zero).
  const canonical=String(Number(n.toPrecision(15)));
  if(!Object.is(Revision.parseNumericEdit(canonical),n))fail('Formatted number cannot be represented as identical binary64 within 15 significant decimals');
  return canonical;
 }
 function precisionMode(options){
  const mode=options?.precisionMode;
  if(mode===undefined||mode==='strict')return 'strict';
  if(mode===binary64Mode)return mode;
  fail('Unsupported workbook precision mode');
 }
 async function selectedTable(x,selection,mode='strict',metricHeader=null,headerInspection=false){
  const sheet=assertSelection(x,selection),doc=await x.zip.xml(sheet.part),linkedDifference=mode==='linked-subtract-general';rootCheck(doc,'worksheet',S);
  if(!linkedDifference&&doc.getElementsByTagNameNS('*','f').length)fail('Formula cells are unsupported, even when cached');
  if(doc.getElementsByTagNameNS('*','mergeCells').length)fail('Merged worksheet cells are unsupported');
  checkedChildren(doc,['dimension','sheetViews','sheetFormatPr','cols','sheetData','pageMargins','pageSetup','printOptions','headerFooter','sheetPr']);
  const dimensionsDefault=direct(doc,'sheetFormatPr',S,true),sheetProps=direct(doc,'sheetPr',S,true);
  if(!absentOrFalse(attr(dimensionsDefault,'zeroHeight'))||!absentOrFalse(attr(sheetProps,'filterMode'))||dimensionsDefault&&(!leaf(dimensionsDefault,['baseColWidth','defaultColWidth','defaultRowHeight','customHeight','zeroHeight','thickTop','thickBottom','outlineLevelRow','outlineLevelCol'],descent)||dimensionsDefault.textContent.trim()||['baseColWidth','defaultColWidth','defaultRowHeight'].some(k=>attr(dimensionsDefault,k)!==null&&!positive(attr(dimensionsDefault,k)))||['customHeight','thickTop','thickBottom'].some(k=>attr(dimensionsDefault,k)!==null&&!bool(attr(dimensionsDefault,k)))))fail('Hidden, filtered or ambiguously declared worksheet data is unsupported');
  const columns=direct(doc,'cols',S,true);let previousColumn=0;
  if(columns&&(!attrsOnly(columns,[])||childText(columns).trim()))fail('Ambiguous physical worksheet columns');
  for(const col of kids(columns)){rootCheck(col,'col',S);const lo=attr(col,'min'),hi=attr(col,'max'),outline=attr(col,'outlineLevel');
   if(hidden(col)||!absentOrFalse(attr(col,'collapsed'))||attr(col,'width')!==null&&!positive(attr(col,'width'))||attr(col,'style')!==null&&attr(col,'style')!=='0'||!leaf(col,['min','max','width','style','hidden','bestFit','customWidth','phonetic','outlineLevel','collapsed'])||col.textContent.trim()||!unsigned(lo)||!unsigned(hi)||Number(lo)<=previousColumn||Number(hi)<Number(lo)||Number(hi)>16384||outline!==null&&(!unsigned(outline)||Number(outline)>7)||['bestFit','customWidth','phonetic'].some(k=>attr(col,k)!==null&&!bool(attr(col,k))))fail('Hidden, malformed or custom-styled worksheet columns are unsupported');previousColumn=Number(hi)}
  const dataNode=direct(doc,'sheetData'),rows=kids(dataNode);if(!attrsOnly(dataNode,[])||childText(dataNode).trim()||rows.length<2||rows.length>maxRows)fail('Worksheet must contain header plus 1–500 data rows');
  if(doc.getElementsByTagNameNS('*','row').length!==rows.length||doc.getElementsByTagNameNS('*','c').length!==rows.reduce((n,row)=>n+kids(row).length,0)||doc.getElementsByTagNameNS('*','col').length!==kids(columns).length||doc.getElementsByTagNameNS('*','sheetData').length!==1)fail('Ambiguous physical worksheet row, cell or column placement');
  const style=await styles(x,mode),sharedPart=relationPart(x,stringType),shared=sharedPart?await x.zip.xml(sharedPart):null;
  if(shared)rootCheck(shared,'sst',S);
  const strings=kids(shared),unique=attr(shared,'uniqueCount'),count=attr(shared,'count');if(strings.length>16000||strings.some(n=>n.localName!=='si'||n.namespaceURI!==S)||unique!=null&&unique!==String(strings.length)||count!=null&&(!unsigned(count)||Number(count)<strings.length))fail('Unsupported or oversized shared string table');
  const data=[],types=[],equivalent=[],formatEvidence=[],formulaEvidence=[];
  for(const [r,row] of rows.entries()){
   rootCheck(row,'row',S);const rowOutline=attr(row,'outlineLevel');if(attr(row,'r')!==String(r+1)||hidden(row)||!absentOrFalse(attr(row,'collapsed'))||attr(row,'ht')!==null&&!positive(attr(row,'ht'))||attr(row,'s')!==null&&attr(row,'s')!=='0'||!absentOrFalse(attr(row,'customFormat'))||!attrsOnly(row,['r','spans','s','customFormat','ht','hidden','customHeight','outlineLevel','collapsed','thickTop','thickBot','ph'],descent)||childText(row).trim()||rowOutline!==null&&(!unsigned(rowOutline)||Number(rowOutline)>7)||['customHeight','thickTop','thickBot','ph'].some(k=>attr(row,k)!==null&&!bool(attr(row,k))))fail('Missing, hidden, malformed or custom-styled worksheet row');
   const cells=kids(row),values=[],kind=[];
   if(cells.length<2||cells.length>maxColumns||linkedDifference&&cells.length!==7||r>0&&cells.length!==data[0].length)fail('Worksheet must be a contiguous rectangular A1 table of 2–32 columns');
   for(const [c,cell] of cells.entries()){
    rootCheck(cell,'c',S);const column=c<26?String.fromCharCode(65+c):'A'+String.fromCharCode(65+c-26);
    if(attr(cell,'r')!==column+(r+1)||attr(cell,'cm')!==null||attr(cell,'vm')!==null||attr(cell,'ph')!==null||!attrsOnly(cell,['r','s','t'])||childText(cell).trim())fail('Missing, duplicate or unsupported worksheet cell identity');
    const cellType=attr(cell,'t'),t=cellType===null?'n':cellType;let value;
    if(t==='n'){if(!x.numericPrecision)fail('Precision-as-displayed or ambiguous workbook calculation precision is unsupported for numeric data');const fmt=verifiedStyle(cell,'numeric',style,mode);if((mode==='frame-general'||linkedDifference)&&fmt!==undefined&&fmt!=='0')fail(linkedDifference?'General linked formula numeric cells only':'Same-slide frame refresh requires General numeric worksheet cells only');const v=direct(cell,'v');
     if(linkedDifference&&r>0&&c===4){const f=direct(cell,'f'),parts=kids(cell),formula='C'+(r+1)+'-D'+(r+1);if(parts.length!==2||parts[0]!==f||parts[1]!==v||!leaf(f)||!leaf(v)||f.textContent!==formula||!v.textContent.length)fail('Only the explicit same-row linked subtraction formula with saved cache is supported');value=v.textContent;Revision.parseNumericEdit(value);kind.push('formula-cache');formulaEvidence.push({worksheetRow:r+1,address:column+(r+1),formula,rawCache:value});values.push(value);continue}
     if(kids(cell).length!==1||!leaf(v))fail('Ambiguous raw numeric cell');value=v.textContent;
     try{Revision.parseNumericEdit(value)}catch(error){
      if(mode!==binary64Mode||r===0||(!headerInspection&&data[0][c]!==metricHeader)||!['2','4'].includes(fmt))throw error;
      const canonical=equivalentFormattedFraction(value,fmt);
      if(!headerInspection)equivalent.push({sourceRecord:r+1,sourceColumn:metricHeader,cellCoordinate:column+(r+1),rawLexical:value,canonical,numberFormatId:Number(fmt)});
     }
     if(mode==='plain-number-display-1-4'||mode==='percent-fraction-9-10')formatEvidence.push({sourceRecord:r+1,sourceColumn:c+1,cellCoordinate:column+(r+1),rawLexical:value,numberFormatId:Number(fmt??0),styleIndex:attr(cell,'s')===null?null:Number(attr(cell,'s'))});
     kind.push('numeric')}
    else if(t==='inlineStr'){verifiedStyle(cell,'text',style);if(kids(cell).length!==1)fail('Ambiguous inline text cell');value=plainString(direct(cell,'is'));kind.push('text')}
    else if(t==='s'){verifiedStyle(cell,'text',style);const v=direct(cell,'v'),raw=v.textContent;if(kids(cell).length!==1||!leaf(v)||!unsigned(raw)||!strings[Number(raw)])fail('Invalid shared string reference');value=plainString(strings[Number(raw)]);kind.push('text')}
    else fail('Unsupported worksheet cell type (formula, date, error or Boolean)');
    values.push(value);
   }
   data.push(values);types.push(kind);
  }
  if(linkedDifference&&(formulaEvidence.length!==data.length-1||doc.getElementsByTagNameNS('*','f').length!==formulaEvidence.length))fail('Complete exact linked target formula column required');
  const dimensions=direct(doc,'dimension',S,true),last=data[0].length-1,lastColumn=last<26?String.fromCharCode(65+last):'A'+String.fromCharCode(65+last-26);
  if(linkedDifference&&!dimensions)fail('Exact linked formula worksheet dimensions required');
  if(dimensions&&(!leaf(dimensions,['ref'])||dimensions.textContent.trim()||attr(dimensions,'ref')!=='A1:'+lastColumn+data.length))fail('Worksheet dimension does not match the contiguous source table');
  const headers=data[0],keys=new Set();
  for(const [i,h] of headers.entries()){if(types[0][i]!=='text'||!plainLabel(h)||keys.has(near(h)))fail('Worksheet headers must be unique plain text without ambiguous or invisible characters');keys.add(near(h))}
  // Quote every decoded field and verify the exact lexical table round trip.
  // Numeric cells remain their original XML <v> strings, not Number() output.
  const csv=data.map(row=>row.map(value=>'"'+value.replace(/"/g,'""')+'"').join(',')).join('\n');
  if(!eq(Source.parseCSV(csv),data))fail('Worksheet lexical table cannot be represented exactly');
  // Keep the source lexical table intact. Only explicitly opted-in mapped
  // metric cells are represented canonically for the existing strict CSV engine.
  if(!equivalent.length)return {data,types,csv,equivalent,...(linkedDifference?{formulaEvidence}:{}),...(['plain-number-display-1-4','percent-fraction-9-10'].includes(mode)?{formatEvidence}:{}),selection:{...sheet,sourceSHA256:x.sourceSHA256}};
  const canonicalData=data.map(row=>row.slice());
  for(const item of equivalent)canonicalData[item.sourceRecord-1][headers.indexOf(item.sourceColumn)]=item.canonical;
  const canonicalCSV=canonicalData.map(row=>row.map(value=>'"'+value.replace(/"/g,'""')+'"').join(',')).join('\n');
  if(!eq(Source.parseCSV(canonicalCSV),canonicalData))fail('Canonical workbook table cannot be represented exactly');
  return {data,types,csv:canonicalCSV,equivalent,selection:{...sheet,sourceSHA256:x.sourceSHA256}};
 }
 async function readSelected(file,selection){const x=await context(file),table=await selectedTable(x,structuredClone(selection));return freeze({selection:table.selection,headers:table.data[0],rows:table.data.slice(1),types:table.types.slice(1)})}
 // Dedicated same-slide prototype source reader: no formatted-fraction opt-in.
 async function readSelectedGeneral(file,selection){const x=await context(file),table=await selectedTable(x,structuredClone(selection),'frame-general');return freeze({selection:table.selection,headers:table.data[0],rows:table.data.slice(1),types:table.types.slice(1)})}
 // Dedicated neutral profile only. The returned E cells are explicitly
 // formula-cache evidence, NEVER ordinary numeric rows or computed authority.
 async function readSelectedLinkedDifference(file,selection){const x=await context(file);if(x.sheets.length!==1||x.sheets[0].selectable!==true)fail('One visible linked formula worksheet required');const selected=assertSelection(x,selection),parts=['[Content_Types].xml','_rels/.rels','xl/workbook.xml','xl/_rels/workbook.xml.rels',selected.part],dirs=['_rels/','xl/','xl/_rels/','xl/worksheets/'];if(parts.some(p=>!x.zip.entries.has(p))||[...x.zip.entries].some(([p,e])=>!parts.includes(p)&&(!dirs.includes(p)||e.size)))fail('Only neutral linked formula package supported');
  for(const p of parts){const raw=new TextDecoder('utf-8',{fatal:true}).decode(await x.zip.part(p,maxBytes)),body=raw.replace(/^<\?xml version="1\.0"(?: encoding="UTF-8")?(?: standalone="yes")?\?>/i,'');if(/<[!?]/.test(body))fail('Unsupported linked formula XML')}
  const book=await x.zip.xml(workbookPart);checkedChildren(book,['workbookPr','sheets','calcPr']);const calc=direct(book,'calcPr',S,true),props=direct(book,'workbookPr',S,true);if(calc&&(!leaf(calc,['calcId','fullPrecision','calcMode'])||calc.textContent.trim()||![null,'auto'].includes(attr(calc,'calcMode')))||props&&(!leaf(props,['date1904'])||props.textContent.trim()))fail('Unsupported linked formula calculation settings');
  const table=await selectedTable(x,structuredClone(selection),'linked-subtract-general');return freeze({selection:table.selection,headers:table.data[0],rows:table.data.slice(1),types:table.types.slice(1),formulaEvidence:table.formulaEvidence})}

 // Dedicated raw source number-format witness. Same strict actual direct XF
 // verification and raw lexical values as the existing single-series reader;
 // no binary64 relaxation, display conversion, formula or cached value.
 async function readSelectedPlainNumberEvidence(file,selection){const x=await context(file),table=await selectedTable(x,structuredClone(selection),'plain-number-display-1-4');return freeze({selection:table.selection,headers:table.data[0],rows:table.data.slice(1),types:table.types.slice(1),formatEvidence:table.formatEvidence})}
 // Explicit isolated percent profile: no default parser or preview route uses
 // this mode. Require one exact category/metric table and direct verified
 // built-in percentage XF on EVERY selected numeric data cell.
 async function readSelectedPercentFractionEvidence(file,selection,metricHeader){
  if(!plainLabel(metricHeader))fail('Choose exact percentage fraction metric header');
  const x=await context(file,'percent-fraction-9-10'),table=await selectedTable(x,structuredClone(selection),'percent-fraction-9-10'),headers=table.data[0],metric=headers.indexOf(metricHeader);
  if(headers.length!==2||metric!==1||table.types.slice(1).some(r=>r[0]!=='text'||r[1]!=='numeric')||table.formatEvidence.length!==table.data.length-1||table.formatEvidence.some((e,i)=>e.sourceRecord!==i+2||e.sourceColumn!==2||![9,10].includes(e.numberFormatId)||e.rawLexical!==table.data[i+1][1]))fail('Choose one complete text key and directly applied percentage ID9/10 numeric metric; mixed or missing formats refused');
  const keys=new Set();for(const row of table.data.slice(1)){if(!plainLabel(row[0])||keys.has(near(row[0])))fail('Ambiguous or duplicate percentage category key');keys.add(near(row[0]));}
  return freeze({selection:table.selection,headers,rows:table.data.slice(1),types:table.types.slice(1),formatEvidence:table.formatEvidence});
 }
 // Explicit column discovery only; this reveals no numeric values or approval.
 // Any equivalent value outside the subsequently mapped metric is refused at preview.
 async function inspectPrecisionColumns(file,selection,options={}){
  if(precisionMode(options)!==binary64Mode)fail('Explicit formatted-fraction precision mode required');
  const x=await context(file),table=await selectedTable(x,structuredClone(selection),binary64Mode,null,true);
  return freeze({selection:table.selection,headers:table.data[0],rowCount:table.data.length-1});
 }
 async function prepare(plan,file,selection,mapping,mode='strict'){
  const target=structuredClone(plan),bind=structuredClone(mapping),selected=structuredClone(selection),x=await context(file),table=await selectedTable(x,selected,mode,bind?.sourceMetric);
  const headers=table.data[0],key=headers.indexOf(bind?.sourceKey),metric=headers.indexOf(bind?.sourceMetric);
  if(key<0||metric<0||key===metric||table.types.slice(1).some(row=>row[key]!=='text'||row[metric]!=='numeric'))fail('Map an explicit text category column and raw finite numeric metric column');
  const sourceProposal=await Source.preview(target,table.csv,bind),proposal=freeze({format:'xlsx',sourceSHA256:x.sourceSHA256,selection:table.selection,sourceProposal,...(mode===binary64Mode?{precisionMode:mode,binary64Evidence:table.equivalent}: {})});
  return {target,bind,table,proposal};
 }
 async function preview(plan,file,selection,mapping,options={}){return (await prepare(plan,file,selection,mapping,precisionMode(options))).proposal}
 async function stageSelection(plan,file,selection,mapping,proposal,selectedIds,options={}){
  const reviewed=structuredClone(proposal),chosen=Source.validateApprovalIds(selectedIds),ack=options.acknowledgeOthers===true,mode=precisionMode(options);
  const current=await prepare(plan,file,selection,mapping,mode);
  if(current.proposal.binary64Evidence?.length&&options.acknowledgeBinary64Equivalent!==true)fail('Explicitly acknowledge identical stored binary64 values, not identical decimal spellings or displayed numbers');
  if(!eq(reviewed,current.proposal))fail('Workbook, worksheet, mapping or proposal changed; preview and review again');
  const staged=await Source.stageSelection(current.target,current.table.csv,current.bind,current.proposal.sourceProposal,chosen,{acknowledgeOthers:ack});
  return mode===binary64Mode?{...staged,sourcePrecision:freeze({precisionMode:mode,sourceSHA256:current.proposal.sourceSHA256,selection:current.proposal.selection,canonicalCSV_SHA256:current.proposal.sourceProposal.sourceSHA256,binary64Evidence:current.proposal.binary64Evidence})}:staged;
 }
 // Whole-batch review binding uses only freshly verified, JSON-compatible
 // proposal evidence. A digest is a content binding, not an authentication
 // token, and never replaces explicit cell/whole-copy approval checks.
 const canonicalReview=value=>Array.isArray(value)?value.map(canonicalReview):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonicalReview(value[k])])):value;
 async function reviewFingerprint(proposal){const bytes=new TextEncoder().encode(JSON.stringify(canonicalReview(proposal)));return [...new Uint8Array(await root.crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('')}
 function mappingEvidence(table,mapping,numericMode){
  if(!['strict-plain-number','general'].includes(numericMode))fail('Unsupported source mapping evidence mode');
  const key=table.headers.indexOf(mapping.sourceKey),metric=table.headers.indexOf(mapping.sourceMetric);
  if(key<0||metric<0||key===metric||table.types.some(row=>row[key]!=='text'||row[metric]!=='numeric'))fail('Verified worksheet mapping differs from declared columns');
  return freeze({category:{label:mapping.sourceKey,columnIndex:key+1,type:'text'},metric:{label:mapping.sourceMetric,columnIndex:metric+1,type:'numeric',numericMode}});
 }
 const api=Object.freeze({inspect,readSelected,readSelectedGeneral,readSelectedLinkedDifference,readSelectedPlainNumberEvidence,readSelectedPercentFractionEvidence,inspectPercentFraction,inspectPrecisionColumns,preview,stageSelection,reviewFingerprint,mappingEvidence,validateApprovalIds:Source.validateApprovalIds});if(common)module.exports=api;else root.PptxNativeWorkbook=api;
})(globalThis);
