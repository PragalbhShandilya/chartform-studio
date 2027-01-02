// Inspect the files written by the exporter, including slide artwork, compatibility images and page dimensions.
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {createContext, runInContext} = require('node:vm');

const root = join(__dirname, '..');
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4r8TwHwAFZgIhV6ypwQAAAABJRU5ErkJggg==';
const fallbackImages = [];
const loaded = [];
const context = createContext({ArrayBuffer, Blob, Uint8Array, TextEncoder, TextDecoder, URL, atob, btoa, console, setTimeout, clearTimeout,crypto:require("node:crypto").webcrypto,MetricFormulas:require('../metric-formulas.js'),InfographicStudio:require('../infographics.js')});
context.window = context;
context.navigator = {userAgent: ''};
context.Image = class {
 set src(value) {
  fallbackImages.push(Buffer.from(value.split(',')[1], 'base64').toString());
  this.width = 1;
  this.height = 1;
  queueMicrotask(() => this.onload());
 }
};
context.document = {
 currentScript: {dataset: {pptxSrc: 'vendor/pptxgen.bundle.js', pdfSrc: 'vendor/jspdf.umd.min.js'}},
 createElement(tag) {
  if (tag.toLowerCase() === 'canvas') return {getContext: () => ({drawImage() {}}), toDataURL: () => 'data:image/png;base64,' + png};
  return {remove() {}};
 },
 head: {
  append(script) {
   loaded.push(script.src);
   queueMicrotask(() => {
    runInContext(readFileSync(join(root, script.src), 'utf8'), context, {filename: script.src});
    script.onload();
   });
  },
 },
};
// Match production script order so point/series colours use the real resolver.
runInContext(readFileSync(join(root, 'category-layout.js'), 'utf8'), context, {filename: 'category-layout.js'});
runInContext(readFileSync(join(root, 'deck-export.js'), 'utf8'), context, {filename: 'deck-export.js'});

// Use several slides so sequence and media references can be checked separately.
const slides = [
 {name: 'Revenue & costs', width: 820, height: 480, background: '#000000', svg: '<svg width="820" height="480" viewBox="0 0 820 480"><text>Revenue €</text></svg>'},
 {name: 'Notes', hidden: true, width: 820, height: 1120, background: '#012345', svg: '<svg width="820" height="1120" viewBox="0 0 820 1120"><text>Notes</text></svg>'},
];

async function check() {
 const exporter = context.ChartformDeckExport;
 assert.deepEqual(loaded, []);

 const pptx = await exporter.powerPoint(slides, 'Quarterly review');
 assert.deepEqual(loaded, ['vendor/pptxgen.bundle.js']);
 assert.equal(pptx.type, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
 const archive = await context.JSZip.loadAsync(await pptx.arrayBuffer());
 const xml = path => archive.file(path).async('string');
 const presentation = await xml('ppt/presentation.xml');
 assert.equal(presentation.match(/<p:sldId\s/g).length, 2);
 const [, deckWidth, deckHeight] = presentation.match(/<p:sldSz cx="(\d+)" cy="(\d+)"/).map(Number);
 assert.equal(deckWidth / deckHeight, 16 / 9);
 assert.match(await xml('docProps/core.xml'), /Quarterly review/);
 assert.equal(fallbackImages.length, 2);
 for (const [index, slide] of slides.entries()) {
  const number = index + 1;
  const slideXml = await xml(`ppt/slides/slide${number}.xml`);
  assert.equal(/<p:sld [^>]*show="0"/.test(slideXml), !!slide.hidden);
  const imageXml = slideXml.match(/<p:pic>.*?<\/p:pic>/s)[0];
  const [, x, y, width, height] = imageXml.match(/<a:off x="(\d+)" y="(\d+)"\/>\s*<a:ext cx="(\d+)" cy="(\d+)"\/>/).map(Number);
  assert.ok(Math.abs(width / height - slide.width / slide.height) < 1e-6);
  assert.ok(x + width <= deckWidth && y + height <= deckHeight);
  assert.match(slideXml, /<asvg:svgBlip/);
  assert.match(slideXml, new RegExp(`<p:bg>.*?<a:srgbClr val="${slide.background.slice(1)}"`, 's'));
  assert.match(slideXml, new RegExp(slide.name.replace('&', '&amp;')));
  assert.equal(await archive.file(`ppt/media/image-${number}-1.png`).async('base64'), png);
  const svg = await xml(`ppt/media/image-${number}-2.svg`);
  assert.ok(svg.includes(`width="${slide.width * 3}" height="${slide.height * 3}"`));
  assert.equal(svg, fallbackImages[index]);
 }

 const nativeProject = {
   type: 'bar',
   motion: 'fade',
   motionDuration: 0.6,
   headers: ['Quarter', 'Sales'],
   rows: [['Q1', 18], ['Q2', 32]],
   background: '#111111',
   infographic: {
     blocks: [
       {
         groupId: 'outer',
         subgroups: ['inner'],
         id: 'a',
         kind: 'chart',
         chartType: 'bar',
         series: 1,
         x: 30,
         y: 80,
         width: 300,
         height: 230
       },
       {
         groupId: 'outer',
         subgroups: ['inner'],
         id: 'b',
         kind: 'text',
         body: 'Quarterly results',
         x: 30,
         y: 20,
         width: 300,
         height: 40,
         fontSize: 20
       }
     ]
   },
   overlays: [
     {
       type: 'roundRect',
       id: 'overlay-1',
       color: '#00FF00',
       width: 10,
       height: 5,
       x: 50,
       y: 78
     }
   ]
 };

 const nativeBlob = await exporter.powerPoint([{ ...slides[0], folio:{text:'2 / 4',position:'right',color:'#ffffff'}, project: nativeProject }], 'Review');
 const nativeZip = await context.JSZip.loadAsync(await nativeBlob.arrayBuffer());

 const nativeSlideXml = await nativeZip.file('ppt/slides/slide1.xml').async('string');
 assert(nativeSlideXml.includes('<c:chart'));
 assert(nativeSlideXml.includes('2 / 4')&&nativeSlideXml.includes('Page number'));
 assert(nativeSlideXml.includes('Quarterly results'));
 assert(nativeSlideXml.includes('roundRect'));
 assert(nativeSlideXml.includes('<p:timing>'));

 const nativeGroupMatches = nativeSlideXml.match(/<p:grpSp>/g);
 assert(nativeGroupMatches && nativeGroupMatches.length === 2);
 assert(!nativeSlideXml.includes('<p:pic>'));

 const nativeExcelFileEntry = Object.keys(nativeZip.files).find(key => key.endsWith('.xlsx'));
 const nativeExcelBuffer = await nativeZip.file(nativeExcelFileEntry).async('uint8array');
 const nativeExcelZip = await context.JSZip.loadAsync(nativeExcelBuffer);

 const nativeSheetXml = await nativeExcelZip.file('xl/worksheets/sheet1.xml').async('string');
 assert(nativeSheetXml.includes('<v>32</v>'));
 assert.match(nativeSheetXml,/<c r="A1" t="inlineStr"><is><t xml:space="preserve">Quarter<\/t>/);

 // A zero must remain a number in Edit Data. Blank cells should be
 // reserved for missing observations, even after a workbook refresh.
 for(const type of ['line','bar','bubble']){
  const bubble=type==='bubble';
  const project={...nativeProject,type,infographic:null,overlays:[],motion:'none',
   headers:bubble?['X','Rate (%)','Size']:['Month','Rate (%)'],
   rows:bubble?[['10',0,3],['20',12,0]]:[['Jan',12.5],['Feb',0],['Mar',null],['Apr',-3]]};
  const file=await exporter.powerPoint([{...slides[0],project}],'Zero observations');
  const zip=await context.JSZip.loadAsync(await file.arrayBuffer());
  const book=Object.keys(zip.files).find(name=>name.endsWith('.xlsx'));
  const workbook=await context.JSZip.loadAsync(await zip.file(book).async('uint8array'));
  const sheet=await workbook.file('xl/worksheets/sheet1.xml').async('string');
  if(bubble){
   assert.match(sheet,/<c r="B2"><v>0<\/v>/);
   assert.match(sheet,/<c r="C3"><v>0<\/v>/);
  }else{
   assert.match(sheet,/<c r="B3"><v>0<\/v>/);
   assert.match(sheet,/<c r="B4"><v><\/v>/);
  }
 }

 // Native dual-axis regression: the billions and transaction counts must
 // never share one scale. Assert actual chart XML relations and workbook cells.
 const funding={type:'combo',title:'Funding and deal count',headers:['Year','Funding (USD bn)','Transactions'],rows:[['2024',5,376],['2025',9,983]],background:'#131923',color:'#5566cc',seriesColors:{1:'#e88b49'},legend:true,legendPosition:'right',grid:true,gridHorizontal:true,comboSecondaryAxis:true,valueMin:'0',valueMax:'10',secondaryMin:'0',secondaryMax:'1000',yTitle:'Funding (USD bn)',secondaryTitle:'Transactions',xTitle:'Year',decimals:0,points:true,motion:'none',overlays:[],infographic:null};
 const comboSvg='<svg width="820" height="480" data-domain="0,10" data-secondary-domain="0,1000" xmlns="http://www.w3.org/2000/svg"></svg>';
 const comboBlob=await exporter.powerPoint([{...slides[0],project:funding,svg:comboSvg}], 'Dual axis');
 const comboZip=await context.JSZip.loadAsync(await comboBlob.arrayBuffer());
 const comboXML=await comboZip.file(Object.keys(comboZip.files).find(n=>/^ppt\/charts\/chart\d+\.xml$/.test(n))).async('string');
 const valAxes=comboXML.match(/<c:valAx>[\s\S]*?<\/c:valAx>/g),catAxes=comboXML.match(/<c:catAx>[\s\S]*?<\/c:catAx>/g);
 assert.equal(valAxes.length,2);assert.equal(catAxes.length,2);
 const axisIds=xml=>[...xml.matchAll(/<c:axId val="(\d+)"/g)].map(m=>m[1]);
 const cross=xml=>xml.match(/<c:crossAx val="(\d+)"/)[1];
 const bar=comboXML.match(/<c:barChart>[\s\S]*?<\/c:barChart>/)[0],line=comboXML.match(/<c:lineChart>[\s\S]*?<\/c:lineChart>/)[0];
 assert.deepEqual(new Set(axisIds(bar)),new Set([axisIds(valAxes[0])[0],axisIds(catAxes[0])[0]]));
 assert.deepEqual(new Set(axisIds(line)),new Set([axisIds(valAxes[1])[0],axisIds(catAxes[1])[0]]));
 for(let i=0;i<2;i++){assert.equal(cross(valAxes[i]),axisIds(catAxes[i])[0]);assert.equal(cross(catAxes[i]),axisIds(valAxes[i])[0]);}
 assert.match(valAxes[0],/<c:axPos val="l"/);assert.match(valAxes[1],/<c:axPos val="r"/);assert.match(catAxes[1],/<c:delete val="1"/);
 assert.match(valAxes[0],/<c:max val="10"/);assert.match(valAxes[0],/<c:min val="0"/);assert.match(valAxes[1],/<c:max val="1000"/);assert.match(valAxes[1],/<c:min val="0"/);
 assert.match(valAxes[0],/<a:t>Funding \(USD bn\)<\/a:t>/);assert.match(valAxes[1],/<a:t>Transactions<\/a:t>/);
 assert.match(valAxes[0],/<c:numFmt formatCode="#,##0"/);assert.match(valAxes[1],/<c:numFmt formatCode="#,##0"/);assert.match(valAxes[0],/<c:majorUnit val="2"/);assert.match(valAxes[1],/<c:majorUnit val="200"/);
 assert.match(comboXML,/<c:legendPos val="r"/);assert.match(bar,/<a:srgbClr val="5566cc"/i);assert.match(line,/<a:srgbClr val="e88b49"/i);
 assert.match(bar,/<c:v>5<\/c:v>/);assert.match(bar,/<c:v>9<\/c:v>/);assert.match(line,/<c:v>376<\/c:v>/);assert.match(line,/<c:v>983<\/c:v>/);
 const comboBook=await context.JSZip.loadAsync(await comboZip.file(Object.keys(comboZip.files).find(n=>n.endsWith('.xlsx'))).async('uint8array'));
 const comboSheet=await comboBook.file('xl/worksheets/sheet1.xml').async('string');assert.match(comboSheet,/<c r="A1" t="inlineStr"><is><t xml:space="preserve">Year/);for(const [cell,value] of [['B2',5],['B3',9],['C2',376],['C3',983]])assert.match(comboSheet,new RegExp('<c r="'+cell+'"><v>'+value+'<\\/v>'));
 // Secondary axis requested without any trustworthy bounds fails clearly,
 // rather than silently exporting both series against one shared axis.
 const unbounded={...funding,valueMin:'',valueMax:'',secondaryMin:'',secondaryMax:''};
 await assert.rejects(()=>exporter.powerPoint([{...slides[0],project:unbounded,svg:'<svg width="820" height="480"></svg>'}],'Unresolved combo'),/independent combo axis/);
 console.log('Dual-axis native workbook and axis relationship regression passed.');

 // Native label semantics must match the source—not silently turn a share
 // into a raw count, omit category text, or undo the user's label-off choice.
 const sourceCode=readFileSync(join(root,'app.js'),'utf8'),labelCode=sourceCode.slice(sourceCode.indexOf('function chartDataLabelText('),sourceCode.indexOf('function dataLabelLayer('));
 const labelContext=createContext({chartNumber:(v,p)=>new Intl.NumberFormat('en',{maximumFractionDigits:p.decimals}).format(v)});runInContext(labelCode,labelContext);
 const pieData={type:'pie',title:'Revenue mix',headers:['Region','Revenue'],rows:[['North',20],['South',60],['Zero',0],['Missing',null]],background:'#131923',color:'#5566cc',legend:true,decimals:0,dataLabels:true,dataLabelContent:'categoryShare',motion:'none',overlays:[]};
 assert.equal(labelContext.chartDataLabelText(pieData,{value:20,category:'North',series:0,share:25}),'North · 25%');assert.equal(labelContext.chartDataLabelText(pieData,{value:60,category:'South',series:0,share:75}),'South · 75%');
 async function nativeLabelFixture(project){const blob=await exporter.powerPoint([{...slides[0],project}],project.title),zip=await context.JSZip.loadAsync(await blob.arrayBuffer()),chart=await zip.file(Object.keys(zip.files).find(n=>/^ppt\/charts\/chart\d+\.xml$/.test(n))).async('string'),book=await context.JSZip.loadAsync(await zip.file(Object.keys(zip.files).find(n=>n.endsWith('.xlsx'))).async('uint8array')),sheet=await book.file('xl/worksheets/sheet1.xml').async('string');return {chart,sheet}}
 const flags=(block,key)=>[...block.matchAll(new RegExp('<c:'+key+' val="([01])"','g'))].map(m=>m[1]);
 const expectFlags=(block,values)=>{for(const [key,value] of Object.entries(values)){const actual=flags(block,key);assert(actual.length&&actual.every(v=>v===String(value)),key+' flags: '+actual)}};
 const pie=await nativeLabelFixture(pieData);const pieLabels=pie.chart.match(/<c:dLbls>[\s\S]*?<\/c:dLbls>/)[0];const pointLabels=pieLabels.match(/<c:dLbl>[\s\S]*?<\/c:dLbl>/g);
 assert.equal(pointLabels.length,4);for(const item of pointLabels.slice(0,2))expectFlags(item,{showVal:0,showCatName:1,showSerName:0,showPercent:1});for(const item of pointLabels.slice(2))expectFlags(item,{showVal:0,showCatName:0,showSerName:0,showPercent:0});
 const groupOnly=pieLabels.replace(/<c:dLbl>[\s\S]*?<\/c:dLbl>/g,'');expectFlags(groupOnly,{showVal:0,showCatName:1,showSerName:0,showPercent:1});assert.match(groupOnly,/<c:numFmt formatCode="0%"/);assert.match(groupOnly,/<c:separator> · <\/c:separator>/);
 for(const [cell,value] of [['B2',20],['B3',60],['B4',0]])assert.match(pie.sheet,new RegExp('<c r="'+cell+'"><v>'+value+'<\\/v>'));assert.match(pie.sheet,/<c r="B5"><v><\/v>/);
 const pointFills=chart=>Array.from(chart.matchAll(/<c:dPt>[\s\S]*?<\/c:dPt>/g),match=>{const point=match[0];return [Number(point.match(/<c:idx val="(\d+)"/)[1]),point.match(/<a:srgbClr val="([0-9a-f]{6})"/i)[1].toUpperCase()]});
 assert.deepEqual(pointFills(pie.chart),[[0,'5566CC'],[1,'208A9E'],[2,'D56937'],[3,'9956BC']]);
 const customDonut=await nativeLabelFixture({...pieData,type:'donut',pointColors:{'1:0':'#ff3300'}});
 assert.deepEqual(pointFills(customDonut.chart),[[0,'5566CC'],[1,'FF3300'],[2,'D56937'],[3,'9956BC']]);
 const donut=await nativeLabelFixture({...pieData,type:'donut',dataLabels:false});expectFlags(donut.chart.match(/<c:dLbls>[\s\S]*?<\/c:dLbls>/)[0],{showVal:0,showCatName:0,showSerName:0,showPercent:0});
 const barLabels=await nativeLabelFixture({...pieData,type:'bar',dataLabelContent:'categoryValue',decimals:2});for(const group of barLabels.chart.match(/<c:dLbls>[\s\S]*?<\/c:dLbls>/g)){expectFlags(group,{showVal:1,showCatName:1,showSerName:0,showPercent:0});assert.match(group,/<c:numFmt formatCode="#,##0\.##"/);assert.match(group,/<c:separator> · <\/c:separator>/)}
 const seriesLabels=await nativeLabelFixture({...pieData,type:'line',dataLabelContent:'seriesValue'});for(const group of seriesLabels.chart.match(/<c:dLbls>[\s\S]*?<\/c:dLbls>/g))expectFlags(group,{showVal:1,showCatName:0,showSerName:1,showPercent:0});
 // Imported chart literal percent suffix is explicitly quoted; OOXML
 // must preserve the raw values without Excel's ×100 percent scaling.
 const imported={...pieData,type:'bar',title:'Imported satisfaction',headers:['Month','CSAT (0–100)'],rows:[['January',75.72254335260115],['February',0],['March',100]],dataLabelContent:'value',literalPercentAxisDecimals:0,literalPercentLabelDecimals:1,valueMin:0,valueMax:100};
 const nested={...imported,title:'Imported nested chart',infographic:{format:'widescreen',blocks:[{id:'native-percent',kind:'chart',title:'CSAT',chartType:'bar',x:30,y:30,width:730,height:395,localTable:{headers:imported.headers,rows:imported.rows},chartOptions:{fullFrame:true,dataLabels:true,dataLabelContent:'value',literalPercentAxisDecimals:0,literalPercentLabelDecimals:1,valueMin:0,valueMax:100}}]}};
 for(const fixture of [imported,nested]){
  const literal=await nativeLabelFixture(fixture),axis=literal.chart.match(/<c:valAx>[\s\S]*?<\/c:valAx>/)[0];
  assert.match(axis,/<c:numFmt formatCode="0&quot;%&quot;" sourceLinked="0"\/>/);assert.match(axis,/<c:max val="100"/);assert.match(axis,/<c:min val="0"/);
  for(const group of literal.chart.match(/<c:dLbls>[\s\S]*?<\/c:dLbls>/g)){expectFlags(group,{showVal:1,showCatName:0,showSerName:0,showPercent:0});assert.match(group,/<c:numFmt formatCode="0\.0&quot;%&quot;" sourceLinked="0"\/>/)}
  assert.match(literal.chart,/<c:numCache>[\s\S]*?<c:v>75\.72254335260115<\/c:v>[\s\S]*?<c:v>0<\/c:v>[\s\S]*?<c:v>100<\/c:v>/);
  for(const [cell,value] of [['B2',75.72254335260115],['B3',0],['B4',100]])assert.ok(literal.sheet.includes('<c r="'+cell+'"><v>'+value+'</v>'));
 }
 console.log('Verified literal-percent native export: quoted axis and label formats, original raw caches and workbook values.');
 const normalizedData={...pieData,type:'normalized',title:'Recorded value shares',headers:['Region','Revenue','Plan'],rows:[['North',20,60],['South',30,70]],dataLabelContent:'share'};
 assert.equal(labelContext.chartDataLabelText(normalizedData,{value:20,category:'North',series:0,share:25}),'25%');
 const normalized=await nativeLabelFixture(normalizedData),normAxis=normalized.chart.match(/<c:valAx>[\s\S]*?<\/c:valAx>/)[0];assert.match(normalized.chart,/<c:grouping val="percentStacked"/);assert.match(normAxis,/<c:max val="1"/);assert.match(normAxis,/<c:min val="0"/);assert.match(normAxis,/<c:numFmt formatCode="0%"/);assert.match(normAxis,/<c:majorUnit val="0.2"/);for(const group of normalized.chart.match(/<c:dLbls>[\s\S]*?<\/c:dLbls>/g))expectFlags(group,{showVal:0,showCatName:0,showSerName:0,showPercent:0});
 assert.match(normalized.sheet,/<c r="A1" t="inlineStr"><is><t xml:space="preserve">Region/);assert.match(normalized.sheet,/<c r="B2"><v>20<\/v>/);assert.match(normalized.sheet,/<c r="C2"><v>60<\/v>/);assert.match(exporter.exportReview([{project:normalizedData}]).items[0].reason,/share labels are omitted/);
 const normRaw=await nativeLabelFixture({...normalizedData,dataLabelContent:'value'});for(const group of normRaw.chart.match(/<c:dLbls>[\s\S]*?<\/c:dLbls>/g))expectFlags(group,{showVal:1,showCatName:0,showSerName:0,showPercent:0});
 const badPie=exporter.exportReview([{project:{...pieData,rows:[['North',-20],['South',60]]}}]);assert.equal(badPie.nativeCharts,0);assert.equal(badPie.drawingVisuals,1);assert.match(badPie.items[0].reason,/nonnegative/);
 const partial=exporter.exportReview([{project:{...normalizedData,rows:[['North',20,null],['South',30,70]]}}]);assert.match(partial.items[0].reason,/source blanks remain/);
 console.log('Native data-label fidelity passed: actual source share 25/75%, pie category/percent flags, donut label-off, bar category/value, line series/value, normalized percent axis and honest share-label omission; exact raw workbook values.');

 // Export the credit visible in Studio as editable text. The saved project
 // may contain longer notes and URLs that are not part of the slide.
 const credit='Source: Quarterly filing';
 const footer={textContent:credit,getAttribute:key=>({x:'34',y:'473','font-size':'9',fill:'#888888'})[key]};
 context.DOMParser=class {
  parseFromString(svg){
   const node=svg.includes('<g ')?{localName:'g',textContent:credit,querySelector:()=>footer}:footer;
   return {querySelectorAll:selector=>selector==='[data-source-credit]'&&svg.includes('data-source-credit')?[node]:[]};
  }
 };
 try {
  const project={...nativeProject,sourceNote:credit+' private',sourceLinks:[{url:'https://example.org/private'}],
   yTitle:'USD millions',motion:'none',overlays:[]};
  const pages=[null,project.infographic].map(infographic=>({...slides[0],project:{...project,infographic},
   svg:infographic?'<svg><g data-source-credit="true"><text>'+credit+'</text></g></svg>':
    '<svg><text data-source-credit="true">'+credit+'</text></svg>'}));
  const blob=await exporter.powerPoint([...pages,{...pages[1],svg:'<svg/>'}],'Source credits');
  const zip=await context.JSZip.loadAsync(await blob.arrayBuffer());
  for(const index of [1,2,3]){
   const xml=await zip.file('ppt/slides/slide'+index+'.xml').async('string');
   assert.equal(xml.split('<a:t>'+credit+'</a:t>').length-1,index===3?0:1);
   assert.doesNotMatch(xml,/private/);
  }
  const name=Object.keys(zip.files).find(n=>/^ppt\/charts\/chart\d+\.xml$/.test(n));
  assert.match(await zip.file(name).async('string'),/USD millions/);
 }finally{delete context.DOMParser;}


 // Chartform line markers are opt-in; native scatter remains marker-only.
 for (const points of [false,true]) {
   const project={...nativeProject,type:'line',points,infographic:null,overlays:[]};
   const blob=await exporter.powerPoint([{...slides[0],project}],'Line markers');
   const zip=await context.JSZip.loadAsync(await blob.arrayBuffer());
   const name=Object.keys(zip.files).find(n=>/^ppt\/charts\/chart\d+\.xml$/.test(n));
   const xml=await zip.file(name).async('string');
   assert.match(xml,new RegExp('<c:symbol val="'+(points?'circle':'none')+'"/>'));
 }
 const shapeProject={...nativeProject,motion:'none',overlays:[],infographic:{blocks:[
   {id:'rounded',kind:'shape',shapeType:'rectangle',x:30,y:40,width:70,height:45,fill:'#00AAFF'},
   {id:'square',kind:'shape',shapeType:'rectangle',cornerRadius:0,x:150,y:40,width:70,height:45,fill:'#00AAFF'},
   {id:'ellipse',kind:'shape',shapeType:'ellipse',cornerRadius:14,x:260,y:40,width:70,height:45,fill:'#00AAFF'}
 ]}};
 const shapes=await exporter.powerPoint([{...slides[0],project:shapeProject}],'Native shape corners');
 const shapeZip=await context.JSZip.loadAsync(await shapes.arrayBuffer());
 const shapeXml=await shapeZip.file('ppt/slides/slide1.xml').async('string');
 assert.match(shapeXml,/<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 44444"\/>/);
 assert.match(shapeXml,/<a:prstGeom prst="rect">/);
 assert.match(shapeXml,/<a:prstGeom prst="ellipse">/);

 // A delayed custom path must start at its first waypoint before any
 // click; the edit-mode shape stays at the authored final coordinates.
 context.chartBuildPlan=()=>({tracks:[
  {key:"block:rounded",effect:"path",enabled:true,step:2,route:[[0,-100,0],[.5,-40,-60],[1,0,0]]},
  {key:"block:square",effect:"path",enabled:true,step:3,route:[[0,0,0],[1,50,10]]}
 ]});
 try{
  const project={...shapeProject,motion:"build",motionTrigger:"click"};
  const blob=await exporter.powerPoint([{...slides[0],project}],"Path preposition");
  const zip=await context.JSZip.loadAsync(await blob.arrayBuffer());
  const xml=await zip.file("ppt/slides/slide1.xml").async("string");
  const motions=[...xml.matchAll(/<p:animMotion[^>]*path="([^"]+)"[^>]*>(.*?)<\/p:animMotion>/gs)];
  assert.equal(motions.length,3);
  const [intro,curved,stationary]=motions;
  assert.match(intro[1],/^M 0 0 L -0\.\d+ 0\.000000 E$/);
  assert.match(intro[2],/dur="1"/);
  assert.equal(intro[1].split(" L ")[1].split(" E")[0],curved[1].split(" L ")[0].slice(2));
  assert.equal(intro[2].match(/spid="(\d+)"/)[1],curved[2].match(/spid="(\d+)"/)[1]);
  assert.match(stationary[1],/^M 0\.000000 0\.000000 L/);
  assert.equal((xml.match(/nodeType="clickEffect"/g)||[]).length,2);
  const ids=[...xml.matchAll(/<p:cTn id="(\d+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
 }finally{delete context.chartBuildPlan;}

 // Every native panel must keep its own rendered axis domain, not the
 // whole slide's first plot or the vendor's auto-selected bounds.
 const axes=[
   {id:'rev',domain:'0,40',xDomain:'Infinity,-Infinity',chartType:'bar',series:1},
   {id:'margin',domain:'0,20',xDomain:'Infinity,-Infinity',chartType:'line',series:2},
   {id:'xy',domain:'0,60',xDomain:'10,90',chartType:'scatter',series:1,localTable:{headers:['X','Y'],rows:[[10,12],[90,40]]}},
   {id:'bubble',domain:'0,40',xDomain:'10,90',chartType:'bubble',chartSeries:[1,2],localTable:{headers:['X','Y','Size'],rows:[[10,12,4],[90,40,11]]}}
 ];
 context.DOMParser=class{
   parseFromString(){
    return {documentElement:{getAttribute:()=>null},querySelectorAll:selector=>selector==='[data-info-id]'?axes.map(a=>({
     getAttribute:key=>key==='data-info-id'?a.id:null,
     querySelector:selector=>selector==='svg[data-domain]'?{getAttribute:key=>key==='data-domain'?a.domain:key==='data-x-domain'?a.xDomain:null}:null
    })):[]};
   }
 };
 try{
   const project={...nativeProject,motion:'none',headers:['Quarter','Sales','Margin'],rows:[['Q1',18,12],['Q2',32,17]],overlays:[],infographic:{blocks:axes.map((a,i)=>({...a,kind:'chart',x:30+i*255,y:80,width:235,height:230}))}};
   const blob=await exporter.powerPoint([{...slides[0],project}],'Scoped axis ranges');
   const zip=await context.JSZip.loadAsync(await blob.arrayBuffer());
   const chartNames=Object.keys(zip.files).filter(n=>/^ppt\/charts\/chart\d+\.xml$/.test(n)).sort((a,b)=>Number(a.match(/chart(\d+)/)[1])-Number(b.match(/chart(\d+)/)[1]));
   assert.equal(chartNames.length,4);
   for(const [i,name] of chartNames.entries()){
     const chart=await zip.file(name).async('string');
     // PowerPoint clips bubbles touching a fixed domain, unlike Studio.
     // Keep its native automatic padding unless bounds were expressly set.
     if(i===3){assert.doesNotMatch(chart,/<c:(?:min|max) val="(?:0|10|40|90)"\/>/);continue;}
     const expected=[40,20,60][i];
     assert.match(chart,new RegExp('<c:max val="'+expected+'"/>'));
     assert.match(chart,/<c:min val="0"\/>/);
     if(i===2){assert.match(chart,/<c:max val="90"\/>/);assert.match(chart,/<c:min val="10"\/>/);}
   }
 }finally{delete context.DOMParser;}
 for (const type of ['scatter', 'bubble']) {
   const project = { ...nativeProject, type, infographic: null, overlays: [], headers: ['X', 'Y', 'Size'], rows: [['10', 12, 4], ['90', 40, 11]] };
   if (type === 'scatter') {
     project.headers = project.headers.slice(0, 2);
     project.rows = project.rows.map(r => r.slice(0, 2));
   }

   const blob = await exporter.powerPoint([{ ...slides[0], project }], type);
   const zip = await context.JSZip.loadAsync(await blob.arrayBuffer());
   const name = Object.keys(zip.files).find(n => n.endsWith('.xlsx'));
   const content = await context.JSZip.loadAsync(await zip.file(name).async('uint8array'));
   const sheetXml = await content.file('xl/worksheets/sheet1.xml').async('string');

   if (type === 'scatter') {
     assert(sheetXml.includes('<v>90</v>'));
     const chartFile=Object.keys(zip.files).find(n=>/^ppt\/charts\/chart\d+\.xml$/.test(n));
     const scatter=await zip.file(chartFile).async("string");
     assert.match(scatter,/<c:scatterStyle val="marker"\/>/);
     const series=scatter.match(/<c:ser>[\s\S]*?<\/c:ser>/)[0];
     assert.match(series,/<c:spPr>[\s\S]*?<a:ln><a:noFill\/><\/a:ln>[\s\S]*?<\/c:spPr>/);
     assert.match(series,/<c:marker>[\s\S]*?<c:symbol val="circle"\/>[\s\S]*?<a:ln w="[0-9]+"[\s\S]*?<\/c:marker>/);

   } else {
     assert(sheetXml.includes('<v>11</v>'));
   }
 }

 // Exact formula metric snapshot and a separate editable workbook. All
 // formula inputs are scoped to referenced columns; no unrelated data is copied.
 const margin='100 * SUM([Revenue] - [Cost] - [Opex]) / SUM([Revenue])';
 const metricRows=[['Q1',100,60,10,99999],['Q2',200,130,20,99999],['=HYPERLINK("https://invalid.example")',0,5,2,99999],['Q4',150,null,15,99999]];
 const metricSource={title:'Operating margin',headers:['Quarter','Revenue','Cost','Opex','Unrelated secret'],rows:metricRows,source:'Synthetic planning data',sourceNote:'Source: Internal synthetic fixture',sourceLinks:[{title:'Synthetic source',url:'https://example.com/fixture'}],sourceRows:[['https://example.com/q1'],[],[],['https://example.com/q4']],decimals:2,type:'bar',background:'#131923',color:'#5566cc',infographic:{format:'landscape',blocks:[{id:'margin',kind:'metric',title:'Operating margin',operation:'formula',formula:margin,completeRows:true,metricFormat:'percent'},{id:'per-column',kind:'metric',title:'Per-column total',operation:'formula',formula:'SUM([Revenue]) - SUM([Cost]) - SUM([Opex])',completeRows:false},{id:'nested',kind:'metric',title:'Nested aggregate',operation:'formula',formula:'SUM([Revenue] - AVG([Cost]))',completeRows:true},{id:'bad',kind:'metric',title:'Unknown formula',operation:'formula',formula:'SUM([Unknown])',completeRows:true},{kind:'chart',title:'Drawn waterfall',chartType:'waterfall',series:1},{kind:'chart',title:'Native chart',chartType:'line',series:1},{kind:'table',title:'Editable table'},{kind:'text',title:'Live caption',body:'{{=SUM([Revenue])}}'}]}};
 const beforeMetric=JSON.stringify(metricSource),fidelity=exporter.exportReview([{name:'Operating margin',project:metricSource}]);
 assert.deepEqual(JSON.parse(JSON.stringify([fidelity.nativeCharts,fidelity.nativeTables,fidelity.drawingVisuals,fidelity.metricCards,fidelity.formulaCards,fidelity.liveText])),[1,1,1,4,4,1]);assert(fidelity.items.some(x=>/drawing, not chart data/.test(x.reason)));assert(fidelity.items.some(x=>/not Excel-linked/.test(x.reason)));
 const audit=await exporter.metricAuditWorkbook([{name:'Operating margin',project:metricSource}], 'Metric audit');
 assert.equal(audit.type,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');assert.equal(JSON.stringify(metricSource),beforeMetric);
 const auditZip=await context.JSZip.loadAsync(await audit.arrayBuffer()),auditXml=await auditZip.file('xl/worksheets/sheet2.xml').async('string'),overviewXml=await auditZip.file('xl/worksheets/sheet1.xml').async('string');
 assert.match(overviewXml,/24.33%/);assert.match(overviewXml,/not linked to slides/);assert.match(overviewXml,/Audit only/);
 assert.match(auditXml,/<c r="B4"><v>24\.333333333333332<\/v>/);assert.match(auditXml,/<c r="B11"><f>IF\(ISNUMBER\(B\d+\)/);assert.match(auditXml,/<c r="B17"><v>0<\/v>/);
 assert.doesNotMatch(auditXml,/<c r="C18"/);assert.match(auditXml,/<c r="E18" t="str"><f>IF\(COUNT\(B18,C18,D18\)=3/);assert.match(auditXml,/Missing input/);
 assert.match(auditXml,/<c r="A17"(?: s="2")? t="inlineStr"><is><t xml:space="preserve">=HYPERLINK/);assert.doesNotMatch(auditXml,/<f>[^<]*HYPERLINK/);assert.doesNotMatch(auditXml,/Unrelated secret|99999/);assert.match(auditXml,/https:\/\/example.com\/q4/);
 // An independent spreadsheet reader recognizes formula cells and their
 // cached values; the source formula remains literal text, not executable.
 const excelContext=createContext({ArrayBuffer,Uint8Array,TextEncoder,TextDecoder,console});runInContext(readFileSync(join(root,'vendor/xlsx.full.min.js'),'utf8'),excelContext);
 const auditBook=excelContext.XLSX.read(await audit.arrayBuffer(),{type:'array',cellFormula:true});assert.deepEqual([...auditBook.SheetNames],['Overview','Metric 01','Metric 02','Metric 03','Metric 04']);const sheet=auditBook.Sheets['Metric 01'];
 assert.equal(sheet.B5.v,margin);assert.equal(sheet.B5.f,undefined);assert.equal(sheet.B17.v,0);assert.equal(sheet.C18,undefined);assert.equal(sheet.B11.v,metricSource.rows.length&&context.MetricFormulas.evaluate(margin,metricSource).value);assert.ok(sheet.B11.f);assert.equal(auditBook.Sheets['Metric 02'].B11.v,208);assert.ok(auditBook.Sheets['Metric 02'].B11.f);assert.equal(auditBook.Sheets['Metric 03'].B11,undefined);assert.match(auditBook.Sheets['Metric 03'].B12.v,/Audit only/);assert.equal(auditBook.Sheets['Metric 04'].B11,undefined);assert.match(auditBook.Sheets['Metric 04'].B12.v,/Unknown/);
 const zeroSource={...metricSource,rows:[metricRows[2]],infographic:{format:'landscape',blocks:[metricSource.infographic.blocks[0]]}};
 const zeroAudit=await exporter.metricAuditWorkbook([{name:'Zero denominator',project:zeroSource}],'Zero denominator');const zeroBook=excelContext.XLSX.read(await zeroAudit.arrayBuffer(),{type:'array',cellFormula:true});assert.equal(zeroBook.Sheets['Metric 01'].B3.v,'—');assert.equal(zeroBook.Sheets['Metric 01'].B4,undefined);assert.ok(zeroBook.Sheets['Metric 01'].B11.f);assert.equal(zeroBook.Sheets['Metric 01'].B15.v,0);
 console.log('Metric audit export passed: exact 24.33%, separate Excel formulas, complete-row/available-value policy, zero denominator, missing/zero distinction, safe literal formula text and sources.');

 const rendered = [];
 const pdf = await exporter.pdf(slides, 'Quarterly review', (markup, scale) => {
  rendered.push({markup, scale});
  return new Blob([Buffer.from(png, 'base64')], {type: 'image/png'});
 });
 assert.deepEqual(loaded, ['vendor/pptxgen.bundle.js', 'vendor/jspdf.umd.min.js']);
 assert.equal(pdf.type, 'application/pdf');
 assert.deepEqual(rendered, slides.map(slide => ({markup: slide.svg, scale: 3})));
 const pdfText = await pdf.text();
 assert.match(pdfText, /^%PDF-/);
 assert.match(pdfText, /\/Count 2\b/);
 assert.match(pdfText, /\/Title \(Quarterly review\)/);
 assert.deepEqual([...pdfText.matchAll(/\/MediaBox \[([^\]]+)\]/g)].map(m=>m[1]),['0 0 960. 540.','0 0 960. 540.']);
 console.log('Deck export checks passed for PowerPoint SVG and PNG fallback, PDF, ordering, and aspect ratios.');
}

check().catch(error => {
 console.error(error);
 process.exitCode = 1;
});
