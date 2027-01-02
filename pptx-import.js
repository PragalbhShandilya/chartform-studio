// Local, bounded OOXML import. Chart data is read from embedded workbooks and
// checked against the native chart cache. Never execute formulas, load external
// relationships or convert non-chart artwork into fabricated editable data.
(() => {
 'use strict';
 const MiB=1024*1024,decoder=new TextDecoder('utf-8',{fatal:true});
 const kids=(el,name)=>Array.from(el?.children||[]).filter(n=>!name||n.localName===name);
 const child=(el,name)=>kids(el,name)[0];
 const all=(el,name)=>Array.from(el?.getElementsByTagNameNS('*',name)||[]);
 const val=(el,key='val')=>el?.getAttribute(key);
 // OOXML xsd:boolean: omitted show defaults visible; only explicit valid
 // true/1 is visible. Unknown lexical values must never show by default.
 // The schema uses unqualified attributes. A qualified or conflicting
 // same-local-name attribute is malformed, not an omitted/default value.
 const sameNamedAttrs=(el,key)=>Array.from(el?.attributes||[]).filter(a=>a.localName===key);
 function unqualifiedVisibility(el,key){
  if(!el)return undefined;const attrs=sameNamedAttrs(el,key);
  if(attrs.length>1||attrs.some(a=>a.namespaceURI!=null||a.prefix||typeof a.name==='string'&&a.name!==key))return undefined;
  return val(el,key);
 }
 const slideVisibility=root=>{const show=unqualifiedVisibility(root,'show');return [null,'1','true'].includes(show)?'visible':['0','false'].includes(show)?'hidden':'invalid'};
 const slideVisible=root=>slideVisibility(root)==='visible';
 // Nonvisual object hidden is the inverse of slide show, and defaults
 // false. Require an unambiguous native nonvisual record, including the
 // root/group ancestors; never rebuild or target hidden/invalid objects.
 const objectNonvisual={sp:'nvSpPr',graphicFrame:'nvGraphicFramePr',grpSp:'nvGrpSpPr',spTree:'nvGrpSpPr'};
 const nonvisualNames=new Set([...Object.values(objectNonvisual),'nvPicPr','nvCxnSpPr','nvContentPartPr']);
 const groupObjects=new Set(['sp','graphicFrame','grpSp','pic','cxnSp','contentPart']);
 function uniqueObjectNonvisual(item,container,prop,pNS){
  // Count all relevant records within this object, not merely direct ones.
  // A normal group has separate child objects with their own records.
  const group=item.localName==='spTree'||item.localName==='grpSp';
  const pending=kids(item).filter(n=>!group||n.namespaceURI!==pNS||!groupObjects.has(n.localName));
  let containers=0,props=0;
  while(pending.length){const n=pending.pop();
   if(nonvisualNames.has(n.localName)){if(n!==container)return false;containers++}
   if(n.localName==='cNvPr'){if(n!==prop)return false;props++}
   pending.push(...kids(n));
  }return containers===1&&props===1;
 }
 function objectVisible(node){
  const pNS='http://schemas.openxmlformats.org/presentationml/2006/main';if(!node||!Object.hasOwn(objectNonvisual,node.localName))return false;
  for(let item=node;item;item=item.parentElement){if(!Object.hasOwn(objectNonvisual,item.localName))continue;
   const nvs=kids(item,objectNonvisual[item.localName]),props=kids(nvs[0],'cNvPr');
   if(item.namespaceURI!==pNS||nvs.length!==1||nvs[0].namespaceURI!==pNS||props.length!==1||props[0].namespaceURI!==pNS||![null,'0','false'].includes(unqualifiedVisibility(props[0],'hidden'))||!uniqueObjectNonvisual(item,nvs[0],props[0],pNS))return false;
  }return true;
 }
 const rid=el=>Array.from(el?.attributes||[]).find(a=>a.localName==='id'&&a.namespaceURI?.endsWith('/relationships'))?.value;
 const plain=el=>all(el,'t').map(t=>t.textContent).join('');
 const paragraphs=el=>all(el,'p').map(plain).filter(Boolean).join('\n').trim();
 const fail=reason=>{throw Error(reason)};
 const finite=text=>{if(typeof text!=='string'||!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i.test(text.trim())||!Number.isFinite(+text))fail('Non-numeric or invalid chart value');return Number(text)};
 const directRGB=el=>{const rgb=val(child(child(el,'solidFill'),'srgbClr'));return /^[0-9a-f]{6}$/i.test(rgb||'')?'#'+rgb.toLowerCase():null};
 const bool=(el,key)=>['1','true'].includes(val(child(el,key)));
 const dimensions=el=>{const x=child(el,'xfrm')||child(child(el,'spPr'),'xfrm');const off=child(x,'off'),ext=child(x,'ext');const box={x:Number(val(off,'x')),y:Number(val(off,'y')),w:Number(val(ext,'cx')),h:Number(val(ext,'cy'))};return off&&ext&&[box.x,box.y,box.w,box.h].every(Number.isFinite)&&box.w>0&&box.h>0?box:null};
 const unique=(items,msg)=>{if(items.length!==1)fail(msg);return items[0]};
 function safePart(base,target){
  if(typeof target!=='string'||!target||/[\\?#%\u0000-\u001f]/.test(target)||/^[a-z]+:/i.test(target))fail('Unsafe internal relationship');
  const stack=target.startsWith('/')?[]:base.split('/').slice(0,-1);
  for(const part of target.split('/')){if(!part||part==='.')continue;if(part==='..'){if(!stack.length)fail('Unsafe internal relationship');stack.pop()}else stack.push(part)}
  return stack.join('/');
 }
 const crcTable=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n&1)?0xedb88320^(n>>>1):n>>>1;return n>>>0});
 function crc32(bytes){let n=0xffffffff;for(const byte of bytes)n=crcTable[(n^byte)&255]^(n>>>8);return (n^0xffffffff)>>>0}
 // Reject ZIP64, overlapping local payloads, encryption, duplicate or unsafe
 // paths and malformed central/local metadata. Keep actual inflation bounded.
 function archive(bytes,limit=24*MiB,sharedBudget=null){
  if(!(bytes instanceof Uint8Array)||bytes.byteLength<22||bytes.byteLength>25*MiB)fail('Invalid or oversized Office archive');
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=i=>d.getUint16(i,true),u32=i=>d.getUint32(i,true);
  let end=bytes.length-22;while(end>=Math.max(0,bytes.length-65557)&&(u32(end)!==0x06054b50||end+22+u16(end+20)!==bytes.length))end--;
  if(end<Math.max(0,bytes.length-65557)||u16(end+4)||u16(end+6)||u16(end+8)!==u16(end+10)||u16(end+10)>5000)fail('Use an unlocked, standard PPTX archive');
  const start=u32(end+16);if(start+u32(end+12)!==end)fail('Invalid Office archive directory');
  const entries=new Map(),ranges=[];let p=start,remaining=limit;
  for(let i=0;i<u16(end+10);i++){
   if(p+46>end||u32(p)!==0x02014b50)fail('Invalid Office archive directory');
   const length=u16(p+28),next=p+46+length+u16(p+30)+u16(p+32),flags=u16(p+8),method=u16(p+10),size=u32(p+24),comp=u32(p+20),checksum=u32(p+16),local=u32(p+42);
   if(next>end||!length||u16(p+34)||flags&1||![0,8].includes(method)||size===0xffffffff||comp===0xffffffff||local+30>start||u32(local)!==0x04034b50)fail('Invalid or encrypted Office archive');
   const name=decoder.decode(bytes.subarray(p+46,p+46+length));
   if(name.startsWith('/')||/[\\\u0000-\u001f]/.test(name)||name.split('/').some(x=>x==='..'||x==='.')||entries.has(name))fail('Unsafe or duplicate archive path');
   const localNameLen=u16(local+26),payload=local+30+localNameLen+u16(local+28);
   if(payload+comp>start||decoder.decode(bytes.subarray(local+30,local+30+localNameLen))!==name||u16(local+8)!==method||u16(local+6)!==flags)fail('Invalid Office archive entry');
   if(method===0&&size!==comp)fail('Invalid stored archive entry');
   ranges.push([local,payload+comp]);entries.set(name,{method,size,comp,payload,checksum});p=next;
  }
  if(p!==end)fail('Invalid Office archive directory size');
  ranges.sort((a,b)=>a[0]-b[0]);if(ranges.some((r,i)=>i&&r[0]<ranges[i-1][1]))fail('Overlapping archive entries');
  const cache=new Map();
  async function part(name,max=4*MiB){
   if(cache.has(name))return cache.get(name);
   const e=entries.get(name);if(!e)fail('Missing internal Office part');
   if(e.size>max||e.size>remaining||sharedBudget&&e.size>sharedBudget.remaining)fail('Expanded Office content exceeds size limit');
   let stream=new Blob([bytes.subarray(e.payload,e.payload+e.comp)]).stream();
   if(e.method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'));
   const read=stream.getReader(),output=new Uint8Array(e.size);let offset=0;
   try{while(true){const {done,value}=await read.read();if(done)break;if(offset+value.length>e.size){await read.cancel();fail('Office entry exceeds declared size')}output.set(value,offset);offset+=value.length}}finally{read.releaseLock()}
   if(offset!==e.size||crc32(output)!==e.checksum)fail('Invalid Office archive checksum or size');remaining-=offset;if(sharedBudget)sharedBudget.remaining-=offset;cache.set(name,output);return output;
  }
  async function xml(name){const source=decoder.decode(await part(name));if(/<!DOCTYPE|<!ENTITY/i.test(source))fail('Unsupported XML declaration');const doc=new DOMParser().parseFromString(source,'application/xml');if(doc.getElementsByTagName('parsererror').length||doc.getElementsByTagNameNS('*','parsererror').length)fail('Malformed Office XML');return doc.documentElement}
  return {entries,part,xml};
 }
 async function relationships(zip,path){
  const parts=path.split('/'),name=parts.pop(),rel=[...parts,'_rels',name+'.rels'].join('/');
  if(!zip.entries.has(rel))return new Map();const root=await zip.xml(rel),map=new Map();
  if(root.localName!=='Relationships')fail('Malformed Office relationships');
  for(const row of kids(root,'Relationship')){const id=val(row,'Id');if(!id||map.has(id))fail('Duplicate Office relationship');map.set(id,{external:val(row,'TargetMode')==='External',target:val(row,'Target'),type:val(row,'Type')||''})}return map;
 }
 function related(map,base,id,type){const r=map.get(id);if(!r||r.external||!r.type.endsWith('/'+type))fail('Missing, external or unsupported '+type+' relationship');return safePart(base,r.target)}
 function columnNumber(col){let n=0;for(const c of col)n=n*26+c.charCodeAt(0)-64;return n}
 function columnName(n){let s='';while(n){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26)}return s}
 function range(formula){
  if(typeof formula!=='string'||formula.length>250||/[\[\]]/.test(formula))fail('External or unsupported workbook range');
  const m=formula.match(/^=?((?:'((?:[^']|'')+)'|([^!']+)))!\$?([A-Z]{1,3})\$?([1-9]\d{0,6})(?::\$?([A-Z]{1,3})\$?([1-9]\d{0,6}))?$/i);
  if(!m)fail('Unsupported workbook range');
  const c1=columnNumber(m[4].toUpperCase()),r1=+m[5],c2=m[6]?columnNumber(m[6].toUpperCase()):c1,r2=m[7]?+m[7]:r1;
  if(c1>16384||c2>16384||r1>1048576||r2>1048576||c2<c1||r2<r1||c1!==c2&&r1!==r2||Math.max(c2-c1,r2-r1)>499)fail('Workbook range exceeds supported chart dimensions');
  return {sheet:m[2]?m[2].replace(/''/g,"'"):m[3],cells:Array.from({length:Math.max(c2-c1,r2-r1)+1},(_,i)=>columnName(c1+(c2!==c1?i:0))+(r1+(r2!==r1?i:0))),header:c2!==c1?(c1>1?columnName(c1-1)+r1:null):(r1>1?columnName(c1)+(r1-1):null)};
 }
 async function readWorkbook(bytes,budget){
  const zip=archive(bytes,8*MiB,budget);if([...zip.entries.keys()].some(n=>/vbaProject|^xl\/externalLinks\//i.test(n)))fail('Macro or external-link workbook is unsupported');
  const bookPath='xl/workbook.xml',book=await zip.xml(bookPath),links=await relationships(zip,bookPath);if(book.localName!=='workbook')fail('Unsupported embedded workbook');
  const sheets=new Map(),cache=new Map();
  for(const sheet of kids(child(book,'sheets'),'sheet')){const name=val(sheet,'name');if(!name||sheets.has(name))fail('Invalid workbook sheet names');sheets.set(name,related(links,bookPath,rid(sheet),'worksheet'))}
  let strings=[];const shared=[...links.entries()].filter(([,r])=>r.type.endsWith('/sharedStrings'));
  if(shared.length){const path=related(links,bookPath,unique(shared,'Ambiguous shared strings')[0],'sharedStrings');strings=kids(await zip.xml(path),'si').map(plain)}
  async function cells(ref){const parsed=range(ref),path=sheets.get(parsed.sheet);if(!path)fail('Referenced workbook worksheet is missing');
   if(!cache.has(path)){
    const doc=await zip.xml(path),map=new Map();if(doc.localName!=='worksheet')fail('Invalid workbook worksheet');
    for(const cell of all(child(doc,'sheetData'),'c')){const key=val(cell,'r');if(!key||map.has(key))fail('Malformed or duplicate workbook cell');map.set(key,cell)}cache.set(path,map);
   }
   return parsed.cells.map(key=>{
    const cell=cache.get(path).get(key);if(!cell)return null;if(child(cell,'f'))fail('Formula cells are not imported; use values-only embedded chart data');
    const type=val(cell,'t'),value=child(cell,'v')?.textContent;
    if(type==='inlineStr')return plain(child(cell,'is'));
    if(type==='s'){if(!/^\d+$/.test(value||'')||strings[Number(value)]===undefined)fail('Invalid workbook shared string');return strings[Number(value)]}
    if(type==='str')return value??'';
    if(!value?.trim()&&(!type||type==='n'))return null;
    if(type&&type!=='n')fail('Unsupported workbook cell type');return finite(value);
   });
  }
  async function categoryHeader(ref){const parsed=range(ref);if(!parsed.header)return '';const [value]=await cells("'"+parsed.sheet.replace(/'/g,"''")+"'!"+parsed.header);return typeof value==='string'&&value.trim()&&value.length<=160&&!/[\u0000-\u001f]/.test(value)?value:''}
  return {cells,categoryHeader};
 }
 const plainNumberFormat=code=>!code||/^(?:General|0(?:\.0+)?|#,##0(?:\.0+)?)$/i.test(code);
 // An explicitly quoted percent is a literal suffix, never Excel's ×100
 // percentage conversion. Only the object-deck importer may opt in.
 function literalPercentPrecision(node){
  const match=/^0(?:\.(0{1,8}))?"%"$/.exec(val(node,'formatCode')||'');
  return match&&val(node,'sourceLinked')==='0'?(match[1]?.length||0):null;
 }

 async function seriesValues(node,workbook,kind){
  const ref=unique(kids(node).filter(n=>['strRef','numRef','multiLvlStrRef'].includes(n.localName)),'Chart requires a standard embedded workbook reference');
  const numeric=ref.localName==='numRef',multi=ref.localName==='multiLvlStrRef',cache=child(ref,numeric?'numCache':multi?'multiLvlStrCache':'strCache'),formula=child(ref,'f')?.textContent;
  if(!cache||!formula)fail('Chart data cache or workbook range missing');
  if(kind==='value'&&!numeric)fail('Numeric chart series required');
  if(numeric&&!plainNumberFormat(child(cache,'formatCode')?.textContent))fail('Unsupported numeric cache format (dates, percentages or custom units)');
  const values=await workbook.cells(formula),n=Number(val(child(cache,'ptCount')));
  if(!Number.isInteger(n)||n!==values.length||n<1||n>500)fail('Chart cache length differs from embedded workbook');
  const pointRoot=multi?unique(kids(cache,'lvl'),'Multi-level category labels are unsupported'):cache;
  const points=new Map();for(const point of kids(pointRoot,'pt')){const index=Number(val(point,'idx'));if(!Number.isInteger(index)||index<0||index>=n||points.has(index))fail('Invalid chart cache point index');const raw=child(point,'v')?.textContent;if(raw===undefined)fail('Invalid chart cache point');points.set(index,numeric?(raw.trim()?finite(raw):null):raw)}
  return values.map((value,index)=>{
   const got=points.get(index)??null;
   if(kind==='value'){if(value!==null&&typeof value!=='number'||value!==got)fail('Chart cache differs from embedded workbook values');return value}
   if(value===null||typeof value==='string'&&!value.length||got===null||String(value)!==String(got))fail('Chart cache differs from workbook category or series label');
   const label=String(value);if(label.length>160||/[\u0000-\u001f]/.test(label))fail('Unsupported chart label');return label;
  });
 }
 async function chartProject(zip,chartPath,budget,{revisionOnly=false,literalPercentDisplay=false}={}){
  const root=await zip.xml(chartPath),chart=child(root,'chart'),plot=child(chart,'plotArea');if(root.localName!=='chartSpace'||!plot)fail('Invalid native chart');
  const group=unique(kids(plot).filter(n=>/Chart$/.test(n.localName)),'Exactly one chart type is supported');
  const groupType=group.localName;let type;
  if(groupType==='barChart'&&val(child(group,'grouping'))==='clustered')type=val(child(group,'barDir'))==='bar'?'horizontal':val(child(group,'barDir'))==='col'?'bar':null;
  if(groupType==='lineChart'&&(!child(group,'grouping')||val(child(group,'grouping'))==='standard'))type='line';
  const circular=revisionOnly&&['pieChart','doughnutChart'].includes(groupType);
  if(circular)type=groupType==='pieChart'?'pie':'donut';
  if(!type)fail('Unsupported chart type; use a standard clustered column/bar or line chart');
  if(circular?kids(plot).some(n=>/Ax$/.test(n.localName)):kids(plot,'valAx').length!==1||kids(plot,'catAx').length!==1)fail('Secondary, date or unsupported axes');
  const valueAxis=child(plot,'valAx'),catAxis=child(plot,'catAx');
  // OOXML display units change visible magnitudes without changing stored workbook values.
  // Never infer or convert units from labels/declarations, including malformed or unknown settings.
  if(all(root,'dispUnits').length)fail('Chart display units scale stored values; remove display scaling in PowerPoint before editing or refreshing this chart');
  const valueFormat=child(valueAxis,'numFmt'),literalAxis=literalPercentDisplay&&!circular?literalPercentPrecision(valueFormat):null;
  if(!circular&&!plainNumberFormat(val(valueFormat,'formatCode'))&&literalAxis===null)fail('Unsupported axis units or custom numeric formatting');
  if(child(child(valueAxis,'scaling'),'logBase'))fail('Logarithmic axes are not supported');
  if(val(child(child(valueAxis,'scaling'),'orientation'))==='maxMin'||type!=='horizontal'&&val(child(child(catAxis,'scaling'),'orientation'))==='maxMin')fail('Reversed axes are unsupported');
  const external=unique(kids(root,'externalData'),'Native chart must have one embedded workbook');
  const workbookPath=related(await relationships(zip,chartPath),chartPath,rid(external),'package');
  if(!/\.xlsx$/i.test(workbookPath))fail('Embedded workbook must be XLSX');
  const workbook=await readWorkbook(await zip.part(workbookPath,8*MiB),budget);
  const series=kids(group,'ser');if(!series.length||series.length>8)fail('One to eight data series supported');
  if(circular){
   if(series.length!==1||all(root,'extLst').length||all(root,'pivotSource').length)fail('Circular revisions require one ordinary native series with no extension data or pivot source');
   const chartNS='http://schemas.openxmlformats.org/drawingml/2006/chart';
   const strictChildren=(node,allowed,repeat=[])=>{const seen=new Set();for(const n of kids(node)){if(n.namespaceURI!==chartNS||!allowed.includes(n.localName)||seen.has(n.localName)&&!repeat.includes(n.localName))fail('Unsupported or duplicate circular chart structure');seen.add(n.localName)}};
   strictChildren(group,['varyColors','ser','dLbls','firstSliceAng',...(type==='donut'?['holeSize']:[])]);
   strictChildren(series[0],['idx','order','tx','spPr','explosion','dPt','dLbls','cat','val'],['dPt']);
   const labels=[...kids(group,'dLbls'),...kids(series[0],'dLbls')],fields=['numFmt','spPr','txPr','showLegendKey','showVal','showCatName','showSerName','showPercent','showBubbleSize','showLeaderLines','dLblPos','separator','delete'];
   if(all(root,'dLbls').length!==labels.length)fail('Unsupported nested circular chart labels');
   for(const label of labels){strictChildren(label,['dLbl',...fields],['dLbl']);for(const point of kids(label,'dLbl'))strictChildren(point,['idx',...fields]);if(all(label,'dLbl').length!==kids(label,'dLbl').length)fail('Unsupported nested circular chart labels')}
  }
  let labels=null,categoryHeader='';const names=[],columns=[],colors={},pointColors={},warnings=[];
  for(const [i,ser] of series.entries()){
   if(child(ser,'trendline')||child(ser,'errBars')||child(ser,'smooth')&&bool(ser,'smooth'))fail('Trendlines, error bars and smoothed lines are not supported');
   const label=await seriesValues(child(ser,'tx'),workbook,'label');if(label.length!==1)fail('Invalid series name range');names.push(label[0]);
   const categories=await seriesValues(child(ser,'cat'),workbook,'label'),values=await seriesValues(child(ser,'val'),workbook,'value');
   if(categories.length!==values.length||labels&&JSON.stringify(categories)!==JSON.stringify(labels))fail('Series have different category ranges');labels=categories;columns.push(values);
   const categoryRef=kids(child(ser,'cat')).find(el=>['strRef','numRef','multiLvlStrRef'].includes(el.localName));
   const candidate=await workbook.categoryHeader(child(categoryRef,'f').textContent);if(candidate&&categoryHeader&&candidate!==categoryHeader)fail('Conflicting category headers');if(candidate)categoryHeader=candidate;
   const props=child(ser,'spPr'),color=directRGB(type==='line'?child(props,'ln'):props)||directRGB(props);if(color)colors[i]=color;else if(!warnings.includes('Theme colours use Chartform defaults'))warnings.push('Theme colours use Chartform defaults');
   for(const point of kids(ser,'dPt')){const index=Number(val(child(point,'idx'))),rgb=directRGB(child(point,'spPr'));if(!Number.isInteger(index)||index<0||index>=categories.length)fail('Invalid point style index');if(rgb)pointColors[index+':'+i]=rgb;else warnings.push('Some point styles are not reproduced')}
  }
  if(circular&&(columns[0].some(v=>v===null||v<0)||!columns[0].some(v=>v>0)))fail('Circular revisions require nonnegative existing numeric values and a positive total');
  if(new Set(names.map(n=>n.toLowerCase())).size!==names.length)fail('Duplicate series names cannot be mapped safely');
  const legend=child(chart,'legend'),legendPosition=({t:'top',b:'bottom',l:'left',r:'right'})[val(child(legend,'legendPos'))]||'bottom';
  const valGrid=child(valueAxis,'majorGridlines');const grid=!!valGrid&&!child(child(child(valGrid,'spPr'),'ln'),'noFill');
  const title=paragraphs(child(chart,'title')),xTitle=paragraphs(child(catAxis,'title')),yTitle=paragraphs(child(valueAxis,'title'));
  if(title.length>150||xTitle.length>90||yTitle.length>48||[title,xTitle,yTitle].some(t=>t.includes('\n')))fail('Chart title or axis title exceeds supported one-line length');
  const bounds=child(valueAxis,'scaling'),min=val(child(bounds,'min')),max=val(child(bounds,'max'));
  if((min!==null&&min!==undefined)||(max!==null&&max!==undefined)){if(min!=null&&max!=null&&finite(min)>=finite(max))fail('Invalid axis bounds')}
  const labelNodes=[child(group,'dLbls'),...series.map(s=>child(s,'dLbls'))].filter(Boolean);
  if(labelNodes.some(x=>(circular?['showBubbleSize']:['showCatName','showSerName','showPercent','showBubbleSize']).some(key=>bool(x,key))||!circular&&kids(x,'dLbl').length||circular&&(all(x,'tx').length||all(x,'t').length||all(x,'f').length||all(x,'strCache').length||all(x,'numCache').length)))fail('Custom data labels are unsupported');
  if(circular)for(const x of labelNodes){const pointLabels=kids(x,'dLbl'),ids=new Set();for(const point of pointLabels){const raw=val(child(point,'idx')),i=Number(raw);if(!/^\d+$/.test(raw||'')||!Number.isInteger(i)||i<0||i>=labels.length||ids.has(i)||kids(point,'idx').length!==1||kids(point).some(n=>!['idx','numFmt','spPr','txPr','showLegendKey','showVal','showCatName','showSerName','showPercent','showBubbleSize','showLeaderLines','dLblPos','separator','delete'].includes(n.localName))||bool(point,'showBubbleSize'))fail('Custom data labels are unsupported');ids.add(i)}}

  const dataLabels=labelNodes.some(x=>bool(x,'showVal'));
  let literalLabels=null;
  if(literalPercentDisplay&&!circular&&dataLabels){
   const activeFormats=labelNodes.filter(x=>bool(x,'showVal')).map(x=>child(x,'numFmt')).filter(Boolean);
   const literals=activeFormats.map(literalPercentPrecision);
   // The supported source formatting is an explicit, consistent literal
   // suffix; never reinterpret genuine percentages or mixed formats.
   if(literals.some(v=>v!==null)){
    if(literals.some(v=>v===null||v!==literals[0]))fail('Mixed literal-percent label formats are unsupported');
    literalLabels=literals[0];
   }else if(activeFormats.some(x=>!plainNumberFormat(val(x,'formatCode'))))fail('Unsupported data-label numeric formatting');
  }
  const background=directRGB(child(root,'spPr'));
  if(!categoryHeader&&!xTitle)warnings.push('Category column has no workbook header; named Category');
  const header=categoryHeader||xTitle||'Category';if(names.some(n=>n.toLowerCase()===header.toLowerCase()))fail('Category and series names must be distinct');
  if(columns.some(c=>c.includes(null))&&val(child(chart,'dispBlanksAs'))&&val(child(chart,'dispBlanksAs'))!=='gap')warnings.push('Blank display mode is rebuilt; workbook blanks remain blank');
  const decimalPlaces=value=>{const [base,exp='0']=String(value).toLowerCase().split('e');return Math.max(0,(base.split('.')[1]?.length||0)-Number(exp))};
  const precision=Math.max(0,...columns.flat().filter(v=>v!==null).map(decimalPlaces));
  const decimals=Math.min(8,precision);if(precision>8)warnings.push('Chart display rounds to 8 decimals; workbook values remain unchanged');
  const project={type,title,decimals,...(literalAxis===null?{}:{literalPercentAxisDecimals:literalAxis}),...(literalLabels===null?{}:{literalPercentLabelDecimals:literalLabels}),headers:[header,...names],rows:labels.map((label,i)=>[label,...columns.map(c=>c[i])]),xTitle,yTitle,legend:!!legend,legendPosition,grid,gridHorizontal:grid,gridVertical:false,dataLabels,showXAxis:!bool(catAxis,'delete'),showYAxis:!bool(valueAxis,'delete'),points:type==='line'&&series.some(s=>val(child(child(s,'marker'),'symbol'))!=='none'),color:colors[0]||'#7f9cff',seriesColors:Object.fromEntries(Object.entries(colors).filter(([i])=>i!=='0')),pointColors,...(background?{background}:{}),...(min!=null?{valueMin:finite(min)}:{}),...(max!=null?{valueMax:finite(max)}:{})};
  return {project,warnings};
 }
 async function inspectSlide(zip,path,index,budget,root){
  const tree=child(child(root,'cSld'),'spTree');if(root.localName!=='sld'||!tree)fail('Invalid slide');
  if(!objectVisible(tree))fail('Hidden or ambiguous visibility in the slide object tree; slide left unchanged');
  const objects=kids(tree).filter(n=>!['nvGrpSpPr','grpSpPr','extLst'].includes(n.localName));
  const chartFrames=objects.filter(n=>n.localName==='graphicFrame'&&all(n,'chart').length===1);
  if(chartFrames.length!==1){const error=Error('Requires exactly one native editable chart on the slide');error.nativeFrameCount=chartFrames.length;throw error}
  const frame=chartFrames[0];
  if(!objectVisible(frame)||objects.some(n=>n.localName==='sp'&&!objectVisible(n)))fail('Hidden or ambiguous visibility on a chart or text object; slide left unchanged');
  const unsupported=objects.filter(n=>n!==frame&&n.localName!=='sp');if(unsupported.length)fail('Contains unsupported objects: '+[...new Set(unsupported.map(n=>n.localName))].join(', '));
  const rels=await relationships(zip,path),chartPath=related(rels,path,rid(all(frame,'chart')[0]),'chart');
  const {project,warnings}=await chartProject(zip,chartPath,budget);const chartBox=dimensions(frame),headings=[],footers=[];
  for(const el of objects.filter(n=>n!==frame)){
   const body=child(el,'txBody'),text=paragraphs(body),placeholder=val(all(el,'ph')[0],'type');
   if(!text)fail('Contains an unsupported non-text shape');
   if(all(body,'hlinkClick').length||all(body,'fld').length||text.includes('\n')||text.length>250)fail('Contains unsupported linked, field or multiline text');
   const props=child(el,'spPr');if(directRGB(props)||child(props,'gradFill')||child(props,'blipFill')||directRGB(child(props,'ln')))fail('Contains a styled shape rather than simple slide text');
   const box=dimensions(el);
   if(/^\s*(?:source|sources|data source|note|notes)\s*:/i.test(text)){if(text.length>112)fail('Source footnote exceeds supported length');footers.push(text);continue}
   if(placeholder==='title'||placeholder==='ctrTitle'||placeholder==='subTitle'||(box&&chartBox&&box.y+box.h/2<chartBox.y))headings.push({text,placeholder,box});
   else fail('Contains text outside supported slide heading or source footnote');
  }
  if(headings.length>2||footers.length>1)fail('Multiple unsupported headings or footnotes');
  headings.sort((a,b)=>((a.placeholder==='subTitle')-(b.placeholder==='subTitle'))||(a.box?.y??0)-(b.box?.y??0));
  if(project.title&&headings.length&&project.title!==headings[0].text)fail('Separate chart title and slide heading cannot both be represented safely');
  const title=project.title||headings[0]?.text;if(!title||title.length>150)fail('A single readable slide or chart title is required');
  const subtitle=headings[1]?.text||'';const sourceNote=footers[0]||'';
  const bg=directRGB(child(child(child(root,'cSld'),'bg'),'bgPr'));
  if(!bg&&!project.background)warnings.push('Slide background uses Chartform default');
  if(all(root,'timing').length||all(root,'transition').length)warnings.push('Animation and transitions not imported');
  for(const [id,r] of rels)if(r.type.endsWith('/notesSlide')){const notes=await zip.xml(related(rels,path,id,'notesSlide'));if(all(notes,'sp').some(el=>val(all(el,'ph')[0],'type')==='body'&&paragraphs(child(el,'txBody'))))warnings.push('Speaker notes not imported; keep the original file')}
  // Simple chart text/styles are editable; layout, fonts and master decoration
  // are reflowed into the Chartform slide canvas, not falsely claimed as copied.
  const visibility=slideVisibility(root);
  if(visibility!=='visible')warnings.push(visibility==='hidden'?'Hidden in original slideshow; imported as skipped':'Invalid slide visibility; imported as skipped for safety');
  return {index,title,project:{...project,title,subtitle,background:bg||project.background||'#ffffff',source:'Imported native PowerPoint chart',sourceNote,importPptxSourceCredit:!!sourceNote,sourceLinks:[],link:'',skipPresentation:visibility!=='visible'},warnings};
 }
 async function inspect(file,{visibleOnly=false}={}){
  if(!file||!/(?:\.pptx)$/i.test(file.name)||file.size>25*MiB)fail('Choose a PPTX file up to 25 MB');
  const zip=archive(new Uint8Array(await file.arrayBuffer()));
  if([...zip.entries.keys()].some(n=>/vbaProject|^ppt\/activeX\//i.test(n)))fail('Macro or ActiveX presentation is unsupported');
  const path='ppt/presentation.xml',manifest=await zip.xml(path),links=await relationships(zip,path),ids=kids(child(manifest,'sldIdLst'),'sldId');
  if(manifest.localName!=='presentation'||!ids.length||ids.length>30)fail('Use a presentation with 1–30 slides');
  const slides=[];const seen=new Set(),budget={remaining:24*MiB};
  for(const [i,id] of ids.entries()){
   const slidePath=related(links,path,rid(id),'slide');if(seen.has(slidePath))fail('Duplicate slide relationship');seen.add(slidePath);
   try{const root=await zip.xml(slidePath);if(visibleOnly&&!slideVisible(root)){slides.push({index:i+1,error:slideVisibility(root)==='hidden'?'Hidden in original slideshow; kept unchanged':'Invalid slide visibility; kept unchanged for safety'});continue}slides.push(await inspectSlide(zip,slidePath,i+1,budget,root))}catch(error){slides.push({index:i+1,error:String(error.message||error).slice(0,300),...(Number.isSafeInteger(error.nativeFrameCount)?{nativeFrameCount:error.nativeFrameCount}:{})})}
  }
  return {name:file.name.slice(0,200),slides};
 }
 if(typeof document==='undefined'){module.exports={archive,range,safePart,crc32,inspect,chartProject,slideVisible,slideVisibility,objectVisible,relationships,related};return}
 const importMode=new URLSearchParams(location.search).get('import')==='pptx';
 function openTab(){const url=new URL(location.href);url.search='';url.searchParams.set('import','pptx');url.hash='studio';window.open(url.href,'_blank','noopener,noreferrer')}
 function open(){
  if(!importMode){openTab();return}
  if(document.querySelector('#pptxImport'))return;
  const dialog=document.createElement('dialog');dialog.id='pptxImport';dialog.setAttribute('aria-label','Import editable PowerPoint charts');
  dialog.innerHTML=`<style>
  #pptxImport{box-sizing:border-box;width:min(720px,94vw);max-height:90dvh;padding:22px;color:#fafafa;background:#19191d;border:1px solid #404046;border-radius:18px;overflow:hidden;box-shadow:0 24px 70px #0008}#pptxImport[open]{display:flex;flex-direction:column}#pptxImport .piBody{min-height:0;overflow:auto;scroll-padding-block:8px;overscroll-behavior:contain;padding:2px 3px}#pptxImport::backdrop{background:#0008}#pptxImport header,#pptxImport footer{display:flex;align-items:center;justify-content:space-between;gap:9px;flex-wrap:wrap;flex-shrink:0}#pptxImport header{flex-wrap:nowrap}#pptxImport h2{margin:0;font-size:19px;min-width:0}#pptxImport header button{flex:0 0 auto}#pptxImport p,#pptxImport small{font-size:13px;line-height:1.45;color:#c6c3d0;overflow-wrap:anywhere}#pptxImport input[type=file]{width:100%;margin:8px 0;box-sizing:border-box}#pptxImport button{min-height:36px;padding:7px 13px;border:1px solid #46464e;border-radius:9px;background:#2a2a31;color:#eee;font:inherit;font-size:13px}#pptxImport button[data-apply]{background:#e6deff;color:#17131d}#pptxImport button:disabled{opacity:.45}#pptxImport .piList{display:grid;gap:8px}#pptxImport article{background:#24242a;border:1px solid #383840;padding:12px;border-radius:10px;overflow-wrap:anywhere}#pptxImport article label,#pptxImport .piAck{display:flex;align-items:flex-start;gap:8px;font-size:13px;font-weight:600;min-height:24px;cursor:pointer}#pptxImport input[type=checkbox]{width:18px;height:18px;flex:0 0 auto;margin:2px 0}#pptxImport article small{display:block;margin-top:6px}#pptxImport details{margin-top:8px;font-size:12px}#pptxImport summary{cursor:pointer;color:#e6deff}#pptxImport .piTable{max-height:200px;overflow:auto;margin-top:6px}#pptxImport table{width:100%;border-collapse:collapse;font-size:12px}#pptxImport :is(th,td){padding:5px 7px;text-align:left;border-bottom:1px solid #454550;white-space:nowrap}#pptxImport th{position:sticky;top:0;background:#2a2a31}#pptxImport td:not(:first-child),#pptxImport th:not(:first-child){text-align:right}#pptxImport .piWarn{color:#e5c497}#pptxImport .piAck{margin-top:12px;font-weight:400;line-height:1.4}#pptxImport footer{background:#19191d;padding:12px 0 2px;margin-top:12px;border-top:1px solid #383840;justify-content:flex-end}#pptxImport :is(button,summary,input):focus-visible{outline:2px solid #e6deff;outline-offset:2px}#pptxImport [hidden]{display:none!important}@media(max-height:500px){#pptxImport{padding:12px}#pptxImport footer{padding-top:6px;margin-top:6px}}
  </style><header><h2>Import PowerPoint charts</h2><button data-close aria-label="Close">×</button></header><div class="piBody"><p>Local import of one native column, bar or line chart per slide with embedded XLSX data. Original file stays untouched. Layouts are rebuilt; masters, complex graphics and styling are not copied. Download the new project to keep it.</p><p><button type="button" data-deck>Import entire deck</button> <button type="button" data-dashboard>Import a two-chart dashboard</button></p><input type="file" accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation" aria-label="PowerPoint file"><p role="status">Choose a PPTX to inspect supported slides (25 MB, 30 slides max).</p><div class="piList"></div><label class="piAck" hidden><input type="checkbox" data-ack><span>I understand this imports selected chart slides only, not the original deck or all its styling.</span></label></div><footer><button data-close-bottom>Cancel</button><button data-apply disabled>Import selected slides</button></footer>`;
  document.body.append(dialog);dialog.querySelector('[data-deck]').onclick=()=>window.PptxDeckImport.open(dialog);dialog.querySelector('[data-dashboard]').onclick=()=>{if(window.PptxDashboardImportUI)window.PptxDashboardImportUI.open(dialog);};const file=dialog.querySelector('input[type=file]'),status=dialog.querySelector('[role=status]'),list=dialog.querySelector('.piList'),ack=dialog.querySelector('[data-ack]'),apply=dialog.querySelector('[data-apply]');let result=null,token=0;
  const close=()=>dialog.close();dialog.querySelector('[data-close]').onclick=dialog.querySelector('[data-close-bottom]').onclick=close;dialog.onclose=()=>{token++;dialog.remove()};
  function selected(){return [...list.querySelectorAll('[data-slide-index]:checked')].map(n=>Number(n.dataset.slideIndex))}
  function sync(){apply.disabled=!result||!ack.checked||!selected().length;if(result)status.textContent=selected().length+' of '+result.slides.length+' slides selected · '+result.slides.filter(s=>s.error).length+' unsupported'}
  file.onchange=async()=>{
   const chosen=file.files[0],id=++token;result=null;list.replaceChildren();ack.checked=false;ack.parentElement.hidden=true;apply.disabled=true;if(!chosen)return;
   status.textContent='Inspecting slide and embedded workbook data…';
   try{const preview=await inspect(chosen);if(id!==token||!dialog.open)return;result=preview;
    for(const slide of result.slides){const card=document.createElement('article'),label=document.createElement('label');
     if(slide.error){label.textContent='Slide '+slide.index+' · Unsupported';const detail=document.createElement('small');detail.className='piWarn';detail.textContent=slide.error;card.append(label,detail)}
     else{const check=document.createElement('input');check.type='checkbox';check.checked=true;check.dataset.slideIndex=slide.index;check.onchange=sync;label.append(check,document.createTextNode('Slide '+slide.index+' · '+slide.title));card.append(label);
      const detail=document.createElement('small');detail.textContent=slide.project.type+' · '+slide.project.rows.length+' categories · '+(slide.project.headers.length-1)+' series · Workbook values verified';card.append(detail);
      const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Preview all data';details.append(summary);
      // Render the full table only on demand, rather than allocating up to
      // 135,000 cells before the user has opened a single preview.
      details.ontoggle=()=>{if(!details.open||details.querySelector('table'))return;
       const scroll=document.createElement('div'),table=document.createElement('table'),head=document.createElement('thead'),body=document.createElement('tbody');scroll.className='piTable';
       const tr=document.createElement('tr');for(const value of slide.project.headers){const th=document.createElement('th');th.scope='col';th.textContent=value;tr.append(th)}head.append(tr);
       for(const row of slide.project.rows){const line=document.createElement('tr');for(const value of row){const td=document.createElement('td');td.textContent=value===null?'(blank)':String(value);line.append(td)}body.append(line)}
       table.append(head,body);scroll.append(table);details.append(scroll);
      };card.append(details);
      if(slide.project.sourceNote||slide.project.xTitle||slide.project.yTitle){const metadata=document.createElement('small');metadata.textContent=[slide.project.xTitle,slide.project.yTitle,slide.project.sourceNote].filter(Boolean).join(' · ');card.append(metadata)}
      if(slide.warnings.length){const warn=document.createElement('small');warn.className='piWarn';warn.textContent=[...new Set(slide.warnings)].join(' · ');card.append(warn)}
     }list.append(card);
    }ack.parentElement.hidden=!result.slides.some(s=>!s.error);sync();
   }catch(error){if(id===token)status.textContent=error.message}
  };ack.onchange=sync;
  apply.onclick=()=>{
   if(!result||!ack.checked||!prepareSlideChange())return;
   // A subsequent import opens another isolated tab rather than replacing this one.
   if(recoveredStudio||window.ChartformDeck.getSlideCount()!==1||state.title!==freshStudioProject().title){status.textContent='Open Import PowerPoint again in a new tab to keep current edits.';return}
   const choices=new Set(selected()),name=result.name.replace(/\.pptx$/i,'').slice(0,100),projects=result.slides.filter(s=>!s.error&&choices.has(s.index)).map(s=>({...structuredClone(initial),...structuredClone(s.project),projectName:name}));
   if(!projects.length)return;
   try{for(const project of projects){if(!recoverableProject(project))fail('Imported chart is not editable in Studio');svg(-1,project)}
    openDeckProject({...projects[0],...(projects.length>1?{deck:{active:0,slides:[null,...projects.slice(1)]}}:{})});close();notice('Imported '+projects.length+' editable chart slide'+(projects.length===1?'':'s')+'. Original file unchanged.');
   }catch(error){status.textContent=error.message}
  };dialog.showModal();file.focus();
 }
 window.PptxImport={open:openTab,inspect,archive,range,safePart,chartProject,slideVisible,slideVisibility,objectVisible,relationships,related};
 if(importMode&&!recoveredStudio&&location.hash==='#studio')open();
})();
