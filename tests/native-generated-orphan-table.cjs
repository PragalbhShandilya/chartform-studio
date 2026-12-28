'use strict';
// Compare the actual exporter with/without only the new orphan removal,
// replaying one exact synthetic pinned-generator donor (no time variance).
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),source=fs.readFileSync(path.join(root,'deck-export.js'),'utf8'),baseline=source.replace('     await removeGeneratedCategoryOrphan(workbook,chartXML);','');
assert.notEqual(source,baseline);
const c=vm.createContext({ArrayBuffer,Blob,Uint8Array,TextEncoder,TextDecoder,URL,atob,btoa,console,setTimeout,clearTimeout,crypto:require("node:crypto").webcrypto,MetricFormulas:require('../metric-formulas.js'),InfographicStudio:require('../infographics.js')});c.window=c;c.navigator={userAgent:''};c.document={currentScript:{dataset:{pptxSrc:'vendor/pptxgen.bundle.js',pdfSrc:'vendor/jspdf.umd.min.js'}},createElement(){return {remove(){}}},head:{append(){}}};
for(const n of ['vendor/pptxgen.bundle.js','category-layout.js'])vm.runInContext(fs.readFileSync(path.join(root,n),'utf8'),c,{filename:n});
const run=src=>{vm.runInContext(src,c,{filename:'deck-export.js'});return c.ChartformDeckExport};
const fixed=run(source),prior=run(baseline),write=c.PptxGenJS.prototype.write;
const names=z=>Object.keys(z.files).sort(),entry=(z,n)=>z.file(n).async('string'),load=bytes=>c.JSZip.loadAsync(bytes),bookName=z=>names(z).find(n=>n.endsWith('.xlsx')),chartName=z=>names(z).find(n=>/^ppt\/charts\/chart[0-9]+\.xml$/.test(n));
const ordinary={type:'bar',title:'Ordinary category',headers:['Month','Revenue & cost','Plan'],rows:[['Jan',20,30],['Feb',0,4],['Mar',null,9]],color:'#5566cc',seriesColors:{1:'#e88b49'},legend:true,grid:true,gridHorizontal:true,decimals:0,motion:'none',overlays:[],infographic:null};
const combo={...ordinary,type:'combo',title:'Dual axis',headers:['Year','Funding (USD bn)','Transactions'],rows:[['2024',5,376],['2025',9,983]],comboSecondaryAxis:true,valueMin:'0',valueMax:'10',secondaryMin:'0',secondaryMax:'1000',yTitle:'Funding (USD bn)',secondaryTitle:'Transactions',xTitle:'Year'};
const slide=project=>({name:project.title,width:820,height:480,background:'#131923',svg:project.type==='combo'?'<svg width="820" height="480" data-domain="0,10" data-secondary-domain="0,1000" xmlns="http://www.w3.org/2000/svg"></svg>':'<svg width="820" height="480" xmlns="http://www.w3.org/2000/svg"></svg>',project});
const asExport=(exporter,p)=>exporter.powerPoint([slide(p)],'Synthetic conformity');
const table='xl/tables/table1.xml',sheetRels='xl/worksheets/_rels/sheet1.xml.rels',types='[Content_Types].xml',sheet='xl/worksheets/sheet1.xml';
const exactDiff=async(a,b)=>{const changed=[];for(const n of names(a)){if(a.files[n].dir||!b.file(n))continue;if(Buffer.compare(Buffer.from(await a.file(n).async('uint8array')),Buffer.from(await b.file(n).async('uint8array'))))changed.push(n)}return changed};
async function raw(p){let captured;c.PptxGenJS.prototype.write=async function(...args){captured=await write.apply(this,args);return captured};await asExport(prior,p);assert(captured);return captured}
async function patched(rawBlob,mutate){const z=await load(await rawBlob.arrayBuffer()),n=bookName(z),w=await load(await z.file(n).async('uint8array'));await mutate({z,w,n,chart:chartName(z)});z.file(n,await w.generateAsync({type:'uint8array',compression:'DEFLATE'}));return new Blob([await z.generateAsync({type:'uint8array',compression:'DEFLATE'})])}
(async()=>{try{
 for(const p of [ordinary,combo]){
  const donor=await raw(p);c.PptxGenJS.prototype.write=async()=>donor;const old=await asExport(prior,p),next=await asExport(fixed,p),a=await load(await old.arrayBuffer()),b=await load(await next.arrayBuffer()),n=bookName(a);
  assert.deepEqual(names(a),names(b));assert.deepEqual(await exactDiff(a,b),[n]);
  const x=await load(await a.file(n).async('uint8array')),y=await load(await b.file(n).async('uint8array'));
  assert.match(await entry(x,table),/ref="A1:[A-Z]+[0-9]+'"/);assert.match(await entry(x,table),/name="Column1"/);assert(!/tableParts/.test(await entry(x,sheet)));assert(y.file(table)===null&&y.file(sheetRels)===null);assert.deepEqual(names(y),names(x).filter(k=>k!==table&&k!==sheetRels));assert.deepEqual(await exactDiff(x,y),[types]);
  assert.equal(await entry(y,types),(await entry(x,types)).replace('<Override PartName="/xl/tables/table1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml"/>',''));
  assert.match(await entry(y,sheet),new RegExp('<c r="A1" t="inlineStr"><is><t xml:space="preserve">'+p.headers[0]));assert.equal(await entry(y,sheet),await entry(x,sheet));
  const chart=await entry(a,chartName(a));assert.equal(await entry(b,chartName(b)),chart);if(p.type==='combo'){assert.equal((chart.match(/<c:valAx>/g)||[]).length,2);assert.equal((chart.match(/<c:catAx>/g)||[]).length,2)}else{assert.match(await entry(y,sheet),/<c r="B3"><v>0<\/v><\/c>/);assert.match(await entry(y,sheet),/<c r="B4"><v><\/v><\/c>/)}
  console.log('PASS '+p.type+' exact outer changed only workbook, inner removed table+sole rel and only override bytes changed; chart/axis/cache/cells/style unchanged.');
 }
 const donor=await raw(ordinary),mutatePart=async(w,n,f)=>w.file(n,f(await entry(w,n)));
 const negatives=[
  ['attached table',({w})=>mutatePart(w,sheet,x=>x.replace('</worksheet>','<tableParts count="1"><tablePart r:id="rId1"/></tableParts></worksheet>'))],
  ['worksheet formula',({w})=>mutatePart(w,sheet,x=>x.replace('<v>20</v>','<f>Table1[Revenue]</f><v>20</v>'))],
  ['unknown worksheet structure',({w})=>mutatePart(w,sheet,x=>x.replace('</sheetData>','</sheetData><extLst/>'))],
  ['defined name',({w})=>mutatePart(w,'xl/workbook.xml',x=>x.replace('</sheets>','</sheets><definedNames><definedName name="N">Table1[Revenue]</definedName></definedNames>'))],
  ['extra worksheet relation',({w})=>mutatePart(w,sheetRels,x=>x.replace('</Relationships>','<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/table" Target="../tables/table1.xml"/></Relationships>'))],
  ['extra unknown part',({w})=>w.file('xl/tables/table2.xml','<table/>')],
  ['extra content override',({w})=>mutatePart(w,types,x=>x.replace('</Types>','<Override PartName="/xl/tables/table2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml"/></Types>'))],
  ['valid-looking table not pinned artifact',({w})=>mutatePart(w,table,x=>x.replace("C4'","C4"))],
  ['table calculated column',({w})=>mutatePart(w,table,x=>x.replace('</tableColumns>','<tableColumn id="4" name="Derived"><calculatedColumnFormula>Table1[Revenue]</calculatedColumnFormula></tableColumn></tableColumns>'))],
  ['unknown shared-string element',({w})=>mutatePart(w,'xl/sharedStrings.xml',x=>x.replace('</sst>','<si><f>Table1[Revenue]</f></si></sst>'))],
  ['chart structured reference',({z,chart})=>mutatePart(z,chart,x=>x.replace('Sheet1!$B$2:$B$4','Table1[Revenue]'))],
  ['chart unknown formula',({z,chart})=>mutatePart(z,chart,x=>x.replace('</c:ser>','<c:f>Sheet1!$A$1</c:f></c:ser>'))],
  ['outer shared embedding',({z,n})=>mutatePart(z,'ppt/slides/_rels/slide1.xml.rels',x=>x.replace('</Relationships>','<Relationship Id="rId999" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/package" Target="../embeddings/'+n.split('/').at(-1).replace('.xlsx','%2Exlsx')+'"/></Relationships>'))],
  ['unexpected table styles',({w})=>mutatePart(w,'xl/styles.xml',x=>x.replace('<tableStyles count="0"/>','<tableStyles count="1"><tableStyle name="Table1"/></tableStyles>'))],
  ['case-variant duplicate relationship part',async({z,chart})=>{const rel='ppt/charts/_rels/'+chart.split('/').at(-1)+'.rels';z.file(rel.replace(/\.rels$/,'.RELS'),await entry(z,rel))}],
  ['unknown style structured dependency',({w})=>mutatePart(w,'xl/styles.xml',x=>x.replace('</styleSheet>','<dependency formula="Table1[Revenue]"/></styleSheet>'))],
  ['unknown relationship child',({z})=>mutatePart(z,'ppt/slides/_rels/slide1.xml.rels',x=>x.replace('</Relationships>','<Unknown Target="../notesSlides/notesSlide1.xml"/></Relationships>'))],
  ['outer duplicate relationship ID',({z})=>mutatePart(z,'ppt/slides/_rels/slide1.xml.rels',x=>x.replace('Id="rId2"','Id="rId1"'))],
  ['outer unknown relationship attribute',({z})=>mutatePart(z,'ppt/slides/_rels/slide1.xml.rels',x=>x.replace('Id="rId2"','Id="rId2" Unknown="1"'))],
  ['outer unknown relationship namespace',({z})=>mutatePart(z,'ppt/slides/_rels/slide1.xml.rels',x=>x.replace('package/2006/relationships','unknown/relationships'))],
  ['outer invalid TargetMode',({z})=>mutatePart(z,'ppt/slides/_rels/slide1.xml.rels',x=>x.replace('Id="rId2"','Id="rId2" TargetMode="Unknown"'))],
  ['outer missing internal target',({z})=>mutatePart(z,'ppt/slides/_rels/slide1.xml.rels',x=>x.replace('../slideLayouts/slideLayout1.xml','../slideLayouts/missing.xml'))],
  ['outer unknown relationship type',({z})=>mutatePart(z,'ppt/slides/_rels/slide1.xml.rels',x=>x.replace('relationships/slideLayout','relationships/unknown'))],
  ['outer external package link',({z})=>mutatePart(z,'ppt/slides/_rels/slide1.xml.rels',x=>x.replace('</Relationships>','<Relationship Id="rId999" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/package" Target="https://example.invalid/workbook.xlsx" TargetMode="External"/></Relationships>'))],
  ['unknown theme dependency',({w})=>mutatePart(w,'xl/theme/theme1.xml',x=>x.replace('</a:theme>','<dependency formula="Table1[Revenue]"/></a:theme>'))],
  ['unknown app metadata dependency',({w})=>mutatePart(w,'docProps/app.xml',x=>x.replace('</Properties>','<dependency formula="Table1[Revenue]"/></Properties>'))],
  ['missing package root',({z})=>z.remove('_rels/.rels')],
  ['duplicate selected chart owner on same slide',({z,chart})=>mutatePart(z,'ppt/slides/_rels/slide1.xml.rels',x=>x.replace('</Relationships>','<Relationship Id="rId999" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="/'+chart+'"/></Relationships>'))],
  ['duplicate selected chart owner on notes slide',({z,chart})=>mutatePart(z,'ppt/notesSlides/_rels/notesSlide1.xml.rels',x=>x.replace('</Relationships>','<Relationship Id="rId999" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="/'+chart+'"/></Relationships>'))],
  ['missing presentation slide membership',({z})=>mutatePart(z,'ppt/presentation.xml',x=>x.replace(/<p:sldId id="[0-9]+" r:id="rId[0-9]+"\s*\/>/,''))],
  ['unknown chart extension dependency',({z,chart})=>mutatePart(z,chart,x=>x.replace('</c:chartSpace>','<c:extLst><c:ext uri="test"><dependency formula="Table1[Revenue]"/></c:ext></c:extLst></c:chartSpace>'))],
  ['known chart tag with unknown dependency attribute',({z,chart})=>mutatePart(z,chart,x=>x.replace('<c:spPr>','<c:spPr formula="Table1[Revenue]">'))],
  ['structured reference in numeric chart attribute',({z,chart})=>mutatePart(z,chart,x=>x.replace(/<c:axId val="[0-9]+"/,'<c:axId val="Table1[Revenue]"'))],
  ['duplicate presentation slide list',({z})=>mutatePart(z,'ppt/presentation.xml',x=>x.replace(/<p:sldIdLst>[\s\S]*?<\/p:sldIdLst>/,m=>m+m))],
  ['duplicate selected chart r:id',({z})=>mutatePart(z,'ppt/slides/slide1.xml',x=>x.replace(/<c:chart r:id="(rId[0-9]+)"/,'<c:chart r:id="$1" r:id="rId999"'))],
  ['conflicting selected chart relationship namespace',({z})=>mutatePart(z,'ppt/slides/slide1.xml',x=>x.replace(/<c:chart r:id="(rId[0-9]+)"/,'<c:chart r:id="$1" xmlns:r="http://example.invalid/relationships"'))]



 ];
 for(const [label,mutate] of negatives){const changed=await patched(donor,mutate);c.PptxGenJS.prototype.write=async()=>changed;await assert.rejects(()=>asExport(fixed,ordinary),e=>e.code==='NATIVE_WORKBOOK_EXPORT',label)}
 console.log('PASS '+negatives.length+' exact generated archive/relationship/structured-formula ambiguity refusals; no revised PPTX returned.');
 // The same string in a real chart/series/category label is literal data.
 const literal={...ordinary,title:'Literal Table1[Revenue]',headers:['Month','Table1[Revenue]','Plan'],rows:[['Table1[Revenue]',20,30],['Feb',0,4],['Mar',null,9]]};const literalRaw=await raw(literal);c.PptxGenJS.prototype.write=async()=>literalRaw;const literalZip=await load(await (await asExport(fixed,literal)).arrayBuffer());assert.match(await entry(literalZip,chartName(literalZip)),/<c:v>Table1\[Revenue\]<\/c:v>/);console.log('PASS literal Table1[Revenue] label still exported, never treated as formula.');
 // Existing scatter/bubble lanes are untouched; do not strip their distinct generator artifacts.
 const scatter={...ordinary,type:'scatter',headers:['X','Value'],rows:[['10',5],['20',6]]};const scatterBlob=await raw(scatter);c.PptxGenJS.prototype.write=async()=>scatterBlob;const sa=await load(await (await asExport(prior,scatter)).arrayBuffer()),sb=await load(await (await asExport(fixed,scatter)).arrayBuffer());assert.deepEqual(names(sa),names(sb));assert.deepEqual(await exactDiff(sa,sb),[]);console.log('PASS existing scatter path identical; no generic table stripping.');
 }finally{c.PptxGenJS.prototype.write=write}})().catch(e=>{console.error(e);process.exitCode=1});
