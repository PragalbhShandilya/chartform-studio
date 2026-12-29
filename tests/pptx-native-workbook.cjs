// Pure in-memory OOXML patch regression. Python stdlib provides a test-only
// DOM adapter for Node; browser production uses the standard DOMParser.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{spawnSync}=require('node:child_process');
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/qv8AAAAASUVORK5CYII=';
const script=`import sys,json,io,xml.etree.ElementTree as E
try:
 parser=E.iterparse(io.BytesIO(sys.stdin.buffer.read()),events=('start','end','start-ns'))
 scopes={}; stack=[]; pending={}
 for event,el in parser:
  if event=='start-ns': pending[el[0]]=el[1]
  elif event=='start':
   scope={**(stack[-1] if stack else {}),**pending}; pending={}; scopes[id(el)]=scope; stack.append(scope)
  elif event=='end': stack.pop()
 root=parser.root
 def conv(el):
  return {'namespaces':scopes[id(el)],'tag':el.tag,'attributes':dict(el.attrib),'text':el.text or '','tail':el.tail or '','children':[conv(c) for c in list(el)]}
 print(json.dumps(conv(root),ensure_ascii=False))
except Exception as e:
 print(json.dumps({'error':str(e)}))`;
function split(name){const m=name.match(/^\{([^}]+)\}(.*)$/);return m?{namespaceURI:m[1],localName:m[2]}:{namespaceURI:null,localName:name}}
class Node{constructor(data){Object.assign(this,split(data.tag));this.tagName=this.localName;this.namespaces=data.namespaces;this.attributes=Object.entries(data.attributes).map(([name,value])=>({...split(name),value}));this.children=data.children.map(child=>new Node(child));this._text=data.text;this._tail=data.tail;for(const c of this.children)c.parentElement=this}lookupNamespaceURI(prefix){return this.namespaces[prefix]??null}getAttribute(key){return this.attributes.find(a=>a.namespaceURI===null&&a.localName===key)?.value??null}get textContent(){return this._text+this.children.map(c=>c.textContent+c._tail).join('')}getElementsByTagNameNS(ns,name){return this.children.flatMap(c=>[...(c.localName===name&&(ns==='*'||c.namespaceURI===ns)?[c]:[]),...c.getElementsByTagNameNS(ns,name)])}getElementsByTagName(name){return this.getElementsByTagNameNS('*',name)}}
global.DOMParser=class{parseFromString(xml){const result=spawnSync('python3',['-c',script],{input:xml,encoding:'utf8',maxBuffer:16*1024*1024});if(result.error)throw result.error;const data=JSON.parse(result.stdout);if(data.error)return {getElementsByTagName:()=>[{}],getElementsByTagNameNS:()=>[{}]};const root=new Node(data);return {documentElement:root,getElementsByTagName:name=>[...(root.localName===name?[root]:[]),...root.getElementsByTagName(name)],getElementsByTagNameNS:(ns,name)=>[...(root.localName===name&&(ns==='*'||root.namespaceURI===ns)?[root]:[]),...root.getElementsByTagNameNS(ns,name)]}}};
const Import=require('../pptx-import.js'),Revision=require('../pptx-revise.js');
const c=vm.createContext({ArrayBuffer,Blob,Uint8Array,TextEncoder,TextDecoder,atob,btoa,console,setTimeout,clearTimeout});c.window=c;c.navigator={userAgent:''};c.document={createElement(){return {remove(){}}},head:{append(){}}};try{vm.runInContext(fs.readFileSync('vendor/pptxgen.bundle.js','utf8'),c)}catch(e){console.error(e.message);process.exit(1)}const Zip=c.JSZip;
const asFile=(bytes,name='synthetic.pptx')=>new File([bytes],name,{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'});
const zip=async bytes=>Zip.loadAsync(bytes),names=z=>Object.keys(z.files).sort(),read=(z,n)=>z.file(n).async('uint8array');
async function bytesIdenticalExcept(a,b,changed){const x=await zip(a),y=await zip(b);assert.deepEqual(names(x),names(y));for(const n of names(x)){if(x.files[n].dir)continue;if(changed.includes(n))assert.notDeepEqual(Buffer.from(await read(x,n)),Buffer.from(await read(y,n)),n+' should change');else assert.deepEqual(Buffer.from(await read(x,n)),Buffer.from(await read(y,n)),n+' must stay byte-identical')}}
async function mutate(bytes,fn){const z=await zip(bytes);await fn(z);return z.generateAsync({type:'uint8array',compression:'DEFLATE'})}
const Workbook=require('../pptx-native-workbook.js');
const S='http://schemas.openxmlformats.org/spreadsheetml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',P='http://schemas.openxmlformats.org/package/2006/relationships',T='http://schemas.openxmlformats.org/package/2006/content-types',CT='application/vnd.openxmlformats-officedocument.spreadsheetml.';
const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
const stringCell=(address,value)=>'<c r="'+address+'" t="inlineStr"><is><t>'+esc(value)+'</t></is></c>';
const numberCell=(address,value,style='')=>'<c r="'+address+'"'+style+'><v>'+value+'</v></c>';
const row=(n,cells)=>'<row r="'+n+'">'+cells.join('')+'</row>';
const worksheet=(rows,dimension='A1:B4',extra='')=>'<worksheet xmlns="'+S+'"><dimension ref="'+dimension+'"/><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetData>'+rows.join('')+'</sheetData>'+extra+'</worksheet>';
const baselineRows=[row(1,['<c r="A1" t="s"><v>0</v></c>','<c r="B1" t="s"><v>1</v></c>']),row(2,[stringCell('A2','Mar'),numberCell('B2','0')]),row(3,['<c r="A3" t="s"><v>2</v></c>',numberCell('B3','7.0e0')]),row(4,[stringCell('A4','Jan'),numberCell('B4','20')])];
async function makeWorkbook(){
 const z=new Zip();
 const types={ '/xl/workbook.xml':CT+'sheet.main+xml','/xl/worksheets/sheet1.xml':CT+'worksheet+xml','/xl/worksheets/sheet2.xml':CT+'worksheet+xml','/xl/styles.xml':CT+'styles+xml','/xl/sharedStrings.xml':CT+'sharedStrings+xml'};
 z.file('[Content_Types].xml','<Types xmlns="'+T+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+Object.entries(types).map(([n,t])=>'<Override PartName="'+n+'" ContentType="'+t+'"/>').join('')+'</Types>');
 z.file('_rels/.rels','<Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
 z.file('xl/workbook.xml','<workbook xmlns="'+S+'" xmlns:r="'+R+'"><workbookPr date1904="0"/><sheets><sheet name="Monthly data" sheetId="1" r:id="rId1"/><sheet name="Hidden control" sheetId="2" state="hidden" r:id="rId2"/></sheets><calcPr calcId="191029"/></workbook>');
 z.file('xl/_rels/workbook.xml.rels','<Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+R+'/worksheet" Target="/xl/worksheets/sheet2.xml"/><Relationship Id="rId3" Type="'+R+'/styles" Target="styles.xml"/><Relationship Id="rId4" Type="'+R+'/sharedStrings" Target="sharedStrings.xml"/></Relationships>');
 z.file('xl/styles.xml','<styleSheet xmlns="'+S+'"><fonts count="1"><font/></fonts><fills count="1"><fill/></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="9" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
 z.file('xl/sharedStrings.xml','<sst xmlns="'+S+'" count="3" uniqueCount="3"><si><t>Region</t></si><si><t>Actual USDm</t></si><si><t>Feb</t></si></sst>');
 z.file('xl/worksheets/sheet1.xml',worksheet(baselineRows));
 // A nonselected hidden worksheet is deliberately never read; it cannot
 // be selected even if its contents appear otherwise valid.
 z.file('xl/worksheets/sheet2.xml','<notAWorksheet/>');
 return z.generateAsync({type:'uint8array',compression:'DEFLATE'});
}
const asXlsx=bytes=>new File([bytes],'input.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
async function editXlsx(bytes,part,transform){return mutate(bytes,async z=>{const old=await z.file(part).async('string'),next=transform(old);assert.notEqual(next,old);z.file(part,next)})}
async function main(){
 const g=new c.PptxGenJS();g.layout='LAYOUT_WIDE';
 const slide=g.addSlide();slide.addText('Revenue by quarter',{x:.4,y:.2,w:10,h:.5,fontSize:24});slide.addText('Source: Prior verified revenue data',{x:.4,y:.85,w:10,h:.3,fontSize:14});slide.addChart('bar',[{name:'Revenue',labels:['Jan','Feb','Mar'],values:[20,8,0]},{name:'Plan',labels:['Jan','Feb','Mar'],values:[30,40,50]}],{x:.4,y:1.3,w:12,h:5,barDir:'col',barGrouping:'clustered',showLegend:true,legendPos:'r',chartColors:['3366AA','449988'],valAxisMinVal:0,valAxisMaxVal:100});
 const other=g.addSlide();other.hidden=true;other.addText('Unchanged',{x:.4,y:.4,w:10,h:.5});other.addImage({data:'data:image/png;base64,'+png,x:1,y:2,w:1,h:1});
 const deckBytes=new Uint8Array(await g.write({outputType:'uint8array',compression:true})),deck=asFile(deckBytes),plan=await Revision.preview(deck,1),series=plan.series[0];
 const mapping={seriesId:series.id,seriesName:series.name,formula:series.formula,sourceKey:'Region',sourceMetric:'Actual USDm',chartUnit:'USD millions',sourceUnit:'USD millions',chartPeriod:'2026',sourcePeriod:'2026'};
 const raw=await makeWorkbook(),source=asXlsx(raw),saved=Buffer.from(raw),started=performance.now(),catalog=await Workbook.inspect(source);
 assert(catalog.sourceSHA256.match(/^[a-f0-9]{64}$/));assert.equal(catalog.sheets.length,2);assert.equal(catalog.sheets[1].selectable,false);
 const selected=catalog.sheets[0];assert.equal(selected.name,'Monthly data');assert.equal(selected.part,'xl/worksheets/sheet1.xml');await assert.rejects(()=>Workbook.readSelected(source,catalog.sheets[1]),/visible worksheet/);
 const table=await Workbook.readSelected(source,selected);assert.deepEqual(table.headers,['Region','Actual USDm']);assert.deepEqual(table.rows,[['Mar','0'],['Feb','7.0e0'],['Jan','20']]);assert.deepEqual(table.types,[['text','numeric'],['text','numeric'],['text','numeric']]);
 const p=await Workbook.preview(plan,source,selected,mapping);assert.equal(p.sourceSHA256,catalog.sourceSHA256);assert.equal(p.sourceProposal.candidates[0].raw,'7.0e0');assert.deepEqual(p.sourceProposal.summary,{matched:3,changed:1,unchanged:2});assert.equal(p.sourceProposal.candidates[0].checked,false);assert.equal(p.sourceProposal.candidates[0].sourceRecord,3);
 const staged=await Workbook.stageSelection(plan,source,selected,mapping,p,['row-1']);assert.deepEqual(staged.change.edits,[{rowIndex:1,expected:8,value:7}]);console.log('XLSX inspect/read/preview/stage '+(performance.now()-started).toFixed(2)+' ms for '+raw.length+' compressed bytes.');
 const revised=await Revision.revise(deck,staged,{JSZip:Zip}),newBytes=new Uint8Array(await revised.file.arrayBuffer());
 await bytesIdenticalExcept(deckBytes,newBytes,[plan.identity.chartPart,plan.identity.workbookPart]);const after=await Revision.preview(asFile(newBytes),1);assert.deepEqual(after.series[0].values,[20,7,0]);assert.deepEqual(after.series[1].values,[30,40,50]);assert.deepEqual(Buffer.from(new Uint8Array(await source.arrayBuffer())),saved);assert.deepEqual(Buffer.from(new Uint8Array(await deck.arrayBuffer())),Buffer.from(deckBytes));
 const explicitFalse=asXlsx(await editXlsx(raw,'xl/worksheets/sheet1.xml',s=>s.replace('</worksheet>','<sheetFormatPr zeroHeight="0"/><sheetPr filterMode="false"/></worksheet>'))),falseSel=(await Workbook.inspect(explicitFalse)).sheets[0];assert.deepEqual((await Workbook.readSelected(explicitFalse,falseSel)).rows,table.rows);
 const a=await zip(deckBytes),b=await zip(newBytes);await bytesIdenticalExcept(await read(a,plan.identity.workbookPart),await read(b,plan.identity.workbookPart),['xl/worksheets/sheet1.xml']);
 const sheet='xl/worksheets/sheet1.xml';
 // Exact shared source ambiguity guards (all local synthetic XML).
 const strictSourceCases=[
  ['qualified row hidden',sheet,s=>s.replace('<row r="3"','<row xmlns:q="urn:qa" q:hidden="1" r="3"')],
  ['duplicate qualified row hidden',sheet,s=>s.replace('<row r="3"','<row xmlns:q="urn:qa" hidden="0" q:hidden="1" r="3"')],
  ['case-only row Hidden',sheet,s=>s.replace('<row r="3"','<row Hidden="0" r="3"')],
  ['zero-height row',sheet,s=>s.replace('<row r="3"','<row ht="0" customHeight="1" r="3"')],
  ['invalid row height',sheet,s=>s.replace('<row r="3"','<row ht="-1" r="3"')],
  ['collapsed row',sheet,s=>s.replace('<row r="3"','<row collapsed="1" r="3"')],
  ['qualified row style',sheet,s=>s.replace('<row r="3"','<row xmlns:q="urn:qa" q:s="1" r="3"')],
  ['qualified numeric cell style',sheet,s=>s.replace('<c r="B3"','<c xmlns:q="urn:qa" q:s="999" r="B3"')],
  ['qualified numeric cell style99',sheet,s=>s.replace('<c r="B3"','<c xmlns:q="urn:qa" q:s="99" r="B3"')],
  ['nested row and cell outside sheetData',sheet,s=>s.replace('</worksheet>','<sheetPr><row r="3"><c r="B3"><v>999</v></c></row></sheetPr></worksheet>')],
  ['nested column outside cols',sheet,s=>s.replace('</worksheet>','<sheetPr><col min="1" max="1" hidden="1"/></sheetPr></worksheet>')],
  ['nested sheet outside sheet list','xl/workbook.xml',s=>s.replace('</workbook>','<bookViews><sheet name="Other" sheetId="99" r:id="rId99"/></bookViews></workbook>')],
  ['nested XF outside style list','xl/styles.xml',s=>s.replace('<fonts count="1"><font/>','<fonts count="1"><font><xf numFmtId="0"/></font>')],
  ['qualified cell type',sheet,s=>s.replace('<c r="B3"','<c xmlns:q="urn:qa" q:t="b" r="B3"')],
  ['qualified raw identity',sheet,s=>s.replace('<c r="B3"','<c xmlns:q="urn:qa" q:r="C3" r="B3"')],
  ['qualified numeric leaf metadata',sheet,s=>s.replace('<v>7.0e0</v>','<v xmlns:q="urn:qa" q:meta="1">7.0e0</v>')],
  ['nested numeric value metadata',sheet,s=>s.replace('<v>7.0e0</v>','<v><q:extra xmlns:q="urn:qa">7.0e0</q:extra></v>')],
  ['qualified inline string metadata',sheet,s=>s.replace('<t>Mar</t>','<t xmlns:q="urn:qa" q:meta="0">Mar</t>')],
  ['qualified default hidden rows',sheet,s=>s.replace('</worksheet>','<sheetFormatPr xmlns:q="urn:qa" q:zeroHeight="1"/></worksheet>')],
  ['zero default row height',sheet,s=>s.replace('</worksheet>','<sheetFormatPr defaultRowHeight="0"/></worksheet>')],
  ['qualified filtering',sheet,s=>s.replace('</worksheet>','<sheetPr xmlns:q="urn:qa" q:filterMode="1"/></worksheet>')],
  ['qualified hidden column',sheet,s=>s.replace('</worksheet>','<cols><col xmlns:q="urn:qa" q:hidden="1" min="1" max="1"/></cols></worksheet>')],
  ['overlapping columns',sheet,s=>s.replace('</worksheet>','<cols><col min="1" max="2"/><col min="2" max="3"/></cols></worksheet>')],
  ['qualified column style',sheet,s=>s.replace('</worksheet>','<cols><col xmlns:q="urn:qa" q:style="1" min="1" max="1"/></cols></worksheet>')],
  ['qualified shared string leaf','xl/sharedStrings.xml',s=>s.replace('<t>Feb</t>','<t xmlns:q="urn:qa" q:meta="1">Feb</t>')],
  ['qualified General XF','xl/styles.xml',s=>s.replace('<xf numFmtId="0" fontId="0"','<xf xmlns:q="urn:qa" q:numFmtId="9" numFmtId="0" fontId="0"')],
  ['case-only General XF','xl/styles.xml',s=>s.replace('<xf numFmtId="0" fontId="0"','<xf NumFmtId="9" numFmtId="0" fontId="0"')],
  ['malformed General XF boolean','xl/styles.xml',s=>s.replace('xfId="0"/>','xfId="0" applyNumberFormat="maybe"/>')],
  ['qualified source sheet state','xl/workbook.xml',s=>s.replace('<sheet name="Monthly data"','<sheet xmlns:q="urn:qa" q:state="veryHidden" name="Monthly data"')],
  ['case-only state','xl/workbook.xml',s=>s.replace('<sheet name="Monthly data"','<sheet State="visible" name="Monthly data"')],
  ['duplicate relationship ID qualifier','xl/workbook.xml',s=>s.replace('<sheet name="Monthly data"','<sheet xmlns:q="urn:qa" q:id="rId2" name="Monthly data"')],
 ];
 for(const [name,part,mutation] of strictSourceCases){const file=asXlsx(await editXlsx(raw,part,s=>{const next=mutation(s);assert.notEqual(next,s,name);return next}));const read=async()=>{const selected=(await Workbook.inspect(file)).sheets[0];return Workbook.readSelectedGeneral(file,selected)};await assert.rejects(read,undefined,name);if(['qualified row hidden','zero-height row','qualified numeric cell style','qualified source sheet state','qualified General XF'].includes(name)){const preview=async()=>Workbook.preview(plan,file,(await Workbook.inspect(file)).sheets[0],mapping);await assert.rejects(preview,undefined,name+' ordinary preview')}}
 const ordinaryMetadata=asXlsx(await editXlsx(raw,sheet,s=>s.replace('<worksheet ','<worksheet xmlns:x14ac="http://schemas.microsoft.com/office/spreadsheetml/2009/9/ac" ').replace('<row r="3"','<row r="3" spans="1:2" ht="16.25" customHeight="1" hidden="0" x14ac:dyDescent="0.25"').replace('<t>Mar</t>','<t xml:space="preserve">Mar</t>').replace('</worksheet>','<sheetFormatPr baseColWidth="10" defaultRowHeight="16" defaultColWidth="9.5" x14ac:dyDescent="0.25"/><cols><col min="1" max="1" width="12.5" hidden="false" customWidth="1" style="0"/></cols></worksheet>'))),ordinarySel=(await Workbook.inspect(ordinaryMetadata)).sheets[0];assert.deepEqual((await Workbook.readSelectedGeneral(ordinaryMetadata,ordinarySel)).rows,table.rows);assert.deepEqual((await Workbook.readSelected(ordinaryMetadata,ordinarySel)).rows,table.rows);
 await assert.rejects(()=>Workbook.inspect({name:'mutated.xlsx',size:raw.length+1,arrayBuffer:()=>Uint8Array.from(raw).buffer}),/byte size changed/);
 console.log('Shared source strict physical/visibility/style guards PASS: '+strictSourceCases.length+' malformed variants, explicit ordinary Excel row/column flags retained');
 for(const [mutator,re] of [
  [s=>s.replace('<v>7.0e0</v>','<f>1+6</f><v>7</v>'),/Formula cells/],
  [s=>s.replace('7.0e0','7.000000000000001'),/15 significant/],
  [s=>s.replace('7.0e0','3e-324'),/normal range/],
  [s=>s.replace('7.0e0','7%'),/exact finite/],
  [s=>s.replace('r="B3"','r="B3" s="1"'),/General numeric/],
  [s=>s.replace('r="B3"','r="B3" t="d"'),/cell type/],
  [s=>s.replace('r="B3"','r="B3" t="b"'),/cell type/],
  [s=>s.replace('r="B3"','r="B3" t="str"'),/cell type/],
 [s=>s.replace('r="B3"','r="B3" t=""'),/cell type/],
  [s=>s.replace('r="B3"','r="B3" s="99"'),/Ambiguous inherited/],
  [s=>s.replace('r="B3"','r="A3"'),/identity/],
  [s=>s.replace('r="3"','r="4"'),/row/],
  [s=>s.replace('r="3"','r="3" hidden="1"'),/Hidden|hidden/],
  [s=>s.replace('A1:B4','A1:B5'),/dimension/],
  [s=>s.replace('</worksheet>','<mergeCells count="1"><mergeCell ref="A2:B2"/></mergeCells></worksheet>'),/Merged/],
  [s=>s.replace('</worksheet>','<cols><col min="1" max="1" hidden="1"/></cols></worksheet>'),/Hidden/],
 [s=>s.replace('</worksheet>','<sheetFormatPr zeroHeight="1"/></worksheet>'),/Hidden/],
 [s=>s.replace('</worksheet>','<sheetPr filterMode="1"/></worksheet>'),/filtered/],
 [s=>s.replace('</worksheet>','<sheetPr filterMode=""/></worksheet>'),/ambiguously/],
 [s=>s.replace('</worksheet>','<sheetFormatPr zeroHeight="maybe"/></worksheet>'),/ambiguously/],
 [s=>s.replace('</worksheet>','<cols><col min="1" max="1" width="bad"/></cols></worksheet>'),/Hidden/],
  [s=>s.replace('<c r="B3"><v>7.0e0</v></c>',stringCell('B3','7')),/numeric metric/],
  [s=>s.replace('<c r="A3" t="s"><v>2</v></c>',numberCell('A3','2')),/text category/],
  [s=>s.replace('<c r="A3" t="s"><v>2</v></c>',stringCell('A3','Feb\u200f')),/formula-like|invalid or untrimmed/],
  [s=>s.replace('<c r="A3" t="s"><v>2</v></c>',stringCell('A3','Jan')),/duplicate/],
  [s=>s.replace('<c r="A3" t="s"><v>2</v></c>',stringCell('A3','Ｆｅｂ')),/nearly matches/],
  [s=>s.replace('<c r="A3" t="s"><v>2</v></c>',stringCell('A3','=Feb')),/formula-like/],
  [s=>s.replace('<c r="A3" t="s"><v>2</v>', '<c r="A3" t="s"><v>99</v>'),/shared string/],
  [s=>s.replace('<c r="B3"><v>7.0e0</v></c>',''),/rectangular/],
 ]){
  const f=asXlsx(await editXlsx(raw,sheet,mutator)),sel=(await Workbook.inspect(f)).sheets[0];await assert.rejects(()=>Workbook.preview(plan,f,sel,mapping),re);
 }
 for(const [part,mutator,re] of [
  ['xl/workbook.xml',s=>s.replace('date1904="0"','date1904="1"'),/1904/],
  ['xl/workbook.xml',s=>s.replace('Hidden control','Ｍｏｎｔｈｌｙ data'),/ambiguous/],
  ['xl/workbook.xml',s=>s.replace('sheetId="2"','sheetId="1"'),/ambiguous/],
  ['xl/workbook.xml',s=>s.replace('state="hidden"','state=""'),/ambiguous/],
  ['xl/workbook.xml',s=>s.replace('</workbook>','<externalReferences/></workbook>'),/unsupported/i],
  ['xl/_rels/workbook.xml.rels',s=>s.replace('Id="rId2"','Id="rId1"'),/duplicate/],
  ['xl/_rels/workbook.xml.rels',s=>s.replace('Target="worksheets/sheet1.xml"','Target="../xl/worksheets/sheet1.xml"'),/malformed|unsafe/i],
  ['xl/_rels/workbook.xml.rels',s=>s.replace('Target="worksheets/sheet1.xml"','TargetMode="External" Target="https://example.invalid/sheet.xml"'),/External/],
  ['xl/_rels/workbook.xml.rels',s=>s.replace('Target="/xl/worksheets/sheet2.xml"','Target="/xl/worksheets/sheet1.xml"'),/shared|duplicate/],
  ['xl/_rels/workbook.xml.rels',s=>s.replace('Target="worksheets/sheet1.xml"','Target="worksheets/missing.xml"'),/Missing/],
  ['_rels/.rels',s=>s.replace('Target="xl/workbook.xml"','TargetMode="External" Target="https://example.invalid"'),/External/],
  ['[Content_Types].xml',s=>s.replace('</Types>','<Override PartName="/xl/workbook.xml" ContentType="'+CT+'sheet.main+xml"/></Types>'),/duplicate/],
 ])await assert.rejects(async()=>Workbook.inspect(asXlsx(await editXlsx(raw,part,mutator))),re);
 for(const path of ['xl/vbaProject.bin','xl/externalLinks/externalLink1.xml','xl/calcChain.xml','XL/workbook.xml']){
  const f=asXlsx(await mutate(raw,z=>z.file(path,'unsupported')));await assert.rejects(()=>Workbook.inspect(f),/Unsupported workbook parts|ambiguous workbook archive/);
 }
 // Strict metadata forms observed in a real blank Mac Excel values-only file.
 const excelBookMetadata='<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice xmlns:x15="http://schemas.microsoft.com/office/spreadsheetml/2010/11/main" Requires="x15"><x15ac:absPath xmlns:x15ac="http://schemas.microsoft.com/office/spreadsheetml/2010/11/ac" url="/synthetic/"/></mc:Choice></mc:AlternateContent><xr:revisionPtr xmlns:xr="http://schemas.microsoft.com/office/spreadsheetml/2014/revision" xmlns:xr6="http://schemas.microsoft.com/office/spreadsheetml/2016/revision6" xmlns:xr10="http://schemas.microsoft.com/office/spreadsheetml/2016/revision10" revIDLastSave="0" documentId="8_{00000000-0000-0000-0000-000000000000}" xr6:coauthVersionLast="47" xr6:coauthVersionMax="47" xr10:uidLastSave="{00000000-0000-0000-0000-000000000000}"/><extLst><ext uri="{140A7094-0E35-4892-8432-C4D2E57EDEB5}"><x15:workbookPr xmlns:x15="http://schemas.microsoft.com/office/spreadsheetml/2010/11/main" chartTrackingRefBase="1"/></ext><ext uri="{B58B0392-4F1F-4190-BB64-5DF3571DCE5F}"><cf:calcFeatures xmlns:cf="http://schemas.microsoft.com/office/spreadsheetml/2018/calcfeatures"><cf:feature name="microsoft.com:RD"/></cf:calcFeatures></ext><ext uri="{D14903EA-33C4-47F7-8F05-3474C54BE107}"><wc:version xmlns:wc="http://schemas.microsoft.com/office/spreadsheetml/2024/workbookCompatibilityVersion" setVersion="2"/></ext></extLst>';
 const excelStyleMetadata='<extLst><ext uri="{EB79DEF2-80B8-43e5-95BD-54CBDDF9020C}"><x14:slicerStyles xmlns:x14="http://schemas.microsoft.com/office/spreadsheetml/2009/9/main" defaultSlicerStyle="SlicerStyleLight1"/></ext><ext uri="{9260A510-F301-46a8-8635-F512D64BE5F5}"><x15:timelineStyles xmlns:x15="http://schemas.microsoft.com/office/spreadsheetml/2010/11/main" defaultTimelineStyle="TimeSlicerStyleLight1"/></ext></extLst>';
 const excelMeta=await editXlsx(await editXlsx(raw,'xl/workbook.xml',s=>s.replace('</workbook>',excelBookMetadata+'</workbook>')),'xl/styles.xml',s=>s.replace('</styleSheet>',excelStyleMetadata+'</styleSheet>'));
 const metaFile=asXlsx(excelMeta),metaSel=(await Workbook.inspect(metaFile)).sheets[0];assert.deepEqual((await Workbook.readSelected(metaFile,metaSel)).rows,table.rows);
 assert(!JSON.stringify(metaSel).includes('/synthetic/'));
 for(const mutation of [
  s=>s.replace('url="/synthetic/"','url="https://example.invalid/"'),
  s=>s.replace('Requires="x15"','Requires="unknown"'),
  s=>s.replace('<mc:Choice xmlns:x15="http://schemas.microsoft.com/office/spreadsheetml/2010/11/main"','<mc:Choice xmlns:x15="urn:unrelated"'),
  s=>s.replace('url="/synthetic/"','url="//network/synthetic/"'),
  s=>s.replace('</mc:Choice>','extra text</mc:Choice>'),
  s=>s.replace('revIDLastSave="0"','revIDLastSave="x"'),
  s=>s.replace('chartTrackingRefBase="1"','chartTrackingRefBase="yes"'),
  s=>s.replace('microsoft.com:RD','unknownFeature'),
  s=>s.replace('setVersion="2"','setVersion="3"'),
  s=>s.replace('x15ac:absPath','x15ac:externalPath'),
  s=>s.replace('</mc:Choice>','<mc:Fallback/></mc:Choice>'),
  s=>s.replace('</extLst>','<ext uri="{00000000-0000-0000-0000-000000000000}"/></extLst>'),
 ])await assert.rejects(async()=>Workbook.inspect(asXlsx(await editXlsx(excelMeta,'xl/workbook.xml',mutation))),/metadata|Missing or ambiguous|Unexpected/i);
 for(const mutation of [s=>s.replace('SlicerStyleLight1','UnknownStyle'),s=>s.replace('defaultTimelineStyle="TimeSlicerStyleLight1"','defaultTimelineStyle="TimeSlicerStyleLight1" extra="yes"'),s=>s.replace('</extLst>','<ext uri="{00000000-0000-0000-0000-000000000000}"/></extLst>')]){
  const f=asXlsx(await editXlsx(excelMeta,'xl/styles.xml',mutation)),sel=(await Workbook.inspect(f)).sheets[0];await assert.rejects(()=>Workbook.readSelected(f,sel),/metadata/i);
 }
 // Optional local actual-Excel proof; never store or commit the workbook.
 if(process.env.CHARTFORM_ACTUAL_EXCEL_FIXTURE){
  const actualBytes=fs.readFileSync(process.env.CHARTFORM_ACTUAL_EXCEL_FIXTURE),actual=asXlsx(actualBytes),catalog=await Workbook.inspect(actual),sel=catalog.sheets[0],actualTable=await Workbook.readSelected(actual,sel);
  assert.equal(catalog.sourceSHA256,require('node:crypto').createHash('sha256').update(actualBytes).digest('hex'));assert.deepEqual(actualTable.headers,['Category','Volume']);assert.deepEqual(actualTable.rows,[['Jan','20'],['Feb','7'],['Mar','30']]);assert.deepEqual(actualTable.types,[['text','numeric'],['text','numeric'],['text','numeric']]);
  const actualMap={...mapping,sourceKey:'Category',sourceMetric:'Volume'},proposal=await Workbook.preview(plan,actual,sel,actualMap);assert.deepEqual(proposal.sourceProposal.summary,{matched:3,changed:2,unchanged:1});
  const actualStage=await Workbook.stageSelection(plan,actual,sel,actualMap,proposal,['row-1','row-2']);assert.deepEqual(actualStage.change.edits,[{rowIndex:1,expected:8,value:7},{rowIndex:2,expected:0,value:30}]);
  const actualResult=await Revision.revise(deck,actualStage,{JSZip:Zip}),out=new Uint8Array(await actualResult.file.arrayBuffer());await bytesIdenticalExcept(deckBytes,out,[plan.identity.chartPart,plan.identity.workbookPart]);const final=await Revision.preview(asFile(out),1);assert.deepEqual(final.series[0].values,[20,7,30]);assert.deepEqual(final.series[1].values,[30,40,50]);assert.deepEqual(fs.readFileSync(process.env.CHARTFORM_ACTUAL_EXCEL_FIXTURE),actualBytes);assert.deepEqual(Buffer.from(await deck.arrayBuffer()),Buffer.from(deckBytes));console.log('ACTUAL EXCEL source and native roundtrip PASS: '+catalog.sourceSHA256);
 }
 const rich=asXlsx(await editXlsx(raw,'xl/sharedStrings.xml',s=>s.replace('<si><t>Feb</t></si>','<si><r><t>Feb</t></r></si>'))),richSel=(await Workbook.inspect(rich)).sheets[0];await assert.rejects(()=>Workbook.preview(plan,rich,richSel,mapping),/Missing or ambiguous t|Complex|complex/);
 const custom=asXlsx(await editXlsx(raw,'xl/styles.xml',s=>s.replace('<fonts','<numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/></numFmts><fonts'))),cs=(await Workbook.inspect(custom)).sheets[0];await assert.rejects(()=>Workbook.preview(plan,custom,cs,mapping),/Custom number/);
 // Narrow display-only built-in numeric formats, ISO 29500 IDs 1–4.
 // The stored lexical <v> is more precise than the displayed number;
 // neither grouping nor display rounding may affect the chart value.
 const styledSheet=await editXlsx(raw,sheet,s=>s.replace('r="B3"','r="B3" s="1"').replace('7.0e0','7.2345'));
 const stylesPart='xl/styles.xml';
 const withFmt=async(id,modify=s=>s)=>asXlsx(await editXlsx(styledSheet,stylesPart,s=>modify(s.replace('numFmtId="9"','numFmtId="'+id+'"'))));
 const formatPlans=[];
 for(const id of ['1','2','3','4']){
  const f=await withFmt(id),bytes=Buffer.from(new Uint8Array(await f.arrayBuffer())),sel=(await Workbook.inspect(f)).sheets[0],parsed=await Workbook.readSelected(f,sel);
  assert.equal(sel.sourceSHA256,require('node:crypto').createHash('sha256').update(bytes).digest('hex'));
  assert.deepEqual(parsed.rows,[['Mar','0'],['Feb','7.2345'],['Jan','20']]);
  const evidence=await Workbook.readSelectedPlainNumberEvidence(f,sel);assert.deepEqual(evidence.rows,parsed.rows);assert.deepEqual(evidence.formatEvidence,[{sourceRecord:2,sourceColumn:2,cellCoordinate:'B2',rawLexical:'0',numberFormatId:0,styleIndex:null},{sourceRecord:3,sourceColumn:2,cellCoordinate:'B3',rawLexical:'7.2345',numberFormatId:Number(id),styleIndex:1},{sourceRecord:4,sourceColumn:2,cellCoordinate:'B4',rawLexical:'20',numberFormatId:0,styleIndex:null}]);
  const proposed=await Workbook.preview(plan,f,sel,mapping),candidate=proposed.sourceProposal.candidates[0];
  assert.equal(candidate.raw,'7.2345');assert.equal(candidate.before,8);assert.equal(candidate.after,7.2345);assert.equal(candidate.checked,false);
  const edits=await Workbook.stageSelection(plan,f,sel,mapping,proposed,['row-1']);assert.deepEqual(edits.change.edits,[{rowIndex:1,expected:8,value:7.2345}]);
  assert.deepEqual(Buffer.from(new Uint8Array(await f.arrayBuffer())),bytes);formatPlans.push({f,sel,proposed,edits});
 }
 // Opt-in binary64 compatibility never weakens the default lexical path.
 const mode={precisionMode:'formatted-fraction-binary64'},ack={...mode,acknowledgeBinary64Equivalent:true};
 const formattedTail=async(rawValue,id='2')=>asXlsx(await editXlsx((id==='9'?styledSheet:new Uint8Array(await (await withFmt(id)).arrayBuffer())),sheet,s=>s.replace('7.2345',rawValue)));
 const tail='7.2344999999999997',tf=await formattedTail(tail),ts=(await Workbook.inspect(tf)).sheets[0];
 await assert.rejects(()=>Workbook.readSelected(tf,ts));
 await assert.rejects(()=>Workbook.preview(plan,tf,ts,mapping));
 await assert.rejects(()=>Workbook.inspectPrecisionColumns(tf,ts));
 const cols=await Workbook.inspectPrecisionColumns(tf,ts,mode);
 assert.deepEqual(Object.keys(cols).sort(),['headers','rowCount','selection']);
 assert.deepEqual(cols.headers,['Region','Actual USDm']);assert.equal(cols.rowCount,3);assert.equal(cols.selection.sourceSHA256,ts.sourceSHA256);
 const wide=asXlsx(await editXlsx(new Uint8Array(await tf.arrayBuffer()),sheet,s=>s.replace('A1:B4','A1:C4').replace(/<row r="([1-4])">([\s\S]*?)<\/row>/g,(_,r,c)=>'<row r="'+r+'">'+c+(r==='1'?stringCell('C1','Other'):numberCell('C'+r,r==='3'?tail:'1',' s="1"'))+'</row>'))),wideSel=(await Workbook.inspect(wide)).sheets[0];
 assert.deepEqual((await Workbook.inspectPrecisionColumns(wide,wideSel,mode)).headers,['Region','Actual USDm','Other']);
 await assert.rejects(()=>Workbook.preview(plan,wide,wideSel,mapping,mode),/15 significant/);
 const tp=await Workbook.preview(plan,tf,ts,mapping,mode);
 assert.deepEqual(tp.binary64Evidence,[{sourceRecord:3,sourceColumn:'Actual USDm',cellCoordinate:'B3',rawLexical:tail,canonical:'7.2345',numberFormatId:2}]);
 assert.equal(tp.sourceProposal.candidates[0].raw,'7.2345');assert.equal(tp.sourceProposal.candidates[0].checked,false);
 assert.equal(tp.precisionMode,mode.precisionMode);assert.equal(tp.sourceSHA256,ts.sourceSHA256);
 await assert.rejects(()=>Workbook.stageSelection(plan,tf,ts,mapping,tp,['row-1']));
 await assert.rejects(()=>Workbook.stageSelection(plan,tf,ts,mapping,tp,['row-1'],mode),/Explicitly acknowledge/);
 const forgedTail=structuredClone(tp);forgedTail.binary64Evidence[0].rawLexical='7.2345000000000000';
 await assert.rejects(()=>Workbook.stageSelection(plan,tf,ts,mapping,forgedTail,['row-1'],ack),/proposal changed/);
 const tstage=await Workbook.stageSelection(plan,tf,ts,mapping,tp,['row-1'],ack);
 assert.deepEqual(tstage.change.edits,[{rowIndex:1,expected:8,value:7.2345}]);
 assert.deepEqual(tstage.sourcePrecision.binary64Evidence,tp.binary64Evidence);assert.equal(tstage.sourcePrecision.sourceSHA256,ts.sourceSHA256);
 for(const v of ['7.2345000000000006','7.2345000000000015','0.30000000000000004','1.2345678901234567','10000000000000001','10000000000000002','7.23449999999999971','1.2345678901234567e-400','-1.2345678901234567e-400','1.2345678901234567e301','2.2250738585072014e-308']){
  const f=await formattedTail(v),sel=(await Workbook.inspect(f)).sheets[0];await assert.rejects(()=>Workbook.preview(plan,f,sel,mapping,mode),undefined,v);
 }
 for(const id of ['0','1','3','9','14','164']){
  const f=await formattedTail(tail,id),sel=(await Workbook.inspect(f)).sheets[0];await assert.rejects(()=>Workbook.preview(plan,f,sel,mapping,mode),undefined,id);
 }
 const fmt4=await formattedTail(tail,'4'),fmt4sel=(await Workbook.inspect(fmt4)).sheets[0];assert.equal((await Workbook.preview(plan,fmt4,fmt4sel,mapping,mode)).binary64Evidence[0].numberFormatId,4);
 await assert.rejects(()=>Workbook.stageSelection(plan,fmt4,fmt4sel,mapping,tp,['row-1'],ack),/proposal changed/);
 await assert.rejects(()=>Workbook.preview(plan,tf,ts,{...mapping,sourceMetric:'Region'},mode));
 const sameBytesDifferent=await formattedTail('7.234500000000000'),freshSel=(await Workbook.inspect(sameBytesDifferent)).sheets[0];await assert.rejects(()=>Workbook.stageSelection(plan,sameBytesDifferent,freshSel,mapping,tp,['row-1'],ack),/proposal changed/);
 const originalXlsxBytes=Buffer.from(await tf.arrayBuffer()),changedXlsxBytes=Buffer.from(await fmt4.arrayBuffer());let currentBytes=originalXlsxBytes;
 const mutableFile={name:'mutable.xlsx',size:originalXlsxBytes.length,arrayBuffer:async()=>Uint8Array.from(currentBytes).buffer};
 const mutableSel=(await Workbook.inspect(mutableFile)).sheets[0],mutableP=await Workbook.preview(plan,mutableFile,mutableSel,mapping,mode);currentBytes=changedXlsxBytes;
 await assert.rejects(()=>Workbook.stageSelection(plan,mutableFile,mutableSel,mapping,mutableP,['row-1'],ack));
 const genuinePath=process.env.CHARTFORM_ACTUAL_FORMATTED_EXCEL_FIXTURE;
 if(genuinePath){
  const genuineBytes=fs.readFileSync(genuinePath),digest=require('node:crypto').createHash('sha256').update(genuineBytes).digest('hex');
  assert.equal(digest,'3772d539cf401f732f8465f3db2adfc5a4defcc735a0bf1ee671019a8c679cf1');
  const genuine=asXlsx(genuineBytes),gs=(await Workbook.inspect(genuine)).sheets[0];
  const initial=await Revision.revise(deck,Revision.stageNotes(plan,'Slide 1: Series "Revenue", Category "Mar", Value: 30'),{JSZip:Zip});
  const initialBytes=new Uint8Array(await initial.file.arrayBuffer()),initialFile=asFile(initialBytes),initialPlan=await Revision.preview(initialFile,1),initialSeries=initialPlan.series[0];
  assert.deepEqual(initialSeries.values,[20,8,30]);const gm={...mapping,seriesId:initialSeries.id,formula:initialSeries.formula,sourceKey:'Month',sourceMetric:'Value'};
  await assert.rejects(()=>Workbook.preview(initialPlan,genuine,gs,gm));
  const gp=await Workbook.preview(initialPlan,genuine,gs,gm,mode);
  assert.deepEqual(gp.binary64Evidence,[{sourceRecord:3,sourceColumn:'Value',cellCoordinate:'B3',rawLexical:tail,canonical:'7.2345',numberFormatId:2}]);
  assert.deepEqual(gp.sourceProposal.summary,{matched:3,changed:1,unchanged:2});
  const stage=await Workbook.stageSelection(initialPlan,genuine,gs,gm,gp,['row-1'],ack);
  const result=await Revision.revise(initialFile,stage,{JSZip:Zip}),out=new Uint8Array(await result.file.arrayBuffer()),final=await Revision.preview(asFile(out),1);
  assert.deepEqual(final.series[0].values,[20,7.2345,30]);assert.deepEqual(final.series[1].values,[30,40,50]);
  await bytesIdenticalExcept(initialBytes,out,[initialPlan.identity.chartPart,initialPlan.identity.workbookPart]);
  await bytesIdenticalExcept(await read(await zip(initialBytes),initialPlan.identity.workbookPart),await read(await zip(out),initialPlan.identity.workbookPart),['xl/worksheets/sheet1.xml']);
  assert.deepEqual(fs.readFileSync(genuinePath),genuineBytes);assert.deepEqual(Buffer.from(await initialFile.arrayBuffer()),Buffer.from(initialBytes));
  console.log('ACTUAL FORMATTED EXCEL exact binary64 / source bytes / untouched native parts PASS: '+digest);
 }
 console.log('Formatted binary64 opt-in evidence and strict refusals PASS');
 const formatted=await Revision.revise(deck,formatPlans[3].edits,{JSZip:Zip}),formattedBytes=new Uint8Array(await formatted.file.arrayBuffer()),formattedPlan=await Revision.preview(asFile(formattedBytes),1);
 assert.deepEqual(formattedPlan.series[0].values,[20,7.2345,0]);assert.deepEqual(formattedPlan.series[1].values,[30,40,50]);
 await bytesIdenticalExcept(deckBytes,formattedBytes,[plan.identity.chartPart,plan.identity.workbookPart]);
 const formattedZip=await zip(formattedBytes);await bytesIdenticalExcept(await read(a,plan.identity.workbookPart),await read(formattedZip,plan.identity.workbookPart),['xl/worksheets/sheet1.xml']);
 assert.deepEqual(Buffer.from(new Uint8Array(await deck.arrayBuffer())),Buffer.from(deckBytes));
 await assert.rejects(()=>Workbook.stageSelection(plan,formatPlans[1].f,formatPlans[0].sel,mapping,formatPlans[0].proposed,['row-1']),/source or selection changed/);
 await assert.rejects(()=>Workbook.stageSelection(plan,formatPlans[1].f,formatPlans[1].sel,mapping,formatPlans[0].proposed,['row-1']),/proposal changed/);
 await assert.rejects(()=>Workbook.preview(plan,formatPlans[1].f,formatPlans[1].sel,{...mapping,sourcePeriod:'2027'}),/match exactly/);
 for(const id of ['5','6','7','8','9','10','11','12','13','14','18','22','27','37','40','45','48','49','59','62','164','01','1e0','-1']){
  const f=id==='9'?asXlsx(styledSheet):await withFmt(id),sel=(await Workbook.inspect(f)).sheets[0];await assert.rejects(()=>Workbook.preview(plan,f,sel,mapping),/number style|General numeric/);
 }
 const rejectFormat=async(f,re=/Ambiguous applied|Ambiguous inherited|Ambiguous workbook number style|Custom number|Unsupported/)=>{const sel=(await Workbook.inspect(f)).sheets[0];await assert.rejects(()=>Workbook.preview(plan,f,sel,mapping),re)};
 for(const edit of [
  s=>s.replace(' applyNumberFormat="1"',''),
  s=>s.replace('applyNumberFormat="1"','applyNumberFormat="0"'),
  s=>s.replace('applyNumberFormat="1"','applyNumberFormat="false"'),
  s=>s.replace('applyNumberFormat="1"','applyNumberFormat="yes"'),
  s=>s.replace('xfId="0" applyNumberFormat="1"','applyNumberFormat="1"'),
  s=>s.replace('xfId="0" applyNumberFormat="1"','xfId="99" applyNumberFormat="1"'),
  s=>s.replace('<cellStyleXfs count="1"><xf numFmtId="0"','<cellStyleXfs count="1"><xf numFmtId="9"'),
  s=>s.replace('<cellStyleXfs count="1"><xf numFmtId="0"','<cellStyleXfs count="1"><xf applyNumberFormat="0" numFmtId="0"'),
  s=>s.replace('<cellStyleXfs count="1"><xf numFmtId="0"','<cellStyleXfs count="1"><xf xfId="0" numFmtId="0"'),
  s=>s.replace('applyNumberFormat="1"','applyFont="maybe" applyNumberFormat="1"'),
  s=>s.replace('applyNumberFormat="1"','quotePrefix="1" applyNumberFormat="1"'),
  s=>s.replace('applyNumberFormat="1"','pivotButton="1" applyNumberFormat="1"'),
  s=>s.replace('applyNumberFormat="1"','xmlns:x="urn:ambiguous" x:numFmtId="9" applyNumberFormat="1"'),
  s=>s.replace('<fonts','<numFmts count="1"><numFmt numFmtId="2" formatCode="0%"/></numFmts><fonts'),
  s=>s.replace('<fonts','<numFmts count="1"><numFmt numFmtId="164" formatCode="0.00"/></numFmts><fonts'),
 ])await rejectFormat(await withFmt('2',edit));
 const booleanFormat=await withFmt('2',s=>s.replace('applyNumberFormat="1"','applyNumberFormat="true"')),booleanSel=(await Workbook.inspect(booleanFormat)).sheets[0];assert.equal((await Workbook.preview(plan,booleanFormat,booleanSel,mapping)).sourceProposal.candidates[0].after,7.2345);
 const formattedInput=new Uint8Array(await formatPlans[1].f.arrayBuffer());
 // Global precision setting is workbook-wide even for General. It must be
 // absent/a valid true declaration for any selected numeric worksheet.
 const withPrecision=(bytes,val)=>editXlsx(bytes,'xl/workbook.xml',s=>s.replace('calcId="191029"','calcId="191029" fullPrecision="'+val+'"'));
 for(const bytes of [raw,formattedInput,excelMeta]){
  for(const val of ['0','false','maybe','','off','TRUE']){
   const altered=asXlsx(await withPrecision(bytes,val)),sel=(await Workbook.inspect(altered)).sheets[0];
   await assert.rejects(()=>Workbook.readSelected(altered,sel),/Precision-as-displayed/);
   await assert.rejects(()=>Workbook.preview(plan,altered,sel,mapping),/Precision-as-displayed/);
  }
  for(const val of ['1','true']){
   const accepted=await withPrecision(bytes,val),f=asXlsx(accepted),sel=(await Workbook.inspect(f)).sheets[0],t=await Workbook.readSelected(f,sel);
   assert.equal(sel.sourceSHA256,require('node:crypto').createHash('sha256').update(accepted).digest('hex'));
   assert.deepEqual(t.rows,bytes===formattedInput?[['Mar','0'],['Feb','7.2345'],['Jan','20']]:table.rows);
   const fresh=await Workbook.preview(plan,f,sel,mapping);assert.equal(fresh.sourceProposal.candidates[0].raw,bytes===formattedInput?'7.2345':'7.0e0');
  }
 }
 const absentCalc=asXlsx(await editXlsx(raw,'xl/workbook.xml',s=>s.replace('<calcPr calcId="191029"/>',''))),absentSel=(await Workbook.inspect(absentCalc)).sheets[0];assert.deepEqual((await Workbook.readSelected(absentCalc,absentSel)).rows,table.rows);
 const generalUnsafe=asXlsx(await withPrecision(raw,'false')),generalUnsafeSel=(await Workbook.inspect(generalUnsafe)).sheets[0];
 await assert.rejects(()=>Workbook.stageSelection(plan,generalUnsafe,selected,mapping,p,['row-1']),/source or selection changed/);
 await assert.rejects(()=>Workbook.stageSelection(plan,generalUnsafe,generalUnsafeSel,mapping,p,['row-1']),/Precision-as-displayed/);
 for(const mutation of [
  s=>s.replace('<calcPr calcId="191029"/>','<calcPr calcId="191029" xmlns:x="urn:ambiguous" x:fullPrecision="false"/>'),
  s=>s.replace('<calcPr calcId="191029"/>','<calcPr calcId="191029"><unsupported/></calcPr>'),
  s=>s.replace('<calcPr calcId="191029"/>','<calcPr calcId="191029">false</calcPr>'),
 ])await rejectFormat(asXlsx(await editXlsx(raw,'xl/workbook.xml',mutation)),/Precision-as-displayed/);
 for(const [mutate,re] of [
  [s=>s.replace('7.2345','7.000000000000001'),/15 significant/],
  [s=>s.replace('7.2345','3e-324'),/normal range/],
  [s=>s.replace('7.2345','101'),/axis bounds/],
  [s=>s.replace('7.2345','-1'),/axis bounds/],
  [s=>s.replace('<v>7.2345</v>','<f>1+6</f><v>7.2345</v>'),/Formula cells/],
  [s=>s.replace('r="A3" t="s"','r="A3" t="s" s="1"'),/General numeric/],
  [s=>s.replace('</worksheet>','<conditionalFormatting sqref="B3"/> </worksheet>'),/Unsupported/],
 ]){await rejectFormat(asXlsx(await editXlsx(formattedInput,sheet,mutate)),re)}
 console.log('Explicit built-in numeric format IDs 1–4 preserve raw lexical 7.2345, identity, exact approved cell and untouched package; other IDs, custom, inherited, formula, display precision and bounds refused.');
 const changed=asXlsx(await editXlsx(raw,sheet,s=>s.replace('7.0e0','7.00e0')));await assert.rejects(()=>Workbook.stageSelection(plan,changed,selected,mapping,p,['row-1']),/source or selection changed/);
 const x2=(await Workbook.inspect(changed)).sheets[0];await assert.rejects(()=>Workbook.stageSelection(plan,changed,x2,mapping,p,['row-1']),/proposal changed/);
 const forged=structuredClone(p);forged.sourceProposal.candidates[0].raw='8';await assert.rejects(()=>Workbook.stageSelection(plan,source,selected,mapping,forged,['row-1']),/proposal changed/);
 await assert.rejects(()=>Workbook.preview(plan,source,selected,{...mapping,sourceUnit:'USD'}),/match exactly/);
 const tooMany=asXlsx(await editXlsx(raw,sheet,s=>worksheet(Array.from({length:502},(_,i)=>row(i+1,[stringCell('A'+(i+1),'Region '+i),numberCell('B'+(i+1),'1')])),'A1:B502'))),manySel=(await Workbook.inspect(tooMany)).sheets[0];await assert.rejects(()=>Workbook.readSelected(tooMany,manySel),/500 data rows/);

 const duplicateCount=asXlsx(await editXlsx(raw,'xl/sharedStrings.xml',s=>s.replace('uniqueCount="3"','uniqueCount="4"'))),dcSel=(await Workbook.inspect(duplicateCount)).sheets[0];await assert.rejects(()=>Workbook.readSelected(duplicateCount,dcSel),/shared string table/);
 const largeLabels=Array.from({length:500},(_,i)=>'Region '+i),largeRows=[row(1,[stringCell('A1','Region'),stringCell('B1','Actual USDm')]),...largeLabels.slice().reverse().map((name,i)=>row(i+2,[stringCell('A'+(i+2),name),numberCell('B'+(i+2),'2.0')]))];
 const largeSource=asXlsx(await editXlsx(raw,sheet,s=>worksheet(largeRows,'A1:B501'))),largeSel=(await Workbook.inspect(largeSource)).sheets[0],largePlan={...plan,series:[{...series,categories:largeLabels,values:largeLabels.map(()=>1),sourceErrors:largeLabels.map(()=>null)}]},largeStart=performance.now(),largeP=await Workbook.preview(largePlan,largeSource,largeSel,mapping),largeStage=await Workbook.stageSelection(largePlan,largeSource,largeSel,mapping,largeP,largeP.sourceProposal.candidates.map(x=>x.id));
 assert.equal(largeStage.change.edits.length,500);assert.deepEqual(largeStage.change.edits[499],{rowIndex:499,expected:1,value:2});console.log('500 raw General numeric XLSX cells mapped and staged in '+(performance.now()-largeStart).toFixed(2)+' ms.');

 console.log('Restricted XLSX lexical source: workbook and worksheet identities, inline/shared strings, exact raw decimals, values-only/format/relationship/archive guards, stale source and exact native round trip passed.');
}
main().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>delete global.DOMParser);
