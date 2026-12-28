// Pure in-memory OOXML patch regression. Python stdlib provides a test-only
// DOM adapter for Node; browser production uses the standard DOMParser.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{spawnSync}=require('node:child_process');
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/qv8AAAAASUVORK5CYII=';
const script=`import sys,json,xml.etree.ElementTree as E
try:
 root=E.fromstring(sys.stdin.buffer.read())
 def conv(el):
  return {'tag':el.tag,'attributes':dict(el.attrib),'text':el.text or '','tail':el.tail or '','children':[conv(c) for c in list(el)]}
 print(json.dumps(conv(root),ensure_ascii=False))
except Exception as e:
 print(json.dumps({'error':str(e)}))`;
function split(name){const m=name.match(/^\{([^}]+)\}(.*)$/);return m?{namespaceURI:m[1],localName:m[2]}:{namespaceURI:null,localName:name}}
class Node{constructor(data){Object.assign(this,split(data.tag));this.tagName=this.localName;this.attributes=Object.entries(data.attributes).map(([name,value])=>({...split(name),value}));this.children=data.children.map(child=>new Node(child));this._text=data.text;this._tail=data.tail;for(const c of this.children)c.parentElement=this}getAttribute(key){return this.attributes.find(a=>a.namespaceURI===null&&a.localName===key)?.value??null}get textContent(){return this._text+this.children.map(c=>c.textContent+c._tail).join('')}getElementsByTagNameNS(ns,name){return this.children.flatMap(c=>[...(c.localName===name&&(ns==='*'||c.namespaceURI===ns)?[c]:[]),...c.getElementsByTagNameNS(ns,name)])}getElementsByTagName(name){return this.getElementsByTagNameNS('*',name)}}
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
 const rich=asXlsx(await editXlsx(raw,'xl/sharedStrings.xml',s=>s.replace('<si><t>Feb</t></si>','<si><r><t>Feb</t></r></si>'))),richSel=(await Workbook.inspect(rich)).sheets[0];await assert.rejects(()=>Workbook.preview(plan,rich,richSel,mapping),/Missing or ambiguous t|Complex|complex/);
 const custom=asXlsx(await editXlsx(raw,'xl/styles.xml',s=>s.replace('<fonts','<numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/></numFmts><fonts'))),cs=(await Workbook.inspect(custom)).sheets[0];await assert.rejects(()=>Workbook.preview(plan,custom,cs,mapping),/Custom number/);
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
