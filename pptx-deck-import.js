// Local, bounded slide-object reconstruction. The legacy importer remains the
// strict route for native chart-only imports; this route keeps slide order and
// reports every unsupported object rather than silently claiming fidelity.
(() => {
 'use strict';
 const P='http://schemas.openxmlformats.org/presentationml/2006/main',A='http://schemas.openxmlformats.org/drawingml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const kids=(n,k,ns)=>Array.from(n?.children||[]).filter(x=>(!k||x.localName===k)&&(!ns||x.namespaceURI===ns));
 const child=(n,k,ns)=>kids(n,k,ns)[0];
 const all=(n,k,ns)=>Array.from(n?.getElementsByTagNameNS(ns||'*',k)||[]);
 const attr=(n,k)=>n?.getAttribute(k);
 const relation=(n,k='id')=>n?.getAttributeNS(R,k);
 const fail=m=>{throw Error(m)};
 const nval=(n,k)=>{const v=attr(n,k);return v!==null&&v!==undefined&&/^-?\d+$/.test(v)?Number(v):NaN};
 const rgb=n=>{const v=attr(child(child(n,'solidFill',A),'srgbClr',A),'val');return /^[a-f\d]{6}$/i.test(v||'')?'#'+v.toLowerCase():null};
 const text=n=>kids(n,'p',A).map(p=>kids(p).map(r=>r.namespaceURI===A&&r.localName==='br'?'\n':r.namespaceURI===A&&['r','fld'].includes(r.localName)?child(r,'t',A)?.textContent||'':'').join('')).join('\n');
 const fonts={'Arial':'arial','Verdana':'verdana','Trebuchet MS':'trebuchet','Georgia':'georgia','Times New Roman':'times','Courier New':'courier'};
 const number=v=>typeof v==='string'&&/^-?(?:0|[1-9]\d*)(?:\.\d{1,8})?$/.test(v)&&Number.isFinite(Number(v))&&Math.abs(Number(v))<=Number.MAX_SAFE_INTEGER&&String(Number(v))===v?Number(v):null;
 const B=1024*1024;
 function pictureVisible(node){
  const nv=kids(node,'nvPicPr',P),props=kids(nv[0],'cNvPr',P);
  return nv.length===1&&props.length===1&&[null,'0','false'].includes(attr(props[0],'hidden'))&&!Array.from(props[0].attributes).some(a=>a.localName==='hidden'&&a.namespaceURI);
 }
 function geometry(node,scale){
  const xfrm=node.localName==='graphicFrame'?child(node,'xfrm',P):child(child(node,'spPr',P),'xfrm',A),off=child(xfrm,'off',A),ext=child(xfrm,'ext',A);
  const x=nval(off,'x'),y=nval(off,'y'),w=nval(ext,'cx'),h=nval(ext,'cy'),rotation=nval(xfrm,'rot');
  const isLine=node.localName==='sp'&&attr(child(child(node,'spPr',P),'prstGeom',A),'prst')==='line';
  if(![x,y,w,h].every(Number.isSafeInteger)||w<0||h<0||(!w&&!h)||(!isLine&&(!w||!h))||[attr(xfrm,'flipH'),attr(xfrm,'flipV')].some(v=>v!==null&&v!=='0'&&v!=='false'))fail('Missing, invalid, or flipped object geometry');
  const box={x:x*scale,width:w*scale,y:y*scale,height:h*scale};
  if(isLine){if(!h){box.y-=.5;box.height=1;box.lineDirection='horizontal'}else if(!w){box.x-=.5;box.width=1;box.lineDirection='vertical'}else box.lineDirection='down'}
  if(Number.isFinite(rotation))box.rotation=((rotation/60000+180)%360+360)%360-180;
  return box;
 }
 function placeholderKey(node){const ph=child(child(child(node,'nvSpPr',P),'nvPr',P),'ph',P);return ph?{index:attr(ph,'idx')||'0',type:attr(ph,'type')||'obj'}:null}
 async function inheritedGeometry(zip,links,path,node,scale,api){
  const key=placeholderKey(node);if(!key)fail('Missing object geometry; not a known placeholder');
  function uniqueLink(map,kind){const found=[...map].filter(([,r])=>r.type.endsWith('/'+kind));return found.length===1?found[0][0]:null}
  const layoutId=uniqueLink(links,'slideLayout');if(!layoutId)fail('Missing placeholder layout');
  const layoutPath=api.related(links,path,layoutId,'slideLayout'),layout=await zip.xml(layoutPath);
  function candidates(root){const tree=child(child(root,'cSld',P),'spTree',P),allShapes=kids(tree,'sp',P).filter(x=>api.objectVisible(x)&&placeholderKey(x));const exact=allShapes.filter(x=>placeholderKey(x).index===key.index&&placeholderKey(x).type===key.type);if(exact.length)return exact;return allShapes.filter(x=>placeholderKey(x).type===key.type&&(key.type==='title'||key.type==='ctrTitle'||key.type==='subTitle'))}
  let matches=candidates(layout);if(matches.length===1){try{return geometry(matches[0],scale)}catch{}}
  if(matches.length>1)fail('Ambiguous placeholder layout');
  const layoutLinks=await api.relationships(zip,layoutPath),masterId=uniqueLink(layoutLinks,'slideMaster');if(!masterId)fail('No valid inherited placeholder geometry');
  const master=await zip.xml(api.related(layoutLinks,layoutPath,masterId,'slideMaster'));matches=candidates(master);
  if(matches.length!==1)fail('No unique inherited placeholder geometry');
  return geometry(matches[0],scale);
 }
 function renderText(body,box,scale,warnings){
  if(all(body,'fld',A).length||all(body,'hlinkClick',A).length)warnings.push('Fields/links imported as static text only');
  const content=text(body);if(content.length>2000)fail('Text exceeds editable object limit');
  if(!content)return null;
  const paras=kids(body,'p',A),runs=all(body,'r',A),pr=child(runs[0],'rPr',A)||child(child(paras[0],'pPr',A),'defRPr',A),ppr=child(paras[0],'pPr',A);
  const font=attr(child(pr,'latin',A),'typeface'),pt=nval(pr,'sz')/100;
  if(font&&!fonts[font])warnings.push('Unsupported font replaced with system font');
  if(paras.length>1||runs.length>1)warnings.push('Text is retained; mixed runs, bullets or paragraph spacing may reflow');
  const color=rgb(pr);
  if(!color)warnings.push('Inherited/theme text color uses black');
  const props=child(body,'bodyPr',A);
  if(props&&['vert','anchor','lIns','rIns','tIns','bIns'].some(k=>attr(props,k)!==null))warnings.push('Text alignment/insets may reflow');
  return {...box,kind:'text',body:content,color:color||'#151515',fontFamily:fonts[font]||'system',fontSize:Number.isFinite(pt)?Math.max(8,Math.min(180,pt*12700*scale)):18,fontWeight:['1','true'].includes(attr(pr,'b'))?700:400,italic:['1','true'].includes(attr(pr,'i')),underline:![null,undefined,'none'].includes(attr(pr,'u')),textAlign:({ctr:'center',r:'right',l:'left'})[attr(ppr,'algn')]||'left',transparentBackground:true};
 }
 function shape(node,box,scale,warnings){
  const props=child(node,'spPr',P),geom=child(props,'prstGeom',A),type=attr(geom,'prst'),fill=rgb(props),line=child(props,'ln',A),stroke=rgb(line),body=child(node,'txBody',P),b=[];
  if(fill||stroke){
   const shapeType=({rect:'rectangle',roundRect:'rectangle',ellipse:'ellipse',line:'line'})[type];
   if(!shapeType||child(props,'custGeom',A)||child(props,'gradFill',A)||child(props,'blipFill',A))warnings.push('Unsupported shape appearance omitted');
   else b.push({...box,kind:'shape',shapeType,fill:fill||'#ffffff',fillOpacity:fill?1:0,stroke:stroke||null,strokeWidth:stroke?(Number.isFinite(nval(line,'w'))?nval(line,'w')*scale:1):0,cornerRadius:type==='roundRect'?8:0,transparentBackground:!fill,...(type==='line'?{lineDirection:box.lineDirection||'down'}:{})});
  }else if(!body||child(props,'gradFill',A)||child(props,'blipFill',A)||child(child(props,'solidFill',A),'schemeClr',A)||child(line,'solidFill',A))warnings.push('Unsupported or inherited shape appearance omitted');
  if(body){const t=renderText(body,box,scale,warnings);if(t)b.push(t)}
  return b;
 }
 function b64(bytes){let encoded='';for(let i=0;i<bytes.length;i+=0x6000)encoded+=btoa(String.fromCharCode(...bytes.subarray(i,i+0x6000)));return encoded}
 async function picture(zip,links,path,node,box,warnings,api){
  const fill=child(node,'blipFill',P),blip=child(fill,'blip',A);
  if(!blip||relation(blip,'link'))fail('External picture omitted');
  const target=api.related(links,path,relation(blip,'embed'),'image');
  const bytes=await zip.part(target,3*B);
  const png=bytes.length>8&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v),jpeg=bytes.length>3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
  if(!png&&!jpeg)fail('Unsupported raster/vector image');
  let width=0,height=0;if(png&&bytes.length>=24){const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);width=d.getUint32(16);height=d.getUint32(20)}
  else if(jpeg){for(let i=2;i+8<bytes.length;){if(bytes[i++]!==255)break;while(bytes[i]===255)i++;const marker=bytes[i++];if(marker===0xda||marker===0xd9)break;if(marker===1||marker>=0xd0&&marker<=0xd7)continue;const len=bytes[i]*256+bytes[i+1];if(len<2||i+len>bytes.length)break;if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)&&len>=8){height=bytes[i+3]*256+bytes[i+4];width=bytes[i+5]*256+bytes[i+6];break}i+=len}}
  if(!width||!height||width>8192||height>8192||width*height>16000000)fail('Unsupported or oversized raster image dimensions');
  if(child(fill,'srcRect',A))warnings.push('Picture cropping may differ');
  return {...box,kind:'image',asset:'data:image/'+(png?'png':'jpeg')+';base64,'+b64(bytes),imageFit:'contain',transparentBackground:true};
 }
 function table(node,box,scale,warnings,allowNative){
  const tbl=all(node,'tbl',A)[0],grid=child(tbl,'tblGrid',A),widths=kids(grid,'gridCol',A).map(c=>nval(c,'w')),rows=kids(tbl,'tr',A),heights=rows.map(r=>nval(r,'h'));
  if(!tbl||!rows.length||!widths.length||widths.length>12||rows.length>48||[...widths,...heights].some(v=>!Number.isSafeInteger(v)||v<=0)||rows.some(r=>kids(r,'tc',A).length!==widths.length||kids(r,'tc',A).some(c=>['rowSpan','gridSpan','hMerge','vMerge'].some(k=>attr(c,k)!==null&&attr(c,k)!=='1'&&attr(c,k)!=='0'&&attr(c,k)!=='false')||['rowSpan','gridSpan'].some(k=>attr(c,k)!==null&&attr(c,k)!=='1')||['hMerge','vMerge'].some(k=>['1','true'].includes(attr(c,k))))))fail('Merged or malformed table not supported');
  const matrix=rows.map(r=>kids(r,'tc',A).map(c=>text(child(c,'txBody',A))));
  if(matrix.some(r=>r.some(v=>v.length>2000)))fail('Table cell exceeds editable object limit');
  const numeric=matrix.length>1&&widths.length>=2&&widths.length<=9&&matrix[0].every(v=>v.trim())&&matrix.slice(1).every(r=>r[0].trim()&&r.slice(1).every(v=>v===''||number(v)!==null));
  if(numeric&&allowNative){
   warnings.push('Table values retained; table formatting rebuilt');
   return [{...box,kind:'table',localTable:{headers:matrix[0],rows:matrix.slice(1).map(r=>[r[0],...r.slice(1).map(v=>v===''?null:number(v))]),source:'Imported PowerPoint table'},tableColumnWidths:widths.map(w=>w/widths.reduce((a,b)=>a+b,0)),fontSize:12,color:'#151515',tableHeaderFill:'#eeeeee',tableGridColor:'#dadada',transparentBackground:true}];
  }
  warnings.push(numeric?'Additional numeric table reconstructed as individually editable cells; first table uses slide worksheet':'Text table reconstructed as individually editable cells');
  const totalW=widths.reduce((a,b)=>a+b,0),totalH=heights.reduce((a,b)=>a+b,0),objects=[];
  let y=box.y;for(let i=0;i<rows.length;i++){let x=box.x,h=box.height*heights[i]/totalH;for(let j=0;j<widths.length;j++){const w=box.width*widths[j]/totalW,c=kids(rows[i],'tc',A)[j],body=child(c,'txBody',A);
    const cell={x,y,width:w,height:h};const fill=rgb(child(c,'tcPr',A));
    objects.push({...cell,kind:'shape',shapeType:'rectangle',fill:fill||'#ffffff',fillOpacity:fill?1:0,stroke:'#dadada',strokeWidth:.5,transparentBackground:!fill});
    const t=renderText(body,cell,scale,warnings);if(t)objects.push(t);x+=w;}y+=h;}
  return objects;
 }
 async function inspect(file,api=globalThis.PptxImport){
  if(!api||!file||!(/\.pptx$/i.test(file.name))||file.size>25*B)fail('Choose a PPTX file up to 25 MB');
  const zip=api.archive(new Uint8Array(await file.arrayBuffer()));
  if([...zip.entries.keys()].some(n=>/vbaProject|^ppt\/activeX\//i.test(n)))fail('Macro or ActiveX presentation is unsupported');
  const path='ppt/presentation.xml',manifest=await zip.xml(path),links=await api.relationships(zip,path),ids=kids(child(manifest,'sldIdLst',P),'sldId',P),size=child(manifest,'sldSz',P),sx=nval(size,'cx'),sy=nval(size,'cy');
  if(manifest.namespaceURI!==P||manifest.localName!=='presentation'||!ids.length||ids.length>30||![sx,sy].every(Number.isSafeInteger)||sx<=0||sy<=0)fail('Use a presentation with 1–30 slides and valid dimensions');
  const ratio=sx/sy,format=Math.abs(ratio-16/9)<.001?'widescreen':Math.abs(ratio-1)<.001?'square':ratio<1?'portrait':'landscape';
  // Older engines expose landscape only; release integration requires exact widescreen support.
  const available=typeof InfographicStudio!=='undefined'?InfographicStudio.normalize({format,blocks:[]})?.format:format;
  const actual=available===format?format:'landscape',height=actual==='widescreen'?820*9/16:actual==='square'?820:actual==='portrait'?1060:480,scale=Math.min(820/sx,height/sy);
  const slides=[],seen=new Set(),budget={remaining:24*B};let imageBudget=2*B;
  for(const [i,id] of ids.entries()){
   const slidePath=api.related(links,path,relation(id),'slide');if(seen.has(slidePath))fail('Duplicate slide relationship');seen.add(slidePath);
   const root=await zip.xml(slidePath),tree=child(child(root,'cSld',P),'spTree',P);
   if(!tree||root.namespaceURI!==P||root.localName!=='sld'||!api.objectVisible(tree))fail('Invalid slide object tree at slide '+(i+1));
   const rels=await api.relationships(zip,slidePath),warnings=[],blocks=[];let nativeTableAdded=false;
   if(Math.abs(sx/sy-820/height)>.001)warnings.push('Original aspect ratio mapped to nearest supported Chartform layout');
   const add=b=>{if(blocks.length+b.length>80){warnings.push('Object count exceeds 80; additional objects omitted');return}blocks.push(...b)};
   for(const [j,node] of kids(tree).filter(x=>!['nvGrpSpPr','grpSpPr','extLst'].includes(x.localName)).entries()){
    try{
     if(node.namespaceURI!==P||!['pic','sp','graphicFrame'].includes(node.localName))fail('Unsupported object '+node.localName);
     if(node.localName==='pic'?!pictureVisible(node):!api.objectVisible(node))fail('Hidden or ambiguous object omitted');
     let box;try{box=geometry(node,scale)}catch(error){if(node.localName!=='sp'||!placeholderKey(node)||child(child(node,'spPr',P),'xfrm',A))throw error;box=await inheritedGeometry(zip,rels,slidePath,node,scale,api);warnings.push('Placeholder position rebuilt from original layout or master')}let items;
     if(node.localName==='sp')items=shape(node,box,scale,warnings);
     else if(node.localName==='pic'){const image=await picture(zip,rels,slidePath,node,box,warnings,api);if(image.asset.length>imageBudget)fail('Entire-deck embedded image budget exceeded');imageBudget-=image.asset.length;items=[image]}
     else{
      const chart=all(node,'chart','http://schemas.openxmlformats.org/drawingml/2006/chart');
      if(chart.length===1){
       const target=api.related(rels,slidePath,relation(chart[0]),'chart'),result=await api.chartProject(zip,target,budget,{revisionOnly:true,literalPercentDisplay:true});
       const p=result.project;warnings.push(...result.warnings,'Native chart design rebuilt; verified data retained');
       const {headers,rows,type,title,...options}=p;
       items=[{...box,kind:'chart',chartType:type,title,chartOptions:{...options,fullFrame:true},localTable:{headers,rows,source:'Imported native PowerPoint chart'},transparentBackground:true}];
      }else if(all(node,'tbl',A).length===1){items=table(node,box,scale,warnings,!nativeTableAdded);if(items.some(b=>b.kind==='table'))nativeTableAdded=true}
      else fail('Unsupported graphic frame');
     }
     if(!items.length)warnings.push('Object '+(j+1)+' has no reconstructable content');
     add(items.map((b,k)=>({...b,id:'pptx-'+i+'-'+j+'-'+k})));
    }catch(error){warnings.push('Object '+(j+1)+': '+String(error.message||error).slice(0,180))}
   }
   if(all(root,'timing',P).length||all(root,'transition',P).length)warnings.push('Original transitions and animations omitted');
   warnings.push('Master/layout decoration, notes and theme inheritance are not imported');
   if(!blocks.length){warnings.push('No editable objects; retained an empty slide in deck order');blocks.push({id:'blank-'+i,kind:'shape',shapeType:'rectangle',x:32,y:32,width:24,height:24,fillOpacity:0,transparentBackground:true})}
   const nativeTable=blocks.find(b=>b.kind==='table'&&b.localTable),tableData=nativeTable?.localTable;
   if(nativeTable)delete nativeTable.localTable;
   const normalized=typeof InfographicStudio!=='undefined'?InfographicStudio.normalize({format:actual,blocks}):{format:actual,blocks};
   if(normalized.blocks.some((b,j)=>Math.abs(b.x-blocks[j].x)>.01||Math.abs(b.y-blocks[j].y)>.01||Math.abs(b.width-blocks[j].width)>.01||Math.abs(b.height-blocks[j].height)>.01))warnings.push('Some geometry fitted to supported editor bounds');
   const first=tableData||blocks.find(b=>b.localTable)?.localTable,decimals=[...blocks,...(tableData?[{localTable:tableData}]:[])].reduce((max,b)=>(b.localTable?.rows||[]).reduce((m,r)=>r.slice(1).reduce((p,v)=>{if(!Number.isFinite(v))return p;const [a,e='0']=String(v).toLowerCase().split('e');return Math.min(8,Math.max(p,(a.split('.')[1]?.length||0)-Number(e)))},m),max),0),firstText=blocks.find(b=>b.kind==='text'),title=(firstText?.body.split('\n')[0]||'Slide '+(i+1)).slice(0,150);
   const visibility=api.slideVisibility(root);
   if(visibility!=='visible')warnings.push('Hidden/invalid slide retained as skipped');
   slides.push({index:i+1,title,warnings:[...new Set(warnings)],objectCount:blocks.length,project:{title,subtitle:'',type:'bar',headers:first?.headers||['Category','Value'],rows:first?.rows||[],color:'#6076a8',decimals,background:rgb(child(child(child(root,'cSld',P),'bg',P),'bgPr',P))||'#ffffff',source:'Imported PowerPoint deck',sourceLinks:[],sourceNote:'',link:'',projectKind:'slide',skipPresentation:visibility!=='visible',infographic:normalized}});
  }
  return {name:file.name.slice(0,200),slides,originalAspectRatio:ratio};
 }
 function open(parent){
  if(document.querySelector('#pptxDeckImport'))return;
  const dialog=document.createElement('dialog');dialog.id='pptxDeckImport';dialog.setAttribute('aria-label','Import entire PowerPoint deck');
  dialog.style.cssText='width:min(720px,94vw);max-height:90dvh;overflow:auto;padding:22px;color:#fafafa;background:#19191d;border:1px solid #404046;border-radius:18px;box-sizing:border-box';
  dialog.innerHTML='<style>#pptxDeckImport input[type=file]{display:block;width:100%;max-width:100%;margin:12px 0}#pptxDeckImport button{font:inherit;color:inherit;padding:8px 14px;border-radius:8px;border:1px solid #555;background:#303039}#pptxDeckImport [data-import]{background:#e6deff;color:#17131d}#pptxDeckImport button:disabled{opacity:.45}#pptxDeckImport details{padding:10px 0;border-bottom:1px solid #414147}#pptxDeckImport summary{cursor:pointer;overflow-wrap:anywhere}#pptxDeckImport li{font-size:13px;line-height:1.45;color:#e5c497;overflow-wrap:anywhere}#pptxDeckImport label{display:block;margin-top:15px}#pptxDeckImport :is(button,input,summary):focus-visible{outline:2px solid #e6deff;outline-offset:2px}</style><h2>Import entire PowerPoint deck</h2><p>Rebuild supported slide objects locally into editable Chartform objects. Original stays unchanged. Review all omissions and approximations before importing.</p><input type="file" accept=".pptx" aria-label="Full PowerPoint deck"><p role="status">Choose a PPTX (up to 25 MB, 30 slides).</p><div data-preview></div><label><input type="checkbox" data-ack disabled> I understand unsupported objects may be missing and layout may differ.</label><p><button data-cancel>Cancel</button> <button data-import disabled>Import deck</button></p>';
  document.body.append(dialog);const file=dialog.querySelector('input[type=file]'),ack=dialog.querySelector('[data-ack]'),status=dialog.querySelector('[role=status]'),preview=dialog.querySelector('[data-preview]'),apply=dialog.querySelector('[data-import]');
  let token=0,result=null;dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();dialog.onclose=()=>{token++;dialog.remove()};ack.onchange=()=>apply.disabled=!ack.checked||!result;
  file.onchange=async()=>{const id=++token;result=null;ack.checked=false;ack.disabled=apply.disabled=true;preview.replaceChildren();if(!file.files[0])return;status.textContent='Inspecting slide objects…';
   try{const deck=await inspect(file.files[0]);if(id!==token||!dialog.open)return;result=deck;
    for(const slide of deck.slides){const item=document.createElement('details'),heading=document.createElement('summary'),list=document.createElement('ul');heading.textContent='Slide '+slide.index+' · '+slide.title+' · '+slide.objectCount+' editable blocks';for(const warning of slide.warnings){const li=document.createElement('li');li.textContent=warning;list.append(li)}item.append(heading,list);preview.append(item)}
    status.textContent=deck.slides.length+' slides in original order · review limitations';ack.disabled=false;
   }catch(error){if(id===token)status.textContent=error.message}
  };
  apply.onclick=()=>{if(!result||!ack.checked||!prepareSlideChange())return;
   if(recoveredStudio||window.ChartformDeck.getSlideCount()!==1||state.title!==freshStudioProject().title){status.textContent='Open Import PowerPoint again in a new tab to preserve current edits.';return}
   try{const name=result.name.replace(/\.pptx$/i,'').slice(0,100),projects=result.slides.map(s=>({...structuredClone(initial),...structuredClone(s.project),projectName:name}));for(const p of projects){if(!recoverableProject(p))fail('A reconstructed slide is not editable');svg(-1,p)}
    openDeckProject({...projects[0],...(projects.length>1?{deck:{active:0,slides:[null,...projects.slice(1)]}}:{})});dialog.close();parent?.close();notice('Imported '+projects.length+' editable slides. Original file unchanged.');}
   catch(error){status.textContent=error.message}
  };dialog.showModal();file.focus();
 }
 if(typeof module!=='undefined'&&module.exports)module.exports={inspect};else globalThis.PptxDeckImport={inspect,open};
})();
